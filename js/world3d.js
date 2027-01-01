// world3d.js — the Sim's real 3D world, built here from open data (not someone
// else's 3D map): real terrain heights, satellite imagery draped on that terrain,
// and buildings made from their real OpenStreetMap outlines.
//
//   Terrain:   Terrain Tiles (AWS Open Data, "terrarium" PNG; SRTM, GMTED, ETOPO, …)
//   Ground:    painted here from OpenStreetMap land cover, rivers, roads, runways (no photo)
//   Buildings: © OpenStreetMap contributors (ODbL), baked by tools/make-world.mjs
//              into world/<region>/ (index.json + buildings.bin)
//
// Coordinates are the Sim's: metres from the field (where the aircraft powered up),
// x = west, z = north, y = up, the field's ground = 0. Terrain and imagery stream
// in square chunks (one zoom-15 map tile, ~1.2 km) around the camera, nearest
// first, never blocking a frame. A coarse 57 km "far" terrain gives the horizon
// (Entoto, the hills around Addis). groundAt()/hit() feed the flight physics.
import { createAirport } from './airport3d.js';
import { createCityMap } from './city-map.js';
const K = 111320;
const TERRAIN_URL = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
// hills: tile ranges that come with the app (tools/make-hills.mjs), so a region starts without the server abroad
const REGIONS = [{ name: 'addis', bbox: [8.93, 38.68, 9.12, 38.86], hills: { 13: [4975, 3886, 4981, 3892], 11: [1243, 970, 1246, 973] },
  // the Sim's map: middle, and names (0 water or hills, 1 a quarter, 2 close up only)
  map: [9.025, 38.77], places: [['Bole Airport', 8.9800, 38.7990, 1], ['Terminal', 8.98175, 38.79268, 2], ['Meskel Square', 9.0105, 38.7605, 1], ['Kazanchis', 9.0195, 38.7700, 1], ['Piazza', 9.0345, 38.7520, 1], ['Bole Road', 8.9975, 38.7855, 1], ['Lideta', 9.0050, 38.7420, 1], ['Entoto hills', 9.0900, 38.7630, 0]] }];
export const WORLD_CREDIT = 'Terrain: Terrain Tiles (SRTM et al.) · Land cover, roads and buildings © OpenStreetMap contributors · Buildings: Google Open Buildings';

const lon2tx = (lon, z) => (lon + 180) / 360 * 2 ** z;
const lat2ty = (lat, z) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z; };
const tx2lon = (x, z) => x / 2 ** z * 360 - 180;
const ty2lat = (y, z) => { const n = Math.PI - 2 * Math.PI * y / 2 ** z; return Math.atan(Math.sinh(n)) * 180 / Math.PI; };
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function loadImage(url) {
  return new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
}
// hill data: the app's own copy first, then the server abroad, twice
async function hillImage(z, x, y) {
  const r = REGIONS.find(q => { const h = q.hills?.[z]; return h && x >= h[0] && y >= h[1] && x <= h[2] && y <= h[3]; });
  return (r && await loadImage(`world/${r.name}/e/${z}_${x}_${y}.png`)) || await loadImage(TERRAIN_URL(z, x, y)) || (await new Promise(res => setTimeout(res, 700)), loadImage(TERRAIN_URL(z, x, y)));
}
// a small queue so a hundred tile requests never jam the network or the frame
function limiter(n) {
  let active = 0; const q = [];
  const next = () => { while (active < n && q.length) { const [fn, res] = q.shift(); active++; fn().then(res, () => res(null)).finally(() => { active--; next(); }); } };
  return fn => new Promise(res => { q.push([fn, res]); next(); });
}

export function createWorld(THREE, { scene, renderer, quality = () => 'high' }) {
  const W = {
    on: false, gen: 0, lat0: 0, lon0: 0, e0: 0, kx: K, group: new THREE.Group(), chunks: new Map(), elev: new Map(),
    region: null, bIndex: null, bData: null, far: null, ready: false, coverR: 0, status: '',
  };
  W.group.visible = false; scene.add(W.group);
  // static world objects: their matrices are computed once, not every frame (thousands of objects on a phone CPU)
  const freeze = o => { o.traverse(x => { x.matrixAutoUpdate = false; x.updateMatrix(); }); return o; };
  freeze(W.group);
  let apt = null;                                   // the airport (js/airport3d.js), created once the light textures exist
  const net = limiter(8), cv = document.createElement('canvas'), cx2 = cv.getContext('2d', { willReadFrequently: true });
  const maxAniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;

  // ------------------------------------------------------------- terrain data ---
  function calm(h) {
    const o = Float32Array.from(h);
    for (let y = 2; y < 254; y++) for (let x = 2; x < 254; x++) {
      const i = y * 256 + x, f = Math.min(1, (Math.min(x, y, 255 - x, 255 - y) - 1) / 5);
      const m = (h[i] * 2 + h[i - 2] + h[i + 2] + h[i - 512] + h[i + 512] + h[i - 514] + h[i - 510] + h[i + 510] + h[i + 514]) / 10;
      o[i] = h[i] + (m - h[i]) * f;
    }
    return o;
  }
  function elevTile(z, x, y) {
    const key = `${z}/${x}/${y}`;
    if (!W.elev.has(key)) {
      const p = net(async () => {
        const im = await hillImage(z, x, y); if (!im) return null;
        cv.width = cv.height = 256; cx2.drawImage(im, 0, 0);
        const d = cx2.getImageData(0, 0, 256, 256).data, h = new Float32Array(65536);
        for (let i = 0; i < 65536; i++) h[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
        return z === 13 ? calm(h) : h;
      });
      const e = { p, h: null }; W.elev.set(key, e);
      p.then(h => { e.h = h; if (!h) setTimeout(() => { if (W.elev.get(key) === e) W.elev.delete(key); }, 8000); });   // a failed download is retried later, not kept as 'flat' forever
    }
    return W.elev.get(key);
  }
  // metres above sea level at lat/lon from a loaded tile (null if not loaded yet)
  // heights for the ground the city stands on: the raw elevation model is ~19 m per sample and
  // carries building/tree clutter, which made roads and runways ripple up and down. A 3×3
  // average over ±40 m keeps every hill and valley but irons out those bumps (done once per tile,
  // see calm(); fading out at the tile's edge so neighbours still meet exactly).
  function elevAt(lat, lon, z = 13) {
    const fx = lon2tx(lon, z), fy = lat2ty(lat, z), x = Math.floor(fx), y = Math.floor(fy);
    const e = W.elev.get(`${z}/${x}/${y}`); if (!e || !e.h) return null;
    const px = Math.max(0, Math.min(254.999, (fx - x) * 256 - 0.5)), py = Math.max(0, Math.min(254.999, (fy - y) * 256 - 0.5));
    const ix = px | 0, iy = py | 0, ax = px - ix, ay = py - iy, h = e.h, i = iy * 256 + ix;
    return (h[i] * (1 - ax) + h[i + 1] * ax) * (1 - ay) + (h[i + 256] * (1 - ax) + h[i + 257] * ax) * ay;
  }
  const toLatLon = (x, z) => [W.lat0 + z / K, W.lon0 - x / W.kx];
  const toXZ = (lat, lon) => [-(lon - W.lon0) * W.kx, (lat - W.lat0) * K];
  // terrain height in Sim metres (field = 0; flattened smoothly within ~150 m of the field)
  // the practice field (pad, RC strip) sits on flat ground; a real runway keeps its real slope
  function heightFrom(e, x, z) {
    let h = W.flatten ? (e - W.e0) * smooth(90, 220, Math.hypot(x, z)) : e - W.e0;
    const w = apt ? apt.weight(x, z) : 0; if (w > 0) h += (apt.plane(x, z) - h) * w;   // the airfield is graded smooth
    return h;
  }
  const hAt = (e, x, z) => (apt && apt.weight(x, z) >= 1) ? apt.plane(x, z) : e == null ? 0 : heightFrom(e, x, z);
  function terrainAt(x, z) {
    if (apt && apt.weight(x, z) >= 1) return apt.plane(x, z);      // inside the airfield: exact, needs no tile
    const [lat, lon] = toLatLon(x, z); const e = elevAt(lat, lon);
    return e == null ? null : heightFrom(e, x, z);
  }
  // Downtown: the city's real centres (lat, lon, radius m, strength). Towers and paving grow
  // around them and fade out by the radius; the airport, far from all of them, stays at 0.
  // Shared by the buildings (downtownAt) and the ground shader (uDtn), in local metres.
  const DT_CENTERS = [
    [9.0105, 38.7605, 2400, 1.0],    // Meskel Square / Mexico / Kazanchis core
    [9.0195, 38.7700, 1500, 0.9],    // Kazanchis / UNECA
    [9.0345, 38.7520, 1500, 0.7],    // Piazza / Arat Kilo
    [8.9975, 38.7855, 1300, 0.85],   // Bole Road / Edna Mall / Atlas
    [9.0050, 38.7420, 1300, 0.55],   // Lideta / Mexico west
  ];
  const dtUni = { uDtn: { value: DT_CENTERS.map(() => new THREE.Vector4(0, 0, 1, 0)) } };
  function setDowntownCenters() { DT_CENTERS.forEach(([la, lo, r, s], i) => { const [x, z] = toXZ(la, lo); dtUni.uDtn.value[i].set(x, z, r, s); }); }
  function downtownAt(x, z) {                       // 0 (suburb) .. 1 (city centre)
    let d = 0;
    for (const v of dtUni.uDtn.value) { const t = 1 - Math.hypot(x - v.x, z - v.y) / v.z; if (t > 0) d = Math.max(d, v.w * t * t * (3 - 2 * t)); }
    return d;
  }

  // ----------------------------------------------------------------- chunks ---
  const ZC = 15;
  const tileSize = () => 40075016 * Math.cos(W.lat0 * Math.PI / 180) / 2 ** ZC;
  const radius = () => ({ high: 7000, medium: 5000, low: 3200 }[quality()] || 5000);
  const bRadius = () => ({ high: 2600, medium: 1700, low: 1000 }[quality()] || 1700);   // buildings + roads (about a million in Addis: only near you)
  const tRadius = () => ({ high: 6500, medium: 4500, low: 2600 }[quality()] || 4500);   // beyond bRadius: only the tall buildings (the skyline)
  const placeholder = new THREE.MeshLambertMaterial({ color: 0x7a6f55 });

  function buildTerrainGeo(tx, ty, N) {
    // vertices on the tile's own grid (Mercator), sampled from the zoom-13 elevation tile
    const pos = [], uv = [], idx = [], row = N + 1, missing = new Set();
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const lon = tx2lon(tx + i / N, ZC), lat = ty2lat(ty + j / N, ZC), [x, z] = toXZ(lat, lon);
      let e = elevAt(lat, lon); if (e == null) { e = elevAt(lat, lon, 11); missing.add(`13/${Math.floor(lon2tx(lon, 13))}/${Math.floor(lat2ty(lat, 13))}`); }   // tile not there (yet): the coarse z11 height, never 'field level'
      pos.push(x, hAt(e, x, z), z); uv.push(i / N, 1 - j / N);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * row + i; idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1); }
    // lighting normals from the ground surface ONLY. (They used to include the skirts below, which
    // tilted every edge normal sideways: the slope shader then painted a pale "rock" band along
    // every tile seam — a grid of grey lines over the whole world.)
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setIndex(idx); sg.computeVertexNormals();
    const nrm = Array.from(sg.attributes.normal.array); sg.dispose();
    // skirts: a 40 m curtain down from every edge hides cracks between chunks of different detail
    // (their own vertices, so they never touch the surface's normals)
    const edge = [];
    for (let i = 0; i < N; i++) edge.push(i, i + 1);
    for (let j = 0; j < N; j++) edge.push(j * row + N, (j + 1) * row + N);
    for (let i = N; i > 0; i--) edge.push(N * row + i, N * row + i - 1);
    for (let j = N; j > 0; j--) edge.push(j * row, (j - 1) * row);
    for (let k = 0; k < edge.length; k += 2) {
      const a = edge[k], b = edge[k + 1], base = pos.length / 3;
      pos.push(pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2], pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2],
        pos[a * 3], pos[a * 3 + 1] - 40, pos[a * 3 + 2], pos[b * 3], pos[b * 3 + 1] - 40, pos[b * 3 + 2]);
      uv.push(uv[a * 2], uv[a * 2 + 1], uv[b * 2], uv[b * 2 + 1], uv[a * 2], uv[a * 2 + 1], uv[b * 2], uv[b * 2 + 1]);
      for (const v of [a, b, a, b]) nrm.push(nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]);
      idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeBoundingSphere(); g.userData.missing = [...missing];
    return g;
  }
  // ---- our own ground (no satellite photo): painted per tile from OpenStreetMap land
  // cover, rivers, taxiways, roads and the runways, on a natural highland base; the
  // shader adds fine surface detail (sharp up close) and rock on steep slopes.
  const LAND_COL = { 0: '#3d5530', 1: '#6a8a44', 2: '#8f9058', 3: '#73804a', 4: '#878580', 5: '#8d8c88', 6: '#8a8780', 7: '#4c7290', 8: '#5d7556', 9: '#a5916d', 10: '#87925f', 11: '#6d7074' };
  const ROAD_PAINT = [27, 20, 14.5, 14.5, 9.5, 6];                 // metres: real carriageway + pavements
  const basePattern = (() => {                                     // Addis highland ground: mostly dry earth & dust, only patches of green
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#7d8758'; g.fillRect(0, 0, 256, 256);           // highland grass and fields
    const tones = ['#6f8048', '#8b8f5c', '#5f7a3e', '#9a8f68', '#76884c', '#a09373', '#56703a', '#869060'];  // greens, crop and earth patches
    for (let i = 0; i < 300; i++) {
      const x = Math.random() * 256, y = Math.random() * 256, r = 7 + Math.random() * 38, col = tones[i % tones.length];
      for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) {
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.globalAlpha = 0.34; g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
    g.globalAlpha = 1; return c;
  })();
  const detailTex = (() => {                                       // grey noise for the close-up detail (tiles seamlessly)
    const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N);
    const v = new Float32Array(N * N);
    for (const [cell, amp] of [[32, 0.5], [16, 0.25], [8, 0.15], [4, 0.1]]) {
      const n = N / cell, grid = Array.from({ length: n * n }, () => Math.random());
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const gx = x / cell, gy = y / cell, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
        const at = (a, b) => grid[((b % n) * n) + (a % n)];
        v[y * N + x] += amp * ((at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy);
      }
    }
    for (let i = 0; i < N * N; i++) { const q = Math.min(255, v[i] * 255); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = q; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; return t;
  })();
  function groundMat(map, vertexColors = false) {
    const m = new THREE.MeshLambertMaterial({ map, vertexColors });   // matte ground: Lambert is far cheaper per pixel than PBR (phones)
    m.onBeforeCompile = sh => {
      sh.uniforms.uDetail = { value: detailTex }; sh.uniforms.uDtn = dtUni.uDtn;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          uniform sampler2D uDetail; varying vec3 vWP; varying vec3 vWN;
          uniform vec4 uDtn[${DT_CENTERS.length}];
          float hxDtn(vec2 p){ float d = 0.0; for (int i = 0; i < ${DT_CENTERS.length}; i++) { float t = clamp(1.0 - distance(p, uDtn[i].xy) / uDtn[i].z, 0.0, 1.0); d = max(d, uDtn[i].w * t * t * (3.0 - 2.0 * t)); } return d; }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          float dn = texture2D(uDetail, vWP.xz / 6.0).r * 0.55 + texture2D(uDetail, vWP.xz / 37.0).r * 0.45;
          diffuseColor.rgb *= 0.74 + 0.5 * dn;
          // colour by elevation (our own terrain data): valleys greener, high ground drier/tan
          float hK = clamp(vWP.y / 650.0, -0.25, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.84, 1.0, 0.80), max(0.0, -hK) * 0.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.50, 0.40) * (0.8 + 0.5 * dn), smoothstep(0.3, 1.0, hK) * 0.42);
          // the city core is paved: the ground turns to concrete/asphalt where downtown is dense
          float dtP = hxDtn(vWP.xz);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33, 0.32, 0.31) * (0.8 + 0.45 * dn), dtP * 0.45);
          // hill-shade from the slope, so the terrain form reads even in flat / overcast light
          float hs = clamp(dot(vWN, normalize(vec3(0.45, 0.82, 0.38))), 0.0, 1.0);
          diffuseColor.rgb *= 0.88 + 0.20 * hs;
          float rock = smoothstep(0.9, 0.72, vWN.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.37, 0.32) * (0.75 + 0.5 * dn), rock * 0.82);`);
    };
    m.customProgramCacheKey = () => 'hxGround' + (vertexColors ? 'V' : '');
    return m;
  }
  async function tileData(dir, n, k) {
    if (!n || !W.region) return null;
    try { const r = await fetch(`world/${W.region.name}/${dir}/${k}.bin`); return r.ok ? await r.arrayBuffer() : null; } catch { return null; }
  }
  async function paintGround(c, size) {
    const k = `${c.tx}_${c.ty}`, ix = W.bIndex;
    if (c.landBuf === undefined) [c.landBuf, c.roadBuf] = await Promise.all([tileData('l', ix?.landTiles?.[k], k), tileData('r', ix?.roadTiles?.[k], k)]);
    const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d');
    const nwLon = tx2lon(c.tx, ZC), nwLat = ty2lat(c.ty, ZC), S = size;
    // linear inside one 1.2 km tile (the Mercator curve's error is < 0.05 px): no log/tan per vertex
    const kxp = S / (tx2lon(c.tx + 1, ZC) - nwLon), kyp = S / (nwLat - ty2lat(c.ty + 1, ZC));
    const P = (lon, lat) => [(lon - nwLon) * kxp, (nwLat - lat) * kyp];
    // all the outlines of one colour go into ONE path, drawn with one call (it was one call per outline: thousands per tile)
    const addTo = (p2, dv, o, n, close) => { for (let i = 0; i < n; i++, o += 4) { const x = dv.getInt16(o, true) * 1e-6 * kxp, y = -dv.getInt16(o + 2, true) * 1e-6 * kyp; i ? p2.lineTo(x, y) : p2.moveTo(x, y); } if (close) p2.closePath(); return o; };
    const bucket = (map, key) => { let p2 = map.get(key); if (!p2) map.set(key, p2 = new Path2D()); return p2; };
    const mpp = tileSize() / S;                                  // metres per pixel
    const pat = g.createPattern(basePattern, 'repeat'); pat.setTransform(new DOMMatrix().scale(1.6 / mpp));   // ~410 m per repeat
    g.fillStyle = pat; g.fillRect(0, 0, S, S);
    g.lineJoin = g.lineCap = 'round';
    if (c.landBuf) {                                             // areas first (one path per class), then the lines on top
      const dv = new DataView(c.landBuf), areas = new Map(), lines = new Map(); let o = 0;
      while (o < c.landBuf.byteLength) {
        const cls = dv.getUint8(o), kind = dv.getUint8(o + 1), n = dv.getUint16(o + 2, true);
        o = addTo(bucket(kind === 0 ? areas : lines, cls), dv, o + 4, n, kind === 0);
      }
      for (const [cls, p2] of areas) { g.globalAlpha = cls === 4 || cls === 5 || cls === 6 ? 0.75 : 0.88; g.fillStyle = LAND_COL[cls] || '#777'; g.fill(p2); }
      g.globalAlpha = 1;
      for (const [cls, p2] of lines) {
        if (cls === 22) { g.strokeStyle = '#5a5d61'; g.lineWidth = 23 / mpp; g.stroke(p2); g.strokeStyle = 'rgba(230,190,60,.9)'; g.lineWidth = Math.max(0.6, 0.3 / mpp); g.stroke(p2); }
        else { g.strokeStyle = '#4a6c85'; g.lineWidth = Math.max(1, (cls === 20 ? 12 : 3) / mpp); g.stroke(p2); }
      }
    }
    // the airfield (grass, apron, gate lines), and the city kept outside its fence
    const PXf = (x, z) => { const [la, lo] = toLatLon(x, z); return P(lo, la); };
    let clipped = false;
    if (apt && apt.ok) {
      apt.paint(g, PXf, mpp);
      const fr = apt.frame, f = fr.fence;
      g.save(); g.beginPath(); g.rect(-10, -10, S + 20, S + 20);
      [[f.u0, f.n0], [f.u1, f.n0], [f.u1, f.n1], [f.u0, f.n1]].forEach(([u, n], i) => { const [cx, cy] = PXf(fr.ax + fr.ux * u + fr.nx * n, fr.az + fr.uz * u + fr.nz * n); i ? g.lineTo(cx, cy) : g.moveTo(cx, cy); });
      g.closePath(); g.clip('evenodd'); clipped = true;
    }
    // built-up ground: every building's footprint (its roof colour) with a band of bare yard
    // around it, so the city reads as a city, also far out where no 3D buildings are drawn
    if (c.dist < 5200 && ix?.tiles?.[k]) {
      if (c.bBuf === undefined) c.bBuf = await tileData('b', ix.tiles[k], k);
      if (c.bBuf) {
        const dv = new DataView(c.bBuf), near = c.dist <= bRadius() * 0.8, roofs = ['#8f979e', '#7f878f', '#9c7056', '#5d7891', '#a9aba7', '#8b4f3e', '#b8b4ab'];
        const all = new Path2D(), byRoof = new Map(); let o = 0;
        for (let n = 0; n < ix.tiles[k]; n++) {
          const nv = dv.getUint8(o), kd = dv.getUint8(o + 1) & 0x7f, oo = o + 4; o = oo + nv * 4;
          addTo(near ? all : bucket(byRoof, kd === 0 ? roofs[(oo >> 3) % roofs.length] : '#a7a59f'), dv, oo, nv, true);
        }
        // the urban floor: paved compounds, lanes and alleys run between the buildings (a wide grey band
        // around every footprint merges into a street fabric wherever buildings are close together)
        const fab = near ? all : (() => { const a = new Path2D(); for (const p2 of byRoof.values()) a.addPath(p2); return a; })();
        g.strokeStyle = 'rgba(112,112,110,.55)'; g.lineWidth = Math.max(2, 18 / mpp); g.stroke(fab);
        g.strokeStyle = 'rgba(128,127,122,.6)'; g.lineWidth = Math.max(1, 9 / mpp); g.stroke(fab);
        if (near) {                                          // near: the 3D buildings stand here; paint the soft shadow they sit on
          g.strokeStyle = 'rgba(38,36,32,.32)'; g.lineWidth = Math.max(1, 3.5 / mpp); g.stroke(all);
        } else for (const [col, p2] of byRoof) { g.fillStyle = col; g.fill(p2); }   // far: the city seen from afar (roof colours)
      }
    }
    if (c.roadBuf) {                                             // roads as ground marks (the near ones are also 3D ribbons)
      const dv = new DataView(c.roadBuf); let o = 0;
      const byCls = new Map(); while (o < c.roadBuf.byteLength) { const cls = dv.getUint8(o), n = dv.getUint16(o + 2, true); addTo(bucket(byCls, cls), dv, o + 4, n, false); o += 4 + n * 4; }
      const order = [...byCls.keys()].sort((a, b) => b - a);    // small roads first, the big ones on top
      g.strokeStyle = '#8e8a82';                                 // a sidewalk flanks the main roads
      for (const cls of order) { g.lineWidth = Math.max(1, (ROAD_PAINT[cls] + 3) / mpp); g.stroke(byCls.get(cls)); }
      for (const cls of order) { g.strokeStyle = cls <= 3 ? '#55575b' : '#606265'; g.lineWidth = Math.max(0.8, (ROAD_PAINT[cls] - (cls <= 3 ? 4.5 : 2.5)) / mpp); g.stroke(byCls.get(cls)); }
    }
    if (clipped) g.restore();
    for (const r of ix?.runways || []) {                         // runways: asphalt, edge lines, centre dashes, threshold bars
      const [ax, ay] = P(r.a[1], r.a[0]), [bx, by] = P(r.b[1], r.b[0]), L = Math.hypot(bx - ax, by - ay);
      if (L < 1e-3 || Math.max(ax, bx) < -L || Math.min(ax, bx) > S + L || Math.max(ay, by) < -L || Math.min(ay, by) > S + L) continue;
      const w = r.width / mpp, ux = (bx - ax) / L, uy = (by - ay) / L, nx = -uy, ny = ux;
      g.save(); g.lineCap = 'butt';
      g.strokeStyle = '#3f4146'; g.lineWidth = w; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
      g.strokeStyle = 'rgba(240,240,235,.9)'; g.lineWidth = Math.max(0.8, 0.9 / mpp);
      for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(ax + nx * sd * (w / 2 - 1.5 / mpp), ay + ny * sd * (w / 2 - 1.5 / mpp)); g.lineTo(bx + nx * sd * (w / 2 - 1.5 / mpp), by + ny * sd * (w / 2 - 1.5 / mpp)); g.stroke(); }
      g.setLineDash([30 / mpp, 20 / mpp]); g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); g.setLineDash([]);
      g.lineWidth = 30 / mpp;                                      // threshold "piano keys"
      for (const [ex, ey, dir] of [[ax, ay, 1], [bx, by, -1]]) {
        for (let q = -7; q <= 7; q++) {
          if (!q) continue; const off = q / 7.6 * (w / 2 - 2 / mpp), x0 = ex + nx * off + ux * dir * 6 / mpp, y0 = ey + ny * off + uy * dir * 6 / mpp;
          g.lineWidth = 1.8 / mpp; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + ux * dir * 30 / mpp, y0 + uy * dir * 30 / mpp); g.stroke();
        }
        // aiming-point rectangles (300 m) & touchdown-zone bars (150 m, 450 m) on long runways
        if (L * mpp > 1000) for (const sd of [-1, 1]) {
          g.lineWidth = Math.max(1.2, 6 / mpp);
          const ax0 = ex + nx * sd * 9 / mpp + ux * dir * 300 / mpp, ay0 = ey + ny * sd * 9 / mpp + uy * dir * 300 / mpp;
          g.beginPath(); g.moveTo(ax0, ay0); g.lineTo(ax0 + ux * dir * 45 / mpp, ay0 + uy * dir * 45 / mpp); g.stroke();
          for (const [d, k] of [[150, 2], [450, 1]]) for (let j = 0; j < k; j++) {
            g.lineWidth = Math.max(0.8, 1.8 / mpp);
            const tx = ex + nx * sd * (6.5 + j * 3.2) / mpp + ux * dir * d / mpp, ty = ey + ny * sd * (6.5 + j * 3.2) / mpp + uy * dir * d / mpp;
            g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + ux * dir * 22 / mpp, ty + uy * dir * 22 / mpp); g.stroke();
          }
        }
      }
      g.restore();
    }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  }
  // texture size by distance (1024 px ≈ 1.2 m per pixel; the detail shader sharpens it further)
  const levelFor = d => { const q = quality(); return q === 'low' ? (d < 1500 ? 512 : 256) : q === 'medium' ? (d < 2000 ? 1024 : d < 4500 ? 512 : 256) : d < 2500 ? 1024 : d < 5000 ? 512 : 256; };
  const resFor = d => d < 2600 ? 64 : 32;
  // with hysteresis: a tile right at a boundary used to flip level every few frames as the camera swayed,
  // repainting and re-uploading its texture (and rebuilding its terrain) over and over
  const keep = (cur, f, d) => (cur === f(d * 0.9) || cur === f(d * 1.1)) ? cur : f(d);
  const wantLevel = c => keep(c.level, levelFor, c.dist), wantRes = c => keep(c.res, resFor, c.dist);

  async function ensureChunk(c) {
    if (c.busy) return; c.busy = true;
    try {
      const want = { res: wantRes(c), level: wantLevel(c) };
      const zt = elevTile(13, c.tx >> 2, c.ty >> 2);
      if (!c.mesh || c.res !== want.res || c.mesh.geometry.userData.missing?.some(k => W.elev.get(k)?.h)) {   // (rebuilt once its real heights arrive)
        await zt.p;
        if (W.chunks.get(c.key) !== c) return;
        const g = buildTerrainGeo(c.tx, c.ty, want.res);
        if (!c.mesh) { c.mesh = new THREE.Mesh(g, placeholder); c.mesh.receiveShadow = true; W.group.add(freeze(c.mesh)); }
        else { c.mesh.geometry.dispose(); c.mesh.geometry = g; }
        c.res = want.res;
      }
      if (c.level !== want.level) {
        const t = await paintGround(c, want.level);
        if (W.chunks.get(c.key) !== c) { if (t) t.dispose(); return; }
        if (t) {
          const old = c.mesh.material;
          c.mesh.material = groundMat(t);
          if (old !== placeholder) { old.map?.dispose(); old.dispose(); }
        }
        c.level = want.level;
      }
      if (W.bIndex && c.dist < bRadius() && !c.bld) await loadDetail(c);
      else if (W.bIndex && !c.bld && !c.lod && c.dist < tRadius()) await loadLod(c);
      c.ready = true;
    } finally { c.busy = false; }
  }
  function dropChunk(c) {
    if (c.mesh) { W.group.remove(c.mesh); c.mesh.geometry.dispose(); if (c.mesh.material !== placeholder) { c.mesh.material.map?.dispose(); c.mesh.material.dispose(); } }
    dropDetail(c); dropLod(c);
    W.chunks.delete(c.key);
  }

  // ------------------------------------------------------------- far terrain ---
  // 3×3 zoom-11 tiles (~57 km) at 1/4 detail, imagery at zoom 12: the horizon. It
  // sits under the streamed chunks and is clipped away where they already are.
  const farUni = { uCam: { value: new THREE.Vector2() }, uCover: { value: 0 } };
  async function buildFar(still = () => true) {
    const Z = 11, cx = Math.floor(lon2tx(W.lon0, Z)), cy = Math.floor(lat2ty(W.lat0, Z));
    await Promise.all([...Array(9)].map((_, i) => elevTile(Z, cx - 1 + (i % 3), cy - 1 + Math.floor(i / 3)).p));
    if (!still()) return;
    const N = 3 * 48, pos = [], uv = [], idx = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const lon = tx2lon(cx - 1 + 3 * i / N, Z), lat = ty2lat(cy - 1 + 3 * j / N, Z), [x, z] = toXZ(lat, lon);
      const e = elevAt(lat, lon, Z); pos.push(x, hAt(e, x, z) - 35, z); uv.push(i / N, 1 - j / N);   // well under the detailed ground: its coarse hills stood up as a grey "wall" at the edge (35 m is invisible 7 km out)
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    // natural colours by height and slope (valleys greener, high ground drier, steep = rock)
    const col = [], nrm = g.attributes.normal, cA = new THREE.Color('#6f7c47'), cB = new THREE.Color('#8b8356'), cR = new THREE.Color('#6b645a'), tmp = new THREE.Color();
    for (let k = 0; k < pos.length / 3; k++) {
      const h = pos[k * 3 + 1], up = nrm.getY(k), n = Math.sin(pos[k * 3] * 0.0021) * Math.cos(pos[k * 3 + 2] * 0.0017) * 0.5 + 0.5;
      tmp.copy(cA).lerp(cB, Math.max(0, Math.min(1, 0.35 + h / 900 + (n - 0.5) * 0.4))).lerp(cR, Math.max(0, Math.min(1, (0.93 - up) * 5)));
      col.push(tmp.r, tmp.g, tmp.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = groundMat(null, true), inner = m.onBeforeCompile;
    m.onBeforeCompile = sh => {
      inner(sh);
      Object.assign(sh.uniforms, farUni);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorldXZ;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorldXZ = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorldXZ; uniform vec2 uCam; uniform float uCover;')
        .replace('void main() {', 'void main() {\n  if (distance(vWorldXZ.xz, uCam) < uCover) discard;');
    };
    m.customProgramCacheKey = () => 'hxGroundFar';
    W.far = new THREE.Mesh(g, m); W.far.renderOrder = -1; W.group.add(freeze(W.far));
  }

  // -------------------------------------------------------------- buildings ---
  // One merged mesh per chunk for walls with windows (2+ storeys), one for houses
  // and roofs. Houses with four corners get a pitched corrugated roof, the common
  // Addis look; taller buildings get flat concrete roofs.
  // facade tile: 8 windows across (24.8 m) × 4 storeys (12.4 m)
  const FW = 24.8, FH = 12.4;
  const winTex = (() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#d8d4cb'; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`; g.fillRect(Math.random() * 512, Math.random() * 256, 3, 3); }
    for (let f = 0; f < 4; f++) {
      g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, f * 64 + 58, 512, 6);
      for (let w = 0; w < 8; w++) {                      // glass that reflects the sky (light at the top), a frame, a mullion, a sill
        const x = w * 64 + 10, y = f * 64 + 16, gr = g.createLinearGradient(0, y, 0, y + 34), tone = Math.random() * 18 | 0;
        gr.addColorStop(0, `rgb(${120 + tone},${140 + tone},${158 + tone})`); gr.addColorStop(0.55, `rgb(${74 + tone},${92 + tone},${108 + tone})`); gr.addColorStop(1, `rgb(${52 + tone},${64 + tone},${76 + tone})`);
        g.fillStyle = 'rgba(70,66,60,.55)'; g.fillRect(x - 2, y - 2, 48, 38);                       // frame
        g.fillStyle = gr; g.fillRect(x, y, 44, 34);
        g.fillStyle = 'rgba(60,58,54,.6)'; g.fillRect(x + 21, y, 2, 34);                           // mullion
        g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + 3, y + 3, 14, 5);                     // glint
        g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x - 3, y + 36, 50, 3);                          // sill shadow
      }
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t;
  })();
  const plainTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#e6e2d8'; g.fillRect(0, 0, 64, 64);
    for (let x = 0; x < 64; x += 4) { g.fillStyle = 'rgba(0,0,0,.07)'; g.fillRect(x, 0, 1, 64); }   // corrugation / render lines
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  // at night some windows are lit (warm, a few cold-white offices): same layout as winTex
  const winGlow = (() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 512, 256);
    for (let f = 0; f < 4; f++) for (let w = 0; w < 8; w++) {
      const r = Math.random(); if (r > 0.32) continue;
      g.fillStyle = r < 0.24 ? '#ffc77a' : '#cfdcff'; g.globalAlpha = 0.55 + Math.random() * 0.45; g.fillRect(w * 64 + 10, f * 64 + 18, 44, 30);
    }
    g.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const matWin = new THREE.MeshLambertMaterial({ map: winTex, vertexColors: true, emissive: 0xffffff, emissiveMap: winGlow, emissiveIntensity: 0 });
  // modern glass curtain-wall: reflects the sky (low roughness + metalness + env map),
  // a mullion grid, lit floors at night. Routed to the tallest downtown buildings.
  const glassTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    for (let col = 0; col < 8; col++) for (let row = 0; row < 8; row++) {
      const gr = g.createLinearGradient(col * 32, row * 32, col * 32, row * 32 + 32);
      gr.addColorStop(0, `rgb(${92 + Math.random() * 30 | 0},${118 + Math.random() * 28 | 0},${142 + Math.random() * 30 | 0})`); gr.addColorStop(1, 'rgb(58,80,104)');   // sky-lit glass, not black
      g.fillStyle = gr; g.fillRect(col * 32, row * 32, 32, 32);
    }
    g.strokeStyle = 'rgba(188,202,216,.35)'; g.lineWidth = 1.5;
    for (let i = 0; i <= 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t;
  })();
  const glassGlow = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
    for (let col = 0; col < 8; col++) for (let row = 0; row < 8; row++) { if (Math.random() > 0.3) continue; g.fillStyle = Math.random() < 0.3 ? '#cfe0ff' : '#ffd79a'; g.globalAlpha = 0.5 + Math.random() * 0.4; g.fillRect(col * 32 + 3, row * 32 + 3, 26, 26); }
    g.globalAlpha = 1; const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const matGlass = new THREE.MeshStandardMaterial({ map: glassTex, vertexColors: true, roughness: 0.14, metalness: 0.3, emissive: 0xffffff, emissiveMap: glassGlow, emissiveIntensity: 0, envMapIntensity: 1.6 });
  const GLASS_TINT = [0xd6e2ec, 0xc8dccf, 0xcbd8e6, 0xe4e8ea, 0xb9c9c4, 0xe0d6c0, 0xbfd6d4, 0x9fb7b2, 0xd2c8b4, 0xaab4bc];   // blue, green, silver, bronze, smoked glass   // blue, green, silver, bronze-ish glass
  const penthouseCol = new THREE.Color(0x40444a);
  // night: a light in (most) homes and on bigger roofs, and runway edge lights
  const dotTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c);
  })();
  apt = createAirport(THREE, {
    toXZ, group: W.group, maxAniso, dotTex,
    elevation: async (x, z) => { const [la, lo] = toLatLon(x, z); await elevTile(13, Math.floor(lon2tx(lo, 13)), Math.floor(lat2ty(la, 13))).p; const e = elevAt(la, lo); return e == null ? null : e - W.e0; },
  });
  const cityMat = new THREE.PointsMaterial({ size: 3, sizeAttenuation: false, map: dotTex, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const rwMat = new THREE.PointsMaterial({ size: 4, sizeAttenuation: false, map: dotTex, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  // real road paint (white, like the country's roads): 256 px = 10 m along the road
  const roadTex = (major) => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d'), W2 = 128;
    const paint = 'rgba(238,238,230,.92)';
    if (major) {                                                // asphalt
      g.fillStyle = '#46484c'; g.fillRect(0, 0, W2, 256);
      for (let i = 0; i < 1800; i++) { const v = 55 + Math.random() * 35 | 0; g.fillStyle = `rgba(${v},${v},${v + 3},.5)`; g.fillRect(Math.random() * W2, Math.random() * 256, 1, 1); }
      g.fillStyle = 'rgba(28,29,31,.28)'; g.fillRect(W2 * 0.16, 0, W2 * 0.12, 256); g.fillRect(W2 * 0.72, 0, W2 * 0.12, 256);   // tyre tracks
      g.fillStyle = paint; g.fillRect(4, 0, 3, 256); g.fillRect(W2 - 7, 0, 3, 256);                                            // solid edge lines
      if (major === 'wide') {                                   // dual carriageway: solid double centre, dashed lane lines
        g.fillRect(W2 / 2 - 4, 0, 2.5, 256); g.fillRect(W2 / 2 + 1.5, 0, 2.5, 256);
        for (const fx of [0.27, 0.73]) g.fillRect(W2 * fx - 1.2, 0, 2.4, 77);
      } else g.fillRect(W2 / 2 - 1.5, 0, 3, 77);              // dashed centre line: 3 m paint, 7 m gap
    } else {                                                    // side streets: older asphalt, patched, no lane paint
      g.fillStyle = '#56585b'; g.fillRect(0, 0, W2, 256);
      for (let i = 0; i < 1800; i++) { const v = 62 + Math.random() * 40 | 0; g.fillStyle = `rgba(${v},${v},${v + 2},.45)`; g.fillRect(Math.random() * W2, Math.random() * 256, 1, 1); }
      for (let i = 0; i < 8; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '35,36,38' : '120,120,118'},.22)`; g.fillRect(4 + Math.random() * (W2 - 24), Math.random() * 230, 8 + Math.random() * 14, 10 + Math.random() * 26); }   // patches
      g.fillStyle = 'rgba(150,148,140,.5)'; g.fillRect(0, 0, 3, 256); g.fillRect(W2 - 3, 0, 3, 256);   // kerb edges
      g.fillStyle = 'rgba(232,232,222,.7)'; g.fillRect(W2 / 2 - 1, 0, 2, 52);                    // a thin dashed centre line
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t;
  };
  // no depth writes: where roads overlap the later one simply paints over (no flicker); the terrain still hides them
  const roadMat = major => new THREE.MeshLambertMaterial({ map: roadTex(major), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: major ? -6 : -4 });
  const roadMajor = roadMat(true), roadMinor = roadMat(false), roadWide = roadMat('wide');
  const lampMat = new THREE.PointsMaterial({ size: 4, sizeAttenuation: false, map: dotTex, color: 0xffb45c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  cityMat.visible = lampMat.visible = rwMat.visible = false;     // daylight start: night lights off (setNight turns them on)
  let night = 0, rwLights = null, rwDeck = null;
  // the runway as a real 3D asphalt deck (not just paint in the ground texture), so it is
  // always there the moment you leave the ground, even before the tiles ahead have streamed in
  const runwayTex = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 512; const g = c.getContext('2d');
    g.fillStyle = '#3e4044'; g.fillRect(0, 0, 128, 512);
    for (let i = 0; i < 1600; i++) { const v = 52 + Math.random() * 26 | 0; g.fillStyle = `rgba(${v},${v},${v + 3},.4)`; g.fillRect(Math.random() * 128, Math.random() * 512, 1, 1); }
    for (let i = 0; i < 26; i++) { const x = Math.random() * 128, v = Math.random() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${0.025 + Math.random() * 0.04})`; g.fillRect(x, 0, 1 + Math.random() * 5, 512); }  // wear streaks along the runway
    g.fillStyle = 'rgba(236,236,228,.9)'; g.fillRect(6, 0, 3, 512); g.fillRect(119, 0, 3, 512);         // edge lines (centreline, keys, numbers: real geometry below)
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t;
  })();
  const runwayMat = new THREE.MeshLambertMaterial({ map: runwayTex, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  // One runway at a time, each as soon as its own ground is known. (All together used to wait for a third runway
  // 8 km away: you stood ~10 s on the blurred ground picture of a runway before the sharp one appeared.)
  const rwDone = new Set();
  function runwayDecks() {
    if (!W.bIndex || rwDone.size === W.bIndex.runways.length) return;
    if (!rwDeck) { rwDeck = new THREE.Group(); W.group.add(freeze(rwDeck)); }
    W.bIndex.runways.forEach((r, i) => { if (rwDone.has(i)) return; const g = buildRunwayDeck([r]); if (g === null) return; rwDone.add(i); if (g) rwDeck.add(g); });
  }
  function buildRunwayDeck(runways) {                    // null = its terrain isn't loaded yet, false = nothing to draw
    const pos = [], uv = [], idx = [];
    for (const r of runways) {
      const [ax, az] = toXZ(r.a[0], r.a[1]), [bx, bz] = toXZ(r.b[0], r.b[1]), L = Math.hypot(bx - ax, bz - az);
      if (L < 200 || Math.hypot(ax, az) > 30000) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz, nz = ux, w = r.width / 2, steps = Math.max(2, Math.ceil(L / 20)), base = pos.length / 3;
      for (let s = 0; s <= steps; s++) {
        const d = L * s / steps, x = ax + ux * d, z = az + uz * d, yl = terrainAt(x + nx * w, z + nz * w), yr = terrainAt(x - nx * w, z - nz * w);
        if (yl == null || yr == null) return null;             // wait until the runway's terrain has loaded
        pos.push(x + nx * w, yl + 0.012, z + nz * w, x - nx * w, yr + 0.012, z - nz * w); uv.push(0, d / 40, 1, d / 40);
        if (s) { const i = base + s * 2; idx.push(i - 2, i, i - 1, i, i + 1, i - 1); }   // wound to face up (front side from above)
      }
    }
    if (!pos.length) return false;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, runwayMat); mesh.receiveShadow = true; mesh.renderOrder = 1;
    const grp = new THREE.Group(); grp.add(mesh);
    try { runwayMarkings(grp, runways); } catch (e) { console.warn('runway markings', e); }
    return freeze(grp);
  }
  // ICAO runway markings as real geometry on the deck: threshold "piano keys", the runway number
  // (+ L/R), touchdown-zone bars, aiming-point blocks, 30 m centreline dashes, and tyre rubber in
  // the touchdown zones. Painted from each end so both approaches read correctly.
  const markMat = new THREE.MeshLambertMaterial({ color: 0xeeeee6, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 });
  const rubberMat = new THREE.MeshBasicMaterial({ color: 0x121214, transparent: true, opacity: 0.16, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  function numberTex(txt) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d');
    const num = txt.replace(/[LRC]$/, ''), side = txt.slice(num.length);
    g.fillStyle = '#eeeee6'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 210px "Arial Narrow", Arial, sans-serif';
    g.save(); g.translate(128, side ? 380 : 256); g.scale(1, 1.25); g.fillText(num, 0, 0); g.restore();     // the number nearest the threshold
    if (side) { g.save(); g.translate(128, 120); g.scale(1, 1.25); g.fillText(side, 0, 0); g.restore(); } // the letter beyond it
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t;
  }
  function runwayMarkings(grp, runways) {
    const M = [], R = [];
    for (const r of runways) {
      const [ax, az] = toXZ(r.a[0], r.a[1]), [bx, bz] = toXZ(r.b[0], r.b[1]), L = Math.hypot(bx - ax, bz - az);
      if (L < 200 || Math.hypot(ax, az) > 30000) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz, nz = ux, half = r.width / 2;
      const ends = (r.ref || '').split('/');
      for (const e of [0, 1]) {
        // runway frame from this end: along d (m from the threshold), across o (m, + = right of the approach)
        const P = (d, o) => { const dd = e ? L - d : d, oo = e ? -o : o, x = ax + ux * dd + nx * oo, z = az + uz * dd + nz * oo; return [x, (terrainAt(x, z) ?? 0) + 0.02, z]; };
        const quad = (T, d0, d1, o0, o1) => { const a = P(d0, o0), b = P(d0, o1), c = P(d1, o1), dq = P(d1, o0); T.push(...a, ...b, ...c, ...a, ...c, ...dq); };   // wound to face up
        const bars = (d0, len, n) => { for (let k = 0; k < n; k++) { const o = 9 + k * 3.3; quad(M, d0, d0 + len, o, o + 1.8); quad(M, d0, d0 + len, -o - 1.8, -o); } };
        for (let k = 0; k < Math.floor(half / 3.6); k++) { const o = 1.8 + k * 3.6; if (o + 1.8 > half - 1.5) break; quad(M, 6, 36, o, o + 1.8); quad(M, 6, 36, -o - 1.8, -o); }   // piano keys
        bars(150, 22.5, 3); bars(300, 22.5, 3); bars(600, 22.5, 2); bars(750, 22.5, 1); bars(900, 22.5, 1);                                                            // touchdown zone
        quad(M, 400, 450, 9, 19); quad(M, 400, 450, -19, -9);                                                                                                            // aiming point
        if (e === 0) for (let d = 84; d + 30 < L - 84; d += 50) quad(M, d, d + 30, -0.45, 0.45);                                                                        // centreline
        for (let k = 0; k < 7; k++) { const o = (k - 3) * 2.2 + (Math.random() - 0.5); quad(R, 180 + Math.random() * 80, 700 + Math.random() * 400, o - 0.6, o + 0.6); }  // tyre rubber
        const txt = (ends[e] || '').trim();
        if (/^\d{1,2}[LRC]?$/.test(txt)) {
          const pos = [], uv = [], c0 = P(48, 6), c1 = P(48, -6), c2 = P(72, -6), c3 = P(72, 6);
          pos.push(...c0, ...c2, ...c1, ...c0, ...c3, ...c2); uv.push(1, 0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1);   // +o is the approach's right = the canvas's right edge
          const gq = new THREE.BufferGeometry(); gq.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gq.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); gq.computeVertexNormals();
          const nm = new THREE.Mesh(gq, new THREE.MeshLambertMaterial({ map: numberTex(txt), transparent: true, alphaTest: 0.4, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 }));
          nm.renderOrder = 3; grp.add(nm);
        }
      }
    }
    const mk = (arr, m, ord) => { if (!arr.length) return; const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); gg.computeVertexNormals(); const o = new THREE.Mesh(gg, m); o.renderOrder = ord; grp.add(o); };
    mk(R, rubberMat, 2); mk(M, markMat, 3);
  }
  const matPlain = new THREE.MeshLambertMaterial({ map: plainTex, vertexColors: true });
  // house facade: a tileable unit (door + windows + a floor line) kept light so each
  // building's own wall colour (vertex colour) shows through — a house reads as designed,
  // not a blank box. UV on short houses is ~6 m wide × 3.2 m per storey.
  const houseTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);                 // white = full wall colour
    g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(0, 120, 128, 8);         // ground / plinth line
    g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, 2, 128, 4);           // roof fascia
    const win = (x, y, w, h) => { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#39454f'); gr.addColorStop(1, '#222c34'); g.fillStyle = gr; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x + 2, y + 2, w - 4, 4); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2; g.strokeRect(x, y, w, h); };
    g.fillStyle = '#5a4632'; g.fillRect(54, 64, 22, 56); g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 2; g.strokeRect(54, 64, 22, 56);  // door
    win(14, 60, 26, 30); win(88, 60, 26, 30);                           // two windows beside the door
    win(26, 14, 24, 26); win(78, 14, 24, 26);                           // upper-floor windows (show when it tiles taller)
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t;
  })();
  const matHouse = new THREE.MeshLambertMaterial({ map: houseTex, vertexColors: true });
  const ROOF = [0x8a9299, 0x7d8790, 0x9aa1a4, 0x6f5a4b, 0x8b4b3a, 0x52708a, 0x6c7d5c, 0x3f5e3a, 0x9c6b2f, 0x2f6c9c, 0x8f2f2a, 0x2f7a4a, 0xb06a32, 0x7a3d2a, 0x3c5f8a];   // corrugated: zinc, rust, and the painted blue / red / green / orange that dominate Addis from the air
  const rotoCol = new THREE.Color(0x1d1e20);         // the black plastic water tank on so many Addis roofs
  const WALL = [0xe8e1d2, 0xd9cfbd, 0xcfc8bb, 0xe9e6df, 0xc9b9a3, 0xdcd3c3, 0xbfc4c6, 0xd9b48a, 0xb7c6cf, 0xd3b6ac, 0xcad2b4, 0xe3c98f];   // Addis walls: cream, tan, ochre, pale blue, pink, sage
  const tankCol = new THREE.Color(0x3a3d42);                   // rooftop water tanks / stairwells

  // ------------------------------------------------------------------ trees ---
  // Instanced low-poly trees scattered inside the real OpenStreetMap vegetation
  // (woods dense, parks sparser, scrub = low bushes). One canopy mesh + one trunk
  // mesh per tile; the land polygons come from the same l/<tile>.bin the ground uses.
  const canopyGeo0 = new THREE.IcosahedronGeometry(1, 0);        // 20 facets = foliage clumps with flatShading
  const trunkGeo0 = (() => { const g = new THREE.CylinderGeometry(0.1, 0.16, 1, 5); g.translate(0, 0.5, 0); return g; })();  // base at y=0
  const treeTime = { value: 0 };
  const canopyMat = new THREE.MeshLambertMaterial({ flatShading: true });
  // gentle wind sway: the top of each canopy drifts, each tree on its own phase (from its
  // instance position). If this shader ever fails it only affects the canopy, never the world.
  canopyMat.onBeforeCompile = sh => {
    sh.uniforms.uTime = treeTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 iw = instanceMatrix[3].xyz; float up = position.y * 0.5 + 0.5;
          transformed.x += sin(uTime * 1.2 + iw.x * 0.15 + iw.z * 0.11) * 0.09 * up;
          transformed.z += cos(uTime * 1.0 + iw.z * 0.13) * 0.07 * up;
        #endif`);
  };
  canopyMat.customProgramCacheKey = () => 'hxTreeCanopy';
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5a4632 });
  const TREE_CAP = () => ({ high: 1500, medium: 700, low: 0 }[quality()] || 700);
  function buildTrees(c, buf) {
    const cap = TREE_CAP(); if (!cap || !buf) return;
    try {
      const nwLon = tx2lon(c.tx, ZC), nwLat = ty2lat(c.ty, ZC), dv = new DataView(buf);
      let seed = ((c.tx * 73856093) ^ (c.ty * 19349663)) >>> 0;
      const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
      const items = []; let o = 0;
      while (o < buf.byteLength && items.length < cap) {
        const cls = dv.getUint8(o), kind = dv.getUint8(o + 1), n = dv.getUint16(o + 2, true); let p = o + 4; o = p + n * 4;
        if (kind !== 0 || (cls !== 0 && cls !== 1 && cls !== 3) || n < 3) continue;
        const pts = [];
        for (let k = 0; k < n; k++, p += 4) pts.push(toXZ(nwLat + dv.getInt16(p + 2, true) / 1e6, nwLon + dv.getInt16(p, true) / 1e6));
        let ar = 0, minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
        for (let k = 0; k < n; k++) { const a = pts[k], b = pts[(k + 1) % n]; ar += a[0] * b[1] - b[0] * a[1]; minx = Math.min(minx, a[0]); maxx = Math.max(maxx, a[0]); minz = Math.min(minz, a[1]); maxz = Math.max(maxz, a[1]); }
        const area = Math.abs(ar) / 2, dens = cls === 0 ? 1 / 95 : cls === 1 ? 1 / 340 : 1 / 720;
        let want = Math.min(cap - items.length, Math.round(area * dens)), tries = want * 7;
        const bush = cls === 3;
        while (want > 0 && tries-- > 0) {
          const x = minx + rnd() * (maxx - minx), z = minz + rnd() * (maxz - minz);
          if (!inPoly(x, z, pts) || Math.hypot(x, z) < 130 || nearRunway(x, z, 25) || (apt && apt.inside(x, z, 30))) continue;
          const y = terrainAt(x, z); if (y == null) continue;
          // eucalyptus (tall, narrow) are everywhere around Addis, especially Entoto woods
          const euc = !bush && rnd() < (cls === 0 ? 0.45 : 0.25);
          items.push({ x, y, z, bush, euc, r: rnd(), r2: rnd(), yaw: rnd() * 6.28 }); want--;
        }
      }
      if (!items.length) return;
      c.bld.trees = [];
      const trunks = items.filter(t => !t.bush).length;
      const canopy = new THREE.InstancedMesh(canopyGeo0, canopyMat, items.length);
      const trunk = trunks ? new THREE.InstancedMesh(trunkGeo0, trunkMat, trunks) : null;
      canopy.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(items.length * 3), 3);
      const M = new THREE.Matrix4(), sc = new THREE.Vector3(), col = new THREE.Color(); let ti = 0;
      for (let i = 0; i < items.length; i++) {
        const t = items[i];
        const cr = t.bush ? 0.7 + t.r * 0.7 : t.euc ? 0.7 + t.r * 0.6 : 1.3 + t.r * 1.9;
        const ch = t.bush ? cr * 0.8 : t.euc ? cr * (3.1 + t.r2 * 1.9) : cr * (1.1 + t.r2 * 0.6);
        const th = t.bush ? 0 : t.euc ? 5 + t.r * 6 : 2.4 + t.r * 4.2, cy = t.y + (t.bush ? ch * 0.6 : th + ch * 0.5);
        M.makeRotationY(t.yaw); sc.set(cr, ch, cr); M.scale(sc); M.setPosition(t.x, cy, t.z);
        canopy.setMatrixAt(i, M); c.bld.trees.push([t.x, t.z, cr * 0.8, cy + ch * 0.85]);
        col.setHSL(0.22 + t.r2 * 0.12, 0.32 + t.r * 0.22, (t.bush ? 0.26 : 0.22) + t.r2 * 0.16); // greens to dry olive
        canopy.instanceColor.setXYZ(i, col.r, col.g, col.b);
        if (trunk) { const tr = 0.8 + t.r2 * 0.5; M.makeRotationY(t.yaw); sc.set(tr, th, tr); M.scale(sc); M.setPosition(t.x, t.y, t.z); trunk.setMatrixAt(ti++, M); }
      }
      canopy.instanceColor.needsUpdate = true; canopy.castShadow = false; canopy.receiveShadow = false;
      canopy.frustumCulled = false; c.bld.group.add(canopy);
      if (trunk) { trunk.frustumCulled = false; c.bld.group.add(trunk); }
    } catch { /* a bad polygon never breaks the world */ }
  }

  // ------------------------------------------------------------------ water ---
  // Rivers and streams as reflective water ribbons, and lakes/reservoirs as water
  // surfaces — from the same OSM land data. Reflects the sky (low roughness + env map).
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x3d4b3f, roughness: 0.55, metalness: 0.02, transparent: true, opacity: 0.95, side: THREE.DoubleSide, envMapIntensity: 0.35 });   // murky highland river, not a mirror
  function buildWater(c, buf) {
    if (!buf) return;
    try {
      const nwLon = tx2lon(c.tx, ZC), nwLat = ty2lat(c.ty, ZC), seLon = tx2lon(c.tx + 1, ZC), seLat = ty2lat(c.ty + 1, ZC);
      const [nwX, nwZ] = toXZ(nwLat, nwLon), [seX, seZ] = toXZ(seLat, seLon);
      const inTile = (x, z) => x <= Math.max(nwX, seX) && x >= Math.min(nwX, seX) && z <= Math.max(nwZ, seZ) && z >= Math.min(nwZ, seZ);
      const dv = new DataView(buf), Wt = { pos: [], uv: [], idx: [] }; let o = 0;
      while (o < buf.byteLength) {
        const cls = dv.getUint8(o), kind = dv.getUint8(o + 1), n = dv.getUint16(o + 2, true); let p = o + 4; o = p + n * 4;
        if (!((kind === 0 && cls === 7) || (kind === 1 && (cls === 20 || cls === 21)))) continue;
        const pts = [];
        for (let k = 0; k < n; k++, p += 4) pts.push(toXZ(nwLat + dv.getInt16(p + 2, true) / 1e6, nwLon + dv.getInt16(p, true) / 1e6));
        if (apt && pts.some(([x, z]) => apt.inside(x, z, 15))) continue;   // under the airfield streams run in culverts
        if (kind === 0 && n >= 3) {                       // lake / reservoir surface
          const cxp = pts.reduce((a, q) => a + q[0], 0) / n, czp = pts.reduce((a, q) => a + q[1], 0) / n;
          if (!inTile(cxp, czp)) continue;                // the polygon is kept whole in every tile it touches: draw it once
          const y = terrainAt(cxp, czp); if (y == null) continue;
          const base = Wt.pos.length / 3, tri = THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, -z)), []);
          for (const q of pts) { Wt.pos.push(q[0], y + 0.1, q[1]); Wt.uv.push(q[0] / 30, q[1] / 30); }
          for (const [a, b, d] of tri) Wt.idx.push(base + a, base + b, base + d);
        } else if (kind === 1 && n >= 2) {                // river / stream ribbon
          const w = cls === 20 ? 4.5 : 1.6, lp = [], lu = [], li = []; let ok = true;   // Addis rivers are narrow
          for (let k = 0; k < n; k++) {
            const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)];
            let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
            const nx = -dz, nz = dx, [x, z] = pts[k], yl = terrainAt(x + nx * w, z + nz * w), yr = terrainAt(x - nx * w, z - nz * w);
            if (yl == null || yr == null) { ok = false; break; }
            lp.push(x + nx * w, yl + 0.1, z + nz * w, x - nx * w, yr + 0.1, z - nz * w); lu.push(0, k, 1, k);
            if (k) li.push(k * 2 - 2, k * 2, k * 2 - 1, k * 2, k * 2 + 1, k * 2 - 1);
          }
          if (ok && lp.length) { const base = Wt.pos.length / 3; for (const v of lp) Wt.pos.push(v); for (const v of lu) Wt.uv.push(v); for (const v of li) Wt.idx.push(base + v); }
        }
      }
      if (Wt.idx.length) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(Wt.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Wt.uv, 2));
        g.setIndex(Wt.idx); g.computeVertexNormals();
        const mesh = new THREE.Mesh(g, waterMat); mesh.renderOrder = 1; c.bld.group.add(mesh);
      }
    } catch { /* a bad polygon never breaks the world */ }
  }

  // a tile's buildings and roads: its own small files (world/<region>/b/ and r/)
  async function loadDetail(c) {
    c.bld = { group: new THREE.Group(), list: [] };
    const k = `${c.tx}_${c.ty}`, base = `world/${W.region.name}`;
    const get = async (dir, n) => { if (!n) return null; try { const r = await fetch(`${base}/${dir}/${k}.bin`); return r.ok ? await r.arrayBuffer() : null; } catch { return null; } };
    const [b, r, l] = await Promise.all([
      c.bBuf !== undefined ? c.bBuf : get('b', W.bIndex.tiles[k]),
      c.roadBuf !== undefined ? c.roadBuf : get('r', W.bIndex.roadTiles?.[k]),
      c.landBuf !== undefined ? c.landBuf : get('l', W.bIndex.landTiles?.[k])]);
    if (c.landBuf === undefined) c.landBuf = l;                 // share the land polygons with paintGround
    if (c.roadBuf === undefined) c.roadBuf = r;                 // (buildings keep off the roads)
    // the heavy part (thousands of outlines -> one mesh) waits its turn: one job per frame
    const bld = c.bld;
    if (r) buildQ.push(() => { if (c.bld === bld && W.chunks.get(c.key) === c) buildRoads(c, r, W.bIndex.roadTiles[k], l); });
    if (b) buildQ.push(buildBuildings(c, b, W.bIndex.tiles[k], false, () => c.bld === bld && W.chunks.get(c.key) === c));
    if (l) buildQ.push(() => { if (c.bld === bld && W.chunks.get(c.key) === c) buildTrees(c, l); });
    if (l) buildQ.push(() => { if (c.bld === bld && W.chunks.get(c.key) === c) buildWater(c, l); });
    buildQ.push(() => { if (c.bld === bld && W.chunks.get(c.key) === c) { W.group.add(freeze(bld.group)); dropLod(c); } });
  }
  const buildQ = [];
  // the skyline from afar: the same tile's tall buildings only (same heights, same towers),
  // replaced by the full-detail tile once it comes within bRadius — so nothing pops or vanishes
  async function loadLod(c) {
    const k = `${c.tx}_${c.ty}`, n = W.bIndex.tiles[k]; c.lod = { group: new THREE.Group(), list: [] };
    if (!n) return;
    if (c.bBuf === undefined) c.bBuf = await tileData('b', n, k);
    const lod = c.lod;
    if (c.bBuf) buildQ.push(buildBuildings(c, c.bBuf, n, true, () => c.lod === lod && !c.bld && W.chunks.get(c.key) === c, () => W.group.add(freeze(lod.group))));
  }
  function dropLod(c) { if (!c.lod) return; W.group.remove(c.lod.group); c.lod.group.traverse(o => o.geometry?.dispose()); c.lod = null; }
  function dropDetail(c) { if (!c.bld) return; W.group.remove(c.bld.group); c.bld.group.traverse(o => { if (o.geometry && o.geometry !== canopyGeo0 && o.geometry !== trunkGeo0) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); c.bld = null; }
  // one triangle, wound so it faces (nx, ny, nz): buildings are one-sided (half the drawing work)
  function face(T, a, b, d, ua, ub, ud, cc, nx, ny, nz) {
    const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], fx = d[0] - a[0], fy = d[1] - a[1], fz = d[2] - a[2];
    const cx = ey * fz - ez * fy, cy = ez * fx - ex * fz, cz = ex * fy - ey * fx;
    if (cx * nx + cy * ny + cz * nz < 0) { [b, d] = [d, b]; [ub, ud] = [ud, ub]; }
    for (const [p, u] of [[a, ua], [b, ub], [d, ud]]) { T.pos.push(p[0], p[1], p[2]); T.col.push(cc.r, cc.g, cc.b); T.uv.push(u[0], u[1]); }
  }
  // a resumable job (generator): a dense tile has ~7,700 buildings, so it is built ~150 at a time
  // within the per-frame budget instead of freezing one frame for a few hundred ms
  function* buildBuildings(c, buf, count, lodOnly = false, valid = () => true, done = null) {
    if (!valid()) return;
    const tgt = lodOnly ? c.lod : c.bld;
    const nwLon = tx2lon(c.tx, ZC), nwLat = ty2lat(c.ty, ZC), dv = new DataView(buf), ent = [0, count];
    const A = { pos: [], col: [], uv: [] }, B = { pos: [], col: [], uv: [] }, C = { pos: [], col: [], uv: [] }, G = { pos: [], col: [], uv: [] }, col = new THREE.Color(), lp = [], lc = [];
    const push = (T, p, cc, u) => { T.pos.push(...p); T.col.push(cc.r, cc.g, cc.b); T.uv.push(...u); };
    // the streets stay open: footprints (mostly the Google ones, traced from imagery) that sit
    // on a road's carriageway are left out, so the city has its streets instead of a solid carpet
    const segGrid = new Map(), SG = 40;
    if (!lodOnly && c.roadBuf) {
      const rd = new DataView(c.roadBuf); let ro = 0;
      while (ro < c.roadBuf.byteLength) {
        const cls = rd.getUint8(ro), rn = rd.getUint16(ro + 2, true), rp = ro + 4; ro = rp + rn * 4;
        const hw = (ROAD_W[cls] ?? 6) / 2 + 1.2; let prev = null;
        for (let k = 0; k < rn; k++) {
          const q = toXZ(nwLat + rd.getInt16(rp + k * 4 + 2, true) / 1e6, nwLon + rd.getInt16(rp + k * 4, true) / 1e6);
          if (prev) {
            const sg = [prev[0], prev[1], q[0], q[1], hw];
            const x0 = Math.floor((Math.min(prev[0], q[0]) - hw) / SG), x1 = Math.floor((Math.max(prev[0], q[0]) + hw) / SG), z0 = Math.floor((Math.min(prev[1], q[1]) - hw) / SG), z1 = Math.floor((Math.max(prev[1], q[1]) + hw) / SG);
            for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) { const kk = gx * 100003 + gz; let a = segGrid.get(kk); if (!a) segGrid.set(kk, a = []); a.push(sg); }
          }
          prev = q;
        }
      }
    }
    const onRoad = (x, z) => {
      const a = segGrid.get(Math.floor(x / SG) * 100003 + Math.floor(z / SG)); if (!a) return false;
      for (const [ax, az, bx, bz, hw] of a) { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)); if (Math.hypot(ax + dx * t - x, az + dz * t - z) < hw) return true; }
      return false;
    };
    let o = ent[0];
    for (let n = 0; n < ent[1]; n++) {
      if (n && n % 150 === 0) { yield; if (!valid()) return; }
      const nv = dv.getUint8(o), kraw = dv.getUint8(o + 1), kind = kraw & 0x7f, fromG = kraw & 0x80; let h = dv.getUint16(o + 2, true) / 10; o += 4;   // (0x80 = from Google Open Buildings: height is only a guess)
      let pts = [];
      for (let k = 0; k < nv; k++, o += 4) pts.push(toXZ(nwLat + dv.getInt16(o + 2, true) / 1e6, nwLon + dv.getInt16(o, true) / 1e6));
      if (nv < 3) continue;
      let ar = 0, cx = 0, cz = 0;
      for (let k = 0; k < nv; k++) { const a = pts[k], b = pts[(k + 1) % nv]; ar += a[0] * b[1] - b[0] * a[1]; cx += a[0]; cz += a[1]; }
      const area = Math.abs(ar) / 2;
      if (ar < 0) pts.reverse();                       // counter-clockwise seen from above (x = west, z = north)
      cx /= nv; cz /= nv;
      if (Math.hypot(cx, cz) < 160 || nearRunway(cx, cz, 70) || (kind !== 6 && apt && apt.inside(cx, cz))) continue;   // keep the field, runways and airside clear
      if (segGrid.size && (fromG || area < 400) && (onRoad(cx, cz) || pts.some(([x, z]) => onRoad(x, z)))) continue;   // keep the streets open
      if (fromG && area < 14) continue;                 // sheds and lean-tos: clutter at this scale
      let base = Infinity, hiT = -Infinity; for (const [x, z] of pts) { const t = terrainAt(x, z); if (t != null) { base = Math.min(base, t); hiT = Math.max(hiT, t); } }
      if (!isFinite(base)) { base = 0; hiT = 0; }
      const seed = (pts[0][0] * 13.1 + pts[0][1] * 7.7) | 0, rnd = k => ((Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
      if (fromG) h = Math.max(4.4, h * (0.95 + rnd(7) * 1.1));
      // Real-scale metropolis: broad mid-rise corridors rising to 18-38 storey glass/concrete
      // high-rises and 42-60 storey landmark towers in the city centres (~3.8 m per storey).
      const dt = downtownAt(cx, cz);                   // 0 (suburb) .. 1 (city centre)
      const canRise = area > 140 || kind === 1 || kind === 2;
      let glassB = false, office = false, hangar = false;
      if (kind === 6) {                                // the airport's own: a tall glass terminal, widebody hangars
        glassB = !!(apt && apt.nearTerminal(cx, cz)); hangar = !glassB; h = Math.max(h, glassB ? 25 : 21);
      } else if (canRise && (h > 8.5 || rnd(10) < 0.08 + dt * 0.36)) {
        let storeys = 5 + rnd(14) * (5 + dt * 11);
        if (area > 380 && rnd(12) < 0.08 + dt * 0.24) storeys = 18 + rnd(13) * (10 + dt * 20);
        if (area > 900 && dt > 0.5 && rnd(15) < 0.12) storeys = 42 + rnd(13) * 18;
        h = Math.max(h, storeys * 3.8 + (kind === 2 ? 3 : 0));   // ~3.8 m per storey incl. plenum & parapet
        glassB = h > 34 ? rnd(11) < 0.40 + dt * 0.3 : rnd(11) < 0.12;
        office = !glassB;
      } else if (h > 6.2 || kind === 1 || kind === 2) { h = Math.max(h, 7.6); office = true; }
      else { h = Math.max(h, 4.4); }
      const tall = glassB || office || hangar, T = glassB ? G : office ? A : hangar ? B : C;
      if (lodOnly && (!tall || h < 14)) continue;          // far tile: the skyline only
      // on a slope: walls reach 4 m below the lowest corner, the roof stands h above the highest
      const top = Math.max(base + h, hiT + Math.min(h, 2.6)), b0 = base - 4;
      if (rnd(9) < 0.8) {                               // its light at night (a lamp by the door, a lit roof)
        const warm = rnd(8) < 0.75;
        lp.push(cx, top + 0.6, cz); lc.push(1, warm ? 0.78 : 0.95, warm ? 0.48 : 0.9);
      }
      if (hangar) col.setHex(0xc9cfd6);
      else if (glassB) col.setHex(GLASS_TINT[(rnd(1) * GLASS_TINT.length) | 0]);
      else col.setHex(WALL[(rnd(1) * WALL.length) | 0]).multiplyScalar(0.9 + rnd(2) * 0.16);
      const wTop = tall && kind !== 3 ? top + 0.8 : top;   // a flat roof reads right with a low parapet rim above it
      const uw = tall ? FW : 6, uh = tall ? FH : 3.2;      // houses: a facade unit every ~6 m × 3.2 m storey
      let along = 0;
      for (let k = 0; k < nv; k++) {                    // walls, facing out
        const [x1, z1] = pts[k], [x2, z2] = pts[(k + 1) % nv], len = Math.hypot(x2 - x1, z2 - z1);
        const u0 = along / uw, u1 = (along + len) / uw, vb = (b0 - base) / uh, v1 = (wTop - base) / uh + (tall ? 1 / FH : 0); along += len;
        const ox = z2 - z1, oz = x1 - x2;   // exact outward normal for CCW footprint (including concave L/U buildings)
        face(T, [x1, b0, z1], [x2, b0, z2], [x2, wTop, z2], [u0, vb], [u1, vb], [u1, v1], col, ox, 0, oz);
        face(T, [x1, b0, z1], [x2, wTop, z2], [x1, wTop, z1], [u0, vb], [u1, v1], [u0, v1], col, ox, 0, oz);
      }
      const roofC = new THREE.Color(tall ? (glassB ? 0x3a3f46 : 0x9b9a95) : ROOF[(rnd(3) * ROOF.length) | 0]).multiplyScalar(0.9 + rnd(4) * 0.15);
      let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
      for (let k = 0; k < nv; k++) { const px = pts[k][0], pz = pts[k][1]; if (px < minx) minx = px; if (px > maxx) maxx = px; if (pz < minz) minz = pz; if (pz > maxz) maxz = pz; }
      const bb = { minx, maxx, minz, maxz };
      if (nv === 4 && !tall && kind !== 3) {          // pitched roof along the long side
        const lens = pts.map((p, k) => Math.hypot(pts[(k + 1) % nv][0] - p[0], pts[(k + 1) % nv][1] - p[1]));
        const k0 = lens[0] + lens[2] >= lens[1] + lens[3] ? 0 : 1, P = i => pts[(k0 + i) % 4];
        const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const r1 = mid(P(0), P(3)), r2 = mid(P(1), P(2)), rise = Math.min(2.4, Math.min(lens[1 - k0], lens[3 - k0]) * 0.32), ry = top + rise;
        for (const [a, b, ra, rb] of [[P(0), P(1), r1, r2], [P(2), P(3), r2, r1]]) {   // two slopes, facing up and out
          const ox = (a[0] + b[0]) / 2 - cx, oz = (a[1] + b[1]) / 2 - cz;
          face(B, [a[0], top, a[1]], [b[0], top, b[1]], [rb[0], ry, rb[1]], [0, 0], [1, 0], [1, 1], roofC, ox, 2, oz);
          face(B, [a[0], top, a[1]], [rb[0], ry, rb[1]], [ra[0], ry, ra[1]], [0, 0], [1, 1], [0, 1], roofC, ox, 2, oz);
        }
        for (const [a, b, r] of [[P(1), P(2), r2], [P(3), P(0), r1]])   // gable ends (wall colour)
          face(B, [a[0], top, a[1]], [b[0], top, b[1]], [r[0], ry, r[1]], [0, 0], [1, 0], [0.5, 0.4], col, r[0] - cx, 0, r[1] - cz);
        tgt.list.push({ pts, top: ry, base, ...bb });
        continue;
      }
      const tri = THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, -z)), []);
      for (const [a, b, d] of tri) face(B, [pts[a][0], top, pts[a][1]], [pts[b][0], top, pts[b][1]], [pts[d][0], top, pts[d][1]],
        [pts[a][0] / 8, pts[a][1] / 8], [pts[b][0] / 8, pts[b][1] / 8], [pts[d][0] / 8, pts[d][1] / 8], roofC, 0, 1, 0);
      if (office && area > 120 && rnd(5) < 0.6) {         // a rooftop water tank / stairwell, the common Addis look
        const sp = Math.min(6, Math.sqrt(area) * 0.28), ts = 1.6 + rnd(6) * 1.5;
        abox(B, cx + (rnd(1) - 0.5) * sp, top, cz + (rnd(2) - 0.5) * sp, ts, 1.7 + rnd(3) * 1.5, ts, tankCol);
      } else if (!tall && area > 35 && rnd(5) < 0.34) {   // a house's black water tank
        const sp = Math.min(3, Math.sqrt(area) * 0.25);
        abox(B, cx + (rnd(1) - 0.5) * sp, top, cz + (rnd(2) - 0.5) * sp, 1.25, 1.5, 1.25, rotoCol);
      } else if (glassB && kind !== 6 && area > 200) {    // a mechanical penthouse (+ spire & red beacon on tall towers)
        const ps = Math.min(Math.sqrt(area) * 0.5, 14), ph = 3.2 + rnd(6) * 3.4;
        abox(B, cx, top, cz, ps, ph, ps * (0.7 + rnd(3) * 0.4), penthouseCol);
        if (h > 75) { const spH = 12 + rnd(8) * 18; abox(B, cx, top + ph, cz, 0.7, spH, 0.7, penthouseCol); lp.push(cx, top + ph + spH + 0.6, cz); lc.push(1, 0.08, 0.05); }
        else if (h > 55) { lp.push(cx, top + ph + 1.2, cz); lc.push(1, 0.08, 0.05); }
      } else if (kind === 6 && area > 600) {              // Bole terminal & widebody hangars: rooftop HVAC/vents + red beacons
        const ps = Math.min(Math.sqrt(area) * 0.22, 12);
        abox(B, cx - ps * 0.6, top, cz, ps * 0.55, 1.8, ps * 0.42, penthouseCol);
        abox(B, cx + ps * 0.6, top, cz, ps * 0.55, 1.8, ps * 0.42, penthouseCol);
        lp.push(cx, top + 2.4, cz); lc.push(1, 0.08, 0.05);
      }
      tgt.list.push({ pts, top, base, ...bb });
    }
    for (const [T, m] of [[A, matWin], [B, matPlain], [C, matHouse], [G, matGlass]]) {
      if (!T.pos.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(T.pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(T.col, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(T.uv, 2));
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = false; tgt.group.add(mesh);   // (no shadow casting: a city's worth of triangles twice a frame)
    }
    if (lp.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
      const pts = new THREE.Points(g, cityMat); pts.renderOrder = 2; tgt.group.add(pts);
    }
    if (done) done();
  }
  // Roads: asphalt ribbons laid on the terrain (main roads with lane markings), and
  // street lamps along the bigger roads (lit at night).
  const ROAD_W = [22, 15, 10.5, 10.5, 7, 4.5];   // real carriageway widths in metres: motorway/trunk, primary, secondary, tertiary, residential, service
  // a scatter of standing vehicles along the main roads, so the city looks lived-in
  // (from flying height movement is imperceptible, so static = realism with no glitch risk)
  const CARCOL = ['#dfe1e4', '#26282c', '#7d1114', '#1d3e70', '#5a5e63', '#a9acb0', '#c9ccce'].map(cc => new THREE.Color(cc));
  const carMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  function carBox(T, x, y, z, ax, az, col) {
    const nx = -az, nz = ax;
    const drawPart = (l0, l1, wh, y0, y1, c) => {
      const P = (l, sw, yy) => [x + ax * l + nx * wh * sw, y + yy, z + az * l + nz * wh * sw];
      const V = [P(l0, -1, y0), P(l1, -1, y0), P(l1, 1, y0), P(l0, 1, y0), P(l0, -1, y1), P(l1, -1, y1), P(l1, 1, y1), P(l0, 1, y1)];
      const q = (a, b, cc, d, nX, nY, nZ) => { face(T, V[a], V[b], V[cc], [0, 0], [1, 0], [1, 1], c, nX, nY, nZ); face(T, V[a], V[cc], V[d], [0, 0], [1, 1], [0, 1], c, nX, nY, nZ); };
      q(4, 5, 6, 7, 0, 1, 0); q(0, 1, 5, 4, -nx, 0, -nz); q(3, 2, 6, 7, nx, 0, nz); q(1, 2, 6, 5, ax, 0, az); q(0, 3, 7, 4, -ax, 0, -az);
    };
    drawPart(-2.2, 2.2, 0.94, 0, 0.80, col);                     // lower body + hood/boot
    drawPart(-1.35, 0.95, 0.80, 0.80, 1.38, carGlass);          // tinted cabin greenhouse
    drawPart(-1.25, 0.85, 0.78, 1.38, 1.48, col);               // painted roof panel
  }
  const carGlass = new THREE.Color(0x1f2b36);
  function buildRoads(c, buf, count, landBuf) {
    const nwLon = tx2lon(c.tx, ZC), nwLat = ty2lat(c.ty, ZC), dv = new DataView(buf);
    const M = { pos: [], uv: [], idx: [] }, m = { pos: [], uv: [], idx: [] }, WD = { pos: [], uv: [], idx: [] }, lamps = [], cars = { pos: [], col: [], uv: [] }, piers = { pos: [], col: [], uv: [] };
    // rivers in this tile (from the land data): a main road that crosses one rises onto a bridge
    const rivers = [];
    if (landBuf) {
      const ldv = new DataView(landBuf); let lo = 0;
      while (lo < landBuf.byteLength) {
        const lc = ldv.getUint8(lo), lk = ldv.getUint8(lo + 1), ln = ldv.getUint16(lo + 2, true); let lp = lo + 4; lo = lp + ln * 4;
        if (lk !== 1 || (lc !== 20 && lc !== 21)) continue;
        const hw = (lc === 20 ? 7 : 2.5) + 5;
        for (let kk = 0; kk < ln - 1; kk++) {
          const a = toXZ(nwLat + ldv.getInt16(lp + kk * 4 + 2, true) / 1e6, nwLon + ldv.getInt16(lp + kk * 4, true) / 1e6);
          const b = toXZ(nwLat + ldv.getInt16(lp + (kk + 1) * 4 + 2, true) / 1e6, nwLon + ldv.getInt16(lp + (kk + 1) * 4, true) / 1e6);
          rivers.push([a[0], a[1], b[0], b[1], hw]);
        }
      }
    }
    const bridgeLift = (x, z) => {
      let best = 0;
      for (const [ax, az, bx, bz, hw] of rivers) {
        const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
        const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t)), lift = 4.4 * Math.max(0, Math.min(1, (hw + 7 - d) / (hw + 7)));
        if (lift > best) best = lift;
      }
      return best;
    };
    const pierCol = new THREE.Color(0x8c8984);
    let carN = 0;
    let o = 0;
    for (let n = 0; n < count; n++) {
      const cls = dv.getUint8(o), np = dv.getUint16(o + 2, true); o += 4;
      const raw = [];
      for (let k = 0; k < np; k++, o += 4) raw.push(toXZ(nwLat + dv.getInt16(o + 2, true) / 1e6, nwLon + dv.getInt16(o, true) / 1e6));
      if (!raw.length) continue;
      // points every ≤ 12 m so the road follows the ground
      const pts = [raw[0]];
      for (let k = 1; k < raw.length; k++) {
        const [x0, z0] = raw[k - 1], [x1, z1] = raw[k], L = Math.hypot(x1 - x0, z1 - z0), steps = Math.max(1, Math.ceil(L / 12));
        for (let q = 1; q <= steps; q++) pts.push([x0 + (x1 - x0) * q / steps, z0 + (z1 - z0) * q / steps]);
      }
      if (pts.length < 2 || pts.some(([x, z]) => nearRunway(x, z, 90) || (apt && apt.inside(x, z)))) continue;   // (no city roads airside)
      const T = cls <= 1 ? WD : cls <= 3 ? M : m, w = ROAD_W[cls] / 2,   // tertiary and up: asphalt + lane paint; side streets: older asphalt, no paint
      base = T.pos.length / 3, P = [], U = [], I = [], lampsHere = [], carsHere = [];
      let along = 0, ok = true;
      for (let k = 0; k < pts.length; k++) {
        const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
        let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
        const prevAlong = along;
        if (k) along += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
        const nx = -dz, nz = dx, [x, z] = pts[k];
        const yl = terrainAt(x + nx * w, z + nz * w), yr = terrainAt(x - nx * w, z - nz * w);
        if (yl == null || yr == null) { ok = false; break; }
        let lift = 0.2 + (5 - cls) * 0.02;               // bigger roads a hair above smaller ones where they cross
        if (cls <= 2 && rivers.length) {                 // a main road over a river rises onto a bridge, with piers
          const bl = bridgeLift(x, z);
          if (bl > 0.3) {
            lift += bl;
            if (bl > 2.6 && k % 3 === 0) {
              for (const sd of [-1, 1]) { const px = x + nx * (w - 0.6) * sd, pz = z + nz * (w - 0.6) * sd, py = terrainAt(px, pz); if (py != null && (yl + lift) - py > 2) abox(piers, px, py, pz, 1.4, (yl + lift) - py, 1.4, pierCol); }
              const cy = Math.min(yl, yr) + lift - 0.85; abox(piers, x, cy, z, Math.max(2, Math.abs(nx * w * 2) + 1.4), 0.75, Math.max(2, Math.abs(nz * w * 2) + 1.4), pierCol);
            }
          }
        }
        P.push(x + nx * w, yl + lift, z + nz * w, x - nx * w, yr + lift, z - nz * w);
        U.push(0, along / 10, 1, along / 10);
        if (k) { const i = base + k * 2; I.push(i - 2, i, i - 1, i, i + 1, i - 1); }   // faces up: before this fix roads were culled from above (only the paint showed)
        const lStep = cls <= 1 ? 36 : 45;
        if (cls <= 3 && Math.floor(along / lStep) !== Math.floor(prevAlong / lStep)) {   // lamps every ~36 m on arterials, ~45 m on secondary/tertiary
          const sd = Math.floor(along / lStep) % 2 ? 1 : -1, lx = x + nx * (w + 1.2) * sd, lz = z + nz * (w + 1.2) * sd, ly = terrainAt(lx, lz);
          if (ly != null) { const lh = cls <= 1 ? 9 : 7; lampsHere.push(lx, ly + lh, lz); abox(piers, lx, ly - 0.3, lz, 0.22, lh + 0.3, 0.22, pierCol); abox(piers, lx - nx * 0.45 * sd, ly + lh - 0.08, lz - nz * 0.45 * sd, Math.abs(nx) * 0.95 + 0.36, 0.18, Math.abs(nz) * 0.95 + 0.36, pierCol); }
        }
        if (cls <= 1 && carN < 150 && Math.floor(along / 24) !== Math.floor(prevAlong / 24)) {   // a vehicle in a lane every ~24 m
          const g = Math.floor(along / 24), sd = g % 2 ? 1 : -1, lane = w * 0.45;
          const lx = x + nx * lane * sd, lz = z + nz * lane * sd, ly = terrainAt(lx, lz);
          if (ly != null) { carsHere.push([lx, ly + 0.35, lz, dx * sd, dz * sd, (g + n) % CARCOL.length]); carN++; }
        }
      }
      if (!ok) continue;                               // (terrain not loaded there yet)
      for (const v of P) T.pos.push(v); for (const v of U) T.uv.push(v); for (const v of I) T.idx.push(v); for (const v of lampsHere) lamps.push(v);
      for (const [lx, ly, lz, ax, az, ci] of carsHere) carBox(cars, lx, ly, lz, ax, az, CARCOL[ci]);
    }
    for (const [T, mat] of [[WD, roadWide], [M, roadMajor], [m, roadMinor]]) {
      if (!T.idx.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(T.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T.uv, 2));
      g.setIndex(T.idx); g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.renderOrder = mat === roadMinor ? 1 : 2; c.bld.group.add(mesh);
    }
    if (lamps.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lamps, 3));
      const p = new THREE.Points(g, lampMat); p.renderOrder = 2; c.bld.group.add(p);
    }
    if (cars.pos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(cars.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cars.col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(cars.uv, 2));
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, carMat); c.bld.group.add(mesh);
    }
    if (piers.pos.length) {                              // bridge piers
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(piers.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(piers.col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(piers.uv, 2));
      g.computeVertexNormals();
      c.bld.group.add(new THREE.Mesh(g, matPlain));
    }
  }
  // an axis-aligned box into a vertex-colour geometry (rooftop tanks, penthouses, bridge piers)
  function abox(T, cx, y0, cz, sx, sy, sz, col) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, z0 = cz - sz / 2, z1 = cz + sz / 2, y1 = y0 + sy;
    const V = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]];
    const q = (a, b, cc, d, nx, ny, nz) => { face(T, V[a], V[b], V[cc], [0, 0], [sx / 6, 0], [sx / 6, sy / 6], col, nx, ny, nz); face(T, V[a], V[cc], V[d], [0, 0], [sx / 6, sy / 6], [0, sy / 6], col, nx, ny, nz); };
    q(0, 1, 5, 4, 0, 0, -1); q(1, 2, 6, 5, 1, 0, 0); q(2, 3, 7, 6, 0, 0, 1); q(3, 0, 4, 7, -1, 0, 0); q(4, 5, 6, 7, 0, 1, 0);
  }
  // Runway edge lights (white, every 60 m), threshold/end bars (green / red), from the
  // OpenStreetMap runway: built once the terrain under the runway has loaded.
  function buildRunwayLights() {
    const pos = [], col = [];
    for (const r of W.bIndex.runways) {
      const [ax, az] = toXZ(r.a[0], r.a[1]), [bx, bz] = toXZ(r.b[0], r.b[1]), L = Math.hypot(bx - ax, bz - az);
      if (L < 200 || Math.hypot(ax, az) > 30000) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz, nz = ux, half = r.width / 2 + 1.5;
      for (let d = 0; d <= L + 0.1; d += 60) for (const sd of [-1, 1]) {
        const x = ax + ux * d + nx * half * sd, z = az + uz * d + nz * half * sd, t = terrainAt(x, z);
        if (t == null) return null;
        const caution = L > 1200 && (d < 600 || d > L - 600);
        pos.push(x, t + 0.4, z); col.push(...(caution ? [1, 0.72, 0.16] : [1, 0.95, 0.85]));
      }
      for (const [ex, ez, end] of [[ax, az, 0], [bx, bz, 1]]) {
        const dir = end ? 1 : -1;
        for (let w = -r.width / 2; w <= r.width / 2; w += 3) {
          const t = terrainAt(ex + nx * w, ez + nz * w); if (t == null) return null;
          pos.push(ex + nx * w + ux * dir, t + 0.4, ez + nz * w + uz * dir); col.push(0.2, 1, 0.35);
          pos.push(ex + nx * w - ux * dir, t + 0.4, ez + nz * w - uz * dir); col.push(1, 0.15, 0.1);
        }
        for (let d = 60; d <= 300; d += 60) {
          const ax2 = ex + ux * dir * d, az2 = ez + uz * dir * d, t = terrainAt(ax2, az2);
          if (t != null) { pos.push(ax2, t + 0.8, az2); col.push(1, 0.92, 0.78); }
        }
      }
    }
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const p = new THREE.Points(g, rwMat); p.frustumCulled = false; p.renderOrder = 2; W.group.add(freeze(p)); return p;
  }
  // runway corridors (local metres): no buildings or roads on a real runway / its strip
  function nearRunway(x, z, margin) {
    for (const r of W.rwXZ) {
      const px = x - r.ax, pz = z - r.az, t = Math.max(0, Math.min(r.L, px * r.ux + pz * r.uz));
      if (Math.hypot(px - r.ux * t, pz - r.uz * t) < r.half + margin) return true;
    }
    return false;
  }
  const inPoly = (x, z, pts) => { let s = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) s = !s; } return s; };
  function treeAt(x, z, y) {
    const [lat, lon] = toLatLon(x, z), c = W.chunks.get(`${Math.floor(lon2tx(lon, ZC))}_${Math.floor(lat2ty(lat, ZC))}`);
    if (!c || !c.bld || !c.bld.trees) return null;
    for (const [tx, tz, r, top] of c.bld.trees) if (y < top && Math.abs(x - tx) < r && Math.abs(z - tz) < r && Math.hypot(x - tx, z - tz) < r) return { name: 'a tree', top };
    return null;
  }
  async function loadAptTaxiways(still = () => true) {                 // the airport's taxiway centre lines from the land tiles it covers
    const fr = apt.frame, f = fr.fence, seen = new Set(), lines = [];
    const lls = [[f.u0, f.n0], [f.u1, f.n0], [f.u1, f.n1], [f.u0, f.n1]].map(([u, n]) => toLatLon(fr.ax + fr.ux * u + fr.nx * n, fr.az + fr.uz * u + fr.nz * n));
    const txs = lls.map(l => Math.floor(lon2tx(l[1], ZC))), tys = lls.map(l => Math.floor(lat2ty(l[0], ZC)));
    for (let tx = Math.min(...txs); tx <= Math.max(...txs); tx++) for (let ty = Math.min(...tys); ty <= Math.max(...tys); ty++) {
      const k = `${tx}_${ty}`, buf = await tileData('l', W.bIndex?.landTiles?.[k], k); if (!still()) return; if (!buf) continue;
      const dv = new DataView(buf), nwLon = tx2lon(tx, ZC), nwLat = ty2lat(ty, ZC); let o = 0;
      while (o < buf.byteLength) {
        const cls = dv.getUint8(o), kind = dv.getUint8(o + 1), nn = dv.getUint16(o + 2, true); let p = o + 4; o = p + nn * 4;
        if (cls !== 22 || kind !== 1 || nn < 2) continue;
        const pts = []; for (let q = 0; q < nn; q++, p += 4) pts.push(toXZ(nwLat + dv.getInt16(p + 2, true) / 1e6, nwLon + dv.getInt16(p, true) / 1e6));
        const key = [pts[0], pts.at(-1)].map(([x, z]) => `${Math.round(x / 3)},${Math.round(z / 3)}`).join(';') + nn;
        if (seen.has(key)) continue; seen.add(key); lines.push(pts);
      }
    }
    if (still() && W.on && apt.ok) apt.buildTaxiways(lines);
  }
  function buildingAt(x, z) {
    const [lat, lon] = toLatLon(x, z), c = W.chunks.get(`${Math.floor(lon2tx(lon, ZC))}_${Math.floor(lat2ty(lat, ZC))}`);
    if (!c || !c.bld) return null;
    for (const b of c.bld.list) if (x >= b.minx && x <= b.maxx && z >= b.minz && z <= b.maxz && inPoly(x, z, b.pts)) return b;
    return null;
  }

  // ------------------------------------------------------------------ api ---
  let lastScan = 0, camXZ = [0, 0];
  const api = {
    get on() { return W.on; }, get status() { return W.status; }, get runways() { return W.bIndex?.runways || []; },
    get regionName() { return W.region?.name || ''; },
    // the field moved, or the world switched on: start streaming around lat/lon
    async enable(lat, lon, opts = {}) {
      api.disable();
      const gen = W.gen, still = () => W.on && W.gen === gen;
      Object.assign(W, { on: true, flatten: opts.flatten !== false, rwXZ: [], lat0: lat, lon0: lon, kx: K * Math.cos(lat * Math.PI / 180), ready: false, status: 'Loading terrain…' });
      setDowntownCenters(); W.loading = true;
      W.group.visible = true;
      const e = await elevTile(13, Math.floor(lon2tx(lon, 13)), Math.floor(lat2ty(lat, 13))).p;
      if (!still()) return false;
      if (!e) { W.status = 'offline'; W.on = false; W.group.visible = false; return false; }
      W.e0 = elevAt(lat, lon) ?? 0;
      W.region = REGIONS.find(r => lat >= r.bbox[0] && lat <= r.bbox[2] && lon >= r.bbox[1] && lon <= r.bbox[3]) || null;
      if (W.region) {
        try {
          const get = () => fetch(`world/${W.region.name}/index.json`).catch(() => ({})); let r = await get(); if (!r.ok) r = await get();
          const ix = r.ok ? await r.json() : null;
          if (still() && ix && ix.format === 2) {
            W.bIndex = ix;
            W.rwXZ = (ix.runways || []).map(r => { const [ax, az] = toXZ(r.a[0], r.a[1]), [bx, bz] = toXZ(r.b[0], r.b[1]), L = Math.hypot(bx - ax, bz - az); return { ax, az, ux: L ? (bx - ax) / L : 0, uz: L ? (bz - az) / L : 0, L, half: r.width / 2 }; }).filter(r => r.L > 1);
          }
        } catch { /* buildings are a bonus: terrain still works */ }
        if (!still()) return false;
      }
      if (W.bIndex) {                                   // the airport: graded field, structures, taxiways
        const ok = await apt.setup(W.rwXZ.map(r => ({ ax: r.ax, az: r.az, bx: r.ax + r.ux * r.L, bz: r.az + r.uz * r.L, ux: r.ux, uz: r.uz, L: r.L, half: r.half })), still);
        if (!still()) return false;
        if (ok) {
          // starting on the airfield: make the graded runway under you height 0, so ALT reads 0 on the ground
          const p0 = apt.plane(0, 0); if (apt.weight(0, 0) > 0.5 && Math.abs(p0) < 80) { W.e0 += p0; apt.shift(-p0); }
          apt.build(); loadAptTaxiways(still).catch(() => {});
        }
      }
      runwayDecks();                                    // (the runway you stand on is sharp from the first picture)
      W.loading = false;
      buildFar(still).catch(() => {});
      W.status = ''; return true;
    },
    setNight(k) {
      if (Math.abs(k - night) < 0.01) return; night = k;
      matWin.emissiveIntensity = k * 1.3; matGlass.emissiveIntensity = k * 1.5; apt && apt.setNight(k); cityMat.opacity = k; rwMat.opacity = Math.min(1, k * 1.2); lampMat.opacity = k;
      cityMat.visible = lampMat.visible = rwMat.visible = k > 0.01;   // (by day: not drawn at all, not drawn invisible)
    },
    disable() {
      W.gen++;
      if (rwLights) { W.group.remove(rwLights); rwLights.geometry.dispose(); rwLights = null; }
      apt && apt.dispose();
      if (rwDeck) { W.group.remove(rwDeck); rwDeck.traverse(o => { o.geometry?.dispose(); if (o.material?.map && o.material !== runwayMat) { o.material.map.dispose(); o.material.dispose(); } }); rwDeck = null; }
      rwDone.clear();
      for (const c of [...W.chunks.values()]) dropChunk(c);
      if (W.far) { W.group.remove(W.far); W.far.geometry.dispose(); W.far.material.map?.dispose(); W.far.material.dispose(); W.far = null; }
      W.on = false; W.loading = false; W.ready = false; W.group.visible = false; W.bIndex = null; W.region = null; buildQ.length = 0; lastScan = 0; farUni.uCover.value = 0;
    },
    elevationField: () => W.e0,
    // metres above sea level anywhere (loads the terrain tile; null offline)
    async elevationAt(lat, lon) { await elevTile(13, Math.floor(lon2tx(lon, 13)), Math.floor(lat2ty(lat, 13))).p; return elevAt(lat, lon); },
    // call every frame with the camera position: picks the chunks to stream
    update(cam) {
      if (!W.on || W.loading) return;
      treeTime.value = performance.now() / 1000;
      apt && apt.update(cam, performance.now() / 1000);
      camXZ = [cam.x, cam.z];
      // building work within a per-frame budget: plain jobs run whole, resumable ones (generators) a slice at a time
      for (const t0 = performance.now(); buildQ.length && performance.now() - t0 < 6;) {
        const job = buildQ[0];
        if (typeof job === 'function') { buildQ.shift(); job(); }
        else if (job.next().done) buildQ.shift();
      }
      farUni.uCam.value.set(cam.x, cam.z);
      const now = performance.now();
      if (now - lastScan > 300) {
        lastScan = now;
        const R = radius(), ts = tileSize(), [lat, lon] = toLatLon(cam.x, cam.z);
        const ctx = Math.floor(lon2tx(lon, ZC)), cty = Math.floor(lat2ty(lat, ZC)), n = Math.ceil(R / ts) + 1;
        const want = new Set();
        for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
          const tx = ctx + i, ty = cty + j, [x, z] = toXZ(ty2lat(ty + 0.5, ZC), tx2lon(tx + 0.5, ZC));
          const d = Math.max(0, Math.hypot(x - cam.x, z - cam.z) - ts * 0.7);
          if (d > R) continue;
          const key = `${tx}_${ty}`; want.add(key);
          let c = W.chunks.get(key);
          if (!c) { c = { key, tx, ty, dist: d, res: 0, level: 0 }; W.chunks.set(key, c); }
          c.dist = d;
        }
        for (const c of [...W.chunks.values()]) { if (!want.has(c.key) && c.dist > R * 1.2) dropChunk(c); else { if (c.bld && c.dist > bRadius() * 1.25) dropDetail(c); if (c.lod && c.dist > tRadius() * 1.2) dropLod(c); } }
        // nearest first; anything whose detail should change gets queued
        const todo = [...W.chunks.values()].filter(c => !c.busy && (c.res !== wantRes(c) || c.level !== wantLevel(c) || (W.bIndex && !c.bld && c.dist < bRadius()) || (W.bIndex && !c.bld && !c.lod && c.dist < tRadius())))
          .sort((a, b) => a.dist - b.dist).slice(0, 2);
        for (const c of todo) ensureChunk(c);
        // the far horizon is hidden wherever every nearer chunk is already drawn
        let cover = R;
        for (const c of W.chunks.values()) if (!c.ready) cover = Math.min(cover, c.dist);
        farUni.uCover.value = Math.max(0, cover - ts * 0.2);
        W.ready = cover > 1500;
        if (W.ready && W.bIndex && !rwLights) rwLights = buildRunwayLights();
        runwayDecks();
      }
    },
    get ready() { return W.ready; },
    get debug() { const cs = [...W.chunks.values()]; return { on: W.on, loading: !!W.loading, chunks: cs.length, ready: cs.filter(c => c.ready).length, busy: cs.filter(c => c.busy).length, notReady: cs.filter(c => !c.ready).map(c => Math.round(c.dist)).sort((a, b) => a - b).slice(0, 6), buildQ: buildQ.length, apt: !!(apt && apt.ok) }; },
    // ground (terrain or roof) under x/z, and whether a body at height y just flew into something
    groundAt(x, z, y) {
      const t = terrainAt(x, z) ?? 0;
      const b = buildingAt(x, z);
      const r = b ? { ground: Math.max(t, b.top), terrain: t, roof: b.top, building: b } : { ground: t, terrain: t, roof: null, building: null };
      if (y != null) r.obstacle = (apt && apt.obstacleAt(x, z, y)) || treeAt(x, z, y);   // what you'd hit here at height y
      return r;
    },
    credit: WORLD_CREDIT,
    // the city as a flat map (js/city-map.js), made when somebody asks for it
    get chart() {
      if (!W.on || W.loading || !W.region?.map || !W.bIndex) return null;
      if (W.map?.gen !== W.gen) {
        W.map?.it.dispose(); const r = W.region, h = r.hills[13], jobs = []; for (let x = h[0]; x <= h[2]; x++) for (let y = h[1]; y <= h[3]; y++) jobs.push(elevTile(13, x, y).p);
        W.map = { gen: W.gen, it: createCityMap({ name: r.name, lat0: r.map[0], lon0: r.map[1], toXZ, toLatLon, hills: Promise.all(jobs), height: (a, o) => { const e = elevAt(a, o); return e == null ? null : e - W.e0; }, index: W.bIndex, places: r.places,
          runways: W.bIndex.runways.map(q => ({ a: toXZ(...q.a), b: toXZ(...q.b), half: q.width / 2, name: q.ref ? q.ref.split('/') : [] })) }) };
      }
      return W.map.it.failed ? null : W.map.it;
    },
  };
  return api;
}

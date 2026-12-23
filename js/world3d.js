// world3d.js — the Sim's real 3D world, built here from open data (not someone
// else's 3D map): real terrain heights, satellite imagery draped on that terrain,
// and buildings made from their real OpenStreetMap outlines.
//
//   Terrain:   Terrain Tiles (AWS Open Data, "terrarium" PNG; SRTM, GMTED, ETOPO, …)
//   Imagery:   Esri World Imagery (© Esri, Maxar, Earthstar Geographics)
//   Buildings: © OpenStreetMap contributors (ODbL), baked by tools/make-world.mjs
//              into world/<region>/ (index.json + buildings.bin)
//
// Coordinates are the Sim's: metres from the field (where the aircraft powered up),
// x = west, z = north, y = up, the field's ground = 0. Terrain and imagery stream
// in square chunks (one zoom-15 map tile, ~1.2 km) around the camera, nearest
// first, never blocking a frame. A coarse 57 km "far" terrain gives the horizon
// (Entoto, the hills around Addis). groundAt()/hit() feed the flight physics.
const K = 111320;
const TERRAIN_URL = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
const SAT_URL = (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
const REGIONS = [{ name: 'addis', bbox: [8.93, 38.68, 9.12, 38.86] }];
export const WORLD_CREDIT = 'Terrain: Terrain Tiles (SRTM et al.) · Imagery © Esri, Maxar, Earthstar Geographics · Buildings and roads © OpenStreetMap contributors, Google Open Buildings';

const lon2tx = (lon, z) => (lon + 180) / 360 * 2 ** z;
const lat2ty = (lat, z) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z; };
const tx2lon = (x, z) => x / 2 ** z * 360 - 180;
const ty2lat = (y, z) => { const n = Math.PI - 2 * Math.PI * y / 2 ** z; return Math.atan(Math.sinh(n)) * 180 / Math.PI; };
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function loadImage(url) {
  return new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
}
// a small queue so a hundred tile requests never jam the network or the frame
function limiter(n) {
  let active = 0; const q = [];
  const next = () => { while (active < n && q.length) { const [fn, res] = q.shift(); active++; fn().then(res, () => res(null)).finally(() => { active--; next(); }); } };
  return fn => new Promise(res => { q.push([fn, res]); next(); });
}

export function createWorld(THREE, { scene, renderer, quality = () => 'high' }) {
  const W = {
    on: false, lat0: 0, lon0: 0, e0: 0, kx: K, group: new THREE.Group(), chunks: new Map(), elev: new Map(),
    region: null, bIndex: null, bData: null, far: null, ready: false, coverR: 0, status: '',
  };
  W.group.visible = false; scene.add(W.group);
  const net = limiter(8), cv = document.createElement('canvas'), cx2 = cv.getContext('2d', { willReadFrequently: true });
  const maxAniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;

  // ------------------------------------------------------------- terrain data ---
  function elevTile(z, x, y) {
    const key = `${z}/${x}/${y}`;
    if (!W.elev.has(key)) {
      const p = net(async () => {
        const im = await loadImage(TERRAIN_URL(z, x, y)); if (!im) return null;
        cv.width = cv.height = 256; cx2.drawImage(im, 0, 0);
        const d = cx2.getImageData(0, 0, 256, 256).data, h = new Float32Array(65536);
        for (let i = 0; i < 65536; i++) h[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
        return h;
      });
      const e = { p, h: null }; p.then(h => { e.h = h; }); W.elev.set(key, e);
    }
    return W.elev.get(key);
  }
  // metres above sea level at lat/lon from a loaded tile (null if not loaded yet)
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
  function heightFrom(e, x, z) { return W.flatten ? (e - W.e0) * smooth(90, 220, Math.hypot(x, z)) : e - W.e0; }
  function terrainAt(x, z) {
    const [lat, lon] = toLatLon(x, z); const e = elevAt(lat, lon);
    return e == null ? null : heightFrom(e, x, z);
  }

  // ----------------------------------------------------------------- chunks ---
  const ZC = 15;
  const tileSize = () => 40075016 * Math.cos(W.lat0 * Math.PI / 180) / 2 ** ZC;
  const radius = () => ({ high: 7000, medium: 5000, low: 3200 }[quality()] || 5000);
  const bRadius = () => ({ high: 2600, medium: 1700, low: 1000 }[quality()] || 1700);   // buildings + roads (about a million in Addis: only near you)
  const placeholder = new THREE.MeshStandardMaterial({ color: 0x7a6f55, roughness: 1 });

  function buildTerrainGeo(tx, ty, N) {
    // vertices on the tile's own grid (Mercator), sampled from the zoom-13 elevation tile
    const pos = [], uv = [], idx = [], row = N + 1;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const lon = tx2lon(tx + i / N, ZC), lat = ty2lat(ty + j / N, ZC), [x, z] = toXZ(lat, lon);
      const e = elevAt(lat, lon); pos.push(x, e == null ? 0 : heightFrom(e, x, z), z); uv.push(i / N, 1 - j / N);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * row + i; idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1); }
    // skirts: a 40 m curtain down from every edge hides cracks between chunks of different detail
    const edge = [];
    for (let i = 0; i < N; i++) edge.push(i, i + 1);
    for (let j = 0; j < N; j++) edge.push(j * row + N, (j + 1) * row + N);
    for (let i = N; i > 0; i--) edge.push(N * row + i, N * row + i - 1);
    for (let j = N; j > 0; j--) edge.push(j * row, (j - 1) * row);
    for (let k = 0; k < edge.length; k += 2) {
      const a = edge[k], b = edge[k + 1], base = pos.length / 3;
      pos.push(pos[a * 3], pos[a * 3 + 1] - 40, pos[a * 3 + 2], pos[b * 3], pos[b * 3 + 1] - 40, pos[b * 3 + 2]);
      uv.push(uv[a * 2], uv[a * 2 + 1], uv[b * 2], uv[b * 2 + 1]);
      idx.push(a, base, b, b, base, base + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
  async function imagery(tx, ty, level) {
    const n = 2 ** (level - ZC), c = document.createElement('canvas'); c.width = c.height = 256 * n;
    const g = c.getContext('2d'); g.fillStyle = '#7a6f55'; g.fillRect(0, 0, c.width, c.height);
    let ok = 0;
    await Promise.all([...Array(n * n)].map((_, i) => net(async () => {
      const im = await loadImage(SAT_URL(level, tx * n + (i % n), ty * n + Math.floor(i / n)));
      if (im) { g.drawImage(im, (i % n) * 256, Math.floor(i / n) * 256); ok++; }
    })));
    if (!ok) return null;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  }
  // zoom 18 (a 2048 px texture) only right under you on High; 17 near; coarser further out
  const levelFor = d => { const q = quality(); return q === 'low' ? (d < 700 ? 16 : 15) : q === 'medium' ? (d < 1200 ? 17 : d < 3000 ? 16 : 15) : d < 250 ? 18 : d < 1800 ? 17 : d < 4000 ? 16 : 15; };
  const resFor = d => d < 2600 ? 64 : 32;

  async function ensureChunk(c) {
    if (c.busy) return; c.busy = true;
    try {
      const want = { res: resFor(c.dist), level: levelFor(c.dist) };
      if (!c.mesh || c.res !== want.res) {
        await elevTile(13, c.tx >> 2, c.ty >> 2).p;
        if (!W.chunks.has(c.key)) return;
        const g = buildTerrainGeo(c.tx, c.ty, want.res);
        if (!c.mesh) { c.mesh = new THREE.Mesh(g, placeholder); c.mesh.receiveShadow = true; W.group.add(c.mesh); }
        else { c.mesh.geometry.dispose(); c.mesh.geometry = g; }
        c.res = want.res;
      }
      if (c.level !== want.level) {
        const t = await imagery(c.tx, c.ty, want.level);
        if (!W.chunks.has(c.key)) { if (t) t.dispose(); return; }
        if (t) {
          const old = c.mesh.material;
          c.mesh.material = new THREE.MeshStandardMaterial({ map: t, roughness: 1, metalness: 0 });
          if (old !== placeholder) { old.map?.dispose(); old.dispose(); }
        }
        c.level = want.level;
      }
      if (W.bIndex && c.dist < bRadius() && !c.bld) await loadDetail(c);
      c.ready = true;
    } finally { c.busy = false; }
  }
  function dropChunk(c) {
    if (c.mesh) { W.group.remove(c.mesh); c.mesh.geometry.dispose(); if (c.mesh.material !== placeholder) { c.mesh.material.map?.dispose(); c.mesh.material.dispose(); } }
    dropDetail(c);
    W.chunks.delete(c.key);
  }

  // ------------------------------------------------------------- far terrain ---
  // 3×3 zoom-11 tiles (~57 km) at 1/4 detail, imagery at zoom 12: the horizon. It
  // sits under the streamed chunks and is clipped away where they already are.
  const farUni = { uCam: { value: new THREE.Vector2() }, uCover: { value: 0 } };
  async function buildFar() {
    const Z = 11, cx = Math.floor(lon2tx(W.lon0, Z)), cy = Math.floor(lat2ty(W.lat0, Z));
    await Promise.all([...Array(9)].map((_, i) => elevTile(Z, cx - 1 + (i % 3), cy - 1 + Math.floor(i / 3)).p));
    const N = 3 * 48, pos = [], uv = [], idx = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const lon = tx2lon(cx - 1 + 3 * i / N, Z), lat = ty2lat(cy - 1 + 3 * j / N, Z), [x, z] = toXZ(lat, lon);
      const e = elevAt(lat, lon, Z); pos.push(x, e == null ? 0 : heightFrom(e, x, z) - 6, z); uv.push(i / N, 1 - j / N);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: 0x77705a, roughness: 1 });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, farUni);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorldXZ;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorldXZ = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorldXZ; uniform vec2 uCam; uniform float uCover;')
        .replace('void main() {', 'void main() {\n  if (distance(vWorldXZ.xz, uCam) < uCover) discard;');
    };
    W.far = new THREE.Mesh(g, m); W.far.renderOrder = -1; W.group.add(W.far);
    // its imagery: zoom 12, 6×6 tiles
    const c = document.createElement('canvas'); c.width = c.height = 1536; const gg = c.getContext('2d');
    await Promise.all([...Array(36)].map((_, i) => net(async () => {
      const im = await loadImage(SAT_URL(12, (cx - 1) * 2 + (i % 6), (cy - 1) * 2 + Math.floor(i / 6)));
      if (im) gg.drawImage(im, (i % 6) * 256, Math.floor(i / 6) * 256);
    })));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
    m.map = t; m.color.set(0xffffff); m.needsUpdate = true;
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
      for (let w = 0; w < 8; w++) { const x = w * 64 + 10, y = f * 64 + 18, gr = g.createLinearGradient(0, y, 0, y + 30); gr.addColorStop(0, '#3a4652'); gr.addColorStop(1, '#202830'); g.fillStyle = gr; g.fillRect(x, y, 44, 30); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 2, y + 2, 18, 6); }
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
  const matWin = new THREE.MeshStandardMaterial({ map: winTex, vertexColors: true, roughness: 0.85, emissive: 0xffffff, emissiveMap: winGlow, emissiveIntensity: 0 });
  // night: a light in (most) homes and on bigger roofs, and runway edge lights
  const dotTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c);
  })();
  const cityMat = new THREE.PointsMaterial({ size: 3, sizeAttenuation: false, map: dotTex, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const rwMat = new THREE.PointsMaterial({ size: 4, sizeAttenuation: false, map: dotTex, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const roadTex = (major) => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#4a4c50'; g.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 900; i++) { const v = 55 + Math.random() * 35 | 0; g.fillStyle = `rgba(${v},${v},${v + 3},.5)`; g.fillRect(Math.random() * 64, Math.random() * 256, 1, 1); }
    if (major) { g.fillStyle = 'rgba(235,235,225,.85)'; g.fillRect(2, 0, 2, 256); g.fillRect(60, 0, 2, 256); g.fillRect(31, 0, 2, 120); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t;
  };
  // no depth writes: where roads overlap the later one simply paints over (no flicker); the terrain still hides them
  const roadMat = major => new THREE.MeshStandardMaterial({ map: roadTex(major), roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: major ? -6 : -4 });
  const roadMajor = roadMat(true), roadMinor = roadMat(false);
  const lampMat = new THREE.PointsMaterial({ size: 4, sizeAttenuation: false, map: dotTex, color: 0xffb45c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  let night = 0, rwLights = null;
  const matPlain = new THREE.MeshStandardMaterial({ map: plainTex, vertexColors: true, roughness: 0.8, metalness: 0.05 });
  const ROOF = [0x8a9299, 0x7d8790, 0x9aa1a4, 0x6f5a4b, 0x8b4b3a, 0x52708a, 0x6c7d5c, 0xa7a9a6];   // corrugated: zinc, rusty, painted
  const WALL = [0xe8e1d2, 0xd9cfbd, 0xcfc8bb, 0xe9e6df, 0xc9b9a3, 0xdcd3c3, 0xbfc4c6];

  // a tile's buildings and roads: its own small files (world/<region>/b/ and r/)
  async function loadDetail(c) {
    c.bld = { group: new THREE.Group(), list: [] };
    const k = `${c.tx}_${c.ty}`, base = `world/${W.region.name}`;
    const get = async (dir, n) => { if (!n) return null; try { const r = await fetch(`${base}/${dir}/${k}.bin`); return r.ok ? await r.arrayBuffer() : null; } catch { return null; } };
    const [b, r] = await Promise.all([get('b', W.bIndex.tiles[k]), get('r', W.bIndex.roadTiles?.[k])]);
    // the heavy part (thousands of outlines -> one mesh) waits its turn: one job per frame
    const bld = c.bld;
    if (r) buildQ.push(() => { if (c.bld === bld && W.chunks.has(c.key)) buildRoads(c, r, W.bIndex.roadTiles[k]); });
    if (b) buildQ.push(() => { if (c.bld === bld && W.chunks.has(c.key)) buildBuildings(c, b, W.bIndex.tiles[k]); });
    buildQ.push(() => { if (c.bld === bld && W.chunks.has(c.key)) W.group.add(bld.group); });
  }
  const buildQ = [];
  function dropDetail(c) { if (!c.bld) return; W.group.remove(c.bld.group); c.bld.group.traverse(o => o.geometry?.dispose()); c.bld = null; }
  // one triangle, wound so it faces (nx, ny, nz): buildings are one-sided (half the drawing work)
  function face(T, a, b, d, ua, ub, ud, cc, nx, ny, nz) {
    const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], fx = d[0] - a[0], fy = d[1] - a[1], fz = d[2] - a[2];
    const cx = ey * fz - ez * fy, cy = ez * fx - ex * fz, cz = ex * fy - ey * fx;
    if (cx * nx + cy * ny + cz * nz < 0) { [b, d] = [d, b]; [ub, ud] = [ud, ub]; }
    for (const [p, u] of [[a, ua], [b, ub], [d, ud]]) { T.pos.push(p[0], p[1], p[2]); T.col.push(cc.r, cc.g, cc.b); T.uv.push(u[0], u[1]); }
  }
  function buildBuildings(c, buf, count) {
    const nwLon = tx2lon(c.tx, ZC), nwLat = ty2lat(c.ty, ZC), dv = new DataView(buf), ent = [0, count];
    const A = { pos: [], col: [], uv: [] }, B = { pos: [], col: [], uv: [] }, col = new THREE.Color(), lp = [], lc = [];
    const push = (T, p, cc, u) => { T.pos.push(...p); T.col.push(cc.r, cc.g, cc.b); T.uv.push(...u); };
    let o = ent[0];
    for (let n = 0; n < ent[1]; n++) {
      const nv = dv.getUint8(o), kind = dv.getUint8(o + 1) & 0x7f, h = dv.getUint16(o + 2, true) / 10; o += 4;   // (0x80 = from Google Open Buildings)
      let pts = [];
      for (let k = 0; k < nv; k++, o += 4) pts.push(toXZ(nwLat + dv.getInt16(o + 2, true) / 1e6, nwLon + dv.getInt16(o, true) / 1e6));
      let ar = 0; for (let k = 0; k < nv; k++) { const a = pts[k], b = pts[(k + 1) % nv]; ar += a[0] * b[1] - b[0] * a[1]; }
      if (ar < 0) pts.reverse();                       // counter-clockwise seen from above (x = west, z = north)
      const cx = pts.reduce((a, p) => a + p[0], 0) / nv, cz = pts.reduce((a, p) => a + p[1], 0) / nv;
      if (Math.hypot(cx, cz) < 160 || nearRunway(cx, cz, 70)) continue;   // keep the field and the runways clear
      let base = Infinity, hiT = -Infinity; for (const [x, z] of pts) { const t = terrainAt(x, z); if (t != null) { base = Math.min(base, t); hiT = Math.max(hiT, t); } }
      if (!isFinite(base)) { base = 0; hiT = 0; }
      // on a slope: walls reach 4 m below the lowest corner, the roof stands h above the highest
      const top = Math.max(base + h, hiT + Math.min(h, 2.6)), b0 = base - 4, seed = (pts[0][0] * 13.1 + pts[0][1] * 7.7) | 0, rnd = k => ((Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
      const tall = h > 6.5 || kind === 1 || kind === 2, T = tall ? A : B;
      if (rnd(9) < 0.8) {                               // its light at night (a lamp by the door, a lit roof)
        const warm = rnd(8) < 0.75;
        lp.push(cx, top + 0.6, cz); lc.push(1, warm ? 0.78 : 0.95, warm ? 0.48 : 0.9);
      }
      col.setHex(WALL[(rnd(1) * WALL.length) | 0]).multiplyScalar(0.92 + rnd(2) * 0.12);
      let along = 0;
      for (let k = 0; k < nv; k++) {                    // walls, facing out
        const [x1, z1] = pts[k], [x2, z2] = pts[(k + 1) % nv], len = Math.hypot(x2 - x1, z2 - z1);
        const u0 = along / FW, u1 = (along + len) / FW, vb = (b0 - base) / FH, v1 = (top - base + 1) / FH; along += len;
        const ox = (x1 + x2) / 2 - cx, oz = (z1 + z2) / 2 - cz;
        face(T, [x1, b0, z1], [x2, b0, z2], [x2, top, z2], [u0, vb], [u1, vb], [u1, v1], col, ox, 0, oz);
        face(T, [x1, b0, z1], [x2, top, z2], [x1, top, z1], [u0, vb], [u1, v1], [u0, v1], col, ox, 0, oz);
      }
      const roofC = new THREE.Color(tall ? 0x9b9a95 : ROOF[(rnd(3) * ROOF.length) | 0]).multiplyScalar(0.9 + rnd(4) * 0.15);
      const lens = pts.map((p, k) => Math.hypot(pts[(k + 1) % nv][0] - p[0], pts[(k + 1) % nv][1] - p[1]));
      const bb = { minx: Math.min(...pts.map(p => p[0])), maxx: Math.max(...pts.map(p => p[0])), minz: Math.min(...pts.map(p => p[1])), maxz: Math.max(...pts.map(p => p[1])) };
      if (nv === 4 && !tall && kind !== 3) {          // pitched roof along the long side
        const k0 = lens[0] + lens[2] >= lens[1] + lens[3] ? 0 : 1, P = i => pts[(k0 + i) % 4];
        const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const r1 = mid(P(0), P(3)), r2 = mid(P(1), P(2)), rise = Math.min(1.6, Math.min(lens[1 - k0], lens[3 - k0]) * 0.28), ry = top + rise;
        for (const [a, b, ra, rb] of [[P(0), P(1), r1, r2], [P(2), P(3), r2, r1]]) {   // two slopes, facing up and out
          const ox = (a[0] + b[0]) / 2 - cx, oz = (a[1] + b[1]) / 2 - cz;
          face(B, [a[0], top, a[1]], [b[0], top, b[1]], [rb[0], ry, rb[1]], [0, 0], [1, 0], [1, 1], roofC, ox, 2, oz);
          face(B, [a[0], top, a[1]], [rb[0], ry, rb[1]], [ra[0], ry, ra[1]], [0, 0], [1, 1], [0, 1], roofC, ox, 2, oz);
        }
        for (const [a, b, r] of [[P(1), P(2), r2], [P(3), P(0), r1]])   // gable ends (wall colour)
          face(B, [a[0], top, a[1]], [b[0], top, b[1]], [r[0], ry, r[1]], [0, 0], [1, 0], [0.5, 0.4], col, r[0] - cx, 0, r[1] - cz);
        c.bld.list.push({ pts, top: ry, base, ...bb });
        continue;
      }
      const tri = THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, -z)), []);
      for (const [a, b, d] of tri) face(B, [pts[a][0], top, pts[a][1]], [pts[b][0], top, pts[b][1]], [pts[d][0], top, pts[d][1]],
        [pts[a][0] / 8, pts[a][1] / 8], [pts[b][0] / 8, pts[b][1] / 8], [pts[d][0] / 8, pts[d][1] / 8], roofC, 0, 1, 0);
      c.bld.list.push({ pts, top, base, ...bb });
    }
    for (const [T, m] of [[A, matWin], [B, matPlain]]) {
      if (!T.pos.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(T.pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(T.col, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(T.uv, 2));
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; c.bld.group.add(mesh);   // (no shadow casting: a city's worth of triangles twice a frame)
    }
    if (lp.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
      const pts = new THREE.Points(g, cityMat); pts.renderOrder = 2; c.bld.group.add(pts);
    }
  }
  // Roads: asphalt ribbons laid on the terrain (main roads with lane markings), and
  // street lamps along the bigger roads (lit at night).
  const ROAD_W = [16, 12, 10, 8, 6, 4];
  function buildRoads(c, buf, count) {
    const nwLon = tx2lon(c.tx, ZC), nwLat = ty2lat(c.ty, ZC), dv = new DataView(buf);
    const M = { pos: [], uv: [], idx: [] }, m = { pos: [], uv: [], idx: [] }, lamps = [];
    let o = 0;
    for (let n = 0; n < count; n++) {
      const cls = dv.getUint8(o), np = dv.getUint16(o + 2, true); o += 4;
      const raw = [];
      for (let k = 0; k < np; k++, o += 4) raw.push(toXZ(nwLat + dv.getInt16(o + 2, true) / 1e6, nwLon + dv.getInt16(o, true) / 1e6));
      // points every ≤ 12 m so the road follows the ground
      const pts = [raw[0]];
      for (let k = 1; k < raw.length; k++) {
        const [x0, z0] = raw[k - 1], [x1, z1] = raw[k], L = Math.hypot(x1 - x0, z1 - z0), steps = Math.max(1, Math.ceil(L / 12));
        for (let q = 1; q <= steps; q++) pts.push([x0 + (x1 - x0) * q / steps, z0 + (z1 - z0) * q / steps]);
      }
      if (pts.length < 2 || pts.some(([x, z]) => nearRunway(x, z, 90))) continue;   // (airport service roads would cross the runway)
      const T = cls <= 2 ? M : m, w = ROAD_W[cls] / 2, base = T.pos.length / 3, P = [], U = [], I = [], lampsHere = [];
      let along = 0, ok = true;
      for (let k = 0; k < pts.length; k++) {
        const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
        let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
        if (k) along += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
        const nx = -dz, nz = dx, [x, z] = pts[k];
        const yl = terrainAt(x + nx * w, z + nz * w), yr = terrainAt(x - nx * w, z - nz * w);
        if (yl == null || yr == null) { ok = false; break; }
        const lift = 0.2 + (5 - cls) * 0.02;             // bigger roads a hair above smaller ones where they cross
        P.push(x + nx * w, yl + lift, z + nz * w, x - nx * w, yr + lift, z - nz * w);
        U.push(0, along / 10, 1, along / 10);
        if (k) { const i = base + k * 2; I.push(i - 2, i - 1, i, i, i - 1, i + 1); }
        if (cls <= 3 && Math.floor(along / 45) !== Math.floor((along - 12.01) / 45)) {   // a lamp every ~45 m, alternate sides
          const sd = Math.floor(along / 45) % 2 ? 1 : -1, lx = x + nx * (w + 1.2) * sd, lz = z + nz * (w + 1.2) * sd, ly = terrainAt(lx, lz);
          if (ly != null) lampsHere.push(lx, ly + 7, lz);
        }
      }
      if (!ok) continue;                               // (terrain not loaded there yet)
      for (const v of P) T.pos.push(v); for (const v of U) T.uv.push(v); for (const v of I) T.idx.push(v); for (const v of lampsHere) lamps.push(v);
    }
    for (const [T, mat] of [[M, roadMajor], [m, roadMinor]]) {
      if (!T.idx.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(T.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T.uv, 2));
      g.setIndex(T.idx); g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.renderOrder = mat === roadMajor ? 2 : 1; c.bld.group.add(mesh);
    }
    if (lamps.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lamps, 3));
      const p = new THREE.Points(g, lampMat); p.renderOrder = 2; c.bld.group.add(p);
    }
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
        pos.push(x, t + 0.4, z); col.push(1, 0.95, 0.85);
      }
      for (const [ex, ez, end] of [[ax, az, 0], [bx, bz, 1]]) for (let w = -r.width / 2; w <= r.width / 2; w += 3) {
        const t = terrainAt(ex + nx * w, ez + nz * w); if (t == null) return null;
        pos.push(ex + nx * w - ux * (end ? -1 : 1), t + 0.4, ez + nz * w - uz * (end ? -1 : 1)); col.push(0.2, 1, 0.35);
        pos.push(ex + nx * w + ux * (end ? -1 : 1), t + 0.4, ez + nz * w + uz * (end ? -1 : 1)); col.push(1, 0.15, 0.1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const p = new THREE.Points(g, rwMat); p.frustumCulled = false; p.renderOrder = 2; W.group.add(p); return p;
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
      Object.assign(W, { on: true, flatten: opts.flatten !== false, rwXZ: [], lat0: lat, lon0: lon, kx: K * Math.cos(lat * Math.PI / 180), ready: false, status: 'Loading terrain…' });
      W.group.visible = true;
      const e = await elevTile(13, Math.floor(lon2tx(lon, 13)), Math.floor(lat2ty(lat, 13))).p;
      if (!W.on || W.lat0 !== lat) return false;
      if (!e) { W.status = 'offline'; W.on = false; W.group.visible = false; return false; }
      W.e0 = elevAt(lat, lon) ?? 0;
      W.region = REGIONS.find(r => lat >= r.bbox[0] && lat <= r.bbox[2] && lon >= r.bbox[1] && lon <= r.bbox[3]) || null;
      if (W.region) {
        try {
          const ix = await fetch(`world/${W.region.name}/index.json`).then(r => r.json());
          if (W.on && W.lat0 === lat && ix.format === 2) {
            W.bIndex = ix;
            W.rwXZ = (ix.runways || []).map(r => { const [ax, az] = toXZ(r.a[0], r.a[1]), [bx, bz] = toXZ(r.b[0], r.b[1]), L = Math.hypot(bx - ax, bz - az); return { ax, az, ux: (bx - ax) / L, uz: (bz - az) / L, L, half: r.width / 2 }; });
          }
        } catch { /* buildings are a bonus: terrain still works */ }
      }
      buildFar().catch(() => {});
      W.status = ''; return true;
    },
    setNight(k) {
      if (Math.abs(k - night) < 0.01) return; night = k;
      matWin.emissiveIntensity = k * 1.3; cityMat.opacity = k; rwMat.opacity = Math.min(1, k * 1.2); lampMat.opacity = k;
    },
    disable() {
      if (rwLights) { W.group.remove(rwLights); rwLights.geometry.dispose(); rwLights = null; }
      for (const c of [...W.chunks.values()]) dropChunk(c);
      if (W.far) { W.group.remove(W.far); W.far.geometry.dispose(); W.far.material.map?.dispose(); W.far.material.dispose(); W.far = null; }
      W.on = false; W.group.visible = false; W.bIndex = null; W.region = null; buildQ.length = 0;
    },
    elevationField: () => W.e0,
    // metres above sea level anywhere (loads the terrain tile; null offline)
    async elevationAt(lat, lon) { await elevTile(13, Math.floor(lon2tx(lon, 13)), Math.floor(lat2ty(lat, 13))).p; return elevAt(lat, lon); },
    // call every frame with the camera position: picks the chunks to stream
    update(cam) {
      if (!W.on) return;
      camXZ = [cam.x, cam.z];
      if (buildQ.length) buildQ.shift()();               // one heavy build per frame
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
        for (const c of [...W.chunks.values()]) { if (!want.has(c.key) && c.dist > R * 1.2) dropChunk(c); else if (c.bld && c.dist > bRadius() * 1.25) dropDetail(c); }
        // nearest first; anything whose detail should change gets queued
        const todo = [...W.chunks.values()].filter(c => !c.busy && (c.res !== resFor(c.dist) || c.level !== levelFor(c.dist) || (W.bIndex && !c.bld && c.dist < bRadius())))
          .sort((a, b) => a.dist - b.dist).slice(0, 2);
        for (const c of todo) ensureChunk(c);
        // the far horizon is hidden wherever every nearer chunk is already drawn
        let cover = R;
        for (const c of W.chunks.values()) if (!c.ready) cover = Math.min(cover, c.dist);
        farUni.uCover.value = Math.max(0, cover - ts * 0.2);
        W.ready = cover > 1500;
        if (W.ready && W.bIndex && !rwLights) rwLights = buildRunwayLights();
      }
    },
    get ready() { return W.ready; },
    // ground (terrain or roof) under x/z, and whether a body at height y just flew into something
    groundAt(x, z) {
      const t = terrainAt(x, z) ?? 0;
      const b = buildingAt(x, z);
      return b ? { ground: Math.max(t, b.top), terrain: t, roof: b.top, building: b } : { ground: t, terrain: t, roof: null, building: null };
    },
    credit: WORLD_CREDIT,
  };
  return api;
}

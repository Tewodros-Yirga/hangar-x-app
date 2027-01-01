// city-map.js — the map of a real region (Addis) for js/sim-map.js. An overview file (tools/make-city-map.mjs) is enough from far away;
// close up, every street and building is drawn once per 1.2 km tile into a small picture, one tile at a time, and then only copied.
const HALF = 13000, N = 520, Z = 15, K = 111320, PX = 512, MOST = 48;
const lon = x => x / 2 ** Z * 360 - 180, lat = y => Math.atan(Math.sinh(Math.PI - 2 * Math.PI * y / 2 ** Z)) * 180 / Math.PI, tx = o => (o + 180) / 360 * 2 ** Z, ty = a => { const r = a * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** Z; };
const AREA = { 0: '#2f5130', 1: '#4f7a4a', 2: '#7c7f4c', 3: '#57693f', 6: '#77736e', 7: '#265c82', 8: '#3c6a66', 9: '#8b7c60', 11: '#7c828b' }, ROAD = { 0: '#e8b64c', 1: '#e8b64c', 2: '#e6e2d6', 3: '#d5cfbe' }, WIDE = { 0: 22, 1: 15, 2: 10.5, 3: 10.5 };
const STOPS = [[-250, 92, 98, 66], [-40, 122, 116, 82], [120, 128, 118, 86], [320, 108, 106, 72], [650, 84, 98, 64], [1100, 126, 124, 112]];

// env: { name, lat0, lon0 (the region's center), toXZ, toLatLon, height(lat, lon) -> meters above the field or null, hills: Promise, runways, places, index }
export function createCityMap(env) {
  const [cx, cz] = env.toXZ(env.lat0, env.lon0), kx = K * Math.cos(env.lat0 * Math.PI / 180), shapes = []; let dens = null, busy = 0, dead = false; const T = new Map(), c = { failed: false, ready: false, rev: 0 };
  const unzip = async u => { const r = await fetch(u); if (!r.ok || !r.body) throw new Error(`HTTP ${r.status} ${u}`); return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); };
  Promise.all([unzip(`world/${env.name}/city.bin`), env.hills]).then(([b]) => {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), m = v.getUint32(0, true), f = 2 * HALF / 65535; let o = 4;
    for (let i = 0; i < m; i++) { const n = v.getUint16(o + 2, true), p = new Float32Array(n * 2), s = { c: b[o], k: b[o + 1], p, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 }; o += 4; for (let j = 0; j < n; j++, o += 4) { const [x, z] = env.toXZ(env.lat0 + (v.getUint16(o + 2, true) * f - HALF) / K, env.lon0 + (v.getUint16(o, true) * f - HALF) / kx); p[j * 2] = x; p[j * 2 + 1] = z; s.x0 = Math.min(s.x0, x); s.x1 = Math.max(s.x1, x); s.z0 = Math.min(s.z0, z); s.z1 = Math.max(s.z1, z); } shapes.push(s); }
    dens = b.subarray(o); c.ready = true;
  }).catch(e => { console.warn('city map:', e.message); c.failed = true; });

  // one tile's streets and buildings as a picture (north up)
  async function load(x, y) {
    const key = `${x}_${y}`, t = { cv: null, used: performance.now() }; T.set(key, t); busy++;
    try {
      const get = async (d, has) => { if (!has) return null; const r = await fetch(`world/${env.name}/${d}/${key}.bin`); if (!r.ok) throw new Error(r.status); return new DataView(await r.arrayBuffer()); }, [b, r] = await Promise.all([get('b', env.index.tiles[key]), get('r', env.index.roadTiles[key])]); if (dead) return;
      const cv = document.createElement('canvas'); cv.width = cv.height = PX; const g = cv.getContext('2d'), sx = PX / ((lon(x + 1) - lon(x)) * 1e6), sy = PX / ((lat(y) - lat(y + 1)) * 1e6), m = PX / ((lat(y) - lat(y + 1)) * K); g.lineJoin = g.lineCap = 'round';
      if (r) { const by = {}; for (let o = 0; o < r.byteLength;) { const k = r.getUint8(o), n = r.getUint16(o + 2, true), p = by[k] ||= new Path2D(); o += 4; for (let i = 0; i < n; i++, o += 4) p[i ? 'lineTo' : 'moveTo'](r.getInt16(o, true) * sx, -r.getInt16(o + 2, true) * sy); } for (const [k, w, col] of [[5, 4.5, '#a8a498'], [4, 7, '#cfccc4']]) if (by[k]) { g.strokeStyle = col; g.lineWidth = Math.max(1.2, w * m); g.stroke(by[k]); } }
      if (b) { const A = [new Path2D(), new Path2D(), new Path2D()]; for (let o = 0; o < b.byteLength;) { const n = b.getUint8(o), h = b.getUint16(o + 2, true) / 10, p = A[h > 25 ? 2 : h > 9 ? 1 : 0]; o += 4; for (let i = 0; i < n; i++, o += 4) p[i ? 'lineTo' : 'moveTo'](b.getInt16(o, true) * sx, -b.getInt16(o + 2, true) * sy); p.closePath(); } g.strokeStyle = 'rgba(30,28,26,.55)'; g.lineWidth = .7; A.forEach((p, i) => { g.fillStyle = ['#a39a8c', '#b9b3a8', '#dcdad4'][i]; g.fill(p); g.stroke(p); }); }
      t.cv = cv; c.rev++;
    } catch { T.delete(key); t.bad = true; } finally { busy--; }
  }
  return Object.assign(c, {
    kind: env.name, map: c, cx, cz, runways: env.runways, routeKey: 'hx.simRoute.' + env.name, all: [cx, cz, 11500],
    enc: p => { const [a, o] = env.toLatLon(p.x, p.z); return { a: +a.toFixed(6), o: +o.toFixed(6) }; }, dec: q => { const [x, z] = env.toXZ(q.a, q.o); return { x, z }; },
    height(x, z) { const [a, o] = env.toLatLon(x, z); return env.height(a, o) ?? 0; },
    color(h, x, z, out) { let k = 0; while (k < STOPS.length - 2 && h > STOPS[k + 1][0]) k++; const A = STOPS[k], B = STOPS[k + 1], t = Math.max(0, Math.min(1, (h - A[0]) / (B[0] - A[0]))), i = Math.floor((cx + HALF - x) / 50), j = Math.floor((cz + HALF - z) / 50), d = i >= 0 && j >= 0 && i < N && j < N ? Math.min(1, dens[j * N + i] / 150) * .8 : 0; for (let q = 0; q < 3; q++) out[q] = (A[q + 1] + (B[q + 1] - A[q + 1]) * t) * (1 - d) + [150, 143, 133][q] * d; },
    dispose() { dead = true; T.clear(); },
    // everything that stands still, north up; v: { px, py, ppm, W, H, x, z (the middle) }
    paint(g, v) {
      const { px, py, ppm, W, H } = v, x1 = v.x + W / 2 / ppm, x0 = v.x - W / 2 / ppm, z0 = v.z - H / 2 / ppm, z1 = v.z + H / 2 / ppm, L = shapes.filter(s => s.x1 > x0 && s.x0 < x1 && s.z1 > z0 && s.z0 < z1), path = s => { const p = s.p; g.beginPath(); g.moveTo(px(p[0]), py(p[1])); for (let i = 2; i < p.length; i += 2) g.lineTo(px(p[i]), py(p[i + 1])); };
      for (const k of [2, 3, 9, 6, 1, 0, 8, 7]) for (const s of L) if (s.k === 1 && s.c === k) { g.fillStyle = AREA[k]; g.globalAlpha = k === 6 ? .5 : .85; path(s); g.fill(); } g.globalAlpha = 1;
      for (const s of L) if (s.k === 2 && (s.c === 20 || (s.c === 21 && ppm > .03))) { g.strokeStyle = '#2f6d98'; g.lineWidth = Math.max(s.c === 20 ? 1.3 : .8, (s.c === 20 ? 9 : 4) * ppm); path(s); g.stroke(); }
      const [a1, o0] = env.toLatLon(x1, z1), [a0, o1] = env.toLatLon(x0, z0), X0 = Math.floor(tx(o0)), X1 = Math.floor(tx(o1)), Y0 = Math.floor(ty(a1)), Y1 = Math.floor(ty(a0)), want = [];
      if ((X1 - X0 + 1) * (Y1 - Y0 + 1) <= MOST) for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const key = `${x}_${y}`, t = T.get(key); if (!env.index.tiles[key] && !env.index.roadTiles[key]) continue; if (t) { t.used = performance.now(); if (t.cv) { const [a, b] = env.toXZ(lat(y), lon(x)), [c2, d] = env.toXZ(lat(y + 1), lon(x + 1)); g.drawImage(t.cv, px(a), py(b), px(c2) - px(a), py(d) - py(b)); } } else want.push([x, y, Math.hypot(x + .5 - (tx(o0) + tx(o1)) / 2, y + .5 - (ty(a0) + ty(a1)) / 2)]); }
      c.want = want.sort((p, q) => p[2] - q[2]);
      for (const k of [3, 2, 1, 0]) for (const pass of [0, 1]) { const w = Math.max(k > 1 ? 1 : 1.7, WIDE[k] * ppm); if (!pass && w < 2.2) continue; g.strokeStyle = pass ? ROAD[k] : 'rgba(20,24,28,.75)'; g.lineWidth = pass ? w : w + 1.6; for (const s of L) if (s.k === 0 && s.c === k) { path(s); g.stroke(); } }
      for (const s of L) if (s.k === 1 && s.c === 11) { g.fillStyle = AREA[11]; path(s); g.fill(); } for (const s of L) if (s.k === 2 && s.c === 22) { g.strokeStyle = '#7c828b'; g.lineWidth = Math.max(1, 23 * ppm); path(s); g.stroke(); }
    },
    places: env.places.map(([t, a, o, k]) => { const [x, z] = env.toXZ(a, o); return [t, x, z, k]; }),
    step() {                                                            // a few downloads at a time; the oldest pictures go first when there are too many
      while (c.want?.length && busy < 3) { const [x, y] = c.want.shift(); if (!T.has(`${x}_${y}`)) load(x, y); }
      if (T.size > MOST + 16) { const old = [...T].filter(q => q[1].cv).sort((p, q) => p[1].used - q[1].used).slice(0, T.size - MOST); for (const [k, t] of old) { t.cv.width = 0; T.delete(k); } }
    },
  });
}

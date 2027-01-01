// sim-map.js — the Sim's moving map of Hangar-X Valley (and of Addis, drawn by js/city-map.js): hills with shade, water, woods, streets, buildings, the airport and
// everything that is flying. Drawn from the same data as the 3D world (nothing is downloaded). North is up; the world's x points west.
//   createSimMap({ canvas, big, state, chart, ... }) -> { draw(), zoom(f), openBig(), target }
import * as G from './worldgen/ground.js';
import { HANGAR } from './worldgen/atc.js';
import { RESORT } from './worldgen/coast.js';

const VALLEY = { cx: 0, cz: 0, routeKey: 'hx.simRoute', all: [600, -2300, 9900] };      // what js/city-map.js says for a real region
const Y = '#f1ab15', F = 'Rajdhani, system-ui, sans-serif', X0 = -13000, Z0 = -13000, C = 26, NP = 1000;      // the ground picture: 26 km square, 26 m per dot
const PLACES = [['Airport', 95, 830, 1], ['City center', G.CITY.x, G.CITY.z, 1], ['Seaside town', RESORT.x, RESORT.z + 350, 1], ['Lake', G.valleyX(-5000), -5000, 0], ['Sea', 700, -10900, 0], ['Hangar', HANGAR.x - 40, HANGAR.z, 2], ['Helipad', G.HELIPAD.x, G.HELIPAD.z, 2], ...G.FALLS.map(f => ['Waterfall', f[0], f[1], 3])];
const MOST = 20;                                                     // marks in one route
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), say = m => (m >= 1000 ? `${(m / 1000).toFixed(m < 9950 ? 1 : 0)} km` : `${Math.round(m)} m`);

// ---- the ground picture, made a few rows at a time so the flight never stutters
function groundPicture(d) {
  const cv = document.createElement('canvas'); cv.width = cv.height = NP; const g = cv.getContext('2d'), im = g.createImageData(NP, 1), H = new Float32Array(NP * 2); let row = 0;
  const city = d.kind, cx = d.cx || 0, cz = d.cz || 0, rgb = [0, 0, 0], at = city ? (i, j) => d.height(cx - X0 - (i + .5) * C, cz - Z0 - (j + .5) * C) : (i, j) => d.ground.grid(-(X0 + (i + .5) * C), -Z0 - (j + .5) * C);
  const stops = [[-60, 58, 84, 56], [30, 74, 98, 62], [220, 104, 112, 74], [520, 122, 114, 92], [950, 138, 136, 132], [1500, 226, 232, 238], [4000, 246, 249, 252]];
  function line(j) {
    if (j === 0) for (let i = 0; i < NP; i++) H[i] = at(i, 0);
    for (let i = 0; i < NP; i++) H[NP + i] = at(i, j + 1);
    for (let i = 0; i < NP; i++) {
      const h = H[i], x = -(X0 + (i + .5) * C), z = -Z0 - (j + .5) * C, o = i * 4; let r, q, b;
      if (city) { d.color(h, cx + x, cz + z, rgb); const s = clamp(1 + ((H[Math.min(NP - 1, i + 1)] - h) - (h - H[NP + i])) / C * 1.1, .42, 1.5); im.data[o] = rgb[0] * s; im.data[o + 1] = rgb[1] * s; im.data[o + 2] = rgb[2] * s; im.data[o + 3] = 255; continue; }
      const wet = (z < G.LAKE.z1 + 300 && G.lakeIn(x, z) > 0) || (h < 400 && G.riverDist(x, z) < G.riverHalf(z));      // (the height grid has no sea floor: ask for the water itself)
      if (wet) { r = 38; q = 92; b = 130; } else {
        let k = 0; while (k < stops.length - 2 && h > stops[k + 1][0]) k++; const A = stops[k], B = stops[k + 1], t = clamp((h - A[0]) / (B[0] - A[0]), 0, 1); r = A[1] + (B[1] - A[1]) * t; q = A[2] + (B[2] - A[2]) * t; b = A[3] + (B[3] - A[3]) * t;
        const m = d.maskAt(x, z), w = clamp(m.forest, 0, 1) * .55, n = clamp(m.town, 0, 1) * .6; r += (38 - r) * w; q += (72 - q) * w; b += (44 - b) * w; r += (128 - r) * n; q += (126 - q) * n; b += (122 - b) * n;
        const s = clamp(1 + ((H[Math.min(NP - 1, i + 1)] - h) - (h - H[NP + i])) / C * .75, .42, 1.5); r *= s; q *= s; b *= s;      // light from the north-west, as on paper maps
      }
      im.data[o] = r; im.data[o + 1] = q; im.data[o + 2] = b; im.data[o + 3] = 255;
    }
    g.putImageData(im, 0, j); H.copyWithin(0, NP);
  }
  return { cv, get done() { return row >= NP; }, get row() { return row; }, step(ms) { const t = performance.now(); while (row < NP && performance.now() - t < ms) line(row++); } };
}

// (distances are shown in the aircraft's own meters: a model flies in model meters, state().P times smaller than the world)
export function createSimMap({ canvas, state, data, UI, pause }) {
  let pic = null, src = null, half = 900, pts = [], at = 0, best = Infinity, repaintAt = 0, rev = 0; try { half = clamp(+localStorage.getItem('hx.simMapHalf') || 900, 150, 12000); } catch { /* private mode */ }
  const world = () => (src?.kind ? src : VALLEY);
  // every world has its own route
  function loadRoute() { const w = world(); pts = []; at = 0; best = Infinity; try { const r = JSON.parse(localStorage.getItem(w.routeKey) || '[]'); if (Array.isArray(r)) pts = r.map(p => (w.dec ? w.dec(p) : { x: p.x, z: p.z })).filter(p => Number.isFinite(p?.x) && Number.isFinite(p?.z)).slice(0, MOST); } catch { /* none saved */ } }
  const small = layerOf(canvas);
  function layerOf(cv) { return { cv, key: '', off: document.createElement('canvas'), ox: 0, oz: 0 }; }

  // roads, runways, buildings and names for one part of the world: drawn once, then only shifted until you leave it
  function paint(L, w, h, dpr, x, z, ppm) {
    const mx = Math.round(w * .3), my = Math.round(h * .3), W = w + mx * 2, H = h + my * 2, cv = L.off, d = src; if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#26333c'; g.fillRect(0, 0, W, H); L.ox = x; L.oz = z; L.mx = mx; L.my = my;
    const px = a => W / 2 + (x - a) * ppm, py = b => H / 2 - (b - z) * ppm, near = (a, b, m) => { const u = px(a), v = py(b); return u > -m && v > -m && u < W + m && v < H + m; };
    g.imageSmoothingQuality = 'high'; if (pic) g.drawImage(pic.cv, px(world().cx - X0), py(world().cz - Z0), NP * C * ppm, NP * C * ppm); g.lineJoin = 'round'; g.lineCap = 'round';
    if (d.kind) { if (d.ready) { d.paint(g, { px, py, ppm, W, H, x, z }); cityRunways(g, d, px, py, ppm); } names(g, d.places, px, py, ppm, near); return; }
    // the river again as a clean shape (the picture is coarse close up)
    if (ppm > .05) { g.fillStyle = '#265c82'; const za = z - H / 2 / ppm - 100, zb = z + H / 2 / ppm + 100, a = [], b = []; for (let q = Math.max(-4700, za); q <= Math.min(12500, zb); q += 30) { const c = G.riverX(q), s = (G.riverX(q + 20) - G.riverX(q - 20)) / 40, k = G.riverHalf(q) * Math.sqrt(1 + s * s); a.push([px(c - k), py(q)]); b.push([px(c + k), py(q)]); } if (a.length > 1) { g.beginPath(); a.concat(b.reverse()).forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.fill(); } }
    if (ppm > .06) { g.fillStyle = '#4f7a4a'; for (const [a, b, r] of d.map.parks) if (near(a, b, r * ppm)) { const q = Math.min(r, 60) * ppm; g.beginPath(); g.roundRect(px(a) - q, py(b) - q, q * 2, q * 2, q * .3); g.fill(); } }
    // roads: a dark edge, then the surface; wide roads last
    const col = { 0: '#e8b64c', 1: '#e8b64c', 5: '#e8b64c', 2: '#e6e2d6', 3: '#cfc9b8', 4: '#cfccc4' }, order = [4, 3, 2, 5, 1, 0];
    for (const c of order) { if (c === 4 && ppm < .035) continue; for (const pass of [0, 1]) for (const r of d.map.roads) { if (r.c !== c) continue; const p = r.p, lw = Math.max(c === 4 ? .7 : c > 1 && c < 5 ? 1.1 : 1.8, r.w * ppm); if (!pass && lw < 2.4) continue; g.strokeStyle = pass ? col[c] : 'rgba(20,24,28,.75)'; g.lineWidth = pass ? lw : lw + 1.6; const k = ppm > .2 ? 4 : ppm > .05 ? 8 : 20; g.beginPath(); let on = false, seen = false; for (let i = 0; i < p.length; i += k) { const j = Math.min(i, p.length - 4), u = px(p[j]), v = py(p[j + 2]), q = u > -80 && v > -80 && u < W + 80 && v < H + 80; if (q || seen) { if (on) g.lineTo(u, v); else { g.moveTo(u, v); on = true; } } else on = false; seen = q; } if (on || seen) { const e = p.length - 4; if (near(p[e], p[e + 2], 80)) g.lineTo(px(p[e]), py(p[e + 2])); } g.stroke(); } }
    if (ppm > .045) for (const b of d.map.buildings) { if (!near(b[0], b[1], 40) || Math.max(b[3], b[4]) * ppm < 1.6) continue; g.save(); g.translate(px(b[0]), py(b[1])); g.rotate(b[2]); const u = b[3] * ppm, v = b[4] * ppm, t = clamp(b[5] / 220, 0, 1); g.fillStyle = `rgb(${150 + t * 80 | 0},${146 + t * 82 | 0},${140 + t * 86 | 0})`; g.fillRect(-u / 2, -v / 2, u, v); if (ppm > .25) { g.strokeStyle = 'rgba(20,22,26,.6)'; g.lineWidth = 1; g.strokeRect(-u / 2, -v / 2, u, v); } g.restore(); }
    // metro
    { const p = d.map.metro.p; g.strokeStyle = Y; g.lineWidth = Math.max(1.4, 5 * ppm); g.setLineDash([6, 4]); g.beginPath(); for (let i = 0; i < p.length; i += 12) { const u = px(p[i]), v = py(p[i + 2]); i ? g.lineTo(u, v) : g.moveTo(u, v); } g.stroke(); g.setLineDash([]); }
    // the airport: grass, aprons and taxiways, then the runways with their numbers
    g.fillStyle = '#5d7b45'; g.fillRect(px(303), py(2046), 694 * ppm, 2414 * ppm); g.fillStyle = '#7c828b'; for (const [a, b, c, e] of G.PAVED) g.fillRect(px(b), py(e), (b - a) * ppm, (e - c) * ppm);
    for (const [R, n] of [[G.RUNWAY, ['36L', '18R']], [{ ...G.RUNWAY, ...G.RUNWAY2 }, ['36R', '18L']]]) {
      const u = Math.max(3, R.half * 2 * ppm), a = px(R.x), top = py(R.z1), len = (R.z1 - R.z0) * ppm; g.fillStyle = '#2b2f36'; g.fillRect(a - u / 2, top, u, len); g.strokeStyle = '#fff'; g.lineWidth = 1; g.strokeRect(a - u / 2, top, u, len);
      if (u > 5) { g.setLineDash([Math.max(3, 30 * ppm), Math.max(3, 25 * ppm)]); g.beginPath(); g.moveTo(a, top + 4); g.lineTo(a, top + len - 4); g.stroke(); g.setLineDash([]); }
      if (len > 70) { g.fillStyle = '#fff'; g.font = `700 14px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#000'; g.shadowBlur = 4; g.fillText(n[0], a, top + len + 11); g.fillText(n[1], a, top - 10); g.shadowBlur = 0; }
    }
    if (ppm > .12) { const a = px(G.HELIPAD.x), b = py(G.HELIPAD.z), r = Math.max(6, G.HELIPAD.r * ppm); g.fillStyle = '#2b2f36'; g.strokeStyle = Y; g.lineWidth = 1.5; g.beginPath(); g.arc(a, b, r, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.font = `700 ${Math.max(10, r * 1.1)}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', a, b + 1); }
    names(g, PLACES, px, py, ppm, near);
  }
  function cityRunways(g, d, px, py, ppm) {
    for (const r of d.runways) { const a = [px(r.a[0]), py(r.a[1])], b = [px(r.b[0]), py(r.b[1])], len = Math.hypot(b[0] - a[0], b[1] - a[1]), t = Math.atan2(b[1] - a[1], b[0] - a[0]), u = Math.max(3, r.half * 2 * ppm);
      g.save(); g.translate(...a); g.rotate(t); g.fillStyle = '#2b2f36'; g.strokeStyle = '#fff'; g.lineWidth = 1; g.fillRect(0, -u / 2, len, u); g.strokeRect(0, -u / 2, len, u); if (u > 5) { g.setLineDash([Math.max(3, 30 * ppm), Math.max(3, 25 * ppm)]); g.beginPath(); g.moveTo(4, 0); g.lineTo(len - 4, 0); g.stroke(); g.setLineDash([]); } g.restore();
      if (len > 130 && r.name.length) { g.fillStyle = '#fff'; g.font = `700 14px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#000'; g.shadowBlur = 4; const c = Math.cos(t), s = Math.sin(t); g.fillText(r.name[0], a[0] - c * 17, a[1] - s * 17); g.fillText(r.name[1], b[0] + c * 17, b[1] + s * 17); g.shadowBlur = 0; } }
  }
  function names(g, list, px, py, ppm, near) {
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#000'; const used = [];
    for (const [t, a, b, k] of list) { if ((k === 2 && ppm < .12) || (k === 3 && ppm < .03) || (k === 1 && ppm > .5) || !near(a, b, 60)) continue; const u = px(a), v = py(b) - (k === 3 ? 10 : k === 2 ? 20 : 0); if (used.some(q => Math.abs(q[0] - u) < 66 && Math.abs(q[1] - v) < 18)) continue; used.push([u, v]); if (k === 3) { g.fillStyle = '#bfe6ff'; g.beginPath(); g.arc(u, v + 10, 3, 0, 7); g.fill(); } g.shadowBlur = 5; g.fillStyle = k === 0 || k === 3 ? '#d5efff' : '#fff'; g.font = `${k === 1 ? 700 : 600} ${k === 1 ? 17 : 14}px ${F}`; g.strokeStyle = 'rgba(8,10,14,.75)'; g.lineWidth = 3; g.strokeText(t, u, v); g.fillText(t, u, v); g.shadowBlur = 0; }
  }

  function render(L, w, h, dpr, view) {
    const g = L.cv.getContext('2d'), s = view.s, ppm = Math.min(w, h) / 2 / view.half, key = [w, h, dpr, ppm.toFixed(5), !pic ? '-' : pic.done ? 'x' : pic.row / 125 | 0, src.kind ? (performance.now() - repaintAt > 350 ? (rev = src.rev) : rev) : 0].join(); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (key !== L.key || Math.abs(view.x - L.ox) * ppm > L.mx - 2 || Math.abs(view.z - L.oz) * ppm > L.my - 2) { paint(L, w, h, dpr, view.x, view.z, ppm); L.key = key; repaintAt = performance.now(); }
    g.drawImage(L.off, -L.mx + (view.x - L.ox) * ppm, -L.my + (view.z - L.oz) * ppm, w + L.mx * 2, h + L.my * 2);
    const px = a => w / 2 + (view.x - a) * ppm, py = b => h / 2 - (b - view.z) * ppm; g.lineJoin = 'round'; g.lineCap = 'round';
    // where you flew
    const T = s.track, to = s.world; if (T.length > 1) { for (const [c, l] of [['rgba(0,0,0,.55)', 4.5], [Y, 2.4]]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); let on = false; for (const p of T) { if (!Number.isFinite(p[0] + p[1])) continue; const q = to(p[0], p[1]); on ? g.lineTo(px(q[0]), py(q[1])) : g.moveTo(px(q[0]), py(q[1])); on = true; } g.stroke(); } }
    // where it could glide to with the engine off: a circle, carried along by the wind
    if (s.glide && s.h > 4) { const R = s.h * s.glide.ld * s.P, T = s.h * s.glide.ld / s.glide.v * s.P, a = px(s.x - (s.wind?.[0] || 0) * T), b = py(s.z + (s.wind?.[1] || 0) * T), r = R * ppm; if (r > 14) { g.setLineDash([7, 6]); for (const [c, l] of [['rgba(0,0,0,.6)', 4], ['#7fe3a1', 2]]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.arc(a, b, r, 0, 7); g.stroke(); } g.setLineDash([]); if (view.big && b - r > 16) { g.font = `600 12px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = '#000'; g.strokeText('glide, engine off', a, b - r - 9); g.fillStyle = '#7fe3a1'; g.fillText('glide, engine off', a, b - r - 9); } } }
    // the way to a point you tapped
    const cur = pts[at]; if (pts.length) {
      const P = pts.map(p => [px(p.x), py(p.z)]), stroke = (a, b, dash, faint) => { g.globalAlpha = faint ? .4 : 1; g.setLineDash(dash); for (const [c, l] of [['#000', 4], ['#fff', 2]]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); } g.setLineDash([]); g.globalAlpha = 1; };
      for (let i = 1; i < P.length; i++) stroke(P[i - 1], P[i], [], i <= at); if (cur) stroke([px(s.x), py(s.z)], P[at], [8, 6]);
      [...P.keys()].filter(i => i !== at).concat(cur ? [at] : []).forEach(i => { const [a, b] = P[i], gone = i < at; g.globalAlpha = gone ? .55 : 1; g.fillStyle = gone ? '#8b9099' : i === at ? Y : '#fff'; g.strokeStyle = '#000'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(a, b); g.bezierCurveTo(a - 14, b - 14, a - 10, b - 29, a, b - 29); g.bezierCurveTo(a + 10, b - 29, a + 14, b - 14, a, b); g.fill(); g.stroke(); g.fillStyle = '#000'; g.font = `700 13px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, a, b - 17.5); g.globalAlpha = 1; });
    }
    if (s.home) { const a = px(s.home[0]), b = py(s.home[1]); g.fillStyle = 'rgba(8,10,14,.85)'; g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.beginPath(); g.arc(a, b, 8, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(a, b - 5); g.lineTo(a + 5, b); g.lineTo(a + 3, b); g.lineTo(a + 3, b + 4); g.lineTo(a - 3, b + 4); g.lineTo(a - 3, b); g.lineTo(a - 5, b); g.fill(); }
    for (const m of s.traffic) { const a = px(m.x), b = py(m.z); if (a < -9 || b < -9 || a > w + 9 || b > h + 9) continue; g.fillStyle = '#9fdcff'; g.strokeStyle = '#000'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(a, b - 6); g.lineTo(a + 6, b); g.lineTo(a, b + 6); g.lineTo(a - 6, b); g.closePath(); g.fill(); g.stroke(); if (view.big) { g.font = `600 12px ${F}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.strokeStyle = '#000'; g.lineWidth = 3; const t = say(m.y / s.P); g.strokeText(t, a + 9, b); g.fillStyle = '#d5efff'; g.fillText(t, a + 9, b); } }
    // you
    { let a = px(s.x), b = py(s.z); const out = a < 0 || b < 0 || a > w || b > h; a = clamp(a, 12, w - 12); b = clamp(b, 12, h - 12); g.save(); g.translate(a, b); g.rotate((Number.isFinite(s.hdg) ? s.hdg : 0) * Math.PI / 180); g.globalAlpha = out ? .6 : 1; g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -12); g.lineTo(8, 9); g.lineTo(0, 4.5); g.lineTo(-8, 9); g.closePath(); g.stroke(); g.fill(); g.restore(); }
    // scale bar and north
    const len = [20, 50, 100, 200, 500, 1000, 2000, 5000].filter(n => n * s.P * ppm < Math.min(w * .32, 160)).pop() || 20, bar = len * s.P * ppm; g.lineCap = 'butt'; g.fillStyle = 'rgba(8,10,14,.66)'; g.beginPath(); g.roundRect(8, h - 28, bar + 16, 21, 6); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(16, h - 16); g.lineTo(16, h - 12); g.lineTo(16 + bar, h - 12); g.lineTo(16 + bar, h - 16); g.stroke(); g.fillStyle = '#fff'; g.font = `600 12px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(say(len), 16 + bar / 2, h - 19.5);
    g.fillStyle = 'rgba(8,10,14,.66)'; g.beginPath(); g.arc(w - 20, 20, 13, 0, 7); g.fill(); g.fillStyle = Y; g.beginPath(); g.moveTo(w - 20, 9); g.lineTo(w - 16, 15); g.lineTo(w - 24, 15); g.fill(); g.font = `700 13px ${F}`; g.fillText('N', w - 20, 23);
    if (src.kind && view.big) { g.font = `600 11px ${F}`; g.textAlign = 'left'; g.textBaseline = 'middle'; let t = '© OpenStreetMap contributors · Google Open Buildings · Terrain Tiles', q = g.measureText(t).width; if (q + 70 > w) { t = '© OpenStreetMap contributors, Google'; q = g.measureText(t).width; } g.fillStyle = 'rgba(8,10,14,.66)'; g.fillRect(8, 9, q + 12, 18); g.fillStyle = '#d6d9df'; g.fillText(t, 14, 18); }
    // the wind: the arrow flies with it
    const we = s.wind?.[0] || 0, wn = s.wind?.[1] || 0, ws = Math.hypot(we, wn); if (ws > .3) { const t = `${Math.round(ws * (s.kt ? 1.944 : 1))} ${s.kt ? 'kt' : 'm/s'}`; g.font = `700 13px ${F}`; g.textAlign = 'left'; g.textBaseline = 'middle'; const tw = g.measureText(t).width; g.fillStyle = 'rgba(8,10,14,.66)'; g.beginPath(); g.roundRect(w - 40 - tw - 30, 9, tw + 32, 22, 7); g.fill(); g.fillStyle = '#fff'; g.fillText(t, w - 44 - tw, 20.5); g.save(); g.translate(w - 56 - tw, 20); g.rotate(Math.atan2(we, wn)); g.strokeStyle = '#9fdcff'; g.fillStyle = '#9fdcff'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 7); g.lineTo(0, -2); g.stroke(); g.beginPath(); g.moveTo(0, -8); g.lineTo(4.5, -1); g.lineTo(-4.5, -1); g.fill(); g.restore(); }
    if (!pic?.done) { g.fillStyle = 'rgba(8,10,14,.8)'; g.beginPath(); g.roundRect(w / 2 - 58, h - 30, 116, 22, 7); g.fill(); g.fillStyle = '#fff'; g.font = `600 13px ${F}`; g.textAlign = 'center'; g.fillText('drawing the map…', w / 2, h - 18.5); }
  }

  const way = s => { const t = pts[at]; if (!t) return null; const dx = s.x - t.x, dz = t.z - s.z, dist = Math.hypot(dx, dz); let left = dist; for (let i = at + 1; i < pts.length; i++) left += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); return { brg: (Math.atan2(dx, dz) * 180 / Math.PI + 360) % 360, dist, n: at + 1, of: pts.length, left }; };
  // called while flying: reached = closer than r, or just flew past it a little wider (coming near and now moving away)
  function pass(r) { if (!ready()) return null; const w = way(state()); if (!w) return null; best = Math.min(best, w.dist); if (!(w.dist < r || (best < r * 2.5 && w.dist > best + r * .4))) return null; at++; best = Infinity; return at < pts.length ? 'next' : 'done'; }
  function ready() { const d = data(); if (!d) return false; if (d.map !== src?.map) { src = d; pic = null; loadRoute(); small.key = ''; } if (!pic && (!d.kind || d.ready)) { pic = groundPicture(d); small.key = ''; } return true; }
  const step = ms => { src.step?.(); pic?.step(ms); };
  function draw(w, h) {                                             // the small map; false = no map of this world
    if (!ready()) return false; step(3); const s = state(); render(small, w, h, canvas.width / w, { x: s.x, z: s.z, half, s }); return true;
  }
  function zoom(f) { half = clamp(half * f, 150, 12000); try { localStorage.setItem('hx.simMapHalf', Math.round(half)); } catch { /* private mode */ } }
  function changed() { best = Infinity; try { const w = world(); localStorage.setItem(w.routeKey, JSON.stringify(pts.map(p => (w.enc ? w.enc(p) : { x: Math.round(p.x), z: Math.round(p.z) })))); } catch { /* private mode */ } }
  function remove(i) { pts.splice(i, 1); if (i < at) at--; changed(); }
  function clear() { pts = []; at = 0; changed(); }

  // two marks that lead onto runway 36 left. Never from the north: 108 m towers stand in that approach.
  function lineUp() { const s = state(); if (src.kind) return lineUpCity(s); const R = G.RUNWAY, wn = s.wind?.[1] || 0; pts = [{ x: R.x, z: R.z0 - s.final * s.P }, { x: R.x, z: R.z0 }]; at = 0; changed(); return 'Runway 36 left. ' + (wn > 1.5 ? 'The wind is behind you: expect a longer landing' : 'Fly to mark 1, then straight to mark 2'); }
  function lineUpCity(s) {
    const r = src.runways[0], L = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]), ux = (r.b[0] - r.a[0]) / L, uz = (r.b[1] - r.a[1]) / L, tail = -(s.wind?.[0] || 0) * ux + (s.wind?.[1] || 0) * uz, far = tail > 1.5, A = far ? r.b : r.a, k = far ? 1 : -1;      // against the wind
    pts = [{ x: A[0] + k * ux * s.final * s.P, z: A[1] + k * uz * s.final * s.P }, { x: A[0], z: A[1] }]; at = 0; changed(); return `Runway ${r.name[far ? 1 : 0].replace(/L$/, ' left').replace(/R$/, ' right')}. Fly to mark 1, then straight to mark 2`;
  }

  function openBig(origin) {
    if (!ready()) return; const resume = pause(true); let raf = 0;
    UI.modal({ title: 'Map', side: 'center', origin, buttons: [{ label: 'Close', onClick: a => a.close() }], build({ body, box }) {
      (box || body.parentElement).classList.add('map-modal');
      body.innerHTML = '<div class="bm-wrap"><canvas class="bm-cv" tabindex="0" aria-label="Map: drag to move, wheel or pinch to zoom, tap to add a mark to your route, tap a mark to remove it"></canvas><div class="bm-tools"><button type="button" class="btn" data-z=".6" aria-label="Zoom in">+</button><button type="button" class="btn" data-z="1.67" aria-label="Zoom out">−</button><button type="button" class="btn" data-me>Me</button><button type="button" class="btn" data-all>All</button></div></div><div class="bm-foot"><span role="status"></span><div><button type="button" class="btn" data-final hidden>Line up to land</button><button type="button" class="btn" data-again hidden>From the start</button><button type="button" class="btn" data-clear hidden>Clear</button></div></div>';
      const cv = body.querySelector('canvas'), L = layerOf(cv), say2 = body.querySelector('.bm-foot span'), clearB = body.querySelector('[data-clear]'), again = body.querySelector('[data-again]'), s0 = state(), v = { x: s0.x, z: s0.z, half: Math.max(half, 1500), big: true }, ptr = new Map(); let moved = 0, pinch = 0;
      const lim = () => { v.half = clamp(v.half, 150, 14000); v.x = clamp(v.x, world().cx - 13000, world().cx + 13000); v.z = clamp(v.z, world().cz - 13000, world().cz + 13000); }, ppm = () => Math.min(cv.clientWidth, cv.clientHeight) / 2 / v.half;
      const zoomAt = (f, a, b) => { const k = ppm(), u = a - cv.clientWidth / 2, q = b - cv.clientHeight / 2, wx = v.x - u / k, wz = v.z - q / k; v.half *= f; lim(); const n = ppm(); v.x = wx + u / n; v.z = wz + q / n; lim(); };
      const tick = () => { if (!cv.isConnected) { cancelAnimationFrame(raf); if (resume) pause(false); return; } raf = requestAnimationFrame(tick); const w = cv.clientWidth, h = cv.clientHeight; if (w < 40 || h < 40) return; const dpr = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); } step(9); const s = state(), t = way(s); render(L, w, h, dpr, { ...v, s });
        const msg = t ? `${t.of > 1 ? `Mark ${t.n} of ${t.of}` : 'Your mark'}: ${say(t.dist / s.P)} away, heading ${String(Math.round(t.brg) % 360).padStart(3, '0')}°.${t.of > t.n ? ` ${say(t.left / s.P)} to the end.` : ''} Tap to add, tap a mark to remove it.` : pts.length ? 'You passed every mark: the arrow points home. Tap to add another.' : 'Tap places in the order you want to fly them. The yellow arrow leads you from one to the next.'; if (say2.textContent !== msg) say2.textContent = msg; clearB.hidden = !pts.length; again.hidden = !at; };
      cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.offsetX, e.offsetY]); if (ptr.size === 1) moved = 0; else moved = 99; pinch = 0; };
      cv.onpointermove = e => { const p = ptr.get(e.pointerId); if (!p) return; const n = [e.offsetX, e.offsetY]; if (ptr.size === 1) { const k = ppm(); moved += Math.hypot(n[0] - p[0], n[1] - p[1]); v.x += (n[0] - p[0]) / k; v.z += (n[1] - p[1]) / k; lim(); } ptr.set(e.pointerId, n); if (ptr.size === 2) { const [a, b] = [...ptr.values()], q = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoomAt(pinch / Math.max(20, q), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = q; } };
      cv.onpointerup = e => { const one = ptr.size === 1; ptr.delete(e.pointerId); pinch = 0; if (one && moved < 6) { const k = ppm(); const X = e.offsetX - cv.clientWidth / 2, Q = e.offsetY - cv.clientHeight / 2, hit = pts.findLastIndex(p => Math.abs((v.x - p.x) * k - X) < 15 && Q - (v.z - p.z) * k < 8 && Q - (v.z - p.z) * k > -34); if (hit >= 0) remove(hit); else if (pts.length >= MOST) UI.toast(`A route has at most ${MOST} marks`); else { pts.push({ x: clamp(v.x - X / k, world().cx + X0 + 100, world().cx - X0 - 100), z: clamp(v.z - Q / k, world().cz + Z0 + 100, world().cz - Z0 - 100) }); changed(); } } }; cv.onpointercancel = e => { ptr.delete(e.pointerId); pinch = 0; };
      cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(Math.exp(clamp(e.deltaY, -120, 120) * .0035), e.offsetX, e.offsetY); }, { passive: false });
      cv.onkeydown = e => { const k = v.half * .2, m = { ArrowUp: [0, k], ArrowDown: [0, -k], ArrowLeft: [k, 0], ArrowRight: [-k, 0] }[e.key]; if (m) { v.x += m[0]; v.z += m[1]; lim(); } else if (e.key === '+' || e.key === '=') zoomAt(.75, cv.clientWidth / 2, cv.clientHeight / 2); else if (e.key === '-') zoomAt(1.33, cv.clientWidth / 2, cv.clientHeight / 2); else return; e.preventDefault(); };
      for (const b of body.querySelectorAll('[data-z]')) b.onclick = () => zoomAt(+b.dataset.z, cv.clientWidth / 2, cv.clientHeight / 2);
      body.querySelector('[data-me]').onclick = () => { const s = state(); v.x = s.x; v.z = s.z; }; body.querySelector('[data-all]').onclick = () => { [v.x, v.z, v.half] = world().all; }; clearB.onclick = clear; const fin = body.querySelector('[data-final]'); fin.hidden = !s0.final; fin.onclick = () => { const n = lineUp(), z = (pts[0].z + pts[1].z) / 2; v.x = (pts[0].x + pts[1].x) / 2; v.z = z; v.half = Math.max(400, Math.hypot(pts[0].x - pts[1].x, pts[0].z - pts[1].z) * .8); lim(); UI.toast(n); }; again.onclick = () => { at = 0; best = Infinity; }; raf = requestAnimationFrame(tick);
    } });
  }
  return { draw, zoom, get done() { return !!pic?.done; }, relayer() { small.key = ''; }, openBig, way: () => (ready() ? way(state()) : null), pass, restart() { at = 0; best = Infinity; }, clear, get half() { return half; }, get target() { return ready() ? pts[at] || null : null; }, get route() { return pts; }, get city() { return src?.kind ? src : null; } };
}

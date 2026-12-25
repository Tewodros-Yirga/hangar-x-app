// apron.js — the airport at work: baggage tugs between the sorting hall and the aircraft, a fuel lorry that calls at every
// stand, a crew bus, airliners passing high overhead. Each one drives where its job is, stops there, and gives way.
import { Mesh, S, hex, rect } from './mesh.js';
export function createApron(THREE, L, solid, field) {
  const group = new THREE.Group(), DK = hex(0x23262b), GL = [.03, .045, .06], WH = hex(0xeeeeea), Y = hex(0xf1ab15), items = [];
  // a closed path with rounded corners -> [x, z, distance]
  const loop = (pts, r) => { const o = []; pts.forEach((p, i) => { const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length], u = q => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l * r, (q[1] - p[1]) / l * r]; }, A = u(a), B = u(b); for (let k = 0; k <= 10; k++) { const t = k / 10, s = 1 - t; o.push([p[0] + A[0] * s * s + B[0] * t * t, p[1] + A[1] * s * s + B[1] * t * t]); } }); o.push(o[0]); let d = 0; return o.map((p, i) => { if (i) d += Math.hypot(p[0] - o[i - 1][0], p[1] - o[i - 1][1]); return [p[0], p[1], d]; }); };
  const at = (P, d) => { const L2 = P[P.length - 1][2]; d = ((d % L2) + L2) % L2; let i = 1; while (P[i][2] < d) i++; const a = P[i - 1], b = P[i], t = (d - a[2]) / (b[2] - a[2] || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  const add = (out, P, d, v, o = {}) => { const m = solid(out); m.layers.enable(3); group.add(m); items.push({ m, P, d, v, ...o }); return m; };
  // models point along +x like the parked ones
  const box = (M, x, z, w, d, y0, y1, c) => M.prism(rect(x, z, 0, w, d), y0, y1, c, 0, 0, c, 0), wheels = (M, a, b, w) => { for (const x of [a, b]) for (const s of [-1, 1]) box(M, x, s * w, .7, .25, 0, .7, DK); };
  const tug = () => { const M = new Mesh(); wheels(M, -.9, .9, .75); box(M, 0, 0, 2.9, 1.6, .35, 1, Y); box(M, -.3, 0, 1.2, 1.4, 1, 1.9, GL); box(M, -.3, 0, 1.3, 1.5, 1.9, 2, Y); return M.out(); };
  const cart = () => { const M = new Mesh(); wheels(M, -.8, .8, .65); box(M, 0, 0, 2.6, 1.5, .5, .62, DK); box(M, 1.5, 0, .6, .12, .45, .55, DK); box(M, -.5, .1, 1.1, 1.1, .62, 1.3, hex(0x7a3b2e)); box(M, .6, -.1, .9, 1.2, .62, 1.15, hex(0x2d4a6e)); return M.out(); };
  const bus = () => { const M = new Mesh(); wheels(M, -4, 4, 1.25); box(M, 0, 0, 12, 2.9, .35, 1.2, WH); box(M, 0, 0, 11.9, 2.85, 1.2, 2.5, GL); box(M, 0, 0, 12, 2.9, 2.5, 3, WH); box(M, 0, 0, 12.05, 2.95, .8, 1, Y); return M.out(); };
  const fuel = () => { const M = new Mesh(); wheels(M, -3, 3.4, 1.1); box(M, 3.6, 0, 2, 2.4, .5, 2.6, WH); box(M, 3.9, 0, 1.5, 2.42, 1.5, 2.3, GL); M.prism([[-4.6, -1.2], [2.3, -1.2], [2.3, 1.2], [-4.6, 1.2]], .9, 2.7, hex(0xc9ced4), S.METAL, .2, hex(0xc9ced4), 0); box(M, -1.2, 0, 6.9, .5, 2.7, 2.85, DK); return M.out(); };
  // rounds with a purpose: corners [x, z, seconds to stop there]
  const route = pts => { const o = [], stops = []; let d = 0; const put = (x, z) => { const q = o.at(-1); if (q) d += Math.hypot(x - q[0], z - q[1]); o.push([x, z, d]); }, n = pts.length; for (let i = 0; i <= n; i++) { const p = pts[i % n], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), r = p[2] ? 0 : Math.min(5, la * .48, lb * .48); if (i === n) { put(...pts[0]); break; } if (!r || !i) { put(p[0], p[1]); if (p[2]) stops.push([d, p[2]]); continue; } for (let k = 0; k <= 8; k++) { const t = k / 8, s = 1 - t; put(p[0] + (a[0] - p[0]) / la * r * s * s + (b[0] - p[0]) / lb * r * t * t, p[1] + (a[1] - p[1]) / la * r * s * s + (b[1] - p[1]) / lb * r * t * t); } } o.stops = stops; o.turn = o.map((p, i) => { const a = o[Math.max(0, i - 1)], b = o[Math.min(o.length - 1, i + 1)], u = Math.atan2(p[1] - a[1], p[0] - a[0]), v = Math.atan2(b[1] - p[1], b[0] - p[0]); return Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u))) > .05; }); return o; };
  // baggage: sorting hall at the terminal's north end -> beside the aircraft's front hold -> back
  const bags = (...gs) => route(gs.flatMap(z => [[457.5, 1052, 16], [457.5, 1062], [450, 1062], [450, z - 14], [434, z - 14], [434, z - 4.5], [446, z - 4.5, 30], [457.5, z - 4.5]]));
  add(tug(), bags(652, 884), 0, 6, { carts: 3, half: 1.6 }); add(tug(), bags(768, 1000), 700, 5.6, { carts: 3, half: 1.6 });
  // fuel: depot -> under the wing of every parked airliner -> depot; the crew bus runs hangars <-> terminal
  add(fuel(), route([[446, 1088, 25], [396, 1088], ...[1000, 884, 768, 652].flatMap(z => [[396, z + 17], [412, z + 17], [412, z + 8, 34], [396, z + 8]]), [396, 622], [388, 622], [388, 1080], [446, 1080]]), 60, 7, { half: 4.7 });
  add(bus(), route([[463, 1190, 18], [463, 800, 16], [463, 592], [469.5, 592], [469.5, 800, 16], [469.5, 1198], [463, 1198]]), 300, 8, { half: 6 });
  const carts = items.flatMap(it => Array.from({ length: it.carts || 0 }, (_, k) => { const m = solid(cart()); m.layers.enable(3); group.add(m); return { m, it, k }; }));
  const ctMat = new THREE.MeshBasicMaterial({ color: 0xf4f7fb, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide });
  const sky = [0, 1, 2].map(k => { const m = solid(field.makePlane(1, k + 1)); m.frustumCulled = false; for (const sz of [-5.7, 5.7]) { const tr = new THREE.Mesh(new THREE.PlaneGeometry(780, 7.5), ctMat); tr.rotation.x = -Math.PI / 2; tr.position.set(-410, 1.8, sz); m.add(tr); } group.add(m); return { m, k }; });
  const LEN = P => P[P.length - 1][2], pos = (P, d) => { const a = at(P, d - .6), b = at(P, d + .6), c = at(P, d); return [c[0], c[1], Math.atan2(b[1] - a[1], b[0] - a[0])]; };
  const drive = (it, dt) => { const P = it.P, T = LEN(P); if (it.w > 0) { it.w -= dt; it.u = 0; return; } let k = 1; while (P[k][2] < it.d) k++; let lim = it.v; for (let q = k - 1; q < P.length && P[q][2] - it.d < 7; q++) if (P.turn[q]) lim = Math.min(lim, 2.6);
    for (const [d, w] of P.stops) { const g = ((d - it.d) % T + T) % T; if (g < 40) lim = Math.min(lim, Math.sqrt(1.6 * g) + .02); if ((g < .12 || g > T - 1) && it.last !== d) { it.last = d; it.w = w; return; } if (g > .5 && g < T - 2 && it.last === d) it.last = null; }
    const c = Math.cos(it.a), s = Math.sin(it.a); items.forEach(o => { if (o === it || o.x == null) return; const u = (o.x - it.x) * c + (o.z - it.z) * s, v = Math.abs(-(o.x - it.x) * s + (o.z - it.z) * c); if (u < 0 || u > it.half + o.half + 7 || v > 2.2 + (Math.abs(Math.sin(o.a - it.a)) > .5 ? o.half : 0)) return; const along = Math.cos(o.a - it.a) > .5; if (along || items.indexOf(o) < items.indexOf(it)) lim = Math.min(lim, Math.max(0, (u - it.half - o.half - 2) * .7)); });
    it.u += Math.max(-3 * dt, Math.min(1.2 * dt, lim - it.u)); it.d = (it.d + Math.max(0, it.u) * dt) % T; };
  return { group,
    items,
    hit(x, z, y) { if (y > 4 || x < 380 || x > 480 || z < 560 || z > 1230) return null; for (const it of items) { const c = Math.cos(it.a), s2 = Math.sin(it.a); if (Math.abs((x - it.x) * c + (z - it.z) * s2) < it.half + .3 && Math.abs((z - it.z) * c - (x - it.x) * s2) < 1.6) return { name: 'a service vehicle' }; } return null; },
    update(dt, t) {
      for (const it of items) { if (it.a == null) { [it.x, it.z, it.a] = pos(it.P, it.d); it.u = 0; } drive(it, dt); [it.x, it.z, it.a] = pos(it.P, it.d); it.m.position.set(it.x, .06, it.z); it.m.rotation.y = -it.a; }
      for (const c of carts) { const [x, z, a] = pos(c.it.P, c.it.d - 3 - c.k * 3.1); c.m.position.set(x, .06, z); c.m.rotation.y = -a; }
      for (const { m, k } of sky) { const T = 420, u = ((t + k * 150) % T) / T, a = [.35, 2.2, 4.1][k], s = (u - .5) * 60000, dx = Math.cos(a), dz = Math.sin(a), o = [2500, -3500, 1200][k]; m.position.set(dx * s - dz * o, 3600 + k * 500, dz * s + dx * o); m.rotation.y = -a; }
    } };
}

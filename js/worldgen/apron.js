// apron.js — the airport at work: light aircraft taxiing round the field, baggage tugs, a bus and a fuel
// lorry on the apron, airliners passing high overhead.
import { Mesh, S, hex, rect } from './mesh.js';
export function createApron(THREE, L, solid, field) {
  const group = new THREE.Group(), DK = hex(0x23262b), GL = [.03, .045, .06], WH = hex(0xeeeeea), Y = hex(0xf1ab15), items = [];
  // a closed path with rounded corners -> [x, z, distance]
  const loop = (pts, r) => { const o = []; pts.forEach((p, i) => { const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length], u = q => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l * r, (q[1] - p[1]) / l * r]; }, A = u(a), B = u(b); for (let k = 0; k <= 10; k++) { const t = k / 10, s = 1 - t; o.push([p[0] + A[0] * s * s + B[0] * t * t, p[1] + A[1] * s * s + B[1] * t * t]); } }); o.push(o[0]); let d = 0; return o.map((p, i) => { if (i) d += Math.hypot(p[0] - o[i - 1][0], p[1] - o[i - 1][1]); return [p[0], p[1], d]; }); };
  const at = (P, d) => { const L2 = P[P.length - 1][2]; d = ((d % L2) + L2) % L2; let i = 1; while (P[i][2] < d) i++; const a = P[i - 1], b = P[i], t = (d - a[2]) / (b[2] - a[2] || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  const add = (out, P, d, v, o = {}) => { const m = solid(out); m.layers.enable(3); group.add(m); items.push({ m, P, d, v, ...o }); return m; };
  // models point along +x like the parked ones
  const box = (M, x, z, w, d, y0, y1, c) => M.prism(rect(x, z, 0, w, d), y0, y1, c, 0, 0, c, 0), wheels = (M, a, b, w) => { for (const x of [a, b]) for (const s of [-1, 1]) box(M, x, s * w, .7, .25, 0, .7, DK); };
  const tug = () => { const M = new Mesh(); wheels(M, -.9, .9, .75); box(M, 0, 0, 2.9, 1.6, .35, 1, Y); box(M, -.3, 0, 1.2, 1.4, 1, 1.9, GL); box(M, -.3, 0, 1.3, 1.5, 1.9, 2, Y); for (let k = 1; k < 4; k++) { const x = -1 - k * 3.1; wheels(M, x - .8, x + .8, .65); box(M, x, 0, 2.6, 1.5, .5, .62, DK); box(M, x - .5, .1, 1.1, 1.1, .62, 1.3, hex(0x7a3b2e)); box(M, x + .6, -.1, .9, 1.2, .62, 1.15, hex(0x2d4a6e)); } return M.out(); };
  const bus = () => { const M = new Mesh(); wheels(M, -4, 4, 1.25); box(M, 0, 0, 12, 2.9, .35, 1.2, WH); box(M, 0, 0, 11.9, 2.85, 1.2, 2.5, GL); box(M, 0, 0, 12, 2.9, 2.5, 3, WH); box(M, 0, 0, 12.05, 2.95, .8, 1, Y); return M.out(); };
  const fuel = () => { const M = new Mesh(); wheels(M, -3, 3.4, 1.1); box(M, 3.6, 0, 2, 2.4, .5, 2.6, WH); box(M, 3.9, 0, 1.5, 2.42, 1.5, 2.3, GL); M.prism([[-4.6, -1.2], [2.3, -1.2], [2.3, 1.2], [-4.6, 1.2]], .9, 2.7, hex(0xc9ced4), S.METAL, .2, hex(0xc9ced4), 0); box(M, -1.2, 0, 6.9, .5, 2.7, 2.85, DK); return M.out(); };
  const gates = loop([[402, 640], [402, 1040], [360, 1040], [360, 640]], 12), far = loop([[440, 610], [440, 1300], [262, 1300], [262, 610]], 16);
  add(tug(), gates, 0, 5.2, { stop: 26 }); add(tug(), gates, 420, 4.8, { stop: 34 }); add(bus(), far, 200, 8.5, { stop: 45 }); add(fuel(), far, 900, 6.5, { stop: 60 }); add(tug(), far, 1300, 6, { stop: 38 });
  const taxi = loop([[170, 450], [170, 1210], [300, 1210], [300, 450]], 26); for (const [k, d] of [[1, 100], [3, 1000]]) { const m = add(field.makeLight(k), taxi, d, 5.5, { stop: 70, plane: 1 }); const g = new THREE.CircleGeometry(.95, 24).rotateY(Math.PI / 2).translate(2.66, 1.15, 0), p = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x333333, transparent: true, opacity: .25, side: THREE.DoubleSide, depthWrite: false })); m.add(p); }
  const sky = [0, 1, 2].map(k => { const m = solid(field.makePlane(1, k + 1)); m.frustumCulled = false; group.add(m); return { m, k }; });
  const pos = (it) => { const L2 = it.P[it.P.length - 1][2], a = at(it.P, it.d), b = at(it.P, it.d + (it.plane ? 2 : 1.4)); return [a[0], a[1], Math.atan2(b[1] - a[1], b[0] - a[0]), L2]; };
  return { group,
    hit(x, z, y) { if (y > 6 || x < 140 || x > 480 || z < 400 || z > 1340) return null; for (const it of items) if (Math.hypot(it.x - x, it.z - z) < (it.plane ? 3.6 : 2.6)) return { name: it.plane ? 'a taxiing aircraft' : 'a service vehicle' }; return null; },
    update(dt, t) {
      for (const it of items) { it.t = (it.t || 0) + dt; const hold = it.t % it.stop > it.stop - 7 ? 0 : 1; it.g = (it.g ?? 1) + (hold - (it.g ?? 1)) * Math.min(1, dt * 1.4); for (const o of items) if (o !== it && o.P === it.P) { const L2 = it.P[it.P.length - 1][2], gap = ((o.d - it.d) % L2 + L2) % L2; if (gap < 26) it.g = Math.min(it.g, Math.max(0, (gap - 18) / 8)); } it.d += it.v * it.g * dt; const [x, z, a] = pos(it); it.x = x; it.z = z; it.m.position.set(x, .06, z); it.m.rotation.y = -a; }
      for (const { m, k } of sky) { const T = 420, u = ((t + k * 150) % T) / T, a = [.35, 2.2, 4.1][k], s = (u - .5) * 60000, dx = Math.cos(a), dz = Math.sin(a), o = [2500, -3500, 1200][k]; m.position.set(dx * s - dz * o, 3600 + k * 500, dz * s + dx * o); m.rotation.y = -a; }
    } };
}

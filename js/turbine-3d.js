// turbine-3d.js — two real turbine engines, cut open: a big two-spool turbofan (layout like the 787's GEnx) and the
// Q400's turboprop (layout like the PW150A). Every blade is a twisted airfoil. Front of the engine = +x.
// Fixed parts are built as two halves: the back half always shows, the front half is the "lid" (Close it up).
import * as THREE from 'three';
import { ogiveSpinnerGeo, buildPropBladeGeo } from './quad-model.js';
import { $, YEL, V, labels, mat, mesh, press, rod, slide, stage, still, toggle, whenNear } from './lab3d.js';

const PI = Math.PI, BACK = [PI, 2 * PI], FRONT = [0, PI], FULL = [0, 2 * PI], lerp = (a, b, k) => a + (b - a) * k;
const met = (c, r = 0.3, m = 0.9, x) => mat(c, { r, m, x });

// A ring with the cross-section `p` = [[x, radius], …] (closed outline), swept from angle a0 to a1 around the x axis.
function sweep(p, [a0, a1], n = 72) {
  let area = 0; p.forEach(([x, r], i) => { const q = p[(i + 1) % p.length]; area += x * q[1] - q[0] * r; });
  const s = area > 0 ? 1 : -1, N = p.map(([x, r], i) => { const q = p[(i + 1) % p.length], L = Math.hypot(q[0] - x, q[1] - r) || 1; return [s * (q[1] - r) / L, -s * (q[0] - x) / L]; });
  const soft = (a, b) => { if (a[0] * b[0] + a[1] * b[1] < 0.8) return b; const x = a[0] + b[0], y = a[1] + b[1], L = Math.hypot(x, y); return [x / L, y / L]; };
  const pos = [], nor = [], idx = [], k = Math.max(6, Math.round(n * (a1 - a0) / (2 * PI)));
  p.forEach((A, i) => {
    const B = p[(i + 1) % p.length], nA = soft(N[(i + p.length - 1) % p.length], N[i]), nB = soft(N[(i + 1) % p.length], N[i]), o = pos.length / 3;
    if (A[1] < 1e-4 && B[1] < 1e-4) return;
    for (let j = 0; j <= k; j++) { const a = a0 + (a1 - a0) * j / k, c = Math.cos(a), d = Math.sin(a); for (const [q, m] of [[A, nA], [B, nB]]) { pos.push(q[0], q[1] * c, q[1] * d); nor.push(m[0], m[1] * c, m[1] * d); } }
    for (let j = 0; j < k; j++) { const v = o + j * 2; if (s > 0) idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); else idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
// a smooth line through a few points
const flowLine = (p, n = 5) => { const c = new THREE.CatmullRomCurve3(p.map(([x, r]) => V(x, r, 0)), false, 'centripetal'); return c.getPoints((p.length - 1) * n).map(v => [v.x, v.y]); };
// The same ring as an engine casing: back half, painted cut faces, and a front half that goes into the lid.
function casing(U, p, m, cut) {
  mesh(U.fix, sweep(p, BACK), m); mesh(U.lid, sweep(p, FRONT), m);
  for (const s of [1, -1]) mesh(U.cut, new THREE.ShapeGeometry(new THREE.Shape(p.map(([x, r]) => new THREE.Vector2(x, s * r)))), cut, 0, 0, 0.002);
}
// One twisted, curved, tapered blade standing on radius r0. Stagger = angle between the blade and the engine axis.
function blade({ r0, r1, c0, c1 = c0, s0, s1 = s0, cam = 0.1, th = 0.09, lean = 0, edge = 0 }) {
  const K = 9, M = 7, pos = [], col = [], idx = [], R = 2 * M;
  for (let k = 0; k <= K; k++) {
    const t = k / K, r = lerp(r0, r1, t), c = lerp(c0, c1, t), s = lerp(s0, s1, t), sw = lean * (t - 0.35) ** 2 * Math.sign(t - 0.35);
    for (let i = 0; i < R; i++) {
      const up = i < M, u = up ? i / (M - 1) : 1 - (i - M) / (M - 1), y = cam * c * 4 * u * (1 - u), h = th * c * (1 - 0.45 * t) * (up ? 1 : -1) * (2.1 * Math.sqrt(u) * (1 - u) + 0.05);
      const a = (0.5 - u) * c, b = y + h; pos.push(a * Math.cos(s) - b * Math.sin(s) + sw * c, r, a * Math.sin(s) + b * Math.cos(s));
      if (edge) { const e = u < edge ? 1 : 0; col.push(e ? 2.6 : 1, e ? 2.6 : 1, e ? 2.7 : 1); }
    }
  }
  for (let k = 0; k < K; k++) for (let i = 0; i < R; i++) { const a = k * R + i, b = k * R + (i + 1) % R; idx.push(a, b, a + R, b, b + R, a + R); }
  for (let i = 1; i < R - 1; i++) idx.push(K * R, K * R + i, K * R + i + 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (edge) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// n copies around the axis (only those between the two angles).
const M4 = new THREE.Matrix4();
function around(g, geo, m, x, n, [a0, a1] = FULL) {
  const at = []; for (let i = 0; i < n; i++) { const a = (i + 0.5) * 2 * PI / n; if (a >= a0 && a <= a1) at.push(a); }
  const o = new THREE.InstancedMesh(geo, m, at.length); at.forEach((a, i) => o.setMatrixAt(i, M4.makeRotationX(a).setPosition(x, 0, 0))); o.frustumCulled = false; g.add(o); return o;
}
const vanes = (U, spec, m, x, n) => { const g = blade(spec); around(U.fix, g, m, x, n, BACK); around(U.lid, g, m, x, n, FRONT); };
// disc under a row of blades: thin web, thick bore, like the real forgings
const disc = (g, x, r, w, bore, m) => mesh(g, sweep([[x - w, r], [x + w, r], [x + w, r - 0.05], [x + w * 0.3, r - 0.09], [x + w * 0.3, bore + 0.09], [x + w * 0.9, bore + 0.05], [x + w * 0.9, bore], [x - w * 0.9, bore], [x - w * 0.9, bore + 0.05], [x - w * 0.3, bore + 0.09], [x - w * 0.3, r - 0.09], [x - w, r - 0.05]], FULL, 56), m);
const tube = (g, x0, x1, r, r2, m) => mesh(g, sweep([[x0, r2], [x1, r2], [x1, r], [x0, r]], FULL, 36), m);
function gear(r, n, w) {
  const s = new THREE.Shape(), d = Math.min(0.05, r * 0.16); for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * 2 * PI, q = i % 4 < 2 ? r + d / 2 : r - d / 2; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  if (r > 0.3) for (let i = 0; i < 6; i++) { const h = new THREE.Path(), a = i * PI / 3; h.absarc(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.17, 0, 2 * PI, true); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, -w / 2); g.rotateY(PI / 2); return g;
}
// One unit = the parts that move apart together. rot spins, fix/cut/lid stand still.
function unit(root, dx, dz = 0) {
  const g = new THREE.Group(), U = { g, dx, dz, fix: new THREE.Group(), cut: new THREE.Group(), lid: new THREE.Group(), n1: new THREE.Group(), n2: new THREE.Group(), n3: new THREE.Group() };
  U.lid.visible = false; g.add(U.fix, U.cut, U.lid, U.n1, U.n2, U.n3); root.add(g); return U;
}
const M = {
  white: new THREE.MeshPhysicalMaterial({ color: 0xeef0f3, roughness: 0.3, metalness: 0.05, clearcoat: 0.7, side: 2 }), lip: met(0xdfe3e8, 0.12, 1), ti: met(0xaeb5be, 0.3), steel: met(0xc3c8cf, 0.24), fan: mat(0x262a31, { r: 0.32, m: 0.35, x: { vertexColors: true } }),
  vane: met(0x8f98a4, 0.36), hot: met(0xb59a7c, 0.36), hotV: met(0x8d7662, 0.42), n1: met(0x5d86ad, 0.3, 0.8), n2: met(0xd9a035, 0.3, 0.8), n3: met(0x7fae8a, 0.32, 0.75), dark: met(0x3b4048, 0.4, 0.8), box: met(0x8a929d, 0.45, 0.7),
  cutW: mat(0xf4f5f7, { r: 0.7, m: 0, x: { side: 2 } }), cutC: mat(0x4d93cc, { r: 0.6, m: 0, x: { side: 2 } }), cutF: mat(0xe2562a, { r: 0.6, m: 0, x: { side: 2 } }), cutH: mat(0xf08b2e, { r: 0.6, m: 0, x: { side: 2 } }), cutY: mat(YEL, { r: 0.6, m: 0, x: { side: 2 } }),
};
const fireMat = () => new THREE.MeshBasicMaterial({ color: 0xff7a1e, transparent: true, opacity: 0.9, side: 2, depthWrite: false, blending: THREE.AdditiveBlending });
const liner = met(0xa08872, 0.4, 0.85, { side: 2, emissive: 0xff4a08, emissiveIntensity: 0.3 });

// Air as short glowing streaks. path = [[x, r, colour], …]; only behind the cut, so they never hide the inside.
function air(root, path, n, { y = 0 } = {}) {
  const g = new THREE.CapsuleGeometry(0.018, 0.13, 3, 6); g.rotateZ(PI / 2);
  const o = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85 }), n), q = new THREE.Quaternion(), e = new THREE.Euler(), one = V(1, 1, 1), c = new THREE.Color(), cs = path.map(p => new THREE.Color(p[2]));
  o.frustumCulled = false; root.add(o); const P = Array.from({ length: n }, (_, i) => ({ u: (i * 0.618) % 1, a: PI * (1.03 + 0.94 * ((i * 0.37) % 1)), k: (i * 0.271) % 1 }));
  return (dt, sp, open) => {
    P.forEach((p, i) => { p.u = (p.u + dt * sp) % 1; const f = p.u * (path.length - 1), j = Math.floor(f), t = f - j, A = path[j], B = path[j + 1], x = lerp(A[0], B[0], t), r = lerp(A[1], B[1], t) + (p.k - 0.5) * lerp(A[3] ?? 0.1, B[3] ?? 0.1, t); e.set(p.a, 0, Math.atan2(B[1] - A[1], B[0] - A[0]), 'XYZ'); q.setFromEuler(e); M4.compose(V(x, y + r * Math.cos(p.a), r * Math.sin(p.a)), q, one); o.setMatrixAt(i, M4); o.setColorAt(i, c.copy(cs[j]).lerp(cs[j + 1], t)); });
    o.instanceMatrix.needsUpdate = true; o.instanceColor.needsUpdate = true; o.visible = open;
  };
}

// ------------------------------------------------------------ Turbofan ---
function turbofan() {
  const root = new THREE.Group();
  const nac = unit(root, 0, -5.4), fan = unit(root, 1.9), lpc = unit(root, 1.25), hpc = unit(root, 0.45), com = unit(root, -0.2), hpt = unit(root, -0.7), lpt = unit(root, -1.3), tail = unit(root, -2.0), sh = unit(root, 0), cowl = unit(root, 0, -2.7);
  // nacelle with its polished lip
  casing(nac, [...flowLine([[4.3, 2.88], [3.2, 3.03], [1.5, 3.03], [0, 2.88], [-1.2, 2.56], [-1.9, 2.32]]), ...flowLine([[-1.9, 2.28], [-1, 2.36], [0.5, 2.52], [1.8, 2.57], [3.1, 2.55], [3.8, 2.47], [4.3, 2.46]])], M.white, M.cutW);
  casing(nac, flowLine([[4.3, 2.46], [4.48, 2.5], [4.58, 2.6], [4.57, 2.69], [4.47, 2.8], [4.3, 2.88]], 4), M.lip, M.cutW);
  // fan: 18 wide carbon blades with a titanium front edge
  around(fan.n1, blade({ r0: 0.78, r1: 2.52, c0: 0.78, c1: 1.02, s0: 0.3, s1: 1.08, cam: 0.07, th: 0.05, lean: 0.5, edge: 0.1 }), M.fan, 3.1, 18);
  mesh(fan.n1, sweep([[2.72, 0.8], [3.5, 0.8], [3.5, 0.7], [3.2, 0.62], [3.2, 0.3], [2.98, 0.3], [2.98, 0.62], [2.72, 0.7]], FULL), M.ti);
  mesh(fan.n1, sweep([...flowLine([[3.5, 0.8], [3.72, 0.69], [3.98, 0.48], [4.18, 0.22], [4.25, 0]]), [3.5, 0]], FULL), mat(0x17191d, { r: 0.3, m: 0.3 }));
  { const pts = []; for (let i = 0; i <= 60; i++) { const t = i / 60, x = lerp(3.6, 4.2, t), r = Math.sqrt(1 - t) * 0.68 + 0.05, a = t * 5.2; pts.push(V(x + 0.02, r * Math.cos(a), r * Math.sin(a))); } mesh(fan.n1, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.022, 5), mat(0xffffff, { r: 0.6, m: 0 })); }
  vanes(fan, { r0: 1.6, r1: 2.56, c0: 0.36, s0: -0.32, s1: -0.2, cam: 0.12, th: 0.07 }, M.vane, 1.75, 36);
  // skin of the core: the inner wall of the cold stream
  casing(cowl, [...flowLine([[2.42, 1.42], [2.1, 1.54], [1.2, 1.69], [0, 1.71], [-1.5, 1.62], [-2.8, 1.5], [-3.9, 1.3], [-4.5, 1.16]]), ...flowLine([[-4.5, 1.13], [-3.9, 1.26], [-2.8, 1.45], [-1.5, 1.56], [0, 1.65], [1.2, 1.63], [2.1, 1.48]])], met(0x9aa2ac, 0.35, 0.75), M.cutW);
  // low-pressure compressor (booster) on the fan's shaft
  casing(lpc, [[2.36, 1.4], [1.45, 1.27], [1.15, 1.1], [1.15, 1.03], [1.45, 1.19], [2.36, 1.36]], M.vane, M.cutC);
  for (let i = 0; i < 4; i++) { const x = 2.18 - i * 0.22, h = 1.08 - i * 0.045, t = 1.335 - i * 0.03; around(lpc.n1, blade({ r0: h, r1: t, c0: 0.12, s0: 0.65, s1: 0.9 }), M.steel, x, 54); vanes(lpc, { r0: h, r1: t + 0.02, c0: 0.09, s0: -0.5 }, M.vane, x - 0.11, 60); }
  mesh(lpc.n1, sweep([[2.7, 0.76], [2.3, 1.08], [1.4, 0.93], [1.4, 0.87], [2.25, 1.0], [2.68, 0.68]], FULL), M.n1);
  // high-pressure compressor: 10 rows, each one shorter because the air gets denser
  casing(hpc, [[1.1, 1.12], [0.9, 1.08], [-0.72, 0.8], [-0.72, 0.73], [0.9, 1.01], [1.1, 1.04]], M.vane, M.cutC);
  for (let i = 0; i < 10; i++) {
    const k = i / 9, x = lerp(0.88, -0.6, k), h = lerp(0.56, 0.63, k), t = lerp(0.995, 0.74, k); disc(hpc.n2, x, h, 0.05, 0.31, M.n2);
    around(hpc.n2, blade({ r0: h, r1: t, c0: lerp(0.12, 0.075, k), s0: 0.6, s1: 0.95 }), M.steel, x, 34 + i * 4); vanes(hpc, { r0: h, r1: t + 0.02, c0: lerp(0.085, 0.055, k), s0: -0.5 }, M.vane, x - 0.084, 40 + i * 5);
  }
  mesh(hpc.n2, sweep([[0.96, 0.555], [-0.66, 0.632], [-0.66, 0.6], [0.96, 0.525]], FULL), M.n2);
  // ring-shaped combustion chamber with 20 fuel nozzles
  casing(com, [[-0.72, 0.8], [-0.95, 1.14], [-1.6, 1.16], [-1.8, 1.02], [-1.8, 0.96], [-1.58, 1.09], [-0.97, 1.07], [-0.72, 0.75]], M.dark, M.cutF);
  casing(com, [[-0.92, 1.0], [-1.5, 1.02], [-1.78, 0.93], [-1.78, 0.915], [-1.5, 0.995], [-0.92, 0.975]], liner, M.cutF);
  casing(com, [[-0.92, 0.66], [-1.5, 0.66], [-1.78, 0.71], [-1.78, 0.695], [-1.5, 0.64], [-0.92, 0.64]], liner, M.cutF);
  casing(com, [[-0.89, 0.64], [-0.89, 1.0], [-0.92, 1.0], [-0.92, 0.64]], liner, M.cutF);
  const noz = new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8); noz.translate(0, 1.05, 0), around(com.fix, noz, M.steel, -0.86, 20, BACK); around(com.lid, noz, M.steel, -0.86, 20, FRONT);
  const tip = new THREE.CylinderGeometry(0.075, 0.05, 0.12, 14); tip.rotateZ(PI / 2); tip.translate(-0.06, 0.82, 0); around(com.fix, tip, M.steel, -0.86, 20, BACK); around(com.lid, tip, M.steel, -0.86, 20, FRONT);
  const fires = [[0.95, 0.68, 0.5], [0.89, 0.75, 0.75]].map(([a, b, o]) => { const m = fireMat(); m.userData.o = o; mesh(com.fix, sweep([[-0.98, b], [-0.98, a], [-1.72, lerp(a, 0.86, 0.6)], [-1.72, lerp(b, 0.76, 0.6)]], BACK), m); return m; });
  // high-pressure turbine (gold spool) and low-pressure turbine (blue spool)
  casing(hpt, [[-1.8, 1.02], [-2.32, 1.04], [-2.32, 0.96], [-1.8, 0.94]], M.dark, M.cutF);
  for (const [i, x] of [-1.98, -2.2].entries()) { disc(hpt.n2, x, 0.72, 0.065, 0.31, M.n2); around(hpt.n2, blade({ r0: 0.72, r1: 0.935, c0: 0.13, s0: -0.55, s1: -0.8, cam: 0.2, th: 0.16 }), M.hot, x, 46); vanes(hpt, { r0: 0.71, r1: 0.95, c0: 0.12, s0: 0.75, cam: 0.2, th: 0.16 }, M.hotV, x + 0.11, 34 + i * 6); }
  casing(lpt, [[-2.32, 1.04], [-3.85, 1.38], [-4.2, 1.3], [-4.2, 1.24], [-3.85, 1.31], [-2.32, 0.97]], M.dark, M.cutH);
  for (let i = 0; i < 7; i++) { const k = i / 6, x = lerp(-2.52, -3.78, k), h = lerp(0.74, 0.86, k), t = lerp(0.995, 1.275, k); disc(lpt.n1, x, h, 0.055, 0.36, M.n1); around(lpt.n1, blade({ r0: h, r1: t, c0: 0.12, s0: -0.5, s1: -0.85, cam: 0.18, th: 0.1 }), M.hot, x, 60); vanes(lpt, { r0: h - 0.01, r1: t - 0.02, c0: 0.1, s0: 0.65, cam: 0.18, th: 0.1 }, M.hotV, x + 0.105, 56); }
  mesh(lpt.n1, sweep([[-2.46, 0.735], [-3.84, 0.86], [-3.84, 0.83], [-2.46, 0.705]], FULL), M.n1); mesh(lpt.n1, sweep([[-3.1, 0.5], [-3.55, 0.14], [-3.65, 0.14], [-3.2, 0.52]], FULL), M.n1);
  // exhaust: straightening struts and the tail cone
  vanes(tail, { r0: 0.8, r1: 1.24, c0: 0.3, s0: 0, cam: 0.01, th: 0.14 }, M.hotV, -4.1, 12);
  casing(tail, [[-4.2, 1.3], [-4.5, 1.2], [-4.95, 1.08], [-4.95, 1.06], [-4.5, 1.15], [-4.2, 1.24]], met(0x85796c, 0.4, 0.85), M.cutH);
  mesh(tail.fix, sweep([[-3.92, 0], ...flowLine([[-3.92, 0.82], [-4.4, 0.78], [-5, 0.5], [-5.6, 0.12], [-5.65, 0]])], FULL), met(0x8c8073, 0.38, 0.85));
  // the two shafts, one inside the other, and their ball bearings
  tube(sh.n1, 3.15, -3.62, 0.09, 0.14, M.n1); tube(sh.n2, 1.0, -2.28, 0.24, 0.31, M.n2);
  const bg = new THREE.SphereGeometry(0.05, 12, 8); bg.translate(0, 0.2, 0); for (const x of [2.55, -3.86]) around(sh.n1, bg, M.lip, x, 14); const b2 = bg.clone(); b2.translate(0, 0.17, 0); around(sh.n2, b2, M.lip, 1.05, 20);
  // accessory drive: a thin upright shaft takes power out for pumps and generators
  rod(sh.fix, V(1.2, -0.36, 0), V(1.2, -1.34, 0), 0.035, M.n2); mesh(sh.fix, new THREE.BoxGeometry(0.62, 0.22, 0.4), M.box, 1.05, -1.45, -0.02); for (const x of [0.88, 1.2]) mesh(sh.fix, new THREE.CylinderGeometry(0.075, 0.075, 0.24, 16), M.dark, x - 0.34, -1.45, -0.05, 0, 0, PI / 2);
  const cold = air(root, [[4.7, 1.9, '#d7efff', 0.9], [3.1, 1.95, '#bfe4ff', 0.9], [1.7, 2.05, '#9ad4ff', 0.75], [0, 2.1, '#8ccdff', 0.6], [-1.9, 2.0, '#8ccdff', 0.45], [-5.4, 1.9, '#5fb2f0', 0.5]], 110);
  const core = air(root, [[4.7, 1.2, '#d7efff', 0.2], [2.5, 1.2, '#9ad4ff', 0.15], [1.2, 0.95, '#6fb6ff', 0.15], [0.9, 0.78, '#6fb6ff', 0.3], [-0.7, 0.68, '#a48bff', 0.06], [-0.95, 0.83, '#ffd27a', 0.2], [-1.7, 0.82, '#fff0b8', 0.14], [-2.3, 0.85, '#ffb04d', 0.15], [-3.8, 1.05, '#ff7a3a', 0.3], [-5.6, 0.95, '#d6533a', 0.3]], 120);
  return {
    root, U: [nac, fan, lpc, hpc, com, hpt, lpt, tail, sh, cowl], fires, flows: [cold, core], spin: (d1, d2) => { for (const u of [fan, lpc, hpc, hpt, lpt, sh]) { u.n1.rotation.x -= d1; u.n2.rotation.x -= d2; } },
    names: [['Fan: 18 carbon blades', [3.1, 2.0, 0.5], fan.g], ['Booster: 4 rows', [1.9, 1.3, 0.1], lpc.g], ['Compressor: 10 rows', [0.2, 0.9, 0.1], hpc.g], ['Combustion chamber', [-1.3, 0.85, 0], com.g], ['High-pressure turbine: turns the gold shaft', [-2.1, 0.85, 0.2], hpt.g], ['Low-pressure turbine: turns the fan', [-3.4, 1.1, 0.3], lpt.g], ['Cold air goes around', [0.2, -2.1, 0], nac.g], ['Gold shaft (fast)', [0.95, -0.28, 0.1], sh.g], ['Blue shaft, inside it (slow)', [2.5, -0.13, 0.05], sh.g], ['Drives pumps and generators', [1.05, -1.45, 0.2], sh.g], ['Outlet vanes: straighten the air', [1.75, -2.2, 0], fan.g]],
    cams: { all: [[2.1, 2.5, 11.6], [-0.3, 0, 0]], suck: [[7.4, 1.6, 6.8], [2.8, 0.5, 0]], squeeze: [[2.2, 1.5, 4.9], [0.5, 0.2, 0]], burn: [[-0.6, 1.5, 3.9], [-1.4, 0.45, 0]], blow: [[-5.6, 1.7, 6.2], [-3.2, 0.2, 0]] },
    text: { all: 'The big fan makes most of the push. The small hot core in the middle is only there to turn it.', suck: 'The fan pulls the air in. About nine tenths of it goes around the core and straight out of the back. That cold air gives most of the thrust, and makes the engine quiet.', squeeze: 'Fourteen rows of blades squeeze the rest to more than 40 times normal pressure. Between the turning rows stand fixed vanes that slow the air down. See how the blades get shorter.', burn: 'Fuel sprays in through a ring of nozzles and burns without stopping. The gas is hotter than the melting point of the metal, so the blades behind it are hollow and cooled with air.', blow: 'The hot gas turns two turbines. The first drives the compressor (gold shaft), the second drives the fan (blue shaft). They turn at different speeds, one inside the other.' },
    chips: ['air in', 'over 40 × pressure', 'about 1,500 °C and more', 'turns the fan'],
  };
}

// ----------------------------------------------------------- Turboprop ---
function turboprop() {
  const root = new THREE.Group(), Y = 0.75, prop = unit(root, 1.9), rgb = unit(root, 1.3), inl = unit(root, 0, -2.2), lpc = unit(root, 0.7), hpc = unit(root, 0.25), com = unit(root, -0.3), hpt = unit(root, -0.9), pt = unit(root, -1.6), tail = unit(root, -2.4), sh = unit(root, 0);
  // six-blade propeller on its own axis, above the engine
  const P = new THREE.Group(); P.position.set(4.05, Y, 0); prop.g.add(P);
  const sp = ogiveSpinnerGeo(0.52, 1.0); sp.rotateY(PI / 2); mesh(P, sp, M.white, 0.12, 0, 0); mesh(P, new THREE.CylinderGeometry(0.52, 0.52, 0.42, 40), M.white, -0.08, 0, 0, 0, 0, PI / 2);
  const bA = buildPropBladeGeo(3.3, 0.5, 40, 16, 0.12, 0.93), bT = buildPropBladeGeo(3.3, 0.5, 40, 16, 0.92, 1); bA.rotateY(PI / 2); bT.rotateY(PI / 2); const bm = mat(0x1d2026, { r: 0.32, m: 0.2 }), tm = mat(YEL, { r: 0.35, m: 0.1 });
  for (let i = 0; i < 6; i++) { const b = mesh(P, bA, bm, 0, 0, 0, i * PI / 3 + PI / 6); mesh(b, bT, tm); }
  // reduction gearbox: about 17 turns of the turbine for one of the propeller
  const G = (r, n, w, m, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); mesh(g, gear(r, n, w), m); rgb.g.add(g); return g; };
  const pin = G(0.13, 13, 0.3, M.n3, 2.45, 0, 0), lay = [-1, 1].map(s => { const g = G(0.47, 47, 0.16, M.steel, 2.45, 0.188, s * 0.57); mesh(g, gear(0.14, 14, 0.34), M.steel, 0.44, 0, 0); tube(g, -0.16, 0.68, 0.0, 0.06, M.dark); return g; }), bull = G(0.66, 66, 0.2, M.n2, 2.89, Y, 0); tube(bull, -0.2, 1.1, 0.05, 0.15, M.n2);
  { const R = { fix: new THREE.Group(), cut: new THREE.Group(), lid: rgb.lid }; const L = new THREE.Group(); rgb.g.add(R.fix, R.cut); for (const g of [R.fix, R.cut]) g.position.y = 0.42; L.position.y = 0.42; rgb.lid.add(L); R.lid = L; casing(R, [[2.18, 0.3], [2.18, 1.0], [2.34, 1.12], [3.1, 1.12], [3.3, 0.9], [3.55, 0.52], [3.55, 0.46], [3.26, 0.84], [3.07, 1.06], [2.36, 1.06], [2.24, 0.97], [2.24, 0.3]], M.box, M.cutY); }
  // chin intake: the air bends up behind the propeller into the compressor
  const duct = (R0, a) => { const c = new THREE.CatmullRomCurve3([V(3.75, -1.35, 0), V(3.0, -1.3, 0), V(2.3, -0.95, 0), V(1.9, -0.35, 0), V(1.62, 0, 0)]), pos = [], idx = [], K = 26, J = 18; for (let k = 0; k <= K; k++) { const t = k / K, p = c.getPoint(t), d = c.getTangent(t), n = V(-d.y, d.x, 0), rz = lerp(0.72, 0.74, t), rn = lerp(0.42, 0.74, t); for (let j = 0; j <= J; j++) { const q = a[0] + (a[1] - a[0]) * j / J; pos.push(p.x + n.x * rn * Math.cos(q), p.y + n.y * rn * Math.cos(q), rz * Math.sin(q)); } } for (let k = 0; k < K; k++) for (let j = 0; j < J; j++) { const v = k * (J + 1) + j; idx.push(v, v + 1, v + J + 1, v + 1, v + J + 2, v + J + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
  const dm = met(0xb9c0c9, 0.35, 0.6, { side: 2 }); mesh(inl.fix, duct(0, BACK), dm); mesh(inl.lid, duct(0, FRONT), dm);
  // three spools: blue = low-pressure, gold = high-pressure, green = free turbine that drives the propeller
  casing(lpc, [[1.66, 0.86], [0.86, 0.78], [0.86, 0.71], [1.66, 0.79]], M.vane, M.cutC);
  for (let i = 0; i < 3; i++) { const x = 1.46 - i * 0.25, h = 0.36 + i * 0.05, t = 0.775 - i * 0.022; disc(lpc.n1, x, h, 0.07, 0.17, M.n1); around(lpc.n1, blade({ r0: h, r1: t, c0: 0.17, s0: 0.55, s1: 0.95 }), M.steel, x, 24 + i * 4); vanes(lpc, { r0: h, r1: t + 0.01, c0: 0.11, s0: -0.45 }, M.vane, x - 0.125, 30 + i * 4); }
  mesh(hpc.n2, sweep([[0.78, 0.24], [0.72, 0.36], [0.56, 0.5], [0.44, 0.7], [0.39, 0.97], [0.34, 0.97], [0.32, 0.6], [0.22, 0.4], [0.22, 0.24]], FULL), M.n2);
  { const pos = [], idx = [], B = 18, K = 12; for (let b = 0; b < B; b++) for (let k = 0; k <= K; k++) { const t = k / K, e = Math.sin(t * PI / 2), hx = lerp(0.75, 0.39, e), hr = lerp(0.34, 0.97, t ** 1.7), sx = lerp(0.8, 0.45, t ** 0.7), sr = lerp(0.68, 0.98, t ** 2), a = b * 2 * PI / B - 0.75 * t * t + (1 - t) ** 3 * 0.5; for (const [x, r] of [[hx, hr], [sx, sr]]) pos.push(x, r * Math.cos(a), r * Math.sin(a)); if (k < K) { const v = (b * (K + 1) + k) * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); mesh(hpc.n2, g, met(0xe0b45c, 0.26, 0.9, { side: 2 })); }
  casing(hpc, [[0.86, 0.8], [0.62, 0.86], [0.5, 1.0], [0.5, 1.2], [0.12, 1.24], [0.12, 1.17], [0.42, 1.13], [0.44, 0.98], [0.58, 0.79], [0.86, 0.73]], M.vane, M.cutC);
  casing(com, [[0.12, 1.24], [-0.7, 1.22], [-0.86, 1.02], [-0.86, 0.95], [-0.72, 1.14], [0.12, 1.17]], M.dark, M.cutF);
  casing(com, [[0.02, 0.62], [0.02, 1.04], [-0.55, 1.05], [-0.84, 0.9], [-0.84, 0.88], [-0.54, 1.03], [0, 1.02], [0, 0.64], [-0.5, 0.64], [-0.84, 0.66], [-0.84, 0.64], [-0.5, 0.62]], liner, M.cutF);
  const noz = new THREE.CylinderGeometry(0.035, 0.035, 0.34, 8); noz.rotateZ(PI / 2); noz.translate(0.1, 0.84, 0); around(com.fix, noz, M.steel, 0, 12, BACK); around(com.lid, noz, M.steel, 0, 12, FRONT);
  const fires = [[0.99, 0.68, 0.5], [0.91, 0.75, 0.75]].map(([a, b, o]) => { const m = fireMat(); m.userData.o = o; mesh(com.fix, sweep([[-0.06, b], [-0.06, a], [-0.78, lerp(a, 0.79, 0.6)], [-0.78, lerp(b, 0.74, 0.6)]], BACK), m); return m; });
  casing(hpt, [[-0.86, 1.02], [-1.42, 0.99], [-1.42, 0.92], [-0.86, 0.94]], M.dark, M.cutF);
  for (const [x, k, m, n] of [[-1.0, 'n2', M.n2, 40], [-1.27, 'n1', M.n1, 44]]) { disc(hpt[k], x, 0.64, 0.07, 0.2, m); around(hpt[k], blade({ r0: 0.64, r1: 0.91, c0: 0.15, s0: -0.5, s1: -0.8, cam: 0.2, th: 0.16 }), M.hot, x, n); vanes(hpt, { r0: 0.64, r1: 0.93, c0: 0.12, s0: 0.75, cam: 0.2, th: 0.15 }, M.hotV, x + 0.13, 28); }
  casing(pt, [[-1.42, 0.99], [-2.05, 1.09], [-2.05, 1.03], [-1.42, 0.92]], M.dark, M.cutH);
  for (const [i, x] of [-1.58, -1.88].entries()) { disc(pt.n3, x, 0.62, 0.07, 0.12, M.n3); around(pt.n3, blade({ r0: 0.62, r1: 0.935 + i * 0.05, c0: 0.16, s0: -0.5, s1: -0.9, cam: 0.18, th: 0.1 }), M.hot, x, 48); vanes(pt, { r0: 0.62, r1: 0.93 + i * 0.05, c0: 0.12, s0: 0.65, cam: 0.18, th: 0.1 }, M.hotV, x + 0.145, 36); }
  casing(tail, [[-2.05, 1.09], [-2.6, 0.95], [-4.3, 0.82], [-4.3, 0.79], [-2.6, 0.9], [-2.05, 1.03]], met(0x85796c, 0.4, 0.85), M.cutH); mesh(tail.fix, sweep([[-2.02, 0], [-2.02, 0.6], [-2.5, 0.42], [-3.0, 0.1], [-3.05, 0]], FULL), met(0x8c8073, 0.38, 0.85)); vanes(tail, { r0: 0.5, r1: 1.0, c0: 0.2, s0: 0, cam: 0.01, th: 0.16 }, M.hotV, -2.2, 6);
  tube(sh.n3, 2.45, -1.95, 0.03, 0.075, M.n3); tube(sh.n1, 1.55, -1.32, 0.095, 0.14, M.n1); tube(sh.n2, 0.78, -1.05, 0.16, 0.21, M.n2);
  const core = air(root, [[1.6, 0.58, '#a5dcff', 0.3], [0.95, 0.6, '#7cc0ff', 0.2], [0.6, 0.62, '#6fb6ff', 0.2], [0.42, 1.05, '#a48bff', 0.04], [0.1, 1.1, '#a48bff', 0.03], [-0.05, 0.84, '#ffd27a', 0.2], [-0.75, 0.78, '#fff0b8', 0.12], [-1.4, 0.78, '#ffb04d', 0.2], [-2, 0.82, '#ff7a3a', 0.3], [-4.8, 0.55, '#d6533a', 0.4]], 110);
  const wash = air(root, [[5.2, 2.2, '#d7efff', 1.2], [4.0, 2.2, '#bfe4ff', 1.3], [1, 2.15, '#9ad4ff', 1.1], [-4.8, 2.1, '#7cc0f2', 1.0]], 90, { y: 0.4 });
  return {
    root, U: [prop, rgb, inl, lpc, hpc, com, hpt, pt, tail, sh], fires, flows: [core, wash],
    spin: (d1, d2) => { const d3 = d1 * 1.25; for (const u of [lpc, hpc, hpt, sh]) { u.n1.rotation.x -= d1; u.n2.rotation.x -= d2; } for (const u of [pt, sh]) u.n3.rotation.x -= d3; pin.rotation.x -= d3; for (const g of lay) g.rotation.x += d3 * 13 / 47; const p = d3 * 13 / 47 * 14 / 66; bull.rotation.x -= p; P.rotation.x -= p; },
    names: [['Six-blade propeller', [4.1, 2.6, 0], prop.g], ['Gearbox: 17 turns in, 1 turn out', [2.89, 1.35, 0.15], rgb.g], ['Air intake under the propeller', [3.4, -1.5, 0], inl.g], ['Compressor: 3 rows', [1.2, 0.72, 0.1], lpc.g], ['Compressor wheel: throws the air outward', [0.5, 0.85, 0.3], hpc.g], ['Combustion chamber', [-0.35, 0.84, 0], com.g], ['Two turbines: turn the compressors', [-1.12, 0.8, 0.3], hpt.g], ['Free turbine: turns only the propeller', [-1.75, 0.8, 0.3], pt.g], ['Exhaust pipe', [-3.4, 0.75, 0], tail.g], ['Long thin shaft to the gearbox', [2.0, 0, 0.08], sh.g]],
    cams: { all: [[2.4, 2.3, 12.4], [0.1, 0.4, 0]], suck: [[7.2, 1.2, 6.4], [2.8, 0, 0]], squeeze: [[2.2, 1.4, 4.4], [0.9, 0.15, 0]], burn: [[0.2, 1.4, 3.7], [-0.4, 0.4, 0]], blow: [[1.6, 2.4, 8.4], [0.7, 0.5, 0]] },
    text: { all: 'The same idea as the jet, but the power goes to a propeller. It burns less fuel on short trips at lower speed.', suck: 'Air enters through the scoop under the propeller and bends up into the engine. Dirt and ice are too heavy to follow the bend and fly out below.', squeeze: 'Three rows of small blades, then one big wheel that throws the air outward. That single wheel does the work of many rows.', burn: 'Fuel burns in a ring-shaped chamber, without stopping. It is much smaller than in the big jet, but works the same way.', blow: 'The last turbine is not joined to the compressors. It turns only a long thin shaft through the middle to the gearbox, which slows it down about 17 times for the propeller.' },
    chips: ['air in, from below', 'rows, then a wheel', 'burns all the time', 'turns the propeller'],
  };
}

function init(host) {
  const S = stage(host, [2.1, 2.5, 11.6], [-0.3, 0, 0], { min: 2.6, max: 34, wide: 1.75 }), L = labels(host, S, $('jtLegend'));
  const made = {}, get = k => { if (!made[k]) { made[k] = (k === 'fan' ? turbofan : turboprop)(); S.scene.add(made[k].root); } return made[k]; };
  let mode = 'fan', E = get('fan'), playing = !still, closed = false, thr = 0.55, ex = 0, exT = 0, spot = 'all', names = true;
  const say = () => { $('jtCap').textContent = E.text[spot]; document.querySelectorAll('[data-jtspot]').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.jtspot === spot)); const i = ['suck', 'squeeze', 'burn', 'blow'].indexOf(b.dataset.jtspot); if (i >= 0) b.lastElementChild.textContent = E.chips[i]; }); };
  const view = now => S.look(...E.cams[spot], now), shut = () => { for (const u of E.U) { u.lid.visible = closed; u.cut.visible = !closed; } };
  const use = k => { mode = k; for (const n in made) made[n].root.visible = false; E = get(k); E.root.visible = true; L.set(E.names); shut(); say(); view(); };
  document.querySelectorAll('[data-jtmode]').forEach(b => { b.onclick = () => { press('[data-jtmode]', b); use(b.dataset.jtmode); }; });
  document.querySelectorAll('[data-jtspot]').forEach(b => { b.onclick = () => { spot = b.dataset.jtspot; say(); view(); }; });
  toggle($('jtSolid'), on => { closed = on; shut(); $('jtSolid').textContent = on ? 'Cut it open' : 'Close it up'; });
  toggle($('jtNames'), on => { names = on; L.show(on); $('jtLegend').hidden = !on; }, true);
  const pl = $('jtPlay'), pt = () => { pl.textContent = playing ? 'Pause' : 'Play'; }; pl.onclick = () => { playing = !playing; pt(); }; pt();
  slide('jtThr', v => { thr = v / 100; $('jtThrV').textContent = `${v} %`; }); slide('jtExp', v => { exT = v / 100; $('jtExpV').textContent = `${v} %`; });
  use('fan'); S.look(...E.cams.all, true); let t = 0;
  const step = dt => {
    ex += (exT - ex) * Math.min(1, dt * 7); for (const u of E.U) u.g.position.set(u.dx * ex, 0, u.dz * ex);
    if (playing) { t += dt; E.spin(dt * (0.7 + thr * 3.2), dt * (1.3 + thr * 5)); } E.flows.forEach((f, i) => f(playing ? dt : 0, 0.1 + thr * (i ? 0.26 : 0.32), !closed && ex < 0.03));
    for (const m of E.fires) m.opacity = m.userData.o * (0.45 + thr * 0.55) * (0.94 + 0.06 * Math.sin(t * 31 + m.userData.o * 9)); liner.emissiveIntensity = 0.15 + thr * 0.5; L.tick();
  };
  S.run(step); (window.__lab ||= {}).jet = { use, spot: s => { spot = s; say(); S.look(...E.cams[s], true); }, ex: v => { exT = ex = v; }, close: () => $('jtSolid').click() };
}
whenNear('ac3dJet', init);

// blades.js — shapes for turbine engines: rings with a cross-section, twisted blades, discs, tubes, gears.
// The engine axis is x, front = +x. Used by turbine-3d.js and fleet-engine.js.
import * as THREE from 'three';
import { V, mesh } from './lab3d.js';

const PI = Math.PI, lerp = (a, b, k) => a + (b - a) * k;
export const FULL = [0, 2 * PI];

// A ring with the cross-section `p` = [[x, radius], …] (closed outline), swept from angle a0 to a1 around the x axis.
export function sweep(p, [a0, a1], n = 72) {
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
export const flowLine = (p, n = 5) => { const c = new THREE.CatmullRomCurve3(p.map(([x, r]) => V(x, r, 0)), false, 'centripetal'); return c.getPoints((p.length - 1) * n).map(v => [v.x, v.y]); };
// One twisted, curved, tapered blade standing on radius r0. Stagger = angle between the blade and the engine axis.
export function blade({ r0, r1, c0, c1 = c0, s0, s1 = s0, cam = 0.1, th = 0.09, lean = 0, edge = 0 }) {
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
export const M4 = new THREE.Matrix4();
export function around(g, geo, m, x, n, [a0, a1] = FULL) {
  const at = []; for (let i = 0; i < n; i++) { const a = (i + 0.5) * 2 * PI / n; if (a >= a0 && a <= a1) at.push(a); }
  const o = new THREE.InstancedMesh(geo, m, at.length); at.forEach((a, i) => o.setMatrixAt(i, M4.makeRotationX(a).setPosition(x, 0, 0))); o.frustumCulled = false; g.add(o); return o;
}
// disc under a row of blades: thin web, thick bore, like the real forgings
export const disc = (g, x, r, w, bore, m) => mesh(g, sweep([[x - w, r], [x + w, r], [x + w, r - 0.05], [x + w * 0.3, r - 0.09], [x + w * 0.3, bore + 0.09], [x + w * 0.9, bore + 0.05], [x + w * 0.9, bore], [x - w * 0.9, bore], [x - w * 0.9, bore + 0.05], [x - w * 0.3, bore + 0.09], [x - w * 0.3, r - 0.09], [x - w, r - 0.05]], FULL, 56), m);
export const tube = (g, x0, x1, r, r2, m) => mesh(g, sweep([[x0, r2], [x1, r2], [x1, r], [x0, r]], FULL, 36), m);
export function gear(r, n, w) {
  const s = new THREE.Shape(), d = Math.min(0.05, r * 0.16); for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * 2 * PI, q = i % 4 < 2 ? r + d / 2 : r - d / 2; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  if (r > 0.3) for (let i = 0; i < 6; i++) { const h = new THREE.Path(), a = i * PI / 3; h.absarc(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.17, 0, 2 * PI, true); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, -w / 2); g.rotateY(PI / 2); return g;
}

// the painted end of a blade that points along +y: the blade's own skin above y0, a hair thicker
export function bladeTip(geo, y0) {
  const g = geo.clone(), P = g.attributes.position, I = g.index, keep = []; for (let j = 0, n = I ? I.count : P.count; j < n; j += 3) { const v = [0, 1, 2].map(q => I ? I.getX(j + q) : j + q); if (v.every(q => P.getY(q) >= y0)) keep.push(...v); }
  g.setIndex(keep); g.computeBoundingSphere(); g.scale(1.03, 1.004, 1.2); return g;
}

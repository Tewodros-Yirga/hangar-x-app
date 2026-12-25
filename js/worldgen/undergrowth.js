// undergrowth.js — what grows and lies between the trees around you: ferns, bushes, rocks, fallen logs and
// stumps. Fixed sets follow the camera (one that falls behind is replanted ahead) and grow in at the edge.
import { lakeIn, riverDist, riverHalf } from './ground.js';
import { rng } from './noise.js';
export function createUndergrowth(THREE, L, ground, blocked, masks) {
  const group = new THREE.Group(), r = rng(31), R = 135, D = 2 * R, UP = 90;
  const geo = f => { const P = [], C = [], N = []; f((q, c, n) => { P.push(...q); C.push(...c); N.push(...n); }); return { P, C, N }; };
  const nrm = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
  // a fern: arching fronds, darker at the heart
  const fern = geo(v => { for (let k = 0; k < 11; k++) { const a = k / 11 * 6.283 + r() * .4, l = .5 + r() * .35, c = Math.cos(a), s = Math.sin(a), lift = 1 + r() * .5, g = .75 + r() * .5, at = t => [c * l * t, .06 + l * (lift * t - lift * .92 * t * t), s * l * t], n = nrm(c * .3, 1, s * .3), K = 9;
    for (let i = 1; i <= K; i++) { const t = i / (K + 1), A = at(t - .035), B = at(t + .035), T = at(Math.min(1, t + .1)), w = .17 * Math.sin(Math.PI * (t * .82 + .14)) * l / .6, q = [.035 + .05 * t, .08 + .09 * t, .018 + .018 * t].map(e => e * g); for (const e of [-1, 1]) { v(A, q.map(e => e * .7), n); v(B, q.map(e => e * .7), n); v([T[0] - s * w * e, T[1] - .03, T[2] + c * w * e], q, n); } }
    const e0 = at(0), e1 = at(1), m = at(.5); for (const [p, q] of [[e0, m], [m, e1]]) { const d = [.05, .07, .02]; v([p[0] - s * .008, p[1], p[2] + c * .008], d, n); v([p[0] + s * .008, p[1], p[2] - c * .008], d, n); v(q, d, n); } } });
  // a bush: small leaves over a lumpy dome, dark inside
  const bush = geo(v => { for (let k = 0; k < 95; k++) { const u = r() * 6.283, h = Math.pow(r(), .7), q = Math.sqrt(1 - h * h * .85), rr = .62 * (.72 + .28 * Math.sin(u * 3 + 1) * Math.cos(h * 5)) * (.8 + r() * .25), x = Math.cos(u) * q * rr, y = .1 + h * .72, z = Math.sin(u) * q * rr, n = nrm(x, y * .9, z), t = nrm(-n[2] + r() * .8 - .4, r() - .5, n[0] + r() * .8 - .4), b = nrm(n[1] * t[2] - n[2] * t[1] + r() * .5, n[2] * t[0] - n[0] * t[2] + .3, n[0] * t[1] - n[1] * t[0] + r() * .5), w = .085 + r() * .06, g = (.45 + .75 * h) * (.75 + r() * .5), c = [.070 * g, .125 * g, .030 * g], p = (i, j) => [x + t[0] * w * i + b[0] * w * j, y + t[1] * w * i + b[1] * w * j, z + t[2] * w * i + b[2] * w * j]; v(p(0, -1.5), c, n); v(p(.75, 0), c, n); v(p(0, 1.5), c.map(e => e * 1.25), n); v(p(0, -1.5), c, n); v(p(0, 1.5), c.map(e => e * 1.25), n); v(p(-.75, 0), c, n); } });
  // a rock: a lumpy, flat-based boulder, moss on top
  const rock = geo(v => { const g = new THREE.IcosahedronGeometry(.5, 1), p = g.attributes.position, m = new Map(), at = i => { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(q => q.toFixed(3)).join(); if (!m.has(k)) m.set(k, .78 + r() * .42); const s = m.get(k); return [p.getX(i) * s * 1.25, Math.max(-.12, p.getY(i) * s * .8 + .12), p.getZ(i) * s]; }; for (let i = 0; i < p.count; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2), e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = nrm(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]), k = .85 + r() * .3, col = n[1] > .75 ? [.12 * k, .15 * k, .065 * k] : [.24 * k, .225 * k, .20 * k]; for (const q of [a, b, c]) v(q, col, nrm(n[0] + q[0] * .6, n[1] + q[1] * .6, n[2] + q[2] * .6)); } });
  // a fallen log with a broken end, and its stump
  const log = geo(v => { const tube = (A, B, r0, r1, col) => { for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, b = (i + 1) / 9 * 6.283, P = (E, q, t) => E === A && A[0] === B[0] ? [E[0] + Math.cos(t) * q, E[1], E[2] + Math.sin(t) * q] : A[0] === B[0] ? [E[0] + Math.cos(t) * q, E[1], E[2] + Math.sin(t) * q] : [E[0], E[1] + Math.cos(t) * q, E[2] + Math.sin(t) * q], n = t => A[0] === B[0] ? [Math.cos(t), 0, Math.sin(t)] : [0, Math.cos(t), Math.sin(t)], k = .8 + r() * .4, c = col.map(e => e * k), c2 = A[0] !== B[0] && Math.cos(a) > .5 ? [.075, .11, .035] : c; const q = [P(A, r0, a), P(A, r0, b), P(B, r1, b), P(B, r1, a)]; v(q[0], c2, n(a)); v(q[1], c2, n(b)); v(q[2], c2, n(b)); v(q[0], c2, n(a)); v(q[2], c2, n(b)); v(q[3], c2, n(a)); const cap = [.30, .22, .13], N1 = A[0] === B[0] ? [0, 1, 0] : [1, 0, 0]; v(B, cap, N1); v(q[3], cap, N1); v(q[2], cap, N1); } }; tube([-2.2, .22, 0], [2.4, .2, 0], .24, .17, [.085, .06, .042]); tube([-3.1, -.2, .3], [-3.1, .42, .3], .34, .27, [.085, .06, .042]); });
  const kind = (G, n, o) => {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(G.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(G.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(G.C, 3));
    const A = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage), S = new Float32Array(n * 3); g.setAttribute('iA', A); for (let i = 0; i < n * 3; i++) S[i] = r();
    const mat = L.patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'ug' + o.key, { vPars: 'attribute vec4 iA; varying float vK;', vNorm: 'float cR=cos(iA.x*37.), sR=sin(iA.x*37.); mat2 rM=mat2(cR,-sR,sR,cR); objectNormal.xz=rM*objectNormal.xz;',
      vBody: `transformed.xz=rM*transformed.xz; float sc=iA.w*(1.-smoothstep(${(R * .72).toFixed(1)},${(R * .97).toFixed(1)},distance(iA.xz,cameraPosition.xz))); transformed*=sc; ${o.sway ? `transformed.xz+=vec2(sin(uTime*1.7+iA.x),cos(uTime*1.4+iA.z))*.02*${o.sway.toFixed(1)}*transformed.y;` : ''} transformed+=iA.xyz; vK=fract(iA.x*7.7+iA.z*3.3);`,
      fPars: 'varying float vK;', fCol: o.tint, fNorm: 'normal=normalize(vNormal);' });
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = .6; mesh.receiveShadow = false; group.add(mesh); return { mesh, g, A, S, n, ...o };
  };
  const GREEN = 'diffuseColor.rgb*=mix(vec3(.75,.85,.8),vec3(1.35,1.1,.8),vK);', GREY = 'diffuseColor.rgb*=.75+.5*vK;';
  const sets = [kind(fern, 1500, { key: 'fern', tint: GREEN, sway: 2, s: [.8, 1.7], sink: .02, ok: (f, q) => f > .45 && q < .95 }), kind(bush, 800, { key: 'bush', tint: GREEN, sway: 1, s: [.9, 2.3], sink: .08, ok: (f, q) => q < (f > .35 ? .85 : .07) }), kind(rock, 300, { key: 'rock', tint: GREY, s: [.4, 2], sink: .05, ok: (f, q) => q < (f > .35 ? .6 : .13) }), kind(log, 90, { key: 'log', tint: GREY, s: [.8, 1.4], sink: .03, ok: (f, q) => f > .5 && q < .7 })];
  let at = [1e9, 1e9];
  return { group, update(cam, q) {
    const show = q !== 'low' && cam.y - ground.heightAt(cam.x, cam.z) < UP; group.visible = show; if (!show) { at = [1e9, 1e9]; return; }
    const mv = Math.hypot(cam.x - at[0], cam.z - at[1]); if (mv < 2.5) return; const jump = mv > D; at = [cam.x, cam.z];
    for (const k of sets) { const n = q === 'high' ? k.n : k.n >> 1, a = k.A.array; k.g.instanceCount = n; let ch = false;
      for (let i = 0; i < n; i++) { const X = Math.floor((cam.x - k.S[i * 3] * D) / D + .5) * D + k.S[i * 3] * D, Z = Math.floor((cam.z - k.S[i * 3 + 1] * D) / D + .5) * D + k.S[i * 3 + 1] * D, j = i * 4; if (!jump && Math.abs(a[j] - X) < .01 && Math.abs(a[j + 2] - Z) < .01) continue; ch = true;
        const h = Math.sin(X * 12.9898 + Z * 78.233) * 43758.5453, u = h - Math.floor(h), m = masks(X, Z); let s = 0;
        if (!(Math.abs(X - 60) < 490 && Z > -430 && Z < 2110) && m.farm < .15 && m.town < .12 && k.ok(m.forest, u) && lakeIn(X, Z) < (Z < -6900 ? -100 : -9) && riverDist(X, Z) > riverHalf(Z) + 5 && !blocked(X, Z)) s = k.s[0] + (k.s[1] - k.s[0]) * k.S[i * 3 + 2];
        a[j] = X; a[j + 2] = Z; a[j + 1] = s ? ground.heightAt(X, Z) - k.sink * s : -999; a[j + 3] = s; }
      if (ch) k.A.needsUpdate = true; } } };
}

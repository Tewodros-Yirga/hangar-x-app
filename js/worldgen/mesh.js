// mesh.js — small geometry writer used by the worker: triangles with colour and a "surface" code the
// building shader understands (fac = metres along the wall, metres up, surface type, random seed).
export const S = { PLAIN: 0, HOUSE: 1, FLAT: 2, OFFICE: 3, GLASS: 4, TILES: 5, ROOF: 6, METAL: 7, CONCRETE: 8, LAMP: 9, SOLAR: 10, LED: 11, SHOP: 12, BAND: 13, FINS: 14, STONE: 15 };
const grow = (a, n) => { const b = new a.constructor(Math.max(n, a.length * 2)); b.set(a); return b; };
export class Mesh {
  constructor() { this.nv = 0; this.ni = 0; this.p = new Float32Array(3072); this.n = new Int8Array(4096); this.c = new Uint8Array(4096); this.f = new Float32Array(4096); this.i = new Uint32Array(1536); }
  v(q, nx, ny, nz, col, u, w, t, sd) {
    const k = this.nv++; if (k * 3 + 3 > this.p.length) this.p = grow(this.p, k * 3 + 3); if (k * 4 + 4 > this.n.length) { this.n = grow(this.n, k * 4 + 4); this.c = grow(this.c, k * 4 + 4); this.f = grow(this.f, k * 4 + 4); }
    this.p[k * 3] = q[0]; this.p[k * 3 + 1] = q[1]; this.p[k * 3 + 2] = q[2]; const j = k * 4; this.n[j] = nx * 127; this.n[j + 1] = ny * 127; this.n[j + 2] = nz * 127; for (let e = 0; e < 3; e++) this.c[j + e] = Math.max(0, Math.min(255, col[e] * 255)); this.c[j + 3] = 255; this.f[j] = u; this.f[j + 1] = w; this.f[j + 2] = t; this.f[j + 3] = sd; return k;
  }
  ix(...a) { if (this.ni + a.length > this.i.length) this.i = grow(this.i, this.ni + a.length); for (const k of a) this.i[this.ni++] = k; }
  static nrm(a, b, c) { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], X = c[0] - a[0], Y = c[1] - a[1], Z = c[2] - a[2], n = [y * Z - z * Y, z * X - x * Z, x * Y - y * X], l = Math.hypot(...n) || 1; return n.map(v => v / l); }
  tri(a, b, c, col, t = 0, sd = 0, ua = [0, 0], ub = [0, 0], uc = [0, 0]) { const n = Mesh.nrm(a, b, c); this.ix(this.v(a, ...n, col, ua[0], ua[1], t, sd), this.v(b, ...n, col, ub[0], ub[1], t, sd), this.v(c, ...n, col, uc[0], uc[1], t, sd)); }
  quad(a, b, c, d, col, t = 0, sd = 0, w = 0, h = 0, v0 = 0) {
    let n = Mesh.nrm(a, b, c); if (!n[0] && !n[1] && !n[2]) n = Mesh.nrm(a, c, d); const A = this.v(a, ...n, col, 0, v0, t, sd), B = this.v(b, ...n, col, w, v0, t, sd), C = this.v(c, ...n, col, w, v0 + h, t, sd), D = this.v(d, ...n, col, 0, v0 + h, t, sd); this.ix(A, B, C, A, C, D);
  }
  // a quad with its own normals: rounded bodies look round
  sq(p, n, col, t = 0, sd = 0, uv = [[0, 0], [0, 0], [0, 0], [0, 0]]) { const k = p.map((q, i) => this.v(q, ...n[i], col, uv[i][0], uv[i][1], t, sd)); this.ix(k[0], k[1], k[2], k[0], k[2], k[3]); }
  // rings of points (each {p, n}) joined into a smooth skin; close = wrap around
  skin(rings, col, t = 0, sd = 0, close = true, two = false) { let v = 0; for (let i = 0; i < rings.length - 1; i++) { const A = rings[i], B = rings[i + 1], N = A.length, dv = Math.hypot(...A[0].p.map((q, k) => q - B[0].p[k])); let u = 0; for (let j = 0; j < (close ? N : N - 1); j++) { const J = (j + 1) % N, du = Math.hypot(...A[j].p.map((q, k) => q - A[J].p[k])), uv = [[u, v], [u + du, v], [u + du, v + dv], [u, v + dv]], c = typeof col === 'function' ? col(i, j) : col, P = [A[j], A[J], B[J], B[j]]; this.sq(P.map(q => q.p), P.map(q => q.n), c, t, sd, uv); if (two) this.sq(P.map(q => q.p).reverse(), P.map(q => q.n.map(w => -w)).reverse(), c, 0, sd); u += du; } v += dv; } }
  // an upright prism over a polygon (counter-clockwise seen from above in x/z with x = west): walls + top
  prism(pts, y0, y1, col, t, sd, topCol = col, topT = S.ROOF, pts1 = pts) {
    const n = pts.length;
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], A = pts1[i], B = pts1[(i + 1) % n], w = Math.hypot(b[0] - a[0], b[1] - a[1]); this.quad([b[0], y0, b[1]], [a[0], y0, a[1]], [A[0], y1, A[1]], [B[0], y1, B[1]], col, t, sd + i * 0.013, w, y1 - y0, this.base == null ? 0 : y0 - this.base); }
    const e0 = pts1[0], e1 = pts1[1], el = Math.hypot(e1[0] - e0[0], e1[1] - e0[1]) || 1, ex = (e1[0] - e0[0]) / el, ez = (e1[1] - e0[1]) / el, lc = q => [(q[0] - e0[0]) * ex + (q[1] - e0[1]) * ez, (q[1] - e0[1]) * ex - (q[0] - e0[0]) * ez];   // (metres along the first edge)
    if (topCol) for (let i = 1; i < n - 1; i++) this.tri([pts1[0][0], y1, pts1[0][1]], [pts1[i + 1][0], y1, pts1[i + 1][1]], [pts1[i][0], y1, pts1[i][1]], topCol, topT, sd, lc(pts1[0]), lc(pts1[i + 1]), lc(pts1[i]));
  }
  out() { return { p: this.p.slice(0, this.nv * 3), n: this.n.slice(0, this.nv * 4), c: this.c.slice(0, this.nv * 4), f: this.f.slice(0, this.nv * 4), i: this.nv < 65536 ? new Uint16Array(this.i.subarray(0, this.ni)) : this.i.slice(0, this.ni) }; }
}
// the same building seen from far away: whatever is narrower than about 1.7 m is left out (half the triangles)
export class FarMesh extends Mesh {
  constructor() { super(); this.far = true; }
  quad(a, b, c, d, ...r) { if (Math.min(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Math.hypot(a[0] - d[0], a[1] - d[1], a[2] - d[2])) >= 1.7) super.quad(a, b, c, d, ...r); }
  tri(a, b, c, ...r) { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], X = c[0] - a[0], Y = c[1] - a[1], Z = c[2] - a[2]; if (Math.hypot(y * Z - z * Y, z * X - x * Z, x * Y - y * X) >= 14) super.tri(a, b, c, ...r); }
}
// takes shapes and forgets them: for the half of a building that is not wanted now
export const noMesh = () => Object.assign(new Mesh(), { skip: true, v: () => 0, ix() {}, tri() {}, quad() {}, sq() {}, skin() {}, prism() {} });
export const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255].map(v => v ** 2.2);
// a rectangle's corners: centre, angle, size (local u,v offset)
export const rect = (x, z, a, w, d, u = 0, v = 0) => { const c = Math.cos(a), s = Math.sin(a); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => { const X = u + p * w / 2, Z = v + q * d / 2; return [x + X * c - Z * s, z + X * s + Z * c]; }); };

// mesh.js — small geometry writer used by the worker: triangles with colour and a "surface" code the
// building shader understands (fac = metres along the wall, metres up, surface type, random seed).
export const S = { PLAIN: 0, HOUSE: 1, FLAT: 2, OFFICE: 3, GLASS: 4, TILES: 5, ROOF: 6, METAL: 7, CONCRETE: 8, LAMP: 9, SOLAR: 10 };
export class Mesh {
  constructor() { this.p = []; this.n = []; this.c = []; this.f = []; }
  tri(a, b, c, col, t, sd, ua = [0, 0], ub = [0, 0], uc = [0, 0]) {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], X = c[0] - a[0], Y = c[1] - a[1], Z = c[2] - a[2];
    let nx = y * Z - z * Y, ny = z * X - x * Z, nz = x * Y - y * X; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const [q, u] of [[a, ua], [b, ub], [c, uc]]) { this.p.push(q[0], q[1], q[2]); this.n.push(nx, ny, nz); this.c.push(col[0], col[1], col[2]); this.f.push(u[0], u[1], t, sd); }
  }
  quad(a, b, c, d, col, t = 0, sd = 0, w = 0, h = 0, v0 = 0) { this.tri(a, b, c, col, t, sd, [0, v0], [w, v0], [w, v0 + h]); this.tri(a, c, d, col, t, sd, [0, v0], [w, v0 + h], [0, v0 + h]); }
  // an upright prism over a polygon (counter-clockwise seen from above in x/z with x = west): walls + top
  prism(pts, y0, y1, col, t, sd, topCol = col, topT = S.ROOF, pts1 = pts) {
    const n = pts.length; let u = 0;
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], A = pts1[i], B = pts1[(i + 1) % n], w = Math.hypot(b[0] - a[0], b[1] - a[1]); this.quad([b[0], y0, b[1]], [a[0], y0, a[1]], [A[0], y1, A[1]], [B[0], y1, B[1]], col, t, sd + i * 0.013, w, y1 - y0); u += w; }
    if (topCol) for (let i = 1; i < n - 1; i++) this.tri([pts1[0][0], y1, pts1[0][1]], [pts1[i + 1][0], y1, pts1[i + 1][1]], [pts1[i][0], y1, pts1[i][1]], topCol, topT, sd, pts1[0], pts1[i + 1], pts1[i]);
  }
  out() { return { p: new Float32Array(this.p), n: new Int8Array(this.n.map(v => Math.round(v * 127))), c: new Uint8Array(this.c.map(v => Math.max(0, Math.min(255, v * 255)))), f: new Float32Array(this.f) }; }
}
export const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255].map(v => v ** 2.2);
// a rectangle's corners: centre, angle, size (local u,v offset)
export const rect = (x, z, a, w, d, u = 0, v = 0) => { const c = Math.cos(a), s = Math.sin(a); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => { const X = u + p * w / 2, Z = v + q * d / 2; return [x + X * c - Z * s, z + X * s + Z * c]; }); };

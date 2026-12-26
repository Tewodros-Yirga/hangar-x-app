// ships.js — hulls and superstructures, shared by the port, the marina and everything that sails.
// Every builder writes into a Mesh with the bow towards +z and the waterline at y = 0.
import { S, hex, rect } from './mesh.js';
const WH = hex(0xf4f4f1), GL = [.022, .036, .05], RED = hex(0x8c2a22), WD = hex(0xa9794a), DK = hex(0x2a2e33), ST = hex(0xb9bec4), Y = hex(0xf1ab15);
// a round-bilged hull: stations from stern to bow, each a section from keel to rail
export function hull(M, l, w, d, h, col, o = {}) {
  const n = o.n || 14, R = [], sheer = o.sheer ?? .25, fine = o.fine ?? .42;
  for (let i = 0; i <= n; i++) { const t = i / n, f = t < fine ? .86 + .14 * Math.sin(t / fine * Math.PI / 2) : Math.cos((t - fine) / (1 - fine) * Math.PI / 2) ** (o.blunt ?? .7), z = (t - .5) * l, y1 = h * (1 + sheer * Math.max(0, (t - .55) / .45) ** 2), rake = t > .9 ? 0 : 0, b = Math.max(.012, f) * w / 2, kn = Math.max(0, 1 - Math.max(0, (t - .72) / .28) ** 2);
    R.push([[0, -d * (.4 + .6 * kn)], [b * .62 * kn, -d * .86 * (.4 + .6 * kn)], [b * (.86 * kn + .10), -d * .3], [b * (.93 - .10 * (1 - kn)), 0], [b * .97, y1 * .22], [b, y1]].map(([x, y], k) => [x, y, z + (k - 3) * (t > .86 ? (t - .86) / .14 : 0) * h * .16])); }
  for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) { const a = R[i][k], b = R[i][k + 1], c = R[i + 1][k + 1], e = R[i + 1][k], cc = k < 3 ? o.under || RED : k === 3 ? o.boot || col : col, m = p => [-p[0], p[1], p[2]]; M.quad(a, b, c, e, cc); M.quad(m(e), m(c), m(b), m(a), cc); }
  for (let i = 0; i < n; i++) { const a = R[i][5], b = R[i + 1][5], m = p => [-p[0], p[1], p[2]], q = o.deck || WD; const dn = p => [p[0], p[1] - (o.rail || 0), p[2]]; M.quad(m(dn(a)), m(dn(b)), dn(b), dn(a), q); }
  { const a = R[0], m = p => [-p[0], p[1], p[2]]; for (let k = 0; k < 5; k++) M.quad(a[k + 1], a[k], m(a[k]), m(a[k + 1]), k < 3 ? o.under || RED : col); }
}
const bx = (M, x, z, w, l, y0, y1, c, t = 0, tc = c, w1 = w, l1 = l, dz = 0) => M.prism(rect(x, z, 0, w, l), y0, y1, c, t, .37, tc, 0, rect(x, z + dz, 0, w1, l1));
export function motorYacht(M, k = 1) {                              // 22 m: raked decks with dark glass
  hull(M, 22 * k, 5.4 * k, 1.1 * k, 2.1 * k, WH, { sheer: .35, fine: .35, blunt: .62, under: hex(0x1b2a3f), boot: Y });
  bx(M, 0, -1.6 * k, 4.3 * k, 11.5 * k, 2.0 * k, 2.5 * k, WH); bx(M, 0, -1.4 * k, 4.1 * k, 11 * k, 2.5 * k, 3.6 * k, GL, 0, WH, 3.7 * k, 8.6 * k, -.9 * k); bx(M, 0, -2.2 * k, 4.4 * k, 9.6 * k, 3.6 * k, 3.85 * k, WH);
  bx(M, 0, -1.8 * k, 3.2 * k, 5.6 * k, 3.85 * k, 4.9 * k, GL, 0, WH, 2.8 * k, 3.8 * k, -.6 * k); bx(M, 0, -2.6 * k, 3.6 * k, 5.2 * k, 4.9 * k, 5.08 * k, WH); bx(M, 0, -3.4 * k, .18 * k, .5 * k, 5.08 * k, 7 * k, ST); bx(M, 0, -3.4 * k, 1.5 * k, .3 * k, 6.1 * k, 6.25 * k, WH); bx(M, 0, -2.1 * k, .92 * k, .92 * k, 5.08 * k, 5.75 * k, WH);
  bx(M, 0, -9.6 * k, 3.9 * k, 2 * k, .5 * k, .72 * k, WD);
  // white posts between the windows, a line of ports in the hull, cushions, a steel rail round the bow
  const q = (a, b, c, d, col) => { const s = v => v.map(e => e * k); M.quad(s(a), s(b), s(c), s(d), col); M.quad(s(d), s(c), s(b), s(a), col); };
  for (const s of [-1, 1]) { for (let i = 1; i < 5; i++) { const zb = -6.9 + 11 * i / 5, zt = -6.6 + 8.6 * i / 5; q([s * 2.07, 2.5, zb], [s * 2.07, 2.5, zb + .16], [s * 1.87, 3.6, zt + .16], [s * 1.87, 3.6, zt], WH); } for (let i = 1; i < 3; i++) { const zb = -4.6 + 5.6 * i / 3, zt = -4.3 + 3.8 * i / 3; q([s * 1.62, 3.85, zb], [s * 1.62, 3.85, zb + .13], [s * 1.42, 4.9, zt + .13], [s * 1.42, 4.9, zt], WH); }
    for (let i = 0; i < 5; i++) { const z = -6.5 + i * 2; q([s * 2.72, 1.05, z], [s * 2.72, 1.05, z + 1.15], [s * 2.74, 1.38, z + 1.15], [s * 2.74, 1.38, z], [.022, .036, .05]); }
    const R = [[2.45, 2.3, 3], [2.1, 2.45, 5.2], [1.6, 2.65, 7.4], [.95, 2.85, 9.3], [0, 3, 10.8]]; for (let i = 0; i < 4; i++) { const [a, b, c] = R[i], [d, e, f] = R[i + 1]; for (const h of [.42, .78]) q([s * a, b + h, c], [s * d, e + h, f], [s * d, e + h + .05, f], [s * a, b + h + .05, c], ST); q([s * a, b - .2, c], [s * a, b - .2, c + .05], [s * a, b + .8, c + .05], [s * a, b + .8, c], ST); } }
  bx(M, 0, -7.4 * k, 3 * k, .9 * k, 2.5 * k, 2.95 * k, [.62, .55, .42]); bx(M, 0, 5.2 * k, 2.2 * k, 2.4 * k, 2.1 * k, 2.5 * k, [.62, .55, .42]); bx(M, 0, -3.9 * k, 2.4 * k, .8 * k, 5.08 * k, 5.5 * k, [.62, .55, .42]);
}
export function sailYacht(M, up = true) {                           // 13 m; sails set (up) or furled on the boom
  hull(M, 13, 3.7, 1.0, 1.15, WH, { sheer: .28, fine: .45, blunt: .75, under: hex(0x274a6b), boot: hex(0x24395a) }); bx(M, 0, .4, 1.9, 4.4, 1.1, 1.75, WH, 0, WH, 1.5, 3.4); bx(M, 0, .4, 1.96, 3.3, 1.28, 1.55, GL); bx(M, 0, 1.3, .14, .18, 1.1, 17.2, ST); bx(M, 0, -1.5, .12, 5.4, 2.25, 2.4, ST);
  const both = (a, b, c) => { M.tri(a, b, c, WH); M.tri(c, b, a, WH); }, belly = (P0, P1, P2, bulge, n) => { for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const p = (u, v) => { const y = P0[1] + (P2[1] - P0[1]) * u, L0 = [0, 0, P0[2] + (P2[2] - P0[2]) * u], R0 = P1[2] + (P2[2] - P1[2]) * u; return [Math.sin(v * Math.PI) * bulge * (1 - u) ** .6, y, L0[2] + (R0 - L0[2]) * v]; }, u0 = i / n, u1 = (i + 1) / n, v0 = j / 3, v1 = (j + 1) / 3; both(p(u0, v0), p(u0, v1), p(u1, v0)); both(p(u0, v1), p(u1, v1), p(u1, v0)); } };
  if (up) { belly([0, 2.5, 1.15], [0, 2.5, -4.1], [0, 16.8, 1.1], .75, 6); belly([0, 1.7, 6.2], [0, 1.9, .9], [0, 14.6, 1.6], .85, 5); } else bx(M, 0, -1.5, .34, 5, 2.4, 2.75, hex(0x24395a));
  bx(M, 0, 1.3, 1.9, .1, 10.6, 10.74, ST); bx(M, 0, -3.5, .28, .28, 1.1, 2.1, ST); bx(M, 0, -3.66, .92, .08, 1.7, 2.5, DK);
}
export function dinghy(M) { hull(M, 7.5, 2.5, .45, .85, WH, { under: hex(0x24395a), blunt: .6 }); bx(M, 0, -.2, 1.5, 1.6, .8, 1.35, WH); bx(M, 0, .55, 1.5, .1, 1.3, 1.85, GL, 0, GL, 1.3, .1, -.3); bx(M, 0, -3.8, .5, .5, .5, 1.35, DK); }
const BOX = [0xa8352b, 0x1f5f8f, 0x2f7a4a, 0xd9822b, 0xc9c4b8, 0x5a6470, 0xf1ab15, 0x7d2f45].map(hex);
export function containers(M, x0, z0, nx, nz, hMax, y, seed = 1, along = 1) { for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { let r = Math.abs(Math.sin((i * 12.9 + j * 78.2 + seed) * 43.7) * 4375.5) % 1; const n = Math.max(0, Math.round(hMax * (.45 + .75 * r) - .3)); for (let k = 0; k < Math.min(n, hMax); k++) { r = (r * 7.31 + .17) % 1; M.prism(rect(x0 + i * 2.6, z0 + j * 12.9, 0, 2.44, 12.2), y + k * 2.6, y + k * 2.6 + 2.55, BOX[(r * 8) | 0], S.METAL, r, BOX[(r * 8) | 0], 0); } } }
export function containerShip(M) {                                   // 186 m
  hull(M, 186, 28, 7, 9, hex(0x1b3350), { n: 20, sheer: .3, fine: .3, blunt: .5, deck: hex(0x6d3b32) }); containers(M, -11.7, -44, 10, 9, 6, 9.2, 3); bx(M, 0, -70, 27, 13, 9, 33, WH, S.BAND); bx(M, 0, -69, 31, 9, 33, 36.4, WH, S.BAND); bx(M, 0, -69, 36, 3.2, 33.4, 35.8, WH); bx(M, 0, -64.35, 26, .25, 34.4, 35.9, GL); bx(M, 0, -81, 9, 8, 9, 38, hex(0x1b3350), 0, DK); bx(M, 0, -81, 9.1, 8.1, 31, 34, Y); bx(M, 0, -82, 2.2, 2.2, 38, 40.5, DK); bx(M, 0, -69, .6, .6, 36.4, 47, ST); bx(M, 0, -69, 4.8, .3, 43.2, 43.8, ST); for (const sx of [-5.2, 5.2]) bx(M, sx, -69, 1.9, 1.9, 36.4, 38.3, WH); bx(M, 0, 84, .6, .6, 9, 24, ST); bx(M, 0, 86, 3.8, 4.2, 9, 10.6, DK); bx(M, 0, 80, 5.2, 2.4, 9, 10.4, DK); for (const sx of [-4.8, 4.8]) bx(M, sx, 84, .9, .9, 6.2, 8.0, DK);
}
export function cruiseShip(M) {                                      // 260 m
  hull(M, 260, 33, 8, 12, WH, { n: 22, sheer: .35, fine: .3, blunt: .55, under: hex(0x24395a), boot: hex(0x24395a) });
  for (let k = 0; k < 7; k++) bx(M, 0, -10 - k * 1.2, 32 - k * .3, 204 - k * 6, 12 + k * 3, 15 + k * 3, WH, S.BAND, hex(0xc9b48c)); bx(M, 0, 78, 34, 13, 33, 37, GL, 0, WH); bx(M, 0, 79, 41, 4.5, 33.4, 36.6, WH); bx(M, 0, -62, 11, 24, 33, 49, hex(0x24395a), 0, DK, 9, 15, -4); bx(M, 0, -64, 11.4, 22, 42, 44.5, Y, 0, Y, 10.6, 19, -1); for (const z of [-12, 22]) { bx(M, 0, z, 16, 20, 33.02, 33.5, WH); bx(M, 0, z, 13, 17, 33.5, 33.6, [.04, .38, .45]); } bx(M, 0, 60, 10, 10, 33, 45, WH, 0, WH, 2, 2); bx(M, 0, 60, 1.2, 1.2, 45, 54, ST); for (const x of [-9, 9]) bx(M, x, 46, 3.2, 3.2, 33, 36.2, WH, 0, WH, 1.6, 1.6);
  for (const s of [-1, 1]) for (let z = -92; z < 70; z += 13) { bx(M, s * 17, z, 2.6, 9.5, 14.5, 17, Y, 0, WH); for (const d of [-3.4, 3.4]) bx(M, s * 15.8, z + d, .45, .45, 14.2, 18.2, ST); }
  for (const sx of [-5.5, 5.5]) bx(M, sx, 60, 2.8, 2.8, 33, 35.8, WH); for (const z of [-24, 10]) for (const sx of [-11, 11]) { bx(M, sx, z, .22, .22, 33, 35.4, DK); bx(M, sx, z, 3.2, 3.2, 35.4, 35.7, WH); }
}
export function ferry(M) {                                           // 58 m
  hull(M, 58, 13, 2.6, 4.4, hex(0x24395a), { n: 14, fine: .35, blunt: .5, deck: ST, sheer: .2 }); bx(M, 0, -4, 12.4, 42, 4.3, 7.4, WH, S.BAND); bx(M, 0, -5, 11.4, 36, 7.4, 10.4, WH, S.BAND, ST); bx(M, 0, 9, 9, 6, 10.4, 13, GL, 0, WH, 8, 4.4, -.6); bx(M, 0, 9, 13.6, 2, 10.6, 12.4, WH); bx(M, 0, -14, 4, 5, 10.4, 15, Y, 0, DK); bx(M, 0, 7, .3, .3, 13, 18, ST); bx(M, 0, 7, 2.6, .25, 16.4, 16.8, ST); bx(M, 2.6, 7.6, 1.5, 1.5, 13, 14.4, WH); bx(M, 0, 28.4, 6.4, 1.4, 3.6, 4.55, DK); bx(M, 0, -25.5, .18, .18, 4.4, 10.5, ST); for (const s of [-1, 1]) { bx(M, s * 5.65, -8.5, .14, 27, 10.4, 11.2, WH); for (const z of [-14, 2]) bx(M, s * 5.85, z, .22, .85, 10.6, 11.45, hex(0xff6b1a)); }
}

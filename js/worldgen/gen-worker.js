// gen-worker.js — everything heavy happens here, off the drawing thread: unpacking the baked region,
// ground tiles, where each tree stands, city meshes, roads, water, mountain shadows, cloud noise.
import * as G from './ground.js';
import { makeNoise, rng, clamp, mix, smooth } from './noise.js';
import { Mesh, S, hex, rect } from './mesh.js';
import { building, setBlocked } from './architecture.js';
const { N, CELL, HALF } = G, M = N / 2, NZ = makeNoise(G.SEED + 3);
let H, calm, flow, map, ground, forest, SH;
const hash = new Map(), HC = 100, key = (x, z) => Math.floor(x / HC) * 1e5 + Math.floor(z / HC), into = (x, z, o) => { const k = key(x, z); hash.has(k) ? hash.get(k).push(o) : hash.set(k, [o]); };
const gun = async (u) => new Uint8Array(await new Response((await fetch(u)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
const post = (id, o, t = []) => self.postMessage({ id, ...o }, t);

async function init(base) {
  const [a, c, f, m] = await Promise.all([gun(base + 'height.bin'), gun(base + 'calm.bin'), gun(base + 'flow.bin'), fetch(base + 'map.json').then(r => r.json())]);
  H = new Float32Array(N * N); for (let j = 0; j < N; j++) { let p = 0; for (let i = 0; i < N; i++) { const k = j * N + i, z = a[k] | a[N * N + k] << 8; p = (p + ((z >> 1) ^ -(z & 1))) & 0xffff; H[k] = p / 10 - 500; } }
  calm = c; flow = f; map = m; ground = G.makeGround(H, calm);
  map.buildings.forEach(b => into(b[0], b[1], { b, r: Math.hypot(b[3], b[4]) / 2 }));
  for (const r of map.roads) for (let i = 0; i < r.p.length; i += 4) into(r.p[i], r.p[i + 2], { x: r.p[i], z: r.p[i + 2], r: Math.hypot(r.w / 2, 10) + 1.5 });
  // no trees through the metro: a clear strip along it, wider where it dives into the tunnel
  if (map.metro) { const p = map.metro.p; for (let i = 0; i < p.length; i += 3) { const up = p[i + 1] - ground.heightAt(p[i], p[i + 2]); if (up > -11) into(p[i], p[i + 2], { x: p[i], z: p[i + 2], r: up < 7 ? 17 : 10 }); } }
}
const blocked = (x, z, pad) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of hash.get(key(x + i * HC, z + j * HC)) || []) { if (o.b) { const [bx, bz, a, w, d] = o.b, c = Math.cos(a), s = Math.sin(a), X = x - bx, Z = z - bz; if (Math.abs(X * c + Z * s) < w / 2 + pad && Math.abs(-X * s + Z * c) < d / 2 + pad) return true; } else if (Math.hypot(o.x - x, o.z - z) < o.r + pad * .5) return true; } return false; };

// masks: what grows / what is built where. A: slope normal, forest, moisture (2048²). B: city, farmland, bare rock, height (1024²)
function masks() {
  const A = new Uint8Array(N * N * 4), B = new Uint8Array(M * M * 4), urb = new Float32Array(M * M);
  for (const b of map.buildings) { const i = Math.round((b[0] + HALF) / 40), j = Math.round((b[1] + HALF) / 40), w = b[6] < 2 ? .10 : .7; for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) { const k = (j + q) * M + i + p; if (k > 0 && k < M * M) urb[k] += w * Math.max(0, 1 - Math.hypot(p, q) / 2.7); } }
  forest = new Uint8Array(M * M);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const k = j * M + i, x = -HALF + i * 40, z = -HALF + j * 40, h = H[j * 2 * N + i * 2], i1 = Math.min(N - 1, i * 2 + 2), j1 = Math.min(N - 1, j * 2 + 2), s = Math.hypot(H[j * 2 * N + i1] - h, H[j1 * N + i * 2] - h) / 40;
    const fl = G.floorAt(x, z), rel = h - fl, u = Math.min(1, urb[k]), rd = z < 13000 ? G.riverDist(x, z) - G.riverHalf(z) : 1e4, n1 = NZ.fbm(x / 900, z / 900, 4), n2 = NZ.fbm(x / 2600 + 5, z / 2600, 3), li = G.lakeIn(x, z), wet = flow[k] / 255;
    let f = smooth(-.32, .1, n1 + n2 * .6 + smooth(25, 130, rel) * .42 + wet * .3 - .12) * smooth(1420, 1080, h + n1 * 260) * smooth(1.15, .7, s);
    const flat = smooth(45, 15, rel) * smooth(.12, .05, s); f = mix(f, smooth(.12, .3, n1 + n2 * .3) * .85, flat);        // groves on the valley floor
    f = Math.max(f, smooth(70, 20, rd) * smooth(4, 12, rd) * smooth(-.3, .2, NZ.n2(x / 160, z / 160)) * .8, li > -90 && li < -12 ? smooth(-.2, .25, n1) * .8 : 0);
    const air = Math.abs(x - 60) < 560 && z > -900 && z < 2300; if (li > -10 || rd < 4 || air) f = 0; f *= 1 - smooth(.05, .5, u);
    forest[k] = f * 255; B[k * 4] = u * 255; B[k * 4 + 1] = air ? 0 : flat * (1 - f) * smooth(.2, .02, u) * smooth(-.55, -.2, n2 + .1) * 255; B[k * 4 + 2] = clamp(calm[k] * .8, 0, 255); B[k * 4 + 3] = clamp((h + 60) / 11, 0, 255);
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, l = H[k - (i ? 1 : 0)], r = H[k + (i < N - 1 ? 1 : 0)], d = H[k - (j ? N : 0)], u = H[k + (j < N - 1 ? N : 0)], nx = l - r, nz = d - u, q = 127 / Math.hypot(nx, 2 * CELL, nz), m = (j >> 1) * M + (i >> 1);
    A[k * 4] = 128 + nx * q; A[k * 4 + 1] = 128 + nz * q; A[k * 4 + 2] = forest[m]; A[k * 4 + 3] = flow[m];
  }
  SH = new Float32Array(M * M); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) SH[j * M + i] = H[j * 2 * N + i * 2];
  farmA = new Uint8Array(M * M); for (let k = 0; k < M * M; k++) farmA[k] = B[k * 4 + 1];
  return { A, B };
}
// where mountains shade the land for this sun (a sweep along the light over the height grid)
function sunShade(sx, sy, sz) {
  const O = new Uint8Array(M * M), l = Math.hypot(sx, sz) || 1e-4, tan = sy / l, big = Math.max(Math.abs(sx), Math.abs(sz)) / l, dx = sx / l / big, dz = sz / l / big, rise = 40 / big * tan;
  if (tan > 1.4) return O.fill(255);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const h = SH[j * M + i]; let lit = 1;
    for (let q = 2, st = 1; q < 260; q += st) { const x = i + dx * q, z = j + dz * q; if (x < 0 || z < 0 || x >= M || z >= M) break; const y = h + rise * q, c = SH[(z | 0) * M + (x | 0)] - y; if (y > 2650) break; if (c > -6) { lit = Math.min(lit, clamp(.5 - c / (6 + q * .9), 0, 1)); if (lit <= 0) break; } if (q > 24) st = 2; if (q > 90) st = 4; }
    O[j * M + i] = lit * 255;
  }
  return O;
}
const wetAt = (x, z, h) => (G.lakeIn(x, z) > -300 || (z < 13000 && G.riverDist(x, z) < G.riverHalf(z) + 90)) ? h - G.waterLevel(z) : 50;
function tile(x0, z0, size) {
  const n = 48, st = size / n, R = n + 3, h = new Float32Array(R * R), c = (n + 1) ** 2, sk = 4 * (n + 1), P = new Float32Array((c + sk) * 3), Q = new Int8Array((c + sk) * 4), W = new Float32Array(c + sk);
  for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) h[j * R + i] = ground.heightAt(x0 + (i - 1) * st, z0 + (j - 1) * st);
  let lo = 1e9, hi = -1e9, v = 0; const at = (i, j, drop) => { const k = (j + 1) * R + i + 1, y = h[k], nx = h[k - 1] - h[k + 1], nz = h[k - R] - h[k + R], q = 127 / Math.hypot(nx, 2 * st, nz); P.set([i * st, y - drop, j * st], v * 3); Q.set([nx * q, 2 * st * q, nz * q, 0], v * 4); W[v] = wetAt(x0 + i * st, z0 + j * st, y); v++; lo = Math.min(lo, y - drop); hi = Math.max(hi, y); };
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) at(i, j, 0);
  const D = size * .05 + 2; for (let i = 0; i <= n; i++) at(i, 0, D); for (let i = 0; i <= n; i++) at(i, n, D); for (let j = 0; j <= n; j++) at(0, j, D); for (let j = 0; j <= n; j++) at(n, j, D);
  return { P, Q, W, lo, hi };
}
const ih = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) & 1023) / 1024; };
// hedgerows: trees along the field boundaries the ground shader draws (same sums, same hash)
function hedge(x, z, k) { if (farmA[k] < 90) return 0; const fx0 = .955 * x + .296 * z, fy = -.296 * x + .955 * z; const row = Math.floor(fy / 118), fx = fx0 + ih(row, 3) * 170, S = 150 + 90 * ih(row, 9), ex = Math.abs(fx / S - Math.floor(fx / S) - .5) * S, ey = Math.abs(fy / 118 - row - .5) * 118, d = Math.min(S / 2 - ex, 59 - ey); return d < 4.2 ? .75 * smooth(-.15, .35, NZ.n2(x / 130, z / 130)) : 0; }
let farmA; const TREE = 200;
function trees(cx, cz) {
  const x0 = cx * TREE, z0 = cz * TREE, r = rng(cx * 73856093 ^ cz * 19349663), L = [[], []], st = 8.2;
  const add = (x, z, sp, sc) => { L[sp].push(x, ground.heightAt(x, z) - .25, z, sc, r() * 6.283, r(), r(), sp); };
  for (let a = 0; a < TREE; a += st) for (let b = 0; b < TREE; b += st) {
    const x = x0 + a + r() * st * .95, z = z0 + b + r() * st * .95, gx = (x + HALF) / 40, gz = (z + HALF) / 40, q = r(), q2 = r(), q3 = r(); if (gx < 1 || gz < 1 || gx > M - 2 || gz > M - 2) continue;
    const i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, k = j * M + i, f = mix(mix(forest[k], forest[k + 1], u), mix(forest[k + M], forest[k + M + 1], u), v) / 255, h = SH[k];
    const cityish = mix(0, .5, smooth(3300, 2300, Math.hypot(x - G.CITY.x, z - G.CITY.z))) * smooth(90, 20, farmA[k]), clump = smooth(.0, .35, f + NZ.n2(x / 60, z / 60) * .28) * f;
    if (q > Math.max(clump * .95 + f * .1, cityish, .004, hedge(x, z, k))) continue;
    if (Math.abs(x - 60) < 520 && z > -700 && z < 2250) continue; if (G.lakeIn(x, z) > -9 || (z < 13000 && G.riverDist(x, z) < G.riverHalf(z) + 6)) continue; if (blocked(x, z, 2.6)) continue;
    const coni = smooth(10, 330, h + NZ.n2(x / 420, z / 420) * 210) * .88 + .07; add(x, z, q2 < coni && cityish < .02 ? 0 : 1, (cityish > .02 ? .55 : .75) + q3 * .6);
  }
  for (const rd of map.roads) if (rd.c >= 1 && rd.c <= 2) for (let i = 0; i < rd.p.length - 4; i += 4) { const x = rd.p[i], z = rd.p[i + 2]; if (x < x0 || x >= x0 + TREE || z < z0 || z >= z0 + TREE || rd.p[i + 3]) continue; const dx = rd.p[i + 4] - x, dz = rd.p[i + 6] - z, l = Math.hypot(dx, dz) || 1; for (const s of [-1, 1]) { const X = x - dz / l * s * (rd.w / 2 + 3.4), Z = z + dx / l * s * (rd.w / 2 + 3.4); if (!blocked2(X, Z)) add(X, Z, 1, .62 + r() * .2); } }
  return L.map(a => new Float32Array(a));
}
const blocked2 = (x, z) => { for (const o of hash.get(key(x, z)) || []) if (o.b ? Math.hypot(o.b[0] - x, o.b[1] - z) < o.r + 1 : Math.hypot(o.x - x, o.z - z) < o.r - 5.5) return true; return false; };
const fence = () => setBlocked((x, z) => { for (const o of hash.get(key(x, z)) || []) if (!o.b && Math.hypot(o.x - x, o.z - z) < o.r + .5) return true; return false; });
function city() {
  // the shapes for the whole city now; close-up detail (balconies, gardens, roof plant) later, block by block
  const cells = new Map(), none = new Mesh(); const det = {}; for (const b of map.buildings) { const k = Math.floor(b[0] / 900) + '_' + Math.floor(b[1] / 900), q = det[cellOf(b)] ??= [0, 0, 0, 0]; q[0] += b[0]; q[1] += b[8]; q[2] += b[1]; q[3]++; if (!cells.has(k)) cells.set(k, new Mesh()); none.nv = none.ni = 0; building(cells.get(k), none, b); }
  return { c: [...cells].map(([k, m]) => ({ k, a: m.out() })), det };
}
const cellOf = b => Math.floor(b[0] / 250) + '_' + Math.floor(b[1] / 250); let byCell = null;
function detail(k) { if (!byCell) { byCell = new Map(); for (const b of map.buildings) { const c = cellOf(b); byCell.has(c) ? byCell.get(c).push(b) : byCell.set(c, [b]); } fence(); } const D = new Mesh(), none = new Mesh(); for (const b of byCell.get(k) || []) { none.nv = none.ni = 0; building(none, D, b); } return D.out();
}
// roads as ribbons with shoulders; the shader paints the lanes from (metres across, metres along, class)
function roads() {
  const out = new Map(), br = new Mesh(), conc = hex(0xbdb9b0), dark = hex(0x8b8881), lamps = [];
  for (const r of map.roads) {
    const n = r.p.length / 4; let s = 0; const w = r.w / 2, ord = { 0: .34, 1: .3, 2: .26, 3: .2, 4: .22, 5: .28 }[r.c]; let prev = null;
    for (let i = 0; i < n; i++) {
      const g = k => { const q = clamp(k, 0, n - 1) * 4; return [r.p[q], r.p[q + 1], r.p[q + 2], r.p[q + 3]]; }, a = g(i - 1), b = g(i + 1), p = g(i); const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l; if (i) s += Math.hypot(p[0] - r.p[i * 4 - 4], p[2] - r.p[i * 4 - 2]);
      const y = p[1] + ord, e = { L: [p[0] + nx * w, y, p[2] + nz * w], R: [p[0] - nx * w, y, p[2] - nz * w], s, br: p[3], p, nx, nz, sh: p[3] ? .9 : 1.6 };
      const o = (q, k, dn) => [q[0] + nx * k, y - dn, q[2] + nz * k]; e.LL = o(e.L, e.br ? 0 : 1.7, e.sh); e.RR = o(e.R, e.br ? 0 : -1.7, e.sh);
      if (prev) {
        const k = Math.floor(p[0] / 1000) + '_' + Math.floor(p[2] / 1000); if (!out.has(k)) out.set(k, { p: [], f: [] }); const O = out.get(k), V = (q, u, v, t) => { O.p.push(...q); O.f.push(u, v, t); };
        const Q = (A, B, C, D, ua, ub, t) => { V(A, ua, prev.s, t); V(D, ua, s, t); V(C, ub, s, t); V(A, ua, prev.s, t); V(C, ub, s, t); V(B, ub, prev.s, t); };
        Q(prev.L, prev.R, e.R, e.L, w, -w, r.c); Q(prev.LL, prev.L, e.L, e.LL, 1.7, 0, 9); Q(prev.R, prev.RR, e.RR, e.R, 0, -1.7, 9);
        if (e.br && prev.br) { for (const [A, B, k2] of [[prev.L, e.L, 1], [prev.R, e.R, -1]]) { const t = [[A, 0], [B, 0]].map(([q]) => q), up = 1.05, th = .35 * k2; const a1 = t[0], b1 = t[1], a2 = [a1[0] - nx * th, a1[1], a1[2] - nz * th], b2 = [b1[0] - nx * th, b1[1], b1[2] - nz * th], hi = q => [q[0], q[1] + up, q[2]], lo = q => [q[0], q[1] - 1.6, q[2]]; const f = (p1, p2, p3, p4) => { br.quad(p1, p2, p3, p4, conc, 8, .3); br.quad(p4, p3, p2, p1, conc, 8, .3); }; f(lo(a1), lo(b1), hi(b1), hi(a1)); f(a2, b2, hi(b2), hi(a2)); f(hi(a1), hi(b1), hi(b2), hi(a2)); } br.quad([prev.L[0], prev.L[1] - 1.6, prev.L[2]], [e.L[0], e.L[1] - 1.6, e.L[2]], [e.R[0], e.R[1] - 1.6, e.R[2]], [prev.R[0], prev.R[1] - 1.6, prev.R[2]], dark, 8, .3); br.quad([prev.R[0], prev.R[1] - 1.6, prev.R[2]], [e.R[0], e.R[1] - 1.6, e.R[2]], [e.L[0], e.L[1] - 1.6, e.L[2]], [prev.L[0], prev.L[1] - 1.6, prev.L[2]], dark, 8, .3); }
        if (e.br && i % (r.c === 5 ? 4 : 2) === 0) { const gy = ground.heightAt(p[0], p[2]) - 2, an = Math.atan2(dz, dx); if (y - gy > 4.5 && !(r.c && nearHighway(p[0], p[2]))) { for (const q of [-.55, .55]) br.prism(rect(p[0], p[2], an, 1.7, 1.7, 0, q * w), gy, y - 2.5, conc, 8, .3); br.prism(rect(p[0], p[2], an, 2.2, r.w * .86), y - 2.6, y - 1.5, conc, 8, .3, conc, 8); } }
      }
      if ((r.c <= 2 && i % 2 === 0) || (r.c === 5 && i % 5 === 0)) lamps.push(p[0] + nx * (w + .9) * (i % 4 ? 1 : -1), y, p[2] + nz * (w + .9) * (i % 4 ? 1 : -1), Math.atan2(nz, nx) + (i % 4 ? Math.PI : 0));
      prev = e;
    }
  }
  return { tiles: [...out].map(([k, o]) => ({ k, p: new Float32Array(o.p), f: new Float32Array(o.f) })), br: br.out(), lamps: new Float32Array(lamps) };
}
let HP; const nearHighway = (x, z) => { HP ||= map.roads.find(r => r.c === 0).p; for (let i = 0; i < HP.length; i += 4) if (Math.hypot(HP[i] - x, HP[i + 2] - z) < 17) return true; return false; };
function water() {
  const P = [], F = [], ix = [], V = (x, z, u, v) => { const y = G.waterLevel(z); P.push(x, y, z); F.push(y - ground.heightAt(x, z), u, v); return P.length / 3 - 1; };
  let pr = null; for (let z = -HALF; z <= 13000; z += 25) { const hw = G.riverHalf(z) + 9, xr = G.riverX(z), row = []; for (let k = 0; k <= 10; k++) row.push(V(xr + (k / 5 - 1) * hw, z, .0, -1)); if (pr) for (let k = 0; k < 10; k++) { const xm = xr; if (G.lakeIn(xm, z) > 60) continue; ix.push(pr[k], row[k], pr[k + 1], pr[k + 1], row[k], row[k + 1]); } pr = row; }
  const st = 40, id = new Map(), g = (i, j) => { const k = i * 1e4 + j; if (!id.has(k)) id.set(k, V(i * st, j * st, 0, 0)); return id.get(k); };
  for (let j = -268; j < -48; j++) for (let i = -70; i < 70; i++) { let w = -1e9; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) w = Math.max(w, G.lakeIn((i + a) * st, (j + b) * st)); if (w < -4) continue; const a = g(i, j), b = g(i + 1, j), c = g(i, j + 1), d = g(i + 1, j + 1); ix.push(a, c, b, b, c, d); }
  return { P: new Float32Array(P), F: new Float32Array(F), ix: new Uint32Array(ix) };
}
// tiling 3-D noise for the clouds (billows + fine detail) and a 2-D weather map (how much cloud where)
function cloudNoise(n = 64) {
  const r = rng(11), cell = (g) => { const P = Array.from({ length: g * g * g * 3 }, () => r()); return (x, y, z) => { x *= g; y *= g; z *= g; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let m = 9; for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const i = (((X + a) % g + g) % g) + (((Y + b) % g + g) % g) * g + (((Z + c) % g + g) % g) * g * g, dx = X + a + P[i * 3] - x, dy = Y + b + P[i * 3 + 1] - y, dz = Z + c + P[i * 3 + 2] - z; m = Math.min(m, dx * dx + dy * dy + dz * dz); } return 1 - Math.min(1, Math.sqrt(m)); }; };
  const a = cell(4), b = cell(8), c = cell(15), D = new Uint8Array(n * n * n * 2);
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n, v = y / n, w = z / n, A = a(u, v, w), B = b(u, v, w), C = c(u, v, w), k = (z * n * n + y * n + x) * 2; D[k] = clamp((A * .68 + B * .32) * 1.12, 0, 1) * 255; D[k + 1] = clamp(B * .8 + C * .2, 0, 1) * 255; }
  const m = 256, W = new Uint8Array(m * m * 4), t = (f, x, y) => { const u = x / m, v = y / m, q = (a2, b2) => f(a2, b2), s = 1 / m; return mix(mix(q(x, y), q(x - m, y), smooth(.0, 1, u)), mix(q(x, y - m), q(x - m, y - m), smooth(0, 1, u)), smooth(0, 1, v)); };
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const k = (y * m + x) * 4; W[k] = clamp(t((p, q) => NZ.fbm(p / 26, q / 26, 4), x, y) * 1.25 + .5, 0, 1) * 255; W[k + 1] = clamp(t((p, q) => NZ.fbm(p / 60 + 7, q / 60, 3), x, y) * 1.3 + .5, 0, 1) * 255; W[k + 2] = clamp(t((p, q) => NZ.fbm(p / 9 + 3, q / 40, 5), x, y) * 1.4 + .5, 0, 1) * 255; W[k + 3] = clamp(t((p, q) => NZ.fbm(p / 5, q / 5, 4), x, y) * 1.2 + .5, 0, 1) * 255; }
  return { D, W };
}
// ground materials, painted from noise: grass, rock, gravel, forest floor (rgb around mid grey, a = relief); each tiles
function groundTex(n = 256) {
  const O = new Uint8Array(n * n * 4 * 4), T = (f) => (x, y) => { const u = smooth(0, 1, x / n), v = smooth(0, 1, y / n); return mix(mix(f(x, y), f(x - n, y), u), mix(f(x, y - n), f(x - n, y - n), u), v) * 1.25; };
  const g1 = T((x, y) => NZ.fbm(x / 7, y / 7, 4)), g2 = T((x, y) => NZ.n2(x / 1.7, y / 3.1)), r1 = T((x, y) => NZ.ridged(x / 46 + NZ.n2(x / 30, y / 30), y / 22, 5) - .5), r2 = T((x, y) => NZ.fbm(x / 60, y / 14, 5)), d1 = T((x, y) => NZ.n2(x / 3, y / 3)), d2 = T((x, y) => NZ.fbm(x / 20, y / 20, 4));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = g1(x, y), b = g2(x, y), c = r1(x, y), d = r2(x, y), e = d1(x, y), f = d2(x, y), put = (l, v, h, t = 0) => { const k = (l * n * n + y * n + x) * 4; O[k] = clamp(128 + v * 95 + t * 14, 0, 255); O[k + 1] = clamp(128 + v * 95, 0, 255); O[k + 2] = clamp(128 + v * 88 - t * 12, 0, 255); O[k + 3] = clamp(128 + h * 120, 0, 255); }; put(0, a * .5 + b * .45, a * .5 + b * .6, f * 2); put(1, c * 1.1 + d * .5, c * 1.3 + d * .4, d); put(2, e * .55 + f * .4, e * .8, .4); put(3, a * .7 + e * .5 - .1, a + e * .4, -f); }
  return O;
}
self.onmessage = async ({ data: q }) => {
  try {
    if (q.t === 'init') { await init(q.base); const { A, B } = masks(), c = cloudNoise(), g = groundTex(); post(q.id, { A, B, D: c.D, W: c.W, g, map }, [A.buffer, B.buffer, c.D.buffer, c.W.buffer, g.buffer]); }
    else if (q.t === 'city') { const { c, det } = city(); post(q.id, { c, det }, c.flatMap(o => Object.values(o.a).map(v => v.buffer))); }
    else if (q.t === 'detail') { const d = detail(q.k); post(q.id, { d }, Object.values(d).map(v => v.buffer)); }
    else if (q.t === 'roads') post(q.id, roads());
    else if (q.t === 'water') post(q.id, water());
    else if (q.t === 'tile') { const o = tile(q.x, q.z, q.s); post(q.id, o, [o.P.buffer, o.Q.buffer, o.W.buffer]); }
    else if (q.t === 'trees') { const L = trees(q.x, q.z); post(q.id, { L }, L.map(a => a.buffer)); }
    else if (q.t === 'shade') { const o = sunShade(...q.sun); post(q.id, { o }, [o.buffer]); }
  } catch (e) { post(q.id, { err: String(e && e.stack || e) }); }
};

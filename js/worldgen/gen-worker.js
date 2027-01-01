// gen-worker.js — everything heavy happens here, off the drawing thread: unpacking the baked region,
// ground tiles, where each tree stands, city meshes, roads, water, mountain shadows, cloud noise.
import * as G from './ground.js';
import { makeNoise, rng, clamp, mix, smooth } from './noise.js';
import { Mesh, noMesh, FarMesh, S, hex, rect } from './mesh.js';
import { carInto, bigInto } from './cars.js';
import { network } from './signals.js';
import { building, setBlocked } from './architecture.js';
const { N, CELL, HALF } = G, M = N / 2, NZ = makeNoise(G.SEED + 3);
let H, calm, flow, map, ground, forest, SH;
const hash = new Map(), HC = 100, key = (x, z) => Math.floor(x / HC) * 1e5 + Math.floor(z / HC), into = (x, z, o) => { const k = key(x, z); hash.has(k) ? hash.get(k).push(o) : hash.set(k, [o]); };
const gun = async (u) => { const r = await fetch(u); if (!r.ok || !r.body) throw new Error(`HTTP ${r.status} ${u}`); return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); };
const post = (id, o, t = []) => self.postMessage({ id, ...o }, t);

async function init(base) {
  const [a, c, f, m] = await Promise.all([gun(base + 'height.bin'), gun(base + 'calm.bin'), gun(base + 'flow.bin'), fetch(base + 'map.json').then(r => { if (!r.ok) throw new Error(`HTTP ${r.status} ${base}map.json`); return r.json(); })]);
  H = new Float32Array(N * N); for (let j = 0; j < N; j++) { let p = 0; for (let i = 0; i < N; i++) { const k = j * N + i, z = a[k] | a[N * N + k] << 8; p = (p + ((z >> 1) ^ -(z & 1))) & 0xffff; H[k] = p / 10 - 500; } }
  calm = c; flow = f; map = m; ground = G.makeGround(H, calm); map.parks = ground.level(map);
  map.buildings.forEach(b => into(b[0], b[1], { b, r: Math.hypot(b[3], b[4]) / 2 }));
  for (const r of map.roads) for (let i = 0; i < r.p.length; i += 4) into(r.p[i], r.p[i + 2], { x: r.p[i], z: r.p[i + 2], r: Math.hypot(r.w / 2, 10) + 1.5 });
  // no trees through the metro: a clear strip along it, wider where it dives into the tunnel
  if (map.metro) { const p = map.metro.p; for (let i = 0; i < p.length; i += 3) { const up = p[i + 1] - ground.heightAt(p[i], p[i + 2]); if (up > -11) into(p[i], p[i + 2], { x: p[i], z: p[i + 2], r: up < 7 ? 17 : 10 }); } }
}
const WIDE = { 3: 1.15, 4: 1.5, 6: 1.9, 10: 1.18, 11: 1.35, 12: 1.1 };   // how far the base stands out beyond the tower (see architecture.js): nothing may stand in it
const blocked = (x, z, pad) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of hash.get(key(x + i * HC, z + j * HC)) || []) { if (o.b) { const [bx, bz, a, w, d, , kind] = o.b, g = WIDE[kind] || 1, c = Math.cos(a), s = Math.sin(a), X = x - bx, Z = z - bz; if (Math.abs(X * c + Z * s) < w * g / 2 + pad && Math.abs(-X * s + Z * c) < d * g / 2 + pad) return true; } else if (Math.hypot(o.x - x, o.z - z) < o.r + pad * .5) return true; } return false; };

// masks: what grows / what is built where. A: slope normal, forest, moisture (2048²). B: city, farmland, bare rock, height (1024²)
function masks() {
  const A = new Uint8Array(N * N * 4), B = new Uint8Array(M * M * 4), urb = new Float32Array(M * M);
  for (const b of map.buildings) { const i = Math.round((b[0] + HALF) / 40), j = Math.round((b[1] + HALF) / 40), w = b[6] < 2 ? .10 : .7; for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) { const ii = i + p, jj = j + q; if (ii >= 0 && ii < M && jj >= 0 && jj < M) urb[jj * M + ii] += w * Math.max(0, 1 - Math.hypot(p, q) / 2.7); } }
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
let farmA; const TREE = 200, treeAt = new Map();   // (city trees, kept for the stone frames they stand in)
function trees(cx, cz) {
  const x0 = cx * TREE, z0 = cz * TREE, r = rng(cx * 73856093 ^ cz * 19349663), L = [[], []], st = 8.2;
  const add = (x, z, sp, sc) => { L[sp].push(x, ground.heightAt(x, z) - .25, z, sc, r() * 6.283, r(), r(), sp); };
  for (let a = 0; a < TREE; a += st) for (let b = 0; b < TREE; b += st) {
    const x = x0 + a + r() * st * .95, z = z0 + b + r() * st * .95, gx = (x + HALF) / 40, gz = (z + HALF) / 40, q = r(), q2 = r(), q3 = r(); if (gx < 1 || gz < 1 || gx > M - 2 || gz > M - 2) continue;
    const i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, k = j * M + i, f = mix(mix(forest[k], forest[k + 1], u), mix(forest[k + M], forest[k + M + 1], u), v) / 255, h = SH[k];
    const cityish = mix(0, .5, smooth(4100, 3100, Math.hypot(x - G.CITY.x, z - G.CITY.z))) * smooth(90, 20, farmA[k]), clump = smooth(.0, .35, f + NZ.n2(x / 60, z / 60) * .28) * f;
    if (q > Math.max(clump * .95 + f * .1, cityish, .004, hedge(x, z, k))) continue;
    if (Math.abs(x - 60) < 520 && z > -700 && z < 2250 || x > 500 && x < G.LANDSIDE[1] && z > G.LANDSIDE[2] - 100 && z < G.LANDSIDE[3] + 60) continue; if (G.lakeIn(x, z) > (z < -6900 ? -100 : -9) || (x > 3140 && x < 3500 && z < -7265 && z > -7720) || (z < 13000 && G.riverDist(x, z) < G.riverHalf(z) + 6)) continue; if (blocked(x, z, 2.6) || ground.parkAt(x, z, 1.8)) continue;
    const coni = smooth(10, 330, h + NZ.n2(x / 420, z / 420) * 210) * .88 + .07; add(x, z, q2 < coni && cityish < .02 ? 0 : 1, (cityish > .02 ? .55 : .75) + q3 * .6);
  }
  // trees along the smaller streets, in the wide pavement
  for (const rd of map.roads) if (rd.c === 4) for (let i = 0; i < rd.p.length - 4; i += 4) { const px = rd.p[i], pz = rd.p[i + 2]; if (px < x0 || px >= x0 + TREE || pz < z0 || pz >= z0 + TREE || rd.p[i + 3] || Math.hypot(px - G.CITY.x, pz - G.CITY.z) > G.STREETS.r) continue; const dx = rd.p[i + 4] - px, dz = rd.p[i + 6] - pz, l = Math.hypot(dx, dz) || 1; for (const s of [-1, 1]) for (const o of [.05, .55]) { const X = px + dx * o - dz / l * s * (rd.w / 2 + 5), Z = pz + dz * o + dx / l * s * (rd.w / 2 + 5); if (r() < .78 && !inHouse(X, Z, 2.2) && !nearJ(X, Z, 13)) add(X, Z, 1, .44 + r() * .16); } }
  for (const rd of map.roads) if (rd.c >= 1 && rd.c <= 2) for (let i = 0; i < rd.p.length - 4; i += 4) { const x = rd.p[i], z = rd.p[i + 2]; if (x < x0 || x >= x0 + TREE || z < z0 || z >= z0 + TREE || rd.p[i + 3]) continue; const dx = rd.p[i + 4] - x, dz = rd.p[i + 6] - z, l = Math.hypot(dx, dz) || 1; for (const s of [-1, 1]) { const X = x - dz / l * s * (rd.w / 2 + 3.4), Z = z + dx / l * s * (rd.w / 2 + 3.4); if (!blocked2(X, Z)) add(X, Z, 1, .62 + r() * .2); } }
  if (Math.hypot(x0 + 100 - G.CITY.x, z0 + 100 - G.CITY.z) < G.STREETS.r + 150) treeAt.set(cx + '_' + cz, L[1].filter((_, i) => i % 8 < 3)); if (treeAt.size > 150) treeAt.delete(treeAt.keys().next().value);
  return L.map(a => new Float32Array(a));
}
const inStreet = (x, z) => map.roads.some(r => { if (r.c !== 4) return false; for (let i = 0; i < r.p.length; i += 4) if (Math.abs(r.p[i] - x) < 16 && Math.abs(r.p[i + 2] - z) < 16) return true; return false; });
const nearJ = (x, z, r) => junctions().some(J => Math.abs(J.x - x) < r && Math.abs(J.z - z) < r);
const inHouse = (x, z, pad) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of hash.get(key(x + i * HC, z + j * HC)) || []) if (o.b) { const [bx, bz, a, w, d, , kind] = o.b, g = WIDE[kind] || 1, c = Math.cos(a), s = Math.sin(a), X = x - bx, Z = z - bz; if (Math.abs(X * c + Z * s) < w * g / 2 + pad && Math.abs(-X * s + Z * c) < d * g / 2 + pad) return true; } return false; };
const blocked2 = (x, z) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of hash.get(key(x + i * HC, z + j * HC)) || []) if (o.b ? Math.hypot(o.b[0] - x, o.b[1] - z) < o.r + 1 : Math.hypot(o.x - x, o.z - z) < o.r - 5.5) return true; return false; };
const fence = () => setBlocked((x, z) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of hash.get(key(x + i * HC, z + j * HC)) || []) if (!o.b && Math.hypot(o.x - x, o.z - z) < o.r + .5) return true; return false; });
function city() {
  // the shapes for the whole city now; close-up detail (balconies, gardens, roof plant) later, block by block
  const cells = new Map(), none = noMesh(); const det = {}; for (const b of map.buildings) { const k = Math.floor(b[0] / 900) + '_' + Math.floor(b[1] / 900), q = det[cellOf(b)] ??= [0, 0, 0, 0]; q[0] += b[0]; q[1] += b[8]; q[2] += b[1]; q[3]++; if (!cells.has(k)) cells.set(k, [new Mesh(), new FarMesh()]); for (const m of cells.get(k)) building(m, none, b); }
  return { c: [...cells].map(([k, m]) => ({ k, a: m[0].out(), f: m[1].out() })), det };
}
const cellOf = b => Math.floor(b[0] / 250) + '_' + Math.floor(b[1] / 250); let byCell = null;
function detail(k) { if (!byCell) { byCell = new Map(); for (const b of map.buildings) { const c = cellOf(b); byCell.has(c) ? byCell.get(c).push(b) : byCell.set(c, [b]); } fence(); } const D = new Mesh(), none = noMesh(); for (const b of byCell.get(k) || []) { building(none, D, b); } furnish(D, k); return D.out();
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
      if (((r.c <= 2 && i % 2 === 0) || (r.c === 5 && i % 5 === 0) || (r.c === 4 && i % 2 === 0 && Math.hypot(p[0] - G.CITY.x, p[2] - G.CITY.z) < G.STREETS.r - 50)) && !(r.c && r.c < 5 && nearJ(p[0], p[2], 11))) lamps.push(p[0] + nx * (w + .9) * (i % 4 ? 1 : -1), y, p[2] + nz * (w + .9) * (i % 4 ? 1 : -1), Math.atan2(nz, nx) + (i % 4 ? Math.PI : 0));
      prev = e;
    }
  }
  // junctions: a clean patch of asphalt over the crossing lines, and a zebra on every arm
  for (const J of junctions()) { const { x, z, A, B } = J, Y = (e, f) => J.y + .05 + A.g * e + B.g * f, at = (e, f, up = 0) => [x + A.x * e + B.x * f, Y(e, f) + up, z + A.z * e + B.z * f], key = Math.floor(x / 1000) + '_' + Math.floor(z / 1000); if (!out.has(key)) out.set(key, { p: [], f: [] }); const O = out.get(key);
    const Q = (e0, e1, f0, f1, swap, t, up) => { const v = [[e0, f0], [e1, f0], [e1, f1], [e0, f1]], c = v.map(([e, f]) => at(e, f, up)), w = swap ? [[f0, 0], [f0, 1], [f1, 1], [f1, 0]] : [[e0, 0], [e1, 0], [e1, 1], [e0, 1]], cr = (c[1][0] - c[0][0]) * (c[2][2] - c[0][2]) - (c[1][2] - c[0][2]) * (c[2][0] - c[0][0]); for (const i of cr < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { O.p.push(...c[i]); O.f.push(...w[i], t); } };
    const ha = A.w / 2 - 1.3, hb = B.w / 2 - 1.3; Q(-hb - 5.2, hb + 5.2, -ha, ha, false, 12, 0); Q(-hb, hb, -ha - 5.2, -ha, false, 12, 0); Q(-hb, hb, ha, ha + 5.2, false, 12, 0);
    for (const q of [-1, 1]) { const e = q * (hb + 3.1), f = q * (ha + 3.1); Q(e - 1.7, e + 1.7, -ha + .3, ha - .3, true, 11, .025); Q(-hb + .3, hb - .3, f - 1.7, f + 1.7, false, 11, .025); } }
  // how far each spot of the city is from the middle of the nearest street (0..24 m): pavements by day, lamp light by night
  const SN = G.STREETS.n, SH = G.STREETS.r, st = new Uint8Array(SN * SN).fill(255), px = 2 * SH / SN;
  for (const r of map.roads) if (r.c === 2 || r.c === 4) for (let i = 4; i < r.p.length; i += 4) {
    const ax = r.p[i - 4] - G.CITY.x + SH, az = r.p[i - 2] - G.CITY.z + SH, bx = r.p[i] - G.CITY.x + SH, bz = r.p[i + 2] - G.CITY.z + SH, X = bx - ax, Z = bz - az, q = X * X + Z * Z || 1, off = r.c === 2 ? 2.75 : 0;
    for (let v = Math.max(1, Math.floor((Math.min(az, bz) - 27) / px)); v <= Math.min(SN - 2, (Math.max(az, bz) + 27) / px); v++) for (let u = Math.max(1, Math.floor((Math.min(ax, bx) - 27) / px)); u <= Math.min(SN - 2, (Math.max(ax, bx) + 27) / px); u++) {
      const x = (u + .5) * px, z = (v + .5) * px, t = clamp(((x - ax) * X + (z - az) * Z) / q, 0, 1), d = Math.max(0, Math.hypot(ax + X * t - x, az + Z * t - z) - off) / 24 * 255, k = v * SN + u; if (d < st[k]) st[k] = d;
    }
  }
  // front doors: the side of each town building that faces a street, and where along that street it is
  const doors = [], sg = new Map(); map.roads.forEach((r, n) => { if (r.c !== 1 && r.c !== 2 && r.c !== 4) return; for (let i = 0; i + 7 < r.p.length; i += 4) { if (r.p[i + 3]) continue; const k = Math.floor(r.p[i] / 40) * 1e5 + Math.floor(r.p[i + 2] / 40); sg.has(k) ? sg.get(k).push([n, i]) : sg.set(k, [[n, i]]); } });
  for (const [bx, bz, a, w, d, , kind] of map.buildings) { if (kind < 2 || (kind > 5 && kind < 10)) continue; let best = null; const c = Math.cos(a), s = Math.sin(a);
    for (const [u, v] of [[w / 2, 0], [-w / 2, 0], [0, d / 2], [0, -d / 2]]) { const x = bx + u * c - v * s, z = bz + u * s + v * c, uvL = Math.hypot(u, v) || 1, nx = (x - bx) / uvL, nz = (z - bz) / uvL, kx = Math.floor(x / 40), kz = Math.floor(z / 40);
      for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) for (const [n, i] of sg.get((kx + e) * 1e5 + kz + f) || []) { const p = map.roads[n].p, dx = p[i + 4] - p[i], dz = p[i + 6] - p[i + 2], l = Math.hypot(dx, dz) || 1, t = clamp(((x - p[i]) * dx + (z - p[i + 2]) * dz) / l / l, 0, 1), X = p[i] + dx * t - x, Z = p[i + 2] + dz * t - z, q = Math.hypot(X, Z); if (q > 27 || (X * nx + Z * nz) / (q || 1) < .8 || (best && best[0] <= q)) continue; best = [q, n, arc(map.roads[n], i / 4) + l * t, -X * -dz - Z * dx > 0 ? 1 : -1, x - nx * .3, z - nz * .3]; } }
    if (best) doors.push(...best.slice(1), 0); }
  const JX = jx();
  return { st, J: JX, doors: new Float32Array(doors), tiles: [...out].map(([k, o]) => ({ k, p: new Float32Array(o.p), f: new Float32Array(o.f) })), br: br.out(), lamps: new Float32Array(lamps) };
}
// where two streets cross at ground level: the point, both directions, widths and slopes
const la0 = (x, z) => Math.hypot(x, z), arc = (r, n) => { if (!r.arc) { r.arc = [0]; for (let i = 4; i < r.p.length; i += 4) r.arc.push(r.arc.at(-1) + Math.hypot(r.p[i] - r.p[i - 4], r.p[i + 2] - r.p[i - 2])); } return r.arc[n]; };
const jx = () => new Float32Array(junctions().flatMap(J => [J.ra, J.rb, J.sa, J.sb, J.ph, J.x, J.z, 0]));
let BS = null; const busStops = () => BS ||= network(map, jx()).flatMap(r => r.bus).filter(b => !inHouse(b.shelter[0], b.shelter[1], 1.6));
let JN = null; function junctions() { if (JN) return JN; JN = []; const st = map.roads.filter(r => r.c === 1 || r.c === 2 || r.c === 4), gr = new Map();
  st.forEach((r, n) => { for (let i = 0; i + 7 < r.p.length; i += 4) { const k = Math.floor((r.p[i] + r.p[i + 4]) / 60) * 1e5 + Math.floor((r.p[i + 2] + r.p[i + 6]) / 60); gr.has(k) ? gr.get(k).push([n, i]) : gr.set(k, [[n, i]]); } });
  st.forEach((r, n) => { for (let i = 8; i + 15 < r.p.length; i += 4) { const p = r.p, kx = Math.floor((p[i] + p[i + 4]) / 60), kz = Math.floor((p[i + 2] + p[i + 6]) / 60); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const [m, j] of gr.get((kx + u) * 1e5 + kz + v) || []) { if (m <= n) continue; const q = st[m].p; if (j < 8 || j + 15 >= q.length || p[i + 3] || p[i + 7] || q[j + 3] || q[j + 7]) continue;
    const ax = p[i + 4] - p[i], az = p[i + 6] - p[i + 2], bx = q[j + 4] - q[j], bz = q[j + 6] - q[j + 2], d = ax * bz - az * bx; if (Math.abs(d) < 120) continue; const wx = q[j] - p[i], wz = q[j + 2] - p[i + 2], s = (wx * bz - wz * bx) / d, t = (wx * az - wz * ax) / d; if (s < 0 || s >= 1 || t < 0 || t >= 1) continue;
    const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz), O = { 1: .3, 2: .26, 4: .22 }; JN.push({ ph: ((Math.sin((p[i] + ax * s) * .7 + (p[i + 2] + az * s) * 1.3) * .5 + .5) * 8) & 7, ra: map.roads.indexOf(r), rb: map.roads.indexOf(st[m]), sa: arc(r, i / 4) + la0(ax, az) * s, sb: arc(st[m], j / 4) + la0(bx, bz) * t, x: p[i] + ax * s, z: p[i + 2] + az * s, y: Math.max(p[i + 1] + (p[i + 5] - p[i + 1]) * s + O[r.c], q[j + 1] + (q[j + 5] - q[j + 1]) * t + O[st[m].c]), A: { x: ax / la, z: az / la, w: r.w, g: (p[i + 5] - p[i + 1]) / la, c: r.c }, B: { x: bx / lb, z: bz / lb, w: st[m].w, g: (q[j + 5] - q[j + 1]) / lb, c: st[m].c } }); } } });
  return JN; }
const CARS = [0xe9eaec, 0x1c1f24, 0x8c9299, 0x9c1f22, 0x1f4377, 0xd8d2c2, 0x33513f, 0xf1ab15].map(hex);
// what stands along the streets of one block: benches, planters, café tables, shelters, bins, signals, a fountain in the park
function furnish(D, k) {
  const [cx, cz] = k.split('_').map(Number), inC = (x, z) => Math.floor(x / 250) === cx && Math.floor(z / 250) === cz, DK = hex(0x2a2e33), WD = hex(0x8a5a34), ST = hex(0xb9b4a8), WH = hex(0xeceae4), LF = [.040, .078, .022], H = n => { const v = Math.sin(n * 91.7 + cx * 13.1 + cz * 7.7) * 43758.5453; return v - Math.floor(v); }; let n = 0;
  for (const r of map.roads) { if (r.c !== 1 && r.c !== 2 && r.c !== 4) continue; for (let i = 4; i + 7 < r.p.length; i += 4) { const px = r.p[i], pz = r.p[i + 2]; if (!inC(px, pz) || r.p[i + 3]) continue; const dc = Math.hypot(px - G.CITY.x, pz - G.CITY.z); if (dc > G.STREETS.r + 200) continue; const dx = r.p[i + 4] - px, dz = r.p[i + 6] - pz, l = Math.hypot(dx, dz) || 1, a = Math.atan2(dz, dx);
    for (const s of [-1, 1]) for (const o of [.2, .7]) { const h = H(++n), off = s * (r.w / 2 + (r.c === 4 ? 2.7 : 1.3)), x = px + dx * o - dz / l * off, z = pz + dz * o + dx / l * off; if (inHouse(x, z, 1) || junctions().some(J => Math.abs(J.x - x) < 15 && Math.abs(J.z - z) < 15) || busStops().some(b => Math.abs(b.shelter[0] - x) < 9 && Math.abs(b.shelter[1] - z) < 9)) continue; const y = Math.max(ground.heightAt(x, z), r.p[i + 1] - .1), b = (w, d, y0, y1, c, u = 0, v = 0, t = 0) => D.prism(rect(x, z, a, w, d, u, v * s), y + y0, y + y1, c, t, .3, c, 0);
      if (r.c === 4 && r.w > 8.4 && H(n + .15) < .8) for (const u of [-2.6, 2.6]) { if (H(n + u) < .25) continue;   // cars parked along the kerb
        const cx2 = px + dx * o - dz / l * s * (r.w / 2 - .95) + Math.cos(a) * u, cz2 = pz + dz * o + dx / l * s * (r.w / 2 - .95) + Math.sin(a) * u, C = CARS[(H(n + u * 3) * CARS.length) | 0], y2 = r.p[i + 1] + (r.p[i + 5] - r.p[i + 1]) * o + .24, van = H(n + u * 5) < .12;
        const f = H(n + u * 7) < .15 ? -s : s, ca = Math.cos(a) * f, sa = Math.sin(a) * f, at = p => [cx2 + ca * p[2] + sa * p[0], y2 + p[1], cz2 + sa * p[2] - ca * p[0]];   // most face the way the lane goes
        if (van) bigInto({ quad: (p, q, v, w, c) => D.quad(at(p), at(q), at(v), at(w), c[0] === 1 ? C : c), tri: (p, q, v, c) => D.tri(at(p), at(q), at(v), c[0] === 1 ? C : c) }, 2);
        else carInto(D, (H(n + u * 9) * 3) | 0, C, at, p => [ca * p[2] + sa * p[0], p[1], sa * p[2] - ca * p[0]], 0); }
      const ca = Math.cos(a), sa = Math.sin(a), at = (u, v) => [x + ca * u - sa * v * s, z + sa * u + ca * v * s], disc = (u, v, q, N = 12) => { const [X, Z] = at(u, v); return Array.from({ length: N }, (_, e) => [X + Math.cos(e / N * 6.28318) * q, Z + Math.sin(e / N * 6.28318) * q]); }, can = (u, v, q, y0, y1, c, q1 = q, N = 12, top = c) => D.prism(disc(u, v, q, N), y + y0, y + y1, c, 0, .3, top, 0, disc(u, v, q1, N));
      if (h < .2) { for (const v of [-.2, -.07, .06, .19]) b(1.9, .11, .44, .48, WD, 0, v); for (const v of [.56, .70, .84]) b(1.9, .04, v, v + .11, WD, 0, .28); for (const u of [-.72, .72]) { b(.07, .46, .36, .44, DK, u); b(.07, .07, -.3, .4, DK, u, -.18); b(.07, .07, -.3, .98, DK, u, .24); b(.06, .44, .62, .66, DK, u, .02); } }
      else if (h < .42) { const T = H(n + .6), c = [[.76, .14, .18], [.88, .62, .08], [.58, .18, .64], [.88, .84, .80]][(H(n + .7) * 4) | 0], q = (w, d) => rect(x, z, a, w, d); D.prism(q(1.35, .95), y - .4, y + .52, ST, 0, .3, null, 0, q(1.55, 1.12)); D.prism(q(1.64, 1.2), y + .52, y + .60, ST, 0, .3, [.05, .036, .024], 0);
        if (T < .35) for (const u of [-.48, 0, .48]) { const [X, Z] = at(u, 0); bush(D, X, y + .78, Z, .34, .30 + H(n + u) * .08, LF, n + u); }
        else if (T < .7) { bush(D, x, y + .98, z, .42, .46, LF, n); for (let e = 0; e < 14; e++) { const t = e * 2.4, [X, Z] = at(Math.cos(t) * .62, Math.sin(t) * .40); tuft(D, X, Z, y + .58, .13, .20, [.06, .135, .03], t); tuft(D, X, Z, y + .72, .09, .09, c, t); } }
        else { const [X, Z] = at(0, 0); D.prism(disc(0, 0, .05, 6), y + .5, y + .9, [.10, .06, .035], 0, .3, null); for (const [q0, h0, h1] of [[.40, .78, 1.45], [.31, 1.2, 1.9], [.20, 1.65, 2.35]]) D.prism(disc(0, 0, q0, 9), y + h0, y + h1, [LF[0] * .8, LF[1] * .85, LF[2]], 0, .3, null, 0, disc(0, 0, .03, 9)); for (const u of [-.52, .52]) { const [X2, Z2] = at(u, 0); bush(D, X2, y + .68, Z2, .22, .18, LF, n + u); } } }
      else if (h < .62 && dc < G.STREETS.r - 50) { const c = [[.42, .05, .04], [.6, .36, .03], [.05, .16, .12], [.7, .68, .62]][(H(n + .2) * 4) | 0]; for (const u of [-1.7, 1.7]) { can(u, 0, .38, .71, .75, WH, .38, 14); can(u, 0, .035, .08, 2.55, WH, .035, 7); can(u, 0, .30, -.2, .08, ST, .26, 10);
          for (const v of [-.66, .66]) { b(.42, .42, .43, .47, WD, u, v); b(.42, .04, .62, .88, WD, u, v * 1.3); for (const e of [-.18, .18]) { b(.035, .035, -.3, .43, DK, u + e, v - .17); b(.035, .035, -.3, .88, DK, u + e, v * 1.3); } }
          const R0 = disc(u, 0, 1.45, 8), [X, Z] = at(u, 0), top = [X, y + 2.72, Z]; for (let e = 0; e < 8; e++) { const p = R0[e], q = R0[(e + 1) % 8], P = [p[0], y + 2.22, p[1]], Q = [q[0], y + 2.22, q[1]], C2 = e % 2 ? c : WH; D.tri(Q, P, top, C2); D.tri(P, Q, top, c.map(w => w * .6)); D.quad([Q[0], y + 2.06, Q[2]], [P[0], y + 2.06, P[2]], P, Q, C2); } } }
      else if (h < .70) { can(0, 0, .25, -.3, .82, DK); can(0, 0, .265, .62, .68, ST, .265, 12, null); can(0, 0, .28, .82, .88, ST); can(0, 0, .28, .88, 1.0, DK, .10); }
      else if (h < .80 && dc < 900) { const BG = [.035, .10, .075], AW = [[.55, .06, .05], [.72, .43, .03], [.05, .12, .28]][(H(n + .4) * 3) | 0]; b(2.6, 1.7, -.4, .95, BG, 0, .1); b(2.6, .12, .95, 2.35, BG, 0, .89); for (const u of [-1.24, 1.24]) b(.12, 1.7, .95, 2.35, BG, u, .1); b(2.36, .08, .95, 2.35, [.030, .028, .026], 0, .3); b(2.9, 2.1, 2.35, 2.5, BG, 0, .05); b(2.96, .06, 2.38, 2.48, WH, 0, -1.02); b(2.6, .5, .95, 1.0, WD, 0, -.72);
        for (let e = 0; e < 20; e++) b(.18, .03, 1.12 + (e / 10 | 0) * .52, 1.42 + (e / 10 | 0) * .52, [.12 + H(n + e) * .6, .08 + H(n + e + .3) * .45, .08 + H(n + e + .6) * .5], -1.0 + (e % 10) * .222, .24); for (let e = 0; e < 8; e++) b(.22, .3, 1.0, 1.04 + H(n + e + .8) * .08, [.5 + H(n + e) * .3, .5, .46], -1.08 + e * .31, -.74);
        for (let e = 0; e < 10; e++) { const u0 = -1.4 + e * .28, u1 = u0 + .28, P = (u, v, h2) => { const [X, Z] = at(u, v); return [X, y + h2, Z]; }, C2 = e % 2 ? WH : AW, A = P(u0, -1.0, 2.34), B = P(u1, -1.0, 2.34), C3 = P(u1, -1.75, 2.02), E = P(u0, -1.75, 2.02), F = P(u0, -1.75, 1.88), K = P(u1, -1.75, 1.88); D.quad(A, B, C3, E, C2); D.quad(E, C3, B, A, C2); D.quad(E, C3, K, F, C2); D.quad(F, K, C3, E, C2); } b(.05, 1.1, 1.05, 2.15, [.75, .75, .70], 1.33, .1, 11); }
      else if (h < .86) for (const u of [-1.6, -.8, 0, .8, 1.6]) { can(u, 0, .075, -.3, .82, DK, .075, 9); can(u, 0, .078, .64, .72, WH, .078, 9, null); can(u, 0, .09, .82, .88, DK, .05, 9); } } } }
  // paved parts of the city: every tree stands in a square of earth with a stone rim
  if (Math.hypot(cx * 250 + 125 - G.CITY.x, cz * 250 + 125 - G.CITY.z) < G.STREETS.r + 150) for (let u = Math.floor(cx * 250 / TREE); u * TREE < cx * 250 + 250; u++) for (let v = Math.floor(cz * 250 / TREE); v * TREE < cz * 250 + 250; v++) { const kk = u + '_' + v; if (!treeAt.has(kk)) trees(u, v); const P = treeAt.get(kk) || [];
    for (let i = 0; i < P.length; i += 3) { const x = P[i], z = P[i + 2], dc = Math.hypot(x - G.CITY.x, z - G.CITY.z); if (!inC(x, z) || dc > G.STREETS.r - 60 || (dc > 860 && !inStreet(x, z))) continue; const y = P[i + 1] + .25; D.prism(rect(x, z, .13, 2, 2), y - .4, y + .13, ST, 0, .2, ST, 0); D.prism(rect(x, z, .13, 1.6, 1.6), y, y + .15, [.05, .036, .024], 0, .2, [.05, .036, .024], 0); } }
  // bus shelters: glass back, bench, a lit poster, the yellow stop sign, a yellow bay on the road
  for (const B of busStops()) { const [x, z] = B.shelter; if (!inC(x, z)) continue; const y = Math.max(ground.heightAt(x, z), B.y - .1), b = (w, d, y0, y1, c, u = 0, v = 0, t = 0) => D.prism(rect(x, z, B.a, w, d, u, v * B.side), y + y0, y + y1, c, t, .3, c, 0), YL = [.85, .42, .01];
    b(6.4, 1.9, 2.5, 2.64, DK, 0, .1); b(6, .06, .35, 2.5, [.10, .15, .17], 0, .9); for (const u of [-3, 0, 3]) b(.1, .1, -.3, 2.5, DK, u, .85); b(4, .42, .44, .5, WD, -.6, .55); for (const u of [-2.2, 1]) b(.08, .36, -.3, .44, DK, u, .55); b(.14, 1.3, .4, 2.2, [.75, .75, .70], 3.05, .2, 11);
    b(.09, .09, -.3, 3.1, DK, -4.2, -.7); b(.62, .1, 2.5, 3.1, YL, -4.2, -.7); b(.42, .12, 2.68, 2.92, DK, -4.2, -.7); b(.5, .5, -.3, .9, DK, 4.1, .3); b(4.8, .12, 2.28, 2.48, hex(0x7fd4ff), -.2, .8, 11); }
  for (const J of junctions()) if (inC(J.x, J.z) && (J.A.c <= 2 || J.B.c <= 2)) for (const [p, q] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) { const e = p * (J.B.w / 2 + .5), f = q * (J.A.w / 2 + .5), x = J.x + J.A.x * e + J.B.x * f, z = J.z + J.A.z * e + J.B.z * f, y = J.y - .2, al = p * q > 0, U = al ? J.B : J.A, sg = al ? -q : -p, a = Math.atan2(U.z * sg, U.x * sg), L = al ? J.A.w * .36 : J.B.w * .36, b = (w, d, y0, y1, c, u = 0, v = 0, t = 0) => D.prism(rect(x, z, a, w, d, u, v), y + y0, y + y1, c, t, .3, c, 0);
    b(.13, .13, -.5, 5.7, DK); b(.3, .3, -.5, .35, DK); b(L, .07, 5.6, 5.68, DK, L / 2); for (const u of [0, L]) { const Y = u ? 4.55 : 2.5; b(.27, .2, Y, Y + .92, DK, u + (u ? 0 : .2)); for (const v of [-.12, .12]) for (const [q, c, on] of [[.66, [1, .04, .02], al], [.38, [.5, .3, .02], 0], [.1, [.05, 1, .25], !al]]) D.prism(rect(x, z, a, .16, .03, u + (u ? 0 : .2), v), y + Y + q, y + Y + q + .16, c, 16 + (al ? 0 : 3) + (q > .6 ? 0 : q > .3 ? 1 : 2), J.ph / 8 + .01, c, 0); } b(.28, .28, 3.6, 3.85, hex(0xf59e0b), 0, 0, 11); }
  for (const [x, z] of map.parks) if (inC(x, z)) {
    const y = ground.heightAt(x, z) + .1, N = 32, ring = q => Array.from({ length: N }, (_, i) => [x + Math.cos(i / N * 6.2832) * q, z + Math.sin(i / N * 6.2832) * q]);
    // wider stone plaza, 4 cross walkways, sculpted dual-tier turquoise fountain with lit rim
    D.prism(ring(16), y - 3, y + .12, hex(0xc9bfa9), 0, -1, hex(0xc9bfa9), 6);
    for (const a of [0, Math.PI / 2]) D.prism(rect(x, z, a, 76, 4.6), y - 2, y + .11, hex(0xc9bfa9), 0, -1, hex(0xc9bfa9), 6);
    // the basin: a stone rim standing above the water (seed -2 = water, see looks.js), a light strip under the rim, and a bowl on a foot
    const LED = hex(0x7fd4ff), rim = (r0, r1, y0, y1, yw, c) => { D.prism(ring(r1), y0, y1, c, 0, .2, null); D.prism(ring(r0).reverse(), yw, y1 - .09, c, 0, .2, null); D.prism(ring(r0).reverse(), y1 - .09, y1 - .03, LED, 11, .2, null); D.prism(ring(r0).reverse(), y1 - .03, y1, c, 0, .2, null); const A = ring(r0), B = ring(r1); for (let i = 0; i < N; i++) { const k = (i + 1) % N; D.quad([B[i][0], y1, B[i][1]], [A[i][0], y1, A[i][1]], [A[k][0], y1, A[k][1]], [B[k][0], y1, B[k][1]], c, 0, .2); } };
    rim(6.25, 6.85, y - .2, y + .98, y + .7, ST); D.prism(ring(6.27), y, y + .76, ST, 0, -2, [.06, .26, .31], 6);
    D.prism(ring(1.25), y, y + 2.1, ST, 0, .2, null); D.prism(ring(1.3), y + 1.9, y + 2.2, ST, 0, .2, null, 0, ring(2.75)); rim(2.45, 2.75, y + 2.2, y + 2.55, y + 2.3, ST); D.prism(ring(2.47), y + 2.3, y + 2.42, ST, 0, -2, [.06, .26, .31], 6); D.prism(ring(.32), y + 2.35, y + 3.3, ST, 0, .2, WH, 0, ring(.16));
    // vibrant flowerbeds in all 4 park quadrants + ornamental lamp posts + 12 wooden benches
    const FL = [[.76, .14, .18], [.88, .62, .08], [.58, .18, .64], [.92, .42, .12], [.88, .82, .22]];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const fx = x + sx * 19, fz = z + sz * 19, fy = ground.heightAt(fx, fz);
      D.prism(rect(fx, fz, 0, 14, 14), fy - 1.5, fy + .22, ST, 0, .2, [.105, .070, .042], 0); bed(D, fx, fz, fy + .22, FL, sx + sz * 2);
      const lx = x + sx * 13.5, lz = z + sz * 13.5, ly = ground.heightAt(lx, lz);
      D.prism(rect(lx, lz, 0, .22, .22), ly - .5, ly + 4.8, DK, 0, .2); D.prism(rect(lx, lz, 0, .65, .65), ly + 4.8, ly + 5.2, [1, .86, .58], 11, .2);
    }
    for (let i = 0; i < 12; i++) { const t = i / 12 * 6.2832 + .18, X = x + Math.cos(t) * 12.6, Z = z + Math.sin(t) * 12.6, a = t + Math.PI / 2, b = (w, d, y0, y1, c, v = 0) => D.prism(rect(X, Z, a, w, d, 0, v), y + y0, y + y1, c, 0, .3, c, 0); b(2.1, .52, .50, .57, WD); b(2.1, .07, .72, 1.08, WD, -.28); for (const u of [-.8, .8]) { D.prism(rect(X, Z, a, .09, .46, u, 0), y, y + .5, DK, 0, .3, DK, 0); D.prism(rect(X, Z, a, .07, .05, u, -.3), y + .5, y + 1.0, DK, 0, .3, DK, 0); } }
    // perimeter stone bollards around the central plaza + ornamental white planter urns flanking the 4 walkways
    for (let i = 0; i < 12; i++) { const t = i / 12 * 6.2832 + .08, bx = x + Math.cos(t) * 15.1, bz = z + Math.sin(t) * 15.1; D.prism(rect(bx, bz, t, .34, .34), y - .2, y + .92, ST, 0, .2, WH, 0); D.prism(rect(bx, bz, t, .38, .38), y + .92, y + 1.02, hex(0xffd28e), 11, .2); }
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) for (const s of [-1, 1]) { const ux = x + Math.cos(a) * 34 - Math.sin(a) * s * 3.1, uz = z + Math.sin(a) * 34 + Math.cos(a) * s * 3.1, uy = ground.heightAt(ux, uz); D.prism(rect(ux, uz, a, .95, .95), uy - .2, uy + .72, ST, 0, .2, WH, 0); D.prism(rect(ux, uz, a, 1.18, 1.18), uy + .72, uy + 1.12, WH, 0, .2, LF, 0); D.prism(rect(ux, uz, a, .85, .85), uy + 1.1, uy + 1.3, LF, 0, .2, LF, 0); for (let k = 0; k < 9; k++) tuft(D, ux + (k % 3 - 1) * .29, uz + ((k / 3 | 0) - 1) * .29, uy + 1.26, .2, .26 + (k * 7 % 5) * .04, FL[s > 0 ? 0 : 1], k); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const px = x + sx * 9.8, pz = z + sz * 9.8; D.prism(rect(px, pz, 0, 1.1, 1.1), y, y + 1.15, WH, 0, .2, ST, 0); D.prism(rect(px, pz, 0, .62, .62), y + 1.15, y + 1.95, hex(0x88b4c4), 0, .2); }
  }
}
// a clipped bush: a lumpy ball with soft shading, darker below
function bush(D, x, y, z, r, h, c, seed) {
  const N = 9, K = 5, at = (i, k) => { const t = i % N / N * 6.28318, f = (k / K - .5) * Math.PI, q = Math.sin((i % N * 12.9 + k * 78.2 + seed * 3.7)) * 43758.5453, l = k === 0 || k === K ? 1 : .88 + (q - Math.floor(q)) * .24, C = Math.cos(f); return { p: [x + Math.cos(t) * C * r * l, y + Math.sin(f) * h * l, z + Math.sin(t) * C * r * l], n: [Math.cos(t) * C, Math.sin(f), Math.sin(t) * C] }; };
  for (let k = 0; k < K; k++) for (let i = 0; i < N; i++) { const a = at(i, k), b = at(i + 1, k), d = at(i + 1, k + 1), e = at(i, k + 1), v = (.70 + k * .16) * (.88 + ((i * 7 + k * 5) % 6) * .05); D.sq([b.p, a.p, e.p, d.p], [b.n, a.n, e.n, d.n], c.map(w => w * v * 1.5), 0, .2); }
}
// a little pointed clump (4 sides), and a plant made of one green clump with two blossoms
function tuft(D, x, z, y, r, h, c, t = 0) { const P = i => [x + Math.cos(t + i * 1.5708) * r, y, z + Math.sin(t + i * 1.5708) * r], a = [x, y + h, z]; for (let i = 0; i < 4; i++) D.tri(P(i), a, P(i + 1), c, 0, .2); }
// a formal flower bed: clipped hedge around it, rings of flowers in different colours, a round bush in the middle
function bed(D, x, z, y, FL, seed) {
  const HG = [.040, .095, .024], GR = [.060, .135, .030], R = i => { const v = Math.sin((i * 3.7 + seed * 91 + x * .13) * 12.9898) * 43758.5453; return v - Math.floor(v); };
  for (const s of [-1, 1]) { D.prism(rect(x, z, 0, 13.4, .6, 0, s * 6.4), y - .02, y + .55, HG, 0, .2, GR, 0); D.prism(rect(x, z, 0, .6, 12.2, s * 6.4, 0), y - .02, y + .55, HG, 0, .2, GR, 0); }
  let n = 0; for (let k = 0; k < 6; k++) { const q = 1.9 + k * .72, c = FL[(k + seed + 9) % 5], N = 24, soft = c.map((v, e) => v * .30 + GR[e] * .7), at = (r, i) => [x + Math.cos(i / N * 6.28318) * r, y + .05, z + Math.sin(i / N * 6.28318) * r];
    for (let i = 0; i < N; i++) D.quad(at(q + .33, i), at(q - .33, i), at(q - .33, i + 1), at(q + .33, i + 1), soft, 0, .2);
    const m = Math.round(q * 6.28318 / .66); for (let i = 0; i < m; i++) { const a = (i + R(++n) * .5) / m * 6.28318, r = q + (R(n + .3) - .5) * .28, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, h = .26 + R(n + .6) * .16, b = .85 + R(n + .8) * .35;
      tuft(D, X, Z, y, .30, h, GR, a); for (let e = 0; e < 2; e++) tuft(D, X + Math.cos(a * 5 + e * 3) * .15, Z + Math.sin(a * 5 + e * 3) * .15, y + h * .72, .15, .13, c.map(v => Math.min(1, v * b)), a + e); } }
  for (let k = 0; k < 3; k++) { const r = [.95, 1.05, .7][k], rr = [1.05, .7, .1][k], y0 = y + [0, .75, 1.35][k], g = q => Array.from({ length: 10 }, (_, i) => [x + Math.cos(i * .62832) * q, z + Math.sin(i * .62832) * q]); D.prism(g(r), y0, y0 + [.75, .6, .3][k], k ? GR : HG, 0, .2, k === 2 ? GR : null, 0, g(rr)); }
  for (const u of [-1, 1]) for (const v of [-1, 1]) for (let k = 0; k < 7; k++) { const X = x + u * (5.3 - (k % 3) * .55), Z = z + v * (5.3 - (k / 3 | 0) * .55); tuft(D, X, Z, y, .32, .34 + R(k + 50) * .12, GR, k); tuft(D, X, Z, y + .3, .17, .15, [.86, .84, .78], k); }
}
let HP; const nearHighway = (x, z) => { HP ||= map.roads.filter(r => r.c === 0).map(r => r.p); for (const p of HP) for (let i = 0; i < p.length; i += 4) if (Math.hypot(p[i] - x, p[i + 2] - z) < 17) return true; return false; };
function water() {
  const P = [], F = [], ix = [], V = (x, z, u, v) => { const y = G.waterLevel(z); P.push(x, y, z); F.push(y - ground.heightAt(x, z), u, v); return P.length / 3 - 1; };
  let pr = null; for (let z = -HALF; z <= 13000; z += 25) { const hw = G.riverHalf(z) + 9, xr = G.riverX(z), row = []; for (let k = 0; k <= 10; k++) row.push(V(xr + (k / 5 - 1) * hw, z, .0, -1)); if (pr) for (let k = 0; k < 10; k++) { const xm = xr; if (G.lakeIn(xm, z) > 0) continue; ix.push(pr[k], row[k], pr[k + 1], pr[k + 1], row[k], row[k + 1]); } pr = row; }
  // lake and sea: squares that get smaller towards the shore, out to the horizon
  const id = new Map(), g = (x, z) => { const k = x * 1e6 + z; if (!id.has(k)) id.set(k, V(x, z, 0, 0)); return id.get(k); };
  const cell = (x, z, s) => { const far = Math.max(Math.abs(x + s / 2), Math.abs(z + s / 2)), min = far < 7000 || (Math.abs(x) < 5000 && z > -9000) ? 20 : far < 21000 ? 40 : 640; let lo = 1e9, hi = -1e9; for (const a of [0, .5, 1]) for (const b of [0, .5, 1]) { const w = G.lakeIn(x + a * s, z + b * s); lo = Math.min(lo, w); hi = Math.max(hi, w); }
    if (hi < -4 - s * 1.5 && z < G.COAST + 3400 - s) return; if (hi < -900 && s < 300) return; if (z >= G.LAKE.z1 + 900) return;
    if (s > min && (s > 2560 || lo < 260 + s * .6)) { const h = s / 2; for (const a of [0, h]) for (const b of [0, h]) cell(x + a, z + b, h); return; } if (hi < -4) return;
    ix.push(g(x, z), g(x, z + s), g(x + s, z), g(x + s, z), g(x, z + s), g(x + s, z + s)); };
  for (let z = -71680; z < 0; z += 5120) for (let x = -71680; x < 71680; x += 5120) cell(x, z, 5120);
  return { P: new Float32Array(P), F: new Float32Array(F), ix: new Uint32Array(ix) };
}
// tiling 3-D noise for the clouds (billows + fine detail) and a 2-D weather map (how much cloud where)
function cloudNoise(n = 64) {
  const r = rng(11), cell = (g) => { const P = Array.from({ length: g * g * g * 3 }, () => r()); return (x, y, z) => { x *= g; y *= g; z *= g; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let m = 9; for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const i = (((X + a) % g + g) % g) + (((Y + b) % g + g) % g) * g + (((Z + c) % g + g) % g) * g * g, dx = X + a + P[i * 3] - x, dy = Y + b + P[i * 3 + 1] - y, dz = Z + c + P[i * 3 + 2] - z; m = Math.min(m, dx * dx + dy * dy + dz * dz); } return 1 - Math.min(1, Math.sqrt(m)); }; };
  const a = cell(4), b = cell(8), c = cell(15), D = new Uint8Array(n * n * n * 2);
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n, v = y / n, w = z / n, A = a(u, v, w), B = b(u, v, w), C = c(u, v, w), k = (z * n * n + y * n + x) * 2; D[k] = clamp((A * .68 + B * .32) * 1.12, 0, 1) * 255; D[k + 1] = clamp(B * .8 + C * .2, 0, 1) * 255; }
  // twice as fine, through a smooth curve in all three directions: a coarse volume shows its layers as lines in the clouds
  let S = Float32Array.from(D), dim = [n, n, n]; for (let ax = 0; ax < 3; ax++) { const e = [...dim]; e[ax] *= 2; const o = new Float32Array(e[0] * e[1] * e[2] * 2), str = [1, dim[0], dim[0] * dim[1]][ax] * 2; for (let z = 0, k = 0; z < e[2]; z++) for (let y = 0; y < e[1]; y++) for (let x = 0; x < e[0]; x++) { const c = [x, y, z], i = c[ax] >> 1, h = c[ax] & 1; c[ax] = 0; const b0 = ((c[2] * dim[1] + c[1]) * dim[0] + c[0]) * 2, at = j => b0 + ((j + n) % n) * str, a = at(i - 1), b = at(i), d = at(i + 1); for (let g = 0; g < 2; g++, k++) o[k] = h ? (S[b + g] + S[d + g]) * .5 : S[a + g] * .125 + S[b + g] * .75 + S[d + g] * .125; } S = o; dim = e; }
  const D2 = Uint8Array.from(S, v => v + .5);
  const m = 256, W = new Uint8Array(m * m * 4), t = (f, x, y) => { const u = x / m, v = y / m, q = (a2, b2) => f(a2, b2); return mix(mix(q(x, y), q(x - m, y), smooth(.0, 1, u)), mix(q(x, y - m), q(x - m, y - m), smooth(0, 1, u)), smooth(0, 1, v)); };
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const k = (y * m + x) * 4; W[k] = clamp(t((p, q) => NZ.fbm(p / 26, q / 26, 4), x, y) * 1.25 + .5, 0, 1) * 255; W[k + 1] = clamp(t((p, q) => NZ.fbm(p / 60 + 7, q / 60, 3), x, y) * 1.3 + .5, 0, 1) * 255; W[k + 2] = clamp(t((p, q) => NZ.fbm(p / 9 + 3, q / 40, 5), x, y) * 1.4 + .5, 0, 1) * 255; W[k + 3] = clamp(t((p, q) => NZ.fbm(p / 5, q / 5, 4), x, y) * 1.2 + .5, 0, 1) * 255; }
  return { D: D2, W };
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
    else if (q.t === 'city') { const { c, det } = city(); post(q.id, { c, det }, c.flatMap(o => [...Object.values(o.a), ...Object.values(o.f)].map(v => v.buffer))); }
    else if (q.t === 'detail') { const d = detail(q.k); post(q.id, { d }, Object.values(d).map(v => v.buffer)); }
    else if (q.t === 'roads') { const o = roads(); post(q.id, o, [o.st.buffer, o.J.buffer, o.doors.buffer, o.lamps.buffer, ...Object.values(o.br).map(v => v.buffer), ...o.tiles.flatMap(t => [t.p.buffer, t.f.buffer])]); }
    else if (q.t === 'water') { const o = water(); post(q.id, o, [o.P.buffer, o.F.buffer, o.ix.buffer]); }
    else if (q.t === 'tile') { const o = tile(q.x, q.z, q.s); post(q.id, o, [o.P.buffer, o.Q.buffer, o.W.buffer]); }
    else if (q.t === 'trees') { const L = trees(q.x, q.z); post(q.id, { L }, L.map(a => a.buffer)); }
    else if (q.t === 'shade') { const o = sunShade(...q.sun); post(q.id, { o }, [o.buffer]); }
  } catch (e) { post(q.id, { err: String(e && e.stack || e) }); }
};

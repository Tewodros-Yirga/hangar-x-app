// ground.js — the valley's shape: river, lake, airfield (exact formulas) on top of the baked mountains
// (a height grid). One heightAt() for everything: the generator, the terrain worker, the trees, the
// aircraft's wheels. World frame of the Sim: x = west, z = north, y = up, metres; runway threshold at 0,0.
import { makeNoise, clamp, mix, smooth } from './noise.js';

export const N = 2048, CELL = 20, HALF = N * CELL / 2;           // 41 km square
export const SEED = 7;
export const FIELD_ELEV = 420;                                    // the runway's height above sea level
export const RUNWAY = { x: 0, z0: -110, z1: 1740, half: 14 };
export const RUNWAY2 = { x: -250, half: 22 };              // parallel runway for the airliners (44 m wide, full airliner width)
export const HELIPAD = { x: 72, z: 60, r: 13 };          // beside the runway: where the quadcopter starts
// everything hard on the airfield, as [x0, x1, z0, z1]: drawn by airfield.js, kept free of grass, no dust over it
const Rw = RUNWAY, R2x = RUNWAY2.x;
export const TW = 11.5;                                                    // half the width of a taxiway (23 m, room for an airliner)
export const CROSSINGS = [Rw.z0 + 10, 815, Rw.z1 - 10];                         // taxiways between the two runways
export const PERIMETER = [[-391, -385, -368, 2046], [-391, 303, -368, -362], [297, 303, -362, 330], [297, 303, 1330, 2040], [-391, 303, 2040, 2046]];   // service road just inside the fence
export const PAVED = [[-17.5, 17.5, Rw.z0 - 40, Rw.z1 + 40], [R2x - 25, R2x + 25, Rw.z0 - 30, Rw.z1 + 30], [170 - TW, 170 + TW, Rw.z0 - 2, Rw.z1 + 2], [234, 530, 325, 1335], [17, HELIPAD.x, HELIPAD.z - 4, HELIPAD.z + 4],
  [300, 442, 1368, 1452], [300, 442, 175, 265],
  ...[Rw.z0 + 10, 600, 1180, Rw.z1 - 10].map(z => [17, 170, z - TW, z + TW]), ...[450, 830, 1210].map(z => [170, 235, z - TW, z + TW]), ...CROSSINGS.map(z => [R2x + 25, -17.5, z - TW, z + TW]), ...PERIMETER,
  [530, 567.4, 596, 1010], [567.4, 616, 651, 907], [616, 716, 736, 856], [616, 716, 610, 736], [616, 656, 893, 907]];
// rounded corners where taxiways meet: [corner x, z, and which way the corner opens]
export const FILLET = 17, FILLETS = (() => { const o = [], zs = [Rw.z0 + 10, 600, 1180, Rw.z1 - 10]; for (const s of [-1, 1]) { for (const z of zs) { if (!((z < 0 && s < 0) || (z > 1700 && s > 0))) o.push([170 - TW, z + s * TW, -1, s]); o.push([17.5, z + s * TW, 1, s]); } for (const z of [450, 830, 1210]) o.push([170 + TW, z + s * TW, 1, s], [235, z + s * TW, -1, s]); for (const z of CROSSINGS) o.push([-17.5, z + s * TW, -1, s], [R2x + 25, z + s * TW, 1, s]); } return o; })();
export const pavedAt = (x, z, m = 0) => { if (x < -395 - m || x > 716 + m || z < -375 - m || z > 2050 + m) return false; for (const [a, b, c, d] of PAVED) if (x > a - m && x < b + m && z > c - m && z < d + m) return true; const rF = Math.max(0, FILLET - m); for (const [a, b, p, q] of FILLETS) { const u = FILLET - (x - a) * p, v = FILLET - (z - b) * q; if (u > 0 && v > 0 && u <= FILLET && v <= FILLET && u * u + v * v > rF * rF) return true; } return Math.hypot(x - HELIPAD.x, z - HELIPAD.z) < HELIPAD.r + 1.1 + m || Math.hypot(x - R2x - 8, z - 1724) < 33 + m; };
// the town side of the airport: plaza, drop-off road, car park (drawn by landside.js; no trees, grass or houses there)
export const LANDSIDE = [530, 735, 596, 1050];
export const CITY = { x: 1150, z: 4450, r: 3850, ang: 0.13 };
export const PARK_FLAT = 38.5;                             // the level middle of a city park (radius, metres)
export const STREETS = { r: 2200, n: 1536 };               // the inner city's street map: half its width in metres, and its picture size
export const LAKE = { z0: -9800, z1: -3000, level: -16 };
// waterfalls: where a mountain stream crosses a steep face, the slope is gathered into one cliff
// (x, z, downhill direction, slope there, half length of the face it gathers)
export const FALLS = [[-4520, 5480, .766, -.642, 1.05, 58], [-6200, 3680, .985, -.175, .93, 62], [5760, 160, -1, -.02, 1.3, 50], [-5960, 1280, .932, -.362, 1.55, 55], [-4640, 2560, .999, .051, .6, 60], [3800, 10280, -.535, -.845, 1.52, 60], [3880, 2520, -.763, .646, 1.1, 38]];
const bell = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
const NZ = makeNoise(SEED + 99);

export const valleyX = z => 750 * bell(z, 4400, 2300) - 300 * bell(z, -6000, 3000) + 2100 * smooth(7000, 11500, Math.abs(z)) * Math.sin(z / 4100 + 0.4);
export const valleyHalf = z => 1250 + 1550 * bell(z, 4400, 2300) + 750 * bell(z, -6200, 2800) - 500 * smooth(8500, 12500, z);
export const waterLevel = z => z < LAKE.z1 ? LAKE.level : LAKE.level + 0.0018 * (Math.min(z, 8000) - LAKE.z1) + 0.012 * Math.max(0, z - 8000);
export function riverX(z) {
  const a = 330 - 180 * bell(z, 800, 1700);
  return -1080 + a * (Math.sin(z / 610) * 0.75 + Math.sin(z / 1370 + 1.1) * 0.6) + (valleyX(z) - 750 * bell(z, 4400, 2300)) * 0.95 + 700 * smooth(-1500, -4500, z);
}
export const riverHalf = z => (34 + 7 * Math.sin(z / 900) + 26 * smooth(1500, -2500, z)) * (1 - 0.72 * smooth(8000, 13000, z));
export function riverDist(x, z) { const s = (riverX(z + 20) - riverX(z - 20)) / 40; return Math.abs(x - riverX(z)) / Math.sqrt(1 + s * s); }
// the open sea south of the coast, metres from the shoreline (bays and headlands); the lake is a fjord that runs into it
export const COAST = -8300;
export function seaIn(x, z) { return COAST - z + NZ.fbm(x / 4200 + 3, z / 9000, 4) * 2600 + 700 * bell(x, -450, 2300); }
// > 0 in the water: metres from the shore, for the lake and the sea together (irregular bays, headlands, a few islands)
export function lakeIn(x, z) { const s = z > COAST + 3400 ? -1e3 : seaIn(x, z); return s > 1200 ? 1200 : Math.max(s, fjordIn(x, z)); }
// where the coast lies: the z at which you stand d metres inland of the water (from the land side)
export function shoreAt(x, d = 0, z = -6900) { while (z > -9900 && lakeIn(x, z) < -d) z -= 4; return z; }
function fjordIn(x, z) {
  if (z < LAKE.z0 - 900 || z > LAKE.z1 + 900) return -1e3;
  const t = (z - LAKE.z0) / (LAKE.z1 - LAKE.z0), w = 1700 * Math.pow(Math.max(0, Math.sin(Math.PI * clamp(t, 0, 1))), 0.42) - 130;
  const n = NZ.fbm(x / 1900, z / 1900, 5) * 1900;
  let d = w - Math.abs(x + 450 - 500 * Math.sin(z / 1500)) + n;
  const isl = NZ.fbm(x / 1100 + 40, z / 1100, 3) - 0.4;            // islands
  if (isl > -0.2) d = Math.min(d, -isl * 900);
  return Math.min(d, 1200);
}
export const floorAt = (x, z) => waterLevel(z) + 3.4 + Math.min(13, 0.0055 * Math.max(0, riverDist(x, z) - 60)) + NZ.fbm(x / 700, z / 700, 3) * 2.2;
// plains around the mountains (endless: beyond the baked square)
export const plains = (x, z) => -42 + 34 * NZ.fbm(x / 5200, z / 5200, 5) + 16 * smooth(0.1, 0.5, NZ.fbm(x / 9000 + 9, z / 9000, 3)) * NZ.ridged(x / 2600, z / 2600, 4) * 8;

export function makeGround(H, calm) {                              // H: Float32 N², calm: Uint8 (N/2)² (0 = no small bumps)
  const M = N / 2;
  function grid(x, z) {                                            // smooth cubic B-spline over the grid
    const gx = (x + HALF) / CELL, gz = (z + HALF) / CELL;
    if (gx < 2 || gz < 2 || gx > N - 4 || gz > N - 4) return z < COAST + 6000 ? mix(floorAt(x, z), plains(x, z), smooth(COAST + 2500, COAST + 6000, z)) : plains(x, z);
    const i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, a = 1 - u, b = 1 - v;
    const wx0 = a * a * a / 6, wx1 = (3 * u * u * u - 6 * u * u + 4) / 6, wx3 = u * u * u / 6, wx2 = 1 - wx0 - wx1 - wx3;
    const wz0 = b * b * b / 6, wz1 = (3 * v * v * v - 6 * v * v + 4) / 6, wz3 = v * v * v / 6, wz2 = 1 - wz0 - wz1 - wz3;
    let k = (j - 1) * N + i, s = 0;
    s += wz0 * (H[k - 1] * wx0 + H[k] * wx1 + H[k + 1] * wx2 + H[k + 2] * wx3); k += N;
    s += wz1 * (H[k - 1] * wx0 + H[k] * wx1 + H[k + 1] * wx2 + H[k + 2] * wx3); k += N;
    s += wz2 * (H[k - 1] * wx0 + H[k] * wx1 + H[k + 1] * wx2 + H[k + 2] * wx3); k += N;
    return s + wz3 * (H[k - 1] * wx0 + H[k] * wx1 + H[k + 1] * wx2 + H[k + 2] * wx3);
  }
  function bump(x, z) {
    if (!calm) return 0;
    const gx = clamp((x + HALF) / CELL / 2, 0, M - 2), gz = clamp((z + HALF) / CELL / 2, 0, M - 2), i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, k = j * M + i;
    const c = mix(mix(calm[k], calm[k + 1], u), mix(calm[k + M], calm[k + M + 1], u), v) / 255;
    return c < 0.01 ? 0 : c * (NZ.ridged(x / 95, z / 95, 4) * 13 - 5 + NZ.n2(x / 11, z / 11) * 0.8);
  }
  function heightAt(x, z) {
    let h = grid(x, z), bk = 1;
    if (z > -200 && z < 10600 && x > -6400 && x < 6400) for (const f of FALLS) { const dx = x - f[0], dz = z - f[1]; if (Math.abs(dx) > 170 || Math.abs(dz) > 170) continue; const t = dx * f[2] + dz * f[3], c = Math.abs(-dx * f[3] + dz * f[2]), R = f[5]; if (Math.abs(t) > R || c > 120) continue; const w = smooth(120, 45, c), u = smooth(-4, 13, t); h += w * mix(f[4] * (R + t), -f[4] * (R - t), u); bk = Math.min(bk, 1 - w); }
    h += bk > 0.02 ? bump(x, z) * bk : 0;
    const L = waterLevel(z), li = lakeIn(x, z);
    if (li > -260) {                                               // lake: a gentle beach, then deeper
      const shore = LAKE.level + (li > 0 ? -Math.min(17, 0.4 + li * 0.075) : Math.min(4, -li * 0.05));
      h = li > 0 ? Math.min(h, shore) : mix(shore, h, smooth(0, 260, -li));
    }
    if (z < -7400 && z > -7760 && x > 3100 && x < 3540) { const o = Math.max(3158 - x, x - 3487, z + 7482, -7706 - z); if (o < 45) h = mix(LAKE.level + 2.8, h, smooth(0, 45, o)); }   // the port's level yard
    if (z < 13000 && z > -HALF) {
      const d = riverDist(x, z), hw = riverHalf(z);
      if (d < hw + 45) {
        const bed = L - 0.4 - 3.4 * Math.sqrt(Math.max(0, 1 - (d / hw) ** 2)), bank = L - 0.4 + (d - hw) * 0.16;
        h = Math.min(h, d < hw ? bed : mix(bank, Math.max(h, bank), smooth(hw, hw + 45, d)));
      }
    }
    const ax = Math.max(-420 - x, x - 745), az = Math.max(-420 - z, z - 2100), a = Math.max(ax, az);   // the graded airfield
    if (a < 260) h = mix(0, h, smooth(0, 260, a));
    if (plan) { const p = parkNear(x, z); if (p) { const d = Math.hypot(x - p[0], z - p[1]); if (d < p[4]) h = mix(p[3], h, smooth(PARK_FLAT, p[4], d)); } }
    return h;
  }
  // city parks: a level middle for the square, the paths and the flower beds. Parks with a road or a house in
  // the way, or on a steep slope, are left as plain green land. Gives back the parks that stay: [x, z, size, height, end of the slope]
  let plan = null; const parkNear = (x, z) => plan.get(Math.round(x / 60) * 4096 + Math.round(z / 60));
  function level(map) {
    plan = null; const keep = [];
    for (const [x, z, s] of map.parks) {
      let free = 1e9; for (const [bx, bz, a, w, d] of map.buildings) { if (Math.abs(bx - x) > 260 || Math.abs(bz - z) > 260) continue; const c = Math.cos(a), q = Math.sin(a), X = x - bx, Z = z - bz; free = Math.min(free, Math.hypot(Math.max(0, Math.abs(X * c + Z * q) - w / 2), Math.max(0, Math.abs(-X * q + Z * c) - d / 2))); }
      for (const r of map.roads) for (let i = 0, p = r.p; i < p.length - 4; i += 4) { if (Math.abs(p[i] - x) > 200 || Math.abs(p[i + 2] - z) > 200) continue; const dx = p[i + 4] - p[i], dz = p[i + 6] - p[i + 2], t = clamp(((x - p[i]) * dx + (z - p[i + 2]) * dz) / (dx * dx + dz * dz || 1), 0, 1); free = Math.min(free, Math.hypot(p[i] + dx * t - x, p[i + 2] + dz * t - z) - r.w / 2); }
      let lo = 1e9, hi = -1e9, sum = 0; for (let t = 0; t < 16; t++) { const h = heightAt(x + Math.cos(t * .3927) * 37, z + Math.sin(t * .3927) * 37); lo = Math.min(lo, h); hi = Math.max(hi, h); sum += h / 16; }
      if (free > 40 && hi - lo < 9) keep.push([x, z, s, sum, Math.min(56, free)]);
    }
    plan = new Map(); for (const p of keep) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = (Math.round(p[0] / 60) + i) * 4096 + Math.round(p[1] / 60) + j; const o = plan.get(k), X = (Math.round(p[0] / 60) + i) * 60, Z = (Math.round(p[1] / 60) + j) * 60; if (!o || Math.hypot(o[0] - X, o[1] - Z) > Math.hypot(p[0] - X, p[1] - Z)) plan.set(k, p); }
    return keep;
  }
  // is this spot on a park's square, path or flower bed (or within m of one)?
  function parkAt(x, z, m = 0) { const p = plan && parkNear(x, z); if (!p) return false; const u = Math.abs(x - p[0]), v = Math.abs(z - p[1]); return Math.hypot(u, v) < 16 + m || (Math.min(u, v) < 2.3 + m && Math.max(u, v) < 38 + m) || (Math.abs(u - 19) < 7 + m && Math.abs(v - 19) < 7 + m); }
  return { heightAt, grid, level, parkAt };
}

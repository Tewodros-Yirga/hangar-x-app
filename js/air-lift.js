// air-lift.js — rising and sinking air for the Sim: thermals over sunny land, and lift where wind blows up a hill.
// Pure maths (no three.js), tested by tools/test-calcs.mjs. World metres: x = west, z = north. Result: m/s, up = +.
// Simplified: real thermals are messier. Sizes and strengths are ordinary fair-weather values, not a forecast.
const CELL = 850, hash = (i, j, k) => { let h = (i * 374761393 + j * 668265263 + k * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// The thermal of one grid cell at time t (s), or null while it is resting
export function thermal(i, j, t) {
  const life = 420 + 480 * hash(i, j, 3), n = Math.floor(t / life + hash(i, j, 4)), p = t / life + hash(i, j, 4) - n;
  if (hash(i, j, 10 + n % 97) < 0.35) return null;
  return { x: (i + 0.2 + 0.6 * hash(i, j, 1)) * CELL, z: (j + 0.2 + 0.6 * hash(i, j, 2)) * CELL, R: 95 + 110 * hash(i, j, 5), w: (0.7 + 1.3 * hash(i, j, 6)) * smooth(0, 0.15, p) * (1 - smooth(0.8, 1, p)) };
}
// How strong the sun drives them: sun height (deg) and weather
export const sunPower = (el, weather) => smooth(12, 45, el) * ({ clear: 1, few: 1, overcast: 0.15, mist: 0.1, rain: 0 }[weather] ?? 1);

// o = { x, z, h (above the ground), t, sun (0..1), windX, windZ, height(x, z), wet(x, z) }
export function liftAt(o) {
  let up = 0; const lift = smooth(4, 130, o.h) * (1 - smooth(1000, 1500, o.h));
  if (o.sun > 0.02 && lift > 0) {
    const ci = Math.floor(o.x / CELL), cj = Math.floor(o.z / CELL); let w = 0;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const T = thermal(i, j, o.t); if (!T || !T.w) continue;
      const dx = o.x - T.x - o.windX * o.h * 0.12, dz = o.z - T.z - o.windZ * o.h * 0.12, r2 = (dx * dx + dz * dz) / (T.R * T.R); if (r2 > 9 || o.wet?.(T.x, T.z)) continue;
      w += T.w * (1.12 * Math.exp(-r2) - 0.12 * Math.exp(-r2 / 3.2));           // strong in the middle, sinking around it
    }
    up += (w - 0.06) * o.sun * lift;                                            // what goes up comes down somewhere
  }
  const V = Math.hypot(o.windX, o.windZ);
  if (V > 0.5 && o.height) { const d = 45, gx = (o.height(o.x + d, o.z) - o.height(o.x - d, o.z)) / (2 * d), gz = (o.height(o.x, o.z + d) - o.height(o.x, o.z - d)) / (2 * d); up += (o.windX * gx + o.windZ * gz) * Math.exp(-o.h / 170) * smooth(2, 25, o.h); }
  return Math.max(-3, Math.min(3, up));
}
// The strongest thermal near a place (for the circling birds)
export function nearest(x, z, t, wet) {
  let best = null; const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) { const T = thermal(i, j, t); if (T && T.w > 0.5 && !wet?.(T.x, T.z)) { const d = Math.hypot(T.x - x, T.z - z); if (!best || d < best.d) best = { ...T, d, key: i + '_' + j }; } }
  return best;
}

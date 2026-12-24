// noise.js — seeded, repeatable noise for the world engine (same numbers in Node, a worker and the page).
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function makeNoise(seed) {
  const r = rng(seed), P = new Uint8Array(512), G = new Float32Array(512), H = new Float32Array(512);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) { P[i] = p[i & 255]; const a = P[i] / 256 * Math.PI * 2; G[i] = Math.cos(a); H[i] = Math.sin(a); }
  // gradient noise, about -1..1
  function n2(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, X = xi & 255, Y = yi & 255;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = P[X] + Y, b = P[X + 1] + Y, g = (h, dx, dy) => G[h] * dx + H[h] * dy;
    const x0 = mix(g(P[a], fx, fy), g(P[b], fx - 1, fy), u), x1 = mix(g(P[a + 1], fx, fy - 1), g(P[b + 1], fx - 1, fy - 1), u);
    return mix(x0, x1, v) * 1.5;
  }
  const fbm = (x, y, oct = 5, lac = 2.03, gain = 0.5) => { let s = 0, a = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * n2(x, y); n += a; a *= gain; x = x * lac + 17.3; y = y * lac - 9.1; } return s / n; };
  const ridged = (x, y, oct = 5) => { let s = 0, a = 1, n = 0, w = 1; for (let i = 0; i < oct; i++) { let v = 1 - Math.abs(n2(x, y)); v *= v * w; w = clamp(v * 1.6, 0, 1); s += v * a; n += a; a *= 0.5; x = x * 2.07 + 31.7; y = y * 2.07 + 11.9; } return s / n; };
  return { n2, fbm, ridged };
}

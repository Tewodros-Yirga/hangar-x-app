// signals.js — one clock for the traffic lights: the lamps (building shader), the cars and the walkers all read
// the same phase, so a car stops at the red you see and people cross while it stands.
export const CYCLE = 64, GREEN = .42, AMBER = .47;                 // s; shares of the cycle
export const phase = (ph, dir, t) => (((t / CYCLE + ph / 8 + dir * .5) % 1) + 1) % 1;
// prepared roads (length along the road at every point) and where the junctions lie on each
export function network(map, J) {
  const roads = map.roads.map(o => { const n = o.p.length / 4, s = new Float32Array(n); for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(o.p[i * 4] - o.p[i * 4 - 4], o.p[i * 4 + 2] - o.p[i * 4 - 2]); return { ...o, n, s, len: n ? s[n - 1] : 0, stops: [] }; });
  for (let i = 0; i < J.length; i += 8) { const [a, b, sa, sb, ph] = J.subarray(i, i + 8); if (!roads[a] || !roads[b]) continue; roads[a].stops.push({ s: sa, ph, dir: 0, half: roads[b].w / 2 }); roads[b].stops.push({ s: sb, ph, dir: 1, half: roads[a].w / 2 }); }
  for (const r of roads) r.stops.sort((a, b) => a.s - b.s);
  // bus stops: on the avenues, between two junctions, well clear of the zebra crossings; one on each side of the street
  roads.forEach((r, n) => { r.bus = []; if (r.air || r.n < 2 || (r.c !== 1 && r.c !== 2)) return; let last = -1e3; for (let i = 0; i + 1 < r.stops.length; i++) { const a = r.stops[i].s, b = r.stops[i + 1].s, s = (a + b) / 2; if (b - a < 70 || s - last < 240) continue; let k = 0; while (k < r.n - 2 && r.s[k + 1] < s) k++; if (r.p[k * 4 + 3] || r.p[k * 4 + 7]) continue; last = s;
    const t = (s - r.s[k]) / (r.s[k + 1] - r.s[k] || 1), dx = r.p[k * 4 + 4] - r.p[k * 4], dz = r.p[k * 4 + 6] - r.p[k * 4 + 2], l = Math.hypot(dx, dz) || 1; for (const side of [1, -1]) { const at = o => [r.p[k * 4] + dx * t - dz / l * side * o, r.p[k * 4 + 2] + dz * t + dx / l * side * o]; r.bus.push({ s: s + side * 4, n, side, a: Math.atan2(dz, dx), y: r.p[k * 4 + 1] + (r.p[k * 4 + 5] - r.p[k * 4 + 1]) * t, shelter: at(r.w / 2 + 2.2), wait: at(r.w / 2 + 1.1), door: at(r.w / 2 - .7), open: false }); } } });
  return roads;
}

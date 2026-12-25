// signals.js — one clock for the traffic lights: the lamps (building shader), the cars and the walkers all read
// the same phase, so a car stops at the red you see and people cross while it stands.
export const CYCLE = 64, GREEN = .42, AMBER = .47;                 // s; shares of the cycle
export const phase = (ph, dir, t) => (t / CYCLE + ph / 8 + dir * .5) % 1;
// prepared roads (length along the road at every point) and where the junctions lie on each
export function network(map, J) {
  const roads = map.roads.map(o => { const n = o.p.length / 4, s = new Float32Array(n); for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(o.p[i * 4] - o.p[i * 4 - 4], o.p[i * 4 + 2] - o.p[i * 4 - 2]); return { ...o, n, s, len: s[n - 1], stops: [] }; });
  for (let i = 0; i < J.length; i += 8) { const [a, b, sa, sb, ph] = J.subarray(i, i + 8); roads[a].stops.push({ s: sa, ph, dir: 0, half: roads[b].w / 2 }); roads[b].stops.push({ s: sb, ph, dir: 1, half: roads[a].w / 2 }); }
  for (const r of roads) r.stops.sort((a, b) => a.s - b.s); return roads;
}

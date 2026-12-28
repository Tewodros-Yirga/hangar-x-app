// flights.js — aircraft on the ground and in the air that have a job: airliners land on 36R, taxi to a free stand,
// unload, push back, taxi out and leave; club aircraft fly circuits from the main runway. They share the taxiways
// and runways by asking for them first, like with a real tower, and never use the main runway while you are on it.
import { RUNWAY2 as R2 } from './ground.js';
const X2 = R2.x, AIM = 150, SLOPE = Math.tan(3 * Math.PI / 180), wrap = a => { a %= 6.283185; return a > Math.PI ? a - 6.283185 : a < -Math.PI ? a + 6.283185 : a; };
// nodes {x,z,y,r,v,hold,rel,wait,rev} -> points every few metres with height, speed limit and heading
export function buildPath(nodes, brake) {
  const X = [], Z = [], put = (x, z) => { X.push(x); Z.push(z); }, at = [];
  nodes.forEach((n, i) => { const a = nodes[i - 1], b = nodes[i + 1]; if (!a || !b || !n.r) { put(n.x, n.z); at[i] = X.length - 1; return; } const la = Math.hypot(a.x - n.x, a.z - n.z), lb = Math.hypot(b.x - n.x, b.z - n.z), r = Math.min(n.r, la * .5, lb * .5), N = Math.max(8, Math.ceil(r / 5)); for (let k = 0; k <= N; k++) { const t = k / N, s = 1 - t; put(n.x + (a.x - n.x) / la * r * s * s + (b.x - n.x) / lb * r * t * t, n.z + (a.z - n.z) / la * r * s * s + (b.z - n.z) / lb * r * t * t); if (k === N >> 1) at[i] = X.length - 1; } });
  // even spacing
  const S = []; let d = 0; const nd = []; for (let i = 0; i < X.length; i++) { if (i) { const l = Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]), k = Math.max(1, Math.ceil(l / 12)); for (let q = 1; q <= k; q++) S.push([X[i - 1] + (X[i] - X[i - 1]) * q / k, Z[i - 1] + (Z[i] - Z[i - 1]) * q / k, d + l * q / k]); d += l; } else S.push([X[0], Z[0], 0]); const n = at.indexOf(i); if (n >= 0) nd[n] = d; }
  let k = 0; const O = S.map(([x, z, s]) => { while (k < nodes.length - 2 && nd[k + 1] <= s) k++; const a = nodes[k], b = nodes[k + 1], t = Math.min(1, Math.max(0, (s - nd[k]) / (nd[k + 1] - nd[k] || 1))); return { x, z, d: s, y0: (a.y || 0) + ((b.y || 0) - (a.y || 0)) * t, v: a.v, rev: a.rev ? 1 : 0 }; });
  O.forEach((o, i) => { let y = 0, w = 0; for (let j = i; j >= 0 && o.d - O[j].d < 70; j--) { y += O[j].y0; w++; } for (let j = i + 1; j < O.length && O[j].d - o.d < 70; j++) { y += O[j].y0; w++; } o.y = o.y0 > 0 || y / w > .4 ? y / w : 0; });
  for (let i = O.length - 2; i >= 0; i--) O[i].v = Math.min(O[i].v, Math.sqrt(O[i + 1].v ** 2 + 2 * (O[i].v > 15 ? brake : 1) * (O[i + 1].d - O[i].d)));
  for (let i = 0; i < O.length; i++) { const a = O[Math.max(0, i - 1)], b = O[Math.min(O.length - 1, i + 1)], p = a.rev === O[i].rev ? a : O[i], q = b.rev === O[i].rev ? b : O[i]; O[i].h = Math.atan2(q.z - p.z, q.x - p.x) + (O[i].rev ? Math.PI : 0); }
  return { O, nd, nodes, len: d };
}
export function airlinerPath(z) {
  const far = z > 1180, t = 9, H2 = X2 + 50, N = [{ x: X2, z: AIM - 9000, y: 9000 * SLOPE, v: 70 }, { x: X2, z: AIM, y: 0, v: 63 }, { x: X2, z: 1560, v: 9 }, { x: X2, z: 1730, r: 26, v: 8 }, { x: H2, z: 1730, v: t, rel: ['rwy2'] }, { x: -62, z: 1730, v: t, hold: ['rwy1', 'taxi'], cross: 80 }, { x: 60, z: 1730, v: t, rel: ['rwy1', 'north'] }, { x: 170, z: 1730, r: 28, v: t }, { x: 170, z: 1210, r: 28, v: t }];
  if (far) N.push({ x: 262, z: 1210, r: 20, v: 6 }, { x: 330, z, r: 20, v: 4.5 }); else N.push({ x: 300, z: 1210, r: 30, v: 6 }, { x: 300, z, r: 30, v: 4.5 });
  N.push({ x: 424, z, v: 2.4, rel: ['taxi'], wait: 75, hold: ['taxi', 'south'], rev: 1 }, { x: 300, z, r: 40, v: 2.4, rev: 1 }, { x: 300, z: z + 44, v: t, wait: 6, rel: ['stand' + z] }, { x: 300, z: 450, r: 28, v: t }, { x: 170, z: 450, r: 28, v: t }, { x: 170, z: -100, r: 28, v: 8 }, { x: 112, z: -100, v: 8, rel: ['taxi'] }, { x: 62, z: -100, v: t, hold: ['rwy1'], cross: 80 }, { x: -62, z: -100, v: 8, rel: ['rwy1'] }, { x: H2, z: -100, v: 7, hold: ['rwy2'] }, { x: X2, z: -100, r: 28, v: 7 }, { x: X2, z: -45, v: 84, wait: 5, rel: ['south'] }, { x: X2, z: 1330, y: 0, v: 92 }, { x: X2, z: 2300, y: 95, v: 100, rel: ['rwy2'] }, { x: X2, z: 14000, y: 1700, v: 110 });
  return buildPath(N, 2.2);
}
export function clubPath(z) {
  const D = 1000, N = [{ x: 340, z, v: 5, wait: 30, hold: ['taxi', 'dep'] }, { x: 250, z, r: 12, v: 6 }, { x: 250, z: 450, r: 12, v: 7 }, { x: 170, z: 450, r: 14, v: 8 }, { x: 170, z: 600, r: 14, v: 6 }, { x: 120, z: 600, v: 6, rel: ['taxi'] }, { x: 45, z: 600, v: 6, wait: 6, hold: ['rwy1'] }, { x: 0, z: 600, r: 14, v: 5 }, { x: 0, z: 645, v: 36, wait: 3 }, { x: 0, z: 940, y: 0, v: 40, rel: ['dep'] }, { x: 0, z: 1900, y: 85, v: 44, rel: ['rwy1'] },
    { x: 0, z: 2400, y: 135, r: 300, v: 46 }, { x: D, z: 2400, y: 215, r: 300, v: 48 }, { x: D, z: 300, y: 215, v: 48, hold: ['rwy1', 'exit'], orbit: 1 }, { x: D, z: -1700, y: 165, r: 300, v: 40 }, { x: 0, z: -1700, y: 95, r: 300, v: 33 }, { x: 0, z: 190, y: 0, v: 26 }, { x: 0, z: 700, v: 9 }, { x: 0, z: 1180, r: 14, v: 6 }, { x: 45, z: 1180, v: 6, rel: ['rwy1'] }, { x: 70, z: 1180, v: 6, hold: ['taxi'] }, { x: 170, z: 1180, r: 14, v: 7 }, { x: 170, z: 1000, v: 7, rel: ['exit'] }, { x: 170, z: 830, r: 14, v: 7 }, { x: 250, z: 830, r: 12, v: 6 }, { x: 372, z: 830, r: 14, v: 6 }, { x: 372, z, r: 9, v: 3 }, { x: 340, z, v: 0, rel: ['taxi'] }];
  return buildPath(N, 1.6);
}
export function createTower() {
  const own = {}, want = new Map(); let tick = 0, ux = 0, uz = 0, uy = 0, uv = 0, seen = false;
  return { own, want, you(x, y, z, dt) { if (seen && dt > 0) uv += (Math.min(200, Math.hypot(x - ux, z - uz) / dt) - uv) * Math.min(1, dt * 2); ux = x; uy = y; uz = z; seen = true; },
    // first come, first served; whoever only waits for you does not hold up the others
    blocks(m) { if (!seen || uy > 6) return false; const dx = ux - m.x, dz = uz - m.z, c = Math.cos(m.h) * (m.rv ? -1 : 1), s = Math.sin(m.h) * (m.rv ? -1 : 1), u = dx * c + dz * s, w = -dx * s + dz * c, k = m.big ? 1 : .45; return u > 0 && u < 26 * k + 30 + m.v * 3 && Math.abs(w) < 20 * k + 7; },
    ask(id, keys, at, near = 500) { if (seen && id !== 'you' && keys.includes('rwy1') && Math.abs(ux) < 170 && uz > -3600 && uz < -100 && uy < 320 && uy > 8) { want.delete(id); return false; } /* you are on final */ if (seen && id !== 'you' && keys.includes('rwy1') && uy < 60 && Math.abs(ux) < 45 && uz > -160 && uz < 1800 && (uv > 6 || at == null || Math.abs(uz - at) < near)) { want.delete(id); return false; } if (id !== 'you' && want.has('you') && keys.includes('taxi') && own.exit !== id && want.get('you').keys.includes('taxi')) { if (!want.has(id)) want.set(id, { keys, n: tick++ }); return false; } const me = want.get(id), n = id === 'you' ? -1 : me ? me.n : tick; const busy = Object.keys(own).some(k => own[k] === id && !k.startsWith('stand')); /* already on the move: let it clear the way */ if (!busy) for (const [o, w] of want) if (o !== id && w.n < n && w.keys.some(k => keys.includes(k))) { if (!me) want.set(id, { keys, n: id === 'you' ? (tick++, -1) : tick++ }); return false; } for (const k of keys) if (own[k] && own[k] !== id) { if (!me) want.set(id, { keys, n: id === 'you' ? (tick++, -1) : tick++ }); return false; } want.delete(id); for (const k of keys) own[k] = id; return true; },
    can(keys) { return keys.every(k => !own[k]); }, drop(id) { want.delete(id); for (const k in own) if (own[k] === id) delete own[k]; },
    free(id, keys) { for (const k of keys) if (own[k] === id) delete own[k]; } };
}
export class Mover {
  constructor(id, tower, acc) { this.id = id; this.tw = tower; this.acc = acc; this.P = null; this.on = false; this.x = this.y = this.z = this.pitch = this.bank = this.h = 0; }
  start(P, d = 0) { this.P = P; this.d = d; this.v = 0; this.i = 0; this.n = 0; while (this.n < P.nd.length && P.nd[this.n] < d) this.n++; this.on = true; this.done = false; this.t = 0; this.orb = null; this.pitch = this.bank = this.rv = 0; while (this.i < P.O.length - 2 && P.O[this.i + 1].d < d) this.i++; this.v = P.O[this.i].v; this.h = P.O[this.i].h; this.place(0); }
  next() { this.n++; this.t = 0; }
  place(dt) {
    const { O } = this.P; while (this.i < O.length - 2 && O[this.i + 1].d <= this.d) this.i++; const a = O[this.i], b = O[this.i + 1], t = Math.min(1, (this.d - a.d) / (b.d - a.d || 1)); this.x = a.x + (b.x - a.x) * t; this.z = a.z + (b.z - a.z) * t; const y0 = this.y; this.y = a.y + (b.y - a.y) * t; let h = a.h + wrap(b.h - a.h) * (a.rev === b.rev ? t : 0), turn = 0;
    if (this.orb != null) { const R = 330, w = this.orb; this.x += (1 - Math.cos(w)) * R * Math.sin(a.h) * -1; this.z += (1 - Math.cos(w)) * R * Math.cos(a.h); this.x += Math.sin(w) * R * Math.cos(a.h); this.z += Math.sin(w) * R * Math.sin(a.h); h = a.h + w; }
    if (dt > 0) { turn = wrap(h - this.h) / dt; this.h = h; const air = this.y > 4 ? 1 : 0, climb = (this.y - y0) / Math.max(1, this.v * dt), tp = air ? Math.atan(climb) + .035 : this.v > 20 && climb > .002 ? .10 : 0; this.pitch += (tp - this.pitch) * Math.min(1, dt * 1.4); this.bank += (Math.max(-.5, Math.min(.5, air * turn * this.v / 9.8)) - this.bank) * Math.min(1, dt * 1.6); } else { this.h = h; }
  }
  step(dt) {
    if (!this.on) return; const { O, nd, nodes, len } = this.P; let lim = O[this.i].v + (O[Math.min(O.length - 1, this.i + 1)].v - O[this.i].v) * .5;
    if (this.orb != null) { this.orb += this.v / 330 * dt; if (this.orb >= 6.28318) { if (this.tw.ask(this.id, nodes[this.n].hold, null)) { this.orb = null; this.next(); } else this.orb -= 6.28318; } this.place(dt); return; }
    for (let k = this.n; k < nodes.length && nd[k] - this.d < 260; k++) { const n = nodes[k], g = nd[k] - this.d; if (!n.hold && !n.wait) { if (k === this.n && g <= 0) { if (n.rel) this.tw.free(this.id, n.rel); this.next(); } continue; }
      if (n.orbit) { if (g <= 0) { if (this.tw.ask(this.id, n.hold, null)) this.next(); else this.orb = 0; } break; }
      if (!n.wait && g < 60 && this.tw.ask(this.id, n.hold, n.z, n.cross)) { if (k === this.n && g <= 0) { if (n.rel) this.tw.free(this.id, n.rel); this.next(); continue; } if (k === this.n) { lim = Math.max(lim, 0); break; } }
      else { lim = Math.min(lim, Math.sqrt(2 * .9 * Math.max(0, g - .15)));
        if (g < .6 && k === this.n) { this.v = 0; if (!this.t && n.rel) this.tw.free(this.id, n.rel); this.t += dt; if (this.t > (n.wait || 0) && (!n.hold || this.tw.ask(this.id, n.hold, n.z, n.cross))) { this.next(); this.t = 0; this.d = Math.max(this.d, nd[k] + .01); } } }
      break; }
    if (this.y < 2 && this.v < 17) { this.rv = O[this.i].rev; if (this.tw.blocks(this)) lim = 0; }   // you are in the way: wait
    this.v += Math.max(-4 * dt, Math.min((this.v > 14 || lim > 20 ? this.acc : .9) * dt, lim - this.v)); this.v = Math.max(0, this.v); this.d += this.v * dt; if (this.d >= len - .3) { this.d = len; this.on = false; this.done = true; this.tw.drop(this.id); } this.place(dt);
  }
}

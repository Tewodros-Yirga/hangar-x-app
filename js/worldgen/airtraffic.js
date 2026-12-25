// airtraffic.js — airliners using the second runway (36R): down the glide path, flare, brake, turn round on the
// pad at the far end, wait, take off the other way; then the next one. Plus the crews and gear round the gates.
import { Mesh, S, hex, rect } from './mesh.js';
import { RUNWAY as R, RUNWAY2 as R2 } from './ground.js';
import { glowPoints } from './airfield.js';
const X = R2.x, AIM = 150, SLOPE = Math.tan(3 * Math.PI / 180);
export function createAirTraffic(THREE, L, solid, field) {
  const group = new THREE.Group();
  const planes = [2, 0, 3].map(k => {
    const g = new THREE.Group(); const m = solid(field.makePlane(1, k)); m.layers.enable(3); m.frustumCulled = false; g.add(m); g.rotation.order = 'YZX'; g.visible = false;
    const land = glowPoints(THREE, L, [16.5, 2, 0, 1.5, 2.4, -2.6, 1.5, 2.4, 2.6], [1, .96, .86, 1, .96, .86, 1, .96, .86], 3.4, true), nav = glowPoints(THREE, L, [-5.5, 4.3, -17.4, -5.5, 4.3, 17.4], [1, .06, .04, .05, 1, .2], 1.4, true), strobe = glowPoints(THREE, L, [-6, 4.4, -17.6, -6, 4.4, 17.6, -19.5, 5.2, 0], [1, 1, 1, 1, 1, 1, 1, 1, 1], 4.5, true);
    g.add(land, nav, strobe); group.add(g); return { g, land, strobe };
  });
  // the turn at the end of the runway: out to the side, round, and back onto the centre line facing south
  const turn = new THREE.CatmullRomCurve3([[0, 1650], [7, 1684], [21, 1714], [20, 1744], [7, 1753], [0, 1732], [0, 1700]].map(([a, z]) => new THREE.Vector3(X + a, 0, z))), TL = turn.getLength(), v3 = new THREE.Vector3(), w3 = new THREE.Vector3();
  const s = { ph: 'app', n: 0, x: X, z: AIM - 2600, y: 2600 * SLOPE, v: 68, a: Math.PI / 2, pitch: .03, t: 0, vy: 0 };
  const step = dt => {
    s.t += dt; const go = (ph) => { s.ph = ph; s.t = 0; };
    if (s.ph === 'app') { const sink = s.y > 9 ? s.v * SLOPE : Math.max(.7, s.v * SLOPE * s.y / 9); s.vy = -sink; s.z += s.v * dt; s.y -= sink * dt; s.pitch += ((s.y > 9 ? .035 : .085) - s.pitch) * Math.min(1, dt * .9); if (s.y <= 0) { s.y = 0; go('roll'); } }
    else if (s.ph === 'roll') { s.pitch += (0 - s.pitch) * Math.min(1, dt * .8); s.v = Math.max(9, s.v - (s.t < 2 ? .8 : 2.3) * dt); s.z += s.v * dt; if (s.z >= 1650) { s.d = 0; go('turn'); } }
    else if (s.ph === 'turn') { s.v += (5 - s.v) * Math.min(1, dt); s.d += s.v * dt; const u = Math.min(1, s.d / TL); turn.getPointAt(u, v3); turn.getTangentAt(u, w3); s.x = v3.x; s.z = v3.z; s.a = Math.atan2(w3.z, w3.x); if (u >= 1) { s.x = X; s.a = -Math.PI / 2; s.v = 0; go('hold'); } }
    else if (s.ph === 'hold') { if (s.t > 14) go('to'); }
    else if (s.ph === 'to') { s.v = Math.min(82, s.v + (s.y > 5 ? 1 : 2.4) * dt); s.z -= s.v * dt; const up = s.v > 68; s.pitch += ((up ? .2 : 0) - s.pitch) * Math.min(1, dt * .55); s.vy = up && s.pitch > .1 ? Math.min(11, (s.vy > 0 ? s.vy : 0) + 2.4 * dt) : 0; s.y += s.vy * dt; if (s.z < -7000) go('gone'); }
    else if (s.t > 20) { Object.assign(s, { n: s.n + 1, x: X, z: AIM - 4300, y: 4300 * SLOPE, v: 68, a: Math.PI / 2, pitch: .035, vy: 0 }); go('app'); }
  };
  // round each gate: belt loader at the hold, catering lift, power cart, cones, and stacked cargo
  { const M = new Mesh(), DK = hex(0x23262b), Y = hex(0xf1ab15), WH = hex(0xeeeeea), OR = hex(0xe8590c), bx = (x, z, w, d, y0, y1, c, top) => M.prism(rect(x, z, 0, w, d), y0, y1, c, 0, 0, c, 0, top);
    for (const z of [652, 768, 884, 1000]) { const P = 424;
      bx(P - 9, z - 6.2, 2.2, 6.4, .35, .95, Y); for (const e of [-2, 2]) for (const q of [-.9, .9]) bx(P - 9 + q, z - 6.2 + e, .28, .7, 0, .7, DK);
      { const a = [P - 9.5, .95, z - 9.2], b = [P - 8.5, .95, z - 9.2], c = [P - 8.5, 2.7, z - 2.2], d = [P - 9.5, 2.7, z - 2.2]; M.quad(a, b, c, d, DK); M.quad(d, c, b, a, DK); }
      for (let k = 0; k < 3; k++) { bx(P - 9.4 + k * 1.1, z - 11.4, .85, .6, 0, .55 + (k % 2) * .3, [hex(0x7a3b2e), hex(0x2d4a6e), hex(0x3c3f45)][k]); }
      bx(P + 9, z + 6.4, 2.5, 2.2, .5, 2.4, WH); bx(P + 9, z + 5, 2.6, 5.2, 2.1, 4.6, WH); for (const q of [-1.05, 1.05]) bx(P + 9 + q, z + 6, .3, .9, 0, .9, DK);
      bx(P + 14.5, z - 3.4, 2.4, 1.3, .3, 1.35, Y); for (const [u, v] of [[-7.5, 18.6], [-7.5, -18.6], [3, 8.6], [3, -8.6], [-21, 0], [19.6, 1.6]]) { bx(P + u, z + v, .42, .42, 0, .05, DK); M.prism(rect(P + u, z + v, 0, .3, .3), .05, .72, OR, 0, 0, OR, 0, rect(P + u, z + v, 0, .06, .06)); } }
    group.add(solid(M.out())); }
  let k0 = -1;
  return { group, state: s, step,
    hit(x, z, y) { if (s.ph === 'gone' || Math.abs(x - s.x) > 24 || Math.abs(z - s.z) > 24 || y < s.y - 1 || y > s.y + 11.5) return null; const c = Math.cos(s.a), q = Math.sin(s.a), u = (x - s.x) * c + (z - s.z) * q, v = -(x - s.x) * q + (z - s.z) * c; return Math.abs(v) < 2.4 && Math.abs(u) < 19 || Math.abs(v) < 17.5 && u < 4 && u > -7 && y < s.y + 5.5 ? { name: 'an airliner' } : null; },
    update(dt, t) { step(dt); const k = s.n % 3; if (k !== k0) { planes.forEach((p, i) => { p.g.visible = i === k; }); k0 = k; } const p = planes[k]; p.g.visible = s.ph !== 'gone'; p.g.position.set(s.x, s.y + .05, s.z); p.g.rotation.set(0, -s.a, s.pitch); p.land.visible = s.ph !== 'hold' && s.ph !== 'turn'; p.strobe.visible = t % 1.1 < .07; } };
}

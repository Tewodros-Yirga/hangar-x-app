// airtraffic.js — airliners that land, taxi to a free stand, unload, push back and leave, and club aircraft flying
// circuits (the way they go and who may use which runway: flights.js). Plus the crews' gear round the gates.
import { Mesh, S, hex, rect } from './mesh.js';
import { glowPoints } from './airfield.js';
import { createAtc } from './atc.js';
import { airlinerPath, clubPath, createTower, Mover } from './flights.js';
export function createAirTraffic(THREE, L, solid, field) {
  let clock = 0;
  const group = new THREE.Group(), tower = createTower(), stands = [1116, 1232].map(z => ({ z, P: airlinerPath(z) })), W3 = [1, 1, 1];
  const craft = (geo, land, nav, strobe, sz) => { const g = new THREE.Group(), m = solid(geo); m.layers.enable(3); m.frustumCulled = false; g.add(m); g.rotation.order = 'YZX'; g.visible = false; const Lg = glowPoints(THREE, L, land, land.map((_, i) => [1, .96, .86][i % 3]), 3.4 * sz, true), N = glowPoints(THREE, L, nav, [1, .06, .04, .05, 1, .2], 1.4 * sz, true), St = glowPoints(THREE, L, strobe, [...W3, ...W3, ...W3], 4.5 * sz, true); g.add(Lg, N, St); group.add(g); return { g, land: Lg, strobe: St }; };
  const liners = [2, 0, 3].map((k, i) => { const sc = i === 1 ? 1.15 : 1; return Object.assign(new Mover('a' + i, tower, 2.3), craft(field.makePlane(sc, k), [16.5 * sc, 2 * sc, 0, 1.5 * sc, 2.4 * sc, -2.6 * sc, 1.5 * sc, 2.4 * sc, 2.6 * sc], [-5.5 * sc, 4.3 * sc, -17.4 * sc, -5.5 * sc, 4.3 * sc, 17.4 * sc], [-6 * sc, 4.4 * sc, -17.6 * sc, -6 * sc, 4.4 * sc, 17.6 * sc, -19.5 * sc, 5.2 * sc, 0], sc), { big: 1, sc, due: i * 55 }); });
  // anti-collision red rotating beacons on airliner dorsal spine and belly
  liners.forEach(m => { const sc = m.sc || 1, bcn = glowPoints(THREE, L, [2.2 * sc, 5.55 * sc, 0, 1.0 * sc, 1.32 * sc, 0], [1, .08, .04, 1, .08, .04], 3.4 * sc, true); m.g.add(bcn); m.bcn = bcn; });
  const disc = new THREE.CircleGeometry(.95, 24).rotateY(Math.PI / 2).translate(2.66, 1.15, 0), dm = new THREE.MeshBasicMaterial({ color: 0x333333, transparent: true, opacity: .25, side: THREE.DoubleSide, depthWrite: false });
  const club = [1, 3].map((k, i) => { const m = Object.assign(new Mover('c' + i, tower, 1.9), craft(field.makeLight(k), [2.3, 1, 0], [0, 2.4, -5.5, 0, 2.4, 5.5], [0, 2.5, -5.5, 0, 2.5, 5.5, -4.8, 2.8, 0], .45), { path: clubPath([590, 614][i]) }); m.g.add(new THREE.Mesh(disc, dm)); return m; });
  // one is already at its stand when you arrive, one is on the way in
  const begin = () => { for (const m of [...liners, ...club]) { tower.drop(m.id); m.on = m.done = false; m.t = 0; } liners.forEach((m, i) => { m.due = i * 55; }); clock = 0; club.forEach((m, i) => { m.start(m.path); m.t = -60 - i * 60; });
    const [a, b] = stands, at = P => P.nd[P.nodes.findIndex(n => n.wait === 75)]; tower.ask('a0', ['stand' + a.z]); liners[0].start(a.P, at(a.P) - .4); if (tower.ask('a1', ['stand' + b.z, 'north', 'rwy2'])) liners[1].start(b.P, 2600); };
  // round each gate: belt loader at the hold, catering lift, power cart, cones, and stacked cargo
  { const M = new Mesh(), DK = hex(0x23262b), Y = hex(0xf1ab15), WH = hex(0xeeeeea), OR = hex(0xe8590c), bx = (x, z, w, d, y0, y1, c, top) => M.prism(rect(x, z, 0, w, d), y0, y1, c, 0, 0, c, 0, top);
    for (const z of [652, 768, 884, 1000]) { const P = 424;
      bx(P - 20, z - 6.2, 2.2, 6.4, .35, .95, Y); for (const e of [-2, 2]) for (const q of [-.9, .9]) bx(P - 20 + q, z - 6.2 + e, .28, .7, 0, .7, DK);
      { const a = [P - 20.5, .95, z - 9.2], b = [P - 19.5, .95, z - 9.2], c = [P - 19.5, 2.7, z - 2.2], d = [P - 20.5, 2.7, z - 2.2]; M.quad(a, b, c, d, DK); M.quad(d, c, b, a, DK); }
      for (let k = 0; k < 3; k++) { bx(P - 20.4 + k * 1.1, z - 11.4, .85, .6, 0, .55 + (k % 2) * .3, [hex(0x7a3b2e), hex(0x2d4a6e), hex(0x3c3f45)][k]); }
      bx(P + 9, z + 6.4, 2.5, 2.2, .5, 2.4, WH); bx(P + 9, z + 7.52, 2.1, .08, 1.35, 2.02, [.03, .045, .06]); for (const q of [-1.27, 1.27]) bx(P + 9 + q, z + 6.8, .08, .9, 1.35, 2.02, [.03, .045, .06]);
      bx(P + 9, z + 4.4, 2.2, 3.6, .5, .95, DK); bx(P + 9, z + 5, 2.6, 5.2, 2.1, 4.6, WH); for (const q of [-1.05, 1.05]) for (const e of [3.2, 6]) bx(P + 9 + q, z + e, .3, .9, 0, .9, DK);
      for (const q of [-.7, .7]) for (const e of [3.5, 5.0]) bx(P + 9 + q, z + e, .18, .18, .9, 2.15, DK);
      M.prism(rect(P + 9, z + 6.4, 0, .4, .4), 2.4, 2.75, hex(0xf59e0b), 11, 0, hex(0xf59e0b), 11); bx(P - 17, z - 6.2, 3.8, .12, .05, .18, DK);   // beacon on catering lift + GPU ground cable
      // yellow pushback tug & resting towbar parked clear of the wingtip inside each gate stand
      bx(P - 24, z + 21, 3.8, 2.1, .35, 1.35, Y); bx(P - 23.6, z + 21, 1.7, 1.9, 1.35, 2.0, [.03, .045, .06]); for (const wx of [-1.25, 1.25]) for (const wz of [-.95, .95]) bx(P - 24 + wx, z + 21 + wz, .85, .36, 0, .82, DK); M.prism(rect(P - 23.6, z + 21, 0, .35, .35), 2.0, 2.3, hex(0xf59e0b), 11, 0, hex(0xf59e0b), 11); bx(P - 20.5, z + 21, 3.4, .18, .18, .32, DK);
      for (const [u, v] of [[-7.5, 27.5], [-7.5, -27.5], [-21, 0]]) { bx(P + u, z + v, .42, .42, 0, .05, DK); M.prism(rect(P + u, z + v, 0, .3, .3), .05, .72, OR, 0, 0, OR, 0, rect(P + u, z + v, 0, .06, .06)); } }
    group.add(solid(M.out())); }
  const all = [...liners, ...club], atc = createAtc(THREE, L, tower); group.add(atc.greens); atc.reset = begin; begin();
  const show = (m, dt, t) => { m.g.visible = m.on; if (!m.on) return; m.g.position.set(m.x, m.y + .05, m.z); m.g.rotation.set(m.bank, -m.h, m.pitch); m.land.visible = m.v > 12 || m.y > 1; m.strobe.visible = (m.y > 1 || m.v > 16) && (t + m.id.charCodeAt(1) * .41) % 1.1 < .07; if (m.bcn) m.bcn.visible = (m.v > .5 || m.y > 1) && ((t * .9 + (m.id.charCodeAt(1) * .37)) % 1) < .16; };
  return { group, movers: all, tower, atc,
    hit(x, z, y) { for (const m of all) { const sc = m.sc || 1; if (!m.on || Math.abs(x - m.x) > 24 * sc || Math.abs(z - m.z) > 24 * sc || y < m.y - 1 || y > m.y + 11.5 * sc) continue; const c = Math.cos(m.h), q = Math.sin(m.h), u = (x - m.x) * c + (z - m.z) * q, v = -(x - m.x) * q + (z - m.z) * c; if (m.big ? Math.abs(v) < 2.4 * sc && Math.abs(u) < 19 * sc || Math.abs(v) < 17.5 * sc && u < 4 * sc && u > -7 * sc && y < m.y + 5.5 * sc : y < m.y + 3 && (Math.abs(v) < .9 && u > -5.2 && u < 2.8 || Math.abs(v) < 5.6 && Math.abs(u + .3) < 1)) return { name: m.big ? 'an airliner' : 'a club aircraft' }; } return null; },
    // you: the aircraft being flown (nobody takes the main runway while it is in use)
    update(dt, t, you) { clock += dt; if (you) tower.you(you.x, you.y, you.z, dt);
      for (const m of liners) { if (!m.on) { if (m.done) { m.done = false; m.due = clock + 20; } if (clock > m.due) for (const a of stands) { const k = ['stand' + a.z, 'north', 'rwy2']; if (tower.can(k) && tower.ask(m.id, k)) { m.start(a.P); break; } } } m.step(dt); show(m, dt, t); }
      for (const m of club) { if (!m.on) { m.done = false; m.start(m.path); m.t = -60; } m.step(dt); show(m, dt, t); } } };
}

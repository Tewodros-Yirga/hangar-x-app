// atc.js — ground and tower control for the aircraft you fly. You are one of the tower's customers, like the
// airliners and the club aircraft: the taxiway and the runway are yours only while the tower has given them to you.
import { glowPoints } from './airfield.js';
export const HANGAR = { x: 490, z: 1150 };
export const TAXI = [[HANGAR.x, 1150], [280, 1150], [240, 1210], [170, 1210], [170, 1180], [46, 1180], [0, 1180], [0, 1236]];
// the way back: runway, exit C, along the taxiway, and stop on the apron in front of the hangar door
export const HOME = [[0, 1180], [46, 1180], [170, 1180], [170, 1210], [240, 1210], [280, 1150], [415, 1150]];
const toRoute = (x, z) => { let m = 1e9; for (let i = 1; i < TAXI.length; i++) { const [a, b] = [TAXI[i - 1], TAXI[i]], dx = b[0] - a[0], dz = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); m = Math.min(m, Math.hypot(a[0] + dx * k - x, a[1] + dz * k - z)); } return m; };
const HOLD = 5;                                                     // TAXI[5] = the holding point
export function createAtc(THREE, L, tower) {
  const pts = []; for (let i = 0; i < TAXI.length - 1; i++) { const [a, b] = [TAXI[i], TAXI[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0; s < l; s += 9) pts.push(a[0] + (b[0] - a[0]) * s / l, .16, a[1] + (b[1] - a[1]) * s / l); }
  const greens = glowPoints(THREE, L, pts, Array.from({ length: pts.length }, (_, i) => [.12, 1, .4][i % 3] * 1.6), 1.6, true); greens.visible = false;
  const A = { on: false, st: 'off', text: '', from: '', n: 0, cleared: false, greens, start, stop, update, final, route: TAXI, homeRoute: HOME, hold: HOLD };
  let say = 0, call = 'HX172', t = 0, entered = false, rested = false;   // rested: switched off since it parked
  const msg = (from, s) => { if (A.text === s) return; A.from = from; A.text = s; A.n++; say = t; };
  function stop() { tower.drop('you'); A.on = false; A.st = 'off'; A.text = ''; A.cleared = false; A.show = false; entered = rested = false; say = -1e9; greens.visible = false; }
  function start(kind, inHangar, name) { stop(); A.reset?.(); A.big = !!name; call = name || ['HX', 'HX172', 'HX40', 'HX400'][kind] || 'HX172'; A.on = true; A.st = inHangar ? 'gate' : 'runway'; if (!inHangar) { tower.ask('you', ['rwy1'], null); A.cleared = true; entered = true; msg('Tower', `${call}, runway 36 left, cleared for take-off.`); } }
  // the page put you in the air, lined up: you already have your clearance
  function final() { if (!A.on) return; A.st = 'air'; A.cleared = true; entered = rested = false; msg('Tower', `${call}, runway 36 left, cleared to land.`); }
  // p: { x, y, z, v (m/s over the ground), vs, onGround, armed }
  function update(p, dt) {
    if (!A.on) return; t += Number.isFinite(dt) && dt > 0 ? dt : 0; const near = Math.hypot(p.x - TAXI[HOLD][0], p.z - TAXI[HOLD][1]);
    if (A.st === 'parked') { if (!p.armed) rested = true; else if (rested && p.onGround && p.v < 3 && toRoute(p.x, p.z) < 60) A.st = 'gate'; } else rested = false;   // armed again near the taxi route: a new departure
    if (A.st === 'gate') { if (tower.ask('you', ['taxi', 'exit'], null)) { A.st = 'taxi'; msg('Ground', `${call}, good day. Taxi to holding point C, runway 36 left. Follow the green lights.`); } else msg('Ground', `${call}, hold position. Traffic on the taxiway, I will call you.`); }
    else if (A.st === 'taxi') { if (near < 75 || Math.abs(p.x) < 40 && p.z > -160 && p.z < 1800) { if (tower.ask('you', ['rwy1'], null)) { A.cleared = true; entered = false; A.st = 'lineup'; msg('Tower', `${call}, runway 36 left, line up and take off when ready.`); } else msg('Tower', `${call}, hold short of runway 36 left. Traffic on the runway.`); } }
    else if (A.st === 'lineup') { if (Math.abs(p.x) < 28) { tower.free('you', ['taxi', 'exit']); entered = true; } else if (entered && p.onGround && Math.abs(p.x) > 60) { tower.free('you', ['rwy1']); A.cleared = false; entered = false; A.st = 'parked'; msg('Ground', p.x > 60 ? `${call}, runway vacated. Switch off, then arm again when ready to depart.` : `${call}, runway vacated to the west. Caution runway 36 right.`); } }
    else if (A.st === 'air') {
      const fin = Math.abs(p.x) < 170 && p.z > -3600 && p.z < 400 && p.y < 320 && p.vs < 1.5;
      if (fin && !A.cleared) { if (tower.ask('you', ['rwy1', 'exit'], null)) { A.cleared = true; msg('Tower', `${call}, runway 36 left, cleared to land.`); } else msg('Tower', `${call}, traffic on the runway. Go around.`); }
      else if (!fin && A.cleared && p.y > 30) { tower.free('you', ['rwy1', 'exit']); A.cleared = false; }
    } else if (A.st === 'down' && A.big) { A.st = 'runway'; msg('Tower', `${call}, welcome back. The runway stays yours: depart again when ready.`); }   // (a full-size aircraft doesn't fit the club hangar)
    else if (A.st === 'down') { if (tower.ask('you', ['taxi', 'exit'], null)) { A.st = 'home'; msg('Ground', `${call}, welcome back. Leave the runway at C and taxi to the hangar. Follow the green lights.`); } else msg('Tower', `${call}, welcome back. Leave the runway at C and hold short of the taxiway.`); }
    else if (A.st === 'home') { if (Math.abs(p.x) > 45) tower.free('you', ['rwy1']); if (p.x > 262) tower.free('you', ['exit']); if (p.x > 395) { tower.drop('you'); A.st = 'parked'; msg('Ground', `${call}, parked. Switch off, and arm again when ready to depart.`); } }
    if (!p.onGround && p.y > 14 && A.st !== 'air') { tower.drop('you'); A.st = 'air'; A.cleared = false; msg('Tower', `${call}, airborne. Stay clear of the airliners on the runway to your right. Call again on final.`); }
    if (A.st === 'air' && p.onGround && p.v < 14) { if (Math.abs(p.x) < 60) A.st = 'down'; else { tower.drop('you'); A.cleared = false; A.st = 'parked'; } }
    greens.visible = A.st === 'taxi' || A.st === 'lineup' || A.st === 'home';
    if (greens.visible) {
      const C = greens.geometry.attributes.color, n = C.count, dir = A.st === 'home' ? -1 : 1, ph = t * 7.5 * dir;
      for (let i = 0; i < n; i++) {
        const w = 0.42 + 1.35 * Math.pow(Math.max(0, Math.cos((i - ph) * 0.55)), 6);
        C.setXYZ(i, 0.12 * w, 1.0 * w, 0.4 * w);
      }
      C.needsUpdate = true;
    }
    A.show = t - say < 14 || A.st === 'gate' || A.st === 'taxi' && near < 90 || (A.st === 'taxi' || A.st === 'home') && p.v < 1;
  }
  return A;
}

// fly-fleet.js — brings the real aircraft of the library (aircraft-library-data.js) into the Sim: which one is which,
// its 3D model with folding wheels, turning propellers / fans / rotors and live instruments, and the aircraft picker.
// Kinds in fly.js: planes 10, 11, 12…, helicopters -10, -11, -12… (so "aircraft > 0" still means "a plane").
import * as AV from './avionics.js';
import * as THREE from 'three';
import { specOf } from './big-sim.js';
const DATA = typeof HX_AIRCRAFT === 'undefined' ? [] : HX_AIRCRAFT, KT = 1.94384, NOT = [];
export const isBig = k => Math.abs(k) >= 10;
export const recOf = k => DATA[Math.abs(k) - 10];
export const kindOf = id => { const i = DATA.findIndex(a => a.id === id && !NOT.includes(id)); return i < 0 ? null : DATA[i].group === 'heli' ? -(10 + i) : 10 + i; };
export const kindByName = n => { const a = DATA.filter(a => n.startsWith(a.name)).sort((p, q) => q.name.length - p.name.length)[0]; return a ? kindOf(a.id) : null; };
let FM = null, FC = null;
export async function ready() { if (!FM) [FM, FC] = await Promise.all([import('./fleet-models.js'), import('./fleet-cabin.js')]); }

// what the page needs to know about it (same fields as PLANE in fly.js)
const memo = new Map();
export function info(k) {
  if (memo.has(k)) return memo.get(k); const a = recOf(k), s = specOf(a), size = Math.max(s.len, s.span), kt = v => Math.round(v * KT), row = (n, v) => `${n.padEnd(5)}${String(kt(v)).padStart(4)} KT`;
  const o = { rec: a, spec: s, scale: { S: size / 1.05, P: 1 }, size, short: a.name.replace(/^(Boeing|Airbus|Cessna|Bombardier|Antonov|Lockheed( Martin)?|Embraer|Robinson|Bell|Sikorsky|Mil|Eurocopter|Pilatus|Piper|Beechcraft|Schleicher|Schempp-Hirth|North American|Supermarine|De Havilland( Canada)?)\s+/, ''), tag: 'HX-' + String(100 + Math.abs(k)), app: s.vApp, thrY: 0, vRef: s.vRef, horn: (s.alpha || 15) - 3, back: s.heli ? 1.7 : 1.62, up: 0.46, walk: 1.5, rot: `${kt(s.vr || 0)} kt`, card: s.heli ? [] : [row('VR', s.vr), row('VAPP', s.vApp), row('VS0', s.vs), row('VC', s.cruise), row('VNE', s.vMax)] };
  memo.set(k, o); return o;
}

export function build(k, propTex) {
  const a = recOf(k), I = info(k), S = I.scale.S, m = FM.buildAircraft(a), root = new THREE.Group(), v = new THREE.Vector3(), box = new THREE.Box3(), q = new THREE.Box3(); root.scale.setScalar(100 / S); root.add(m.g); m.g.updateMatrixWorld(true);
  const all = new THREE.Box3().setFromObject(m.g);
  // it turns around its main wheels on the ground and close to its balance point in the air: about 45 % from the nose
  let zc = I.spec.heli ? 0 : all.max.z - a.len * 0.47; m.g.position.z -= zc; root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), eyeOf = o => { o.updateWorldMatrix(true, false); return o.getWorldPosition(v).applyMatrix4(inv).clone().divideScalar(S); };
  let eye = m.seat ? eyeOf(m.seat.eye) : null; if (!eye) eye = new THREE.Vector3(0, a.id === 'flyer' ? 1.35 : a.height ? a.height * 0.62 : 1.6, a.id === 'sr71' ? a.len * 0.33 : a.id === 'si2' ? 6.2 : 1.2).divideScalar(S);
  // how far the pilot looks down at rest: far enough to read the whole panel, never so far that the horizon is lost
  let look = 0.12; if (m.seat) m.g.traverse(o => { if (o.name !== 'Instrument panel' || o.userData.live?.hud) return; box.setFromObject(o); const e = m.seat.eye.getWorldPosition(new THREE.Vector3()), a2 = Math.atan2(e.y - box.min.y, box.min.z - e.z) - 0.5; look = Math.max(look, Math.min(0.25, a2)); });
  // turning parts: propellers and rotors blur into a disc, fans just turn
  const turn = m.spin.map(([o, axis, sp], i) => {
    o.updateWorldMatrix(true, true); box.setFromObject(o); const c = o.getWorldPosition(v), far = k => Math.max(box.max[k] - c[k], c[k] - box.min[k]), r = Math.max(axis === 'x' ? 0 : far('x'), axis === 'y' ? far('z') : far('y')), prop = axis === 'z' && Math.abs(sp) > 1, rotor = axis === 'y', blades = [], fade = prop || rotor; let disc = null;
    if (fade) {
      o.traverse(b => { if (!b.isMesh) return; q.setFromObject(b).getSize(v); if (Math.max(v.x, v.y, v.z) > r * 0.6) { b.material = b.material.clone(); b.material.transparent = true; blades.push(b); } });
      disc = new THREE.Mesh(new THREE.CircleGeometry(r / o.getWorldScale(v).x, 56), new THREE.MeshBasicMaterial({ map: propTex, color: 0x262b33, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })); if (rotor) disc.rotation.x = -Math.PI / 2; disc.castShadow = false; disc.userData.disc = true; o.add(disc);
    }
    return { o, axis, dir: Math.sign(sp) || 1, prop, rotor, r, blades, disc, a: 0, i };
  });
  // wheels that fold
  let gearH = 0; if (m.gear.length) { box.makeEmpty(); for (const o of m.gear) box.expandByObject(o); gearH = (box.max.y - box.min.y) * 0.85; }
  const gear = m.gear.map(o => ({ o, y: o.position.y })); let gearAt = 1;
  const panels = []; m.g.traverse(o => { if (o.name === 'Instrument panel') { const d = FC.livePanel(o); if (d) { d.hud = !!o.userData.live.hud; panels.push(d); } } });
  // what the pilot moves: found by its name, with the way it stood when it was built
  const hands = []; m.g.traverse(o => { if (o.userData.move) hands.push({ o, k: o.userData.move, x: o.rotation.x, z: o.rotation.z, pz: o.position.z }); }); const plates = hands.filter(h => h.k === 'plate'); for (const h of plates) h.py = h.o.position.y; let plateAt = 0; const hs = { a: 0, e: 0, r: 0, t0: 0, t1: 0, c: 0, f: 0, sp: 0, tr: 0 };
  const spec = I.spec, heli = spec.heli, moving = [...m.spin.map(x => x[0]), ...m.gear, ...hands.map(h => h.o)]; let at = 0, cap = 0, was = null, trend = 0; const hudOn = panels.some(p => p.hud);
  m.g.traverse(o => { if (o.isMesh && o.material?.color) o.userData.partName ||= a.name; });
  m.g.traverse(o => { for (const q of [].concat(o.material || [])) for (const k of ['map', 'roughnessMap', 'metalnessMap', 'alphaMap', 'emissiveMap']) if (q[k] && q[k] !== propTex) q[k].userData.shared = false; });   // its pictures are its own: they go when it goes
  return { root, eye, look, moving, info: I, seat: m.seat, box: all, heli,
    animate(st, dt, inside, dead) {
      cap = 0.3 * Math.PI / Math.max(1 / 240, dt); const n = turn.filter(t => t.prop).length || 1; let pi = 0;
      for (const t of turn) {
        const side = t.prop && n > 1 ? pi++ % 2 : 0, f = heli ? st.rotor || 0 : Math.max(0, ((side && spec.n > 1 ? st.escR : st.esc3) - 1000) / 1000); void dead;
        const w = t.rotor || heli ? (heli ? 215 / spec.R : 40) * (t.axis === 'x' ? 5 : 1) * f : t.prop ? f * 260 : f * 70; t.a += Math.min(cap, w) * dt * t.dir; t.o.rotation[t.axis] = t.a;
        if (!t.disc) continue; const k = t.rotor ? Math.min(1, f * 1.1) : Math.max(0, Math.min(1, (f - 0.05) / 0.2)), bo = t.rotor ? 1 - 0.55 * k : Math.max(0, 1 - f / 0.28);
        for (const b of t.blades) { b.visible = bo > 0.02; b.material.opacity = bo; } t.disc.visible = k > 0.02; t.disc.material.opacity = k * (inside ? 0.1 : t.rotor ? 0.16 : 0.42);
      }
      if (plates.length && Math.abs((st.plates || 0) - plateAt) > 1e-3) { plateAt = st.plates || 0; for (const h of plates) { h.o.position.y = h.py + plateAt * 0.15; h.o.updateMatrixWorld?.(); } }   // airbrakes rise out of the wings
      if (inside && hands.length) {   // hands and levers follow the real controls, softly
        const n1 = x => Math.max(-1, Math.min(1, (x - 1500) / 500)), lev = x => Math.max(0, Math.min(1, (x - 1040) / 960)), k = 1 - Math.exp(-dt * 14), want = { a: n1(heli ? st.esc4 : st.esc1), e: n1(heli ? st.esc1 : st.esc2), r: n1(heli ? st.esc2 : st.esc4), t0: spec.glider ? st.plates || 0 : lev(st.esc3), t1: lev(st.escR), c: Math.max(0, Math.min(1, (st.esc3 - 1000) / 1000)), f: st.flap || 0, sp: st.onGround && st.tas > 12 && st.brake > 0.05 ? 1 : 0, tr: st.pitch };
        for (const q in hs) hs[q] += ((Number.isFinite(want[q]) ? want[q] : 0) - hs[q]) * k;
        for (const h of hands) switch (h.k) {
          case 'stick': case 'side': h.o.rotation.z = h.z + hs.a * 0.24; h.o.rotation.x = h.x - hs.e * 0.24; break;
          case 'yoke': h.o.rotation.z = h.z + hs.a * 1.2; h.o.position.z = h.pz - hs.e * 0.07; break;
          case 'column': h.o.rotation.x = h.x - hs.e * 0.13; break; case 'wheel': h.o.rotation.z = h.z + hs.a * 1.15; break;
          case 'pedL': h.o.position.z = h.pz - hs.r * 0.05; break; case 'pedR': h.o.position.z = h.pz + hs.r * 0.05; break;
          case 'thr0': h.o.rotation.x = h.x - 0.55 + hs.t0 * 1.05; break; case 'thr1': h.o.rotation.x = h.x - 0.55 + hs.t1 * 1.05; break;
          case 'lever': h.o.rotation.x = h.x - 0.5 + hs.t0; break; case 'push': h.o.position.z = h.pz - 0.075 * (1 - hs.t0); break;
          case 'collective': h.o.rotation.x = h.x - hs.c * 0.3; break; case 'flap': h.o.rotation.x = h.x + 0.5 - hs.f; break; case 'spoil': h.o.rotation.x = h.x + 0.5 - hs.sp; break; case 'trim': h.o.rotation.x = h.x + hs.tr * 0.35; break;
        }
      }
      const G = st.gear ?? 1; if (gear.length && Math.abs(G - gearAt) > 1e-4) { gearAt = G; for (const x of gear) { x.o.position.y = x.y + (1 - G) * gearH; x.o.visible = G > 0.04; } }
    },
    panel(st, now, mode, on, x = {}) {
      if (!panels.length || now - at < (hudOn ? 30 : 60)) return; at = now; const yaw = st.yaw, h = st.homeM > 30 ? Math.atan2((st.homeLon - st.lon) * Math.cos(st.lat * Math.PI / 180), st.homeLat - st.lat) * 180 / Math.PI - yaw : null, p = x => Math.max(0, (x - 1040) / 960);
      const val = { on, kt: (st.ias ?? st.tas) * KT, ft: st.baroH * 3.28084, hdg: yaw, roll: st.roll, pitch: st.pitch, vs: st.baroVs * 196.85, pow: (st.n1 || 0) / 100, fuel: st.fuel, vmax: spec.vMax * KT, home: h, homeKm: (st.homeM || 0) / 1000, mode, gear: st.gear, flap: st.flap, agl: Math.max(0, st.height - (x.ground ?? 0)) * 3.28084, gs: Math.hypot(st.vN, st.vE) * KT, trk: Math.hypot(st.vN, st.vE) > 3 ? Math.atan2(st.vE, st.vN) * 180 / Math.PI : null, gamma: st.tas > 5 ? Math.atan2(st.vUp, Math.hypot(st.vN, st.vE)) * 180 / Math.PI : 0, aoa: st.aoa || 0, slip: st.slip || 0, nz: st.nz ?? 1, mach: st.tas / (x.sound || 335), jet: spec.jet, heli, retract: spec.retract, armed: st.armed, brake: st.onGround ? st.brake || 0 : 0, auto: mode === 'AUTO', wind: Math.hypot(st.windN, st.windE), windFrom: Math.atan2(-st.windE, -st.windN) * 180 / Math.PI, lift: x.lift || 0, rw: x.aim?.hdg, terr: x.terr, close: x.close, traffic: x.traffic, aim: x.aim && { hdg: x.aim.hdg, dn: x.aim.n - st.north, de: x.aim.e - st.east }, ils: x.aim && !st.onGround ? AV.ils(x.aim, { n: st.north, e: st.east, up: st.height - x.aim.up }, yaw) : null, trend: 0, over: st.tas > spec.vMax * 1.03, sink: !heli && !st.onGround && st.height - (x.ground ?? 0) < 350 && st.vUp < -9 - (st.height - (x.ground ?? 0)) / 45, slow: !heli && !st.onGround && (st.ias ?? st.tas) < spec.vs * 1.12, eng: Array.from({ length: spec.n }, (_, i) => (heli ? st.rotor : p(i % 2 ? st.escR : st.esc3))) }; if (!heli) val.vs1 = spec.vs * KT; val.vs = st.baroVs * 196.85; if (was && now > was.t) { const a = (val.kt - was.kt) / (now - was.t) * 1e4; trend += (Math.max(-60, Math.min(60, a)) - trend) * 0.12; } was = { t: now, kt: val.kt }; val.trend = st.onGround && st.tas < 3 ? 0 : trend; for (const d of panels) d(val);
    },
  };
}

// ---- the picker: every aircraft with its picture; search, groups, the figures that matter for flying it
const GROUPS = [['', 'All'], ['own', 'Your builds'], ['jet', 'Airliners & big planes'], ['heli', 'Helicopters'], ['special', 'Fighters, gliders & famous'], ['light', 'Light planes'], ['utility', 'Workhorses'], ['home', 'Home-built']];
const COLS = 8, W = 240, H = 144;
// The four Hangar-X builds: in the Sim they fly with the real flight controller, transmitter and receiver programs.
const BUILDS = [[0, 'F450 Quad', 'Project-Q · 45 cm'], [1, 'Cessna 172', 'Project-C · foam-board RC plane'], [2, 'Diamond DA-40', 'Project-C · foam-board RC plane'], [3, 'Dash 8 Q400', 'Project-Q400 · two motors, 142 cm']];
export const nameOf = k => (isBig(k) ? recOf(k).name : BUILDS[k][1]);
const spot = i => `background-position:${(i % COLS) / (COLS - 1) * 100}% ${Math.floor(i / COLS) / (Math.ceil((DATA.length + 4) / COLS) - 1) * 100}%`;
// resolves to the chosen kind, or null
export function pick(now) {
  let choice = null;
  return UI.modal({ title: 'Choose aircraft', side: 'center', buttons: [{ label: 'Close' }], build(api) {
    api.body.closest('.modal').classList.add('ac-modal'); const b = api.body;
    b.innerHTML = `<div class="ac-top"><input type="search" id="acFind" placeholder="Search ${DATA.length + 4} aircraft" aria-label="Search aircraft"><div class="ac-groups" role="group" aria-label="Kind of aircraft">${GROUPS.map(([g, t]) => `<button type="button" data-g="${g}" class="${g ? '' : 'on'}">${t}</button>`).join('')}</div></div><div class="ac-scroll" id="acScroll"><section id="acOwn"><h4>Yours to build <small>they fly here with your real flight controller, transmitter and receiver programs</small></h4><div class="ac-grid own"></div></section><section id="acLib"><h4>Real aircraft <small>full size, real figures, the Sim's own flight model</small></h4><div class="ac-grid"></div></section><p class="hint" id="acNone" hidden>Nothing found. Try another word.</p></div>`;
    let grp = '', txt = ''; const own = b.querySelector('#acOwn'), lib = b.querySelector('#acLib');
    const card = (k, i, name, line) => `<button type="button" class="ac-card${k === now ? ' on' : ''}" data-kind="${k}"><i style="${spot(i)}"></i><b>${name}</b><small>${line}</small></button>`;
    const draw = () => {
      const hit = t => !txt || t.toLowerCase().includes(txt), mine = BUILDS.filter(x => (!grp || grp === 'own') && hit(`${x[1]} ${x[2]} drone`));
      const list = grp === 'own' ? [] : DATA.map((a, i) => [a, i]).filter(([a]) => (!grp || a.group === grp) && hit(`${a.name} ${a.id} ${a.eng?.type || ''} ${a.note || ''}`));
      own.lastElementChild.innerHTML = mine.map(([k, n, t]) => card(k, DATA.length + k, n, t)).join('');
      lib.lastElementChild.innerHTML = list.map(([a, i]) => { const I = info(kindOf(a.id)), s = I.spec; return card(kindOf(a.id), i, a.name.replace(/&/g, '&amp;').replace(/</g, '&lt;'), s.heli ? `rotor ${a.span.toFixed(1)} m · ${Math.round(s.vMax * 3.6)} km/h` : s.glider ? `span ${a.span.toFixed(1)} m · starts in the air` : `span ${a.span.toFixed(1)} m · rotate ${I.rot}`); }).join('');
      own.hidden = !mine.length; lib.hidden = !list.length; b.querySelector('#acNone').hidden = !!(mine.length || list.length);
    };
    b.onclick = e => { const c = e.target.closest('.ac-card'); if (c) { choice = +c.dataset.kind; api.close(choice); } };
    b.querySelector('#acFind').oninput = e => { txt = e.target.value.trim().toLowerCase(); draw(); };
    for (const g of b.querySelectorAll('[data-g]')) g.onclick = () => { grp = g.dataset.g; for (const o of b.querySelectorAll('[data-g]')) o.classList.toggle('on', o === g); draw(); b.querySelector('#acScroll').scrollTop = 0; };
    draw(); requestAnimationFrame(() => { if (isBig(now)) b.querySelector('.ac-card.on')?.scrollIntoView({ block: 'center' }); });
    if (matchMedia('(pointer: coarse)').matches) setTimeout(() => document.activeElement?.blur?.(), 20);        // no keyboard until asked for
  } }).then(() => choice);
}
export const SPRITE = { COLS, W, H, rows: Math.ceil((DATA.length + 4) / COLS) };

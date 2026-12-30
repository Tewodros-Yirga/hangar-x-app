// aircraft-3d.js — the first three live 3D views of the Aircraft Lab (project-engine.html):
//   1) a whole airplane that comes apart (Cessna 172 or DA-40, with full-size insides)
//   2) a four-cylinder boxer engine with correct crank, valve and firing timing
//   3) a piece of wing: spars, ribs, nose skin, tank, aileron, flap
// The outside of the airplanes is the same model as in Project-C and the Sim (quad-model.js).
import * as THREE from 'three';
import { nacaAirfoil } from './quad-model.js';
import { $, ALU, CR, CYC, CYL, D2R, DARK, FUEL, PLANES, ROD, STEEL, STROKES, V, YEL, boxer, cycle, insides, mat, mesh, press, rod, sections, slide, stage, still, toggle, whenNear, wire } from './lab3d.js';
import { buildQ400, buildJet } from './airliners-3d.js';

// ------------------------------------------------------- 1) Whole airplane ---
const INFO = {
  body: ['Fuselage', 'The shell that holds the cabin and carries the tail. On the Cessna it is riveted aluminum; on the DA-40 it is fiberglass and carbon fiber.', 'fuselage'],
  wing: ['Wing skin, flaps and ailerons', 'Shapes the airflow and stiffens the wing against twisting. Ailerons roll the airplane; flaps let it fly slower for landing.', 'wing'],
  bones: ['Spars and ribs', 'The front spar carries nearly all the bending. The rear spar holds the flaps and ailerons. The ribs keep the airfoil shape.', 'wing'],
  tank: ['Fuel tanks', 'Fuel sits in the wings, near the balance point, so the airplane stays in balance as it burns off.', 'fuel'],
  engine: ['Engine and mount', 'Four cylinders lying flat, cooled by air. A welded steel frame with rubber blocks holds it to the firewall.', 'engine'],
  prop: ['Propeller', 'A small spinning wing that pulls the airplane forward. At full power its tips move at more than 200 m/s.', 'engine'],
  fire: ['Firewall', 'A thin stainless steel wall between the engine and the people. Every hole through it is sealed.', 'fuselage'],
  cabin: ['Seats, panel and controls', 'Four seats with shoulder belts. Both front seats can fly the airplane.', 'safety'],
  lines: ['Control cables', 'They link stick and pedals to the tail and wings. No computer is needed. The Cessna uses steel cables; the DA-40 uses mostly push rods.', 'controls'],
  tail: ['Tail', 'The fin and tailplane keep the nose steady. The elevator pitches the nose up and down; the rudder turns it sideways.', 'tail'],
  gear: ['Landing gear', 'Spring legs soften the touchdown. The brakes are on the two main wheels.', 'gear'],
};
const INFO_Q400 = {
  body: ['Pressurized fuselage', 'Long aluminum tube keeping cabin air breathable at 25,000 ft (7.6 km). Holds 78 seats in a 2+2 row layout.', 'fuselage'],
  wing: ['High straight wing', 'Long straight wing gives strong climb at Addis Ababa (2,350 m) and short runways, while keeping cabin windows clear.', 'wing'],
  bones: ['Spars and ribs', 'Box spars run all the way through the top of the cabin, carrying both heavy engines and 29 tonnes of takeoff weight.', 'wing'],
  tank: ['Integral wing fuel tanks', 'Stores ~6,500 L of Jet-A inside the wings, feeding the two turboprop engines right beside them.', 'fuel'],
  engine: ['2 × PW150A turboprops', 'Each engine is a compact jet core turning a gearbox and a giant propeller — huge thrust per kg of fuel on regional hops!', 'engine'],
  prop: ['2 × 6-blade props', 'Slow-turning (850–1,020 rpm) wide curved blades stay quiet inside the cabin and pull hard on takeoff & climb.', 'engine'],
  fire: ['Nacelle firewalls', 'Titanium/stainless firewalls seal each hot engine zone inside the wing nacelles.', 'fuselage'],
  cabin: ['78-seat pressurized cabin', 'Sound-damped seats with active noise cancellation (ANVS), overhead bins, and a 2-pilot glass flight deck.', 'safety'],
  lines: ['Hydraulic & control runs', 'Triple-redundant hydraulics and dual mechanical cables run under the cabin floor out to the wings and tall T-tail.', 'controls'],
  tail: ['Tall T-tail', 'Holds the elevator high above the violent propeller wash — vital when one engine fails on takeoff.', 'tail'],
  gear: ['Long nacelle landing gear', 'Twin main wheels tuck straight up into the long engine nacelles; twin nose wheels steer on taxi.', 'gear'],
};
const INFO_JET = {
  body: ['Carbon composite fuselage', 'A350 / 787 use lightweight carbon-fiber barrels instead of aluminum: higher cabin humidity, bigger windows, zero rust!', 'fuselage'],
  wing: ['Swept supercritical wing', 'Swept backward (~32°) for Mach 0.85 cruise! Curved blended winglets cut wingtip drag and save ~4–5% fuel.', 'wing'],
  bones: ['Composite wing box', 'Carbon-fiber spars and ribs flex noticeably upward in flight — stronger and lighter than metal.', 'wing'],
  tank: ['Wing + center fuel tanks', 'Stores 126,000–160,000 L of Jet-A — enough to fly 15+ hours nonstop across oceans!', 'fuel'],
  engine: ['2 × High-bypass turbofans', 'Rolls-Royce Trent XWB / GEnx class: the massive front fan pushes ~85–90% of the air cold around the core (quiet & efficient!).', 'engine'],
  prop: ['14–22 titanium/carbon fan blades', 'Each spinning front fan swallows over 1 tonne of air every single second!', 'engine'],
  fire: ['Pylon fire barriers', 'Titanium fire walls & automated fire bottles protect the wing from each under-wing turbofan.', 'fuselage'],
  cabin: ['Twin-aisle pressurized cabin', '250–350 seats above, massive cargo containers below, air kept at ~6,000 ft comfort altitude at 41,000 ft!', 'safety'],
  lines: ['Fly-by-wire fiber & hydraulics', 'No heavy cables to the tail: flight computers read pilot side-sticks/yokes and command hydraulic/electric actuators.', 'controls'],
  tail: ['Swept tail & trimmable stabilizer', 'The entire horizontal stabilizer tilts to trim cruise drag efficiently; triple actuators drive rudder & elevator.', 'tail'],
  gear: ['Multi-wheel widebody bogies', 'Heavy 4-wheel main bogies spread 250–300 tonnes across the asphalt so the runway doesn\'t crack.', 'gear'],
};
function initPlane(host) {
  const S = stage(host, [62, 34, 78], [0, 15, 2], { min: 14, max: 320 });
  let kind = 'cessna', model = null, G = {}, ctrl = {}, eng = null, custom = null, apart = 0, goalApart = 0, xray = false, picked = null, thr = 0.35, th = 0;
  const inp = { roll: 0, pitch: 0, yaw: 0, flap: 0 };
  const info = $('ac3dPlaneInfo'), chips = $('p3dParts');
  const getInfo = () => kind === 'q400' ? INFO_Q400 : kind === 'jet' ? INFO_JET : INFO;

  function build(k) {
    if (model) { S.scene.remove(model); model.traverse(o => { if (o.isMesh) { o.geometry.dispose(); [].concat(o.material).forEach(m => { if (m.map?.isCanvasTexture && o.geometry.type === 'PlaneGeometry') m.map.dispose(); m.dispose(); }); } }); }
    kind = k; model = null; G = {}; ctrl = {}; picked = null; custom = null;
    if (k === 'q400' || k === 'jet') {
      custom = k === 'q400' ? buildQ400() : buildJet();
      model = custom.model; G = custom.G; ctrl = custom.ctrl; eng = custom.eng;
    } else {
      const P = PLANES[k], src = P.build(); model = new THREE.Group();
      // keep only the airplane; the RC electronics stay in Project-C
      for (const p of src.parts) { const n = /^Fuselage|^Exterior/.test(p.name) ? 'body' : /^Main wing/.test(p.name) ? 'wing' : /tail surfaces/i.test(p.name) ? 'tail' : /^Landing gear/.test(p.name) ? 'gear' : /^Propeller/.test(p.name) ? 'prop' : null; if (n) { (G[n] ||= new THREE.Group()).add(p.g); model.add(G[n]); } }
      for (const p of ['wing', 'tail', 'gear', 'prop', 'body']) G[p].traverse(o => { if (o.userData.ctrl) ctrl[o.userData.ctrl] = o; });
      // the flaps are fixed on the RC model: hang them on their hinge here
      const W = sections(P), [fs] = P.flap, fl = [];
      G.wing.traverse(o => { if (o.isMesh && o.material.color.getHex() === 0xe6e8ee) fl.push(o); });
      ctrl.flaps = fl.map(o => { const q = W.at(fs), h = new THREE.Group(); o.geometry.computeBoundingBox(); h.position.set(0, q.y, o.geometry.boundingBox.max.z - 0.2); o.parent.add(h); h.attach(o); return h; });
      eng = insides(P, model, G);
    }
    const seenM = new Map();                                    // own copy of every material, so parts can fade and glow alone
    for (const [n, g] of Object.entries(G)) g.traverse(o => {
      if (o.isSprite) o.visible = false;
      if (!o.isMesh) return; o.userData.piece = n;
      const key = n + o.material.uuid; if (!seenM.has(key)) { const m = o.material.clone(); m.userData.o = m.opacity; m.userData.t = m.transparent; m.userData.d = m.depthWrite; seenM.set(key, m); } o.material = seenM.get(key);
    });
    S.scene.add(model);
    const curInfo = getInfo();
    chips.innerHTML = Object.keys(curInfo).map(n => `<button type="button" class="eng-chip" data-piece="${n}" aria-pressed="false">${curInfo[n][0]}</button>`).join('');
    chips.querySelectorAll('button').forEach(b => { b.onclick = () => pick(picked === b.dataset.piece ? null : b.dataset.piece); });
    if (custom) S.look(goalApart > 0.5 ? custom.maxExplodeCam : custom.cam, custom.target);
    paint(); show();
  }
  const DIR = { prop: [0, 0, 30], engine: [0, 0, 17], fire: [0, 0, 7], tail: [0, 3, -17], cabin: [0, 0, 0], lines: [0, -7, 0] };
  function show() {
    const U = custom ? custom.up : PLANES[kind].up;
    const D = custom ? custom.dir : DIR;
    for (const n of Object.keys(INFO)) { const d = D[n] || [0, U[n] ?? 0, 0]; G[n].position.set(d[0] * apart, d[1] * apart, d[2] * apart); }
    // body: it lifts off the cabin, and the wing goes further out of its way
    G.body.position.y = U.body * apart * (kind === 'cessna' ? 1.05 : 1);
  }
  function paint() {
    model.traverse(o => {
      if (!o.isMesh) return; const n = o.userData.piece, m = o.material, skin = n === 'body' || n === 'wing' || (n === 'tail' && xray);
      const off = picked && n !== picked, op = off ? 0.09 : xray && skin ? 0.2 : m.userData.o;
      const tr = off || (xray && skin) || m.userData.t; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; }
      m.opacity = op; m.depthWrite = tr && op < 0.6 ? false : m.userData.d;
    });
    chips.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.piece === picked)));
  }
  function pick(n) {
    picked = n; paint(); S.controls.autoRotate = false; $('p3dOrbit').setAttribute('aria-pressed', 'false');
    if (!n) { info.textContent = custom ? custom.label : 'Tap a part to see what it does.'; return; }
    const [name, text, fam] = getInfo()[n];
    info.innerHTML = `<b>${name}</b> ${text} <button type="button" class="eng-link" data-open-family="${fam}">More about these parts</button>`;
  }
  // a tap (not a drag) picks a part
  const ray = new THREE.Raycaster(), el = S.renderer.domElement; let down = null;
  el.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  el.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const r = el.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), S.camera);
    const hit = ray.intersectObject(model, true).find(h => h.object.userData.piece && h.object.visible && !(xray && ['body', 'wing'].includes(h.object.userData.piece)));
    pick(hit && hit.object.userData.piece !== picked ? hit.object.userData.piece : null);
  });
  S.controls.addEventListener('start', () => { S.controls.autoRotate = false; $('p3dOrbit').setAttribute('aria-pressed', 'false'); });

  document.querySelectorAll('[data-p3d]').forEach(b => { b.onclick = () => { press('[data-p3d]', b); build(b.dataset.p3d); info.textContent = custom ? custom.label : 'Tap a part to see what it does.'; if (!custom) S.look(goalApart > 0.5 ? [88, 50, 112] : [62, 34, 78], [0, kind === 'cessna' ? 17 : 9, 0]); }; });
  slide('p3dExplode', v => { goalApart = v / 100; $('p3dExplodeV').textContent = `${v} %`; $('p3dApart').textContent = v > 50 ? 'Put it together' : 'Take it apart'; });
  slide('p3dThr', v => { thr = v / 100; $('p3dThrV').textContent = `${v} %`; });
  for (const k of ['Roll', 'Pitch', 'Yaw']) slide('p3d' + k, v => { inp[k.toLowerCase()] = v / 100; });
  slide('p3dFlap', v => { inp.flap = v; $('p3dFlapV').textContent = `${v}°`; });
  toggle($('p3dXray'), on => { xray = on; paint(); });
  S.controls.autoRotate = !still; $('p3dOrbit').setAttribute('aria-pressed', String(!still));
  $('p3dOrbit').onclick = () => { S.controls.autoRotate = !S.controls.autoRotate; $('p3dOrbit').setAttribute('aria-pressed', String(S.controls.autoRotate)); };
  $('p3dApart').onclick = () => { const i = $('p3dExplode'); i.value = +i.value > 50 ? 0 : 100; i.oninput(); if (custom) S.look(+i.value ? custom.maxExplodeCam : custom.cam, custom.target); else if (+i.value) S.look([88, 50, 112], [0, kind === 'cessna' ? 17 : 9, 0]); else S.look([62, 34, 78], [0, 15, 2]); };
  const VIEWS = { hero: [[62, 34, 78], [0, 15, 2]], engine: [[20, 21, 50], [0, 14.5, 27], 1], cabin: [[21, 28, 2], [0, 13, 12], 1], wing: [[42, 48, 34], [22, 15, 6], 1], tail: [[24, 26, -66], [0, 17, -34]], gear: [[27, 6, 36], [0, 7, 14]], top: [[0, 150, 1], [0, 15, 0]] };
  document.querySelectorAll('[data-p3dcam]').forEach(b => { b.onclick = () => {
    const [c, t, x] = VIEWS[b.dataset.p3dcam]; S.controls.autoRotate = false; $('p3dOrbit').setAttribute('aria-pressed', 'false');
    if (x && !xray) $('p3dXray').click(); S.look(c, t);
  }; });
  build(kind);
  const soft = { roll: 0, pitch: 0, yaw: 0, flap: 0 };
  S.run(dt => {
    const k = 1 - Math.exp(-dt * 9); for (const a in soft) soft[a] += (inp[a] - soft[a]) * k;
    if (Math.abs(goalApart - apart) > 0.0005) { apart += (goalApart - apart) * (still ? 1 : 1 - Math.exp(-dt * 6)); show(); }
    // trailing edges point to -z: a positive turn about x lifts them
    ctrl.ailR.rotation.x = soft.roll * 0.35; ctrl.ailL.rotation.x = -soft.roll * 0.35;
    ctrl.ele.rotation.x = soft.pitch * 0.42; ctrl.rud.rotation.y = soft.yaw * 0.42; ctrl.nose.rotation.y = -soft.yaw * 0.35;
    for (const f of ctrl.flaps) f.rotation.x = -soft.flap * D2R;
    th = (th + dt * thr * 16) % CYC;
    if (ctrl.props) ctrl.props.forEach(p => { p.rotation.z = th; }); else ctrl.prop.rotation.z = th;
    eng.update(th);
  });
  window.__lab = { plane: { S, get G() { return G; }, ctrl: () => ctrl, pick, soft } };
}

// --------------------------------------------------------------- 2) Engine ---
function initEngine(host) {
  const S = stage(host, [2.3, 5.0, 4.6], [0, -0.1, 0], { min: 2.6, max: 14 });
  const plane = new THREE.Plane(V(0, -1, 0), 0.03); S.renderer.localClippingEnabled = true;
  const E = boxer({ clip: [plane], gas: true }); S.scene.add(E.g);
  let play = !still, rpm = 2400, apart = 0, goal = 0, th = 0.4, shown = '';
  toggle($('e3dSolid'), on => { plane.constant = on ? 9 : 0.03; });
  $('e3dPlay').onclick = () => { play = !play; $('e3dPlay').textContent = play ? 'Pause' : 'Play'; }; $('e3dPlay').textContent = play ? 'Pause' : 'Play';
  $('e3dStep').onclick = () => { play = false; $('e3dPlay').textContent = 'Play'; th += Math.PI / 2; };
  slide('e3dRpm', v => { rpm = v; $('e3dRpmV').textContent = `${v.toLocaleString('en-US')} rpm`; });
  slide('e3dExplode', v => { goal = v / 100; });
  const out = $('e3dState');
  S.run(dt => {
    if (play) th = (th + dt * rpm / 60 / 60 * 2 * Math.PI) % CYC;        // 60 times slower than the real engine
    apart += (goal - apart) * (1 - Math.exp(-dt * 7)); E.update(th, apart);
    const s = CYL.map(c => STROKES[Math.floor(cycle(c, th) / Math.PI)]).join();
    if (s !== shown) { shown = s; out.innerHTML = s.split(',').map((x, i) => `<span class="${x === 'Power' ? 'on' : ''}"><b>${i + 1}</b>${x}</span>`).join(''); }
  });
  (window.__lab ||= {}).engine = { E, CYL, cycle, set: v => { play = false; th = v; } };
}

// ----------------------------------------------------------------- 3) Wing ---
function initWing(host) {
  const S = stage(host, [5.6, 4.2, 6.2], [0, 0, 0], { min: 3, max: 18 });
  const L = 6, C = 2.3, af = nacaAirfoil(0.14, 0.022, 0.4, 26), n = 26, up = af.slice(0, n + 1), lo = [[1, af[0][1]], ...af.slice(n + 1).reverse()];
  const on = (side, x) => { for (let i = 0; i < side.length - 1; i++) { const a = side[i], b = side[i + 1]; if (x <= a[0] && x >= b[0]) return b[1] + (a[1] - b[1]) * (x - b[0]) / ((a[0] - b[0]) || 1); } return 0; };
  const P2 = (x, y) => new THREE.Vector2((0.4 - x) * C, y * C), xs = (a, b, k = 12) => Array.from({ length: k + 1 }, (_, i) => a + (b - a) * i / k);
  // profiles are drawn as (z, y) and pulled along the wing (x)
  const pull = (sh, len, x0) => { const g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false, curveSegments: 14 }); g.rotateY(-Math.PI / 2); g.scale(-1, 1, 1); const i = g.index; if (!i) { const p = g.attributes.position.array, nn = g.attributes.normal.array; for (let t = 0; t < p.length; t += 9) for (let q = 0; q < 3; q++) { [p[t + 3 + q], p[t + 6 + q]] = [p[t + 6 + q], p[t + 3 + q]]; [nn[t + 3 + q], nn[t + 6 + q]] = [nn[t + 6 + q], nn[t + 3 + q]]; } } g.computeVertexNormals(); g.translate(x0, 0, 0); return g; };
  const solid = (a, b, k = 0.95) => { const X = xs(a, b); return new THREE.Shape([...X.map(x => P2(x, on(up, x) * k)), ...[...X].reverse().map(x => P2(x, on(lo, x) * k))]); };
  const sheet = pts => new THREE.Shape([...pts, ...[...pts].reverse().map(p => new THREE.Vector2(p.x, p.y - 0.018))]);
  const skin = mat(0xd5d9df, { m: 0.55, r: 0.36, x: { side: THREE.DoubleSide } }), rib = mat(ALU, { m: 0.5, r: 0.42, x: { side: THREE.DoubleSide } }), spar = mat(YEL, { m: 0.5, r: 0.34 }), st = mat(STEEL, { m: 0.75, r: 0.32 });
  const N = () => { const g = new THREE.Group(); S.scene.add(g); return g; };
  const top = N(), bot = N(), nose = N(), front = N(), rear = N(), ribs = N(), tank = N(), ail = N(), flap = N();
  mesh(top, pull(sheet(xs(0.27, 0.72).map(x => P2(x, on(up, x)))), L, -L / 2), skin); mesh(bot, pull(sheet(xs(0.27, 0.72).map(x => P2(x, on(lo, x)))), L, -L / 2), skin);
  const around = [...xs(0.27, 0, 14).map(x => P2(x, on(up, x))), ...xs(0, 0.27, 14).slice(1).map(x => P2(x, on(lo, x)))];
  mesh(nose, pull(new THREE.Shape([...around, ...[...around].reverse().map(p => new THREE.Vector2(p.x - 0.02, p.y * 0.93))]), L, -L / 2), skin);
  const h = on(up, 0.27) * 0.95 * C, hb = on(lo, 0.27) * 0.95 * C, z = (0.4 - 0.27) * C, bx = (g, w, hh, d, m, y, zz) => mesh(g, new THREE.BoxGeometry(w, hh, d), m, 0, y, zz);
  bx(front, L, h - hb - 0.03, 0.03, spar, (h + hb) / 2, z); bx(front, L, 0.045, 0.2, spar, h - 0.03, z); bx(front, L, 0.045, 0.2, spar, hb + 0.03, z);
  const h2 = on(up, 0.7) * 0.93 * C, b2 = on(lo, 0.7) * 0.93 * C, z2 = (0.4 - 0.7) * C; bx(rear, L, h2 - b2, 0.03, st, (h2 + b2) / 2, z2); bx(rear, L, 0.03, 0.12, st, h2 - 0.02, z2 + 0.05); bx(rear, L, 0.03, 0.12, st, b2 + 0.02, z2 + 0.05);
  for (let i = 0; i < 9; i++) {
    const sh = solid(0.03, 0.7, 0.94);
    for (const [x, r] of [[0.15, 0.055], [0.36, 0.085], [0.48, 0.08], [0.59, 0.062]]) { const p = P2(x, (on(up, x) + on(lo, x)) / 2), H = new THREE.Path(); H.absarc(p.x, p.y, r * 1.05, 0, 2 * Math.PI, true); sh.holes.push(H); }
    mesh(ribs, pull(sh, 0.035, -L / 2 + 0.05 + i * (L - 0.14) / 8), rib);
  }
  mesh(tank, pull(solid(0.31, 0.65, 0.8), 2.1, -L / 2 + 0.2), mat(FUEL, { r: 0.25, x: { transparent: true, opacity: 0.82 } }));
  const hz = (0.4 - 0.745) * C, hy = (on(up, 0.745) + on(lo, 0.745)) / 2 * C;
  for (const [g, x0, m] of [[flap, -L / 2 + 0.05, mat(YEL, { r: 0.4 })], [ail, 0.06, mat(0xeceef2, { r: 0.36 })]]) { const geo = pull(solid(0.75, 1, 0.98), 2.86, x0); geo.translate(0, -hy, -hz); mesh(g, geo, m); }
  rod(ail, V(1.5, -0.02, 0.02), V(1.5, 0.0, 0.5), 0.025, spar); 
  const tip = mesh(N(), new THREE.SphereGeometry(1, 28, 18), skin); tip.scale.set(0.3, 0.17, C * 0.36); const lamp = mesh(tip.parent, new THREE.SphereGeometry(0.05, 12, 10), new THREE.MeshBasicMaterial({ color: 0xff4040 }), 0.22, 0.02, 0.5);
  let e = 0, goal = 0.6, a = 0, f = 0, ta = 0, tf = 0;
  slide('w3dExplode', v => { goal = v / 100; $('w3dExplodeV').textContent = `${v} %`; }); slide('w3dAil', v => { ta = v; $('w3dAilV').textContent = v ? `${Math.abs(v)}° ${v > 0 ? 'up' : 'down'}` : '0°'; }); slide('w3dFlap', v => { tf = v; $('w3dFlapV').textContent = `${v}°`; });
  S.run(dt => {
    const k = 1 - Math.exp(-dt * 7); e += (goal - e) * k; a += (ta - a) * k; f += (tf - f) * k;
    top.position.y = e * 1.5; bot.position.y = -e * 1.2; nose.position.z = e * 1.15; front.position.z = e * 0.4; rear.position.z = -e * 0.35; tank.position.y = e * 0.72;
    tip.parent.position.x = L / 2 + e * 0.8; ail.position.set(0, hy, hz - e * 0.75); flap.position.set(0, hy, hz - e * 0.75); ail.rotation.x = a * D2R; flap.rotation.x = -f * D2R;
  });
}

whenNear('ac3dPlane', initPlane); whenNear('ac3dEngine', initEngine); whenNear('ac3dWing', initWing);

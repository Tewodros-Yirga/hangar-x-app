// aircraft-3d.js — the three live 3D views of the Aircraft Lab (project-engine.html):
//   1) a whole airplane that comes apart (Cessna 172 or DA-40, with full-size insides)
//   2) a four-cylinder boxer engine with correct crank, valve and firing timing
//   3) a piece of wing: spars, ribs, nose skin, tank, aileron, flap
// The outside of the airplanes is the same model as in Project-C and the Sim (quad-model.js).
// Units of view 1: 1 unit = 10 cm of the real airplane. Nose +z, up +y, LEFT wing +x.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { buildCessna, buildDa40, nacaAirfoil, loftRings, densifyStations, fuseRing, roundedRect } from './quad-model.js';

const $ = id => document.getElementById(id), D2R = Math.PI / 180;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.45, metalness: o.m ?? 0.2, ...(o.x || {}) });
const YEL = 0xf1ab15, ALU = 0xc4c9d1, STEEL = 0x7d8591, DARK = 0x23262c, FUEL = 0x3f86c9;   // avgas 100LL is dyed blue

function mesh(g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o;
}
function rod(g, a, b, r, m, r2 = r) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, a.distanceTo(b), 12), m);
  o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  g.add(o); return o;
}
const wire = (g, pts, r, m) => mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05), pts.length * 10, r, 6), m);

// ------------------------------------------------------------------ Stage ---
// One canvas. It draws only while it is on screen and no panel covers it.
function stage(host, cam, target, { min = 5, max = 60 } = {}) {
  const touch = matchMedia('(pointer: coarse)').matches;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1.6, 0.1, 900);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, touch ? 1.75 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  host.innerHTML = ''; host.appendChild(renderer.domElement);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false;
  controls.minDistance = min; controls.maxDistance = max; controls.autoRotateSpeed = 0.7;
  controls.enableZoom = false;                                // the wheel scrolls the page until the view is clicked
  renderer.domElement.style.touchAction = 'pan-y';            // phones: swipe up/down scrolls, sideways turns
  renderer.domElement.addEventListener('pointerdown', () => { controls.enableZoom = true; });
  renderer.domElement.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') controls.enableZoom = false; });
  scene.add(new THREE.HemisphereLight(0xffffff, 0x3a352c, 1.5));
  for (const [x, y, z, i, c] of [[30, 50, 40, 2.4, 0xffffff], [-40, 20, -30, 1.1, 0xffe2ad], [0, -30, 20, 0.5, 0xffffff]]) { const l = new THREE.DirectionalLight(c, i); l.position.set(x, y, z); scene.add(l); }

  let fit = 1, goal = null, seen = false;
  const size = () => {
    const w = host.clientWidth || 300, h = host.clientHeight || 300, f = Math.max(1, 1.75 / (w / h));   // narrow screen: step back
    camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h);
    if (!goal) camera.position.sub(controls.target).multiplyScalar(f / fit).add(controls.target);
    controls.maxDistance = max * f; fit = f;
  };
  camera.position.copy(V(...cam)); controls.target.copy(V(...target)); size();
  new ResizeObserver(size).observe(host);
  new IntersectionObserver(e => { seen = e[0].isIntersecting; }, { threshold: 0.02 }).observe(host);
  const look = (c, t, now) => {
    const T = V(...t), C = V(...c).sub(T).multiplyScalar(fit).add(T);
    if (now || still) { camera.position.copy(C); controls.target.copy(T); goal = null; } else goal = { C, T };
  };
  controls.addEventListener('start', () => { goal = null; });
  let last = performance.now();
  const run = step => {
    const tick = now => {
      requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!seen || document.hidden || document.body.classList.contains('modal-open')) return;
      if (goal) {
        const k = 1 - Math.exp(-dt * 5); camera.position.lerp(goal.C, k); controls.target.lerp(goal.T, k);
        if (camera.position.distanceTo(goal.C) < 0.05) goal = null;
      }
      step(dt); controls.update(); renderer.render(scene, camera);
    };
    requestAnimationFrame(tick);
  };
  return { scene, camera, renderer, controls, look, run };
}
// Runs `init` the first time the view comes near the screen (three canvases at once is a lot for a phone).
function whenNear(id, init) {
  const host = $(id); if (!host) return;
  const io = new IntersectionObserver(e => {
    if (!e[0].isIntersecting) return;
    io.disconnect();
    try { init(host); } catch (err) { console.error(err); host.innerHTML = '<p class="hint eng-3d-fail">This device could not start the 3D view. Everything else on the page still works.</p>'; }
  }, { rootMargin: '500px' });
  io.observe(host);
}
const press = (sel, on) => document.querySelectorAll(sel).forEach(x => x.setAttribute('aria-pressed', String(x === on)));
const toggle = (b, fn, on = false) => { b.onclick = () => { on = !on; b.setAttribute('aria-pressed', String(on)); fn(on); }; };
const slide = (id, fn) => { const i = $(id); i.oninput = () => fn(+i.value); fn(+i.value); };

// ----------------------------------------------------------- Boxer engine ---
// Lycoming numbering seen from the pilot's seat: 1 front right, 2 front left, 3 rear right, 4 rear left.
// Firing order 1-3-2-4, one power stroke every half turn. theta = crank angle; 4 pi = one full cycle.
const CR = 0.28, ROD = 0.82, CYC = 4 * Math.PI;
const CYL = [{ n: 1, s: -1, z: 0.72, p: Math.PI, fire: 0 }, { n: 2, s: 1, z: 0.52, p: 0, fire: 2 * Math.PI },
             { n: 3, s: -1, z: -0.52, p: 0, fire: Math.PI }, { n: 4, s: 1, z: -0.72, p: Math.PI, fire: 3 * Math.PI }];
const STROKES = ['Power', 'Exhaust', 'Intake', 'Compression'];
const cycle = (c, th) => (((th - c.fire) % CYC) + CYC) % CYC;
function boxer({ clip = null, gas = false } = {}) {
  const g = new THREE.Group(), cx = clip ? { clippingPlanes: clip, side: THREE.DoubleSide } : {};
  const mCase = mat(0x8d949e, { m: 0.6, r: 0.42, x: cx }), mHead = mat(ALU, { m: 0.7, r: 0.34, x: cx }), mFin = mat(0xa9afb8, { m: 0.65, r: 0.4, x: cx });
  const mSt = mat(0x9aa2ad, { m: 0.9, r: 0.22 }), mRod = mat(YEL, { m: 0.55, r: 0.32 }), mPis = mat(0xe4e7ec, { m: 0.75, r: 0.25 }), mBlk = mat(DARK, { r: 0.6 });
  // crankcase, oil sump, rear accessory case, two magnetos, starter ring
  const cs = new THREE.ExtrudeGeometry(roundedRect(1.2, 1.04, 0.24), { depth: 2.3, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 6 }); cs.translate(0, 0, -1.15);
  mesh(g, cs, mCase); mesh(g, new THREE.BoxGeometry(1.0, 0.4, 1.9), mat(0x50565f, { m: 0.5 }), 0, -0.74, -0.05);
  mesh(g, new THREE.BoxGeometry(1.05, 0.95, 0.3), mCase, 0, 0.02, -1.34);
  for (const s of [-1, 1]) { mesh(g, new THREE.CylinderGeometry(0.19, 0.19, 0.44, 18), mBlk, s * 0.3, 0.12, -1.7, Math.PI / 2); mesh(g, new THREE.CylinderGeometry(0.15, 0.15, 0.1, 16), mRod, s * 0.3, 0.12, -1.96, Math.PI / 2); }
  // crank: main journals, webs, pins, propeller flange
  const crank = new THREE.Group(); g.add(crank);
  mesh(crank, new THREE.CylinderGeometry(0.11, 0.11, 0.5, 18), mSt, 0, 0, 1.18, Math.PI / 2); mesh(crank, new THREE.CylinderGeometry(0.11, 0.11, 0.64, 18), mSt, 0, 0, 0, Math.PI / 2); mesh(crank, new THREE.CylinderGeometry(0.11, 0.11, 0.55, 18), mSt, 0, 0, -1.12, Math.PI / 2);
  mesh(crank, new THREE.CylinderGeometry(0.34, 0.34, 0.09, 28), mRod, 0, 0, 1.46, Math.PI / 2);
  for (const c of CYL) {
    const px = Math.cos(c.p) * CR;                              // at theta = 0 the pins lie flat, left or right
    mesh(crank, new THREE.CylinderGeometry(0.085, 0.085, 0.22, 16), mSt, px, 0, c.z, Math.PI / 2);
  }
  for (const [z, a, b] of [[0.86, 1, 0], [0.62, 1, 1], [0.38, 0, 1], [-0.38, 0, 1], [-0.62, 1, 1], [-0.86, 1, 0]]) {
    const c = CYL.reduce((m, q) => Math.abs(q.z - z) < Math.abs(m.z - z) ? q : m), px = Math.cos(c.p) * CR;
    if (a && b) mesh(crank, new THREE.BoxGeometry(CR * 2 + 0.24, 0.22, 0.05), mSt, 0, 0, z);
    else mesh(crank, new THREE.BoxGeometry(CR + 0.26, 0.24, 0.07), mSt, px / 2, 0, z);
  }
  // gears at the back: the camshaft (above the crank) turns at half speed
  const gear = (r, n, m) => { const s = new THREE.Shape(); for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * 2 * Math.PI, q = i % 4 < 2 ? r + 0.03 : r - 0.03; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } return new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: false }), m); };
  const cg = gear(0.2, 12, mRod); cg.position.z = -1.12; crank.add(cg);
  const cam = new THREE.Group(); cam.position.y = 0.6; g.add(cam);
  mesh(cam, new THREE.CylinderGeometry(0.06, 0.06, 2.2, 12), mSt, 0, 0, 0, Math.PI / 2); const cg2 = gear(0.4, 24, mSt); cg2.position.z = -1.12; cam.add(cg2);
  const lobe = new THREE.SphereGeometry(0.1, 14, 10); lobe.scale(1, 1.5, 0.5);
  for (const z of [0.86, 0.38, -0.38, -0.86]) mesh(cam, lobe, mRod, 0, 0.04, z, 0, 0, z * 3);

  const cyls = CYL.map(c => {
    const cy = new THREE.Group(); cy.position.z = c.z; g.add(cy);
    const jug = new THREE.Group(); cy.add(jug); const X = x => c.s * x;
    mesh(jug, new THREE.CylinderGeometry(0.37, 0.37, 0.8, 30, 1, true), mCase, X(1.0), 0, 0, 0, 0, Math.PI / 2);
    for (let i = 0; i < 9; i++) mesh(jug, new THREE.CylinderGeometry(0.47, 0.47, 0.022, 30), mFin, X(0.72 + i * 0.075), 0, 0, 0, 0, Math.PI / 2);
    mesh(jug, new THREE.BoxGeometry(0.3, 0.92, 0.92), mHead, X(1.58), 0, 0);
    for (let i = 0; i < 4; i++) mesh(jug, new THREE.BoxGeometry(0.022, 1.04, 1.02), mFin, X(1.47 + i * 0.075), 0, 0);
    mesh(jug, new THREE.BoxGeometry(0.16, 0.5, 0.8), mat(DARK, { r: 0.5, x: cx }), X(1.81), 0.12, 0);         // rocker cover
    for (const y of [0.32, -0.32]) rod(jug, V(X(1.45), y, 0.3), V(X(1.66), y * 1.9, 0.42), 0.035, mBlk);         // two plugs per cylinder
    for (const z of [-0.12, 0.12]) rod(jug, V(X(0.62), 0.52, z), V(X(1.74), 0.42, z), 0.028, mSt);               // pushrod tubes
    rod(jug, V(X(1.6), -0.42, 0.18), V(X(1.5), -0.86, 0.18), 0.075, mat(0x9a7f68, { m: 0.7, r: 0.4 }));          // exhaust
    rod(jug, V(X(1.6), -0.42, -0.2), V(X(0.42), -0.84, -0.12), 0.065, mat(0xb8bec8, { m: 0.6 }));                // intake pipe
    const valve = z => { const v = new THREE.Group(); jug.add(v); v.position.set(X(1.42), 0.0, z); mesh(v, new THREE.CylinderGeometry(0.12, 0.12, 0.03, 18), mSt, 0, 0, 0, 0, 0, Math.PI / 2); mesh(v, new THREE.CylinderGeometry(0.025, 0.025, 0.36, 8), mSt, X(0.19), 0, 0, 0, 0, Math.PI / 2); return v; };
    const vi = valve(-0.17), ve = valve(0.17);
    const gm = gas ? new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false }) : null;
    const gx = gas ? mesh(cy, new THREE.CylinderGeometry(0.33, 0.33, 1, 26), gm, 0, 0, 0, 0, 0, Math.PI / 2) : null;
    const pis = new THREE.Group(); cy.add(pis);
    mesh(pis, new THREE.CylinderGeometry(0.335, 0.335, 0.3, 28), mPis, X(0.05), 0, 0, 0, 0, Math.PI / 2);
    for (const x of [0.1, 0.155]) mesh(pis, new THREE.CylinderGeometry(0.342, 0.342, 0.022, 28), mBlk, X(x), 0, 0, 0, 0, Math.PI / 2);
    mesh(pis, new THREE.CylinderGeometry(0.06, 0.06, 0.5, 12), mSt, 0, 0, 0, Math.PI / 2);
    const rd = new THREE.Group(); cy.add(rd);                   // from the crank pin (0) to the piston pin (x = ROD)
    mesh(rd, new THREE.BoxGeometry(ROD - 0.2, 0.1, 0.08), mRod, ROD / 2, 0, 0); mesh(rd, new THREE.TorusGeometry(0.115, 0.036, 10, 22), mRod); mesh(rd, new THREE.TorusGeometry(0.075, 0.03, 10, 18), mRod, ROD, 0, 0);
    return { c, jug, pis, rd, vi, ve, gx, gm };
  });
  const GAS = [new THREE.Color(0xff8a1f), new THREE.Color(0x8b8f96), new THREE.Color(0x9fc4e6), new THREE.Color(0xf1ab15)];
  const lift = (a, from) => { const t = (a - from) / Math.PI; return t > 0 && t < 1 ? Math.sin(t * Math.PI) * 0.1 : 0; };
  const update = (th, apart = 0) => {
    crank.rotation.z = th; cam.rotation.z = -th / 2;
    for (const k of cyls) {
      const a = th + k.c.p, px = Math.cos(a) * CR, py = Math.sin(a) * CR, wx = px + k.c.s * Math.sqrt(ROD * ROD - py * py);
      k.pis.position.x = wx; k.rd.position.set(px, py, 0); k.rd.rotation.z = Math.atan2(-py, wx - px);
      k.jug.position.x = k.c.s * apart * 1.5;
      const q = cycle(k.c, th), n = Math.floor(q / Math.PI);
      k.ve.position.x = k.c.s * (1.42 - lift(q, Math.PI)); k.vi.position.x = k.c.s * (1.42 - lift(q, 2 * Math.PI));
      if (k.gx) {
        const crown = Math.abs(wx) + 0.2, L = Math.max(0.02, 1.4 - crown); k.gx.visible = apart < 0.03;
        k.gx.scale.y = L; k.gx.position.x = k.c.s * (crown + L / 2);
        k.gm.color.copy(GAS[n]); k.gm.opacity = n === 0 ? 0.85 - 0.5 * (q / Math.PI) : n === 3 ? 0.3 + 0.35 * (q / Math.PI - 3) : 0.3;
      }
    }
  };
  update(0.6);
  return { g, update, cyls };
}

// ---------------------------------------------------------- Wing sections ---
// Stations [distance out, y, leading edge z, chord]: the same planforms as in quad-model.js.
const PLANES = {
  cessna: {
    build: buildCessna, af: nacaAirfoil(0.12, 0.022, 0.4, 18), wy: 20.1, dih: 1.8, st: [[0, 15.2, 17.5], [25.5, 15.2, 17.5], [51.5, 14.6, 12.2]],
    fire: [23.4, 14.4, 5.15, 3.5, 5.95, 2.7, 2.8], floor: 9.2, seats: [[2.4, 13], [-2.4, 13], [2.3, 4], [-2.3, 4]], tank: [5.5, 23], ribs: 13,
    flap: [15.75, 1.9], tailY: 16.0, prop: 36.25, up: { wing: 26, bones: 17, tank: 21, gear: -11, body: 9 }, sticks: false,
  },
  da40: {
    build: buildDa40, af: nacaAirfoil(0.13, 0.024, 0.42, 18), wy: 10.4, dih: 5, st: [[0, 14.2, 16.4], [14, 14.3, 14.8], [35, 13.6, 11.4], [51.5, 12.8, 8.4]],
    fire: [24.6, 14.3, 5.3, 3.45, 5.35, 2.2, 2.2], floor: 9.9, seats: [[2.5, 13], [-2.5, 13], [2.2, 4.5], [-2.2, 4.5]], tank: [9, 27], ribs: 13,
    flap: [15.5, 2.6], tailY: 23.6, prop: 37.45, up: { wing: -25, bones: -13, tank: -18, gear: -30, body: 13 }, sticks: true,
  },
};
function sections(P) {
  const at = s => {
    const S = P.st; let i = 0; while (i < S.length - 2 && s > S[i + 1][0]) i++;
    const t = (s - S[i][0]) / (S[i + 1][0] - S[i][0]);
    return { y: P.wy + s * Math.tan(P.dih * D2R), z: S[i][1] + (S[i + 1][1] - S[i][1]) * t, c: S[i][2] + (S[i + 1][2] - S[i][2]) * t };
  };
  const n = 18, upper = P.af.slice(0, n + 1), lower = [[1, P.af[0][1]], ...P.af.slice(n + 1).reverse()];   // both from the back to the nose
  const yOn = (side, x) => { for (let i = 0; i < side.length - 1; i++) { const [a, b] = [side[i], side[i + 1]]; if (x <= a[0] && x >= b[0]) return b[1] + (a[1] - b[1]) * (x - b[0]) / ((a[0] - b[0]) || 1); } return 0; };
  // a closed box inside the wing between two chord positions, along the given stations
  const box = (sts, sx, xa, xb, k = 0.93) => {
    const xs = Array.from({ length: 7 }, (_, i) => xb + (xa - xb) * i / 6), mid = x => (yOn(upper, x) + yOn(lower, x)) / 2;
    const loop = [...xs.map(x => [x, mid(x) + (yOn(upper, x) - mid(x)) * k]), ...[...xs].reverse().map(x => [x, mid(x) + (yOn(lower, x) - mid(x)) * k])];
    return loftRings(sts.map(s => { const q = at(s); return loop.map(([x, y]) => [sx * s, q.y + y * q.c, q.z - x * q.c]); }), { flip: sx > 0 });
  };
  return { at, box };
}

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
function initPlane(host) {
  const S = stage(host, [62, 34, 78], [0, 15, 2], { min: 14, max: 260 });
  let kind = 'cessna', model = null, G = {}, ctrl = {}, eng = null, apart = 0, goalApart = 0, xray = false, picked = null, thr = 0.35, th = 0;
  const inp = { roll: 0, pitch: 0, yaw: 0, flap: 0 };
  const info = $('ac3dPlaneInfo'), chips = $('p3dParts');

  function insides(P) {
    const W = sections(P), spar = mat(YEL, { m: 0.5, r: 0.36 }), rib = mat(ALU, { m: 0.5, r: 0.4 }), blk = mat(DARK, { r: 0.75 }), st = mat(STEEL, { m: 0.8, r: 0.3 });
    const N = n => { const g = new THREE.Group(); model.add(g); G[n] = g; return g; };
    const bones = N('bones'), tank = N('tank'), end = P.st.at(-1)[0] - 0.4, line = [0, ...P.st.slice(1, -1).map(s => s[0]), end];
    for (const sx of [-1, 1]) {
      mesh(bones, W.box(line, sx, 0.235, 0.275, 0.97), spar); mesh(bones, W.box(line, sx, 0.665, 0.69, 0.96), st);
      for (let i = 0; i < P.ribs; i++) { const s = 2.5 + (end - 2.5) * i / (P.ribs - 1); mesh(bones, W.box([s, s + 0.14], sx, 0.02, 0.72, 0.96), rib); }
      mesh(tank, W.box([P.tank[0], ...line.filter(s => s > P.tank[0] && s < P.tank[1]), P.tank[1]], sx, 0.3, 0.64, 0.84), mat(FUEL, { r: 0.25, x: { transparent: true, opacity: 0.8 } }));
    }
    const fire = N('fire'), sh = new THREE.Shape(fuseRing(P.fire.map((v, i) => i > 1 && i < 5 ? v * 0.97 : v), 40).map(([x, y]) => new THREE.Vector2(x, y)));
    mesh(fire, new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false }), mat(0xdfe3e8, { m: 0.35, r: 0.3 }), 0, 0, P.fire[0]);
    // engine on its steel mount, battery on the firewall
    const e = N('engine'); eng = boxer(); eng.g.scale.setScalar(2.15); eng.g.position.set(0, 14.7, P.fire[0] + 6.6); e.add(eng.g);
    for (const sx of [-1, 1]) for (const y of [16.3, 12.2]) { const f = V(sx * 3.4, y, P.fire[0] + 0.1); rod(e, f, V(sx * 1.3, 15.6, P.fire[0] + 3.4), 0.16, spar); rod(e, f, V(sx * 1.3, 13.2, P.fire[0] + 3.4), 0.16, spar); }
    mesh(e, new THREE.BoxGeometry(1.9, 1.7, 1.2), blk, 3.1, 11.2, P.fire[0] + 0.9);
    // cabin
    const c = N('cabin'), F = P.floor, cloth = mat(0x4a4e57, { r: 0.9 }), trim = mat(YEL, { r: 0.6 });
    mesh(c, new THREE.BoxGeometry(8.6, 0.2, 23), blk, 0, F, 10.5);
    const cu = new THREE.ExtrudeGeometry(roundedRect(4.0, 4.4, 0.7), { depth: 0.8, bevelEnabled: true, bevelSize: 0.15, bevelThickness: 0.15, bevelSegments: 2 }), bk = new THREE.ExtrudeGeometry(roundedRect(4.0, 5.6, 1.0), { depth: 0.7, bevelEnabled: true, bevelSize: 0.15, bevelThickness: 0.15, bevelSegments: 2 });
    for (const [x, z] of P.seats) {
      mesh(c, cu, cloth, x, F + 1.6, z, -Math.PI / 2); mesh(c, bk, cloth, x, F + 4.9, z - 2.5, -0.2); mesh(c, new THREE.BoxGeometry(1.9, 1.1, 0.6), cloth, x, F + 8.0, z - 3.1, -0.2);
      mesh(c, new THREE.BoxGeometry(0.34, 5.2, 0.08), trim, x + (x > 0 ? 1.0 : -1.0), F + 5.0, z - 1.55, -0.2, 0, x > 0 ? 0.22 : -0.22); mesh(c, new THREE.BoxGeometry(3.0, 1.3, 2.6), blk, x, F + 0.75, z);
    }
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 360; const q = cv.getContext('2d');
    q.fillStyle = '#1b1d21'; q.fillRect(0, 0, 1024, 360);
    for (const x of [90, 400]) { q.fillStyle = '#4f9bd8'; q.fillRect(x, 50, 280, 105); q.fillStyle = '#7a5630'; q.fillRect(x, 155, 280, 105); q.strokeStyle = '#fff'; q.lineWidth = 5; q.beginPath(); q.moveTo(x + 60, 155); q.lineTo(x + 220, 155); q.stroke(); }
    q.strokeStyle = '#d5d9e0'; q.lineWidth = 6; for (let i = 0; i < 4; i++) { q.beginPath(); q.arc(760 + (i % 2) * 130, 105 + (i >> 1) * 130, 48, 0, 7); q.stroke(); q.beginPath(); q.moveTo(760 + (i % 2) * 130, 105 + (i >> 1) * 130); q.lineTo(790 + (i % 2) * 130, 80 + (i >> 1) * 130); q.stroke(); }
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
    mesh(c, new THREE.BoxGeometry(8.4, 3.1, 0.7), blk, 0, F + 6.0, 20.4); mesh(c, new THREE.PlaneGeometry(8.1, 2.85), new THREE.MeshBasicMaterial({ map: tx }), 0, F + 6.0, 20.02, 0, Math.PI);
    for (const x of [2.4, -2.4]) {
      if (P.sticks) { rod(c, V(x, F + 0.9, 16), V(x, F + 4.2, 15.2), 0.16, st); mesh(c, new THREE.CapsuleGeometry(0.28, 0.8, 4, 10), blk, x, F + 4.4, 15.15); }
      else { rod(c, V(x, F + 5.4, 20), V(x, F + 5.4, 17.6), 0.18, st); mesh(c, new THREE.TorusGeometry(1.1, 0.16, 8, 26, Math.PI * 1.25), blk, x, F + 5.4, 17.6, 0, 0, Math.PI * 0.875); mesh(c, new THREE.BoxGeometry(2.1, 0.3, 0.2), blk, x, F + 5.4, 17.6); }
      for (const d of [-0.7, 0.7]) mesh(c, new THREE.BoxGeometry(0.8, 1.2, 0.15), st, x + d, F + 1.3, 21.4, 0.4);
    }
    // from the controls to the tail and out to the ailerons
    const l = N('lines'), cw = mat(P.sticks ? ALU : YEL, { m: 0.7, r: 0.3 }), r = P.sticks ? 0.16 : 0.09, tz = -37;
    for (const x of [0.5, -0.5]) { wire(l, [V(x * 3, F + 0.6, 17), V(x * 3, F + 0.5, 2), V(x * 1.6, 14.6, -14), V(x, 15.8, tz + 3), V(x * 0.6, P.sticks ? P.tailY - 0.6 : 16, tz)], r, cw); wire(l, [V(x * 5, F + 0.7, 20), V(x * 5, F + 0.6, 2), V(x * 2.4, 14.9, -14), V(x, 16.4, tz)], r, cw); }
    for (const sx of [-1, 1]) { const a = W.at(6), b = W.at(38); wire(l, [V(sx * 2, F + 0.5, 15), V(sx * 4.3, F + 1.2, a.z - a.c * 0.6), V(sx * 6, a.y + 0.3, a.z - a.c * 0.6), V(sx * 38, b.y + 0.2, b.z - b.c * 0.6)], r, cw); }
  }

  function build(k) {
    if (model) { S.scene.remove(model); model.traverse(o => { if (o.isMesh) { o.geometry.dispose(); [].concat(o.material).forEach(m => { if (m.map?.isCanvasTexture && o.geometry.type === 'PlaneGeometry') m.map.dispose(); m.dispose(); }); } }); }
    kind = k; const P = PLANES[k], src = P.build(); model = new THREE.Group(); G = {}; ctrl = {}; picked = null;
    // keep only the airplane; the RC electronics stay in Project-C
    for (const p of src.parts) { const n = /^Fuselage|^Exterior/.test(p.name) ? 'body' : /^Main wing/.test(p.name) ? 'wing' : /tail surfaces/i.test(p.name) ? 'tail' : /^Landing gear/.test(p.name) ? 'gear' : /^Propeller/.test(p.name) ? 'prop' : null; if (n) { (G[n] ||= new THREE.Group()).add(p.g); model.add(G[n]); } }
    for (const p of ['wing', 'tail', 'gear', 'prop', 'body']) G[p].traverse(o => { if (o.userData.ctrl) ctrl[o.userData.ctrl] = o; });
    // the flaps are fixed on the RC model: hang them on their hinge here
    const W = sections(P), [fs] = P.flap, fl = [];
    G.wing.traverse(o => { if (o.isMesh && o.material.color.getHex() === 0xe6e8ee) fl.push(o); });
    ctrl.flaps = fl.map(o => { const q = W.at(fs), h = new THREE.Group(); o.geometry.computeBoundingBox(); h.position.set(0, q.y, o.geometry.boundingBox.max.z - 0.2); o.parent.add(h); h.attach(o); return h; });
    insides(P);
    const seenM = new Map();                                    // own copy of every material, so parts can fade and glow alone
    for (const [n, g] of Object.entries(G)) g.traverse(o => {
      if (o.isSprite) o.visible = false;
      if (!o.isMesh) return; o.userData.piece = n;
      const key = n + o.material.uuid; if (!seenM.has(key)) { const m = o.material.clone(); m.userData.o = m.opacity; m.userData.t = m.transparent; m.userData.d = m.depthWrite; seenM.set(key, m); } o.material = seenM.get(key);
    });
    S.scene.add(model);
    chips.innerHTML = Object.keys(INFO).map(n => `<button type="button" class="eng-chip" data-piece="${n}" aria-pressed="false">${INFO[n][0]}</button>`).join('');
    chips.querySelectorAll('button').forEach(b => { b.onclick = () => pick(picked === b.dataset.piece ? null : b.dataset.piece); });
    paint(); show();
  }
  const DIR = { prop: [0, 0, 30], engine: [0, 0, 17], fire: [0, 0, 7], tail: [0, 3, -17], cabin: [0, 0, 0], lines: [0, -7, 0] };
  function show() {
    const U = PLANES[kind].up; for (const n of Object.keys(INFO)) { const d = DIR[n] || [0, U[n] ?? 0, 0]; G[n].position.set(d[0] * apart, d[1] * apart, d[2] * apart); }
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
    if (!n) { info.textContent = 'Tap a part to see what it does.'; return; }
    const [name, text, fam] = INFO[n];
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

  document.querySelectorAll('[data-p3d]').forEach(b => { b.onclick = () => { press('[data-p3d]', b); build(b.dataset.p3d); info.textContent = 'Tap a part to see what it does.'; if (goalApart > 0.5) S.look([88, 50, 112], [0, kind === 'cessna' ? 17 : 9, 0]); }; });
  slide('p3dExplode', v => { goalApart = v / 100; $('p3dExplodeV').textContent = `${v} %`; $('p3dApart').textContent = v > 50 ? 'Put it together' : 'Take it apart'; });
  slide('p3dThr', v => { thr = v / 100; $('p3dThrV').textContent = `${v} %`; });
  for (const k of ['Roll', 'Pitch', 'Yaw']) slide('p3d' + k, v => { inp[k.toLowerCase()] = v / 100; });
  slide('p3dFlap', v => { inp.flap = v; $('p3dFlapV').textContent = `${v}°`; });
  toggle($('p3dXray'), on => { xray = on; paint(); });
  S.controls.autoRotate = !still; $('p3dOrbit').setAttribute('aria-pressed', String(!still));
  $('p3dOrbit').onclick = () => { S.controls.autoRotate = !S.controls.autoRotate; $('p3dOrbit').setAttribute('aria-pressed', String(S.controls.autoRotate)); };
  $('p3dApart').onclick = () => { const i = $('p3dExplode'); i.value = +i.value > 50 ? 0 : 100; i.oninput(); if (+i.value) S.look([88, 50, 112], [0, kind === 'cessna' ? 17 : 9, 0]); else S.look([62, 34, 78], [0, 15, 2]); };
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
    th = (th + dt * thr * 16) % CYC; ctrl.prop.rotation.z = th; eng.update(th);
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

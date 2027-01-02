// lab3d.js — shared toolkit of the Aircraft Lab's 3D views: canvas, light, camera, labels, small building
// blocks, the boxer engine and the insides of the two full-size airplanes.
// Units of the whole airplanes: 1 unit = 10 cm of the real one. Nose +z, up +y, LEFT wing +x.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { buildCessna, buildDa40, nacaAirfoil, loftRings, fuseRing, roundedRect } from './quad-model.js';

// One renderer draws every 3D view of the page and hands the finished picture to that view's own canvas. Browsers
// only allow a handful of WebGL views at once (about 8 on a phone, 16 on a computer), and this page has far more.
let R = null, RW = 0, RH = 0, ENV = null;
function shared() {
  if (R) return R;
  R = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  R.setPixelRatio(1); R.setClearColor(0, 0); R.setScissorTest(true); R.localClippingEnabled = true;
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.1;
  ENV = studio(R); return R;
}
// A photo-studio room that metal and paint can mirror (made once for the page).
function studio(renderer) {
  const room = new THREE.Scene(), g = new THREE.BoxGeometry(1, 1, 1);
  const put = (c, k, x, y, z, w, h, d) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.scale.set(w, h, d); room.add(m); };
  put(0x55585f, 0.55, 0, 0, 0, 40, 24, 40);
  put(0xffffff, 7, 0, 11.5, 0, 16, 0.2, 9); put(0xfff2da, 5, 17, 5, 6, 0.2, 9, 12); put(0xdfe9ff, 3.4, -17, 4, -4, 0.2, 10, 14); put(0xffffff, 3, 3, 5, 18, 14, 6, 0.2);
  put(0x2a2620, 1, 0, -11.5, 0, 40, 0.3, 40);
  const p = new THREE.PMREMGenerator(renderer), sc = renderer.getScissorTest(); renderer.setScissorTest(false);
  const rt = p.fromScene(room, 0.035); renderer.setScissorTest(sc); p.dispose(); g.dispose(); return rt.texture;
}
// Draws a scene at w x h pixels and copies it to a 2D canvas of that size.
export function paint(scene, camera, ctx, w, h) {
  const r = shared();
  if (w > RW || h > RH) { RW = Math.max(RW, w); RH = Math.max(RH, h); r.setSize(RW, RH, false); }
  r.setViewport(0, 0, w, h); r.setScissor(0, 0, w, h); r.render(scene, camera);
  ctx.globalCompositeOperation = 'copy'; ctx.drawImage(r.domElement, 0, RH - h, w, h, 0, 0, w, h);
}

export const $ = id => document.getElementById(id), D2R = Math.PI / 180;
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.45, metalness: o.m ?? 0.2, ...(o.x || {}) });
export const YEL = 0xf1ab15, ALU = 0xc4c9d1, STEEL = 0x7d8591, DARK = 0x23262c, FUEL = 0x3f86c9;   // avgas 100LL is dyed blue

export function mesh(g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o;
}
export function rod(g, a, b, r, m, r2 = r) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, a.distanceTo(b), 12), m);
  o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  g.add(o); return o;
}
export const wire = (g, pts, r, m) => mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05), pts.length * 10, r, 6), m);

let scrolled = -1e9; addEventListener('scroll', () => { scrolled = performance.now(); }, { capture: true, passive: true });
// ------------------------------------------------------------------ Stage ---
// One canvas. It draws only while it is on screen and no panel covers it.
export function stage(host, cam, target, { min = 5, max = 60, wide = 1.75 } = {}) {
  const touch = matchMedia('(pointer: coarse)').matches;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1.6, 0.1, 900);
  shared();
  const cv = document.createElement('canvas'), ctx = cv.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, touch ? 2.2 : 2);
  cv.style.cssText = 'display:block;width:100%;height:100%';
  host.innerHTML = ''; host.appendChild(cv);
  const controls = new OrbitControls(camera, cv);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false;
  controls.minDistance = min; controls.maxDistance = max; controls.autoRotateSpeed = 0.7;
  controls.enableZoom = false;                                // the wheel scrolls the page until the view is clicked
  cv.style.touchAction = 'pan-y';            // phones: swipe up/down scrolls, sideways turns
  cv.addEventListener('pointerdown', () => { controls.enableZoom = true; });
  cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') controls.enableZoom = false; });
  scene.environment = ENV; scene.environmentIntensity = 0.95;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x3a352c, 0.55));
  for (const [x, y, z, i, c] of [[30, 50, 40, 2.3, 0xffffff], [-40, 20, -30, 0.9, 0xffe2ad]]) { const l = new THREE.DirectionalLight(c, i); l.position.set(x, y, z); scene.add(l); }

  let fit = 1, goal = null, seen = false;
  const size = () => {
    const w = host.clientWidth || 300, h = host.clientHeight || 300, f = Math.max(1, wide / (w / h));   // narrow screen: step back
    camera.aspect = w / h; camera.updateProjectionMatrix(); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    if (!goal) camera.position.sub(controls.target).multiplyScalar(f / fit).add(controls.target);
    controls.maxDistance = max * f; fit = f;
  };
  camera.position.copy(V(...cam)); controls.target.copy(V(...target)); size();
  new ResizeObserver(() => { if (seen) size(); }).observe(host);
  // far from the screen the picture memory is given back: a phone cannot keep seven big 3D views at once
  new IntersectionObserver(e => { const on = e.at(-1).isIntersecting; if (on && !seen) { seen = true; size(); } else if (!on && seen) { seen = false; cv.width = cv.height = 2; } }, { rootMargin: '60px' }).observe(host);
  const look = (c, t, now) => {
    const T = V(...t), C = V(...c).sub(T).multiplyScalar(fit).add(T);
    if (now || still) { camera.position.copy(C); controls.target.copy(T); goal = null; } else goal = { C, T };
  };
  let hand = -1e9; controls.addEventListener('start', () => { goal = null; hand = 1e12; }); controls.addEventListener('end', () => { hand = performance.now(); });
  let last = performance.now(), odd = false;
  const run = step => {
    const tick = now => {
      requestAnimationFrame(tick);
      // phones: full speed while you turn the model, half speed when it only turns by itself, and it waits while the page scrolls
      if (touch) { if (now - scrolled < 140) return; odd = !odd; if (odd && !goal && now - hand > 1500) return; }
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!seen || document.hidden || document.body.classList.contains('modal-open')) return;
      if (goal) {
        const k = 1 - Math.exp(-dt * 5); camera.position.lerp(goal.C, k); controls.target.lerp(goal.T, k);
        if (camera.position.distanceTo(goal.C) < 0.05) goal = null;
      }
      step(dt); controls.update(); paint(scene, camera, ctx, cv.width, cv.height);
    };
    requestAnimationFrame(tick);
  };
  return { scene, camera, el: cv, controls, look, run, paused: () => !seen };
}
// Runs `init` the first time the view comes near the screen (three canvases at once is a lot for a phone).
// Building one takes a moment, so they go one after the other and wait (1.5 s at most) until the page has stopped scrolling.
const queue = [], next = since => requestAnimationFrame(now => {
  if (now - scrolled < 160 && now - since < 1500) return next(since);
  queue[0](); queue.shift(); if (queue.length) next(performance.now());
});
export function whenNear(id, init) {
  const host = $(id); if (!host) return;
  const io = new IntersectionObserver(e => {
    if (!e[0].isIntersecting) return;
    io.disconnect(); queue.push(() => { try { init(host); } catch (err) { console.error(err); host.innerHTML = '<p class="hint eng-3d-fail">This device could not start the 3D view. Everything else on the page still works.</p>'; } }); if (queue.length === 1) next(performance.now());
  }, { rootMargin: '500px' });
  io.observe(host);
}
export const press = (sel, on) => document.querySelectorAll(sel).forEach(x => x.setAttribute('aria-pressed', String(x === on)));
export const toggle = (b, fn, on = false) => { b.onclick = () => { on = !on; b.setAttribute('aria-pressed', String(on)); fn(on); }; };
export const slide = (id, fn) => { const i = $(id); i.oninput = () => fn(+i.value); fn(+i.value); };

// ----------------------------------------------------------- Boxer engine ---
// Lycoming numbering seen from the pilot's seat: 1 front right, 2 front left, 3 rear right, 4 rear left.
// Firing order 1-3-2-4, one power stroke every half turn. theta = crank angle; 4 pi = one full cycle.
export const CR = 0.28, ROD = 0.82, CYC = 4 * Math.PI;
export const CYL = [{ n: 1, s: -1, z: 0.72, p: Math.PI, fire: 0 }, { n: 2, s: 1, z: 0.52, p: 0, fire: 2 * Math.PI },
             { n: 3, s: -1, z: -0.52, p: 0, fire: Math.PI }, { n: 4, s: 1, z: -0.72, p: Math.PI, fire: 3 * Math.PI }];
export const STROKES = ['Power', 'Exhaust', 'Intake', 'Compression'];
export const cycle = (c, th) => (((th - c.fire) % CYC) + CYC) % CYC;
export function boxer({ clip = null, gas = false } = {}) {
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
export const PLANES = {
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
export function sections(P) {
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

export function insides(P, model, G) {
  let eng;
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
  return eng;
}

// ---------------------------------------------------------- Building blocks ---
export const MAT = {
  alu: mat(0xcfd4db, { m: 0.85, r: 0.34 }), yel: mat(YEL, { m: 0.35, r: 0.36 }), steel: mat(0xaab1bc, { m: 0.8, r: 0.36 }), dark: mat(0x24272d, { r: 0.6 }), white: mat(0xeef0f3, { r: 0.35 }),
  red: mat(0xd8413a, { r: 0.45 }), green: mat(0x2fae66, { r: 0.45 }), rubber: mat(0x17181b, { r: 0.92, m: 0 }), copper: mat(0xc07a45, { m: 0.9, r: 0.3 }), brass: mat(0xd0a94e, { m: 0.9, r: 0.28 }), cloth: mat(0x4a4e57, { r: 0.95, m: 0 }), wood: mat(0xb98a55, { r: 0.8, m: 0 }), foam: mat(0xe9d9a8, { r: 0.95, m: 0 }),
  glass: mat(0xbfd3e6, { r: 0.06, m: 0.1, x: { transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide } }), fuel: mat(FUEL, { r: 0.12, x: { transparent: true, opacity: 0.72, depthWrite: false } }), oil: mat(0xc98a1c, { r: 0.12, x: { transparent: true, opacity: 0.8, depthWrite: false } }),
  clear: mat(0xd7dde6, { m: 0.4, r: 0.2, x: { transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide } }), burnt: mat(0x9a7f68, { m: 0.85, r: 0.36 }),
};
export const glow = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o, depthWrite: o >= 1 });
export const box = (g, [w, h, d], m, [x, y, z] = [0, 0, 0], [a, b, c] = [0, 0, 0]) => mesh(g, new THREE.BoxGeometry(w, h, d), m, x, y, z, a, b, c);
export const cyl = (g, r, h, m, [x, y, z] = [0, 0, 0], ax = 'y', r2 = r, open = false) => mesh(g, new THREE.CylinderGeometry(r2, r, h, 32, 1, open), m, x, y, z, ax === 'z' ? Math.PI / 2 : 0, 0, ax === 'x' ? -Math.PI / 2 : 0);
export const ring = (g, R, r, m, [x, y, z] = [0, 0, 0], ax = 'z') => mesh(g, new THREE.TorusGeometry(R, r, 14, 40), m, x, y, z, ax === 'y' ? Math.PI / 2 : 0, ax === 'x' ? Math.PI / 2 : 0);
export const ball = (g, r, m, [x, y, z] = [0, 0, 0]) => mesh(g, new THREE.SphereGeometry(r, 22, 16), m, x, y, z);
export const bar = (g, a, b, r, m, r2) => rod(g, V(...a), V(...b), r, m, r2);
export const pipe = (g, pts, r, m) => mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p)), false, 'catmullrom', 0.3), pts.length * 14, r, 12), m);
// A group that moves by `ex` when the model is taken apart.
export const pc = (g, ex = [0, 0, 0], at = [0, 0, 0]) => { const p = new THREE.Group(); p.position.set(...at); p.userData.ex = ex; p.userData.at = at; g.add(p); return p; };
export const apart = (g, k) => g.traverse(o => { const e = o.userData.ex; if (e) { const a = o.userData.at; o.position.set(a[0] + e[0] * k, a[1] + e[1] * k, a[2] + e[2] * k); } });
export function plateShape(w, h, holes = [], r = 0.08) { const s = roundedRect(w, h, r); for (const [x, y, q] of holes) { const p = new THREE.Path(); p.absarc(x, y, q, 0, 2 * Math.PI, true); s.holes.push(p); } return s; }
export const ext = (g, shape, depth, m, [x, y, z] = [0, 0, 0], [a, b, c] = [0, 0, 0], bev = 0) => { const e = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 2, curveSegments: 24 }); e.translate(0, 0, -depth / 2); return mesh(g, e, m, x, y, z, a, b, c); };
export function dots(g, pts, r, m, flat = [1, 1, 1]) { const s = new THREE.SphereGeometry(r, 10, 8); s.scale(...flat); const o = new THREE.InstancedMesh(s, m, pts.length), t = new THREE.Matrix4(); pts.forEach((p, i) => o.setMatrixAt(i, t.makeTranslation(...p))); g.add(o); return o; }
export const row = (a, b, n) => Array.from({ length: n }, (_, i) => a.map((v, k) => v + (b[k] - v) * (n > 1 ? i / (n - 1) : 0)));
export function bolt(g, p, ax = 'y', s = 1, L = 1) { const b = new THREE.Group(); b.position.set(...p); if (ax === 'z') b.rotation.x = Math.PI / 2; if (ax === 'x') b.rotation.z = -Math.PI / 2; g.add(b); cyl(b, 0.05 * s, L, MAT.steel); for (const y of [L / 2, -L / 2]) mesh(b, new THREE.CylinderGeometry(0.1 * s, 0.1 * s, 0.07 * s, 6), MAT.steel, 0, y, 0); return b; }
export function arrow(g, a, b, c = YEL, r = 0.03) { const A = V(...a), B = V(...b), d = B.clone().sub(A), L = d.length(), o = new THREE.Group(), m = glow(c); mesh(o, new THREE.CylinderGeometry(r, r, L * 0.72, 10), m, 0, L * 0.36, 0); mesh(o, new THREE.ConeGeometry(r * 2.7, L * 0.28, 16), m, 0, L * 0.86, 0); o.position.copy(A); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); g.add(o); return o; }
export function spring(g, r, h, turns, w, m, at = [0, 0, 0]) { const c = []; for (let i = 0; i <= turns * 16; i++) { const a = i / 16 * 2 * Math.PI; c.push(V(Math.cos(a) * r, h * i / (turns * 16), Math.sin(a) * r)); } return mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), turns * 20, w, 8), m, ...at); }
// Little balls that run along a path: fuel, oil, air, exhaust. f.tick(dt, speed), f.on
export function flow(g, pts, c, { n = 16, r = 0.035, speed = 0.4, o = 0.95 } = {}) {
  const path = new THREE.CatmullRomCurve3(pts.map(p => V(...p)), false, 'catmullrom', 0.3), im = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 8, 6), glow(c, o), n), t = new THREE.Matrix4(), p = V(0, 0, 0); let u = 0; g.add(im); im.frustumCulled = false;
  const f = { im, on: true, tick(dt, k = 1) { im.visible = f.on; if (!f.on) return; u = (u + dt * speed * k + 1) % 1; for (let i = 0; i < n; i++) { path.getPoint((u + i / n) % 1, p); im.setMatrixAt(i, t.makeTranslation(p.x, p.y, p.z)); } im.instanceMatrix.needsUpdate = true; } };
  f.tick(0); return f;
}
// Wing profile tools: chord C, nose +z. pull() draws a profile along x.
export function profile(C, t = 0.13, m = 0.022, n = 26) {
  const af = nacaAirfoil(t, m, 0.4, n), up = af.slice(0, n + 1), lo = [[1, af[0][1]], ...af.slice(n + 1).reverse()];
  const on = (side, x) => { for (let i = 0; i < side.length - 1; i++) { const a = side[i], b = side[i + 1]; if (x <= a[0] && x >= b[0]) return (b[1] + (a[1] - b[1]) * (x - b[0]) / ((a[0] - b[0]) || 1)) * C; } return 0; };
  const Z = x => (0.4 - x) * C, P2 = (x, y) => new THREE.Vector2(Z(x), y), xs = (a, b, k = 14) => Array.from({ length: k + 1 }, (_, i) => a + (b - a) * i / k), U = x => on(up, x), D = x => on(lo, x);
  return {
    U, D, Z,
    solid: (a, b, k = 0.95) => { const X = xs(a, b); return new THREE.Shape([...X.map(x => P2(x, U(x) * k)), ...[...X].reverse().map(x => P2(x, D(x) * k))]); },
    sheet: (a, b, f, th = 0.02) => { const p = xs(a, b).map(x => P2(x, f(x))); return new THREE.Shape([...p, ...[...p].reverse().map(q => new THREE.Vector2(q.x, q.y - th))]); },
    nose: (b, th = 0.02) => { const p = [...xs(b, 0).map(x => P2(x, U(x))), ...xs(0, b).slice(1).map(x => P2(x, D(x)))]; return new THREE.Shape([...p, ...[...p].reverse().map(q => new THREE.Vector2(q.x - th, q.y * 0.94))]); },
    hole: (sh, x, r) => { const H = new THREE.Path(); H.absarc(Z(x), (U(x) + D(x)) / 2, r, 0, 2 * Math.PI, true); sh.holes.push(H); return sh; },
    pull: (sh, len, x0) => { const g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false, curveSegments: 16 }); g.rotateY(-Math.PI / 2); g.translate(x0 + len, 0, 0); return g; },
  };
}
// Bends or twists everything inside `root` (moves the points themselves). f(point) changes the point.
export function bendable(root) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), L = [];
  root.traverse(o => { if (o.isMesh && !o.isInstancedMesh) { o.geometry = o.geometry.clone(); o.geometry.applyMatrix4(inv.clone().multiply(o.matrixWorld)); L.push(o); } });
  for (const o of L) { root.add(o); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.userData.p0 = o.geometry.attributes.position.array.slice(); }
  const p = V(0, 0, 0);
  return f => { for (const o of L) { const a = o.geometry.attributes.position, q = o.userData.p0; for (let i = 0; i < a.count; i++) { p.set(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]); f(p); a.setXYZ(i, p.x, p.y, p.z); } a.needsUpdate = true; o.geometry.computeVertexNormals(); } };
}

// Names with lines to the parts. Wide screen: two tidy columns. Narrow: numbers in the picture, names below it.
export function labels(host, S, legend, top = 16, low = [34, 34]) {   // low: room kept free at the bottom, left and right
  const box = document.createElement('div'); box.className = 'l3-labels'; host.appendChild(box);
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); box.appendChild(svg); let L = [], tickN = 0; const p = V(0, 0, 0);
  const set = list => {
    L.forEach(l => { l.el.remove(); l.ln.remove(); l.dt.remove(); });
    L = list.map(([t, at, obj], i) => { const el = document.createElement('span'); el.innerHTML = `<b>${i + 1}</b><i></i>`; el.lastChild.textContent = t; box.appendChild(el); const ln = document.createElementNS(NS, 'line'), dt = document.createElementNS(NS, 'circle'); dt.setAttribute('r', 3.2); svg.append(ln, dt); return { t, at, obj, el, ln, dt, y: null }; });
    if (legend) { legend.innerHTML = ''; list.forEach(([t], i) => { const s = document.createElement('span'); s.innerHTML = `<b>${i + 1}</b>`; s.append(t); legend.append(s); }); }
  };
  const tick = () => {
    const w = host.clientWidth, h = host.clientHeight, narrow = w < 640; if (!w) return; box.classList.toggle('narrow', narrow); svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    for (const l of L) {
      let on = true; for (let o = l.obj; o; o = o.parent) if (!o.visible) on = false;
      p.set(...l.at); if (l.obj) l.obj.localToWorld(p); p.project(S.camera); l.x = (p.x + 1) / 2 * w; l.yy = (1 - p.y) / 2 * h;
      if (Math.abs(p.x) > 1.02 || Math.abs(p.y) > 1.02 || p.z > 1) on = false;                                          // not in the picture: no name
      if (on !== l.on) { l.on = on; l.y = null; tickN = 0; l.el.style.visibility = l.ln.style.visibility = l.dt.style.visibility = on ? '' : 'hidden'; }
    }
    if (narrow) { for (const l of L) l.el.style.transform = `translate(${l.x - 10}px,${l.yy - 10}px)`; return; }
    if (tickN++ % 24 === 0) { const by = L.filter(l => l.on).sort((a, b) => a.x - b.x), k = Math.ceil(by.length / 2); by.forEach((l, i) => { l.left = i < k; }); }
    for (const left of [true, false]) {
      const col = L.filter(l => l.on && l.left === left).sort((a, b) => a.yy - b.yy), H = col.map(l => l.el.offsetHeight + 8), B = h - low[left ? 0 : 1]; let y = 0; const Y = col.map(l => Math.max(top, Math.min(B - 26, l.yy)));
      for (let i = 0; i < col.length; i++) { Y[i] = Math.max(Y[i], y); y = Y[i] + H[i]; }
      if (y > B) for (let i = col.length - 1, m = B; i >= 0; i--) { m -= H[i]; Y[i] = Math.min(Y[i], m); }
      col.forEach((l, i) => { l.y = l.y === null || Math.abs(l.y - Y[i]) > 200 ? Y[i] : l.y + (Y[i] - l.y) * 0.18; const ew = l.el.offsetWidth, x = left ? 12 : w - 12 - ew; l.el.style.transform = `translate(${x}px,${l.y - 13}px)`; l.ln.setAttribute('x1', left ? x + ew : x); l.ln.setAttribute('y1', l.y); l.ln.setAttribute('x2', l.x); l.ln.setAttribute('y2', l.yy); l.dt.setAttribute('cx', l.x); l.dt.setAttribute('cy', l.yy); });
    }
  };
  return { set, tick, show: v => { box.hidden = !v; } };
}
// Puts the whole model in the picture.
export function frame(S, g, dir = [0.75, 0.5, 1], now = true, pad = 1.0) {
  const b = new THREE.Box3(); g.updateMatrixWorld(true); g.traverseVisible(o => { if (o.isMesh && !o.userData.skipFit) b.expandByObject(o); });
  const s = b.getBoundingSphere(new THREE.Sphere()), d = V(...dir).normalize().multiplyScalar(s.radius * 2.35 * pad), c = s.center;
  S.controls.minDistance = s.radius * 1.1; S.look([c.x + d.x, c.y + d.y, c.z + d.z], [c.x, c.y, c.z], now); return s;
}
// soft glowing puff (fire, sparks, heat)
let puffT = null;
export function puff(g, c, s = 0.4) {
  if (!puffT) { const k = document.createElement('canvas'); k.width = k.height = 64; const q = k.getContext('2d'), r = q.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.35, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = r; q.fillRect(0, 0, 64, 64); puffT = new THREE.CanvasTexture(k); }
  const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffT, color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); o.scale.setScalar(s); o.userData.skipFit = true; g.add(o); return o;
}
export function dispose(g) { g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }

// airliners-3d.js — Full interactive 3D models of the Dash 8 Q400 (regional turboprop twin)
// and a modern widebody twinjet (Airbus A350 / Boeing 787 style), plus a live cutaway 3D
// Turbofan / Turboprop engine viewer matching lab3d.js studio lighting & controls.
import * as THREE from 'three';
import { nacaAirfoil, roundedRect } from './quad-model.js';
import { $, ALU, D2R, DARK, FUEL, STEEL, V, YEL, mat, mesh, press, rod, slide, stage, still, toggle, whenNear } from './lab3d.js';

const mWhite = () => mat(0xe6eaf0, { m: 0.25, r: 0.34 });
const mAlu   = () => mat(ALU, { m: 0.7, r: 0.32 });
const mSt    = () => mat(STEEL, { m: 0.85, r: 0.26 });
const mDark  = () => mat(DARK, { m: 0.2, r: 0.68 });
const mGlass = () => mat(0x1f364d, { m: 0.35, r: 0.14 });
const mBlue  = () => mat(0x2d6da8, { m: 0.4, r: 0.38 });
const mYel   = () => mat(YEL, { m: 0.5, r: 0.34 });
const mFuel  = () => mat(FUEL, { r: 0.25, x: { transparent: true, opacity: 0.82 } });
const mFire  = () => mat(0xe2e6ec, { m: 0.92, r: 0.2 });

function airfoilExtrude(chord, thick, len, camber = 0.02) {
  const pts = nacaAirfoil(thick, camber, 0.4, 18);
  const sh = new THREE.Shape();
  sh.moveTo((0.4 - pts[0][0]) * chord, pts[0][1] * chord);
  for (let i = 1; i < pts.length; i++) sh.lineTo((0.4 - pts[i][0]) * chord, pts[i][1] * chord);
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false });
  g.rotateY(Math.PI / 2);
  g.translate(-len / 2, 0, 0);
  return g;
}

function makeWheelSet(parent, x, y, z, r, w, count = 2, gap = 2.1) {
  const wg = new THREE.Group(); wg.position.set(x, y, z); parent.add(wg);
  for (let i = 0; i < count; i++) {
    const ox = (i - (count - 1) / 2) * gap;
    const t = new THREE.Mesh(new THREE.TorusGeometry(r * 0.72, r * 0.28, 12, 22), mDark());
    t.rotation.y = Math.PI / 2; t.position.x = ox; wg.add(t);
    mesh(wg, new THREE.CylinderGeometry(r * 0.45, r * 0.45, w, 12), mSt(), ox, 0, 0, 0, 0, Math.PI / 2);
  }
  return wg;
}

function makeMultiProp(blades, radius, hubR = 1.6) {
  const pg = new THREE.Group();
  const sp = mesh(pg, new THREE.ConeGeometry(hubR, hubR * 2.5, 18), mWhite(), 0, 0, hubR * 1.15, Math.PI / 2);
  for (let i = 0; i < blades; i++) {
    const bg = new THREE.Group(); bg.rotation.z = (i * 2 * Math.PI) / blades;
    const b = mesh(bg, new THREE.BoxGeometry(0.95, radius, 0.22), mDark(), 0, radius / 2 + hubR * 0.3, 0);
    b.rotation.y = 0.32;
    const tip = mesh(bg, new THREE.BoxGeometry(0.86, radius * 0.14, 0.23), mYel(), 0, radius * 0.96 + hubR * 0.3, 0);
    tip.rotation.y = 0.32;
    pg.add(bg);
  }
  return pg;
}

// ------------------------------------------------------------ Dash 8 Q400 ---
export function buildQ400() {
  const model = new THREE.Group();
  const G = {};
  const mk = k => (G[k] = new THREE.Group(), model.add(G[k]), G[k]);
  ['body', 'wing', 'bones', 'tank', 'engine', 'prop', 'fire', 'cabin', 'lines', 'tail', 'gear'].forEach(mk);

  const L = 96, R = 6.3, wy = 22.8;
  // Fuselage shell (long pressurized tube + nose + tailcone)
  const tube = mesh(G.body, new THREE.CylinderGeometry(R, R, 56, 28), mWhite(), 0, 15.5, 4, Math.PI / 2);
  const nose = mesh(G.body, new THREE.SphereGeometry(R, 26, 18), mWhite(), 0, 15.1, 32); nose.scale.set(1, 0.92, 2.05);
  const cone = mesh(G.body, new THREE.CylinderGeometry(1.6, R, 26, 24), mWhite(), 0, 16.5, -36.5, Math.PI / 2); cone.scale.set(1, 1, 0.95);
  // Flight deck wrap-around windows (matched to nose ellipsoid, centered straight forward +z!)
  const wBand = mesh(G.body, new THREE.SphereGeometry(R * 1.015, 28, 16, Math.PI / 2 - 0.78, 1.56, 0.96, 0.32), mGlass(), 0, 15.1, 32);
  wBand.scale.set(1, 0.92, 2.05);
  const stripe = mesh(G.body, new THREE.CylinderGeometry(R + 0.08, R + 0.08, 56, 24, 1, true), mBlue(), 0, 15.5, 4, Math.PI / 2);
  stripe.scale.z = 0.14;
  for (let z = -18; z <= 25; z += 3.1) for (const s of [-1, 1]) {
    mesh(G.body, new THREE.BoxGeometry(0.18, 1.4, 1.1), mGlass(), s * (R - 0.05), 16.6, z);
  }

  // Cabin floor + rows of seats (2+2 regional layout)
  mesh(G.cabin, new THREE.BoxGeometry(10.8, 0.7, 50), mAlu(), 0, 12.6, 3);
  for (let z = -16; z <= 22; z += 3.4) for (const sx of [-4.1, -2.5, 2.5, 4.1]) {
    mesh(G.cabin, new THREE.BoxGeometry(1.25, 0.6, 1.4), mBlue(), sx, 13.4, z);
    mesh(G.cabin, new THREE.BoxGeometry(1.2, 2.3, 0.35), mBlue(), sx, 14.7, z - 0.6);
  }
  mesh(G.cabin, new THREE.BoxGeometry(8.2, 2.6, 1.0), mDark(), 0, 15.2, 31); // cockpit glareshield

  // Control & hydraulic lines running under floor to tail
  for (const x of [-1.4, 1.4]) {
    mesh(G.lines, new THREE.CylinderGeometry(0.22, 0.22, 68, 8), mat(0x34d399), x, 11.4, -4, Math.PI / 2);
  }

  // High straight tapered wing (Q400 signature!)
  const wGeo = airfoilExtrude(11.4, 0.14, 102, 0.025);
  mesh(G.wing, wGeo, mWhite(), 0, wy, 4);
  for (const [s, col] of [[1, 0xff3b30], [-1, 0x22c55e]]) {
    mesh(G.wing, new THREE.SphereGeometry(0.6, 12, 10), new THREE.MeshBasicMaterial({ color: col }), s * 51.3, wy, 4);
  }

  // Internal wing spars + ribs + carry-through box
  mesh(G.bones, new THREE.BoxGeometry(96, 1.25, 0.5), mYel(), 0, wy, 5.4);
  mesh(G.bones, new THREE.BoxGeometry(96, 0.85, 0.4), mSt(), 0, wy - 0.1, 0.3);
  for (let x = -46; x <= 46; x += 6.5) mesh(G.bones, new THREE.BoxGeometry(0.32, 1.15, 8.2), mAlu(), x, wy, 3.0);

  // Wing fuel tanks (2 integral bays inboard/outboard of engines)
  for (const s of [-1, 1]) mesh(G.tank, new THREE.BoxGeometry(19, 0.9, 4.0), mFuel(), s * 28, wy, 3.0);

  // Moving ailerons & slotted flaps
  const mkSurf = (x, w, d, z, col) => {
    const p = new THREE.Group(); p.position.set(x, wy - 0.15, z);
    mesh(p, new THREE.BoxGeometry(w, 0.55, d), col, 0, 0, -d / 2);
    G.wing.add(p); return p;
  };
  const ailL = mkSurf(42, 15, 2.3, -2.5, mWhite());
  const ailR = mkSurf(-42, 15, 2.3, -2.5, mWhite());
  const flL  = mkSurf(11.5, 11, 2.7, -2.5, mYel());
  const flR  = mkSurf(-11.5, 11, 2.7, -2.5, mYel());
  const flL2 = mkSurf(27.5, 12, 2.7, -2.5, mYel());
  const flR2 = mkSurf(-27.5, 12, 2.7, -2.5, mYel());

  // 2 long wing-mounted turboprop nacelles + firewalls + 6-blade props!
  const props = [];
  for (const s of [-1, 1]) {
    const nx = s * 17.6;
    const nac = mesh(G.engine, new THREE.CylinderGeometry(2.7, 2.3, 25, 20), mWhite(), nx, wy - 2.1, 6.2, Math.PI / 2);
    const core = mesh(G.engine, new THREE.CylinderGeometry(1.5, 1.3, 14, 16), mat(0x9a3412, { m: 0.7, r: 0.35 }), nx, wy - 2.1, 6.5, Math.PI / 2);
    mesh(G.engine, new THREE.CylinderGeometry(0.95, 1.15, 4.5, 14), mDark(), nx, wy - 2.1, -6.8, Math.PI / 2); // exhaust
    mesh(G.fire, new THREE.CylinderGeometry(2.6, 2.6, 0.35, 18), mFire(), nx, wy - 2.1, 13.0, Math.PI / 2);
    const p = makeMultiProp(6, 7.6, 1.5); p.position.set(nx, wy - 2.1, 19.3); G.prop.add(p); props.push(p);
  }

  // Iconic tall T-tail!
  const fin = mesh(G.tail, airfoilExtrude(14.5, 0.1, 24, 0), mWhite(), 0, 29.5, -43.5);
  fin.rotation.z = Math.PI / 2; fin.rotation.x = 0.0; fin.rotation.order = 'ZYX';
  const rud = new THREE.Group(); rud.position.set(0, 29.5, -50.2);
  mesh(rud, new THREE.BoxGeometry(0.75, 22, 4.4), mBlue(), 0, 0, -2.2); G.tail.add(rud);
  mesh(G.tail, airfoilExtrude(9.2, 0.1, 34, 0), mWhite(), 0, 41.2, -45.5);
  const ele = new THREE.Group(); ele.position.set(0, 41.2, -49.6);
  mesh(ele, new THREE.BoxGeometry(33, 0.65, 3.0), mBlue(), 0, 0, -1.5); G.tail.add(ele);

  // Landing gear: tall main legs inside nacelles + twin nose gear
  const noseGear = new THREE.Group(); noseGear.position.set(0, 9.8, 28.5); G.gear.add(noseGear);
  rod(noseGear, V(0, 0, 0), V(0, -8.5, 0), 0.55, mSt());
  makeWheelSet(noseGear, 0, -8.8, 0, 2.3, 0.9, 2, 1.9);
  for (const s of [-1, 1]) {
    rod(G.gear, V(s * 17.6, wy - 4.0, 2.0), V(s * 17.6, 1.5, 2.0), 0.72, mSt());
    makeWheelSet(G.gear, s * 17.6, 1.0, 2.0, 3.0, 1.15, 2, 2.6);
  }

  return {
    model, G,
    ctrl: { ailL, ailR, ele, rud, nose: noseGear, flaps: [flL, flR, flL2, flR2], prop: props[0], props },
    eng: { update() {} },
    up: { body: 14, wing: 28, bones: 18, tank: 23, gear: -13 },
    dir: { prop: [0, 0, 28], engine: [0, 0, 18], fire: [0, 0, 11], tail: [0, 6, -24], cabin: [0, 0, 0], lines: [0, -10, 0] },
    cam: [88, 48, 108], target: [0, 18, 0],
    maxExplodeCam: [122, 66, 146],
    label: 'Dash 8 Q400 · 78 seats · 32.8 m long · 28.4 m span · 2 × PW150A turboprops (shown scaled)',
  };
}

// --------------------------------------------------- Modern Widebody Jet ---
export function buildJet() {
  const model = new THREE.Group();
  const G = {};
  const mk = k => (G[k] = new THREE.Group(), model.add(G[k]), G[k]);
  ['body', 'wing', 'bones', 'tank', 'engine', 'prop', 'fire', 'cabin', 'lines', 'tail', 'gear'].forEach(mk);

  const R = 8.4, wy = 11.2;
  // Sleek composite pressurized widebody fuselage (A350 / 787 style)
  mesh(G.body, new THREE.CylinderGeometry(R, R, 64, 32), mWhite(), 0, 15.6, 2, Math.PI / 2);
  const nose = mesh(G.body, new THREE.SphereGeometry(R, 30, 20), mWhite(), 0, 15.2, 34); nose.scale.set(1, 0.96, 1.9);
  const cone = mesh(G.body, new THREE.CylinderGeometry(1.8, R, 26, 28), mWhite(), 0, 17.6, -43, Math.PI / 2);
  // Signature A350/787 mask cockpit windows (curved band matched to nose ellipsoid, centered +z!)
  const jMask = mesh(G.body, new THREE.SphereGeometry(R * 1.015, 30, 16, Math.PI / 2 - 0.86, 1.72, 0.92, 0.36), mDark(), 0, 15.2, 34);
  jMask.scale.set(1, 0.96, 1.9);
  const jGlass = mesh(G.body, new THREE.SphereGeometry(R * 1.022, 30, 16, Math.PI / 2 - 0.76, 1.52, 0.98, 0.24), mGlass(), 0, 15.2, 34);
  jGlass.scale.set(1, 0.96, 1.9);
  for (let z = -26; z <= 31; z += 2.8) for (const s of [-1, 1]) {
    mesh(G.body, new THREE.BoxGeometry(0.18, 1.5, 1.0), mGlass(), s * (R - 0.05), 17.1, z);
  }

  // Twin-aisle cabin floor + seats + lower cargo bay
  mesh(G.cabin, new THREE.BoxGeometry(15.2, 0.8, 60), mAlu(), 0, 13.8, 2);
  mesh(G.cabin, new THREE.BoxGeometry(11.6, 0.6, 48), mSt(), 0, 9.6, 0); // cargo deck
  for (let z = -22; z <= 26; z += 3.2) for (const sx of [-5.8, -4.4, -1.3, 0, 1.3, 4.4, 5.8]) {
    mesh(G.cabin, new THREE.BoxGeometry(1.1, 0.6, 1.2), mBlue(), sx, 14.5, z);
    mesh(G.cabin, new THREE.BoxGeometry(1.05, 2.1, 0.3), mBlue(), sx, 15.6, z - 0.5);
  }

  // Fly-by-wire fiber/electric bundles + hydraulic lines
  for (const x of [-2.2, 0, 2.2]) {
    mesh(G.lines, new THREE.CylinderGeometry(0.24, 0.24, 76, 8), mat(0x22d3ee), x, 12.6, -6, Math.PI / 2);
  }

  // Swept supercritical wings + blended winglets!
  const wL = mesh(G.wing, airfoilExtrude(14.5, 0.12, 54, 0.018), mWhite(), 26, wy + 2.4, 1.0, 0, -0.44, 0.08);
  const wR = mesh(G.wing, airfoilExtrude(14.5, 0.12, 54, 0.018), mWhite(), -26, wy + 2.4, 1.0, 0, 0.44, -0.08);
  for (const s of [-1, 1]) {
    const tip = mesh(G.wing, new THREE.BoxGeometry(0.9, 9.0, 4.6), mBlue(), s * 51.2, wy + 7.2, -10.8, -0.32, 0, s * -0.22);
    mesh(G.wing, new THREE.SphereGeometry(0.65, 10, 10), new THREE.MeshBasicMaterial({ color: s > 0 ? 0xff3b30 : 0x22c55e }), s * 52.0, wy + 11.2, -12.0);
  }

  // Wing box spars + ribs + center carry-through
  for (const s of [-1, 1]) {
    const sp = new THREE.Group(); sp.rotation.y = s * -0.44; sp.rotation.z = s * 0.08; sp.position.set(s * 25, wy + 2.2, 1.0);
    mesh(sp, new THREE.BoxGeometry(49, 1.4, 0.6), mYel(), 0, 0, 1.6);
    mesh(sp, new THREE.BoxGeometry(49, 0.9, 0.45), mSt(), 0, 0, -3.2);
    for (let x = -22; x <= 22; x += 6) mesh(sp, new THREE.BoxGeometry(0.35, 1.2, 8.8), mAlu(), x, 0, -0.8);
    G.bones.add(sp);
  }
  mesh(G.bones, new THREE.BoxGeometry(16.2, 1.6, 10), mYel(), 0, wy, 4); // center wing box

  // Fuel tanks: center + left + right wing bays
  mesh(G.tank, new THREE.BoxGeometry(14, 1.1, 7.6), mFuel(), 0, wy + 0.1, 4);
  for (const s of [-1, 1]) {
    const t = mesh(G.tank, new THREE.BoxGeometry(30, 0.9, 4.6), mFuel(), s * 22, wy + 2.0, 1.8, 0, s * -0.44, s * 0.08);
  }

  // Moving ailerons & flaps (follow sweep cleanly)
  const ailL = new THREE.Group(); ailL.position.set(41, wy + 3.6, -11.5); ailL.rotation.y = -0.44;
  mesh(ailL, new THREE.BoxGeometry(14, 0.55, 2.4), mWhite(), 0, 0, -1.2); G.wing.add(ailL);
  const ailR = new THREE.Group(); ailR.position.set(-41, wy + 3.6, -11.5); ailR.rotation.y = 0.44;
  mesh(ailR, new THREE.BoxGeometry(14, 0.55, 2.4), mWhite(), 0, 0, -1.2); G.wing.add(ailR);
  const flL = new THREE.Group(); flL.position.set(20, wy + 1.8, -4.0); flL.rotation.y = -0.44;
  mesh(flL, new THREE.BoxGeometry(20, 0.65, 3.2), mYel(), 0, 0, -1.6); G.wing.add(flL);
  const flR = new THREE.Group(); flR.position.set(-20, wy + 1.8, -4.0); flR.rotation.y = 0.44;
  mesh(flR, new THREE.BoxGeometry(20, 0.65, 3.2), mYel(), 0, 0, -1.6); G.wing.add(flR);

  // 2 MASSIVE under-wing high-bypass turbofans (Trent XWB / GEnx style)!
  const props = [];
  for (const s of [-1, 1]) {
    const ex = s * 18.6, ey = 7.4, ez = 10.6;
    rod(G.engine, V(ex, wy + 1.2, 7.6), V(ex, ey + 4.4, ez - 1.5), 1.35, mSt()); // pylon
    mesh(G.engine, new THREE.CylinderGeometry(5.1, 4.7, 13.5, 28, 1, true), mat(0xe6eaf0, { m: 0.4, r: 0.28, x: { side: THREE.DoubleSide } }), ex, ey, ez, Math.PI / 2);
    mesh(G.engine, new THREE.TorusGeometry(5.05, 0.35, 12, 28), mAlu(), ex, ey, ez + 6.7); // silver intake lip
    mesh(G.engine, new THREE.CylinderGeometry(2.6, 1.9, 9.5, 20), mat(0x9a3412, { m: 0.72, r: 0.34 }), ex, ey, ez - 5.2, Math.PI / 2); // hot exhaust core
    mesh(G.fire, new THREE.CylinderGeometry(5.0, 5.0, 0.3, 24), mFire(), ex, ey, ez + 0.6, Math.PI / 2);
    const fan = makeMultiProp(14, 4.55, 1.25); fan.position.set(ex, ey, ez + 5.6); G.prop.add(fan); props.push(fan);
  }

  // Swept vertical tail + horizontal stabilizers
  const fin = mesh(G.tail, airfoilExtrude(18, 0.09, 24, 0), mWhite(), 0, 29.5, -45.0, 0, 0, Math.PI / 2);
  fin.rotation.order = 'ZYX'; fin.rotation.x = 0.0; fin.rotation.y = 0;
  const rud = new THREE.Group(); rud.position.set(0, 29.5, -53.2);
  mesh(rud, new THREE.BoxGeometry(0.9, 22, 4.8), mBlue(), 0, 0, -2.4); G.tail.add(rud);
  for (const s of [-1, 1]) {
    mesh(G.tail, airfoilExtrude(10.5, 0.09, 21, 0), mWhite(), s * 10, 17.5, -48.5, 0, s * -0.45, 0);
  }
  const ele = new THREE.Group(); ele.position.set(0, 17.5, -53.2);
  mesh(ele, new THREE.BoxGeometry(36, 0.7, 3.0), mBlue(), 0, 0, -2.4); G.tail.add(ele);

  // Heavy widebody landing gear (nose + dual 4-wheel main bogies)
  const noseGear = new THREE.Group(); noseGear.position.set(0, 9.2, 30.5); G.gear.add(noseGear);
  rod(noseGear, V(0, 0, 0), V(0, -7.8, 0), 0.7, mSt());
  makeWheelSet(noseGear, 0, -8.2, 0, 2.3, 0.95, 2, 2.0);
  for (const s of [-1, 1]) {
    rod(G.gear, V(s * 9.8, 10.6, 1.5), V(s * 9.8, 1.2, 1.5), 0.95, mSt());
    makeWheelSet(G.gear, s * 9.8, 0.6, 3.8, 2.8, 1.1, 2, 2.7);
    makeWheelSet(G.gear, s * 9.8, 0.6, -0.8, 2.8, 1.1, 2, 2.7);
  }

  return {
    model, G,
    ctrl: { ailL, ailR, ele, rud, nose: noseGear, flaps: [flL, flR], prop: props[0], props },
    eng: { update() {} },
    up: { body: 17, wing: -14, bones: -22, tank: -18, gear: -15 },
    dir: { prop: [0, 0, 24], engine: [0, -8, 12], fire: [0, -4, 6], tail: [0, 6, -24], cabin: [0, 0, 0], lines: [0, -9, 0] },
    cam: [98, 46, 114], target: [0, 15, -2],
    maxExplodeCam: [132, 68, 154],
    label: 'A350 / 787-class Jet · 250–350 seats · ~65 m long · 2 × high-bypass turbofans (shown scaled)',
  };
}

// =========================================================================
// Live 3D Cutaway Turbofan (A350/787) ↔ Turboprop (Q400) Engine Viewer!
// =========================================================================
function initTurbine(host) {
  const S = stage(host, [5.6, 3.4, 8.2], [0, 0, 0], { min: 3.4, max: 20 });
  const plane = new THREE.Plane(V(0, 0, -1), 0.08); S.renderer.localClippingEnabled = true;
  const cx = { clippingPlanes: [plane], side: THREE.DoubleSide };

  const mNac = mat(0xdde3eb, { m: 0.45, r: 0.3, x: cx });
  const mComp = mat(ALU, { m: 0.85, r: 0.24 });
  const mHot = mat(0xff781f, { m: 0.35, r: 0.32, x: { emissive: 0xff5a00, emissiveIntensity: 1.4, transparent: true, opacity: 0.9 } });
  const mTurb = mat(0xb45309, { m: 0.78, r: 0.3 });
  const mN1 = mat(0x38bdf8, { m: 0.85, r: 0.22 }); // inner shaft (Fan / LP)
  const mN2 = mat(YEL, { m: 0.85, r: 0.24 });      // outer shaft (HP)

  const root = new THREE.Group(); S.scene.add(root);
  const gNac = new THREE.Group(), gFan = new THREE.Group(), gProp = new THREE.Group();
  const gComp = new THREE.Group(), gComb = new THREE.Group(), gTurb = new THREE.Group();
  root.add(gNac, gFan, gProp, gComp, gComb, gTurb);

  // Outer bypass nacelle (cut open!)
  mesh(gNac, new THREE.CylinderGeometry(1.95, 1.72, 4.9, 32, 1, true), mNac, 0, 0, 0, 0, 0, Math.PI / 2);
  mesh(gNac, new THREE.TorusGeometry(1.93, 0.14, 12, 32), mAlu(), 2.45, 0, 0, 0, Math.PI / 2);

  // Huge front FAN (N1 — Turbofan mode)
  const fanRot = new THREE.Group(); gFan.add(fanRot); fanRot.position.x = 1.95;
  mesh(fanRot, new THREE.ConeGeometry(0.45, 0.95, 16), mDark(), 0.45, 0, 0, 0, 0, -Math.PI / 2);
  for (let i = 0; i < 18; i++) {
    const bg = new THREE.Group(); bg.rotation.x = (i * 2 * Math.PI) / 18;
    const b = mesh(bg, new THREE.BoxGeometry(0.1, 1.55, 0.38), mN1, 0, 0.95, 0); b.rotation.y = 0.36;
    fanRot.add(bg);
  }

  // Q400 6-blade turboprop + reduction gearbox (Turboprop mode!)
  const propRot = new THREE.Group(); gProp.add(propRot); propRot.position.x = 3.05;
  mesh(gProp, new THREE.CylinderGeometry(0.62, 0.85, 0.85, 18), mSt(), 2.25, 0, 0, 0, 0, Math.PI / 2);
  mesh(propRot, new THREE.ConeGeometry(0.4, 0.95, 16), mWhite(), 0.48, 0, 0, 0, 0, -Math.PI / 2);
  for (let i = 0; i < 6; i++) {
    const bg = new THREE.Group(); bg.rotation.x = (i * 2 * Math.PI) / 6;
    const b = mesh(bg, new THREE.BoxGeometry(0.08, 2.55, 0.34), mDark(), 0, 1.48, 0); b.rotation.y = 0.28;
    const tip = mesh(bg, new THREE.BoxGeometry(0.09, 0.25, 0.32), mYel(), 0, 2.66, 0); tip.rotation.y = 0.28;
    propRot.add(bg);
  }

  // Inner concentric shafts: N1 (cyan inner) & N2 (gold outer)
  const shN1 = mesh(root, new THREE.CylinderGeometry(0.12, 0.12, 4.6, 12), mN1, -0.05, 0, 0, 0, 0, Math.PI / 2);
  const shN2 = mesh(root, new THREE.CylinderGeometry(0.24, 0.24, 2.1, 14, 1, true), mN2, 0.05, 0, 0, 0, 0, Math.PI / 2);

  // Compressor wheel stages (getting smaller = higher pressure!)
  const compWheels = [];
  for (let s = 0; s < 5; s++) {
    const w = new THREE.Group(); w.position.x = 1.25 - s * 0.28;
    const r = 0.98 - s * 0.075;
    for (let i = 0; i < 16; i++) {
      const a = (i * 2 * Math.PI) / 16;
      const b = mesh(w, new THREE.BoxGeometry(0.08, r * 0.65, 0.13), mComp, 0, Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68);
      b.rotation.x = a;
    }
    mesh(w, new THREE.CylinderGeometry(r * 0.42, r * 0.42, 0.12, 16), mComp, 0, 0, 0, 0, 0, Math.PI / 2);
    gComp.add(w); compWheels.push(w);
  }

  // Annular glowing Jet-A combustor
  mesh(gComb, new THREE.TorusGeometry(0.68, 0.22, 12, 24), mHot, -0.38, 0, 0, 0, Math.PI / 2);

  // Turbine wheels (HP gold + LP cyan!)
  const turbWheels = [];
  for (let s = 0; s < 3; s++) {
    const w = new THREE.Group(); w.position.x = -1.0 - s * 0.36;
    const r = 0.72 + s * 0.15;
    const cm = s === 0 ? mN2 : mTurb;
    for (let i = 0; i < 16; i++) {
      const a = (i * 2 * Math.PI) / 16;
      const b = mesh(w, new THREE.BoxGeometry(0.09, r * 0.65, 0.15), cm, 0, Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68);
      b.rotation.x = a;
    }
    mesh(w, new THREE.CylinderGeometry(r * 0.42, r * 0.42, 0.12, 16), cm, 0, 0, 0, 0, 0, Math.PI / 2);
    gTurb.add(w); turbWheels.push(w);
  }

  // Airflow dots: blue cold bypass air + orange hot core exhaust!
  const airDots = [];
  for (let i = 0; i < 28; i++) {
    const isHot = i % 2 === 0;
    const d = mesh(root, new THREE.SphereGeometry(isHot ? 0.08 : 0.075, 8, 8),
      new THREE.MeshBasicMaterial({ color: isHot ? 0xff922b : 0x38bdf8 }));
    d.userData = { u: i / 28, a: (i * 1.9) % (Math.PI * 2), hot: isHot };
    airDots.push(d);
  }

  let mode = 'fan', play = !still, thr = 0.55, exp = 0, goal = 0;
  const setMode = m => {
    mode = m;
    gFan.visible = m === 'fan'; gNac.visible = m === 'fan';
    gProp.visible = m === 'prop';
    $('jtCap').textContent = m === 'fan'
      ? 'High-bypass turbofan (A350 / 787): ~85–90% of thrust comes from the huge blue bypass fan pushing cold air around the hot core!'
      : 'Turboprop (Dash 8 Q400): exact same jet core (Suck → Squeeze → Bang → Blow), driving a gearbox and big 6-blade propeller for efficient regional climb!';
  };
  document.querySelectorAll('[data-jtmode]').forEach(b => { b.onclick = () => { press('[data-jtmode]', b); setMode(b.dataset.jtmode); }; });
  toggle($('jtSolid'), on => { plane.constant = on ? 9 : 0.08; });
  $('jtPlay').onclick = () => { play = !play; $('jtPlay').textContent = play ? 'Pause' : 'Play'; }; $('jtPlay').textContent = play ? 'Pause' : 'Play';
  slide('jtThr', v => { thr = v / 100; $('jtThrV').textContent = `${v} %`; });
  slide('jtExp', v => { goal = v / 100; $('jtExpV').textContent = `${v} %`; });
  setMode('fan');

  let t = 0;
  S.run(dt => {
    exp += (goal - exp) * (1 - Math.exp(-dt * 7));
    gFan.position.x = exp * 1.3; gProp.position.x = exp * 1.3;
    gComp.position.x = exp * 0.45; gComb.position.x = -exp * 0.15; gTurb.position.x = -exp * 1.0;
    if (play) t += dt * (0.6 + thr * 6.5);
    fanRot.rotation.x = t * 1.1;
    propRot.rotation.x = t * 0.48; // slower through reduction gearbox!
    compWheels.forEach((w, i) => { w.rotation.x = t * (1.2 + i * 0.18); });
    turbWheels.forEach((w, i) => { w.rotation.x = t * (i === 0 ? 1.9 : 1.1); });
    mHot.emissiveIntensity = 0.6 + thr * 1.6;
    airDots.forEach(d => {
      const u = (d.userData.u + t * (d.userData.hot ? 0.18 : 0.14)) % 1;
      const x = 2.6 - u * 5.6;
      const r = d.userData.hot ? (x < -0.5 ? 0.72 : 0.6) : (mode === 'fan' ? 1.48 : 1.8);
      d.position.set(x, Math.cos(d.userData.a) * r, Math.sin(d.userData.a) * r);
      d.visible = mode === 'fan' || d.userData.hot;
    });
  });
}

whenNear('ac3dJet', initTurbine);

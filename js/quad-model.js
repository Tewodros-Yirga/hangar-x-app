// quad-model.js — the detailed three.js models of the Hangar-X F450 quad and the DIY
// transmitter (named, weighed parts). Used by the build manual (project-3d.js) and
// the 3D flight replay (replay-3d.js).
// Units: cm. Axes: nose = +z, up = +y, so the quad's RIGHT is -x (same as the 3D tab).
// Motor numbering (YMFC, as everywhere): 1 front-right CCW, 2 rear-right CW,
// 3 rear-left CCW, 4 front-left CW. Weights are typical: weigh your own parts.
import * as THREE from 'three';
import { planeSkin, bodySkin, wingSkin } from './plane-skin.js';

const D2R = Math.PI / 180;

// ---------------------------------------------------------------- Helpers ---
const COL = { yellow: 0xf1ab15, black: 0x323947, char: 0x464f62, grey: 0x646e82, metal: 0xb9bcc4, steel: 0x8b93a2,
              pcbGreen: 0x236645, pcbBlue: 0x2666cc, pcbBlack: 0x2a3140, gold: 0xd4ad52, red: 0xdc4444, white: 0xedeef2, rubber: 0x2b323f };
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.48, metalness: o.m ?? 0.14, ...(o.extra || {}) });

// A model is a list of named parts; each part is a group of meshes (for highlight).
function newModel() {
  const root = new THREE.Group(), parts = [];
  const part = (name, mass, count = 1) => { const g = new THREE.Group(); g.userData.partName = name; root.add(g); parts.push({ name, mass, count, g }); return g; };
  return { root, parts, part };
}
function add(g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true; mesh.receiveShadow = true;
  g.add(mesh); return mesh;
}
function roundedRect(w, d, r) {                     // a rounded rectangle Shape, centred
  const s = new THREE.Shape(), x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
// Name a mesh so the 3D inspector can say what it is when a part is taken apart
const piece = (m, name) => { m.userData.pieceName = name; return m; };
function circlePath(cx, cy, r) { const p = new THREE.Path(); p.absarc(cx, cy, r, 0, Math.PI * 2, true); return p; }
// Extrude a shape drawn in plan view (x, z) upwards by h; bottom at y = 0.
function slab(shape, h, bevel = 0) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 24 });
  geo.rotateX(Math.PI / 2); geo.translate(0, h, 0);     // shape y -> world z, extrusion -> up
  return geo;
}
function textSprite(text, { bg = 'rgba(14,15,18,.86)', fg = '#f1ab15', w = 256, h = 96, font = 'bold 44px Rajdhani, sans-serif' } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.beginPath(); x.roundRect(4, 4, w - 8, h - 8, 22); x.fill();
  x.strokeStyle = fg; x.lineWidth = 4; x.stroke();
  x.fillStyle = fg; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.renderOrder = 10; return sp;
}
function decal(text, w, h, { fg = '#f1ab15', bg = null, font = 'bold 64px Rajdhani, sans-serif' } = {}) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
  const x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); }
  x.fillStyle = fg; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, c.width / 2, c.height / 2);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.6 }));
  m.rotation.x = -Math.PI / 2; return m;
}

// ------------------------------------------------------------- F450 quad ---
function buildQuad(opts = {}) {
  const M = newModel(), R = 22.5;                      // centre to motor: F450 = 450 mm diagonal
  const yBot = 9.5, armH = 2.4, yTop = yBot + armH;    // bottom plate top, arms between the plates

  // Landing gear (common F450 add-on): two skids, four legs
  const gear = M.part('Landing gear (F450 kit)', 40);
  const legM = mat(COL.black, { r: 0.4 });
  for (const sx of [1, -1]) {
    add(gear, new THREE.CylinderGeometry(0.45, 0.45, 22, 14), legM, sx * 8.5, 0.45, 0, Math.PI / 2, 0, 0);
    for (const sz of [1, -1]) {
      const a = new THREE.Vector3(sx * 4.2, yBot - 0.2, sz * 4.2), b = new THREE.Vector3(sx * 8.5, 0.6, sz * 7.5);
      const leg = add(gear, new THREE.CylinderGeometry(0.4, 0.5, a.distanceTo(b), 12), legM);
      leg.position.copy(a).add(b).multiplyScalar(0.5);
      leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    }
  }

  // Frame: PCB bottom plate (power distribution), top plate, four tapered arms
  const frame = M.part('F450 frame: plates + 4 arms', 282);
  const bot = roundedRect(12.5, 12.5, 2.2);
  bot.holes.push(circlePath(0, 0, 1.6), circlePath(3.4, 0, 0.9), circlePath(-3.4, 0, 0.9), circlePath(0, 3.4, 0.9), circlePath(0, -3.4, 0.9));
  add(frame, slab(bot, 0.16), mat(COL.pcbGreen, { r: 0.45 }), 0, yBot - 0.16, 0);
  // gold solder pads at each arm (ESC +/−) and the battery pads
  const padM = mat(COL.gold, { r: 0.3, m: 0.8 });
  for (const [dx, dz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) for (const k of [0, 1])
    add(frame, new THREE.BoxGeometry(0.9, 0.04, 0.55), padM, dx * (3.9 + k * 0.9), yBot + 0.01, dz * (3.9 - k * 0.9), 0, Math.atan2(dx, dz), 0);
  add(frame, new THREE.BoxGeometry(1.4, 0.04, 0.7), padM, 0.9, yBot + 0.01, -5.2);
  add(frame, new THREE.BoxGeometry(1.4, 0.04, 0.7), padM, -0.9, yBot + 0.01, -5.2);
  const top = roundedRect(11, 11, 2);
  top.holes.push(circlePath(0, 0, 2.2), circlePath(2.9, 2.9, 0.8), circlePath(-2.9, 2.9, 0.8), circlePath(2.9, -2.9, 0.8), circlePath(-2.9, -2.9, 0.8));
  add(frame, slab(top, 0.2), mat(COL.char, { r: 0.5 }), 0, yTop, 0);

  // Arms: wide at the body, narrower towards the round motor mount, lightening holes.
  const armShape = (() => {
    const s = new THREE.Shape(), r0 = 3.8, r1 = R, w0 = 1.9, w1 = 1.15, pad = 1.75;
    s.moveTo(r0, -w0); s.lineTo(r1 - 1.2, -w1); s.absarc(r1, 0, pad, Math.PI + 0.75, Math.PI - 0.75 + 2 * Math.PI, false);
    s.lineTo(r1 - 1.2, w1); s.lineTo(r0, w0); s.lineTo(r0, -w0);
    for (const [cx, r] of [[8.5, 0.95], [12.2, 0.8], [15.6, 0.65]]) s.holes.push(circlePath(cx, 0, r));
    s.holes.push(circlePath(r1, 0, 0.45));
    for (const a of [45, 135, 225, 315]) s.holes.push(circlePath(r1 + Math.cos(a * D2R) * 0.95, Math.sin(a * D2R) * 0.95, 0.14));
    return s;
  })();
  const armGeo = slab(armShape, armH, 0.12);
  const MOTORS = [[1, 'front-right', -1, 1, 'ccw'], [2, 'rear-right', -1, -1, 'cw'], [3, 'rear-left', 1, -1, 'ccw'], [4, 'front-left', 1, 1, 'cw']];
  for (const [n, , dx, dz] of MOTORS) {
    const front = dz > 0, phi = Math.atan2(-dz, dx);          // rotate +x onto the arm direction
    const arm = add(frame, armGeo, mat(front ? COL.yellow : COL.black, { r: 0.6 }), 0, yBot, 0);
    arm.rotation.y = phi;
    arm.userData.arm = n;
  }

  // Motors, props, ESCs, spin arrows, number labels
  const propBladeGeo = (() => {
    const s = new THREE.Shape();                                 // planform: root -> tip along +x
    s.moveTo(0.6, -0.35); s.bezierCurveTo(3.5, -1.25, 8.5, -1.0, 12.4, -0.35); s.quadraticCurveTo(12.9, 0, 12.4, 0.3);
    s.bezierCurveTo(8.5, 0.75, 3.5, 0.9, 0.6, 0.35); s.lineTo(0.6, -0.35);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false, curveSegments: 20 });
    g.rotateX(Math.PI / 2); return g;
  })();
  for (const [n, where, dx, dz, spin] of MOTORS) {
    const u = new THREE.Vector3(dx, 0, dz).normalize(), p = u.clone().multiplyScalar(R), y0 = yTop + 0.1;
    const motor = M.part(`Motor ${n} (${where}, ${spin.toUpperCase()})`, 55);
    add(motor, new THREE.CylinderGeometry(1.4, 1.45, 0.45, 32), mat(COL.black, { r: 0.4, m: 0.4 }), p.x, y0 + 0.22, p.z);           // base
    add(motor, new THREE.CylinderGeometry(1.25, 1.25, 0.7, 32), mat(0x8a5a2a, { r: 0.5, m: 0.6 }), p.x, y0 + 0.8, p.z);           // copper windings
    add(motor, new THREE.CylinderGeometry(1.42, 1.42, 1.3, 40, 1, true), mat(COL.metal, { r: 0.25, m: 0.9, extra: { side: THREE.DoubleSide } }), p.x, y0 + 1.25, p.z);   // bell
    add(motor, new THREE.CylinderGeometry(1.42, 1.3, 0.25, 40), mat(COL.char, { r: 0.35, m: 0.7 }), p.x, y0 + 2.0, p.z);            // bell top
    add(motor, new THREE.CylinderGeometry(0.16, 0.16, 1.6, 12), mat(COL.metal, { r: 0.2, m: 1 }), p.x, y0 + 2.6, p.z);           // shaft
    motor.userData.motor = n;

    const prop = M.part(`Propeller ${n} (${spin.toUpperCase()}, 10×4.5)`, 10);
    const yP = y0 + 2.45, bladeM = mat(dz > 0 ? COL.yellow : COL.grey, { r: 0.45, extra: { side: THREE.DoubleSide } });
    const hub = new THREE.Group(); hub.position.set(p.x, yP, p.z); hub.rotation.y = n * 0.9; prop.add(hub);
    const pitch = (spin === 'cw' ? -1 : 1) * 12 * D2R;
    for (const k of [0, 1]) {
      const b = add(hub, propBladeGeo, bladeM, 0, 0, 0); b.rotation.set(pitch, k * Math.PI, 0, 'YXZ');
    }
    add(hub, new THREE.CylinderGeometry(0.75, 0.75, 0.55, 24), mat(COL.char, { r: 0.4 }), 0, 0, 0);
    add(prop, new THREE.ConeGeometry(0.5, 0.8, 20), mat(COL.metal, { r: 0.2, m: 1 }), p.x, yP + 0.65, p.z);               // prop nut

    // ESC under the arm, in heat shrink
    const e = M.part(`ESC ${n} (30 A)`, 25);
    const ep = u.clone().multiplyScalar(11.5);
    add(e, new THREE.BoxGeometry(4.6, 0.8, 2.1), mat(0x2b5fc0, { r: 0.35 }), ep.x, yBot - 0.6, ep.z, 0, Math.atan2(-dz, dx), 0);

    // Spin arrow above the prop + number label
    const arrow = new THREE.Group(), ar = 5.2, arc = 4.3, arM = mat(COL.yellow, { r: 0.4, extra: { side: THREE.DoubleSide, emissive: 0x3a2800 } });
    const tor = new THREE.Mesh(new THREE.TorusGeometry(ar, 0.17, 8, 48, arc), arM); tor.rotation.x = Math.PI / 2; arrow.add(tor);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.4, 16), arM);
    head.position.set(ar * Math.cos(arc), 0, ar * Math.sin(arc));
    head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-Math.sin(arc), 0, Math.cos(arc)));
    arrow.add(head);
    // The arc runs clockwise as seen from above; mirror it for counter-clockwise.
    if (spin === 'ccw') arrow.scale.z = -1;
    arrow.position.set(p.x, yP + 1.6, p.z);
    arrow.userData.helper = true;
    M.root.add(arrow);
    const label = textSprite(`${n} · ${spin.toUpperCase()}`);
    label.position.set(p.x, yP + 5.5, p.z); label.scale.set(5.6, 2.1, 1); label.userData.helper = true;
    M.root.add(label);
  }

  // Battery under the bottom plate, with a strap
  const bat = M.part('Battery 3S 3300 mAh', 270);
  const batShape = roundedRect(4.4, 13.5, 0.5);
  add(bat, slab(batShape, 2.9, 0.15), mat(COL.yellow, { r: 0.5 }), 0, yBot - 3.4, 0);
  add(bat, new THREE.BoxGeometry(4.5, 3.0, 2.2), mat(COL.black, { r: 0.5 }), 0, yBot - 1.9, -5.6);
  const lbl = decal('3S 11.1V', 3.6, 3.2, { fg: '#16171b', font: 'bold 120px Rajdhani, sans-serif' }); lbl.position.set(0, yBot - 0.32, 1.8); lbl.rotation.z = Math.PI / 2; bat.add(lbl);
  const strap = M.part('Battery strap, wires, ties', 30);
  for (const z of [-3.2, 3.2]) add(strap, new THREE.TorusGeometry(2.55, 0.12, 6, 4, Math.PI * 2), mat(COL.black, { r: 0.8 }), 0, yBot - 1.95, z, 0, 0, Math.PI / 4);
  add(strap, new THREE.CylinderGeometry(0.22, 0.22, 6, 8), mat(COL.red), 1.0, yBot - 2.0, -8.6, Math.PI / 2, 0, 0);
  add(strap, new THREE.CylinderGeometry(0.22, 0.22, 6, 8), mat(COL.black), -1.0, yBot - 2.0, -8.6, Math.PI / 2, 0, 0);

  // Power module + XT60 behind the battery
  const pm = M.part('Power module (5 V for the FC + receiver; battery read by the FC\'s 33k/10k divider)', 15);
  add(pm, new THREE.BoxGeometry(2.4, 0.9, 3.0), mat(COL.pcbBlue, { r: 0.4 }), 0, yBot - 0.7, -7.3);
  add(pm, new THREE.BoxGeometry(1.6, 0.8, 1.2), mat(COL.yellow, { r: 0.5 }), 0, yBot - 2.0, -11.3);

  // Flight controller on the top plate: perfboard, ESP32 DevKit, MPU-6050 at the centre
  const fc = M.part('Flight controller: ESP32 on perfboard', 18);
  const yT = yTop + 0.2;
  for (const [x, z] of [[2.6, 2.6], [-2.6, 2.6], [2.6, -2.6], [-2.6, -2.6]])
    piece(add(fc, new THREE.CylinderGeometry(0.22, 0.22, 0.9, 10), mat(COL.metal, { m: 0.9, r: 0.3 }), x, yT + 0.45, z), 'M3 nylon standoff (soft mount)');
  piece(add(fc, new THREE.BoxGeometry(6.2, 0.16, 6.2), mat(0x3d5a3a, { r: 0.6 }), 0, yT + 0.95, 0), 'Perfboard (wiring + headers)');
  piece(add(fc, new THREE.BoxGeometry(2.8, 0.16, 5.2), mat(COL.pcbBlack, { r: 0.5 }), 1.4, yT + 1.35, 0.3), 'ESP32 DevKit board');
  piece(add(fc, new THREE.BoxGeometry(1.6, 0.32, 1.8), mat(COL.metal, { r: 0.3, m: 0.9 }), 1.4, yT + 1.55, 1.6), 'ESP32-WROOM module (shield can)');
  piece(add(fc, new THREE.BoxGeometry(1.6, 0.05, 0.6), mat(COL.gold, { m: 0.8, r: 0.3 }), 1.4, yT + 1.44, 2.7), 'PCB antenna');
  piece(add(fc, new THREE.BoxGeometry(0.8, 0.28, 0.9), mat(COL.metal, { r: 0.3, m: 0.9 }), 1.4, yT + 1.54, -2.0), 'USB port (upload + bench test)');
  const mpu = M.part('MPU-6050 (center, on foam)', 3);
  add(mpu, new THREE.BoxGeometry(1.6, 0.3, 1.0), mat(0xd9d4c4, { r: 0.9 }), -1.6, yT + 1.15, 0);              // foam pad
  add(mpu, new THREE.BoxGeometry(1.6, 0.12, 2.1), mat(COL.pcbBlue, { r: 0.4 }), -1.6, yT + 1.36, 0);
  add(mpu, new THREE.BoxGeometry(0.4, 0.08, 0.4), mat(COL.black), -1.6, yT + 1.46, 0);
  const fwd = decal('▲', 0.8, 0.8, { fg: '#ffffff', font: 'bold 300px sans-serif' }); fwd.position.set(-1.6, yT + 1.43, 0.7); mpu.add(fwd);

  // Barometer under foam, buzzer, status light, optional OLED
  const baro = M.part('Barometer BMP280 (under foam)', 2);
  add(baro, new THREE.BoxGeometry(1.5, 0.12, 1.2), mat(0x6c2a8a, { r: 0.4 }), -2.0, yT + 1.1, -2.2);
  add(baro, new THREE.BoxGeometry(1.8, 0.9, 1.5), mat(0xd9d4c4, { r: 0.95, extra: { transparent: true, opacity: 0.55 } }), -2.0, yT + 1.6, -2.2);
  const buz = M.part('Buzzer', 2);
  add(buz, new THREE.CylinderGeometry(0.6, 0.6, 0.8, 24), mat(COL.black, { r: 0.4 }), 3.6, yT + 0.4, -3.6);
  const sl = M.part('Status light (RGB LED)', 1);
  add(sl, new THREE.CylinderGeometry(0.32, 0.34, 0.25, 16), mat(COL.black, { r: 0.5 }), 3.6, yT + 0.12, 1.1);
  add(sl, new THREE.SphereGeometry(0.28, 16, 12), mat(0x34d36a, { r: 0.25, extra: { emissive: 0x1a9c45 } }), 3.6, yT + 0.35, 1.1);
  const oled = M.part('OLED 0.96" I²C (optional)', 3);
  add(oled, new THREE.BoxGeometry(2.5, 0.14, 2.3), mat(COL.pcbBlue, { r: 0.4 }), 0, yT + 0.16, 4.3);
  add(oled, new THREE.BoxGeometry(2.3, 0.12, 1.3), mat(0x162033, { r: 0.25 }), 0, yT + 0.28, 4.3);
  const qscr = decal('READY 12.4V', 2.1, 1.0, { fg: '#7ee6ff', bg: '#091420', font: 'bold 72px ui-monospace, monospace' });
  qscr.position.set(0, yT + 0.35, 4.3); oled.add(qscr);

  // Receiver: Arduino Nano + radio with antenna, on the top plate
  const rx = M.part('Receiver: Arduino Nano + nRF24', 12);
  piece(add(rx, new THREE.BoxGeometry(1.8, 0.18, 4.3), mat(0x2675bd, { r: 0.4 }), -3.8, yT + 0.12, -0.6), 'Arduino Nano (receiver firmware, PPM out on D2)');
  piece(add(rx, new THREE.BoxGeometry(1.5, 0.15, 2.9), mat(0x28593d, { r: 0.45 }), -3.8, yT + 0.12, 3.0), 'nRF24L01 radio module');
  piece(add(rx, new THREE.CylinderGeometry(0.22, 0.28, 6, 12), mat(COL.black, { r: 0.4 }), -4.5, yT + 3.2, 3.7, -0.25, 0, 0.35), '2.4 GHz antenna');
  

  // GPS + compass on a folding mast at the back
  const gps = M.part('GPS M8N + compass on mast', 30);
  add(gps, new THREE.BoxGeometry(1.4, 0.6, 1.4), mat(COL.black, { r: 0.45 }), 0, yT + 0.3, -4.1);
  add(gps, new THREE.CylinderGeometry(0.3, 0.3, 11, 12), mat(COL.steel, { r: 0.3, m: 0.9 }), 0, yT + 6.1, -4.1);
  add(gps, new THREE.CylinderGeometry(2.9, 3.1, 1.2, 40), mat(0x3d4452, { r: 0.42 }), 0, yT + 12.0, -4.1);
  const gl = decal('▲ GPS', 3.6, 1.6, { fg: '#f1ab15', font: 'bold 120px Rajdhani, sans-serif' }); gl.position.set(0, yT + 12.62, -4.1); gps.add(gl);

  // Nose marker (which way is front)
  const nose = textSprite('FRONT ▲', { w: 300, fg: '#ffffff' }); nose.position.set(0, yTop + 1.2, 16.5); nose.scale.set(6.4, 2.1, 1); nose.userData.helper = true; M.root.add(nose);
  return M;
}

// --------------------------------------------------------- Transmitter ---
// Lying on a table, face up; the near side (+z) is where your hands are.
function buildTransmitter(opts = {}) {
  const M = newModel(), H = 3.4;
  // Plan view outline: body with two grips towards you. k scales it (k < 1 = the inner wall line).
  const outline = (t, k = 1) => {
    const P = (x, z) => [x * k, z * k + (1 - k) * 1.0];
    const nx = k < 1 ? 5.4 : 4.4, gx = k < 1 ? 6.2 : 5.6, gz = k < 1 ? 6.9 : 7.6;   // the inner line keeps clear of the notch (it crossed the outer one there)
    t.moveTo(...P(-8.5, -5.2)); t.lineTo(...P(8.5, -5.2)); t.quadraticCurveTo(...P(10.2, -5.2), ...P(10.2, -3.2));
    t.lineTo(...P(10.2, 3.4)); t.quadraticCurveTo(...P(10.2, 6.6), ...P(7.6, 7.2)); t.quadraticCurveTo(...P(gx, gz), ...P(nx, 5.8));
    t.lineTo(...P(-nx, 5.8)); t.quadraticCurveTo(...P(-gx, gz), ...P(-7.6, 7.2)); t.quadraticCurveTo(...P(-10.2, 6.6), ...P(-10.2, 3.4));
    t.lineTo(...P(-10.2, -3.2)); t.quadraticCurveTo(...P(-10.2, -5.2), ...P(-8.5, -5.2));
    return t;
  };
  const shell = outline(new THREE.Shape());
  const ring = () => { const r = outline(new THREE.Shape()); r.holes.push(outline(new THREE.Path(), 0.9)); return r; };
  const caseM = mat(0x3b4354, { r: 0.48 }), yJoin = 1.9;
  // The case is two halves, like the real one: a tray holding the electronics and a lid carrying the controls.
  // Explode lifts the lid (and everything mounted on it) straight up, so you can see inside.
  const lift = g => { g.userData.explode = { dir: [0, 1, 0], mul: 1.7 }; return g; };
  const tray = M.part('Case bottom (tray)', 70);
  tray.userData.explode = { dir: [0, -1, 0], mul: 0.25 };
  add(tray, slab(shell, 0.4, 0.2), caseM, 0, 0, 0);
  add(tray, slab(ring(), yJoin - 0.4), caseM, 0, 0.4, 0);
  const body = lift(M.part('Case top (lid with the controls)', 50));
  add(body, slab(ring(), H - yJoin), caseM, 0, yJoin, 0);
  add(body, slab(shell, 0.5, 0.1), caseM, 0, H, 0);
  const face = roundedRect(15.8, 8.4, 1.6);
  add(body, slab(face, 0.14), mat(0x4e586d, { r: 0.4 }), 0, H + 0.6, -0.4);
  const logo = decal('HANGAR-X', 5.4, 1.1); logo.position.set(0, H + 0.76, -3.6); body.add(logo);

  // Sticks: RJ1313T-55JB 5 kΩ thumbsticks (what's in the schematic and the parts list), Mode 2.
  // The pilot holds it from +z, so -x is the pilot's LEFT: throttle/yaw left, roll/pitch right.
  const yF = H + 0.74;
  for (const [sx, name] of [[-1, 'Left thumbstick: throttle / yaw (GPIO 33 / 32)'], [1, 'Right thumbstick: roll / pitch (GPIO 36 / 39)']]) {
    const g = lift(M.part(name, 6));
    const cx = sx * 5.0, cz = 0.4;
    add(g, new THREE.CylinderGeometry(1.55, 1.55, 0.06, 40), mat(0x161a22, { r: 0.8 }), cx, yF - 0.02, cz);                 // opening in the lid
    add(g, new THREE.BoxGeometry(2.0, 0.55, 2.0), mat(0x2a2f38, { r: 0.6 }), cx, yF + 0.2, cz);                              // the module's housing
    add(g, new THREE.SphereGeometry(0.85, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x3a404b, { r: 0.5 }), cx, yF + 0.45, cz);   // gimbal dome
    add(g, new THREE.CylinderGeometry(0.22, 0.25, 0.7, 12), mat(0x2a2f38, { r: 0.5 }), cx, yF + 1.1, cz);                    // short stem
    add(g, new THREE.CylinderGeometry(1.05, 0.95, 0.42, 32), mat(0x1d2129, { r: 0.85 }), cx, yF + 1.55, cz);                 // rubber thumb cap
    add(g, new THREE.TorusGeometry(0.98, 0.06, 8, 32), mat(COL.yellow, { r: 0.4 }), cx, yF + 1.76, cz, Math.PI / 2, 0, 0);
  }

  // Toggle switches on the far shoulders
  for (const [x, name, cap] of [[7.2, 'Arm switch', COL.red], [-7.2, 'Mode switch (3-pos)', COL.white], [-5.6, 'Aux switch (3-pos)', COL.yellow]]) {
    const s = lift(M.part(name, 3));
    add(s, new THREE.CylinderGeometry(0.45, 0.45, 0.25, 6), mat(COL.metal, { r: 0.3, m: 0.9 }), x, H + 0.72, -4.2);
    add(s, new THREE.CylinderGeometry(0.12, 0.16, 1.5, 10), mat(COL.metal, { r: 0.2, m: 1 }), x, H + 1.5, -4.45, -0.35, 0, 0);
    add(s, new THREE.SphereGeometry(0.25, 14, 10), mat(cap, { r: 0.4 }), x, H + 2.2, -4.72);
  }

  // Antenna at the back right (as the pilot holds it)
  const ant = lift(M.part('nRF24 PA+LNA antenna', 8));
  add(ant, new THREE.BoxGeometry(1.3, 1.1, 1.1), mat(COL.char, { r: 0.45 }), 8.6, H + 0.9, -4.6);
  const stick = new THREE.Group(); stick.position.set(8.6, H + 1.3, -4.6); stick.rotation.set(-0.35, 0, -0.18); ant.add(stick);
  add(stick, new THREE.CylinderGeometry(0.33, 0.42, 9.5, 16), mat(0x2f3644, { r: 0.38 }), 0, 4.8, 0);
  add(stick, new THREE.CylinderGeometry(0.36, 0.36, 0.3, 16), mat(COL.yellow, { r: 0.4 }), 0, 9.4, 0);
  

  // Power slider, status LED, speaker grille (buzzer), optional OLED screen
  const pw = lift(M.part('Power switch', 2));
  add(pw, new THREE.BoxGeometry(2.0, 0.08, 0.7), mat(0x222834), 0, yF + 0.0, 2.6);
  add(pw, new THREE.BoxGeometry(0.7, 0.35, 0.5), mat(COL.yellow, { r: 0.4 }), -0.4, yF + 0.17, 2.6);
  const led = lift(M.part('Status light (RGB: red GPIO 21, green GPIO 22)', 1));
  add(led, new THREE.SphereGeometry(0.22, 14, 10), mat(0x34d36a, { r: 0.3, extra: { emissive: 0x1a9c45 } }), 1.6, yF + 0.1, 2.6);
  const bz = lift(M.part('Buzzer (GPIO 27, through an NPN)', 1));
  for (let i = 0; i < 4; i++) add(bz, new THREE.BoxGeometry(1.6, 0.05, 0.12), mat(0x222834), 0, yF + 0.02, -2.5 + i * 0.32);
  const txOled = lift(M.part('OLED 0.96" I²C (optional)', 3));
  add(txOled, new THREE.BoxGeometry(2.9, 0.14, 2.2), mat(COL.pcbBlue, { r: 0.4 }), 0, yF + 0.08, 0.2);
  add(txOled, new THREE.BoxGeometry(2.6, 0.10, 1.5), mat(0x162033, { r: 0.25 }), 0, yF + 0.18, 0.2);
  const tscr = decal('TX 99%  RX 99%', 2.4, 1.2, { fg: '#7ee6ff', bg: '#091420', font: 'bold 64px ui-monospace, monospace' });
  tscr.position.set(0, yF + 0.24, 0.2); txOled.add(tscr);

  // Fingerprint sensor (pilot lock) and tag reader (aircraft tags): both optional, both on the lid
  const fin = lift(M.part('Fingerprint sensor: pilot lock (GPIO 34 / 2, optional)', 20));
  piece(add(fin, new THREE.BoxGeometry(4.4, 1.3, 2.0), mat(0x1b1d22, { r: 0.55 }), 0, H - 0.1, 4.7), 'Fingerprint sensor body (under the lid)');
  piece(add(fin, new THREE.BoxGeometry(2.0, 0.12, 1.8), mat(COL.metal, { r: 0.3, m: 0.9 }), 0, H + 0.7, 4.7), 'Metal rim');
  piece(add(fin, new THREE.BoxGeometry(1.6, 0.1, 1.45), mat(0x0c1a2b, { r: 0.12, extra: { emissive: 0x0b3a5c } }), 0, H + 0.76, 4.7), 'Glass: touch here to unlock');
  const tagR = lift(M.part('Tag reader RC522: aircraft tags (GPIO 12, inside, under the logo)', 9));
  tagR.userData.explode = { dir: [0, 1, 0], mul: 1.3 };
  piece(add(tagR, new THREE.BoxGeometry(6.0, 0.16, 4.0), mat(COL.pcbBlue, { r: 0.45 }), 0, H - 0.25, -2.7), 'RC522 board');
  const loops = [3.4, 3.16, 2.92].map(w => {                           // the antenna loop faces the lid
    const sq = roundedRect(w, w, 0.2); sq.holes.push(new THREE.Path(roundedRect(w - 0.14, w - 0.14, 0.15).getPoints())); return sq;
  });
  piece(add(tagR, slab(loops, 0.04), mat(COL.gold, { m: 0.8, r: 0.3 }), -0.9, H - 0.17, -2.7), 'Antenna loop: hold the tag over it');
  piece(add(tagR, new THREE.BoxGeometry(0.5, 0.12, 0.5), mat(COL.black, { r: 0.5 }), 1.7, H - 0.12, -2.7), 'MFRC522 chip');
  piece(add(tagR, new THREE.BoxGeometry(0.25, 0.6, 2.0), mat(COL.gold, { m: 0.8, r: 0.3 }), 2.75, H - 0.55, -2.7), '8 pins (IRQ not used)');

  // Inside the tray: ESP32 DevKit, radio on its 3.3 V adapter, 4×AA holder, wiring.
  // Each piece is named, so a part taken apart (Explode with it selected) says what you're looking at.
  const yIn = 0.4;
  const esp = M.part('ESP32 DevKit (inside)', 10);
  esp.userData.explode = { dir: [0, 1, 0], mul: 0.9 };
  piece(add(esp, new THREE.BoxGeometry(5.2, 0.16, 2.8), mat(COL.pcbBlack, { r: 0.5 }), 2.6, yIn + 1.1, -2.6), 'ESP32 DevKit board');
  piece(add(esp, new THREE.BoxGeometry(1.8, 0.32, 1.6), mat(COL.metal, { r: 0.3, m: 0.9 }), 3.9, yIn + 1.35, -2.6), 'ESP32-WROOM module (shield can)');
  piece(add(esp, new THREE.BoxGeometry(0.6, 0.05, 1.6), mat(COL.gold, { m: 0.8, r: 0.3 }), 5.0, yIn + 1.22, -2.6), 'PCB antenna (Bluetooth to the app)');
  piece(add(esp, new THREE.BoxGeometry(0.8, 0.3, 0.9), mat(COL.metal, { r: 0.3, m: 0.9 }), 0.15, yIn + 1.33, -2.6), 'USB port (upload + bench test)');
  for (const z of [-3.85, -1.35]) piece(add(esp, new THREE.BoxGeometry(4.8, 0.85, 0.25), mat(COL.black, { r: 0.6 }), 2.6, yIn + 0.6, z), 'Pin headers (2 × 15)');
  const rad = M.part('nRF24 PA+LNA + 3.3 V adapter (inside)', 8);
  rad.userData.explode = { dir: [0, 1, 0], mul: 1.15 };
  piece(add(rad, new THREE.BoxGeometry(2.6, 0.16, 2.4), mat(COL.pcbBlack, { r: 0.5 }), -6.6, yIn + 0.9, -2.8), 'nRF adapter board (3.3 V regulator)');
  piece(add(rad, new THREE.BoxGeometry(0.7, 0.25, 0.5), mat(COL.black, { r: 0.5 }), -6.0, yIn + 1.08, -2.0), 'AMS1117 3.3 V regulator');
  piece(add(rad, new THREE.CylinderGeometry(0.35, 0.35, 0.7, 16), mat(0x1d2330, { r: 0.4 }), -7.5, yIn + 1.33, -1.9), 'C1 100 µF capacitor');
  piece(add(rad, new THREE.BoxGeometry(1.6, 0.14, 4.0), mat(COL.pcbGreen, { r: 0.45 }), -6.6, yIn + 1.1, -3.4), 'nRF24L01 PA+LNA module');
  piece(add(rad, new THREE.BoxGeometry(0.9, 0.2, 1.1), mat(COL.metal, { r: 0.3, m: 0.9 }), -6.6, yIn + 1.27, -3.2), 'PA+LNA amplifier (shield)');
  piece(add(rad, new THREE.CylinderGeometry(0.22, 0.22, 0.9, 12), mat(COL.gold, { m: 0.8, r: 0.3 }), -7.6, yIn + 1.2, -4.6, Math.PI / 2, 0, 0), 'SMA antenna connector');
  const bat = M.part('4×AA battery holder (inside, 4.8–6 V)', 95);
  bat.userData.explode = { dir: [0, 1, 0], mul: 0.45 };
  piece(add(bat, new THREE.BoxGeometry(5.6, 0.25, 6.0), mat(0x1b1f27, { r: 0.7 }), 0, yIn + 0.12, 2.5), 'Battery holder (4×AA, series)');
  for (let i = 0; i < 4; i++) {
    const z = 0.35 + i * 1.45;
    piece(add(bat, new THREE.CylinderGeometry(0.7, 0.7, 4.9, 24), mat(i % 2 ? 0x2f6b3f : 0x2a5f87, { r: 0.35, m: 0.3 }), 0, yIn + 0.95, z, 0, 0, Math.PI / 2), `AA cell ${i + 1}`);
    piece(add(bat, new THREE.CylinderGeometry(0.3, 0.3, 0.15, 14), mat(COL.metal, { r: 0.25, m: 0.95 }), (i % 2 ? -1 : 1) * 2.5, yIn + 0.95, z, 0, 0, Math.PI / 2), 'Cell + terminal');
  }
  const wire = pts => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 24, 0.09, 8);
  piece(add(bat, wire([[2.6, yIn + 0.5, 0.3], [3.2, yIn + 1.6, -0.4], [2.0, yIn + 1.5, -1.3]]), mat(COL.red, { r: 0.5 })), 'Battery + to power switch / VIN');
  piece(add(bat, wire([[2.8, yIn + 0.5, 0.5], [3.6, yIn + 1.4, -0.4], [2.6, yIn + 1.3, -1.3]]), mat(0x15181e, { r: 0.5 })), 'Battery − to GND');
  return M;
}


// ----------------------------------------------- Cessna 172 & DA-40 planes ---
// Detailed aerospace lofted 3D models for Project-C (plane flight controller + the same rc-link-new rx_ppm receiver).
// Units: cm. Axes: nose = +z, up = +y, wing right = -x. Airframe exterior shells are
// tagged userData.shell = true so X-ray lets you inspect the battery, ESC, Nano, radio & servos.

// NACA 4-digit closed airfoil loop (t = thickness, m = camber, p = max camber pos).
// Points run TE -> upper surface -> LE -> lower surface -> TE (normalized x in 0..1).
function nacaAirfoil(t = 0.12, m = 0.02, p = 0.4, n = 18) {
  const xs = [];
  for (let i = 0; i <= n; i++) xs.push(0.5 * (1 - Math.cos(Math.PI * i / n)));
  const evalPt = x => {
    const yt = 5 * t * (0.2969 * Math.sqrt(Math.max(0, x)) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4);
    const yc = m === 0 ? 0 : x < p ? (m / (p * p)) * (2 * p * x - x * x) : (m / ((1 - p) ** 2)) * (1 - 2 * p + 2 * p * x - x * x);
    return [yc + yt, yc - yt];
  };
  const loop = [];
  for (let i = n; i >= 0; i--) loop.push([xs[i], evalPt(xs[i])[0]]);
  for (let i = 1; i < n; i++) loop.push([xs[i], evalPt(xs[i])[1]]);
  return loop;
}

// Loft closed rings of [x, y, z] vertices into an outward-wound watertight BufferGeometry.
// Flip = true reverses winding when ring-to-ring sweep runs opposite to right-hand outward rule.
function loftRings(rings, { capStart = true, capEnd = true, flip = false } = {}) {
  const n = rings[0].length, pos = [], idx = [];
  for (const r of rings) for (const v of r) pos.push(v[0], v[1], v[2]);
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < n; j++) {
      const a = i * n + j, b = i * n + (j + 1) % n, c = (i + 1) * n + j, d = (i + 1) * n + (j + 1) % n;
      if (flip) idx.push(a, b, c, b, d, c);
      else idx.push(a, c, b, b, c, d);
    }
  }
  const addCap = (s, reverse) => {
    const r = rings[s];
    let cx = 0, cy = 0, cz = 0;
    for (const v of r) { cx += v[0]; cy += v[1]; cz += v[2]; }
    const ci = pos.length / 3;
    pos.push(cx / n, cy / n, cz / n);
    for (let j = 0; j < n; j++) {
      const a = s * n + j, b = s * n + (j + 1) % n;
      if (reverse) idx.push(ci, b, a);
      else idx.push(ci, a, b);
    }
  };
  if (capStart) addCap(0, flip);
  if (capEnd) addCap(rings.length - 1, !flip);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Smooth cubic Catmull-Rom resample along a list of numeric station rows.
function densifyStations(rows, subdiv = 3) {
  const out = [];
  const catmull = (p0, p1, p2, p3, t) => {
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  };
  for (let i = 0; i < rows.length - 1; i++) {
    const r0 = rows[Math.max(0, i - 1)], r1 = rows[i], r2 = rows[i + 1], r3 = rows[Math.min(rows.length - 1, i + 2)];
    for (let k = 0; k < subdiv; k++) {
      const t = k / subdiv;
      out.push(r1.map((_, c) => catmull(r0[c], r1[c], r2[c], r3[c], t)));
    }
  }
  out.push(rows[rows.length - 1]);
  return out;
}

// Superellipse fuselage ring at station [z, yc, hw, ht, hb, eTop, eBot].
function fuseRing([z, yc, hw, ht, hb, eTop = 2.0, eBot = 2.0], segs = 32) {
  const ring = [];
  for (let i = 0; i < segs; i++) {
    const a = (2 * Math.PI * i) / segs, cs = Math.cos(a), sn = Math.sin(a);
    const e = sn >= 0 ? eTop : eBot;
    const h = sn >= 0 ? ht : hb;
    ring.push([
      hw * Math.sign(cs) * Math.abs(cs) ** (2 / e),
      yc + h * Math.sign(sn) * Math.abs(sn) ** (2 / e),
      z,
    ]);
  }
  return ring;
}

// Aerodynamic ogive spinner mesh pointing along +z (base at z = 0, tip at z = len).
function ogiveSpinnerGeo(rBase, len) {
  const pts = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const r = Math.max(0.001, rBase * Math.pow(1 - t, 0.58));
    pts.push(new THREE.Vector2(r, t * len));
  }
  const g = new THREE.LatheGeometry(pts, 32);
  g.rotateX(Math.PI / 2);
  return g;
}

// Aerodynamic teardrop wheel pant fairing (length along z, bottom flat skirt trim).
function wheelPantGeo(w, h, len) {
  const pts = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    // Teardrop: fuller forward (+z -> t near 0.65), tapering smoothly aft (t -> 0)
    const env = Math.max(0.001, 1.16 * Math.pow(t, 0.72) * Math.sqrt(Math.max(0, 1 - Math.pow(t, 3.2))));
    pts.push(new THREE.Vector2(env * 0.5, (t - 0.55) * len));
  }
  const g = new THREE.LatheGeometry(pts, 24);
  g.rotateX(Math.PI / 2);
  g.scale(w, h, 1);
  return g;
}

// Sculpted twisted cambered propeller blade along +y (axis forward +z).
function buildPropBladeGeo(radius, maxChord, pitchRootDeg = 28, pitchTipDeg = 12, tStart = 0.10, tEnd = 1.00) {
  const af = nacaAirfoil(0.14, 0.03, 0.35, 10);
  const secs = [];
  const all = [
    [0.10, 0.24], [0.22, 0.78], [0.40, 1.00], [0.62, 0.94],
    [0.82, 0.76], [0.89, 0.62], [0.95, 0.46], [1.00, 0.14],
  ];
  const stations = all.filter(([fR]) => fR >= tStart - 1e-4 && fR <= tEnd + 1e-4);
  for (const [fR, fC] of stations) {
    const y = fR * radius, c = maxChord * fC;
    const tw = (pitchRootDeg + (pitchTipDeg - pitchRootDeg) * fR) * D2R;
    const ct = Math.cos(tw), st = Math.sin(tw);
    secs.push(af.map(([xc, yc]) => {
      const px = (0.35 - xc) * c, py = yc * c;
      return [px * ct - py * st, y, px * st + py * ct];
    }));
  }
  return loftRings(secs, { flip: true });
}

// Build a NACA wing half along side sx (-1 right, +1 left) from arbitrary spanwise stations:
// each station is [distAbs, yOff, zLE, chord, bankDeg, airfoil]
function wingHalfGeo(stations, sx, capRoot = true) {
  const secs = stations.map(([s, yOff, zLE, c, bankDeg, af]) => {
    const bk = bankDeg * D2R, cb = Math.cos(bk), sb = Math.sin(bk);
    // Airfoil runs TE -> upper -> LE -> lower -> TE: when sx < 0 (toward -x), ring runs +z -> +y -> -z on top,
    // wait: flip ensures outward +y normal on top regardless of side!
    return af.map(([xc, yc]) => {
      const localN = yc * c;
      const lx = sx * s - sx * localN * sb;
      const ly = yOff + localN * cb;
      const lz = zLE - xc * c;
      return [lx, ly, lz];
    });
  });
  return loftRings(secs, { capStart: capRoot, capEnd: true, flip: sx > 0 });
}

// Build a contoured NACA horizontal tailplane (full span left + right).
function horizTailGeo(span, rootC, tipC, sweepZ, zLE, y0, af) {
  const half = span / 2;
  const secs = [
    [-half, y0, zLE - sweepZ, tipC], [-half * 0.5, y0, zLE - sweepZ * 0.5, rootC * (1 + tipC / rootC) * 0.5],
    [0, y0, zLE, rootC],
    [half * 0.5, y0, zLE - sweepZ * 0.5, rootC * (1 + tipC / rootC) * 0.5], [half, y0, zLE - sweepZ, tipC],
  ].map(([x, y, zle, c]) => af.map(([xc, yc]) => [x, y + yc * c, zle - xc * c]));
  return loftRings(secs, { flip: true });
}

// Build a vertical fin with NACA 0009 airfoil profile + dorsal fillet from [zLE, zTE, y] rows.
function vertFinGeo(rows, af) {
  const secs = rows.map(([y, zLE, zTE]) => {
    const c = Math.max(0.5, zLE - zTE);
    return af.map(([xc, yc]) => [yc * c, y, zLE - xc * c]);
  });
  return loftRings(secs, { flip: false });
}

function buildPlane(kind, opts = {}) {
  const M = newModel(), isC = kind === 'cessna', shell = !!opts.xray;
  const shellM = (color, r = 0.42, m = 0.08) => mat(color, {
    r, m, extra: shell ? { transparent: true, opacity: 0.22, depthWrite: false } : {},
  });
  // the painted skin (plane-skin.js): windows, doors, stripes, registration
  const skin = planeSkin(isC ? 'cessna' : 'da40'), see = shell ? { transparent: true, opacity: 0.22, depthWrite: false } : {};
  const bodyM = new THREE.MeshStandardMaterial({ map: skin.body.map, roughnessMap: skin.body.fin, metalnessMap: skin.body.fin, bumpMap: skin.body.bump, bumpScale: 0.08, roughness: 1, metalness: 1, ...see });
  const wingM = new THREE.MeshStandardMaterial({ map: skin.wing.map, bumpMap: skin.wing.bump, bumpScale: 0.06, roughness: 0.32, metalness: 0.04, ...see });
  const rodAt = (p, a, b, r, m, r2 = r) => { const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), o = add(p, new THREE.CylinderGeometry(r2, r, va.distanceTo(vb), 12), m); o.position.copy(va).add(vb).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize()); return o; };
  const dark = () => mat(0x14171c, { r: 0.75 }), chrome = () => mat(0xc9ced6, { r: 0.18, m: 0.95 });
  // nose: cooling inlets, exhaust pipe, landing light, aerials — the small things that make it an aircraft
  const details = (fuse, o) => {
    for (const sx of [-1, 1]) { add(fuse, new THREE.SphereGeometry(1, 18, 12), dark(), sx * o.inX, yThrust + 0.25, o.inZ).scale.set(1.25, 0.72, 0.5); add(fuse, new THREE.TorusGeometry(1, 0.13, 8, 26), mat(COL.white, { r: 0.3 }), sx * o.inX, yThrust + 0.25, o.inZ + 0.12).scale.set(1.3, 0.78, 1); }
    add(fuse, new THREE.SphereGeometry(1, 16, 10), dark(), 0, yThrust - 2.7, o.inZ - 0.25).scale.set(1.5, 0.55, 0.5);
    rodAt(fuse, [-1.9, o.belly + 0.9, 26.6], [-2.1, o.belly - 0.9, 24.9], 0.34, mat(0x6f6257, { r: 0.45, m: 0.8 }));
    rodAt(fuse, [0.9, o.roof - 0.3, o.antZ], [0.9, o.roof + 2.4, o.antZ - 1.7], 0.13, mat(COL.white), 0.07);
    rodAt(fuse, [-0.9, o.belly + 0.4, 1], [-0.9, o.belly - 1.3, 0.2], 0.12, mat(COL.white), 0.06);
  };
  const tagShell = o => { o.userData.shell = true; if (shell) o.renderOrder = 2; return o; };
  const piv = (p, ctrl, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); g.userData.ctrl = ctrl; p.add(g); return g; };

  const afWingC = nacaAirfoil(0.12, 0.022, 0.40, 18);     // Cessna NACA 2412
  const afWingD = nacaAirfoil(0.13, 0.024, 0.42, 18);     // DA-40 laminar airfoil
  const afTail  = nacaAirfoil(0.09, 0.0, 0.35, 14);       // symmetric NACA 0009
  const yThrust = 14.5;

  if (isC) {
    // ======================== CESSNA 172 SKYHAWK ========================
    const fuse = M.part('Fuselage (Cessna 172 sculpted cabin + cowl)', 125);
    // One full-depth body from the cowling to the tail cone: the cabin reaches up to the wing, windows are in the skin
    const hullRaw = [
      [36.2, yThrust - .1, 2.30, 1.90, 2.60, 2.2, 2.2],   // behind the spinner
      [35.6, yThrust - .1, 3.95, 2.50, 3.70, 2.6, 2.5],   // blunt cowling face
      [33.5, yThrust - .1, 4.70, 2.95, 4.70, 2.7, 2.6],
      [28.5, yThrust - .1, 5.00, 3.25, 5.45, 2.7, 2.7],
      [23.4, yThrust - .1, 5.15, 3.50, 5.95, 2.7, 2.8],   // firewall, windshield base
      [19.0, yThrust - .1, 5.25, 5.15, 6.25, 2.8, 2.9],   // windshield
      [15.0, yThrust - .1, 5.35, 6.75, 6.40, 3.2, 3.0],   // meets the wing
      [ 8.0, yThrust - .1, 5.40, 6.95, 6.45, 3.4, 3.0],   // doors
      [ 1.0, yThrust - .1, 5.20, 6.85, 6.25, 3.3, 2.9],
      [-3.8, yThrust,      4.90, 6.40, 5.90, 3.0, 2.8],   // rear window starts
      [-11., yThrust + .2, 4.10, 3.95, 4.85, 2.5, 2.5],   // and ends on the tail cone
      [-20., yThrust + .6, 3.00, 2.75, 3.45, 2.2, 2.3],
      [-30., yThrust + 1.1, 1.90, 2.15, 2.20, 2.0, 2.0],
      [-40.5,yThrust + 1.5, 0.62, 1.55, 1.15, 2.0, 2.0],
    ];
    tagShell(add(fuse, bodySkin(loftRings(densifyStations(hullRaw, 5).map(s => fuseRing(s, 48)))), bodyM));
    details(fuse, { inX: 2.55, inZ: 35.75, belly: yThrust - 6.0, roof: 22.0, antZ: 3 });
    for (const sx of [-1, 1]) {                           // entry steps
      rodAt(fuse, [sx * 4.4, 9.2, 13.5], [sx * 6.0, 8.0, 13.5], 0.14, mat(COL.steel, { m: 0.7 }));
      add(fuse, new THREE.BoxGeometry(1.5, 0.14, 1.2), dark(), sx * 6.3, 7.95, 13.5);
    }

    // High strut-braced wing (NACA 2412: straight inner panel + tapered outer panel + rounded Cessna tips)
    const wing = M.part('Main wing (108 cm, NACA 2412 + struts + flaps)', 165);
    const wingY = 20.1, zLE = 15.2, rootC = 17.5, tipC = 12.2, dih = 1.8;
    const yAt = s => wingY + s * Math.tan(dih * D2R);
    const wStations = [
      [0,    yAt(0),    zLE,       rootC, 0, afWingC],
      [25.5, yAt(25.5), zLE,       rootC, 0, afWingC],             // strut station
      [51.5, yAt(51.5), zLE - 0.6, tipC,  0, afWingC],             // tip rib
      [53.0, yAt(53.0) - 0.15, zLE - 1.0, tipC * 0.82, -12, afWingC],
      [54.2, yAt(54.2) - 0.55, zLE - 2.2, tipC * 0.45, -24, afWingC], // rounded drooped Hoerner wingtip
    ];
    for (const sx of [-1, 1]) {
      tagShell(add(wing, wingSkin(wingHalfGeo(wStations, sx, true)), wingM, 0, 0, 0));
      // Accent wingtip fairing & subtle wingtip nav lights (red port +x, green stbd -x)
      add(wing, wingHalfGeo(wStations.slice(2), sx, false), mat(COL.yellow, { r: 0.35 }), sx * 0.04, 0.03, 0);
      add(wing, new THREE.SphereGeometry(0.32, 10, 8), mat(sx > 0 ? 0xef4444 : 0x22c55e, { extra: { emissive: sx > 0 ? 0x991b1b : 0x15803d } }),
        sx * 54.1, yAt(53.6) - 0.25, zLE - 2.5);
      // Contoured NACA trailing-edge flap & Frise aileron panels
      const flapC = rootC * 0.26;
      add(wing, wingHalfGeo([[6.5, yAt(6.5), zLE - rootC * 0.76, flapC, 0, afTail], [25.0, yAt(25.0), zLE - rootC * 0.76, flapC, 0, afTail]], sx, true), mat(0xe6e8ee, { r: 0.42 }), 0, 0.02, 0);
      const a0 = rootC * 0.23, a1 = tipC * 0.23, zA0 = zLE - rootC * 0.79, zA1 = zLE - 0.6 - tipC * 0.79;
      const zAh = (zA0 + zA1) * 0.5, yAh = yAt(38.5);
      const ail = piv(wing, sx > 0 ? 'ailL' : 'ailR', sx * 38.5, yAh, zAh);
      add(ail, wingHalfGeo([[26.2, yAt(26.2), zA0, a0, 0, afTail], [50.8, yAt(50.8), zA1, a1, 0, afTail]], sx, true), mat(0xe9ebf0, { r: 0.36 }), -sx * 38.5, 0.02 - yAh, -zAh);
      // Streamlined airfoil-section wing strut with root/tip cuff fairings
      const a = new THREE.Vector3(sx * 4.9, yThrust - 4.9, zLE - 5.2);
      const b = new THREE.Vector3(sx * 26.5, yAt(26.5) - 0.4, zLE - 5.2);
      const stMesh = add(wing, new THREE.CylinderGeometry(0.38, 0.38, a.distanceTo(b), 12), mat(COL.white, { r: 0.38 }));
      stMesh.position.copy(a).add(b).multiplyScalar(0.5);
      stMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      stMesh.scale.set(0.75, 1, 1.85);                     // streamlined teardrop cross section
    }

    rodAt(wing, [22, yAt(22) - 0.6, zLE - 3], [22, yAt(22) - 2.0, zLE - 2.4], 0.16, mat(COL.white)); rodAt(wing, [22, yAt(22) - 2.0, zLE - 2.6], [22, yAt(22) - 2.0, zLE + 1.2], 0.17, chrome());
    add(wing, new THREE.SphereGeometry(0.75, 16, 10), new THREE.MeshStandardMaterial({ color: 0xdfe8f2, roughness: 0.08, metalness: 0.7 }), 31, yAt(31), zLE - 0.75).scale.set(1.5, 0.6, 0.7);

    // Cessna signature swept vertical fin with dorsal fillet + low NACA 0009 stabilizer + elevator
    const tail = M.part('Tail surfaces (dorsal fin, rudder, elevator)', 42);
    const finRows = [
      [yThrust + 1.5, -14.5, -39.5],                      // long dorsal fillet start forward on spine
      [yThrust + 3.2, -23.5, -40.2],                      // dorsal inflection into main fin sweep
      [yThrust + 15.2, -31.8, -41.5],                     // fin top + rudder horn base
      [yThrust + 16.5, -34.2, -41.4],                     // rounded top cap
    ];
    tagShell(add(tail, vertFinGeo(finRows, afTail), shellM(COL.white), 0, 0, 0));
    const rudP = piv(tail, 'rud', 0, yThrust + 8.5, -37.1);
    tagShell(add(rudP, vertFinGeo([
      [yThrust + 2.4, -36.5, -41.2], [yThrust + 15.4, -38.4, -42.6],
    ], afTail), mat(COL.yellow, { r: 0.38 }), 0, -(yThrust + 8.5), 37.1));   // hinged rudder trim panel
    tagShell(add(tail, horizTailGeo(36, 9.6, 5.8, 2.2, -29.8, yThrust + 1.4, afTail), shellM(COL.white), 0, 0, 0));
    const elP = piv(tail, 'ele', 0, yThrust + 1.38, -36.2);
    for (const sx of [-1, 1]) {
      add(elP, horizTailGeo(15.2, 3.0, 2.0, 0.8, -36.2, yThrust + 1.38, afTail), mat(COL.yellow, { r: 0.38 }), sx * 9.8, -(yThrust + 1.38), 36.2);
    }

    // Cessna sprung spring-steel main legs + oleo nose strut + rubber tires/silver hubs
    const gear = M.part('Landing gear (spring-steel tricycle + steerable nose)', 36);
    for (const sx of [-1, 1]) {
      const legC = new THREE.QuadraticBezierCurve3(new THREE.Vector3(sx * 2.8, yThrust - 5.9, 6.2), new THREE.Vector3(sx * 7.6, yThrust - 7.2, 5.6), new THREE.Vector3(sx * 11.6, 2.5, 4.5));
      add(gear, new THREE.TubeGeometry(legC, 18, 0.36, 10, false), mat(COL.white, { r: 0.32 })).scale.z = 1;
      add(gear, new THREE.TorusGeometry(1.45, 0.72, 14, 28), mat(COL.rubber, { r: 0.85 }), sx * 12.4, 2.17, 4.4, 0, Math.PI / 2, 0);
      add(gear, new THREE.CylinderGeometry(1.0, 1.0, 1.0, 20), chrome(), sx * 12.4, 2.17, 4.4, 0, 0, Math.PI / 2);
      tagShell(add(gear, wheelPantGeo(2.9, 3.7, 9.4), mat(COL.white, { r: 0.3 }), sx * 12.4, 2.95, 4.0));
      add(gear, wheelPantGeo(2.98, 0.42, 8.6), mat(COL.yellow, { r: 0.35 }), sx * 12.4, 3.05, 4.05);
    }
    const noseP = piv(gear, 'nose', 0, yThrust - 2.9, 28.8);
    const nTop = new THREE.Vector3(0, yThrust - 4.6, 29.2), nAx = new THREE.Vector3(0, 3.4, 30.6);
    const nLeg = add(noseP, new THREE.CylinderGeometry(0.30, 0.30, nTop.distanceTo(nAx), 14), chrome());
    nLeg.position.copy(nTop).add(nAx).multiplyScalar(0.5).sub(noseP.position);
    nLeg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), nAx.clone().sub(nTop).normalize());
    rodAt(noseP, [0, -1.0, 0.2], [0, -3.6, 0.95], 0.52, mat(COL.white, { r: 0.35 }));
    for (const [a, b] of [[[0, -3.4, 0.5], [0, -4.6, -0.7]], [[0, -4.6, -0.7], [0, -6.6, 1.3]]]) rodAt(noseP, a, b, 0.16, mat(COL.steel, { m: 0.8 }));   // torque link
    tagShell(add(noseP, wheelPantGeo(2.4, 3.2, 8.0), mat(COL.white, { r: 0.3 }), 0, 2.55 - (yThrust - 2.9), 1.7));
    add(noseP, wheelPantGeo(2.47, 0.36, 7.3), mat(COL.yellow, { r: 0.35 }), 0, 2.65 - (yThrust - 2.9), 1.75);
    add(noseP, new THREE.TorusGeometry(1.42, 0.50, 12, 24), mat(COL.rubber, { r: 0.8 }), 0, 1.92 - (yThrust - 2.9), 30.8 - 28.8, 0, Math.PI / 2, 0);
    add(noseP, new THREE.CylinderGeometry(0.95, 0.95, 0.78, 18), mat(COL.metal, { m: 0.8 }), 0, 1.92 - (yThrust - 2.9), 30.8 - 28.8, 0, 0, Math.PI / 2);

  } else {
    // ======================== DIAMOND DA-40 DIAMOND STAR ========================
    const fuse = M.part('Fuselage (DA-40 composite pod + tailboom)', 125);
    // Round composite pod, tall one-piece canopy, slim tail boom; the glass is in the skin
    const hullRaw = [
      [37.4, yThrust,      1.95, 1.75, 2.05, 2.0, 2.0],   // behind the spinner
      [36.7, yThrust,      3.30, 2.30, 3.00, 2.3, 2.3],
      [34.0, yThrust - .1, 4.35, 2.90, 4.10, 2.3, 2.2],
      [29.0, yThrust - .2, 5.00, 3.20, 4.90, 2.3, 2.2],
      [24.6, yThrust - .2, 5.30, 3.45, 5.35, 2.2, 2.2],   // canopy base
      [19.0, yThrust - .2, 5.50, 5.10, 5.65, 2.1, 2.3],
      [13.0, yThrust - .2, 5.60, 6.10, 5.80, 2.1, 2.3],   // above the pilots
      [ 6.5, yThrust - .2, 5.55, 6.15, 5.75, 2.1, 2.3],
      [ 0.0, yThrust - .1, 5.15, 5.45, 5.25, 2.1, 2.2],
      [-6.0, yThrust + .2, 4.20, 4.10, 4.20, 2.0, 2.1],
      [-13., yThrust + .6, 2.85, 2.70, 2.85, 2.0, 2.0],   // into the boom
      [-22., yThrust + .9, 1.90, 1.90, 1.90, 2.0, 2.0],
      [-32., yThrust + 1.1, 1.45, 1.50, 1.45, 2.0, 2.0],
      [-40.5,yThrust + 1.2, 0.95, 1.20, 1.10, 2.0, 2.0],
    ];
    tagShell(add(fuse, bodySkin(loftRings(densifyStations(hullRaw, 5).map(s => fuseRing(s, 48)))), bodyM));
    details(fuse, { inX: 2.15, inZ: 36.6, belly: yThrust - 5.7, roof: 20.3, antZ: -3 });

    // Long high-aspect low-mounted wing (114 cm span, 5 deg dihedral) + smoothly blended upturned Diamond winglets!
    const wing = M.part('Main wing (114 cm, low-wing + blended winglets)', 165);
    const wingY = yThrust - 4.1, zLE = 14.2, dih = 5.0, rootC = 16.4, tipC = 8.4;
    const yAt = s => wingY + s * Math.tan(dih * D2R);
    // Smooth transition into curved winglet tips (curved sweep back & up from horizontal -> near vertical!)
    const wStations = [
      [0,    yAt(0),        zLE,       rootC, 0,   afWingD],
      [14.0, yAt(14.0),     zLE + 0.1, 14.8,  0,   afWingD],       // inner section
      [35.0, yAt(35.0),     zLE - 0.6, 11.4,  0,   afWingD],       // outer taper
      [51.5, yAt(51.5),     zLE - 1.4, tipC,  0,   afWingD],       // wingtip start
      [53.4, yAt(51.5)+.55, zLE - 2.2, 7.2,   24,  afWingD],       // blended curved fillet
      [54.9, yAt(51.5)+2.1, zLE - 3.6, 5.8,   54,  afWingD],
      [55.9, yAt(51.5)+4.3, zLE - 5.2, 4.7,   76,  afWingD],
      [56.4, yAt(51.5)+6.4, zLE - 6.7, 3.6,   83,  afWingD],       // swept blended winglet tip!
    ];
    for (const sx of [-1, 1]) {
      tagShell(add(wing, wingSkin(wingHalfGeo(wStations, sx, true)), wingM, 0, 0, 0));
      add(wing, wingHalfGeo(wStations.slice(3), sx, false), mat(COL.yellow, { r: 0.32 }), sx * 0.04, 0.02, 0);
      add(wing, new THREE.SphereGeometry(0.32, 10, 8), mat(sx > 0 ? 0xef4444 : 0x22c55e, { extra: { emissive: sx > 0 ? 0x991b1b : 0x15803d } }),
        sx * 56.3, yAt(51.5) + 6.0, zLE - 6.9);
      if (sx > 0) { const py = yAt(22) - 1.1; rodAt(wing, [22, yAt(22) - 0.1, zLE - 5.2], [22, py, zLE - 5.2], 0.08, chrome()); rodAt(wing, [22, py, zLE - 5.2], [22, py, zLE - 2.6], 0.065, chrome(), 0.05); }
      // Contoured inboard flap + sleek composite outboard aileron
      add(wing, wingHalfGeo([[7.0, yAt(7.0), zLE - 12.2, 3.6, 0, afTail], [24.0, yAt(24.0), zLE - 10.6, 3.2, 0, afTail]], sx, true), mat(0xe6e8ee, { r: 0.4 }), 0, 0.02, 0);
      const zAh = zLE - 9.15, yAh = yAt(38.0);
      const ail = piv(wing, sx > 0 ? 'ailL' : 'ailR', sx * 38.0, yAh, zAh);
      add(ail, wingHalfGeo([[25.5, yAt(25.5), zLE - 10.4, 3.0, 0, afTail], [50.5, yAt(50.5), zLE - 7.9, 2.1, 0, afTail]], sx, true), mat(0xe9ebf0, { r: 0.34 }), -sx * 38.0, 0.02 - yAh, -zAh);
    }

    // DA-40 High T-Tail with bullet acorn fairing at fin crest + ventral bumper strake
    const tail = M.part('T-tail surfaces (swept fin, bullet fairing, high elevator)', 42);
    const finRows = [
      [yThrust + 1.4, -25.5, -39.8],                      // dorsal blend
      [yThrust + 2.8, -28.5, -40.2],
      [yThrust + 9.2, -33.2, -40.9],                      // sleek swept DA-40 T-tail fin
    ];
    tagShell(add(tail, vertFinGeo(finRows, afTail), shellM(COL.white, 0.32), 0, 0, 0));
    const rudP = piv(tail, 'rud', 0, yThrust + 6.0, -37.6);
    tagShell(add(rudP, vertFinGeo([[yThrust + 2.3, -36.8, -41.0], [yThrust + 8.6, -37.9, -41.7]], afTail), mat(COL.yellow, { r: 0.35 }), 0, -(yThrust + 6.0), 37.6));
    // Aerodynamic T-tail bullet pod + high horizontal tailplane + ventral tail strake
    const bullet = add(tail, wheelPantGeo(1.7, 1.7, 8.2), shellM(COL.yellow, 0.3), 0, yThrust + 9.2, -36.8);
    bullet.castShadow = true;
    tagShell(add(tail, horizTailGeo(33, 8.4, 5.2, 1.6, -33.2, yThrust + 9.2, afTail), shellM(COL.white, 0.30), 0, 0, 0));
    const elP = piv(tail, 'ele', 0, yThrust + 9.18, -38.8);
    for (const sx of [-1, 1]) {
      add(elP, horizTailGeo(14.5, 2.4, 1.6, 0.5, -38.8, yThrust + 9.18, afTail), mat(COL.yellow, { r: 0.35 }), sx * 8.8, -(yThrust + 9.18), 38.8);
    }
    tagShell(add(tail, vertFinGeo([[yThrust - 2.6, -34.0, -39.0], [yThrust - 0.6, -31.5, -40.0]], afTail), mat(COL.white), 0, 0, 0));

    // DA-40 arched tubular gear legs + sculpted teardrop composite wheel pants
    const gear = M.part('Landing gear (composite struts + teardrop wheel pants)', 36);
    for (const sx of [-1, 1]) {
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(sx * 3.6, yThrust - 4.9, 7.6),
        new THREE.Vector3(sx * 9.4, yThrust - 6.0, 6.2),
        new THREE.Vector3(sx * 12.6, 2.5, 4.5),
      );
      add(gear, new THREE.TubeGeometry(curve, 16, 0.36, 10, false), mat(COL.white, { r: 0.32 }));
      tagShell(add(gear, wheelPantGeo(2.8, 3.6, 9.2), mat(COL.white, { r: 0.3 }), sx * 12.6, 2.75, 4.0));
      add(gear, wheelPantGeo(2.88, 0.42, 8.5), mat(COL.yellow, { r: 0.35 }), sx * 12.6, 2.85, 4.05);
      add(gear, new THREE.CylinderGeometry(1.45, 1.45, 1.0, 20), mat(COL.rubber, { r: 0.8 }), sx * 12.6, 1.45, 4.5, 0, 0, Math.PI / 2);
    }
    const noseP = piv(gear, 'nose', 0, yThrust - 2.6, 28.8);
    const nCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, yThrust - 2.6, 28.8),
      new THREE.Vector3(0, 7.0, 29.8),
      new THREE.Vector3(0, 2.2, 29.4),
    );
    add(noseP, new THREE.TubeGeometry(nCurve, 14, 0.30, 10, false), mat(COL.metal, { m: 0.85 }), 0, -(yThrust - 2.6), -28.8);
    tagShell(add(noseP, wheelPantGeo(2.2, 2.9, 7.6), mat(COL.white, { r: 0.3 }), 0, 2.05 - (yThrust - 2.6), 29.3 - 28.8));
    add(noseP, new THREE.CylinderGeometry(1.15, 1.15, 0.82, 18), mat(COL.rubber, { r: 0.8 }), 0, 1.15 - (yThrust - 2.6), 29.5 - 28.8, 0, 0, Math.PI / 2);
  }

  // Shared propulsion, electronics, servos & linkages (clearly revealed in X-ray!)
  const ext = M.part('Exterior ELT antenna & exhaust stubs', 4);
  for (const sx of [-1, 1]) add(ext, new THREE.CylinderGeometry(0.22, 0.26, 2.0, 10), mat(0x525866, { m: 0.8, r: 0.4 }), sx * 1.4, yThrust - 3.1, 27.6, Math.PI * 0.62, 0, sx * 0.14);   // twin chrome exhaust stubs
  add(ext, new THREE.CylinderGeometry(0.055, 0.075, 4.2, 8), mat(COL.metal, { m: 0.85, r: 0.25 }), 0, isC ? yThrust + 5.0 : yThrust + 3.2, isC ? -18.5 : -19.0, -0.38, 0, 0);   // swept aft ELT whip antenna (seated into spine)
  const mot = M.part('Motor 2814 (~1400 KV) + mount', 70);
  add(mot, new THREE.CylinderGeometry(1.75, 1.75, 3.0, 28), mat(COL.black, { r: 0.35, m: 0.5 }), 0, yThrust, isC ? 33.4 : 34.4, Math.PI / 2, 0, 0);
  add(mot, new THREE.CylinderGeometry(1.55, 1.55, 1.0, 24), mat(0x9b622c, { r: 0.45, m: 0.6 }), 0, yThrust, isC ? 33.2 : 34.2, Math.PI / 2, 0, 0);
  const propZ = isC ? 36.25 : 37.45, spinR = isC ? 2.1 : 1.9;
  const prop = M.part('Propeller 9×6 + ogive spinner', 16);
  add(prop, ogiveSpinnerGeo(spinR, 3.3), mat(COL.white, { r: 0.22, m: 0.2 }), 0, yThrust, propZ);
  const pHub = new THREE.Group(); pHub.position.set(0, yThrust, propZ + 1.1); pHub.rotation.z = 0.55; pHub.userData.ctrl = 'prop'; prop.add(pHub);
  const pDisc = new THREE.Mesh(new THREE.CircleGeometry(9.8, 48), new THREE.MeshBasicMaterial({ color: 0xcfd6e0, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
  pDisc.position.set(0, yThrust, propZ + 1.1); pDisc.visible = false; pDisc.userData.ctrl = 'propDisc'; prop.add(pDisc);
  const bladeGeo = buildPropBladeGeo(9.8, 1.15, 34, 13, 0.10, 0.90);
  const tipGeo = buildPropBladeGeo(9.8, 1.15, 34, 13, 0.89, 1.00);
  for (const k of [0, 1]) {
    const b = add(pHub, bladeGeo, mat(0x282f3c, { r: 0.35, m: 0.2 }), 0, 0, 0, 0, 0, k * Math.PI);
    add(b, tipGeo, mat(COL.yellow, { r: 0.3 }), 0, 0, 0);
  }

  // Internal avionics, ESC BEC, 3S 2200 at ~29% MAC CG, 4x 9g servos & pushrods
  const wingRefY = isC ? 20.1 : yThrust - 4.1, wingRefZ = isC ? 15.2 : 14.2;
  const esc = M.part('ESC 30A (5 V BEC -> flight controller, receiver, GPS & servos)', 28);
  add(esc, new THREE.BoxGeometry(2.6, 1.0, 5.0), mat(0x2b5fc0, { r: 0.35 }), 0, yThrust - 1.6, 25.5);
  add(esc, new THREE.CylinderGeometry(0.18, 0.18, 6, 8), mat(COL.red), 0.7, yThrust - 1.4, 20.5, Math.PI / 2, 0, 0);
  const bat = M.part('Battery 3S 2200 mAh (placed at ~29% MAC CG)', 185);
  add(bat, slab(roundedRect(3.5, 10.6, 0.45), 2.5, 0.12), mat(COL.yellow, { r: 0.45 }), 0, yThrust - 2.2, 12.0);
  const bLbl = decal('3S 2200', 3.2, 2.2, { fg: '#16171b', font: 'bold 110px Rajdhani, sans-serif' });
  bLbl.position.set(0, yThrust + 0.34, 12.0); bat.add(bLbl);
  const srv = M.part('4 × Micro servos 9 g (2× aileron, elevator, rudder)', 36);
  for (const sx of [-1, 1]) {
    add(srv, new THREE.BoxGeometry(2.3, 1.0, 2.2), mat(0x2563eb), sx * 25, wingRefY - 0.1 + 25 * Math.tan((isC ? 1.8 : 5.0) * Math.PI / 180), wingRefZ - 8.5);   // in the wing: it rises outboard (dihedral), so the servo does too
  }
  add(srv, new THREE.BoxGeometry(1.2, 2.2, 2.3), mat(0x2563eb), -1.6, yThrust - 0.6, -2.5);
  add(srv, new THREE.BoxGeometry(1.2, 2.2, 2.3), mat(0x2563eb),  1.6, yThrust - 0.6, -2.5);
  const elH = yThrust + 1.5;   // (both runs stay inside the tail)
  const rodE = new THREE.Vector3(-1.5, yThrust - 0.3, -3.5), rodET = new THREE.Vector3(-0.3, elH, -36.0);
  const re = add(srv, new THREE.CylinderGeometry(0.08, 0.08, rodE.distanceTo(rodET), 6), mat(COL.steel, { m: 0.9 }));
  re.position.copy(rodE).add(rodET).multiplyScalar(0.5);
  re.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), rodET.clone().sub(rodE).normalize());
  const rodR = new THREE.Vector3(1.5, yThrust - 0.3, -3.5), rodRT = new THREE.Vector3(0.3, yThrust + 1.4, -36.5);
  const rr = add(srv, new THREE.CylinderGeometry(0.08, 0.08, rodR.distanceTo(rodRT), 6), mat(COL.steel, { m: 0.9 }));
  rr.position.copy(rodR).add(rodRT).multiplyScalar(0.5);
  rr.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), rodRT.clone().sub(rodR).normalize());

  // Plane flight controller (plane-new, target fc): the quad's FC board, in the cabin
  // at the CG; IMU flat on foam; GPS on top where it sees the sky.
  const fcY = yThrust - 1.6, fcZ = isC ? 9.0 : 8.0;
  const pfc = M.part('Flight controller: ESP32 on perfboard (plane-new fc)', 18);
  pfc.userData.explode = { dir: [0.6, 1, 0], mul: 0.9 };
  piece(add(pfc, new THREE.BoxGeometry(3.4, 0.16, 6.0), mat(0x1f5f3a, { r: 0.55 }), 0, fcY, fcZ), 'Perfboard (servo headers on the back edge)');
  piece(add(pfc, new THREE.BoxGeometry(2.8, 0.16, 5.2), mat(COL.pcbBlack, { r: 0.5 }), 0, fcY + 0.3, fcZ + 0.2), 'ESP32 DevKit board');
  piece(add(pfc, new THREE.BoxGeometry(1.6, 0.32, 1.8), mat(COL.metal, { r: 0.3, m: 0.9 }), 0, fcY + 0.5, fcZ + 1.5), 'ESP32-WROOM module (shield can)');
  piece(add(pfc, new THREE.BoxGeometry(0.8, 0.28, 0.9), mat(COL.metal, { r: 0.3, m: 0.9 }), 0, fcY + 0.5, fcZ - 2.1), 'USB port (upload + bench test)');
  for (let i = 0; i < 4; i++)                                  // servo / ESC headers: GPIO 25, 26, 27, 23
    piece(add(pfc, new THREE.BoxGeometry(0.75, 0.9, 0.3), mat(COL.black, { r: 0.6 }), -1.2 + i * 0.8, fcY + 0.5, fcZ - 2.8), ['Header GPIO 25: ailerons', 'Header GPIO 26: elevator', 'Header GPIO 27: ESC', 'Header GPIO 23: rudder'][i]);
  const pimu = M.part('MPU-6500 (flat at the CG, on foam)', 3);
  pimu.userData.explode = { dir: [-0.6, 1, 0], mul: 0.9 };
  piece(add(pimu, new THREE.BoxGeometry(1.6, 0.35, 1.6), mat(0xf2f2f2, { r: 0.8 }), 0, fcY - 0.05, fcZ + 4.0), 'Foam pad');
  piece(add(pimu, new THREE.BoxGeometry(1.5, 0.12, 2.0), mat(0x2a6fd6, { r: 0.45 }), 0, fcY + 0.2, fcZ + 4.0), 'MPU-6500 / GY-521 board');
  const pbaro = M.part('Barometer BMP280 (under foam)', 2);
  piece(add(pbaro, new THREE.BoxGeometry(1.0, 0.12, 1.0), mat(0x6c2a8a, { r: 0.4 }), 1.6, fcY - 0.18, fcZ + 4.0), 'BMP280 barometer PCB');
  piece(add(pbaro, new THREE.BoxGeometry(1.1, 0.5, 1.1), mat(0xf2f2f2, { r: 0.9 }), 1.6, fcY + 0.1, fcZ + 4.0), 'Foam (keeps prop wash off)');
  const pgps = M.part('GPS NEO-6M (on top, sees the sky)', 12);
  pgps.userData.explode = { dir: [0, 1, 0], mul: 1.2 };
  const gy = isC ? wingRefY + 0.9 : yThrust + 2.2, gz = isC ? wingRefZ - 9 : 4;   // DA-40: under the canopy
  piece(add(pgps, new THREE.BoxGeometry(2.6, 0.5, 2.6), mat(0x1b1d22, { r: 0.6 }), 0, gy, gz), 'GPS module');
  piece(add(pgps, new THREE.BoxGeometry(1.8, 0.25, 1.8), mat(0xc8a24a, { r: 0.35, m: 0.6 }), 0, gy + 0.38, gz), 'Ceramic patch antenna');
  const psig = M.part('Buzzer + status light', 2);
  piece(add(psig, new THREE.CylinderGeometry(0.5, 0.5, 0.5, 14), mat(COL.black, { r: 0.6 }), -1.9, fcY + 0.3, fcZ - 1.0), 'Buzzer (GPIO 13)');
  piece(add(psig, new THREE.SphereGeometry(0.3, 12, 8), mat(0x22c55e, { extra: { emissive: 0x22c55e, emissiveIntensity: 0.8 } }), 1.9, fcY + 0.4, fcZ - 1.0), 'Status light (GPIO 32/33)');

  const rx = M.part('Receiver (same as the quad): Arduino Nano + nRF24 + adapter', 12);
  piece(add(rx, new THREE.BoxGeometry(1.8, 0.2, 4.4), mat(0x2675bd, { r: 0.4 }), 0, yThrust - 0.5, 4.0), 'Arduino Nano board');
  piece(add(rx, new THREE.BoxGeometry(0.75, 0.26, 0.6), mat(COL.metal, { r: 0.3, m: 0.9 }), 0, yThrust - 0.32, 6.0), 'USB port (Nano upload + bench test)');
  piece(add(rx, new THREE.BoxGeometry(1.6, 0.2, 3.0), mat(0x28593d, { r: 0.45 }), 0, yThrust - 0.2, 0.4), 'nRF24L01+ radio + adapter');
  add(rx, new THREE.BoxGeometry(0.46, 0.14, 0.46), mat(COL.pcbBlack, { r: 0.5 }), 0, yThrust - 0.04, 0.6);
  add(rx, new THREE.CylinderGeometry(0.18, 0.22, 6, 12), mat(COL.black, { r: 0.4 }), 0, yThrust + 2.8, -0.8, -0.3, 0, 0);
  

  // Labels (control surfaces & CG)
  for (const [txt, x, y, z, col] of [
    ['AIL (GPIO 25)', -36, wingRefY + 4.5, wingRefZ - 14, '#f1ab15'], ['AIL (GPIO 25)', 36, wingRefY + 4.5, wingRefZ - 14, '#f1ab15'],
    ['ELE (26)', 0, (isC ? yThrust + 1.4 : yThrust + 9.2) + 3.2, -37.5, '#7dd3fc'],
    ['RUD (23)', 0, yThrust + (isC ? 18.5 : 11.4), -39.5, '#c4b5fd'],
    ['ESC (27)', 0, yThrust + 6.5, 36.5, '#6ee7b7'],
    ['CG ~29% MAC', 0, wingRefY + 4.8, 10.5, '#f1ab15'],
  ]) {
    const sp = textSprite(txt, { fg: col, w: 320, font: 'bold 42px Rajdhani, sans-serif' });
    sp.position.set(x, y, z); sp.scale.set(7.5, 2.3, 1); sp.userData.helper = true; M.root.add(sp);
  }
  return M;
}
const buildCessna = (opts = {}) => buildPlane('cessna', opts);
const buildDa40 = (opts = {}) => buildPlane('da40', opts);

export { buildQuad, buildTransmitter, buildCessna, buildDa40, COL };

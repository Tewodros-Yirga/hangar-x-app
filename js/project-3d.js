// project-3d.js — detailed 3D models for the build manual (Design → Project):
// the Hangar-X F450 quad and the DIY transmitter, with named, weighed parts.
// Built straight from three.js shapes (more detail than the 3D-tab templates).
// Units: cm. Axes: nose = +z, up = +y, so the quad's RIGHT is -x (same as the 3D tab).
// Motor numbering (YMFC, as everywhere): 1 front-right CCW, 2 rear-right CW,
// 3 rear-left CCW, 4 front-left CW. Weights are typical: weigh your own parts.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/three/OrbitControls.js';

const $ = id => document.getElementById(id);
const host = $('view3d'), list = $('modelParts');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const D2R = Math.PI / 180;

// ---------------------------------------------------------------- Helpers ---
const COL = { yellow: 0xf1ab15, black: 0x16171b, char: 0x24262c, grey: 0x3a3d45, metal: 0xb9bcc4, steel: 0x7d828c,
              pcbGreen: 0x1d4a34, pcbBlue: 0x1f4fa0, pcbBlack: 0x15161a, gold: 0xc9a24a, red: 0xd23b3b, white: 0xe8e8ea, rubber: 0x101114 };
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.55, metalness: o.m ?? 0.1, ...(o.extra || {}) });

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
function buildQuad() {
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
  const MOTORS = [[1, 'front-right', -1, 1, 'ccw'], [2, 'rear-right', -1, -1, 'cw'], [3, 'rear-left', 1, -1, 'ccw'], [4, 'front-left', 1, 1, 'cw']];
  for (const [n, , dx, dz] of MOTORS) {
    const front = dz > 0, phi = Math.atan2(-dz, dx);          // rotate +x onto the arm direction
    const arm = add(frame, slab(armShape, armH, 0.12), mat(front ? COL.yellow : COL.black, { r: 0.6 }), 0, yBot, 0);
    arm.rotation.y = phi;
    arm.userData.arm = n;
  }

  // Motors, props, ESCs, spin arrows, number labels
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
    const blade = (() => {
      const s = new THREE.Shape();                                 // planform: root -> tip along +x
      s.moveTo(0.6, -0.35); s.bezierCurveTo(3.5, -1.25, 8.5, -1.0, 12.4, -0.35); s.quadraticCurveTo(12.9, 0, 12.4, 0.3);
      s.bezierCurveTo(8.5, 0.75, 3.5, 0.9, 0.6, 0.35); s.lineTo(0.6, -0.35);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false, curveSegments: 20 });
      g.rotateX(Math.PI / 2); return g;
    })();
    const hub = new THREE.Group(); hub.position.set(p.x, yP, p.z); hub.rotation.y = n * 0.9; prop.add(hub);
    const pitch = (spin === 'cw' ? -1 : 1) * 12 * D2R;
    for (const k of [0, 1]) {
      const b = add(hub, blade, bladeM, 0, 0, 0); b.rotation.set(pitch, k * Math.PI, 0, 'YXZ');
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
  const pm = M.part('Power module (5 V + battery sense)', 15);
  add(pm, new THREE.BoxGeometry(2.4, 0.9, 3.0), mat(COL.pcbBlue, { r: 0.4 }), 0, yBot - 0.7, -7.3);
  add(pm, new THREE.BoxGeometry(1.6, 0.8, 1.2), mat(COL.yellow, { r: 0.5 }), 0, yBot - 2.0, -11.3);

  // Flight controller on the top plate: perfboard, ESP32 DevKit, MPU-6050 at the centre
  const fc = M.part('Flight controller: ESP32 on perfboard', 18);
  const yT = yTop + 0.2;
  for (const [x, z] of [[2.6, 2.6], [-2.6, 2.6], [2.6, -2.6], [-2.6, -2.6]])
    add(fc, new THREE.CylinderGeometry(0.22, 0.22, 0.9, 10), mat(COL.metal, { m: 0.9, r: 0.3 }), x, yT + 0.45, z);
  add(fc, new THREE.BoxGeometry(6.2, 0.16, 6.2), mat(0x3d5a3a, { r: 0.6 }), 0, yT + 0.95, 0);
  add(fc, new THREE.BoxGeometry(2.8, 0.16, 5.2), mat(COL.pcbBlack, { r: 0.5 }), 1.4, yT + 1.35, 0.3);
  add(fc, new THREE.BoxGeometry(1.6, 0.32, 1.8), mat(COL.metal, { r: 0.3, m: 0.9 }), 1.4, yT + 1.55, 1.6);     // ESP32 shield can
  add(fc, new THREE.BoxGeometry(1.6, 0.05, 0.6), mat(COL.gold, { m: 0.8, r: 0.3 }), 1.4, yT + 1.44, 2.7);      // PCB antenna
  const mpu = M.part('MPU-6050 (centre, on foam)', 3);
  add(mpu, new THREE.BoxGeometry(1.6, 0.3, 1.0), mat(0xd9d4c4, { r: 0.9 }), -1.6, yT + 1.15, 0);              // foam pad
  add(mpu, new THREE.BoxGeometry(1.6, 0.12, 2.1), mat(COL.pcbBlue, { r: 0.4 }), -1.6, yT + 1.36, 0);
  add(mpu, new THREE.BoxGeometry(0.4, 0.08, 0.4), mat(COL.black), -1.6, yT + 1.46, 0);
  const fwd = decal('▲', 0.8, 0.8, { fg: '#ffffff', font: 'bold 300px sans-serif' }); fwd.position.set(-1.6, yT + 1.43, 0.7); mpu.add(fwd);

  // Barometer under foam, buzzer
  const baro = M.part('Barometer BMP280 (under foam)', 2);
  add(baro, new THREE.BoxGeometry(1.5, 0.12, 1.2), mat(0x6c2a8a, { r: 0.4 }), -2.0, yT + 1.1, -2.2);
  add(baro, new THREE.BoxGeometry(1.8, 0.9, 1.5), mat(0xd9d4c4, { r: 0.95, extra: { transparent: true, opacity: 0.55 } }), -2.0, yT + 1.6, -2.2);
  const buz = M.part('Buzzer', 2);
  add(buz, new THREE.CylinderGeometry(0.6, 0.6, 0.8, 24), mat(COL.black, { r: 0.4 }), 3.6, yT + 0.4, -3.6);

  // Receiver: Arduino Nano + nRF24 with antenna, on the top plate
  const rx = M.part('Receiver: Arduino Nano + nRF24', 12);
  add(rx, new THREE.BoxGeometry(1.8, 0.18, 4.3), mat(0x1f6fb0, { r: 0.4 }), 3.9, yT + 0.12, 0.6);
  add(rx, new THREE.BoxGeometry(1.5, 0.15, 2.9), mat(0x1f3a2a, { r: 0.45 }), -3.9, yT + 0.12, 2.3);
  const ant = add(rx, new THREE.CylinderGeometry(0.22, 0.28, 6, 12), mat(COL.black, { r: 0.4 }), -4.6, yT + 3.2, 3.0, -0.25, 0, 0.35);
  void ant;

  // GPS + compass on a folding mast at the back
  const gps = M.part('GPS M8N + compass on mast', 30);
  add(gps, new THREE.BoxGeometry(1.4, 0.6, 1.4), mat(COL.black, { r: 0.5 }), 0, yT + 0.3, -4.1);
  add(gps, new THREE.CylinderGeometry(0.3, 0.3, 11, 12), mat(COL.steel, { r: 0.3, m: 0.9 }), 0, yT + 6.1, -4.1);
  add(gps, new THREE.CylinderGeometry(2.9, 3.1, 1.2, 40), mat(0x2a2c32, { r: 0.45 }), 0, yT + 12.0, -4.1);
  const gl = decal('▲ GPS', 3.6, 1.6, { fg: '#f1ab15', font: 'bold 120px Rajdhani, sans-serif' }); gl.position.set(0, yT + 12.62, -4.1); gps.add(gl);

  // Nose marker (which way is front)
  const nose = textSprite('FRONT ▲', { w: 300, fg: '#ffffff' }); nose.position.set(0, yTop + 1.2, 16.5); nose.scale.set(6.4, 2.1, 1); nose.userData.helper = true; M.root.add(nose);
  return M;
}

// --------------------------------------------------------- Transmitter ---
// Lying on a table, face up; the near side (+z) is where your hands are.
function buildTransmitter() {
  const M = newModel(), H = 3.4;
  const shell = (() => {                                  // plan view: body with two grips towards you
    const s = new THREE.Shape();
    s.moveTo(-8.5, -5.2); s.lineTo(8.5, -5.2); s.quadraticCurveTo(10.2, -5.2, 10.2, -3.2);
    s.lineTo(10.2, 3.4); s.quadraticCurveTo(10.2, 6.6, 7.6, 7.2); s.quadraticCurveTo(5.6, 7.6, 4.4, 5.8);
    s.lineTo(-4.4, 5.8); s.quadraticCurveTo(-5.6, 7.6, -7.6, 7.2); s.quadraticCurveTo(-10.2, 6.6, -10.2, 3.4);
    s.lineTo(-10.2, -3.2); s.quadraticCurveTo(-10.2, -5.2, -8.5, -5.2);
    return s;
  })();
  const body = M.part('Case (old toy transmitter case or printed)', 120);
  add(body, slab(shell, H, 0.6), mat(0x2a2e36, { r: 0.6 }), 0, 0, 0);
  const face = roundedRect(15.8, 8.4, 1.6);
  add(body, slab(face, 0.14), mat(0x3a3f4a, { r: 0.45 }), 0, H + 0.6, -0.4);
  const logo = decal('HANGAR-X', 5.4, 1.1); logo.position.set(0, H + 0.76, -3.6); body.add(logo);

  // Gimbals: bezel ring, dark well, rubber boot, metal shaft, knurled end
  const yF = H + 0.74;
  for (const [sx, name] of [[1, 'Left stick: throttle / yaw'], [-1, 'Right stick: roll / pitch']]) {
    const g = M.part(name, 18);
    const cx = sx * 5.0, cz = 0.4;
    add(g, new THREE.TorusGeometry(2.25, 0.22, 12, 48), mat(COL.steel, { r: 0.3, m: 0.85 }), cx, yF + 0.05, cz, Math.PI / 2, 0, 0);
    add(g, new THREE.CylinderGeometry(2.1, 2.1, 0.12, 40), mat(COL.rubber, { r: 0.9 }), cx, yF - 0.02, cz);
    add(g, new THREE.CylinderGeometry(0.95, 1.2, 0.45, 32), mat(0x0b0c0e, { r: 0.95 }), cx, yF + 0.2, cz);
    add(g, new THREE.CylinderGeometry(0.17, 0.17, 2.6, 12), mat(COL.metal, { r: 0.2, m: 1 }), cx, yF + 1.6, cz);
    add(g, new THREE.CylinderGeometry(0.5, 0.5, 1.0, 24), mat(0x101114, { r: 0.6 }), cx, yF + 3.2, cz);
    add(g, new THREE.TorusGeometry(0.5, 0.07, 8, 24), mat(COL.yellow, { r: 0.4 }), cx, yF + 3.45, cz, Math.PI / 2, 0, 0);
  }

  // Toggle switches on the far shoulders
  for (const [x, name, cap] of [[7.2, 'Arm switch', COL.red], [-7.2, 'Mode switch', COL.white]]) {
    const s = M.part(name, 3);
    add(s, new THREE.CylinderGeometry(0.45, 0.45, 0.25, 6), mat(COL.metal, { r: 0.3, m: 0.9 }), x, H + 0.72, -4.2);
    add(s, new THREE.CylinderGeometry(0.12, 0.16, 1.5, 10), mat(COL.metal, { r: 0.2, m: 1 }), x, H + 1.5, -4.45, -0.35, 0, 0);
    add(s, new THREE.SphereGeometry(0.25, 14, 10), mat(cap, { r: 0.4 }), x, H + 2.2, -4.72);
  }

  // Antenna on a hinge at the back right
  const ant = M.part('nRF24 PA+LNA antenna', 8);
  add(ant, new THREE.BoxGeometry(1.3, 1.1, 1.1), mat(COL.char, { r: 0.5 }), -8.4, H + 0.9, -4.6);
  const stick = new THREE.Group(); stick.position.set(-8.4, H + 1.3, -4.6); stick.rotation.set(-0.35, 0, 0.18); ant.add(stick);
  add(stick, new THREE.CylinderGeometry(0.33, 0.42, 9.5, 16), mat(0x111215, { r: 0.5 }), 0, 4.8, 0);
  add(stick, new THREE.CylinderGeometry(0.36, 0.36, 0.3, 16), mat(COL.yellow, { r: 0.4 }), 0, 9.4, 0);

  // Power slider, status LED, speaker grille (buzzer)
  const pw = M.part('Power switch', 2);
  add(pw, new THREE.BoxGeometry(2.0, 0.08, 0.7), mat(0x08090a), 0, yF + 0.0, 2.6);
  add(pw, new THREE.BoxGeometry(0.7, 0.35, 0.5), mat(COL.yellow, { r: 0.4 }), -0.4, yF + 0.17, 2.6);
  const led = M.part('Status LED + buzzer', 2);
  add(led, new THREE.SphereGeometry(0.22, 14, 10), mat(0x34d36a, { r: 0.3, extra: { emissive: 0x1a9c45 } }), 1.6, yF + 0.1, 2.6);
  for (let i = 0; i < 4; i++) add(led, new THREE.BoxGeometry(1.6, 0.05, 0.12), mat(0x08090a), 0, yF + 0.02, -1.4 + i * 0.35);

  // Inside (not visible): electronics and battery
  M.part('ESP32 + nRF24 + regulator (inside)', 24);
  M.part('LiPo 1S 1200 mAh (inside)', 25);
  return M;
}

// ------------------------------------------------------------ The viewer ---
const VIEWS = { iso: [-0.75, 0.95, -1.25], top: [0.001, 1, -0.02], front: [0, 0.3, 1], behind: [0, 0.5, -1] };
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true }); }
catch { $('view3dNote').textContent = 'This device can\'t show 3D (no WebGL). The parts list is still below.'; }

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d0e12);
const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 2000);
scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x1a1b22, 0.85));
const key = new THREE.DirectionalLight(0xffffff, 2.1); key.position.set(40, 80, 50); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); key.shadow.camera.left = key.shadow.camera.bottom = -40; key.shadow.camera.right = key.shadow.camera.top = 40;
key.shadow.bias = -0.0006; scene.add(key);
const rim = new THREE.DirectionalLight(0xffd88a, 0.3); rim.position.set(-50, 30, -60); scene.add(rim);
const fill = new THREE.DirectionalLight(0x9fb4ff, 0.35); fill.position.set(-40, 20, 50); scene.add(fill);
const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.ShadowMaterial({ opacity: 0.45 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const grid = new THREE.GridHelper(100, 20, 0x6a5420, 0x24262d); grid.material.transparent = true; grid.material.opacity = 0.45; scene.add(grid);

let controls = null, model = null, current = 'hxquad', selected = null, helpers = true;
if (renderer) {
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.innerHTML = '';
  host.appendChild(renderer.domElement);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.49;
}

function resize() {
  if (!renderer) return;
  const w = host.clientWidth, h = host.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
}
function frameModel(dir = new THREE.Vector3(...VIEWS.iso)) {
  const box = new THREE.Box3();
  model.root.traverse(o => { if (o.isMesh && !o.userData.helper && !(o.parent && o.parent.userData.helper)) box.expandByObject(o); });
  const ctr = box.getCenter(new THREE.Vector3()), radius = box.getSize(new THREE.Vector3()).length() / 2;
  const vfov = THREE.MathUtils.degToRad(camera.fov), hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
  const dist = radius / Math.sin(Math.min(vfov, hfov) / 2) * 0.9;
  camera.position.copy(ctr.clone().add(dir.normalize().multiplyScalar(dist)));
  controls.target.copy(ctr); controls.update();
}
function highlight(name) {
  selected = name;
  for (const p of model.parts) p.g.traverse(o => { if (o.isMesh && o.material.emissive && !o.material.userData.glow) o.material.emissive.setHex(o.material.userData.base ?? 0); });
  const p = model.parts.find(x => x.name === name);
  if (p) p.g.traverse(o => { if (o.isMesh && o.material.emissive) o.material.emissive.setHex(0x6a4a08); });
  list.querySelectorAll('li').forEach(li => li.classList.toggle('on', li.dataset.part === name));
}
function show(key) {
  current = key;
  if (model) { scene.remove(model.root); model.root.traverse(o => { if (o.isMesh || o.isSprite) { o.geometry && o.geometry.dispose(); o.material.map && o.material.map.dispose(); o.material.dispose(); } }); }
  model = key === 'hxtx' ? buildTransmitter() : buildQuad();
  model.root.traverse(o => { if (o.isMesh && o.material.emissive) o.material.userData.base = o.material.emissive.getHex(); });
  model.root.traverse(o => { if (o.userData.helper) o.visible = helpers; });
  scene.add(model.root);
  let total = 0;
  list.innerHTML = model.parts.map(p => {
    const g = p.mass * p.count; total += g;
    return `<li data-part="${esc(p.name)}"><span>${esc(p.name)}</span><span class="pl-price">${g ? `${Math.round(g)} g` : ''}</span></li>`;
  }).join('');
  $('modelTotal').innerHTML = `Total about <b>${total >= 1000 ? (total / 1000).toFixed(2) + ' kg' : Math.round(total) + ' g'}</b> (typical weights: weigh your own parts).`;
  if (renderer) { resize(); frameModel(new THREE.Vector3(...(key === 'hxtx' ? [0.35, 1.05, 1.2] : VIEWS.iso))); }
  document.querySelectorAll('[data-model]').forEach(b => b.classList.toggle('on', b.dataset.model === key));
  const hb = $('helpersBtn'); if (hb) hb.hidden = key !== 'hxquad';
}

list.addEventListener('click', e => {
  const li = e.target.closest('li[data-part]');
  if (li && model) highlight(selected === li.dataset.part ? null : li.dataset.part);
});
document.querySelectorAll('[data-model]').forEach(b => b.onclick = () => b.dataset.model !== current && show(b.dataset.model));
// Default: from behind, above and to the right: the way the pilot sees the quad. Top: nose up.
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => model && frameModel(new THREE.Vector3(...VIEWS[b.dataset.view])));
const helpersBtn = $('helpersBtn');
if (helpersBtn) helpersBtn.onclick = () => {
  helpers = !helpers; helpersBtn.classList.toggle('on', helpers);
  model.root.traverse(o => { if (o.userData.helper) o.visible = helpers; });
};

if (renderer) {
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    const r = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(model.parts.map(p => p.g), true)[0];
    let o = hit && hit.object;
    while (o && !o.userData.partName) o = o.parent;
    highlight(o ? o.userData.partName : null);
    const li = o && [...list.children].find(l => l.dataset.part === o.userData.partName);
    if (li) li.scrollIntoView({ block: 'nearest' });
  });
  new ResizeObserver(resize).observe(host);
  let visible = true;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(host);
  const loop = () => { requestAnimationFrame(loop); if (!visible) return; controls.update(); renderer.render(scene, camera); };
  loop();
}
show('hxquad');
window.__p3d = { show, highlight, camera, frameModel, THREE, get model() { return model; }, get parts() { return list.children.length; } };   // for testing

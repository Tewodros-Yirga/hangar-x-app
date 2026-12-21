// quad-model.js — the detailed three.js models of the Hangar-X F450 quad and the DIY
// transmitter (named, weighed parts). Used by the build manual (project-3d.js) and
// the 3D flight replay (replay-3d.js).
// Units: cm. Axes: nose = +z, up = +y, so the quad's RIGHT is -x (same as the 3D tab).
// Motor numbering (YMFC, as everywhere): 1 front-right CCW, 2 rear-right CW,
// 3 rear-left CCW, 4 front-left CW. Weights are typical: weigh your own parts.
import * as THREE from 'three';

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
// A coil spring (the Ra-01's 433 MHz spring antenna): n turns of radius r, height h, standing up from (0,0,0).
function springGeo(r, h, turns, wire = 0.05) {
  class Helix extends THREE.Curve {
    getPoint(t, target = new THREE.Vector3()) { const a = t * turns * Math.PI * 2; return target.set(r * Math.cos(a), h * t, r * Math.sin(a)); }
  }
  return new THREE.TubeGeometry(new Helix(), Math.max(64, turns * 24), wire, 8, false);
}
// The LoRa Ra-01 module: blue board, metal shield, gold pads; antenna drawn separately.
function loraModule(g, x, y, z) {
  add(g, new THREE.BoxGeometry(1.7, 0.1, 1.6), mat(0x1f4f8f, { r: 0.45 }), x, y, z);
  add(g, new THREE.BoxGeometry(1.4, 0.22, 1.3), mat(COL.metal, { r: 0.25, m: 0.9 }), x, y + 0.16, z);
  for (const sx of [-1, 1]) add(g, new THREE.BoxGeometry(0.08, 0.06, 1.5), mat(COL.gold, { r: 0.3, m: 0.8 }), x + sx * 0.82, y + 0.03, z);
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
// opts.radio: 'nrf24' (default) or 'lora' (the LoRa Ra-01 alternative).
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
  if (opts.radio === 'lora') {
    // LoRa alternative: Ra-01 on a small board with the 4 dividers (1k + 2k), spring antenna standing up
    const rx = M.part('Receiver: Arduino Nano + LoRa Ra-01 + dividers', 14);
    add(rx, new THREE.BoxGeometry(1.8, 0.18, 4.3), mat(0x2675bd, { r: 0.4 }), -3.8, yT + 0.12, -0.6);
    add(rx, new THREE.BoxGeometry(2.2, 0.12, 3.0), mat(0x3a2f1e, { r: 0.6 }), -3.8, yT + 0.1, 3.1);        // perfboard
    loraModule(rx, -3.8, yT + 0.22, 3.6);
    for (let i = 0; i < 4; i++) add(rx, new THREE.CylinderGeometry(0.09, 0.09, 0.6, 10), mat(0xd9b77e, { r: 0.5 }), -4.5 + i * 0.45, yT + 0.25, 2.3, 0, 0, Math.PI / 2);
    add(rx, springGeo(0.28, 3.2, 14), mat(0xd7dbe3, { r: 0.25, m: 0.9 }), -3.0, yT + 0.4, 4.2);
  } else {
    const rx = M.part('Receiver: Arduino Nano + nRF24', 12);
    add(rx, new THREE.BoxGeometry(1.8, 0.18, 4.3), mat(0x2675bd, { r: 0.4 }), -3.8, yT + 0.12, -0.6);
    add(rx, new THREE.BoxGeometry(1.5, 0.15, 2.9), mat(0x28593d, { r: 0.45 }), -3.8, yT + 0.12, 3.0);
    add(rx, new THREE.CylinderGeometry(0.22, 0.28, 6, 12), mat(COL.black, { r: 0.4 }), -4.5, yT + 3.2, 3.7, -0.25, 0, 0.35);
  }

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
  const shell = (() => {                                  // plan view: body with two grips towards you
    const s = new THREE.Shape();
    s.moveTo(-8.5, -5.2); s.lineTo(8.5, -5.2); s.quadraticCurveTo(10.2, -5.2, 10.2, -3.2);
    s.lineTo(10.2, 3.4); s.quadraticCurveTo(10.2, 6.6, 7.6, 7.2); s.quadraticCurveTo(5.6, 7.6, 4.4, 5.8);
    s.lineTo(-4.4, 5.8); s.quadraticCurveTo(-5.6, 7.6, -7.6, 7.2); s.quadraticCurveTo(-10.2, 6.6, -10.2, 3.4);
    s.lineTo(-10.2, -3.2); s.quadraticCurveTo(-10.2, -5.2, -8.5, -5.2);
    return s;
  })();
  const body = M.part('Case (old toy transmitter case or printed)', 120);
  add(body, slab(shell, H, 0.6), mat(0x3b4354, { r: 0.48 }), 0, 0, 0);
  const face = roundedRect(15.8, 8.4, 1.6);
  add(body, slab(face, 0.14), mat(0x4e586d, { r: 0.4 }), 0, H + 0.6, -0.4);
  const logo = decal('HANGAR-X', 5.4, 1.1); logo.position.set(0, H + 0.76, -3.6); body.add(logo);

  // Gimbals: bezel ring, dark well, rubber boot, metal shaft, knurled end
  const yF = H + 0.74;
  for (const [sx, name] of [[1, 'Left stick: throttle / yaw'], [-1, 'Right stick: roll / pitch']]) {
    const g = M.part(name, 18);
    const cx = sx * 5.0, cz = 0.4;
    add(g, new THREE.TorusGeometry(2.25, 0.22, 12, 48), mat(COL.steel, { r: 0.25, m: 0.85 }), cx, yF + 0.05, cz, Math.PI / 2, 0, 0);
    add(g, new THREE.CylinderGeometry(2.1, 2.1, 0.12, 40), mat(COL.rubber, { r: 0.75 }), cx, yF - 0.02, cz);
    add(g, new THREE.CylinderGeometry(0.95, 1.2, 0.45, 32), mat(0x212734, { r: 0.75 }), cx, yF + 0.2, cz);
    add(g, new THREE.CylinderGeometry(0.17, 0.17, 2.6, 12), mat(COL.metal, { r: 0.2, m: 1 }), cx, yF + 1.6, cz);
    add(g, new THREE.CylinderGeometry(0.5, 0.5, 1.0, 24), mat(0x2d3544, { r: 0.45 }), cx, yF + 3.2, cz);
    add(g, new THREE.TorusGeometry(0.5, 0.07, 8, 24), mat(COL.yellow, { r: 0.4 }), cx, yF + 3.45, cz, Math.PI / 2, 0, 0);
  }

  // Toggle switches on the far shoulders
  for (const [x, name, cap] of [[7.2, 'Arm switch', COL.red], [-7.2, 'Mode switch (3-pos)', COL.white], [-5.6, 'Aux switch (3-pos)', COL.yellow]]) {
    const s = M.part(name, 3);
    add(s, new THREE.CylinderGeometry(0.45, 0.45, 0.25, 6), mat(COL.metal, { r: 0.3, m: 0.9 }), x, H + 0.72, -4.2);
    add(s, new THREE.CylinderGeometry(0.12, 0.16, 1.5, 10), mat(COL.metal, { r: 0.2, m: 1 }), x, H + 1.5, -4.45, -0.35, 0, 0);
    add(s, new THREE.SphereGeometry(0.25, 14, 10), mat(cap, { r: 0.4 }), x, H + 2.2, -4.72);
  }

  // Antenna at the back right
  if (opts.radio === 'lora') {
    // LoRa alternative: the Ra-01's 433 MHz spring antenna, out through the case in a clear sleeve
    const ant = M.part('LoRa 433 MHz spring antenna', 2);
    add(ant, new THREE.CylinderGeometry(0.55, 0.6, 0.5, 20), mat(COL.char, { r: 0.45 }), -8.4, H + 0.85, -4.6);
    add(ant, springGeo(0.3, 4.2, 18, 0.06), mat(0xd7dbe3, { r: 0.25, m: 0.9 }), -8.4, H + 1.1, -4.6);
    add(ant, new THREE.CylinderGeometry(0.48, 0.48, 4.4, 20, 1, true), mat(0xbfd6ea, { r: 0.1, extra: { transparent: true, opacity: 0.28, side: THREE.DoubleSide } }), -8.4, H + 3.2, -4.6);
    const tag = decal('433', 1.0, 0.45, { fg: '#7dd3fc', font: 'bold 90px Rajdhani, sans-serif' }); tag.position.set(-8.4, H + 1.12, -4.6); ant.add(tag);
  } else {
    const ant = M.part('nRF24 PA+LNA antenna', 8);
    add(ant, new THREE.BoxGeometry(1.3, 1.1, 1.1), mat(COL.char, { r: 0.45 }), -8.4, H + 0.9, -4.6);
    const stick = new THREE.Group(); stick.position.set(-8.4, H + 1.3, -4.6); stick.rotation.set(-0.35, 0, 0.18); ant.add(stick);
    add(stick, new THREE.CylinderGeometry(0.33, 0.42, 9.5, 16), mat(0x2f3644, { r: 0.38 }), 0, 4.8, 0);
    add(stick, new THREE.CylinderGeometry(0.36, 0.36, 0.3, 16), mat(COL.yellow, { r: 0.4 }), 0, 9.4, 0);
  }

  // Power slider, status LED, speaker grille (buzzer), optional OLED screen
  const pw = M.part('Power switch', 2);
  add(pw, new THREE.BoxGeometry(2.0, 0.08, 0.7), mat(0x222834), 0, yF + 0.0, 2.6);
  add(pw, new THREE.BoxGeometry(0.7, 0.35, 0.5), mat(COL.yellow, { r: 0.4 }), -0.4, yF + 0.17, 2.6);
  const led = M.part('Status LED + buzzer', 2);
  add(led, new THREE.SphereGeometry(0.22, 14, 10), mat(0x34d36a, { r: 0.3, extra: { emissive: 0x1a9c45 } }), 1.6, yF + 0.1, 2.6);
  for (let i = 0; i < 4; i++) add(led, new THREE.BoxGeometry(1.6, 0.05, 0.12), mat(0x222834), 0, yF + 0.02, -2.5 + i * 0.32);
  const txOled = M.part('OLED 0.96" I²C (optional)', 3);
  add(txOled, new THREE.BoxGeometry(2.9, 0.14, 2.2), mat(COL.pcbBlue, { r: 0.4 }), 0, yF + 0.08, 0.2);
  add(txOled, new THREE.BoxGeometry(2.6, 0.10, 1.5), mat(0x162033, { r: 0.25 }), 0, yF + 0.18, 0.2);
  const tscr = decal('TX 99%  RX 99%', 2.4, 1.2, { fg: '#7ee6ff', bg: '#091420', font: 'bold 64px ui-monospace, monospace' });
  tscr.position.set(0, yF + 0.24, 0.2); txOled.add(tscr);

  // Inside (not visible): electronics and battery
  M.part(opts.radio === 'lora' ? 'ESP32 + LoRa Ra-01 + adapter (inside)' : 'ESP32 + nRF24 + adapter (inside)', 24);
  M.part('4×AA batteries (inside, 4.8–6 V)', 95);
  return M;
}


// ----------------------------------------------- Cessna 172 & DA-40 planes ---
// Foam-board fixed-wing builds for Project-C (rc-link-new, target rx = 8 PWM ch).
// Axes: nose = +z, up = +y, wing right = -x. Airframe shells are tagged
// userData.shell = true so X-ray lets you inspect the battery, ESC, Nano, radio & servos inside.
function buildPlane(kind, opts = {}) {
  const M = newModel(), isC = kind === 'cessna', shell = !!opts.xray;
  const shellM = (color, r = 0.52, m = 0.08) => mat(color, { r, m, ...(shell ? { extra: { transparent: true, opacity: 0.24, depthWrite: false } } : {}) });
  const tagShell = o => { o.userData.shell = true; return o; };
  const wingG = (span, root, taper, dihedralDeg, thick = 0.11) => {
    const half = span / 2, tip = root * taper, yD = half * Math.tan(dihedralDeg * D2R);
    const pts = [];
    const sec = (x, y, c, zOff) => [
      [x, y + c * thick * 0.45, zOff + c * 0.3], [x, y + c * thick * 0.55, zOff - c * 0.05],
      [x, y + c * thick * 0.2,  zOff - c * 0.7], [x, y - c * thick * 0.3, zOff + c * 0.3],
    ];
    for (const side of [-1, 1]) {
      const a = sec(0, 0, root, 0), b = sec(side * half, yD, tip, -root * (1 - taper) * 0.25);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        const p0 = a[i], p1 = a[j], p2 = b[j], p3 = b[i];
        pts.push(...(side > 0 ? [...p0, ...p1, ...p2, ...p0, ...p2, ...p3] : [...p0, ...p2, ...p1, ...p0, ...p3, ...p2]));
      }
      pts.push(...(side > 0 ? [...b[0], ...b[2], ...b[1], ...b[0], ...b[3], ...b[2]] : [...b[0], ...b[1], ...b[2], ...b[0], ...b[2], ...b[3]]));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.computeVertexNormals();
    return g;
  };

  // Fuselage, cabin windows / canopy, main wing, struts (Cessna), tail surfaces & pushrods
  const L = isC ? 78 : 76, yG = 9.5, zWing = 6, span = 104, chord = 17, dih = isC ? 2.5 : 5, taper = isC ? 0.86 : 0.62;
  const wingY = isC ? yG + 10.6 : yG + 1.8;
  const fuse = M.part(isC ? 'Fuselage (foam board cabin + tail)' : 'Fuselage (DA-40 teardrop foam)', 125);
  tagShell(add(fuse, new THREE.BoxGeometry(8.8, 10.2, 26), shellM(COL.white), 0, yG + 5.2, 6));                    // cabin / cockpit bay
  tagShell(add(fuse, new THREE.BoxGeometry(7.2, 7.6, 13), shellM(COL.white), 0, yG + 4.8, 25));                    // engine nose bay
  tagShell(add(fuse, new THREE.CylinderGeometry(1.8, 4.4, 34, 8), shellM(COL.white), 0, yG + 5.0, -24, Math.PI / 2 - 0.04, 0, 0)); // tapered tail cone
  const dark = mat(0x232d3f, { r: 0.25, m: 0.2, ...(shell ? { extra: { transparent: true, opacity: 0.35 } } : {}) });
  if (isC) {
    tagShell(add(fuse, new THREE.BoxGeometry(7.6, 3.6, 0.4), dark, 0, yG + 9.2, 18.2, -0.68, 0, 0));               // angled windshield
    for (const sx of [-1, 1]) tagShell(add(fuse, new THREE.BoxGeometry(0.25, 3.3, 14), dark, sx * 4.45, yG + 8.0, 5.5));
  } else {
    tagShell(add(fuse, new THREE.SphereGeometry(4.2, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), dark, 0, yG + 7.2, 9));
    fuse.children[fuse.children.length - 1].scale.set(0.95, 0.85, 2.5);
  }
  for (const sx of [-1, 1]) add(fuse, new THREE.BoxGeometry(0.2, 1.1, 44), mat(COL.yellow), sx * 4.45, yG + 4.4, -2); // trim stripe

  const wing = M.part(isC ? 'Main wing (104 cm, high-wing + ailerons)' : 'Main wing (104 cm, low-wing + winglets)', 165);
  tagShell(add(wing, wingG(span, chord, taper, dih), shellM(COL.white), 0, wingY, zWing));
  for (const sx of [-1, 1]) {
    const tipY = wingY + (span / 2) * Math.tan(dih * D2R);
    add(wing, new THREE.BoxGeometry(0.8, isC ? 1.4 : 6.0, chord * taper * 0.9), mat(COL.yellow), sx * (span / 2 + 0.3), tipY + (isC ? 0 : 2.6), zWing - chord * (1 - taper) * 0.25);
    add(wing, new THREE.BoxGeometry(span * 0.28, 0.45, 3.4), mat(COL.yellow), sx * (span * 0.31), wingY + span * 0.31 * Math.tan(dih * D2R) - 0.1, zWing - chord * 0.72); // aileron
    if (isC) {
      const a = new THREE.Vector3(sx * 4.3, yG + 2.2, zWing - 1.5), b = new THREE.Vector3(sx * 29, wingY + 1.0, zWing - 1.5);
      const st = add(wing, new THREE.CylinderGeometry(0.28, 0.28, a.distanceTo(b), 10), mat(COL.metal, { r: 0.3, m: 0.85 }));
      st.position.copy(a).add(b).multiplyScalar(0.5);
      st.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    }
  }

  const tail = M.part(isC ? 'Tail surfaces (fin, rudder, elevator)' : 'T-tail surfaces (fin, high elevator, rudder)', 42);
  const tailZ = -L / 2 + 2;
  const finS = new THREE.Shape();
  finS.moveTo(0, 0); finS.lineTo(13, 0); finS.lineTo(9, 13.5); finS.lineTo(3, 13.5); finS.closePath();
  const finG = new THREE.ExtrudeGeometry(finS, { depth: 0.55, bevelEnabled: false });
  finG.rotateY(Math.PI / 2); finG.translate(-0.27, 0, -13);
  tagShell(add(tail, finG, shellM(COL.yellow), 0, yG + 5.6, tailZ + 13));
  const hStabY = isC ? yG + 6.4 : yG + 18.8, hStabZ = isC ? tailZ + 3 : tailZ + 0.5;
  tagShell(add(tail, wingG(34, 9.5, 0.75, 0, 0.08), shellM(COL.white), 0, hStabY, hStabZ));
  add(tail, new THREE.BoxGeometry(30, 0.4, 2.8), mat(COL.yellow), 0, hStabY, hStabZ - 6.8);                      // elevator
  add(tail, new THREE.BoxGeometry(0.55, 11.5, 3.0), mat(COL.yellow), 0, yG + 12.2, tailZ - 1.2);                   // rudder

  // Tricycle landing gear + wheels (+ wheel fairings on DA-40)
  const gear = M.part(isC ? 'Landing gear (tricycle, steerable nose)' : 'Landing gear (tricycle + wheel pants)', 36);
  for (const sx of [-1, 1]) {
    const a = new THREE.Vector3(sx * 3.5, yG + 0.5, 3), b = new THREE.Vector3(sx * 11, 2.2, 2);
    const l = add(gear, new THREE.CylinderGeometry(0.28, 0.28, a.distanceTo(b), 10), mat(COL.metal, { m: 0.85 }));
    l.position.copy(a).add(b).multiplyScalar(0.5);
    l.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    add(gear, new THREE.CylinderGeometry(2.2, 2.2, 1.3, 24), mat(COL.black, { r: 0.7 }), b.x, 2.2, b.z, 0, 0, Math.PI / 2);
    add(gear, new THREE.CylinderGeometry(0.9, 0.9, 1.36, 16), mat(COL.metal, { m: 0.8 }), b.x, 2.2, b.z, 0, 0, Math.PI / 2);
    if (!isC) add(gear, new THREE.SphereGeometry(2.4, 16, 12), mat(COL.white), b.x, 2.4, b.z).scale.set(0.65, 1.0, 2.0);
  }
  add(gear, new THREE.CylinderGeometry(0.24, 0.24, 8.2, 10), mat(COL.metal, { m: 0.85 }), 0, 5.6, 26, -0.15, 0, 0);
  add(gear, new THREE.CylinderGeometry(1.75, 1.75, 1.0, 22), mat(COL.black, { r: 0.7 }), 0, 1.8, 26.6, 0, 0, Math.PI / 2);

  // Motor 2814 + prop + spinner
  const mot = M.part('Motor 2814 (~1400 KV) + mount', 70);
  add(mot, new THREE.CylinderGeometry(1.75, 1.75, 3.0, 28), mat(COL.black, { r: 0.35, m: 0.5 }), 0, yG + 5.0, 32.2, Math.PI / 2, 0, 0);
  add(mot, new THREE.CylinderGeometry(1.55, 1.55, 1.0, 24), mat(0x9b622c, { r: 0.45, m: 0.6 }), 0, yG + 5.0, 32.0, Math.PI / 2, 0, 0);
  const prop = M.part('Propeller 9×6 + spinner', 16);
  add(prop, new THREE.ConeGeometry(2.2, 3.2, 24), mat(COL.yellow, { r: 0.35 }), 0, yG + 5.0, 36.2, Math.PI / 2, 0, 0);
  const pHub = new THREE.Group(); pHub.position.set(0, yG + 5.0, 34.4); pHub.rotation.z = 0.55; prop.add(pHub);
  for (const k of [0, 1]) add(pHub, new THREE.BoxGeometry(1.8, 11.4, 0.25), mat(COL.char), 0, (k ? 1 : -1) * 5.7, 0, 0, k ? 0.18 : -0.18, 0);

  // Internal power, ESC BEC, battery at CG, servos, receiver + radio (revealed clearly in X-ray)
  const esc = M.part('ESC 30A (with 5 V BEC -> Nano & servos)', 28);
  add(esc, new THREE.BoxGeometry(2.6, 1.0, 5.0), mat(0x2b5fc0, { r: 0.35 }), 0, yG + 1.8, 22);
  add(esc, new THREE.CylinderGeometry(0.18, 0.18, 6, 8), mat(COL.red), 0.7, yG + 2.0, 17, Math.PI / 2, 0, 0);
  const bat = M.part('Battery 3S 2200 mAh (placed at ~29% MAC CG)', 185);
  add(bat, new THREE.BoxGeometry(3.5, 2.5, 10.6), mat(COL.yellow, { r: 0.45 }), 0, yG + 2.5, 11.5);
  const bLbl = decal('3S 2200', 3.2, 2.2, { fg: '#16171b', font: 'bold 110px Rajdhani, sans-serif' }); bLbl.position.set(0, yG + 3.8, 11.5); bat.add(bLbl);
  const srv = M.part('4 × Micro servos 9 g (2× aileron, elevator, rudder)', 36);
  for (const sx of [-1, 1]) add(srv, new THREE.BoxGeometry(2.3, 1.2, 2.2), mat(0x2563eb), sx * 24, wingY - 0.5, zWing - 3.6);
  add(srv, new THREE.BoxGeometry(1.2, 2.2, 2.3), mat(0x2563eb), -1.8, yG + 4.4, -7.5);
  add(srv, new THREE.BoxGeometry(1.2, 2.2, 2.3), mat(0x2563eb),  1.8, yG + 4.4, -7.5);
  // Pushrods from rear servos to elevator + rudder
  add(srv, new THREE.CylinderGeometry(0.08, 0.08, 24, 6), mat(COL.steel, { m: 0.9 }), -1.5, hStabY - 0.5, -20, Math.PI / 2, 0, 0);
  add(srv, new THREE.CylinderGeometry(0.08, 0.08, 25, 6), mat(COL.steel, { m: 0.9 }),  1.5, yG + 7.2, -20, Math.PI / 2, 0, 0);

  if (opts.radio === 'lora') {
    const rx = M.part('Receiver: Arduino Nano (rx PWM) + LoRa Ra-01 + dividers', 14);
    add(rx, new THREE.BoxGeometry(1.8, 0.2, 4.4), mat(0x2675bd, { r: 0.4 }), 0, yG + 2.8, 0.5);
    loraModule(rx, 0, yG + 3.1, -3.5);
    add(rx, springGeo(0.28, 3.8, 16), mat(0xd7dbe3, { r: 0.25, m: 0.9 }), 0.6, yG + 3.3, -4.1);
  } else {
    const rx = M.part('Receiver: Arduino Nano (rx PWM) + nRF24 + adapter', 12);
    add(rx, new THREE.BoxGeometry(1.8, 0.2, 4.4), mat(0x2675bd, { r: 0.4 }), 0, yG + 2.8, 0.5);
    add(rx, new THREE.BoxGeometry(1.6, 0.2, 3.0), mat(0x28593d, { r: 0.45 }), 0, yG + 3.1, -3.2);
    add(rx, new THREE.CylinderGeometry(0.18, 0.22, 6, 12), mat(COL.black, { r: 0.4 }), 0, yG + 6.2, -4.4, -0.3, 0, 0);
  }

  // Labels (control surfaces & CG)
  for (const [txt, x, y, z, col] of [
    ['AIL (D2)', -33, wingY + 3.5, zWing - 8, '#f1ab15'], ['AIL (D2)', 33, wingY + 3.5, zWing - 8, '#f1ab15'],
    ['ELE (D3)', 0, hStabY + 3.2, hStabZ - 8, '#7dd3fc'], ['RUD (D5)', 0, yG + 19.5, tailZ - 1, '#c4b5fd'],
    ['THR (D4)', 0, yG + 10.5, 35, '#6ee7b7'], ['CG ~29% MAC', 0, wingY + 4.5, zWing + 0.5, '#f1ab15'],
  ]) {
    const sp = textSprite(txt, { fg: col, w: 320, font: 'bold 42px Rajdhani, sans-serif' });
    sp.position.set(x, y, z); sp.scale.set(7.5, 2.3, 1); sp.userData.helper = true; M.root.add(sp);
  }
  return M;
}
const buildCessna = (opts = {}) => buildPlane('cessna', opts);
const buildDa40 = (opts = {}) => buildPlane('da40', opts);

export { buildQuad, buildTransmitter, buildCessna, buildDa40, COL };

// assembly.js — where every finished board and part goes: the transmitter case (shaped like
// the FS-i6 style case it is built into), the F450 frame and the planes. One table of
// positions feeds both the 3D inspector (project-3d.js) and the last chapter of the
// soldering guide (solder-guide.js), so the two can't disagree.
//
// Case units: mm. x right, z towards the pilot, y up out of the face. The case lies on its
// back: tray (back half) y 0..30, lid (front half) y 30..50.
import * as THREE from 'three';
import { offModel, boardAssembly, liveScreen, playScreen, ownMaterials, WIRE_COLOURS, tube, canvasTex } from './solder-guide.js';
import { buildQuad, buildCessna, buildDa40 } from './quad-model.js';
import { buildQ400 } from './q400-model.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const M = (color, r = 0.6, m = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, ...extra });
const YELLOW = 0xf1ab15;
export const CASE = { face: 50, join: 30, plate: 2.4, wall: 2.6 };
const UNDER = CASE.face - CASE.plate;              // underside of the lid

// ------------------------------------------------------------------ the case ---
function outline(t, inset = 0) {
  const kx = 1 - inset / 88, kz = 1 - inset / 75, P = (x, z) => [x * kx, (z - 1) * kz + 1];
  const right = [[56, -74], [70, -72, 79, -60], [87, -40, 88, -14], [88.5, 18], [88, 44, 83, 60], [79, 76, 62, 76]];
  t.moveTo(...P(0, -74));
  for (const p of right) p.length === 2 ? t.lineTo(...P(...p)) : t.quadraticCurveTo(...P(p[0], p[1]), ...P(p[2], p[3]));
  t.lineTo(...P(-62, 76));
  const back = [[-79, 76, -83, 60], [-88, 44, -88.5, 18], [-88, -14], [-87, -40, -79, -60], [-70, -72, -56, -74]];
  for (const p of back) p.length === 2 ? t.lineTo(...P(...p)) : t.quadraticCurveTo(...P(p[0], p[1]), ...P(p[2], p[3]));
  t.lineTo(...P(0, -74));
  return t;
}
function rr(t, cx, cz, w, d, r) {                  // rounded rectangle as Shape or Path
  const x = cx - w / 2, z = cz - d / 2;
  t.moveTo(x + r, z); t.lineTo(x + w - r, z); t.quadraticCurveTo(x + w, z, x + w, z + r); t.lineTo(x + w, z + d - r); t.quadraticCurveTo(x + w, z + d, x + w - r, z + d);
  t.lineTo(x + r, z + d); t.quadraticCurveTo(x, z + d, x, z + d - r); t.lineTo(x, z + r); t.quadraticCurveTo(x, z, x + r, z); return t;
}
const hole = (x, z, r) => { const p = new THREE.Path(); p.absarc(x, z, r, 0, Math.PI * 2, true); return p; };
const slot = (x, z, w, d, r = 1) => rr(new THREE.Path(), x, z, w, d, r);
function plate(shape, h, y, bevel = 0) {           // plan-view shape pushed up from y to y + h
  const g = new THREE.ExtrudeGeometry(shape, { depth: h - bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 28 });
  g.rotateX(Math.PI / 2); g.translate(0, y + h - bevel, 0); return g;
}
function print(w, d, draw, extra = {}) {           // a printed label lying on the face
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: canvasTex(w, d, draw, 16), transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, ...extra }));
  m.rotation.x = -Math.PI / 2; return m;
}
const words = (txt, w, d, size, color = '#f3f3f3') => print(w, d, (c) => { c.fillStyle = color; c.font = `700 ${size}px Rajdhani, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, w / 2, d / 2 + size * 0.06); });

// Openings in the lid: [x, z, w, d] or [x, z, r]. The guide prints this list.
export const OPENINGS = {
  oled: [0, 40, 25, 14], finger: [62, 42, 18.5, 20.5], led: [-11.4, 9.4, 3.6], boot: [-36, 40, 3.5],
  arm: [62, -52, 8.6, 13.6], power: [-62, 46, 8.6, 13.6], mode: [-62, -52, 3.1], aux: [-46, -58, 3.1],
};
const STICKS = [[-54, -12], [54, -12]];
const BUZZ = [7.6, 14.5];                          // over the buzzer on the board
const BOSSES = [[-76, -34], [76, -34], [-76, 52], [78, 14]];

function buildCase() {
  const black = M(0x25272c, 0.5), inner = M(0x33363d, 0.7), dark = M(0x0c0d10, 0.7), chrome = M(0xc4c9d1, 0.25, 0.9), silver = M(0xaeb4bd, 0.35, 0.75);
  const nm = (o, n) => { o.userData.pieceName = n; o.castShadow = o.receiveShadow = true; return o; };
  const add = (g, geo, m, n, x = 0, y = 0, z = 0) => { const o = nm(new THREE.Mesh(geo, m), n); o.position.set(x, y, z); g.add(o); return o; };
  const ring = (y, h) => { const s = outline(new THREE.Shape()); s.holes.push(outline(new THREE.Path(), CASE.wall)); return plate(s, h, y); };

  // ---- back half
  const tray = new THREE.Group();
  const floor = outline(new THREE.Shape()); floor.holes.push(slot(0, -41, 56, 50, 2));
  add(tray, plate(floor, 2.2, 0), black, 'Back half: floor');
  add(tray, ring(2.2, CASE.join - 2.2), black, 'Back half: walls');
  for (const [x, z] of BOSSES) { const s = new THREE.Shape(); s.absarc(x, z, 3.4, 0, Math.PI * 2); s.holes.push(hole(x, z, 1.2)); add(tray, plate(s, CASE.join - 3, 2.2), inner, 'Screw post'); }
  add(tray, new THREE.BoxGeometry(13, 8, 1.2), dark, 'USB opening (12 × 8 mm)', -15.2, 24.8, 75.7);
  // carry handle: two legs and a bar, like the real one
  const h = new THREE.Shape(); h.moveTo(-52, -70); h.lineTo(-46, -108); h.quadraticCurveTo(-45, -115, -38, -115); h.lineTo(38, -115); h.quadraticCurveTo(45, -115, 46, -108); h.lineTo(52, -70); h.lineTo(-52, -70);
  const hi = new THREE.Path(); hi.moveTo(-41, -70.5); hi.lineTo(-36, -102); hi.quadraticCurveTo(-35.4, -106, -32, -106); hi.lineTo(32, -106); hi.quadraticCurveTo(35.4, -106, 36, -102); hi.lineTo(41, -70.5); hi.lineTo(-41, -70.5); h.holes.push(hi);
  add(tray, plate(h, 12, 13, 1.4), black, 'Carry handle');
  add(tray, new THREE.BoxGeometry(16, 13.6, 12), inner, 'Handle clip', 0, 19, -110.5);

  const door = new THREE.Group();
  add(door, plate(rr(new THREE.Shape(), 0, -41, 66, 60, 4), 1.8, -1.9, 0.4), M(0x23262d, 0.6), 'Battery door');
  for (let i = 0; i < 4; i++) add(door, new THREE.BoxGeometry(26, 0.6, 1.4), inner, 'Grip lines', 0, -2.1, -20 - i * 3);

  // ---- front half
  const lid = new THREE.Group();
  const cut = s => {
    for (const [x, z] of STICKS) s.holes.push(hole(x, z, 24));
    for (const o of Object.values(OPENINGS)) s.holes.push(o.length === 3 ? hole(...o) : slot(...o));
    for (let i = 0; i < 7; i++) { const a = i * Math.PI / 3; s.holes.push(hole(BUZZ[0] + (i < 6 ? Math.cos(a) * 3.4 : 0), BUZZ[1] + (i < 6 ? Math.sin(a) * 3.4 : 0), 0.9)); }
    return s;
  };
  add(lid, plate(cut(outline(new THREE.Shape())), CASE.plate, UNDER, 0.9), black, 'Front face');
  add(lid, ring(CASE.join, UNDER - CASE.join), black, 'Front half: walls');
  for (const [x, z] of BOSSES) add(lid, new THREE.CylinderGeometry(3.2, 3.2, UNDER - CASE.join, 20), inner, 'Screw post', x, (UNDER + CASE.join) / 2, z);
  // stick bowls and their bright rings
  const bowl = new THREE.LatheGeometry([[24.4, 1.2], [23.4, 0.4], [20, -2.6], [13, -4.6], [8.4, -4.9]].map(p => new THREE.Vector2(...p)), 56);
  for (const [x, z] of STICKS) {
    add(lid, bowl, M(0x0e0f12, 0.28, 0.2, { side: THREE.DoubleSide }), 'Stick bowl', x, CASE.face, z);
    const t = add(lid, new THREE.TorusGeometry(25, 1.5, 12, 64), chrome, 'Stick ring', x, CASE.face + 0.5, z); t.rotation.x = Math.PI / 2;
  }
  // upper panel: silver badge, the old case's two knobs, striped corners with the switches
  add(lid, plate(rr(new THREE.Shape(), 0, -51, 58, 34, 6), 1, CASE.face, 0.4), silver, 'Top panel (the tag reader sits under it)');
  const badge = print(40, 9, (c, w, d) => { c.fillStyle = '#0c0d10'; c.beginPath(); c.roundRect(0, 0, w, d, 2); c.fill(); c.fillStyle = '#f1ab15'; c.font = '700 7px Rajdhani, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('HANGAR-X', w / 2, d / 2 + 0.5); });
  badge.position.set(0, CASE.face + 1.05, -45); lid.add(nm(badge, 'Badge'));
  const tap = words('HOLD THE TAG HERE', 40, 5, 3.2, '#15171b'); tap.position.set(0, CASE.face + 1.05, -38); lid.add(nm(tap, 'Tag spot'));
  for (const sx of [-1, 1]) {
    add(lid, new THREE.CylinderGeometry(5.4, 6, 6, 32), black, 'Old knob (not used)', sx * 15, CASE.face + 4, -58);
    add(lid, new THREE.CylinderGeometry(4.2, 4.2, 0.6, 32), chrome, 'Old knob (not used)', sx * 15, CASE.face + 7.2, -58);
    const cs = new THREE.Shape(); cs.moveTo(sx * 35, -69); cs.lineTo(sx * 58, -69); cs.quadraticCurveTo(sx * 73, -67, sx * 77, -50); cs.lineTo(sx * 74, -42); cs.lineTo(sx * 40, -42); cs.quadraticCurveTo(sx * 34, -44, sx * 34, -52); cs.lineTo(sx * 35, -69);
    if (sx < 0) cs.holes.push(hole(...OPENINGS.mode), hole(...OPENINGS.aux)); else cs.holes.push(slot(...OPENINGS.arm), hole(46, -58, 3));
    add(lid, plate(cs, 0.7, CASE.face), M(YELLOW, 0.45), 'Switch panel');
    if (sx > 0) add(lid, new THREE.CylinderGeometry(3.6, 3.6, 1.6, 24), black, 'Plug in the spare switch hole', 46, CASE.face + 0.8, -58);
  }
  const lab = (t, x, z, w = 16, col = '#15171b', y = 0.75) => { const o = words(t, w, 4.4, 3.8, col); o.position.set(x, CASE.face + y, z); lid.add(nm(o, 'Label')); };
  lab('MODE', -62, -44.4); lab('AUX', -46, -49); lab('ARM', 73, -52, 10);
  // middle: lanyard hook, trims (old ones, unused)
  add(lid, new THREE.BoxGeometry(7, 3, 16), chrome, 'Neck-strap hook', 0, CASE.face + 1.5, -14);
  const hook = add(lid, new THREE.TorusGeometry(4, 1.2, 10, 28, Math.PI), chrome, 'Neck-strap hook', 0, CASE.face + 3, -14); hook.rotation.y = Math.PI / 2;
  for (const sx of [-1, 1]) {
    add(lid, new THREE.BoxGeometry(4.5, 2, 13), inner, 'Trim button (not used)', sx * 22, CASE.face + 1, -14);
    add(lid, new THREE.BoxGeometry(13, 2, 4.5), inner, 'Trim button (not used)', sx * 47, CASE.face + 1, 17.5);
  }
  // screen panel
  const sp = rr(new THREE.Shape(), 0, 47, 96, 46, 7);
  sp.holes.push(slot(...OPENINGS.oled), hole(...OPENINGS.boot));
  add(lid, plate(sp, 1, CASE.face, 0.4), M(0x101216, 0.32, 0.15), 'Screen panel');
  const frame = rr(new THREE.Shape(), 0, 47, 96, 46, 7); frame.holes.push(rr(new THREE.Path(), 0, 47, 94, 44, 6.2));
  add(lid, plate(frame, 0.3, CASE.face + 0.9), M(YELLOW, 0.4), 'Screen panel edge');
  const win = rr(new THREE.Shape(), 0, 40, 31, 20, 2); win.holes.push(slot(...OPENINGS.oled));
  add(lid, plate(win, 0.4, CASE.face + 0.9), silver, 'Screen frame');
  lab('BOOT', -36, 47.5, 14, '#f1ab15', 1.15); lab('DIY · 2.4 GHz · 6 CH', 0, 58, 46, '#aeb4bd', 1.15); lab('POWER', -62, 57.5, 18, '#f1ab15', 0.1); lab('PILOT LOCK', 62, 57.5, 24, '#f1ab15', 0.1);
  return { tray, door, lid };
}

// ------------------------------------------------------- what goes where (mm) ---
// side: which half it is fixed to. rot: turn about y. from: which way it comes in.
const TX_ITEMS = [
  { id: 'bat', side: 'tray', at: [0, 2.4, -41], rot: Math.PI / 2, name: '4×AA battery holder', tag: '4×AA batteries', mass: 95 },
  { id: 'board', side: 'tray', at: [0, 10, 31], name: 'Main board (ESP32 on perfboard)', tag: 'Main board', mass: 45 },
  { id: 'radio', side: 'tray', at: [62, 4, -24], name: 'nRF24 PA+LNA radio on its 3.3 V adapter', tag: 'Radio + adapter', mass: 14 },
  { id: 'ant', side: 'tray', at: [66, 16.5, -76], name: '2.4 GHz antenna (never power the radio without it)', tag: 'Antenna', mass: 10 },
  { id: 'ls', side: 'lid', at: [-54, 34, -12], name: 'Left stick: throttle / yaw (GPIO 33 / 32)', tag: 'Left stick', mass: 6 },
  { id: 'rs', side: 'lid', at: [54, 34, -12], name: 'Right stick: roll / pitch (GPIO 36 / 39)', tag: 'Right stick', mass: 6 },
  { id: 'sw2', side: 'lid', at: [-62, 37.4, -52], name: 'MODE switch (3-position, GPIO 26 / 13)', tag: 'MODE switch', mass: 4 },
  { id: 'sw3', side: 'lid', at: [-46, 37.4, -58], name: 'AUX switch (3-position, GPIO 16 / 17)', tag: 'AUX switch', mass: 4 },
  { id: 'sw1', side: 'lid', at: [62, 38.2, -52], name: 'ARM switch (GPIO 25)', tag: 'ARM switch', mass: 3 },
  { id: 'psw', side: 'lid', at: [-62, 38.2, 46], name: 'Power switch', tag: 'Power switch', mass: 3 },
  { id: 'oled', side: 'lid', at: [0, 44.5, 37.5], name: 'OLED screen 0.96" (I²C)', tag: 'OLED screen', mass: 4 },
  { id: 'tag', side: 'lid', at: [0, 43, -47], rot: Math.PI / 2, name: 'Tag reader RC522: aircraft tags (GPIO 12)', tag: 'Tag reader', mass: 9 },
  { id: 'fin', side: 'lid', at: [62, 33.6, 33], rot: -Math.PI / 2, name: 'Fingerprint sensor: pilot lock (GPIO 34 / 2)', tag: 'Fingerprint sensor', mass: 20 },
  { id: 'btn', side: 'lid', at: [-36, 40, 40], name: 'BOOT button on the lid (joined to the ESP32\'s own BOOT button)', tag: 'BOOT button', mass: 1 },
  { id: 'pipe', side: 'lid', at: [-11.4, 24, 9.4], name: 'Light pipe: a piece of clear glue stick over the status light', tag: 'Light pipe', mass: 1 },
];

function smallPart(id) {
  const g = new THREE.Group(), add = (geo, m, x, y, z, n) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.userData.pieceName = n; g.add(o); return o; };
  if (id === 'ant') {
    const br = M(0xd6b04c, 0.3, 1), rub = M(0x15161a, 0.5);
    add(new THREE.CylinderGeometry(3.1, 3.1, 8, 6), br, 0, 0, 1, 'SMA nut (outside the case)').rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(4, 4, 11, 24), rub, 0, 2, -5, 'Hinge');
    const rod = new THREE.Group(); rod.position.set(0, 6, -5); rod.rotation.x = -0.62; rod.userData.pieceName = 'Antenna rod'; g.add(rod);
    const a = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 4, 96, 24), rub); a.position.y = 48; a.castShadow = true; rod.add(a);
    const c = new THREE.Mesh(new THREE.SphereGeometry(3.1, 20, 10, 0, 7, 0, Math.PI / 2), rub); c.position.y = 96; rod.add(c);
    const y = new THREE.Mesh(new THREE.CylinderGeometry(3.95, 4.05, 3, 24), M(YELLOW, 0.45)); y.position.y = 5; rod.add(y);
  } else if (id === 'btn') {
    add(new THREE.BoxGeometry(6.2, 4, 6.2), M(0x15161a, 0.6), 0, 5.4, 0, 'Push button from the old transmitter');
    add(new THREE.CylinderGeometry(2.9, 2.9, 6.4, 24), M(YELLOW, 0.45), 0, 9.8, 0, 'Button cap');
  } else if (id === 'pipe') {
    add(new THREE.CylinderGeometry(3.4, 3.4, 26.6, 24), M(0xe9f6ec, 0.15, 0, { transparent: true, opacity: 0.75, emissive: 0x34d36a, emissiveIntensity: 0.55 }), 0, 13.3, 0, 'Clear glue stick, 27 mm');
  }
  return g;
}

// The transmitter: items as { id, obj (posed, mm), pins, side, … } plus the three case pieces.
function txItems() {
  const asm = boardAssembly('tx'), off = new Map(asm.board.off.map(o => [o.id, o]));
  const items = TX_ITEMS.map(d => {
    let obj, pins = {};
    if (d.id === 'board') obj = asm.obj;
    else if (off.has(d.id)) ({ obj, pins } = offModel({ ...off.get(d.id), below: true, noAnt: true }));
    else obj = smallPart(d.id);
    obj.position.set(...d.at); obj.rotation.y = d.rot || 0;
    return { ...d, obj, pins };
  });
  if (!off.has('radio')) throw new Error('no radio in the board table');
  return { items, asm };
}

// ------------------------------------------------------------- 3D inspector ---
// Offsets in cm at "fully apart". Layers go straight up in the order you'd open it.
const TX_APART = { door: [0, -4, 0], tray: [0, 0, 0], bat: [0, 6, -1], board: [0, 6, 1], radio: [2.5, 6, 0], ant: [3.5, 6, -3], pipe: [0, 13.5, 0], btn: [-2, 19, 1],
  ls: [-1.5, 19, 0], rs: [1.5, 19, 0], sw2: [-2, 19, -1], sw3: [-0.5, 19, -1.5], sw1: [2, 19, -1], psw: [-2, 19, 1.5], oled: [0, 19, 1.5], tag: [0, 19, -2], fin: [2, 19, 1.5], lid: [0, 30, 0] };

// The little screen, floating big above the case: live, turned to the viewer, tap = next page.
function screenHologram() {
  const g = new THREE.Group(), W = 13, H = 6.5, C = 0x7fd4ff, base = new THREE.Vector3(0, 4.85, 3.75);
  g.position.set(0, 13.5, -9); g.userData.helper = true;
  const face = new THREE.Group(); g.add(face);
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: liveScreen(), toneMapped: false, transparent: true, opacity: 0.94, side: THREE.DoubleSide }));
  pic.userData.oledScreen = true; pic.renderOrder = 6; face.add(pic);
  const w = W / 2 + 0.35, h = H / 2 + 0.35, k = 0.9, seg = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) seg.push(sx * w, sy * h, 0, sx * (w - k), sy * h, 0, sx * w, sy * h, 0, sx * w, sy * (h - k), 0);
  const corners = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(seg, 3)), new THREE.LineBasicMaterial({ color: 0xf1ab15 })); corners.renderOrder = 7; face.add(corners);
  // the beam: four thin sheets of light from the real screen up to the floating one
  const beam = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: C, vertexColors: true, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const pos = new THREE.Float32BufferAttribute(new Float32Array(8 * 3), 3), col = new Float32Array(24).fill(1); col.fill(0.12, 12);
  beam.geometry.setAttribute('position', pos); beam.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
  beam.geometry.setIndex([0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]); beam.frustumCulled = false; beam.renderOrder = 5; g.add(beam);
  for (const o of [pic, corners, beam]) o.userData.helper = true;
  const v = new THREE.Vector3(), low = [[-1.15, 0.58], [1.15, 0.58], [1.15, -0.58], [-1.15, -0.58]], high = [[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, -H / 2], [-W / 2, -H / 2]];
  // (before the first mesh of the group is drawn; the matrices are refreshed by hand)
  pic.onBeforeRender = (r, s, cam) => { playScreen(); face.quaternion.copy(cam.quaternion); g.updateMatrixWorld(true); pic.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, pic.matrixWorld); };
  beam.onBeforeRender = (r, s, cam) => {
    face.quaternion.copy(cam.quaternion); g.updateMatrixWorld(true);
    low.forEach(([x, z], i) => pos.setXYZ(i, base.x + x - g.position.x, base.y - g.position.y, base.z - z * 0.95 - g.position.z));
    high.forEach(([x, y], i) => { v.set(x, y, 0).applyQuaternion(face.quaternion); pos.setXYZ(4 + i, v.x, v.y, v.z); });
    pos.needsUpdate = true;
  };
  return g;
}

export function buildTransmitter() {
  const root = new THREE.Group(), parts = [];
  const put = (id, name, tag, mass, obj) => {
    ownMaterials(obj);
    obj.scale.setScalar(0.1); obj.position.multiplyScalar(0.1);
    Object.assign(obj.userData, { partName: name, tag, massG: mass, apart: TX_APART[id] });
    root.add(obj); parts.push({ name, mass, count: 1, g: obj });
  };
  const c = buildCase(), { items } = txItems();
  // lying on its back: lift everything so the battery door rests on the ground
  put('tray', 'Case: back half (tray)', 'Back half', 90, c.tray); put('door', 'Battery door', 'Battery door', 8, c.door); put('lid', 'Case: front half (lid with the controls)', 'Front half', 85, c.lid);
  for (const it of items) put(it.id, it.name, it.tag, it.mass, it.obj);
  root.add(screenHologram());
  return { root, parts };
}
// Quad and planes: the frame from quad-model.js with the real boards on it
function craftBoards(kind) {
  const quad = kind === 'quad', fc = boardAssembly(quad ? 'fc' : 'pfc'), rx = boardAssembly('rx');
  const off = (id, extra = {}) => offModel({ ...fc.board.off.find(o => o.id === id), ...extra }).obj;
  return { fc: fc.obj, rx: rx.obj, radio: offModel(rx.board.off.find(o => o.model === 'radio')).obj, oled: quad ? off('oled') : null };
}
export function buildCraft(kind, opts = {}) {
  const boards = craftBoards(kind); Object.values(boards).forEach(b => b && ownMaterials(b));
  return (kind === 'quad' ? buildQuad : kind === 'da40' ? buildDa40 : kind === 'q400' ? buildQ400 : buildCessna)({ ...opts, boards });
}

// ------------------------------------------------------ the guide's last chapter ---
const HINGE = V(95, 30, 0);                       // opens to the right: the board's plugs are on that side, so the wires stay short
// Returns { root, show(ids, focus), setLid(0 closed..1 open), lidT, focusBox(ids), dispose }
export function mountScene(kind) {
  return kind === 'tx' ? txMount() : craftMount(kind);
}
function txMount() {
  const root = new THREE.Group(), c = buildCase(), { items, asm } = txItems();
  const pivot = new THREE.Group(), inner = new THREE.Group(); pivot.position.copy(HINGE); inner.position.copy(HINGE).negate(); pivot.add(inner); root.add(pivot);
  const objs = new Map([['tray', c.tray], ['door', c.door], ['lid', c.lid]]);
  root.add(c.tray, c.door); inner.add(c.lid);
  for (const [n, o] of [['Case: back half', c.tray], ['Battery door', c.door], ['Case: front half', c.lid]]) o.userData.itemName = n;
  for (const it of items) { ownMaterials(it.obj); it.obj.userData.itemName = it.name; objs.set(it.id, it.obj); (it.side === 'lid' ? inner : root).add(it.obj); }
  const home = new Map([...objs].map(([id, o]) => [id, o.position.clone()]));
  // wires: from each part's pin to its plug on the board, following the lid as it moves
  const byLabel = new Map(asm.board.off.map(o => [o.label ?? o.id, o.id])), item = id => items.find(i => i.id === id);
  const boardAt = V(...item('board').at);
  const wires = [];
  for (const o of asm.board.off) for (const w of o.wires) {
    const me = item(o.id); if (!me?.pins[w[0]]) continue;
    const plug = asm.plug(...w[1]), other = plug ? null : item(byLabel.get(w[1][0]));
    if (!plug && !other?.pins[w[1][1]]) continue;
    const end = (it, n) => () => { it.obj.updateWorldMatrix(true, false); return root.worldToLocal(it.obj.localToWorld(it.pins[n].clone())); };
    wires.push({ of: o.id, needs: [o.id, plug ? 'board' : other.id], a: end(me, w[0]), b: plug ? () => plug.clone().add(boardAt) : end(other, w[1][1]), lidA: me.side === 'lid', lidB: !plug && other.side === 'lid', zone: me.at[2], col: WIRE_COLOURS[w[2]] });
  }
  // the two wires of the lid's BOOT button go to the ESP32's own button
  for (const [k, col] of [[-1.8, 0xf1c21b], [1.8, 0x1a1a1a]]) {
    const b = item('btn'); b.pins[k] = V(k, 3, 0);
    wires.push({ of: 'btn', needs: ['btn', 'board'], a: () => root.worldToLocal(b.obj.localToWorld(b.pins[k].clone())), b: () => boardAt.clone().add(V(-7.7 + k, 15.5, 38.6)), lidA: true, zone: 40, col });
  }
  const wireGroup = new THREE.Group(); root.add(wireGroup);
  const mats = new Map(), wm = c2 => { if (!mats.has(c2)) mats.set(c2, M(c2, 0.5)); return mats.get(c2); };
  let lidT = 1, shown = new Set(), showWires = false;
  function drawWires(final = true) {
    wireGroup.traverse(o => o.geometry?.dispose()); wireGroup.clear();
    if (!showWires) return;
    root.updateMatrixWorld(true);
    wires.forEach((w, i) => {
      if (!w.needs.every(n => shown.has(n))) return;
      const a = w.a(), b = w.b(), k = i % 7, open = lidT, dip = p => p.clone().add(V(0, w.lidA && open > 0.5 ? 7 : -4, 0));
      const pts = [a, dip(a)];
      // two bundles over the fold: upper parts through one, lower parts through the other
      const up = w.zone < 0, side = (k % 3 - 1) * 1.3, high = Math.floor(k / 3) * 1.3;
      if (w.lidA && !w.lidB) {
        const z = (up ? 12 : 44) + side, y = open > 0.5 ? 33.5 + high : 27 + high;
        if (open > 0.02) pts.push(root.worldToLocal(inner.localToWorld(V(70, 38 - high, z))));
        pts.push(V(80, y, z), V(48, 27 + high, z * 0.5 + b.z * 0.5));
      } else if (w.lidB && !w.lidA) {      // battery to the power switch: down the right side, then over with the lower bundle
        pts.push(V(44, 24, a.z), V(70, 28, 20), V(80, open > 0.5 ? 33 : 27, 48));
        if (open > 0.02) pts.push(root.worldToLocal(inner.localToWorld(V(70, 38, 48))));
      } else if (w.lidB) pts.push(a.clone().lerp(b, 0.5).add(V(0, open > 0.5 ? 6 : -5, 0)));
      else pts.push(V(a.x * 0.45 + b.x * 0.55, 27 + k * 0.5, a.z * 0.45 + b.z * 0.55));
      pts.push(b.clone().add(V(0, w.lidB ? (open > 0.5 ? 4 : -4) : 5, 0)), b);
      wireGroup.add(tube(pts, 0.55, wm(w.col), final ? 44 : 18));
    });
  }
  function setLid(t, final = true) { lidT = t; pivot.rotation.z = -Math.PI * t; if (showWires) drawWires(final); }
  function show(ids, withWires) { shown = new Set(ids); for (const [id, o] of objs) o.visible = shown.has(id); showWires = !!withWires; drawWires(); }
  setLid(1);
  return { root, objs, home, show, setLid, get lidT() { return lidT; }, hasLid: true, floor: -6, setDrop(id, k) { const o = objs.get(id), h = home.get(id); if (!o) return; o.position.copy(h); const it = item(id); o.position.y += (id === 'door' || (it?.side === 'lid' && lidT > 0.5) ? -1 : 1) * 45 * k; } };
}
function craftMount(kind) {
  const m = buildCraft(kind, { xray: kind !== 'quad' }), root = new THREE.Group();
  m.root.scale.setScalar(10); root.add(m.root);
  const objs = new Map();
  for (const p of m.parts) objs.set(p.name, p.g);
  m.root.traverse(o => { if (o.userData.helper) o.visible = false; });
  const home = new Map([...objs].map(([id, o]) => [id, o.position.clone()]));
  const match = ids => new Set([...objs.keys()].filter(n => ids.some(i => n.startsWith(i))));
  return { root, objs, home, hasLid: false, floor: -1, lidT: 0, setLid() {},
    show(ids) { const s = ids === 'all' ? new Set([...objs.keys()].filter(n => !n.startsWith('Propeller'))) : match(ids);   // propellers go on last, after the setup
      for (const [n, o] of objs) o.visible = s.has(n); },
    setDrop(id, k) { for (const n of match([id])) { objs.get(n).position.copy(home.get(n)); objs.get(n).position.y += 7 * k; } }, match };
}

// ------------------------------------------------------------------- the steps ---
const T_ALL = TX_ITEMS.map(i => i.id);
export function mountSteps(kind, craft) {
  if (kind === 'tx') return txSteps();
  return kind === 'rx' ? rxSteps(craft) : kind === 'fc' ? fcSteps() : craft === 'q400' ? twinSteps() : pfcSteps();
}
function txSteps() {
  const P = 'Into the case', S = [], have = ['tray', 'lid'];
  const step = (o) => { const add = o.add || []; have.push(...add.filter(a => !have.includes(a))); S.push({ phase: P, view: 'top', done: o.done, title: o.title, text: o.text, asm: { ids: o.ids || have.slice(), focus: o.focus || add, drop: add, lid: o.lid ?? 1, wires: !!o.wires } }); };
  step({ title: 'Empty the old case and lay everything out', ids: ['tray', 'lid', ...T_ALL], focus: ['tray', 'lid'],
    text: 'Batteries out. Undo the back screws, lift the front half off and take the old circuit board out. Keep the screws, the <b>neck-strap hook</b>, the switch holes, one <b>push button</b> and the battery contacts.<br><br>Lay the two halves side by side like an open book and put every part in its place <b>without glue</b>. The picture shows the best places: batteries low and central, radio in the top corner away from them, main board at the bottom so its USB port reaches the edge.<br><br><i>The picture is drawn from photos, not from your case.</i> Measure yours: the board needs about <b>70 × 85 mm</b> of floor and <b>30 mm</b> of height. Tight? Move the board, not the radio.',
    done: 'Everything lies in place, and the halves still close with nothing pressing.' });
  step({ title: 'Cut the openings in the front half', ids: ['lid'], focus: ['lid'], lid: 0,
    text: `Use the old holes wherever they fit. Mark the rest on masking tape from <b>your own parts</b>, drill small holes inside the line, cut between them and file to size:<ul class="sg-list"><li>Screen: <b>25 × 14 mm</b> (the lit area only)</li><li>Fingerprint window: <b>18.5 × 20.5 mm</b></li><li>ARM and power rockers: <b>8.6 × 13.6 mm</b> each</li><li>MODE and AUX: <b>6 mm</b> holes</li><li>BOOT button and light: <b>7 mm</b> holes</li><li>Buzzer: 7 holes of <b>2 mm</b>, right above it</li></ul>The tag reader needs no hole: it reads through plastic (not through metal: peel off any metal badge).<br><br>Eye protection on. Do this with <b>no electronics in the case</b>: plastic dust and drill bits kill boards.`,
    done: 'Each part passes through its hole from the right side; no dust left.' });
  step({ title: 'Cut the USB and antenna openings', ids: ['tray'], focus: ['tray'],
    text: 'In the <b>bottom edge</b> of the back half: a <b>12 × 8 mm</b> slot for the USB plug, in line with the ESP32\'s port. With it you can upload new programs without opening the case.<br><br>In the <b>top edge</b>, at the right corner: a <b>6.5 mm</b> hole for the antenna connector.',
    done: 'A USB plug goes in; the antenna thread fits its hole.' });
  step({ title: 'Give BOOT a second button', add: ['btn', 'board'], focus: ['board', 'btn'], wires: true,
    text: 'You use the ESP32\'s <b>BOOT</b> button all the time: stick calibration, screen pages, binding, and the emergency stop if the throttle stick breaks. In a closed case you can\'t reach it, so give it a twin.<br><br>Unplug the ESP32. Solder two thin wires (15 cm) to two legs of its BOOT button that <b>beep only while you press it</b> (multimeter), and the other ends to the push button from the old transmitter. Either way round works. Glue the wires down so they can\'t pull on the little button.<br><br><b>Check that it is BOOT, not EN:</b> EN restarts the transmitter.',
    done: 'The multimeter beeps while you press either button, and stays silent when you let go.' });
  step({ title: 'Battery holder', add: ['bat'],
    text: 'Use the case\'s own battery bay if it gives <b>4 × AA in series</b> (about 6 V with fresh cells). Otherwise fix the holder in the middle with foam tape, not glue, so you can replace it.<br><br><b>Cells out</b> until the case is closed. Red wire to the power switch, black to J5 GND.',
    done: 'The holder doesn\'t move and you can change cells through the battery door.' });
  step({ title: 'Main board', add: ['board'],
    text: 'Four <b>8–10 mm standoffs</b> in the board\'s corners (or thick foam tape), USB port in line with its slot. The copper side must touch nothing: put a sheet of thin plastic or card under it.<br><br>Glue the standoffs to the case, <b>never glue the board itself</b>: you may need to repair a joint. Keep hot glue off the ESP32\'s metal can and its antenna end.',
    done: 'The board is firm, a USB plug reaches it, no joint touches plastic or metal.' });
  step({ title: 'Radio and antenna', add: ['radio', 'ant'],
    text: 'Radio in the top right corner, gold connector through the antenna hole. Tighten the <b>nut on the outside</b> by hand plus a quarter turn, then a strip of foam tape under the adapter.<br><br>Keep 2 cm or more between the radio and the battery holder. Its cable to J6 stays <b>10 cm or shorter</b>. Screw the antenna on now and leave it on: powering this radio without an antenna can damage it.',
    done: 'The connector doesn\'t turn when you move the antenna.' });
  step({ title: 'The two sticks', add: ['ls', 'rs'],
    text: 'Sticks into the round openings from the inside. The one <b>without a spring</b> (it stays where you leave it) is the <b>LEFT</b> one: throttle and yaw.<br><br>Use the old screw posts if they line up. If not: hold each stick with small dabs of hot glue on its <b>frame corners</b>, check it moves freely to every corner, then add more. No glue near the moving parts or the potentiometers.',
    done: 'Both sticks reach all four corners without touching the case.' });
  step({ title: 'Switches', add: ['sw2', 'sw3', 'sw1', 'psw'],
    text: '<b>MODE</b> and <b>AUX</b> (3-position) at the top left, nuts tight, both levers in the <b>middle</b>. <b>ARM</b> at the top right on its own, so your finger can\'t mix it up. <b>Power</b> at the bottom left.<br><br>Turn the ARM rocker so ON is a deliberate push away from you. The rockers snap in from the front: push their wires through first.',
    done: 'Nothing turns or wobbles; ARM is off, MODE and AUX in the middle.' });
  step({ title: 'Screen', add: ['oled'],
    text: 'Lay the OLED face down in its window, straight with the edge. Fix it with a <b>small dab of hot glue on each corner</b> of its board. Never press on the glass or put glue on the flat ribbon: that breaks these screens.',
    done: 'From the front the whole picture shows and sits straight.' });
  step({ title: 'Tag reader (optional)', add: ['tag'],
    text: 'Reader under the top panel, its <b>flat coil side towards the front</b>, with thin foam tape. It reads through 3–4 mm of plastic, not through metal.<br><br>The batteries sit about 2 cm below it: that\'s fine, but nothing metal may go between the reader and the front.',
    done: 'With power on later, a tag held on the panel is read every time.' });
  step({ title: 'Fingerprint sensor (optional)', add: ['fin'],
    text: 'Glass flush with the front, on the right where your thumb reaches it. Hot glue along its <b>sides</b> only. Its four wires go to J7.',
    done: 'The glass is level with the case and doesn\'t move when pressed.' });
  step({ title: 'BOOT button and light', add: ['pipe'], focus: ['pipe', 'btn'],
    text: 'Glue the push button behind its hole (sides only, the cap must move).<br><br>The status light sits deep on the board. Cut <b>about 27 mm of clear glue stick</b>, push it into the 7 mm hole and let it end just above the LED: it carries the color to the front. Fix it to the <b>front half</b> with one drop of glue.',
    done: 'The button clicks; the glue stick ends 1–2 mm above the LED when the case is closed.' });
  step({ title: 'Plug in and tidy the wires', wires: true, focus: ['tray', 'lid'],
    text: 'All plugs onto their headers, <b>black = GND</b> every time. Write J1, J2 … on each plug with a marker.<br><br>Every wire crosses at the <b>right edge</b> (the plugs are on that side of the board), like the spine of a book, with enough slack to open the case again (about 15–20 cm). Tie them in two bundles, keep them away from the antenna corner and the sticks, and hold each bundle with one dab of glue near the board so plugs can\'t pull off.',
    done: 'You can open and close the halves without any wire going tight.' });
  step({ title: 'Test it while it is still open', wires: true, focus: ['tray', 'lid'],
    text: 'Antenna on, receiver and aircraft <b>off</b>. Four AA cells in, power on.<ul class="sg-list"><li>Screen on, light on, start-up sound</li><li>Hold the new BOOT button 2 s: stick calibration starts. Do it now</li><li>Page <b>Sticks</b>: every stick and switch moves the right line</li><li>Fingerprint and tag, if fitted</li></ul>The app checks all this for you: <b>Settings → Bench → First power-up</b>.<br><br>Then power off and <b>take the cells out</b>.',
    done: 'Everything works. Fix anything that doesn\'t now, not after closing.' });
  step({ title: 'Close the case', lid: 0, wires: true, focus: ['tray', 'lid'],
    text: 'Fold the front half over slowly, watching the edge all the way round. Wires stay inside the posts; the light pipe meets the LED. <b>If it doesn\'t close with two fingers, stop:</b> something is in the way, usually a plug under a stick.<br><br>Put the old screws back, all of them half way first, then snug. Not tight: old plastic strips easily.',
    done: 'No gap round the edge, nothing rattles, both sticks still reach every corner.' });
  step({ title: 'Finished: your transmitter', lid: 0, add: ['door'], focus: ['tray', 'lid', 'ant'],
    text: 'Cells in, battery door on. Power on once more: screen, light, sticks, switches.<br><br>In use, keep the antenna <b>upright</b> and don\'t point its tip at the aircraft: the tip is its weak direction. Take the cells out if you won\'t fly for a few weeks.<br><br>Next: bind the receiver, then the range check with <b>props off</b>.',
    done: 'It works closed exactly as it did open.' });
  return S;
}
const craftStep = (P, o) => ({ phase: P, view: 'top', title: o.title, text: o.text, done: o.done, asm: { ids: o.ids, focus: o.focus, drop: o.drop || [], lid: 0, wires: false } });
const Q = { frame: ['Landing gear', 'F450 bottom plate', 'F450 arm'], top: ['F450 top plate'], power: ['Motor', 'ESC', 'Power module'] };
const RXN = 'Receiver', RAD = 'Radio', FCN = 'Flight controller';
function rxSteps(craft) {
  const plane = craft !== 'quad', twin = craft === 'q400', P = plane ? 'Into the plane' : 'Onto the frame';
  const base = twin ? ['Fuselage', 'Nose gear'] : plane ? ['Fuselage', 'Landing gear', 'Motor'] : [...Q.frame, ...Q.power], st = o => craftStep(P, o);
  return [
    st({ title: 'Protect the board', ids: [RXN], focus: [RXN], text: 'Trim every leg on the copper side to 1–2 mm. Then cover that side with <b>Kapton or insulating tape</b> and stick two layers of soft foam tape on it: against shorts and against vibration.<br><br>A dab of hot glue on the 470 µF capacitor and on each plug keeps them from shaking loose. Write your <b>model number</b> on the board.', done: 'No bare joint can touch the frame.' }),
    st({ title: plane ? 'Receiver in the fuselage' : 'Receiver between the plates', ids: [...base, RXN], focus: [RXN], drop: [RXN],
      text: plane ? 'On the fuselage floor in front of the flight controller, USB port facing where you can reach it. Foam tape plus one strip of Velcro.<br><br>Keep it <b>5 cm or more from the ESC and motor wires</b>.' : 'In the middle of the bottom plate, before the top plate goes on. About <b>24 mm</b> of height is needed. Doesn\'t fit under your top plate? Use taller standoffs, or put it on top beside the flight controller.<br><br>Keep it off the battery wires.', done: 'It doesn\'t move when you shake the frame, and the USB port is reachable.' }),
    st({ title: 'Radio with a clear view', ids: [...base, ...(plane ? [] : Q.top), RXN, RAD], focus: [RAD], drop: [RAD],
      text: `${plane ? 'High in the cabin behind the battery, antenna up through the top behind the wing.' : 'On the right edge of the top plate, antenna straight up, <b>clear of the propellers</b> (turn each prop by hand to check).'} Foam tape under the adapter, one zip tie over it (not over the radio chip).<br><br>Cable to the receiver <b>10 cm or shorter</b>. Keep carbon, foil and wires away from the antenna.`, done: 'The antenna stands free and can\'t reach a propeller.' }),
    st({ title: 'Cable to the flight controller', ids: plane ? [...base, RXN, RAD, FCN] : [...base, ...Q.top, RXN, RAD, FCN], focus: [RXN, FCN],
      text: 'The 4-wire cable, pin for pin: PPM, 5V, GND, TLM. Hold it with a zip tie at both ends so a hard landing can\'t pull a plug out.<br><br><b>Unplug TLM</b> each time you upload to the Nano.', done: 'Receiver light on when the flight controller has power.' }),
    st({ title: 'Finished: lost-link test, props off', ids: 'all', focus: ['Fuselage', 'F450'],
      text: `<b>Propellers off.</b> Transmitter on: green light. Transmitter off: within a second the light turns red and the alarm sounds.${plane ? (twin ? ' Both motors must stay still.' : ' The motor must stay still.') : ''}<br><br>Then walk 30 paces away with the transmitter: the screen must keep a good link.`, done: 'The alarm sounds when the link is lost and stops when it\'s back.' }),
  ];
}
function fcSteps() {
  const base = [...Q.frame, ...Q.power], st = o => craftStep('Onto the frame', o);
  return [
    st({ title: 'Protect the board', ids: [FCN], focus: [FCN], text: 'Trim the legs on the copper side to 1–2 mm and cover it with insulating tape. A dab of hot glue on each plug-in module (IMU, barometer) and on the capacitor.<br><br>Open-cell foam over the barometer: wind from the props fools it. <b>No glue on the IMU chip.</b>', done: 'Nothing on the board moves when you shake it.' }),
    st({ title: 'Wires through, top plate on', ids: [...base, ...Q.top, RXN], focus: ['F450 top plate'], drop: ['F450 top plate'], text: 'The receiver is already between the plates. Pull the four ESC signal leads, the 5 V lead, the battery-sense wire and the receiver cable up past the edge of the top plate, then screw the plate on.<br><br>Check no wire is squeezed between a plate and an arm.', done: 'All leads reach the middle of the top plate.' }),
    st({ title: 'Flight controller on top', ids: [...base, ...Q.top, RXN, FCN], focus: [FCN], drop: [FCN], text: 'Four <b>10 mm nylon standoffs</b>, with soft foam or rubber under them: propeller shake is the enemy of the IMU. Board <b>flat</b>, IMU within 2 cm of the center, USB port to the front edge.<br><br>It may sit any way round: setup command <b>o</b> measures it afterwards. But it must <b>never move again</b> after that.', done: 'Flat, firm, and a little soft when you press it.' }),
    st({ title: 'Radio, screen', ids: [...base, ...Q.top, RXN, FCN, RAD, 'OLED'], focus: [RAD, 'OLED'], drop: [RAD, 'OLED'], text: 'Radio on the right edge, antenna straight up. The OLED (optional) on the left edge, readable from the side. Neither may reach into a propeller\'s circle.', done: 'Turn each propeller by hand: nothing touches.' }),
    st({ title: 'GPS mast', ids: [...base, ...Q.top, RXN, FCN, RAD, 'OLED', 'GPS'], focus: ['GPS'], drop: ['GPS'], text: 'Mast at the back, puck on top, <b>arrow to the front</b>. The height keeps the compass away from battery wires and motors. Zip-tie its cable to the mast.', done: 'The mast doesn\'t swing.' }),
    st({ title: 'Plug in and tie down', ids: [...base, ...Q.top, RXN, FCN, RAD, 'OLED', 'GPS', 'Battery'], focus: [FCN, 'Battery'], drop: ['Battery'], text: 'ESC 1 front right, 2 rear right, 3 rear left, 4 front left. Brown/black to −. ESC <b>red wires stay out</b>.<br><br>Zip-tie every lead to an arm or a plate: a loose wire in a propeller ends the flight. Battery under the frame, centered, on Velcro with a strap.', done: 'The quad balances level when you lift it at the center of the frame.' }),
    st({ title: 'Finished: setup with the props off', ids: 'all', focus: ['F450'], text: '<b>Propellers off.</b> In the setup menu: <b>s</b> (all sensors), <b>o</b> (mounting, needed before it will arm), hold BOOT 2–5 s (level), <b>e</b> (ESCs), <b>m</b> (motor order and direction).<br><br>The app walks you through it: <b>Settings → Bench → First power-up</b>. Propellers go on last.', done: 'Every check is green.' }),
  ];
}
function pfcSteps() {
  const base = ['Fuselage', 'Landing gear', 'Motor'], st = o => craftStep('Into the plane', o);
  return [
    st({ title: 'Protect the board', ids: [FCN], focus: [FCN], text: 'Trim the legs on the copper side to 1–2 mm and cover it with insulating tape. A dab of hot glue on the IMU and barometer <b>boards</b> (not the chips) and on the capacitor. Open-cell foam over the barometer.', done: 'Nothing on the board moves when you shake it.' }),
    st({ title: 'Flight controller in the cabin', ids: [...base, FCN], focus: [FCN], drop: [FCN], text: 'Flat on the cabin floor near the balance point, under the battery. Thick foam tape under all four corners. USB port to the front, so you can upload with the wing off.<br><br>Any way round works: setup command <b>o</b> measures the mounting. After that it must never move.', done: 'Flat, firm, and level with the wing.' }),
    st({ title: 'Receiver and radio', ids: [...base, FCN, RXN, RAD], focus: [RXN, RAD], drop: [RXN, RAD], text: 'Receiver on the floor in front of the flight controller. Radio high up behind the battery, antenna up through the top, behind the wing. Both on foam tape.', done: 'The antenna stands free above the fuselage.' }),
    st({ title: 'Servos, ESC and GPS', ids: [...base, FCN, RXN, RAD, '4 ×', 'ESC', 'GPS'], focus: ['4 ×', 'ESC', 'GPS'], drop: ['ESC', 'GPS'], text: 'Servo plugs onto the board: signal (orange/white) to S, brown/black to −. Route servo leads along one wall, ESC wires along the <b>other</b>.<br><br>GPS on top or under the canopy, flat side up, nothing metal above it.', done: 'No lead can jam a servo arm or a push rod.' }),
    st({ title: 'Battery and balance', ids: [...base, FCN, RXN, RAD, '4 ×', 'ESC', 'GPS', 'Battery', 'Main wing', 'Tail'], focus: ['Battery'], drop: ['Battery'], text: 'Battery on its own shelf above the boards with Velcro and a strap: it must not be able to land on them.<br><br>Put the wing on and lift the plane with two fingertips under the wing, about <b>a quarter to a third</b> back from its front edge. It should hang level or slightly nose down. Slide the battery until it does, then mark the place.', done: 'Balanced, and the battery can\'t slide.' }),
    st({ title: 'Finished: setup with the propeller off', ids: 'all', focus: ['Fuselage', 'Main wing'], text: '<b>Propeller off.</b> In the setup menu: <b>s</b> (sensors), <b>o</b> (mounting), hold BOOT 2–5 s with the plane level, <b>t</b> (each surface moves the right way).<br><br>In Level, tilt the plane right: the <b>right aileron must go down</b>. The app walks you through it: <b>Settings → Bench → First power-up</b>.', done: 'Every surface moves the right way.' }),
  ];
}
// The Q400: two of everything in the wing, one of everything in the fuselage
function twinSteps() {
  const base = ['Fuselage', 'Nose gear'], wing = ['Wing spar', 'Main wing'], eng = ['Nacelle', 'Firewall', 'Motor', 'ESC', 'Main gear'], st = o => craftStep('Into the plane', o);
  return [
    st({ title: 'Protect the board', ids: [FCN], focus: [FCN], text: 'Trim the legs on the copper side to 1–2 mm and cover it with insulating tape. A dab of hot glue on the IMU and barometer <b>boards</b> (not the chips) and on the capacitor. Open-cell foam over the barometer.', done: 'Nothing on the board moves when you shake it.' }),
    st({ title: 'Flight controller at the balance point', ids: [...base, FCN], focus: [FCN], drop: [FCN], text: 'On the fuselage floor under the wing, about 70 cm from the nose, flat, on thick foam tape under all four corners. USB port where a cable can reach it with the wing off.<br><br>Any way round works: setup command <b>o</b> measures the mounting. After that it must never move.', done: 'Flat, firm, and level with the wing.' }),
    st({ title: 'Receiver and radio', ids: [...base, FCN, RXN, RAD], focus: [RXN, RAD], drop: [RXN, RAD], text: 'Both on foam tape behind the flight controller, antenna up through the top behind the wing. Keep them <b>5 cm or more from the thick battery wires</b>: with two motors those carry twice the current.', done: 'The antenna stands free above the fuselage.' }),
    st({ title: 'Power module: the only 5 V supply', ids: [...base, FCN, RXN, RAD, 'Power module', 'Battery wires'], focus: ['Power module', 'Battery wires'], drop: ['Power module', 'Battery wires'], text: 'One 5 V supply of <b>3 A or more</b> feeds the board, the receiver and all five servos.<br><br><b>Both ESC red wires stay out of their plugs</b>, each wrapped in tape. Two supplies joined together fight each other and can fail in the air.<br><br>The Y-harness splits the battery to the two ESCs: same length on both sides, thick wire, soldered joints.', done: 'With the battery in, the multimeter shows about 5 V on the board, and no ESC red wire touches anything.' }),
    st({ title: 'Engines in the wing', ids: [...base, FCN, RXN, RAD, 'Power module', 'Battery wires', ...wing, ...eng], focus: ['Motor', 'ESC'], drop: ['Nacelle', 'Firewall', 'Motor', 'ESC'], text: 'Each motor on its own <b>3 mm plywood firewall</b>, ESC behind it in the nacelle with an air hole in front and one behind.<br><br><b>Left ESC to the left header (GPIO 27), right ESC to the right header (GPIO 19).</b> "Left" is your left when you sit in the plane. If these two are swapped, the automatic rudder makes an engine failure worse, not better.', done: 'Write L and R on the plugs. Pull each firewall hard: nothing gives.' }),
    st({ title: 'Servos and GPS', ids: [...base, FCN, RXN, RAD, 'Power module', 'Battery wires', ...wing, ...eng, '5 ×', 'GPS', 'T-tail'], focus: ['5 ×', 'GPS', 'T-tail'], drop: ['GPS'], text: 'Aileron servos in the wing, elevator and rudder servos in the tail cone, one servo for the nose wheel. The <b>nose wheel shares the rudder header</b> through a Y-lead. If it steers the wrong way, move its push rod to the other side of the servo arm.<br><br>Servo leads along one wall, battery wires along the other. GPS under the top skin, flat side up.', done: 'No lead can jam a servo arm or a push rod.' }),
    st({ title: 'Battery and balance', ids: 'all', focus: ['Battery 3S'], drop: ['Battery 3S'], text: 'Battery in the fuselage just ahead of the wing, its middle about <b>54–58 cm from the nose</b>, with Velcro and a strap.<br><br>Lift the plane with two fingertips under the wing, about <b>a quarter</b> back from its front edge. It should hang level or slightly nose down. Slide the battery until it does, then mark the place.<br><br><b>Weigh it.</b> The plan is 1.2 kg. Above 1.4 kg, don\'t fly it: take weight out first.<br><br>With one motor stopped it comes down slowly at Addis\'s height, even at 1.2 kg. That buys you time to land, not to fly home.', done: 'Balanced, weighed, and the battery can\'t slide.' }),
    st({ title: 'Finished: setup with both propellers off', ids: 'all', focus: ['Fuselage', 'Main wing', 'Nacelle'], text: '<b>Both propellers off.</b> In the setup menu, in this order:<ul class="sg-list"><li><b>preset q400</b>: tells it there are two motors</li><li><b>s</b>: sensors</li><li><b>o</b>: mounting, then hold BOOT 2–5 s with the plane level</li><li><b>t</b>: each surface moves the right way</li><li><b>e</b>: both ESCs learn the throttle range together</li><li><b>m</b>: one motor at a time, left first. Check the side and the turning direction</li></ul>Wrong direction? Swap any two of that motor\'s three wires.<br><br>Propellers go on last: one normal, one reverse, printed side to the front.', done: 'Left is left, right is right, and every surface moves the right way.' }),
  ];
}
export { TX_ITEMS };

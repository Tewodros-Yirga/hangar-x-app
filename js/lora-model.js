// lora-model.js — 3D models of the LoRa link (project-lora.html): the unit in the aircraft,
// the unit on the ground, and the E32 module by itself. Used by js/project-3d.js.
// Built in mm (like the soldering guide's parts), shown in cm. The board layout is a picture of
// how the parts fit together, not a soldering plan; the E32 is drawn from memory of its shape.
import * as THREE from 'three';
import { espModule, offModel, ownMaterials, tube, canvasTex } from './solder-guide.js';

const PITCH = 2.54, TOP = 1.6;
const std = (color, r = 0.5, m = 0.1) => new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m });
const M = {
  perf: std(0xb98a4a, 0.75), blue: std(0x17468f, 0.5), black: std(0x1b1d22, 0.55), gold: std(0xd4ad52, 0.3, 0.8), steel: std(0xc4c9d0, 0.32, 0.75), ant: std(0x15161a, 0.6),
};
const mesh = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
const cyl = (r, h, mat, x = 0, y = 0, z = 0, r2 = r, n = 24) => mesh(new THREE.CylinderGeometry(r2, r, h, n), mat, x, y, z);
const printed = (w, h, d, side, draw, x, y, z) => { const top = std(0xffffff, 0.5); top.map = canvasTex(w, d, draw, 20); return mesh(new THREE.BoxGeometry(w, h, d), [side, side, top, side, side, side], x, y, z); };
const named = (m, n) => { m.userData.pieceName = n; return m; };

const E32_PINS = ['M0', 'M1', 'RXD', 'TXD', 'AUX', 'VCC', 'GND'];
// The module lies flat: 7 pins at +z, gold antenna plug at −z
function e32(pinsDown) {
  const g = new THREE.Group(), W = 21, L = 36, y = pinsDown ? 9 : 0;
  g.add(named(printed(W, 1.2, L, M.blue, (c, w, d) => {
    c.fillStyle = '#17468f'; c.fillRect(0, 0, w, d); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '700 1.25px sans-serif';
    E32_PINS.forEach((n, i) => { const x = w / 2 + (i - 3) * PITCH; c.save(); c.translate(x + 0.45, d - 3.4); c.rotate(-Math.PI / 2); c.textAlign = 'left'; c.fillText(n, 0, 0); c.restore(); c.fillStyle = '#d4ad52'; c.beginPath(); c.arc(x, d - 1.7, 0.85, 0, 7); c.fill(); c.fillStyle = '#fff'; });
  }, 0, y + 0.6, 0), 'Circuit board'));
  g.add(named(printed(17, 2.6, 21, M.steel, (c, w, d) => {
    const gr = c.createLinearGradient(0, 0, w, d); gr.addColorStop(0, '#e0e3e7'); gr.addColorStop(1, '#aab0b7'); c.fillStyle = gr; c.fillRect(0, 0, w, d);
    c.fillStyle = '#22252a'; c.textAlign = 'center'; c.font = '700 1.75px sans-serif'; c.fillText('E32-900T20D', w / 2, 7); c.font = '1.3px sans-serif'; c.fillText('862–930 MHz', w / 2, 10.4); c.fillText('SX1276 · UART', w / 2, 13); c.fillText('20 dBm', w / 2, 15.6);
  }, 0, y + 2.5, -3.5), 'Metal shield, the radio chip is under it'));
  g.add(named(box(8, 5.4, 4, M.gold, 0, y + 1.4, -L / 2 - 0.5), 'SMA-K (female) antenna plug'));
  const thread = cyl(3.1, 9, M.gold, 0, y + 1.4, -L / 2 - 7); thread.rotation.x = Math.PI / 2; g.add(named(thread, 'SMA-K (female) antenna plug'));
  for (let i = 0; i < 6; i++) { const r = mesh(new THREE.TorusGeometry(3.15, 0.22, 6, 24), M.gold, 0, y + 1.4, -L / 2 - 4.2 - i * 1.3); g.add(r); }
  E32_PINS.forEach((n, i) => g.add(named(box(0.64, 9.5, 0.64, M.gold, (i - 3) * PITCH, y - 3.4, L / 2 - 1.7), `Pin ${n}`)));
  g.add(named(box(7 * PITCH, 2.5, 2.5, M.black, 0, y - 1.25, L / 2 - 1.7), 'Pin header'));
  return g;
}
// Screwed on along −z, then bent straight up (the usual jointed stick antenna)
function antenna() {
  const g = new THREE.Group();
  const nut = mesh(new THREE.CylinderGeometry(4.4, 4.4, 8, 6), M.gold, 0, 0, -5); nut.rotation.x = Math.PI / 2; g.add(named(nut, 'SMA-MALE nut: thread inside, pin in the middle'));
  g.add(named(box(8.5, 9, 9, M.ant, 0, 0, -13), 'Joint'));
  g.add(named(cyl(4.6, 92, M.ant, 0, 49, -13, 3.6), 'Antenna rod, 868 / 915 MHz'));
  return g;
}
const elco = () => { const g = new THREE.Group(); g.add(cyl(3.1, 11, std(0x23262d, 0.35), 0, 7, 0), cyl(2.9, 0.3, M.steel, 0, 12.6, 0), box(0.3, 9, 2.2, std(0xdfe3ea), 3.05, 7, 0), box(0.6, 3, 0.6, M.steel, -1.27, 0.4, 0), box(0.6, 3, 0.6, M.steel, 1.27, 0.4, 0)); return g; };
const light = () => { const g = new THREE.Group(), glow = new THREE.MeshStandardMaterial({ color: 0x6ff29a, emissive: 0x1fae55, emissiveIntensity: 0.9, transparent: true, opacity: 0.86, roughness: 0.2 }); g.add(cyl(2.5, 5, glow, 0, 6.5, 0), mesh(new THREE.SphereGeometry(2.5, 20, 12), glow, 0, 9, 0)); for (let i = 0; i < 4; i++) g.add(box(0.5, 4, 0.5, M.steel, (i - 1.5) * 1.27, 2, 0)); return g; };
const buzzer = () => { const g = new THREE.Group(); g.add(cyl(6, 9.5, M.black, 0, 4.75, 0), cyl(1.3, 0.2, std(0x050506), 0, 9.6, 0)); return g; };
const resistor = () => { const g = new THREE.Group(), b = cyl(1.2, 6.3, std(0xd9b98a), 0, 1.4, 0), w = cyl(0.3, 12, M.steel, 0, 1.4, 0); b.rotation.z = w.rotation.z = Math.PI / 2; g.add(b, w); return g; };

function model(list) {
  const root = new THREE.Group(), parts = [];
  for (const [name, tag, obj, at, apart] of list) {
    const g = new THREE.Group(); g.userData = { partName: name, tag, apart }; g.scale.setScalar(0.1); g.position.set(at[0] / 10, at[1] / 10, at[2] / 10);
    while (obj.children.length) g.add(obj.children[0]);
    ownMaterials(g); root.add(g); parts.push({ name, g });
  }
  root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return { root, parts };
}

const esp = () => {
  const V = (x, z) => new THREE.Vector3(x, 0, z), pins = [];
  for (const x of [-5 * PITCH, 5 * PITCH]) for (let i = 0; i < 15; i++) pins.push({ hole: V(x, (i - 7) * PITCH) });
  const g = espModule({ pins }, { pos: h => h.clone() }, 10, { baseY: 11 });
  for (const s of [-1, 1]) g.add(named(box(2.5, 8.5, 15 * PITCH, M.black, s * 5 * PITCH, 4.6, 0), 'Socket on the board'));
  return g;
};
const perfboard = () => {
  const g = new THREE.Group();
  g.add(printed(92, TOP, 72, M.perf, (c, w, d) => { c.fillStyle = '#c39552'; c.fillRect(0, 0, w, d); for (let x = 3; x < w - 2; x += PITCH) for (let z = 3; z < d - 2; z += PITCH) { c.fillStyle = '#d8b06a'; c.beginPath(); c.arc(x, z, 0.85, 0, 7); c.fill(); c.fillStyle = '#2a2017'; c.beginPath(); c.arc(x, z, 0.45, 0, 7); c.fill(); } }, 0, TOP / 2, 0));
  return g;
};
const cable = (ends, to) => { const g = new THREE.Group(); ends.forEach(([col, name], i) => { const z = 12 + i * 3.2; g.add(named(tube([new THREE.Vector3(-44, 5, z), new THREE.Vector3(-56, 9, z), new THREE.Vector3(-70, 4, z + 4), new THREE.Vector3(-88, 2, z + 5)], 0.75, std(new THREE.Color(col).getHex())), name)); }); g.add(named(box(4, 6, ends.length * 3.2 + 1, M.black, -44, 4.6, 12 + (ends.length - 1) * 1.6), to)); return g; };

const E = [26, TOP, -10], A = [26, TOP + 9 + 1.4, -10 - 18 - 9];
function unit(ground) {
  const list = [
    ['Perfboard', 'Perfboard', perfboard(), [0, 0, 0], [0, -3, 0]],
    ['ESP32 DevKit', 'ESP32', esp(), [-18, TOP, 0], [-3, 6, 1]],
    ['E32-900T20D LoRa module', 'E32 LoRa module', e32(true), E, [3, 5, 0]],
    ['Antenna 868/915 MHz (SMA male)', 'Antenna', antenna(), A, [3, 5, -6]],
    ['Capacitor 100 µF, right at the module', '100 µF', elco(), [42, TOP, 8], [5, 2.5, 3]],
    ['Status light (red / green LED)', 'Status light', light(), [6, TOP, 28], [1, 3, 5]],
  ];
  if (ground) list.push(
    ['OLED screen (where the aircraft is)', 'OLED screen', (() => { const g = new THREE.Group(), o = offModel({ model: 'oled' }).obj; o.position.y = 9; g.add(o);
      o.children.filter(m => Array.isArray(m.material))[1].material[2] = Object.assign(std(0xffffff, 0.4), { map: canvasTex(26, 19, (c, w, d) => {   // example values
        c.fillStyle = '#05070a'; c.fillRect(0, 0, w, d); c.fillStyle = '#f1c21b'; c.font = '700 2px monospace'; c.fillText('link 98%  sats 9', 2, 4); c.fillStyle = '#5cc8ff'; ['position', 'h 32m  home 210m', '11.4V  fix 1s old'].forEach((t, i) => c.fillText(t, 2, 8 + i * 3.6)); }, 20) });
      return g; })(), [27, TOP, 23], [5, 6, 5]],
    ['Buzzer (link lost, battery low)', 'Buzzer', buzzer(), [2, TOP, -28], [0, 4, -4]]);
  else list.push(
    ['Resistor 1 kΩ in the telemetry wire', '1 kΩ', resistor(), [-38, TOP, 6], [-5, 3, 2]],
    ['Wires to the flight controller: 5 V, GND, telemetry', 'To the flight controller', cable([['#e53935', '5 V'], ['#2b2e35', 'GND'], ['#2fa05a', 'Telemetry: from flight controller GPIO 4, listen only']], 'Plug'), [0, 0, 0], [-7, 1, 2]]);
  return model(list);
}
function closeUp() {
  const m = model([
    ['E32-900T20D LoRa module', 'E32 LoRa module', e32(false), [0, 8.5, 0], [0, 0, 0]],
    ['Antenna 868/915 MHz (SMA male)', 'Antenna', antenna(), [0, 9.9, -27], [0, 0, -4]],
  ]);
  return m;
}

const dir = (x, y, z) => new THREE.Vector3(x, y, z);
export const MODELS = {
  hxloraair:    { title: 'LoRa aircraft unit', build: () => unit(false), iso: dir(0.5, 0.75, 1.1), view: { phi: 1.1, th: 0.5 } },
  hxloraground: { title: 'LoRa ground unit', build: () => unit(true), iso: dir(0.5, 0.75, 1.1), view: { phi: 1.1, th: 0.5 } },
  hxlorae32:    { title: 'E32-900T20D module', build: closeUp, iso: dir(0.75, 0.75, 1.0), view: { phi: 1.05, th: 0.7 } },
};

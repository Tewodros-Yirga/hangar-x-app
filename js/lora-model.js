// lora-model.js — 3D models of the LoRa link (project-lora.html): the unit in the aircraft,
// the unit on the ground, and the E32 module by itself. Used by js/project-3d.js.
// Built in mm, shown in cm. The boards are the soldering guide's own (same holes), so the two can't disagree.
import * as THREE from 'three';
import { boardAssembly, offModel, ownMaterials, tube } from './solder-guide.js';
import { e32Model, antennaModel } from './lora-solder.js';

const std = (color, r = 0.5, m = 0.1) => new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m });
const named = (m, n) => { m.userData.pieceName = n; return m; };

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

// The finished board exactly as the soldering guide builds it, one entry per part, so it can be taken apart
const TAGS = [[/^Perfboard/, 'Perfboard'], [/^ESP32 DevKit/, 'ESP32'], [/^E32/, 'E32 + antenna'], [/^C1/, 'C1 · 100 µF'], [/^Status/, 'Status light'], [/^Buzzer/, 'Buzzer'], [/^J1/, 'J1 · flight controller'], [/^J2/, 'J2 · screen'], [/^R1:/, 'R1 · 1 kΩ']];
function unit(key) {
  const { obj, plug } = boardAssembly(key), list = [];
  for (const o of obj.children.slice()) {
    const n = o.userData.pieceName || 'Part', holder = new THREE.Group(), board = /^Perfboard/.test(n), mod = /^(ESP32 DevKit|E32)/.test(n), c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
    holder.add(o); list.push([n, TAGS.find(t => t[0].test(n))?.[1] || '', holder, [0, 0.8, 0], board ? [0, 0, 0] : [c.x * 0.03, mod ? 6.5 : 3, c.z * 0.03]]);
  }
  if (key === 'lground') {
    const scr = offModel({ model: 'oled', screen: ['link 98%', 'sats 9', 'h 32m  home 210m', '11.4V', 'fix 1s old'] }), h = new THREE.Group(), at = new THREE.Vector3(62, 8, 26);   // example values
    scr.obj.position.copy(at); h.add(scr.obj);
    ['GND', 'VCC', 'SCL', 'SDA'].forEach((n, i) => { const a = scr.pins[n].clone().add(at), b = plug('J2', n); h.add(named(tube([a, a.clone().add(new THREE.Vector3(-4, 5, 0)), b.clone().add(new THREE.Vector3(4, 7, 0)), b], 0.55, std([0x2b2e35, 0xe53935, 0xeeeeee, 0x2fa05a][i])), `Screen wire ${n}`)); });
    list.push(['OLED screen (where the aircraft is)', 'OLED screen', h, [0, 0.8, 0], [4, 4, 0]]);
  } else {
    const h = new THREE.Group();
    [['5V', 0xe53935, '5 V'], ['GND', 0x2b2e35, 'GND'], ['TLM', 0x2f6fde, 'Telemetry from flight controller GPIO 4, listen only']].forEach(([n, col, t], i) => { const b = plug('J1', n); h.add(named(tube([b, b.clone().add(new THREE.Vector3(6, 7, 0)), new THREE.Vector3(60, 5, b.z + i), new THREE.Vector3(84, 2, b.z + i * 1.5)], 0.6, std(col)), t)); });
    list.push(['Wires to the flight controller: 5 V, GND, telemetry', 'To the flight controller', h, [0, 0.8, 0], [4, 2, 0]]);
  }
  return model(list);
}
function closeUp() {
  const m = model([
    ['E32-900T20D LoRa module', 'E32 LoRa module', e32Model(false), [0, 8.5, 0], [0, 0, 0]],
    ['Antenna 868/915 MHz (SMA male)', 'Antenna', antennaModel(), [0, 9.9, -27], [0, 0, -4]],
  ]);
  return m;
}

const dir = (x, y, z) => new THREE.Vector3(x, y, z);
export const MODELS = {
  hxloraair:    { title: 'LoRa aircraft unit', solder: 'lair', build: () => unit('lair'), iso: dir(0.5, 0.75, 1.1), view: { phi: 1.1, th: 0.5 } },
  hxloraground: { title: 'LoRa ground unit', solder: 'lground', build: () => unit('lground'), iso: dir(0.5, 0.75, 1.1), view: { phi: 1.1, th: 0.5 } },
  hxlorae32:    { title: 'E32-900T20D module', solder: 'lair', build: closeUp, iso: dir(0.75, 0.75, 1.0), view: { phi: 1.05, th: 0.7 } },
};

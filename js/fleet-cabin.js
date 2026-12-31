// fleet-cabin.js — the inside of the small aircraft in the library: seats, panel, controls, floor, landing-gear details.
// Simplified and in real size (metres). Real cockpits differ from maker to maker; this shows where things sit.
import * as THREE from 'three';
import { canvas, texture } from './plane-skin.js';
import { V, mat, mesh, rod } from './lab3d.js';
const PI = Math.PI;

// a soft cushion: a box with very round edges
const pads = new Map();
export function pad(w, h, d) {
  if (!pads.size) { const s = new THREE.SphereGeometry(1, 22, 14), p = s.attributes.position, k = v => Math.sign(v) * Math.abs(v) ** 0.42; for (let i = 0; i < p.count; i++) p.setXYZ(i, k(p.getX(i)) / 2, k(p.getY(i)) / 2, k(p.getZ(i)) / 2); s.computeVertexNormals(); pads.set('', s); }
  const g = pads.get('').clone(); g.scale(w, h, d); g.computeVertexNormals(); return g;
}

// ---- instrument panel, drawn once per style
const GLASS = ['sf50', 'pc12', 'kingair', 'f16', 'h125', 'h145', 'uh60', 'da40', 'da42', 'sr22', 'rv7', 'rv8', 'rv12', 'zodiac'], FEW = ['j3', 'aircamper', 'vp1', 'kitfox', 'ch701', 'cricri', 'bd5', 'quickie', 'rv3', 'sonex', 'varieze', 'ask21', 'discus', 'spirit', 'an2'], OLD = ['spitfire', 'p51'];
function dial(q, x, y, r, kind) {
  q.save(); q.translate(x, y); q.fillStyle = '#3a3d43'; q.beginPath(); q.arc(0, 0, r * 1.1, 0, 7); q.fill(); q.beginPath(); q.arc(0, 0, r, 0, 7); q.clip(); q.fillStyle = '#0b0c0e'; q.fillRect(-r, -r, 2 * r, 2 * r);
  if (kind === 'AI') { q.fillStyle = '#3d8fd1'; q.fillRect(-r, -r, 2 * r, r); q.fillStyle = '#7a4f2a'; q.fillRect(-r, 0, 2 * r, r); q.fillStyle = '#fff'; q.fillRect(-r, -1.5, 2 * r, 3); for (const i of [-2, -1, 1, 2]) q.fillRect(-r * 0.22, i * r * 0.22, r * 0.44, 2); q.fillStyle = '#f1ab15'; q.fillRect(-r * 0.6, -3, r * 0.4, 6); q.fillRect(r * 0.2, -3, r * 0.4, 6); }
  else {
    q.strokeStyle = '#f4f4f4'; for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * PI, l = i % 2 ? 0.88 : 0.78; q.lineWidth = i % 2 ? 1.5 : 3; q.beginPath(); q.moveTo(Math.cos(a) * r * l, Math.sin(a) * r * l); q.lineTo(Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96); q.stroke(); }
    if (kind === 'ASI') for (const [c, a, b] of [['#fff', 0.3, 1.7], ['#35c759', 1.2, 3.6], ['#f1ab15', 3.6, 4.7]]) { q.strokeStyle = c; q.lineWidth = r * 0.07; q.beginPath(); q.arc(0, 0, r * 0.7, a - PI / 2, b - PI / 2); q.stroke(); }
    if (kind === 'TC') { q.fillStyle = '#fff'; q.fillRect(-r * 0.6, -3, r * 1.2, 6); q.fillRect(-r * 0.16, r * 0.45, r * 0.32, r * 0.16); q.fillStyle = '#0b0c0e'; q.beginPath(); q.arc(0, r * 0.53, r * 0.07, 0, 7); q.fill(); }
    else { const a = { ASI: -2.2, ALT: 0.7, HDG: -PI / 2, VSI: PI, ENG: 2.4 }[kind] ?? 2; q.strokeStyle = '#fff'; q.lineWidth = r * 0.08; q.beginPath(); q.moveTo(0, 0); q.lineTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7); q.stroke(); if (kind === 'ALT') { q.beginPath(); q.moveTo(0, 0); q.lineTo(-r * 0.4, -r * 0.2); q.stroke(); } q.fillStyle = '#888'; q.beginPath(); q.arc(0, 0, r * 0.1, 0, 7); q.fill(); }
    q.fillStyle = '#c9ccd2'; q.font = `700 ${r * 0.24}px sans-serif`; q.textAlign = 'center'; if (kind !== 'TC') q.fillText({ ASI: 'KNOTS', ALT: 'ALT', HDG: 'HDG', VSI: 'CLIMB', ENG: 'RPM' }[kind] || kind, 0, r * 0.5);
  }
  q.restore();
}
function screen(q, x, y, w, h, map) {
  q.fillStyle = '#0a0b0d'; q.beginPath(); q.roundRect(x - 12, y - 12, w + 24, h + 24, 14); q.fill(); q.save(); q.beginPath(); q.rect(x, y, w, h); q.clip();
  if (map) { q.fillStyle = '#10261b'; q.fillRect(x, y, w, h); q.strokeStyle = '#3c7fb0'; q.lineWidth = 6; q.beginPath(); q.moveTo(x + w * 0.3, y); q.bezierCurveTo(x + w * 0.5, y + h * 0.4, x + w * 0.9, y + h * 0.5, x + w, y + h * 0.9); q.stroke(); q.strokeStyle = '#d63fd0'; q.lineWidth = 4; q.beginPath(); q.moveTo(x + w * 0.62, y + h * 0.9); q.lineTo(x + w * 0.5, y + h * 0.1); q.stroke(); q.fillStyle = '#17191d'; q.fillRect(x, y, w * 0.2, h); for (let i = 0; i < 6; i++) { q.fillStyle = '#35c759'; q.fillRect(x + 8, y + 18 + i * h / 6.4, w * 0.16 * (0.5 + (i * 37 % 50) / 100), 7); } q.fillStyle = '#fff'; q.beginPath(); q.moveTo(x + w * 0.6, y + h * 0.5); q.lineTo(x + w * 0.57, y + h * 0.6); q.lineTo(x + w * 0.63, y + h * 0.6); q.fill(); }
  else { q.fillStyle = '#2f86cf'; q.fillRect(x, y, w, h * 0.55); q.fillStyle = '#7a4f2a'; q.fillRect(x, y + h * 0.55, w, h); q.fillStyle = '#fff'; q.fillRect(x, y + h * 0.55 - 1.5, w, 3); for (const i of [-2, -1, 1, 2]) q.fillRect(x + w * 0.42, y + h * (0.55 + i * 0.09), w * 0.16, 2.5); q.fillStyle = 'rgba(10,12,16,.6)'; q.fillRect(x + w * 0.08, y + h * 0.12, w * 0.13, h * 0.66); q.fillRect(x + w * 0.79, y + h * 0.12, w * 0.13, h * 0.66); q.fillStyle = '#fff'; q.font = `700 ${h * 0.08}px monospace`; q.fillText('86', x + w * 0.1, y + h * 0.48); q.fillText('7420', x + w * 0.79, y + h * 0.48); q.fillStyle = '#f1ab15'; q.beginPath(); q.moveTo(x + w * 0.5, y + h * 0.55); q.lineTo(x + w * 0.4, y + h * 0.62); q.lineTo(x + w * 0.6, y + h * 0.62); q.fill(); q.strokeStyle = '#fff'; q.lineWidth = 2; q.beginPath(); q.arc(x + w * 0.5, y + h * 1.0, h * 0.2, PI, 0); q.stroke(); }
  q.restore();
}
function panelMap(id, wide) {
  const old = OLD.includes(id), style = GLASS.includes(id) ? 'glass' : FEW.includes(id) ? 'few' : 'six', c = canvas(1024, 400), q = c.getContext('2d'), wood = id === 'aircamper' || id === 'vp1';
  q.fillStyle = wood ? '#6b4424' : style === 'few' ? '#2c2f34' : '#1d1f23'; q.fillRect(0, 0, 1024, 400); if (wood) { q.strokeStyle = 'rgba(40,22,8,.35)'; for (let i = 0; i < 26; i++) { q.lineWidth = 1 + i % 3; q.beginPath(); q.moveTo(0, i * 16); q.bezierCurveTo(300, i * 16 + 14, 700, i * 16 - 12, 1024, i * 16 + 6); q.stroke(); } }
  const x0 = wide ? 0 : 512, on = (a, w) => (wide ? a : 512 - w / 2);   // narrow cockpits: everything in the middle
  if (style === 'glass') { screen(q, on(70, 400), 60, wide ? 370 : 400, 260, false); if (wide) { screen(q, 580, 60, 370, 260, true); for (const [i, k] of ['ASI', 'AI', 'ALT'].entries()) dial(q, 512, 84 + i * 96, 34, k); } }
  else if (style === 'six') { ['ASI', 'AI', 'ALT', 'TC', 'HDG', 'VSI'].forEach((k, i) => dial(q, 110 + (i % 3) * 132, 104 + (i / 3 | 0) * 132, 58, k)); if (old) ['VOLT', 'RAD', 'BOOST', 'AIR'].forEach((k, i) => dial(q, 545 + (i % 2) * 112, 100 + (i / 2 | 0) * 120, 46, k)); else {
    q.fillStyle = '#0a0b0d'; for (let i = 0; i < 5; i++) { q.fillRect(500, 44 + i * 54, 200, 44); } q.fillStyle = '#f1ab15'; q.font = '700 26px monospace'; ['118.10', '121.50', '113.90', '7000', 'GPS'].forEach((t, i) => q.fillText(t, 530, 76 + i * 54)); } ['ENG', 'OIL', 'FUEL', 'AMP'].forEach((k, i) => dial(q, 780 + (i % 2) * 120, 100 + (i / 2 | 0) * 120, 46, k)); }
  else ['ASI', 'ALT', 'ENG', 'OIL', 'HDG'].slice(0, wide ? 5 : 4).forEach((k, i, A) => dial(q, 512 + (i - (A.length - 1) / 2) * (wide ? 170 : 150), 150, i < 3 ? 66 : 52, k));
  for (let i = 0; i < 8; i++) { const x = (wide ? 90 : 330) + i * 46; q.fillStyle = '#c9ccd2'; q.fillRect(x, 352, 12, 24); q.fillStyle = i < 2 ? '#e53935' : '#f1f1f1'; q.fillRect(x, i % 3 ? 352 : 364, 12, 12); }
  return texture(c, true);
}

// c = { id, W (cabin width), rows: number of seat rows, side: two beside each other, zp (panel), top (its upper edge),
//       floor, eye (height), end (rear wall z), half(z) (inside half width), stick, mid (centre stick or yokes), M }
export function cabin(g, c) {
  const { id, W, zp, top, floor, M } = c, fab = mat(['da40', 'da42', 'sr22', 'c182', 'c206', 'bonanza'].includes(id) ? 0x9a8264 : 0x54585f, { r: 0.88, m: 0 }), belt = mat(0x17191d, { r: 0.8, m: 0 }), carpet = mat(0x33363c, { r: 0.95, m: 0 }), hw = Math.max(Math.min(c.half(zp, top), c.half(zp + 0.1, top)) * 0.97, c.half(zp) * 0.66);
  const H = Math.min(0.42, top - floor - 0.06), face = new THREE.MeshStandardMaterial({ map: panelMap(id, c.side), roughness: 0.5, metalness: 0.1 });
  if (c.heli) {   // a narrow console between the pilots: they must see down past it
    const pw = Math.min(0.62, W * 0.42), ph = pw * 0.5, m = mesh(g, new THREE.PlaneGeometry(pw, ph), face, 0, top - ph / 2, zp, 0.12, PI); m.name = 'Instrument panel';
    const b = mesh(g, pad(pw * 1.1, ph * 1.25, 0.16), M.blk, 0, top - ph / 2, zp + 0.095); b.rotation.x = -0.12; let y0 = floor; while (y0 < top - ph - 0.05 && c.half(zp + 0.16, y0) < pw * 0.21 + 0.05) y0 += 0.02; mesh(g, pad(pw * 0.42, Math.max(0.1, top - ph - y0 + 0.08), 0.2), M.blk, 0, (top - ph + y0 + 0.08) / 2, zp + 0.05); mesh(g, pad(0.2, 0.2, 0.7), M.blk, 0, floor + 0.1, zp - 0.45);
  } else {
  const pg = new THREE.PlaneGeometry(hw * 2, H); if (!c.side) { const u = pg.attributes.uv; for (let i = 0; i < 4; i++) u.setX(i, 0.5 + (u.getX(i) - 0.5) * (OLD.includes(id) ? 1 : 0.62)); }
  const p = mesh(g, pg, face, 0, top - H / 2, zp, 0, PI); p.name = 'Instrument panel';
  mesh(g, new THREE.BoxGeometry(hw * 2, H, 0.05), M.blk, 0, top - H / 2, zp + 0.03);
  const hood = mesh(g, pad(hw * 1.98, 0.05, 0.26), M.blk, 0, top + 0.005, zp + 0.06); hood.rotation.x = 0.06;
  }
  const N = 12, fp = [], fi = []; for (let i = 0; i <= N; i++) { const z = c.end + (zp + 0.28 - c.end) * i / N, x = c.half(z, floor); fp.push(-x, floor, z, x, floor, z); if (i) { const k = i * 2; fi.push(k - 2, k, k - 1, k - 1, k, k + 1); } }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setIndex(fi); fg.computeVertexNormals(); carpet.side = THREE.DoubleSide; mesh(g, fg, carpet);
  const seats = [], xs = c.side ? [W * 0.235, -W * 0.235] : [0], sw = Math.min(0.46, c.side ? W * 0.42 : W * 0.56);
  for (let r = 0; r < c.rows; r++) for (const x of xs) {
    const z = zp - (c.back || (c.reclined ? 0.95 : 0.86)) - r * c.pitch, y = Math.max(floor + 0.13, c.eye - 0.74), tip = c.reclined ? 0.62 : 0.2, zh = z - 0.2 - tip * 0.6, s = new THREE.Group(); let ty = c.eye + (c.low ? 0 : 0.12); while (!c.low && ty > y + 0.45 && c.half(zh, ty) < Math.abs(x) + sw * 0.3 + 0.03) ty -= 0.02; const hb = Math.max(0.36, (ty - y - (c.low ? 0.02 : 0.2)) / Math.cos(tip)); s.position.set(x, y, z); g.add(s); seats.push(s);
    mesh(s, pad(sw, 0.11, 0.46), fab, 0, 0, 0.06, -0.1); const b = new THREE.Group(); b.position.set(0, 0.03, -0.15); b.rotation.x = -tip; s.add(b); mesh(b, pad(sw, hb, 0.11), fab, 0, hb / 2, 0); if (!c.low) mesh(b, pad(sw * 0.55, 0.15, 0.08), fab, 0, hb + 0.08, 0);
    for (const d of [-0.09, 0.09]) mesh(b, new THREE.BoxGeometry(0.045, hb * 0.86, 0.012), belt, d, hb * 0.5, 0.058); mesh(s, new THREE.BoxGeometry(sw * 0.96, 0.045, 0.02), belt, 0, 0.065, 0.02, 0.5); mesh(s, new THREE.BoxGeometry(0.06, 0.05, 0.03), M.alu, 0, 0.075, 0.035, 0.5);
    rod(s, V(-sw * 0.38, -0.05, 0.05), V(-sw * 0.38, floor - y, 0.05), 0.014, M.alu); rod(s, V(sw * 0.38, -0.05, 0.05), V(sw * 0.38, floor - y, 0.05), 0.014, M.alu);
    if (r && c.side) continue;
    if (c.heli) {   // cyclic between the knees, collective (up = lift) at the left hand
      rod(s, V(0, floor - y + 0.03, 0.42), V(0, 0.1, 0.36), 0.013, M.steel); rod(s, V(0, 0.1, 0.36), V(0, 0.3, 0.26), 0.013, M.steel); mesh(s, new THREE.CapsuleGeometry(0.019, 0.1, 4, 10), M.blk, 0, 0.34, 0.245, -0.3);
      rod(s, V(sw * 0.56, floor - y + 0.05, -0.1), V(sw * 0.56, 0.12, 0.3), 0.016, M.steel); mesh(s, new THREE.CapsuleGeometry(0.024, 0.12, 4, 10), M.blk, sw * 0.56, 0.15, 0.34, 0.95);
    } else
    // controls: sticks between the knees, or yokes out of the panel
    if (c.sidestick) { const X = -sw * 0.62; mesh(s, pad(0.12, 0.09, 0.42), M.blk, X, 0.13, 0.1); mesh(s, new THREE.CapsuleGeometry(0.02, 0.09, 4, 10), M.blk, X, 0.24, 0.24, -0.1); }
    else if (c.stick) { const o = new THREE.Group(); o.position.set(0, floor - y + 0.03, 0.37); s.add(o); rod(o, V(0, 0, 0), V(0, 0.3, -0.05), 0.012, M.steel); mesh(o, new THREE.CapsuleGeometry(0.018, 0.085, 4, 10), M.blk, 0, 0.34, -0.055, -0.15); }
    else if (!r) { const o = new THREE.Group(); o.position.set(x, top - H * 0.62, zp - 0.17); g.add(o); rod(o, V(0, 0, 0.17), V(0, 0, 0), 0.013, M.alu); const t = mesh(o, new THREE.TorusGeometry(0.13, 0.014, 8, 26, PI * 1.08), M.blk, 0, 0.02, 0); t.rotation.z = PI - PI * 0.04; mesh(o, new THREE.BoxGeometry(0.2, 0.03, 0.03), M.blk); for (const d of [-1, 1]) mesh(o, new THREE.CapsuleGeometry(0.017, 0.07, 4, 8), M.blk, d * 0.13, 0.045, 0); }
    // pedals stay inside a rounded nose: pulled back and up until they fit
    for (const d of [-0.09, 0.09]) { let pz = r ? z + 0.62 : zp + 0.04, y2 = floor + 0.12; for (let k = 0; k < 14 && c.half(pz + 0.04, y2 - 0.07) < Math.abs(x + d) + 0.06; k++) { y2 += 0.012; if (c.heli) pz -= 0.018; } mesh(g, new THREE.BoxGeometry(0.07, 0.11, 0.018), M.alu, x + d, y2, pz, -0.45); }
  }
  // throttle: knob(s) in the middle, or a lever on the left wall
  if (c.heli) { /* the collective has the throttle */ }
  else if (c.side) { for (const [i, k] of [0x111317, 0xc62828, 0x1e5fae].entries()) { const x = (i - 1) * 0.05, y = top - H * 0.86; rod(g, V(x, y, zp), V(x, y, zp - 0.07), 0.006, M.alu); mesh(g, new THREE.CylinderGeometry(0.018, 0.018, 0.022, 14), mat(k, { r: 0.4 }), x, y, zp - 0.08, PI / 2); } mesh(g, pad(0.13, 0.16, 0.62), M.blk, 0, floor + 0.09, zp - 0.75); }
  else { const x = c.half(zp - 0.5) * 0.8, y = floor + (top - floor) * 0.55; rod(g, V(x, y - 0.12, zp - 0.5), V(x, y, zp - 0.45), 0.009, M.alu); mesh(g, new THREE.SphereGeometry(0.022, 14, 10), mat(0x111317), x, y, zp - 0.45); }
  const e = new THREE.Object3D(); e.position.set(xs[0], c.eye, zp - (c.back || (c.reclined ? 0.92 : 0.8))); g.add(e);
  const w = new THREE.Object3D(); w.position.set(xs[0] * 0.8, c.eye - 0.14, zp + 0.1); g.add(w);
  return { eye: e, to: w };
}

// ---- landing gear parts
// a flat spring leg, thick at the body and thin at the wheel
export function spring(g, a, b, w0, w1, m, flat = 0.32) { const o = rod(g, a, b, w0, m, w1); o.rotateY(0); o.geometry.scale(flat, 1, 1); return o; }
export function brake(g, sx, x, y, z, r, M) {
  mesh(g, new THREE.CylinderGeometry(r * 0.44, r * 0.44, 0.008, 26), M.steel, x - sx * r * 0.27, y, z, 0, 0, PI / 2); mesh(g, new THREE.BoxGeometry(0.035, r * 0.26, r * 0.3), M.blk, x - sx * r * 0.29, y + r * 0.34, z - r * 0.16, 0.5);
  for (let i = 0; i < 6; i++) { const t = i / 6 * 2 * PI; mesh(g, new THREE.CylinderGeometry(r * 0.04, r * 0.04, 0.012, 8), M.steel, x + sx * r * 0.16, y + Math.cos(t) * r * 0.27, z + Math.sin(t) * r * 0.27, 0, 0, PI / 2); }
}
// nose leg: shiny piston in a sleeve, scissor link, fork on both sides of the wheel
export function noseLeg(g, y1, y, z, r, M) {
  const mid = y + r * 1.35 + (y1 - y - r * 1.35) * 0.38, w = r * 0.32; rod(g, V(0, y1, z), V(0, mid, z), 0.036, M.leg); rod(g, V(0, mid, z), V(0, y + r * 1.3, z), 0.022, M.chrome ||= mat(0xf2f4f7, { r: 0.08, m: 1 }));
  mesh(g, new THREE.BoxGeometry(w * 2 + 0.04, 0.035, 0.06), M.leg, 0, y + r * 1.25, z); for (const d of [-1, 1]) rod(g, V(d * w, y + r * 1.25, z), V(d * w, y, z), 0.013, M.leg); rod(g, V(-w, y, z), V(w, y, z), 0.012, M.steel);
  rod(g, V(0, mid + 0.05, z - 0.03), V(0, (mid + y + r * 1.3) / 2, z - 0.12), 0.01, M.leg); rod(g, V(0, y + r * 1.28, z - 0.03), V(0, (mid + y + r * 1.3) / 2, z - 0.12), 0.01, M.leg);
}
// wheel fairing: round nose, pointed tail, open below
export function pant(g, x, y, z, r, m) {
  const s = new THREE.SphereGeometry(1, 28, 18), p = s.attributes.position; for (let i = 0; i < p.count; i++) { const Z = p.getZ(i), k = Z < 0 ? 1 - 0.42 * Z * Z : 1; p.setXYZ(i, p.getX(i) * k, Math.max(-0.62, p.getY(i)) * k, Z < 0 ? Z * 1.45 : Z); } s.computeVertexNormals();
  mesh(g, s, m, x, y + r * 0.3, z - r * 0.1).scale.set(r * 0.52, r * 1.0, r * 1.5);
}

// ---- flight deck of an airliner: two seats, screens, autopilot panel, throttles, overhead panel
let deckT = null, overT = null;
function deckMap() { const c = canvas(1536, 320), q = c.getContext('2d'); q.fillStyle = '#4a4f57'; q.fillRect(0, 0, 1536, 320); for (const [i, m] of [0, 1, 1, 1, 1, 0].entries()) { const x = 40 + i * 248 + (i > 2 ? 0 : 0); screen(q, x, 48, 216, 216, !!m); } return c; }
function overMap() { const c = canvas(512, 512), q = c.getContext('2d'); q.fillStyle = '#3d4249'; q.fillRect(0, 0, 512, 512); for (let i = 0; i < 6; i++) for (let j = 0; j < 9; j++) { const x = 24 + i * 80, y = 20 + j * 54; q.strokeStyle = 'rgba(255,255,255,.25)'; q.strokeRect(x, y, 70, 46); const k = (i * 7 + j * 5) % 4; q.fillStyle = k === 0 ? '#c9ccd2' : k === 1 ? '#111' : k === 2 ? '#f1ab15' : '#35c759'; if (k < 2) { q.beginPath(); q.arc(x + 35, y + 24, 12, 0, 7); q.fill(); } else q.fillRect(x + 18, y + 14, 34, 18); } return c; }
export function deck(g, c) {
  const { M, ze, zp, top, floor, eye } = c, hw = Math.min(1.12, Math.max(0.42, Math.min(c.half(zp, top), c.half(zp + 0.12, top)) * 0.98)), H = hw * 2 * 320 / 1536, grey = mat(0x4a4f57, { r: 0.7, m: 0.1 }), fab = mat(0x2f3b4a, { r: 0.9, m: 0 }), belt = mat(0x17191d, { r: 0.8, m: 0 }), carpet = mat(0x33363c, { r: 0.95, m: 0 }), dx = Math.min(0.53, hw * 0.52), sw = Math.min(0.5, dx * 1.5);
  deckT ||= deckMap(); overT ||= overMap();
  const p = mesh(g, new THREE.PlaneGeometry(hw * 2, H), new THREE.MeshStandardMaterial({ map: texture(deckT, true), emissiveMap: texture(deckT, true), emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.5 }), 0, top - 0.05 - H / 2, zp, 0, PI); p.name = 'Instrument panel'; mesh(g, new THREE.BoxGeometry(hw * 2, top - floor, 0.05), grey, 0, (top + floor) / 2, zp + 0.035);
  const gl = mesh(g, pad(hw * 2, 0.07, 0.32), M.blk, 0, top - 0.005, zp + 0.05); gl.rotation.x = 0.05; mesh(g, new THREE.BoxGeometry(Math.min(0.9, hw * 0.8), 0.055, 0.03), grey, 0, top - 0.012, zp - 0.115); for (let i = -3; i <= 3; i++) mesh(g, new THREE.CylinderGeometry(0.011, 0.011, 0.025, 12), M.blk, i * hw * 0.1, top - 0.012, zp - 0.135, PI / 2);
  const pl = 0.95, pz = zp - pl / 2, py = Math.max(floor + 0.2, eye - 0.72); mesh(g, new THREE.BoxGeometry(0.34, py - floor, pl), grey, 0, (py + floor) / 2, pz);   // pedestal
  const n = c.engines; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.055; rod(g, V(x, py, zp - 0.4), V(x, py + 0.15, zp - 0.34), 0.01, M.alu); mesh(g, new THREE.CapsuleGeometry(0.017, 0.03, 4, 8), mat(0xe8eaee, { r: 0.4 }), x, py + 0.16, zp - 0.335, 0, 0, PI / 2); }
  for (const [x, k] of [[0.13, 0xe8eaee], [-0.13, 0xe8eaee]]) { rod(g, V(x, py, zp - 0.5), V(x, py + 0.09, zp - 0.53), 0.008, M.alu); mesh(g, new THREE.BoxGeometry(0.035, 0.018, 0.05), mat(k), x, py + 0.1, zp - 0.53); }
  mesh(g, new THREE.PlaneGeometry(0.3, 0.42), new THREE.MeshStandardMaterial({ map: texture(overT, true), roughness: 0.6 }), 0, py + 0.004, zp - 0.72, -PI / 2);
  const oy = eye + 0.36; if (c.half(ze + 0.1, oy) > 0.3) mesh(g, new THREE.PlaneGeometry(0.56, 0.62), new THREE.MeshStandardMaterial({ map: texture(overT, true), roughness: 0.6, side: THREE.DoubleSide }), 0, oy, ze + 0.12, PI / 2 + 0.25);
  const airbus = /^a(320|359|380)/.test(c.id);
  for (const x of [dx, -dx]) {
    const y = Math.max(floor + 0.14, eye - 0.74), s = new THREE.Group(), hb = eye - y; s.position.set(x, y, ze - 0.04); g.add(s); mesh(s, pad(sw, 0.12, 0.48), fab, 0, 0, 0.08, -0.08); const b = new THREE.Group(); b.position.set(0, 0.03, -0.16); b.rotation.x = -0.16; s.add(b); mesh(b, pad(sw, hb * 0.86, 0.12), fab, 0, hb * 0.43, 0); mesh(b, pad(sw * 0.5, 0.17, 0.09), fab, 0, hb * 0.95, 0); for (const d of [-0.1, 0.1]) mesh(b, new THREE.BoxGeometry(0.05, hb * 0.8, 0.012), belt, d, hb * 0.44, 0.063);
    for (const d of [-1, 1]) mesh(s, pad(0.06, 0.045, 0.32), M.blk, d * sw * 0.58, 0.2, 0.04); mesh(s, new THREE.BoxGeometry(0.2, y - floor, 0.3), grey, 0, -(y - floor) / 2, 0.04);
    if (airbus) { const X = Math.sign(x) * sw * 0.86; mesh(s, pad(0.15, 0.2, 0.55), grey, X, 0.05, 0.34); mesh(s, new THREE.CapsuleGeometry(0.021, 0.09, 4, 10), M.blk, X, 0.22, 0.4, 0.15); }
    else { const o = new THREE.Group(); o.position.set(x, 0, zp - 0.3); g.add(o); const yh = Math.max(y + 0.2, top - 0.3); rod(o, V(0, floor, 0.1), V(0, yh, 0), 0.026, M.blk); mesh(o, new THREE.BoxGeometry(0.17, 0.05, 0.05), M.blk, 0, yh, 0); for (const d of [-1, 1]) { rod(o, V(d * 0.08, yh, 0), V(d * 0.15, yh + 0.04, -0.02), 0.015, M.blk); mesh(o, new THREE.CapsuleGeometry(0.018, 0.1, 4, 10), M.blk, d * 0.155, yh + 0.1, -0.02, 0, 0, d * 0.15); } }
    for (const d of [-0.1, 0.1]) mesh(g, new THREE.BoxGeometry(0.1, 0.15, 0.02), M.alu, x + d, floor + 0.14, zp - 0.02, -0.4);
  }
  strip(g, z => c.half(z, floor), floor, c.end, zp, carpet);
  const e = new THREE.Object3D(); e.position.set(dx, eye, ze); g.add(e); const t = new THREE.Object3D(); t.position.set(dx * 0.75, eye - 0.13, zp + 0.1); g.add(t); return { eye: e, to: t };
}
function strip(g, half, y, z0, z1, m) { const N = Math.max(6, Math.round((z1 - z0) / 1.5)), p = [], f = []; for (let i = 0; i <= N; i++) { const z = z0 + (z1 - z0) * i / N, x = half(z); p.push(-x, y, z, x, y, z); if (i) { const k = i * 2; f.push(k - 2, k, k - 1, k - 1, k, k + 1); } } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setIndex(f); q.computeVertexNormals(); m.side = THREE.DoubleSide; return mesh(g, q, m); }

// ---- the passenger cabin (rows of seats, lockers, light) or a cargo hold (rails, side benches, nets, boxes)
// c = { half(z, y), floor, z0 front, z1 back, plan '3-3', cargo, roof (height of the ceiling), bins }
export function benches(g, c) {
  const { floor: y, z0, z1, M } = c, len = z0 - z1, roof = Math.min(c.roof - 0.12, y + 2.35), zm = (z0 + z1) / 2, lite = new THREE.MeshBasicMaterial({ color: 0xfff3dc }), o = new THREE.Object3D(), tail = z => Math.min(c.half(z, y), c.half(z, y + 0.9));
  strip(g, z => c.half(z, y), y + 0.008, z1 - 0.5, z0 + 0.9, mat(c.cargo ? 0x7d828a : 0x3a4150, { r: c.cargo ? 0.6 : 0.95, m: c.cargo ? 0.4 : 0 }));
  if (c.ceil || roof - y > 1.75) strip(g, z => c.half(z, roof + 0.05), roof + 0.05, z1 - 0.5, z0 + 0.9, new THREE.MeshStandardMaterial({ color: 0xd8d5ce, roughness: 0.9, emissive: 0x8a867c, emissiveIntensity: 0.9 }));
  if (c.cargo) {
    for (const x of [-0.5, 0.5]) mesh(g, new THREE.BoxGeometry(0.08, 0.03, len), M.steel, x * c.half(zm, y) * 0.9, y + 0.015, zm); const hw = c.half(zm, y + 0.45); for (const sx of [-1, 1]) { mesh(g, new THREE.BoxGeometry(0.42, 0.035, len * 0.86), mat(0xb5442c, { r: 0.85, m: 0 }), sx * (hw - 0.28), y + 0.45, zm); mesh(g, new THREE.BoxGeometry(0.03, 0.55, len * 0.86), mat(0xb5442c, { r: 0.85, m: 0 }), sx * (hw - 0.09), y + 0.85, zm); }
    const wood = mat(0x9a7444, { r: 0.85, m: 0 }), k = Math.min(1.5, c.half(zm, y) * 0.8), hB = Math.min(1.3, roof - y - 0.5); for (let i = 0; i < 3; i++) { const z = z0 - len * (0.36 + i * 0.2); mesh(g, new THREE.BoxGeometry(k, hB * (0.7 + 0.15 * i), 1.4), wood, 0, y + 0.03 + hB * (0.35 + 0.075 * i), z); for (const d of [-0.4, 0.4]) mesh(g, new THREE.BoxGeometry(k + 0.03, hB * (0.7 + 0.15 * i) + 0.03, 0.05), M.stripe, 0, y + 0.03 + hB * (0.35 + 0.075 * i), z + d); }
    for (const sx of [-1, 1]) mesh(g, new THREE.BoxGeometry(0.08, 0.03, len * 0.9), lite, sx * 0.4, roof, zm);
  } else {
    const blocks = c.plan.split('-').map(Number), many = blocks.reduce((a, b) => a + b, 0), gaps = blocks.length - 1, room = tail(zm) * 2 - 0.06, sw0 = Math.min(0.52, Math.max(0.3, room * 0.14)), sw = Math.min(many < 4 ? 0.56 : 0.5, (room - sw0 * gaps) / many), aisle = many < 4 ? room - many * sw : sw0, pitch = many < 4 ? 0.95 : 0.8, N = Math.max(1, Math.floor((len - 0.4) / pitch));
    const xs = []; let x = -(many * sw + aisle * gaps) / 2; for (const b of blocks) { for (let i = 0; i < b; i++) xs.push(x + sw * (i + 0.5)); x += b * sw + aisle; }
    const xo = Math.max(...xs) + sw * 0.44; let hs = 1; while (hs > 0.6 && Math.min(c.half(z0 - 1, y + 1.17 * hs), c.half(zm, y + 1.17 * hs)) < xo + 0.03) hs -= 0.02;   // low cabins get lower seats
    const fits = (X, z) => Math.min(c.half(z, y + 0.12), c.half(z - 0.2, y + 1.15 * hs)) > Math.abs(X) + sw * 0.44;
    // one seat, seen from the side, pulled out to its width
    const P = [[-0.02, 0.1], [0.42, 0.14], [0.45, 0.42], [0.02, 0.4], [-0.12, 1.12], [-0.2, 1.14], [-0.22, 1.05], [-0.1, 0.32]], sh = new THREE.Shape(P.map(q => new THREE.Vector2(q[0], q[1] * hs))), sg = new THREE.ExtrudeGeometry(sh, { depth: sw * 0.88, bevelEnabled: false }); sg.translate(0, 0, -sw * 0.44); sg.rotateY(-PI / 2);
    const list = []; for (let r = 0; r < N; r++) { const z = z0 - 0.55 - r * pitch; for (const X of xs) if (fits(X, z)) list.push([X, z]); }
    const im = new THREE.InstancedMesh(sg, mat(0xffffff, { r: 0.9, m: 0 }), list.length), hd = new THREE.InstancedMesh(new THREE.BoxGeometry(sw * 0.62, 0.2 * hs, 0.02), mat(0xf1ab15, { r: 0.9, m: 0 }), list.length), col = new THREE.Color();
    list.forEach(([X, z], i) => { o.position.set(X, y, z); o.rotation.set(0, 0, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, col.set(i % 7 === 3 ? 0x39455a : 0x2f3a4c)); o.position.set(X, y + 1.0 * hs, z - 0.085); o.rotation.x = -0.18; o.updateMatrix(); hd.setMatrixAt(i, o.matrix); }); g.add(im, hd); im.computeBoundingSphere(); hd.computeBoundingSphere();
    const bh = roof - 0.28, bw = c.half(zm, bh); if (c.bins !== false && roof - y > 1.75) for (const sx of [-1, 1]) { mesh(g, pad(0.44, 0.3, len), mat(0xeceae4, { r: 0.6, m: 0 }), sx * (bw - 0.16), bh - 0.05, zm); }
    mesh(g, new THREE.BoxGeometry(0.16, 0.02, len * 0.96), lite, 0, roof + 0.02, zm);
  }
  const lamp = new THREE.PointLight(0xfff0d8, 5, Math.min(26, len * 0.8), 1.4); lamp.position.set(0, roof - 0.25, z0 - Math.min(5, len * 0.4)); lamp.visible = false; lamp.name = 'cabin light'; g.add(lamp);
  const mid = c.plan && c.plan.split('-').length % 2 ? null : 0, e = new THREE.Object3D(), t = new THREE.Object3D(); let ex = 0; if (mid == null) { const b = c.plan.split('-').map(Number), many = b[0] + b[1] + b[2], room = tail(zm) * 2 - 0.06, aisle = Math.min(0.52, Math.max(0.3, room * 0.14)), sw = Math.min(0.5, (room - aisle * 2) / many); ex = (many * sw + aisle * 2) / 2 - b[0] * sw - aisle / 2; }
  e.position.set(ex, Math.min(roof - 0.2, y + 1.6), z0 + 0.35); t.position.set(ex * 0.6, Math.min(roof - 0.2, y + 1.6) - 0.35, z0 - 3); g.add(e, t); return { eye: e, to: t, lamp, seats: g.children.find(q => q.isInstancedMesh)?.count };
}

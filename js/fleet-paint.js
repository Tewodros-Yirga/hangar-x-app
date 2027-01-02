// fleet-paint.js — paintwork of the library aircraft: what you see on a real wing and tail from close by
// (flaps, ailerons, slats, spoilers, rudder, trim tabs, rivet rows, walkways, fuel caps) and the lettering.
// Typical layouts at the same places where "Take this apart" opens them (fleet-deep.js), not one exact aircraft.
// The letters are ours: no real airline, owner or registration.
import * as THREE from 'three';
import { canvas, texture } from './plane-skin.js';
import { surfaces } from './fleet-deep.js';

const PHONE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches, lerp = (a, b, k) => a + (b - a) * k;
export const dark = c => { const k = new THREE.Color(c); return 0.3 * k.r + 0.6 * k.g + 0.1 * k.b < 0.06; };
// pen colors: dark lines on a light skin, light ones on a black aircraft
const ink = base => { const d = dark(base); return a => (d ? `rgba(165,172,182,${a * 0.55})` : `rgba(18,22,28,${a})`); };
const SMOOTH = /^(ask21|discus|varieze|longez|quickie|da40|da42|sr22|cricri|rv12x)$/;      // composite: no rivets, no plates
const FABRIC = /^(j3|aircamper|spirit|vp1|an2|kitfox)$/;                                   // cloth over ribs
export const planar = (geo, fu, fv) => { const P = geo.attributes.position, uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { uv[i * 2] = fu(P.getX(i), P.getY(i), P.getZ(i)); uv[i * 2 + 1] = fv(P.getX(i), P.getY(i), P.getZ(i)); } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo; };

// A wing from above. at(t) -> [leading edge z, chord] for t = 0 (middle) .. 1 (tip); opt: { big, low, tip }
export function wingMap(id, base, tip, sp, z0, z1, at, { big = false, low = false, walk = false } = {}) {
  const W = PHONE ? 1024 : 2048, H = W / 4, c = canvas(W, H), q = c.getContext('2d'), pen = ink(base), X = x => (x / sp + 0.5) * W, Y = z => (z1 - z) / (z1 - z0) * H, u = W / 2048;
  q.fillStyle = base; q.fillRect(0, 0, W, H); q.lineJoin = 'round';
  const smooth = SMOOTH.test(id), cloth = FABRIC.test(id), { flap, flaperon, from } = surfaces(id);
  for (const s of [-1, 1]) {
    const pt = (t, k) => { const [le, ch] = at(t); return [X(s * t * sp / 2), Y(le - ch * k)]; };
    const line = (list, w, a) => { q.strokeStyle = pen(a); q.lineWidth = w * u; q.beginPath(); list.forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](...pt(...p))); q.stroke(); };
    const area = (t0, t1, k0, k1, fill) => { q.fillStyle = fill; q.beginPath(); [[t0, k0], [t1, k0], [t1, k1], [t0, k1]].forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](...pt(...p))); q.closePath(); q.fill(); };
    const gap = (t0, t1, k0) => { line([[t0, 1], [t0, k0], [t1, k0], [t1, 1]], 2.6, 0.62); line([[t0, k0 + 0.012], [t1, k0 + 0.012]], 2, 0.14); };   // the slot in front of a moving part, with its shadow
    const rivets = (a, b, n) => { q.fillStyle = pen(0.2); for (let i = 0; i <= n; i++) { const [x, y] = pt(lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)); q.fillRect(x - u * 0.8, y - u * 0.8, 1.7 * u, 1.7 * u); } };
    const ribs = Math.round(big ? sp / 2 / 1.5 : sp / 2 / 0.42);
    if (cloth) for (let i = 1; i < ribs; i++) { const t = i / ribs; line([[t, 0.02], [t, 0.98]], 5, 0.05); line([[t, 0.02], [t, 0.98]], 1.2, 0.16); }
    else if (!smooth) {
      for (let i = 1; i < ribs; i++) { const t = i / ribs; line([[t, 0.03], [t, 0.7]], 1, 0.13); if (!big) rivets([t, 0.04], [t, 0.7], 24); }
      for (const k of big ? [0.16, 0.6] : [0.27, 0.68]) { line([[0.03, k], [0.96, k]], 1.2, 0.2); if (!big) rivets([0.03, k + 0.012], [0.96, k + 0.012], 220); }
    }
    if (big) {
      area(0.05, 0.95, 0, 0.07, 'rgba(176,183,192,.75)'); line([[0.05, 0.075], [0.95, 0.075]], 2, 0.5); for (const t of [0.16, 0.3, 0.36, 0.5, 0.64, 0.79, 0.94]) line([[t, 0], [t, 0.075]], 1.8, 0.5);   // bare metal slats
      for (const [a, b] of [[0.13, 0.2], [0.2, 0.27], [0.36, 0.43], [0.43, 0.5], [0.5, 0.57]]) { area(a, b, 0.6, 0.7, 'rgba(150,158,168,.22)'); line([[a, 0.7], [a, 0.6], [b, 0.6], [b, 0.7]], 1.6, 0.42); }   // spoilers
      q.strokeStyle = 'rgba(190,40,30,.5)'; q.lineWidth = 1.6 * u; q.setLineDash([9 * u, 6 * u]); q.beginPath(); [[0.12, 0.2], [0.9, 0.2], [0.9, 0.57], [0.12, 0.57]].forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](...pt(...p))); q.closePath(); q.stroke(); q.setLineDash([]);   // "don't walk outside this line"
      for (let i = 0; i < 9; i++) { const [x, y] = pt(0.16 + i * 0.085, 0.4); q.strokeStyle = pen(0.22); q.lineWidth = 1.2 * u; q.beginPath(); q.ellipse(x, y, 4.5 * u, 7.5 * u, 0, 0, 7); q.stroke(); }   // tank covers
    } else if (!cloth && id !== 'f16') { const [x, y] = pt(0.3, 0.38); q.fillStyle = pen(0.1); q.strokeStyle = pen(0.5); q.lineWidth = 1.6 * u; q.beginPath(); q.arc(x, y, 7 * u, 0, 7); q.fill(); q.stroke(); q.beginPath(); q.moveTo(x - 4 * u, y); q.lineTo(x + 4 * u, y); q.stroke(); }   // fuel cap
    if (walk) { const w = Math.min(0.11, 1.0 / sp); area(0.1, 0.1 + w, 0.3, 0.74, 'rgba(22,24,28,.86)'); }          // rough black strip to step on
    const hinge = 0.725; if (flaperon) gap(0.05, 0.93, hinge); else { if (flap) { gap(0.03, 0.58, hinge); if (!big && !smooth) for (let i = 1; i < 16; i++) line([[lerp(0.03, 0.58, i / 16), hinge + 0.03], [lerp(0.03, 0.58, i / 16), 0.97]], 1.6, 0.13); } gap(from, 0.94, hinge); if (!big && !smooth && !cloth) for (let i = 1; i < 10; i++) line([[lerp(from, 0.94, i / 10), hinge + 0.03], [lerp(from, 0.94, i / 10), 0.97]], 1.6, 0.13); if (big) line([[0.34, hinge], [0.34, 1]], 2.2, 0.5); }
    if (tip) area(0.95, 1.02, -0.1, 1.1, tip);
  }
  return texture(c, true);
}

// The tailplane from above: elevators, trim tab, horn. at(t) -> [leading edge z, chord]
export function tailplaneMap(id, base, sp, z0, z1, at, big) {
  const W = PHONE ? 512 : 1024, H = W / 4, c = canvas(W, H), q = c.getContext('2d'), pen = ink(base), u = W / 1024, whole = surfaces(id).whole, smooth = SMOOTH.test(id);
  q.fillStyle = base; q.fillRect(0, 0, W, H);
  for (const s of [-1, 1]) {
    const line = (list, w, a) => { q.strokeStyle = pen(a); q.lineWidth = w * u; q.beginPath(); list.forEach(([t, k], i) => { const [le, ch] = at(t); q[i ? 'lineTo' : 'moveTo']((s * t / 2 + 0.5) * W, (z1 - le + ch * k) / (z1 - z0) * H); }); q.stroke(); };
    if (!smooth) for (let i = 1; i < 9; i++) line([[i / 9, 0.05], [i / 9, whole ? 0.95 : 0.62]], 1, 0.15);
    if (big) line([[0.06, 0.08], [0.99, 0.08]], 1.8, 0.35);
    if (!whole) { line([[0.05, 1], [0.05, 0.66], [0.9, 0.66], [0.9, 0.2], [0.985, 0.2]], 2.4, 0.6); line([[0.06, 0.685], [0.9, 0.685]], 2, 0.13); if (!smooth) for (let i = 1; i < 9; i++) line([[i / 9, 0.71], [i / 9, 0.97]], 1.5, 0.13); }
    if (!big || whole) line([[0.1, 1], [0.1, 0.9], [0.45, 0.9], [0.45, 1]], 1.8, 0.5);
  }
  return texture(c, true);
}

// The fin from the side: rudder, trim tab and, on airliners, our round sign. rows = [height, front z, back z]
export function finMap(id, base, rows, big) {
  const S = PHONE ? 512 : 1024, c = canvas(S, S), q = c.getContext('2d'), pen = ink(base), ys = rows.map(r => r[0]), y0 = ys[0], y1 = ys.at(-1), te = r => r[1] - Math.max(0.5, r[1] - r[2]), z1 = Math.max(...rows.map(r => r[1])), z0 = Math.min(...rows.map(te)), u = S / 1024;
  const at = t => { const y = lerp(y0, y1, t); let i = 0; while (i < rows.length - 2 && y > rows[i + 1][0]) i++; const k = (y - rows[i][0]) / (rows[i + 1][0] - rows[i][0]); return [lerp(rows[i][1], rows[i + 1][1], k), lerp(te(rows[i]), te(rows[i + 1]), k)]; };
  const P = (t, k) => { const [a, b] = at(t); return [(z1 - lerp(a, b, k)) / (z1 - z0) * S, (1 - t) * S]; };
  q.fillStyle = base; q.fillRect(0, 0, S, S); q.lineJoin = 'round';
  const line = (list, w, a) => { q.strokeStyle = pen(a); q.lineWidth = w * u; q.beginPath(); list.forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](...P(...p))); q.stroke(); };
  if (big) {                                              // a horizon in a ring: round on the aircraft, so drawn in its real proportions
    const t = 0.56, [a, b] = at(t), m = (a - b) * 0.6, r = Math.min(m * 0.42, (y1 - y0) * 0.17), rx = r / (z1 - z0) * S, ry = r / (y1 - y0) * S, [x, y] = P(t, 0.38);
    const disc = (k, col, from = 0, to = 7) => { q.fillStyle = col; q.beginPath(); q.ellipse(x, y, rx * k, ry * k, 0, from, to); q.closePath(); q.fill(); };
    disc(1, '#17191e'); disc(0.84, '#f4f5f7'); disc(0.84, '#17191e', 0, Math.PI); q.fillStyle = '#f1ab15'; q.fillRect(x - rx * 0.84, y - ry * 0.05, rx * 1.68, ry * 0.1);
  }
  const all = id === 'sr71'; if (!SMOOTH.test(id)) for (let i = 1; i < 8; i++) line([[i / 8, 0.08], [i / 8, 0.64]], 1.6, 0.14);
  if (!all) { line([[0.13, 1], [0.13, 0.68], [0.95, 0.68], [0.95, 1]], 4, 0.55); line([[0.14, 0.7], [0.95, 0.7]], 3, 0.12); if (big) line([[0.52, 0.68], [0.52, 1]], 3.4, 0.5); else line([[0.2, 1], [0.2, 0.9], [0.5, 0.9], [0.5, 1]], 3, 0.45); }
  return { map: texture(c, true), fu: (x, y, z) => (z1 - z) / (z1 - z0), fv: (x, y) => (y - y0) / (y1 - y0) };
}

// Lettering that lies on the body, readable on both sides. D = section(rows); z = its middle, y = height of its middle.
export function letters(par, D, text, { z, y, h, col = '#17191e', max = 99, lift = 0.007, rough = 0.4, edge = '' }) {
  const H = 128, pad = 14, font = `italic 700 ${H - pad * 2}px Rajdhani, "Arial Narrow", Arial, sans-serif`, m = canvas(8, 8).getContext('2d'); m.font = font; if ('letterSpacing' in m) m.letterSpacing = '6px';
  const w = Math.ceil(m.measureText(text).width) + pad * 2 + 8, c = canvas(w, H), q = c.getContext('2d'); q.font = font; if ('letterSpacing' in q) q.letterSpacing = '6px'; q.textBaseline = 'middle'; q.lineJoin = 'round';
  if (edge) { q.strokeStyle = edge; q.lineWidth = 16; q.strokeText(text, pad, H / 2 + 5); } q.fillStyle = col; q.fillText(text, pad, H / 2 + 5);
  let hh = h * H / (H - pad * 2), ww = hh * w / H; if (ww > max) { hh *= max / ww; ww = max; }
  const mat = new THREE.MeshPhysicalMaterial({ map: texture(c, true), transparent: true, roughness: rough, clearcoat: rough > 0.5 ? 0 : 0.7, clearcoatRoughness: 0.15, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, depthWrite: false }), nx = 24, ny = 8;
  for (const s of [1, -1]) {
    const geo = new THREE.PlaneGeometry(1, 1, nx, ny), P = geo.attributes.position; for (let i = 0; i < P.count; i++) { const Z = z - s * P.getX(i) * ww, Y = y + P.getY(i) * hh; P.setXYZ(i, s * (D.insideAt(Z, Y) + lift), Y, Z); } geo.computeVertexNormals();
    const o = new THREE.Mesh(geo, mat); o.renderOrder = 1; o.userData.letters = true; par.add(o);
  }
}

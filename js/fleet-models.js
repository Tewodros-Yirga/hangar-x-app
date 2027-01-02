// fleet-models.js — builds a simplified 3D model of any aircraft in aircraft-library-data.js.
// 1 unit = 1 m. Length, span, height and wing area are the real figures; the layout (tail, engines, gear, windows)
// follows `shape`. Body widths and propeller sizes are estimates, so this shows the idea, not every detail.
// Nose = +z, left wing = +x, standing on y = 0. Returns { g, spin: [[object, axis, turns per second]], size }.
import * as THREE from 'three';
import { nacaAirfoil, loftRings, densifyStations, fuseRing, ogiveSpinnerGeo, buildPropBladeGeo, wingHalfGeo, horizTailGeo, vertFinGeo } from './quad-model.js';
import { canvas, texture } from './plane-skin.js';
import { V, YEL, mat, mesh, rod, boxer } from './lab3d.js';
import { deepPart, opens } from './fleet-deep.js';
import { deepBody, opensBody } from './fleet-body.js';
import { deepGear } from './fleet-gear.js';
import { deepPanel } from './fleet-panel.js';
import { deepEngine, opensEngine } from './fleet-engine.js';
import { bladeTip } from './blades.js';
import { deepRotor, opensRotor } from './fleet-rotor.js';
import { dark, wingMap, tailplaneMap, finMap, letters, planar } from './fleet-paint.js';
import { cabin, deck, benches, pad, spring, brake, noseLeg, pant } from './fleet-cabin.js';

const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
// main colour, stripe, tail colour, how shiny
const LIV = { j3: ['#f1b51c', '#16181c'], spitfire: ['#59664a', '#8a7a58', 0, 0.7], p51: ['#c3c8cf', '#f1ab15', '#c3c8cf', 0.3, 0.75], spirit: ['#c9ced4', '#8f969f', 0, 0.35, 0.7], f16: ['#8d959f', '#6f7780', 0, 0.6], sr71: ['#1b1d21', '#1b1d21', 0, 0.6],
  c130: ['#8b9299', '#767d85', 0, 0.65], uh60: ['#454b3c', '#3a4033', 0, 0.8], ch47: ['#4a5040', '#3d4335', 0, 0.8], mi26: ['#e8ebee', '#3f5f8a'], an2: ['#f0f1ee', '#c58a12'], aircamper: ['#efe3c4', '#7b2f1f', '#efe3c4', 0.6], flyer: ['#e9dfc6', '#e9dfc6', 0, 0.8], vp1: ['#f1ab15', '#17191e'], concorde: ['#f7f8fa', '#17191e'] };
// real cabin widths in metres, from memory: close, but estimates
const WIDE = { e190: 3.0, b738: 3.76, a320neo: 3.95, b757: 3.76, b763: 5.03, b77w: 6.2, b789: 5.77, b748: 6.5, a359: 5.96, a380: 7.14, an124: 7.3, concorde: 2.9, atr72: 2.87, q400: 2.69, c130: 4.3, cj4: 1.68, sf50: 1.65, kingair: 1.5, pc12: 1.68, dhc6: 1.75, c208: 1.63, an2: 1.8, sr71: 1.7, f16: 1.25, spitfire: 0.95, p51: 0.95, cricri: 0.5, bd5: 0.6, ask21: 0.72, discus: 0.6, si2: 1.3, spirit: 0.95 };
const PROP = { c208: 1.35, pc12: 1.33, dhc6: 1.3, kingair: 1.18, atr72: 1.96, q400: 2.05, c130: 2.05, an2: 1.75, spitfire: 1.6, p51: 1.68, spirit: 1.3, flyer: 1.3, si2: 2.0, cricri: 0.35, bd5: 0.55, quickie: 0.66, da42: 0.93 };

export function buildAircraft(a) {
  // spinner, fin and winglets stick out past the body: build once, measure, then build again at the right size
  if (a.group === 'heli') return make(a, 1, 1);
  const t = make(a, 1, 1, true), b = new THREE.Box3().setFromObject(t.g); freeModel(t.g);
  return make(a, a.len / (b.max.z - b.min.z), a.span / (b.max.x - b.min.x));
}
const PHONE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
// seats beside each other in the main cabin (common layouts; airlines differ)
const ROWS = { e190: '2-2', b738: '3-3', a320neo: '3-3', b757: '3-3', b763: '2-3-2', b77w: '3-4-3', b789: '3-3-3', b748: '3-4-3', a359: '3-3-3', a380: '3-4-3', atr72: '2-2', q400: '2-2', concorde: '2-2', cj4: '1-1' };
function make(a, kL, kS, probe = false) {
  const g = new THREE.Group(), s = a.shape, spin = [], L = a.len * kL, span = a.span * kS, L2 = L / 2;
  const [base, stripe, tailC = 0, rough = 0.32, metal = 0.05] = LIV[a.id] || ['#f3f5f7', '#17191e', '#f1ab15'];
  const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: metal, clearcoat: rough > 0.5 ? 0 : 0.7, clearcoatRoughness: 0.15, ...o });
  const M = { body: phys(base), stripe: phys(stripe), tail: phys(tailC || base), blk: mat(0x17191d, { r: 0.55, m: 0.1 }), rub: mat(0x1b1c1f, { r: 0.9, m: 0 }), alu: mat(0xc6cbd2, { r: 0.28, m: 0.9 }), steel: mat(0x8b929c, { r: 0.35, m: 0.85 }), dark: mat(0x08090b, { r: 0.7, m: 0.2 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x16222e, roughness: 0.06, metalness: 0.1, clearcoat: 1, transparent: true, opacity: 0.72, envMapIntensity: 1.5 }), seat: mat(0x5b4632, { r: 0.8, m: 0 }), tan: mat(0x8a6a3c, { r: 0.75, m: 0 }), hot: mat(0x6d5d4e, { r: 0.4, m: 0.8 }) };
  const id = a.id, heli = a.group === 'heli', W = WIDE[id] || (a.seats === 1 ? 0.72 : a.seats <= 2 ? (s.body === 'slim' ? 0.86 : 1.02) : a.seats <= 6 ? 1.12 : 1.5);
  const big = s.body === 'tube' || s.body === 'wide';
  // small aircraft: real openings for the windows, an inside, doors that open, detailed wheels
  const small = !heli && !big && !['si2', 'spirit', 'sr71', 'flyer', 'sf50'].includes(id) && (s.body === 'slim' || s.body === 'open' || (s.body === 'cabin' && L < 9)), doors = [], rooms = [], gear = []; let seat = null;
  const hollow = !probe && id !== 'flyer';   // has an inside
  if (hollow || small) { M.glass = new THREE.MeshPhysicalMaterial({ color: 0x33485a, roughness: 0.04, metalness: 0.1, clearcoat: 1, transparent: true, opacity: 0.24, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false }); M.in = mat(0x8d8a84, { r: 0.92, m: 0, x: { side: THREE.BackSide } }); M.leg = phys(base); }

  // every piece gets a name (for "Take apart" in the library, and for a tap in the Sim): part('Wing') names all that was added since the last call
  const named = [], part = (n, list = g.children) => { for (const o of list) if (!o.userData.part) { o.userData.part = n; named.push(o); } };
  const as = (n, o) => { part(n, [o]); return o; };
  const wings = n => { for (const o of g.children) if (!o.userData.part) { const x = new THREE.Box3().setFromObject(o).getCenter(V(0, 0, 0)).x; as(Math.abs(x) < 0.02 * span ? 'Body' : `${x > 0 ? 'Left' : 'Right'} ${n}`, o); } };

  // -------------------------------------------------------------- body skin (side view, painted) ---
  function bodySkin(rows, paint, cut) {
    const panes = [], posts = []; if (probe) return mesh(g, loftRings(densifyStations(rows.map(r => [...r, 2, 2].slice(0, 7)), 5).map(r => { for (const k of [2, 3, 4]) r[k] = Math.max(0.004, r[k]); return fuseRing(r, 16); })), M.body);
    let z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [z, y, , ht, hb] of rows) { z0 = Math.min(z0, z); z1 = Math.max(z1, z); y0 = Math.min(y0, y - hb); y1 = Math.max(y1, y + ht); }
    const w = (big || (heli && L > 24)) && !PHONE ? 4096 : 2048, h = clamp(2 ** Math.round(Math.log2(w * (y1 - y0) / (z1 - z0))), 256, 1024), c = canvas(w, h), q = c.getContext('2d'), f = canvas(w / 2, h / 2), qf = f.getContext('2d');
    q.fillStyle = base; q.fillRect(0, 0, w, h); qf.fillStyle = `rgb(0,${Math.round(rough * 255)},${Math.round(metal * 255)})`; qf.fillRect(0, 0, w, h);
    const sx = w / (z1 - z0), sy = h / (y1 - y0), X = z => (z1 - z) * sx, Y = y => (y1 - y) * sy;
    const glass = (pts, r) => { if (cut) { panes.push([pts, r]); return; } for (const [c2, k] of [[q, 1], [qf, 0.5]]) { c2.save(); c2.scale(k, k); c2.beginPath(); if (r != null) { const [zc, yc, ww, hh] = pts; c2.roundRect(X(zc) - ww / 2 * sx, Y(yc) - hh / 2 * sy, ww * sx, hh * sy, r * Math.min(sx, sy)); } else { pts.forEach(([z, y], i) => (i ? c2.lineTo(X(z), Y(y)) : c2.moveTo(X(z), Y(y)))); c2.closePath(); } if (c2 === q) { const gr = q.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2d4152'); gr.addColorStop(1, '#0b1118'); q.fillStyle = gr; q.fill(); q.strokeStyle = 'rgba(12,14,18,.75)'; q.lineWidth = 2; q.stroke(); } else { qf.fillStyle = 'rgb(0,14,20)'; qf.fill(); } c2.restore(); } };
    const band = (pts, col) => { q.fillStyle = col; q.beginPath(); pts.forEach(([z, y], i) => (i ? q.lineTo(X(z), Y(y)) : q.moveTo(X(z), Y(y)))); q.closePath(); q.fill(); };
    const line = (pts, wd = 2, col = 'rgba(20,24,30,.4)') => { q.strokeStyle = col; q.lineWidth = wd; q.beginPath(); pts.forEach(([z, y], i) => (i ? q.lineTo(X(z), Y(y)) : q.moveTo(X(z), Y(y)))); q.stroke(); };
    const door = (z, y, ww, hh) => { q.strokeStyle = 'rgba(20,24,30,.55)'; q.lineWidth = 2.5; q.beginPath(); q.roundRect(X(z) - ww / 2 * sx, Y(y) - hh / 2 * sy, ww * sx, hh * sy, 0.12 * Math.min(sx, sy)); q.stroke(); };
    const post = (pts, wd) => { if (cut) posts.push([pts, wd]); else line(pts, wd * sx, base); };
    paint({ glass, band, line, door, post, X, Y, sx, sy, q });
    // panel joints and rivets keep a big plain surface from looking like plastic
    const step = (z1 - z0) / 14; for (let i = 1; i < 14; i++) line([[z0 + i * step, y0], [z0 + i * step, y1]], 1.5, 'rgba(20,24,30,.16)');
    if (!big && s.body !== 'open') { q.fillStyle = 'rgba(20,24,30,.2)'; for (let i = 1; i < 14; i++) for (let y = y0; y < y1; y += (y1 - y0) / 26) { q.beginPath(); q.arc(X(z0 + i * step) + 5, Y(y), 1.5, 0, 7); q.fill(); } }
    const map = texture(c, true), fin = texture(f, false), m = phys(0xffffff, { map, roughnessMap: fin, metalnessMap: fin, roughness: 1, metalness: 1 });
    const geo = loftRings(densifyStations(rows.map(r => [...r, 2, 2].slice(0, 7)), 5).map(r => { r[2] = Math.max(0.004, r[2]); r[3] = Math.max(0.004, r[3]); r[4] = Math.max(0.004, r[4]); r[5] = clamp(r[5], 1.6, 6); r[6] = clamp(r[6], 1.6, 6); return fuseRing(r, 40); }));
    const P = geo.attributes.position, uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { uv[i * 2] = (z1 - P.getZ(i)) / (z1 - z0); uv[i * 2 + 1] = (P.getY(i) - y0) / (y1 - y0); } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    inner.Body = { rows, holes: [...(cut ? panes.map(o => [...o, 0, 0]) : []), ...(cut?.open || []).map(o => [o[0], null, 0, 1]), ...(cut?.parts || []).filter(o => o.turn).map(o => [o.poly, null, o.side, 0])] };
    if (!cut) return mesh(g, geo, m);
    // Openings: a mask seen from the side. White stays. Doors are the same skin, cut out along their outline.
    const area2 = (c2, k, [pts, rad], how = 'fill') => { c2.beginPath(); if (rad != null) c2.roundRect((X(pts[0]) - pts[2] / 2 * sx) * k, (Y(pts[1]) - pts[3] / 2 * sy) * k, pts[2] * sx * k, pts[3] * sy * k, rad * Math.min(sx, sy) * k); else { pts.forEach(([z, y], i) => c2[i ? 'lineTo' : 'moveTo'](X(z) * k, Y(y) * k)); c2.closePath(); } c2[how](); };
    // (span = [z front, z back]: only that slice gets a picture, the rest is outside it)
    const mask = (draw, k = 0.5, span) => { const xa = span ? Math.floor(X(span[0]) * k) : 0, wd = span ? Math.ceil(X(span[1]) * k) - xa : w * k, mc = canvas(wd, h * k), c2 = mc.getContext('2d'); c2.fillStyle = '#000'; c2.fillRect(0, 0, w, h); c2.translate(-xa, 0); draw(c2, k, v => { c2.fillStyle = c2.strokeStyle = v ? '#fff' : '#000'; }); if (heli) { const b = canvas(wd, h * k), c3 = b.getContext('2d'); c3.filter = 'blur(2px)'; c3.drawImage(mc, 0, 0); c2.setTransform(1, 0, 0, 1, 0, 0); c2.drawImage(b, 0, 0); }   /* the roof is almost flat: without this its window edge shows steps */ const t = texture(mc, false); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; if (span) { t.repeat.x = w * k / wd; t.offset.x = -xa / wd; } return t; };
    const bars = (c2, k) => { for (const [pts, wd] of posts) { c2.lineWidth = wd * sx * k; c2.beginPath(); pts.forEach(([z, y], i) => c2[i ? 'lineTo' : 'moveTo'](X(z) * k, Y(y) * k)); c2.stroke(); } };
    if (cut.dark) { const col = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { const k = P.getZ(i) > cut.dark ? 0.045 : 1; col.fill(k, i * 3, i * 3 + 3); } geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); }   // no bright wall between the panel and the windshield: it would shine in the glass
    const skin = (par, ge, al) => { const o = m.clone(); o.alphaMap = al; o.alphaTest = 0.5; mesh(par, ge, o); const n = M.in.clone(); n.vertexColors = !!ge.attributes.color; n.alphaMap = al; n.alphaTest = 0.5; mesh(par, ge, n); };
    const pane = (par, ge, al) => { const o = M.glass.clone(); o.alphaMap = al; o.alphaTest = 0.02; o.side = THREE.FrontSide; mesh(par, ge, o).renderOrder = 3; };
    const parts = cut.parts || [], open = cut.open || [];
    skin(g, geo, mask((c2, k, ink) => { ink(1); c2.fillRect(0, 0, w, h); ink(0); for (const o of panes) area2(c2, k, o); ink(1); bars(c2, k); ink(0); for (const o of [...open, ...parts.map(p2 => [p2.poly])]) area2(c2, k, o); }, 1));
    pane(g, geo, mask((c2, k, ink) => { ink(1); for (const o of panes) area2(c2, k, o); ink(0); bars(c2, k); for (const o of [...open, ...parts.map(p2 => [p2.poly])]) area2(c2, k, o); }));
    for (const p2 of parts) {
      const zs = p2.poly.map(o => o[0]), lo = Math.min(...zs) - 0.35, hi = Math.max(...zs) + 0.35, src = geo.index ? geo.index.array : [...Array(P.count).keys()], ix = [];
      for (let i = 0; i < src.length; i += 3) { const t = [src[i], src[i + 1], src[i + 2]]; const zz = t.map(v => P.getZ(v)); if (Math.max(...zz) > lo && Math.min(...zz) < hi && t.every(v => !p2.side || P.getX(v) * p2.side > -1e-4)) ix.push(...t); }
      const ge = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'color']) if (geo.attributes[k]) ge.setAttribute(k, geo.attributes[k].clone()); ge.setIndex(ix); ge.translate(-p2.at[0], -p2.at[1], -p2.at[2]);
      const h2 = new THREE.Group(); h2.userData.opens = p2.turn ? (p2.side ? 'side' : 'top') : ''; h2.position.set(...p2.at); g.add(h2);
      skin(h2, ge, mask((c2, k, ink) => { ink(1); area2(c2, k, [p2.poly]); c2.lineWidth = 3; c2.lineJoin = 'round'; c2.stroke(); ink(0); for (const o of panes) area2(c2, k, o); }, 1, [hi, lo])); pane(h2, ge, mask((c2, k, ink) => { c2.save(); area2(c2, k, [p2.poly], 'clip'); ink(1); for (const o of panes) area2(c2, k, o); c2.restore(); }, 1, [hi, lo]));
      if (p2.turn) doors.push(k => { h2.rotation[p2.axis] = p2.turn * k; });
    }
    return null;
  }

  // measures of the body at a place: top, bottom, half width, half width at a height
  function section(rows) {
    const at = (z, k) => { if (z > rows[0][0]) return rows[0][k]; for (let i = 1; i < rows.length; i++) if (rows[i][0] <= z) { const A = rows[i - 1], B = rows[i], q2 = (z - A[0]) / (B[0] - A[0]); return lerp(A[k] ?? 2, B[k] ?? 2, q2); } return rows.at(-1)[k]; }, topAt = z => at(z, 1) + at(z, 3), lowAt = z => at(z, 1) - at(z, 4), halfAt = z => at(z, 2);
    const insideAt = (z, y) => { const d = y - at(z, 1), k = Math.min(0.995, Math.abs(d) / Math.max(0.01, at(z, d > 0 ? 3 : 4))), n = clamp((d > 0 ? at(z, 5) : at(z, 6)) || 2, 1.6, 6); return halfAt(z) * (1 - k ** n) ** (1 / n); };
    const wall = (z, y0, y1, dark) => { const o = mesh(g, new THREE.CylinderGeometry(1, 1, 0.02, 30), M.in.clone(), 0, (y0 + y1) / 2, z, PI / 2); o.material.side = THREE.DoubleSide; if (dark) o.material.color.set(0x16181b); o.scale.set(halfAt(z) * 0.98, 1, (y1 - y0) / 2); return o; };
    return { at, topAt, lowAt, halfAt, insideAt, wall };
  }

  // -------------------------------------------------------------- lifting surfaces ---
  const af = nacaAirfoil(big ? 0.11 : 0.13, 0.02, 0.4, 14), af0 = nacaAirfoil(0.09, 0, 0.35, 10), tan = d => Math.tan((d || 0) * PI / 180);
  // mean chord comes from the real wing area where it is known
  const area = a.area || span * span / (big ? 9.5 : 8.5), taper = s.taper || 0.6;
  function wingPaint(sp, z0, z1, at) {   // seen from above
    if (id !== 'si2') return wingMap(id, base, !['flyer', 'sr71', 'f16'].includes(id) && tailC ? tailC : '', sp, z0, z1, at, { big, walk: !big && s.wing === 'low' && s.body === 'cabin' });
    const c = canvas(1024, 256), q = c.getContext('2d'); q.fillStyle = '#14233f'; q.fillRect(0, 0, 1024, 256); q.strokeStyle = 'rgba(140,165,210,.5)'; q.lineWidth = 1; for (let x = 0; x < 1024; x += 8) { q.beginPath(); q.moveTo(x, 0); q.lineTo(x, 256); q.stroke(); }   // solar cells
    return texture(c, true);
  }
  function wing({ sp = span, ar = area, tp = taper, sweep = s.sweep || 0, y = 0, zq = 0, dih = 0, foil = af, plain = false }) {
    const root = 2 * ar / sp / (1 + tp), tip = root * tp, h = sp / 2, le = t => { const ch = lerp(root, tip, t); return zq + 0.25 * ch - t * h * tan(sweep); }, st = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8, k = i === 8 ? 0.55 : 1, ch = lerp(root, tip, t) * k; st.push([t * h, y + t * h * tan(dih), le(t) - (i === 8 ? ch * 0.35 : 0), ch, 0, foil]); }
    const z1 = zq + root * 0.3, z0 = Math.min(le(1) - tip, le(0) - root) - 0.05, m = plain ? M.body : phys(0xffffff, { map: wingPaint(sp, z0, z1, t => [le(t), lerp(root, tip, t)]) });
    for (const sx of [-1, 1]) { const geo = wingHalfGeo(st, sx, true); if (!plain) { const P = geo.attributes.position, uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { uv[i * 2] = P.getX(i) / sp + 0.5; uv[i * 2 + 1] = (P.getZ(i) - z0) / (z1 - z0); } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); } mesh(g, geo, m); }
    const at = d => { const t = d / h; return { y: y + d * tan(dih), le: le(t), c: lerp(root, tip, t) }; };
    for (const [sx, c] of [[1, 0xff3b30], [-1, 0x2fd16a]]) { const t = at(h * 0.985); mesh(g, new THREE.SphereGeometry(clamp(span * 0.004, 0.03, 0.14), 10, 8), new THREE.MeshBasicMaterial({ color: c }), sx * h * 0.985, t.y, t.le - t.c * 0.2); }
    return { at, root, tip, h, le, m, uv: plain ? null : (x, z) => [x / sp + 0.5, (z - z0) / (z1 - z0)] };
  }
  const inner = {};   // what "Take this apart" needs to know about the wing and the tail: see fleet-deep.js
  const winglets = (w, hgt, cant = 72) => { const t = w.at(w.h * 0.985); for (const sx of [-1, 1]) mesh(g, wingHalfGeo([[w.h * 0.97, t.y, t.le - t.c * 0.05, t.c * 0.95, 20, af0], [w.h + hgt * 0.12, t.y + hgt * 0.3, t.le - t.c * 0.3, t.c * 0.75, cant * 0.8, af0], [w.h + hgt * 0.3, t.y + hgt, t.le - t.c * 0.85, t.c * 0.4, cant, af0]], sx, true), M.tail); };
  const tailplane = (sp, root, tip, sw, z, y) => (inner.Tailplane ||= { kind: 'tailplane', s0: 0.02 * sp, s1: sp / 2, at: d => { const k = d / (sp / 2); return { y, le: z - sw * k, c: lerp(root, tip, k) }; }, t: 0.09, m: 0, skin: M.body }) && as('Tailplane', tailSkin(horizTailGeo(sp, root, tip, sw, z, y, af0), sp, root, tip, sw, z));
  const tailSkin = (geo, sp, root, tip, sw, z) => { if (probe) return mesh(g, geo, M.body); const z1 = z + 0.02, z0 = z - Math.max(root, sw + tip) - 0.02; return mesh(g, planar(geo, x => x / sp + 0.5, (x, y, Z) => (Z - z0) / (z1 - z0)), phys(0xffffff, { map: tailplaneMap(id, base, sp, z0, z1, t => [z - sw * t, lerp(root, tip, t)], big) })); };
  const fin = (rows, x = 0, m = M.tail) => { if (rows.length > 3 && !x) inner['Tail fin'] ||= { kind: 'fin', s0: rows[0][0] + 0.02, s1: rows.at(-1)[0], at: d => { let i = 0; while (i < rows.length - 2 && d > rows[i + 1][0]) i++; const A = rows[i], B = rows[i + 1], k = (d - A[0]) / (B[0] - A[0]), le = lerp(A[1], B[1], k); return { y: 0, le, c: Math.max(0.5, le - lerp(A[2], B[2], k)) }; }, t: 0.09, m: 0, skin: m }; const geo = vertFinGeo(rows, af0); if (rows.length > 3 && !x && !probe) { const F = finMap(id, tailC || base, rows, big && !['c130', 'an124'].includes(id)); planar(geo, F.fu, F.fv); m = phys(0xffffff, { map: F.map }); } const o = as('Tail fin', mesh(g, geo, m, x)); return o; };

  // -------------------------------------------------------------- engines ---
  const pr = PROP[id] || (a.group === 'home' ? 0.86 : 0.96);
  function prop(x, y, z, r = pr, n = s.blades || 2, dir = 1, cone = 0.13) {
    const p = as('Propeller', new THREE.Group()); p.position.set(x, y, z); g.add(p); const geo = buildPropBladeGeo(r, r * (n > 4 ? 0.2 : 0.17) + 0.03, 30, 14), wood = ['flyer', 'aircamper', 'spirit'].includes(id), tg = wood ? null : bladeTip(geo, r * 0.87);
    for (let i = 0; i < n; i++) { const b = mesh(p, geo, wood ? M.tan : M.blk); b.rotation.z = i / n * 2 * PI; if (!wood) mesh(b, tg, M.yelTip ||= mat(YEL, { r: 0.5 })); }
    const c = mesh(p, ogiveSpinnerGeo(r * cone + 0.05, (r * cone + 0.05) * 2), s.blades > 3 || a.group !== 'home' ? M.alu : M.stripe); if (dir < 0) c.rotation.y = PI; spin.push([p, 'z', dir * 1.1]); return p;
  }
  function fanPod(x, y, z, r, len) {          // turbofan: open front with a real fan, dark inside, hot nozzle
    const p = new THREE.Group(); p.position.set(x, y, z); g.add(p); const P2 = (a2, b) => new THREE.Vector2(a2 * r, b * len);
    const cowl = new THREE.LatheGeometry([P2(0.8, 0.44), P2(0.86, 0.495), P2(0.93, 0.5), P2(0.99, 0.44), P2(1.04, 0.2), P2(1.0, -0.1), P2(0.86, -0.36), P2(0.82, -0.36), P2(0.84, 0), P2(0.8, 0.44)], 40); cowl.rotateX(PI / 2);
    if (id === 'b738' || id === 'b789' || id === 'b748') { const A = cowl.attributes.position; for (let i = 0; i < A.count; i++) { const X = A.getX(i), Y = A.getY(i), Z = A.getZ(i); if (id === 'b738') { if (Y < 0) A.setY(i, Y * 0.86); } else if (Z < -0.3 * len) { const k = Math.atan2(Y, X) / (2 * PI) * 10; A.setZ(i, Z - len * 0.09 * (1 - Math.abs((k - Math.floor(k)) * 2 - 1))); } } cowl.computeVertexNormals(); }   // the 737's flat bottom, the 787's and 747-8's teeth
    mesh(p, cowl, M.body);
    const lip = new THREE.TorusGeometry(r * 0.885, r * 0.055, 10, 40); if (id === 'b738') { const A = lip.attributes.position; for (let i = 0; i < A.count; i++) if (A.getY(i) < 0) A.setY(i, A.getY(i) * 0.86); } mesh(p, lip, M.alu, 0, 0, len * 0.485);
    const f = new THREE.Group(); f.position.z = len * 0.3; p.add(f); const bl = new THREE.BoxGeometry(r * 0.13, r * 0.58, r * 0.02); bl.translate(0, r * 0.5, 0); bl.rotateY(0.6); for (let i = 0; i < 20; i++) mesh(f, bl, M.steel).rotation.z = i / 20 * 2 * PI; mesh(f, ogiveSpinnerGeo(r * 0.26, r * 0.55), M.dark); spin.push([f, 'z', 0.9]);
    mesh(p, new THREE.CircleGeometry(r * 0.82, 30), M.dark, 0, 0, len * 0.22); const core = new THREE.CylinderGeometry(r * 0.6, r * 0.42, len * 0.42, 28); core.rotateX(-PI / 2); mesh(p, core, M.hot, 0, 0, -len * 0.42); const plug = new THREE.ConeGeometry(r * 0.28, len * 0.24, 22); plug.rotateX(-PI / 2); mesh(p, plug, M.steel, 0, 0, -len * 0.7); return p;
  }
  const nacelle = (x, y, z, len, r) => { const rows = [[len * 0.5, 0, r * 0.55, r * 0.5, r * 0.62], [len * 0.42, 0, r * 0.82, r * 0.8, r * 0.95], [len * 0.2, 0, r, r, r * 1.1], [-len * 0.1, 0, r, r, r * 1.05], [-len * 0.35, r * 0.15, r * 0.7, r * 0.7, r * 0.75], [-len * 0.5, r * 0.3, r * 0.15, r * 0.15, r * 0.15]].map(q => [...q, 2.2, 2.4]); const o = mesh(g, loftRings(densifyStations(rows, 4).map(q => fuseRing(q, 26))), M.body, x, y, z); mesh(g, new THREE.SphereGeometry(r * 0.42, 16, 10), M.dark, x, y - r * 0.62, z + len * 0.435).scale.set(1.1, 0.5, 0.5); const ex = new THREE.CylinderGeometry(r * 0.17, r * 0.17, r * 0.9, 12); ex.rotateX(PI / 2.4); mesh(g, ex, M.hot, x + Math.sign(x || 1) * r * 0.9, y + r * 0.1, z + len * 0.12); return o; };

  // -------------------------------------------------------------- wheels ---
  const feet = [];
  function wheel(x, y, z, r, w = r * 0.42) { const t = new THREE.TorusGeometry(r * 0.72, r * 0.28, 12, 28); t.scale(1, 1, w / (r * 0.56)); t.rotateY(PI / 2); mesh(g, t, M.rub, x, y, z); const h = new THREE.CylinderGeometry(r * 0.52, r * 0.52, w * 0.7, 20); h.rotateZ(PI / 2); mesh(g, h, M.alu, x, y, z); feet.push([y - r, z]); }
  const leg = (from, to, r) => rod(g, V(...from), V(...to), r, M.alu);

  if (heli) helicopter(); else if (id === 'flyer') flyer(); else plane();

  function plane() {
    const jet = big || id === 'sf50', sr = id === 'sr71', f16 = id === 'f16', glider = s.eng === 'none' || id === 'si2', H = id === 'a380' ? 8.4 : id === 'b748' ? 7.6 : W, high = s.wing === 'high' || s.wing === 'parasol';
    // ---- body: rows [z, middle height, half width, up, down, corner top, corner bottom]
    let rows, paint;
    if (big) {
      const k = [[0, -0.12, 0.02], [0.07, -0.115, 0.15], [0.25, -0.1, 0.27], [0.55, -0.06, 0.385], [1.0, -0.02, 0.47], [1.6, 0, 0.5]], tl = id === 'c130' || id === 'an124' ? 2.6 : 3.3, up = id === 'c130' || id === 'an124' ? 0.42 : 0.3;
      const nose = id === 'concorde' ? 2.6 : id === 'cj4' ? 1.5 : 1;
      rows = k.map(([d, y, r]) => [L2 - d * W * nose, y * H, r * W, r * H * (d < 0.5 ? 0.9 : 1), r * H]); rows.push([0, 0, 0.5 * W, 0.5 * H, 0.5 * H], [-L2 + tl * W, 0, 0.5 * W, 0.5 * H, 0.5 * H], [-L2 + tl * 0.62 * W, up * 0.25 * H, 0.42 * W, 0.41 * H, 0.42 * H], [-L2 + tl * 0.3 * W, up * 0.65 * H, 0.26 * W, 0.24 * H, 0.27 * H], [-L2 + tl * 0.08 * W, up * 0.95 * H, 0.11 * W, 0.1 * H, 0.11 * H], [-L2, up * H, 0.045 * W, 0.045 * H, 0.045 * H]);
      if (id === 'b748') { for (const [i, k] of [[2, 1.1], [3, 1.3], [4, 1.36], [5, 1.34]]) rows[i][3] *= k; rows.splice(6, 0, [L2 - 0.2 * L, 0, 0.5 * W, 0.66 * H, 0.5 * H], [L2 - 0.31 * L, 0, 0.5 * W, 0.6 * H, 0.5 * H], [L2 - 0.37 * L, 0, 0.5 * W, 0.5 * H, 0.5 * H]); }
      paint = ({ glass, band, line, door, post }) => {
        const y = id === 'a380' ? 0.02 * H : 0.13 * H, zA = L2 - 1.75 * W * nose, zB = -L2 + tl * 0.8 * W, st = clamp(W * 0.14, 0.5, 0.55);
        if (tailC) { band([[-L2, H], [-L2, -H], [-L2 + tl * 0.42 * W, -H], [-L2 + tl * 0.95 * W, H]], tailC); band([[-L2 + tl * 0.45 * W, -H], [-L2 + tl * 0.98 * W, H], [-L2 + tl * 1.02 * W, H], [-L2 + tl * 0.49 * W, -H]], '#17191e'); }
        band([[L2, -0.33 * H], [-L2, -0.33 * H], [-L2, -H], [L2, -H]], id === 'c130' ? '#7b828a' : 'rgba(150,158,168,.55)');
        if (id !== 'c130' && id !== 'an124') for (const yy of id === 'a380' ? [y, 0.3 * H] : [y]) for (let z = zA; z > zB; z -= st) glass([z, yy, 0.25, 0.36], 0.11);
        else for (const z of [L2 * 0.62, L2 * 0.2, -L2 * 0.1, -L2 * 0.3]) glass([z, y, 0.32, 0.32], 0.15);
        if (id === 'b748') for (let z = zA + 1.5; z > L2 - 0.31 * L; z -= st) glass([z, 0.42 * H, 0.25, 0.34], 0.11);
        for (const z of [zA + 0.45, (zA + zB) / 2, zB - 0.4]) door(z, y - 0.18, Math.min(1.07, W * 0.3), Math.min(1.95, H * 0.55));
        const n = W * nose; if (id === 'a359') band([[L2 - 0.15 * n, 0.1 * H], [L2 - 0.15 * n, 0.27 * H], [L2 - 0.9 * n, 0.3 * H], [L2 - 1.06 * n, 0.24 * H], [L2 - 1.06 * n, 0.12 * H], [L2 - 0.95 * n, 0.085 * H]], '#14161a');   // the A350's dark mask
        glass([[L2 - 0.19 * n, 0.12 * H], [L2 - 0.19 * n, 0.25 * H], [L2 - 0.92 * n, 0.27 * H], [L2 - 0.95 * n, 0.12 * H]]); post([[L2 - 0.5 * n, 0.1 * H], [L2 - 0.56 * n, 0.3 * H]], 0.09); post([[L2 - 0.74 * n, 0.1 * H], [L2 - 0.76 * n, 0.3 * H]], 0.09); line([[L2 - 0.18 * n, H], [L2 - 0.18 * n, -H]], 3);
      };
    } else if (sr) {
      rows = [[L2, 0, 0.03, 0.03, 0.03], [L2 - 2, 0, 0.45, 0.22, 0.2], [L2 - 5, 0, 1.0, 0.55, 0.42], [L2 - 7.5, 0.05, 1.35, 0.85, 0.5], [L2 - 11, 0, 1.6, 0.75, 0.6], [0, 0, 1.75, 0.72, 0.65], [-L2 * 0.6, 0, 1.2, 0.6, 0.55], [-L2 + 0.4, 0.05, 0.12, 0.14, 0.12]].map(r => [...r, 1.75, 1.75]);
      paint = ({ glass, line }) => { glass([[L2 - 5.1, 0.42], [L2 - 5.9, 0.86], [L2 - 7.4, 0.9], [L2 - 7.5, 0.5]]); line([[L2 - 5.8, 0.42], [L2 - 6.3, 0.95]], 6, base); };
    } else if (f16) {
      rows = [[L2, 0.05, 0.02, 0.02, 0.02], [L2 - 0.9, 0.05, 0.26, 0.24, 0.24], [L2 - 2.4, 0.08, 0.46, 0.42, 0.42], [L2 - 4.2, 0.1, 0.58, 0.55, 0.75], [L2 - 6.5, 0.1, 0.78, 0.72, 0.95], [0, 0.1, 0.85, 0.7, 0.85], [-L2 * 0.6, 0.1, 0.7, 0.62, 0.65], [-L2 + 0.9, 0.1, 0.56, 0.54, 0.54]];
      paint = ({ band, line }) => { band([[L2, 1], [L2 - 1.3, 1], [L2 - 1.3, -1], [L2, -1]], '#6b727b'); line([[-L2 * 0.5, -1], [-L2 * 0.5, 1]], 3); };
    } else if (glider) {
      const si = id === 'si2', wd = W / 2; rows = si ? [[L2, -0.1, 0.05, 0.05, 0.05], [L2 - 1.4, 0, 0.55, 0.8, 0.8], [L2 - 3.5, 0.1, 0.62, 1.15, 1.05], [L2 - 7, 0.25, 0.5, 0.85, 0.8], [0, 0.4, 0.3, 0.45, 0.4], [-L2, 0.6, 0.12, 0.2, 0.18]] : [[L2, -0.05, 0.02, 0.02, 0.02], [L2 - 0.35, -0.03, wd * 0.6, 0.18, 0.22], [L2 - 1.2, 0, wd, 0.32, 0.4], [L2 - 2.4, 0.04, wd, 0.42, 0.42], [L2 - 3.3, 0.1, wd * 0.72, 0.33, 0.32], [L2 - 4.4, 0.13, wd * 0.36, 0.15, 0.15], [-L2, 0.18, 0.07, 0.09, 0.09]];
      paint = ({ glass, band }) => { if (si) glass([[L2 - 0.5, 0.06], [L2 - 0.5, 0.8], [L2 - 1.7, 1.2], [L2 - 3.2, 1.2], [L2 - 3.3, 0.35], [L2 - 1.3, 0.28]]); else band([[-L2, 1], [-L2 + 0.9, 1], [-L2 + 0.9, -1], [-L2, -1]], tailC || stripe); };
    } else if (s.body === 'cabin') {
      const long = L > 9 && id !== 'spirit', nose = s.eng === 'nose', cl = long ? 0.2 : 0.18, roof = high ? 0.92 : 0.74, u = W, r0 = id === 'an2' ? 0.4 : 0.27, cabEnd = long ? -0.12 : id === 'spirit' ? -0.02 : 0.06, zf = f => L2 - f * L;
      rows = nose ? [[L2, 0, r0 * u, r0 * u, r0 * u, 2, 2], [zf(0.02), 0, 0.38 * u, 0.32 * u, 0.36 * u, 2.4, 2.6], [zf(0.09), 0, 0.46 * u, 0.4 * u, 0.46 * u, 2.6, 2.8], [zf(cl), 0, 0.49 * u, 0.44 * u, 0.52 * u, 2.6, 3], [zf(cl + 0.045), 0, 0.5 * u, 0.56 * u, 0.53 * u, 2.6, 3], [zf(cl + (high ? 0.1 : 0.15)), 0, 0.5 * u, roof * 0.98 * u, 0.53 * u, 2.7, 3], [zf(cl + 0.2), 0, 0.5 * u, roof * u, 0.53 * u, 2.7, 3]]
        : [[L2, -0.12 * u, 0.03 * u, 0.03 * u, 0.03 * u], [zf(0.02), -0.1 * u, 0.2 * u, 0.17 * u, 0.18 * u], [zf(0.08), -0.05 * u, 0.36 * u, 0.32 * u, 0.34 * u], [zf(0.15), 0, 0.46 * u, 0.45 * u, 0.46 * u], [zf(0.21), 0, 0.49 * u, roof * 0.9 * u, 0.5 * u, 2.4, 2.4], [zf(0.27), 0, 0.5 * u, roof * u, 0.52 * u, 2.5, 2.6]];
      rows.push([L * cabEnd, 0, 0.49 * u, roof * u, 0.52 * u, 2.6, 2.8], [L * (cabEnd - 0.13), 0.06 * u, 0.36 * u, (roof - 0.25) * u, 0.42 * u, 2.3, 2.4], [lerp(L * (cabEnd - 0.13), -L2, 0.55), 0.16 * u, 0.2 * u, 0.3 * u, 0.27 * u], [-L2 + 0.03 * L, 0.24 * u, 0.06 * u, 0.16 * u, 0.12 * u], [-L2, 0.25 * u, 0.025 * u, 0.1 * u, 0.08 * u]);
      if (id === 'da40' || id === 'da42') rows = rows.map(r => (r[0] < L * (cabEnd - 0.05) ? [r[0], r[1] + 0.05, r[2] * 0.7, r[3] * 0.75, r[4] * 0.7, 2, 2] : r));
      paint = ({ glass, band, line, door, q, X, Y }) => {
        const yS = 0.13 * u, yT = (roof - 0.12) * u, wz = nose ? cl + 0.02 : 0.165, e = L * cabEnd;
        if (id !== 'spirit') { band([[L2, -0.02 * u], [L * 0.1, -0.02 * u], [-L2, 0.3 * u], [-L2, 0.18 * u], [L * 0.1, -0.16 * u], [L2, -0.12 * u]], id === 'j3' ? '#16181c' : '#f1ab15'); if (id !== 'j3') band([[L2, -0.12 * u], [L * 0.1, -0.16 * u], [-L2, 0.18 * u], [-L2, 0.1 * u], [L * 0.1, -0.25 * u], [L2, -0.2 * u]], stripe); }
        if (id === 'spirit') { door(L * 0.1, 0.1, 0.7, 1.1); glass([L * 0.1, 0.42, 0.45, 0.4], 0.04); for (let i = 0; i < 26; i++) { q.fillStyle = 'rgba(80,86,94,.28)'; q.beginPath(); q.arc(X(L2 - 0.1 - (i % 13) * 0.11), Y(0.25 - (i > 12) * 0.3), 6, 0, 7); q.fill(); } return; }
        if (long) { glass([[L2 - (wz + 0.012) * L, yS + 0.12 * u], [L2 - (wz + 0.016) * L, 2 * u], [L2 - (wz + 0.05) * L, 2 * u], [L2 - (wz + 0.062) * L, yT], [L2 - (wz + 0.105) * L, yT], [L2 - (wz + 0.11) * L, yS + 0.12 * u]]); const n = Math.round((L2 - (wz + 0.15) * L - e) / 0.95); for (let i = 0; i < n; i++) glass([L2 - (wz + 0.15) * L - i * 0.95, yS + 0.32 * u, 0.42, 0.42], id === 'pc12' || id === 'kingair' ? 0.2 : 0.09); door(e - 0.2, 0.05, 0.9, 1.3); }
        else { glass([[L2 - wz * L, yS], [L2 - (wz + 0.006) * L, 2 * u], [L2 - (wz + (high ? 0.06 : 0.1)) * L, 2 * u], [L2 - (wz + (high ? 0.068 : 0.115)) * L, yT], [L2 - (wz + (high ? 0.09 : 0.15)) * L, yT], [L2 - (wz + (high ? 0.09 : 0.12)) * L, yS]]); const a0 = L2 - (wz + (high ? 0.105 : 0.145)) * L, mid = (a0 + e) / 2; glass([[a0, yS], [a0 - (high ? 0 : 0.12), yT], [mid + 0.05, yT], [mid + 0.05, yS]]); glass([[mid - 0.05, yS], [mid - 0.05, yT], [e + 0.25, yT], [e - 0.15, yS]]); door((a0 + mid) / 2, 0.12 * u, Math.abs(a0 - mid) + 0.08, 1.05 * u); }
        if (nose) { line([[L2 - 0.012 * L, u], [L2 - 0.012 * L, -u]], 2); line([[L2 - cl * L, u], [L2 - cl * L, -u]], 3); }
      };
    } else {                                    // slim, open, piston fighters
      const f = s.body === 'fighter', push = s.eng === 'pusher', u = W, zf = q2 => L2 - q2 * L, jt = id === 'bd5';
      rows = push ? [[L2, -0.05 * u, 0.03, 0.03, 0.03], [zf(0.06), -0.03 * u, 0.22 * u, 0.17 * u, 0.2 * u], [zf(0.2), 0, 0.42 * u, 0.34 * u, 0.38 * u], [zf(0.36), 0, 0.5 * u, 0.46 * u, 0.48 * u], [zf(0.6), 0, 0.5 * u, 0.6 * u, 0.5 * u], [zf(0.82), 0.05 * u, jt ? 0.22 * u : 0.42 * u, jt ? 0.25 * u : 0.42 * u, 0.36 * u], [-L2 + 0.12, 0.08 * u, 0.17 * u, 0.17 * u, 0.17 * u]]
        : [[L2, 0, 0.25 * u, 0.25 * u, 0.25 * u], [zf(0.02), 0, 0.36 * u, 0.31 * u, 0.36 * u, 2.3, 2.5], [zf(0.1), 0, 0.45 * u, 0.4 * u, 0.48 * u, 2.4, 2.6], [zf(0.24), 0, 0.5 * u, 0.46 * u, 0.56 * u, 2.3, 2.6], [zf(0.42), 0, 0.5 * u, 0.48 * u, 0.58 * u, 2.2, 2.5], [zf(0.58), 0.02 * u, 0.42 * u, (f ? 0.66 : 0.5) * u, 0.5 * u], [zf(0.78), 0.1 * u, 0.24 * u, 0.34 * u, 0.3 * u], [-L2 + 0.02 * L, 0.18 * u, 0.06 * u, 0.15 * u, 0.12 * u], [-L2, 0.18 * u, 0.02 * u, 0.09 * u, 0.07 * u]];
      paint = ({ band, line, q, X, Y, sx }) => {
        if (id === 'spitfire') { q.fillStyle = '#8b7a56'; for (const [z, y, w2, h2] of [[2.6, 0.2, 1.7, 0.5], [0.4, 0.3, 1.5, 0.6], [-1.7, 0.2, 1.3, 0.5], [-3.6, 0.2, 0.9, 0.4]]) { q.beginPath(); q.ellipse(X(z), Y(y), w2 / 2 * sx, h2 / 2 * sx * 1.2, 0.5, 0, 7); q.fill(); } band([[L2, -0.24], [-L2, -0.05], [-L2, -1], [L2, -1]], '#aeb8bd'); }
        else if (f) { band([[L2, 0.6], [L2 - 0.75, 0.6], [L2 - 0.75, -1], [L2, -1]], '#f1ab15'); band([[L2 - 0.75, 0.6], [0.6, 0.6], [0.6, 0.3], [L2 - 0.75, 0.22]], '#4b5243'); }
        else { band([[L2, 0.05 * u], [-L2, 0.25 * u], [-L2, 0.14 * u], [L2, -0.12 * u]], stripe === '#17191e' && base !== '#f1ab15' ? '#f1ab15' : stripe); band([[L2, -0.16 * u], [-L2, 0.12 * u], [-L2, 0.08 * u], [L2, -0.23 * u]], stripe); }
        if (!push) line([[zf(0.2), 1], [zf(0.2), -1]], 3); if (f) for (let i = 0; i < 6; i++) { q.fillStyle = '#2a2622'; q.fillRect(X(zf(0.1 + i * 0.018)), Y(0.17), 0.1 * sx, 6); }
      };
    }
    const { topAt, lowAt, halfAt, insideAt, wall } = section(rows);
    const tandem = ['j3', 'rv8', 'varieze', 'longez', 'aircamper'].includes(id) || (glider && a.seats > 1), beside = !tandem && a.seats > 1; let cut = null, bub = null, C = null;
    if (small && s.body === 'cabin') {                                                   // doors in the sides, or a front canopy that tips forward
      const nose = s.eng === 'nose', cl = 0.18, roof = high ? 0.92 : 0.74, u = W, wz = nose ? cl + 0.02 : 0.165, yS = 0.13 * u, e = L * 0.06, zw = L2 - wz * L, a0 = L2 - (wz + (high ? 0.105 : 0.145)) * L, mid = (a0 + e) / 2, yb = -0.34 * u, tip = ['da40', 'da42', 'rv12', 'zodiac'].includes(id);
      const yT = (roof - 0.12) * u, parts = tip ? [{ poly: [[zw + 0.03, yS - 0.03], [zw + 0.03, 2 * u], [a0 + 0.02, 2 * u], [a0 + 0.02, yS - 0.03]], side: 0, at: [0, yS, zw], axis: 'x', turn: 0.85 }]
        : [1, -1].map(sx => { const only = ['pa28', 'bonanza'].includes(id) && sx > 0, F = a0 + (high ? 0.06 : 0.04); return { poly: [[F, yb], [F, yS], [F - (high ? 0 : 0.12), yT + 0.04 * u], [mid - 0.01, yT + 0.04 * u], [mid - 0.01, yb]], side: sx, at: [sx * halfAt(F), 0, F], axis: 'y', turn: only ? 0 : -sx * (id === 'ch701' || id === 'kitfox' ? 1.35 : 1.15) }; });
      cut = { parts }; const floor = lowAt(zw - 0.7) + 0.1;
      C = { rows: tandem ? 2 : clamp(Math.ceil(a.seats / 2), 1, 2), zp: zw - 0.1, top: topAt(zw) - 0.13 * u, floor, cowl: zw + 0.03, post: ['pa28', 'bonanza'].includes(id) ? [zw - 0.01, zw - 0.1 * L] : null, eye: Math.min(roof * u - (high ? 0.13 : 0.17), topAt(zw) + 0.17), end: L * 0.05 - 0.35, pitch: 0.86, stick: ['da40', 'da42', 'ch701', 'zodiac', 'rv12', 'kitfox', 'j3'].includes(id) };
    } else if (hollow && s.body === 'cabin') {                                           // bigger single-deck aircraft: two pilots, seats behind, a door at the back
      const lone = id === 'spirit', nose = s.eng === 'nose', u = W, wz = nose ? 0.22 : 0.165, roof = high ? 0.92 : 0.74, e = lone ? L * 0.1 : L * -0.12, zw = L2 - wz * L, dz = lone ? [L * 0.1 + 0.35, L * 0.1 - 0.35] : [e + 0.25, e - 0.65], dy = lone ? [-0.45, 0.65] : [-0.6, 0.7];
      cut = { parts: [1, -1].map(sx => ({ poly: [[dz[0], dy[0]], [dz[0], dy[1]], [dz[1], dy[1]], [dz[1], dy[0]]], side: sx, at: [sx * halfAt(dz[0]), 0, dz[0]], axis: 'y', turn: sx > 0 ? -1.7 : 0 })) };
      C = lone ? { rows: 1, zp: L * 0.1 + 0.42, top: 0.42, floor: -0.42, eye: 0.44, end: L * 0.1 - 0.7, pitch: 0.8, stick: true, low: true, solid: true }
        : { rows: 1, zp: zw - 0.1, top: topAt(zw) - 0.13 * u, floor: lowAt(zw - 1) + 0.1, cowl: nose ? zw + 0.03 : 0, post: id === 'sf50' ? null : [zw - 0.008 * L, zw - 0.05 * L], eye: Math.min(roof * u - 0.2, topAt(zw) + (nose ? 0.17 : 0.3)), end: e - 0.75, pitch: 0.86, stick: id === 'sf50', pax: [zw - 1.9, e + 0.45] };
    } else if (hollow && big) {                                                          // airliners and freighters: flight deck, cabin, front door
      const nose = id === 'concorde' ? 2.6 : id === 'cj4' ? 1.5 : 1, n = W * nose, cargo = id === 'c130' || id === 'an124', tl = cargo ? 2.6 : 3.3, y = id === 'a380' ? 0.02 * H : 0.13 * H, zA = L2 - 1.75 * n, zB = -L2 + tl * 0.8 * W, zd = zA + 0.45, dw = Math.min(1.07, W * 0.3) / 2, dh = Math.min(1.95, H * 0.55) / 2, yc = y - 0.18;
      cut = { parts: [1, -1].map(sx => ({ poly: [[zd + dw, yc - dh], [zd + dw, yc + dh], [zd - dw, yc + dh], [zd - dw, yc - dh]], side: sx, at: [sx * halfAt(zd), 0, zd + dw], axis: 'y', turn: sx > 0 ? -2.1 : 0 })) };
      const eye = 0.12 * H + Math.min(0.34, 0.085 * H), ze = L2 - 0.33 * n - 0.72; C = { airliner: true, eye, ze, zp: ze + 0.74, top: Math.min(0.12 * H + 0.03, eye - 0.17), floor: Math.max(eye - 1.15, lowAt(ze) + 0.08), end: Math.min(ze - 1.0, zd + dw + 0.15), y, zA, zB, zd, cargo };
    } else if (hollow && s.body === 'fighter') {                                         // one seat under a bubble
      const zc = f16 ? L2 - 4.1 : L2 - L * 0.5, l2 = f16 ? 1.75 : L * 0.12, y = f16 ? 0.4 : 0.26 * W, hh = f16 ? 0.66 : W * 0.68, ww = f16 ? 0.45 : W * 0.4;
      const dome = z => y + hh * Math.sqrt(Math.max(0, 1 - ((z - zc) / l2) ** 2)); let zA = zc + l2 * 0.96, zB = zc - l2 * 0.96; while (dome(zA) < topAt(zA) + 0.015 && zA > zc) zA -= 0.02; while (dome(zB) < topAt(zB) + 0.015 && zB < zc) zB += 0.02;
      cut = { open: [[[[zA, y], [zA, 3], [zB, 3], [zB, y]]]] }; bub = { zc, y, ww, hh, l2, zA, zB }; const eye = y + hh * 0.7;
      C = { rows: 1, zp: Math.min(zA - 0.04, zc + l2 * (f16 ? 0.5 : 0.8)), top: y + 0.04, floor: Math.max(lowAt(zc) + 0.08, eye - 1.05), eye, end: zB + 0.05, pitch: 0.8, stick: !f16, sidestick: f16, reclined: f16, low: true };
    } else if (hollow && (sr || id === 'si2')) {                                         // a small pressure cockpit under fixed windows
      const z0 = L2 - (sr ? 6.75 : 2.5); cut = {}; C = { rows: 1, zp: z0 + (sr ? 0.82 : 0.78), top: sr ? 0.33 : 0.4, floor: Math.max(lowAt(z0) + 0.07, sr ? -0.5 : -0.4), eye: sr ? 0.66 : 0.72, alone: true, end: z0 - (sr ? 0.72 : 0.7), pitch: 0.8, stick: true, low: true, cowl: 0 };
    } else if (small && s.body === 'slim') {                                             // bubble canopy over a real cockpit
      const push = s.eng === 'pusher', two = a.seats > 1, zc = glider ? L2 - 1.65 : L2 - L * (push ? 0.42 : 0.41), l2 = glider ? (two ? 1.25 : 0.95) : Math.max(0.78, L * (push ? (two ? 0.27 : 0.18) : two ? 0.17 : 0.13)), y = glider ? 0.13 : 0.25 * W, hh = glider ? 0.46 : W * (push ? 0.6 : 0.74), ww = halfAt(zc) * 0.95;
      const dome = z => y + hh * Math.sqrt(Math.max(0, 1 - ((z - zc) / l2) ** 2)); let zA = zc + l2 * 0.96, zB = zc - l2 * 0.96; while (dome(zA) < topAt(zA) + 0.015 && zA > zc) zA -= 0.02; while (dome(zB) < topAt(zB) + 0.015 && zB < zc) zB += 0.02;
      cut = { open: [[[[zA, y], [zA, 3], [zB, 3], [zB, y]]]] }; bub = { zc, y, ww, hh, l2, zA, zB };
      C = { rows: tandem ? 2 : 1, zp: Math.min(zA - 0.04, zc + l2 * 0.72), top: y + 0.03, floor: lowAt(zc) + 0.07, eye: y + hh * 0.72, end: zB + 0.05, pitch: (tandem ? Math.min(0.92, (zA - zB) * 0.42) : 0.8), stick: true, reclined: push || glider, low: true };
    } else if (small) {                                                                  // open cockpits
      const zs = Array.from({ length: a.seats }, (_, i) => L2 - L * (0.42 + i * 0.13)), y = 0.24 * W; cut = { open: zs.map(z => [[[z + 0.3, y + 0.06], [z + 0.22, 3], [z - 0.3, 3], [z - 0.34, y + 0.06]]]) };
      C = { rows: a.seats, zp: zs[0] + 0.3, top: topAt(zs[0]) - 0.05, floor: lowAt(zs[0]) + 0.07, back: 0.52, eye: topAt(zs[0]) + 0.22, end: zs.at(-1) - 0.36, pitch: a.seats > 1 ? zs[0] - zs[1] : 0.8, stick: true, low: true };
    }
    if (cut && C) cut.dark = C.zp - 0.02;
    bodySkin(rows, paint, hollow ? cut : null);
    if (!probe && !f16 && !sr && id !== 'spirit' && id !== 'si2') {                     // our lettering: a name on the big ones, a made-up registration on all
      const D = section(densifyStations(rows.map(r => [...r, 2, 2].slice(0, 7)), 5)), reg = `HX-${id.toUpperCase().replace(/NEO$/, '')}`, war = s.body === 'fighter' || id === 'c130', col = war ? '#3a3f45' : dark(base) ? '#e8eaee' : '#17191e';
      if (big) { const low2 = id === 'a380' || id === 'b748', zc = L2 - (L > 30 ? 0.235 : 0.27) * L; if (id !== 'c130') letters(g, D, 'HANGAR-X', { z: zc, y: low2 ? -0.13 * H : 0.335 * H, h: (low2 ? 0.17 : 0.155) * H, max: 0.26 * L, lift: 0.014, rough }); letters(g, D, reg, { z: Math.min(-L * 0.17, -L2 + 4.3 * W), y: -0.09 * H, h: 0.085 * H, col, lift: 0.014, rough }); }
      else { const z = glider ? L2 - 4.3 : -L2 + 0.25 * L, hb = D.at(z, 3) + D.at(z, 4), h = Math.min(0.42 * hb, 0.34); letters(g, D, reg, { z, y: D.at(z, 1) + (D.at(z, 3) - D.at(z, 4)) / 2 - (glider ? 0 : 0.04 * hb), h, col, max: 0.2 * L, edge: war ? '' : base, rough }); }
    }
    part('Body');
    // canopies
    const canopy = (z, y, w2, h2, l2) => { const o = new THREE.SphereGeometry(1, 28, 16, 0, 2 * PI, 0, PI / 2); mesh(g, o, M.glass, 0, y, z).scale.set(w2, h2, l2); mesh(g, new THREE.BoxGeometry(w2 * 1.1, h2 * 0.5, l2 * 0.5), M.seat, 0, y + h2 * 0.1, z - l2 * 0.25); const fr = new THREE.TorusGeometry(1, 0.03, 6, 26, PI); mesh(g, fr, M.body, 0, y, z + l2 * 0.35).scale.set(w2 * 0.945, h2 * 0.945, 1); };
    if (bub && hollow) {
      const { zc, y, ww, hh, l2 } = bub, o = new THREE.Group(), front = ['rv7', 'rv8', 'spitfire', 'p51'].includes(id) ? l2 * 0.45 : 2 * l2, geo = new THREE.SphereGeometry(1, 40, 20, 0, 2 * PI, 0, PI / 2);
      const dome = (par, from, to) => { const ge = geo.clone(), P = ge.attributes.position, src = geo.index.array, ix = []; for (let i = 0; i < src.length; i += 3) { const z = (P.getZ(src[i]) + P.getZ(src[i + 1]) + P.getZ(src[i + 2])) / 3 * l2; if (z >= from && z < to) ix.push(src[i], src[i + 1], src[i + 2]); } ge.setIndex(ix); mesh(par, ge, M.glass, 0, y, zc).scale.set(ww, hh, l2); par.children.at(-1).renderOrder = 3; };
      const bow = (par, dz) => { const k = Math.sqrt(1 - (dz / l2) ** 2); mesh(par, new THREE.TorusGeometry(1, 0.022, 8, 34, PI), M.leg, 0, y, zc + dz).scale.set(ww * k, hh * k, 0.7); };
      g.add(o); dome(o, -9, front); if (front < l2) { dome(g, front, 9); bow(g, front); } bow(o, front < l2 ? front - 0.03 : l2 * 0.42);
      const rail = new THREE.TorusGeometry(1, 0.016, 8, 60); rail.rotateX(PI / 2); mesh(front < l2 ? g : o, rail, M.leg, 0, y + 0.004, zc).scale.set(ww, 0.9, l2);
      if (front < l2) doors.push(k => { o.position.z = -k * l2 * 0.95; o.position.y = k * 0.03; }); else if (f16) { const h = new THREE.Group(); h.position.set(0, y, zc - l2); g.add(h); o.position.set(0, -y, l2 - zc); h.add(o); doors.push(k => { h.rotation.x = -k * 0.55; }); } else if (glider || s.eng === 'pusher') { const h = new THREE.Group(); h.position.set(-ww, y, 0); g.add(h); o.position.set(ww, -y, 0); h.add(o); doors.push(k => { h.rotation.z = k * 1.2; }); } else { const h = new THREE.Group(); h.position.set(0, y, zc + l2 * 0.98); g.add(h); o.position.set(0, -y, -zc - l2 * 0.98); h.add(o); doors.push(k => { h.rotation.x = k * 0.8; }); }
    } else if (s.body === 'slim' && !sr && id !== 'si2') { if (glider) canopy(L2 - 1.65, 0.27, W * 0.4, 0.34, a.seats > 1 ? 1.25 : 0.95); else if (s.eng === 'pusher') canopy(L2 - L * 0.42, 0.36 * W, W * 0.42, W * 0.46, L * (a.seats > 1 ? 0.2 : 0.16)); else canopy(L2 - L * 0.41, 0.36 * W, W * 0.44, W * 0.62, L * (a.seats > 1 ? 0.17 : 0.13)); }
    if (s.body === 'open') for (let i = 0; i < a.seats; i++) { const z = L2 - L * (0.42 + i * 0.13); const t = topAt(z); mesh(g, new THREE.CylinderGeometry(W * 0.26, W * 0.34, 0.24, 20, 1, true, -0.95, 1.9), M.glass, 0, t + 0.09, z + 0.06, 0.25).renderOrder = 3; mesh(g, pad(W * 0.42, 0.1, 0.12), M.tan, 0, t + 0.02, z - 0.36); }
    if (s.body === 'fighter' && !(bub && hollow)) { if (f16) canopy(L2 - 4.1, 0.42, 0.43, 0.62, 1.75); else canopy(L2 - L * 0.5, 0.4 * W, W * 0.35, W * 0.56, L * 0.11); }
    part(s.body === 'open' ? 'Windshield' : 'Canopy');

    // ---- wing
    const zFor = big ? (s.wing === 'delta' ? -L * 0.02 : L * 0.05) : s.wing === 'canard' ? -L * 0.17 : id === 'sf50' ? -0.02 * L : s.eng === 'nose' && !['an2', 'pc12', 'c208'].includes(id) ? L * 0.17 : L * 0.1;
    const yW = s.wing === 'parasol' ? W * 1.15 : s.wing === 'biplane' ? W * 0.9 : high ? (big ? H * 0.5 : W * (id === 'spirit' ? 0.8 : 0.88)) : s.wing === 'mid' ? (glider ? 0.18 : 0.1) : s.wing === 'canard' ? -0.12 * W : big ? -H * 0.3 : -W * 0.42;
    const dih = id === 'si2' ? 3 : high || s.wing === 'biplane' ? (big ? (id === 'an124' ? -3 : 0) : 1.5) : s.wing === 'mid' ? 2 : s.wing === 'delta' ? 0 : s.wing === 'canard' ? 1 : 5;
    let w;
    if (id === 'concorde' || sr) {                                                      // curved delta
      const r = sr ? 17.5 : 32, st = (sr ? [[0, 4.5, r], [2.2, 1.8, 14], [4.5, -3, 8.4], [7.2, -7.8, 3.2], [8.47, -9.6, 1]] : [[0, 17, 41], [1.6, 13.5, 37], [3.6, 4, 28], [6.5, -5, 19], [10, -12.5, 9.5], [12.8, -19, 1.6]]).map(([x, z, c]) => [x, sr ? 0 : -H * 0.32, z, c, 0, nacaAirfoil(0.03, 0, 0.4, 14)]);
      for (const sx of [-1, 1]) mesh(g, wingHalfGeo(st, sx, true), M.body);
      w = { h: span / 2, at: d => { const i = Math.max(1, st.findIndex(q2 => q2[0] >= d)), A = st[i - 1], B = st[i], k = (d - A[0]) / (B[0] - A[0]); return { y: A[1], le: lerp(A[2], B[2], k), c: lerp(A[3], B[3], k) }; } };
    } else {
      const bi = s.wing === 'biplane', cq = id === 'quickie';
      w = wing({ ar: bi ? area * 0.6 : cq ? area * 0.55 : area, sp: span, y: yW, zq: zFor, dih, sweep: s.sweep || (id === 'an124' ? 25 : 0) });
      inner.wing = { kind: 'wing', s0: Math.max(w.h * 0.03, W * 0.46), s1: w.h, at: w.at, t: big ? 0.11 : 0.13, m: 0.02, skin: w.m, uv: w.uv };
      if (bi) { const lo = wing({ sp: span * 0.78, ar: area * 0.4, y: -W * 0.45, zq: zFor - 0.1, dih: 2.5 }); for (const sx of [-1, 1]) { const d = span * 0.33, A = lo.at(d), B = w.at(d); rod(g, V(sx * d, A.y, A.le - A.c * 0.35), V(sx * d, B.y, B.le - B.c * 0.35), 0.07, M.body); for (const [p, r2] of [[lo, w], [w, lo]]) { const q2 = p.at(0.9), e2 = r2.at(d); rod(g, V(sx * 0.9, q2.y, q2.le - q2.c * 0.3), V(sx * d, e2.y, e2.le - e2.c * 0.3), 0.014, M.steel); } } }
      if (s.wing === 'low' && big) { const b = new THREE.SphereGeometry(1, 28, 18); mesh(g, b, M.body, 0, -H * 0.36, zFor - w.root * 0.2).scale.set(W * 0.5, H * 0.24, w.root * 0.85); }
      if (s.wing === 'parasol') for (const sx of [-1, 1]) for (const dz of [0.3, -0.5]) rod(g, V(sx * W * 0.42, W * 0.35, zFor + dz), V(sx * W * 0.5, yW, zFor + dz * 0.8), 0.018, M.blk);
      if (s.strut && !bi) { const d = span * 0.27, B = w.at(d), up = yW > 0; for (const sx of [-1, 1]) for (const k of id === 'aircamper' || id === 'spirit' || id === 'j3' || id === 'kitfox' ? [0.18, 0.62] : [0.3]) { const o = rod(g, V(sx * W * 0.47, up ? -W * 0.42 : W * 0.42, zFor - 0.15 - (k - 0.3) * 0.5), V(sx * d, B.y, B.le - B.c * k), up ? 0.034 : 0.015, up ? M.body : M.steel); } }
    }
    if (glider && id !== 'si2') for (const sx of [-1, 1]) {                         // airbrakes: a plate in a slot of each wing (js/fly-fleet.js lifts it)
      const d = span * 0.2, q2 = w.at(d), o = new THREE.Group(); o.userData.move = 'plate'; o.position.set(sx * d, q2.y - q2.c * 0.012, q2.le - q2.c * 0.47); o.rotation.z = sx * Math.atan2(w.at(d + 0.5).y - w.at(d - 0.5).y, 1); g.add(o);
      const b = mesh(o, new THREE.BoxGeometry(1.25, 0.075, 0.012), M.body); b.position.y = 0.0; for (const k of [-0.45, 0, 0.45]) mesh(o, new THREE.BoxGeometry(0.03, 0.1, 0.008), M.steel, k, -0.06, 0); }
    wings('wing'); inner.C = C;
    if (hollow && C?.airliner) {
      const { ze, zp, zA, zB, zd, cargo } = C, half = (z, y = 0) => insideAt(z, y) * 0.95; seat = deck(g, { id, half, engines: a.eng.n, prop: s.eng === 'wing', M, eye: C.eye, ze, zp, top: C.top, floor: C.floor, end: C.end });
      for (const z of [C.end, zB - 0.5]) wall(z, lowAt(z) + 0.02, topAt(z) - 0.015);
      const zAt = y => { let z = L2; while (z > 0 && topAt(z) < y) z -= 0.02; return z; }; rod(g, V(0, 0.115 * H, zAt(0.12 * H)), V(0, 0.262 * H, zAt(0.262 * H)), 0.009, M.blk);   // the post in the middle of the windshield
      const wc = id === 'concorde' ? null : w.at(0.05), lift = y0 => (wc ? clamp(wc.y + wc.c * 0.085 - y0, 0, 0.36) : 0.16);
      const decks = id === 'a380' ? [[C.y, zA - 0.6, zB, '3-4-3'], [0.3 * H, zA - 1.5, zB + 4, '2-4-2']] : id === 'b748' ? [[C.y, zA - 0.6, zB, '3-4-3'], [0.42 * H, zA + 1.2, L2 - 0.29 * L, '3-3']] : [[C.y, zd - 1.0, zB, ROWS[id]]];
      for (const [i, [yw, z0, z1, plan]] of decks.entries()) { const f0 = yw - (W < 2 ? 0.72 : 1.08); if (!i) inner.deck = { y: f0 + lift(f0), z0, z1, hold: W > 2.9 && !cargo && id !== 'concorde' }; const e = benches(g, { half, floor: f0 + (i ? 0 : lift(f0)), ceil: !i && decks.length > 1, z0, z1, plan: cargo ? null : plan, cargo, M, roof: i || decks.length < 2 ? topAt((z0 + z1) / 2) : decks[1][0] - 1.1 }); rooms.push([cargo ? 'Cargo hold' : decks.length > 1 ? (i ? 'Upper deck' : 'Main deck') : 'Cabin', e]); }
    } else if (hollow && C) {
      // rows must fit in front of the rear wall; the floor stays inside the belly
      while (C.rows > 1 && C.zp - 0.9 - C.pitch * (C.rows - 1) - (C.reclined ? 0.5 : 0.3) < C.end) { if (C.pitch > 0.62) C.pitch -= 0.03; else C.rows--; }
      for (let z = C.end; z < C.zp + 0.3; z += 0.1) C.floor = Math.max(C.floor, lowAt(z) + 0.055);
      const wc = w.at(0.01); if (wc.y < 0.15 * W && !f16 && wc.le > C.end && wc.le - wc.c < C.zp + 0.2) C.floor = Math.max(C.floor, wc.y + wc.c * 0.085);   // the wing passes under the seats
      if (C.pax && high) { const wc = w.at(0.3), zc = wc.le - wc.c * 0.5, y2 = wc.y - wc.c * 0.09; mesh(g, new THREE.BoxGeometry(insideAt(zc, y2) * 1.96, 0.04, wc.c * 1.12), M.in.clone(), 0, y2, zc).material.side = THREE.DoubleSide; }
      if (C.pax) inner.deck = { y: C.floor, z0: C.pax[0], z1: C.pax[1] };
      if (C.pax) rooms.push(['Cabin', benches(g, { half: (z, y = 0) => insideAt(z, y) * 0.95, floor: C.floor, z0: C.pax[0], z1: C.pax[1], plan: '1-1', M, roof: topAt(C.pax[1]), bins: false })]);
      seat = cabin(g, { id, W, half: (z, y = 0) => insideAt(z, y) * 0.96, side: beside && !C.alone, M, ...C });
      if (C.solid) wall(C.zp + 0.1, lowAt(C.zp) + 0.03, topAt(C.zp) - 0.02);
      else if (s.body !== 'open') { wall(C.end, lowAt(C.end) + 0.02, topAt(C.end) - 0.015); const zf = C.cowl || C.zp + 0.12; if (C.cowl !== 0) wall(zf, lowAt(zf) + 0.02, topAt(zf) - 0.012, true); if (C.post) { const pts = []; for (let i = 0; i <= 8; i++) { const z = lerp(C.post[0], C.post[1], i / 8); pts.push(V(0, topAt(z) - 0.008, z)); } const o = mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.014, 8), M.blk); o.userData.ck = 'Windshield post'; } }
    }
    part(big ? 'Cockpit and cabin' : 'Cockpit and seats');
    if (s.winglets) winglets(w, s.wing === 'canard' ? span * 0.13 : big ? clamp(span * 0.055, 1.8, 3) : id === 'si2' ? 2.2 : 0.45, s.wing === 'canard' ? 88 : 72);
    wings('winglet');

    // ---- tail: the fin top is at the real height when that is known
    const tailZ = -L2, yT0 = rows.at(-1)[1], legH = big ? (id === 'concorde' ? W * 1.15 : high ? W * 0.3 : W * 0.62) : glider ? 0.1 : a.group === 'home' ? 0.42 : 0.55, belly = -Math.min(...rows.map(r => r[1] - r[4])), ground = -belly - legH;
    let topY = a.height ? ground + a.height : yT0 + (big ? L * 0.19 : L * 0.17); if (s.gear === 'tail' && !glider) topY = Math.max(yT0 + L * 0.145, topY); topY = Math.max(topY, yT0 + L * 0.11); if (id === 'spitfire' || id === 'p51') topY = yT0 + L * (id === 'p51' ? 0.165 : 0.155);   // (their height is measured to the propeller)
    const fh = topY - yT0, fc = big ? clamp(fh * 0.85, 1, 14) : fh * 0.95, sw = big ? 0.75 : s.body === 'fighter' && !f16 ? 0.25 : f16 ? 0.9 : 0.5, tS = s.tail === 'T' ? span * (big ? 0.27 : 0.27) : span * (big ? 0.34 : glider ? 0.17 : id === 'si2' ? 0.1 : 0.32), tr = big ? tS * 0.28 : tS * 0.29, tt = big ? 0.4 : s.taper === 1 ? 0.95 : 0.65, tsw = big ? tS * 0.24 : f16 ? tS * 0.3 : tS * (1 - tt) * 0.12;
    if (s.tail === 'conv' || s.tail === 'T' || id === 'concorde') {
      const c0 = f16 ? 3.4 : id === 'concorde' ? 9 : fc, z0 = tailZ + c0 * (big ? 1.05 : 0.92) + (f16 ? 0.6 : 0); fin([[yT0 - 0.02, z0 + fh * 0.12, z0 - c0], [yT0 + fh * 0.2, z0 - fh * sw * 0.2, z0 - c0 - fh * sw * 0.08], [yT0 + fh * 0.6, z0 - fh * sw * 0.6, z0 - c0 * 1.0 - fh * sw * 0.2], [topY, z0 - fh * sw, z0 - c0 * (big ? 0.75 : f16 ? 0.62 : 0.98) - fh * sw * (big || f16 ? 0.62 : 0.3)]]);
      if (id === 'spitfire' || id === 'p51') { const o = g.children.at(-1), P = o.geometry.attributes.position, zt = z0 - c0 * 0.62; for (let i = 0; i < P.count; i++) { const k = clamp((P.getY(i) - yT0) / fh, 0, 1); P.setZ(i, lerp(P.getZ(i), zt, 0.42 * k ** (id === 'p51' ? 5 : 2.6))); } o.geometry.computeVertexNormals(); }   // a rounded fin
      if (id === 'b738') fin([[yT0 - 0.05, z0 + fh * 0.62, z0 - 0.4], [yT0 + fh * 0.09, z0 + fh * 0.22, z0 - 0.4], [yT0 + fh * 0.2, z0 - fh * 0.08, z0 - 0.7]]);   // the long fillet in front of the 737's fin
      if (s.tail === 'T') { const zt = z0 - fh * sw + tr * 0.1; tailplane(tS, tr * 0.95, tr * 0.6, tr * 0.25, zt, topY); mesh(g, new THREE.SphereGeometry(1, 14, 10), M.tail, 0, topY, zt - tr * 0.4).scale.set(tr * 0.09, tr * 0.08, tr * 0.6); }
      else if (id !== 'concorde') tailplane(tS, tr, tr * tt, tsw, tailZ + tr * (big ? 1.35 : f16 ? 1.2 : 1.05), f16 ? 0.05 : yT0 + (id === 'spitfire' || id === 'p51' ? 0.1 : 0));
    } else if (s.tail === 'V') { for (const sx of [-1, 1]) mesh(g, wingHalfGeo([[0.05, yT0, tailZ + 1.6, 1.5, 0, af0], [1.55, yT0 + 1.5, tailZ + 0.9, 0.8, 0, af0]], sx, true), M.tail); }
    else if (s.tail === 'H') for (const sx of [-1, 1]) { const f = fin([[0.6, -9.2, -14.6], [3.4, -12, -14.9]], 0, M.body); f.position.x = sx * 4.6; f.rotation.z = sx * 0.26; f.position.x += sx * -0.0; }
    if (s.tail === 'canard') { const q2 = id === 'quickie'; const cs = q2 ? span * 0.98 : span * 0.5, ca = q2 ? area * 0.45 : area * 0.13, c0 = ca / cs; if (q2) { const h2 = cs / 2, st = [0, 0.5, 1].map(t => [t * h2, -W * 0.45 - t * 0.42, L * 0.3 + c0 * 0.4 - t * 0.1, c0 * (1.2 - t * 0.4), 0, af]); for (const sx of [-1, 1]) mesh(g, wingHalfGeo(st, sx, true), M.body); fin([[yT0, tailZ + 0.75, tailZ], [yT0 + 0.75, tailZ + 0.4, tailZ - 0.02]]); } else { mesh(g, horizTailGeo(cs, c0 * 1.05, c0 * 0.95, 0.02, L2 - L * 0.1, 0.12 * W, af0), M.body); } }
    part(s.tail === 'canard' ? 'Front wing' : 'Tail');

    // ---- engines
    const nE = a.eng.n, reheat = (x, y, z, r) => { const o = new THREE.Object3D(); o.position.set(x, y, z); o.userData.burner = r; g.add(o); };   // where the afterburner flame leaves (sim-fx.js)
    if (s.eng === 'nose' && id === 'cricri') for (const sx of [-1, 1]) { rod(g, V(0, 0.05, L2 - 0.5), V(sx * 0.62, 0.42, L2 - 0.1), 0.035, M.alu); nacelle(sx * 0.62, 0.42, L2 - 0.15, 0.4, 0.09); prop(sx * 0.62, 0.42, L2 + 0.07); }
    else if (s.eng === 'nose') {
      prop(0, 0, L2 + 0.015); const r = W * 0.17; if (id === 'an2') { mesh(g, new THREE.TorusGeometry(W * 0.4, 0.05, 10, 32), M.stripe, 0, 0, L2); for (let i = 0; i < 9; i++) mesh(g, new THREE.CylinderGeometry(0.1, 0.1, 0.3, 10), M.steel, Math.sin(i * 0.698) * 0.42, Math.cos(i * 0.698) * 0.42, L2 - 0.02).rotation.z = -i * 0.698; }
      else if (id === 'spitfire' || id === 'p51') { const b = id === 'p51'; const x = b ? 0 : 1.35, y0 = b ? -W * 0.6 : (w.at(1.35).y - 0.12), zs = b ? -L * 0.02 : w.at(1.35).le - 0.75, ln = b ? 2.7 : 1.15, hs = b ? 0.27 : 0.13, hw = b ? 0.29 : 0.27;   // the radiator: a smooth scoop
        mesh(g, loftRings(densifyStations([[zs, y0, hw * 0.94, hs * 0.85, hs * 0.9, 3, 3], [zs - ln * 0.12, y0, hw, hs, hs, 3, 3], [zs - ln * 0.6, y0 + hs * 0.1, hw, hs, hs * 0.95, 3, 3], [zs - ln, y0 + hs * 0.7, hw * 0.75, hs * 0.35, hs * 0.4, 2.4, 2.4]], 4).map(q => fuseRing(q, 28))), M.body, x, 0, 0); mesh(g, pad(hw * 1.7, hs * 1.5, 0.02), M.dark, x, y0, zs + 0.004); mesh(g, pad(hw * 1.8, 0.02, ln * 0.7), M.body, x, y0 + hs * 0.95, zs - ln * 0.45); }
      else if (id !== 'spirit') { for (const sx of [-1, 1]) mesh(g, new THREE.SphereGeometry(1, 18, 12), M.dark, sx * W * 0.25, W * 0.05, L2 - 0.012 * L).scale.set(W * 0.1, W * 0.06, 0.06); const e = new THREE.CylinderGeometry(0.03, 0.03, 0.34, 12); mesh(g, e, M.hot, W * 0.2, -W * 0.52, L2 - 0.13 * L).rotation.x = -0.6; if (a.eng.type === 'turboprop') for (const sx of [-1, 1]) { const x = new THREE.CylinderGeometry(0.11, 0.11, 0.55, 14); x.rotateX(PI / 2.6); mesh(g, x, M.hot, sx * W * 0.47, -W * 0.12, L2 - 0.09 * L).rotation.y = sx * 0.4; } } }
    else if (s.eng === 'pusher') prop(0, 0.08 * W, -L2 + 0.02, pr, 2, -1);
    else if (s.eng === 'wing' && sr) for (const sx of [-1, 1]) { const P2 = (r, z) => new THREE.Vector2(r, z), n = new THREE.LatheGeometry([P2(0.75, 4.6), P2(0.85, 4.4), P2(1.0, 1), P2(1.0, -4), P2(0.8, -6.4), P2(0.7, -6.4), P2(0.72, 4.2), P2(0.75, 4.6)], 32); n.rotateX(PI / 2); mesh(g, n, M.body, sx * 4.9, 0, -5.2); const k = new THREE.ConeGeometry(0.62, 3.4, 28); k.rotateX(PI / 2); mesh(g, k, M.blk, sx * 4.9, 0, 0); mesh(g, new THREE.CircleGeometry(0.7, 24), M.hot, sx * 4.9, 0, -11.4).rotation.y = PI; reheat(sx * 4.9, 0, -11.5, 0.66); }
    else if (s.eng === 'wing') { const ds = nE === 4 ? [0.24, 0.5] : [big ? 0.29 : id === 'kingair' ? 0.3 : 0.27]; for (const d of ds) for (const sx of [-1, 1]) { const A = w.at(d * w.h), r = id === 'c130' ? 0.62 : big ? 0.6 : id === 'da42' ? 0.36 : 0.44, ln = A.c * (big ? 1.75 : 1.5), z = A.le + ln * 0.5 - A.c * (big ? 0.98 : 0.85), y = A.y - (high ? r * 0.55 : -r * 0.1); nacelle(sx * d * w.h, y, z, ln, r); prop(sx * d * w.h, y, z + ln * 0.5 + 0.03, pr, s.blades, 1); } }
    else if (id === 'concorde') for (const sx of [-1, 1]) { mesh(g, new THREE.BoxGeometry(3.4, 1.55, 11), M.body, sx * 5.2, -H * 0.32 - 0.85, -15.5); for (const dx of [-0.82, 0.82]) { mesh(g, new THREE.BoxGeometry(1.45, 1.25, 0.06), M.dark, sx * 5.2 + dx, -H * 0.32 - 0.85, -9.98); const n = new THREE.CylinderGeometry(0.62, 0.66, 1.6, 22); n.rotateX(PI / 2); mesh(g, n, M.hot, sx * 5.2 + dx, -H * 0.32 - 0.8, -21.6); reheat(sx * 5.2 + dx, -H * 0.32 - 0.8, -22.4, 0.56); } }
    else if (s.eng === 'underwing' && id === 'si2') for (const d of [0.16, 0.36]) for (const sx of [-1, 1]) { const A = w.at(d * w.h); nacelle(sx * d * w.h, A.y - 0.75, A.le - 0.4, 3.4, 0.42); prop(sx * d * w.h, A.y - 0.75, A.le + 1.35, pr, 2, 1, 0.07); }
    else if (s.eng === 'underwing') { const R = { e190: 0.78, b738: 0.95, a320neo: 1.12, b757: 1.2, b763: 1.35, b77w: 1.85, b789: 1.65, b748: 1.55, a359: 1.75, a380: 1.75, an124: 1.4 }[id] || W * 0.3, ds = nE === 4 ? [0.38, 0.67] : [0.32]; for (const d of ds) for (const sx of [-1, 1]) { const A = w.at(d * w.h), ln = R * 3.5, y = A.y - R * (id === 'an124' ? 1.35 : 1.05), z = A.le + ln * 0.2; fanPod(sx * d * w.h, y, z, R, ln); const sh = new THREE.Shape([[z + ln * 0.27, y + R * 0.96], [z + ln * 0.05, y + R * 1.16], [A.le + A.c * 0.01, A.y + A.c * 0.004], [A.le - A.c * 0.1, A.y + A.c * 0.01], [A.le - A.c * 0.62, A.y - A.c * 0.012], [z - ln * 0.62, y + R * 0.62], [z - ln * 0.36, y + R * 0.7]].map(q2 => new THREE.Vector2(q2[0], q2[1]))), pg = new THREE.ExtrudeGeometry(sh, { depth: R * 0.14, bevelEnabled: true, bevelSize: R * 0.03, bevelThickness: R * 0.03, bevelSegments: 2 }); pg.translate(0, 0, -R * 0.07); pg.rotateY(-PI / 2); mesh(g, pg, M.body, sx * d * w.h, 0, 0); } }
    else if (s.eng === 'top') { fanPod(0, W * 0.98, -L2 * 0.42, 0.42, 1.9); mesh(g, new THREE.BoxGeometry(0.16, 0.5, 1.2), M.body, 0, W * 0.62, -L2 * 0.42); }
    else if (id === 'cj4') for (const sx of [-1, 1]) { fanPod(sx * W * 0.88, W * 0.22, -L2 * 0.42, 0.5, 2.5); mesh(g, new THREE.BoxGeometry(W * 0.45, 0.12, 1.2), M.body, sx * W * 0.52, W * 0.16, -L2 * 0.44); }
    else if (f16) { reheat(0, 0.1, -L2 - 0.02, 0.46); const n = new THREE.CylinderGeometry(0.56, 0.44, 1.0, 26, 1, true); n.rotateX(-PI / 2); mesh(g, n, mat(0x4d4a48, { r: 0.4, m: 0.8, x: { side: THREE.DoubleSide } }), 0, 0.1, -L2 + 0.5); mesh(g, new THREE.CircleGeometry(0.46, 24), M.dark, 0, 0.1, -L2 + 0.55).rotation.y = PI; // the air intake under the cockpit runs into the belly
      const zi = L2 - 4.3; mesh(g, loftRings(densifyStations([[zi, -0.72, 0.5, 0.22, 0.27, 2.6, 2.4], [zi - 0.5, -0.71, 0.55, 0.32, 0.31, 2.6, 2.4], [zi - 2.2, -0.62, 0.62, 0.42, 0.4, 2.4, 2.4], [zi - 4.4, -0.42, 0.62, 0.4, 0.46, 2.2, 2.2], [zi - 6.6, -0.12, 0.5, 0.3, 0.5]].map(q => (q.length < 7 ? [...q, 2, 2] : q)), 5).map(q => fuseRing(q, 32))), M.body);
      mesh(g, new THREE.CircleGeometry(1, 32), M.dark, 0, -0.745, zi + 0.012).scale.set(0.45, 0.2, 1); const lip = new THREE.TorusGeometry(1, 0.05, 8, 40); mesh(g, lip, M.alu, 0, -0.745, zi).scale.set(0.485, 0.245, 0.6); for (const sx of [-1, 1]) {   // a missile on a rail at each wing tip: it goes with its wing
        const T = w.at(w.h), o = as(sx > 0 ? 'Left wing' : 'Right wing', new THREE.Group()), m2 = new THREE.CapsuleGeometry(0.064, 2.7, 6, 16); m2.rotateX(PI / 2); o.position.set(sx * (w.h + 0.06), T.y, T.le - T.c * 0.35); g.add(o); mesh(o, m2, M.alu, sx * 0.07, 0, 0.1); mesh(o, pad(0.05, 0.09, 2.2), M.body, -sx * 0.01, 0, 0);
        const vane = new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [0.32, 0], [0.3, 0.2], [0.16, 0.2]].map(q2 => new THREE.Vector2(...q2))), { depth: 0.01, bevelEnabled: false }); vane.rotateY(PI / 2); for (const [vz, k] of [[1.05, 0.7], [-0.9, 1.15]]) for (let i = 0; i < 4; i++) { const v = mesh(o, vane, M.blk, sx * 0.07, 0, vz); v.scale.setScalar(k); v.rotation.z = PI / 4 + i * PI / 2; } } }
    if (f16) for (const o of g.children) if (!o.userData.part && new THREE.Box3().setFromObject(o).getCenter(V(0, 0, 0)).z > 0) as('Body', o);     // the air intake stays on the body
    part(a.eng.n ? 'Engine' : 'Body');

    // ---- wheels
    const g0 = g.children.length;
    const zW = w.at(0.01).le - w.at(0.01).c * 0.5, bz = z => { for (let i = 1; i < rows.length; i++) if (rows[i][0] <= z) { const A = rows[i - 1], B = rows[i], k = (z - A[0]) / (B[0] - A[0]); return lerp(A[1] - A[4], B[1] - B[4], k); } return -belly; };
    if (big) {
      const heavy = L > 50, r = id === 'cj4' ? 0.28 : heavy ? 0.66 : id === 'concorde' ? 0.55 : L > 34 ? 0.55 : 0.45, zM = id === 'concorde' ? -8 : zFor - (s.sweep > 15 ? w.root * 0.55 : W * 0.35), xM = high && id !== 'q400' ? W * 0.52 : id === 'q400' ? 4.4 : id === 'concorde' ? 3.8 : id === 'cj4' ? 1.9 : Math.max(W * 0.8, L * 0.062), pairs = id === 'b77w' ? 3 : heavy ? 2 : 1, y = ground + r;
      const sets = id === 'b748' || id === 'a380' ? [[xM * 1.2, 0], [xM * 0.5, -3.4]] : id === 'an124' ? [[xM, 3], [xM, 0.4], [xM, -2.2]] : id === 'c130' ? [[xM, 0.8], [xM, -0.8]] : [[xM, 0]];
      inner.gear = { big, r, h: (high && id !== 'q400' ? -H * 0.3 : id === 'q400' ? yW - 0.4 : -H * 0.32) - y, dx: 0, pairs, retract: true };
      for (const sx of [-1, 1]) for (const [x, dz] of sets) { const top = high && id !== 'q400' ? -H * 0.3 : id === 'q400' ? yW - 0.4 : -H * 0.32; leg([sx * x, top, zM + dz], [sx * x, y, zM + dz], r * 0.2); leg([sx * x, top, zM + dz + r * 1.6], [sx * x, y + r, zM + dz], r * 0.1); for (let i = 0; i < pairs; i++) for (const d of [-0.42, 0.42]) wheel(sx * x + d * r * 1.35, y, zM + dz + (i - (pairs - 1) / 2) * r * 2.3, r, r * 0.6); if (pairs > 1) leg([sx * x, y, zM + dz - r * 1.2 * (pairs - 1)], [sx * x, y, zM + dz + r * 1.2 * (pairs - 1)], r * 0.18); }
      if (high && id !== 'q400') for (const sx of [-1, 1]) mesh(g, new THREE.SphereGeometry(1, 20, 14), M.body, sx * W * 0.45, -H * 0.36, zM).scale.set(W * 0.2, H * 0.17, W * (id === 'an124' ? 1.1 : 0.8));
      const zn = L2 - W * (id === 'concorde' ? 4.5 : 1.35); const yn = bz(zn), ym = lerp(yn, ground + r * 0.75, 0.5), s0 = r * 0.24; rod(g, V(0, yn + 0.25, zn), V(0, ym, zn), s0, M.leg); rod(g, V(0, ym, zn), V(0, ground + r * 0.75, zn), s0 * 0.68, M.chrome ||= mat(0xf2f4f7, { r: 0.08, m: 1 })); rod(g, V(0, yn + 0.1, zn + r * 1.6), V(0, ym + 0.1, zn), s0 * 0.5, M.leg);
      rod(g, V(-r * 0.62, ground + r * 0.75, zn), V(r * 0.62, ground + r * 0.75, zn), s0 * 0.6, M.steel); const dh = Math.min(yn - ground - r * 1.7, r * 1.5); if (dh > 0.2) for (const d of [-1, 1]) { const q = mesh(g, pad(0.025, dh, r * 1.7), M.body, d * (r * 0.62 + dh * 0.06), yn - dh * 0.46, zn + r * 0.9); q.rotation.z = d * 0.14; }   // thin doors beside the leg
      mesh(g, new THREE.CylinderGeometry(s0 * 0.75, s0 * 0.75, 0.06, 16).rotateX(PI / 2), M.alu, 0, ym - s0 * 1.4, zn + s0 * 1.3); for (const d of [-0.35, 0.35]) wheel(d * r * 1.3, ground + r * 0.75, zn, r * 0.75);
    } else if (glider) { inner.gear = { glider: true, r: id === 'si2' ? 0.32 : 0.18, h: 0.3, dx: 0 }; const y = bz(zFor); wheel(0, y + (id === 'si2' ? -0.1 : 0.05), zFor + (id === 'si2' ? 0.6 : 0), id === 'si2' ? 0.32 : 0.18); }
    else {
      const r = sr ? 0.42 : f16 ? 0.33 : L > 11 ? 0.34 : a.group === 'home' ? 0.17 : 0.21, y = ground + r, tail = s.gear === 'tail' || id === 'spitfire' || id === 'p51', xM = sr ? 2.6 : f16 ? 1.15 : id === 'spitfire' ? 0.85 : id === 'p51' ? 1.8 : high || s.wing === 'canard' ? W * 1.05 : Math.max(W * 1.05, span * 0.13), zM = tail ? w.at(0.01).le + (id === 'an2' ? 0.3 : 0.05) : zW - w.at(0.01).c * 0.08, pants = !tail && s.gear === 'tricycle' && !high && a.group !== 'utility';
      { const hi = high || ['canard', 'biplane', 'parasol'].includes(s.wing), y1 = hi || tail && small ? bz(zM) + 0.12 : w.at(xM)?.y ?? 0; inner.gear = { r, h: Math.max(r * 1.4, y1 - y), dx: hi ? xM - halfAt(zM) * 0.8 : r, retract: s.gear === 'retract', wide: sr, pants }; }
      if (small) {
        const high2 = high || ['canard', 'biplane', 'parasol'].includes(s.wing), qk = id === 'quickie', cub = tail && high2 && !qk, cess = high2 && !tail;
        for (const sx of [-1, 1]) {
          const from = high2 ? V(sx * halfAt(zM) * 0.8, bz(zM) + 0.14, zM + (cess ? 0.1 : 0)) : V(sx * (tail ? halfAt(zM) * 0.75 : xM * 0.98), tail ? bz(zM) + 0.12 : w.at(xM)?.y ?? 0, zM), hub = V(sx * (xM - r * 0.3), y, zM);
          if (qk) { const cc = area * 0.45 / (span * 0.98), cx = span * 0.475, cy = -W * 0.45 - 0.44, zQ = L * 0.3 + cc * 0.02 - 0.1; wheel(sx * cx, cy, zQ, r); brake(g, sx, sx * cx, cy, zQ, r, M); pant(g, sx * cx, cy, zQ, r * 1.15, M.body); continue; }
          if (cub) { rod(g, from, hub, r * 0.13, M.leg); rod(g, V(sx * halfAt(zM - 0.6) * 0.8, bz(zM - 0.6) + 0.12, zM - 0.62), hub, r * 0.1, M.leg); rod(g, V(0, bz(zM) - 0.1, zM - 0.1), hub, r * 0.08, M.leg); mesh(g, new THREE.CapsuleGeometry(0.035, 0.16, 4, 10), M.blk, sx * 0.1, bz(zM) - 0.05, zM - 0.1, 0, 0, sx * 1.1); }
          else if (cess || tail) spring(g, from, hub, r * 0.36, r * 0.17, cess ? M.leg : M.alu, tail && !cess ? 0.8 : 0.34);
          else { rod(g, from, hub, r * 0.2, M.leg); rod(g, V(from.x, from.y - (from.y - y) * 0.55, zM), hub, r * 0.13, M.chrome ||= mat(0xf2f4f7, { r: 0.08, m: 1 })); rod(g, V(from.x, from.y - 0.1, zM - 0.05), V(hub.x, y + r * 0.7, zM - 0.14), 0.011, M.leg); }
          rod(g, hub, V(sx * (xM + r * 0.2), y, zM), 0.016, M.steel); wheel(sx * xM, y, zM, r); brake(g, sx, sx * xM, y, zM, r, M); if (pants || (tail && !high2 && ['rv7', 'rv8', 'rv3'].includes(id))) pant(g, sx * xM, y, zM, r, M.body);
          if (s.gear === 'retract') mesh(g, pad(0.02, (from.y - y) * 0.7, r * 1.5), M.body, sx * (xM + r * 0.45), (from.y + y) / 2 + 0.03, zM);
        }
        if (tail) { const zt = -L2 + L * 0.045, yb = bz(zt); for (const k of [0, 1]) spring(g, V(0, yb + 0.03 - k * 0.012, zt + 0.1), V(0, yb - 0.09 + k * 0.012, zt - 0.1 + k * 0.05), 0.016, 0.012, M.steel, 1.6); rod(g, V(0, yb - 0.07, zt - 0.1), V(0, yb - 0.16, zt - 0.13), 0.012, M.blk); wheel(0, yb - 0.16, zt - 0.13, 0.085); }
        else { const zn = L2 - L * (s.eng === 'nose' ? 0.1 : 0.14), rn = r * 0.85; noseLeg(g, bz(zn) + 0.12, ground + rn, zn, rn, M); wheel(0, ground + rn, zn, rn); if (pants) pant(g, 0, ground + rn, zn, rn, M.body); }
      } else {
      for (const sx of [-1, 1]) { const from = high || s.wing === 'canard' || s.wing === 'biplane' || s.wing === 'parasol' ? [sx * W * 0.42, bz(zM) + 0.12, zM] : [sx * xM * 0.98, w.at(xM)?.y ?? 0, zM]; leg(from, [sx * xM, y, zM], r * 0.17); if (tail && high) leg([sx * W * 0.4, bz(zM - 0.6) + 0.1, zM - 0.65], [sx * xM, y, zM], r * 0.11); wheel(sx * xM, y, zM, r, sr ? 0.7 : undefined); if (pants) { const p = mesh(g, new THREE.SphereGeometry(1, 20, 14), M.body, sx * xM, y + r * 0.35, zM - r * 0.35); p.scale.set(r * 0.5, r * 0.9, r * 2); } }
      if (tail) { const zt = -L2 + L * 0.03, yb = bz(zt); leg([0, yb + 0.05, zt], [0, yb - 0.14, zt - 0.1], 0.02); wheel(0, yb - 0.16, zt - 0.12, id === 'an2' || L > 9 ? 0.16 : 0.085); }
      else { const zn = L2 - L * (sr ? 0.28 : f16 ? 0.38 : s.eng === 'nose' ? 0.1 : 0.14); leg([0, bz(zn) + 0.1, zn], [0, ground + r * 0.85, zn], r * 0.16); wheel(0, ground + r * 0.85, zn, r * 0.85); if (pants) mesh(g, new THREE.SphereGeometry(1, 18, 12), M.body, 0, ground + r * 1.15, zn - r * 0.3).scale.set(r * 0.42, r * 0.8, r * 1.7); }
      }
      if (tail) {                                                                       // stands on its tail wheel
        const A = feet[0], B = feet.at(-1); g.userData.pitch = Math.atan2(B[0] - A[0], A[1] - B[1]);
      }
    }
    part('Landing gear');
    if (s.gear === 'retract') gear.push(...g.children.slice(g0).filter(o => !(big && o.material === M.body)));   // (they fold in the Sim)
  }

  // The Wright Flyer: two wings, wires, two chain-driven pushers, elevator in front, rudders behind.
  function flyer() {
    const c = 1.98, gap = 1.86, h = span / 2, foil = nacaAirfoil(0.05, 0.05, 0.35, 14), y0 = 0.7, y1 = y0 + gap; M.body.side = THREE.DoubleSide;
    for (const y of [y0, y1]) for (const sx of [-1, 1]) mesh(g, wingHalfGeo([0, 0.5, 0.94, 1].map((t, i) => [t * h, y - t * t * 0.25, c * 0.45 - (i === 3 ? 0.35 : 0), c * (i === 3 ? 0.65 : 1), 0, foil]), sx, true), M.body); for (const o of g.children) as(new THREE.Box3().setFromObject(o).getCenter(V(0, 0, 0)).y > 1.5 ? 'Upper wing' : 'Lower wing', o);
    for (const x of [-5.6, -4.2, -2.6, -0.9, 0.9, 2.6, 4.2, 5.6]) for (const z of [0.7, -0.7]) { const d = (x / h) ** 2 * 0.25; rod(g, V(x, y0 - d, z), V(x, y1 - d, z), 0.022, M.tan); }
    const xs = [-5.6, -4.2, -2.6, -0.9, 0.9, 2.6, 4.2, 5.6]; for (let i = 0; i < 7; i++) for (const z of [0.7, -0.7]) { const d = x => (x / h) ** 2 * 0.25; rod(g, V(xs[i], y0 - d(xs[i]), z), V(xs[i + 1], y1 - d(xs[i + 1]), z), 0.005, M.steel); rod(g, V(xs[i], y1 - d(xs[i]), z), V(xs[i + 1], y0 - d(xs[i + 1]), z), 0.005, M.steel); } part('Struts and wires');
    for (const x of [-0.65, 0.65]) { rod(g, V(x, 0.05, -1.1), V(x, 0.05, 2.6), 0.035, M.tan); rod(g, V(x, 0.05, 2.6), V(x, 0.95, 3.4), 0.03, M.tan); rod(g, V(x, y0, 0.8), V(x, 0.95, 3.2), 0.022, M.tan); for (const z of [0.7, -0.7]) rod(g, V(x, 0.05, z), V(x, y0, z), 0.025, M.tan); for (const y of [y0, y1]) rod(g, V(x, y, -0.9), V(x * 0.4, 1.6, -2.9), 0.02, M.tan); } part('Frame and skids');
    for (const y of [0.75, 1.45]) mesh(g, horizTailGeo(3.7, 0.75, 0.7, 0.02, 3.4, y, af0), M.body); for (const x of [-1.2, 0, 1.2]) rod(g, V(x, 0.75, 3.1), V(x, 1.45, 3.1), 0.016, M.tan); part('Elevator');
    for (const x of [-0.27, 0.27]) mesh(g, vertFinGeo([[0.85, -2.5, -3.05], [2.5, -2.5, -3.05]], af0), M.body, x); part('Rudder');
    for (const sx of [-1, 1]) { rod(g, V(sx * 1.45, y0, -0.75), V(sx * 1.45, 1.6, -1.1), 0.02, M.steel); rod(g, V(sx * 1.45, y1, -0.75), V(sx * 1.45, 1.6, -1.1), 0.02, M.steel); prop(sx * 1.45, 1.6, -1.2, 1.3, 2, sx, 0.02); rod(g, V(0.45, y0 + 0.3, -0.45), V(sx * 1.45, 1.6, -1.05), 0.012, M.steel); } part('Propeller');
    mesh(g, new THREE.BoxGeometry(0.42, 0.32, 0.7), M.steel, 0.45, y0 + 0.26, 0.05); for (let i = 0; i < 4; i++) { const k = new THREE.CylinderGeometry(0.075, 0.075, 0.3, 14); k.rotateZ(PI / 2); mesh(g, k, M.hot, 0.75, y0 + 0.28, 0.3 - i * 0.17); } part('Engine');
    const p = new THREE.CapsuleGeometry(0.17, 1.3, 6, 14); p.rotateX(PI / 2); mesh(g, p, M.blk, -0.4, y0 + 0.25, 0.1); mesh(g, new THREE.SphereGeometry(0.12, 16, 12), mat(0xb98a66, { r: 0.7, m: 0 }), -0.4, y0 + 0.36, 1.05); feet.push([0.01, 0]); part('Pilot');
  }

  function helicopter() {
    const R = span / 2, tandem = id === 'ch47', F = tandem ? 15.5 : id === 'h125' ? L : L * (id === 'mi26' ? 0.84 : 0.8), f2 = F / 2, w2 = (tandem ? 2.7 : id === 'mi26' ? 3.6 : id === 'uh60' ? 2.3 : id === 'h145' ? 1.7 : id === 'r22' ? 1.15 : id === 'r44' ? 1.28 : id === 'h125' ? 1.72 : id === 'b206' ? 1.38 : 1.5) / 2, hC = w2 * (id === 'r22' || id === 'r44' ? 1.15 : 1), wheels = s.gear !== 'skids';
    const panesN = (zb, zc) => Math.max(1, Math.round((zb - zc - F * 0.06) / (id === 'mi26' ? 1.6 : 1.0)));
    // what makes each one recognizable: cabin length, nose, boom (thickness, height), roof hump, mast fairing, tail fins
    const T = { r22: { cab: 0.33, nose: 1.15, boom: 0.5, by: 0.3, hump: 0, fair: 1 }, r44: { cab: 0.4, nose: 1, boom: 0.55, by: 0.34, hump: 0, fair: 1 }, b206: { cab: 0.43, nose: 1.75, drop: 0.42, boom: 0.95, by: 0.5, hump: 1.1, fins: 1 }, h125: { cab: 0.4, nose: 1.1, drop: 0.2, boom: 1.15, by: 0.62, hump: 1.3 } }[id] || { nose: 1, boom: 1, by: 0.55, hump: 1 };
    let rows, paint, rotY, C = null, cut = null, boomY = hC * T.by;
    if (tandem) { rows = [[f2, -0.3, 0.3, 0.3, 0.4], [f2 - 0.6, -0.1, w2 * 0.8, 0.8, 0.9], [f2 - 1.7, 0, w2, 1.2, 1.15, 3, 4], [0, 0, w2, 1.2, 1.15, 3.5, 5], [-f2 + 3.5, 0, w2, 1.2, 1.1, 3.5, 5], [-f2, 0.55, w2 * 0.85, 0.75, 0.55, 3, 4]]; paint = ({ glass }) => { glass([[f2 + 0.1, 0.02], [f2 + 0.1, 0.62], [f2 - 1.6, 0.74], [f2 - 1.7, -0.05], [f2 - 0.5, -0.05]]); for (let i = 0; i < 5; i++) glass([f2 - 3.6 - i * 2, 0.25, 0.42, 0.42], 0.2); }; }
    else {
      const cab = id === 'mi26' ? 0.62 : id === 'uh60' ? 0.55 : id === 'h145' ? 0.5 : T.cab, zc = f2 - F * cab, nl = Math.min(F * cab * 0.25, w2 * 1.4) * T.nose;   // nl = length of the rounded nose
      rows = [[f2, -hC * (T.drop || 0.3), 0.05 * w2, 0.05 * hC, 0.05 * hC], [f2 - nl * 0.2, -hC * (T.drop ? T.drop * 0.9 : 0.25), w2 * 0.42, hC * 0.36, hC * 0.36], [f2 - nl, -hC * 0.08, w2 * 0.86, hC * 0.8, hC * 0.8, 2.2, 2.6], [f2 - nl * 2, 0, w2, hC, hC, 2.4, 3], [zc + F * 0.08, 0.04 * hC, w2 * 0.96, hC, hC * 0.98, 2.4, 3], [zc, hC * 0.2, w2 * 0.62, hC * 0.72, hC * 0.72], [zc - F * 0.09, boomY, w2 * 0.27 * T.boom, hC * 0.3 * T.boom, hC * 0.3 * T.boom], [-f2 + F * 0.05, boomY * 1.05, w2 * 0.14 * T.boom, hC * 0.15 * T.boom, hC * 0.15 * T.boom], [-f2, boomY * 1.05, w2 * 0.06, hC * 0.07, hC * 0.07]];
      paint = ({ glass, band, door }) => { if (tailC) { band([[f2, -hC * 0.42], [zc, -hC * 0.42], [-f2, boomY * 0.98], [-f2, boomY * 1.12], [zc, -hC * 0.22], [f2, -hC * 0.3]], '#f1ab15'); band([[f2, -hC * 0.42], [zc, -hC * 0.42], [-f2, boomY * 0.98], [-f2, -hC * 2], [f2, -hC * 2]], '#17191e'); }
        const zb = f2 - nl * 1.44, n = panesN(zb, zc), ww = (zb - zc - F * 0.05) / n; const tip = hollow ? f2 + 0.1 : f2 - nl * 0.1; glass([[tip, -hC * 0.5], [tip, hC * 0.2], [f2 - nl * 0.8, hC * 0.66], [zb + 0.03, hC * 0.74], [zb + 0.03, -hC * 0.25], [f2 - nl * 0.6, -hC * 0.55]]); for (let i = 0; i < n; i++) glass([zb - ww * (i + 0.5) - 0.03, hC * 0.25, id === 'mi26' && i ? 0.5 : ww * 0.8, id === 'mi26' && i ? 0.5 : hC * 0.8], 0.1); if (!hollow) door(zb - ww / 2, 0, ww, hC * 1.5); };
    }
    const Q = section(rows);
    if (hollow && tandem) { const ze = f2 - 1.75; C = { rows: 1, zp: f2 - 1.05, top: -0.02, eye: 0.36, floor: -0.72, end: f2 - 2.6, pitch: 0.9 }; cut = { parts: [1, -1].map(sx => ({ poly: [[f2 - 2.75, -0.95], [f2 - 2.75, 0.75], [f2 - 3.35, 0.75], [f2 - 3.35, -0.95]], side: sx, at: [sx * w2, 0, f2 - 2.75], axis: 'y', turn: sx < 0 ? 1.7 : 0 })) }; void ze; }
    else if (hollow) {
      const nl = f2 - rows[2][0], zc = rows[5][0], zb = f2 - nl * 1.44, n = panesN(zb, zc), ww = (zb - zc - F * 0.05) / n, zp = f2 - Math.max(0.55, nl * 0.75), eye = hC * 0.42, big2 = id === 'mi26';
      C = { rows: big2 ? 1 : clamp(Math.ceil((a.seats - 1) / 2), 1, id === 'uh60' ? 3 : 2 + (id === 'h145')), zp, top: Math.max(-hC * 0.12, eye - (['uh60', 'mi26', 'h145'].includes(id) ? 0.34 : 0.46)), eye, floor: Math.max(Q.lowAt(zp - 0.9) + 0.07, eye - 1.12), end: big2 ? zp - 2.2 : zc + F * 0.045, pitch: 0.95 };
      cut = { parts: [1, -1].map(sx => ({ poly: [[zb - 0.02, -hC * 0.72], [zb - 0.02, hC * 0.74], [zb - ww + 0.02, hC * 0.74], [zb - ww + 0.02, -hC * 0.72]], side: sx, at: [sx * Q.halfAt(zb), 0, zb - 0.02], axis: 'y', turn: -sx * 1.2 })) };
    }
    if (cut && C) cut.dark = C.zp - 0.02; bodySkin(rows, paint, cut);
    { const D = section(densifyStations(rows.map(r => [...r, 2, 2].slice(0, 7)), 5)), war = id === 'uh60' || tandem, z = tandem ? -1 : lerp(rows[6][0], -f2, 0.42), hb = D.at(z, 3) + D.at(z, 4); letters(g, D, `HX-${id.toUpperCase()}`, { z, y: tandem ? -0.25 : D.at(z, 1) + (D.at(z, 3) - D.at(z, 4)) / 2, h: tandem ? 0.42 : Math.min(0.5 * hb, 0.5), col: war ? '#15170f' : '#17191e', max: 0.22 * F, edge: war ? '' : base, rough }); }
    part('Body');
    if (C) {
      while (C.rows > 1 && C.zp - 0.9 - C.pitch * (C.rows - 1) - 0.3 < C.end) { if (C.pitch > 0.7) C.pitch -= 0.04; else C.rows--; }
      seat = cabin(g, { id, W: w2 * 2, half: (z, y = 0) => Q.insideAt(z, y) * 0.95, side: true, heli: true, M, ...C }); Q.wall(C.end, Q.lowAt(C.end) + 0.02, Q.topAt(C.end) - 0.02);
      if (tandem || id === 'mi26') { const z0 = C.end - 0.6, z1 = tandem ? -f2 + 4 : rows[5][0] + 1.5; inner.deck = { y: Q.lowAt(0) + 0.18, z0, z1 }; rooms.push(['Cargo hold', benches(g, { half: (z, y = 0) => Q.insideAt(z, y) * 0.95, floor: Q.lowAt(0) + 0.18, z0, z1, plan: null, cargo: true, M, roof: Q.topAt((z0 + z1) / 2) })]); Q.wall(z1 - 0.3, Q.lowAt(z1 - 0.3) + 0.02, Q.topAt(z1 - 0.3) - 0.02); }
    }
    inner.C = C; const top = rows[3][1] + rows[3][3], zr = inner.zr = tandem ? 0 : f2 - F * (id === 'mi26' ? 0.4 : id === 'uh60' ? 0.36 : 0.31);
    const lift = wheels ? w2 * 0.35 : 0.5, bot = Math.min(...rows.map(r => r[1] - r[4])), ground = bot - lift; rotY = a.height && !tandem ? Math.max(top + 0.35, ground + a.height * (id === 'uh60' ? 0.74 : id === 'h145' || id === 'h125' ? 0.96 : 0.97)) : top + 0.6;
    part('Cockpit and cabin');
    const rotor = (x, y, z, r, n, dir, ch = r * 0.062) => { const p = as(r > R * 0.5 ? 'Main rotor' : 'Tail rotor', new THREE.Group()); p.position.set(x, y, z); g.add(p); const hr = r * (n === 2 ? 0.011 : 0.022); mesh(p, new THREE.CylinderGeometry(hr, hr * 1.25, r * 0.03, 20), M.steel); mesh(p, new THREE.SphereGeometry(hr * 0.95, 16, 8, 0, 2 * PI, 0, PI / 2), M.alu, 0, r * 0.014, 0); const st = nacaAirfoil(0.12, 0, 0.35, 10), b = loftRings([0.08, 0.14, 0.95, 1].map((t, i) => st.map(([xc, yc]) => [t * r, yc * ch - r * 0.02 * t * t, (0.3 - xc) * ch * (i === 0 ? 0.4 : i === 3 ? 0.6 : 1)])), { flip: true }), m = M.blade ||= mat(0x24272c, { r: 0.55, m: 0.1, x: { side: THREE.DoubleSide } }); for (let i = 0; i < n; i++) { const o = mesh(p, b, m); o.rotation.y = i / n * 2 * PI; mesh(o, pad(r * 0.1, r * 0.013, ch * 0.42), M.steel, r * 0.052, 0, 0); for (const d of [-0.12, 0.12]) mesh(o, new THREE.CylinderGeometry(r * 0.0032, r * 0.0032, r * 0.02, 8), M.alu, r * 0.088, 0, d * ch); const t = mesh(o, new THREE.BoxGeometry(r * 0.05, ch * 0.14, ch * 1.02), M.yelTip ||= mat(YEL, { r: 0.5 }), r * 0.95, -r * 0.018, -ch * 0.2); } spin.push([p, 'y', dir * 0.55]); return p; };
    const eng = (x, y, z, l, r) => { const n0 = g.children.length, c = new THREE.CapsuleGeometry(r, l, 8, 22); c.rotateX(PI / 2); mesh(g, c, M.body, x, y, z); const i = new THREE.TorusGeometry(r * 0.62, r * 0.12, 8, 24); mesh(g, i, M.alu, x, y, z + l / 2 + r * 0.78); mesh(g, new THREE.CircleGeometry(r * 0.6, 20), M.dark, x, y, z + l / 2 + r * 0.8); const e = new THREE.CylinderGeometry(r * 0.5, r * 0.5, r * 1.3, 18); e.rotateX(PI / 2.5); mesh(g, e, M.hot, x * 1.15, y + r * 0.2, z - l / 2 - r * 0.7); part('Engine', g.children.slice(n0)); };
    if (tandem) {
      const yb = top + 1.75; mesh(g, vertFinGeo([[top - 0.1, -f2 + 3.6, -f2 + 0.1], [yb, -f2 + 2.9, -f2 + 0.6]], nacaAirfoil(0.3, 0, 0.35, 12)), M.body); mesh(g, vertFinGeo([[top - 0.1, f2 - 0.9, f2 - 3.7], [top + 0.55, f2 - 1.3, f2 - 3.2]], nacaAirfoil(0.42, 0, 0.35, 12)), M.body); part('Rotor mast');
      inner.gear = { heli, r: 0.33, h: Math.max(0.7, bot + 0.2 - ground - 0.33), dx: 0 };
      const A = rotor(0, top + 0.75, f2 - 2.1, R, 3, 1), B = rotor(0, yb + 0.15, -f2 + 1.8, R, 3, -1); B.rotation.y = PI / 3; for (const sx of [-1, 1]) { eng(sx * (w2 + 0.35), top - 0.1, -f2 + 2.2, 1.5, 0.42); const t = new THREE.CapsuleGeometry(0.45, 5.4, 8, 18); t.rotateX(PI / 2); as('Fuel tank', mesh(g, t, M.body, sx * (w2 + 0.36), -0.75, 0.4)); for (const z of [f2 - 4.2, -f2 + 3.4]) { leg([sx * w2 * 0.8, bot + 0.2, z], [sx * w2 * 1.0, ground + 0.33, z], 0.09); wheel(sx * (w2 + 0.1), ground + 0.33, z, 0.33); } }
    } else {
      rod(g, V(0, top - 0.1, zr), V(0, rotY, zr), R * 0.017, M.steel); if (T.hump) mesh(g, new THREE.SphereGeometry(1, 56, 36), M.body, 0, top - hC * 0.02, zr - F * 0.05).scale.set(w2 * 0.6 * T.hump, hC * 0.42 * T.hump, F * 0.14 * T.hump);
      if (T.fair) { const f = nacaAirfoil(0.3, 0, 0.35, 14); mesh(g, vertFinGeo([[top - 0.12, zr + F * 0.07, zr - F * 0.13], [top + (rotY - top) * 0.5, zr + F * 0.03, zr - F * 0.055], [rotY - 0.12, zr + F * 0.016, zr - F * 0.028]], f), M.body); mesh(g, new THREE.SphereGeometry(1, 22, 14), M.body, 0, top - hC * 0.12, zr - F * 0.06).scale.set(w2 * 0.55, hC * 0.3, F * 0.13); }
      part('Rotor mast'); rotor(0, rotY, zr, R, s.blades, 1); for (const k of [0, 1, 2]) rod(g, V(Math.cos(k * 2.1) * R * 0.022, rotY - R * 0.07, zr + Math.sin(k * 2.1) * R * 0.022), V(Math.cos(k * 2.1 + 0.3) * R * 0.03, rotY - 0.02, zr + Math.sin(k * 2.1 + 0.3) * R * 0.03), 0.013, M.steel); const sw = new THREE.CylinderGeometry(R * 0.026, R * 0.026, 0.04, 22); mesh(g, sw, M.alu, 0, rotY - R * 0.07, zr); part('Main rotor');
      if (a.eng.type === 'turboshaft') { if (a.eng.n > 1) for (const sx of [-1, 1]) eng(sx * w2 * 0.55, top + hC * 0.08, zr + (id === 'mi26' ? F * 0.05 : 0), F * 0.09, w2 * 0.24); else eng(0, top + hC * 0.12, zr - F * 0.09, F * 0.07, w2 * 0.2); }
      const yT = boomY * 1.05, tH = id === 'mi26' ? 3.1 : id === 'uh60' ? 2.5 : F * 0.1, zt = -f2 + F * 0.02, tr = id === 'mi26' ? 3.8 : id === 'uh60' ? 1.68 : id === 'r22' ? 0.53 : id === 'r44' ? 0.74 : id === 'h145' ? 0.58 : 0.92;
      if (s.rotors === 'fenestron') { inner.tail = { n: 10, r: tr }; const yF = yT + 0.55; const rg = new THREE.TorusGeometry(tr * 1.12, 0.13, 14, 40); rg.rotateY(PI / 2); mesh(g, rg, M.tail, 0, yF, zt); mesh(g, vertFinGeo([[yF + tr * 1.05, zt + 0.5, zt - 0.6], [yF + tr + 1.1, zt - 0.1, zt - 0.8]], af0), M.tail); const p = as('Tail rotor', new THREE.Group()); p.position.set(0, yF, zt); g.add(p); for (let i = 0; i < 10; i++) { const b = mesh(p, new THREE.BoxGeometry(0.03, tr, 0.1), M.steel); b.geometry.translate(0, tr / 2, 0); b.rotation.x = i / 10 * 2 * PI; } spin.push([p, 'x', 1.6]); tailBar(yT, zt + 1.3); }
      else { mesh(g, vertFinGeo(id === 'r22' || id === 'r44' ? [[yT - 0.6, zt - 0.15, zt - 0.5], [yT, zt + 0.4, zt - 0.2], [yT + 0.65, zt - 0.15, zt - 0.5]] : [[yT - tH * 0.35, zt - 0.1 * tH, zt - tH * 0.5], [yT, zt + tH * 0.5, zt - tH * 0.3], [yT + tH, zt - tH * 0.45, zt - tH * 0.85]], af0), M.tail); const hi = id === 'mi26' || id === 'uh60'; const p = as('Tail rotor', new THREE.Group()), ty = hi ? yT + tH * 0.9 : yT; p.position.set(w2 * 0.12 + 0.16, ty, hi ? zt - tH * 0.6 : zt); g.add(p); const n = id === 'mi26' ? 5 : id === 'uh60' ? 4 : 2; inner.tail = { n, r: tr }; for (let i = 0; i < n; i++) { const b = mesh(p, new THREE.BoxGeometry(0.025, tr * 0.92, tr * 0.15), M.blk); b.geometry.translate(0, tr * 0.54, 0); b.rotation.x = i / n * 2 * PI; } mesh(p, new THREE.SphereGeometry(tr * 0.09, 14, 10), M.steel); spin.push([p, 'x', 1.6]); tailBar(yT, zt + (hi ? 0.2 : F * 0.12)); }
      function tailBar(y, z) { if (T.fins) z += F * 0.17; const sp = id === 'r22' || id === 'r44' ? R * 0.2 : R * 0.42; if (T.fins) for (const sx of [-1, 1]) mesh(g, vertFinGeo([[y - 0.26, z + 0.02, z - 0.34], [y + 0.3, z - 0.12, z - 0.42]], af0), M.tail, sx * sp / 2); mesh(g, horizTailGeo(sp, sp * 0.2, sp * 0.17, 0.03, z, y, af0), M.body); }
      part('Tail');
      if (wheels) { const r = id === 'mi26' ? 0.6 : 0.33; inner.gear = { heli, r, h: Math.max(r * 2, bot + 0.3 - ground - r), dx: 0 }; for (const sx of [-1, 1]) { const z = id === 'uh60' ? zr + F * 0.06 : zr - F * 0.08; leg([sx * w2 * 0.8, bot + 0.3, z], [sx * (w2 + r), ground + r, z], r * 0.22); leg([sx * w2 * 0.85, 0, z - 0.4], [sx * (w2 + r), ground + r, z], r * 0.14); wheel(sx * (w2 + r * 1.3), ground + r, z, r); } if (id === 'uh60') { leg([0, boomY - 0.3, -f2 + F * 0.16], [0, ground + 0.22, -f2 + F * 0.13], 0.06); wheel(0, ground + 0.22, -f2 + F * 0.13, 0.22); } else { leg([0, bot + 0.2, f2 - F * 0.1], [0, ground + 0.4, f2 - F * 0.1], 0.1); for (const d of [-0.3, 0.3]) wheel(d, ground + 0.4, f2 - F * 0.1, 0.4); } }
      else { const zs = zr + F * 0.02, sl = F * 0.3; inner.gear = { skid: true, r: 0.1, h: bot + 0.05 - ground, track: w2 * 1.12, len: sl }; for (const sx of [-1, 1]) { const x = w2 * 1.12, c = new THREE.CatmullRomCurve3([V(sx * x, ground + 0.04, zs - sl * 0.5), V(sx * x, ground + 0.04, zs + sl * 0.45), V(sx * x, ground + 0.12, zs + sl * 0.56), V(sx * x, ground + 0.32, zs + sl * 0.62)]); mesh(g, new THREE.TubeGeometry(c, 24, 0.038, 10), M.alu); for (const d of [0.28, -0.25]) { const k = new THREE.QuadraticBezierCurve3(V(0, bot + 0.05, zs + d * sl), V(sx * x * 0.8, bot + 0.02, zs + d * sl), V(sx * x, ground + 0.04, zs + d * sl)); mesh(g, new THREE.TubeGeometry(k, 14, 0.032, 8), M.alu); } } feet.push([ground, 0]); }
    }
    part('Landing gear');
  }

  // ---- taking it apart: where each named piece goes. Pieces fly off the way a mechanic would pull them.
  part('Body'); for (const o of named) o.traverse(q => { if (q.isMesh) q.userData.partName ||= o.userData.part; });
  let pieces = null;
  function takeApart() {
    // a flat engine comes out of the nose of small airplanes: the skin hides nothing in the model, so it is added here
    const back = s.eng === 'pusher', flat = !heli && (s.eng === 'nose' || back) && /Lycoming|Continental|Rotax|Jabiru|Volkswagen/.test(a.eng.name || '') && W < 2 ? boxer() : null; let motor = null;
    if (flat) { const k = W * 0.88 / 3.4; motor = as('Engine', new THREE.Group()); motor.add(flat.g); flat.g.scale.setScalar(k); motor.position.set(0, 0, (L2 - 1.75 * k - 0.05) * (back ? -1 : 1)); if (back) motor.rotation.y = PI; g.add(motor); let th = 0; spin.push([{ rotation: { get x() { return th; }, set x(v) { th = v; if (motor.visible) flat.update(th * 2); } } }, 'x', 0.35]); motor.traverse(q => { if (q.isMesh) q.userData.partName = 'Engine'; }); }
    else if (/^(bd5|spirit|r22|r44)$/.test(id)) { motor = as('Engine', new THREE.Group()); const d = deepEngine({ id }); d.set(0); d.g.position.y = 0; motor.add(d.g); const b = new THREE.Box3().setFromObject(d.g), q = b.getSize(V(0, 0, 0)), k = Math.min(1, W * 0.95 / Math.max(q.x, q.y)); d.g.scale.setScalar(k); motor.position.set(0, heli ? -0.15 : 0, heli ? -0.75 : id === 'spirit' ? L2 - q.z * k * 0.7 : -L * 0.12); g.add(motor); motor.traverse(o => { if (o.isMesh) o.userData.partName = 'Engine'; delete o.userData.part; }); motor.userData.part = 'Engine'; }
    const all = new THREE.Box3(), c = V(0, 0, 0), inv = new THREE.Matrix4(), p0 = g.position.y; g.updateWorldMatrix(true, true); inv.copy(g.matrixWorld).invert();
    pieces = [];
    for (const o of g.children) { const n = o.userData.part; if (!n) continue; const b = new THREE.Box3().setFromObject(o).applyMatrix4(inv); if (b.isEmpty()) continue; b.getCenter(c); if (n === 'Body') all.union(b);
      const x = c.x, z = c.z, sx = Math.abs(x) < 0.02 * span ? 0 : Math.sign(x), e = V(0, 0, 0), wingEng = !heli && Math.abs(x) > 0.13 * span, S1 = 0.2 * span;
      pieces.push({ o, n, x, y: c.y, z, sx, e, wingEng, S1, at: o.position.clone(), c: c.clone() }); }
    const hb = all.isEmpty() ? 1 : all.max.y - all.min.y, up = Math.max(hb * 1.15, L * 0.07);
    for (const q of pieces) { const { e, n, sx, z, wingEng, S1 } = q;
      if (/wing$/.test(n) && /^(Left|Right)/.test(n)) e.set(sx * S1, 0, 0); else if (/winglet/.test(n)) e.set(sx * S1 * 1.5, up * 0.3, 0); else if (n === 'Front wing') e.set(0, 0, L * 0.3);
      else if (n === 'Canopy' || n === 'Windshield') e.set(0, up * 2, 0); else if (/^Cockpit/.test(n)) e.set(0, up, 0);
      else if (n === 'Tail fin') e.set(sx * L * 0.08, L * 0.09, -L * 0.13); else if (n === 'Tailplane' || n === 'Tail') e.set(0, heli ? 0 : L * 0.02, -L * 0.24);
      else if (n === 'Engine' || n === 'Propeller') { const far = n === 'Propeller' ? L * 0.13 : 0; if (heli) e.set(sx * L * 0.12, up * 0.75, -L * 0.16); else if (wingEng) e.set(sx * S1, big && s.wing === 'low' ? -hb * 0.25 : 0, L * 0.13 + far); else if (q.o === motor && id === 'bd5') e.set(0, L * 0.22, -L * 0.2); else if (q.o === motor) e.set(0, back ? 0.05 : 0, L * (back ? -0.26 : 0.2)); else if (z > 0) e.set(0, 0, L * 0.24 + (far ? L * 0.13 : L * 0.02)); else e.set(sx * L * 0.1, sx ? 0 : L * 0.04, -L * 0.2 - far - (back && far ? L * 0.1 : 0)); }
      else if (n === 'Landing gear') e.set(sx * L * 0.03, -Math.max(up * 0.8, L * 0.07), 0);
      else if (n === 'Main rotor') e.set(0, up * 1.75, tilt2(z)); else if (n === 'Rotor mast') e.set(0, up * 1.0, tilt2(z)); else if (n === 'Tail rotor') e.set(L * 0.13, 0, -L * 0.16); else if (n === 'Fuel tank') e.set(sx * L * 0.1, 0, 0);
      else if (n === 'Upper wing') e.set(0, 1.6, 0); else if (n === 'Lower wing') e.set(0, -0.9, 0); else if (n === 'Struts and wires') e.set(0, 0.35, 0); else if (n === 'Elevator') e.set(0, 0, 1.8); else if (n === 'Rudder') e.set(0, 0, -1.8); else if (n === 'Pilot') e.set(-0.9, 0, 1.2); else if (n === 'Frame and skids') e.set(0, -2.1, 0); }
    if (id === 'flyer') for (const q of pieces) { if (q.n === 'Propeller') q.e.set(q.sx * 0.8, 0, -2.2); if (q.n === 'Engine') q.e.set(0.9, 0, 1.1); }
    const lift = id === 'flyer' ? 2.3 : Math.max(up * 0.8, L * 0.07) * 1.05;
    // one label per name: at the piece of that name farthest from the middle
    const tags = []; for (const n of new Set(pieces.map(q => q.n))) { const L1 = pieces.filter(q => q.n === n).sort((u, v) => u.o.id - v.o.id), q = n === 'Body' ? L1[0] : L1.reduce((u, v) => (v.c.lengthSq() > u.c.lengthSq() ? v : u)); tags.push([n, q.c.clone().sub(q.at).toArray(), q]); }
    const holder = tags.map(([n, d, q]) => { const o = new THREE.Object3D(); o.position.copy(q.c); g.add(o); q.tag = o; return [n, [0, 0, 0], o]; });
    // one level deeper: open a wing or a tail part. Everything else steps aside until `shut`.
    let open = null; const shut = () => { if (!open) return; open.d.release?.(g); for (const [o, v] of open.was) o.visible = v; g.remove(open.d.g); freeModel(open.d.g, true); open = null; };
    const body = () => {
      const { rows: R0, holes } = inner.Body, C = inner.C, nose = !heli && s.eng === 'nose' && !(a.eng.n > 1), push = !heli && s.eng === 'pusher'; for (const q of pieces) q.o.position.copy(q.at); g.updateWorldMatrix(true, true);
      const D = section(densifyStations(R0.map(r => [...r, 2, 2].slice(0, 7)), 5)), of = re => pieces.filter(q => re.test(q.n)).map(q => q.o), cl = s.body === 'cabin' ? (L > 9 && id !== 'spirit' ? 0.2 : 0.18) : s.body === 'fighter' ? 0.24 : 0.2; D.half = Math.max(...R0.map(r => r[2])); D.high = Math.max(...R0.map(r => r[3] + r[4]));
      const zTop = R0[0][0], end = C?.end ?? zTop - 0.5 * L;   // (a helicopter's body is shorter than its rotor)
      return deepBody({ id, big, heli, D, L2: zTop, zF: nose ? zTop - cl * L : null, rearEng: push ? zTop - 0.76 * L : null, skins: of(/^Body$/), seats: of(/^Cockpit/), tops: of(/^(Canopy|Windshield)$/), holes, zp: C?.zp ?? zTop - 0.3 * L, end, back: big ? (C?.zB ?? -L2 + 3) - 0.5 : end - 0.05, floor: C?.floor, deck: inner.deck, wing: ['parasol', 'biplane'].includes(s.wing) || heli ? null : inner.wing?.at, zr: inner.zr, inv: g.matrixWorld.clone().invert() });
    };
    // a gear leg or the pilot's place: shown on its own, just above the hangar floor
    const alone = d => { if (!d) return null; open = { d, was: pieces.map(p => [p.o, p.o.visible]) }; for (const [o] of open.was) o.visible = false; g.add(d.g); d.set(1); g.updateWorldMatrix(true, true); d.rise = 0.12 - new THREE.Box3().setFromObject(d.g).min.y; return d; };
    const jet = /^turbo(fan|jet)$/.test(a.eng.type), glider = !a.eng.n;
    const deep = n => { shut(); if (n === 'Engine') return opensEngine(id) ? alone(deepEngine({ id })) : null; if (/^Propeller$|rotor/i.test(n)) { const t = n === 'Tail rotor' && inner.tail; return opensRotor(id, n) ? alone(deepRotor({ id, name: n, n: t ? t.n : s.blades || 2, r: t ? t.r : n === 'Propeller' ? pr : span / 2 })) : null; } if (n === 'Landing gear') return inner.gear ? alone(deepGear({ id, jet, ...inner.gear })) : null; if (/^Cockpit/.test(n)) { g.updateWorldMatrix(true, true); return alone(deepPanel({ id, glider, heli, deck: big && !heli, src: pieces.filter(q => q.n === n).map(q => q.o), inv: g.matrixWorld.clone().invert() })); } if (n === 'Body') { if (!inner.Body || !opensBody(id)) return null; const was = pieces.map(p => [p.o, p.o.visible]), d = body(), mine = new Set(); d.g.traverse(o => mine.add(o)); open = { d, was }; for (const [o] of was) if (!mine.has(o)) o.visible = false; g.add(d.g); d.kind = 'body';
        d.set(1); g.updateWorldMatrix(true, true); d.rise = Math.max(0, 0.12 - new THREE.Box3().setFromObject(d.g).min.y); return d; }   // nothing below the hangar floor
      const q = inner[/wing$/.test(n) ? 'wing' : n]; if (!q || !opens(id, n)) return null; const sk = q.skin.clone(); sk.side = THREE.DoubleSide;
      const d = deepPart({ ...q, id, big, jet: big && /jet/.test(a.group), sides: q.kind === 'wing' ? [n[0] === 'L' ? 1 : -1] : q.kind === 'fin' ? [1] : [1, -1], skin: sk }); if (q.kind === 'fin') d.g.rotation.z = PI / 2;
      open = { d, was: pieces.map(p => [p.o, p.o.visible]) }; for (const [o] of open.was) o.visible = false; g.add(d.g); d.kind = q.kind; return d; };
    return { tags: holder, names: tags.map(t => t[0]), deep, shut, gear: inner.gear && { id, jet, ...inner.gear }, who: { id, glider, heli, deck: big && !heli }, opens: n => n === 'Engine' ? opensEngine(id) : /^Propeller$|rotor/i.test(n) ? opensRotor(id, n) : n === 'Landing gear' ? !!inner.gear : /^Cockpit/.test(n) ? hollow : (n === 'Body' ? opensBody(id) : opens(id, n)) && !!inner[/wing$/.test(n) ? 'wing' : n], set(k, hot = '', bump = 0) { g.position.y = p0 + lift * k; if (motor) motor.visible = k > 0.01; for (const q of pieces) { const f = k * (q.n === hot ? 1 + bump * 0.22 : 1); q.o.position.copy(q.at).addScaledVector(q.e, f); if (q.tag) q.tag.position.copy(q.c).addScaledVector(q.e, f); } } };
  }
  const tilt2 = z => (Math.abs(z) > L * 0.2 ? Math.sign(z) * L * 0.08 : 0);     // (two rotors move away from each other)

  // stand on the ground
  const out = new THREE.Group(); out.add(g); if (g.userData.pitch) g.rotation.x = -g.userData.pitch;
  out.updateMatrixWorld(true); let low = 1e9; if (g.userData.pitch) { for (const [y, z] of feet) low = Math.min(low, y * Math.cos(g.rotation.x) - z * Math.sin(g.rotation.x)); } else for (const [y] of feet) low = Math.min(low, y);
  g.position.y = Number.isFinite(low) ? -low : 0;
  return { g: out, takeApart, spin, seat, rooms, gear, doors: doors.length ? k => doors.forEach(f => f(k)) : null, size: { L: a.len, span: a.span, h: a.height || L * 0.3 } };
}

// A person, 1.75 m tall: the best ruler there is.
// A ground crew member, 1.78 m, for the scale: vest with reflecting bands, ear defenders, a hand on the hip.
export function person(col = 0xf1ab15) {
  const g = new THREE.Group(), v = mat(col, { r: 0.75, m: 0 }), d = mat(0x262a33, { r: 0.9, m: 0 }), sh = mat(0x39414f, { r: 0.9, m: 0 }), k = mat(0x8a5f43, { r: 0.6, m: 0 }), b = mat(0x15161a, { r: 0.6, m: 0 }), w = mat(0xdfe3e8, { r: 0.3, m: 0.3 }), N = 22;
  // limbs and body: smooth tubes through [x, y, z, half width, half depth]
  const tube = (rows, m) => { const c = new THREE.CatmullRomCurve3(rows.map(r => V(r[0], r[1], r[2]))), rings = []; for (let i = 0; i <= 18; i++) { const t = i / 18, f = t * (rows.length - 1), a = Math.min(rows.length - 2, Math.floor(f)), q = f - a, e = q * q * (3 - 2 * q), p = c.getPoint(t), rx = lerp(rows[a][3], rows[a + 1][3], e), rz = lerp(rows[a][4], rows[a + 1][4], e); rings.push(Array.from({ length: N }, (_, j) => { const u = j / N * 2 * PI; return [p.x + Math.cos(u) * rx, p.y, p.z + Math.sin(u) * rz]; })); } return mesh(g, loftRings(rings, { flip: rows[0][1] > rows.at(-1)[1] }), m); };
  for (const s of [-1, 1]) {
    tube([[s * 0.12, 0.07, -0.01, 0.055, 0.06], [s * 0.115, 0.3, -0.012, 0.062, 0.068], [s * 0.105, 0.5, 0.008, 0.066, 0.07], [s * 0.092, 0.74, 0.002, 0.08, 0.084], [s * 0.075, 0.9, 0, 0.072, 0.07]], d);
    const boot = mesh(g, new THREE.SphereGeometry(1, 18, 12, 0, 2 * PI, 0, PI / 2), b, s * 0.125, 0, 0.045); boot.scale.set(0.055, 0.1, 0.145); boot.rotation.y = s * 0.15;
  }
  tube([[0, 0.86, 0, 0.165, 0.115], [0, 1.0, 0, 0.158, 0.108], [0, 1.14, 0.006, 0.165, 0.112], [0, 1.3, 0.008, 0.195, 0.122], [0, 1.42, 0, 0.17, 0.1], [0, 1.475, -0.004, 0.07, 0.062]], v);
  for (const y of [1.03, 1.13]) { const t = mesh(g, new THREE.CylinderGeometry(1, 1, 0.035, 30, 1, true), w, 0, y, 0.004); t.scale.set(0.169, 1, 0.117); }
  tube([[0.205, 1.385, 0, 0.062, 0.066], [0.27, 1.25, -0.02, 0.05, 0.054], [0.33, 1.13, -0.035, 0.043, 0.047], [0.27, 1.05, 0.03, 0.036, 0.04], [0.19, 0.985, 0.075, 0.032, 0.036]], sh);           // one hand on the hip
  tube([[-0.205, 1.385, 0, 0.062, 0.066], [-0.245, 1.24, 0, 0.05, 0.054], [-0.268, 1.1, 0.005, 0.043, 0.047], [-0.28, 0.97, 0.03, 0.036, 0.04], [-0.285, 0.86, 0.06, 0.031, 0.034]], sh);
  for (const [x, y, z] of [[0.17, 0.965, 0.085], [-0.286, 0.8, 0.073]]) mesh(g, new THREE.SphereGeometry(1, 14, 10), k, x, y, z).scale.set(0.032, 0.052, 0.042);
  tube([[0, 1.45, -0.004, 0.056, 0.056], [0, 1.57, 0.012, 0.05, 0.052]], k);
  tube([[0, 1.535, 0.022, 0.03, 0.034], [0, 1.57, 0.018, 0.06, 0.07], [0, 1.64, 0.008, 0.074, 0.092], [0, 1.71, 0, 0.074, 0.094], [0, 1.77, -0.004, 0.035, 0.045]], k); mesh(g, new THREE.SphereGeometry(1, 10, 8), k, 0, 1.635, 0.102).scale.set(0.012, 0.022, 0.018);
  const cap = mesh(g, new THREE.SphereGeometry(1, 24, 12, 0, 2 * PI, 0, PI / 2), b, 0, 1.685, -0.004); cap.scale.set(0.083, 0.105, 0.102); const peak = mesh(g, new THREE.CylinderGeometry(1, 1, 0.01, 22), b, 0, 1.692, 0.1); peak.scale.set(0.066, 1, 0.062); peak.rotation.x = 0.16;
  for (const s of [-1, 1]) { const e = mesh(g, new THREE.CylinderGeometry(0.034, 0.03, 0.03, 18), v, s * 0.088, 1.65, 0); e.rotation.z = -s * PI / 2; }
  const band = mesh(g, new THREE.TorusGeometry(0.098, 0.007, 8, 28, PI), v, 0, 1.68, 0); band.scale.y = 1.22; return g;
}
export function freeModel(o, keepMaps = false) { o.traverse(x => { if (x.isMesh) { x.geometry.dispose(); if (!keepMaps) for (const k of ['map', 'roughnessMap', 'alphaMap', 'emissiveMap']) x.material[k]?.dispose(); x.material.dispose(); if (x.isInstancedMesh) x.dispose(); } }); }

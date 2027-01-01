// airframe-guide.js — build the foam-board airframe step by step in 3D: score, fold, glue, join.
// openAirframeGuide('q400'). Every size is the cut plan's (js/sketch.js, q400-*): x = mm from the nose tip.
// World: cm, nose +z, up +y, left wing +x (as js/q400-model.js); z = 80 - x/10, the body's top line is y = 19.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { trainer } from './airframe-trainers.js';

export const DIM = { dia: 135, foam: 5, len: 1640, cut1: 400, cut2: 1000, tailDia: 40, nose: [[25, 62], [60, 92], [110, 120], [170, 135]],
  root: 175, tip: 90, straight: 260, span: 1420, airfoil: '4415', wingX: 653, cg: 48, nacelleY: 220, nacelleW: 56 };
const D = DIM, K = Math.tan(Math.PI / 8), DEG = Math.PI / 180, TOP = 19, AX = TOP - D.dia / 20, FLOOR = AX - D.dia / 20, Z = x => 80 - x / 10;
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = k => 1 - (1 - k) ** 3;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- geometry
const M = (c, r = 0.8, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, side: THREE.DoubleSide, flatShading: true });
const C = { foam: 0xe9e6de, in: 0xd8d2c4, ply: 0xc4945a, carbon: 0x22252b, steel: 0xb9bfc8, servo: 0x2f62c9, black: 0x1c1e23, red: 0xd63a33, yel: 0xf1ab15, pcb: 0x2f6b45 };
const mesh = (geo, color, r, m) => { const o = new THREE.Mesh(geo, M(color, r, m)); o.castShadow = o.receiveShadow = true; return o; };
const soft = o => { o.material.flatShading = false; return o; };
const grp = (...os) => { const g = new THREE.Group(); g.add(...os); return g; };
const boxAt = (w, h, d, c, x, y, z, r) => { const o = mesh(new THREE.BoxGeometry(w, h, d), c, r); o.position.set(x, y, z); return o; };
const rodAt = (a, b, r, c, m = 0.2) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), o = soft(mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 18), c, 0.4, m)); o.position.copy(A).add(B).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); return o; };
const wireAt = (pts, r, c) => soft(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 40, r, 7), c, 0.5));
// a flat part: outline (and holes) in the plane given by axes a, b, thickness along n, starting at o
function plate(pts, th, c, o, a, b, n, holes = []) {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p)));
  for (const [x, y, r] of holes) { const h = new THREE.Path(); h.absarc(x, y, r, 0, 7, true); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false, curveSegments: 28 }), v = k => new THREE.Vector3(...k);
  g.applyMatrix4(new THREE.Matrix4().makeBasis(v(a), v(b), v(n)).setPosition(...o)); return mesh(g, c);
}
const X1 = [1, 0, 0], Y1 = [0, 1, 0], Z1 = [0, 0, 1], BACK = [0, 0, -1];
const octagon = d => { const r = d / 2, k = r * K; return [[-k, -r], [k, -r], [r, -k], [r, k], [k, r], [-k, r], [-r, k], [-r, -k]]; };
const former = (x, across, hole, yc = AX) => plate(octagon(across / 10), 0.5, C.in, [0, yc, Z(x) - 0.25], X1, Y1, Z1, hole ? [[0, 0, hole / 20]] : []);
const side = (poly, x0, th, c = C.foam) => plate(poly.map(([x, y]) => [Z(x), y]), th, c, [x0, 0, 0], Z1, Y1, X1);        // outline in (x mm, height cm), seen from the side
const level = (poly, y, th, c = C.foam) => plate(poly.map(([s, x]) => [s, Z(x)]), th, c, [0, y, 0], X1, Z1, Y1);          // outline in (sideways cm, x mm), seen from above

// Half of the octagon skin: five strips between the top and the belly seam. fold 0 = flat sheet on the table (inside up),
// 1 = folded; roll 0 = lying on its side wall, 1 = upright. Openings near the top seam come out as separate pieces.
function halfSkin(st, sx, { petal = false, cuts = [], only = null, table = 17 } = {}) {
  const at = (s, k, u, inner, fold, roll) => {                // u = -1 or 1 (edge of the strip) or a width in cm from the seam
    const big = (petal ? D.dia : s.d) / 10, W = big * K, hw = s.d / 20 * K, B = lerp(-180, -90, roll), ang = q => (B + 45 * (2 - q) * fold) * DEG;
    const dir = q => [Math.cos(ang(q)), Math.sin(ang(q))]; let x = 0, y = 0;                 // from the middle of strip 2 to the middle of strip k
    const mv = (q, l) => { const d = dir(q); x += d[0] * l; y += d[1] * l; };
    if (k < 2) { mv(2, -W / 2); if (k === 1) mv(1, -W / 2); else { mv(1, -W); mv(0, -W / 2); } } else if (k > 2) { mv(2, W / 2); if (k === 3) mv(3, W / 2); else { mv(3, W); mv(4, W / 2); } }
    const d = dir(k), n = [Math.sin(ang(k)), -Math.cos(ang(k))], inset = petal ? (D.dia - s.d) / 20 * fold : 0;
    let lat = u === -1 ? (k === 0 ? 0 : -hw) : u === 1 ? (k === 4 ? 0 : hw) : Math.min(u.cm, hw);
    if (inner && !(k === 0 && u !== 1) && !(k === 4 && u === 1)) lat -= Math.sign(lat) * 0.5 * K * fold;
    const off = inset + (inner ? D.foam / 10 : 0), cx = lerp(table, big / 2, roll), cy = lerp(FLOOR, TOP - big / 2, roll);
    return [sx * (cx + x + d[0] * lat + n[0] * off), cy + y + d[1] * lat + n[1] * off, Z(lerp(s.xf ?? s.x, s.x, fold))];
  };
  const hex = []; for (let i = 0; i < st.length - 1; i++) for (let k = 0; k < 5; k++) {
    const cut = k === 0 && cuts.find(c => st[i].x >= c.x0 - 1 && st[i + 1].x <= c.x1 + 1);
    if (only) { if (cut === only) hex.push([i, k, -1, { cm: cut.w }]); } else hex.push([i, k, cut ? { cm: cut.w } : -1, 1]);
  }
  const Q = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]], arr = new Float32Array(hex.length * 36 * 3), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const o = mesh(geo, C.foam), red = new THREE.BufferGeometry(), rp = new Float32Array((st.length - 1) * 4 * 6); red.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  if (!only) { const l = new THREE.LineSegments(red, new THREE.LineBasicMaterial({ color: 0xd8463c })); l.frustumCulled = false; o.add(l); }   // the scored lines, inside
  const set = (fold, roll) => {
    if (!only) for (let i = 0, n = 0; i < st.length - 1; i++) for (let k = 0; k < 4; k++) for (const s of [st[i], st[i + 1]]) { const p = at(s, k, 1, true, fold, roll), q = at(s, k + 1, -1, true, fold, roll); for (let a = 0; a < 3; a++) rp[n++] = (p[a] + q[a]) / 2 + (a === 1 ? 0.03 * (1 - fold) : 0); }
    red.attributes.position.needsUpdate = true;
    let n = 0; for (const [i, k, a, b] of hex) { const v = []; for (const inner of [false, true]) for (const s of [st[i], st[i + 1]]) for (const u of [a, b]) v.push(at(s, k, u, inner, fold, roll));
      for (const q of Q) for (const j of [0, 1, 2, 0, 2, 3]) { arr.set(v[q[j]], n); n += 3; } }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.computeBoundingBox();
  };
  set(0, 0); o.userData.set = set; return o;
}

// ---- wing. wingKit(w) gives the same tools for any wing: w = { chord, le, dih, foil, wy } in cm
const chord = s => (s <= D.straight / 10 ? D.root : D.root - (D.root - D.tip) * (s * 10 - D.straight) / (D.span / 2 - D.straight)) / 10;
const le = s => Z(D.wingX) - 0.3 * (D.root / 10 - chord(s)), dih = s => Math.max(0, s - D.straight / 10) * Math.tan(2.5 * DEG);
const foil = (() => { const m = +D.airfoil[0] / 100, p = +D.airfoil[1] / 10, t = +D.airfoil.slice(2) / 100;
  return x => { const th = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4), c = x < p ? m / (p * p) * (2 * p * x - x * x) : m / (1 - p) ** 2 * (1 - 2 * p + 2 * p * x - x * x); return [c + th, c - th]; }; })();
const N = 26, xs = Array.from({ length: N + 1 }, (_, i) => 0.5 * (1 - Math.cos(Math.PI * i / N)));
const LOW = Math.min(...xs.map(x => foil(x)[1])), WY = TOP - LOW * D.root / 10;                       // the wing's belly rests on the body's top line
const mid = x => (foil(x)[0] + foil(x)[1]) / 2;
export function wingKit({ chord, le, dih, foil, wy: WY }) {
const mid = x => (foil(x)[0] + foil(x)[1]) / 2;
// the skin as one sheet: bottom rear edge → leading edge → top rear edge; close 0 = flat, 1 = round the ribs
const SHEET = [...xs.slice().reverse().map(x => [x, foil(x)[1]]), ...xs.slice(1).map(x => [x, foil(x)[0]])];
function wingSkin(sts, sx, keep = () => true) {
  const geo = new THREE.BufferGeometry(), idx = SHEET.map((_, i) => i).filter(i => keep(SHEET[i][0], i < N)), n = idx.length, R = sts.length, pos = new Float32Array(R * n * 2 * 3), id = [];
  const turn = []; for (let i = 0, a0 = 0; i < SHEET.length - 1; i++) { let a = Math.atan2(SHEET[i + 1][1] - SHEET[i][1], SHEET[i][0] - SHEET[i + 1][0]); while (i && a - a0 < -1) a += 2 * Math.PI; turn.push(a); a0 = a; }
  const q = (a, b, c, d) => id.push(a, b, c, a, c, d), P = (r, i, k) => (r * n + i) * 2 + k;
  for (let r = 0; r < R - 1; r++) for (let i = 0; i < n - 1; i++) { if (idx[i + 1] !== idx[i] + 1) continue; for (const k of [0, 1]) q(P(r, i, k), P(r + 1, i, k), P(r + 1, i + 1, k), P(r, i + 1, k)); }
  for (const r of [0, R - 1]) for (let i = 0; i < n - 1; i++) if (idx[i + 1] === idx[i] + 1) q(P(r, i, 0), P(r, i + 1, 0), P(r, i + 1, 1), P(r, i, 1));
  for (let r = 0; r < R - 1; r++) for (let i = 0; i < n; i++) if (idx[i - 1] !== idx[i] - 1 || idx[i + 1] !== idx[i] + 1) q(P(r, i, 0), P(r + 1, i, 0), P(r + 1, i, 1), P(r, i, 1));
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(id);
  const o = soft(mesh(geo, C.foam)), set = close => {
    const flat = Math.atan2(SHEET[N][1] - SHEET[0][1], 1), pts = [[0, 0]], an = [];
    for (let i = 0; i < SHEET.length - 1; i++) { const a = lerp(flat, turn[i], close), l = Math.hypot(SHEET[i + 1][0] - SHEET[i][0], SHEET[i + 1][1] - SHEET[i][1]); an.push(a); pts.push([pts[i][0] + Math.cos(a) * l, pts[i][1] + Math.sin(a) * l]); }
    sts.forEach((s, r) => { const c = chord(s), z0 = le(s) - c, y0 = WY + dih(s) + SHEET[0][1] * c;
      idx.forEach((i, j) => { const a = ((an[i - 1] ?? an[i]) + (an[i] ?? an[i - 1])) / 2, [f, h] = pts[i]; for (const k of [0, 1]) { const th = k ? 0.42 : 0; pos.set([sx * s, y0 + h * c + Math.cos(a) * th, z0 + f * c - Math.sin(a) * th], P(r, j, k) * 3); } }); });
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingBox(); geo.computeBoundingSphere();
  };
  set(1); o.userData.set = set; return o;
}
function rib(s, sx, th, c, holes = []) {
  const ch = chord(s), U = [], L = []; for (let x = 0.5; x <= ch - 0.4; x += 0.3) { const [u, d] = foil(x / ch).map(v => v * ch), a = u - 0.5, b = d + 0.5; if (a - b > 0.15) { U.push([x, a]); L.push([x, b]); } }
  return plate([...U, ...L.reverse()], th, c, [sx * s - th / 2, WY + dih(s), le(s)], BACK, Y1, X1, holes.map(([x, d]) => [x / 10, mid(x / 10 / ch) * ch, d / 20]));
}
return { wingSkin, rib, mid };
}
const { wingSkin, rib } = wingKit({ chord, le, dih, foil, wy: WY });
// turns about a hinge: p = point on it, ax = its direction
function hinged(o, p, ax) { const g = new THREE.Group(); g.position.set(...p); o.position.sub(g.position); g.add(o); const A = new THREE.Vector3(...ax).normalize(); g.userData.turn = a => g.quaternion.setFromAxisAngle(A, a); return g; }
const swing = (g, a = 0.35) => k => g.userData.turn(Math.sin(k * Math.PI * 4) * a * (1 - k * 0.999) ** 0.3);
const servo = (x, y, z, flat) => grp(boxAt(flat ? 2.3 : 1.2, flat ? 1.2 : 2.2, 2.2, C.servo, x, y, z, 0.4), boxAt(0.3, flat ? 0.3 : 0.5, 1.9, 0xf2f2f2, x, y + (flat ? -0.8 : 1.4), z, 0.5));

// ---------------------------------------------------------------- the Dash 8 Q400
const PLAN = { body: ['q400-body', 'Nose + tube'], aft: ['q400-aft', 'Tail cone + trays'], wing: ['q400-wing', 'Wing + ribs'], tail: ['q400-tail', 'T-tail + nacelles'] };
function q400(add, groups) {
  const S = [], step = s => S.push(s) - 1, list = a => `<ul class="sg-list">${a.map(x => `<li>${x}</li>`).join('')}</ul>`, both = f => [1, -1].forEach(f);
  const tube = [400, 420, 620, 695, 785, 1000].map(x => ({ x, d: D.dia })), hatch = { x0: 420, x1: 620, w: 2 }, hole = { x0: 695, x1: 785, w: 2 };
  const dT = x => D.dia - (D.dia - D.tailDia) * (x - 1000) / 640, aft = [1000, 1362, 1396, 1400, 1560, 1640].map(x => ({ x, d: dT(x) })), arms = { x0: 1362, x1: 1396, w: 0.7 }, slot = { x0: 1400, x1: 1560, w: 0.75 };
  const sl = [0]; D.nose.forEach((r, i) => { if (i) sl.push(sl[i - 1] + Math.hypot(r[0] - D.nose[i - 1][0], (r[1] - D.nose[i - 1][1]) / 2)); });
  const nose = [...D.nose.map(([x, d], i) => ({ x, d, xf: 170 - (sl[3] - sl[i]) })), { x: 400, d: D.dia }], inner = D.dia - 2 * D.foam;
  const body = { group: 'body' }, N3 = { group: 'nose' }, A3 = { group: 'aft' }, W3 = { group: 'wing' };
  let n;

  n = step({ phase: 'Prepare', title: 'Print, measure, weigh', show: ['table'], dir: [0.5, 1, 1.1], plans: ['body', 'aft', 'wing', 'tail'],
    text: 'Print all four cut plans at <b>100 %</b>, never "fit to page", and measure the 100 mm bar on each.<br><br>Weigh one sheet of your foam board and divide by its area. You want <b>250 g/m² or less</b>: a 50 × 70 cm sheet weighs 90 g or less. Above about 385 g/m² the plane passes 1.4 kg, the limit where you stop.', done: 'The bar is exactly 100 mm, and the weight is written on your plan.' });
  add(n, plate([[-35, -25], [35, -25], [35, 25], [-35, 25]], 0.5, C.foam, [0, FLOOR, 0], X1, BACK, Y1), { group: 'table', tag: 'Foam board, 5 mm', from: [0, 12, 0], till: n });
  add(n, grp(boxAt(30, 0.3, 3, C.yel, 0, FLOOR + 0.7, 18), boxAt(0.4, 0.5, 14, C.steel, 25, FLOOR + 0.8, 0)), { group: 'table', tag: 'Steel ruler + sharp knife', from: [0, 18, 0], till: n });

  n = step({ phase: 'Fuselage', title: 'Center tube: score and fold', show: ['body'], dir: [0.35, 0.75, 1], plans: ['body'],
    text: 'Two mirrored halves. On the red dashed lines cut <b>only the paper and half the foam</b>, on the inside. Fold each line <b>45°</b> over a table edge and put tape outside along the fold.<br><br>Each half now makes half an octagon, 600 mm long.', done: 'Both halves keep their shape and lie on the table without rocking.' });
  const T = {}; both(sx => { T[sx] = [null, hatch, hole].map(c => halfSkin(tube, sx, { cuts: [hatch, hole], only: c })); });
  both(sx => T[sx].forEach((o, i) => add(n, o, { ...body, tag: i || sx < 0 ? '' : 'Center tube, half', from: [0, 8, 0], anim: k => o.userData.set(k, 0), rest: () => o.userData.set(1, 0), till: i === 2 ? 7 : 99 })));

  n = step({ phase: 'Fuselage', title: 'Formers and trays into one half', show: ['body'], dir: [-1, 0.55, 0.7], plans: ['body', 'aft'],
    text: `Stand one half up. Glue in, square to the wall:${list(['<b>F2</b> and <b>F5</b> at the two ends', '<b>F3</b> at x 653 and <b>F4</b> at x 828: they carry the wing', 'two <b>plywood wing seats</b> under the top, behind F3 and in front of F4, nuts glued below', 'the <b>battery tray</b>, its top 23 mm below the middle, and the <b>flight controller tray</b> between F3 and F4'])}The tray sticks out at the front: it goes through the hole of F2 into the nose.`, done: 'A set square touches every former on two sides.' });
  T[1].forEach(o => add(n, o, { again: true, anim: k => o.userData.set(1, k), rest: () => o.userData.set(1, 1) }));
  for (const [x, nm, hl] of [[402.5, 'F2', 85], [653, 'F3', 85], [828, 'F4', 85], [997.5, 'F5', 85]]) add(n, former(x, inner, hl), { ...body, tag: nm, from: [-22, 0, 0] });
  for (const x of [681, 800]) add(n, boxAt(5, 0.3, 4, C.ply, 0, TOP - 0.65, Z(x)), { ...body, tag: x === 681 ? 'Plywood wing seats' : '', from: [-18, 0, 0] });
  add(n, boxAt(6.4, 0.5, 36, C.foam, 0, AX - 2.55, Z(465)), { ...body, tag: 'Battery tray', from: [-26, 0, 0] });
  add(n, boxAt(8.4, 0.5, 16.8, C.foam, 0, AX - 2.55, Z(740)), { ...body, tag: 'Flight controller tray', from: [-26, 0, 0] });

  n = step({ phase: 'Fuselage', title: 'Close the tube', show: ['body'], peek: true, dir: [-0.8, 0.5, 0.9], plans: ['body'],
    text: 'Glue on all former edges and both long seams. Bring the second half over and hold it with tape every 10 cm. The seams run along the <b>top</b> and the <b>belly</b>.<br><br>Look through it from one end before the glue sets: a twisted tube makes a plane that always turns.', done: 'Straight, no twist, seams closed.' });
  T[-1].forEach(o => add(n, o, { again: true, anim: k => o.userData.set(1, k), rest: () => o.userData.set(1, 1), tagged: 'Second half' }));

  n = step({ phase: 'Fuselage', title: 'Nose: pull the petals together', show: ['nose'], peek: true, dir: [0.9, 0.55, 1], plans: ['body', 'aft'],
    text: `Fold the straight part like the tube, then pull the front petals together with tape and glue the gaps.${list(['<b>F1</b> where the petals start (x 170), the other <b>F2</b> at the back', '<b>plywood nose gear plate</b> inside on the belly, x 110 to 190', 'the first 25 mm is a <b>foam block</b>, 62 mm across: sand it round last'])}`, done: 'Petals closed, and the nose looks the same from all four sides.' });
  const NS = {}; both(sx => { const o = NS[sx] = halfSkin(nose, sx, { petal: true, table: 15 }); add(n, o, { ...N3, tag: sx > 0 ? 'Nose halves' : '', from: [0, 6, 0], anim: k => o.userData.set(clamp(k / 0.5), clamp((k - 0.62) / 0.38)), rest: () => o.userData.set(1, 1), long: true }); });
  add(n, former(170, inner, 70), { ...N3, tag: 'F1', from: [0, 14, 0], late: 0.45 }); add(n, former(397.5, inner, 85), { ...N3, tag: 'F2', from: [0, 14, 0], late: 0.45 });
  add(n, boxAt(5, 0.3, 8, C.ply, 0, FLOOR + 0.85, Z(150)), { ...N3, tag: 'Nose gear plate', from: [0, 12, 0], late: 0.45 });
  const tip = soft(mesh(new THREE.SphereGeometry(3.1, 32, 18, 0, 7, 0, Math.PI / 2), C.foam)); tip.scale.set(1, 0.8, 1); tip.rotation.x = Math.PI / 2; tip.position.set(0, AX, Z(25)); add(n, tip, { ...N3, tag: 'Foam block', from: [0, 0, 14], late: 0.8 });

  n = step({ phase: 'Fuselage', title: 'Tail cone', show: ['aft'], peek: true, dir: [0.95, 0.5, -0.9], plans: ['aft'],
    text: `Same folding, but the sheet gets narrower. The <b>top edge stays level</b> with the tube; only the belly rises.${list(['<b>F5</b> at the front end', '<b>F6</b> at x 1340, in front of the two tail servos', '<b>F7</b> closes the end'])}`, done: 'Laid top down on the table, the whole top edge touches it.' });
  const AS = {}; both(sx => { AS[sx] = [null, arms, slot].map(c => halfSkin(aft, sx, { cuts: [arms, slot], only: c, table: 15 })); AS[sx].forEach((o, i) => add(n, o, { ...A3, tag: i || sx < 0 ? '' : 'Tail cone halves', from: [0, 6, 0], anim: k => o.userData.set(clamp(k / 0.5), clamp((k - 0.62) / 0.38)), rest: () => o.userData.set(1, 1), long: true, till: i ? 7 : 99 })); });
  for (const [x, d, hl, nm] of [[1002.5, inner, 85, 'F5'], [1340, dT(1340) - 10, 40, 'F6'], [1637, D.tailDia - 10, 0, 'F7']]) add(n, former(x, d, hl, TOP - dT(x) / 20), { ...A3, tag: nm, from: [0, 14, 0], late: 0.45 });

  n = step({ phase: 'Fuselage', title: 'Join the three sections', show: ['body', 'nose', 'aft'], dir: [1, 0.45, 0.35], join: true, plans: ['aft'],
    text: 'Dry first, then glue: <b>F2 to F2</b> and <b>F5 to F5</b>, each joint with two bamboo pins. Lay the body <b>top down</b> on a flat table: then the top line comes out straight by itself. Thin card collars go outside over both joints.', done: 'Sight along the top: straight within 3 mm over 1.6 m.' });
  for (const x of [400, 1000]) { add(n, plate(octagon(D.dia / 10 + 0.12), 4, 0xf7f5ef, [0, AX, Z(x) - 2], X1, Y1, Z1, [[0, 0, 6.3]]), { ...body, tag: x === 400 ? 'Card collars' : '', from: [0, 15, 0], late: 0.55 }); both(sx => add(n, rodAt([sx * 5.1, AX, Z(x) + 2], [sx * 5.1, AX, Z(x) - 2], 0.15, C.ply, 0), { ...body, from: [0, 0, 6] })); }

  n = step({ phase: 'Fuselage', title: 'Cut the openings', show: ['body', 'nose', 'aft'], all: true, dir: [0.9, 1.1, 0.25], plans: ['body', 'aft'],
    text: `All on the top line:${list(['<b>battery hatch</b>, x 420 to 620, 40 mm wide: keep the lid, tape is its hinge', '<b>under the wing</b>, x 695 to 785: room for wires and hands', '<b>servo arms</b>, x 1362 to 1396, and the <b>fin slot</b>, x 1400 to 1560, 15 mm wide'])}Also cut the small servo hatch on <b>one side</b> of the tail cone.`, done: 'The fin parts slide into the slot with light pressure.' });
  both(sx => { add(n, T[sx][1], { again: true, from: [0, 5, 0], anim: k => { T[sx][1].position.y = 6 * Math.sin(k * Math.PI); }, rest: () => { T[sx][1].position.y = 0; }, tagged: 'Battery hatch lid' }); for (const o of [T[sx][2], AS[sx][1], AS[sx][2]]) add(n, o, { again: true, anim: k => { o.position.y = 16 * k; o.visible = k < 0.97; }, rest: () => { o.visible = false; } }); });

  n = step({ phase: 'Tail', title: 'Tail servos and pushrod', show: ['aft'], dir: [1, 0.6, -0.5], plans: ['aft'],
    text: 'Two servos side by side at <b>x 1380</b>, arms up through the slot: one for the elevator, one for the rudder. Center both electrically first.<br><br>Hook the <b>elevator pushrod</b> on now (1.5 to 2 mm steel, about 25 cm): it runs up <b>inside</b> the fin. Extension wires about 80 cm, twisted, along the body.', done: 'Both arms move freely in the slot.' });
  const sv = add(n, servo(1.3, 16.6, Z(1380)), { ...A3, tag: 'Elevator servo', from: [12, 0, 0] }); add(n, servo(-1.3, 16.6, Z(1380)), { ...A3, tag: 'Rudder servo', from: [-12, 0, 0] });
  add(n, rodAt([0.3, 18.4, Z(1385)], [0, 40.4, Z(1602)], 0.09, C.steel, 0.9), { ...A3, tag: 'Elevator pushrod', from: [0, 16, 0], late: 0.4 });

  n = step({ phase: 'Tail', title: 'Fin: core and two skins', show: ['aft'], dir: [1, 0.35, -0.35], plans: ['tail'],
    text: 'Glue the <b>core frame</b> to the left skin with the pushrod inside. Bamboo stick along the front edge. Then the right skin. The tab goes into the slot, glued all round.<br><br>Cut the rudder free and hinge it with tape on one side.', done: 'From behind: the fin stands exactly upright. The pushrod slides freely.' });
  const F = p => p.map(([x, y]) => [x, TOP + y / 10]);
  add(n, side(F([[1352, 4], [1378, 35], [1503, 216], [1594, 216], [1558, 0], [1545, 0], [1578, 203], [1511, 203], [1392, 31], [1369, 4]]), -0.25, 0.5, C.in), { ...A3, tag: 'Core frame', from: [0, 16, 0] });
  both(sx => add(n, side(F([[1260, 0], [1305, 8], [1372, 35], [1498, 216], [1598, 216], [1562, 0], [1560, 0], [1560, -12], [1402, -12], [1402, 0]]), sx > 0 ? 0.25 : -0.75, 0.5), { ...A3, tag: sx > 0 ? 'Fin skins' : '', from: [sx * 16, 0, 0], late: 0.3 }));
  const hz = 80 - 156.2, rud = hinged(side(F([[1562, 0], [1598, 216], [1640, 216], [1622, 0]]), -0.75, 1.5), [0, TOP, hz], [0, 21.6, -3.6]); add(n, rud, { ...A3, tag: 'Rudder', from: [0, 0, -12], late: 0.5, play: swing(rud) });

  n = step({ phase: 'Tail', title: 'Tailplane on top', show: ['aft'], dir: [0.75, 0.55, -1], plans: ['tail'],
    text: '460 mm wide, flat on top of the fin: the T-tail. Glue it with a strip on each side, then measure from both tips to the nose: the same left and right.<br><br>Score the elevator line, bevel it and hinge it with tape on top. Connect the pushrod to its horn.', done: 'Level with the wing seats. The elevator moves through its whole range with no slack.' });
  add(n, level([[0, 1530], [23, 1550], [23, 1598], [-23, 1598], [-23, 1550]], TOP + 21.6, 0.5), { ...A3, tag: 'Tailplane', from: [0, 14, 0] });
  const ele = hinged(level([[-23, 1598], [23, 1598], [23, 1626], [0, 1630], [-23, 1626]], TOP + 21.6, 0.5), [0, TOP + 22.1, Z(1598)], X1); add(n, ele, { ...A3, tag: 'Elevator', from: [0, 0, -12], late: 0.4, play: swing(ele) });

  n = step({ phase: 'Wing', title: 'Three spars', show: ['wing'], dir: [0.15, 0.8, 1], floor: WY - 1.5, plans: ['wing'],
    text: `The spars carry the whole plane:${list(['middle: <b>520 mm</b>, 10 mm carbon tube (or a 12 mm hardwood dowel), level', 'outer: <b>2 × 310 mm</b>, 8 mm, from 190 to 500 mm out, just behind the middle one and <b>2.5° up</b>'])}Glue and bind each overlap with thread. Sand carbon before gluing, with a <b>mask</b>: the dust is harmful.`, done: 'Both outer spars rise by the same amount.' });
  const z1 = le(0) - 5.25, h1 = WY + mid(0.3) * 17.5, tn = Math.tan(2.5 * DEG); add(n, rodAt([-26, h1, z1], [26, h1, z1], 0.5, C.carbon), { ...W3, tag: 'Middle spar 520 mm', from: [0, 12, 0] });
  both(sx => add(n, rodAt([sx * 19, h1, le(0) - 6.3], [sx * 50, h1 + 24 * tn, le(0) - 6.3], 0.4, C.carbon), { ...W3, tag: sx > 0 ? 'Outer spars 310 mm' : '', from: [sx * 25, 6, 0], late: 0.3 }));

  n = step({ phase: 'Wing', title: 'Thread the ribs on', show: ['wing'], dir: [0.4, 0.7, 1], floor: WY - 1.5, plans: ['wing'],
    text: `From the middle outward:${list(['<b>A</b> foam, in the middle and at the body sides', '<b>B</b> plywood, at <b>195 and 245 mm</b>: the engines hang on these', '<b>C</b> 265, <b>D</b> 380, <b>E</b> 500 mm, <b>F</b> at the tip'])}All noses in one line, all square to the spar.`, done: 'Look along the wing from the tip: you see only the first rib.' });
  for (const s of [0, 6.75, -6.75]) add(n, rib(Math.abs(s), Math.sign(s) || 1, 0.5, C.in, [[52.5, 10]]), { ...W3, tag: s ? '' : 'Rib A', from: [0, 12, 0] });
  for (const [s, nm, th, c, hl] of [[19.5, 'Rib B, plywood', 0.3, C.ply, [[52.5, 10], [63, 8]]], [24.5, '', 0.3, C.ply, [[52.5, 10], [63, 8]]], [26.5, 'C', 0.5, C.in, [[62, 8]]], [38, 'D', 0.5, C.in, [[56, 8]]], [50, 'E', 0.5, C.in, []], [70.7, 'F', 0.5, C.in, []]]) both(sx => add(n, rib(s, sx, th, c, hl), { ...W3, tag: sx > 0 ? nm : '', from: [sx * 14, 8, 0] }));

  n = step({ phase: 'Wing', title: 'Wrap the skins round', show: ['wing'], dir: [0.45, 0.5, 1], floor: WY - 1.5, plans: ['wing'],
    text: 'Servo wires go in <b>now</b>. Score the leading edge inside. Glue the bottom to the ribs, then fold the top over, glue and weigh it down along the rear edge.<br><br>Middle panels first, flat on the table. Then the outer ones, with the tip packed up <b>20 mm</b>.', done: 'Both tips are equally high, and neither panel is twisted.' });
  const ail = (x, bottom) => x <= 0.735;
  both(sx => { for (const [a, late, keep] of [[[0, 13, 26], 0, null], [[26, 36, 47], 0.3, null], [[47, 58, 68.2], 0.3, 'cut'], [[68.2, 71], 0.3, null]]) {
    if (keep) { const o = wingSkin(a, sx, ail); add(n, o, { ...W3, from: [0, -4, 0], late, anim: k => o.userData.set(k), rest: () => o.userData.set(1) }); const r = wingSkin(a, sx, x => x >= 0.73); add(n, r, { ...W3, from: [0, 0, 0], late: 0.85, till: n }); }
    else { const o = wingSkin(a, sx); add(n, o, { ...W3, tag: sx > 0 && !late ? 'Middle skins' : sx > 0 && a[2] === 47 ? 'Outer skins' : '', from: [0, -4, 0], late, anim: k => o.userData.set(k), rest: () => o.userData.set(1) }); } } });

  n = step({ phase: 'Wing', title: 'Ailerons and their servos', show: ['wing'], dir: [0.9, 0.7, -1], floor: WY - 1.5, focusSide: true, plans: ['wing'],
    text: 'Cut them free from <b>470 to 682 mm</b> out, the last 27 % of the wing. Bevel the front edge underneath and hinge with tape on <b>top</b>.<br><br>One servo per side, 570 mm out, in a <b>23 × 12.5 mm</b> pocket from below. Both share GPIO 25 and move opposite ways by themselves.', done: 'Each aileron swings with one finger and comes back to the middle.' });
  both(sx => { const p = s => [sx * s, WY + dih(s) + foil(0.73)[0] * chord(s), le(s) - 0.73 * chord(s)], a = p(47), b = p(68.2), h = hinged(wingSkin([47, 58, 68.2], sx, x => x >= 0.73), a, b.map((v, i) => v - a[i]));
    add(n, h, { ...W3, tag: sx > 0 ? 'Aileron' : '', from: [0, 2, -9], play: swing(h, sx * 0.3) }); const s = servo(0, 0, 0, true); s.position.set(sx * 57, WY + dih(57) + foil(0.5)[1] * chord(57) + 0.75, le(57) - 0.5 * chord(57)); add(n, s, { ...W3, tag: sx > 0 ? 'Aileron servo (from below)' : '', from: [0, -10, 0], late: 0.3 }); });

  n = step({ phase: 'Wing', title: 'Nacelles and plywood firewalls', show: ['wing', 'nac'], dir: [0.7, 0.3, 1], floor: 13.6, plans: ['tail'],
    text: `Centers exactly <b>220 mm</b> from the middle of the wing:${list(['sides glued to the two plywood ribs B', '<b>firewall 46 × 46 mm</b>, 3 mm plywood, square to the wing; drill the motor holes first', '<b>gear rib</b> at x 765, with the 3 mm wire leg sewn on and glued'])}No side thrust: both motors point straight ahead.`, done: 'A ruler across both firewalls touches both flat. 440 mm between the shafts.' });
  const NP = [[545, 20.5], [650, 20.5], [656, 19], [830, 19], [965, 18.8], [965, 18], [910, 16], [830, 14.6], [740, 14.2], [610, 14.2], [545, 16]], EX = D.nacelleY / 10, EY = 18.2;
  both(sx => { const X = sx * EX, G = { group: 'nac' };
    for (const k of [-1, 1]) add(n, side(NP, X + (k > 0 ? 2.3 : -2.8), 0.5), { ...G, tag: sx > 0 && k > 0 ? 'Nacelle side' : '', from: [k * 12, -4, 0] });
    add(n, boxAt(4.6, 4.6, 0.3, C.ply, X, EY - 0.3, Z(588)), { ...G, tag: sx > 0 ? 'Firewall' : '', from: [0, -12, 4], late: 0.3 }); add(n, boxAt(4.6, 4, 0.3, C.ply, X, 16.7, Z(765)), { ...G, tag: sx > 0 ? 'Gear rib' : '', from: [0, -12, 0], late: 0.3 });
    add(n, grp(rodAt([X, 18, Z(767)], [X, 6, Z(762)], 0.15, C.steel, 0.9), rodAt([X, 6, Z(762)], [X, 2.45, Z(753)], 0.15, C.steel, 0.9), rodAt([X - 1.7, 2.45, Z(753)], [X + 1.7, 2.45, Z(753)], 0.15, C.steel, 0.9)), { group: 'gear', from: [0, -12, 0] }); });

  n = step({ phase: 'Wing', title: 'Close the nacelles, leave air holes', show: ['wing', 'nac'], dir: [0.6, -0.15, 1], floor: null, plans: ['tail'],
    text: 'The bottom goes between the sides, bent at the scored lines, with a slot for the wheel leg. The short top in front only <b>lifts off</b>: the speed controller sits below it.<br><br>Leave the front and the rear end open. Air must come in at the motor and go out behind, or the speed controller overheats.', done: 'You can look through the nacelle from front to back.' });
  both(sx => { const X = sx * EX, L = [[590, 15], [612, 14.25], [740, 14.25], [830, 14.65], [910, 16.05], [960, 18]]; add(n, side([...L.map(([x, y]) => [x, y]), ...L.slice().reverse().map(([x, y]) => [x, y + 0.5])], X - 2.3, 4.6, C.in), { group: 'nac', tag: sx > 0 ? 'Nacelle bottom' : '', from: [0, -12, 0] }); add(n, boxAt(4.6, 0.5, 6.2, C.foam, X, 20.2, Z(617)), { group: 'nac', tag: sx > 0 ? 'Top, lifts off' : '', from: [0, 10, 0], late: 0.3 }); });

  n = step({ phase: 'Wing', title: 'Load test, before it ever flies', show: ['wing', 'nac', 'test'], dir: [0.15, 0.22, 1], floor: 0,
    text: 'Put the wing on two soft supports, each <b>32 cm</b> from the middle. Hang <b>3.6 kg</b> from the middle, slowly: water bottles in a bag. That is three times the weight of the plane, as in a hard turn.<br><br>Hold it for a minute. Keep your feet away.', done: 'It bends evenly, nothing cracks, and it springs back straight. Creaks or stays bent? Stronger spar first.' });
  both(sx => add(n, grp(boxAt(5, 16.5, 12, C.ply, sx * 32, 8.25, le(32) - 6), boxAt(5.4, 1.8, 12, 0x555a63, sx * 32, 17.4, le(32) - 6)), { group: 'test', tag: sx > 0 ? 'Soft support, 32 cm out' : '', from: [0, -16, 0], till: n }));
  add(n, grp(wireAt([[0, 20, z1], [0, 14, z1], [0, 10.5, z1]], 0.2, C.black), ...[-2.3, 2.3].map(x => { const o = soft(mesh(new THREE.CylinderGeometry(2.1, 2.1, 8, 24), 0x6fa8d8, 0.2)); o.position.set(x, 5.2, z1); return o; })), { group: 'test', tag: '3.6 kg of water', from: [0, -8, 0], late: 0.4, till: n });

  n = step({ phase: 'Together', title: 'Wing on the body', show: ['body', 'nose', 'aft', 'wing', 'nac'], dir: [0.75, 0.7, 1], floor: null, wingDown: true,
    text: 'The wing rests on the top flat, its front edge over <b>F3</b> (x 653). Two <b>M4 nylon bolts</b> go through the plywood seats: in a crash they break before the wing does.<br><br>Before drilling, measure from each wing tip to the tail: <b>the same on both sides</b>. Look from behind: wing and tailplane level with each other.', done: 'Equal distances, both level, and the wing comes off with two bolts.' });
  for (const x of [681, 800]) add(n, grp(rodAt([0, TOP - 1.4, Z(x)], [0, TOP + 2.9, Z(x)], 0.2, 0xf4f4f4), rodAt([0, TOP + 2.7, Z(x)], [0, TOP + 3, Z(x)], 0.45, 0xf4f4f4)), { group: 'body', tag: x === 681 ? 'M4 nylon bolts' : '', from: [0, 14, 0], late: 0.55 });

  n = step({ phase: 'Together', title: 'Wheels and nose gear', show: ['body', 'nose', 'aft', 'wing', 'nac', 'gear'], dir: [0.9, 0.18, 1], floor: 0, plans: ['aft'],
    text: 'Main wheels about <b>50 mm behind</b> the balance point: closer, and it sits on its tail; farther, and it won\'t lift its nose.<br><br>Nose leg through the plywood plate at <b>x 145</b>, its servo right behind. It shares the rudder\'s signal through a Y-lead. Use the <b>inner</b> hole of the servo arm: the wheel turns less than the rudder.', done: 'It stands level, rolls straight for 3 m, and the nose wheel is straight when the rudder is.' });
  const wheel = (x, y, z, r) => { const t = soft(mesh(new THREE.TorusGeometry(r * 0.7, r * 0.3, 14, 30), C.black, 0.9)), h = soft(mesh(new THREE.CylinderGeometry(r * 0.48, r * 0.48, r * 0.4, 20), 0xdfe3e8, 0.4)); t.rotation.y = h.rotation.z = Math.PI / 2; const g = grp(t, h); g.position.set(x, y, z); return g; };
  both(sx => add(n, grp(wheel(sx * EX - 1.5, 2.45, Z(753), 2.45), wheel(sx * EX + 1.5, 2.45, Z(753), 2.45)), { group: 'gear', tag: sx > 0 ? 'Main wheels' : '', from: [sx * 12, 0, 0] }));
  add(n, grp(rodAt([0, 7.4, Z(145)], [0, 1.65, Z(140)], 0.15, C.steel, 0.9), wheel(-0.9, 1.65, Z(140), 1.65), wheel(0.9, 1.65, Z(140), 1.65)), { group: 'gear', tag: 'Nose gear', from: [0, -10, 0], late: 0.2 }); add(n, servo(1.9, 7.6, Z(185)), { group: 'gear', tag: 'Nose wheel servo', from: [0, 12, 0], late: 0.4 });

  n = step({ phase: 'Together', title: 'Motors and speed controllers', show: ['body', 'nose', 'aft', 'wing', 'nac', 'gear', 'elec'], dir: [0.75, 0.35, 1], floor: 0, focusSide: true,
    text: `<b>Propellers stay in the box.</b>${list(['one A2212 on each firewall, shaft straight ahead', 'speed controller behind it: foam tape + zip tie, in the air stream', '<b>both red wires</b> out of the 3-pin plugs, each wrapped in tape', '<b>LEFT → GPIO 27, RIGHT → GPIO 19</b>, as seen from the pilot\'s seat'])}`, done: 'L and R written on both controllers and both plugs.' });
  both(sx => { const X = sx * EX, L = sx > 0 ? 'Left' : 'Right', cy = (r, h, c, z, m) => { const o = soft(mesh(new THREE.CylinderGeometry(r, r, h, 32), c, 0.3, m)); o.rotation.x = Math.PI / 2; o.position.set(X, EY, z); return o; };
    add(n, grp(cy(1.4, 2.2, C.steel, Z(575), 0.8), cy(0.9, 0.5, C.black, Z(561), 0.3), cy(0.16, 3, C.steel, Z(548), 0.9)), { group: 'elec', tag: `${L} motor`, from: [0, 0, 14] }); add(n, boxAt(2.5, 0.9, 4.6, C.yel, X, 18.9, Z(640), 0.5), { group: 'elec', tag: `${L} speed controller`, from: [0, 12, 4], late: 0.3 }); });

  n = step({ phase: 'Together', title: 'Wires, boards and battery', show: ['body', 'nose', 'aft', 'nac', 'gear', 'elec'], dir: [0.55, 1, 0.45], floor: 0, xray: true,
    text: `${list(['<b>Flight controller</b> flat at x 701, the balance point, on foam tape; the receiver behind it', 'power module, radio and GPS behind F4, x 850 to 880', '<b>Y-harness</b> from the battery plug: both sides the same length', 'battery at the rear of its tray, middle at about <b>x 575</b>'])}Not soldered yet? Close this and choose <b>Solder the electronics</b>. Every wire is listed under Wiring.`, done: 'No wire can touch a moving part, and the radio\'s antenna is away from the thick wires.' });
  const fc = new THREE.Group(); fc.add(boxAt(6.2, 0.2, 7.8, C.pcb, 0, AX - 1.4, Z(701)), boxAt(2.8, 0.5, 5.2, C.black, -1, AX - 0.9, Z(701)), boxAt(1.6, 0.3, 2, 0x2a63b8, 1.8, AX - 1.1, Z(690))); add(n, fc, { group: 'elec', tag: 'Flight controller', from: [0, 18, 0] });
  add(n, grp(boxAt(4.6, 0.2, 6, C.pcb, 0, AX - 1.4, Z(785)), boxAt(1.8, 0.4, 4.4, 0x2675bd, 0, AX - 1, Z(785))), { group: 'elec', tag: 'Receiver', from: [0, 18, 0] });
  add(n, grp(boxAt(2.4, 0.9, 3.4, 0x2a63b8, -2.6, AX - 5, Z(868)), boxAt(1.8, 0.5, 4, 0x28593d, 2.8, AX - 5, Z(868)), rodAt([2.8, AX - 4.8, Z(890)], [2.8, AX + 9, Z(895)], 0.35, C.black)), { group: 'elec', tag: 'Power module + radio', from: [0, 18, 0], late: 0.2 });
  add(n, boxAt(2.6, 0.7, 2.6, 0xc8a24a, 0, TOP - 1, Z(870)), { group: 'elec', tag: 'GPS, sees the sky', from: [0, 18, 0], late: 0.2 });
  both(sx => add(n, grp(...[0, 1].map(k => wireAt([[k * 0.5 - 0.25, AX + 1.4, Z(640)], [sx * 2, AX + 3.5, Z(680)], [sx * 5, TOP - 0.2, Z(715)], [sx * 12, TOP + 1.2, Z(712 + k * 6)], [sx * (EX - 0.5 + k), 18.9, Z(668)]], 0.16, k ? C.black : C.red))), { group: 'elec', tag: sx > 0 ? 'Y-harness' : '', from: [0, 10, 0], late: 0.35 }));
  add(n, boxAt(4.4, 2.8, 13.5, C.yel, 0, AX - 0.9, Z(575), 0.5), { group: 'elec', tag: 'Battery 3S 3300', from: [0, 20, 0], late: 0.5 });

  step({ phase: 'Together', title: 'Balance it', show: ['body', 'nose', 'aft', 'wing', 'nac', 'gear', 'elec', 'cg'], all: true, dir: [0.75, 0.02, 1], floor: 0,
    text: 'Battery in, hatch closed, <b>propellers off</b>. Lift the plane with two fingertips under the wing, <b>48 mm</b> behind the front edge (x 701).<br><br>It should hang level or slightly nose down. Tail drops? Battery forward. Nose drops a lot? Battery back. Mark the place inside. <b>Never fly it tail-heavy.</b><br><br>Then weigh it: target 1.2 kg, stop at 1.4 kg.', done: 'Level on two fingers, battery place marked, weight written down.' });
  both(sx => add(S.length - 1, soft(mesh(new THREE.ConeGeometry(2, 11, 28), C.yel, 0.4)), { group: 'cg', tag: sx > 0 ? 'Lift here: 48 mm behind the front edge' : '', from: [0, -12, 0], at: [sx * 11, TOP - 5.6, Z(701)] }));

  step({ phase: 'Finish', title: 'The airframe is done', show: ['body', 'nose', 'aft', 'wing', 'nac', 'gear', 'elec'], dir: [0.8, 0.4, 1], floor: 0,
    text: 'Round every outside edge with fine sandpaper and close gaps with tape. Paint adds weight: one thin coat, and balance it again.<br><br><b>Next, with both propellers still off:</b> phases 6 and 7 under Build steps, setup of the flight controller and the checks only a twin needs. Propellers go on in phase 8.', done: 'Everything on the plane is firm. Shake it gently: no rattle.' });
  return S;
}
export const KIT = { M, C, mesh, soft, grp, boxAt, rodAt, wireAt, plate, wingKit, hinged, swing, servo, X1, Y1, Z1, BACK, DEG, lerp, clamp };
const CRAFTS = {
  q400: { title: 'Build the Q400 airframe', make: q400, plan: PLAN, floor: FLOOR },
  c172: { title: 'Build the Cessna 172 airframe', ...trainer('c172') },
  da40: { title: 'Build the DA-40 airframe', ...trainer('da40') },
};

// ---------------------------------------------------------------- the screen
const KEY = 'hangarx.airframe', load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, save = o => { try { localStorage.setItem(KEY, JSON.stringify({ ...load(), ...o })); } catch { /* full or blocked */ } };
const ui = {};
export function openAirframeGuide(craft = 'q400') {
  if (!document.querySelector('link[href*="solder.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/solder.css'; document.head.appendChild(l); }
  (ui[craft] ||= build(craft)).show();
}
function build(craft) {
  const root = document.createElement('div'); root.className = 'sg-modal af-modal'; root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', CRAFTS[craft].title);
  root.innerHTML = `<div class="sg-bar"><b class="sg-title">${CRAFTS[craft].title}</b><span class="sg-check"><span class="ok">Sizes from the 1:1 cut plans</span></span>
      <button type="button" class="btn sm" data-a="again">Play again</button><button type="button" class="btn sm" data-a="all" aria-pressed="false">▶ Play all</button><button type="button" class="btn sm" data-a="xray" aria-pressed="false">See inside</button><button type="button" class="btn primary sm" data-a="close" id="sgClose">Close ✕</button></div>
    <div class="sg-stage"><div class="af-tags" aria-hidden="true"></div></div>
    <div class="sg-card"><div class="sg-progress"><i></i></div><div class="sg-head"><span class="sg-phase"></span><span class="sg-count"></span></div><h3></h3><div class="sg-text"></div><div class="af-plans"></div><div class="sg-donewhen"></div>
      <div class="sg-nav"><button type="button" class="btn" data-a="back">← Back</button><button type="button" class="btn sm sg-steps-btn" data-a="list">All steps</button><button type="button" class="btn primary" data-a="next">Next →</button></div></div>
    <div class="sg-listpanel" hidden></div>`;
  document.body.appendChild(root);
  const q = s => root.querySelector(s), A = n => q(`[data-a="${n}"]`), host = q('.sg-stage'), tags = q('.af-tags'), touch = matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(Math.min(touch ? 1.75 : 2, devicePixelRatio || 1)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; host.prepend(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0d0f13); scene.fog = new THREE.Fog(0x0d0f13, 480, 1000);
  const camera = new THREE.PerspectiveCamera(34, 1, 1, 2000), controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true;
  scene.add(new THREE.HemisphereLight(0xf4f6ff, 0x6a6253, 1.5)); const sun = new THREE.DirectionalLight(0xfff4e2, 2.3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.15; Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 1, far: 420 }); scene.add(sun, sun.target);
  sun.position.set(70, 170, 90); const back = new THREE.DirectionalLight(0xffd99a, 0.6); back.position.set(-80, 40, -90); scene.add(back);
  const table = new THREE.Group(), top = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), new THREE.MeshStandardMaterial({ color: 0x2b3a34, roughness: 0.95 })); top.rotation.x = -Math.PI / 2; top.receiveShadow = true; const grid = new THREE.GridHelper(2600, 260, 0x3f5a4e, 0x2b3c35); grid.position.y = 0.03; table.add(top, grid); scene.add(table);

  const items = [], groups = {}, G = n => { if (!groups[n]) { groups[n] = new THREE.Group(); scene.add(groups[n]); } return groups[n]; };
  const add = (step, obj, o = {}) => {
    if (o.at) obj.position.set(...o.at); if (o.group) G(o.group).add(obj);
    const it = { step, obj, from: o.from || [0, 0, 0], late: o.late || 0, till: o.till ?? 99, ...o, p0: obj.position.clone() }; items.push(it); return obj;
  };
  const steps = CRAFTS[craft].make(add, groups), joinAt = steps.findIndex(s => s.join), wingAt = steps.findIndex(s => s.wingDown);
  const mats = new Map(); items.forEach(it => it.obj.traverse(o => { if (o.isMesh) { if (!mats.has(o)) mats.set(o, o.material); o.userData.step ??= it.step; } }));
  const born = new Map(); items.forEach(it => { if (!born.has(it.obj)) born.set(it.obj, it); });
  const skins = new Set(items.filter(it => it.obj.userData.set && it.group !== 'wing').map(it => it.obj));
  let idx = clamp(load()[craft] || 0, 0, steps.length - 1), t = 0, seen = null, open = false, xray = false, goal = null, floorY = CRAFTS[craft].floor;

  const DUR = s => (items.some(it => it.step === s && it.long) ? 5.2 : items.some(it => it.step === s) ? 3 : 0.6);
  // everything of step i at time k (0..1); earlier steps are at rest
  function pose(k) {
    const s = steps[idx], show = new Set(s.show);
    for (const n in groups) groups[n].visible = show.has(n);
    const j = idx < joinAt ? 1 : idx > joinAt ? 0 : 1 - ease(clamp(k / 0.5)); if (groups.nose) groups.nose.position.z = s.show.length > 1 ? 16 * j : 0; if (groups.aft) groups.aft.position.z = s.show.length > 1 ? -16 * j : 0;
    const w = idx === wingAt ? 26 * (+s.wingDown) * (1 - ease(clamp(k / 0.5))) : 0; for (const n of ['wing', 'nac']) if (groups[n]) groups[n].position.y = w;
    for (const it of items) {                                                   // in order: a later step may move an earlier part
      if (it.step > idx) { if (!it.again) it.obj.visible = false; continue; }
      const past = it.step < idx, f = past ? 1 : clamp((k - it.late * 0.6) / (1 - it.late * 0.6));
      if (!it.again) { it.obj.visible = idx <= it.till && f > 0; const e = 1 - ease(clamp(f / (it.anim ? 0.25 : 0.55))); it.obj.position.set(it.p0.x + it.from[0] * e, it.p0.y + it.from[1] * e, it.p0.z + it.from[2] * e); }
      else if (idx > (born.get(it.obj).till)) { it.obj.visible = false; continue; }
      if (it.anim) { if (past || f >= 1) it.rest(); else { const g = it.again ? clamp(f / 0.6) : clamp((f - 0.2) / 0.7); it.anim(g * g * (3 - 2 * g)); } }
      if (it.play) { if (past || f >= 1) it.obj.userData.turn(0); else it.play(clamp((f - 0.55) / 0.45)); }
    }
  }
  function look() {
    const s = steps[idx], now = new Set(items.filter(it => it.step === idx).map(it => it.obj)), inside = xray || s.xray;
    for (const [o, m] of mats) { let p = o, hot = false; while (p && !hot) { hot = now.has(p); p = p.parent; } const see = inside && skins.has(o); m.emissive.set(hot ? C.yel : 0); m.userData.hot = hot; m.transparent = see; m.opacity = see ? 0.22 : 1; m.depthWrite = !see; o.castShadow = !see; }
    A('xray').setAttribute('aria-pressed', String(!!inside)); A('xray').classList.toggle('on', !!inside);
  }
  const bounds = list => { const b = new THREE.Box3(); list.forEach(o => { if (o.visible) b.expandByObject(o); }); return b; };
  function frame(now) {
    const s = steps[idx]; scene.updateMatrixWorld(true);
    const mine = items.filter(it => it.step === idx && it.obj.visible && (!s.focusSide || new THREE.Box3().setFromObject(it.obj).getCenter(new THREE.Vector3()).x > 1)).map(it => it.obj), all = Object.values(groups).filter(g => g.visible);
    let b = bounds(mine.length && !s.join && !s.wingDown && !s.xray && !s.all ? mine : all); if (b.isEmpty()) b = bounds(all);
    const c = b.getCenter(new THREE.Vector3()), W = host.clientWidth, H = host.clientHeight, phone = W < 700, fw = phone ? 1 : clamp(1 - 400 / W, 0.5, 1), fh = phone ? 0.52 : 1;
    camera.aspect = W / H; camera.clearViewOffset(); camera.setViewOffset(W, H, (1 - fw) * W / 2, (1 - fh) * H / 2, W, H); camera.updateProjectionMatrix();
    const tv = Math.tan(camera.fov * DEG / 2), dir = new THREE.Vector3(...s.dir).normalize(), right = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), up = dir.clone().cross(right), p = new THREE.Vector3(); let dist = 34;
    for (let i = 0; i < 8; i++) { p.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).sub(c); const d = p.dot(dir); dist = Math.max(dist, d + Math.abs(p.dot(right)) * 1.12 / (tv * camera.aspect * fw), d + Math.abs(p.dot(up)) * 1.2 / (tv * fh)); }   // all corners of the parts stay in the free area
    const C0 = dir.multiplyScalar(dist).add(c);
    if (now || still()) { camera.position.copy(C0); controls.target.copy(c); goal = null; } else goal = { c: C0, t: c };
  }
  controls.addEventListener('start', () => { goal = null; });
  function setTags() {
    tags.innerHTML = ''; const names = new Map();
    for (const it of items) if (it.step === idx) { const n = it.tag || it.tagged; if (n && !names.has(n)) { const d = document.createElement('span'); d.textContent = n; tags.append(d); names.set(n, { d, o: it.obj }); } }
    seen = [...names.values()];
  }
  const v = new THREE.Vector3(), bb = new THREE.Box3();
  function placeTags() {
    const W = host.clientWidth, H = host.clientHeight, used = [], card = q('.sg-card').getBoundingClientRect(), h0 = host.getBoundingClientRect();
    for (const s of seen) {
      bb.setFromObject(s.o).getCenter(v); if (bb.max.y - bb.min.y < 12) v.y = lerp(v.y, bb.max.y, 0.6); v.project(camera); let x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H; const w = s.w ||= s.d.offsetWidth;
      x = clamp(x, w / 2 + 6, W - w / 2 - 6); for (let i = 0; i < 12 && used.some(u => Math.abs(u[0] - x) < (u[2] + w) / 2 + 6 && Math.abs(u[1] - y) < 25); i++) y -= 25; y = clamp(y, 16, H - 16);
      const hid = !s.o.visible || t < 0.5 || (x + w / 2 > card.left - h0.left && x - w / 2 < card.right - h0.left && y + 12 > card.top - h0.top);
      used.push([x, y, w]); s.d.style.opacity = hid ? 0 : 1; s.d.style.transform = `translate(${Math.round(x - w / 2)}px,${Math.round(y - 12)}px)`;
    }
  }
  function go(i, now) {
    rest = 0; idx = clamp(i, 0, steps.length - 1); save({ [craft]: idx }); const s = steps[idx];
    t = 1; pose(1); look(); const end = s.floor; frame(now); setTags(); if (!still()) t = 0; pose(t);
    floorY = end === null ? -60 : end ?? CRAFTS[craft].floor; if (now) table.position.y = floorY;
    q('.sg-phase').textContent = s.phase; q('.sg-count').textContent = `Step ${idx + 1} of ${steps.length}`; q('h3').textContent = s.title; q('.sg-text').innerHTML = s.text; q('.sg-donewhen').innerHTML = `<b>Done when:</b> ${s.done}`;
    q('.sg-progress i').style.width = `${(idx + 1) / steps.length * 100}%`; q('.af-plans').innerHTML = (s.plans || []).map(p => `<a class="btn sm" target="_blank" rel="noopener" href="sketch.html?template=${CRAFTS[craft].plan[p][0]}">1:1 plan: ${CRAFTS[craft].plan[p][1]}</a>`).join('');
    A('back').disabled = !idx; A('next').textContent = idx === steps.length - 1 ? 'Finish ✓' : 'Next →'; q('.sg-card').scrollTop = 0; if (!q('.sg-listpanel').hidden) listSteps();
  }
  function listSteps() {
    const L = q('.sg-listpanel'); L.innerHTML = ''; let ph = '';
    steps.forEach((s, i) => { if (s.phase !== ph) { ph = s.phase; const d = document.createElement('div'); d.className = 'sg-lp-phase'; d.textContent = ph; L.append(d); } const b = document.createElement('button'); b.type = 'button'; b.className = `sg-lp-step${i < idx ? ' done' : ''}${i === idx ? ' on' : ''}`; b.innerHTML = `<span>${i + 1}</span>${s.title}`; b.onclick = () => { L.hidden = true; go(i); }; L.append(b); });
  }
  const size = () => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h); frame(true); };
  let last = 0, raf = 0, before = null, all = false, rest = 0;
  const playAll = on => { all = on; rest = 0; A('all').textContent = on ? '❚❚ Stop' : '▶ Play all'; A('all').setAttribute('aria-pressed', String(on)); A('all').classList.toggle('on', on); };
  const tick = now => {
    if (!open) return; raf = requestAnimationFrame(tick); const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    if (t < 1) { t = Math.min(1, t + dt / DUR(idx)); pose(t); }
    const pk = steps[idx].peek && !xray ? clamp((t - 0.9) / 0.1) : 0;
    for (const [o, m] of mats) { if (m.userData.hot) m.emissiveIntensity = (m.color.r > 0.6 && m.color.b > 0.5 ? 0.09 : 0.2) + 0.16 * (1 - t); if (steps[idx].peek && !xray && skins.has(o)) { m.transparent = pk > 0; m.opacity = 1 - 0.6 * pk; m.depthWrite = pk < 0.5; } }
    if (all && t >= 1 && (rest += dt) > 1.6) { if (idx < steps.length - 1) go(idx + 1); else playAll(false); }
    table.position.y += (floorY - table.position.y) * (1 - Math.exp(-dt * 6));
    if (goal) { const k = 1 - Math.exp(-dt * 4.5); camera.position.lerp(goal.c, k); controls.target.lerp(goal.t, k); if (camera.position.distanceTo(goal.c) < 0.05) goal = null; }
    controls.update(); const far = camera.position.distanceTo(controls.target); scene.fog.near = far * 1.7 + 60; scene.fog.far = far * 3.5 + 260; sun.target.position.copy(controls.target); sun.position.copy(controls.target).add(v.set(70, 170, 90)); renderer.render(scene, camera); placeTags();
  };
  const hook = () => { window.__airframe = { craft, steps, items, groups, go, scene, renderer, get idx() { return idx; }, end: () => { t = 1; pose(1); } }; };   // for testing
  const show = () => { hook(); before = document.activeElement; root.hidden = false; document.body.classList.add('modal-open'); open = true; last = performance.now(); size(); go(idx, true); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); A('next').focus({ preventScroll: true }); };
  const hide = () => { playAll(false); open = false; root.hidden = true; document.body.classList.remove('modal-open'); before?.focus?.({ preventScroll: true }); };
  A('close').onclick = hide; A('back').onclick = () => { playAll(false); go(idx - 1); }; A('next').onclick = () => playAll(false) || (idx === steps.length - 1 ? hide() : go(idx + 1)); A('all').onclick = () => { if (!all && idx === steps.length - 1) go(0); playAll(!all); }; A('again').onclick = () => { t = still() ? 1 : 0; pose(t); };
  A('xray').onclick = () => { xray = !xray; look(); }; A('list').onclick = () => { const L = q('.sg-listpanel'); L.hidden = !L.hidden; if (!L.hidden) listSteps(); };
  addEventListener('resize', () => { if (open) size(); });
  addEventListener('keydown', e => { if (!open) return; const a = { ArrowRight: 'next', ArrowLeft: 'back', Escape: 'close' }[e.key]; if (a && !A(a).disabled) { e.preventDefault(); e.stopPropagation(); A(a).click(); } else if (e.key === 'Tab') { const f = [...root.querySelectorAll('button:not([disabled]),a[href]')].filter(x => x.offsetParent), i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f.at(e.shiftKey ? -1 : 0).focus(); } } }, true);
  return { show };
}

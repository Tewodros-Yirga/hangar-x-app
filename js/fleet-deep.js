// fleet-deep.js — one level deeper: a wing, a tailplane or a fin of a library aircraft, opened up at its real size.
// The outline is the model's own; what is inside is the usual layout for that kind of build, not a drawing of the real part.
import * as THREE from 'three';
import { loftRings } from './quad-model.js';
import { V, mat, profile, wire } from './lab3d.js';

const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), has = (s, id) => s.split(' ').includes(id);
// how each one is built and what its wing has (everything else: metal, flaps, fuel in the wing)
const WOOD = 'aircamper vp1 spirit', CLOTH = 'j3 kitfox an2', COMP = 'da40 da42 sr22 discus ask21 si2 b789 a359', FOAM = 'varieze longez';
const NOFLAP = 'j3 aircamper vp1 spirit ask21 discus varieze longez si2', FLAPERON = 'rv12 ch701 kitfox cricri', NOTANK = 'rv12 sonex aircamper vp1 cricri j3 ask21 discus varieze longez si2 dhc6 spitfire';
const NEVER = 'flyer sr71 concorde f16 quickie', WHOLE = 'pa28 rv12 vp1 bd5 cricri';   // WHOLE: the tailplane turns as one piece, there is no elevator to take off
export const movesWhole = id => has(WHOLE, id);
export const opens = (id, n) => !has(NEVER, id) && (/^(Left|Right) wing$/.test(n) || (n === 'Tailplane' && !movesWhole(id)) || (n === 'Tail fin' && id !== 'vp1'));

const build = id => (has(WOOD, id) ? 'wood' : has(CLOTH, id) ? 'cloth' : has(COMP, id) ? 'comp' : has(FOAM, id) ? 'foam' : 'metal');
const SKIN = { wood: 'Fabric or thin plywood over the frame. It holds the shape and the air, the frame carries the load.', cloth: 'Fabric, pulled tight and painted. It is light, and a tear can be sewn or patched. The frame carries the load.', comp: 'Fiber and resin with a light core between two layers: one large, very smooth shell.', foam: 'Glass fiber and resin laid straight on the foam, by hand. That is why people can build it at home.', metal: 'Thin aluminum sheet with rows of rivets. It carries part of the load, so a dent matters.' };
// the moving parts of this type's wing and tail, for the paintwork (fleet-paint.js)
export const surfaces = id => ({ flap: !has(NOFLAP, id), flaperon: has(FLAPERON, id), from: has(NOFLAP, id) ? 0.5 : 0.6, whole: has(WHOLE, id) });
export function deepAbout(n, id) {
  const b = build(id);
  const T = {
    'Main spar': { wood: 'The backbone, made of long straight-grained wood. It carries almost all of the lift into the body.', comp: 'The backbone: bundles of long fibers on top and bottom, a web between them. It carries almost all of the lift into the body.' }[b] || 'The backbone: a thick strip on top, one below, a thin web between them. In flight the top is squeezed and the bottom is pulled. It carries almost all of the lift into the body.',
    'Rear spar': 'A lighter beam near the back. The flap and the aileron hang on it.', Spar: 'The backbone of the tail. The hinges of the moving part are close behind it.',
    Ribs: b === 'comp' ? 'Only a few: the stiff shell keeps its own shape.' : 'They give the wing its shape and pass the air load from the skin to the spars. The holes save weight and let cables and pipes through. Fewer are drawn than there really are.',
    'Foam core': 'Blocks of light foam, cut to shape with a hot wire. They replace the ribs.', 'Nose skin': 'The front edge. Its shape matters most: bugs, ice or dents here cost lift.',
    'Upper skin': SKIN[b], 'Lower skin': `${SKIN[b]} Openings with covers let mechanics look inside.`, 'Left skin': SKIN[b], 'Right skin': SKIN[b],
    'Fuel tank': b === 'comp' || b === 'metal' ? 'Fuel sits between the spars. On many airplanes there is no separate tank: that part of the wing is sealed and filled. Its weight out here also makes the wing root bend less.' : 'A tank between the spars. From a high wing the fuel can run down to the engine by itself.',
    Flap: 'Goes down for takeoff and landing: more lift at low speed, and more drag to come down steeply.', Aileron: 'Moves up on one wing and down on the other: that rolls the airplane.', Flaperon: 'Flap and aileron in one long piece: both go down for slow flight, and they still move against each other to roll.',
    'Wing tip': 'Closes the wing. The colored light sits here: red on the left, green on the right.', 'Aileron control': 'Cables or a rod from the stick to the aileron. Pulleys turn the corners.',
    Slats: 'They slide forward and down for takeoff and landing. The gap lets the wing fly at a steeper angle before it stalls.', Spoilers: 'Plates that stand up on top of the wing. In flight they help to roll and to slow down. After touchdown they all go up and put the weight on the wheels.',
    'Water ballast': 'Water, carried on purpose. A heavier glider flies faster at the same glide angle. The pilot lets it out before landing.',
    'Air brakes': 'Blades that rise out of the wing. A glider is so good at gliding that it needs them to come down.', Elevator: 'Up: the tail is pushed down and the nose rises. Down: the opposite.', 'Trim tab': 'A small surface that holds the elevator in place, so the pilot does not have to keep pushing.', Rudder: 'Turns the nose left and right. The pilot moves it with the pedals.',
  };
  return T[n] || '';
}

// spec: { kind: 'wing' | 'tailplane' | 'fin', id, big, jet, s0, s1, at(s) -> { y, le, c }, t, m (airfoil), sides: [1] | [-1] | [1, -1], skin, uv }
// Returns { g, names, tags, set(k, hot, bump) }: k = 0 closed, 1 apart.
export function deepPart(spec) {
  const { kind, id, big, jet, s0, s1, at, t, m, sides, skin, uv } = spec, b = build(id), g = new THREE.Group(), P = [], pr = profile(1, t, m), wingK = kind === 'wing', c0 = at(s0).c, len = s1 - s0, tail = !wingK;
  const M = { spar: { wood: mat(0xc99a5b, { r: 0.7, m: 0 }), comp: mat(0x24272d, { r: 0.45, m: 0.25 }), foam: mat(0xd9c79a, { r: 0.5, m: 0 }) }[b] || mat(0xf1ab15, { r: 0.36, m: 0.5 }), rear: b === 'wood' ? mat(0xb98849, { r: 0.7, m: 0 }) : mat(0x8b929c, { r: 0.35, m: 0.8 }),
    rib: b === 'wood' ? mat(0xe0bd85, { r: 0.75, m: 0 }) : b === 'comp' ? mat(0x3a3e46, { r: 0.6, m: 0.1 }) : mat(0xc3c9d1, { r: 0.4, m: 0.75 }), foam: mat(0x9cc7dd, { r: 0.95, m: 0 }), fuel: mat(0x3f86c9, { r: 0.22, m: 0.1, x: { transparent: true, opacity: 0.82 } }), line: mat(0xf1ab15, { r: 0.3, m: 0.7 }), plate: mat(0xe3e6ea, { r: 0.4, m: 0.3 }) };
  for (const k of ['rib', 'plate']) M[k].side = THREE.DoubleSide;
  const up = (x, k = 1) => pr.U(x) * k, lo = (x, k = 1) => pr.D(x) * k, span = n => Array.from({ length: n + 1 }, (_, i) => i / n);
  const uvs = geo => { if (uv) { const p = geo.attributes.position, a = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) [a[i * 2], a[i * 2 + 1]] = uv(p.getX(i), p.getZ(i)); geo.setAttribute('uv', new THREE.BufferAttribute(a, 2)); } return geo; };
  // pieces with one name fly as one: e = where to, in chords (out, up, forward)
  const piece = (n, e, sx = 1) => { let q = P.find(o => o.n === n && o.sx === sx); if (!q) { q = { n, sx, o: new THREE.Group(), e: V(e[0] * c0 * sx, e[1] * c0, e[2] * c0) }; q.o.userData.part = n; g.add(q.o); P.push(q); } return q.o; };
  const put = (o, geo, mt) => { const q = new THREE.Mesh(geo, mt); q.castShadow = q.receiveShadow = true; o.add(q); return q; };
  const cut = (a, z) => { const n = Math.max(1, Math.round((z - a) / len * 8)); return span(n).map(k => lerp(a, z, k)); };
  // a closed block between two places along the chord; ka, kb: how much of the thickness it fills on top and below
  const block = (sx, a, z, xa, xb, ka = 0.95, kb = ka, n = 7) => { const xs = span(n - 1).map(k => lerp(xb, xa, k)); return loftRings(cut(a, z).map(s => { const q = at(s); return [...xs.map(x => [x, up(x, ka)]), ...[...xs].reverse().map(x => [x, lo(x, kb)])].map(([x, y]) => [sx * s, q.y + y * q.c, q.le - x * q.c]); }), { flip: sx > 0 }); };
  const flatBlock = (sx, a, z, xa, xb, y0, y1) => loftRings(cut(a, z).map(s => { const q = at(s); return [[xb, y1(xb)], [xa, y1(xa)], [xa, y0(xa)], [xb, y0(xb)]].map(([x, y]) => [sx * s, q.y + y * q.c, q.le - x * q.c]); }), { flip: sx > 0 });
  const sheet = (sx, a, z, pts) => { const S = cut(a, z), n = pts.length, p = [], ix = []; for (const s of S) { const q = at(s); for (const [x, y] of pts) p.push(sx * s, q.y + y * q.c, q.le - x * q.c); } for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < n - 1; j++) { const k = i * n + j; if (sx > 0) ix.push(k, k + 1, k + n, k + 1, k + n + 1, k + n); else ix.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setIndex(ix); o.computeVertexNormals(); return uvs(o); };
  const ribs = (sx, list, xb, th) => { const O = piece('Ribs', [0, 0.1, 0], sx); for (const s of list) { const q = at(s), p = profile(q.c, t, m), sh = p.solid(0.015, xb, 0.93), H = b === 'comp' ? [] : tail ? [0.2, 0.42] : big ? [0.14, 0.34, 0.44, 0.54, 0.63] : [0.14, 0.37, 0.52]; for (const x of H) if (x < xb - 0.04) p.hole(sh, x, (p.U(x) - p.D(x)) * 0.29); const o = put(O, p.pull(sh, th, -th / 2), M.rib); o.position.set(sx * s, q.y, q.le - 0.4 * q.c); } };
  const spar = (o, sx, a, z, xa, xb, m1) => { const w = (xb - xa) * 0.3, mid = (xa + xb) / 2; put(o, flatBlock(sx, a, z, xa, xb, x => up(x, 0.8), x => up(x, 0.95)), m1); put(o, flatBlock(sx, a, z, xa, xb, x => lo(x, 0.95), x => lo(x, 0.76)), m1); put(o, flatBlock(sx, a, z, mid - w / 2, mid + w / 2, x => lo(x, 0.8), x => up(x, 0.84)), m1); };

  const hinge = wingK ? 0.72 : kind === 'fin' ? 0.66 : 0.68, end = wingK ? lerp(s0, s1, 0.95) : s1, y1 = wingK ? 0.42 : 0.3, skins = kind === 'fin' ? ['Right skin', 'Left skin'] : ['Upper skin', 'Lower skin'];
  const topP = xs => xs.map(x => [x, up(x)]), lowP = xs => xs.map(x => [x, lo(x)]), nose = k => [...[...span(9)].reverse().map(i => i * i * k).map(x => [x, up(x)]), ...span(9).slice(1).map(i => i * i * k).map(x => [x, lo(x)])], mid = span(8).map(i => lerp(0.25, hinge - 0.01, i));
  for (const sx of sides) {
    if (wingK) { spar(piece('Main spar', [0, -0.1, 0], sx), sx, s0 * 0.6, end, 0.235, 0.275, M.spar); if (b !== 'foam') spar(piece('Rear spar', [0, -0.1, -0.12], sx), sx, s0, end, hinge - 0.055, hinge - 0.03, M.rear); }
    else spar(piece('Spar', [0, -0.05, -0.05], sx), sx, s0, end * 0.985, hinge - 0.09, hinge - 0.05, M.spar);
    if (b === 'foam') { const f = piece('Foam core', [0, 0.12, 0], sx), n = 4; for (let i = 0; i < n; i++) put(f, block(sx, lerp(s0, end, (i + 0.02) / n), lerp(s0, end, (i + 0.98) / n), 0.02, hinge - 0.02, 0.92), M.foam); }
    else { const n = b === 'comp' ? (big ? 12 : 3) : tail ? clamp(Math.round(len / (big ? 0.9 : 0.35)), 3, big ? 9 : 6) : clamp(Math.round(len / (big ? 1 : 0.4)), 6, big ? 24 : 14); ribs(sx, span(n - 1).map(i => lerp(s0 + len * 0.02, end - len * 0.01, i)), hinge - 0.03, clamp(c0 * 0.012, 0.012, 0.05)); }
    put(piece(skins[0], [0, y1, 0], sx), sheet(sx, s0, end, topP(tail ? [...span(6).map(i => i * i * 0.2), ...mid] : mid)), skin); put(piece(skins[1], [0, -y1, 0], sx), sheet(sx, s0, end, lowP(tail ? [...span(6).map(i => i * i * 0.2), ...mid] : mid)), skin);
    if (tail) { const n = kind === 'fin' ? 'Rudder' : 'Elevator', o = piece(n, [0, 0, -0.32], sx); put(o, uvs(block(sx, s0 + len * 0.03, s1 * 0.985, hinge, 0.995, 1, 1, 9)), skin); if (kind === 'tailplane' && sx > 0) put(piece('Trim tab', [0, 0, -0.52], sx), block(sx, lerp(s0, s1, 0.12), lerp(s0, s1, 0.4), 0.93, 1.02, 1.6), M.line); continue; }
    put(piece('Nose skin', [0, 0, 0.34], sx), sheet(sx, s0, end, nose(0.23)), skin);
    const flap = !has(NOFLAP, id), one = has(FLAPERON, id), F = f => lerp(s0, s1, f), back = (n, a, z, e) => put(piece(n, e, sx), uvs(block(sx, F(a), F(z), hinge + 0.005, 0.995, 1, 1, 9)), skin);
    if (one) back('Flaperon', 0.03, 0.93, [0, -0.12, -0.55]); else { if (flap) back('Flap', 0.02, 0.58, [0, -0.16, -0.55]); back('Aileron', flap ? 0.6 : 0.5, 0.94, [0, -0.02, -0.55]); if (!flap) put(piece(skins[0], [0, y1, 0], sx), uvs(block(sx, F(0), F(0.49), hinge, 0.995, 1, 1, 7)), skin); }
    if (jet) { const o = piece('Slats', [0, -0.04, 0.6], sx), n = 5; for (let i = 0; i < n; i++) put(o, sheet(sx, F(lerp(0.1, 0.94, (i + 0.03) / n)), F(lerp(0.1, 0.94, (i + 0.97) / n)), nose(0.11).map(([x, y]) => [x - 0.006, y * 1.06])), M.plate); const q = piece('Spoilers', [0, 0.72, -0.05], sx); for (let i = 0; i < 6; i++) put(q, flatBlock(sx, F(lerp(0.14, 0.72, (i + 0.04) / 6)), F(lerp(0.14, 0.72, (i + 0.96) / 6)), 0.6, hinge - 0.01, x => up(x) + 0.002, x => up(x) + 0.009), M.plate); }
    if (has('ask21 discus', id)) { const o = piece('Air brakes', [0, 0.7, 0], sx); for (const i of [0, 1]) put(o, flatBlock(sx, F(0.36 + i * 0.1), F(0.45 + i * 0.1), 0.5, 0.515, x => up(x) - 0.12 * t, x => up(x) + 0.55 * t), M.plate); }
    if (!has(NOTANK, id)) put(piece('Fuel tank', [0, 0.24, 0], sx), block(sx, F(big ? 0.02 : 0.03), F(big ? 0.8 : 0.42), 0.29, hinge - 0.07, 0.84), M.fuel);
    if (id === 'discus') { put(piece('Water ballast', [0, 0.24, 0], sx), block(sx, F(0.05), F(0.6), 0.05, 0.22, 0.84), M.fuel); }
    if (!big) { const pt = (f, x, y) => { const q = at(F(f)); return V(sx * F(f), q.y + y * q.c, q.le - x * q.c); }, r = clamp(c0 * 0.006, 0.006, 0.02), o = piece('Aileron control', [0, -0.24, 0], sx), w = wire(o, [pt(0, 0.6, 0), pt(0.4, 0.6, 0), pt(0.74, 0.6, 0), pt(0.76, hinge + 0.02, 0.01)], r, M.line); w.castShadow = true; }
    { const o = piece('Wing tip', [0.22, 0, 0], sx), ring = (s, k, back2) => { const q = at(s), c = q.c * k, xs = span(8); return [...[...xs].reverse().map(x => [x * x, up(x * x)]), ...xs.slice(1).map(x => [x * x, lo(x * x)])].map(([x, y]) => [sx * s, q.y + y * c, q.le - q.c * back2 - x * c]); }; put(o, uvs(loftRings([ring(end, 1, 0), ring(lerp(end, s1, 0.5), 0.94, 0.02), ring(s1, 0.55, 0.19)], { flip: sx > 0 })), skin); const L = at(lerp(end, s1, 0.7)), l = new THREE.Mesh(new THREE.SphereGeometry(clamp(c0 * 0.02, 0.025, 0.14), 12, 10), new THREE.MeshBasicMaterial({ color: sx > 0 ? 0xff3b30 : 0x2fd16a })); l.position.set(sx * lerp(end, s1, 0.7), L.y, L.le - L.c * 0.12); o.add(l); }
  }
  // one label per name, in the middle of its (first) piece; ribs and long sheets a bit further out, so the names spread
  const tags = [], box = new THREE.Box3(), names = [...new Set(P.map(p => p.n))], where = { Ribs: 0.62, 'Main spar': 0.85, 'Rear spar': 0.35, 'Upper skin': 0.7, 'Lower skin': 0.75, 'Nose skin': 0.3, Slats: 0.8, Spar: 0.75 };
  for (const n of names) { const p = P.find(q => q.n === n), o = new THREE.Object3D(); box.setFromObject(p.o); box.getCenter(o.position); if (where[n]) { const f = where[n], s = lerp(s0, s1, f), q = at(s), x = n === 'Main spar' ? 0.25 : n === 'Rear spar' ? hinge - 0.04 : n === 'Spar' ? hinge - 0.07 : /Nose|Slats/.test(n) ? 0.02 : 0.45; o.position.set(p.sx * s, q.y + (n === 'Lower skin' ? lo(x) : n === 'Nose skin' || n === 'Slats' ? 0 : up(x, 0.9)) * q.c, q.le - x * q.c); } p.o.add(o); tags.push([n, [0, 0, 0], o]); }
  return { g, names, tags, set(k, hot = '', bump = 0) { for (const p of P) p.o.position.copy(p.e).multiplyScalar(k * (p.n === hot ? 1 + bump * 0.25 : 1)); } };
}

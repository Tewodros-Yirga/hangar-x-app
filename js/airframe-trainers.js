// airframe-trainers.js — the steps of the Cessna 172 and DA-40 for airframe-guide.js.
// Every size comes from trainer-plans.js, the same source as the printed cut plans.
import * as THREE from 'three';
import './trainer-plans.js';
import { KIT } from './airframe-guide.js';

export function trainer(key) {
  const T = window.HXTrainer.craft(key), B = window.HXTrainer.balance(T), yT = T.S.yT;
  return { plan: { body: [`${key === 'c172' ? 'c172-fuse' : 'da40-body'}`, 'Body'], wing: [`${key}-wing`, 'Wing + ribs'], tail: [`${key}-tail`, 'Tail + plywood'], pack: ['hw-pack', 'Horns'] },
    floor: yT + Math.min(...T.S.bot.map(p => p[1])) / 10, make: add => steps(T, B, add) };
}

function steps(T, B, add) {
  const { C, mesh, soft, grp, boxAt, rodAt, wireAt, plate, wingKit, hinged, swing, servo, X1, Y1, Z1, BACK, lerp } = KIT;
  const { S, W } = T, high = S.high, name = S.name, Z = x => S.z0 - x / 10, Y = y => S.yT + y / 10, FLOOR = Y(Math.min(...S.bot.map(p => p[1])));
  const out = [], step = s => out.push(s) - 1, list = a => `<ul class="sg-list">${a.map(x => `<li>${x}</li>`).join('')}</ul>`, both = f => [1, -1].forEach(f), g5 = v => Math.round(v / 10) * 10, R = Math.round;
  const fPlate = (pts, x, th, c, holes = []) => { const o = plate(pts.map(([s, y]) => [s / 10, Y(y)]), th, c, [0, 0, Z(x) - th / 2], X1, Y1, Z1, holes); return o; };
  const sidePlate = (pts, s0, th, c = C.foam) => plate(pts.map(([x, y]) => [Z(x), Y(y)]), th, c, [s0, 0, 0], Z1, Y1, X1), level = (pts, y, th, c = C.foam) => plate(pts.map(([s, x]) => [s / 10, Z(x)]), th, c, [0, Y(y), 0], X1, Z1, Y1);

  // ---- a strip mesh whose corners are set again for every pose: cells = [[8 corners as functions or data]]
  const Q = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
  function strips(cells, at, color = C.foam) {
    const arr = new Float32Array(cells.length * 108), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(arr, 3)); const o = mesh(geo, color);
    o.userData.set = (...k) => { let n = 0; for (const c of cells) { const v = at(c, ...k); for (const q of Q) for (const j of [0, 1, 2, 0, 2, 3]) { arr.set(v[q[j]], n); n += 3; } } geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingBox(); geo.computeBoundingSphere(); };
    return o;
  }
  // a side wall from x = a to b. bend 0 = straight board, 1 = drawn in at nose and tail; up 0 = on the table, 1 = upright
  function wall(a, b, sx) {
    const nx = T.notch ? T.notch.map(p => p[0]) : [], slot = S.tail.through ? [S.tail.le[0], S.len] : null;
    const xs = [...new Set([a, b, ...S.top.map(p => p[0]), ...S.bot.map(p => p[0]), ...S.wide.map(p => p[0]), ...nx, ...(slot ? [slot[0]] : [])])].filter(x => x >= a && x <= b).sort((p, q) => p - q), cells = [], wing = x => { const n = T.notch; let i = 0; while (i < n.length - 2 && x > n[i + 1][0]) i++; return lerp(n[i][1], n[i + 1][1], n[i + 1][0] === n[i][0] ? 1 : (x - n[i][0]) / (n[i + 1][0] - n[i][0])); };
    for (let i = 0; i < xs.length - 1; i++) { const p = xs[i], q = xs[i + 1], m = (p + q) / 2, inW = T.notch && m > W.x && m < nx.at(-1), lo = inW ? wing : T.bot;
      if (slot && m > slot[0]) { const y = S.tail.y; cells.push([p, q, [T.bot(p), y], [T.bot(q), y]], [p, q, [y + T.FOAM, T.top(p)], [y + T.FOAM, T.top(q)]]); } else cells.push([p, q, [lo(p), T.top(p)], [lo(q), T.top(q)]]); }
    const big = 48, low = Math.min(...S.bot.map(p => p[1]));
    const o = strips(cells, ([p, q, yp, yq], bend, up) => { const A = (1 - up) * Math.PI / 2, ca = Math.cos(A), sa = Math.sin(A), v = [];
      for (const d of [0, T.FOAM]) for (const [x, ys] of [[p, yp], [q, yq]]) for (const y of ys) { const h = lerp(big, T.half(x), bend) + (1 - up) * 30, t = y - low; v.push([sx * (h + sa * t - ca * d) / 10, Y(low + ca * t + sa * d), Z(x)]); } return v; });
    o.userData.set(0, 0); return o;
  }
  // a cover between the walls: flat sheet → bent at its scored lines
  function cover(v, top, c = C.foam) {
    const cells = v.xs.slice(1).map((x, i) => [i, i + 1]), ang = v.xs.slice(1).map((x, i) => Math.atan2(val(v.line, x) - val(v.line, v.xs[i]), x - v.xs[i])), L = v.xs.slice(1).map((x, i) => Math.hypot(x - v.xs[i], val(v.line, x) - val(v.line, v.xs[i])));
    const o = strips(cells, ([i, j], k) => { const P = [[v.a, val(v.line, v.a)]]; ang.forEach((a, n) => P.push([P[n][0] + Math.cos(a * k) * L[n], P[n][1] + Math.sin(a * k) * L[n]])); const r = [];
      for (const d of [0, top ? -5 : 5]) for (const n of [i, j]) for (const s of [-1, 1]) r.push([s * (T.half(v.xs[n]) - 5.2) / 10, Y(P[n][1] + d), Z(P[n][0])]); return r; }, c);
    o.userData.set(1); return o;
  }
  const val = (pts, x) => { let i = 0; while (i < pts.length - 2 && x > pts[i + 1][0]) i++; const [a, b] = [pts[i], pts[i + 1]]; return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0])); };
  const cov = Object.fromEntries(T.covers), body = { group: 'body' }, lid = { group: 'lid' }, tl = { group: 'tail' }, wg = { group: 'wing' }, el = { group: 'elec' };
  const wkit = wingKit({ chord: s => T.chord(s * 10) / 10, le: () => Z(W.x), dih: s => s * T.tan, foil: T.foil, wy: Y(T.wy) }), { wingSkin, rib, mid } = wkit, ch = s => T.chord(s * 10) / 10, WY = Y(T.wy), up = s => WY + s * T.tan;
  const all = ['body', 'lid', 'tail', 'wing', 'gear'], tipUp = R(2 * W.half * T.tan), grams = g5(B.total), stop = high ? 900 : 880;
  let n;

  // ================================================================= prepare
  n = step({ phase: 'Prepare', title: 'Print, measure, weigh', show: ['table'], dir: [0.5, 1, 1.1], plans: ['body', 'wing', 'tail', 'pack'],
    text: `Print the plans at <b>100 %</b>, never "fit to page", and measure the 100 mm bar on each.<br><br>Weigh one sheet of your foam board and divide by its area. Good is <b>250 g/m²</b>: a 50 × 70 cm sheet weighs about 90 g. Up to 380 g/m² still works, but the plane gets about 75 g heavier.<br><br>Printed these plans before January 2027? <b>Throw them away</b>: some parts did not fit together.`, done: 'The bar is exactly 100 mm.' });
  add(n, plate([[-35, -25], [35, -25], [35, 25], [-35, 25]], 0.5, C.foam, [0, FLOOR, 0], X1, BACK, Y1), { group: 'table', tag: 'Foam board, 5 mm', from: [0, 12, 0], till: n });
  add(n, grp(boxAt(30, 0.3, 3, C.yel, 0, FLOOR + 0.7, 16), boxAt(0.4, 0.5, 14, C.steel, 22, FLOOR + 0.8, 0)), { group: 'table', tag: 'Steel ruler + sharp knife', from: [0, 18, 0], till: n });

  // ================================================================= body
  n = step({ phase: 'Body', title: 'Two side walls', show: ['body'], dir: [0.3, 1.1, 0.9], plans: ['body'],
    text: `Each side is a front and a rear piece. Butt them together and glue a <b>60 mm doubler</b> across the joint, on the inside.<br><br>Make <b>one left and one right</b>: inside faces up, noses pointing the same way, they are mirror images. Score the red lines inside, through the paper and half the foam.`, done: 'Laid on top of each other, both outlines match.' });
  const wallF = {}, wallR = {}; both(sx => { wallF[sx] = wall(0, S.joint, sx); wallR[sx] = wall(S.joint, S.len, sx);
    add(n, wallF[sx], { ...body, tag: sx > 0 ? 'Left side' : 'Right side', from: [0, 9, 0] }); add(n, wallR[sx], { ...body, from: [0, 9, -10], late: 0.3 }); });
  const walls = (sx, bend, u) => { wallF[sx].userData.set(bend, u); wallR[sx].userData.set(bend, u); };
  const jh = T.top(S.joint) - T.bot(S.joint) - 12, jy = (T.top(S.joint) + T.bot(S.joint)) / 2, low = Math.min(...S.bot.map(p => p[1]));
  both(sx => add(n, boxAt(jh / 10, 0.5, 6, C.in, sx * (48 + 30 + jy - low) / 10, FLOOR + 0.75, Z(S.joint)), { ...body, tag: sx > 0 ? 'Joint doublers' : '', from: [0, 8, 0], late: 0.6, till: n }));

  const F = T.formers, fm = f => { const w = f.w / 2, lo = f.y - f.h / 2, hi = f.y + f.h / 2, hs = f.open.round ? [[f.open.round[0], Y(f.open.round[1]), f.open.round[2] / 20]] : [], o = fPlate([[-w, lo], [w, lo], [w, hi], [-w, hi]], f.x, 0.5, C.in, hs);
    if (!f.open.rect) return o; const [a, b, c, d] = f.open.rect, s = new THREE.Shape([[-w, lo], [w, lo], [w, hi], [-w, hi]].map(([p, q]) => new THREE.Vector2(p / 10, Y(q)))), r = new THREE.Path([[a, b], [a, b + d], [a + c, b + d], [a + c, b]].map(([p, q]) => new THREE.Vector2(p / 10, Y(q)))); s.holes.push(r);
    if (f.open.round) { const h = new THREE.Path(); h.absarc(0, Y(f.open.round[1]), f.open.round[2] / 20, 0, 7, true); s.holes.push(h); } const g = new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false, curveSegments: 24 }); g.translate(0, 0, Z(f.x) - 0.25); return mesh(g, C.in); };
  n = step({ phase: 'Body', title: 'Formers, then the second side', show: ['body'], dir: [0.9, 0.9, 0.8], plans: ['body'],
    text: `Stand both sides up and glue the formers between them, square, each on its blue line:${list(F.map(f => `<b>${f.name}</b> at x ${f.x}: ${R(f.w)} × ${R(f.h)} mm`))}Glue F2 and F3 first and let them set. Then pull the nose and the tail together <b>evenly</b>, left and right.`, done: 'Seen from above, nose and tail lie on one straight center line.' });
  both(sx => { add(n, wallF[sx], { again: true, anim: k => walls(sx, 0, k), rest: () => walls(sx, 0, 1) }); });
  F.forEach((f, i) => add(n, fm(f), { ...body, tag: f.name, from: [0, 16, 0], late: 0.35 + i * 0.05 }));

  n = step({ phase: 'Body', title: 'Firewall and plywood plates', show: ['body'], dir: [0.7, 0.75, 1], plans: ['tail', 'body'],
    text: `Pull the nose in and glue the <b>3 mm plywood firewall</b> (${R(T.firewall.w)} × ${R(T.firewall.h)} mm) flush at the front. Hold your motor on it and drill its holes <b>before</b> gluing.${list([`<b>nose gear plate</b> at x ${S.gear.nose}, on the belly line`, high ? `<b>main gear plate</b> at x ${S.gear.main}, also low inside` : 'the main gear plate waits: on this plane it goes under the wing', `two <b>wing seats</b>, nuts glued on, ${high ? 'level with the top edge' : 'just above the wing cut-out'}`])}Epoxy or wood glue with a fillet all round: the motor pulls on this.`, done: 'You can\'t twist the firewall by hand.' });
  both(sx => add(n, wallF[sx], { again: true, anim: k => walls(sx, k, 1), rest: () => walls(sx, 1, 1) }));
  const fw = T.firewall, fh = [[0, 8, 0.15], [0, -8, 0.15], [9.5, 0, 0.15], [-9.5, 0, 0.15], [0, 0, 0.4]].map(([s, y, r]) => [s / 10, Y(y), r]);
  add(n, fPlate([[-fw.w / 2, fw.y - fw.h / 2], [fw.w / 2, fw.y - fw.h / 2], [fw.w / 2, fw.y + fw.h / 2], [-fw.w / 2, fw.y + fw.h / 2]], 1.5, 0.3, C.ply, fh), { ...body, tag: 'Plywood firewall', from: [0, 0, 14], late: 0.3 });
  add(n, boxAt(5, 0.3, 4, C.ply, 0, Y(T.bot(S.gear.nose) + 6.5), Z(S.gear.nose)), { ...body, tag: 'Nose gear plate', from: [0, 12, 0], late: 0.45 });
  const gearY = high ? T.bot(S.gear.main) + 6.5 : null; if (high) add(n, boxAt(7, 0.3, 4, C.ply, 0, Y(gearY), Z(S.gear.main)), { ...body, tag: 'Main gear plate', from: [0, 14, 0], late: 0.5 });
  const seats = [W.x + 22, W.x + (high ? 160 : 142)], seatY = x => (high ? 48.5 : T.floorY - 1.5); for (const [i, x] of seats.entries()) add(n, boxAt((2 * T.half(x) - 10) / 10, 0.3, 2.8, C.ply, 0, Y(seatY(x)), Z(x)), { ...body, tag: i ? '' : 'Wing seats', from: [0, 14, 0], late: 0.55 });

  n = step({ phase: 'Body', title: 'Belly and battery tray', show: ['body'], dir: high ? [0.85, 0.85, 0.7] : [0.85, 0.85, 0.7], plans: ['body'],
    text: `The belly goes <b>between</b> the sides, in two pieces${high ? '' : ', and leaves the wing gap open'}. Score it at the red lines and bend.<br><br>The battery tray sits ${high ? `63 mm above the belly, from x ${S.tray[0]} to F4` : 'right on top of the wing cut-out and is the floor for the boards too'}. Glue it along both sides. Two hook-and-loop straps go through the slots.`, done: 'The tray carries 500 g without moving.' });
  for (const k of ['Belly, front', 'Belly, rear']) { const o = cover(cov[k], false); add(n, o, { ...body, tag: k, from: [0, -9, 0], anim: a => o.userData.set(a), rest: () => o.userData.set(1) }); }
  add(n, level([...T.tray.map(([x, h]) => [h - 0.2, x]), ...T.tray.slice().reverse().map(([x, h]) => [-h + 0.2, x])], T.trayY, 0.5, C.in), { ...body, tag: 'Battery tray', from: [0, 15, 0], late: 0.4 });

  const sv = S.bay.servo, svY = high ? 2 : 6, E = T.stab, H = S.tail.hinge, ty = S.tail.y;
  n = step({ phase: 'Body', title: 'Tail servos and pushrods, before the top closes', show: ['body'], dir: [0.5, 1.5, -0.45], plans: ['body'],
    text: `Two servos side by side on a foam bar at <b>x ${sv}</b>. Center both electrically first.<br><br>${high ? 'The <b>elevator rod</b> leaves through the open end under the tailplane. The <b>rudder rod</b> comes out through the rear top, beside the fin.' : 'Both rods come out through a slot in the rear top. The <b>elevator rod</b> runs up beside the fin to the T-tail: guide it in two short pieces of plastic tube.'} Use 1.5 to 2 mm steel wire.<br><br>Extension wires run forward through F4 and F5.`, done: 'Both servos move through their whole range without touching anything.' });
  const hornE = high ? [-10, Y(ty - 9), Z(H + 12)] : [0.9, Y(ty - 9), Z(H + 10)], hornR = [high ? 0.9 : -0.9, Y(T.rudder[0][1] + 12), Z(H + (high ? 14 : -10))]; if (high) hornE[0] = -0.7;
  const sw = Math.min(1.9, T.half(sv) / 10 - 1.25); add(n, grp(boxAt((2 * T.half(sv) - 11) / 10, 0.5, 3.4, C.in, 0, Y(svY) - 1.35, Z(sv)), (() => { const q = servo(-sw / 1.5, Y(svY), Z(sv)); return q; })()), { ...body, tag: high ? 'Elevator servo' : 'Rudder servo', from: [0, 12, 0] }); add(n, servo(sw / 1.5, Y(svY), Z(sv)), { ...body, tag: high ? 'Rudder servo' : 'Elevator servo', from: [0, 12, 0], late: 0.15 });
  const arm = s => [s * sw / 1.5, Y(svY) + 1.4, Z(sv + 8)]; add(n, rodAt(arm(high ? -1 : 1), hornE, 0.09, C.steel, 0.9), { ...body, tag: 'Elevator rod', from: [0, 14, 0], late: 0.4 }); add(n, rodAt(arm(high ? 1 : -1), hornR, 0.09, C.steel, 0.9), { ...body, tag: 'Rudder rod', from: [0, 14, 0], late: 0.5 });

  n = step({ phase: 'Body', title: 'Close the top, keep two lids', show: ['body', 'lid'], dir: [0.8, 1, 0.6], plans: ['body'],
    text: `Glue on the <b>windshield</b> and the <b>rear top</b>, both between the sides, with slots for the fin and the rods.<br><br>Two pieces stay loose:${list(['the <b>nose top</b>, to reach the speed controller: two strips of tape or small magnets', `the <b>battery hatch</b>, x ${cov['Battery hatch'].a} to ${cov['Battery hatch'].b}: tape along one edge is its hinge`])}Leave a <b>20 mm air hole</b> under the motor and one near the tail: the speed controller needs moving air.`, done: 'Both lids stay shut when you shake it upside down.' });
  const glass = 0x8fb4c9; for (const k of ['Windshield', 'Rear top']) { const o = cover(cov[k], true, k === 'Windshield' ? glass : C.foam); add(n, o, { ...lid, tag: k, from: [0, 10, 0], anim: a => o.userData.set(a), rest: () => o.userData.set(1) }); }
  for (const k of ['Nose top, lifts off', 'Battery hatch']) { const o = cover(cov[k], true, k === 'Battery hatch' && !high ? glass : C.foam); add(n, o, { ...lid, tag: k, from: [0, 14, 0], late: 0.4 }); }

  // ================================================================= tail
  const [tb, ta] = T.finTab, finPts = [...T.fin, [tb[0], T.top(tb[0])], tb, ta, [ta[0], T.top(ta[0])]];
  const fin = s => add(n, sidePlate(finPts, -0.25, 0.5), { ...tl, tag: 'Fin', from: [0, 15, 0], late: s }), stab = s => add(n, level(E, ty, 0.5), { ...tl, tag: `Tailplane, ${S.tail.half * 2} mm`, from: high ? [0, 0, -16] : [0, 14, 0], late: s });
  n = step({ phase: 'Tail', title: high ? 'Tailplane and fin' : 'Fin, then the T-tail', show: ['body', 'lid', 'tail'], dir: [0.8, 0.6, -1], plans: ['tail'],
    text: high ? `Slide the tailplane in from behind, into the slots, and measure from both tips to the nose: <b>the same left and right</b>. Glue.<br><br>Then the fin: its tab goes through the rear top. Glue a thin strip on each side.` : `The fin carries everything here. Push its tab through the rear top and glue a strip on each side. Put a <b>3 mm bamboo or carbon stick</b> along its front edge.<br><br>Then the tailplane flat on top, with a small triangle of foam in both corners. Measure from both tips to the nose.`, done: 'From behind: tailplane level, fin upright. Nothing wobbles.' });
  if (high) { stab(0); fin(0.35); } else { fin(0); stab(0.35); both(sx => add(n, fPlate([[sx * 2.5, ty], [sx * 20, ty], [sx * 2.5, ty - 20]], 748, 0.5, C.in), { ...tl, tag: sx > 0 ? 'Corner triangles' : '', from: [sx * 9, 0, 0], late: 0.55 })); }

  n = step({ phase: 'Tail', title: 'Elevator and rudder', show: ['body', 'lid', 'tail'], dir: [0.9, 0.55, -1], plans: ['tail', 'pack'],
    text: `Bevel the front edge of each about 45° on the side away from the tape. Then hinge with one strip of good tape: elevator on <b>top</b>, rudder on one side. Bend it over fully and put a second strip inside the gap.<br><br>Glue the horns on and connect the rods. With the servos centered, both surfaces must be straight.`, done: 'Both swing 20° each way with one finger and have no slack.' });
  const ele = hinged(level(T.elev, ty, 0.5), [0, Y(ty + 5), Z(H)], X1); add(n, ele, { ...tl, tag: 'Elevator', from: [0, 0, -12], play: swing(ele) });
  const [ra, rb] = T.rudder, rud = hinged(sidePlate(T.rudder, -0.25, 0.5), [0, Y(ra[1]), Z(ra[0])], [0, (rb[1] - ra[1]) / 10, -(rb[0] - ra[0]) / 10]); add(n, rud, { ...tl, tag: 'Rudder', from: [0, 0, -12], late: 0.35, play: swing(rud) });

  // ================================================================= wing
  const zs = Z(W.x + W.spar), hs = s => up(s) + mid(W.spar / 10 / ch(s)) * ch(s), flo = WY - 1.4, re = W.reach / 10;
  n = step({ phase: 'Wing', title: 'The spar', show: ['wing'], dir: [0.15, 0.8, 1], floor: flo, plans: ['wing', 'tail'],
    text: `Two <b>${W.tube} mm carbon tubes, ${W.reach} mm</b> long${high ? ' (or straight hardwood dowels)' : '. Carbon only: this wing is thin'}. They meet in the middle and rise <b>${W.dih}°</b> to each side.<br><br>Glue them between the two <b>plywood braces</b> with epoxy and bind with thread. Sand carbon before gluing, and wear a <b>mask</b>: the dust is harmful.`, done: `One side flat on the table: the other end is ${R(W.reach * 2 * T.tan)} mm up.` });
  both(sx => add(n, rodAt([0, hs(0), zs], [sx * re, hs(re), zs], W.tube / 20, C.carbon), { ...wg, tag: sx > 0 ? `Spar tubes, ${W.tube} mm` : '', from: [sx * 14, 4, 0] }));
  const Bh = T.brace, br = k => plate([[-9, 9 * T.tan - 0.475], [0, -0.475], [9, 9 * T.tan - 0.475], [9, 9 * T.tan + 0.475], [0, 0.475], [-9, 9 * T.tan + 0.475]], 0.3, C.ply, [0, hs(0), zs + (k > 0 ? W.tube / 20 : -W.tube / 20 - 0.3)], X1, Y1, Z1); for (const k of [1, -1]) add(n, br(k), { ...wg, tag: k > 0 ? 'Plywood braces' : '', from: [0, 0, k * 9], late: 0.4 });

  n = step({ phase: 'Wing', title: 'Thread the ribs on', show: ['wing'], dir: [0.4, 0.75, 1], floor: flo, plans: ['wing'],
    text: `From the middle outward:${list(W.ribs.map(([s, k, ply]) => `<b>${k}</b> at ${s} mm${ply ? ', <b>plywood</b>: the strut pulls here' : T.rib(s).split ? ', in two pieces, one on each side of the tube' : ''}`))}They are 5 mm smaller than the finished wing all round, for the skin. All noses in one line.${high ? '' : ' The winglet closes the tip, so there is no rib.'}`, done: 'Look along the wing from the tip: you see only the first rib.' });
  for (const [s, k, ply] of W.ribs) for (const sx of s ? [1, -1] : [1]) { const q = T.rib(s), th = ply ? 0.3 : 0.5, c = ply ? C.ply : C.in, h = q.hole ? [[q.hole[0] / 10, q.hole[1] / 10, q.hole[2] / 20]] : [], o = grp(...q.parts.map(p => plate(p.map(([x, y]) => [x / 10, y / 10]), th, c, [sx * s / 10 - th / 2, up(s / 10), Z(W.x)], BACK, Y1, X1, h))); add(n, o, { ...wg, tag: sx > 0 ? `Rib ${k}` : '', from: [sx * 14, 7, 0] }); }

  const a0 = W.ail[0] / 10, a1 = W.ail[1] / 10, ak = 0.7324,                 // drawn at the nearest corner of the rounded skin (the plan: 0.75)
     tip = W.half / 10, kink = W.chord.length > 2 ? W.chord[1][0] / 10 : null, seg = (a, b) => [...new Set([a, ...(kink && kink > a && kink < b ? [kink] : []), (a + b) / 2, b])].sort((p, q) => p - q);
  n = step({ phase: 'Wing', title: 'Wrap the skins round', show: ['wing'], dir: [0.5, 0.55, 1], floor: flo, plans: ['wing'],
    text: `Servo wires go in <b>now</b>. Score the leading edge inside and roll the top over a table edge a few times, so that it bends softly.<br><br>Glue the bottom to ribs and spar. Fold the top over, glue, and weigh it down along the rear edge. One half at a time; pack the other tip up <b>${tipUp} mm</b>.<br><br>The top is a little longer along the curve: trim the rear edge flush at the end.`, done: 'Both tips equally high. Seen from behind, neither half is twisted.' });
  both(sx => { for (const [a, b, cut] of [[0, a0, 0], [a0, a1, 1], [a1, tip, 0]]) { const o = wingSkin(seg(a, b), sx, cut ? x => x <= ak + 0.005 : undefined); add(n, o, { ...wg, tag: sx > 0 && !a ? 'Left half' : sx < 0 && !a ? 'Right half' : '', from: [0, -4, 0], anim: k => o.userData.set(k), rest: () => o.userData.set(1) }); if (cut) { const r = wingSkin(seg(a, b), sx, x => x >= ak - 0.005); add(n, r, { ...wg, from: [0, 0, 0], late: 0.85, till: n }); } } });

  n = step({ phase: 'Wing', title: 'Ailerons and their servos', show: ['wing'], dir: [0.9, 0.7, -1], floor: flo, focusSide: true, plans: ['wing', 'pack'],
    text: `Cut them free from <b>${W.ail[0]} to ${W.ail[1]} mm</b> out, the last quarter of the wing. Bevel the front edge underneath, hinge with tape on <b>top</b>.<br><br>The servos lie <b>on their side</b> in a pocket from below, ${W.servo[0]} mm out: the wing is too thin for them to stand. They stick out a few millimeters. Both share GPIO 25 and move opposite ways by themselves.`, done: 'Each aileron swings with one finger and comes back to the middle.' });
  both(sx => { const p = s => [sx * s, up(s) + T.foil(ak)[0] * ch(s), Z(W.x) - ak * ch(s)], a = p(a0), b = p(a1), h = hinged(wingSkin(seg(a0, a1), sx, x => x >= ak - 0.005), a, b.map((v, i) => v - a[i])); add(n, h, { ...wg, tag: sx > 0 ? 'Aileron' : '', from: [0, 2, -9], play: swing(h, sx * 0.3) });
    const [s, x] = W.servo.map(v => v / 10), yb = up(s) + T.foil(x / ch(s))[1] * ch(s), ya = up(a0 + 1) + T.foil(ak + 0.05)[1] * ch(a0); add(n, grp(boxAt(2.4, 1.2, 2.3, C.servo, sx * s, yb + 0.35, Z(W.x) - x, 0.4), boxAt(0.3, 1.5, 0.5, 0xf2f2f2, sx * (s + 1.45), yb - 0.5, Z(W.x) - x), rodAt([sx * (s + 1.45), yb - 1.1, Z(W.x) - x], [sx * (s + 1.45), ya - 0.7, Z(W.x) - ak * ch(a0) - 0.6], 0.08, C.steel, 0.9)), { ...wg, tag: sx > 0 ? 'Servo on its side' : '', from: [0, -10, 0], late: 0.3 }); });

  if (S.winglet) { n = step({ phase: 'Wing', title: 'Winglets', show: ['wing'], dir: [0.9, 0.5, -0.7], floor: flo, focusSide: true, plans: ['wing'],
    text: 'One on each tip, leaning <b>15° outward</b> from straight up. Sand the end of the wing to that angle first, then glue with a thin fillet.<br><br>They close the wing tip too. Keep them equal: one that leans more makes the plane turn.', done: 'From the front, both lean the same.' });
    both(sx => { const A = 15 * KIT.DEG; add(n, plate(S.winglet.map(([x, y]) => [x / 10, y / 10]), 0.5, C.foam, [sx * tip, up(tip) - 0.3, Z(W.x)], BACK, [sx * Math.sin(A), Math.cos(A), 0], [sx * Math.cos(A), -Math.sin(A), 0]), { ...wg, tag: sx > 0 ? 'Winglet' : '', from: [sx * 12, 0, 0] }); }); }

  const [kg, sup] = S.load, gf = high ? 0 : -3; n = step({ phase: 'Wing', title: 'Load test, before it ever flies', show: ['wing', 'test'], dir: [0.15, 0.25, 1], floor: gf,
    text: `Put the wing on two soft supports, each <b>${sup} cm</b> from the middle. Hang <b>${kg} kg</b> from the middle, slowly: water bottles in a bag. That is three times the weight of the plane, as in a hard turn.<br><br>Hold it for a minute. Keep your feet away.`, done: 'It bends evenly, nothing cracks, and it springs back straight. Creaks or stays bent? Stronger spar first.' });
  const bs = up(sup) + T.foil(0.3)[1] * ch(sup); both(sx => add(n, grp(boxAt(4, bs - gf - 0.8, 10, C.ply, sx * sup, (bs + gf - 0.8) / 2, Z(W.x) - 6), boxAt(4.4, 0.8, 10, 0x555a63, sx * sup, bs - 0.4, Z(W.x) - 6)), { group: 'test', tag: sx > 0 ? `Soft support, ${sup} cm out` : '', from: [0, -14, 0], till: n }));
  const bw = WY - 1; add(n, grp(wireAt([[0, bw + 1, zs], [0, bw - 1.5, zs], [0, gf + 8, zs]].filter((p, i, q) => !i || p[1] < q[i - 1][1]), 0.2, C.black), ...[-1.9, 1.9].map(x => { const o = soft(mesh(new THREE.CylinderGeometry(1.7, 1.7, 6.4, 24), 0x6fa8d8, 0.2)); o.position.set(x, gf + 4.4, zs); return o; })), { group: 'test', tag: `${kg} kg of water`, from: [0, -8, 0], late: 0.4, till: n });

  // ================================================================= together
  n = step({ phase: 'Together', title: 'Wing on the body', show: ['body', 'lid', 'tail', 'wing'], dir: high ? [0.75, 0.7, 1] : [0.75, -0.15, 1], floor: null, wingDown: high ? 1 : -1, plans: ['tail'],
    text: `${high ? 'The wing lies on the cabin' : 'The wing closes the belly from below'}, its front edge at <b>x ${W.x}</b>. Two <b>M4 nylon bolts</b> go into the plywood seats: in a crash they break before the wing does.<br><br>Before drilling, measure from each wing tip to the tail: <b>the same on both sides</b>.${high ? '<br><br>Then the two <b>struts</b>, from the lower cabin edge to plywood rib C. Here they carry load: glue and bind them, or use 3 mm bamboo inside the foam.' : ''}`, done: `Equal distances, wing and tailplane level, and the wing comes off with two bolts${high ? ' and two strut ends' : ''}.` });
  for (const [i, x] of seats.entries()) { const y0 = Y(seatY(x)), q = (x - W.x) / T.chord(0), t = high ? WY + T.foil(q)[0] * ch(0) : WY + T.foil(q)[1] * ch(0), e = high ? 0.3 : -0.3; add(n, grp(rodAt([0, y0 - (high ? 0.6 : -0.6), Z(x)], [0, t + e, Z(x)], 0.2, 0xf4f4f4), rodAt([0, t, Z(x)], [0, t + e, Z(x)], 0.45, 0xf4f4f4)), { ...body, tag: i ? '' : 'M4 nylon bolts', from: [0, high ? 14 : -14, 0], late: 0.55 }); }
  if (S.strut) both(sx => { const a = [sx * (T.half(W.x + 60) / 10 + 0.1), Y(-50), Z(W.x + 62)], s = S.strut / 10, b = [sx * s, up(s) + T.foil(0.3)[1] * ch(s), Z(W.x + 54)], A = new THREE.Vector3(...a), D = new THREE.Vector3(...b), L = A.distanceTo(D), o = mesh(new THREE.BoxGeometry(0.5, L, 1.8), C.foam); o.position.copy(A).add(D).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.sub(A).normalize()); add(n, o, { group: 'strut', from: [sx * 10, -6, 0], tag: sx > 0 ? 'Struts' : '', late: 0.65 }); });
  const show = [...all, 'strut'], lastShow = [...show, 'elec'];

  const G = S.gear, wheel = (x, y, z, r) => { const t = soft(mesh(new THREE.TorusGeometry(r * 0.7, r * 0.3, 14, 30), C.black, 0.9)), h = soft(mesh(new THREE.CylinderGeometry(r * 0.48, r * 0.48, r * 0.4, 20), 0xdfe3e8, 0.4)); t.rotation.y = h.rotation.z = Math.PI / 2; const g = grp(t, h); g.position.set(x, y, z); return g; };
  n = step({ phase: 'Together', title: 'Landing gear', show, dir: [0.9, 0.15, 1], floor: 0, plans: ['tail'],
    text: `Bend the legs from <b>2.5 mm spring wire</b>. Main wheels ${R(G.main - T.cgX)} mm <b>behind</b> the balance point, ${G.track * 2} mm apart. ${high ? 'They sit on the plywood plate inside, sewn on with wire and glued.' : 'Their plate goes <b>into the underside of the wing</b>, glued to the middle ribs: on this plane the wing stands on the wheels.'}<br><br>The nose leg turns in its plate at x ${G.nose}. A long rod in a plastic tube joins it to the <b>rudder servo</b>. Use the inner hole of the servo arm: the wheel must turn less than the rudder.`, done: 'It stands level, rolls straight for 3 m, and the nose wheel is straight when the rudder is.' });
  const gy = high ? Y(T.bot(G.main)) : WY + T.foil((G.main - W.x) / T.chord(0))[1] * ch(0), gr = G.r / 10, nr = G.noseR / 10; if (!high) add(n, boxAt(7, 0.3, 4, C.ply, 0, gy + 0.1, Z(G.main)), { group: 'gear', tag: 'Gear plate, in the wing', from: [0, -8, 0] });
  both(sx => add(n, grp(rodAt([sx * 2, gy, Z(G.main)], [sx * (G.track / 10 - 0.9), gr + 0.3, Z(G.main)], 0.13, C.steel, 0.9), rodAt([sx * (G.track / 10 - 0.9), gr + 0.3, Z(G.main)], [sx * (G.track / 10 + 0.5), gr, Z(G.main)], 0.13, C.steel, 0.9), wheel(sx * G.track / 10, gr, Z(G.main), gr)), { group: 'gear', tag: sx > 0 ? 'Main wheels' : '', from: [sx * 12, 0, 0] }));
  add(n, grp(rodAt([0, Y(-12), Z(G.nose)], [0, nr + 1, Z(G.nose - 2)], 0.13, C.steel, 0.9), rodAt([0.9, nr + 1, Z(G.nose - 2)], [0.9, nr, Z(G.nose - 2)], 0.1, C.steel, 0.9), rodAt([0, nr + 1, Z(G.nose - 2)], [0.9, nr + 1, Z(G.nose - 2)], 0.1, C.steel, 0.9), rodAt([-0.5, nr, Z(G.nose - 2)], [0.9, nr, Z(G.nose - 2)], 0.1, C.steel, 0.9), wheel(0, nr, Z(G.nose - 2), nr)), { group: 'gear', tag: 'Nose gear', from: [0, -10, 0], late: 0.2 });
  const ry = high ? [-12, -10, -8, -14, 8] : [-12, -10, -2, -6, 5]; add(n, wireAt([[1.2, Y(ry[0]), Z(G.nose + 2)], [1.8, Y(ry[1]), Z(128)], [1.9, Y(ry[2]), Z(F[1].x)], [1.3, Y(ry[3]), Z(F[2].x)], [0.5, Y(ry[4]), Z(F.at(-1).x)], [0.5, Y(svY) + 1.2, Z(sv - 6)]], 0.1, 0xd8dce2), { ...el, tag: '', from: [0, 12, 0], late: 0.4 });

  n = step({ phase: 'Together', title: 'Motor and speed controller', show: lastShow, dir: [0.75, 0.4, 1], floor: 0,
    text: `<b>The propeller stays in the box.</b>${list(['motor 2814 on the firewall, pointing <b>2° right and 2° down</b> as seen from the pilot\'s seat: one thin washer under the left and one under the upper screw', 'speed controller right behind it, under the nose top, with foam tape and a zip tie', 'its signal wire goes to <b>GPIO 27</b>', 'its red wire: read step 4-1 under Build steps. <b>Never two supplies at once</b>'])}`, done: 'The motor turns freely by hand and nothing touches its bell.' });
  const cy = (r, h, c, z, m) => { const o = soft(mesh(new THREE.CylinderGeometry(r, r, h, 32), c, 0.3, m)); o.rotation.x = Math.PI / 2; o.position.set(0, Y(0), z); return o; };
  add(n, grp(cy(1.75, 2.4, C.steel, Z(-14), 0.8), cy(1.2, 0.5, C.black, Z(-29), 0.3), cy(0.2, 2.2, C.steel, Z(-40), 0.9)), { ...el, tag: 'Motor 2814', from: [0, 0, 14] }); add(n, boxAt(2.6, 0.9, 4.8, C.yel, 0, Y(-22), Z(75), 0.5), { ...el, tag: 'Speed controller', from: [0, 15, 0], late: 0.3 });

  const fcY = high ? T.bot(S.bay.fc) + 10 : T.floorY + 10, rxY = T.bot(S.bay.rx) + 10, batX = Math.min(Math.max(B.battery, S.tray[0] + 52), high ? S.tray[1] - 54 : S.tray[1] - 53), batY = T.trayY + 17.5;
  n = step({ phase: 'Together', title: 'Boards and battery', show: lastShow.filter(g => g !== 'wing' && g !== 'strut'), dir: [0.75, 0.9, 0.5], floor: 0, xray: true,
    text: `${list([`<b>flight controller</b> flat at about x ${S.bay.fc}, near the balance point, on foam tape${high ? ', on the belly under the tray' : ', at the front of the tray'}`, `<b>receiver</b> in front of it, x ${S.bay.rx}, its antenna away from thick wires`, `GPS under the rear top, label up: it must see the sky`, `battery 3S 2200 on the tray, its middle at about <b>x ${R(batX)}</b>`])}${high ? 'The battery slides in through the hatch behind the wing and forward through F4.<br><br>' : ''}Not soldered yet? Close this and choose <b>Solder the flight controller</b>.`, done: 'Nothing can slide, and no wire can touch a pushrod.' });
  const pcb = (w, l, y, x, chip) => grp(boxAt(w, 0.2, l, C.pcb, 0, y, x), boxAt(w * 0.45, 0.5, l * 0.6, chip, 0, y + 0.4, x)); add(n, pcb(6.6, 8.6, Y(fcY), Z(S.bay.fc), C.black), { ...el, tag: 'Flight controller', from: [0, 18, 0] }); add(n, pcb(4.8, 6, Y(rxY), Z(S.bay.rx), 0x2675bd), { ...el, tag: 'Receiver', from: [0, 18, 0], late: 0.1 });
  const gx = high ? 530 : 470; add(n, boxAt(2.5, 0.6, 2.5, 0xc8a24a, 0, Y(T.top(gx) - 10), Z(gx)), { ...el, tag: 'GPS', from: [0, 18, 0], late: 0.2 }); add(n, boxAt(3.4, 2.5, 10.5, C.yel, 0, Y(batY), Z(batX), 0.5), { ...el, tag: 'Battery 3S 2200', from: [0, 20, 0], late: 0.45 });

  n = step({ phase: 'Together', title: 'Balance it', show: [...lastShow, 'cg'], all: true, dir: [0.75, 0.1, 1], floor: 0,
    text: `Battery in, lids closed, <b>propeller off</b>. Lift the plane with two fingertips under the wing, <b>${W.cg} mm</b> behind the front edge (x ${T.cgX}).<br><br>It should hang level or slightly nose down. Tail drops? Battery forward. Nose drops a lot? Battery back. Mark the place inside. <b>Never fly it tail-heavy.</b><br><br>Then weigh it: about ${grams} g is expected. Over ${stop} g, find out why first.`, done: 'Level on two fingers, battery place marked, weight written down.' });
  const cs = high ? 9 : 11; both(sx => add(n, soft(mesh(new THREE.ConeGeometry(1.5, 7, 28), C.yel, 0.4)), { group: 'cg', tag: sx > 0 ? `Lift here: ${W.cg} mm behind the front edge` : '', from: [0, -10, 0], at: [sx * cs, up(cs) + T.foil(W.cg / T.chord(0))[1] * ch(cs) - 3.55, Z(T.cgX)] }));

  step({ phase: 'Finish', title: 'The airframe is done', show: lastShow, dir: [0.8, 0.4, 1], floor: 0,
    text: `Round every outside edge with fine sandpaper and close gaps with tape. Paint adds weight: one thin coat, then balance it again.<br><br><b>Next, with the propeller still off:</b> phases 4b and 5 under Build steps, setup of the flight controller and the checks. Fly the ${name} in the Sim meanwhile.`, done: 'Everything on the plane is firm. Shake it gently: no rattle.' });
  return out;
}

/* trainer-plans.js — the airframes of Project-C (Cessna 172 and DA-40), ONE source for the printed cut plans
   (js/sketch.js) and the 3D building guide (js/airframe-trainers.js). Nothing is typed twice: change a number here
   and both follow. Checked by tools/test-calcs.mjs (every part fits its neighbor, the boards fit, the balance works).
   mm. x = from the front of the body, y = above the motor's shaft line, s = sideways from the middle of the plane. */
(function (root) {
  const at = (pts, x) => { let i = 0; while (i < pts.length - 2 && x > pts[i + 1][0]) i++; const [a, b] = [pts[i], pts[i + 1]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); };
  const foilOf = code => { const m = +code[0] / 100, p = +code[1] / 10, t = +code.slice(2) / 100; return x => { const q = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4), c = x < p ? m / (p * p) * (2 * p * x - x * x) : m / (1 - p) ** 2 * (1 - 2 * p + 2 * p * x - x * x); return [c + q, c - q]; }; };
  const FOAM = 5, PLY = 3;
  const SPEC = {
    c172: {
      name: 'Cessna 172', z0: 36.2, yT: 14.5, len: 724, joint: 430, high: true,
      top: [[0, 25], [128, 34], [200, 50], [390, 50], [724, 34]], bot: [[0, -38], [128, -58], [330, -58], [724, 2]], wide: [[0, 37], [128, 45], [390, 45], [724, 12]],
      wing: { half: 540, chord: [[0, 175], [255, 175], [540, 122]], code: '2412', x: 210, dih: 1.8, cg: 48, spar: 52, tube: 8, reach: 340, ribs: [[0, 'A'], [45, 'A'], [150, 'B'], [265, 'C', true], [400, 'D'], [537, 'E']], ail: [300, 510, 0.75], servo: [330, 80] },
      formers: [['F2', 128], ['F3', 205], ['F4', 385], ['F5', 600]],
      fin: [[510, 'deck'], [600, 62], [682, 152], [700, 163], [744, 163], [724, 'deck']], tab: [560, 715], rudder: [[724, 36], [744, 163], [784, 160], [774, 48]],
      tail: { y: 13, half: 180, le: [660, 682], hinge: 724, te: [758, 752], through: true },
      gear: { main: 317, track: 124, r: 21.7, nose: 60, noseR: 19 }, strut: 265,
      tray: [235, 382, 5], bay: { fc: 285, rx: 167, servo: 560 }, load: [2.2, 24], mass: 0.73,
    },
    da40: {
      name: 'DA-40', z0: 37.4, yT: 14.5, len: 742, joint: 430, high: false,
      top: [[0, 24], [128, 31], [215, 58], [320, 58], [520, 32], [742, 26]], bot: [[0, -34], [100, -52], [410, -52], [520, -20], [742, -6]], wide: [[0, 36], [128, 48], [330, 48], [520, 22], [742, 12]],
      wing: { half: 515, chord: [[0, 164], [515, 84]], code: '2413', x: 232, dih: 5, cg: 37, spar: 45, tube: 6, reach: 250, ribs: [[0, 'A'], [48, 'A'], [150, 'B'], [250, 'C'], [380, 'D']], ail: [270, 490, 0.75], servo: [290, 50] },
      formers: [['F2', 128], ['F3', 222], ['F4', 405, 'on tray'], ['F4, below', 405, 'below'], ['F5', 560]],
      fin: [[620, 'deck'], [662, 46], [712, 130], [764, 130], [742, 'deck']], tab: [650, 734], rudder: [[742, 24], [761, 114], [800, 114], [788, 24]],
      tail: { y: 130, half: 165, le: [714, 730], hinge: 766, te: [798, 790], through: false },
      gear: { main: 322, track: 126, r: 19, nose: 62, noseR: 17 }, winglet: [[0, 0], [84, 0], [66, 72], [30, 72]],
      tray: [222, 480, null], bay: { fc: 273, rx: 175, servo: 600 }, load: [2.2, 22], mass: 0.72,
    },
  };

  function craft(key) {
    const S = SPEC[key], W = S.wing, foil = foilOf(W.code), top = x => at(S.top, x), bot = x => at(S.bot, x), half = x => at(S.wide, x), chord = s => at(W.chord, s), tan = Math.tan(W.dih * Math.PI / 180);
    const xs = Array.from({ length: 61 }, (_, i) => 0.5 * (1 - Math.cos(Math.PI * i / 60))), low = Math.min(...xs.map(x => foil(x)[1])), mid = x => (foil(x)[0] + foil(x)[1]) / 2;
    // the height of the wing's chord line in the middle: a high wing lies on the cabin, a low one closes the belly
    const wy = S.high ? 50 - low * chord(0) : -49 - low * chord(0);
    // the side panels lean inward at the nose and the tail, so on the flat sheet they are a little longer than x
    const slant = x => { let u = 0, a = 0; for (const [b] of [...S.wide.slice(1), [1e9]]) { const e = Math.min(x, b); if (e > a) u += Math.hypot(e - a, half(e) - half(a)); a = b; if (b >= x) break; } return u; };
    const along = (line, a, b) => { const k = [a, ...line.map(p => p[0]).filter(x => x > a && x < b), b]; let u = 0; return k.map((x, i) => { if (i) u += Math.hypot(x - k[i - 1], at(line, x) - at(line, k[i - 1])); return [x, u]; }); };
    // the wing's upper surface where it passes the body side, as a notch in the belly line (low wing only)
    const notch = S.high ? null : xs.map(q => { const s = 48, c = chord(s); return [W.x + q * c, wy + s * tan + foil(q)[0] * c + 1]; });
    const edge = (line, a, b) => { const k = [...new Set([a, ...line.map(p => p[0]).filter(x => x > a && x < b), ...S.wide.map(p => p[0]).filter(x => x > a && x < b), b])].sort((p, q) => p - q); return k.map(x => [x, at(line, x)]); };
    // one side panel from x = a to b, as [x, y]; `flat` gives it as it lies on the sheet
    const side = (a, b) => {
      let lower = edge(S.bot, a, b); if (notch && a < W.x) { const n = notch.filter(p => p[0] >= a && p[0] <= b); lower = [...lower.filter(p => p[0] < W.x), [W.x, bot(W.x)], ...n, [notch.at(-1)[0], bot(notch.at(-1)[0])], ...lower.filter(p => p[0] > notch.at(-1)[0])]; }
      const pts = [...edge(S.top, a, b)];
      if (S.tail.through && b === S.len) { const y = S.tail.y; pts.push([b, y + FOAM], [S.tail.le[0], y + FOAM], [S.tail.le[0], y]); pts.push([b, y]); }
      return [...pts, ...lower.reverse()];
    };
    const flat = pts => pts.map(([x, y]) => [slant(x), y]);
    // a cover between the two sides: outline on the flat sheet [length along it, sideways], and its bends
    const cover = (line, a, b) => { const k = [...new Set([...along(line, a, b).map(p => p[0]), ...S.wide.map(p => p[0]).filter(x => x > a && x < b)])].sort((p, q) => p - q), u = x => { const t = along(line, a, x); return t.at(-1)[1]; };
      const xs = k, e = k.map(x => [x === a ? 0 : u(x), half(x) - FOAM]); return { pts: [...e, ...e.slice().reverse().map(([p, q]) => [p, -q])], folds: line.map(p => p[0]).filter(x => x > a && x < b).map(x => [u(x), half(x) - FOAM]), xs, a, b, line, len: e.at(-1)[0] }; };
    const notchEnd = notch ? Math.ceil(notch.at(-1)[0]) : 0;
    const covers = S.high ? [['Belly, front', cover(S.bot, PLY, S.joint)], ['Belly, rear', cover(S.bot, S.joint, S.len)], ['Nose top, lifts off', cover(S.top, PLY, 128)], ['Windshield', cover(S.top, 128, 200)], ['Battery hatch', cover(S.top, 390, 500)], ['Rear top', cover(S.top, 500, S.len)]]
      : [['Belly, front', cover(S.bot, PLY, W.x)], ['Belly, rear', cover(S.bot, notchEnd, S.len)], ['Nose top, lifts off', cover(S.top, PLY, 128)], ['Windshield', cover(S.top, 128, 215)], ['Battery hatch', cover(S.top, 215, S.joint)], ['Rear top', cover(S.top, S.joint, S.len)]];
    const floorY = S.high ? -58 + FOAM : Math.max(...notch.map(p => p[1])) + 1;            // what the boards stand on: the belly, or a floor above the wing
    const former = ([name, x, part]) => { const lo = part === 'on tray' ? floorY + FOAM : part === 'below' ? bot(x) + FOAM : notch && x > W.x && x < notchEnd ? floorY + FOAM : bot(x) + FOAM, hi = part === 'below' ? floorY : top(x) - FOAM * (S.high && x >= 200 && x <= 390 ? 0 : 1); return { name, x, w: 2 * (half(x) - FOAM), h: hi - lo, y: (hi + lo) / 2 }; };
    const trayY = S.tray[2] ?? floorY;                          // underside of the battery tray (low wing: it is also the floor above the wing)
    const tray = [...new Set([S.tray[0], ...S.wide.map(p => p[0]).filter(x => x > S.tray[0] && x < S.tray[1]), S.tray[1]])].map(x => [x, half(x) - FOAM]);
    // openings: wires through the front ones, the battery through F4, pushrods through F5
    const open = f => (f.name === 'F4, below' ? {} : f.name === 'F4' ? { rect: [-25, trayY + FOAM, 50, Math.min(34, f.y + f.h / 2 - trayY - FOAM - 6)], ...(S.high ? { round: [0, -14, 34] } : {}) } : { round: [0, f.y, f.name === 'F5' ? 18 : 40] });
    const firewall = { w: 2 * (half(0) - FOAM), h: top(0) - bot(0) - 2 * FOAM, y: (top(0) + bot(0)) / 2 };
    const deck = x => top(x), fill = pts => pts.map(([x, y]) => [x, y === 'deck' ? deck(x) : y]);
    const fin = fill(S.fin), tail = S.tail, finTab = [[S.tab[1], deck(S.tab[1]) - FOAM], [S.tab[0], deck(S.tab[0]) - FOAM]];
    const stab = [[0, tail.le[0]], [tail.half, tail.le[1]], [tail.half, tail.hinge], [-tail.half, tail.hinge], [-tail.half, tail.le[1]]], elev = [[-tail.half, tail.hinge], [tail.half, tail.hinge], [tail.half, tail.te[1]], [0, tail.te[0]], [-tail.half, tail.te[1]]];
    // wing skin: how long the curved surfaces are, per mm of chord
    const arc = k => { let t = 0; for (let i = 1; i < xs.length; i++) t += Math.hypot(xs[i] - xs[i - 1], foil(xs[i])[k] - foil(xs[i - 1])[k]); return t; }, ku = arc(0), kl = arc(1);
    const rib = (s, holes) => { const c = chord(s), U = [], D = []; for (let x = 4; x <= c - 3; x += 3) { const [u, d] = foil(x / c).map(v => v * c), a = u - FOAM, b = d + FOAM; if (a - b > 1.5) { U.push([x, a]); D.push([x, b]); } } const hole = s <= W.reach ? [W.spar, mid(W.spar / c) * c, W.tube] : null, deep = (foil(W.spar / c)[0] - foil(W.spar / c)[1]) * c - 2 * FOAM;
      // too thin for a hole: the rib is made in two pieces, one in front of the tube and one behind it
      if (hole && deep < W.tube + 2.2) { const f = [W.spar - W.tube / 2, W.spar + W.tube / 2], cut = (lo, hi) => { const u = U.filter(p => p[0] > lo && p[0] < hi), d = D.filter(p => p[0] > lo && p[0] < hi); return [...u, ...d.reverse()]; }; return { c, parts: [cut(0, f[0]), cut(f[1], c)], hole: null, split: true }; }
      return { c, parts: [[...U, ...D.reverse()]], hole }; };
    const strut = S.strut && Math.hypot(S.strut - 42, wy + S.strut * tan + foil(W.spar / chord(S.strut))[1] * chord(S.strut) + 50);
    const area = p => Math.abs(p.reduce((t, a, i) => { const b = p[(i + 1) % p.length]; return t + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
    const brace = { half: 90, h: 9.5, tan };
    return { key, S, W, foil, mid, top, bot, half, chord, tan, wy, slant, side, flat, cover, covers, notch, notchEnd, floorY, former, formers: S.formers.map(former).map(f => ({ ...f, open: open(f) })), trayY, tray, firewall, fin, finTab, rudder: S.rudder, stab, elev, ku, kl, rib, strut, brace, area, FOAM, PLY, cgX: W.x + W.cg };
  }

  // Weight and balance from the parts themselves. foam in g/m²; the rest are the parts list's masses (estimates).
  function balance(c, { foam = 250, battery = 180 } = {}) {
    const S = c.S, W = c.W, k = foam / 1e6, P = [], add = (name, g, x) => P.push([name, g, x]);
    const cen = p => { let A = 0, X = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length], q = a[0] * b[1] - b[0] * a[1]; A += q; X += (a[0] + b[0]) * q; }); return X / (3 * A); };
    for (const [a, b] of [[0, S.joint], [S.joint, S.len]]) { const p = c.side(a, b); add('sides', 2 * c.area(p) * k, cen(p)); }
    for (const [, v] of c.covers) add('covers', c.area(v.pts) * k, (v.a + v.b) / 2);
    c.formers.forEach(f => add('formers', f.w * f.h * 0.6 * k, f.x)); add('firewall + plywood', 22, 40); add('battery tray', 2 * c.area([...c.tray, [c.S.tray[1], 0], [c.S.tray[0], 0]]) * k, (c.S.tray[0] + c.S.tray[1]) / 2);
    let wing = 0, wx = 0; for (let s = 2.5; s < W.half; s += 5) { const g = 2 * 5 * c.chord(s) * (c.ku + c.kl) * k; wing += g; wx += g * (W.x + c.chord(s) * 0.48); } add('wing skins', wing, wx / wing); add('ribs, spar, struts', 38, W.x + W.spar);
    add('fin + rudder', (c.area(c.fin) + c.area(c.rudder)) * k, cen(c.fin) + 15); add('tailplane', (c.area(c.stab.map(p => p)) + c.area(c.elev)) * k, S.tail.hinge - 20);
    add('motor', 70, -14); add('propeller + spinner', 16, -38); add('ESC', 28, 70); add('landing gear', 36, 0.7 * S.gear.main + 0.3 * S.gear.nose); add('2 servos in the body + pushrods', 30, S.bay.servo + 40); add('2 aileron servos', 20, W.x + 70);
    add('flight controller', 55, S.bay.fc); add('receiver + radio', 50, S.bay.rx); add('glue, tape, wires', 45, 300);
    const m = P.reduce((t, p) => t + p[1], 0), mx = P.reduce((t, p) => t + p[1] * p[2], 0), need = (c.cgX * (m + battery) - mx) / battery;   // where the battery's middle must be
    return { parts: P, empty: m, total: m + battery, battery: need };
  }
  root.HXTrainer = { SPEC, craft, balance, FOAM, PLY };
})(typeof window !== 'undefined' ? window : globalThis);

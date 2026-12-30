// q400-balance.js: weight, balance and thrust of the Q400, from the builder's own scale
// (project-q400.html #balance). Every weight and place in ITEMS is an estimate until a real weight is
// typed over it. x = middle of the part, mm from the nose, read from the cut plans (sketch.js).
// tools/test-calcs.mjs checks the numbers against the manual, the plans and the Sim.
(() => {
  'use strict';
  const PLANE = { area: 0.21025, le: 653, target: 48, lo: 45, hi: 50, mac: 153.5, tray: [285, 645], good: 1200, max: 1400, clMax: 1.2 };
  const ITEMS = [
    ['fus', 'Fuselage', 190, 730], ['wing', 'Wing (foam)', 150, 737], ['spar', 'Wing spars', 45, 706], ['nac', '2 nacelles', 44, 742],
    ['fire', '2 firewalls', 16, 588], ['tail', 'Tail with fin', 55, 1525], ['main', 'Main gear, 2 legs', 60, 765], ['nose', 'Nose gear', 24, 147],
    ['mot', '2 motors', 112, 560], ['esc', '2 ESCs', 50, 626], ['prop', '2 propellers', 28, 522], ['pm', 'Power module', 20, 860],
    ['wire', 'Battery wires', 30, 660], ['srv', '5 servos', 45, 881], ['fc', 'Flight controller', 25, 701], ['rx', 'Receiver', 12, 790], ['gps', 'Radio and GPS', 18, 865],
  ];
  const BATT = { g: 280, len: 135 };
  const TAIL_X = 1500, NOSE_X = 60;           // where extra weight would go

  // Air density at a height, standard day (the Sim's formula)
  const rho = h => 1.225 * (1 - 2.25577e-5 * h) ** 4.2559;
  const stall = (g, h) => Math.sqrt(2 * g / 1000 * 9.81 / (rho(h) * PLANE.area * PLANE.clMax));   // m/s
  const loading = g => g / (PLANE.area * 100);                                                    // g/dm²

  // mine = { id: grams }, extra = { g, x }: where must the battery's middle go?
  function balance({ mine = {}, batt = BATT.g, len = BATT.len, extra = { g: 0, x: 0 } } = {}) {
    let g = extra.g, m = extra.g * extra.x;
    for (const [id, , est, x] of ITEMS) { const w = mine[id] ?? est; g += w; m += w * x; }
    const total = g + batt, goal = PLANE.le + PLANE.target, put = at => ((PLANE.le + at) * total - m) / batt;
    const min = PLANE.tray[0] + len / 2, max = PLANE.tray[1] - len / 2, want = put(PLANE.target), at = Math.min(max, Math.max(min, want));
    const cgx = (m + batt * at) / total;
    const need = Math.abs(want - at) < 0.5 ? null : cgx < goal ? { end: 'tail', g: total * (goal - cgx) / (TAIL_X - goal) } : { end: 'nose', g: total * (cgx - goal) / (goal - NOSE_X) };
    return { total, want, at, min, max, front: put(PLANE.lo), back: put(PLANE.hi), cg: cgx - PLANE.le, need, loading: loading(total) };
  }
  // The finished plane balances `cg` mm behind the leading edge: slide the battery by this many mm (+ = back)
  const slide = (total, cg, batt) => total * (PLANE.target - cg) / batt;
  // grams of pull: each motor alone, both together if measured
  function thrust(l, r, both, total) {
    const all = both || l + r, diff = Math.abs(l - r) / ((l + r) / 2) * 100, ratio = all / total;
    return { all, diff, ratio, matched: diff <= 10, verdict: ratio >= 0.9 ? 'ok' : ratio >= 0.65 ? 'weak' : 'no' };
  }
  window.Q400Balance = { PLANE, ITEMS, BATT, balance, slide, thrust, stall, loading, rho };

  const box = document.getElementById('q4Calc'); if (!box) return;
  const $ = id => document.getElementById(id), KEY = 'hangarx.q400';
  const NUM = [['q4Batt', 100, 700], ['q4Len', 60, 200], ['q4ExtraG', 0, 400], ['q4ExtraX', 0, 1640], ['q4Field', 0, 4500], ['q4Total', 500, 3000], ['q4Cg', 0, 150], ['q4L', 50, 3000], ['q4R', 50, 3000], ['q4Both', 50, 5000]];
  let s = {}; try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* first visit */ }
  $('q4Rows').innerHTML = ITEMS.map(([id, name, est, x]) => `<tr><td><label for="q4-${id}">${name}</label><small>${x} mm</small></td><td>${est}</td><td><input id="q4-${id}" type="number" min="0" max="900" step="1" inputmode="decimal" placeholder="${est}"></td></tr>`).join('');
  const all = [...ITEMS.map(([id]) => [`q4-${id}`, 0, 900]), ...NUM];
  const fill = () => all.forEach(([id]) => { $(id).value = s[id] ?? ''; });
  const val = ([id, lo, hi]) => {               // number, or null when empty or impossible (then marked)
    const t = $(id).value, v = Number(t), ok = t !== '' && v >= lo && v <= hi;
    $(id).setAttribute('aria-invalid', String(!ok && (t !== '' || $(id).validity.badInput)));
    return ok ? v : null;
  };
  const cm = mm => (mm / 10).toFixed(1);

  function picture(b, len) {
    const X = v => 20 + v * 0.585, r = (x, y, w, h, a) => `<rect x="${X(x)}" y="${y}" width="${w * 0.585}" height="${h}" ${a}/>`;
    const cgx = PLANE.le + b.cg, t = (x, y, s, a = 'middle') => `<text x="${X(x)}" y="${y}" text-anchor="${a}">${s}</text>`;
    $('q4Pic').innerHTML = `<path d="M${X(0)} 92 Q${X(40)} 64 ${X(190)} 62 H${X(1080)} L${X(1560)} 66 L${X(1640)} 72 L${X(1080)} 116 H${X(160)} Q${X(30)} 112 ${X(0)} 92Z" class="q4-body"/>
      <path d="M${X(1400)} 66 L${X(1500)} 14 H${X(1610)} L${X(1580)} 66Z" class="q4-body"/>${r(PLANE.le, 50, 160, 10, 'class="q4-wing" rx="4"')}
      ${r(PLANE.tray[0], 104, PLANE.tray[1] - PLANE.tray[0], 3, 'fill="#8a8c92"')}${r(b.at - len / 2, 84, len, 19, 'fill="#f1ab15" rx="3"')}
      ${t(b.at, 134, `battery ${cm(b.at)} cm`)}<path d="M${X(cgx)} 46 l-9 -15 h18z" fill="#fff"/>${t(cgx, 24, `balance ${b.cg.toFixed(0)} mm`)}${t(0, 134, 'nose', 'start')}`;
  }

  function show() {
    const v = {}; for (const row of all) { v[row[0]] = val(row); s[row[0]] = $(row[0]).value; }
    const mine = {}; let own = 0; for (const [id] of ITEMS) if (v[`q4-${id}`] != null) { mine[id] = v[`q4-${id}`]; own++; }
    const batt = v.q4Batt ?? BATT.g, len = v.q4Len ?? BATT.len, field = v.q4Field ?? 2300; if (v.q4Batt != null) own++;
    const extra = v.q4ExtraG && v.q4ExtraX != null ? { g: v.q4ExtraG, x: v.q4ExtraX } : { g: 0, x: 0 };
    const b = balance({ mine, batt, len, extra }), parts = ITEMS.length + 1;
    const real = v.q4Total, kg = real ?? b.total;
    $('q4Own').textContent = own === parts ? 'all your own weights' : `${own} of ${parts} weighed, the rest estimated`;
    $('q4Sum').textContent = `${Math.round(b.total)} g`;
    $('q4SumS').textContent = b.total > PLANE.max ? 'Too heavy: don\'t fly it. Find the heavy part.' : b.total > PLANE.good + 50 ? `Above the 1.2 kg target, ${Math.round(PLANE.max - b.total)} g under the limit.` : 'On target. The limit is 1.4 kg.';
    $('q4Pos').textContent = b.need ? 'Doesn\'t fit' : `${cm(b.want)} cm`;
    const from = Math.max(b.min, b.front), to = Math.min(b.max, b.back);
    $('q4PosS').textContent = b.need
      ? `Even with the battery all the way ${b.need.end === 'tail' ? 'back' : 'forward'} it is ${b.need.end === 'tail' ? 'nose' : 'tail'}-heavy. Move boards ${b.need.end === 'tail' ? 'back' : 'forward'} first, or add about ${Math.ceil(b.need.g)} g at the ${b.need.end}.`
      : `Battery's middle, from the nose. Good from ${cm(from)} to ${cm(to)} cm. ${b.max - b.want < 15 ? `The tray ends ${Math.max(0, Math.round(b.max - b.want))} mm behind it: keep the nose light.` : ''}`;
    $('q4Load').textContent = `${loading(kg).toFixed(0)} g/dm²`;
    const vs = stall(kg, field);
    $('q4LoadS').textContent = `Stalls at about ${vs.toFixed(1)} m/s, approach about ${(vs * 1.3).toFixed(0)} m/s at ${field} m. Wing load test: ${(kg * 3 / 1000).toFixed(1)} kg.`;
    picture(b, len);

    // the finished plane
    let say = 'Type both numbers after the lift test.';
    if (real != null && v.q4Cg != null) {
      const mm = slide(real, v.q4Cg, batt), dir = mm > 0 ? 'back' : 'forward';
      say = Math.abs(v.q4Cg - PLANE.target) < 0.5 ? 'Balanced. Mark where the battery sits.' : `Slide the battery ${Math.abs(mm).toFixed(0)} mm ${dir}, then lift it again.`;
      if (v.q4Cg >= PLANE.lo && v.q4Cg <= PLANE.hi) say = `Good to fly (45 to 50 mm). ${say}`; else say = `Don't fly it like this: ${v.q4Cg > PLANE.hi ? 'tail' : 'nose'}-heavy. ${say}`;
      if (real > PLANE.max) say = `Above 1.4 kg: don't fly it. ${say}`;
    }
    $('q4Slide').textContent = say;

    // motors
    let pull = 'Type the left and the right motor.';
    if (v.q4L != null && v.q4R != null) {
      const p = thrust(v.q4L, v.q4R, v.q4Both, kg);
      pull = `${p.matched ? 'Matched' : 'NOT matched'}: ${p.diff.toFixed(0)} % apart${p.matched ? '' : ` (10 % at most). The ${v.q4L < v.q4R ? 'left' : 'right'} one is weaker: check its propeller, calibrate again, swap the ESCs`}. `
        + `Together ${(p.ratio * 100).toFixed(0)} % of the plane's weight${real == null ? ' (estimated weight)' : ''}: `
        + { ok: 'enough for a calm first flight.', weak: 'weak. Long hard runway, shallow climb, or make it lighter.', no: 'too little. Don\'t fly it.' }[p.verdict]
        + (v.q4Both ? '' : ' Measure both together too: the battery sags more, so it is less than the sum.');
    }
    $('q4Pull').textContent = pull;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage blocked */ }
  }
  box.addEventListener('input', show);
  $('q4Reset').onclick = async () => {
    if (!await UI.confirm({ title: 'Clear your weights?', message: 'All your own numbers in this box go. The estimates stay.', confirmText: 'Clear', danger: true })) return;
    s = {}; fill(); show();
  };
  fill(); show();
})();

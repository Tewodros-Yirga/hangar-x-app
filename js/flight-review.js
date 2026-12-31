// flight-review.js: turns a recorded flight into plain advice (the replay page) and into a
// few numbers that can be compared over many flights (flight log, Progress).
//
//   FlightReview.analyze(session, rows, { cells }) -> { items: [{ level, title, text, suggest, at, key }], metrics, detail }
//   level: 'fix' (sort this out first), 'check', 'good', 'info'
//
// What it can say depends on the recording:
//   flight recorder (Bench -> Blackbox): 25 rows a second with turn rates, outputs, volts, vibration: everything
//   Live / Sim recording: 10 rows a second with attitude, height, battery, link: only slow wobble, battery, link
// All limits below are Hangar-X rules of thumb, not standards: every result is a suggestion.
// Checked against blackbox files flown by the real firmware in the simulator and against made-up signals.
const FlightReview = (() => {
  const LIM = {
    rate: { rRoll: 12, rPitch: 12, rYaw: 15 },    // deg/s RMS of one steady shake
    angle: 1.0,                                   // deg RMS (Live recordings have no turn rates)
    tone: 0.5,                                    // share of the shaking that sits at one speed
    windows: 0.25,                                // share of the flight in which it shows
    vib: [0.15, 0.3], motor: [45, 90], sat: 0.03, hover: 1650,
    cellLow: [3.5, 3.3], cellFull: 4.05, sag: 0.45, link: 80, trim: 25, track: 8,
  };
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const med = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
  const pctl = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
  const num = v => typeof v === 'number' && Number.isFinite(v);

  // One steady shake in v (evenly spaced, fs rows a second): looks at 64 rows at a time.
  // -> { hz, rms, share, i } or null. Slower than lo Hz is flying, not shaking.
  const N = 64, WIN = Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
  const COS = Array.from({ length: N }, (_, i) => Math.cos(2 * Math.PI * i / N)), SIN = Array.from({ length: N }, (_, i) => Math.sin(2 * Math.PI * i / N));
  const W2 = WIN.reduce((a, w) => a + w * w, 0);
  function shake(v, ok, fs, limit, lo) {
    const k0 = Math.max(2, Math.ceil(lo * N / fs)), k1 = N / 2 - 1, hits = [];
    let looked = 0;
    for (let s = 0; s + N <= v.length; s += N / 2) {
      let use = true; for (let i = s; i < s + N; i++) if (!ok[i]) { use = false; break; }
      if (!use) continue;
      looked++;
      const m = mean(v.slice(s, s + N)); let slope = 0, sq = 0;
      for (let i = 0; i < N; i++) { const x = i - (N - 1) / 2; slope += x * (v[s + i] - m); sq += x * x; } slope /= sq;
      const P = new Array(k1 + 1).fill(0); let total = 0, best = k0;
      for (let k = k0; k <= k1; k++) {
        let re = 0, im = 0;
        for (let i = 0; i < N; i++) { const x = (v[s + i] - m - slope * (i - (N - 1) / 2)) * WIN[i], q = (i * k) % N; re += x * COS[q]; im -= x * SIN[q]; }
        P[k] = 2 * (re * re + im * im) / (N * W2); total += P[k]; if (P[k] > P[best]) best = k;
      }
      let p = 0, f = 0; for (let k = Math.max(k0, best - 2); k <= Math.min(k1, best + 2); k++) { p += P[k]; f += P[k] * k; }
      if (p > 0 && Math.sqrt(p) >= limit && p / total >= LIM.tone) hits.push({ hz: f / p * fs / N, rms: Math.sqrt(p), i: s });
    }
    if (looked < 3 || hits.length < 2 || hits.length / looked < LIM.windows) return null;
    const worst = hits.reduce((a, b) => b.rms > a.rms ? b : a);
    return { hz: med(hits.map(h => h.hz)), rms: med(hits.map(h => h.rms)), share: hits.length / looked, i: worst.i };
  }

  // Volts per cell = resting volts + slow discharge x time - sag x load. Least squares; sag = lost at full load.
  function sagOf(rows, use, load, cells) {
    const X = [], Y = []; const t0 = rows[0].t; let l = null, tp = t0;
    rows.forEach((r, i) => {
      const dt = Math.min(1, (r.t - tp) / 1000); tp = r.t;
      const x = load(r); if (!num(x)) return;
      l = l == null ? x : l + (x - l) * (1 - Math.exp(-dt / 2));     // the flight controller smooths its volts over ~2 s: do the same here
      if (use[i] && r.volts > 0) { X.push([1, (r.t - t0) / 1000, l]); Y.push(r.volts / cells); }
    });
    if (Y.length < 300 || pctl(X.map(x => x[2]), 0.98) - pctl(X.map(x => x[2]), 0.02) < 0.2) return null;   // (too little range: it would only be a guess)
    const lm = mean(X.map(x => x[2])), spread = Math.sqrt(mean(X.map(x => (x[2] - lm) ** 2)));
    if (spread < 0.04) return null;                                  // the throttle hardly moved: nothing to learn from
    const A = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    X.forEach((x, n) => { for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) A[i][j] += x[i] * x[j]; A[i][3] += x[i] * Y[n]; } });
    for (let i = 0; i < 3; i++) {
      let p = i; for (let r = i + 1; r < 3; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]];
      if (Math.abs(A[i][i]) < 1e-9) return null;
      for (let r = 0; r < 3; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c < 4; c++) A[r][c] -= f * A[i][c]; }
    }
    const b = A.map((r, i) => r[3] / r[i]), my = mean(Y); let res = 0, tot = 0;
    X.forEach((x, n) => { res += (Y[n] - b[0] - b[1] * x[1] - b[2] * x[2]) ** 2; tot += (Y[n] - my) ** 2; });
    const s = -b[2];
    return tot > 0 && 1 - res / tot > 0.6 && s > 0.02 && s < 1.5 ? s : null;
  }

  // Every clear change of the wanted bank: how long until 63 % of it is reached (t63) and how far it goes past it (over)
  function stepsOf(rows, use, fs) {
    const out = [], n = Math.round(0.4 * fs), hold = Math.round(1.6 * fs);
    for (let i = n; i + n + hold < rows.length; i++) {
      const w0 = rows[i].wRoll, w1 = rows[i + n]?.wRoll; if (!num(w0) || !num(w1) || Math.abs(w1 - w0) < 10) continue;
      let ok = true; for (let k = i - n; k <= i + n + hold; k++) if (!use[k] || !(rows[k].phase === 12 || rows[k].phase === 13) || (k <= i ? Math.abs(rows[k].wRoll - w0) > 3 : k >= i + n && Math.abs(rows[k].wRoll - w1) > 3)) { ok = false; break; }
      if (!ok) continue; let j = i; while (j < i + n && Math.abs(rows[j].wRoll - w0) < Math.abs(w1 - w0) / 2) j++;                 // the moment the stick moved
      const r0 = rows[j].roll, d = w1 - r0; if (Math.abs(d) < 8) { i += n; continue; } let hit = null, peak = 0;
      for (let k = j; k <= i + n + hold; k++) { const x = (rows[k].roll - r0) / d; if (hit == null && x >= 0.63) hit = (rows[k].t - rows[j].t) / 1000; if (x > peak) peak = x; }
      out.push({ at: rows[j].t, t63: hit ?? hold / fs, over: Math.max(0, peak - 1) }); i += n + hold;
    }
    return out;
  }

  function analyze(session, rows, { cells = 3 } = {}) {
    const items = [], add = (level, key, title, text, suggest = '', at = null) => items.push({ level, key, title, text, suggest, at });
    const has = k => rows.some(r => num(r[k]));
    const recorder = has('m1'), plane = !!session.servos || session.source === 'plane', tracker = session.source === 'tracker';
    const dts = rows.slice(1).map((r, i) => (r.t - rows[i].t) / 1000).filter(d => d > 0), dt = med(dts) || 0.1, fs = 1 / dt;
    const metrics = { v: 1, rec: recorder ? 1 : 0 };

    // ---- in the air? ----
    const height = rows.some(r => Math.abs(r.altitude || 0) > 3);
    const air = rows.map(r => r.landing === 1 && !plane ? false
      : recorder && !plane ? (height ? r.altitude > 2.5 && r.m1 + r.m2 + r.m3 + r.m4 > 4400 : (r.m1 + r.m2 + r.m3 + r.m4) / 4 > 1200)   // (by the motors, not the stick: a badly shaking quad climbs with the stick low)
      : plane ? r.altitude > 10 && !(num(r.inAir) && !r.inAir) : r.altitude > 5);
    // half a second either side of the ground (or of a gap in the recording) is not judged
    const pad = Math.round(0.5 * fs), fly = air.map((x, i) => { for (let k = Math.max(0, i - pad); k <= Math.min(rows.length - 1, i + pad); k++) if (!air[k] || (k && rows[k].t - rows[k - 1].t > 3000 * dt)) return false; return x; });
    const airS = fly.filter(Boolean).length * dt; metrics.airS = Math.round(airS);
    const enough = airS >= 10;

    const atLimit = recorder && !plane && enough ? rows.filter((r, i) => fly[i] && Math.max(r.m1, r.m2, r.m3, r.m4) >= 1960).length * dt / airS : 0;

    // ---- shaking ----
    if (!tracker && enough) {
      const list = has('rRoll') ? [['rRoll', 'roll'], ['rPitch', 'pitch'], ['rYaw', 'yaw']] : fs >= 4 && fs <= 30 ? [['roll', 'roll'], ['pitch', 'pitch']] : [];
      const found = [];
      for (const [k, axis] of list) {
        const rate = k[0] === 'r' && k !== 'roll', v = rows.map(r => num(r[k]) ? r[k] : 0);
        const s = shake(v, fly, fs, rate ? LIM.rate[k] * (plane ? 1.5 : 1) : LIM.angle, plane ? 0.8 : 1.2);
        if (s) found.push({ ...s, axis, rate });
      }
      const rp = found.filter(f => f.axis !== 'yaw').sort((a, b) => b.rms - a.rms)[0], yaw = found.find(f => f.axis === 'yaw');
      metrics.shake = rp ? +rp.hz.toFixed(1) : 0;
      const says = f => `About ${f.hz.toFixed(1)} times a second, in ${Math.round(f.share * 100)} % of the flight (${f.rate ? `${Math.round(f.rms)} °/s` : `±${(f.rms * 1.41).toFixed(1)}°`}).`
        + (f.hz > fs * 0.36 ? ` The recording has only ${Math.round(fs)} rows a second, so the real shake may be faster.` : '');
      if (rp) {
        const both = found.filter(f => f.axis !== 'yaw').length > 1, name = both ? 'Roll and pitch shake' : `${rp.axis === 'roll' ? 'Roll' : 'Pitch'} shakes`;
        const slow = rp.hz < (plane ? 1.5 : 3.5), p = plane ? `${rp.axis}_p` : 'pid_p_roll', i = plane ? `${rp.axis}_i` : 'pid_i_roll', d = plane ? `${rp.axis}_d` : 'pid_d_roll';
        add(rp.share > 0.6 ? 'fix' : 'check', 'shake', name, says(rp),
          atLimit > 0.3 ? 'Far too strong: do not fly like this. Bench → Settings → All back to defaults, and check the motor order and propellers (First power-up) before the next hover.'
          : !recorder ? 'Read the blackbox of this flight (Settings → Bench): it shows more. A steady shake usually means P is too high.'
          : slow ? `Slow shaking: lower ${i} by about a quarter, fly again and compare. If nothing changes, lower ${p} by 10 %.`
          : `Fast shaking: lower ${p} by about 10 %, fly again and compare. Still there? Then lower ${d} by 10 %. One change per flight.`, rows[rp.i].t);
      } else if (list.length) add('good', 'shake', 'No steady shaking', recorder ? 'Roll and pitch settle without swinging back and forth.' : `Nothing slower than ${(fs / 2).toFixed(0)} times a second. A blackbox shows faster shaking too.`);
      if (yaw && !plane) add('check', 'yaw', 'The nose shakes left and right', says(yaw), 'Lower pid_p_yaw by about 10 %, fly again and compare.', rows[yaw.i].t);
    }

    // ---- vibration (accelerometer) ----
    const vib = rows.filter((r, i) => fly[i] && num(r.vib)).map(r => r.vib);
    if (vib.length > 100) {
      const p95 = pctl(vib, 0.95); metrics.vib = +p95.toFixed(2);
      if (p95 >= LIM.vib[1]) add('fix', 'vib', 'Strong vibration', `${p95.toFixed(2)} g at the sensor.`, 'Before any tuning: balance the propellers, check for a chipped one or a bent motor shaft, and put the sensor on soft foam tape.');
      else if (p95 >= LIM.vib[0]) add('check', 'vib', 'Some vibration', `${p95.toFixed(2)} g at the sensor.`, 'Balance the propellers. Under 0.15 g is what we aim for.');
      else add('good', 'vib', 'Little vibration', `${p95.toFixed(2)} g at the sensor.`);
    }

    // ---- quad motors: who works harder, and is there power left? ----
    if (recorder && !plane && enough) {
      const calm = rows.filter((r, i) => fly[i] && Math.abs(r.roll) < 8 && Math.abs(r.pitch) < 8 && Math.abs(r.rRoll || 0) < 30 && Math.abs(r.rPitch || 0) < 30);
      if (calm.length > 5 * fs) {
        const m = [1, 2, 3, 4].map(k => mean(calm.map(r => r[`m${k}`])));       // 1 front right, 2 rear right, 3 rear left, 4 front left
        const back = (m[1] + m[2] - m[0] - m[3]) / 2, right = (m[0] + m[1] - m[2] - m[3]) / 2, diag = (m[0] + m[2] - m[1] - m[3]) / 2;
        const a = [back, right, diag].map(Math.abs), top = Math.max(...a), low = Math.min(...a);
        const POS = ['front right', 'rear right', 'rear left', 'front left'];
        const one = m.map((x, k) => x - (m[0] + m[1] + m[2] + m[3] - x) / 3), k = one.reduce((b, x, i) => Math.abs(x) > Math.abs(one[b]) ? i : b, 0);
        metrics.hover = Math.round(mean(calm.map(r => r.thr))); metrics.motor = Math.round(Math.max(...m) - Math.min(...m));
        const spread = metrics.motor, lvl = spread >= LIM.motor[1] ? 'fix' : 'check';
        if (spread < LIM.motor[0]) add('good', 'motor', 'The motors share the work', `The hardest and the easiest working motor are ${spread} µs apart.`);
        else if (low > top * 0.55 && one[k] > 0) add(lvl, 'motor', `Motor ${k + 1} (${POS[k]}) works harder`, `${Math.round(one[k])} µs more than the other three.`, `It gives less thrust for the same signal. Check its propeller (right way up, right size, tight), then the motor's screws and bearing. Still the same? Swap it with another motor and see if the problem moves along.`);
        else if (a[2] === top) add(lvl, 'motor', 'Motors 1 and 3 against 2 and 4', `${Math.round(a[2])} µs apart: it works to stop itself from turning.`, 'One motor is probably tilted. Look along each arm: all four motors must stand straight up.');
        else { const b = a[0] === top, more = b ? (back > 0 ? 'rear' : 'front') : (right > 0 ? 'right' : 'left'), to = { rear: 'forward', front: 'back', right: 'to the left', left: 'to the right' }[more];
          add(lvl, 'motor', `The ${more} motors work harder`, `${Math.round(top)} µs more than the opposite pair.`, `The weight sits too far to the ${more}. Move the battery ${to}, about a centimeter at a time. Wind from one side does the same: check on a calm day.`); }
        if (metrics.hover > LIM.hover) add('check', 'hover', 'Little power left', `It hovers at ${metrics.hover} µs of throttle (1000 to 2000).`, 'It is heavy for its motors, or the battery is weak. Fly gently, stay low, and take weight off.');
      }
      const sat = atLimit;
      if (sat > LIM.sat && !items.some(i => i.key === 'shake' && i.level !== 'good')) add('check', 'sat', 'Motors at full power', `At least one motor was at its limit for ${Math.round(sat * 100)} % of the flight. There it can't correct any more.`, 'Climb and turn more gently, or make it lighter.');
    }

    // ---- plane: trim and how well it follows (Level / Cruise) ----
    if (recorder && plane && enough && has('wRoll')) {
      const lev = rows.filter((r, i) => fly[i] && (r.phase === 12 || r.phase === 13));
      const straight = lev.filter(r => Math.abs(r.wRoll) < 3 && Math.abs(r.roll) < 6 && Math.abs(r.rRoll || 0) < 10);
      if (straight.length > 6 * fs) {
        const x = Math.round(mean(straight.map(r => r.m1)) - 1500); metrics.trim = x;
        if (Math.abs(x) >= LIM.trim) add('check', 'trim', 'Ailerons are not centered', `Flying straight takes ${x > 0 ? '+' : '−'}${Math.abs(x)} µs of aileron.`, `Look for a warped wing or more weight on one side first. Then in Bench → Settings change trim_ail by ${x > 0 ? '+' : '−'}${Math.abs(x)}.`);
        else add('good', 'trim', 'Flies straight', `Only ${Math.abs(x)} µs of aileron needed.`);
      }
      if (lev.length > 10 * fs) {
        const e = Math.sqrt(mean(lev.map(r => (r.roll - r.wRoll) ** 2))); metrics.track = +e.toFixed(1);
        if (e > LIM.track) add('check', 'track', 'Slow to follow in turns', `On average ${e.toFixed(0)}° away from the bank you asked for.`, items.some(i => i.key === 'shake' && i.level !== 'good') ? 'Solve the shaking first.' : 'Raise roll_p by about 10 % and compare. Stop when it starts to shake.');
      }
    }

    // ---- plane: how quickly and how cleanly it reaches a new bank (Level / Cruise) ----
    if (recorder && plane && enough && has('wRoll')) {
      const steps = stepsOf(rows, fly, fs); if (steps.length >= 3) {
        const t = med(steps.map(x => x.t63)), o = med(steps.map(x => x.over)), txt = `Two thirds of a new bank in ${t.toFixed(1)} s, then ${Math.round(o * 100)} % too far (middle of ${steps.length} turns).`; metrics.t63 = +t.toFixed(2); metrics.over = +o.toFixed(2);
        if (o > 0.3) add('check', 'step', 'It swings past the bank you ask for', txt, 'Lower roll_p by about 10 %, or raise roll_d a little. One change per flight, then compare.', steps[0].at);
        else if (t > 1.2) add('check', 'step', 'It rolls into turns slowly', txt, items.some(i => i.key === 'shake' && i.level !== 'good') ? 'Solve the shaking first.' : 'Raise roll_p by about 10 % and compare. Stop when it starts to shake.', steps[0].at);
        else add('good', 'step', 'It follows the stick well', txt);
      }
    }

    // ---- battery ----
    const volts = rows.filter(r => r.volts > 0);
    if (volts.length > 5 * fs && cells > 0) {
      const cell = volts.map(r => r.volts / cells), loaded = rows.filter((r, i) => fly[i] && r.volts > 0).map(r => r.volts / cells);
      const start = med(cell.slice(0, Math.max(3, Math.round(2 * fs)))), low = loaded.length ? pctl(loaded, 0.02) : null;
      if (low != null) metrics.lowCell = +low.toFixed(2);
      metrics.startCell = +start.toFixed(2);
      const sag = recorder && enough ? sagOf(rows, fly, plane ? r => (r.m3 - 1000) / 1000 : r => (r.thr - 1100) / 900, cells) : null;
      if (start > 4.35 || start < 2.8) add('check', 'cells', 'The cell count looks wrong', `${volts[0].volts.toFixed(1)} V with ${cells} cells is ${start.toFixed(2)} V per cell.`, 'Set the number of cells of this aircraft (Settings → Battery).');
      else {
        if (low != null && low < LIM.cellLow[1]) add('fix', 'batt', 'The battery went too low', `${low.toFixed(2)} V per cell in the air.`, 'Land earlier. Going under 3.3 V per cell damages a LiPo. Charge it to storage level and watch it for swelling.');
        else if (low != null && low < LIM.cellLow[0]) add('check', 'batt', 'The battery was nearly empty', `${low.toFixed(2)} V per cell in the air.`, 'Land about a minute earlier next time.');
        else if (low != null) add('good', 'batt', 'Battery was fine', `Never under ${low.toFixed(2)} V per cell in the air.`);
        if (sag != null) {
          metrics.sag = +sag.toFixed(2);
          add(sag > LIM.sag ? 'check' : 'info', 'sag', sag > LIM.sag ? 'The battery drops a lot under load' : 'Battery drop under load', `About ${sag.toFixed(2)} V per cell at full throttle, estimated from this flight.`,
            // (never advise a high fuel_sag: it makes a tired pack look fuller than it is)
            sag > LIM.sag ? 'The pack is old, cold or too small, or a plug or wire gets warm. Compare with another pack.' : `For a better fuel gauge: Bench → Settings → fuel_sag = ${sag.toFixed(2)}. See the same number in two or three flights first.`);
        }
      }
    }
    if (enough) {                                                     // percent per minute, from the first to the last moment in the air
      const a = fly.indexOf(true), b = fly.lastIndexOf(true), q = r => num(r.fuel) && r.fuel >= 0 ? r.fuel : r.battery, used = q(rows[a]) - q(rows[b]), min = (rows[b].t - rows[a].t) / 60000;
      if (num(used) && used > 3 && min >= 1) metrics.perMin = +(used / min).toFixed(1);
    }

    // ---- radio ----
    const lq = rows.filter(r => num(r.linkq)).map(r => r.linkq);
    if (lq.length > 50) {
      const weak = lq.filter(x => x < LIM.link).length / lq.length, gap = rows.slice(1).reduce((m, r, i) => Math.max(m, r.t - rows[i].t), 0);
      metrics.link = Math.round(pctl(lq, 0.05));
      if (gap > 2000 || weak > 0.05) add('check', 'link', gap > 2000 ? `No data for ${(gap / 1000).toFixed(0)} seconds` : 'The radio link was weak at times', `Under ${LIM.link} % for ${Math.round(weak * 100)} % of the flight.`, 'Do a range test (Live → Signal) before you fly farther. Keep both antennas upright and away from carbon, wires and your body.');
      else add('good', 'link', 'Good radio link', `${metrics.link} % or better, nearly all the time.`);
    }

    // ---- what the aircraft itself reported ----
    const BAD = { 1: 'check', 2: 'fix', 3: 'check', 4: 'fix', 10: 'check', 13: 'fix', 17: 'check', 26: 'fix', 27: 'check', 28: 'check', 29: 'check' };
    const TIP = { 1: 'Do a range test before the next flight.', 2: 'Check the wire and the power between receiver and flight controller.', 3: 'Land earlier, or charge fully before you start.',
      4: 'Do not fly. Check the sensor\'s wires and solder joints first.', 13: 'Check for damage: arms, propellers, motor screws.', 26: 'Do not fly until its 5 V supply is checked (BEC, solder joints).',
      27: 'Set the GPS to 5 positions a second, or fly without Position hold.', 28: 'Calibrate the compass away from metal, and keep it far from the power wires.', 10: 'Check the barometer\'s wires.', 17: 'Check the compass wires.', 29: 'Check the barometer\'s wires.' };
    const seen = new Set();
    rows.forEach((r, i) => { const e = r.event; if (!e || seen.has(e) || !BAD[e] || (i && rows[i - 1].event === e)) return; seen.add(e);
      const name = (typeof QuadSource !== 'undefined' && QuadSource.EVENTS[e] || `Event ${e}`).split(' · ')[0]; add(BAD[e], `ev${e}`, name, 'The aircraft reported this itself.', TIP[e], r.t); });

    if (!enough && !tracker) add('info', 'short', 'Too short to judge the flying', `Only ${Math.round(airS)} seconds in the air were recorded.`, 'Fly at least a minute, with some calm hovering or straight flight.');
    if (!recorder && enough && ['quad', 'plane'].includes(session.source) && !session.sim) add('info', 'bb', 'More detail is possible', 'Vibration, motors and tuning need the flight recorder inside the aircraft.', 'After landing: USB cable, Settings → Bench → Blackbox → Open in flight log.');
    const ORDER = { fix: 0, check: 1, info: 2, good: 3 }, FIRST = ['ev4', 'ev26', 'ev2', 'ev13', 'cells', 'vib', 'motor', 'batt', 'shake'];
    const pos = k => { const i = FIRST.indexOf(k); return i < 0 ? 99 : i; };
    items.sort((a, b) => ORDER[a.level] - ORDER[b.level] || pos(a.key) - pos(b.key));
    return { items, metrics, recorder, plane, airS };
  }
  return { analyze, shake, stepsOf, LIM };
})();
if (typeof module !== 'undefined') module.exports = FlightReview;

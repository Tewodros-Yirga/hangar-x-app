// Session playback: replay a saved flight with instruments, map, timeline and
// the stability score.
(async () => {
  const $ = id => document.getElementById(id);
  const id = new URLSearchParams(location.search).get('id');
  { const r3 = document.getElementById('replay3d'); if (r3 && id) r3.href = `fly.html?replay=${encodeURIComponent(id)}`; }
  const session = id && await Sessions.get(id).catch(() => null);
  // (a flight with fewer than two moments can't be replayed: treat it as missing)
  if (!session || !Array.isArray(session.frames) || session.frames.length < 2) { $('missing').hidden = false; return; }
  $('pb').hidden = false;

  const U = Settings.units();
  const rows = Sessions.rows(session);
  const T = Math.max(1, rows[rows.length - 1].t);    // duration in ms (t starts at 0; never 0, it divides)
  const SET = Settings.get();
  // (the Sim saves every aircraft as 'quad': its planes are known by their name)
  const isPlane = s => s.source === 'plane' || (s.source === 'quad' && /(plane|cessna|da-?40|q-?400).*\(sim\)$/i.test(s.aircraft || ''));
  const isTrk = s => s.source === 'tracker';         // LoRa tracker: position, height and battery, no attitude
  const isQuad = s => !isPlane(s) && !isTrk(s) && (s.source === 'quad' || (s.source !== 'phone' && SET.aircraftType === 'Quadcopter'));
  const quad = isQuad(session);
  const gpsSpeed = ['phone', 'quad', 'plane', 'tracker'].includes(session.source);   // ground speed, no airspeed sensor; height may go below the start
  $('card3d').hidden = !quad;                        // the 3D replay is the Hangar-X quad
  const trk = isTrk(session);
  if (trk) { for (const k of ['scoreCard', 'replay3d', 'devs']) $(k).hidden = true; document.body.classList.add('no-att'); }   // nothing true to show there
  const A = trk ? null : Stability.analyze(rows, { strictness: SET.strictness, quad });
  const fmt = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  // ---------- Header ----------
  $('title').textContent = new Date(session.start).toLocaleString('en-US',
    { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  $('meta').textContent = `${session.aircraft || 'Aircraft'} · ${session.bb ? 'flight recorder' : session.source || ''} · ${fmt(T)}`;

  // ---------- Score ----------
  if (A && A.score == null) {
    $('score').textContent = '—';
    $('grade').textContent = A.grade;
    $('mDev').textContent = `${A.deviations.length}`;
  } else if (A) {
    $('score').textContent = A.score;
    $('grade').textContent = A.grade;
    $('scoreCard').dataset.grade = A.grade.toLowerCase();
    $('mPitch').textContent = `±${A.axes.pitch.rms.toFixed(1)}°`;
    $('mBank').textContent = `±${A.axes.roll.rms.toFixed(1)}°`;
    $('bPitch').style.width = `${A.pitchScore}%`;
    $('bBank').style.width = `${A.bankScore}%`;
    $('mDev').textContent = `${A.deviations.length}` + (A.deviations.length ? ` · ${A.perMinute.toFixed(1)}/min` : '');
    $('mRec').textContent = A.deviations.length ? `${A.avgRecovery.toFixed(1)} s` : '—';
  } else {
    $('grade').textContent = 'Too short to score';
  }

  // ---------- Flight review: plain advice from the recording ----------
  if (session.source !== 'phone') {
    let R = null; try { R = FlightReview.analyze(session, rows, { cells: session.cells || SET.cells || 3 }); } catch (e) { console.error(e); }
    if (R && R.items.length) {
      const n = l => R.items.filter(i => i.level === l).length, fix = n('fix'), check = n('check');
      $('review').hidden = false;
      $('reviewSum').textContent = fix ? `Sort out ${fix === 1 ? 'one thing' : `${fix} things`} before the next flight${check ? `, and look at ${check} more` : ''}.` : check ? `${check === 1 ? 'One thing' : `${check} things`} to look at.` : n('good') ? 'Nothing stands out.' : '';
      $('reviewSum').hidden = !$('reviewSum').textContent;
      const WORD = { fix: 'Fix first', check: 'Check', info: 'Note' };
      for (const it of R.items.filter(i => i.level !== 'good')) {
        const d = document.createElement('div'); d.className = `fr-item ${it.level}`;
        const put = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; e.textContent = text; d.append(e); return e; };
        put('span', 'fr-tag', WORD[it.level]); put('b', '', it.title); put('span', 'fr-text', it.text);
        if (it.suggest) put('span', 'fr-do', `Suggestion: ${it.suggest}`);
        if (it.at != null) { const b = put('button', 'chip', `Show ${fmt(it.at)}`); b.type = 'button'; b.onclick = () => { seek(Math.max(0, it.at - 1000)); chart.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }; }
        $('reviewList').append(d);
      }
      const good = R.items.filter(i => i.level === 'good').map(i => i.title);
      $('reviewGood').hidden = !good.length; $('reviewGood').textContent = `Good: ${good.join(' · ')}`;
    }
  }
  // The battery pack of this flight (Flight log -> Progress compares them)
  if (['quad', 'plane', 'tracker'].includes(session.source) && !session.sim && !/\(sim\)$/i.test(session.aircraft || '')) {
    const b = $('packBtn'), show = () => { b.textContent = session.pack ? `Battery pack: ${session.pack}` : 'Battery pack: not set'; };
    b.hidden = false; $('review').hidden = false; show();
    b.onclick = async () => { const p = await Packs.pick(session.pack || '', 'Which battery flew this?'); if (p == null) return; session.pack = p; show(); Sessions.add(session).catch(e => UI.toast(`Could not save: ${e.message}`)); };
  }

  // ---------- Deviation list (click to jump) ----------
  const devs = A ? A.deviations : [];
  $('devs').innerHTML = devs.length
    ? devs.map((d, i) => `<button class="chip" data-i="${i}">${fmt(d.t0)} · ${d.axis === 'roll' ? 'Bank' : 'Pitch'} ${d.peak.toFixed(1)}° · back in ${d.recovery.toFixed(1)} s</button>`).join('')
    : '<span class="muted">No deviations while holding attitude.</span>';
  $('devs').onclick = e => { const i = e.target.dataset.i; if (i != null) seek(Math.max(0, devs[i].t0 - 1500)); };

  // ---------- Interpolated state at time t ----------
  // By each row's own time stamp (the phone and real telemetry don't send at a
  // perfectly even rate), so the instruments match the charts below exactly.
  function at(t) {
    let lo = 0, hi = rows.length - 1;
    if (t <= rows[0].t) hi = 0;
    else if (t >= rows[hi].t) lo = hi;
    else while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (rows[mid].t <= t) lo = mid; else hi = mid; }
    const i = lo, j = Math.max(lo, hi), span = rows[j].t - rows[i].t, k = span > 0 ? (t - rows[i].t) / span : 0;
    const a = rows[i], b = rows[j], lerp = key => a[key] + (b[key] - a[key]) * k;
    const gps = key => Sessions.hasFix(b) ? lerp(key) : a[key];       // next row has no fix (0,0): stay where we are
    let dh = ((b.heading - a.heading + 540) % 360) - 180;
    return {
      i, pitch: lerp('pitch'), roll: lerp('roll'), airspeed: lerp('airspeed'), altitude: lerp('altitude'), vs: lerp('vs'),
      heading: (a.heading + dh * k + 360) % 360, lat: gps('lat'), lon: gps('lon'), sats: a.sats,
    };
  }

  // ---------- Map: whole track, plane at playhead ----------
  const homeRow = rows.find(Sessions.hasFix);
  const fixRows = rows.filter(Sessions.hasFix);
  const trackLL = fixRows.map(r => [r.lat, r.lon]);
  const toM = r => [(r.lon - homeRow.lon) * 111320 * Math.cos(homeRow.lat * Math.PI / 180), (r.lat - homeRow.lat) * 111320];
  const trackM = homeRow ? fixRows.map(toM) : [];
  let realMap = false;
  MapView.init($('lmap'), $('follow'), online => {
    realMap = online;
    document.querySelector('.mapbox').classList.toggle('offline', !online);
    $('mapNote').textContent = online ? '' : 'Offline: simple map';
    if (online) MapView.invalidate();
  }, { layer: SET.mapLayer, follow: SET.mapFollow });

  // ---------- Canvas helpers ----------
  function fit(canvas) {
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return { w: r.width, h: r.height, dpr };
  }
  function drawScaled(canvas, fn) {
    const { w, h, dpr } = fit(canvas), ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fn(ctx, w, h);
  }

  // ---------- Events (the quad's reason codes: link lost, landing, battery...) ----------
  const EVENT_NAMES = typeof QuadSource !== 'undefined' ? QuadSource.EVENTS : [];
  const events = [];
  rows.forEach((r, i) => {
    const prev = i ? rows[i - 1].event : 0;
    if (r.event != null && r.event !== 0 && r.event !== prev) events.push({ t: r.t, code: r.event, name: EVENT_NAMES[r.event] || `Event ${r.event}` });
  });
  $('events').innerHTML = events.length ? events.map((ev, i) => `<button class="chip ev" data-e="${i}">${fmt(ev.t)} · ${ev.name.replace(/</g, '&lt;')}</button>`).join('') : '';
  $('events').querySelectorAll('[data-e]').forEach(b => b.onclick = () => { t = events[+b.dataset.e].t; });

  // ---------- GPX track (Google Earth, any map app) ----------
  $('gpx').hidden = !rows.some(Sessions.hasFix);
  $('gpx').onclick = () => {
    const pts = rows.filter(Sessions.hasFix).map(r => `<trkpt lat="${r.lat}" lon="${r.lon}"><ele>${(r.altitude / 3.28084).toFixed(1)}</ele><time>${new Date(session.start + r.t).toISOString()}</time></trkpt>`).join('\n');
    const gpx = `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Hangar-X" xmlns="http://www.topografix.com/GPX/1/1">\n<trk><name>${new Date(session.start).toISOString()}</name><trkseg>\n${pts}\n</trkseg></trk>\n</gpx>\n`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([gpx], { type: 'application/gpx+xml' }));
    a.download = `hangarx-flight-${new Date(session.start).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.gpx`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  // (altitude: the recording's own height above take-off, not sea level)

  // ---------- Compare with another flight (before/after a PID change) ----------
  let cmp = null;
  (async () => {
    let all = [];
    try { all = (await Sessions.heads()).filter(x => String(x.id) !== String(session.id) && !isTrk(x) && x.n >= 2).sort((a, b) => b.start - a.start); }
    catch { return; }
    const sel = $('cmp');
    for (const x of all) { const o = document.createElement('option'); o.value = x.id; o.textContent = `${new Date(x.start).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })} · ${x.aircraft || ''}`; sel.appendChild(o); }
    sel.closest('.compare').hidden = !all.length;
    sel.onchange = async () => {
      const want = sel.value, other = want ? await Sessions.get(want).catch(() => null) : null, out = $('cmpOut'); if (sel.value !== want) return;   // another one was chosen meanwhile
      if (!other) { cmp = null; out.hidden = true; return; }
      const r2 = Sessions.rows(other);
      const q2 = isQuad(other);
      const B = Stability.analyze(r2, { strictness: SET.strictness, quad: q2 });
      cmp = { rows: r2 };
      const f1 = v => v == null ? '—' : v;
      const row = (label, a, b, better) => `<tr><td>${label}</td><td>${a}</td><td>${b}</td><td class="${better == null ? '' : better ? 'up' : 'down'}">${better == null ? '' : better ? '▲ this one' : '▼ other'}</td></tr>`;
      const sA = A && A.score, sB = B && B.score;
      const better = (a, b) => (+a.toFixed(1) === +b.toFixed(1) ? null : a < b);   // only when the shown numbers differ
      out.innerHTML = `<table class="cmp-table"><tr><th></th><th>This</th><th>Other (dashed)</th><th></th></tr>`
        + row('Score', f1(sA), f1(sB), sA != null && sB != null && sA !== sB ? sA > sB : null)
        + (A && B ? row('Pitch hold', `±${A.axes.pitch.rms.toFixed(1)}°`, `±${B.axes.pitch.rms.toFixed(1)}°`, better(A.axes.pitch.rms, B.axes.pitch.rms))
                  + row('Bank hold', `±${A.axes.roll.rms.toFixed(1)}°`, `±${B.axes.roll.rms.toFixed(1)}°`, better(A.axes.roll.rms, B.axes.roll.rms))
                  + row('Deviations', A.deviations.length, B.deviations.length, A.deviations.length !== B.deviations.length ? A.deviations.length < B.deviations.length : null) : '')
        + `</table>`;
      out.hidden = false;
    };
  })();

  // ---------- Timeline chart ----------
  const chart = $('chart');
  // A chart has thousands of points and stays the same during the whole replay: it is drawn once (again when its size or
  // the compared flight changes) and kept as a picture; each new moment only puts the white line on top.
  const kept = new Map();
  function drawChartOnce(canvas, mark, t, fn) {
    const { w, h, dpr } = fit(canvas); if (w < 2 || h < 2) return;
    const c = canvas.getContext('2d'); let k = kept.get(canvas);
    if (!k || k.w !== canvas.width || k.h !== canvas.height || k.mark !== mark) {
      const pic = k ? k.pic : document.createElement('canvas'); pic.width = canvas.width; pic.height = canvas.height;
      const g = pic.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); fn(g, w, h);
      kept.set(canvas, k = { pic, w: canvas.width, h: canvas.height, mark });
    }
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(k.pic, 0, 0); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const x = (t / T) * w; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke();
  }
  function drawChart(t) {
    drawChartOnce(chart, cmp, t, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#0a0a0a'; c.fillRect(0, 0, w, h);
      const X = tt => (tt / T) * w;
      // Altitude as a faint area (own scale)
      let maxAlt = 50;
      for (let i = 0; i < rows.length; i++) if (Number.isFinite(rows[i].altitude) && rows[i].altitude > maxAlt) maxAlt = rows[i].altitude;
      c.fillStyle = '#1e1e1e'; c.beginPath(); c.moveTo(0, h);
      rows.forEach(r => c.lineTo(X(r.t), h - ((Number.isFinite(r.altitude) ? r.altitude : 0) / maxAlt) * h * 0.9));
      c.lineTo(w, h); c.closePath(); c.fill();
      // Deviation bands
      c.fillStyle = 'rgba(241,171,21,0.22)';
      for (const d of devs) c.fillRect(X(d.t0), 0, Math.max(3, X(d.t1) - X(d.t0)), h);
      // Zero line and ±30° scale for attitude
      const mid = h / 2, k = (h / 2 - 6) / 30;
      c.strokeStyle = '#333'; c.lineWidth = 1;
      for (const v of [-20, -10, 10, 20]) { c.beginPath(); c.moveTo(0, mid - v * k); c.lineTo(w, mid - v * k); c.stroke(); }
      c.strokeStyle = '#555'; c.beginPath(); c.moveTo(0, mid); c.lineTo(w, mid); c.stroke();
      c.fillStyle = '#666'; c.font = '10px ui-monospace,Menlo,monospace';
      c.fillText('+20°', 4, mid - 20 * k - 3); c.fillText('−20°', 4, mid + 20 * k - 3);
      const line = (key, color, width) => {
        c.strokeStyle = color; c.lineWidth = width; c.beginPath();
        rows.forEach((r, i) => { const y = mid - Math.max(-30, Math.min(30, r[key])) * k; i ? c.lineTo(X(r.t), y) : c.moveTo(X(r.t), y); });
        c.stroke();
      };
      if (!trk) { line('pitch', '#fff', 1.2); line('roll', '#f1ab15', 1.6); }
      // The other flight (compare), dashed, on the same time axis from its start
      if (cmp) {
        c.setLineDash([5, 4]);
        for (const [key, color] of [['pitch', 'rgba(255,255,255,0.55)'], ['roll', 'rgba(110,200,255,0.9)']]) {
          c.strokeStyle = color; c.lineWidth = 1.3; c.beginPath();
          cmp.rows.forEach((r, i) => { if (r.t > T) return; const y = mid - Math.max(-30, Math.min(30, r[key])) * k; i ? c.lineTo(X(r.t), y) : c.moveTo(X(r.t), y); });
          c.stroke();
        }
        c.setLineDash([]);
      }
      // Events from the quad (reason codes): a thin red line where each starts
      c.strokeStyle = 'rgba(255,90,90,0.85)'; c.lineWidth = 1.5;
      for (const ev of events) { c.beginPath(); c.moveTo(X(ev.t), 0); c.lineTo(X(ev.t), h); c.stroke(); }
    });
  }

  // ---------- Motors chart (blackbox flights): throttle, M1-M4, battery ----------
  const hasMotors = rows.length > 1 && rows[0].m1 != null;
  $('motorBox').hidden = !hasMotors;
  if (session.servos) {                                  // plane recorder: the four outputs are surfaces + ESC
    const names = ['Throttle', 'Aileron', 'Elevator', 'ESC', 'Rudder'];
    $('motorBox').querySelectorAll('.motor-legend span').forEach((sp, i) => { if (names[i]) sp.lastChild.textContent = names[i]; });
  }
  function drawMotors(t) {
    drawChartOnce($('chart2'), 0, t, (c, w, h) => {
      c.clearRect(0, 0, w, h); c.fillStyle = '#0a0a0a'; c.fillRect(0, 0, w, h);
      const X = tt => (tt / T) * w, Y = us => h - (Math.max(1000, Math.min(2000, us)) - 1000) / 1000 * (h - 8) - 4;
      c.strokeStyle = '#2a2a2a'; c.lineWidth = 1;
      for (const us of [1250, 1500, 1750]) { c.beginPath(); c.moveTo(0, Y(us)); c.lineTo(w, Y(us)); c.stroke(); }
      c.fillStyle = '#666'; c.font = '10px ui-monospace,Menlo,monospace'; c.fillText('2000 us', 4, 12); c.fillText('1000', 4, h - 4);
      const series = [['thr', '#9a9a9a', 1.2], ['m1', '#ff6b6b', 1.3], ['m2', '#ffd166', 1.3], ['m3', '#6ee7b7', 1.3], ['m4', '#7cc4ff', 1.3]];
      for (const [key, color, width] of series) {
        c.strokeStyle = color; c.lineWidth = width; c.beginPath();
        rows.forEach((r, i) => { const y = Y(r[key]); i ? c.lineTo(X(r.t), y) : c.moveTo(X(r.t), y); });
        c.stroke();
      }
      // Battery on its own scale (9-13 V), purple
      let vMin = Infinity, vMax = -Infinity;
      for (let i = 0; i < rows.length; i++) { const v = rows[i].volts; if (v > 0) { if (v < vMin) vMin = v; if (v > vMax) vMax = v; } }
      if (vMax >= vMin) {
        const lo = vMin - 0.2, hi = vMax + 0.2, YV = v => h - (v - lo) / (hi - lo) * (h - 8) - 4;
        c.strokeStyle = '#c792ea'; c.lineWidth = 1.5; c.beginPath(); let first = true;
        rows.forEach(r => { if (!(r.volts > 0)) return; const y = YV(r.volts); first ? c.moveTo(X(r.t), y) : c.lineTo(X(r.t), y); first = false; });
        c.stroke();
        c.fillStyle = '#c792ea'; c.fillText(`${hi.toFixed(1)} V`, w - 44, 12); c.fillText(`${lo.toFixed(1)} V`, w - 44, h - 4);
      }
    });
  }

  // ---------- Health (newer flight recorders): vibration, IMU temperature, overruns, restarts ----------
  const hasVib = rows.length > 1 && rows.some(r => r.vib != null);
  const hasHealth = hasVib || (rows.length > 1 && rows.some(r => r.reset != null || r.windN != null));   // plane: restart + wind
  $('healthBox').hidden = !hasHealth;
  $('chart3').hidden = !hasVib; $('healthBox').querySelector('.health-legend').hidden = !hasVib;
  if (hasHealth) {
    const vib = rows.map(r => r.vib).filter(v => v != null), avg = vib.length ? vib.reduce((a, b) => a + b, 0) / vib.length : 0;
    const p95 = vib.slice().sort((a, b) => a - b)[Math.floor(vib.length * 0.95)] || 0;
    let peak = 0;
    for (let i = 0; i < rows.length; i++) if ((rows[i].accPeak || 0) > peak) peak = rows[i].accPeak;
    // Rule of thumb for a small quad's IMU (not an official limit): under 0.15 g RMS is clean, over 0.3 g
    // starts to upset the attitude estimate (balance the props, soften the IMU mount).
    const verdict = p95 < 0.15 ? 'low: fine' : p95 < 0.3 ? 'moderate: worth balancing the props' : 'HIGH: balance the props and soft-mount the IMU before tuning';
    const temps = rows.map(r => r.imuTemp).filter(v => v != null && v > -40);
    let tMin = Infinity, tMax = -Infinity;
    for (let i = 0; i < temps.length; i++) { if (temps[i] < tMin) tMin = temps[i]; if (temps[i] > tMax) tMax = temps[i]; }
    const overruns = rows.length ? Math.max(0, (rows[rows.length - 1].overruns || 0) - (rows[0].overruns || 0)) : 0;
    const IDF = { 3: 'software restart', 4: 'crash (panic)', 5: 'watchdog (interrupt)', 6: 'watchdog (task)', 7: 'watchdog', 9: 'power dip (brownout)' };
    const PLANE = { 1: 'power dip (brownout)', 2: 'watchdog (task)', 3: 'watchdog (interrupt)', 4: 'crash (panic)', 5: 'software restart' };
    const rs = rows.find(r => (r.bootIdf != null && IDF[r.bootIdf]) || (r.reset != null && PLANE[r.reset]));
    const restart = rs ? (rs.bootIdf != null ? IDF[rs.bootIdf] : PLANE[rs.reset]) : null;
    const winds = rows.filter(r => (r.windN || r.windE));
    const wl = winds.length ? winds[winds.length - 1] : null;
    const notes = [
      hasVib && `<b>Vibration</b> average ${avg.toFixed(2)} g, 95 % under ${p95.toFixed(2)} g: ${verdict} (rule of thumb, not an official limit). Biggest jolt ${peak.toFixed(2)} g.`,
      temps.length ? `<b>IMU temperature</b> ${tMin}–${tMax} °C${tMax - tMin > 15 ? ' (a big change: gyro drift follows it, recalibrate warm if level drifts)' : ''}.` : '',
      hasVib && `<b>Loop overruns</b> ${overruns}${overruns > 50 ? ': the 250 Hz loop ran late often (I²C trouble?)' : ''}.`,
      restart ? `<b>Restarted in flight:</b> ${restart}. Check the power wiring / BEC before flying again.` : '',
      wl ? `<b>Wind</b> (estimated from circling) ${Math.hypot(wl.windN, wl.windE).toFixed(1)} m/s from ${String(Math.round((Math.atan2(-wl.windE, -wl.windN) * 180 / Math.PI + 360) % 360) % 360).padStart(3, '0')}°.` : '',
    ].filter(Boolean);
    $('healthNotes').innerHTML = notes.join('<br>');
  }
  function drawHealth(t) {
    drawChartOnce($('chart3'), 0, t, (c, w, h) => {
      c.clearRect(0, 0, w, h); c.fillStyle = '#0a0a0a'; c.fillRect(0, 0, w, h);
      // Scale to the usual values (a touchdown jolt of 2-3 g would flatten everything): spikes above are clipped
      const pk = rows.map(r => r.accPeak || 0).sort((x, y) => x - y);
      const top = Math.min(3, Math.max(0.5, (pk[Math.floor(pk.length * 0.98)] || 0) * 1.3));
      const X = tt => (tt / T) * w, Y = g => h - Math.min(g, top) / top * (h - 8) - 4;
      c.strokeStyle = '#2a2a2a'; c.lineWidth = 1;
      for (const g of [0.15, 0.3]) { c.beginPath(); c.moveTo(0, Y(g)); c.lineTo(w, Y(g)); c.stroke(); }
      c.fillStyle = '#666'; c.font = '10px ui-monospace,Menlo,monospace';
      c.fillText(`${top.toFixed(2)} g${pk[pk.length - 1] > top ? ' (jolts above: clipped)' : ''}`, 4, 12);
      if (Y(0.15) - Y(0.3) > 12) { c.fillText('0.30', 4, Y(0.3) - 2); c.fillText('0.15', 4, Y(0.15) - 2); }
      for (const [key, color, width] of [['accPeak', '#9a9a9a', 1], ['vib', '#f1ab15', 2]]) {
        c.strokeStyle = color; c.lineWidth = width; c.beginPath(); let first = true;
        rows.forEach(r => { if (r[key] == null) return; const y = Y(r[key]); first ? c.moveTo(X(r.t), y) : c.lineTo(X(r.t), y); first = false; });
        c.stroke();
      }
    });
  }

  // ---------- Playback ----------
  let t = 0, playing = false, last = 0;
  function seek(ms) { t = Math.max(0, Math.min(T, ms)); }
  $('play').onclick = () => {
    if (!playing && t >= T) t = 0;
    playing = !playing;
    $('play').textContent = playing ? '❚❚ Pause' : '▶ Play';
  };
  $('scrub').oninput = e => { seek(e.target.value / 1000 * T); };
  chart.addEventListener('pointerdown', e => {
    const r = chart.getBoundingClientRect();
    seek((e.clientX - r.left) / r.width * T);
  });

  let drawn = -1, beat = -1e9;
  const say = (e, v) => { if (e.textContent !== v) e.textContent = v; };
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = last ? Math.min(100, now - last) : 0; last = now;
    if (playing) {
      t += dt * +$('speed').value;
      if (t >= T) { t = T; playing = false; $('play').textContent = '▶ Play'; }
    }
    // paused = nothing moves: look again 3 times a second (the window's size, the map coming online, the compared flight)
    if (t === drawn && now - beat < 330) return;
    drawn = t; beat = now;
    try { draw(); } catch (e) { console.error(e); }
  }
  function draw() {
    const s = at(t);
    Pfd.draw($('ai'), { pitch: s.pitch, roll: s.roll, heading: s.heading, speed: U.speed(s.airspeed), alt: U.alt(s.altitude), vs: trk ? NaN : s.vs },
      { U, speedUnit: gpsSpeed ? 'GS ' + U.speedShort : U.speedUnit, bands: gpsSpeed ? [] : Settings.speedBands(SET), altMin: gpsSpeed ? -1000 : 0, noAtt: trk });
    if (quad) dispatchEvent(new CustomEvent('replay-attitude', { detail: { pitch: s.pitch, roll: s.roll, heading: s.heading } }));   // 3D replay
    drawChart(t);
    if (hasMotors) drawMotors(t);
    if (hasVib) drawHealth(t);
    say($('clock'), `${fmt(t)} / ${fmt(T)}`);
    if (document.activeElement !== $('scrub')) $('scrub').value = Math.round(t / T * 1000);

    const holdingNow = A && (A.axes.roll.holding[s.i] && A.axes.pitch.holding[s.i]);
    const inDev = devs.some(d => t >= d.t0 && t <= d.t1);
    say($('pbPhase'), !A ? '' : inDev ? 'DEVIATION' : rows[s.i].altitude <= (quad ? 5 : 10) ? 'ON GROUND' : holdingNow ? 'HOLDING' : 'MANEUVERING');

    if (homeRow) {
      // Before the first GPS fix (e.g. the first seconds on the ground), show the plane at home
      const p = Sessions.hasFix(rows[s.i]) ? s : homeRow;
      if (realMap) MapView.update({ homeLL: [homeRow.lat, homeRow.lon], posLL: [p.lat, p.lon], heading: s.heading, trackLL });
      else if (MapView.online === false) drawScaled($('map'), (c, w, h) => Instruments.map(c, w, h, { track: trackM, pos: toM(p), heading: s.heading, quad }));
    }
  }
  requestAnimationFrame(frame);
})();

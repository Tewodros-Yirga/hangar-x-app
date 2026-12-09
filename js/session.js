// Session playback: replay a saved flight with instruments, map, timeline and
// the stability score.
(async () => {
  const $ = id => document.getElementById(id);
  const id = new URLSearchParams(location.search).get('id');
  const session = id && await Sessions.get(id).catch(() => null);
  if (!session) { $('missing').hidden = false; return; }
  $('pb').hidden = false;

  const U = Settings.units();
  const rows = Sessions.rows(session);
  const T = rows[rows.length - 1].t;                 // duration in ms (t starts at 0)
  const SET = Settings.get();
  const A = Stability.analyze(rows, { strictness: SET.strictness });
  const fmt = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  // ---------- Header ----------
  $('title').textContent = new Date(session.start).toLocaleString('en-US',
    { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  $('meta').textContent = `${session.aircraft || 'Aircraft'} · ${session.source || ''} · ${fmt(T)}`;

  // ---------- Score ----------
  if (A) {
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

  // ---------- Deviation list (click to jump) ----------
  const devs = A ? A.deviations : [];
  $('devs').innerHTML = devs.length
    ? devs.map((d, i) => `<button class="chip" data-i="${i}">${fmt(d.t0)} · ${d.axis === 'roll' ? 'Bank' : 'Pitch'} ${d.peak.toFixed(1)}° · back in ${d.recovery.toFixed(1)} s</button>`).join('')
    : '<span class="muted">No deviations while holding attitude.</span>';
  $('devs').onclick = e => { const i = e.target.dataset.i; if (i != null) seek(Math.max(0, devs[i].t0 - 1500)); };

  // ---------- Interpolated state at time t ----------
  const step = T / (rows.length - 1);
  function at(t) {
    const x = Math.max(0, Math.min(rows.length - 1, t / step));
    const i = Math.floor(x), j = Math.min(rows.length - 1, i + 1), k = x - i;
    const a = rows[i], b = rows[j], lerp = key => a[key] + (b[key] - a[key]) * k;
    let dh = ((b.heading - a.heading + 540) % 360) - 180;
    return {
      i, pitch: lerp('pitch'), roll: lerp('roll'), airspeed: lerp('airspeed'), altitude: lerp('altitude'),
      heading: (a.heading + dh * k + 360) % 360, lat: lerp('lat'), lon: lerp('lon'), sats: a.sats,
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

  // ---------- Timeline chart ----------
  const chart = $('chart');
  function drawChart(t) {
    drawScaled(chart, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#0a0a0a'; c.fillRect(0, 0, w, h);
      const X = tt => (tt / T) * w;
      // Altitude as a faint area (own scale)
      const maxAlt = Math.max(50, ...rows.map(r => r.altitude));
      c.fillStyle = '#1e1e1e'; c.beginPath(); c.moveTo(0, h);
      rows.forEach(r => c.lineTo(X(r.t), h - (r.altitude / maxAlt) * h * 0.9));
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
      line('pitch', '#fff', 1.2);
      line('roll', '#f1ab15', 1.6);
      // Playhead
      c.strokeStyle = '#fff'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(X(t), 0); c.lineTo(X(t), h); c.stroke();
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

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = last ? Math.min(100, now - last) : 0; last = now;
    if (playing) {
      t += dt * +$('speed').value;
      if (t >= T) { t = T; playing = false; $('play').textContent = '▶ Play'; }
    }
    try { draw(); } catch (e) { console.error(e); }
  }
  function draw() {
    const s = at(t);
    const ai = $('ai'); fit(ai);
    Instruments.attitude(ai.getContext('2d'), Math.min(ai.width, ai.height), s.pitch, s.roll);
    drawScaled($('spd'), (c, w, h) => Instruments.tape(c, w, h, U.speed(s.airspeed), { ...U.speedTape, min: 0, side: 'left', unit: session.source === 'phone' ? 'GS ' + U.speedShort : U.speedUnit, bands: session.source === 'phone' ? [] : Settings.speedBands(SET) }));
    drawScaled($('alt'), (c, w, h) => Instruments.tape(c, w, h, U.alt(s.altitude), { ...U.altTape, min: session.source === 'phone' ? -1000 : 0, side: 'right', unit: U.altUnit }));
    drawScaled($('hdg'), (c, w, h) => Instruments.heading(c, w, h, s.heading));
    drawChart(t);
    $('clock').textContent = `${fmt(t)} / ${fmt(T)}`;
    if (document.activeElement !== $('scrub')) $('scrub').value = Math.round(t / T * 1000);

    const holdingNow = A && (A.axes.roll.holding[s.i] && A.axes.pitch.holding[s.i]);
    const inDev = devs.some(d => t >= d.t0 && t <= d.t1);
    $('pbPhase').textContent = !A ? '' : inDev ? 'DEVIATION' : rows[s.i].altitude <= 10 ? 'ON GROUND' : holdingNow ? 'HOLDING' : 'MANEUVERING';

    if (homeRow) {
      // Before the first GPS fix (e.g. the first seconds on the ground), show the plane at home
      const p = Sessions.hasFix(rows[s.i]) ? s : homeRow;
      if (realMap) MapView.update({ homeLL: [homeRow.lat, homeRow.lon], posLL: [p.lat, p.lon], heading: s.heading, trackLL });
      else if (MapView.online === false) drawScaled($('map'), (c, w, h) => Instruments.map(c, w, h, { track: trackM, pos: toM(p), heading: s.heading }));
    }
  }
  requestAnimationFrame(frame);
})();

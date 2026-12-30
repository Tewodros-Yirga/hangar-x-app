// Range test (Live -> Signal): leave the aircraft on the ground, walk away with the
// transmitter and the phone. Link % against distance, measured with the phone's GPS from
// the place where you pressed Start. Works with the nRF24 transmitter and the LoRa tracker.
// Results stay in this browser (hangarx.rangeTests, the last 10).
window.RangeTest = (() => {
  const KEY = 'hangarx.rangeTests', GOOD = 90, MAX_ACC = 25;       // link % that counts as good; GPS worse than this (m) is not used
  const load = () => { try { const a = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(a) ? a : []; } catch { return []; } };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const dist = m => m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`;
  let run = null, last = null, lastAt = 0, connected = false;      // run = the test that is going on

  // Every frame from the aircraft (app.js). The worse direction counts: commands out, answers back.
  function frame(f) { last = f; lastAt = Date.now(); }
  function sourceChanged(kind) { connected = false; last = null; if (kind !== 'quad' && run) finish('The aircraft was disconnected.'); }
  const linkNow = () => !last || last.linkq == null ? null : last.radioLost ? 0 : Math.min(last.linkq, last.txLink ?? 100);

  // points [{ m, q }] -> what it means. Steps of 10 m (25 m on long walks).
  function analyze(points) {
    const max = points.reduce((a, p) => Math.max(a, p.m), 0), step = max > 1000 ? 100 : max > 300 ? 25 : 10, bins = [];
    for (const p of points) { const b = bins[Math.floor(p.m / step)] ||= { from: Math.floor(p.m / step) * step, n: 0, sum: 0, min: 100 }; b.n++; b.sum += p.q; b.min = Math.min(b.min, p.q); }
    const list = Array.from(bins).filter(Boolean).map(b => ({ from: b.from, q: Math.round(b.sum / b.n), min: b.min, n: b.n }));
    let good = 0; for (const b of list) { if (b.q < GOOD) break; good = Math.min(max, b.from + step); }
    const zero = points.filter(p => p.q === 0);
    return { step, bins: list, max: Math.round(max), good: Math.round(good), lost: zero.length ? Math.round(Math.min(...zero.map(p => p.m))) : null };
  }

  function verdict(r) {
    if (!r.bins.length) return 'Nothing measured.';
    if (r.bins[0].q < GOOD) return 'The link was weak right beside the aircraft. Check both antennas and the wiring before you go on.';
    const kept = r.bins.every(b => b.q >= GOOD) && r.lost == null;
    return (kept ? `Good all the way to ${dist(r.max)}. The real limit is farther than you walked.`
      : `Good up to ${dist(r.good)}.` + (r.lost != null ? ` First dropout at ${dist(r.lost)}.` : ''))
      + ` Our advice: stay within half of the good distance, ${dist(r.good / 2)}, for the first flights.`;
  }

  // One bar per step: height = average link. Tap or point at a bar for its numbers.
  function chart(r) {
    const box = el('div', 'rt-chart'), plot = el('div', 'rt-plot'), read = el('div', 'rt-read', 'Tap a bar for its numbers. The line is 90 %.');
    const n = Math.max(1, Math.ceil((r.max + 0.01) / r.step)), by = new Map(r.bins.map(b => [b.from, b]));
    for (let i = 0; i < n; i++) {
      const b = by.get(i * r.step), bar = el('button', 'rt-bar'); bar.type = 'button';
      const text = b ? `${b.from}–${b.from + r.step} m: ${b.q} % on average, ${b.min} % at worst` : `${i * r.step}–${(i + 1) * r.step} m: not measured`;
      bar.setAttribute('aria-label', text); if (b) { const f = el('i'); f.style.height = `${Math.max(2, b.q)}%`; if (b.q < GOOD) f.className = 'low'; bar.append(f); }
      bar.onpointerenter = bar.onfocus = bar.onclick = () => { read.textContent = text; };
      plot.append(bar);
    }
    plot.append(el('span', 'rt-line'));
    const ax = el('div', 'rt-axis'); ax.append(el('span', '', '0 m'), el('span', '', dist(n * r.step / 2)), el('span', '', dist(n * r.step)));
    box.append(plot, ax, read); return box;
  }

  let ui = null, ended = '';
  function finish(why = '') {
    if (!run) return;
    const t = run; run = null; ended = why;
    clearInterval(t.timer); navigator.geolocation.clearWatch(t.watch);
    if (t.points.length >= 10) {
      const r = { t: t.t0, name: Settings.get().aircraftName, link: t.tracker ? 'LoRa tracker' : 'nRF24', ...analyze(t.points) };
      try { localStorage.setItem(KEY, JSON.stringify([r, ...load()].slice(0, 10))); } catch { UI.toast('Couldn\'t save the result: storage is full'); }
      t.result = r;
    } else ended ||= 'Too little was measured. Walk with the page open and wait for a good GPS position.';
    if (ui) draw(t.result);
  }
  function start() {
    if (run || !navigator.geolocation) return;
    ended = '';
    const t = run = { t0: Date.now(), points: [], base: [], me: null, meT: 0, tracker: !!last?.tracker, err: '' };
    t.watch = navigator.geolocation.watchPosition(p => { t.me = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy ?? 99 }; t.meT = Date.now(); t.err = '';
      if (!t.start && t.me.acc <= MAX_ACC) { t.base.push(t.me); if (t.base.length >= 4) t.start = { lat: t.base.reduce((a, b) => a + b.lat, 0) / t.base.length, lon: t.base.reduce((a, b) => a + b.lon, 0) / t.base.length }; } },
      e => { t.err = e.code === 1 ? 'Allow location for this page, then start again.' : 'No GPS position yet. Stay outside, under open sky.'; if (e.code === 1) finish(t.err); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
    t.timer = setInterval(() => {
      const now = Date.now(), q = linkNow();
      if (t.start && t.me && now - t.meT < 3000 && t.me.acc <= MAX_ACC && now - lastAt < 1500 && q != null) { t.m = Finder.way(t.start, t.me).m; t.points.push({ m: t.m, q }); }
      if (ui) live();
    }, 500);
    draw();
  }

  function live() {
    if (!run || !ui) return;
    const now = Date.now(), quiet = now - lastAt > 2500, t = run, q = linkNow();
    ui.big.textContent = t.m == null ? '--' : dist(t.m);
    ui.q.textContent = quiet || q == null ? '-- %' : `${q} %`; ui.q.classList.toggle('low', quiet || (q ?? 0) < GOOD);
    ui.say.textContent = t.err ? t.err : quiet ? 'The phone lost the Bluetooth connection. Hold it close to the transmitter.'
      : !t.start ? `Stay beside the aircraft: fixing the start point (${t.base.length}/4${t.me ? `, GPS ±${Math.round(t.me.acc)} m` : ''})`
      : t.me.acc > MAX_ACC ? `GPS too rough right now (±${Math.round(t.me.acc)} m): waiting` : q === 0 ? 'Link lost. Walk back a little until it returns, then press Stop.' : 'Walk away slowly, in a straight line. Press Stop when you have enough.';
  }
  function draw(result) {
    if (!ui) return;
    const b = ui.body; b.textContent = ''; ui.go.textContent = run ? 'Stop' : 'Start'; ui.go.disabled = !run && !connected;
    if (run) {
      ui.big = el('div', 'find-m', '--'); ui.q = el('div', 'rt-q', '-- %'); ui.say = el('p', 'find-way'); ui.say.setAttribute('aria-live', 'polite');
      b.append(ui.big, ui.q, ui.say); live(); return;
    }
    const all = load(), r = result || all[0];
    if (ended) b.append(el('p', 'rt-warn', ended));
    if (!r) {
      const ol = el('ol', 'rt-how');
      for (const s of ['Propellers off, or the aircraft tied down and disarmed. Place it as it will fly, not lying on its antenna.', 'Stand beside it with the transmitter and this phone. Press Start and wait for the start point.', 'Walk away slowly in a straight line. Keep the screen on.', 'Press Stop. You see the link for every distance.']) ol.append(el('li', '', s));
      b.append(ol);
    }
    if (!connected) b.append(el('p', 'rt-warn', 'Connect the aircraft first: Data source → Aircraft (Bluetooth).'));
    b.append(el('p', 'find-info', 'nRF24: until the first arming after power-up both radios run at low power. The distance measured then is shorter than in flight. That is a normal, careful range check.'));
    if (r) {
      b.append(el('h3', 'rt-h', `${result ? 'This test' : 'Last test'} · ${r.name} · ${r.link} · ${new Date(r.t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })}`), el('p', 'rt-verdict', verdict(r)), chart(r));
      const old = all.filter(x => x.t !== r.t).slice(0, 4);
      if (old.length) { const ul = el('ul', 'rt-old'); for (const x of old) ul.append(el('li', '', `${new Date(x.t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · ${x.name} · ${x.link} · good to ${dist(x.good)}`)); b.append(el('h3', 'rt-h', 'Before'), ul); }
    }
  }
  function open(origin, isConnected) {
    connected = !!isConnected;
    UI.modal({ title: 'Range test', side: 'center',
      build(api) { const box = el('div', 'rt'); api.body.append(box); ui = { body: box, go: {} }; },
      buttons: [{ label: 'Close', onClick: a => a.close(null) }, { label: 'Start', primary: true, onClick: () => (run ? finish() : start()) }],
    }).then(() => { ui = null; if (run) UI.toast('Range test still running: open it again to stop'); });
    ui.go = [...document.querySelectorAll('.modal-foot .btn.primary')].pop();
    draw();
  }
  return { open, frame, sourceChanged, analyze, verdict, results: load };
})();

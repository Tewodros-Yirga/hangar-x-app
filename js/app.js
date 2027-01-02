// Live flight dashboard: takes frames from a source (simulator or this phone)
// and keeps the screen in step. Sources share one API: start(onFrame), stop().
(() => {
  const $ = id => document.getElementById(id);
  const SET = Settings.get(), U = Settings.units(SET);
  const LOW_BATTERY = SET.lowBattery;   // %
  const WEAK_RSSI = -85;       // dBm
  const STALE_MS = 1500;       // no frame for this long = signal lost

  // ---------- Data in ----------
  let source = null, kind = 'sim', srcGen = 0;
  let frame = null, lastAt = 0, before = null, shown = null, gap = 50;
  const onFrame = f => {
    const at = performance.now(); gap = Math.max(30, Math.min(250, at - lastAt)); before = at - lastAt < 400 ? shown : null;
    frame = f; lastAt = at;
    if (kind === 'quad') {                     // a real aircraft: remember where it was last seen
      if (f.last) Finder.seen({ ...f.last, altFt: f.fresh ? f.altitude : null, name: SET.aircraftName });
      else if (f.fresh && Sessions.hasFix(f)) Finder.seen({ lat: f.lat, lon: f.lon, altFt: f.altitude, name: SET.aircraftName });
    }
    if (kind === 'quad' && f.fresh) FlightView.armed(!!f.armed);
    autoRec(f); if (kind === 'quad') RangeTest.frame(f);
    if (f.fresh === false) return;           // the link is down: old values, not a flight path
    if (rec.on) record(f);
    trackGps(f);
  };

  // ---------- GPS: home point and flight path ----------
  // Home is the first good fix. Positions become metres east/north of home.
  const gps = { home: null, track: [], trackLL: [], lastAt: 0, pos: null, posLL: null };
  function resetGps() {
    Object.assign(gps, { home: null, track: [], trackLL: [], lastAt: 0, pos: null, posLL: null });
    MapView.reset();
    $('homeDist').textContent = '--'; $('homeBrg').textContent = '--';
  }
  function toMetres(f) {
    return [(f.lon - gps.home.lon) * 111320 * Math.cos(gps.home.lat * Math.PI / 180),
            (f.lat - gps.home.lat) * 111320];
  }
  function trackGps(f) {
    if (!Sessions.hasFix(f)) return;
    // the aircraft says it is already away from its start: this point is only our origin, not home
    if (!gps.home) { gps.home = { lat: f.lat, lon: f.lon }; gps.homeTrue = !(f.homeM > 15); }
    gps.pos = toMetres(f);
    gps.posLL = [f.lat, f.lon];
    if (f.t < gps.lastAt || f.t - gps.lastAt >= 500) {                 // add a point twice a second
      gps.lastAt = f.t;
      gps.track.push(gps.pos); gps.trackLL.push(gps.posLL);
      if (gps.track.length > 300) { gps.track.shift(); gps.trackLL.shift(); } // keep the last ~2.5 minutes
    }
  }

  // ---------- Recording ----------
  // ---------- Spoken alerts (Settings: Spoken alerts) ----------
  // Says a warning when it first appears (the part before " · "), and again every
  // 30 s while it lasts, so eyes can stay on the aircraft.
  const voice = { last: '', at: 0 };
  function speak(msg) {
    if (!SET.voice || !('speechSynthesis' in window)) return;
    const text = msg.split(' · ')[0];
    if (!text) { voice.last = ''; return; }
    const now = Date.now();
    if (text === voice.last && now - voice.at < 30000) return;
    voice.last = text; voice.at = now;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.rate = 1.05; speechSynthesis.speak(u);
  }

  // Sessions are saved in the browser via Sessions (js/sessions.js)
  // and every few seconds while recording, so a locked phone or a closed page loses little.
  const AUTOSAVE_MS = 5000;
  let saving = null;                         // the save that is running
  const rec = { on: false, start: 0, frames: [], lastKept: 0, savedAt: 0, plane: false, tracker: false };
  const r1 = (x, d = 1) => Number.isFinite(x) ? +x.toFixed(d) : null;
  function record(f) {
    if (f.t >= rec.lastKept && f.t - rec.lastKept < 90) return;           // keep 10 per second (90: a 10 Hz source jitters)
    rec.lastKept = f.t;
    rec.frames.push([f.t - rec.start, r1(f.pitch), r1(f.roll), Number.isFinite(f.heading) ? ((Math.round(f.heading) % 360) + 360) % 360 : null,
      r1(f.airspeed), Number.isFinite(f.altitude) ? Math.round(f.altitude) : null, Number.isFinite(f.vs) ? Math.round(f.vs) : null, r1(f.battery),
      f.sats, f.rssi, r1(f.lat, 6), r1(f.lon, 6), f.acc == null ? null : Math.round(f.acc),
      f.phaseCode ?? null, f.eventCode ?? null, r1(f.voltage, 2), f.linkq ?? null]);
    rec.plane = !!f.plane; rec.tracker = !!f.tracker;
    if (Date.now() - rec.savedAt >= AUTOSAVE_MS) saveRec().catch(() => {});   // (the save at STOP reports problems)
  }
  // Same id every time: each save replaces the one before.
  function saveRec() {
    rec.savedAt = Date.now();
    if (rec.frames.length < 10) return Promise.resolve(null);
    const session = { id: rec.start, start: rec.start, end: Date.now(),
                      aircraft: kind === 'phone' ? 'Phone' : SET.aircraftName, source: rec.tracker ? 'tracker' : kind === 'quad' && rec.plane ? 'plane' : kind,
                      fields: [...Sessions.FIELDS, 'volts', 'linkq'], frames: rec.frames,
                      ...(kind === 'quad' ? { cells: SET.cells, ...(Packs.current() ? { pack: Packs.current() } : {}) } : {}) };
    return (saving = Sessions.add(session).then(() => session));
  }
  const saveNow = () => { if (rec.on) saveRec().catch(() => {}); };
  addEventListener('pagehide', saveNow);
  function startRec() { Object.assign(rec, { on: true, start: Date.now(), frames: [], lastKept: 0, savedAt: Date.now(), plane: false, tracker: false }); keepAwake(); }
  function stopRec() {
    rec.on = false;
    $('rec').classList.remove('on'); $('rec').textContent = 'REC';
    keepAwake();
    saveRec()
      .then(s => UI.toast(s ? `Flight saved · ${fmtTime(s.end - s.start)} · see Settings → Flight log` : 'Too short to save', 3500))
      .catch(e => UI.toast(`Could not save flight: ${e.message}`, 5000));
  }
  const showRec = () => { $('rec').classList.add('on'); $('rec').textContent = 'STOP'; };
  $('rec').onclick = () => {
    if (rec.on) { auto.off = auto.armed; stopRec(); return; }        // stopped by hand while armed: stay stopped until the next arming
    startRec(); showRec();
  };
  // A real aircraft records itself: from arming until 5 s after disarming (Settings -> Automatic recording).
  // Link lost: the recording waits (nothing new comes in), and ends after 2 minutes of silence.
  const auto = { armed: false, off: false, on: false, armedMs: 0, lastArmed: 0, lastFresh: 0 };
  function autoRec(f) {
    if (kind !== 'quad' || !SET.autoRec) return;
    const now = Date.now();
    if (f.fresh) {
      auto.lastFresh = now;
      if (f.armed) {
        if (auto.on && auto.armed) auto.armedMs += Math.min(1500, now - auto.lastArmed);
        auto.lastArmed = now;
        if (!auto.armed && !auto.off && !rec.on) { startRec(); showRec(); auto.on = true; auto.armedMs = 0; UI.toast('Armed: recording'); }
      } else auto.off = false;
      auto.armed = f.armed;
    }
    if (auto.on && !rec.on) auto.on = false;                         // stopped by hand
    if (auto.on && ((f.fresh && !f.armed && now - auto.lastArmed > 5000) || now - auto.lastFresh > 120000)) endAuto();
  }
  function endAuto() {
    auto.on = false; auto.armed = false;
    if (auto.armedMs >= 10000) { stopRec(); return; }
    const id = rec.start; rec.on = false; rec.frames = [];           // a short arming test on the bench: not a flight
    $('rec').classList.remove('on'); $('rec').textContent = 'REC'; keepAwake();
    Promise.resolve(saving).then(() => Sessions.remove(id)).catch(() => {});
    UI.toast('Armed under 10 s: not kept');
  }

  // ---------- Screen stays on while recording or showing a real aircraft ----------
  let wake = null, wakeBusy = false;
  const wantAwake = () => (rec.on || kind !== 'sim') && document.visibilityState === 'visible';
  async function keepAwake() {
    if (!navigator.wakeLock || wakeBusy) return;
    wakeBusy = true;
    try {
      if (wantAwake() && !wake) { const w = await navigator.wakeLock.request('screen'); w.addEventListener('release', () => { if (wake === w) wake = null; }); wake = w; }
      if (!wantAwake() && wake) { const w = wake; wake = null; await w.release(); }
      wakeBusy = false;
      if (wantAwake() !== !!wake) keepAwake();       // it changed while we waited
    } catch { wakeBusy = false; }                    // not allowed right now (e.g. battery saver)
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); keepAwake(); });

  // ---------- Choosing the data source ----------
  const note = (msg, err = false) => { $('srcNote').textContent = msg; $('srcNote').classList.toggle('err', err); };
  async function useSource(next) {
    const gen = ++srcGen;
    if (rec.on) stopRec();
    Object.assign(auto, { armed: false, off: false, on: false });
    RangeTest.sourceChanged(next);
    if (source) source.stop();
    source = null; frame = null; resetGps(); FlightView.reset();
    if (next === 'phone') {
      const ph = new PhoneSource({ hz: 20 });
      try {
        await ph.start(onFrame);
        if (gen !== srcGen) { ph.stop(); return; }
        source = ph; kind = 'phone';
        note('Hold the phone upright in landscape, like the instrument. Tap "Set as level" once. GPS needs a clear view of the sky.');
      } catch (e) {
        ph.stop();                                 // half started: don't leave sensors running
        if (gen !== srcGen) return;
        await useSource('sim');
        note(`Phone sensors unavailable: ${e.message}`, true);   // after the fallback, so it stays visible
        return;
      }
    } else if (next === 'quad') {
      const q = new QuadSource({ cells: SET.cells });
      try {
        await q.start(onFrame);                    // shows the browser's Bluetooth chooser
        if (gen !== srcGen) { q.stop(); return; }
        source = q; kind = 'quad';
        note(q.device.name === QuadSource.TRACKER ? 'Connected to the LoRa tracker (HangarX-TRK): position, height and battery. It doesn\'t send the attitude.'
          : 'Connected to the transmitter (HangarX-TX). Data shows while the radio link to the aircraft is up.');
      } catch (e) {
        q.stop();                                  // half connected: the transmitter must be free for the next try
        if (gen !== srcGen) return;
        await useSource('sim');
        note(e && e.name === 'NotFoundError' ? 'Nothing chosen. Switch the transmitter or the tracker on, then try again.'
                                             : `Bluetooth: ${e.message}`, true);
        return;
      }
    } else {
      source = new SimSource({ hz: 20 }); kind = 'sim';
      source.start(onFrame);
      note('Fake flight: an RC plane flying circuits.');
    }
    $('srcSim').classList.toggle('on', kind === 'sim');
    $('srcPhone').classList.toggle('on', kind === 'phone');
    $('srcQuad').classList.toggle('on', kind === 'quad');
    $('simBtns').hidden = kind !== 'sim';
    $('phoneBtns').hidden = kind !== 'phone';
    $('packBtn').hidden = kind !== 'quad';
    $('aircraft').textContent = kind === 'phone' ? 'This phone · real sensors'
      : kind === 'quad' ? `${SET.aircraftName} · live` : `${SET.aircraftName} · ${Settings.typeLabel(SET)} · simulated`;
    keepAwake();
  }
  $('srcSim').onclick = () => kind !== 'sim' && useSource('sim');
  $('srcPhone').onclick = () => kind !== 'phone' && useSource('phone');
  $('srcQuad').onclick = () => kind !== 'quad' && useSource('quad');
  if (typeof QuadSource !== 'undefined' && !QuadSource.supported()) $('srcQuad').title = 'Needs Web Bluetooth: Chrome on Android, Windows, Mac or Linux';

  $('rangeTest').onclick = e => RangeTest.open(e.currentTarget, kind === 'quad');
  const showPack = () => { $('packBtn').textContent = Packs.current() ? `Pack ${Packs.current()}` : 'Which pack?'; };
  $('packBtn').onclick = async () => { const p = await Packs.pick(); if (p != null) { Packs.use(p); showPack(); } };
  showPack();
  $('bigBtn').onclick = e => FlightView.open(e.currentTarget);
  $('findMe').onclick = e => Finder.open(e.currentTarget);

  // Simulator buttons
  $('simBatt').onclick = () => source?.setBattery && source.setBattery(22);
  $('simLoss').onclick = e => {
    if (!source?.setSignalLost) return;
    const on = !source.signalLost; source.setSignalLost(on); e.target.classList.toggle('on', on);
  };
  $('simReset').onclick = () => { if (source?.reset) source.reset(); resetGps(); };
  // Phone buttons
  $('phoneLevel').onclick = () => { if (source?.setLevel) { source.setLevel(); UI.toast('Level set'); } };

  // ---------- Real map (falls back to the drawn map when offline) ----------
  let realMap = false;
  $('keepArea').onclick = async () => {
    const r = await MapView.keepArea();
    UI.toast(r.kept ? `Kept ${r.kept} map tiles of this area for offline use${r.missing ? ` (${r.missing} not seen yet: zoom around here while online, then press again)` : ''}`
                    : 'Nothing to keep yet: look around this area (zoom in and out) while online first', 5000);
  };
  MapView.init($('lmap'), $('follow'), online => {
    realMap = online;
    document.querySelector('.mapbox').classList.toggle('offline', !online);
    $('mapNote').textContent = online ? '' : 'Offline: simple map';
    if (online) MapView.invalidate();
  }, { layer: SET.mapLayer, follow: SET.mapFollow });
  // the planned flight: shown on the map, with the way to the next point
  let nextPoint = null, slowAt = 0; const uiSlow = () => { const n = performance.now(); if (n - slowAt < 400) return false; slowAt = n; return true; };
  const loadRoute = () => { const r = RoutePlan.load(), p = r && r.pts.length > 1 ? RoutePlan.closed(r) : null; MapView.plan(p); nextPoint = p && RoutePlan.follower(p); $('rpNext').hidden = true; };
  loadRoute(); addEventListener('hx-route', loadRoute); $('planRoute').onclick = e => RoutePlan.open(e.currentTarget, SET, gps.posLL);
  const BANDS = Settings.speedBands(SET);

  // ---------- Helpers ----------
  const fmtTime = ms => {
    const s = Math.floor(ms / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };

  // Canvas sized to its box at device resolution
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

  // ---------- Render loop ----------
  const ai = $('ai');
  // The display is redrawn when a new frame has arrived (or its size changed); cards and labels 10 times a second. Writing
  // them on every screen refresh made the browser lay the page out 60 times a second for nothing.
  // Data comes 10 to 20 times a second; the display glides from one frame to the next so the horizon doesn't move in steps.
  let drawnAt = -1, resized = true, textAt = -1e9, pfdAt = 0;
  const thumb = matchMedia('(pointer: coarse)').matches;
  new ResizeObserver(() => { resized = true; }).observe(ai);
  const put = (id, v) => { const e = $(id); v = String(v); if (e.textContent !== v) e.textContent = v; };   // writing the same words again still costs a layout
  const glide = (f, now) => {
    const k = before ? Math.min(1, (now - lastAt) / gap) : 1, o = {};
    for (const q of ['pitch', 'roll', 'heading', 'airspeed', 'altitude', 'vs']) {
      const a = before?.[q], b = f[q]; if (k >= 1 || !Number.isFinite(a) || !Number.isFinite(b)) { o[q] = b; continue; }
      const d = b - a; o[q] = a + (q === 'heading' || q === 'roll' ? ((d + 540) % 360 + 360) % 360 - 180 : d) * k;
    }
    o.done = k >= 1; return o;
  };
  function render() {
    requestAnimationFrame(render);          // schedule first, so one bad frame can't stop the screen
    try { draw(); } catch (e) { console.error(e); }
  }
  function draw() {
    const now = performance.now();          // same clock as lastAt
    const age = frame ? Math.max(0, now - lastAt) : Infinity;
    const f = frame || { pitch: 0, roll: 0, heading: 0, airspeed: 0, altitude: 0, vs: 0 };
    const isPhone = kind === 'phone';
    const isQuad = kind === 'quad';            // the quad or the plane, over the radio
    const isTrk = isQuad && !!f.tracker;       // the LoRa tracker: no attitude, heading or climb rate
    const silent = frame && age > STALE_MS;    // nothing arrives at all
    const stale = silent || (isQuad && frame && !f.fresh);   // or only the last values, repeated
    const ground = isPhone || isQuad;          // speed is GPS ground speed: no airspeed bands or stall warnings

    const fresh = (lastAt !== drawnAt || resized) && (!thumb || now - pfdAt > 24), text = now - textAt >= 95;   // phones: 30 pictures a second
    if (!fresh && !text) return;
    const g = shown = glide(f, now);
    if (g.done) drawnAt = lastAt;
    resized = false; pfdAt = now;

    // Instruments
    let big = null;                            // what "Big numbers" needs from below
    $('pfd').classList.toggle('no-att', isTrk);
    $('c3d').hidden = !isQuad || isTrk || !!f.plane;          // the 3D twin is the Hangar-X quad
    if (isQuad && !isTrk && !f.plane) dispatchEvent(new CustomEvent('live-attitude', { detail: { pitch: g.pitch, roll: g.roll, heading: g.heading } }));
    const away = gps.pos && gps.homeTrue ? Math.hypot(gps.pos[0], gps.pos[1]) : null;
    Pfd.draw(ai, { pitch: g.pitch, roll: g.roll, heading: g.heading, speed: U.speed(g.airspeed), alt: U.alt(g.altitude), vs: isTrk ? NaN : g.vs,
      home: away > 5 ? { brg: Math.atan2(-gps.pos[0], -gps.pos[1]) * 180 / Math.PI, text: away >= 1000 ? `${(away / 1000).toFixed(1)} km` : `${Math.round(away)} m` } : null },
      { U, speedUnit: f.speedType === 'GS' ? 'GS ' + U.speedShort : U.speedUnit, bands: ground ? [] : BANDS, altMin: ground ? -1000 : 0, noAtt: isTrk });
    if (!text) return;
    textAt = now;
    if (nextPoint && gps.posLL && kind !== 'sim' && uiSlow()) { const n = nextPoint(gps.posLL), t = n.done ? 'Planned route: done' : `Next: point ${n.n} · ${Math.round(n.m)} m · heading ${String(Math.round(n.brg) % 360).padStart(3, '0')}°`; if ($('rpNext').textContent !== t) $('rpNext').textContent = t; $('rpNext').hidden = false; }
    if (realMap) MapView.update({ homeLL: gps.home && gps.homeTrue ? [gps.home.lat, gps.home.lon] : null, posLL: gps.posLL, heading: f.heading, trackLL: gps.trackLL, maxDistM: SET.maxDistM });
    else if (MapView.online === false) drawScaled($('map'), (c, w, h) => Instruments.map(c, w, h, { track: gps.track, pos: gps.pos, heading: f.heading, stale, quad: isQuad ? !f.plane : SET.aircraftType === 'Quadcopter' }));
    $('pfd').classList.toggle('is-stale', !!stale);

    // Link status
    const badge = $('badge');
    let link = 'searching';
    if (frame) link = silent || (isQuad && f.radioLost) ? 'lost' : (stale || age > (isTrk ? 1300 : 300) || (f.rssi != null && f.rssi < WEAK_RSSI) || (f.linkq != null && f.linkq < 80)) ? 'weak' : 'live';
    if (badge.className !== 'badge ' + link) badge.className = 'badge ' + link;
    const word = innerWidth <= 520 ? { searching: 'Wait', live: 'Live', weak: 'Weak', lost: 'Lost' }[link] : { searching: isPhone ? 'Waiting for sensors' : isQuad ? 'Connecting' : 'Searching',
                          live: isPhone ? 'Live · phone' : isTrk ? 'Live · tracker' : isQuad ? (f.plane ? 'Live · plane' : 'Live · quad') : 'Live · sim',
                          weak: 'Weak signal', lost: isPhone ? 'Sensors stopped' : 'Signal lost' }[link];
    if (badge.textContent !== word) badge.textContent = word;

    if (frame) {
      // Battery
      const hasV = f.voltage != null && Number.isFinite(f.voltage);
      const cellV = hasV ? f.voltage / Math.max(1, SET.cells || 3) : null;
      const hasBatt = f.battery != null && Number.isFinite(f.battery);             // the quad may have no battery sensing fitted
      const low = hasBatt && (f.battery <= LOW_BATTERY || (cellV != null && cellV < SET.lowCellV));
      put('batt', hasBatt ? Math.round(f.battery) : '--');
      put('battUnit', f.fuel != null ? '% fuel' : '%');   // the FC's fuel gauge: sag-compensated, steadier than raw volts
      put('volt', hasV ? `${f.voltage.toFixed(2)} V · ${SET.cells}S · ${cellV.toFixed(2)} V/cell`
        : isQuad ? 'Not measured on the aircraft' : 'Phone battery');
      $('battBar').style.width = `${hasBatt ? Math.max(0, Math.min(100, f.battery)) : 0}%`;
      // Quad over the radio: the transmitter's own 1S battery too (both matter at the field)
      const txV = isQuad && Number.isFinite(f.txVolts) ? f.txVolts : null, txLow = txV != null && txV < 4.6;   // 4 x AA pack: same level as the transmitter's LOW beep (1.15 V per cell)
      $('txBatt').hidden = txV == null;
      if (txV != null) put('txBatt', `Transmitter ${txV.toFixed(2)} V${txLow ? ' · LOW, replace or charge the AAs' : ''}`);
      put('battState', low ? 'LOW' : txLow ? 'TX LOW' : '');
      $('cBatt').classList.toggle('warn', low || txLow);

      // GPS: satellites (sim/ESP32) or accuracy (phone)
      const fixOk = Sessions.hasFix(f);
      let fixLabel, satsText;
      if (f.acc != null) {
        fixLabel = fixOk ? 'GOOD FIX' : 'POOR FIX';
        satsText = `±${Math.round(f.acc)} m`;
      } else if (f.sats != null) {
        fixLabel = f.sats >= 6 ? '3D FIX' : f.sats >= 4 ? '2D FIX' : 'NO FIX';
        satsText = f.sats;
      } else { fixLabel = 'NO FIX'; satsText = '--'; }
      put('satsLabel', f.acc != null ? 'Accuracy' : 'Sats');
      put('sats', satsText);
      put('gpsFix', fixLabel);
      put('pos', fixOk ? `${f.lat.toFixed(5)}, ${f.lon.toFixed(5)}`
        : f.last ? `Last seen: ${f.last.lat.toFixed(5)}, ${f.last.lon.toFixed(5)}`
        : (isPhone && source && source.gpsError) ? `GPS: ${source.gpsError}` : 'Waiting for fix…');
      $('cGps').classList.toggle('warn', !fixOk);
      if (isQuad && f.homeM != null && Number.isFinite(f.homeM)) {               // the quad knows its real home (set at arming)
        put('homeDist', f.homeM >= 1000 ? `${(f.homeM / 1000).toFixed(2)} km` : `${Math.round(f.homeM)} m`);
        put('homeBrg', '--');
      } else if (gps.pos) {
        const [e, n] = gps.pos, dist = Math.hypot(e, n);
        put('homeDist', dist >= 1000 ? `${(dist / 1000).toFixed(2)} km` : `${Math.round(dist)} m`);
        put('homeBrg', dist < 5 ? '--' : String(Math.round((Math.atan2(-e, -n) * 180 / Math.PI + 360) % 360) % 360).padStart(3, '0') + '°');
      }

      // Signal: radio link (sim/ESP32) or local sensors (phone)
      if (f.linkq != null) {                          // quad: radio link quality in % (the nRF24 has no dBm)
        put('rssi', silent ? '--' : f.linkq);
        put('rssiUnit', '% link');
        const bars = silent ? 0 : f.linkq >= 95 ? 4 : f.linkq >= 85 ? 3 : f.linkq >= 60 ? 2 : f.linkq > 0 ? 1 : 0;
        [...$('sigBars').children].forEach((b, i) => b.classList.toggle('on', i < bars));
      } else if (f.rssi != null) {
        put('rssi', stale ? '--' : f.rssi);
        put('rssiUnit', 'dBm');
        const bars = stale ? 0 : f.rssi > -60 ? 4 : f.rssi > -72 ? 3 : f.rssi > WEAK_RSSI ? 2 : 1;
        [...$('sigBars').children].forEach((b, i) => b.classList.toggle('on', i < bars));
      } else {
        put('rssi', 'Local');
        put('rssiUnit', '');
        [...$('sigBars').children].forEach((b, i) => b.classList.toggle('on', !stale));
      }
      put('age', silent ? `No data for ${(age / 1000).toFixed(1)} s` : isQuad && f.radioLost ? (isTrk ? 'Tracker connected, no aircraft' : 'Transmitter connected, no aircraft') : isQuad && !f.fresh ? 'No telemetry'
        : isTrk && f.trk ? `${f.trk.heard} messages, ${f.trk.missed} missed · longest gap ${f.trk.gapS} s` : `Updated ${Math.round(age)} ms ago`);
      $('cSig').classList.toggle('warn', link === 'weak' || link === 'lost');
      put('phase', f.phase || '');

      // Alerts: impossible to miss
      const alert = $('alert');
      let msg = '';
      const airborne = f.altitude > 10 && f.airspeed > 5;
      const distHome = isQuad && f.homeM != null ? f.homeM : gps.pos ? Math.hypot(gps.pos[0], gps.pos[1]) : 0;
      if (silent) msg = isPhone ? 'Sensors stopped · keep this page open' : 'Signal lost · data is stale';
      else if (isQuad && f.alert) msg = f.alert;
      else if (!ground && airborne && f.airspeed < SET.vs) msg = `Stall warning · ${Math.round(U.speed(f.airspeed))} ${U.speedShort}`;
      else if (!ground && f.airspeed > SET.vne) msg = `Overspeed · above Vne ${Math.round(U.speed(SET.vne))} ${U.speedShort}`;
      else if (f.altitude > SET.maxAltFt) msg = `Above altitude limit · ${Math.round(U.alt(SET.maxAltFt))} ${U.altShort}`;
      else if (distHome > SET.maxDistM) msg = `Too far from home · ${Math.round(distHome)} m`;
      else if (low) msg = isPhone ? `Phone battery ${Math.round(f.battery)}%` : `Low battery ${Math.round(f.battery)}%` + (cellV != null ? ` · ${cellV.toFixed(2)} V/cell` : '') + ' · land now';
      else if (isQuad && f.notice) msg = f.notice;
      if (alert.textContent !== msg) alert.textContent = msg;
      const said = msg.split(' · ')[0];                          // for screen readers: only when the warning itself changes
      if ($('alertSay').textContent !== said) $('alertSay').textContent = said;
      // Quad: state callouts ("Armed", "Altitude hold", "Home set", "Link lost"...) come from
      // Callouts; only the app's own limit warnings are spoken from the banner.
      if (isQuad && !isTrk && typeof Callouts !== 'undefined') {
        Callouts.enabled = !!SET.voice;
        const fc = f.fcFlags || 0;
        const pc = f.phaseCode ?? 0;
        Callouts.update({ armed: !!(fc & 1), mode: f.fresh ? f.phase : null, home: f.fresh ? !!(fc & 32) : null,
          why: ((pc >= 1 && pc <= 8) || pc >= 14) && f.eventCode ? QuadSource.EVENTS[f.eventCode] : '',
          linkPct: f.linkq, linkLost: link === 'lost' || f.rxFailsafe, battLow: !!(fc & 64), battCrit: !!(fc & 128),
          volts: f.voltage, warn: f.fresh && QuadSource.WARN_EVENTS.has(f.eventCode) ? f.event : '' });
        speak(/^(Above altitude|Too far)/.test(msg) ? msg : '');
      } else speak(msg);
      alert.classList.toggle('show', !!msg);
      alert.classList.toggle('info', !!msg && isQuad && msg === f.notice);
      big = { alert: msg, info: alert.classList.contains('info'), low, cellV };
    }

    put('timer', rec.on ? fmtTime(Date.now() - rec.start) : '00:00');
    $('timer').style.color = rec.on ? 'var(--y)' : 'var(--mute)';
    FlightView.update({ alert: '', info: false, low: false, cellV: null, ...big, f: frame, U, link, stale, real: isQuad, recOn: rec.on, recMs: rec.on ? Date.now() - rec.start : 0 });
  }

  // Start data last, once everything that handles a frame exists
  useSource('sim');
  requestAnimationFrame(render);
})();

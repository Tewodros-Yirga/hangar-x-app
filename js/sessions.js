// Sessions: saved flights (stored by DB in IndexedDB), shared by all screens.
// A session stores frames as compact arrays; `fields` names each column.
// Storage calls are async (await them); rows/summary/hasFix work on data in hand.
const Sessions = (() => {
  // phase / event: the quad's RC_PH_* and RC_EV_* codes (null for other sources). Old
  // recordings have only the first 13 columns: rows() reads by name, so they still load.
  const FIELDS = ['t', 'pitch', 'roll', 'heading', 'airspeed', 'altitude', 'vs', 'battery', 'sats', 'rssi', 'lat', 'lon', 'acc', 'phase', 'event'];
  // Good GPS fix? Phones report accuracy (m); the sim/ESP32 report satellites.
  // (A position of exactly 0,0 means "none": the quad sends that when its fix isn't good.)
  const hasFix = r => r.acc != null ? r.acc <= 30 : r.sats >= 6 && !!(r.lat || r.lon);

  // Turn compact rows back into objects: [{t, pitch, roll, ...}, ...]
  function rows(session) {
    const f = session.fields;
    return session.frames.map(r => Object.fromEntries(f.map((k, i) => [k, r[i]])));
  }

  // The flight recorder's CSV (setup `b`) -> a recording. Quad: blackbox.h; plane:
  // plane_blackbox.h (the same columns plus heading, gs_mps, lat, lon, sats, mode;
  // m1-m4 = aileron, elevator, ESC, rudder). The quad logs no compass heading: its
  // heading is the yaw rate added up from the start (relative, for the replay).
  function fromBlackbox(csv, cells = 3) {
    const [head, ...lines] = csv.trim().split(/\r?\n/); const col = head.split(',');
    const k = n => col.indexOf(n);
    if (k('t_s') < 0 || k('roll') < 0) throw new Error('not a flight-recorder file (no t_s / roll columns)');
    const plane = k('gs_mps') >= 0;
    // Newer recorders add health columns (2026-12-23): kept when the file has them
    const EXTRA = [['vib', 'vib_g'], ['accPeak', 'acc_peak_g'], ['overruns', 'overruns'], ['imuTemp', 'imu_temp_c'],
                   ['bootIdf', 'boot_reason'], ['reset', 'reset'], ['inAir', 'in_air'], ['windN', 'wind_n'], ['windE', 'wind_e'],
                   // for the flight review (flight-review.js)
                   ['rRoll', 'rate_roll'], ['rPitch', 'rate_pitch'], ['rYaw', 'rate_yaw'], ['wRoll', 'want_roll'], ['wPitch', 'want_pitch'],
                   ['landing', plane ? 'auto' : 'landing'], ['fuel', 'fuel_pct']]
      .filter(([, c]) => k(c) >= 0);
    let hdg = 0, lastT = null;
    const cellCount = Math.max(1, cells || 3);
    const frames = lines.map(r => r.split(',').map(Number))
      .filter(v => v.length === col.length && Number.isFinite(v[k('t_s')]) && Number.isFinite(v[k('roll')]) && Number.isFinite(v[k('pitch')]))
      .map(v => {
      const volts = v[k('batt_v')], pct = volts > 0 ? Math.max(0, Math.min(100, (volts / cellCount - 3.3) / 0.9 * 100)) : null;
      const lat = plane && v[k('lat')] ? v[k('lat')] : 0, lon = plane && v[k('lon')] ? v[k('lon')] : 0;
      const t = v[k('t_s')];
      if (!plane && k('rate_yaw') >= 0 && lastT != null && t > lastT && t - lastT < 1) hdg = (hdg + v[k('rate_yaw')] * (t - lastT) + 360) % 360;
      lastT = t;
      // FIELDS: t pitch roll heading airspeed altitude vs battery sats rssi lat lon acc phase event
      return [Math.round(t * 1000), v[k('pitch')], v[k('roll')],
              plane ? v[k('heading')] : +hdg.toFixed(1), plane ? v[k('gs_mps')] * 1.94384 : 0,    // GPS speed, knots
              v[k('alt_m')] * 3.28084, v[k('vs_mps')] * 196.85, pct,
              plane ? v[k('sats')] : 0, null, lat, lon, null,
              k('phase') >= 0 ? v[k('phase')] : null, k('event') >= 0 ? v[k('event')] : null,
              // recorder extras for the replay's output chart (us, volts)
              v[k('throttle')], v[k('m1')], v[k('m2')], v[k('m3')], v[k('m4')], volts || null,
              ...EXTRA.map(([, c]) => v[k(c)])];
    });
    if (frames.length < 2) throw new Error('too short to replay');
    const t0 = frames[0][0]; for (const f of frames) f[0] -= t0;   // the ring may start mid-flight: replay from 0
    const end = Date.now(), start = end - frames[frames.length - 1][0];
    let h = 5381; for (let i = 0; i < csv.length; i += 7) h = (h * 33 + csv.charCodeAt(i)) >>> 0;      // the same flight read twice = the same mark
    return { id: end, start, end, bb: `${frames.length}-${h.toString(36)}`, aircraft: plane ? 'Plane (flight recorder)' : 'Quad (blackbox)', source: plane ? 'plane' : 'quad',
             servos: plane, fields: [...FIELDS, 'thr', 'm1', 'm2', 'm3', 'm4', 'volts', ...EXTRA.map(([f]) => f)], frames };
  }

  // A flight-recorder file read after a flight that the Live screen recorded too: the same flight, not another one.
  // (The recorder has no clock: judged by the aircraft and by being read within 12 hours of the recording.)
  const isCopy = (s, list) => !!s.bb && list.some(o => !o.bb && !o.sim && o.aircraft === s.aircraft && ['quad', 'plane'].includes(o.source) && s.end >= o.end && s.end - o.end < 12 * 3600e3);

  // Headline numbers for the list
  function summary(session) {
    const r = rows(session);
    const first = r[0] || {}, last = r[r.length - 1] || {};
    let maxAlt = 0, maxSpd = 0, maxDist = 0;
    const home = r.find(hasFix);
    for (const x of r) {
      if (Number.isFinite(x.altitude)) maxAlt = Math.max(maxAlt, x.altitude);
      if (Number.isFinite(x.airspeed)) maxSpd = Math.max(maxSpd, x.airspeed);
      if (home && hasFix(x)) {
        const e = (x.lon - home.lon) * 111320 * Math.cos(home.lat * Math.PI / 180);
        const n = (x.lat - home.lat) * 111320;
        maxDist = Math.max(maxDist, Math.hypot(e, n));
      }
    }
    return {
      duration: Math.max(0, Number.isFinite(session.end) && Number.isFinite(session.start) ? session.end - session.start : 0),
      maxAlt, maxSpd, maxDist,
      batteryUsed: Number.isFinite(first.battery) && Number.isFinite(last.battery) ? Math.max(0, first.battery - last.battery) : null,   // null = not measured
      points: r.length,
    };
  }

  // The flights without their rows, newest first: { ...flight, n: number of rows, sum: summary }. A long flight has
  // thousands of rows, and reading all of them only to list the flights froze a phone for seconds. Each flight is read
  // once; the short note stays in localStorage (only a cache, db.js drops it when that flight changes).
  const HEAD_VER = 1;                                      // change when summary() changes
  async function heads() {
    let had = {}; try { const c = JSON.parse(localStorage.getItem(DB.HEADS)); if (c?.v === HEAD_VER) had = c.s || {}; } catch { /* read them again */ }
    const out = {}; let fresh = false;
    for (const id of await DB.keys()) {
      if (had[id]) { out[id] = had[id]; continue; }
      const s = await DB.get(id); if (!s) continue;
      const { frames, ...head } = s; out[id] = { ...head, n: Array.isArray(frames) ? frames.length : 0, sum: summary(s) }; fresh = true;
    }
    if (fresh || Object.keys(had).length !== Object.keys(out).length) try { localStorage.setItem(DB.HEADS, JSON.stringify({ v: HEAD_VER, s: out })); } catch { /* full: read again next time */ }
    return Object.values(out).sort((a, b) => b.start - a.start);
  }

  // Record a sample flight instantly by running the simulator off-screen
  async function generateSample(seconds = 110) {
    const sim = new SimSource();
    const hz = 10, dt = 1 / hz, start = Date.now() - seconds * 1000;
    const frames = [];
    for (let i = 0; i < seconds * hz; i++) {
      sim.step(dt);
      const f = sim.frame();
      frames.push([Math.round(i * 1000 / hz), +f.pitch.toFixed(1), +f.roll.toFixed(1), ((Math.round(f.heading) % 360) + 360) % 360,
        +f.airspeed.toFixed(1), Math.round(f.altitude), Math.round(f.vs), +f.battery.toFixed(1),
        f.sats, f.rssi, +f.lat.toFixed(6), +f.lon.toFixed(6), null, null, null]);
    }
    const name = typeof Settings !== 'undefined' ? Settings.get().aircraftName : 'Cessna build';
    const session = { id: start, start, end: start + seconds * 1000, aircraft: name, source: 'sample', fields: FIELDS, frames };
    await DB.put(session);
    return session;
  }

  return {
    all: DB.all, heads, get: DB.get, add: DB.put, addAll: DB.putAll, remove: DB.remove, clear: DB.clear, count: DB.count, usage: DB.usage,
    rows, summary, generateSample, hasFix, FIELDS, fromBlackbox, isCopy,
  };
})();

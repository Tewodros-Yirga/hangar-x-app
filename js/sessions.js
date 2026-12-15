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

  // Headline numbers for the list
  function summary(session) {
    const r = rows(session);
    const first = r[0] || {}, last = r[r.length - 1] || {};
    let maxAlt = 0, maxSpd = 0, maxDist = 0;
    const home = r.find(hasFix);
    for (const x of r) {
      maxAlt = Math.max(maxAlt, x.altitude);
      maxSpd = Math.max(maxSpd, x.airspeed);
      if (home && hasFix(x)) {
        const e = (x.lon - home.lon) * 111320 * Math.cos(home.lat * Math.PI / 180);
        const n = (x.lat - home.lat) * 111320;
        maxDist = Math.max(maxDist, Math.hypot(e, n));
      }
    }
    return {
      duration: session.end - session.start,
      maxAlt, maxSpd, maxDist,
      batteryUsed: Math.max(0, (first.battery ?? 0) - (last.battery ?? 0)),
      points: r.length,
    };
  }

  // Record a sample flight instantly by running the simulator off-screen
  async function generateSample(seconds = 110) {
    const sim = new SimSource();
    const hz = 10, dt = 1 / hz, start = Date.now() - seconds * 1000;
    const frames = [];
    for (let i = 0; i < seconds * hz; i++) {
      sim.step(dt);
      const f = sim.frame();
      frames.push([Math.round(i * 1000 / hz), +f.pitch.toFixed(1), +f.roll.toFixed(1), Math.round(f.heading),
        +f.airspeed.toFixed(1), Math.round(f.altitude), Math.round(f.vs), +f.battery.toFixed(1),
        f.sats, f.rssi, +f.lat.toFixed(6), +f.lon.toFixed(6), null, null, null]);
    }
    const name = typeof Settings !== 'undefined' ? Settings.get().aircraftName : 'Cessna build';
    const session = { id: start, start, end: start + seconds * 1000, aircraft: name, source: 'sample', fields: FIELDS, frames };
    await DB.put(session);
    return session;
  }

  return {
    all: DB.all, get: DB.get, add: DB.put, remove: DB.remove, clear: DB.clear, count: DB.count, usage: DB.usage,
    rows, summary, generateSample, hasFix, FIELDS,
  };
})();

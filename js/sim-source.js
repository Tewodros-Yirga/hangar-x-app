// SimSource: fake telemetry from a simple RC-plane flight model.
// It sends frames the same shape a real aircraft link (ESP32 over WiFi) will:
//   { t, pitch, roll, heading, airspeed (kt), altitude (ft AGL), vs (ft/min),
//     battery (%), voltage (V, 3S pack), sats, rssi (dBm), lat, lon, phase }
// Later, a WebSocket/ESP32 source with the same start()/stop() API replaces it.
class SimSource {
  constructor({ hz = 20 } = {}) {
    this.hz = hz;
    this.signalLost = false;
    this.reset();
  }

  // Where the fake flight happens. An arbitrary point, NOT a real flying field:
  // change it to the runway threshold of the field you actually fly from.
  static FIELD = { lat: 9.0, lon: 38.75 };

  // A circuit around the field. Heading in degrees, altitude ft, speed kt.
  static CIRCUIT = [
    { name: 'Ground',       ground: true, spd: 0,  secs: 4 },
    { name: 'Takeoff roll', ground: true, spd: 30, until: s => s.spd >= 24 },
    { name: 'Climb out',    hdg: 0,   alt: 300, spd: 32, secs: 20 },
    { name: 'Crosswind',    hdg: 270, alt: 300, spd: 35, secs: 12 },
    { name: 'Downwind',     hdg: 180, alt: 300, spd: 35, secs: 20 },
    { name: 'Base',         hdg: 90,  alt: 120, spd: 30, secs: 14 },
    { name: 'Final',        hdg: 0,   glide: true, spd: 26, until: s => s.alt <= 0 },
    { name: 'Landing roll', ground: true, spd: 0, secs: 6 },
  ];

  reset() {
    this.s = {
      t: 0, leg: 0, legT: 0,
      x: 0, y: 0, hdg: 0, alt: 0, spd: 0, vs: 0,
      pitch: 0, roll: 0, pRate: 0, rRate: 0,
      tb: { r: 0, vr: 0, p: 0, vp: 0 },
      battery: 100, sats: 0,
    };
  }

  start(onFrame) {
    this.stop();
    this.onFrame = onFrame;
    const dt = 1 / this.hz;
    this.timer = setInterval(() => {
      this.step(dt);
      if (!this.signalLost) this.onFrame(this.frame());
    }, 1000 / this.hz);
  }
  stop() { clearInterval(this.timer); }
  setSignalLost(on) { this.signalLost = on; }
  setBattery(pct) { this.s.battery = pct; }

  step(dt) {
    const s = this.s, C = SimSource.CIRCUIT;
    const leg = C[s.leg];
    s.t += dt; s.legT += dt;

    // --- Simple autopilot: choose target bank and pitch from the leg ---
    let tRoll = 0, tPitch = 0;
    if (!leg.ground) {
      const hErr = ((leg.hdg - s.hdg + 540) % 360) - 180;
      tRoll = Math.max(-30, Math.min(30, hErr * 1.2));
      if (leg.glide) tPitch = s.alt > 8 ? -10 : -3;             // steady glide, then flare
      else tPitch = Math.max(-8, Math.min(12, (leg.alt - s.alt) * 0.08));
    }
    // Spring-damper toward target attitude (gives momentum, like the AI page)
    const spring = (val, rate, tgt, wn, z) => rate + (wn * wn * (tgt - val) - 2 * z * wn * rate) * dt;
    s.rRate = spring(s.roll, s.rRate, tRoll, 3, 0.7); s.roll += s.rRate * dt;
    s.pRate = spring(s.pitch, s.pRate, tPitch, 2.5, 0.8); s.pitch += s.pRate * dt;

    // Turbulence in the air
    const tb = s.tb, air = leg.ground ? 0 : 1;
    tb.vr += ((Math.random() * 2 - 1) * 25 * air - tb.vr * 2 - tb.r * 6) * dt; tb.r += tb.vr * dt;
    tb.vp += ((Math.random() * 2 - 1) * 10 * air - tb.vp * 2 - tb.p * 6) * dt; tb.p += tb.vp * dt;

    // --- Speed, climb, turn ---
    s.spd += ((leg.spd - s.spd) * 0.35 - (leg.ground ? 0 : s.pitch * 0.12)) * dt;
    s.spd = Math.max(0, s.spd);
    if (!leg.ground) {
      s.vs = s.spd * 101.27 * Math.sin(s.pitch * Math.PI / 180);       // ft/min
      s.alt = Math.max(0, s.alt + s.vs / 60 * dt);
      if (s.spd > 5) s.hdg = (s.hdg + 1091 * Math.tan(s.roll * Math.PI / 180) / s.spd * dt + 360) % 360;
    } else {
      s.vs = 0; s.alt = 0;
    }
    const mps = s.spd * 0.5144;
    s.x += mps * Math.sin(s.hdg * Math.PI / 180) * dt;
    s.y += mps * Math.cos(s.hdg * Math.PI / 180) * dt;

    // --- Systems ---
    const drain = leg.ground ? (leg.spd > 0 ? 0.3 : 0.01) : 0.22;  // %/s
    s.battery = Math.max(0, s.battery - drain * dt);
    s.sats = Math.min(11, s.sats + (s.t > 2 ? dt * 1.5 : 0));

    // --- Next leg? ---
    const done = leg.until ? leg.until(s) : s.legT >= leg.secs;
    if (done) {
      s.leg = (s.leg + 1) % C.length; s.legT = 0;
      if (s.leg === 0) { s.hdg = 0; s.x = 0; s.y = 0; }   // back to the start of the runway
    }
  }

  frame() {
    const s = this.s;
    const dist = Math.hypot(s.x, s.y);
    return {
      t: Date.now(),
      pitch: s.pitch + s.tb.p,
      roll: s.roll + s.tb.r,
      heading: s.hdg,
      airspeed: s.spd,
      altitude: s.alt,
      vs: s.vs,
      battery: s.battery,
      voltage: (SimSource.CELLS || 3) * (3.3 + 0.9 * s.battery / 100),   // LiPo: ~3.3 V/cell empty, 4.2 V/cell full
      sats: Math.floor(s.sats),
      rssi: Math.round(-42 - dist / 12 + (Math.random() * 4 - 2)),
      lat: SimSource.FIELD.lat + s.y / 111320,
      lon: SimSource.FIELD.lon + s.x / (111320 * Math.cos(SimSource.FIELD.lat * Math.PI / 180)),
      phase: SimSource.CIRCUIT[s.leg].name,
    };
  }
}

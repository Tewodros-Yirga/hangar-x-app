// PhoneSource: real telemetry from this phone's sensors. Same API and frame
// shape as SimSource, so the app doesn't care where data comes from.
//   attitude  <- gyro + accelerometer (complementary filter, like the old YMFC code)
//   position  <- GPS (Geolocation API); accuracy instead of satellite count
//   speed     <- GPS ground speed (a phone can't measure airspeed)
//   altitude  <- GPS altitude, relative to the first fix
//   heading   <- GPS track when moving, compass when still
//   battery   <- the phone's own battery (if the browser shares it)
// Needs a secure page (HTTPS, or the Chrome flag in attitude-indicator/RUN_ON_PHONE.md).
class PhoneSource {
  constructor({ hz = 20 } = {}) {
    this.hz = hz;
    this.kind = 'phone';
    this.reset();
  }

  reset() {
    this.att = { pitch: 0, roll: 0, init: false, last: 0, events: 0, agreeR: 0, agreeP: 0, prevR: 0, prevP: 0 };
    this.gps = null;          // last position
    this.alt0 = null;         // altitude at first fix (m)
    this.vs = 0; this.lastAlt = null; this.lastAltT = 0;
    this.compass = null;      // degrees, from absolute orientation
    this.battery = null;
    this.zero = { pitch: 0, roll: 0 };
  }

  // Ask for permissions and start listening. Must be called from a tap.
  async start(onFrame) {
    if (!window.isSecureContext) throw new Error('Needs a secure page: open the app over https (the published address), or see INSTALL.md.');
    this.stopped = false;
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      if (await DeviceMotionEvent.requestPermission() !== 'granted') throw new Error('Motion permission denied.');
    }
    if (this.stopped) return;
    this.onFrame = onFrame;
    this.motionH = e => this.onMotion(e);
    this.orientH = e => this.onOrientation(e);
    addEventListener('devicemotion', this.motionH);
    addEventListener('deviceorientationabsolute', this.orientH);

    if ('geolocation' in navigator) {
      this.watch = navigator.geolocation.watchPosition(
        p => this.onGps(p),
        err => { this.gpsError = err.message; },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
    } else this.gpsError = 'No GPS in this browser';

    if (navigator.getBattery) {
      try {
        const b = await navigator.getBattery();
        if (this.stopped) return;
        const upd = () => { this.battery = b.level * 100; };
        upd(); b.addEventListener('levelchange', upd);
        this.battListener = () => b.removeEventListener('levelchange', upd);
      } catch { /* not shared */ }
    }
    if (this.stopped) return;

    this.timer = setInterval(() => {
      if (this.att.events) this.onFrame(this.frame());   // no sensor data yet = nothing to send
    }, 1000 / this.hz);
  }

  stop() {
    this.stopped = true;
    clearInterval(this.timer); this.timer = null;
    if (this.motionH) { removeEventListener('devicemotion', this.motionH); this.motionH = null; }
    if (this.orientH) { removeEventListener('deviceorientationabsolute', this.orientH); this.orientH = null; }
    if (this.watch != null) { navigator.geolocation.clearWatch(this.watch); this.watch = null; }
    if (this.battListener) { this.battListener(); this.battListener = null; }
  }

  // Hold the phone level and call this to set "level"
  setLevel() { this.zero = { pitch: this.att.pitch, roll: this.att.roll }; }

  // ---------- Attitude: same fusion as attitude-indicator ----------
  onMotion(e) {
    const a = e.accelerationIncludingGravity, r = e.rotationRate;
    if (!a || a.x == null) return;
    const A = this.att, R2D = 180 / Math.PI;
    A.events++;
    const now = e.timeStamp || performance.now();
    const dt = A.last ? Math.max(0, Math.min(0.1, (now - A.last) / 1000)) : 0;
    A.last = now;

    const ang = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * Math.PI / 180;
    const c = Math.cos(ang), s = Math.sin(ang);
    const sx = a.x * c - a.y * s, sy = a.x * s + a.y * c, sz = a.z;
    const g = Math.hypot(sx, sy, sz) || 1;
    const accRoll = Math.atan2(-sx, sy) * R2D;
    const accPitch = Math.asin(Math.max(-1, Math.min(1, -sz / g))) * R2D;

    if (!(r && Number.isFinite(r.alpha)) || dt === 0 || !A.init) {
      A.roll = accRoll; A.pitch = accPitch; A.init = !!(r && Number.isFinite(r.alpha));
    } else {
      let rollRate = -r.alpha, pitchRate = (Number.isFinite(r.beta) ? r.beta : 0) * c - (Number.isFinite(r.gamma) ? r.gamma : 0) * s;
      // If gyro and accelerometer disagree on direction, this phone's gyro sign is flipped
      const dR = (accRoll - A.prevR) / dt, dP = (accPitch - A.prevP) / dt;
      if (Math.abs(dR) < 300) A.agreeR += rollRate * dR * dt;
      if (Math.abs(dP) < 300) A.agreeP += pitchRate * dP * dt;
      if (A.agreeR < -200) rollRate = -rollRate;
      if (A.agreeP < -200) pitchRate = -pitchRate;
      const k = 1.0 / (1.0 + dt);   // complementary filter, 1 s time constant
      A.roll  = (A.roll  + rollRate  * dt) * k + accRoll  * (1 - k);
      A.pitch = (A.pitch + pitchRate * dt) * k + accPitch * (1 - k);
    }
    A.prevR = accRoll; A.prevP = accPitch;
  }

  // ---------- Compass heading from absolute orientation ----------
  // Direction the back of the phone faces (or its top edge if lying flat).
  onOrientation(e) {
    if (e.alpha == null || e.absolute === false) return;
    this.compass = PhoneSource.headingFrom(e.alpha, e.beta, e.gamma);
  }
  static headingFrom(alpha, beta, gamma) {
    const d = Math.PI / 180, ca = Math.cos(alpha * d), sa = Math.sin(alpha * d);
    const cb = Math.cos(beta * d), sb = Math.sin(beta * d), cg = Math.cos(gamma * d), sg = Math.sin(gamma * d);
    // Device -> earth rotation (W3C: Z-X'-Y''), earth x = east, y = north
    let east = -(ca * sg + sa * sb * cg), north = ca * sb * cg - sa * sg;   // back of phone
    if (Math.hypot(east, north) < 0.5) { east = -sa * cb; north = ca * cb; } // lying flat: use top edge
    return (Math.atan2(east, north) / d + 360) % 360;
  }

  // ---------- GPS ----------
  onGps(p) {
    const c = p.coords;
    this.gpsError = null;
    this.gps = { lat: c.latitude, lon: c.longitude, acc: c.accuracy, speed: c.speed, track: c.heading, alt: c.altitude, t: p.timestamp };
    if (c.altitude != null && Number.isFinite(c.altitude)) {
      if (this.alt0 == null) this.alt0 = c.altitude;
      if (this.lastAlt != null && p.timestamp > this.lastAltT) {
        const rate = (c.altitude - this.lastAlt) / ((p.timestamp - this.lastAltT) / 60000) * 3.281; // ft/min
        this.vs += (rate - this.vs) * 0.3;                                                        // smooth noisy GPS
      }
      this.lastAlt = c.altitude; this.lastAltT = p.timestamp;
    }
  }

  frame() {
    const g = this.gps, moving = g && g.speed != null && g.speed > 1.5;
    const heading = moving && g.track != null && Number.isFinite(g.track) ? g.track : (this.compass ?? 0);
    return {
      t: Date.now(),
      pitch: this.att.pitch - this.zero.pitch,
      roll: this.att.roll - this.zero.roll,
      heading,
      airspeed: g && g.speed != null ? g.speed * 1.944 : 0,     // m/s -> kt (ground speed)
      altitude: g && g.alt != null && this.alt0 != null ? (g.alt - this.alt0) * 3.281 : 0,
      vs: this.vs,
      battery: this.battery ?? 100,
      voltage: null,
      sats: null,
      acc: g ? g.acc : null,
      rssi: null,
      lat: g ? g.lat : 0,
      lon: g ? g.lon : 0,
      phase: g ? (moving ? 'Moving' : 'Still') : 'Waiting for GPS',
      speedType: 'GS',
    };
  }
}

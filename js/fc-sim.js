// fc-sim.js — the Hangar-X flight controller running in the browser.
// sim/hangarx-fc.wasm is the REAL flight-controller code (quadcopter-new/src/fc,
// unchanged) and the REAL receiver firmware (rc-link-new/src/rx) compiled together with a simulated quadcopter and its sensors.
// sim/hangarx-tx.wasm is the REAL transmitter firmware (rc-link-new/src/tx), its own
// module (TxSim below), sending real packets through the same simulated air
// (sim/world.h in the Hangar-x repo; `make -C sim wasm` rebuilds it). This file
// only loads it and passes numbers in and out. One instance = one power-up.
class FcSim {
  static URL = 'sim/hangarx-fc.wasm';
  static PLANE_URL = 'sim/hangarx-plane.wasm';   // the plane flight controller (plane-new/src/fc)
  static modules = {};

  // Indexes in the state array (sim/wasm/fc_wasm.cpp, hx_state).
  static S = {
    t: 0, roll: 1, pitch: 2, yaw: 3, north: 4, east: 5, height: 6, vN: 7, vE: 8, vUp: 9,
    esc1: 10, esc2: 11, esc3: 12, esc4: 13, armed: 14, landing: 15, phase: 16, event: 17,
    mode: 18, modeWanted: 19, altOn: 20, posActive: 21, fcRoll: 22, fcPitch: 23, fcHeading: 24,
    baroH: 25, baroVs: 26, volts: 27, fcVolts: 28, battLow: 29, battCrit: 30, lat: 31, lon: 32,
    hasHome: 33, homeM: 34, sats: 35, lostAlarm: 36, crashed: 37, impact: 38, onGround: 39,
    buzzer: 40, ledRed: 41, ledGreen: 42, hoverThr: 43, imuFailed: 44, linkLost: 45, rxOk: 46,
    soc: 47, amps: 48, mah: 49, thrNow: 50, rcThr: 51, homeLat: 52, homeLon: 53, lat0: 54, lon0: 55,
    tlmFlags: 56, tlmFrames: 57, windN: 58, windE: 59, gyroMoved: 60, baroFitted: 61, magFitted: 62, gpsFitted: 63,
    rxQuality: 64, rxFailsafe: 65, rxLedRed: 66, rxLedGreen: 67, rxBuzzer: 68, txAckPct: 69, rxChannel: 70, radioLoss: 71,
    aircraft: 72, tas: 73, aoa: 74, planeHomeM: 75, fuel: 76, escR: 77, brake: 78,   // (escR: the right motor of a twin; esc3 is its left one)
  };
  static KEYS = Object.keys(FcSim.S);
  static DEC = new TextDecoder();
  static FAULT = { IMU: 1, BARO: 2, COMPASS: 3, GPS: 4, MOTOR1: 10, MOTOR2: 11, BATTERY: 20, RADIO_LOSS: 30 };
  static LINK = { OK: 0, LOST: 1, NO_PPM: 2 };

  static async load(url = FcSim.URL) {
    if (!FcSim.modules[url]) {
      const res = await fetch(url, { cache: 'no-cache' });   // always check for a newer build (offline: the saved copy)
      if (!res.ok) throw new Error(`could not load the simulator (${res.status})`);
      FcSim.modules[url] = await WebAssembly.compile(await res.arrayBuffer());
    }
    return FcSim.modules[url];
  }

  static mathEnv() {
    const M = Math;
    return { sin: M.sin, cos: M.cos, tan: M.tan, asin: M.asin, acos: M.acos, atan: M.atan, atan2: M.atan2,
             exp: M.exp, log: M.log, pow: M.pow, fmod: (a, b) => a % b };
  }

  // opts: { baro, gps, compass, battery (sensing), mpu6050, lat, lon, heading, soc, seed,
  //         realTx (the real transmitter firmware), txCalibrated, txOled,
  //         planeFc (Cessna/DA-40/Q400: the plane flight controller between receiver and servos) }
  static async create(opts = {}) {
    let sim = null;
    const tx = opts.realTx ? await TxSim.create(() => sim.x, opts) : null;
    const env = FcSim.mathEnv();
    env.hxTxRun = now => (tx ? tx.run(now) : 1e18);   // the simulator hands over to the transmitter
    const url = (opts.aircraft || 0) > 0 && opts.planeFc !== false ? FcSim.PLANE_URL : FcSim.URL;
    const inst = await WebAssembly.instantiate(await FcSim.load(url), { env });
    sim = new FcSim(inst.exports);
    sim.tx = tx;
    sim.begin(opts);
    return sim;
  }

  constructor(x) { this.x = x; x.__wasm_call_ctors(); }

  begin(o) {
    const bits = (o.baro !== false ? 1 : 0) | (o.gps !== false ? 2 : 0) | (o.compass !== false ? 4 : 0)
               | (o.battery !== false ? 8 : 0) | (o.mpu6050 ? 16 : 0) | (((o.aircraft || 0) & 3) << 5) | (o.realTx ? 128 : 0);
    // The flight controller's setup(): finds the sensors, calibrates the gyro (~5 s of simulated time).
    this.x.hx_begin(bits, o.lat ?? 9, o.lon ?? 38.75, o.heading ?? 0, o.soc ?? 1, o.seed ?? ((Math.random() * 1e9) | 0));
  }

  run(ms) { this.x.hx_run(ms); }
  sticks(c) { this.x.hx_sticks(c.roll, c.pitch, c.thr, c.yaw, c.arm, c.mode, c.aux); }
  link(s) { this.x.hx_link(s); }
  // The receiver's binding: power it up again with the bind wire (A5 to GND), and what it's bound to
  rxRebind() { this.x.hx_rx_rebind?.(); }
  rxBindInfo() { const v = this.x.hx_rx_bind_info ? this.x.hx_rx_bind_info() : 0; return { bindMode: !!(v & 1), boundId: (v >>> 8) & 0xFFFF }; }
  wind(n, e, gust) { this.x.hx_wind(n, e, gust); }
  ground(up) { if (this.x.hx_ground) this.x.hx_ground(up); }   // 3D world: terrain/roof height under the aircraft (m above the field)
  crash() { if (this.x.hx_crash) this.x.hx_crash(); }
  place(p) { if (!this.x.hx_place) return false; this.x.hx_place(p.north, p.east, p.up, p.vN, p.vE, p.vUp, p.yaw, p.pitch); return true; }   // put it in the air (after arming)
  air(on, elevM = 0) { if (this.x.hx_air) this.x.hx_air(on ? 1 : 0, elevM); }   // real air: density at the field's elevation, wind gradient, ground effect, vertical gusts
  lift(up) { this.x.hx_lift?.(up); }                      // rising or sinking air at the aircraft (air-lift.js)
  brake(v) { this.x.hx_brake?.(v); }                     // wheel brakes 0..1 (the full-size aircraft has them, the RC model doesn't)
  fault(id, v) { this.x.hx_fault(id, v); }
  key(text) { for (const ch of text) this.x.hx_key(ch.charCodeAt(0)); }

  cstr(p) {
    const b = new Uint8Array(this.x.memory.buffer);
    let e = p; while (b[e]) e++;
    return FcSim.DEC.decode(b.subarray(p, e));
  }
  console() { return this.cstr(this.x.hx_console()); }
  clearConsole() { this.x.hx_console_clear(); }
  landResult() { return this.cstr(this.x.hx_land_result()); }

  state(out = {}) {
    const a = new Float64Array(this.x.memory.buffer, this.x.hx_state(), 79);
    const keys = FcSim.KEYS, idx = FcSim.S;
    for (let i = 0; i < keys.length; i++) out[keys[i]] = a[idx[keys[i]]];
    return out;
  }
}

// The REAL transmitter firmware (rc-link-new/src/tx/main.cpp, unchanged) in its own
// WebAssembly module. It waits in loops like on the ESP32 (for its radio, the BOOT
// button, its 10 ms rhythm), so it can't simply be "called": Binaryen's Asyncify lets
// it stop in the middle of a wait (hx_tx_yield) and carry on later. The flight
// simulator calls run(now) whenever the transmitter's time has come; it runs until it
// needs time to pass and says when to wake it. Its radio calls go to the shared air in
// the flight simulator's module (hx_air_*), packets copied through a scratch buffer.
class TxSim {
  static URL = 'sim/hangarx-tx.wasm';
  static module = null;
  // Indexes in tx_state (sim/tx_sim.cpp, txStateFill).
  static S = { armed: 0, blocked: 1, calibrated: 2, calStep: 3, led: 4, red: 5, green: 6, buzzer: 7, link: 8, rxLink: 9,
               ever: 10, linkState: 11, stickFault: 12, battMv: 13, battState: 14, channel: 15, pa: 16,
               roll: 17, pitch: 18, thr: 19, yaw: 20, arm: 21, mode: 22, aux: 23,
               model: 24, linkId: 25, binding: 26, rxReset: 27, fixAge: 28, noBreakCheck: 29, lock: 30, fingers: 31 };
  static KEYS = Object.keys(TxSim.S);

  static async load() {
    if (!TxSim.module) {
      const res = await fetch(TxSim.URL, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`could not load the transmitter (${res.status})`);
      TxSim.module = await WebAssembly.compile(await res.arrayBuffer());
    }
    return TxSim.module;
  }

  static async create(fcExports, opts = {}) {
    const t = new TxSim(opts);
    const fc = fcExports;                                   // (a function: the flight module is made after this one)
    const tmem = () => new Uint8Array(t.x.memory.buffer), fmem = () => new Uint8Array(fc().memory.buffer);
    const toAir = (ptr, len) => { const n = Math.max(0, Math.min(32, len | 0)), a = fc().hx_air_buf(); fmem().set(tmem().subarray(ptr, ptr + n), a); };
    const env = FcSim.mathEnv();
    Object.assign(env, {
      hx_tx_yield: () => t.yieldNow(),
      hxNrfPresent: d => fc().hx_air_present(d),
      hxNrfConfig: (d, ch, l, ce, rate, pa) => fc().hx_air_config(d, ch, l, ce, rate, pa),
      hxNrfRxCount: d => fc().hx_air_rx_count(d),
      hxNrfRxSize: d => fc().hx_air_rx_size(d),
      hxNrfRxPop: (d, ptr, len) => { const n = Math.max(0, Math.min(32, len | 0)); fc().hx_air_rx_pop(d, n); const a = fc().hx_air_buf(); tmem().set(fmem().subarray(a, a + n), ptr); },
      hxNrfRxFlush: d => fc().hx_air_rx_flush(d),
      hxNrfAckCount: d => fc().hx_air_ack_count(d),
      hxNrfAckPush: (d, ptr, len) => { toAir(ptr, len); fc().hx_air_ack_push(d, len); },
      hxNrfAckFlush: d => fc().hx_air_ack_flush(d),
      hxNrfSend: (d, ptr, len) => { toAir(ptr, len); fc().hx_air_send(d, len); },
      hxNrfStatus: d => fc().hx_air_status(d),
      hxNrfClearStatus: (d, f) => fc().hx_air_clear(d, f),
      hxNrfRpd: d => fc().hx_air_rpd(d),
      hxSerialOut: () => {},
    });
    const inst = await WebAssembly.instantiate(await TxSim.load(), { env });
    t.x = inst.exports;
    t.x.__wasm_call_ctors();
    t.buf = t.x.tx_async_buf(); t.size = t.x.tx_async_size();
    return t;
  }

  constructor(opts) {
    this.cal = opts.txCalibrated !== false; this.oled = opts.txOled !== false; this.lock = !!opts.txLock; this.tags = opts.txTags !== false;
    this.started = false; this.suspended = false; this.rewinding = false;
    this.boot = false; this.packV = 5.6; this.broken = 255;
  }

  // Asyncify's bookkeeping: [current, end] of the buffer its saved stack goes into.
  // Unwinding pushes the frames from here; rewinding pops them back (so not reset then).
  resetBuf() {
    const h = new Int32Array(this.x.memory.buffer, this.buf, 2);
    h[0] = this.buf + 8; h[1] = this.buf + this.size;
  }
  yieldNow() {
    if (this.rewinding) { this.x.asyncify_stop_rewind(); this.rewinding = false; return; }   // resumed: carry on
    this.resetBuf();
    this.x.asyncify_start_unwind(this.buf);                  // stop here: back to JavaScript
  }
  run(now) {
    const x = this.x;
    if (!this.started) { x.tx_finger_setup(this.lock ? 1 : 0, this.lock ? 1 : 0); x.tx_tag_setup(this.tags ? 1 : 0, Math.random() * 4294967295); x.tx_power_up(now, this.cal ? 1 : 0, this.oled ? 1 : 0); this.started = true; }
    x.tx_set_world(now);
    if (this.suspended) { x.asyncify_start_rewind(this.buf); this.rewinding = true; }
    x.tx_run();                                             // returns when it unwinds at its next wait
    x.asyncify_stop_unwind();
    this.suspended = true;
    return x.tx_wake();
  }

  // What its pins see: the page's sticks/switches (µs), BOOT, the 4xAA pack, a broken stick wire.
  input(c) {
    this.x.tx_input(c.roll, c.pitch, c.thr, c.yaw, c.arm, c.mode, c.aux, this.boot ? 1 : 0, this.packV, this.broken);
  }
  key(text) { for (const ch of text) this.x.tx_key(ch.charCodeAt(0)); }
  cstr(p) {
    const b = new Uint8Array(this.x.memory.buffer);
    let e = p; while (b[e]) e++;
    return FcSim.DEC.decode(b.subarray(p, e));
  }
  finger(n) { this.x.tx_finger(n); }                     // fingerprint sensor: 0 = nothing on it, 1 = the saved finger, 2+ = others
  tag(uid) { this.x.tx_tag(uid); }                       // tag reader: the tag on it (0 = none)
  phone(bytes) { new Uint8Array(this.x.memory.buffer, this.x.tx_phone_buf(), 20).set(bytes); this.x.tx_phone(1, bytes.length); }   // Bluetooth: settings from the app
  phoneGone() { this.x.tx_phone_gone(1); }
  phonePages() { const page = (n, len) => new DataView(this.x.memory.buffer.slice(this.x.tx_ble(n), this.x.tx_ble(n) + len)); return { n: this.x.tx_ble_set_pages(), p2: page(2, 19), p3: page(3, 12) }; }
  console() { return this.cstr(this.x.tx_console()); }
  clearConsole() { this.x.tx_console_clear(); }
  // The status screen: [{ big, x, y, text }] as the firmware drew it (baseline y, 128x64).
  // Text lines of the screen ("0|1 x y text"; 1 = the big font).
  oledPage() {
    return this.cstr(this.x.tx_oled()).split('\n').filter(Boolean).map(l => {
      const m = /^([01]) (-?\d+) (-?\d+) ?(.*)$/.exec(l);
      return m ? { big: m[1] === '1', x: +m[2], y: +m[3], text: m[4] } : null;
    }).filter(Boolean);
  }
  // Frames / filled boxes of the screen ("2|3 x y w h": the sticks page's bars).
  oledRects() {
    return this.cstr(this.x.tx_oled()).split('\n').map(l => /^([23]) (-?\d+) (-?\d+) (\d+) (\d+)$/.exec(l)).filter(Boolean)
      .map(m => ({ fill: m[1] === '3', x: +m[2], y: +m[3], w: +m[4], h: +m[5] }));
  }
  oledCount() { return this.x.tx_oled_pages(); }
  blePages() { return { n: this.x.tx_ble_pages(), p0: new Uint8Array(this.x.memory.buffer, this.x.tx_ble(0), 20).slice(), p1: new Uint8Array(this.x.memory.buffer, this.x.tx_ble(1), 17).slice() }; }
  state(out = {}) {
    const a = new Float64Array(this.x.memory.buffer, this.x.tx_state(), 32);
    for (const k of TxSim.KEYS) out[k] = a[TxSim.S[k]];
    return out;
  }
}

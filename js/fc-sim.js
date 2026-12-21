// fc-sim.js — the Hangar-X flight controller running in the browser.
// sim/hangarx-fc.wasm is the REAL flight-controller code (quadcopter-new/src/fc,
// unchanged) and the REAL receiver firmware (rc-link-new/src/rx) compiled together with a simulated quadcopter and its sensors
// (sim/world.h in the Hangar-x repo; `make -C sim wasm` rebuilds it). This file
// only loads it and passes numbers in and out. One instance = one power-up.
class FcSim {
  static URL = 'sim/hangarx-fc.wasm';
  static module = null;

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
    aircraft: 72, tas: 73, aoa: 74,
  };
  static KEYS = Object.keys(FcSim.S);
  static DEC = new TextDecoder();
  static FAULT = { IMU: 1, BARO: 2, COMPASS: 3, GPS: 4, MOTOR1: 10, BATTERY: 20, RADIO_LOSS: 30 };
  static LINK = { OK: 0, LOST: 1, NO_PPM: 2 };

  static async load() {
    if (!FcSim.module) {
      const res = await fetch(FcSim.URL, { cache: 'no-cache' });   // always check for a newer build (offline: the saved copy)
      if (!res.ok) throw new Error(`could not load the simulator (${res.status})`);
      FcSim.module = await WebAssembly.compile(await res.arrayBuffer());
    }
    return FcSim.module;
  }

  // opts: { baro, gps, compass, battery (sensing), mpu6050, lat, lon, heading, soc, seed }
  static async create(opts = {}) {
    const M = Math;
    const env = { sin: M.sin, cos: M.cos, tan: M.tan, asin: M.asin, acos: M.acos, atan: M.atan, atan2: M.atan2,
                  exp: M.exp, log: M.log, pow: M.pow, fmod: (a, b) => a % b };
    const inst = await WebAssembly.instantiate(await FcSim.load(), { env });
    const sim = new FcSim(inst.exports);
    sim.begin(opts);
    return sim;
  }

  constructor(x) { this.x = x; x.__wasm_call_ctors(); }

  begin(o) {
    const bits = (o.baro !== false ? 1 : 0) | (o.gps !== false ? 2 : 0) | (o.compass !== false ? 4 : 0)
               | (o.battery !== false ? 8 : 0) | (o.mpu6050 ? 16 : 0) | (((o.aircraft || 0) & 3) << 5);
    // The flight controller's setup(): finds the sensors, calibrates the gyro (~5 s of simulated time).
    this.x.hx_begin(bits, o.lat ?? 9, o.lon ?? 38.75, o.heading ?? 0, o.soc ?? 1, o.seed ?? ((Math.random() * 1e9) | 0));
  }

  run(ms) { this.x.hx_run(ms); }
  sticks(c) { this.x.hx_sticks(c.roll, c.pitch, c.thr, c.yaw, c.arm, c.mode, c.aux); }
  link(s) { this.x.hx_link(s); }
  wind(n, e, gust) { this.x.hx_wind(n, e, gust); }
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
    const a = new Float64Array(this.x.memory.buffer, this.x.hx_state(), 75);
    const keys = FcSim.KEYS, idx = FcSim.S;
    for (let i = 0; i < keys.length; i++) out[keys[i]] = a[idx[keys[i]]];
    return out;
  }
}

// big-sim.js — real-size aircraft for the Sim: every aircraft of the library (aircraft-library-data.js), from its real
// weight, wing, power and speeds. It has the same interface as FcSim, so the page flies it like the RC models, but there
// is NO Hangar-X flight controller, transmitter or receiver in here: those fly the models you build.
// What the library doesn't give (some wing areas, lift with flaps, drag, roll rate) is estimated from the type; the
// figures are for this simulator only, never for real flying.
const G = 9.81, RHO0 = 1.225, D2R = Math.PI / 180, KMH = 1 / 3.6;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sgn = Math.sign;
const FAST = { concorde: 1, sr71: 1, f16: 1 }, ASPECT = { a380: 7.5, a320neo: 10.3, b789: 9.6, sf50: 7.7, sr22: 10, kingair: 10.8, si2: 19 };

export function specOf(a) {
  const heli = a.group === 'heli', E = a.eng, jet = /turbo(fan|jet)/.test(E.type), n = E.n, glider = n === 0, S = heli ? 0 : a.area || a.span * a.span / (ASPECT[a.id] || 9);
  const empty = a.empty ?? a.mtow * 0.75, m = empty + (a.mtow - empty) * (jet || E.type === 'turboprop' ? 0.4 : 0.75), W = m * G;
  const s = { id: a.id, name: a.name, heli, jet, glider, n, S, m, len: a.len, span: a.span, retract: a.shape.gear === 'retract', fast: !!FAST[a.id], fighter: ['f16', 'spitfire', 'p51'].includes(a.id) };
  const vCr = (a.cruise || (a.vmax || 200) * 0.85) * KMH, vMax = (a.vmax || (a.cruise || 160) * 1.06) * KMH;
  // its voice (sim-audio.js): blade passes a second at full speed
  s.engine = heli ? { type: 'heli', hz: 215 / (a.span / 2) / 6.283 * (a.shape.blades || 3) } : jet ? { type: 'jet' } : glider ? { type: 'glider' } : E.type === 'turboprop' ? { type: 'prop', hz: 17 * (a.shape.blades || 4) } : { type: 'piston', hz: (E.power > 500 ? 23 : a.id === 'flyer' ? 6 : 43) * (a.shape.blades || 2) };
  if (heli) {
    const R = a.span / 2, A = Math.PI * R * R * (a.id === 'ch47' ? 1.7 : 1), P = E.power * 1000 * n;
    s.vh = Math.sqrt(W / (2 * RHO0 * A)); s.tw = clamp(Math.cbrt((P * 0.85 * 0.68) ** 2 * 2 * RHO0 * A) / W, 1.18, 1.75);
    Object.assign(s, { R, vMax, tilt: 28, tau: clamp(0.16 + R * 0.022, 0.2, 0.55), yawRate: clamp(75 - R * 3, 25, 60), gear: 'skids', cruise: vCr, vApp: 18, vRef: 1, blades: a.shape.blades || 3 });
    return s;
  }
  const AR = a.span ** 2 / S * (['an2', 'flyer'].includes(a.id) ? 1.35 : 1), sweep = (a.shape.sweep || 0) * D2R, delta = AR < 2.4;
  s.AR = AR; s.k = 1 / (Math.PI * AR * (delta ? 0.85 : 0.8)); s.a = 2 * Math.PI * AR / (AR + 2 + (delta ? 0.4 : 0)) * Math.cos(sweep * 0.7);
  s.stallA = (delta ? 24 : a.id === 'f16' ? 25 : 15.5) * D2R; s.cl0 = delta ? 0.02 : a.id === 'f16' ? 0.08 : 0.28;
  const clean = s.cl0 + s.a * s.stallA * 0.93, given = a.stall ? 2 * a.mtow * G / (RHO0 * S * (a.stall * KMH) ** 2) : 0;
  s.clMax = clamp(given || (jet && !s.fast ? 2.45 : E.type === 'turboprop' ? 2.4 : clean + 0.35), clean + 0.02, 2.7); s.clean = clean; s.flap = s.clMax - clean;
  s.vs = Math.sqrt(2 * W / (RHO0 * S * s.clMax)); s.vsClean = Math.sqrt(2 * W / (RHO0 * S * clean));
  if (jet) { s.T0 = (E.power ?? a.mtow * G * 0.25 / n / 1000) * 1000; s.cd0 = s.fast ? 0.015 : 0.02; s.mCrit = s.fast ? 9 : clamp(vCr / 297, 0.5, 0.92); s.spool = 1.7; }
  else if (!glider) {
    s.P = E.power * 1000; const R = a.id === 'flyer' ? 1.85 : 0.3 * E.power ** 0.24, vi = Math.cbrt(s.P / (2 * RHO0 * Math.PI * R * R)), turbo = E.type === 'turboprop';
    s.T0 = 0.72 * s.P / vi; const v = turbo ? vCr : vMax, r = turbo ? 0.62 : 1.1, cl = 2 * W / (r * S * v * v);
    s.cd0 = clamp(2 * 0.8 * s.P * n * (turbo ? 0.72 : 1) / (r * S * v ** 3) - s.k * cl * cl, 0.017, 0.09); s.spool = 0.55; s.mCrit = 0.72;
  } else { s.T0 = 0; s.cd0 = 0.0105; s.spool = 1; s.mCrit = 0.6; }
  s.roll = a.id === 'f16' ? 220 : clamp(900 / a.span, 11, 150) * (s.fast ? 0.7 : 1); s.tau = clamp(0.1 + a.span * 0.009, 0.12, 0.75);
  s.bank = s.fighter ? 72 : jet || a.span > 25 ? 32 : 48; s.climb = s.fighter ? 40 : jet ? 18 : 20;
  Object.assign(s, { vMax, cruise: vCr, vApp: s.vs * 1.3, vRef: s.vs * 1.2, vr: s.vs * 1.1, alpha: s.stallA / D2R });
  if (s.fast) { const v = Math.sqrt(2 * W / (RHO0 * S * (s.cl0 + s.flap + s.a * 0.21))); Object.assign(s, { vr: v, vApp: v * 1.04, vRef: v }); }   // (deltas: the nose can't go higher than this near the ground)
  return s;
}

export class BigSim {
  constructor(rec, o = {}) {
    this.big = true; this.tx = null; this.rec = rec; const s = this.s = specOf(rec); this.o = o; this.x = {};
    Object.assign(this, { t: 0, n: 0, e: 0, u: 0, v: [0, 0, 0], w: [0, 0, 0], yaw0: o.heading || 0, g: 0, gN: 0, contact: true, impact: 0, crashed: 0, armed: false, spool: Array(Math.max(1, s.n)).fill(0), dead: [], fuel: 86,
      c: { roll: 0, pitch: 0, thr: 0, yaw: 0, mode: 0, aux: 0 }, sw: false, linkBad: 0, wind0: [0, 0, 0], real: true, elev: 0, up: 0, brk: 0, gust: [0, 0, 0], flap: 1, gearPos: 1, alt: 0, altRef: null, hdgRef: null, pos: null, trimA: 0.05, phase: 0, event: 0, home: null, autoThr: null, lever: 0, tas: 0, aoa: 0, beta: 0, nz: 1, acc: [0, 0, 0], hold: 0, log: '', lock: false, seed: o.seed || 1, om: 0, spin: 0, wetR: 0, shear: 0, burstOn: null });
    this.setAtt(0, 0, this.yaw0);
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647 * 2 - 1; }
  setAtt(roll, pitch, yaw) { const [a, b, c] = [roll, pitch, yaw].map(v => v * D2R / 2), cr = Math.cos(a), sr = Math.sin(a), cp = Math.cos(b), sp = Math.sin(b), cy = Math.cos(c), sy = Math.sin(c); this.q = [cr * cp * cy + sr * sp * sy, sr * cp * cy - cr * sp * sy, cr * sp * cy + sr * cp * sy, cr * cp * sy - sr * sp * cy]; this.euler(); }
  euler() { const [w, x, y, z] = this.q; this.roll = Math.atan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y)); this.pitch = Math.asin(clamp(2 * (w * y - z * x), -1, 1)); this.yaw = Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z)); }
  rot([a, b, c], inv) { let [w, x, y, z] = this.q; if (inv) { x = -x; y = -y; z = -z; } const tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx]; }

  // ---- what the page calls (as FcSim)
  sticks(c) { const f = v => (Math.abs(v - 1500) < 12 ? 0 : clamp((v - 1500) / 500, -1, 1)); Object.assign(this.c, { roll: f(c.roll), pitch: f(c.pitch), yaw: f(c.yaw), thr: clamp((c.thr - 1000) / 1000, 0, 1), mode: c.mode < 1300 ? 0 : c.mode < 1700 ? 1 : 2, aux: c.aux < 1300 ? 0 : c.aux < 1700 ? 1 : 2 }); this.arm(c.arm > 1500); }
  arm(on) {
    if (on === this.sw) return; this.sw = on; this.event = 0;
    if (on) { if (this.crashed) return; if (this.c.thr > 0.08 && this.contact && !this.lock) { this.event = 20; return; } this.armed = true; this.lock = false; if (!this.home) this.home = [this.n, this.e]; }
    else if (this.contact) { this.armed = false; this.phase = 0; } else this.event = 0;   // (in the air the engines keep running: nobody switches them off up there)
  }
  link(s) { this.linkBad = s; } rxRebind() {} rxBindInfo() { return { bindMode: false, boundId: 0 }; }
  wind(n, e, g) { this.wind0 = [n, e, g]; } ground(h) { if (Number.isFinite(h)) { if (this.contact && Math.abs(h - this.g) < 3 && Math.hypot(...this.v) < 0.3) this.u += h - this.g; this.g = h; } }
  crash() { this.crashed = 1; this.armed = false; this.v = [0, 0, 0]; this.w = [0, 0, 0]; }
  place(p) { this.n = p.north; this.e = p.east; this.u = p.up; this.v = [p.vN, p.vE, -p.vUp]; this.w = [0, 0, 0]; this.contact = false; this.setAtt(0, p.pitch, p.yaw); this.altRef = this.hdgRef = null; return true; }
  air(on, elev = 0) { this.real = !!on; this.elev = elev; } lift(v) { this.up = v || 0; } brake(v) { this.brk = v; } wet(v) { this.wetR = v || 0; }
  // a microburst: air falling out of a storm and spreading along the ground. First a headwind, then a strong tailwind.
  burst(on, ahead = 1100) { const vh = Math.hypot(this.v[0], this.v[1]), b = vh > 5 ? Math.atan2(this.v[1], this.v[0]) : this.yaw; this.burstOn = on ? { n: this.n + Math.cos(b) * ahead, e: this.e + Math.sin(b) * ahead, t: this.t, R: 750, V: 12 } : null; if (!on) this.shear = 0; }
  fault(id, v) { if (id === 20) this.fuel = v * 100; if (id === 10 || id === 11) { const side = id === 10 ? 0 : 1; for (let i = 0; i < this.s.n; i++) if (this.s.n === 1 ? id === 10 : (i % 2) === side) this.dead[i] = v < 0.5; } }
  key() {} console() { return this.log; } clearConsole() { this.log = ''; } landResult() { return ''; }
  rho() { return this.real || this.u > 500 ? RHO0 * (1 - 2.25577e-5 * Math.max(0, (this.real ? this.elev : 0) + this.u)) ** 4.2559 : RHO0; }
  // ready on a normal approach: `d` metres out, 3 degrees, trimmed. Returns the throttle (0..1).
  final(d, headwind = 0, slope = 3) {
    const s = this.s, r = this.rho(), V = s.vApp * Math.sqrt(RHO0 / r), h = this.yaw0 * D2R, gs = V - headwind, y = slope * D2R; this.armed = this.sw = true; this.home ||= [0, 0];
    const cl = 2 * s.m * G / (r * s.S * V * V); this.flap = 1; const al = (cl - s.cl0 - s.flap) / s.a; this.trimA = al;
    this.place({ north: -d * Math.cos(h), east: -d * Math.sin(h), up: this.g + d * Math.tan(y), vN: gs * Math.cos(y) * Math.cos(h), vE: gs * Math.cos(y) * Math.sin(h), vUp: -gs * Math.sin(y), yaw: this.yaw0, pitch: al / D2R - slope });
    const D = r / 2 * V * V * s.S * (s.cd0 + 0.045 + s.k * cl * cl), need = clamp((D - s.m * G * Math.sin(y)) / Math.max(1, this.thrust(1, V) * s.n), 0, 1), lever = s.n ? clamp(Math.sqrt(Math.max(0, need - 0.03) / 0.97), 0, 1) : 0;
    this.appr = -y; this.spool.fill(this.lever = lever); this.gearPos = 1; this.tas = V; return lever;
  }
  thrust(x, V) { const s = this.s, sg = this.rho() / RHO0; if (!s.n) return 0; const f = 0.03 + 0.97 * x * x; if (s.jet) { const M = V / 335; return s.T0 * f * sg ** 0.75 * (s.fast ? 1 : Math.max(0.3, 1 - 0.55 * M + 0.18 * M * M)); } return Math.min(s.T0 * f * sg ** 0.7, 0.8 * s.P * f * Math.min(1, sg ** 0.8 * (s.spool > 0.5 ? 1.02 : 1)) / Math.max(1, V)); }

  run(ms = 1) { const N = Math.max(1, Math.round(ms / 5)); for (let i = 0; i < N; i++) this.step(0.005); }
  // the world ends somewhere: too far from home and it turns around by itself
  leash(m) { this.far = m; }
  step(dt) {
    this.t += dt; if (this.crashed) return; const s = this.s; if (this.far) { const d = Math.hypot(this.n, this.e); if (d > this.far) this.turnBack = true; else if (d < this.far - 3500) { if (this.turnBack) this.event = 0; this.turnBack = false; } }
    const c0 = this.turnBack && !this.contact ? { ...this.c, aux: 1 } : this.linkBad ? { roll: 0, pitch: 0, yaw: 0, thr: s.glider ? 0 : this.lever, mode: 1, aux: 1 } : this.c;
    // a glider has no engine: the lever in the left hand opens the airbrakes, plates that rise out of the wings
    const c = s.glider ? { ...c0, thr: 0 } : c0; if (s.glider) this.plates = clamp((this.plates || 0) + clamp((c0.aux > 0 ? 0 : clamp((c0.thr - 0.06) / 0.9, 0, 1)) - (this.plates || 0), -dt / 0.7, dt / 0.7), 0, 1);
    // air: wind weaker near the ground, gusts as slow noise, thermals from the page
    const agl = Math.max(0, this.u - this.g), wk = this.real ? clamp((Math.max(1, agl) / 10) ** 0.14, 0.6, 1.35) : 1, gs = this.wind0[2] || 0;
    const gr = this.real ? clamp(this.tas / clamp(60 + agl * 0.5, 60, 260), 0.15, 1.3) : 0.45;   // the size of the swirls grows with height; flying faster, you cross them quicker
    for (let i = 0; i < 3; i++) this.gust[i] += (-this.gust[i] * gr + this.rnd() * gs * 9 * Math.sqrt(gr / 0.45)) * dt * (s.heli || s.m < 3000 ? 1 : 0.7);
    this.wN = this.wind0[0] * wk + this.gust[0]; this.wE = this.wind0[1] * wk + this.gust[1]; let wU = this.up + this.gust[2] * 0.5 * Math.min(1, agl / 20);
    if (this.burstOn) {
      const B = this.burstOn, dn = this.n - B.n, de = this.e - B.e, d = Math.hypot(dn, de), x = d / B.R, k = clamp((this.t - B.t) / 4, 0, 1) * clamp((150 - this.t + B.t) / 20, 0, 1) * clamp(1.6 - agl / 700, 0.15, 1), o = d > 1 ? B.V * k * x * Math.exp(0.5 * (1 - x * x)) / d : 0, dw = B.V * 0.55 * k * Math.exp(-x * x) * Math.min(1, agl / 150);
      this.wN += dn * o; this.wE += de * o; wU -= dw; if (this.t - B.t > 150 || d > 6000) this.burst(false);
      // how much performance the air takes away, as real windshear computers work it out: growing tailwind + sinking air
      const vh = Math.max(1, Math.hypot(this.v[0], this.v[1])), tw = (this.wN * this.v[0] + this.wE * this.v[1]) / vh, F = (this.tw0 == null ? 0 : (tw - this.tw0) / dt / G) + dw / Math.max(20, this.tas); this.tw0 = tw; this.shear += (clamp(F, -1, 1) - this.shear) * Math.min(1, dt / 0.8);
    } else this.tw0 = null;
    const va = this.rot([this.v[0] - this.wN, this.v[1] - this.wE, this.v[2] + wU], true), V = Math.hypot(...va), r = this.rho(), q = r / 2 * V * V; this.tas = V;
    // engines
    const auto = this.autoThr != null ? this.autoThr : c.thr; this.lever = auto;
    for (let i = 0; i < this.spool.length; i++) { const on = this.armed && s.n && !this.dead[i] && this.fuel > 0, w = on ? (s.heli ? 1 : 0.02 + 0.98 * auto) : 0, tau = s.heli ? 2.6 : on ? s.spool * (s.jet && this.spool[i] < 0.35 ? 1.4 : 1) : 2.5; this.spool[i] += (w - this.spool[i]) * Math.min(1, dt / tau); }
    if (this.armed && s.n) this.fuel = Math.max(0, this.fuel - dt * (0.0035 + 0.011 * auto));
    s.heli ? this.heli(dt, c, va, V, r, agl) : this.plane(dt, c, va, V, r, q, agl);
    const k = 0.5 * dt, [w, x, y, z] = this.q, [p, qq, rr] = this.w; this.q = [w - k * (x * p + y * qq + z * rr), x + k * (w * p + y * rr - z * qq), y + k * (w * qq - x * rr + z * p), z + k * (w * rr + x * qq - y * p)]; const l = Math.hypot(...this.q); this.q = this.q.map(v => v / l); this.euler();
    if (agl > 30) this.wasUp = true; else if (this.contact && this.tas < 3) this.wasUp = false;
    this.n += this.v[0] * dt; this.e += this.v[1] * dt; this.u -= this.v[2] * dt;
  }
  // height hold / speed hold / way home, shared by the automatic modes
  goHome() { const [hn, he] = this.home || [0, 0], dn = hn - this.n, de = he - this.e; return { d: Math.hypot(dn, de), brg: Math.atan2(de, dn) }; }
  wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

  plane(dt, c, va, V, r, q, agl) {
    const s = this.s, W = s.m * G, al = V > 1 ? Math.atan2(va[2], Math.max(0.1, va[0])) : 0, be = V > 1 ? Math.asin(clamp(va[1] / V, -1, 1)) : 0; this.aoa = al / D2R; this.beta = be;
    const sig = Math.sqrt(RHO0 / r), vs = s.vs * sig, vsc = s.vsClean * sig, air = !this.contact;
    // flaps and wheels work by themselves, as a good co-pilot would do it
    // engine off and still high: clean wing, wheels in, best glide speed (a glider: always, until it lands)
    const high = (this.lever < 0.08 || (s.n && this.dead.filter(Boolean).length >= s.n)) && !this.appr && agl > (s.glider ? 60 : 250), vg = Math.min(Math.sqrt(2 * W / (r * s.S * Math.sqrt(s.cd0 / s.k))), s.vMax * 0.8);
    const fw = high ? 0 : clamp((vsc * (this.lever > 0.6 ? 1.32 : 1.6) - V) / (vsc * 0.3), 0, 1); this.flap += clamp(fw - this.flap, -dt / 9, dt / 7); if (s.retract) { const down = !air || agl < 18 || V < vsc * 1.6 && this.v[2] > -0.5 && agl < 700 && !high && (this.lever < 0.55 || this.v[2] > 1.5); this.gearPos = clamp(this.gearPos + (down ? dt : -dt) / 6, 0, 1); }
    // lift and drag
    const cl0 = s.cl0 + s.flap * this.flap, clOf = a => { const m = s.stallA, L = cl0 + s.a * a; if (Math.abs(a) < m * 0.86) return L; const top = cl0 + s.a * sgn(a) * m * 0.93, x = (Math.abs(a) - m * 0.86) / m; return x < 0.14 ? L - (L - top) * (x / 0.14) ** 2 : top * Math.max(0.3, 1 - (x - 0.14) * 2.2); };
    let CL = clOf(al), ge = clamp(agl / s.span, 0.03, 1.2), phi = (16 * ge) ** 2 / (1 + (16 * ge) ** 2); const M = V / 335, stall = clamp((Math.abs(al) - s.stallA * 0.93) / 0.08, 0, 1);
    const cu = air && this.real ? 1 + 0.07 * Math.exp(-agl / Math.min(4, s.span * 0.18)) * (s.vs > 14 ? 1 : 0) : 1; CL *= cu;   // the cushion of air close to the ground
    const ab = this.plates || 0; CL -= 0.16 * ab;
    if (!air && c.thr < 0.06 && V > 8 && al < 0.06) CL *= 0.35;   // lift dumpers after landing
    const CD = s.cd0 + 0.03 * this.flap + (s.retract ? 0.018 * this.gearPos : 0) + s.k * CL * CL * phi + stall * 0.25 + Math.abs(be) * 0.25 + (M > s.mCrit ? 14 * (M - s.mCrit) ** 2 : 0) + (s.fast && M > 0.95 ? 0.012 : 0) + (this.auto && this.airbrake ? 0.03 : 0) + 0.06 * ab;
    const T = this.spool.map((x, i) => (this.dead[i] ? 0 : this.armed || x > 0.05 ? this.thrust(x, V) * (this.armed ? 1 : x) : 0)), Tt = T.reduce((a, b) => a + b, 0), asym = s.n > 1 ? T.reduce((a, b, i) => a + (i % 2 ? -b : b), 0) / Math.max(1, s.T0 * s.n) : 0;
    const L = q * s.S * CL, D = q * s.S * CD; this.nz = air ? L / (s.m * G) : 1; const vx = V > 0.5 ? V : 1, F = [Tt + L * Math.sin(al) - D * va[0] / vx, -q * s.S * 0.75 * be - D * va[1] / vx, -L * Math.cos(al) - D * va[2] / vx];
    // ---- the pilot's wishes -> turn rates
    const gam = V > 3 ? Math.atan2(-this.v[2], Math.hypot(this.v[0], this.v[1])) : 0, cph = Math.cos(this.roll), auth = clamp(q / (0.5 * r * (vs * 1.05) ** 2), 0, 1.6); let p, qd, rd; const lvl = c.mode > 0 || c.aux > 0;
    let phw = sgn(c.roll) * Math.abs(c.roll) ** 0.7 * s.bank * D2R, gw = sgn(c.pitch) * Math.abs(c.pitch) ** 0.85 * s.climb * D2R; this.autoThr = null; this.auto = false; this.phase = 11 + c.mode;
    if (this.appr) { if (!air || c.thr > 0.85 || c.aux > 0 || c.mode === 2) this.appr = 0; else gw += this.appr; }   // started on final: with the stick let go it follows the glide path
    if (air && c.aux > 0) {                                                 // Return home, then circle; or Circle here
      this.auto = true; const h = this.goHome(); let far = c.aux === 1 && h.d > Math.max(1200, V * 14); this.phase = far ? 14 : 15; if (this.altRef == null) this.altRef = Math.max(this.u, this.g + 300); const tr = Math.atan2(this.v[1], this.v[0]);
      phw = far ? clamp(this.wrap(h.brg - tr) * 1.1, s.fighter ? -1.1 : s.fast ? -0.7 : -0.45, s.fighter ? 1.1 : s.fast ? 0.7 : 0.45) : (s.fighter ? 0.8 : s.span > 40 && !s.jet || s.id === 'flyer' ? 0.18 : 0.42); gw = clamp((this.altRef - this.u) * 0.6 / Math.max(20, V), -0.12, 0.14);
      const vt = Math.max(vsc * 1.55, vs * 1.8, Math.min(s.cruise * 0.9, h.d / 60)), er = vt - V; this.airbrake = er < -12; this.hold = clamp(this.hold + er * dt * 0.004, 0, 1); this.autoThr = clamp(this.hold + er * 0.035, 0, 1); if (!s.n) gw = -0.05;
    } else if (air && c.mode === 2) {                                       // Cruise: height and heading stay where you leave them
      if (c.pitch) this.altRef = null; else { this.altRef ??= this.u + clamp(-this.v[2] * 1.5, -60, 60); gw = clamp((this.altRef - this.u) * 0.5 / Math.max(20, V), -0.1, 0.12); }
      if (c.roll) this.hdgRef = null; else if (Math.abs(this.roll) < 0.06 || this.hdgRef != null) { this.hdgRef ??= this.yaw; phw = clamp(this.wrap(this.hdgRef - this.yaw) * 1.3, -0.4, 0.4); }
      this.hold = this.lever;
    } else { this.altRef = this.hdgRef = null; this.hold = this.lever; }
    const wa = clamp(1 / (s.tau * 2.6), 0.7, 3), nN = V > 5 ? L / W : 0;
    if (!air) {
      const rot = V > s.vr * sig * 0.93 && c.pitch > 0.02 ? clamp(c.pitch * 34, 0, s.fast ? 13 : 11) * D2R : 0; qd = clamp((rot - this.pitch) * 1.6, -0.09, 0.075) * (rot ? 1 : 1); p = -this.roll * 5;
      const st = c.yaw * clamp(1.1 - V / (vs * 1.1), 0.1, 1), lim = 2.6 / Math.max(3, V); rd = clamp(V / (s.len * 0.38) * Math.tan(st * 1.05), -lim, lim) - asym * 0.05 + be * -0.0;
      this.trimA = 0.06; this.hold = 0.6;
    } else {
      // the nose never asks for more than the wing can give; close to the stall speed it goes down by itself
      const low = agl < s.span * 0.5 + 6 && c.thr < 0.5; if (lvl && !low) gw = Math.min(gw, gw - Math.max(0, vs * 1.17 - V) / vs * 1.3); if (lvl && !low && (gw > -0.01 || (high && !c.pitch))) gw = Math.max(high ? (s.fast || s.fighter ? -0.24 : -0.16) : -0.05 - 0.13 * ab, gw - Math.max(0, (high ? Math.max(vg, vs * 1.25) : Math.min(vs * 1.38, s.vMax * 0.8)) - V) / vs * 1.4); gw = Math.max(gw, -0.6);
      // landing (power off, wheels out, slow, just above the ground): it settles onto the runway, softer with a gentle pull, and is never held up there until it stalls and drops
      const landing = lvl && agl < Math.max(15, s.span * 0.5 + 6) && c.pitch > -0.02 && c.thr < 0.3 && this.gearPos > 0.5 && V < vs * 2; if (landing) gw = Math.min(gw, -(0.45 + 0.28 * agl) * (c.pitch ? 1 : 1.5) / Math.max(10, V));
      let aw; if (lvl) {
        let flare = 0; if (this.gearPos > 0.5 && this.v[2] > 0.4 && agl < Math.max(6, this.v[2] * (s.fast ? 7 : 4.5)) && c.thr < 0.75) flare = clamp(1.15 - agl / Math.max(6, this.v[2] * (s.fast ? 7 : 4.5)), 0, 1) * 0.8;   // a little help in the last metres
        gw += (Math.max(gw, -0.012) - gw) * flare; const n = clamp(Math.cos(gam) / Math.max(0.35, cph) + V / G * (gw - gam) * (0.55 / s.tau ** 0.3), -0.3, s.fighter ? 6 : 2.4); aw = clamp((n * W / Math.max(1, q * s.S) / (landing ? cu : 1) - cl0 + 0.16 * ab) / s.a, -0.22, s.stallA * 0.86);
      } else { if (!c.pitch) this.trimA += clamp((W / Math.max(1, q * s.S) * Math.cos(gam) - cl0) / s.a - this.trimA, -0.2, 0.2) * dt * 0.5; this.trimA = clamp(this.trimA, -0.05, s.stallA * 0.75); aw = this.trimA + (c.pitch > 0 ? c.pitch * (s.stallA * 1.15 - this.trimA) : c.pitch * 0.16); }
      const nl = clamp(nN, -2, 7); qd = clamp((aw - al) * wa * Math.min(1, auth), -0.6, 0.6) + (V > 5 ? G / V * (nl - Math.cos(this.pitch) * cph) : 0); if (stall > 0.2) qd -= stall * 0.25;
      // a spin: one wing stalled deeper than the other. It starts from a stall with rudder (or a wing dropping fast) in Manual;
      // full opposite rudder and the stick forward stop it. Fly-by-wire aircraft don't let you get there.
      if (!lvl && !s.fast) {
        const dir = this.spin ? sgn(this.spin) : sgn(c.yaw || this.w[2]); let S = Math.abs(this.spin);
        if (!S) { if ((stall > 0.3 || c.pitch > 0.6 && al > s.stallA * 0.86) && (Math.abs(c.yaw) > 0.4 || Math.abs(this.w[2]) > 0.45)) S = 0.02; }
        else { const out = c.yaw * dir < -0.3 && c.pitch < 0.1 ? 0.9 : c.pitch < -0.3 ? 0.45 : Math.abs(c.yaw) < 0.2 && c.pitch < 0.1 ? 0.28 : c.yaw * dir > 0.2 || c.pitch > 0.3 ? -0.55 : 0; S = clamp(S - out * dt, 0, 1); if (S < 0.012 || stall < 0.05 && S < 0.35) S = 0; }
        this.spin = dir * S; if (S > 0.25) { const k = 34 / (s.span + 20) * S; qd = clamp((s.stallA * 1.75 - al) * 1.6, -0.7, 0.7) + 0.12 * S; this.spinP = dir * 2.4 * k; this.spinR = dir * 1.9 * k; } else this.spinP = this.spinR = 0;
      } else this.spin = this.spinP = this.spinR = 0;
      const pm = s.roll * D2R * Math.min(1.2, auth); p = lvl ? clamp(this.wrap(phw - this.roll) * clamp(1.6 / s.tau ** 0.5, 1.3, 3), -pm, pm) : c.roll * pm; p -= be * 0.5 * auth; p += (this.gust[1] * 0.012 + stall * Math.sin(this.t * 1.7) * 0.5) * (30 / (s.span + 20));
      rd = (V > 5 ? G / V * Math.sin(this.roll) * Math.cos(this.pitch) : 0) + be * 1.5 * Math.min(1, auth) + c.yaw * 0.22 * Math.min(1, auth) + asym * (lvl ? 0.03 : 0.3);
      if (this.spinP) { p = p * 0.2 + this.spinP; rd = rd * 0.2 + this.spinR; }
    }
    const K = i => Math.min(1, dt / (s.tau * [0.55, 0.45, 0.6][i])); this.w[0] += (p - this.w[0]) * K(0); this.w[1] += (qd - this.w[1]) * K(1); this.w[2] += (rd - this.w[2]) * K(2);
    this.surf = { ail: clamp(lvl ? (p - this.w[0]) * 1.5 + c.roll * 0.4 : c.roll, -1, 1), ele: clamp(c.pitch + (qd - this.w[1]) * 2, -1, 1), rud: clamp(c.yaw + asym * 0.7, -1, 1) };
    this.move(dt, F, V, c);
  }
  // forces -> speed, and the wheels on the ground
  move(dt, F, V, c) {
    const s = this.s, a = this.rot(F).map(f => f / s.m); a[2] += G; const h = this.u - this.g, dl = clamp(s.len * 0.004, 0.05, 0.18), was = this.contact; let N = 0;
    if (h < dl) { const vd = this.v[2], k = G / dl; if (!was && !this.crashed) { this.impact = vd; const deg = 1 / D2R, bad = vd > (s.heli ? 4.5 : 5.2) || Math.abs(this.roll * deg) > (s.heli ? 25 : 22) || this.pitch * deg < -11 || !s.heli && s.retract && this.gearPos < 0.5; if (bad) { this.crash(); this.impact = Math.max(3.1, vd); return; } } N = Math.max(0, k * (dl - h) + 2 * 0.75 * Math.sqrt(k) * vd); a[2] -= N; this.contact = true; }
    else this.contact = h < dl * 1.5 && was;
    if (N > 0) {
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), fw = this.v[0] * cy + this.v[1] * sy, sd = -this.v[0] * sy + this.v[1] * cy, idle = this.lever < 0.06, aqua = this.wetR > 0.5 && fw > (s.m > 5700 ? 62 : 26) ? 0.35 : 1, mu = s.heli ? 0.55 : 0.018 + this.brk * 0.34 * (1 - 0.42 * this.wetR) * aqua + (idle && fw > 22 && s.n ? 0.12 : 0), fa = Math.min(mu * N, Math.abs(fw) / dt), sa = Math.min((s.heli ? 0.6 : 0.75) * N, Math.abs(sd) / dt);
      let ax = a[0] * cy + a[1] * sy, ay = -a[0] * sy + a[1] * cy; if (Math.abs(fw) < 0.05 && Math.abs(ax) < mu * N) { ax = 0; this.v[0] -= fw * cy; this.v[1] -= fw * sy; } else ax -= sgn(fw) * fa; ay = clamp(ay - sd / dt * 1, -sa, sa) + (Math.abs(ay) < sa ? 0 : 0);
      a[0] = ax * cy - ay * sy; a[1] = ax * sy + ay * cy;
    }
    this.acc = a; this.v = this.v.map((v, i) => v + a[i] * dt); if (this.u < this.g - 0.4) this.u = this.g;
  }

  heli(dt, c, va, V, r, agl) {
    const s = this.s, air = !this.contact, W = s.m * G, vUp = -this.v[2], vh = Math.hypot(this.v[0], this.v[1]), T0 = this.linkBad ? 1 : c.aux, mode = c.mode; let roll = sgn(c.roll) * Math.abs(c.roll) ** 1.2 * s.tilt * D2R, pit = sgn(c.pitch) * Math.abs(c.pitch) ** 1.2 * s.tilt * D2R, yr = c.yaw * s.yawRate * D2R, vz = null; this.phase = 0; this.auto = false;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), go = (vn, ve, k = 0.09) => { const an = clamp((vn - this.v[0]) * k * 3, -3, 3), ae = clamp((ve - this.v[1]) * k * 3, -3, 3); pit = clamp(-(an * cy + ae * sy) / G, -0.3, 0.3); roll = clamp((-an * sy + ae * cy) / G, -0.3, 0.3); };
    const eng = this.armed && s.n && [...Array(s.n)].some((_, i) => !this.dead[i]) && this.fuel > 0; if (eng) this.om = Math.max(...this.spool); else if (!air) this.om = Math.max(0, this.om - dt * 0.12 * (0.3 + this.om)); const rpm = this.om;
    if (air && T0) {
      this.auto = true; const h = this.goHome(); this.stage ??= T0 === 1 ? 0 : 3; if (T0 === 2) this.stage = 3; this.altRef ??= Math.max(this.u, this.g + 60);
      if (this.stage < 3 && !(this.stage === 2)) { this.stage = this.u < this.altRef - 6 && h.d > 40 ? 0 : 1; const v = Math.min(s.cruise * 0.6, h.d * 0.12); go(Math.cos(h.brg) * v, Math.sin(h.brg) * v); if (h.d > 60) yr = clamp(this.wrap(h.brg - this.yaw) * 0.9, -0.6, 0.6); vz = clamp((this.altRef - this.u) * 0.5, -3, 5); if (h.d < 3 && vh < 1.2) this.stage = 2; }
      else { if (this.stage === 2) go(Math.cos(h.brg) * h.d * 0.3, Math.sin(h.brg) * h.d * 0.3); else if (!c.roll && !c.pitch) go(0, 0); vz = agl > 25 ? -4 : agl > 6 ? -1.8 : -0.7; }
      this.phase = [3, 4, 6, 8][this.stage];
    } else {
      this.stage = this.altRef = null; if (mode > 0 && air) { const m = c.thr * 2 - 1, d = Math.abs(m) < 0.3 ? 0 : (m - sgn(m) * 0.3) / 0.7; this.altOn = true; if (d) { vz = d * (d > 0 ? 7 : 5); this.pos0 = null; } else { this.pos0 ??= this.u + clamp(vUp, -4, 4); vz = clamp((this.pos0 - this.u) * 0.7, -3, 3); } this.phase = 8 + mode; } else { this.pos0 = null; this.altOn = false; }
      this.posOn = false; if (mode === 2 && air && !c.roll && !c.pitch) { this.posOn = vh < 1.5; if (!this.spot && vh < 0.6) this.spot = [this.n, this.e]; const [n0, e0] = this.spot || [this.n, this.e]; go(clamp((n0 - this.n) * 0.4, -3, 3), clamp((e0 - this.e) * 0.4, -3, 3)); } else this.spot = null;
    }
    // (at a high field the load is taken smaller, as real crews do: there is always a little lift to spare)
    // lift of the rotor, in weights: lever, inflow (climbing takes more, sinking less), forward speed helps, so does the ground
    const kT = 1.15 + 0, damp = -vUp / (s.vh * 2.2), etl = 0.16 * clamp(vh / 18, 0, 1), gef = 0.14 * Math.exp(-Math.max(0, agl) / (s.R * 0.6)), cc = Math.max(0.5, Math.cos(this.roll) * Math.cos(this.pitch)); let t;
    if (vz != null) t = (1 + clamp((vz - vUp) * 0.45, -0.5, 0.6)) / cc; else t = (c.thr < 0.5 ? c.thr * 2 : 1 + (c.thr - 0.5) * 2 * 0.42) + damp * 0.9 + (etl + gef) * Math.min(1, c.thr * 2.5);
    this.lever = vz != null ? clamp(t / 2, 0.2, 0.9) : c.thr; const vrs = air && vUp < -s.vh * 0.62 && vh < 9 ? clamp((-vUp / s.vh - 0.62) * 2, 0, 1) : 0; this.vrs = vrs; t *= 1 - 0.32 * vrs;
    const dead = this.dead.slice(0, s.n).filter(Boolean).length, lim = Math.max(1.13, s.tw * (r / RHO0) ** 0.7) * (1 + etl) * (s.n > 1 && dead ? 0.62 : 1); t = Math.min(t, lim); if (!eng && air) {
      // no engine: the air coming up through the rotor keeps it turning. Lever down = it speeds up; pulling the lever near
      // the ground spends that energy to stop the descent, once. In the holding modes the flight computer does both.
      const sink = -vUp, vd = 1.05 * s.vh * (1 - 0.35 * clamp(vh / 25, 0, 1)); let tc = 0.2 + c.thr * 1.7 + 0.6 * damp;
      if (mode > 0 || T0) { const low = agl < Math.max(12, sink * 1.5), ws = 0.6 + agl * 0.42; tc = low ? clamp((1 + (sink - ws) * 0.5) / Math.max(0.2, rpm * rpm), 0.3, 1.9) : clamp(1 + (rpm - 1) * 3 + (sink - vd) * 0.1, 0.25, 1.4); }
      t = clamp(tc, 0.1, 1.95) * rpm * rpm; this.om = clamp(rpm + dt * 0.2 * (rpm * (0.45 + 0.55 * t) * Math.max(-2, sink) / vd - 0.72 * rpm ** 3 - 0.28 * t), 0, 1.12); this.lever = clamp(tc / 2, 0, 1);
    } else t *= rpm * rpm;
    if (!air && vz != null) t *= 0.2;
    const F = [0, 0, -t * W], kD = Math.tan(13 * D2R) * W / s.vMax ** 2; for (let i = 0; i < 3; i++) F[i] -= va[i] * (kD * [1, 2.2, 2.6][i] * V + W * 0.0016);
    // attitude: the rotor follows the stick with a delay that grows with its size
    const has = clamp(rpm * 1.4 - 0.4, 0, 1) * (air ? 1 : 0), k = 1.9 / s.tau ** 0.4; if (vrs > 0.1) { roll += Math.sin(this.t * 5.1) * 0.07 * vrs; pit += Math.sin(this.t * 4.3) * 0.07 * vrs; } roll += this.gust[1] * 0.012; pit += this.gust[0] * 0.01;
    if (vh > 9 && !c.yaw) yr += G / Math.max(9, vh) * Math.tan(this.roll) - clamp(-Math.asin(clamp(va[1] / Math.max(1, V), -1, 1)), -0.5, 0.5) * 0.8;
    const want = air ? [clamp((roll - this.roll) * k, -1, 1), clamp((pit - this.pitch) * k, -1, 1), yr] : [-this.roll * 4, -this.pitch * 4, t > 0.75 ? yr * 0.4 : 0]; const f = Math.min(1, dt / (s.tau * 0.6)); for (let i = 0; i < 3; i++) this.w[i] += (want[i] - this.w[i]) * f * (i < 2 && air ? Math.max(0.3, has) : 1);
    this.surf = { ail: c.roll, ele: c.pitch, rud: c.yaw }; this.tz = t; this.move(dt, F, V, c);
    if (this.auto && this.contact) { this.armed = false; this.sw = true; this.event = 15; this.stage = null; this.phase = 0; this.landed = true; }
  }

  state(o = {}) {
    const s = this.s, D = 1 / D2R, yaw = ((this.yaw * D) % 360 + 360) % 360, us = v => 1500 + 500 * clamp(v, -1, 1), sf = this.surf || { ail: 0, ele: 0, rud: 0 }, eng = i => (this.dead[i] || !s.n ? 1000 : this.spool[i] < 0.015 ? 1000 : 1040 + 960 * (this.spool[i] || 0)), la = this.o.lat ?? 9, lo = this.o.lon ?? 38.75, kl = 111320 * Math.cos(la * D2R), h = this.home;
    return Object.assign(o, { t: this.t, roll: this.roll * D, pitch: this.pitch * D, yaw, north: this.n, east: this.e, height: this.u, vN: this.v[0], vE: this.v[1], vUp: -this.v[2],
      esc1: s.heli ? us(sf.ele) : us(sf.ail), esc2: s.heli ? us(sf.rud) : us(sf.ele), plates: this.plates || 0, esc3: s.heli ? 1000 + 1000 * this.lever : eng(0), esc4: s.heli ? us(sf.ail) : us(sf.rud), escR: eng(s.n > 1 ? 1 : 0), armed: this.armed ? 1 : 0, landing: s.heli && this.auto ? 1 : 0, phase: this.crashed ? 0 : this.phase, event: this.turnBack ? 30 : this.linkBad ? 1 : this.event,
      mode: this.c.mode, modeWanted: this.c.mode, altOn: s.heli && this.altOn ? 1 : 0, posActive: s.heli ? (this.posOn ? 1 : 0) : this.auto && !this.crashed ? 1 : 0, fcRoll: this.roll * D, fcPitch: this.pitch * D, fcHeading: yaw, baroH: this.u, baroVs: -this.v[2], volts: 12.6, fcVolts: 12.6, battLow: this.fuel < 12 ? 1 : 0, battCrit: 0,
      lat: la + this.n / 111320, lon: lo + this.e / kl, lat0: la, lon0: lo, hasHome: h ? 1 : 0, homeM: h ? Math.hypot(h[0] - this.n, h[1] - this.e) : -1, homeLat: h ? la + h[0] / 111320 : 0, homeLon: h ? lo + h[1] / kl : 0, sats: 14, lostAlarm: 0, crashed: this.crashed, impact: this.impact, onGround: this.contact ? 1 : 0, buzzer: 0,
      ledRed: this.crashed || this.linkBad ? 1 : 0, ledGreen: this.crashed ? 0 : 1, hoverThr: 1500, imuFailed: 0, linkLost: this.linkBad ? 1 : 0, rxOk: 1, soc: 1, amps: 0, mah: 0, thrNow: 1000 + 1000 * this.lever, rcThr: 1000 + 1000 * this.c.thr, tlmFlags: 0, tlmFrames: 0, windN: this.wN || 0, windE: this.wE || 0, gyroMoved: 0, baroFitted: 1, magFitted: 1, gpsFitted: 1,
      rxQuality: this.linkBad ? 0 : 100, rxFailsafe: this.linkBad ? 1 : 0, rxLedRed: this.linkBad ? 1 : 0, rxLedGreen: this.linkBad ? 0 : 1, rxBuzzer: 0, txAckPct: 100, rxChannel: 0, radioLoss: 0, aircraft: 9, tas: this.tas, ias: this.tas * Math.sqrt(this.rho() / RHO0), aoa: this.aoa, planeHomeM: 0, fuel: this.fuel, brake: this.brk, flap: this.flap, gear: this.gearPos, n1: (s.n ? Math.max(...this.spool) : 0) * 100, rotor: s.heli ? this.om : Math.max(...this.spool), spin: this.spin, shear: this.shear, engOut: s.heli && s.n && [...Array(s.n)].every((_, i) => this.dead[i]) ? 1 : 0, rev: s.jet && this.contact && this.armed && this.lever < 0.06 && this.tas > 24 && this.wasUp ? 1 : 0, vrs: this.vrs || 0, nz: this.nz, slip: this.beta * D });
  }
}

// aero-math.js — the formulas behind the experiments of the Aircraft Lab (physics-lab.js). No page code here:
// tools/test-calcs.mjs checks these numbers against the handbook and textbook values.
// The airplane is a Cessna 172S: weights, wing and speeds from its handbook; drag, propeller and stability figures are estimates.
(() => {
  const G = 9.80665, R = 287.05, GA = 1.4, D2R = Math.PI / 180, KT = 1.943844;
  const C172 = { m: 1157, S: 16.17, b: 11, c: 1.49, AR: 7.48, e: 0.7, cd0: 0.036, clmax: 1.54, P: 134000, Iyy: 1825, cla: 4.6, cmq: -12.4 };
  const air = h => { const T = 288.15 - 0.0065 * h, p = 101325 * Math.pow(T / 288.15, 5.25588); return { T, p, rho: p / (R * T), a: Math.sqrt(GA * R * T) }; };

  // ---- drag, power, climb, glide
  const drag = (V, h, m = C172.m) => { const { rho } = air(h), q = 0.5 * rho * V * V, CL = m * G / (q * C172.S), CD = C172.cd0 + CL * CL / (Math.PI * C172.e * C172.AR); return { CL, CD, D: q * C172.S * CD, need: q * C172.S * CD * V, form: q * C172.S * C172.cd0, lift: q * C172.S * (CD - C172.cd0) }; };
  const have = (V, h) => { const s = air(h).rho / 1.225, eta = V < 70 ? 0.8 * (1 - (1 - V / 70) ** 2) : 0.8; return C172.P * Math.max(0, 1.132 * s - 0.132) * eta; };   // Gagg-Farrar: a piston engine without turbocharger
  const vStall = (h, m = C172.m, n = 1) => Math.sqrt(2 * m * G * n / (air(h).rho * C172.S * C172.clmax));
  function speeds(h, m = C172.m) {
    const vs = vStall(h, m); let vy = vs, roc = -99, vx = vs, ang = -99, vg = vs, ld = 0, vmax = 0;
    for (let v = vs; v < 90; v += 0.1) { const d = drag(v, h, m), r = (have(v, h) - d.need) / (m * G); if (r > roc) { roc = r; vy = v; } if (r / v > ang) { ang = r / v; vx = v; } if (m * G / d.D > ld) { ld = m * G / d.D; vg = v; } if (r > 0) vmax = v; }
    return { vs, vy, roc, vx, ang, vg, ld, vmax };
  }
  function ceiling(m = C172.m) { let h = 0; while (h < 9000 && speeds(h, m).roc > 0.508) h += 50; return h; }   // 100 ft/min left

  // ---- pitch stability: balance point ahead of the neutral point by sm (part of the mean chord)
  function pitchRun(sm, kick = 6, T = 60, dt = 0.01) {
    const A = C172, W = A.m * G, V0 = 55, { rho } = air(1000), q0 = 0.5 * rho * V0 * V0 * A.S, cl0 = W / q0, d0 = q0 * (A.cd0 + cl0 * cl0 / (Math.PI * A.e * A.AR)); let V = V0, g = 0, th = 0, w = 0, alt = 0; th = kick * D2R; const out = [];
    for (let i = 0; i <= T / dt; i++) {
      const al = th - g, q = 0.5 * rho * V * V * A.S, cl = Math.max(-1.2, Math.min(A.clmax, cl0 + A.cla * al)), cm = -A.cla * sm * al + A.cmq * w * A.c / (2 * V);
      const L = q * cl, D = q * (A.cd0 + cl * cl / (Math.PI * A.e * A.AR));
      if (i % 10 === 0) out.push([i * dt, th / D2R, V, alt, al / D2R]);
      if (Math.abs(th) > 1.2 || V < 15) break;
      V += (d0 - D - W * Math.sin(g)) / A.m * dt; g += (L - W * Math.cos(g)) / (A.m * V) * dt; w += q * A.c * cm / A.Iyy * dt; th += w * dt; alt += V * Math.sin(g) * dt;
    }
    return out;
  }

  // ---- how hard it may be pulled (normal category: +3.8 / -1.52)
  const NP = 3.8, NN = -1.52, VNO = 129 / KT, VNE = 163 / KT;
  const nMax = (V, m) => 0.5 * 1.225 * V * V * C172.S * C172.clmax / (m * G);
  const gust = (V, m, U) => { const mu = 2 * m / (1.225 * C172.c * C172.cla * C172.S), kg = 0.88 * mu / (5.3 + mu); return kg * 1.225 * U * V * C172.cla * C172.S / (2 * m * G); };   // load added by a sharp gust of U m/s

  // ---- piston engine: ideal Otto cycle, heat per kg of air fixed
  function otto(r, heat = 1.6e6) {
    const cv = R / (GA - 1), T1 = 300, p1 = 95000, v1 = R * T1 / p1, v2 = v1 / r, T2 = T1 * Math.pow(r, GA - 1), p2 = p1 * Math.pow(r, GA), T3 = T2 + heat / cv, p3 = p2 * T3 / T2, T4 = T3 / Math.pow(r, GA - 1), p4 = p1 * T4 / T1;
    return { eta: 1 - Math.pow(r, 1 - GA), v1, v2, p1, p2, p3, p4, T1, T2, T3, T4, work: heat * (1 - Math.pow(r, 1 - GA)) };
  }
  // ---- gas turbine: Brayton cycle with real losses in compressor (88 %) and turbine (90 %)
  function brayton(pr, tit, h = 0) {
    const cp = 1005, { T } = air(h), k = (GA - 1) / GA, T2 = T + T * (Math.pow(pr, k) - 1) / 0.88, T4 = tit - 0.9 * tit * (1 - Math.pow(pr, -k)), wc = cp * (T2 - T), wt = cp * (tit - T4), q = cp * (tit - T2), w = wt - wc;
    return { T1: T, T2, T3: tit, T4, wc, wt, w, q, eta: q > 0 && w > 0 ? w / q : 0 };
  }
  // ---- propeller: blade elements with the air pulled in by the propeller itself (two blades, 1.93 m)
  function prop(V, rpm, pitchIn) {
    const N = 2, Rp = 0.965, om = rpm * 2 * Math.PI / 60, rho = 1.225, pitch = pitchIn * 0.0254, n = 18; let T = 0, Q = 0, stalled = 0;
    for (let i = 0; i < n; i++) {
      const r = Rp * (0.2 + 0.8 * (i + 0.5) / n), dr = Rp * 0.8 / n, c = 0.155 * (1 - 0.45 * (r / Rp) ** 2), beta = Math.atan(pitch / (2 * Math.PI * r)) + 2.5 * D2R; let vi = 2, dT = 0, dQ = 0, al = 0;
      for (let k = 0; k < 60; k++) {
        const U = V + vi, ph = Math.atan2(U, om * r), W2 = U * U + (om * r) ** 2; al = beta - ph; const st = Math.abs(al) > 0.24, cl = st ? Math.sign(al) * 1.05 : 5.5 * al, cd = 0.012 + 0.012 * cl * cl + (st ? 0.9 * (Math.abs(al) - 0.24) + 0.05 : 0);
        const f = Math.max(0.05, 2 / Math.PI * Math.acos(Math.min(1, Math.exp(-N / 2 * (Rp - r) / (r * Math.max(0.02, Math.abs(Math.sin(ph))))))));
        dT = 0.5 * rho * W2 * N * c * dr * (cl * Math.cos(ph) - cd * Math.sin(ph)); dQ = 0.5 * rho * W2 * N * c * dr * r * (cl * Math.sin(ph) + cd * Math.cos(ph));
        const x = dT / (4 * Math.PI * rho * r * dr * f), want = x > -V * V / 4 ? (-V + Math.sqrt(V * V + 4 * x)) / 2 : 0; vi += 0.25 * (want - vi);
      }
      if (al > 0.24) stalled++; T += dT; Q += dQ;
    }
    const P = Q * om; return { T, P, eta: P > 0 && T > 0 ? T * V / P : 0, stalled: stalled / n, tip: Math.hypot(om * Rp, V) / 340.3 };
  }
  // ---- rocket: every stage gives the same speed; 8 % of each stage is tank and engine
  function rocket(stages, payload, isp, m0 = 500) { const l = Math.pow(payload / m0, 1 / stages), k = l + 0.08 * (1 - l); return { dv: stages * isp * G * Math.log(1 / k), prop: m0 * (1 - l) * 0.92 * (stages === 1 ? 1 : (1 - Math.pow(l, stages)) / (1 - l)) }; }
  // ---- orbit after a push forward or backward from a round orbit
  const MU = 3.986004e14, RE = 6371000;
  function orbit(h, push) { const r = RE + h, v0 = Math.sqrt(MU / r), v = v0 + push, E = v * v / 2 - MU / r; if (E >= 0) return { v0, v, esc: true, e: r * v * v / MU - 1, r }; const a = -MU / (2 * E), other = 2 * a - r; return { v0, v, a, r, other, e: Math.abs(r - other) / (r + other), hi: Math.max(r, other) - RE, lo: Math.min(r, other) - RE, period: 2 * Math.PI * Math.sqrt(a ** 3 / MU), push2: Math.sqrt(MU / other) - Math.sqrt(MU * (2 / other - 1 / a)) }; }

  // ---- the quad's roll control, calculated as in the flight controller (250 times a second, gains in the same units):
  // wanted turn rate = 5 x angle error (as YMFC-AL: 15 / 3), then P, I and D on the rate; motors follow with a delay
  function pid(P, I, D, wind = 0, T = 3) {
    const dt = 0.004, K = 20, tau = 0.03; let a = 0, w = 0, mot = 0, i = 0, last = 0, wf = 0; const out = [], line = Array(7).fill(0);   // 28 ms pass before the motors feel an order; set so that P = 2 is the edge, as in the pid-sim test
    for (let k = 0; k <= T / dt; k++) {
      const t = k * dt, want = t < 0.2 ? 0 : 20; wf = wf * 0.7 + w * 0.3;
      const err = wf - (want - a) * 5; i = Math.max(-400, Math.min(400, i + I * err)); const u = Math.max(-400, Math.min(400, P * err + i + D * (err - last))); last = err;
      line.push(-u); mot += (line.shift() - mot) * dt / tau; w += (K * mot + (t > 1.6 ? wind : 0) - 0.6 * w) * dt; a += w * dt; out.push([t, a, want, u]);
      if (Math.abs(a) > 180) break;
    }
    const late = out.filter(o => o[0] > 0.2 && o[0] < 1.6).map(o => o[1]), peak = Math.max(...late), rise = out.find(o => o[1] >= 18)?.[0], swing = (() => { const l = out.filter(o => o[0] > 1.1 && o[0] < 1.6).map(o => o[1]); return Math.max(...l) - Math.min(...l); })();
    return { out, over: Math.max(0, peak - 20) / 20, rise: rise == null ? null : rise - 0.2, swing, end: out.at(-1)[1] };
  }
  window.AeroMath = { G, KT, C172, air, drag, have, vStall, speeds, ceiling, pitchRun, NP, NN, VNO, VNE, nMax, gust, otto, brayton, prop, rocket, orbit, RE, MU, pid };
})();

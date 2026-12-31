// flight-warnings.js — what a real cockpit says: height calls, sink rate, bank angle, windshear, stall, low rotor.
// Pure rules (tested in tools/test-calcs.mjs): feed(v, t) gives the words to say now, or null. The figures are typical
// ones, simplified; the real systems (GPWS / TAWS) use curves that depend on speed and flap setting.
const FlightWarnings = (() => {
  const CALLS = [500, 100, 50, 40, 30, 20, 10];                                   // feet, on the way down
  function create(kind) {                                                          // { big, airbus, heli, jet }
    let h0 = null, done = new Set(), retard = 0; const last = {};
    const every = (k, t, s) => { if (t - (last[k] ?? -1e9) < s) return false; last[k] = t; return true; };
    // v: agl (ft), vs (ft/min), roll (deg), shear (F-factor), aoa, stall (deg), rotor (0..1), engOut, lever (0..1), ground, crashed
    return { feed(v, t) {
      if (v.crashed) return null; if (v.ground) { h0 = 0; done.clear(); retard = 0; return null; }
      const was = h0; h0 = v.agl; if (v.agl > 700) { done.clear(); retard = 0; }
      if (v.shear > 0.105 && v.agl < 1500 && every('shear', t, 6)) return ['Windshear, windshear, windshear', true];
      if (kind.heli) return v.rotor < 0.9 && v.agl > 5 && every('rotor', t, 4) ? ['Low rotor', true] : null;
      if (kind.big && v.aoa > v.stall && v.agl > 50 && every('stall', t, 3)) return ['Stall, stall', true];
      if (kind.big && v.agl < 2450 && v.agl > 30) { const lim = 1000 + v.agl * 1.35; if (-v.vs > lim * 1.35 && every('pull', t, 3)) return ['Pull up', true]; if (-v.vs > lim && every('sink', t, 3)) return ['Sink rate', true]; }
      if (kind.big && Math.abs(v.roll) > (v.agl < 150 ? 12 + v.agl * 0.15 : 38) && every('bank', t, 4)) return ['Bank angle', false];
      if (!kind.big || was == null || v.vs > -80) return null;
      for (const c of [...CALLS].reverse()) if (was > c && v.agl <= c && !done.has(c)) { for (const x of CALLS) if (x >= c) done.add(x); if (c === 20 && kind.airbus && v.lever > 0.05) { retard = 1; return ['Retard', true]; } return [c === 500 ? 'Five hundred' : c === 100 ? 'One hundred' : String({ 50: 'Fifty', 40: 'Forty', 30: 'Thirty', 20: 'Twenty', 10: 'Ten' }[c]), true]; }
      return null;
    } };
  }
  return { create };
})();
if (typeof globalThis !== 'undefined') globalThis.FlightWarnings = FlightWarnings;

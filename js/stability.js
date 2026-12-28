// Stability analysis: how steadily pitch and bank were held, and how fast the
// aircraft recovered after a deviation.
//
// Method (a Hangar-X scoring idea, NOT an official training standard):
//   trend  = attitude smoothed over ~2 s  -> the maneuver being flown
//   wobble = attitude - trend             -> unsteadiness on top of it
//   Pitch/bank hold = RMS of the wobble while airborne
//   Only "holding" moments count: airborne, and the trend itself not changing
//   fast (rolling into a turn or pitching up for a climb is maneuvering, not
//   unsteadiness).
//   A deviation starts when wobble passes a limit, and is recovered when it is
//   back inside a tighter band. Recovery time = start -> back inside the band.
const Stability = (() => {
  const LIMITS = {
    roll:  { out: 5, back: 1.5, maneuverRate: 4 },   // degrees, and deg/s of trend change
    pitch: { out: 3, back: 1.0, maneuverRate: 1.5 },
  };
  const WINDOW_S = 2;               // smoothing window for the trend
  const MIN_HOLD_S = 10;            // less steady flight than this: no score (it would be a fake 100)

  function movingAverage(values, half) {
    const out = new Array(values.length);
    let sum = 0, n = 0, lo = 0, hi = -1;
    for (let i = 0; i < values.length; i++) {
      const a = Math.max(0, i - half), b = Math.min(values.length - 1, i + half);
      while (hi < b) { hi++; sum += values[hi]; n++; }
      while (lo < a) { sum -= values[lo]; lo++; n--; }
      out[i] = sum / n;
    }
    return out;
  }

  // strictness: 'lenient' widens limits, 'strict' tightens them
  const STRICT = { lenient: 1.5, normal: 1, strict: 0.7 };
  // quad: a multicopter (hovers: "airborne" = off the ground, no airspeed needed)
  function analyze(rows, { strictness = 'normal', quad = false } = {}) {
    const k = STRICT[strictness] || 1;
    if (rows.length < 20) return null;
    const rawDt = (rows[rows.length - 1].t - rows[0].t) / 1000 / (rows.length - 1);
    const dtS = Number.isFinite(rawDt) && rawDt > 0 ? rawDt : 0.1;
    const half = Math.max(1, Math.round(WINDOW_S / dtS / 2));
    const airborne = rows.map(r => quad ? r.altitude > 5 : (r.altitude > 10 && r.airspeed > 15));   // ft, kt

    const result = { axes: {}, deviations: [], airborneS: airborne.filter(Boolean).length * dtS };
    for (const axis of ['pitch', 'roll']) {
      const v = rows.map(r => Number.isFinite(r[axis]) ? r[axis] : 0);
      const trend = movingAverage(v, half);
      const wobble = v.map((x, i) => x - trend[i]);
      const L0 = LIMITS[axis];
      const L = { out: L0.out * k, back: L0.back * k, maneuverRate: L0.maneuverRate };
      // Holding = airborne and the trend not changing fast
      const holding = trend.map((x, i) => {
        if (!airborne[i]) return false;
        const a = Math.max(0, i - half), b = Math.min(trend.length - 1, i + half);
        const rate = Math.abs(trend[b] - trend[a]) / ((b - a) * dtS || 1);
        return rate < L.maneuverRate;
      });
      let sq = 0, n = 0;
      wobble.forEach((w, i) => { if (holding[i]) { sq += w * w; n++; } });
      result.axes[axis] = { trend, wobble, holding, rms: n ? Math.sqrt(sq / n) : 0, holdS: n * dtS };

      // Deviation events (only while holding)
      let open = null;
      for (let i = 0; i < rows.length; i++) {
        const w = Math.abs(wobble[i]);
        if (!holding[i]) { open = null; continue; }
        if (!open && w > L.out) open = { axis, i0: i, peak: w, t0: rows[i].t };
        else if (open) {
          open.peak = Math.max(open.peak, w);
          if (w < L.back) {
            open.i1 = i; open.t1 = rows[i].t; open.recovery = (open.t1 - open.t0) / 1000;
            result.deviations.push(open); open = null;
          }
        }
      }
    }
    result.deviations.sort((a, b) => a.t0 - b.t0);
    const rec = result.deviations.map(d => d.recovery);
    result.avgRecovery = rec.length ? rec.reduce((a, b) => a + b, 0) / rec.length : 0;
    result.perMinute = result.airborneS ? result.deviations.length / (result.airborneS / 60) : 0;

    // Score 0..100: steadiness of each axis, minus a penalty for slow recoveries
    const clamp = x => Math.max(0, Math.min(100, x));
    const pitchScore = clamp(100 - 30 / k * result.axes.pitch.rms);
    const bankScore  = clamp(100 - 20 / k * result.axes.roll.rms);
    const recoveryPenalty = Math.min(20, Math.max(0, result.avgRecovery - 1) * 8);
    result.pitchScore = pitchScore;
    result.bankScore = bankScore;
    result.score = Math.round(clamp((pitchScore + bankScore) / 2 - recoveryPenalty));
    result.grade = result.score >= 85 ? 'Smooth' : result.score >= 70 ? 'Steady' : result.score >= 50 ? 'Rough' : 'Unstable';
    // Nothing (or almost nothing) to judge: a bench recording, or a flight that never
    // held steady. Without this the empty RMS of 0 gave a perfect "100 Smooth".
    result.holdS = Math.min(result.axes.pitch.holdS, result.axes.roll.holdS);
    if (result.holdS < MIN_HOLD_S) { result.score = null; result.grade = 'Not enough steady flight to score'; }
    return result;
  }

  return { analyze, LIMITS };
})();

// sim-audio.js — the Sim's sound, made live with Web Audio (no recordings):
// every motor's propeller buzz (blade-pass frequency) and electric whine (the
// motor's commutation, 7 pole pairs) follow that motor's real output from the
// flight controller; air rushing past the props; wind over the airframe; the
// weather; touchdowns, tyre chirps and the stall horn. Distance, direction and
// the Doppler shift come from where the camera is; inside the cockpit the
// outside sounds are muffled.
const C_SOUND = 343;

function noiseBuffer(ctx, seconds = 2) {
  const b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate), d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = w * 0.6 + last * 4; }   // white + a little brown
  return b;
}

export function createSimAudio(ctx) {
  const out = ctx.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 4; out.connect(ctx.destination);
  const master = ctx.createGain(); master.gain.value = 1.6; master.connect(out);
  // the aircraft: muffle (cockpit) -> pan (left/right on screen) -> distance gain
  const acGain = ctx.createGain(); acGain.gain.value = 0;
  const muffle = ctx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 18000; muffle.Q.value = 0.5;
  const pan = ctx.createStereoPanner();
  acGain.connect(muffle).connect(pan).connect(master);
  const noise = noiseBuffer(ctx);
  const loopNoise = () => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.loopStart = Math.random(); s.start(0, Math.random() * 1.5); return s; };

  // motor voices (4 for the quad, 1 for a plane)
  function voice() {
    const bp = ctx.createOscillator(); bp.type = 'sawtooth';          // propeller blade pass
    const wh = ctx.createOscillator(); wh.type = 'triangle';          // motor whine
    const sh = ctx.createBiquadFilter(); sh.type = 'lowpass'; sh.frequency.value = 1600; sh.Q.value = 0.7;
    const gBp = ctx.createGain(), gWh = ctx.createGain(); gBp.gain.value = 0; gWh.gain.value = 0;
    bp.connect(sh).connect(gBp).connect(acGain); wh.connect(gWh).connect(acGain);
    bp.frequency.value = 40; wh.frequency.value = 200; bp.start(); wh.start();
    return { bp, wh, gBp, gWh, sh };
  }
  const voices = [voice(), voice(), voice(), voice()];
  // air through the props
  const wash = loopNoise(), washF = ctx.createBiquadFilter(), washG = ctx.createGain();
  washF.type = 'bandpass'; washF.Q.value = 0.8; washG.gain.value = 0; wash.connect(washF).connect(washG).connect(acGain);
  // tyre / gear rumble while rolling on the runway or ground
  const roll = loopNoise(), rollF = ctx.createBiquadFilter(), rollG = ctx.createGain();
  rollF.type = 'lowpass'; rollF.frequency.value = 140; rollG.gain.value = 0; roll.connect(rollF).connect(rollG).connect(acGain);
  // airflow over the airframe (heard from the cockpit / chase camera)
  const flow = loopNoise(), flowF = ctx.createBiquadFilter(), flowG = ctx.createGain();
  flowF.type = 'lowpass'; flowF.frequency.value = 500; flowG.gain.value = 0; flow.connect(flowF).connect(flowG).connect(master);
  // pre-stall aerodynamic buffet rumble inside the cockpit
  const buf = loopNoise(), bufF = ctx.createBiquadFilter(), bufG = ctx.createGain();
  bufF.type = 'lowpass'; bufF.frequency.value = 78; bufF.Q.value = 1.4; bufG.gain.value = 0; buf.connect(bufF).connect(bufG).connect(master);
  // ambient wind and rain (all around, not from the aircraft)
  const amb = loopNoise(), ambF = ctx.createBiquadFilter(), ambG = ctx.createGain();
  ambF.type = 'lowpass'; ambF.frequency.value = 300; ambG.gain.value = 0; amb.connect(ambF).connect(ambG).connect(master);
  const rain = loopNoise(), rainF = ctx.createBiquadFilter(), rainG = ctx.createGain();
  rainF.type = 'highpass'; rainF.frequency.value = 1800; rainG.gain.value = 0; rain.connect(rainF).connect(rainG).connect(master);
  // stall horn (a reed, ~1.6 kHz with a little warble), cockpit only
  const horn = ctx.createOscillator(), hornG = ctx.createGain(), hornW = ctx.createOscillator(), hornWG = ctx.createGain();
  horn.type = 'square'; horn.frequency.value = 1600; hornG.gain.value = 0; hornW.frequency.value = 18; hornWG.gain.value = 40;
  hornW.connect(hornWG).connect(horn.frequency); const hornF = ctx.createBiquadFilter(); hornF.type = 'bandpass'; hornF.frequency.value = 1600; hornF.Q.value = 3;
  horn.connect(hornF).connect(hornG).connect(master); horn.start(); hornW.start();

  function burst({ freq = 80, dur = 0.25, gain = 0.5, type = 'thump', dest = acGain }) {
    const t = ctx.currentTime, g = ctx.createGain(); g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (type === 'thump') {
      const o = ctx.createOscillator(); o.frequency.setValueAtTime(freq * 1.6, t); o.frequency.exponentialRampToValueAtTime(freq, t + dur * 0.6);
      o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05);
    } else {
      const s = ctx.createBufferSource(); s.buffer = noise; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 4;
      s.connect(f).connect(g).connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.05);
    }
  }

  // full-size engines: a jet's roar and fan whine, a helicopter's blade slap (noise chopped by the blades)
  const jet = loopNoise(), jetF = ctx.createBiquadFilter(), jetG = ctx.createGain(); jetF.type = 'lowpass'; jetF.frequency.value = 300; jetG.gain.value = 0; jet.connect(jetF).connect(jetG).connect(acGain);
  const slap = loopNoise(), slapF = ctx.createBiquadFilter(), slapA = ctx.createGain(), slapG = ctx.createGain(), slapO = ctx.createOscillator(), slapD = ctx.createGain(); slapF.type = 'lowpass'; slapF.frequency.value = 420; slapA.gain.value = 0.5; slapG.gain.value = 0; slapO.type = 'sawtooth'; slapO.frequency.value = 12; slapD.gain.value = -0.5; slapO.connect(slapD).connect(slapA.gain); slapO.start(); slap.connect(slapF).connect(slapA).connect(slapG).connect(acGain);
  // e = { type: jet | prop | piston | heli | glider, blades, hz (blade passes a second at full speed) }: sets the same voices to a real engine's notes
  function realEngine(e, outs, dop) {
    const n = Math.max(1, Math.min(2, outs.length)), avg = outs.length ? outs.reduce((a, b) => a + b, 0) / outs.length : 0, on = avg > 0.005 ? 1 : 0;
    voices.forEach((v, i) => {
      const f = i < n ? outs[i] || 0 : 0, k = f > 0.005 ? 1 : 0, det = 1 + (i - 0.5) * 0.008; let bp = 40, wh = 200, gb = 0, gw = 0, sh = 900;
      if (e.type === 'jet') { wh = 420 + 2900 * f; gw = 0.02 + 0.016 * f; const buzz = Math.max(0, (f - 0.78) / 0.22); bp = 60 + 90 * f; gb = 0.02 * f + 0.03 * buzz; sh = 300 + 900 * buzz; }   // (near full power the fan tips are faster than sound: the "buzz saw")
      else if (e.type === 'prop') { bp = e.hz * (0.7 + 0.3 * Math.min(1, f * 3)); gb = 0.09 + 0.12 * f; sh = 520 + 500 * f; wh = 2600 + 900 * f; gw = 0.006; }
      else if (e.type === 'piston') { const r = 0.24 + 0.76 * Math.pow(f, 0.7); bp = e.hz * r; gb = 0.1 + 0.15 * f; sh = 420 + 900 * f; wh = e.hz * r * 0.5; gw = 0.09 + 0.08 * f; }
      else if (e.type === 'heli') { wh = 1500 + 700 * f; gw = 0.011; bp = e.hz * 5 * Math.max(0.1, f); gb = 0.03; sh = 500; }
      T(v.bp.frequency, Math.max(8, bp * det * dop), 0.08); T(v.wh.frequency, Math.max(20, wh * det * dop), 0.08); T(v.sh.frequency, sh, 0.1); T(v.gBp.gain, k * gb / Math.sqrt(n), 0.1); T(v.gWh.gain, k * gw / Math.sqrt(n), 0.1);
    });
    const J = e.type === 'jet'; T(jetF.frequency, 220 + 900 * avg * avg, 0.15); T(jetG.gain, on * (J ? 0.2 + 0.95 * avg ** 1.6 : 0), 0.15);
    T(slapO.frequency, Math.max(2, (e.hz || 12) * avg * dop), 0.1); T(slapG.gain, e.type === 'heli' ? on * 0.75 * avg * avg : 0, 0.15); T(washF.frequency, 400 + avg * 700, 0.1); T(washG.gain, e.type === 'heli' || J || e.type === 'glider' ? 0 : 0.14 * avg, 0.1);
  }
  // reheat and thrust reversers (a deep, rough roar), a glider's vario, wheels and flaps running, a slow rotor's horn
  const deep = loopNoise(), deepF = ctx.createBiquadFilter(), deepA = ctx.createGain(), deepG = ctx.createGain(), deepO = ctx.createOscillator(), deepD = ctx.createGain(); deepF.type = 'lowpass'; deepF.frequency.value = 170; deepA.gain.value = 0.75; deepG.gain.value = 0; deepO.frequency.value = 23; deepD.gain.value = 0.25; deepO.connect(deepD).connect(deepA.gain); deepO.start(); deep.connect(deepF).connect(deepA).connect(deepG).connect(acGain);
  const tone = type => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; g.gain.value = 0; o.connect(g).connect(master); o.start(); return { o, g }; }, vario = tone('triangle'), motor = tone('sawtooth'), low = tone('square'); let gear0 = null, flap0 = null, motorTill = 0, beep = 0;
  const T2 = () => { for (const x of [vario, motor, low]) T(x.g.gain, 0, 0.03); T(deepG.gain, 0, 0.1); };
  function extras(s) {
    const e = s.engine, now = ctx.currentTime, f = s.outs?.length ? Math.max(...s.outs) : 0; if (!e) return T2();
    T(deepG.gain, Math.max(s.reheat || 0, (s.rev ? 0.9 : 0)) * 0.75, 0.25); T(deepF.frequency, s.rev ? 420 : 170, 0.2);
    // climbing: beeps that get higher and quicker; sinking: a low steady tone. Only in the cockpit of a glider
    if (e.type === 'glider' && s.cockpit && !s.onGround) { const v = Math.max(-5, Math.min(6, s.vs || 0)); beep = (now * (1.6 + Math.max(0, v) * 0.9)) % 1; T(vario.o.frequency, v > 0.2 ? 560 * 2 ** (v / 5) : 330 * 2 ** (v / 9), 0.03); T(vario.g.gain, v > 0.2 ? (beep < 0.5 ? 0.045 : 0) : v < -1.5 ? 0.018 : 0, 0.012); } else T(vario.g.gain, 0, 0.03);
    const moved = gear0 != null && (Math.abs(s.gear - gear0) > 1e-4 || Math.abs(s.flap - flap0) > 1e-4), wheels = gear0 != null && Math.abs(s.gear - gear0) > 1e-4; if (moved) motorTill = now + 0.15; gear0 = s.gear ?? 0; flap0 = s.flap ?? 0; T(motor.o.frequency, wheels ? 96 : 178, 0.05); T(motor.g.gain, now < motorTill && s.cockpit ? 0.011 : 0, 0.05);
    T(low.o.frequency, 640 + (now * 5 % 1 > 0.5 ? 90 : 0), 0.01); T(low.g.gain, e.type === 'heli' && s.cockpit && s.armed && !s.onGround && f < 0.9 ? 0.02 : 0, 0.02);
  }
  const prev = { onGround: true };
  const T = (p, v, k = 0.06) => p.setTargetAtTime(v, ctx.currentTime, k);
  return {
    // s: { kind (0 quad, 1/2 plane, 3 twin), outs[4] 0..1, volts, armed, onGround, impact, tas, aoa, stallAoa,
    //      dist, panX (-1..1), radialV (m/s, + = away), cockpit, chase, wind, rain }
    update(s) {
      if (s.muted) {
        T(acGain.gain, 0, 0.05); T(rollG.gain, 0, 0.05); T(flowG.gain, 0, 0.05); T(bufG.gain, 0, 0.05);
        T(ambG.gain, 0, 0.05); T(rainG.gain, 0, 0.05); T(hornG.gain, 0, 0.05);
        T(jetG.gain, 0, 0.05); T(slapG.gain, 0, 0.05); T2(); prev.onGround = s.onGround;
        return;
      }
      // distance and where it is: closer = louder; away/towards = Doppler; behind glass = muffled
      const near = s.cockpit ? 1 : 1 / (1 + Math.pow(Math.max(0, s.dist || 0) / 7, 1.25));
      const rolling = s.onGround && (s.tas || 0) > 1;
      const outs = s.outs || [];
      T(acGain.gain, (s.cockpit ? 0.55 : 1) * near * (s.armed || rolling || outs.some(o => o > 0.01) ? 1 : 0), 0.08);
      T(muffle.frequency, s.cockpit ? 1100 : 18000 - Math.min(14000, Math.max(0, s.dist || 0) * 22), 0.1);
      T(pan.pan, s.cockpit ? 0 : Math.max(-0.9, Math.min(0.9, s.panX || 0)), 0.05);
      const dop = C_SOUND / (C_SOUND + Math.max(-60, Math.min(s.engine ? 250 : 60, s.radialV || 0)));
      const plane = s.kind > 0, n = plane ? (s.kind === 3 ? 2 : 1) : 4, revMax = s.kind === 3 ? 165 : plane ? 205 : 145, vk = Math.max(0.6, (s.volts || 12.4) / 12.6);
      extras(s); if (s.engine) realEngine(s.engine, outs, dop); else {
      T(jetG.gain, 0, 0.1); T(slapG.gain, 0, 0.1); let total = 0;
      voices.forEach((v, i) => {
        const f = i < n ? Math.max(0, outs[i] || 0) : 0; total += f;
        const rev = revMax * vk * Math.pow(f, 0.75) * (1 + (i - 1.5) * (s.kind === 3 ? 0.009 : 0.004));   // slightly different motors beat
        T(v.bp.frequency, Math.max(10, rev * (s.kind === 3 ? 1.5 : 2) * dop), 0.05);   // two blades (the twin's bigger propellers: a deeper drone)
        T(v.wh.frequency, Math.max(40, rev * 7 * dop), 0.05);                     // 7 pole pairs
        T(v.sh.frequency, 700 + rev * 9, 0.08);
        const on = f > 0.005 ? 1 : 0;
        T(v.gBp.gain, on * (plane ? 0.16 / Math.sqrt(n) : 0.075) * (0.25 + f), 0.06);
        T(v.gWh.gain, on * (plane ? 0.035 : 0.02) * (0.3 + f * 1.4), 0.06);
      });
      const avg = total / n;
      T(washF.frequency, 500 + avg * 1600, 0.1); T(washG.gain, (plane ? 0.18 : 0.22) * Math.pow(avg, 1.3), 0.1); }
      // airflow: only with the camera on board / just behind
      const tas = Math.max(0, s.tas || 0), wind = Math.max(0, s.wind || 0), rainAmt = Math.max(0, s.rain || 0);
      const rollAmt = s.onGround ? Math.min(1, tas / 22) : 0;
      T(rollF.frequency, 90 + rollAmt * 140, 0.08);
      T(rollG.gain, (plane ? 0.14 : 0.05) * Math.pow(rollAmt, 1.3), 0.08);
      T(flowF.frequency, 250 + Math.min(40, s.engine ? tas * 0.3 : tas) * 40, 0.2); T(flowF.Q, 0.65 + Math.min(1.4, Math.max(0, (s.engine ? tas * 0.3 : tas) - 18) / 20), 0.25); T(flowG.gain, (s.cockpit ? 0.05 : s.chase ? 0.03 : 0) * Math.min(1.5, (tas / (s.engine ? Math.max(20, s.vMax * 0.55) : 20)) ** 2), 0.2);
      T(ambG.gain, 0.05 * Math.min(1.6, wind / 6) ** 1.5, 0.5); T(ambF.frequency, 200 + wind * 40, 0.5);
      T(rainG.gain, 0.06 * rainAmt * (s.cockpit ? 1.6 : 1), 0.6);
      // stall horn + pre-stall aerodynamic buffet rumble inside a plane's cockpit
      const aoaNow = s.aoa || 0, bufAmt = s.cockpit && plane && !s.onGround && aoaNow > (s.engine ? s.stallAoa - 1 : 7.5) ? Math.min(1, (aoaNow - (s.engine ? s.stallAoa - 1 : 7.5)) / 5) : 0;
      T(bufG.gain, bufAmt * 0.14 * Math.min(1.2, tas / 16), 0.08);
      T(hornG.gain, s.cockpit && plane && !s.onGround && aoaNow > (s.stallAoa || 11) ? 0.05 : 0, 0.03);
      // touchdown: a thump (and a chirp for wheels at speed, scaled by impact firmness)
      if (s.onGround && !prev.onGround && s.armed !== undefined) {
        const v = Math.max(0.3, s.impact || 0.5);
        burst({ freq: plane ? 90 : 70, dur: 0.22 + Math.min(0.3, v * 0.05), gain: Math.min(0.9, 0.15 + v * 0.18) });
        if (plane && tas > 6) burst({ type: 'chirp', freq: 2450 + Math.min(700, v * 120), dur: 0.10 + Math.min(0.08, v * 0.015), gain: Math.min(0.36, 0.16 + v * 0.05) });
      }
      prev.onGround = s.onGround;
    },
    // a little click for cockpit switches / UI (optional)
    // the end of a flight that went wrong (heard even though the motors have stopped)
    crash(kind, power = 1) { const t = ctx.currentTime, boom = (f0, f1, dur, g0, q, type = 'bandpass', at = 0) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t + at); f.frequency.exponentialRampToValueAtTime(f1, t + at + dur); g.gain.setValueAtTime(0.0001, t + at); g.gain.linearRampToValueAtTime(Math.max(0.001, g0 * power), t + at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur); s.connect(f).connect(g).connect(master); s.start(t + at, Math.random()); s.stop(t + at + dur + 0.05); };
      if (kind === 'water') { boom(1400, 260, 1.7, 0.8, 0.6); boom(220, 60, 0.7, 0.9, 0.8, 'lowpass'); for (let i = 0; i < 16; i++) boom(500 + Math.random() * 500, 240, 0.12, 0.05, 6, 'bandpass', 2.5 + i * 0.7 + Math.random() * 0.4); }
      else { boom(260, 45, 0.9, 1, 0.7, 'lowpass'); boom(2600, 700, 0.5, 0.5, 1.2); for (let i = 0; i < 7; i++) boom(1500 + Math.random() * 3000, 900, 0.09 + Math.random() * 0.12, 0.28, 5, 'bandpass', 0.12 + i * 0.13 + Math.random() * 0.1); } },
    click() { burst({ type: 'chirp', freq: 3500, dur: 0.03, gain: 0.08, dest: master }); },
  };
}

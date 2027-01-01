// lora-range.js — how far, and how much time on the air: estimates for the LoRa experiment
// (project-lora.html #range). The message size is the firmware's (lora-link/include/lora_link.h,
// LL_LAB_LEN); tools/test-calcs.mjs checks that it still matches.
//
// Range = where the loss on the way eats up the power budget. Loss is the larger of
//   free space           20 log d(m) + 20 log f(MHz) - 27.55
//   low over the ground  40 log d - 20 log(h1 h2)   (the ground echo; it decides when something lies in the grass)
// and nothing goes past the horizon, 4.12 (sqrt h1 + sqrt h2) km. The weakest signal the module can
// still read comes from LoRa theory: -174 + 10 log(bit/s) + about 6 dB for the method + 6 dB receiver
// noise. EBYTE's own figure could not be read, and nothing here has been measured.
(() => {
  'use strict';
  const BYTES = 26, SPEEDS = [300, 2400, 9600, 19200];
  const ANT_DB = -4;                        // both small antennas together: what they usually lose (guess)
  const CAREFUL = 26, GOOD = 10;            // dB kept in hand: people, trees, wrong angle / open field, all upright
  const YOU_M = 1.5, GRASS_M = 0.1;
  const weakest = bps => -174 + 10 * Math.log10(bps) + 6 + 6;                      // dBm

  function metres({ bps, dbm, mhz, h1, h2, spare }) {
    const loss = dbm + ANT_DB - weakest(bps) - spare;
    const free = 10 ** ((loss + 27.55 - 20 * Math.log10(mhz)) / 20), ground = 10 ** ((loss + 20 * Math.log10(h1 * h2)) / 40);
    return Math.min(free, ground, 4120 * (Math.sqrt(h1) + Math.sqrt(h2)));
  }
  // [careful, good] in metres
  const range = o => [CAREFUL, GOOD].map(spare => metres({ bps: o.bps, dbm: o.dbm, mhz: o.mhz, h1: o.low ? GRASS_M : Math.max(GRASS_M, o.height), h2: YOU_M, spare }));
  // Shortest possible time of one packet in the air, ms: only our own bits. The module adds more.
  const minAirMs = bps => BYTES * 8000 / bps;
  // The signal needs room around the straight line: the first Fresnel zone, widest halfway (radius in m). 60 % of it free is enough.
  const fresnel = (m, mhz) => 8.66 * Math.sqrt(m / mhz);
  const share = (ms, everyS) => ms / (everyS * 10);                                // % of the time
  const api = window.LoraRange = { BYTES, SPEEDS, range, minAirMs, share, weakest, fresnel };

  const box = document.getElementById('rangeCalc'); if (!box) return;
  const $ = id => document.getElementById(id), KEY = 'hangarx.loraRange';
  let s = { bps: 2400, dbm: 10, height: 2, every: 1 };
  try { s = { ...s, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* first visit */ }
  try { if (!JSON.parse(localStorage.getItem(KEY)).bps) s.bps = 0; } catch { /* first visit */ }   // saved by the older calculator
  if (!SPEEDS.includes(s.bps)) s = { bps: 2400, dbm: 10, height: 2, every: 1 };
  const two = m => { const k = 10 ** (Math.floor(Math.log10(m)) - 1); return Math.round(m / k) * k; };   // two digits: more would be a lie
  const dist = m => m >= 1000 ? `${+(two(m) / 1000).toFixed(1)} km` : `${two(m)} m`;
  const span = ([a, b]) => dist(a) === dist(b) ? dist(a) : `${dist(a)} – ${dist(b)}`;
  const num = (id, lo, hi) => { const v = Number($(id).value), ok = $(id).value !== '' && v >= lo && v <= hi; $(id).setAttribute('aria-invalid', String(!ok)); return ok ? v : null; };
  $('rcHeight').value = s.height; $('rcEvery').value = s.every;

  function show() {
    const f = Number($('antMhz')?.value), mhz = f >= 160 && f <= 931 ? f : 868, { bps, dbm } = s;
    box.querySelectorAll('[data-rc-bps]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.rcBps) === bps)));
    box.querySelectorAll('[data-rc-dbm]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.rcDbm) === dbm)));
    const height = num('rcHeight', 1, 400), every = num('rcEvery', 1, 30);
    if (height) s.height = height; if (every) s.every = every;
    $('rcFly').textContent = height ? span(range({ bps, dbm, mhz, height })) : '–';
    $('rcFlyL').textContent = height ? `Transmitter ${height} m up` : 'Transmitter up (1 to 400 m)';
    $('rcGrass').textContent = span(range({ bps, dbm, mhz, low: true }));
    { const far = height ? range({ bps, dbm, mhz, height })[0] : null, rad = far && fresnel(far, mhz) * 0.6, mid = height && (height + YOU_M) / 2; $('rcRoom').textContent = far ? `${rad < 10 ? rad.toFixed(1) : Math.round(rad)} m` : '–'; $('rcRoomS').textContent = far ? `Free space needed around the straight line, halfway to ${dist(far)}. Over flat ground your line passes ${mid < 10 ? mid.toFixed(1) : Math.round(mid)} m up there: ${mid >= rad ? 'clear' : 'too low, the ground eats part of the signal. Go higher'}.` : ''; }
    const ms = minAirMs(bps), use = every && share(ms, every);
    $('rcAir').textContent = every ? (use >= 100 ? 'too slow' : `at least ${use.toFixed(1)} %`) : '–';
    $('rcAirS').textContent = `one message: at least ${ms >= 100 ? (ms / 1000).toFixed(2) + ' s' : Math.round(ms) + ' ms'}${use >= 50 ? '. No room for the answer: type every ' + Math.ceil(ms * 4 / 1000) : ''}`;
    $('rcSay').textContent = `Type  air ${bps}  on both boards${dbm > 10 ? `, and  dbm ${dbm}  only if your radio rules allow it` : ''}. Higher up helps more than more power.`;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage blocked */ }
  }
  box.querySelectorAll('[data-rc-bps]').forEach(b => b.onclick = () => { s.bps = Number(b.dataset.rcBps); show(); });
  box.querySelectorAll('[data-rc-dbm]').forEach(b => b.onclick = () => { s.dbm = Number(b.dataset.rcDbm); show(); });
  for (const id of ['rcHeight', 'rcEvery']) $(id).oninput = show;
  $('antMhz')?.addEventListener('input', show); document.querySelectorAll('[data-ant-mhz]').forEach(b => b.addEventListener('click', show));
  show();
})();

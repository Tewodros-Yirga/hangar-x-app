// lora-range.js — how far, and how much time on the air: estimates for the two E32 links
// (project-lora.html #range). Packet sizes and air speeds are the firmware's (lora-link/include/
// lora_link.h, src/*/main.cpp); tools/test-calcs.mjs checks that they still match.
//
// Range = where the loss on the way eats up the power budget. Loss is the larger of
//   free space           20 log d(m) + 20 log f(MHz) - 27.55
//   low over the ground  40 log d - 20 log(h1 h2)   (the ground echo; it decides when something lies in the grass)
// and nothing goes past the horizon, 4.12 (sqrt h1 + sqrt h2) km. The weakest signal the module can
// still read comes from LoRa theory: -174 + 10 log(bit/s) + about 6 dB for the method + 6 dB receiver
// noise. EBYTE's own figure could not be read, and nothing here has been measured.
(() => {
  'use strict';
  const LINKS = { track: { name: 'Tracker', bytes: 30, bps: 2400 }, ctl: { name: 'Control', bytes: 18, bps: 19200 } };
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
  const range = (link, o) => [CAREFUL, GOOD].map(spare => metres({ bps: LINKS[link].bps, dbm: o.dbm, mhz: o.mhz, h1: o.low ? GRASS_M : Math.max(GRASS_M, o.height), h2: YOU_M, spare }));
  // Shortest possible time of one packet in the air, ms: only our own bits. The module adds more.
  const minAirMs = link => LINKS[link].bytes * 8000 / LINKS[link].bps;
  // The signal needs room around the straight line: the first Fresnel zone, widest halfway (radius in m). 60 % of it free is enough.
  const fresnel = (m, mhz) => 8.66 * Math.sqrt(m / mhz);
  const share = (ms, everyS) => ms / (everyS * 10);                                // % of the time
  const api = window.LoraRange = { LINKS, range, minAirMs, share, weakest, fresnel };

  const box = document.getElementById('rangeCalc'); if (!box) return;
  const $ = id => document.getElementById(id), KEY = 'hangarx.loraRange';
  let s = { link: 'track', dbm: 10, height: 50, every: 1, ms: '' };
  try { s = { ...s, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* first visit */ }
  if (!LINKS[s.link]) s.link = 'track';
  const two = m => { const k = 10 ** (Math.floor(Math.log10(m)) - 1); return Math.round(m / k) * k; };   // two digits: more would be a lie
  const dist = m => m >= 1000 ? `${+(two(m) / 1000).toFixed(1)} km` : `${two(m)} m`;
  const span = ([a, b]) => dist(a) === dist(b) ? dist(a) : `${dist(a)} – ${dist(b)}`;
  const num = (id, lo, hi) => { const v = Number($(id).value), ok = $(id).value !== '' && v >= lo && v <= hi; $(id).setAttribute('aria-invalid', String(!ok)); return ok ? v : null; };
  $('rcHeight').value = s.height; $('rcEvery').value = s.every; $('rcMs').value = s.ms;

  function show() {
    const f = Number($('antMhz')?.value), mhz = f >= 862 && f <= 930 ? f : 868, track = s.link === 'track';
    box.querySelectorAll('[data-rc-link]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rcLink === s.link)));
    box.querySelectorAll('[data-rc-dbm]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.rcDbm) === s.dbm)));
    const height = num('rcHeight', 1, 400), every = num('rcEvery', 1, 30);
    const raw = $('rcMs').value, ms = raw === '' ? null : num('rcMs', 1, 5000); if (raw === '') $('rcMs').setAttribute('aria-invalid', 'false');
    $('rcEveryBox').hidden = !track;
    if (height) s.height = height; if (every) s.every = every; s.ms = ms ?? '';
    $('rcFly').textContent = height ? span(api.range(s.link, { dbm: s.dbm, mhz, height })) : '–';
    $('rcFlyL').textContent = height ? `In the air, ${height} m up` : 'In the air (height 1 to 400 m)';
    $('rcGrass').textContent = track ? span(api.range(s.link, { dbm: s.dbm, mhz, low: true })) : 'not for this';
    { const far = height ? api.range(s.link, { dbm: s.dbm, mhz, height })[0] : null, rad = far && api.fresnel(far, mhz) * 0.6, mid = height && (height + YOU_M) / 2; $('rcRoom').textContent = far ? `${rad < 10 ? rad.toFixed(1) : Math.round(rad)} m` : '–'; $('rcRoomS').textContent = far ? `Free space needed around the straight line, halfway to ${dist(far)}. Over flat ground your line passes ${Math.round(mid)} m up there: ${mid >= rad ? 'clear. Hills, houses and trees must stay below that' : 'too low, the ground eats part of the signal'}.` : ''; }
    const min = api.minAirMs(s.link), use = ms ?? min, lead = ms == null ? 'at least ' : '';
    if (track) {
      $('rcAir').textContent = every ? `${lead}${api.share(use, every).toFixed(1)} %` : '–';
      $('rcAirS').textContent = `one message: ${lead}${Math.round(use)} ms`;
    } else {
      $('rcAir').textContent = `${ms == null ? 'at most ' : ''}${Math.min(50, 1000 / (ms == null ? min + LINKS.ctl.bytes * 10000 / 115200 : ms)).toFixed(0)} / s`;
      $('rcAirS').textContent = ms == null ? 'type your own number from "rate"' : ms > 50 ? 'under 20 a second: too slow for control' : 'fast enough to try on the bench';
    }
    $('rcAirL').textContent = track ? 'Time on the air' : 'Stick updates';
    $('rcSay').textContent = (s.dbm > 10 ? `${s.dbm} dBm: only if your radio rules allow it. ` : '')
      + (track ? 'Lost it? Walk toward the last known place: the signal comes back when you are close enough.' : 'Bench only. Range is not the limit here: reaction time is.');
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage blocked */ }
  }
  box.querySelectorAll('[data-rc-link]').forEach(b => b.onclick = () => { s.link = b.dataset.rcLink; $('rcMs').value = ''; show(); });
  box.querySelectorAll('[data-rc-dbm]').forEach(b => b.onclick = () => { s.dbm = Number(b.dataset.rcDbm); show(); });
  for (const id of ['rcHeight', 'rcEvery', 'rcMs']) $(id).oninput = show;
  $('antMhz')?.addEventListener('input', show); document.querySelectorAll('[data-ant-mhz]').forEach(b => b.addEventListener('click', show));
  show();
})();

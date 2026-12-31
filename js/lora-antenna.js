// lora-antenna.js — how long to cut a quarter-wave wire antenna (project-lora.html).
// Any band an E32 module can have (lora-types.js).
// length = speed of light / frequency / 4 x velocity factor. 299.792 = speed of light in m x MHz.
(() => {
  'use strict';
  const $ = id => document.getElementById(id), mhz = $('antMhz'), vf = $('antVf'), out = $('antOut'), how = $('antHow');
  if (!mhz) return;
  const show = () => {
    const f = Number(mhz.value), k = Number(vf.value);
    const fits = Object.entries(window.E32_TYPES.bands).filter(([, [lo, hi]]) => f >= lo && f <= hi).map(([b]) => b), good = fits.length > 0;
    mhz.setAttribute('aria-invalid', String(!good));
    out.textContent = good ? `${(299792 / f / 4 * k).toFixed(1)} mm` : '–';
    how.textContent = good
      ? `For E32 types ${fits.join(', ')} · 299,792 ÷ ${f} ÷ 4 = ${(299792 / f / 4).toFixed(1)} mm, × ${k.toFixed(2)}`
      : 'No E32 module works there. They exist for 160 to 173, 410 to 525 and 862 to 931 MHz.';
    document.querySelectorAll('[data-ant-mhz]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.antMhz) === f)));
  };
  mhz.oninput = vf.onchange = show;
  document.querySelectorAll('[data-ant-mhz]').forEach(b => b.onclick = () => { mhz.value = b.dataset.antMhz; show(); });
  show();
})();

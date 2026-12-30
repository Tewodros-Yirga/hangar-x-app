// lora-antenna.js — how long to cut a quarter-wave wire antenna (project-lora.html).
// length = speed of light / frequency / 4 x velocity factor. 299.792 = speed of light in m x MHz.
(() => {
  'use strict';
  const $ = id => document.getElementById(id), mhz = $('antMhz'), vf = $('antVf'), out = $('antOut'), how = $('antHow');
  if (!mhz) return;
  const show = () => {
    const f = Number(mhz.value), k = Number(vf.value), good = f >= 862 && f <= 930;
    mhz.setAttribute('aria-invalid', String(!good));
    out.textContent = good ? `${(299792 / f / 4 * k).toFixed(1)} mm` : '–';
    how.textContent = good ? `299,792 ÷ ${f} ÷ 4 = ${(299792 / f / 4).toFixed(1)} mm, × ${k.toFixed(2)}` : 'This module works from 862 to 930 MHz.';
    document.querySelectorAll('[data-ant-mhz]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.antMhz) === f)));
  };
  mhz.oninput = vf.onchange = show;
  document.querySelectorAll('[data-ant-mhz]').forEach(b => b.onclick = () => { mhz.value = b.dataset.antMhz; show(); });
  show();
})();

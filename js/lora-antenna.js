// lora-antenna.js — how long to cut a quarter-wave wire antenna (project-lora.html).
// Two module types: E32-900T20D (862–930 MHz) and E32-433T30D (410–441 MHz).
// length = speed of light / frequency / 4 x velocity factor. 299.792 = speed of light in m x MHz.
(() => {
  'use strict';
  const $ = id => document.getElementById(id), mhz = $('antMhz'), vf = $('antVf'), out = $('antOut'), how = $('antHow');
  if (!mhz) return;
  const show = () => {
    const f = Number(mhz.value), k = Number(vf.value);
    const is433 = f >= 410 && f <= 441, is900 = f >= 862 && f <= 930, good = is433 || is900;
    mhz.setAttribute('aria-invalid', String(!good));
    out.textContent = good ? `${(299792 / f / 4 * k).toFixed(1)} mm` : '–';
    how.textContent = good
      ? `${is433 ? 'E32-433T30D' : 'E32-900T20D'} · 299,792 ÷ ${f} ÷ 4 = ${(299792 / f / 4).toFixed(1)} mm, × ${k.toFixed(2)}`
      : 'E32-900T20D: 862 to 930 MHz. E32-433T30D: 410 to 441 MHz.';
    document.querySelectorAll('[data-ant-mhz]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.antMhz) === f)));
  };
  mhz.oninput = vf.onchange = show;
  document.querySelectorAll('[data-ant-mhz]').forEach(b => b.onclick = () => { mhz.value = b.dataset.antMhz; show(); });
  show();
})();

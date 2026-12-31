// lora-types.js — every EBYTE E32-xxxTyy module: what it can do (project-lora.html).
// Same figures as lora-link/include/e32_types.h (tools/check-parts.mjs compares them). From EBYTE's manuals.
window.E32_TYPES = {
  // label number: [lowest MHz, highest MHz, a good start, antenna to buy, power types]
  bands: { 170: [160, 173, 170, '170 MHz', [30]], 400: [410, 525, 470, '470 MHz', [20]], 433: [410, 441, 433, '433 MHz', [20, 27, 30, 33]], 868: [862, 893, 868, '868 MHz', [20, 30]], 900: [862, 931, 868, '868 MHz', [20, 30]], 915: [900, 931, 920, '915 MHz', [20, 30]] },
  steps: { 20: [10, 14, 17, 20], 27: [18, 21, 24, 27], 30: [21, 24, 27, 30], 33: [24, 27, 30, 33] },
  supply: { 20: '5 V, about 150 mA. 100 µF at the module', 27: 'its own 5 V, 1 A. 470 µF at the module', 30: 'its own 5 V, 1 A. 470 µF at the module', 33: '5 V: read its own manual for the current. 470 µF or more' },
};
(() => {
  'use strict';
  const $ = id => document.getElementById(id), box = $('e32Pick'); if (!box) return;
  const T = window.E32_TYPES, KEY = 'hangarx.e32';
  let b = '900', p = 20; try { const o = JSON.parse(localStorage.getItem(KEY)); if (T.bands[o?.b]) { b = String(o.b); p = +o.p; } } catch {}
  const mW = d => { const m = 10 ** (d / 10); return m >= 1000 ? `${(m / 1000).toFixed(m < 1500 ? 0 : 1)} W` : `${Math.round(m)} mW`; };
  const seg = (el, list, on, set) => { el.replaceChildren(...list.map(v => { const x = document.createElement('button'); x.type = 'button'; x.className = 'seg-btn'; x.textContent = v; x.setAttribute('aria-pressed', String(v == on)); x.onclick = () => { set(v); draw(true); el.querySelector('[aria-pressed=true]')?.focus(); }; return x; })); };
  function draw(save) {
    const [lo, hi, use, ant, pows] = T.bands[b]; if (!pows.includes(p)) p = pows[0];
    seg($('e32Band'), Object.keys(T.bands), b, v => { b = v; }); seg($('e32Pow'), pows.map(v => `T${v}`), `T${p}`, v => { p = +v.slice(1); });
    const st = T.steps[p], rows = [['Type this', `mhz ${use}`], ['It can do', `${lo} to ${hi} MHz`], ['Power steps', `${st.join(', ')} dBm (${mW(st[0])} to ${mW(st[3])})`], ['Power supply', T.supply[p]], ['Antenna', `${ant}, SMA male, or a ${(299792 / use / 4 * 0.95).toFixed(0)} mm wire on the table`]];
    $('e32Out').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); $('e32Name').textContent = `E32-${b}T${p}`;
    if (save) { try { localStorage.setItem(KEY, JSON.stringify({ b, p })); } catch {} const m = $('antMhz'); if (m) { m.value = use; m.dispatchEvent(new Event('input')); } }
  }
  draw(false);
})();

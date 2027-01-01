// lora-log.js — the notebook of the LoRa experiment (project-lora.html #log): one line per place.
// Stays in this browser (localStorage hangarx.loraLog). The receiver prints a line that starts with
// RESULT; paste it and the numbers fill themselves in.
(() => {
  'use strict';
  // 'RESULT spot 3: 57 of 60 messages arrived (95 %), longest silence 2.1 s, air speed 2400, transmitter 10 dBm'
  const parse = t => { const m = /RESULT spot \d+: (\d+) of (\d+) messages arrived.*?air speed (\d+), transmitter (\d+) dBm/.exec(t); return m && +m[2] ? { pct: Math.round(100 * m[1] / m[2]), of: +m[2], air: +m[3], dbm: +m[4] } : null; };
  window.LoraLog = { parse };
  const form = document.getElementById('logForm'); if (!form) return;
  const $ = id => document.getElementById(id), KEY = 'hangarx.loraLog', esc = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  let list = []; try { const l = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(l)) list = l.filter(r => r && Number.isFinite(r.m) && Number.isFinite(r.pct)); } catch { /* first visit */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { UI.toast('Not saved: the browser storage is full'); } };
  let extra = {};
  $('logPaste').oninput = () => { const r = parse($('logPaste').value); extra = r || {}; if (r) $('logPct').value = r.pct; $('logGot').textContent = r ? `${r.pct} % of ${r.of} messages, air ${r.air}, ${r.dbm} dBm` : $('logPaste').value ? 'That is not a RESULT line.' : ''; };
  form.onsubmit = e => {
    e.preventDefault(); const m = Number($('logM').value), pct = Number($('logPct').value);
    if ($('logM').value === '' || $('logPct').value === '' || !(m >= 0) || !(pct >= 0 && pct <= 100)) { UI.toast('Meters, and 0 to 100 %'); return; }
    list.push({ t: Date.now(), m, pct, what: $('logWhat').value.trim().slice(0, 60), ...extra }); extra = {}; save(); form.reset(); $('logGot').textContent = ''; draw(); $('logM').focus();
  };
  function chart() {
    const W = 560, H = 230, L = 40, R = 14, T = 12, B = 34, max = Math.max(10, ...list.map(r => r.m)) * 1.05, x = m => L + (W - L - R) * m / max, y = p => T + (H - T - B) * (1 - p / 100);
    const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 50000].find(s => max / s <= 6) || 100000, tk = []; for (let m = 0; m <= max; m += step) tk.push(m);
    $('logChart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Messages that arrived, by distance">${[0, 50, 90, 100].map(p => `<line x1="${L}" x2="${W - R}" y1="${y(p)}" y2="${y(p)}" stroke="${p === 90 ? '#f1ab15' : '#33363d'}" ${p === 90 ? 'stroke-dasharray="5 5" opacity=".6"' : ''}/>${p === 100 ? '' : `<text x="${L - 6}" y="${y(p) + 4}" text-anchor="end">${p} %</text>`}`).join('')}${tk.map(m => `<text x="${x(m)}" y="${H - 12}" text-anchor="middle">${m} m</text>`).join('')}${list.map(r => `<circle cx="${x(r.m).toFixed(1)}" cy="${y(r.pct).toFixed(1)}" r="6" fill="#f1ab15" stroke="#111317" stroke-width="2"><title>${r.m} m: ${r.pct} %${r.what ? ', ' + esc(r.what) : ''}</title></circle>`).join('')}</svg>`;
  }
  function draw() {
    $('logCount').textContent = list.length ? `${list.length} ${list.length === 1 ? 'place' : 'places'}` : 'empty';
    $('logOut').hidden = !list.length; if (!list.length) return;
    chart();
    $('logRows').innerHTML = list.map((r, i) => `<tr><td>${r.m} m</td><td><b>${r.pct} %</b></td><td>${esc(r.what || '–')}</td><td>${r.air ? `air ${r.air}, ${r.dbm} dBm` : '–'}</td><td><button class="btn sm" type="button" data-log-del="${i}" aria-label="Delete the line ${r.m} m">✕</button></td></tr>`).join('');
    $('logRows').querySelectorAll('[data-log-del]').forEach(b => b.onclick = () => { const r = list.splice(+b.dataset.logDel, 1)[0]; save(); draw(); UI.toast(`Deleted: ${r.m} m, ${r.pct} %`); });
  }
  $('logCsv').onclick = () => { const q = v => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`, a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['when,meters,arrived_percent,what,air_bps,dbm\n' + list.map(r => [new Date(r.t).toISOString(), r.m, r.pct, q(r.what), r.air ?? '', r.dbm ?? ''].join()).join('\n')], { type: 'text/csv' })); a.download = 'hangarx-lora-notebook.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  draw();
})();

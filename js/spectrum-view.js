// SpectrumView: the flight controller's `spectrum` answer (spectrum.h, quad and plane) as a picture:
// how strongly the aircraft shook at each frequency in its last flight, and what to do about it.
// SpectrumView.parse(text) -> { rows: [[hz, deg/s]], motorUs, plane, advice: [] } or null;  SpectrumView.open(text)
const SpectrumView = (() => {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function parse(text) {
    const at = String(text || '').lastIndexOf('SPECTRUM of'), end = at < 0 ? -1 : text.indexOf('(spectrum end)', at);
    if (end < 0) return null;
    const lines = text.slice(at, end).split(/\r?\n/).map(l => l.trim()), rows = lines.map(l => /^([\d.]+),([\d.]+)$/.exec(l)).filter(Boolean).map(m => [+m[1], +m[2]]);
    if (rows.length < 50) return null;
    const first = lines.findIndex(l => l === 'hz,deg_s');
    return { rows, plane: /plane's/.test(lines[0]), motorUs: +(/motors at (\d+) us/.exec(lines[0]) || [])[1] || null, advice: lines.slice(first + 1).filter(l => l && !/^[\d.]+,[\d.]+$/.test(l)) };
  }
  const W = 640, H = 250, L = 44, R = 12, T = 22, B = 34;
  function chart(s) {
    const top = Math.max(2, ...s.rows.map(r => r[1])) * 1.12, x = hz => L + (W - L - R) * hz / 125, y = v => H - B - (H - T - B) * v / top;
    const step = [0.5, 1, 2, 5, 10, 20, 50].find(k => top / k <= 5) || 100, pts = s.rows.map(r => `${x(r[0]).toFixed(1)},${y(r[1]).toFixed(1)}`);
    let g = ''; for (let v = 0; v <= top; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="sp-grid"/><text x="${L - 7}" y="${y(v) + 4}" text-anchor="end">${+v.toFixed(1)}</text>`;
    for (let h = 0; h <= 125; h += 25) g += `<text x="${x(h)}" y="${H - B + 17}" text-anchor="middle">${h}</text>`;
    const fast = s.rows.filter(r => r[0] >= 19), pk = fast.reduce((a, b) => (b[1] > a[1] ? b : a)), said = s.advice.some(a => a.startsWith('STRONGEST')), px = x(pk[0]), side = px > W - 170 ? 'end' : 'start';
    return `<svg viewBox="0 0 ${W} ${H}" class="sp-chart" role="img" aria-label="Shaking at each frequency${said ? `, strongest at ${pk[0].toFixed(0)} hertz` : ''}">
      <rect x="${x(0)}" y="${T}" width="${x(19) - x(0)}" height="${H - T - B}" class="sp-slow"/><text x="${x(9.5)}" y="${T - 7}" text-anchor="middle">steering</text><text x="${x(72)}" y="${T - 7}" text-anchor="middle">${s.plane ? 'propeller and motor' : 'propellers and motors'}</text>
      ${g}<polygon class="sp-area" points="${x(s.rows[0][0])},${y(0)} ${pts.join(' ')} ${x(s.rows.at(-1)[0])},${y(0)}"/><polyline class="sp-line" points="${pts.join(' ')}"/>
      ${said ? `<circle class="sp-dot" cx="${px}" cy="${y(pk[1])}" r="5"/><text class="sp-peak" x="${px + (side === 'end' ? -10 : 10)}" y="${Math.max(T + 12, y(pk[1]) + 4)}" text-anchor="${side}">${pk[0].toFixed(0)} Hz · ${pk[1].toFixed(1)} °/s</text>` : ''}
      <text x="${(L + W - R) / 2}" y="${H - 3}" text-anchor="middle">times a second (Hz)</text><text x="2" y="${T - 7}">°/s</text>
      <line class="sp-cur" y1="${T}" y2="${H - B}" visibility="hidden"/></svg>`;
  }
  function open(text) {
    const s = parse(text); if (!s) return false;
    UI.modal({
      title: 'What is it shaking at?', side: 'center',
      build: api => {
        const d = document.createElement('div'); d.className = 'sp-view';
        const note = s.advice.filter(a => a.startsWith('(')), say = s.advice.filter(a => !a.startsWith('('));
        d.innerHTML = `${chart(s)}<p class="sp-read" aria-live="off">Touch the curve to read it.</p><ul>${say.map(a => `<li>${esc(a.replace(/^[A-Z ]{6,}(?= at)/, w => w[0] + w.slice(1).toLowerCase()))}</li>`).join('')}</ul>
          <p class="hint">Measured for 4 seconds of steady flight${s.motorUs ? `, ${s.plane ? 'motor' : 'motors'} at ${s.motorUs} µs on average` : ''}. ${esc(note.join(' ').replace(/[()]/g, ''))}</p>`;
        const svg = d.querySelector('svg'), cur = d.querySelector('.sp-cur'), out = d.querySelector('.sp-read');
        svg.addEventListener('pointermove', e => {
          const r = svg.getBoundingClientRect(), hz = ((e.clientX - r.left) / r.width * W - L) / (W - L - R) * 125, b = s.rows.reduce((a, c) => (Math.abs(c[0] - hz) < Math.abs(a[0] - hz) ? c : a)), X = L + (W - L - R) * b[0] / 125;
          cur.setAttribute('x1', X); cur.setAttribute('x2', X); cur.setAttribute('visibility', 'visible');
          out.textContent = `${b[0].toFixed(0)} Hz (${Math.round(b[0] * 60)}${s.plane ? ` or ${Math.round((250 - b[0]) * 60)}` : ''} turns a minute): ${b[1].toFixed(2)} °/s`;
        });
        api.body.appendChild(d);
      },
      buttons: [{ label: 'Close', onClick: api => api.close(null) }],
    });
    return true;
  }
  return { parse, open };
})();
window.SpectrumView = SpectrumView;

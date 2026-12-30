// flight-progress.js: Flight log -> Progress. The same few numbers for every flight of one aircraft,
// side by side (is it getting steadier? less vibration?), and how each battery pack is doing.
// The numbers come from flight-review.js and stability.js, worked out once per flight and kept
// in localStorage (hx.flightStats: only a cache, never needed in a backup).
const FlightProgress = (() => {
  const CACHE = 'hx.flightStats', VER = 1, SHOW = 15;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const day = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  // better: 1 = higher is better, -1 = lower is better. step = a difference smaller than this is "about the same"
  const ROWS = [
    { k: 'score', name: 'Steadiness', unit: '/100', better: 1, step: 5, d: 0, info: 'How still pitch and bank were held (the stability score).' },
    { k: 'vib', name: 'Vibration', unit: ' g', better: -1, step: 0.03, d: 2, info: 'From the flight recorder. We aim for less than 0.15 g.' },
    { k: 'perMin', name: 'Battery per minute', unit: ' %', better: -1, step: 1.5, d: 1, info: 'Percent used per minute in the air. Wind and climbing use more.' },
    { k: 'lowCell', name: 'Lowest cell voltage', unit: ' V', better: 1, step: 0.05, d: 2, info: 'The lowest volts per cell in the air. Stay above 3.5 V.' },
    { k: 'airS', name: 'Time in the air', unit: ' min', better: 0, step: 0.5, d: 1, of: v => v / 60, info: 'What was recorded. The flight recorder keeps only the last minute.' },
  ];

  function stats(list, set) {
    let c = {}; try { const x = JSON.parse(localStorage.getItem(CACHE)); if (x && x.v === VER) c = x.s || {}; } catch { /* start again */ }
    const out = {}, res = new Map();
    for (const s of list) {
      const cells = s.cells || set.cells || 3, mark = `${s.frames.length}.${s.end}.${cells}.${set.strictness}`; let m = c[s.id];
      if (!m || m.mark !== mark) {
        const rows = Sessions.rows(s), plane = s.source === 'plane';
        let score = null; try { score = s.source === 'tracker' ? null : Stability.analyze(rows, { strictness: set.strictness, quad: !plane })?.score ?? null; } catch { /* no score */ }
        let r = {}; try { r = FlightReview.analyze(s, rows, { cells }).metrics; } catch (e) { console.warn('flight review', e); }
        m = { mark, score, vib: r.vib ?? null, perMin: r.perMin ?? null, lowCell: r.lowCell ?? null, airS: r.airS ?? null, sag: r.sag ?? null };
      }
      out[s.id] = m; res.set(s, m);
    }
    try { localStorage.setItem(CACHE, JSON.stringify({ v: VER, s: out })); } catch { /* worked out again next time */ }
    return res;
  }
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  // first three against the last three (needs at least four flights with this number)
  function verdict(v, r) {
    if (v.length < 4 || !r.better) return '';
    const n = Math.min(3, v.length >> 1), d = avg(v.slice(-n)) - avg(v.slice(0, n));
    return Math.abs(d) < r.step ? 'about the same' : d * r.better > 0 ? 'better than at the start' : 'worse than at the start';
  }
  function chart(r, pts, read) {
    const box = el('div', 'pg-plot'), v = pts.map(p => p.v), lo = Math.min(...v), hi = Math.max(...v), span = Math.max(hi - lo, r.step * 2), a = (lo + hi) / 2 - span / 2;
    const X = i => pts.length < 2 ? 50 : 3 + 94 * i / (pts.length - 1), Y = x => 88 - 76 * (x - a) / span;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
    const l = document.createElementNS(svg.namespaceURI, 'polyline'); l.setAttribute('points', pts.map((p, i) => `${X(i)},${Y(p.v)}`).join(' ')); svg.append(l); box.append(svg);
    pts.forEach((p, i) => { const b = el('button', 'pg-dot'); b.type = 'button'; b.style.left = `${X(i)}%`; b.style.top = `${Y(p.v)}%`; const t = `${day(p.s.start)}: ${p.v.toFixed(r.d)}${r.unit}${p.s.pack ? ` · battery ${p.s.pack}` : ''}`;
      b.setAttribute('aria-label', `${r.name}, ${t}`); b.onpointerenter = b.onfocus = b.onclick = () => { read.textContent = t; }; box.append(b); });
    return box;
  }

  async function open(origin, isReal) {
    const all = (await Sessions.all()).filter(s => Array.isArray(s.frames) && s.frames.length > 20 && s.source !== 'phone' && s.source !== 'sample').sort((a, b) => a.start - b.start);
    // real aircraft first; Sim flights of the same aircraft are their own group
    const key = s => `${s.aircraft || 'Aircraft'}${isReal(s) || /\(sim\)$/i.test(s.aircraft || '') ? '' : ' (simulated)'}`;
    const groups = new Map(); for (const s of all) (groups.get(key(s)) || groups.set(key(s), []).get(key(s))).push(s);
    const names = [...groups.keys()].sort((a, b) => isReal(groups.get(b)[0]) - isReal(groups.get(a)[0]) || groups.get(b).at(-1).start - groups.get(a).at(-1).start);
    const set = Settings.get(); let who = names.find(n => n === set.aircraftName) || names[0];
    return UI.modal({ title: 'Progress', origin, side: 'right', buttons: [{ label: 'Close', primary: true, onClick: m => m.close(true) }], build: m => {
      const body = el('div', 'pg'); m.body.append(body);
      const draw = () => {
        body.replaceChildren();
        if (!names.length) { body.append(el('p', 'hint', 'No flights yet. Record a few, then see here whether they get better.')); return; }
        if (names.length > 1) { const l = el('label', 'pg-who', 'Aircraft '), s = el('select'); for (const n of names) { const o = el('option', '', `${n} (${groups.get(n).length})`); o.value = n; o.selected = n === who; s.append(o); } s.onchange = () => { who = s.value; draw(); body.querySelector('select')?.focus(); }; l.append(s); body.append(l); }
        const list = groups.get(who), st = stats(all, set); let any = false;
        for (const r of ROWS) {
          const pts = list.filter(s => !s.bb || (r.k !== 'airS' && r.k !== 'perMin')).map(s => ({ s, v: st.get(s)[r.k] })).filter(p => p.v != null).map(p => ({ s: p.s, v: r.of ? r.of(p.v) : p.v }));
          if (!pts.length) continue; any = true;
          const sec = el('section', 'pg-row'), h = el('h3', '', r.name), last = pts.at(-1), i = el('button', 'info-btn', 'i'); i.type = 'button'; i.dataset.infoTitle = r.name; i.dataset.infoBody = r.info; i.setAttribute('aria-label', `About ${r.name}`); h.append(i);
          const says = verdict(pts.map(p => p.v), r), top = el('div', 'pg-now'); top.append(el('b', '', `${last.v.toFixed(r.d)}${r.unit}`), el('span', says.startsWith('better') ? 'up' : says.startsWith('worse') ? 'down' : '', says));
          const read = el('div', 'pg-read', pts.length > 1 ? `Last ${Math.min(SHOW, pts.length)} flights. Tap a dot.` : 'One flight so far.'); sec.append(h, top); if (pts.length > 1) sec.append(chart(r, pts.slice(-SHOW), read)); sec.append(read); body.append(sec);
        }
        if (!any) body.append(el('p', 'hint', 'These flights are too short to compare.'));
        const packs = new Map(); for (const s of all) if (s.pack && isReal(s)) (packs.get(s.pack) || packs.set(s.pack, []).get(s.pack)).push({ ...st.get(s), copy: Sessions.isCopy(s, all) });
        const sec = el('section', 'pg-row'); sec.append(el('h3', '', 'Battery packs'));
        if (!packs.size) sec.append(el('p', 'hint', 'Choose the pack on the Live screen (Battery card) before you fly. After a few flights you see here which one gets tired.'));
        else for (const [name, a] of [...packs].sort()) {
          const n = a.filter(m => !m.copy), min = n.reduce((t, m) => t + (m.airS || 0), 0) / 60, sag = a.map(m => m.sag).filter(x => x != null), low = a.map(m => m.lowCell).filter(x => x != null), use = a.map(m => m.perMin).filter(x => x != null);
          const vs = [[sag, 0.08, -1, 'drops more under load'], [use, 2, -1, 'empties faster']].filter(([v]) => v.length >= 4).find(([v, step, b]) => { const n = Math.min(3, v.length >> 1); return (avg(v.slice(-n)) - avg(v.slice(0, n))) * b < -step; });
          const d = el('div', 'pg-pack'); d.append(el('b', '', name), el('span', '', `${n.length} flight${n.length === 1 ? '' : 's'} · ${min.toFixed(0)} min${low.length ? ` · lowest ${Math.min(...low).toFixed(2)} V per cell` : ''}${sag.length ? ` · drops ${sag.at(-1).toFixed(2)} V under load` : ''}`));
          if (vs) d.append(el('em', '', `It ${vs[3]} than when you started. Suggestion: use it for short flights, and check it for swelling.`)); else if (Math.min(9, ...low) < 3.3) d.append(el('em', '', 'It was flown too low at least once. Check it for swelling.'));
          sec.append(d);
        }
        body.append(sec);
      };
      draw();
    } });
  }
  return { open, stats };
})();

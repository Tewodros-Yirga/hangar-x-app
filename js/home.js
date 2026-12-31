// home.js — the start page: your aircraft in 3D (js/home-3d.js), the next build step, what is left to buy, the last
// flight and how far you are in the Aircraft Lab. It only READS what the other pages save on this device.
(() => {
  'use strict';
  const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const read = k => { try { const v = JSON.parse(localStorage.getItem(k)); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
  const CRAFT = [
    { id: 'quad', name: 'F450 Quadcopter', short: 'Quad', p: 'q', page: 'project-q.html', fly: 0, pic: 65, line: 'Your own flight controller, transmitter and receiver.', keys: ['tx', 'rx', 'shared', 'quad', 'fc', 'tools'], dials: [['Motor to motor', '45', 'cm'], ['Motors', '4', ''], ['Battery', '3S', '']] },
    { id: 'c172', name: 'Cessna 172', short: 'Cessna', p: 'c', page: 'project-c.html', fly: 1, pic: 66, line: 'The first plane to build: foam board, high wing, calm to fly.', keys: ['tx', 'rx', 'shared', 'plane', 'pfc', 'tools'], dials: [['Wingspan', '100', 'cm'], ['Motors', '1', ''], ['Battery', '3S', '']] },
    { id: 'da40', name: 'Diamond DA-40', short: 'DA-40', p: 'c', page: 'project-c.html', fly: 2, pic: 67, line: 'Low wing and T-tail, on the same electronics as the Cessna.', keys: ['tx', 'rx', 'shared', 'plane', 'pfc', 'tools'], dials: [['Tail', 'T', ''], ['Motors', '1', ''], ['Battery', '3S', '']] },
    { id: 'q400', name: 'Dash 8 Q400', short: 'Q400', p: 'q400', page: 'project-q400.html', fly: 3, pic: 68, line: 'Twin turboprop at 1:20. Build it after the Cessna.', keys: null, dials: [['Wingspan', '142', 'cm'], ['Motors', '2', ''], ['Battery', '3S', '']] },
  ];
  let cur = CRAFT.find(c => c.id === localStorage.getItem('hx.home')) || CRAFT[0];

  // ---- progress of one build: the same counting as its own page (js/project.js, js/project-buy.js)
  function progress(c) {
    const P = HX_PROJECTS[c.p], sfx = c.p === 'q' ? '' : '.' + c.p, tk = read('hangarx.project' + sfx).done || {};
    const fresh = k => { try { return !localStorage.getItem(k + sfx + '.owned'); } catch { return true; } };
    const steps = P.STEPS.filter(x => !x.alt).flatMap(ph => ph.steps.map(s => ({ s, ph }))), done = steps.filter(x => tk['s:' + x.s[0]]).length, next = steps.find(x => !tk['s:' + x.s[0]]);
    const keys = c.keys || [...new Set((P.page?.buy || []).flatMap(b => b.keys))], got = read('hangarx.buying' + sfx), first = fresh('hangarx.buying');
    const need = keys.flatMap(k => HX_BOM.DEVICES[k].items).filter(i => i.need !== 'opt'), left = need.filter(i => !(got[i.id] || (first && i.have === 'yes')));
    const lines = HX_BOM.tally(left);
    return { steps: steps.length, done, next, need: need.length, have: need.length - left.length, cost: lines.reduce((t, l) => t + (l.total || 0), 0), unknown: lines.filter(l => !l.total).length, page: c.page };
  }
  const ring = (k, big, small) => `<div class="hm-ring" style="--k:${Math.max(0, Math.min(1, k)).toFixed(3)}"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="43"/><circle class="v" cx="50" cy="50" r="43" pathLength="1"/></svg><span><b>${big}</b><small>${small}</small></span></div>`;
  const tile = (cls, head, body, href, go) => `<article class="card hm-tile ${cls}"><h3>${head}</h3><div class="hm-body">${body}</div>${go ? `<a class="hm-more" href="${href}">${go}<span aria-hidden="true"> ›</span></a>` : ''}</article>`;

  let flights = null;
  function tiles() {
    const p = progress(cur), n = p.next, ph = read('hangarx.physics').done || {}, sy = read('hangarx.systems').done || {}, nv = read('hangarx.nav').done || {}, qz = read('hangarx.quiz').right || {}, seen = localStorage.getItem('hangarx.seen');
    const tried = [ph, sy, nv].reduce((t, o) => t + Object.keys(o).length, 0), right = Object.keys(qz).length; let films = 0; try { const v = JSON.parse(seen); films = Array.isArray(v) ? v.length : Object.keys(v || {}).length; } catch {}
    const f = flights?.[0], when = f && new Date(f.start), sum = f && Sessions.summary(f), dur = f && Math.round((f.end - f.start) / 1000);
    $('hmTiles').innerHTML =
      tile('hm-next', 'Next build step', n
        ? `${ring(p.done / p.steps, `${p.done}`, `of ${p.steps}`)}<div><b class="hm-big">${esc(n.s[1])}</b><p>${esc(n.ph.phase || '')}</p><p class="hm-first">${esc(n.s[2]?.[0] || '')}</p></div>`
        : `${ring(1, `${p.done}`, 'done')}<div><b class="hm-big">Every step is done</b><p>Time to fly it.</p></div>`, `${p.page}#steps`, 'Open the build steps')
      + tile('', 'Parts', `${ring(p.have / p.need, `${p.have}`, `of ${p.need}`)}<div><b class="hm-big">${p.cost ? `Br ${Math.round(p.cost).toLocaleString('en-US')}` : 'All bought'}</b><p>${p.cost ? `left for the required parts${p.unknown ? `, plus ${p.unknown} without a price` : ''}` : 'Nothing required is missing.'}</p></div>`, `${p.page}#buy`, 'Shopping list')
      + tile('', 'Last flight', flights === null ? '<p>Looking…</p>' : f
        ? `<div><b class="hm-big">${dur >= 60 ? `${Math.floor(dur / 60)} min ${dur % 60} s` : `${dur} s`}</b><p>${esc(f.aircraft || 'Aircraft')} · ${when.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</p><p>${flights.length} flight${flights.length > 1 ? 's' : ''} saved on this device</p></div>`
        : '<div><b class="hm-big">No flights yet</b><p>Record one in the Sim or on the Live page.</p></div>', f ? `session.html?id=${encodeURIComponent(f.id)}` : 'fly.html', f ? 'Watch the replay' : 'Fly the first one')
      + tile('', 'Aircraft Lab', `<div class="hm-learn"><span><b>${tried}</b><small>of 20 experiments</small></span><span><b>${right}</b><small>of 34 questions</small></span><span><b>${films}</b><small>videos watched</small></span></div>`, 'project-engine.html', right || tried ? 'Keep learning' : 'Start learning');
  }

  // ---- hero
  function show(first) {
    const h = new Date().getHours();
    $('hmHello').textContent = h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    $('hmName').textContent = cur.name; $('hmLine').textContent = cur.line;
    $('hmDials').innerHTML = cur.dials.map(([l, v, u]) => `<div><small>${l}</small><b>${v}${u ? `<i>${u}</i>` : ''}</b></div>`).join('');
    $('hmFly').href = `fly.html?aircraft=${cur.fly}`; $('hmBuild').href = cur.page;
    for (const b of $('hmPick').children) b.setAttribute('aria-pressed', String(b.dataset.id === cur.id));
    if (!first) { const s = document.querySelector('.hm-say'); s.classList.remove('in'); void s.offsetWidth; s.classList.add('in'); }
    tiles(); dispatchEvent(new CustomEvent('hx-craft', { detail: cur.id }));
  }
  const choose = c => { if (c === cur) return; cur = c; try { localStorage.setItem('hx.home', c.id); } catch {} show(); };
  $('hmPick').innerHTML = CRAFT.map(c => `<button type="button" data-id="${c.id}"><i style="background-position:${(c.pic % 8) / 7 * 100}% ${Math.floor(c.pic / 8) / 8 * 100}%"></i><span>${c.short}</span></button>`).join('');
  $('hmPick').onclick = e => { const b = e.target.closest('button'); if (b) choose(CRAFT.find(c => c.id === b.dataset.id)); };
  $('hmPick').onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const i = (CRAFT.indexOf(cur) + d + 4) % 4; choose(CRAFT[i]); $('hmPick').children[i].focus(); } };
  const I = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  $('hmQuick').innerHTML = [
    ['index.html', 'Live dashboard', '<circle cx="12" cy="12" r="9"/><path d="M4 13h5l3-3 3 3h5"/>'],
    ['project-engine.html', 'Aircraft library', '<path d="M12 3v18M3 11l9-3 9 3M8 20l4-2 4 2"/>'],
    ['schematic.html', 'Schematics', '<rect x="8" y="8" width="8" height="8" rx="1"/><path d="M8 10H3M8 14H3M16 10h5M16 14h5M12 8V3M12 16v5"/>'],
    ['design.html', '3D builder', '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>'],
    ['plan.html', 'Budget', '<path d="M5 20V12M12 20V5M19 20v-11"/><path d="M3 20h18"/>'],
    ['settings.html#bench', 'USB bench', '<path d="M12 21V6M12 3l-3 4h6zM12 16l-5-3v-3M12 14l5-3V8"/>'],
  ].map(([h, t, d]) => `<a href="${h}">${I(d)}<span>${t}</span></a>`).join('');
  show(true);
  Sessions.all().then(l => { flights = l.filter(s => s.frames?.length).sort((a, b) => b.start - a.start); tiles(); }).catch(() => { flights = []; tiles(); });
  addEventListener('pageshow', e => { if (e.persisted) tiles(); });
  window.HxHome = { get craft() { return cur.id; }, progress: id => progress(CRAFT.find(c => c.id === id)) };
})();

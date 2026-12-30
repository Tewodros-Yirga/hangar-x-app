// project-buy.js — the buying checklist inside the Project page (#buy): tap a part
// when you have it (ticked + struck through), progress and money left per section,
// Vector 4 links with stock. Same list as BUYING-CHECKLIST.html in the project folder; ticks
// are saved per device in localStorage 'hangarx.buying' (in the Full backup too).
(() => {
  'use strict';
  const PID = document.body?.dataset?.project || 'q';
  // Sections made from the master parts list (js/parts-master.js); prices and stock from js/shop-prices.js
  const D = HX_BOM.DEVICES;
  const row = it => ({ id: it.id, name: (it.n > 1 ? `${it.n} × ` : '') + it.name, price: HX_BOM.price(it), links: HX_BOM.links(it), own: it.have === 'yes', src: it,
    out: it.shop.length > 0 && it.shop.some(([s]) => !HX_BOM.inStock(s)),
    note: [it.note, it.local && `Where: ${it.local}.`, it.have && it.have !== 'yes' && `You: ${it.have}`, it.ask && `At the shop: ${it.ask}`].filter(Boolean).join(' ') });
  const req = key => ({ title: `${D[key].title}: required`, required: true, items: D[key].items.filter(i => i.need === 'req').map(row) });
  const opt = (title, keys) => ({ title, required: false, items: keys.flatMap(k => D[k].items.filter(i => i.need === 'opt').map(row)) });
  const mine = (typeof HX_PROJECTS !== 'undefined' && HX_PROJECTS[PID]?.page?.buy) || null;   // [{ title, keys }] of a newer project
  const ACTIVE_LIST = mine ? mine.map(({ title, keys }, i) => ({ title, n: i + 1, groups: [...keys.filter(k => D[k].items.some(x => x.need !== 'opt')).map(k => D[k].items.every(x => x.need === 'tool') ? { title: D[k].title, required: true, items: D[k].items.map(row) } : req(k)),
    ...(keys.some(k => D[k].items.some(x => x.need === 'opt')) ? [opt('Optional (each adds a feature)', keys)] : [])] })) : [
    { title: 'Radio link: transmitter + receiver', n: 1, groups: [req('tx'), req('rx'), req('shared'), opt('Optional (it works without them)', ['tx', 'rx', 'shared'])] },
    PID === 'c'
      ? { title: 'Cessna 172 / DA-40', n: 2, groups: [req('plane'), req('pfc'), opt('Optional (each adds a feature)', ['plane', 'pfc'])] }
      : { title: 'The quad and its flight controller', n: 2, groups: [req('quad'), req('fc'), opt('Optional (each adds a feature)', ['quad', 'fc'])] },
    { title: 'Tools', n: 3, groups: [{ title: 'Tools', required: true, items: D.tools.items.map(row) }] },
  ];

  const KEY = PID === 'q' ? 'hangarx.buying' : `hangarx.buying.${PID}`;
  const parseTicks = raw => {
    try {
      const v = JSON.parse(raw || '{}');
      return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    } catch { return {}; }
  };
  let ticks = parseTicks((() => { try { return localStorage.getItem(KEY); } catch { return null; } })());
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(ticks)); } catch { /* storage full */ } };
  // Parts already bought get their tick once; after that the ticks are yours to change
  // (on a device that already had the first list, only the parts added since are ticked)
  const OWNED_VER = '2026-12-29c', OWNED_KEY = KEY + '.owned';
  try {
    const was = localStorage.getItem(OWNED_KEY);
    const ADDED = was === '2026-12-29b' ? ['tx-ends1k'] : ['sh-pcb', 'tx-ends1k'];
    if (was !== OWNED_VER) {
      for (const sec of ACTIVE_LIST) for (const g of sec.groups) for (const it of g.items) if (it.own && !ticks[it.id] && (!was || ADDED.includes(it.id))) ticks[it.id] = Date.now();
      save(); localStorage.setItem(OWNED_KEY, OWNED_VER);
    }
  } catch { /* storage blocked */ }
  const br = v => 'Br ' + (Number.isFinite(v) ? v : 0).toLocaleString('en-US');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let filter = null;   // null = everything, 'bought' = ticked only, 'pending' = not ticked only, 'total' = pending added up

  // Totals: what is still to buy, same parts added together, whatever they are for
  function tallyLines() {
    const left = ACTIVE_LIST.flatMap(s => s.groups.flatMap(g => g.items)).filter(it => !ticks[it.id]).map(it => it.src);
    const all = HX_BOM.tally(left).sort((a, b) => (a.name > b.name) - (a.name < b.name));
    return { must: all.filter(l => l.must), extra: all.filter(l => !l.must) };
  }
  const sumOf = ls => ls.reduce((t, l) => t + l.total, 0);
  function tallyText({ must, extra }) {
    const f = l => `${l.count} x ${l.name}${l.spec ? ` (${l.spec})` : ''}${l.total ? ` = ${br(l.total)}` : ''}${l.stock ? '' : ' [out of stock online]'}`;
    return ['Shopping list', '', ...must.map(f), `Total: ${br(sumOf(must))}`, ...(extra.length ? ['', 'Optional', ...extra.map(f), `Total: ${br(sumOf(extra))}`] : [])].join('\n');
  }
  function renderTally(box, T) {
    const part = (title, lines, open) => {
      if (!lines.length) return;
      const s = el('div', 'buy-sec'), head = el('div', 'buy-head'), sum = el('div', 'buy-sum');
      sum.append(`${lines.length} kinds · `, el('b', null, br(sumOf(lines))));
      head.append(el('h4', null, title), sum); s.append(head);
      const t = el('div', 'tally');
      for (const l of lines) {
        const r = el('div', 'tally-row' + (l.stock ? '' : ' is-out'));
        const mid = el('span', 'tally-txt');
        const nm = el(l.url ? 'a' : 'span', 'tally-name', l.name + (l.url ? ' ↗' : ''));
        if (l.url) { nm.href = l.url; nm.target = '_blank'; nm.rel = 'noopener'; }
        mid.append(nm);
        const bits = [l.spec, l.must && l.count > l.must ? `${l.must} needed + ${l.count - l.must} optional` : ''].filter(Boolean).join(' · ');
        if (bits) mid.append(el('small', null, bits));
        if (!l.stock) mid.append(el('small', 'out', 'out of stock online'));
        const pr = el('span', 'buy-price', l.total ? br(l.total) : '—');
        if (l.total && l.count > 1) pr.append(el('small', null, `${br(l.unit)} each`));
        r.append(el('b', 'tally-n', l.count + ' ×'), mid, pr); t.append(r);
      }
      s.append(t); box.append(s);
    };
    part('Still to buy', T.must); part('Optional extras', T.extra);
    if (!box.children.length) box.append(el('p', 'buy-empty', 'Nothing left to buy. Every part is ticked.'));
  }

  function render() {
    const box = document.getElementById('buyList'); if (!box) return;
    box.textContent = '';
    let allN = 0, allHave = 0, bought = 0, pending = 0;
    for (const sec of ACTIVE_LIST) {
      const s = el('div', 'buy-sec');
      const head = el('div', 'buy-head');
      const h = el('h4'); h.append(el('span', 'buy-n', sec.n + '.'), sec.title);
      const sum = el('div', 'buy-sum');
      head.append(h, sum); s.append(head);
      const bar = el('div', 'buy-bar'); const fill = el('i'); bar.append(fill); s.append(bar);
      let need = 0, have = 0, n = 0, nHave = 0;
      for (const g of sec.groups) {
        const ul = el('ul', 'buy-items');
        for (const { id, name, price, note, links, out } of g.items) {
          const done = !!ticks[id];
          if (g.required) { n++; need += price; if (done) { nHave++; have += price; } }
          if (done) bought++; else pending++;
          if (filter && filter !== 'total' && (filter === 'bought') !== done) continue;
          const li = el('li', done ? 'done' : '');
          const lab = el('label');
          const cb = el('input'); cb.type = 'checkbox'; cb.checked = done;
          cb.onchange = () => { if (cb.checked) ticks[id] = Date.now(); else delete ticks[id]; save(); render(); };
          const txt = el('span', 'buy-txt');
          const nameRow = el('span', 'buy-name-row');
          nameRow.append(el('span', 'buy-name', name));
          if (note) {
            const ib = el('button', 'info-btn', 'i');
            ib.type = 'button';
            ib.dataset.infoTitle = name;
            ib.dataset.infoBody = note;
            ib.setAttribute('aria-label', `Details for ${name}`);
            nameRow.append(ib);
          }
          txt.append(nameRow);
          if (links.length) {
            const rowEl = el('span', 'buy-links');
            for (const l of links) {
              const a = el('a', l.stock ? null : 'out', `${l.label} ↗`); a.href = l.url; a.target = '_blank'; a.rel = 'noopener';
              if (!l.stock) a.append(el('small', null, 'out of stock'));
              rowEl.append(a);
            }
            txt.append(rowEl);
          }
          if (out && !done) li.classList.add('is-out');
          lab.append(cb, txt, el('span', 'buy-price', price ? br(price) : '—'));
          li.append(lab); ul.append(li);
        }
        if (ul.children.length) s.append(el('div', 'buy-group', g.title), ul);
      }
      allN += n; allHave += nHave;
      sum.innerHTML = `Required <b>${nHave} / ${n}</b> · left <b>${br(need - have)}</b> of ${br(need)}`;
      fill.style.width = (n ? 100 * nHave / n : 0) + '%';
      if (!filter || s.querySelector('li')) box.append(s);
    }
    const T = tallyLines();
    if (filter === 'total') { box.textContent = ''; renderTally(box, T); }
    else if (!box.children.length) box.append(el('p', 'buy-empty', filter === 'bought' ? 'Nothing ticked yet. Tap a part when you have it.' : 'Nothing left to buy. Every part is ticked.'));
    for (const b of document.querySelectorAll('[data-buy-filter]')) {
      b.setAttribute('aria-pressed', String(b.dataset.buyFilter === filter));
      b.querySelector('i').textContent = { bought, pending, total: T.must.length + T.extra.length }[b.dataset.buyFilter];
    }
    const all = document.getElementById('buyAll'); if (all) all.hidden = !filter;
    const copy = document.getElementById('buyCopy'); if (copy) copy.hidden = filter !== 'total';
    const chk = document.getElementById('buyChecked'); if (chk) chk.textContent = `Vector 4 prices and stock read on ${HX_SHOP.checked}. Check them at the counter.`;
    const pill = document.getElementById('buyCount'); if (pill) pill.textContent = `${allHave} / ${allN} required`;
  }

  function wire() {
    const all = document.getElementById('buyAll'), clear = document.getElementById('buyClear');
    const setFilter = f => { filter = f; render(); const b = document.getElementById('pdBody'); if (b) b.scrollTop = 0; };
    if (all) all.onclick = () => setFilter(null);
    const copy = document.getElementById('buyCopy');
    if (copy) copy.onclick = async () => {
      try { await navigator.clipboard.writeText(tallyText(tallyLines())); UI.toast('Shopping list copied', 2200, { icon: 'check' }); }
      catch { UI.toast('Could not copy: this browser blocks it here.'); }
    };
    // The Bought / Pending / Totals buttons sit in the panel's title bar (project.js); tapping the active one shows everything again
    document.addEventListener('click', e => { const b = e.target.closest('[data-buy-filter]'); if (b) setFilter(filter === b.dataset.buyFilter ? null : b.dataset.buyFilter); });
    window.__buyRender = render;
    if (clear) clear.onclick = async () => {
      const ok = await UI.confirm({ title: 'Untick every part?', message: 'Clears all ticks in the buying checklist on this device.', confirmText: 'Untick all', danger: true });
      if (ok) { ticks = {}; save(); render(); }
    };
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
  addEventListener('storage', e => { if (e.key === KEY) { ticks = parseTicks(e.newValue); render(); } });
})();

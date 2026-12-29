// project-buy.js — the buying checklist inside the Project page (#buy): tap a part
// when you have it (ticked + struck through), progress and money left per section,
// Vector 4 links with stock. Same list as BUYING-CHECKLIST.html in the project folder; ticks
// are saved per device in localStorage 'hangarx.buying' (in the Full backup too).
(() => {
  'use strict';
  const PID = document.body?.dataset?.project === 'c' ? 'c' : 'q';
  // Sections made from the master parts list (js/parts-master.js); prices and stock from js/shop-prices.js
  const D = HX_BOM.DEVICES;
  const row = it => ({ id: it.id, name: (it.n > 1 ? `${it.n} × ` : '') + it.name, price: HX_BOM.price(it), links: HX_BOM.links(it), own: it.have === 'yes',
    out: it.shop.length > 0 && it.shop.some(([s]) => !HX_BOM.inStock(s)),
    note: [it.note, it.local && `Where: ${it.local}.`, it.have && it.have !== 'yes' && `You: ${it.have}`, it.ask && `At the shop: ${it.ask}`].filter(Boolean).join(' ') });
  const req = key => ({ title: `${D[key].title}: required`, required: true, items: D[key].items.filter(i => i.need === 'req').map(row) });
  const opt = (title, keys) => ({ title, required: false, items: keys.flatMap(k => D[k].items.filter(i => i.need === 'opt').map(row)) });
  const ACTIVE_LIST = [
    { title: 'Radio link: transmitter + receiver', n: 1, groups: [req('tx'), req('rx'), req('shared'), opt('Optional (it works without them)', ['tx', 'rx', 'shared'])] },
    PID === 'c'
      ? { title: 'Cessna 172 / DA-40', n: 2, groups: [req('plane'), req('pfc'), opt('Optional (each adds a feature)', ['plane', 'pfc'])] }
      : { title: 'The quad and its flight controller', n: 2, groups: [req('quad'), req('fc'), opt('Optional (each adds a feature)', ['quad', 'fc'])] },
    { title: 'Tools', n: 3, groups: [{ title: 'Tools', required: true, items: D.tools.items.map(row) }] },
  ];

  const KEY = PID === 'c' ? 'hangarx.buying.c' : 'hangarx.buying';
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
  const OWNED_VER = '2026-12-29b', OWNED_KEY = KEY + '.owned', ADDED = ['sh-pcb'];
  try {
    const was = localStorage.getItem(OWNED_KEY);
    if (was !== OWNED_VER) {
      for (const sec of ACTIVE_LIST) for (const g of sec.groups) for (const it of g.items) if (it.own && !ticks[it.id] && (!was || ADDED.includes(it.id))) ticks[it.id] = Date.now();
      save(); localStorage.setItem(OWNED_KEY, OWNED_VER);
    }
  } catch { /* storage blocked */ }
  const br = v => 'Br ' + (Number.isFinite(v) ? v : 0).toLocaleString('en-US');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let filter = null;   // null = everything, 'bought' = ticked only, 'pending' = not ticked only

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
          if (filter && (filter === 'bought') !== done) continue;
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
    if (!box.children.length) box.append(el('p', 'buy-empty', filter === 'bought' ? 'Nothing ticked yet. Tap a part when you have it.' : 'Nothing left to buy. Every part is ticked.'));
    for (const b of document.querySelectorAll('[data-buy-filter]')) {
      b.setAttribute('aria-pressed', String(b.dataset.buyFilter === filter));
      b.querySelector('i').textContent = b.dataset.buyFilter === 'bought' ? bought : pending;
    }
    const all = document.getElementById('buyAll'); if (all) all.hidden = !filter;
    const chk = document.getElementById('buyChecked'); if (chk) chk.textContent = `Vector 4 prices and stock read on ${HX_SHOP.checked}. Check them at the counter.`;
    const pill = document.getElementById('buyCount'); if (pill) pill.textContent = `${allHave} / ${allN} required`;
  }

  function wire() {
    const all = document.getElementById('buyAll'), clear = document.getElementById('buyClear');
    const setFilter = f => { filter = f; render(); const b = document.getElementById('pdBody'); if (b) b.scrollTop = 0; };
    if (all) all.onclick = () => setFilter(null);
    // The Bought / Pending buttons sit in the panel's title bar (project.js); tapping the active one shows everything again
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

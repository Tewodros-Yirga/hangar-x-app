// lab-pop.js — long blocks of the Aircraft Lab open in a window instead of filling the page.
// labPop(node, { title }) moves a block into a window and puts it back when that closes.
// A <section data-pop="one line"> becomes a small card that opens its own content.
(() => {
  const back = new Map();
  window.labPop = (node, { title, buttons, wide = true, origin } = {}) => {
    clearTimeout(back.get(node)?.timer);
    const home = back.get(node)?.home || { parent: node.parentNode, next: node.nextSibling };
    back.set(node, { home });
    return UI.modal({ title, origin, side: 'center', buttons: buttons || [{ label: 'Close', primary: true }], build(api) {
      api.body.closest('.modal').classList.add('lab-modal', ...(wide ? ['wide'] : []));
      api.body.append(node); node.hidden = false;
      // a link that shows something on the page: out of the way first
      api.body.addEventListener('click', e => { if (e.target.closest('a[href^="#"], [data-fleet], [data-ws-open], [data-eb-step], [data-open-part], [data-open-family], [data-ph-open]')) api.close(); });
      if (matchMedia('(pointer: coarse)').matches) setTimeout(() => { if (document.activeElement?.tagName === 'INPUT') document.activeElement.blur(); }, 20);   // no keyboard until asked for
    } }).then(v => {
      back.get(node).timer = setTimeout(() => { node.hidden = true; home.parent.insertBefore(node, home.next); back.delete(node); }, 190);   // after the closing movement
      return v;
    });
  };
  const open = sec => labPop(sec._box, { title: sec.querySelector('h3').textContent, origin: sec });
  for (const sec of document.querySelectorAll('section[data-pop]')) {
    const box = document.createElement('div'), head = sec.querySelector('.dz-card-head'); box.className = 'pop-box'; box.hidden = true;
    while (head.nextSibling) box.append(head.nextSibling);
    sec.classList.add('pop-card'); sec._box = box;
    const p = document.createElement('p'); p.textContent = sec.dataset.pop;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm primary'; b.textContent = 'Open'; b.setAttribute('aria-label', `Open: ${head.querySelector('h3').textContent}`);
    sec.append(p, b, box);
    sec.addEventListener('click', e => { if (!e.target.closest('a')) open(sec); });
  }
  const at = hash => { const s = hash.length > 1 && document.getElementById(decodeURIComponent(hash.slice(1))); if (s && s._box && s._box.hidden) setTimeout(() => open(s), 60); };
  document.addEventListener('click', e => { const a = e.target.closest?.('a[href^="#"]'); if (a) at(a.getAttribute('href')); });
  addEventListener('load', () => at(location.hash));
  addEventListener('beforeprint', () => document.querySelectorAll('.pop-box').forEach(b => { b.hidden = false; }));
  addEventListener('afterprint', () => document.querySelectorAll('section > .pop-box').forEach(b => { b.hidden = true; }));
})();

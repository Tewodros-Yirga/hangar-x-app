// lab-chapters.js — the Aircraft Lab is long, so it is split into eight chapters. Only one is on the page at a time.
// labShow('jet3d') opens the chapter that holds that section; every #link does the same.
(() => {
  const CH = [
    ['planes', 'Aircraft', '65 aircraft in 3D', 'c172', { fleet: 'Library', plane3d: 'Take one apart' }],
    ['build', 'Build one', 'From a flat table to the first flight', '', { build3d: 'Watch it grow', workshop3d: 'Workshop', wing3d: 'Wing', roadmap: 'Your road', safety: 'Safety' }],
    ['engines', 'Engines', 'Piston, turboprop and jet, cut open', '', { engine3d: 'Piston engine', jet3d: 'Jet engine', ebuild3d: 'Build an engine' }],
    ['parts', 'Every part', '43 parts, moving', '', { parts3d: 'Parts' }],
    ['fly', 'How it flies', 'Ten experiments and a wind tunnel', '', { physics: 'Experiments', tunnel3d: 'Wind tunnel', lab: 'Numbers', quiz: 'Test yourself' }],
    ['systems', 'Systems', 'Hydraulics, pressure, ice, radio beams, fire', '', { syslab: 'Bigger aircraft', navlab: 'Finding the way', systems: 'Break a system', avionicsBus: 'Screens and sensors' }],
    ['space', 'Helicopter, space', 'Rotor head, rocket, satellite', '', { heli3d: 'Helicopter', space3d: 'Rocket, satellite', compareAll: 'Compare' }],
    ['watch', 'Videos, library', 'See it done, read more', '', { videos: 'Videos', library: 'Library' }],
  ];
  const nav = document.getElementById('toc'), page = document.getElementById('projMain'), box = k => page.querySelector(`.lab-ch[data-ch="${k}"]`);
  nav.innerHTML = `<div class="ch-row">${CH.map(([k, n, , , s]) => `<a href="#${k === 'planes' ? 'overview' : Object.keys(s)[0]}" data-to="${k}">${n}</a>`).join('')}<span class="spacer"></span><button class="btn" id="printBtn" type="button">Print</button></div><div class="ch-sub" id="chSub"></div>`;
  document.getElementById('chTiles').innerHTML = CH.slice(1).map(([k, n, d, , s], i) => `<a class="ch-tile" href="#${Object.keys(s)[0]}"><i>${i + 2}</i><b>${n}</b><small>${d}</small></a>`).join('');
  let now = '';
  function open(k) {
    if (now === k) return; now = k;
    for (const c of CH) box(c[0]).hidden = c[0] !== k;
    nav.querySelectorAll('[data-to]').forEach(a => { const on = a.dataset.to === k; a.toggleAttribute('aria-current', on); if (on) { const r = a.parentElement; r.scrollLeft = a.offsetLeft - r.clientWidth / 2 + a.offsetWidth / 2; } });
    const s = Object.entries(CH.find(c => c[0] === k)[4]); document.getElementById('chSub').innerHTML = s.length > 1 ? s.map(([id, n]) => `<a href="#${id}">${n}</a>`).join('') : '';
  }
  // returns true when the section exists on this page
  window.labShow = id => { const el = document.getElementById(id), c = el?.closest('.lab-ch'); if (!c) return false; open(c.dataset.ch); return true; };
  const go = () => {
    const id = decodeURIComponent(location.hash.slice(1)); if (/^part-\d+$/.test(id)) { labShow('parts3d'); return document.getElementById('parts3d').scrollIntoView(); }
    if (!id) return open('planes'); if (!labShow(id)) { if (!now) open(document.getElementById(id) ? 'watch' : 'planes'); return; }
    const el = document.getElementById(id); if (el.closest('.lab-ch').querySelector('section') === el) page.scrollTo(0, 0); else el.scrollIntoView();
  };
  nav.addEventListener('click', e => { const a = e.target.closest('a'); if (a && a.hash === location.hash) { e.preventDefault(); go(); } });
  addEventListener('hashchange', go); go(); addEventListener('load', go);
  addEventListener('beforeprint', () => { for (const c of CH) box(c[0]).hidden = false; });
  addEventListener('afterprint', () => { const k = now; now = ''; open(k); });
})();

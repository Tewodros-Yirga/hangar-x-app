// workspace.js — the Design section's switcher: one button that says where you are and opens a window with every
// workspace as a picture card (guides, tools, learning). It takes the place of the nine-word menu that is in the
// page's HTML; without JavaScript that menu simply stays.
(() => {
  'use strict';
  const bar = document.querySelector('.dz-modes'); if (!bar || !window.document.body) return;
  const cur = [...bar.querySelectorAll('[aria-selected="true"]')].map(a => (a.getAttribute('href') || location.pathname).split('/').pop())[0] || location.pathname.split('/').pop();
  const S = d => `<svg viewBox="0 0 48 30" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  // the four builds have their picture on the aircraft sheet (img/fleet.webp: the last four, 8 in a row, 9 rows)
  const pic = i => `<i class="ws-pic" style="background-position:${(i % 8) / 7 * 100}% ${Math.floor(i / 8) / 8 * 100}%"></i>`;
  const WS = [
    ['Build it: complete guides', 'ws-big', [
      ['project-q.html', 'Quadcopter', 'F450 frame + your own radio', pic(65), 'hangarx.project'],
      ['project-c.html', 'Cessna 172 and DA-40', 'Foam-board planes, same radio', pic(66), 'hangarx.project.c'],
      ['project-q400.html', 'Dash 8 Q400', 'Two motors: the second plane', pic(68), 'hangarx.project.q400'],
      ['project-lora.html', 'LoRa experiment', 'A transmitter and a receiver, far apart', `<i class="ws-art">${S('<path d="M10 25V11m0 0-3-4m3 4 3-4M38 25V11m0 0-3-4m3 4 3-4"/><path d="M16 12c5-5 11-5 16 0M19 16c3-3 7-3 10 0" stroke="#f1ab15"/><path d="M6 25h8M34 25h8"/>')}</i>`, 'hangarx.project.lora'],
    ]],
    ['Design tools', '', [
      ['design.html', '3D builder', 'Shapes, weight and balance', `<i class="ws-art">${S('<path d="M24 4 38 11v9l-14 7-14-7v-9z"/><path d="M10 11l14 7 14-7M24 18v9" stroke="#f1ab15"/>')}</i>`],
      ['schematic.html', 'Schematic', 'Wiring with a built-in check', `<i class="ws-art">${S('<rect x="17" y="8" width="14" height="14" rx="1.5"/><path d="M17 12H8v-6M17 18H6M31 12h10M31 18h6v7" stroke="#f1ab15"/><circle cx="8" cy="5" r="1.4"/><circle cx="42" cy="12" r="1.4"/>')}</i>`],
      ['sketch.html', 'Sketch', 'True-size cut plans', `<i class="ws-art">${S('<path d="M7 18c8-9 24-9 34-2-10 4-26 6-34 2z"/><path d="M7 25h34M7 23v4M41 23v4" stroke="#f1ab15"/>')}</i>`],
      ['plan.html', 'Budget', 'What to buy, and when', `<i class="ws-art">${S('<path d="M8 25V15h6v10M21 25V9h6v16M34 25V5h6v20"/><path d="M6 25h36" stroke="#f1ab15"/>')}</i>`],
    ]],
    ['Learn', 'wide', [
      ['project-engine.html', 'Aircraft Lab', '65 real aircraft, engines, systems and experiments in 3D', pic(1)],
    ]],
  ];
  const all = WS.flatMap(g => g[2]), here = all.find(x => x[0] === cur) || (cur === 'project.html' ? all[0] : null);
  const steps = key => { try { return Object.keys(JSON.parse(localStorage.getItem(key))?.done || {}).filter(k => k.startsWith('s:')).length; } catch { return 0; } };

  const b = document.createElement('button');
  b.type = 'button'; b.className = 'ws-btn'; b.setAttribute('aria-haspopup', 'dialog');
  b.innerHTML = `<svg viewBox="0 0 18 18" width="18" height="18" fill="currentColor" aria-hidden="true"><rect x="1" y="1" width="7" height="7" rx="1.6"/><rect x="10" y="1" width="7" height="7" rx="1.6"/><rect x="1" y="10" width="7" height="7" rx="1.6"/><rect x="10" y="10" width="7" height="7" rx="1.6"/></svg><span><small>Workspace</small><b>${here ? here[1] : 'Choose'}</b></span><svg class="ws-v" viewBox="0 0 12 8" width="12" height="8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M1 1.5 6 6.5 11 1.5"/></svg>`;
  bar.removeAttribute('role'); bar.removeAttribute('aria-label'); bar.className = 'ws-bar'; bar.replaceChildren(b);

  b.onclick = () => UI.modal({ title: 'Where to?', side: 'center', buttons: [{ label: 'Close' }], build(api) {
    api.body.closest('.modal').classList.add('ws-modal');
    api.body.innerHTML = WS.map(([t, cls, list]) => `<section class="ws-sec"><h3>${t}</h3><div class="ws-grid ${cls}">${list.map(([href, name, line, art, key]) => {
      const n = key ? steps(key) : 0;
      return `<a class="ws-card" href="${href}"${href === here?.[0] ? ' aria-current="page"' : ''}>${art}<span><b>${name}</b><small>${line}</small>${n ? `<em>${n} build step${n > 1 ? 's' : ''} done</em>` : ''}</span></a>`;
    }).join('')}</div></section>`).join('');
    setTimeout(() => { const m = api.body.closest('.modal'); m.querySelector('[aria-current], .ws-card')?.focus({ preventScroll: true }); m.scrollTop = 0; }, 60);
  } });
})();

// Hangar-X look and feel: ambient aviation/electronics backdrop, a systems-check
// boot screen once per session, a radar "ping" on taps, and a glow that follows
// the pointer over cards. Pure decoration: nothing here touches app data, and it
// all switches off for "reduced motion" and pauses while the tab is hidden.
(() => {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const body = document.body;
  if (!body) return;
  // Full-screen tools (3D, schematic, sketch editors, the simulator) cover the page:
  // no backdrop there, it would only cost frames.
  const busy = body.classList.contains('fly-page') || /(?:design|schematic|sketch)\.html$/.test(location.pathname);

  // Top view of a high-wing single (nose up), 100 x 100.
  const PLANE = 'M50 6C53 6 54 12 54 20L54 34 94 38 94 44 54 46 53 70 66 74 66 79 52 80 50 88 48 80 34 79 34 74 47 70 46 46 6 44 6 38 46 34 46 20C46 12 47 6 50 6Z';

  // Top view of a swept-wing jet (nose up), 100 x 100.
  const JET = 'M50 3C53 3 54 9 54 17L54 37 93 58 93 64 54 54 53 77 67 87 67 92 50 88 33 92 33 87 47 77 46 54 7 64 7 58 46 37 46 17C46 9 47 3 50 3Z';
  // Jets crossing the sky at different heights (size) and speeds, each with two
  // contrails fading behind it: [lane path, seconds per crossing, start offset, size]
  const LANES = [
    ['M-260 170 L1860 80', 34, -6, 0.3],
    ['M1860 640 L-260 430', 48, -30, 0.24],
    ['M-260 560 Q800 300 1860 330', 60, -14, 0.17],
    ['M260 1060 L1500 -160', 40, -22, 0.21],
  ];
  const jets = reduce ? '' : LANES.map(([d, dur, begin, sc], i) => `
        <path id="fxLane${i}" class="fx-lane" d="${d}" fill="none" />
        <g class="fx-jet" style="--jo:${(0.55 + sc).toFixed(2)}">
          <rect x="${-320 * sc * 3.3}" y="-3.4" width="${320 * sc * 3.3}" height="1.5" rx=".75" fill="url(#fxTrail)" />
          <rect x="${-320 * sc * 3.3}" y="1.9" width="${320 * sc * 3.3}" height="1.5" rx=".75" fill="url(#fxTrail)" />
          <g transform="rotate(90) scale(${sc}) translate(-50 -50)"><path d="${JET}" /></g>
          <animateMotion dur="${dur}s" begin="${begin}s" repeatCount="indefinite" rotate="auto"><mpath href="#fxLane${i}" /></animateMotion>
        </g>`).join('');

  // ---------- Ambient backdrop: radar sweep, flight path with a plane, jets, watermark ----------
  if (!busy) {
    const fx = document.createElement('div');
    fx.className = 'fx-sky';
    fx.setAttribute('aria-hidden', 'true');
    fx.innerHTML = `
      <div class="fx-radar"><i class="fx-sweep"></i></div>
      <svg class="fx-route" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="fxTrail" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0" /><stop offset=".75" stop-color="#fff" stop-opacity=".22" /><stop offset="1" stop-color="#fff" stop-opacity=".5" /></linearGradient>
          <radialGradient id="fxCloud"><stop offset="0" stop-color="#fff" stop-opacity=".07" /><stop offset="1" stop-color="#fff" stop-opacity="0" /></radialGradient>
        </defs>
        <ellipse class="fx-cloud" cx="520" cy="150" rx="230" ry="60" fill="url(#fxCloud)" />
        <ellipse class="fx-cloud" cx="1180" cy="470" rx="280" ry="70" fill="url(#fxCloud)" />
        <ellipse class="fx-cloud" cx="760" cy="380" rx="200" ry="50" fill="url(#fxCloud)" />
        ${jets}
        <path id="fxRoute" d="M-80 760 C 320 520, 620 820, 960 460 S 1500 160, 1700 260" fill="none" />
        <circle cx="960" cy="460" r="5" /><circle cx="320" cy="618" r="4" /><circle cx="1380" cy="236" r="4" />
        <g class="fx-ac"><g transform="rotate(90) translate(-11 -11) scale(.22)"><path d="${PLANE}" /></g>
          ${reduce ? '' : '<animateMotion dur="46s" repeatCount="indefinite" rotate="auto"><mpath href="#fxRoute" /></animateMotion>'}
        </g>
      </svg>
      <svg class="fx-mark" viewBox="0 0 100 100"><path d="${PLANE}" /></svg>`;
    body.prepend(fx);
    const route = fx.querySelector('.fx-route');
    document.addEventListener('visibilitychange', () => {
      if (!route.pauseAnimations) return;
      document.hidden ? route.pauseAnimations() : route.unpauseAnimations();
    });
  }

  // ---------- Boot screen: once per browser session ----------
  let seen = false;
  try { seen = sessionStorage.getItem('hx.boot') === '1'; sessionStorage.setItem('hx.boot', '1'); } catch { seen = true; }
  if (!seen && !reduce) {
    const boot = document.createElement('div');
    boot.className = 'fx-boot';
    boot.setAttribute('aria-hidden', 'true');
    const checks = ['POWER', 'IMU', 'RADIO LINK', 'GPS', 'TELEMETRY'];
    boot.innerHTML = `
      <div class="fx-boot-box">
        <div class="fx-boot-ai"><div class="fx-boot-ball"><i></i></div><svg viewBox="0 0 100 100"><path d="M22 50h18l6 6M78 50H60l-6 6" /><circle cx="50" cy="50" r="2.6" /></svg></div>
        <div class="fx-boot-horizon"><i></i></div>
        <div class="fx-boot-name">HANGAR<b>-X</b></div>
        <div class="fx-boot-sub">SYSTEMS CHECK</div>
        <ul>${checks.map((c, i) => `<li style="--d:${120 + i * 110}ms"><span>${c}</span><b>OK</b></li>`).join('')}</ul>
        <div class="fx-boot-bar"><i></i></div>
      </div>`;
    body.appendChild(boot);
    const done = () => { boot.classList.add('out'); setTimeout(() => boot.remove(), 380); };
    boot.addEventListener('pointerdown', done, { once: true });
    setTimeout(done, 1050);
  }

  if (reduce) return;

  // ---------- Panels rise in as they scroll into view; dashboard numbers count up ----------
  // Only what the page shows in its first moments: content re-drawn later (a ticked
  // box, a new value) just changes, it doesn't replay the effect.
  const REVEAL = '.card, .hub-card, .proj-device, .kpi, .pcard, .proj-sheet, .proj-panel, .bitem';
  const counted = new WeakSet();
  const countUp = el => {
    if (counted.has(el)) return;
    counted.add(el);
    const text = el.textContent, m = text.match(/\d[\d,]*(\.\d+)?/);
    if (!m) return;
    const target = parseFloat(m[0].replace(/,/g, '')), dec = m[1] ? m[1].length - 1 : 0, comma = m[0].includes(',');
    if (!(target > 0)) return;
    const fmt = v => comma ? v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : v.toFixed(dec);
    const t0 = performance.now(), dur = 700;
    let last = text;
    const step = now => {
      if (el.textContent !== last) return;                 // the app changed it meanwhile: leave it
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      last = text.slice(0, m.index) + fmt(target * e) + text.slice(m.index + m[0].length);
      el.textContent = k < 1 ? last : text;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const seen0 = new WeakSet();
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    let i = 0;
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      io.unobserve(en.target);
      en.target.style.setProperty('--rv-d', `${Math.min(i++, 6) * 45}ms`);
      en.target.classList.add('in');
      en.target.querySelectorAll('.kpi-value').forEach(countUp);
      if (en.target.matches('.kpi-value')) countUp(en.target);
    }
  }, { rootMargin: '0px 0px -40px 0px' }) : null;
  const scan = () => {
    if (!io) return;
    const H = innerHeight;
    for (const el of document.querySelectorAll(REVEAL)) {
      if (seen0.has(el) || el.closest('.modal, .modal-backdrop, .proj-drawer-back, .p3d-modal, .fly-page') || el.parentElement?.closest('.fx-rv')) continue;
      seen0.add(el);
      const r = el.getBoundingClientRect();
      if (!r.width) continue;                                 // hidden right now
      if (r.top < H - 20) { el.querySelectorAll('.kpi-value').forEach(countUp); continue; }   // already on screen
      el.classList.add('fx-rv');
      io.observe(el);
    }
  };
  if (!busy) { setTimeout(scan, 250); setTimeout(scan, 1400); }

  // ---------- Radar ping where a control is pressed ----------
  const TAP = 'button, .btn, a[href], [role="button"], .seg-btn, summary, label.toggle';
  document.addEventListener('pointerdown', e => {
    const t = e.target.closest && e.target.closest(TAP);
    if (!t || t.closest('.fly-pad, .fly-scene, canvas')) return;
    const p = document.createElement('i');
    p.className = 'fx-ping';
    p.style.left = `${e.clientX}px`;
    p.style.top = `${e.clientY}px`;
    document.body.appendChild(p);
    p.addEventListener('animationend', () => p.remove(), { once: true });
  }, { passive: true });

  // ---------- Glow that follows the pointer over cards ----------
  const GLOW = '.hub-card, .proj-device, .kpi, .card, .pcard, .proj-sheet';
  let host = null, raf = 0, lx = 0, ly = 0;
  const paint = () => {
    raf = 0;
    if (!host) return;
    const r = host.getBoundingClientRect();
    host.style.setProperty('--mx', `${lx - r.left}px`);
    host.style.setProperty('--my', `${ly - r.top}px`);
  };
  document.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const h = e.target.closest && e.target.closest(GLOW);
    if (h !== host) {
      if (host) host.classList.remove('fx-lit');
      host = h;
      if (host) {
        if (!host.querySelector(':scope > .fx-glow')) {
          if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
          const g = document.createElement('i');
          g.className = 'fx-glow';
          host.appendChild(g);
        }
        host.classList.add('fx-lit');
      }
    }
    lx = e.clientX; ly = e.clientY;
    if (host && !raf) raf = requestAnimationFrame(paint);
  }, { passive: true });
})();

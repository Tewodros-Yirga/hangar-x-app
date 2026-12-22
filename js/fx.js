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

  // Top views, nose up, 100 x 100.
  const JET = 'M50 3C53 3 54 9 54 17L54 37 93 58 93 64 54 54 53 77 67 87 67 92 50 88 33 92 33 87 47 77 46 54 7 64 7 58 46 37 46 17C46 9 47 3 50 3Z';
  const BIZ = 'M50 8C52 8 53 13 53 20L53 44 80 56 80 61 53 56 53 74 63 84 63 88 50 86 37 88 37 84 47 74 47 56 20 61 20 56 47 44 47 20C47 13 48 8 50 8Z';
  const LOW = 'M50 10C53 10 54 15 54 24L54 40 92 42 92 48 54 50 53 76 51 78 64 78 64 83 36 83 36 78 49 78 47 76 46 50 8 48 8 42 46 40 46 24C46 15 47 10 50 10Z';
  const HELI_BODY = 'M50 30C56 30 58 38 58 46 58 56 54 62 51 64L51 92 58 92 58 95 42 95 42 92 49 92 49 64C46 62 42 56 42 46 42 38 44 30 50 30Z';
  // Aircraft types in the backdrop traffic: shape, size range (px), seconds per
  // crossing, contrails, how often it shows up.
  const TYPES = [
    { k: 'jet huge', d: JET, size: [170, 360], dur: [26, 42], trail: 2, w: 2 },
    { k: 'jet big', d: JET, size: [80, 150], dur: [22, 36], trail: 2, w: 4 },
    { k: 'jet', d: JET, size: [36, 74], dur: [22, 40], trail: 2, w: 5 },
    { k: 'jet hi', d: JET, size: [10, 22], dur: [40, 70], trail: 2, w: 6 },
    { k: 'biz', d: BIZ, size: [22, 40], dur: [18, 30], trail: 2, w: 2 },
    { k: 'prop', d: PLANE, size: [16, 70], dur: [30, 56], trail: 0, w: 4 },
    { k: 'prop low', d: LOW, size: [20, 32], dur: [30, 48], trail: 0, w: 3 },
    { k: 'heli', d: HELI_BODY, size: [24, 80], dur: [44, 64], trail: 0, w: 1, rotor: true },
    { k: 'quad', size: [16, 24], dur: [40, 60], trail: 0, w: 1, quad: true },
  ];
  const pickType = () => { let r = Math.random() * TYPES.reduce((a, t) => a + t.w, 0); for (const t of TYPES) if ((r -= t.w) < 0) return t; return TYPES[0]; };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const shape = t => t.quad
    ? '<svg viewBox="0 0 100 100"><path class="q" d="M24 24L76 76M76 24L24 76" /><circle cx="24" cy="24" r="17" /><circle cx="76" cy="24" r="17" /><circle cx="24" cy="76" r="17" /><circle cx="76" cy="76" r="17" /><rect x="40" y="40" width="20" height="20" rx="4" /></svg>'
    : `<svg viewBox="0 0 100 100"><path d="${t.d}" />${t.rotor ? '<g class="fx-rotor"><path d="M50 8L50 92M8 50L92 50" /></g>' : ''}</svg>`;

  // A faint printed-circuit board: one generated tile repeated over the page.
  const pcbTile = (() => {
    const T = 260, out = [];
    const tr = d => out.push(`<path d="${d}" />`);
    tr('M0 40H70L95 65H170L190 45H260'); tr('M0 120H40L60 140V200L80 220H140'); tr('M130 0V30L150 50V100L170 120H260');
    tr('M210 260V210L230 190V150'); tr('M20 260V230L45 205H95'); tr('M260 90H215L200 105V170'); tr('M100 260V240L120 220');
    out.push('<rect class="ic" x="150" y="160" width="44" height="30" rx="2" />');
    for (let i = 0; i < 5; i++) out.push(`<path class="pin" d="M${154 + i * 9} 160V154M${154 + i * 9} 190V196" />`);
    for (const [x, y] of [[70, 40], [170, 65], [60, 140], [140, 220], [150, 50], [230, 150], [95, 205], [200, 170], [120, 220], [215, 90]]) out.push(`<circle cx="${x}" cy="${y}" r="3.2" />`);
    for (const [x, y] of [[30, 80], [110, 110], [240, 30], [40, 180], [190, 240]]) out.push(`<circle class="via" cx="${x}" cy="${y}" r="1.8" />`);
    return `<pattern id="fxPcb" width="${T}" height="${T}" patternUnits="userSpaceOnUse">${out.join('')}</pattern>`;
  })();
  // Signals running along a few long traces.
  const BUS = ['M-20 210H380L430 260H760L800 220H1180L1230 270H1620', 'M-20 690H260L320 630H640L690 680H1040L1090 630H1620',
    'M300 -20V140L350 190V420', 'M1310 920V760L1260 710V470', 'M-20 430H140L190 480H470'];

  // A small pilot with a transmitter, flying a little model above them.
  const pilotKind = /project-q/.test(location.pathname) ? 'quad' : 'plane';
  const pilotSvg = (kind, n = 0, dur = 10) => `<svg class="fx-pilot" viewBox="0 0 240 280">
      ${n ? '' : `<defs>
        <radialGradient id="fxSkin" cx=".38" cy=".35" r=".75"><stop offset="0" stop-color="#f3d6bb" /><stop offset=".6" stop-color="#c99872" /><stop offset="1" stop-color="#7d553a" /></radialGradient>
        <linearGradient id="fxJacket" x1="0" x2="1"><stop offset="0" stop-color="#4b515c" /><stop offset=".45" stop-color="#2b3038" /><stop offset="1" stop-color="#121418" /></linearGradient>
        <linearGradient id="fxPants" x1="0" x2="1"><stop offset="0" stop-color="#3a3e46" /><stop offset="1" stop-color="#101216" /></linearGradient>
        <linearGradient id="fxCap" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#ffd56a" /><stop offset=".55" stop-color="#f1ab15" /><stop offset="1" stop-color="#8f6207" /></linearGradient>
        <linearGradient id="fxTxBox" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#454952" /><stop offset="1" stop-color="#0e0f12" /></linearGradient>
        <radialGradient id="fxShadow"><stop offset="0" stop-color="#000" stop-opacity=".55" /><stop offset="1" stop-color="#000" stop-opacity="0" /></radialGradient>
      </defs>`}
      <path class="fx-orbit" d="M120 34m-92 0a92 20 0 1 0 184 0a92 20 0 1 0 -184 0" />
      <path id="fxOrbit${n}" d="M120 34m-92 0a92 20 0 1 0 184 0a92 20 0 1 0 -184 0" fill="none" />
      <g class="fx-model">${kind === 'quad'
        ? '<g transform="translate(-11 -11) scale(.22)"><path class="q" d="M24 24L76 76M76 24L24 76" /><circle cx="24" cy="24" r="17" /><circle cx="76" cy="24" r="17" /><circle cx="24" cy="76" r="17" /><circle cx="76" cy="76" r="17" /></g>'
        : `<g transform="rotate(90) translate(-13 -13) scale(.26)"><path d="${PLANE}" /></g>`}
        <animateMotion dur="${dur}s" repeatCount="indefinite" rotate="auto"><mpath href="#fxOrbit${n}" /></animateMotion></g>
      <g class="fx-waves"><path d="M150 104q9 -9 2 -19" /><path d="M156 110q16 -16 3 -33" /><path d="M162 116q23 -23 4 -47" /></g>
      <g class="fx-man">
        <ellipse cx="120" cy="268" rx="58" ry="8" fill="url(#fxShadow)" />
        <path d="M101 180L95 260H110L118 190Z" fill="url(#fxPants)" /><path d="M122 190L130 260H145L140 180Z" fill="url(#fxPants)" />
        <ellipse cx="101" cy="263" rx="12" ry="5" fill="#0b0c0e" /><ellipse cx="139" cy="263" rx="12" ry="5" fill="#0b0c0e" />
        <path d="M90 114Q120 100 150 114L152 186Q120 195 88 186Z" fill="url(#fxJacket)" />
        <path d="M120 106V188" stroke="#f1ab15" stroke-width="1.4" opacity=".8" />
        <path d="M92 150H104M136 150H148" stroke="#f1ab15" stroke-width="2" opacity=".5" />
        <rect x="113" y="92" width="14" height="14" rx="4" fill="url(#fxSkin)" />
        <circle cx="120" cy="80" r="18" fill="url(#fxSkin)" />
        <ellipse cx="102.5" cy="82" rx="3" ry="5" fill="#b5835f" />
        <path d="M128 82q3 -2 6 0" stroke="#3a2a1e" stroke-width="1.6" fill="none" stroke-linecap="round" />
        <path d="M101 76Q101 56 121 56Q140 56 140 74Z" fill="url(#fxCap)" />
        <path d="M124 70Q142 60 156 66Q146 73 126 76Z" fill="#c78b0d" />
        <path class="arm" d="M96 118Q84 134 88 150Q92 160 104 162" stroke="url(#fxJacket)" />
        <path class="arm" d="M144 118Q157 134 153 150Q149 160 136 162" stroke="url(#fxJacket)" />
        <rect x="99" y="146" width="42" height="24" rx="6" fill="url(#fxTxBox)" stroke="#5d626d" stroke-width="1" />
        <rect x="111" y="149" width="18" height="7" rx="1.5" fill="#f1ab15" opacity=".85" />
        <circle cx="108" cy="161" r="4.5" fill="none" stroke="#7b808a" stroke-width="1.2" /><circle cx="132" cy="161" r="4.5" fill="none" stroke="#7b808a" stroke-width="1.2" />
        <path d="M137 147L150 106" stroke="#9aa0aa" stroke-width="2.6" stroke-linecap="round" /><circle cx="150" cy="105" r="2.6" fill="#f1ab15" />
        <circle cx="100" cy="163" r="6.5" fill="url(#fxSkin)" /><circle cx="140" cy="163" r="6.5" fill="url(#fxSkin)" />
        <ellipse class="fx-thumb l" cx="108" cy="159" rx="3.4" ry="2.6" fill="url(#fxSkin)" /><ellipse class="fx-thumb r" cx="132" cy="159" rx="3.4" ry="2.6" fill="url(#fxSkin)" />
      </g>
    </svg>`;
  const PILOT = pilotSvg(pilotKind);

  // ---------- Ambient backdrop: circuit board, radar, endless air traffic, the pilot ----------
  {
    const fx = document.createElement('div');
    fx.className = 'fx-sky' + (busy ? ' fx-quiet' : '');
    fx.setAttribute('aria-hidden', 'true');
    fx.innerHTML = `
      <svg class="fx-pcb" width="100%" height="100%"><defs>${pcbTile}</defs><rect width="100%" height="100%" fill="url(#fxPcb)" /></svg>
      <svg class="fx-bus" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
        ${BUS.map((d, i) => `<path d="${d}" /><path class="fx-sig" d="${d}" pathLength="1000" style="--d:${(i * 1.7).toFixed(1)}s;--t:${(6 + i * 1.3).toFixed(1)}s" />`).join('')}
      </svg>
      <div class="fx-radar"><i class="fx-sweep"></i></div>
      <div class="fx-traffic"></div>
      <svg class="fx-mark" viewBox="0 0 100 100"><path d="${PLANE}" /></svg>
      ${busy ? '' : [['22%', .8, 'plane', 13], ['47%', .62, 'quad', 8], ['71%', .95, 'plane', 15], ['90%', .7, 'quad', 9]]
        .map(([x, sc, k, d], i) => `<div class="fx-crowd" style="left:${x};--sc:${sc}">${pilotSvg(k, i + 1, d)}</div>`).join('')}`;
    body.prepend(fx);
    // The pilot stays in view above the page (dimmed, click-through), not behind the panels.
    const pilotBox = document.createElement('div');
    pilotBox.className = 'fx-pilot-layer' + (busy ? ' fx-quiet' : '');
    pilotBox.setAttribute('aria-hidden', 'true');
    pilotBox.innerHTML = PILOT;
    body.appendChild(pilotBox);
    const pilotEls = [...document.querySelectorAll('.fx-pilot')];
    document.addEventListener('visibilitychange', () => {
      for (const p of pilotEls) if (p.pauseAnimations) document.hidden ? p.pauseAnimations() : p.unpauseAnimations();
    });
    if (reduce) for (const p of pilotEls) p.pauseAnimations?.();

    // Endless traffic: a new aircraft every few seconds on a random line across the
    // screen, a few already under way when the page opens. Compositor-only motion.
    const sky = fx.querySelector('.fx-traffic');
    const MAX = busy ? 18 : 40;
    let live = 0;
    const launch = (progress = 0) => {
      if (document.hidden || live >= MAX) return;
      const t = pickType(), W = innerWidth, H = innerHeight;
      const size = rnd(...t.size), far = (t.size[1] - size) / (t.size[1] - t.size[0] || 1);
      // enter on one edge, leave on another (mostly across, not along an edge)
      const ang = rnd(0, Math.PI * 2), cx = W / 2 + rnd(-W, W) * 0.3, cy = H / 2 + rnd(-H, H) * 0.3;
      const R = Math.hypot(W, H) * 0.62 + size * 2;
      const x0 = cx - Math.cos(ang) * R, y0 = cy - Math.sin(ang) * R, x1 = cx + Math.cos(ang) * R, y1 = cy + Math.sin(ang) * R;
      const deg = ang * 180 / Math.PI;
      const el = document.createElement('div');
      el.className = `fx-tr fx-${t.k.split(' ')[0]}`;
      el.style.setProperty('--s', `${size.toFixed(0)}px`);
      el.style.opacity = (t.k === 'jet huge' ? rnd(0.32, 0.5) : 0.75 - far * 0.35).toFixed(2);   // a huge one = flying low and close over you
      el.innerHTML = (t.trail ? `<i class="fx-con" style="--len:${(size * rnd(5, 9)).toFixed(0)}px"></i>` : '') + `<span style="transform:rotate(90deg)">${shape(t)}</span>`;
      sky.appendChild(el); live++;
      const dur = rnd(...t.dur) * 1000;
      const a = el.animate([
        { transform: `translate(${x0}px, ${y0}px) rotate(${deg}deg)` },
        { transform: `translate(${x1}px, ${y1}px) rotate(${deg + (t.k === 'heli' || t.quad ? 0 : rnd(-6, 6))}deg)` },
      ], { duration: dur, easing: 'linear' });
      if (progress) a.currentTime = dur * progress;
      a.onfinish = () => { el.remove(); live--; };
    };
    if (!reduce) {
      for (let i = 0; i < (busy ? 12 : 30); i++) launch(rnd(0.05, 0.95));
      const next = () => { launch(); setTimeout(next, rnd(busy ? 1500 : 500, busy ? 3000 : 1100)); };
      setTimeout(next, 1500);
    }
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

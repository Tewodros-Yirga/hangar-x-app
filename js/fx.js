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

  // ---------- Ambient backdrop: radar sweep, flight path with a plane, watermark ----------
  if (!busy) {
    const fx = document.createElement('div');
    fx.className = 'fx-sky';
    fx.setAttribute('aria-hidden', 'true');
    fx.innerHTML = `
      <div class="fx-radar"><i class="fx-sweep"></i></div>
      <svg class="fx-route" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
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

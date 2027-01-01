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

  // How much of the backdrop to run, so the app stays smooth on a phone. "lite" cuts
  // the heavy parts (the blur behind every panel, the glow filters, most of the
  // traffic). Auto picks lite on phones / low-memory / data-saver devices; the pilot
  // can force it (Settings → Display → Effects, saved as hx.fx = full | lite | off).
  const conn = navigator.connection || {};
  const coarse = matchMedia('(pointer: coarse)').matches;                 // touch = a phone/tablet GPU
  const weak = coarse || conn.saveData || (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4;
  let mode = localStorage.getItem('hx.fx') || 'auto';
  if (mode === 'auto') mode = weak ? 'lite' : 'full';
  const root = document.documentElement;
  root.classList.toggle('fx-lite', mode === 'lite');
  if (mode === 'off' || reduce && mode !== 'full') { root.classList.add('fx-off'); if (mode === 'off') return; }
  const lite = mode === 'lite';

  // Top view of a high-wing single (nose up), 100 x 100.
  const PLANE = 'M50 6C53 6 54 12 54 20L54 34 94 38 94 44 54 46 53 70 66 74 66 79 52 80 50 88 48 80 34 79 34 74 47 70 46 46 6 44 6 38 46 34 46 20C46 12 47 6 50 6Z';

  // Top views, nose up, 100 x 100.
  const JET = 'M50 3C53 3 54 9 54 17L54 37 93 58 93 64 54 54 53 77 67 87 67 92 50 88 33 92 33 87 47 77 46 54 7 64 7 58 46 37 46 17C46 9 47 3 50 3Z';
  const BIZ = 'M50 8C52 8 53 13 53 20L53 44 80 56 80 61 53 56 53 74 63 84 63 88 50 86 37 88 37 84 47 74 47 56 20 61 20 56 47 44 47 20C47 13 48 8 50 8Z';
  const LOW = 'M50 10C53 10 54 15 54 24L54 40 92 42 92 48 54 50 53 76 51 78 64 78 64 83 36 83 36 78 49 78 47 76 46 50 8 48 8 42 46 40 46 24C46 15 47 10 50 10Z';
  const HELI_BODY = 'M50 30C56 30 58 38 58 46 58 56 54 62 51 64L51 92 58 92 58 95 42 95 42 92 49 92 49 64C46 62 42 56 42 46 42 38 44 30 50 30Z';
  // Rotor discs for the copters: a faint disc plus a spinning blade (counter-rotating pairs).
  const rotor = (x, y, r, rev) => `<g class="fx-rot${rev ? ' rev' : ''}" style="transform-origin:${x}px ${y}px"><circle class="disc" cx="${x}" cy="${y}" r="${r}" /><path class="bl" d="M${x - r} ${y}H${x + r}" /></g>`;
  const ring = (n, R, r, a0 = 0) => Array.from({ length: n }, (_, i) => {
    const a = a0 + i * 2 * Math.PI / n, x = +(50 + Math.cos(a) * R).toFixed(1), y = +(50 + Math.sin(a) * R).toFixed(1);
    return { x, y, r, rev: i % 2 };
  });
  const multi = (pts, hub, arm = 5) => `<svg viewBox="0 0 100 100">${pts.map(p => `<path class="arm" style="stroke-width:${arm}" d="M50 50L${p.x} ${p.y}" />`).join('')}${hub}${pts.map(p => rotor(p.x, p.y, p.r, p.rev)).join('')}</svg>`;
  const COPTER = {
    quad: () => multi(ring(4, 36, 16, Math.PI / 4), '<rect class="hub" x="40" y="40" width="20" height="20" rx="4" />', 6),
    hex: () => multi(ring(6, 37, 12, -Math.PI / 2), '<circle class="hub" cx="50" cy="50" r="12" />'),
    octo: () => multi(ring(8, 39, 9.5, -Math.PI / 2), '<circle class="hub" cx="50" cy="50" r="13" />', 4),
    racer: () => multi([{ x: 24, y: 22, r: 14, rev: 0 }, { x: 76, y: 22, r: 14, rev: 1 }, { x: 24, y: 78, r: 14, rev: 1 }, { x: 76, y: 78, r: 14, rev: 0 }],
      '<rect class="hub" x="42" y="26" width="16" height="48" rx="5" />', 5),
    heli: () => `<svg viewBox="0 0 100 100"><path class="body" d="${HELI_BODY}" />${rotor(50, 47, 44, 0)}${rotor(53, 93, 6, 1)}</svg>`,
    coax: () => `<svg viewBox="0 0 100 100"><path class="body" d="M50 26C58 26 61 36 61 48 61 60 56 70 50 72 44 70 39 60 39 48 39 36 42 26 50 26Z" />${rotor(50, 46, 42, 0)}${rotor(50, 46, 38, 1)}</svg>`,
    tandem: () => `<svg viewBox="0 0 100 100"><rect class="body" x="42" y="12" width="16" height="78" rx="8" /><path class="body" d="M58 30h7v30h-7z" />${rotor(50, 24, 30, 0)}${rotor(50, 78, 30, 1)}</svg>`,
  };
  // Aircraft types in the traffic: shape, size range (px), seconds per crossing,
  // contrails, how often it shows up. Sizes run from specks at cruise height to
  // extra-large airliners sweeping low over the screen.
  const TYPES = [
    { k: 'jet xl', d: JET, size: [380, 560], dur: [30, 46], trail: 2, w: 1 },
    { k: 'jet huge', d: JET, size: [170, 360], dur: [26, 42], trail: 2, w: 2 },
    { k: 'jet big', d: JET, size: [80, 150], dur: [22, 36], trail: 2, w: 4 },
    { k: 'jet', d: JET, size: [36, 74], dur: [22, 40], trail: 2, w: 5 },
    { k: 'jet hi', d: JET, size: [10, 22], dur: [40, 70], trail: 2, w: 6 },
    { k: 'jet tiny', d: JET, size: [5, 10], dur: [60, 95], trail: 2, w: 3 },
    { k: 'biz', d: BIZ, size: [22, 40], dur: [18, 30], trail: 2, w: 2 },
    { k: 'prop', d: PLANE, size: [16, 70], dur: [30, 56], trail: 0, w: 4 },
    { k: 'prop low', d: LOW, size: [20, 32], dur: [30, 48], trail: 0, w: 3 },
    { k: 'heli', size: [26, 96], dur: [44, 64], trail: 0, w: 2, copter: 'heli' },
    { k: 'heli coax', size: [22, 60], dur: [44, 64], trail: 0, w: 1, copter: 'coax' },
    { k: 'heli tandem', size: [44, 120], dur: [48, 70], trail: 0, w: 1, copter: 'tandem' },
    { k: 'multi quad', size: [14, 44], dur: [40, 60], trail: 0, w: 2, copter: 'quad' },
    { k: 'multi hex', size: [18, 54], dur: [42, 62], trail: 0, w: 1, copter: 'hex' },
    { k: 'multi octo', size: [24, 64], dur: [46, 66], trail: 0, w: 1, copter: 'octo' },
    { k: 'multi racer', size: [10, 24], dur: [12, 20], trail: 0, w: 1, copter: 'racer' },
  ];
  const pickType = (maxSize = 1e9) => {
    const pool = TYPES.filter(t => t.size[0] <= maxSize);
    let r = Math.random() * pool.reduce((a, t) => a + t.w, 0);
    for (const t of pool) if ((r -= t.w) < 0) return t;
    return pool[0];
  };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const shape = t => t.copter ? COPTER[t.copter]() : `<svg viewBox="0 0 100 100"><path d="${t.d}" /></svg>`;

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
  // A second, larger board on top: a QFP chip with pins, SMD resistors and capacitors, a header row
  const pcbTile2 = (() => {
    const T = 420, out = [], tr = d => out.push(`<path d="${d}" />`);
    out.push('<rect class="ic" x="250" y="250" width="70" height="70" rx="3" />', '<circle class="via" cx="260" cy="260" r="2.4" />');
    for (let i = 0; i < 8; i++) {
      const o = 258 + i * 8;
      out.push(`<path class="pin" d="M${o} 250V242M${o} 320V328M250 ${o}H242M320 ${o}H328" />`);
    }
    tr('M262 242V200L240 178H120L100 158V60'); tr('M278 242V210L300 188H420'); tr('M294 242V160L320 134H420'); tr('M242 266H190L170 286V420');
    tr('M242 282H140L110 312H0'); tr('M328 270H380L400 250V170'); tr('M328 298H420'); tr('M274 328V380L300 406H420'); tr('M306 328V360L330 384');
    tr('M0 90H40L60 70H100'); tr('M60 0V30L80 50H200L220 30V0');
    for (const [x, y, w, h] of [[118, 52, 12, 6], [196, 172, 12, 6], [356, 262, 6, 12], [150, 306, 12, 6], [372, 292, 12, 6]]) out.push(`<rect class="ic" x="${x}" y="${y}" width="${w}" height="${h}" rx="1" />`);
    for (let i = 0; i < 6; i++) out.push(`<rect class="ic" x="${30 + i * 13}" y="372" width="9" height="9" rx="1" /><circle cx="${34.5 + i * 13}" cy="376.5" r="1.6" />`);
    for (const [x, y] of [[100, 60], [240, 178], [300, 188], [320, 134], [170, 286], [110, 312], [400, 250], [300, 406], [330, 384], [60, 70], [220, 30]]) out.push(`<circle cx="${x}" cy="${y}" r="3.6" />`);
    return `<pattern id="fxPcb2" width="${T}" height="${T}" patternUnits="userSpaceOnUse" patternTransform="translate(130 60)">${out.join('')}</pattern>`;
  })();
  // Signals running along a few long traces.
  const BUS = ['M-20 210H380L430 260H760L800 220H1180L1230 270H1620', 'M-20 690H260L320 630H640L690 680H1040L1090 630H1620',
    'M300 -20V140L350 190V420', 'M1310 920V760L1260 710V470', 'M-20 430H140L190 480H470',
    'M1620 120H1380L1330 70H980L940 110H700', 'M820 920V820L870 770H1180L1220 810H1620', 'M560 -20V60L610 110H900L950 160V330', 'M-20 820H180L230 770H520',
    'M1620 400H1460L1410 450H1100L1060 410H900', 'M-20 560H90L140 510H330L370 550H610', 'M1060 -20V40L1110 90V300L1150 340H1400', 'M420 920V860L470 810V700L520 650H700',
    'M1620 560H1520L1480 600V760', 'M-20 140H60L100 100H240', 'M700 450H780L820 410H960L1000 450H1070'];
  // Little LEDs blinking where traces turn
  const LEDS = [[380, 210], [800, 220], [320, 630], [1090, 630], [350, 190], [1260, 710], [1330, 70], [870, 770], [610, 110], [1410, 450], [140, 510], [1110, 90], [470, 810], [1480, 600], [820, 410]];

  // A small pilot with a transmitter, flying a little model above them.
  const MODEL = {
    plane: `<g transform="rotate(90) translate(-13 -13) scale(.26)"><path d="${PLANE}" /></g>`,
    quad: '<g transform="translate(-11 -11) scale(.22)"><path class="q" d="M24 24L76 76M76 24L24 76" /><circle cx="24" cy="24" r="17" /><circle cx="76" cy="24" r="17" /><circle cx="24" cy="76" r="17" /><circle cx="76" cy="76" r="17" /></g>',
    hex: `<g transform="translate(-12 -12) scale(.24)">${ring(6, 37, 12).map(p => `<path class="q" d="M50 50L${p.x} ${p.y}" /><circle cx="${p.x}" cy="${p.y}" r="12" />`).join('')}</g>`,
    heli: `<g transform="rotate(90) translate(-14 -14) scale(.28)"><path d="${HELI_BODY}" /><path class="q" d="M10 47H90M50 7V87" /></g>`,
    jet: `<g transform="rotate(90) translate(-12 -12) scale(.24)"><path d="${JET}" /></g>`,
  };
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
      <g class="fx-model">${MODEL[kind] || MODEL.plane}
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

  // ---------- Ambient backdrop: circuit board, radar, endless air traffic, pilots ----------
  // Two layers: .fx-sky sits behind the page; .fx-front floats ABOVE the panels
  // (click-through, dimmer than the content) so aircraft and pilots are never
  // hidden by a panel. The simulator page gets the back layer only.
  const fly = body.classList.contains('fly-page');
  // Lights running along the board. Each one is a tiny element that the graphics chip slides
  // along its trace: nothing is painted again, so they cost next to nothing. (Until v350 they
  // were drawn inside one page-sized picture, which was painted again 60 times a second.)
  function signals(box) {
    const paths = BUS.map(d => { const pts = []; let x = 0, y = 0; for (const [, c, a] of d.matchAll(/([MLHV])?\s*(-?\d+(?:\s+-?\d+)?)/g)) { const n = a.split(/\s+/).map(Number); if (c === 'H') x = n[0]; else if (c === 'V') y = n[0]; else [x, y] = n; pts.push([x, y]); } return pts; });
    const lay = () => {
      box.textContent = '';
      const k = Math.max(innerWidth / 1600, innerHeight / 900), ox = (innerWidth - 1600 * k) / 2, oy = (innerHeight - 900 * k) / 2, at = ([x, y]) => [ox + x * k, oy + y * k];
      const on = ([x, y]) => x > -60 && y > -60 && x < innerWidth + 60 && y < innerHeight + 60;
      if (!lite) for (const [i, q] of LEDS.entries()) { const [x, y] = at(q); if (on([x, y])) box.insertAdjacentHTML('beforeend', `<b class="fx-led" style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px;--d:${(i * 0.73 % 5).toFixed(2)}s;--t:${(2.4 + (i % 4) * 0.9).toFixed(1)}s"></b>`); }
      if (reduce) return;
      // on a phone: only the three traces with most of their length on the screen
      const inside = P => { let n = 0; for (let q = 1; q < P.length; q++) for (let e = 0; e < 12; e++) { const x = P[q - 1][0] + (P[q][0] - P[q - 1][0]) * e / 12, y = P[q - 1][1] + (P[q][1] - P[q - 1][1]) * e / 12; if (x > 0 && y > 0 && x < innerWidth && y < innerHeight) n += Math.hypot(P[q][0] - P[q - 1][0], P[q][1] - P[q - 1][1]) / 12; } return n; };
      const best = lite ? paths.map((p, i) => [inside(p.map(at)), i]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(a => a[1]) : null;
      paths.forEach((p, i) => {
        if (best && !best.includes(i)) return; const P = p.map(at);
        const L = [0]; for (let q = 1; q < P.length; q++) L.push(L[q - 1] + Math.hypot(P[q][0] - P[q - 1][0], P[q][1] - P[q - 1][1]));
        const f = []; for (let q = 1; q < P.length; q++) { const a = Math.atan2(P[q][1] - P[q - 1][1], P[q][0] - P[q - 1][0]); for (const e of [q - 1, q]) f.push({ offset: L[e] / L.at(-1), transform: `translate(${P[e][0].toFixed(1)}px,${P[e][1].toFixed(1)}px) rotate(${a.toFixed(3)}rad)` }); }
        const el = document.createElement('i'); el.className = 'fx-run'; box.appendChild(el);
        el.animate(f, { duration: (5 + (i % 5) * 1.2) * 1000 * Math.max(.6, k), delay: -i * 1300, iterations: Infinity });
      });
    };
    lay(); let t = 0, w = innerWidth; addEventListener('resize', () => { if (lite && innerWidth === w) return; /* (a phone's address bar sliding away is no new size) */ w = innerWidth; clearTimeout(t); t = setTimeout(lay, 250); });
  }
  {
    const fx = document.createElement('div');
    fx.className = 'fx-sky' + (busy ? ' fx-quiet' : '');
    fx.setAttribute('aria-hidden', 'true');
    fx.innerHTML = `
      <svg class="fx-pcb" width="100%" height="100%"><defs>${pcbTile}${pcbTile2}</defs><rect width="100%" height="100%" fill="url(#fxPcb)" /><rect class="fx-pcb2" width="100%" height="100%" fill="url(#fxPcb2)" /></svg>
      <svg class="fx-bus" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
        ${BUS.map(d => `<path d="${d}" />`).join('')}
      </svg>
      <div class="fx-runs"></div>
      <div class="fx-radar"></div>
      <div class="fx-traffic"></div>
      <svg class="fx-mark" viewBox="0 0 100 100"><path d="${PLANE}" /></svg>`;
    body.prepend(fx);
    if (!busy) signals(fx.querySelector('.fx-runs'));
    if (!busy) {
      const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="260"><g fill="none" stroke="#f1ab15" stroke-width="1.2" stroke-opacity=".16">${pcbTile.replace(/^<pattern[^>]*>|<\/pattern>$/g, '').replace(/class="via"/g, 'fill="#f1ab15" fill-opacity=".22" stroke="none"')}</g></svg>`;
      document.documentElement.style.setProperty('--fx-pcb-img', `url("data:image/svg+xml,${encodeURIComponent(tile)}")`);
    }

    let front = null, frontSky = null;
    if (!fly && !lite) {
      front = document.createElement('div');
      front.className = 'fx-front fx-pilot-layer' + (busy ? ' fx-quiet' : '');
      front.setAttribute('aria-hidden', 'true');
      front.innerHTML = '<div class="fx-traffic"></div>';
      frontSky = front.firstChild;
      body.appendChild(front);

      // Pilots at random spots round the edges (never over the middle of the page),
      // different sizes = different distances, each flying their own model.
      const W = innerWidth, H = innerHeight, phone = W < 700;
      const n = busy ? 2 : phone ? 3 : 5;
      const pageBias = /project-q/.test(location.pathname) ? ['quad', 'hex', 'quad'] : /project-c/.test(location.pathname) ? ['plane', 'plane', 'jet'] : [];
      const kinds = [...pageBias, 'plane', 'quad', 'heli', 'hex', 'jet'].slice(0, Math.max(n, 5)).sort(() => Math.random() - 0.5);
      const spots = [];
      for (let i = 0, tries = 0; i < n && tries < 400; tries++) {
        const sc = busy ? rnd(0.42, 0.6) : phone ? rnd(0.42, 0.62) : rnd(0.5, 1.05);
        const w = 150 * sc, h = 175 * sc;
        // left band, right band, or along the bottom
        const zone = Math.random();
        let x, y;
        if (zone < 0.38) { x = rnd(4, Math.max(8, W * 0.16 - w)); y = rnd(70, H - h - 4); }
        else if (zone < 0.76) { x = rnd(Math.min(W * 0.84, W - w - 8), W - w - 4); y = rnd(70, H - h - 4); }
        else { x = rnd(4, W - w - 4); y = H - h - rnd(2, 40); }
        if (spots.some(o => Math.abs(o.x - x) < (o.w + w) * 0.62 && Math.abs(o.y - y) < (o.h + h) * 0.62)) continue;
        spots.push({ x, y, w, h, sc });
        i++;
      }
      front.insertAdjacentHTML('beforeend', spots.map((o, i) => {
        const op = busy ? 0.2 : 0.2 + (o.sc - 0.42) * 0.3;          // nearer = a little stronger
        return `<div class="fx-crowd" style="left:${o.x.toFixed(0)}px;top:${o.y.toFixed(0)}px;width:${o.w.toFixed(0)}px;height:${o.h.toFixed(0)}px;opacity:${op.toFixed(2)};${Math.random() < 0.5 ? '--flip:-1' : ''}">${pilotSvg(kinds[i % kinds.length], i, rnd(7, 15).toFixed(1))}</div>`;
      }).join(''));
    }
    const pilotEls = [...document.querySelectorAll('.fx-pilot')];
    document.addEventListener('visibilitychange', () => {
      for (const p of pilotEls) if (p.pauseAnimations) document.hidden ? p.pauseAnimations() : p.unpauseAnimations();
    });
    if (reduce) for (const p of pilotEls) p.pauseAnimations?.();

    // Endless traffic: a new aircraft every second or so on a random line across the
    // screen, many already under way when the page opens. Compositor-only motion.
    const sky = fx.querySelector('.fx-traffic');
    // No traffic over working surfaces: the live instruments and the editors' canvases.
    const live0 = /(?:\/|index\.html)$/.test(location.pathname);
    const MAX = fly && lite ? 0 : lite ? 3 : fly ? 6 : busy ? 12 : 30, MAX_F = fly || busy || live0 || lite ? 0 : 9;
    let live = 0, liveF = 0;
    const launch = (progress = 0, top = false) => {
      if (document.hidden) return;
      if (top ? liveF >= MAX_F : live >= MAX) return;
      const t = pickType(top ? 150 : 1e9), W = innerWidth, H = innerHeight;
      const size = rnd(...t.size), far = (t.size[1] - size) / (t.size[1] - t.size[0] || 1);
      // enter on one edge, leave on another (mostly across, not along an edge)
      const ang = rnd(0, Math.PI * 2), cx = W / 2 + rnd(-W, W) * 0.3, cy = H / 2 + rnd(-H, H) * 0.3;
      const R = Math.hypot(W, H) * 0.62 + size * 2;
      const x0 = cx - Math.cos(ang) * R, y0 = cy - Math.sin(ang) * R, x1 = cx + Math.cos(ang) * R, y1 = cy + Math.sin(ang) * R;
      const deg = ang * 180 / Math.PI;
      const el = document.createElement('div');
      el.className = `fx-tr fx-${t.k.split(' ')[0]}${t.copter ? ' fx-cop' : ''}`;
      el.style.setProperty('--s', `${size.toFixed(0)}px`);
      let op = t.k === 'jet xl' ? rnd(0.22, 0.34) : t.k === 'jet huge' ? rnd(0.32, 0.5) : 0.78 - far * 0.35;   // a huge one = flying low and close over you
      if (top) op = Math.min(0.34, Math.max(0.16, op * 0.42));
      el.style.opacity = op.toFixed(2);
      el.innerHTML = (t.trail ? `<i class="fx-con" style="--len:${(size * rnd(5, 9)).toFixed(0)}px"></i>` : '') + `<span style="transform:rotate(90deg)">${shape(t)}</span>`;
      (top ? frontSky : sky).appendChild(el);
      top ? liveF++ : live++;
      const dur = rnd(...t.dur) * 1000 * (top ? 0.85 : 1);
      const a = el.animate([
        { transform: `translate(${x0}px, ${y0}px) rotate(${deg}deg)` },
        { transform: `translate(${x1}px, ${y1}px) rotate(${deg + (t.copter ? 0 : rnd(-6, 6))}deg)` },
      ], { duration: dur, easing: 'linear' });
      if (progress) a.currentTime = dur * progress;
      let ended = false;
      const finish = () => { if (ended) return; ended = true; el.remove(); top ? liveF-- : live--; };
      a.onfinish = a.oncancel = finish;
    };
    if (!reduce) {
      for (let i = 0; i < (lite ? 2 : fly ? 4 : busy ? 8 : 24); i++) launch(rnd(0.05, 0.95));
      if (MAX_F) for (let i = 0; i < 5; i++) launch(rnd(0.1, 0.9), true);
      const next = () => { launch(); setTimeout(next, rnd(lite ? 2600 : busy ? 1500 : 450, lite ? 5200 : busy ? 3000 : 1000)); };
      const nextF = () => { launch(0, true); setTimeout(nextF, rnd(busy ? 5000 : 1800, busy ? 9000 : 3800)); };
      setTimeout(next, 1500);
      if (MAX_F) setTimeout(nextF, 2500);
    }
  }

  // ---------- Popups arrive by air ----------
  // A centre popup is delivered by a small plane that flies across its middle line
  // (the panel unfolds from that line behind it); a side panel is towed in by a
  // copter riding its leading edge, which then lifts away. Pure decoration.
  if (!reduce) {
    const courier = (html, cls) => {
      const c = document.createElement('div');
      c.className = 'fx-courier ' + cls;
      c.setAttribute('aria-hidden', 'true');
      c.innerHTML = html;
      body.appendChild(c);
      return c;
    };
    const deliver = (back, panel, dir) => {
      if (!panel || back.dataset.fxDelivered === '1') return;
      back.dataset.fxDelivered = '1';
      const W = innerWidth;
      if (dir === 'center') {
        back.classList.add('fx-deliver');
        const y = panel.offsetTop + panel.offsetHeight / 2;
        const ltr = Math.random() < 0.5, k = Math.random() < 0.7 ? 'plane' : 'copter';
        const c = courier(`<i class="fx-con" style="--s:40px;--len:240px"></i><span>${k === 'plane' ? `<svg viewBox="0 0 100 100"><path d="${JET}" /></svg>` : COPTER.quad()}</span>`, 'fx-cr-' + k);
        const x0 = ltr ? -90 : W + 90, x1 = ltr ? W + 90 : -90, rot = ltr ? 0 : 180;
        c.animate([
          { transform: `translate(${x0}px, ${y + 26}px) rotate(${rot}deg)`, opacity: 0 },
          { transform: `translate(${(x0 + x1) / 2}px, ${y}px) rotate(${rot}deg)`, opacity: 1, offset: 0.5 },
          { transform: `translate(${x1}px, ${y - 30}px) rotate(${rot + (ltr ? -8 : 8)}deg)`, opacity: 0 },
        ], { duration: 680, easing: 'cubic-bezier(.45,.05,.4,1)' }).onfinish = () => c.remove();
        setTimeout(() => back.classList.remove('fx-deliver'), 900);
      } else {
        const left = dir === 'left', w = panel.offsetWidth, y = Math.max(70, panel.offsetTop + 46);
        const c = courier(`<span>${COPTER[Math.random() < 0.5 ? 'hex' : 'quad']()}</span><i class="fx-tether"></i>`, 'fx-cr-copter fx-cr-tow');
        const edgeFrom = left ? -40 : W + 40, edgeTo = left ? w : W - w;
        c.animate([
          { transform: `translate(${edgeFrom}px, ${y}px)`, opacity: 0, easing: 'cubic-bezier(.16,1,.3,1)' },
          { transform: `translate(${edgeTo}px, ${y}px)`, opacity: 1, offset: 0.58, easing: 'cubic-bezier(.5,0,.75,0)' },
          { transform: `translate(${edgeTo + (left ? 50 : -50)}px, ${y - 140}px) scale(.7)`, opacity: 0 },
        ], { duration: 760 }).onfinish = () => c.remove();
      }
    };
    const dirOf = back => back.classList.contains('modal-dir-left') || back.classList.contains('dir-left') ? 'left'
      : back.classList.contains('modal-dir-right') || back.classList.contains('dir-right') ? 'right' : 'center';
    const watchedDrawers = new WeakSet();
    const watchDrawer = back => {
      if (watchedDrawers.has(back)) return;
      watchedDrawers.add(back);
      new MutationObserver(() => {
        if (back.classList.contains('open')) deliver(back, back.querySelector('.proj-drawer'), dirOf(back));
        else delete back.dataset.fxDelivered;
      }).observe(back, { attributes: true, attributeFilter: ['class'] });
    };
    new MutationObserver(list => {
      for (const m of list) for (const n of m.addedNodes) {
        if (n.nodeType !== 1) continue;
        if (n.classList.contains('modal-backdrop')) {
          // added now, opened on the next frame: get ready before the panel moves
          const dir = dirOf(n);
          if (dir === 'center') n.classList.add('fx-deliver');
          requestAnimationFrame(() => deliver(n, n.querySelector('.modal'), dir));
        } else if (n.classList.contains('proj-drawer-back')) watchDrawer(n);
      }
    }).observe(body, { childList: true });
    document.querySelectorAll('.proj-drawer-back').forEach(watchDrawer);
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
    let bootTimer = 0;
    const done = () => { clearTimeout(bootTimer); boot.classList.add('out'); setTimeout(() => boot.remove(), 380); };
    boot.addEventListener('pointerdown', done, { once: true });
    bootTimer = setTimeout(done, 1050);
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

  // ---------- Glow that follows the pointer over cards (skipped in lite) ----------
  const GLOW = '.hub-card, .proj-device, .kpi, .card, .pcard, .proj-sheet';
  let host = null, raf = 0, lx = 0, ly = 0;
  if (lite) return;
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

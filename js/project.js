// project.js — the Hangar-X example project page: system diagram, device cards,
// motor map, checks and roadmap. Plain script, no build step. The content mirrors
// rc-link-new/ and quadcopter-new/ (code, CHECKLIST.md, WIRING.md); keep them in step.
(() => {
  const $ = id => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Status words always come with an icon: colour is never the only clue.
  const STATUS = {
    sim:     { icon: '◉', label: 'Tested on laptop', cls: 'st-sim' },
    done:    { icon: '✓', label: 'Written',          cls: 'st-done' },
    planned: { icon: '○', label: 'Planned',          cls: 'st-plan' },
    hw:      { icon: '◇', label: 'Needs hardware',   cls: 'st-hw' },
  };
  const chip = s => `<span class="st ${STATUS[s].cls}"><span aria-hidden="true">${STATUS[s].icon}</span> ${STATUS[s].label}</span>`;

  // ---------- Content ----------
  const DEVICES = [
    { name: 'Transmitter', sub: 'ESP32 + nRF24L01 · rc-link-new, target tx', links: [['3D model', 'design.html?example=hxtx'], ['Schematic', 'schematic.html?example=hxtx']],
      features: [
        ['sim',  'Shared link settings and 21-byte packet (8 channels, link ID, counter, CRC)'],
        ['done', 'Sends 100 times a second, checks every acknowledgement'],
        ['sim',  'Stick calibration: hold BOOT 2 s, saved in flash'],
        ['sim',  'Arm switch with power-on and throttle-low check'],
        ['done', 'Mode switch (channel 6), buzzer, LED'],
        ['done', 'Link warnings: weak = beep every 2 s, lost = fast beeping'],
        ['done', '1S battery monitor with low / critical beeps'],
        ['sim',  'Telemetry bridge to this app over Bluetooth (HangarX-TX)'],
        ['hw',   'First bench test'],
      ] },
    { name: 'Receiver', sub: 'Arduino Nano + nRF24L01 · rc-link-new, target rx_ppm (quad) / rx (plane)', links: [['Schematic', 'schematic.html?example=hxrx']],
      features: [
        ['done', 'Accepts only valid packets (link ID, version, CRC, range)'],
        ['sim',  'Two-stage failsafe: hold 250 ms, then failsafe'],
        ['sim',  'Quad: hands over to the flight controller ("link lost") · plane: cuts the motor'],
        ['done', 'Throttle forced low while disarmed'],
        ['done', '8 PWM outputs (plane) or PPM on one wire (quad)'],
        ['done', 'Lost-model alarm: buzzer + LED'],
        ['done', 'Link quality sent back to the transmitter'],
        ['sim',  'Relays the quad\'s telemetry in every reply (wire in on RX0, CRC-16 checked)'],
        ['hw',   'First bench test (uploaded from Windows)'],
      ] },
    { name: 'Flight controller', sub: 'ESP32 on an F450 frame · quadcopter-new, target fc', links: [['3D model', 'design.html?example=hxquad'], ['Schematic', 'schematic.html?example=hxfc']],
      features: [
        ['done', 'YMFC-AL flight maths on the ESP32: PPM in, hardware PWM to the ESCs, 250 Hz'],
        ['done', 'Arms only with the switch and throttle low; IMU required'],
        ['done', 'I²C can\'t freeze the loop (timeouts, byte counts)'],
        ['sim',  'Auto-land on link loss (6 scenarios)'],
        ['sim',  'Barometer: steady 0.7 m/s descent, touchdown detection'],
        ['sim',  'Battery: warnings, assisted landing when critical'],
        ['sim',  'Compass: tilt compensation (600 cases), calibration'],
        ['sim',  'Return-to-home with wind hold: lands within ~2 m (simulated)'],
        ['sim',  'Level calibration, no I-term kick at take-off'],
        ['done', 'Setup menu over USB: status, live views, motor test, ESC calibration'],
        ['sim',  'Telemetry 10×/s: attitude, height, battery, GPS, mode, sensor health'],
        ['planned', 'Flight modes (altitude / position hold)'],
        ['hw',   'Bench check of IMU and compass directions, first hover'],
      ] },
  ];

  const ROAD = [
    ['sim',  '10 Dec', 'RC link rewritten', 'Shared packet, failsafe, calibration, arm switch, warnings'],
    ['sim',  '11 Dec', 'Flight controller moved to the ESP32', 'Auto-land, barometer, GPS, battery, compass, return-to-home'],
    ['sim',  '11 Dec', 'Setup menu, ESC calibration, docs', 'CHECKLIST, PARTS and WIRING for both projects'],
    ['done', '14 Dec', 'This build manual in the app', 'Parts, steps, wiring, schematics, 3D, settings, troubleshooting'],
    ['sim',  '14 Dec', 'Telemetry to this app', 'FC → receiver → radio reply → transmitter → Bluetooth → Live screen'],
    ['planned', 'Next', 'Review notes.md, item by item', 'Each item checked before anything changes'],
    ['hw', 'When parts arrive', 'Buy in priority order', 'See the Budget plan'],
    ['hw', '', 'Bench test (props off)', 'Setup menu: s, i, r, c, m, e'],
    ['hw', '', 'First hover, then link-loss test', 'Low, over grass, calm air'],
    ['hw', '', 'Return-to-home test', 'Short distance first'],
  ];

  // ---------- Ticks (saved on this device) ----------
  const KEY = 'hangarx.project';
  let ticks = {};
  try { ticks = JSON.parse(localStorage.getItem(KEY) || '{}').done || {}; } catch { ticks = {}; }
  const saveTicks = () => { try { localStorage.setItem(KEY, JSON.stringify({ done: ticks })); } catch {} };
  const D = HX_PROJECT;
  const allParts = D.PARTS.flatMap(g => g.items), allSteps = D.STEPS.flatMap(p => p.steps);
  const NEED = { req: ['Required', 'need-req'], opt: ['Optional', 'need-opt'], own: ['Have it', 'need-own'], tool: ['Tool', 'need-tool'] };
  const fmtBr = n => `Br ${Math.round(n).toLocaleString('en-US')}`;

  function renderSummary() {
    const partsDone = allParts.filter(p => ticks['p:' + p[0]]).length, stepsDone = allSteps.filter(s => ticks['s:' + s[0]]).length;
    const featureCount = st => DEVICES.flatMap(d => d.features).filter(f => f[0] === st).length;
    $('kpis').innerHTML = [
      ['Parts ticked', `${partsDone} / ${allParts.length}`, 'saved on this device'],
      ['Build steps done', `${stepsDone} / ${allSteps.length}`, 'from software to first flights'],
      ['Firmware', '3 / 3', `${featureCount('sim')} features tested on the laptop`],
      ['Hardware', partsDone ? 'started' : 'not yet', 'nothing flown yet'],
    ].map(([l, v, sub]) => `<div class="kpi"><span class="kpi-label">${l}</span><span class="kpi-value">${v}</span><span class="kpi-sub">${sub}</span></div>`).join('');
    const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
    $('progress').innerHTML = [['Parts', pct(partsDone, allParts.length)], ['Build', pct(stepsDone, allSteps.length)]]
      .map(([l, v]) => `<div class="proj-bar"><span>${l}</span><div class="kpi-meter" role="progressbar" aria-valuenow="${v}" aria-valuemin="0" aria-valuemax="100" aria-label="${l} ${v} %"><i style="width:${v}%"></i></div><b>${v} %</b></div>`).join('');
    $('partsCount').textContent = `${partsDone} / ${allParts.length}`;
    $('stepsCount').textContent = `${stepsDone} / ${allSteps.length}`;
    D.STEPS.forEach((ph, i) => {
      const done = ph.steps.filter(s => ticks['s:' + s[0]]).length, el = document.getElementById(`phase-${i}`);
      if (el) el.textContent = `${done} / ${ph.steps.length}`;
    });
  }

  // ---------- Icons (same line drawings as the Budget tab) ----------
  const ART = {
    transmitter: '<rect x="28" y="22" width="64" height="44" rx="10"/><circle cx="46" cy="44" r="8"/><circle cx="74" cy="44" r="8"/><circle cx="46" cy="44" r="2" class="f"/><circle cx="74" cy="44" r="2" class="f"/><path d="M84 22 L92 4"/><rect x="52" y="28" width="16" height="7" rx="1.5" class="a"/>',
    receiver: '<rect x="34" y="26" width="52" height="32" rx="4"/><path d="M42 58v8M50 58v8M58 58v8M66 58v8M74 58v8"/><path d="M80 26 L94 10M86 26 L100 14"/><circle cx="44" cy="36" r="2.5" class="f a"/>',
    battery: '<rect x="20" y="26" width="72" height="32" rx="5"/><rect x="26" y="32" width="40" height="20" rx="2" class="a"/><path d="M92 34h10M92 42h12M92 50h10"/><path d="M74 36l-5 8h7l-5 8" class="a"/>',
    charger: '<rect x="24" y="20" width="62" height="44" rx="6"/><rect x="32" y="28" width="30" height="14" rx="2" class="a"/><circle cx="72" cy="35" r="5"/><path d="M32 52h8M46 52h8M60 52h8M86 42 C100 42 100 58 110 58"/>',
    motor: '<rect x="40" y="18" width="40" height="40" rx="8"/><path d="M40 30h40M40 46h40"/><circle cx="60" cy="38" r="5" class="a"/><path d="M60 10v8M52 66l-6 10M60 66v10M68 66l6 10"/>',
    esc: '<rect x="26" y="28" width="60" height="26" rx="5"/><path d="M14 34h12M14 41h12M14 48h12" class="a"/><path d="M86 33h18M86 41h18M86 49h18"/><text x="56" y="45" class="t">ESC</text>',
    propeller: '<path d="M60 40 C52 26 30 16 16 22 C26 32 46 38 60 40 Z"/><path d="M60 40 C68 54 90 64 104 58 C94 48 74 42 60 40 Z"/><circle cx="60" cy="40" r="5" class="a"/>',
    foam: '<path d="M18 52 L60 30 L102 44 L60 66 Z"/><path d="M18 46 L60 24 L102 38" class="a"/><path d="M18 40 L60 18 L102 32"/>',
    glue: '<rect x="22" y="34" width="54" height="16" rx="4"/><path d="M76 38h12l14 4-14 4H76" class="a"/><path d="M30 50v8h20v-8"/><path d="M22 42h-8"/>',
    board: '<rect x="22" y="20" width="76" height="44" rx="3"/><rect x="48" y="30" width="24" height="24" rx="2" class="a"/><path d="M28 20v-6M36 20v-6M44 20v-6M76 20v-6M84 20v-6M92 20v-6M28 64v6M36 64v6M84 64v6M92 64v6"/>',
    sensor: '<rect x="34" y="22" width="52" height="40" rx="3"/><rect x="50" y="34" width="20" height="16" rx="2" class="a"/><path d="M40 62v8M48 62v8M56 62v8M64 62v8M72 62v8M80 62v8"/>',
    display: '<rect x="24" y="18" width="72" height="48" rx="4"/><rect x="30" y="24" width="60" height="34" rx="1" class="a"/><path d="M34 46 L50 36 L60 42 L78 30"/>',
    frame: '<path d="M30 20 L90 60M90 20 L30 60"/><circle cx="30" cy="20" r="9"/><circle cx="90" cy="20" r="9"/><circle cx="30" cy="60" r="9"/><circle cx="90" cy="60" r="9"/><rect x="50" y="32" width="20" height="16" rx="2" class="a"/>',
    wire: '<path d="M18 30 C40 10 60 60 82 36 S104 30 108 44"/><path d="M18 46 C40 26 60 76 82 52 S104 46 108 60" class="a"/>',
    box: '<path d="M30 30 L60 18 L90 30 L90 56 L60 68 L30 56 Z"/><path d="M30 30 L60 42 L90 30M60 42v26" class="a"/>',
  };
  const ICON_FOR = { frame: 'frame', motors: 'motor', escs: 'esc', props: 'propeller', lipo3s: 'battery', lipo1s: 'battery', xt60: 'wire', pm: 'board',
    charger: 'charger', lipobag: 'box', 'fc-esp': 'board', mpu: 'sensor', 'r-ppm': 'wire', perf: 'board', foam: 'foam', baro: 'sensor', 'baro-foam': 'foam',
    gps: 'sensor', 'r-batt': 'wire', 'fc-buzz': 'box', 'fc-led': 'box', 'rx-led': 'box', 'tx-led': 'box', 'fc-oled': 'board', 'tx-oled': 'board', nano: 'board', 'rx-nrf': 'receiver', 'rx-adp': 'board', 'rx-cap': 'box', 'rx-alarm': 'box',
    shifter: 'board', 'tx-esp': 'board', 'tx-nrf': 'receiver', 'tx-adp': 'board', sticks: 'transmitter', switches: 'box', switches3: 'box', 'pwr-sw': 'box', 'tx-buzz': 'box',
    tp4056: 'charger', ldo: 'board', 'r-tx': 'wire', case: 'transmitter', iron: 'glue', meter: 'display', shrink: 'glue', usb: 'wire', pc: 'display' };
  const icon = id => `<span class="pl-icon item-pic"><svg viewBox="0 0 120 80" aria-hidden="true">${ART[ICON_FOR[id] || 'box']}</svg></span>`;
  // Pins, supplies and resistor values as small chips, so they stand out in the text
  const PIN_RE = /\b(GPIO \d+|D\d{1,2}|A[0-7]|RX0|3V3|VIN|GND|BOOT|\d+(?:\.\d+)? V|\d+ ?k[Ω]?|\d+ µF)(?![\w])/g;
  const chips = t => esc(t).replace(PIN_RE, '<span class="pin">$1</span>');

  // ---------- Parts ----------
  const known = (pred) => allParts.filter(pred).reduce((t, p) => t + p[2] * p[3], 0);
  $('partsList').innerHTML = D.PARTS.map(g => `
    <h4 class="proj-h4">${esc(g.group)}</h4>
    <ul class="proj-checklist">${g.items.map(([id, name, qty, price, need, note]) => `
      <li><label><input type="checkbox" data-tick="p:${id}"${ticks['p:' + id] ? ' checked' : ''}>${icon(id)}
        <span class="pl-main"><span class="pl-name">${qty > 1 ? `<b>${qty} ×</b> ` : ''}${esc(name)}</span>${note ? `<span class="pl-note">${esc(note)}</span>` : ''}</span>
        <span class="pl-side"><span class="need ${NEED[need][1]}">${NEED[need][0]}</span><span class="pl-price">${price ? fmtBr(price * qty) : '–'}</span></span>
      </label></li>`).join('')}</ul>`).join('');
  const reqBr = known(p => p[4] === 'req'), allBr = known(p => p[4] === 'req' || p[4] === 'opt');
  $('partsTotal').innerHTML = `Known prices, required parts: <b>${fmtBr(reqBr)}</b>${allBr > reqBr ? ` · with optional: <b>${fmtBr(allBr)}</b>` : ''}. Parts without a price aren't counted: check the shop.`;

  // ---------- Steps ----------
  $('stepsList').innerHTML = D.STEPS.map((ph, i) => {
    const [num, ...rest] = ph.phase.split(' · ');
    return `
    <details class="proj-phase" ${i < 2 ? 'open' : ''}>
      <summary><span class="ph-num">${esc(num)}</span><span class="ph-name">${esc(rest.join(' · '))}</span><span class="pill" id="phase-${i}"></span></summary>
      <ol class="proj-steps">${ph.steps.map(([id, title, lines, check], k) => `
        <li><label><input type="checkbox" data-tick="s:${id}"${ticks['s:' + id] ? ' checked' : ''}>
          <span class="st-body"><span class="st-head"><span class="st-num">${num}.${k + 1}</span><b>${esc(title)}</b></span>${lines.map(l => `<span class="st-line">${chips(l)}</span>`).join('')}${check ? `<span class="st-check"><span aria-hidden="true">✓</span> Done when: ${chips(check)}</span>` : ''}</span>
        </label></li>`).join('')}</ol>
    </details>`;
  }).join('');

  document.addEventListener('change', e => {
    const k = e.target.dataset && e.target.dataset.tick;
    if (!k) return;
    if (e.target.checked) ticks[k] = true; else delete ticks[k];
    saveTicks(); renderSummary();
  });

  // ---------- Wiring, settings, troubleshooting tables ----------
  // Wire colours as in the schematics (red power, black ground, yellow signal, purple/blue I²C, pink sense, green data)
  const WIRE = { power: ['#e53935', 'Power'], ground: ['#cfd0d4', 'Ground'], signal: ['#f1ab15', 'Signal / PWM'], i2c: ['#8e6bf0', 'I²C (SDA/SCL)'],
                 sense: ['#e86bd0', 'Sense / analog'], data: ['#2fa05a', 'Data / serial / SPI'], motor: ['#8a8d96', 'Motor phases'] };
  const wireType = r => {
    const t = (r[0] + ' ' + r[1]).toLowerCase();
    if (/sda|scl/.test(t)) return 'i2c';
    if (/telemetry|gps tx|\brx0\b|\bce\b|csn|sck|mosi|miso/.test(t)) return 'data';
    if (/divider|stick|wiper/.test(t)) return 'sense';
    if (/vcc|\b5 v\b|vin|3v3|^power|module 5 v/.test(t)) return 'power';
    if (/signal grounds|^gnd/.test(t)) return 'ground';
    return 'signal';
  };
  const dot = k => `<span class="wdot" style="background:${WIRE[k][0]}" title="${WIRE[k][1]}"></span>`;
  $('wiringTables').innerHTML = D.WIRING.map(w => `
    <h4 class="proj-h4">${esc(w.device)}</h4>
    <div class="proj-table-wrap"><table class="proj-table wiring"><thead><tr><th>From</th><th>To</th><th>Notes</th></tr></thead>
      <tbody>${w.rows.map(r => `<tr><td>${dot(wireType(r))}${esc(r[0])}</td><td>${chips(r[1])}</td><td>${esc(r[2])}</td></tr>`).join('')}</tbody></table></div>`).join('');
  $('wireKey').innerHTML = Object.values(WIRE).map(([c, l]) => `<span class="wk"><span class="wdot" style="background:${c}"></span>${l}</span>`).join('');
  $('settingsTable').innerHTML = `<thead><tr><th>File</th><th>Setting</th><th>Now</th><th>What to do</th></tr></thead><tbody>${
    D.SETTINGS.map(r => `<tr><td><span class="file-chip">${esc(r[0])}</span></td><td><code>${esc(r[1])}</code></td><td>${esc(r[2])}</td><td>${chips(r[3])}</td></tr>`).join('')}</tbody>`;
  $('troubleTable').innerHTML = `<thead><tr><th>Problem</th><th>Likely cause</th><th>Fix</th></tr></thead><tbody>${
    D.TROUBLE.map(r => `<tr><td><b>${esc(r[0])}</b></td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join('')}</tbody>`;

  // ---------- Status (device cards) and roadmap ----------
  $('legend').innerHTML = Object.keys(STATUS).map(chip).join('');
  $('status').innerHTML = DEVICES.map(d => `
    <article class="dz-card proj-device">
      <div class="dz-card-head"><h3>${esc(d.name)}: what's done</h3></div>
      <p class="proj-sub">${esc(d.sub)}</p>
      <ul class="proj-feats">${d.features.map(([s, t]) => `<li>${chip(s)}<span>${esc(t)}</span></li>`).join('')}</ul>
    </article>`).join('');
  $('road').innerHTML = ROAD.map(([s, when, t, sub]) =>
    `<li class="${STATUS[s].cls}"><span class="road-dot" aria-hidden="true">${STATUS[s].icon}</span><div><span class="road-when">${esc(when)}</span><b>${esc(t)}</b><span class="road-sub">${esc(sub)}</span></div>${chip(s)}</li>`).join('');
  renderSummary();
  $('printBtn').onclick = () => { document.querySelectorAll('.proj-phase').forEach(d => d.open = true); window.print(); };

  // ---------- SVG helpers ----------
  function el(parent, tag, attrs, text) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    parent.appendChild(e);
    return e;
  }
  function node(svg, x, y, w, h, title, lines, status, opt = {}) {
    const g = el(svg, 'g', { class: `dg-node ${STATUS[status].cls}${opt.optional ? ' dg-optional' : ''}` });
    el(g, 'rect', { x, y, width: w, height: h, rx: 10 });
    el(g, 'text', { x: x + 14, y: y + 26, class: 'dg-title' }, title);
    lines.forEach((l, i) => el(g, 'text', { x: x + 14, y: y + 46 + i * 17, class: 'dg-line' }, l));
    el(g, 'text', { x: x + w - 12, y: y + h - 11, class: 'dg-status', 'text-anchor': 'end' }, `${STATUS[status].icon} ${opt.tag || STATUS[status].label}`);
    return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
  }
  function arrow(svg, x1, y1, x2, y2, label, opt = {}) {
    el(svg, 'line', { x1, y1, x2, y2, class: `dg-edge${opt.dashed ? ' dashed' : ''}`, 'marker-end': 'url(#arrow)' });
    const lines = [].concat(label || []);                      // one or more lines, stacked upwards
    lines.forEach((t, i) => el(svg, 'text', { x: (x1 + x2) / 2 + (opt.dx || 0), y: (y1 + y2) / 2 + (opt.dy ?? -8) - (lines.length - 1 - i) * 15,
      class: 'dg-edge-label', 'text-anchor': 'middle' }, t));
  }

  // ---------- System diagram ----------
  const svg = $('sysDiagram');
  const defs = el(svg, 'defs', {});
  const mk = el(defs, 'marker', { id: 'arrow', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
  el(mk, 'path', { d: 'M0,0 L10,5 L0,10 z', class: 'dg-arrowhead' });

  const app = node(svg, 360, 14, 220, 84, 'Companion app', ['Live instruments, map, log'], 'sim', { tag: 'Quad (Bluetooth)' });
  const tx  = node(svg, 10, 150, 205, 124, 'Transmitter', ['ESP32 + nRF24 PA+LNA', 'Sticks, arm + mode switch', 'Buzzer, 1S LiPo'], 'sim');
  const rx  = node(svg, 360, 150, 205, 124, 'Receiver', ['Arduino Nano + nRF24', 'Failsafe: hand over', 'Lost-model alarm'], 'done');
  const fc  = node(svg, 665, 150, 205, 124, 'Flight controller', ['ESP32 · 250 Hz', 'Auto-land, home', 'Setup menu (USB)'], 'sim');
  const es  = node(svg, 895, 150, 100, 124, 'Motors', ['4 × ESC 30A', '4 × motor', 'F450'], 'hw', { tag: 'To buy' });
  arrow(svg, tx.x + tx.w, tx.cy - 16, rx.x, rx.cy - 16, ['2.4 GHz · ch 80', '100 packets/s']);
  arrow(svg, rx.x, rx.cy + 20, tx.x + tx.w, tx.cy + 20, ['link quality', '+ telemetry'], { dy: 36 });
  arrow(svg, rx.x + rx.w, rx.cy - 16, fc.x, fc.cy - 16, 'PPM · 8 ch');
  arrow(svg, fc.x, fc.cy + 20, rx.x + rx.w, rx.cy + 20, 'telemetry', { dy: 22 });
  arrow(svg, fc.x + fc.w, fc.cy, es.x, es.cy, 'PWM', { dy: -70 });          // narrow gap: label above the boxes
  arrow(svg, tx.cx, tx.y, app.x, app.cy, 'Bluetooth', { dx: -30, dy: -6 });

  const S = [['IMU', 'MPU-6050', 'required', 'sim'], ['Barometer', 'BMP280', 'optional', 'sim'], ['GPS + compass', 'M8N', 'optional', 'sim'],
             ['Battery sense', '33k / 10k', 'optional', 'sim'], ['Buzzer', 'alarm', 'optional', 'done']];
  S.forEach(([t, l, req, st], i) => {
    const n = node(svg, 300 + i * 139, 330, 131, 84, t, [l], st, { optional: req === 'optional', tag: req === 'required' ? 'Required' : 'Optional' });
    el(svg, 'line', { x1: n.cx, y1: n.y, x2: fc.x + 30 + i * 35, y2: fc.y + fc.h, class: `dg-edge thin${req === 'optional' ? ' dashed' : ''}` });
  });
  el(svg, 'text', { x: 20, y: 372, class: 'dg-note' }, 'Optional parts are detected at start-up:');
  el(svg, 'text', { x: 20, y: 390, class: 'dg-note' }, 'missing = warning beep, it still flies.');

  // ---------- Motor map (YMFC numbering) ----------
  const mm = $('motorMap');
  const mdefs = el(mm, 'defs', {});
  const m2 = el(mdefs, 'marker', { id: 'arrowM', viewBox: '0 0 10 10', refX: 6, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' });
  el(m2, 'path', { d: 'M0,0 L10,5 L0,10 z', class: 'dg-arrowhead yellow' });
  const C = [160, 160], M = [[1, 240, 80, 'ccw'], [2, 240, 240, 'cw'], [3, 80, 240, 'ccw'], [4, 80, 80, 'cw']];
  for (const [, x, y] of M) el(mm, 'line', { x1: C[0], y1: C[1], x2: x, y2: y, class: 'mm-arm' });
  el(mm, 'rect', { x: 132, y: 128, width: 56, height: 64, rx: 6, class: 'mm-body' });
  el(mm, 'path', { d: 'M160,22 L174,48 L146,48 z', class: 'mm-nose' });
  el(mm, 'text', { x: 160, y: 16, class: 'mm-label', 'text-anchor': 'middle' }, 'FRONT');
  for (const [n, x, y, dir] of M) {
    el(mm, 'circle', { cx: x, cy: y, r: 34, class: 'mm-prop' });
    el(mm, 'text', { x, y: y + 9, class: 'mm-num', 'text-anchor': 'middle' }, String(n));
    // Rotation arrow: an arc around the motor, arrowhead at the end.
    const r = 44, a0 = dir === 'cw' ? -150 : -30, a1 = dir === 'cw' ? -30 : -150, rad = d => d * Math.PI / 180;
    const p0 = [x + r * Math.cos(rad(a0)), y + r * Math.sin(rad(a0))], p1 = [x + r * Math.cos(rad(a1)), y + r * Math.sin(rad(a1))];
    el(mm, 'path', { d: `M${p0[0].toFixed(1)},${p0[1].toFixed(1)} A${r},${r} 0 0 ${dir === 'cw' ? 1 : 0} ${p1[0].toFixed(1)},${p1[1].toFixed(1)}`, class: 'mm-spin', 'marker-end': 'url(#arrowM)' });
    el(mm, 'text', { x, y: y + (y < 160 ? 58 : -48) + (y < 160 ? 0 : 0), class: 'mm-dir', 'text-anchor': 'middle' }, dir === 'cw' ? 'CW' : 'CCW');
  }

  // ---------- Power layout drawing ----------
  (() => {
    const pv = $('powerMap');
    const box = (x, y, w, h, title, sub, cls = '') => {
      const g = el(pv, 'g', { class: `pw-box ${cls}` });
      el(g, 'rect', { x, y, width: w, height: h, rx: 9 });
      el(g, 'text', { x: x + 12, y: y + 22, class: 'pw-title' }, title);
      if (sub) [].concat(sub).forEach((t, i) => el(g, 'text', { x: x + 12, y: y + 40 + i * 15, class: 'pw-sub' }, t));
    };
    const wire = (pts, cls) => el(pv, 'polyline', { points: pts.map(p => p.join(',')).join(' '), class: `pw-wire ${cls}` });
    const tag = (x, y, t, cls = '') => el(pv, 'text', { x, y, class: `pw-tag ${cls}` }, t);
    const res = (x, y, label) => {                          // vertical resistor zig-zag from y to y+34
      el(pv, 'polyline', { points: `${x},${y} ${x},${y + 5} ${x - 6},${y + 8} ${x + 6},${y + 13} ${x - 6},${y + 18} ${x + 6},${y + 23} ${x - 6},${y + 28} ${x},${y + 30} ${x},${y + 34}`, class: 'pw-wire sense' });
      tag(x + 12, y + 21, label, 'res');
    };
    // high-current path (thick)
    wire([[140, 70], [170, 70]], 'hi'); wire([[230, 70], [262, 70]], 'hi'); wire([[402, 70], [440, 70]], 'hi');
    for (let i = 0; i < 4; i++) {
      const y = 42 + i * 50;
      wire([[560, y], [600, y]], 'hi');
      wire([[690, y - 8], [712, y - 8]], 'motor'); wire([[690, y], [710, y]], 'motor'); wire([[690, y + 8], [712, y + 8]], 'motor');
    }
    box(20, 40, 120, 64, 'LiPo 3S', ['11.1 V · XT60'], 'bat');
    box(170, 52, 60, 40, 'XT60', null);
    box(262, 30, 140, 84, 'Power module', ['5 V out', 'battery sense'], 'pm');
    box(440, 24, 120, 196, 'PDB', ['F450 bottom', 'plate'], 'pdb');
    for (let i = 0; i < 4; i++) {
      box(600, 24 + i * 50, 90, 36, `ESC ${i + 1}`, null, 'esc');
      el(pv, 'circle', { cx: 728, cy: 42 + i * 50, r: 16, class: 'pw-motor' });
      el(pv, 'text', { x: 728, y: 47 + i * 50, class: 'pw-mnum', 'text-anchor': 'middle' }, `M${i + 1}`);
    }
    // 5 V to the ESP32 and the Nano
    wire([[332, 114], [332, 250]], 'v5'); wire([[332, 196], [120, 196], [120, 250]], 'v5');
    el(pv, 'circle', { cx: 332, cy: 196, r: 4, class: 'pw-node v5' });
    tag(340, 186, '5 V', 'v5');
    box(262, 250, 160, 64, 'ESP32 flight ctrl', ['VIN 5 V · 3V3 out'], 'fc');
    box(40, 250, 160, 64, 'Receiver (Nano)', ['5 V'], 'rx');
    // battery sense from the PDB +
    wire([[500, 220], [500, 236]], 'sense'); res(500, 236, '33k');
    wire([[500, 270], [500, 284]], 'sense'); el(pv, 'circle', { cx: 500, cy: 277, r: 4, class: 'pw-node sense' });
    wire([[500, 277], [422, 277]], 'sense'); tag(430, 270, 'GPIO 35', 'sense');
    res(500, 284, '10k'); wire([[500, 318], [500, 330]], 'sense');
    el(pv, 'path', { d: 'M488 330 h24 M492 335 h16 M496 340 h8', class: 'pw-gnd' });
    // 3.3 V to the sensors
    wire([[342, 314], [342, 370], [540, 370]], 'v33'); tag(350, 362, '3.3 V', 'v33');
    box(540, 340, 200, 60, 'MPU-6050 · baro · compass', ['3.3 V from the ESP32'], 'sens');
    // the ESCs' own 5 V wires stay unconnected
    el(pv, 'path', { d: 'M645 222 v14', class: 'pw-wire v5 dashed' });
    el(pv, 'path', { d: 'M638 238 l14 14 M652 238 l-14 14', class: 'pw-x' });
    tag(600, 268, 'ESC red 5 V wires:', 'warn'); tag(600, 284, 'not connected', 'warn');
    tag(20, 408, 'All grounds connected together.', 'note');
  })();

  // ---------- Schematic sheet viewer (full screen, zoom and pan) ----------
  (() => {
    const viewer = $('sheetViewer'), stage = $('svStage'), page = $('svPage');
    let sc = 1, tx = 0, ty = 0, natW = 1480, natH = 1050, lastFocus = null;
    const apply = () => { page.style.transform = `translate(${tx}px, ${ty}px) scale(${sc})`; };
    const fit = () => {
      const r = stage.getBoundingClientRect();
      sc = Math.min(r.width / natW, r.height / natH) * 0.98;
      tx = (r.width - natW * sc) / 2; ty = (r.height - natH * sc) / 2; apply();
    };
    const zoomAt = (k, cx, cy) => {
      const ns = Math.max(0.15, Math.min(6, sc * k));
      tx = cx - (cx - tx) * (ns / sc); ty = cy - (cy - ty) * (ns / sc); sc = ns; apply();
    };
    async function open(url, title) {
      lastFocus = document.activeElement;
      $('svTitle').textContent = title;
      page.innerHTML = '<p class="hint">Loading…</p>';
      viewer.hidden = false; document.body.classList.add('no-scroll');
      try {
        const txt = await (await fetch(url)).text();
        page.innerHTML = txt.replace(/^<\?xml[^>]*>\s*/, '');
        const svg = page.querySelector('svg'), vb = svg.viewBox.baseVal;
        natW = vb.width || 1480; natH = vb.height || 1050;
        svg.setAttribute('width', natW); svg.setAttribute('height', natH);
      } catch { page.innerHTML = '<p class="hint">Could not load the sheet.</p>'; }
      fit(); $('svClose').focus();
    }
    function close() { viewer.hidden = true; document.body.classList.remove('no-scroll'); page.innerHTML = ''; if (lastFocus) lastFocus.focus(); }
    document.querySelectorAll('[data-sheet]').forEach(b => b.onclick = () => open(b.dataset.sheet, b.dataset.title));
    $('svClose').onclick = close; $('svFit').onclick = fit;
    $('svIn').onclick = () => { const r = stage.getBoundingClientRect(); zoomAt(1.4, r.width / 2, r.height / 2); };
    $('svOut').onclick = () => { const r = stage.getBoundingClientRect(); zoomAt(1 / 1.4, r.width / 2, r.height / 2); };
    document.addEventListener('keydown', e => { if (!viewer.hidden && e.key === 'Escape') close(); });
    stage.addEventListener('wheel', e => {
      e.preventDefault(); const r = stage.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    // drag with one finger/mouse, pinch with two
    const pts = new Map(); let pinch = null;
    stage.addEventListener('pointerdown', e => { stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); });
    stage.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) { tx += e.clientX - prev[0]; ty += e.clientY - prev[1]; apply(); return; }
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = stage.getBoundingClientRect();
      if (pinch) zoomAt(d / pinch, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
      pinch = d;
    });
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    window.addEventListener('resize', () => { if (!viewer.hidden) fit(); });
  })();
})();

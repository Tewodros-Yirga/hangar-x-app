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

  const PID = document.body?.dataset?.project || 'q';
  const D = HX_PROJECTS[PID] || HX_PROJECT;
  const page = D.page || null;            // newer projects bring their own cards, drawings and lists (js/project-<name>-data.js)
  const isC = PID === 'c', wing = isC || !!page?.wing;

  // ---------- Content ----------
  const DEVICES = page ? page.DEVICES : isC ? [
    { name: 'Transmitter (same as Project-Q)', sub: 'ESP32 + nRF24L01 · rc-link-new, target tx · one transmitter for every aircraft', links: [['3D model', 'design.html?example=hxtx'], ['Schematic', 'schematic.html?example=hxtx']],
      features: [
        ['sim',  'Shared link settings and 21-byte packet (8 channels, link ID, counter, CRC)'],
        ['done', 'Sends 100 times a second, checks every acknowledgement'],
        ['sim',  'Stick calibration: hold BOOT 2 s, saved in flash'],
        ['sim',  'Arm switch with power-on and throttle-low check'],
        ['done', 'Stick expo, broken-wire fault detection, band scanner (serial s), radio self-recovery'],
        ['done', 'Frequency hopping: 16 channels, a new one every packet (simulated)'],
        ['done', 'Buzzer, RGB status light (GPIO 21/22), optional OLED screen (GPIO 14/15)'],
        ['sim',  'Pilot lock: fingerprint sensor (GPIO 34 / 2), optional'],
        ['sim',  'Aircraft tags: RC522 reader (GPIO 12) picks the model, optional'],
        ['sim',  'Settings from the phone over Bluetooth, with a code on the screen; never while armed'],
        ['done', '4×AA battery monitor (low 4.6 V / critical 4.4 V beeps) + BLE bridge (HangarX-TX)'],
        ['hw',   'First bench test'],
      ] },
    { name: 'Receiver (same as Project-Q)', sub: 'Arduino Nano + nRF24L01 · rc-link-new, target rx_ppm · one receiver for every aircraft', links: [['Schematic', 'schematic.html?example=hxrx'], ['Without an FC: PWM receiver', 'schematic.html?example=hxrxplane']],
      features: [
        ['done', 'Accepts only valid packets (link ID, protocol 7 CRC, range)'],
        ['sim',  'Two-stage failsafe: holds 250 ms, then tells the flight controller "link lost" (it flies home / glides)'],
        ['sim',  'PPM on D2 to the plane flight controller (one wire), exactly like the quad'],
        ['sim',  'Relays the flight controller\'s telemetry (RX0) to the transmitter in every reply'],
        ['done', 'Lost-model alarm: buzzer (A2) + RGB status light (A3/A4) + radio self-recovery'],
        ['done', 'No re-flashing between the quad and the planes'],
        ['hw',   'Upload env rx_ppm from Windows'],
      ] },
    { name: 'Plane flight controller', sub: 'ESP32 + MPU-6500 (+ BMP280, GPS) · plane-new, target fc · same board as the quad FC', links: [['Schematic', 'schematic.html?example=hxplanefc'], ['Fly it in the Sim', 'fly.html?aircraft=1']],
      features: [
        ['sim',  'Modes on the MODE switch: Manual (sticks straight to the surfaces), Level (self-levelling), Cruise (holds height + heading)'],
        ['sim',  'AUX: Return home (GPS + barometer) and Circle here; AUX off gives control back'],
        ['sim',  'Link lost: flies home and circles at a safe height for 60 s, then a motor-off circling glide, wings level to land, disarms'],
        ['sim',  'No GPS: link loss starts the circling glide at once (motor off)'],
        ['sim',  'Arming rules (throttle down, AUX off, upright, mounting measured); surfaces always work for pre-flight checks'],
        ['sim',  'Turn-corrected horizon (speed x turn rate), IMU failure falls back to Manual'],
        ['done', 'Setup menu over USB: o IMU mounting, t surface directions, params / set, BOOT level calibration'],
        ['sim',  'Flight recorder: the last ~60 s of every flight (attitude, outputs, height, GPS track); setup b → Bench (USB) → flight log replay'],
        ['done', 'Telemetry to the transmitter screen and the app (Manual / Level / Cruise / RTH / Circling / FS glide)'],
        ['hw',   'Bench check: surface directions (t), Level mode fights a tilt the right way, then first flight in Level'],
      ] },
    { name: 'Cessna 172 airframe', sub: 'Foam board · 2814 motor · 30A ESC BEC · 4 × 9 g servos', links: [['3D model (Cessna)', 'design.html?example=hxc172'], ['3D model (DA-40)', 'design.html?example=hxda40'], ['Schematic', 'schematic.html?example=hxplanefc']],
      features: [
        ['done', 'High cambered wing (2.5° dihedral) + struts for self-stabilizing trainer flight'],
        ['done', 'Tricycle landing gear with steerable nose wheel linked to the rudder servo'],
        ['done', 'ESC 30A red +5 V BEC powers the flight controller, the receiver and all 4 micro servos'],
        ['done', 'Flies without a flight controller too (receiver straight to the servos, target rx_pwm)'],
        ['done', '3S 2200 mAh battery slide-bay sets CG cleanly at ~28–30% wing chord'],
        ['hw',   'Cut airframe, balance CG & first maiden glide/flight'],
      ] },
  ] : [
    { name: 'Transmitter', sub: 'ESP32 + nRF24L01 · rc-link-new, target tx', links: [['3D model', 'design.html?example=hxtx'], ['Schematic', 'schematic.html?example=hxtx']],
      features: [
        ['sim',  'Shared link settings and 21-byte packet (8 channels, link ID, counter, CRC)'],
        ['done', 'Sends 100 times a second, checks every acknowledgement'],
        ['sim',  'Stick calibration: hold BOOT 2 s, saved in flash'],
        ['sim',  'Arm switch with power-on and throttle-low check'],
        ['done', '3-position MODE and AUX switches (Position / Altitude / Stabilize; Return home / off / Land now)'],
        ['done', 'Buzzer, RGB status light (GPIO 21/22), optional OLED screen (GPIO 14/15)'],
        ['done', 'Stick expo, broken-wire fault detection (quad: Land now, plane: Return home), band scanner (serial s), radio self-recovery'],
        ['done', 'Frequency hopping: 16 channels, a new one every packet (simulated with drift, losses, jamming, restarts)'],
        ['done', 'Link warnings: weak = beep every 2 s, lost = fast beeping'],
        ['sim',  'Pilot lock: fingerprint sensor (GPIO 34 / 2), optional'],
        ['sim',  'Aircraft tags: RC522 reader (GPIO 12) picks the model, optional'],
        ['sim',  'Settings from the phone over Bluetooth, with a code on the screen; never while armed'],
        ['done', '4×AA battery monitor (low 4.6 V / critical 4.4 V beeps)'],
        ['sim',  'Telemetry bridge to this app over Bluetooth (HangarX-TX)'],
        ['hw',   'First bench test'],
      ] },
    { name: 'Receiver', sub: 'Arduino Nano + nRF24L01 · rc-link-new, target rx_ppm (every aircraft)', links: [['Schematic', 'schematic.html?example=hxrx']],
      features: [
        ['done', 'Accepts only valid packets (link ID, protocol 7 CRC, range)'],
        ['sim',  'Two-stage failsafe: hold 250 ms, then failsafe'],
        ['sim',  'Quad: hands over to the flight controller ("link lost") · plane: cuts the motor'],
        ['done', 'Throttle forced low while disarmed'],
        ['done', '8 PWM outputs (plane) or 20 ms PPM frame on one wire (quad)'],
        ['done', 'Lost-model alarm: buzzer (A2) + RGB status light (A3/A4) + radio self-recovery'],
        ['done', 'Link quality sent back to the transmitter'],
        ['sim',  'Relays the quad\'s telemetry in every reply (wire in on RX0, CRC-16 checked)'],
        ['hw',   'First bench test (uploaded from Windows)'],
      ] },
    { name: 'Flight controller', sub: 'ESP32 on an F450 frame · quadcopter-new, target fc', links: [['3D model', 'design.html?example=hxquad'], ['Schematic', 'schematic.html?example=hxfc']],
      features: [
        ['done', 'YMFC-AL flight maths on the ESP32: PPM in, hardware PWM to the ESCs (GPIO 23 for M4), 250 Hz'],
        ['done', 'Mixer desaturation, crash/flip cutoff, armed watchdog, stuck-I²C bus recovery'],
        ['done', 'Arms only with switch cycled, throttle low, upright; won\'t-arm reasons sent in telemetry'],
        ['sim',  'Auto-land on link loss (6 scenarios), switch-off in flight, or critical battery'],
        ['sim',  'Barometer: steady 0.7 m/s descent, touchdown detection'],
        ['sim',  'Compass: tilt compensation (QMC5883L/P, HMC5883L), auto-mount + calibration'],
        ['sim',  'Return-to-home with wind hold: lands within ~2 m (simulated)'],
        ['sim',  'Flight modes: Altitude hold & Position hold with graceful sensor fallback'],
        ['sim',  'Auto IMU mounting (setup o, 3 poses), level calibration, ground I-term reset'],
        ['sim',  'Setup CLI & Web Serial Bench: s i r c m e o p v, motor vibration check, live params, 25 Hz blackbox'],
        ['done', 'Optional RGB status light (GPIO 32/33) + disarmed-only OLED screen (GPIO 18/19)'],
        ['sim',  'Telemetry 10×/s: attitude, height, battery, GPS, mode, events, sensor health'],
        ['hw',   'Bench check of IMU and compass directions, first hover'],
      ] },
  ];

  const ROAD = page ? page.ROAD : isC ? [
    ['sim',  '10 Dec', 'RC link rewritten', 'Shared packet, failsafe, calibration, arm switch, 8 PWM outputs (target rx_pwm)'],
    ['done', '16 Dec', 'Frequency hopping', '16-channel hop: a new channel every packet'],
    ['done', '21 Dec', 'Project-C Cessna manual, schematics & 3D', 'Foam-board Cessna 172 & DA-40 3D, ESC-BEC + servo schematics, checklist'],
    ['sim',  '22 Dec', 'Plane flight controller', 'Manual / Level / Cruise, Return home, Circle, link-loss glide: 15 simulated flights (plane-new, target fc)'],
    ['hw',   'When parts arrive', 'Buy in priority order', 'Transmitter + Nano rx first, then motor, ESC, 4× servos & 3S LiPo'],
    ['hw',   '', 'Bench & control check (PROPS OFF)', 'Calibration, D2–D5 servo directions, throttle lock while disarmed, failsafe'],
    ['hw',   '', 'Maiden glide & first flight', 'Verify 29% MAC CG balance; launch into wind over open grass'],
  ] : [
    ['sim',  '10 Dec', 'RC link rewritten', 'Shared packet, failsafe, calibration, arm switch, warnings'],
    ['sim',  '11 Dec', 'Flight controller moved to the ESP32', 'Auto-land, barometer, GPS, battery, compass, return-to-home'],
    ['sim',  '11 Dec', 'Setup menu, ESC calibration, docs', 'CHECKLIST, PARTS and WIRING for both projects'],
    ['done', '14 Dec', 'Build manual & telemetry to this app', 'Parts, steps, wiring, schematics, 3D; FC → RX → TX → Bluetooth → Live'],
    ['sim',  '15 Dec', 'Flight modes, screens, bench tools & 3D updates', 'Alt/Pos hold, RGB status LEDs, OLEDs, blackbox, params CLI, USB Bench, vibration check, wiring ERC'],
    ['hw', 'When parts arrive', 'Buy in priority order', 'See the Budget plan'],
    ['hw', '', 'Bench test (props off)', 'Setup menu / Bench (USB): s, o, i, r, c, m, e, vibration'],
    ['hw', '', 'First hover, then link-loss test', 'Low, over grass, calm air'],
    ['hw', '', 'Return-to-home test', 'Short distance first'],
  ];

  // ---------- Ticks (saved on this device) ----------
  const KEY = PID === 'q' ? 'hangarx.project' : `hangarx.project.${PID}`;
  let ticks = {};
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '{}');
    const done = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed.done : null;
    ticks = done && typeof done === 'object' && !Array.isArray(done) ? done : {};
  } catch { ticks = {}; }
  const saveTicks = () => { try { localStorage.setItem(KEY, JSON.stringify({ done: ticks })); } catch {} };
  const OWNED_VER = '2026-12-29', OWNED_KEY = KEY + '.owned';   // parts already bought: ticked once, then yours to change
  // Alternatives are shown but never counted in progress or totals.
  const allParts = D.PARTS.flatMap(g => g.items), allSteps = D.STEPS.flatMap(p => p.steps);
  const mainParts = allParts.filter(p => p[4] !== 'alt'), mainSteps = D.STEPS.filter(p => !p.alt).flatMap(p => p.steps);
  try {
    if (localStorage.getItem(OWNED_KEY) !== OWNED_VER) {
      for (const p of allParts) if (p[4] === 'own') ticks['p:' + p[0]] = true;
      saveTicks(); localStorage.setItem(OWNED_KEY, OWNED_VER);
    }
  } catch { /* storage blocked: nothing to remember */ }
  const NEED = { req: ['Required', 'need-req'], opt: ['Optional', 'need-opt'], own: ['Have it', 'need-own'], tool: ['Tool', 'need-tool'], alt: ['Alternative', 'need-alt'] };
  const fmtBr = n => `Br ${Math.round(n).toLocaleString('en-US')}`;

  function renderSummary() {
    const partsDone = mainParts.filter(p => ticks['p:' + p[0]]).length, stepsDone = mainSteps.filter(s => ticks['s:' + s[0]]).length;
    const featureCount = st => DEVICES.flatMap(d => d.features).filter(f => f[0] === st).length;
    $('kpis').innerHTML = [
      ['Parts ticked', `${partsDone} / ${mainParts.length}`, 'saved on this device'],
      ['Build steps done', `${stepsDone} / ${mainSteps.length}`, page?.words?.steps || 'from software to first flights'],
      ['Firmware', page?.firmware || '3 / 3', `${featureCount('sim')} features tested on the laptop`],
      ['Hardware', partsDone ? 'started' : 'not yet', page?.words?.hw || 'nothing flown yet'],
    ].map(([l, v, sub]) => `<div class="kpi"><span class="kpi-label">${l}</span><span class="kpi-value">${v}</span><span class="kpi-sub">${sub}</span></div>`).join('');
    const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
    $('progress').innerHTML = [['Parts', pct(partsDone, mainParts.length)], ['Build', pct(stepsDone, mainSteps.length)]]
      .map(([l, v]) => `<div class="proj-bar"><span>${l}</span><div class="kpi-meter" role="progressbar" aria-valuenow="${v}" aria-valuemin="0" aria-valuemax="100" aria-label="${l} ${v} %"><i style="width:${v}%"></i></div><b>${v} %</b></div>`).join('');
    $('partsCount').textContent = `${partsDone} / ${mainParts.length}`;
    $('stepsCount').textContent = `${stepsDone} / ${mainSteps.length}`;
    D.PARTS.forEach((g, i) => {
      const done = g.items.filter(p => ticks['p:' + p[0]]).length, el = document.getElementById(`pgroup-${i}`);
      if (el) el.textContent = `${done} / ${g.items.length}`;
    });
    D.STEPS.forEach((ph, i) => {
      const done = ph.steps.filter(s => ticks['s:' + s[0]]).length, el = document.getElementById(`phase-${i}`);
      if (el) el.textContent = `${done} / ${ph.steps.length}`;
    });
  }

  // Pins, supplies and component values as small chips, so they stand out in the text
  const PIN_RE = /\b(GPIO \d+|D\d{1,2}|A[0-7]|RX0|3V3|VIN|GND|BOOT|\d+(?:\.\d+)? V|\d+ ?k?Ω|\d+ ?(?:µF|nF))(?![\w])/g;
  const chips = t => esc(t).replace(PIN_RE, '<span class="pin">$1</span>');
  const artReal = id => (typeof HX_PART_ART !== 'undefined' ? HX_PART_ART.real(id) : '');
  const artSch  = id => (typeof HX_PART_ART !== 'undefined' ? HX_PART_ART.sch(id) : '');

  // ---------- Parts (organized by subsystem, with real look + schematic) ----------
  const known = (pred) => allParts.filter(pred).reduce((t, p) => t + p[2] * p[3], 0);
  let partFilter = 'all';
  const matchFilter = p => partFilter === 'all' ? true
    : partFilter === 'req' ? p[4] === 'req'
    : partFilter === 'opt' ? p[4] === 'opt'
    : partFilter === 'alt' ? p[4] === 'alt'
    : partFilter === 'need' ? (!ticks['p:' + p[0]] && (p[4] === 'req' || p[4] === 'opt'))
    : (p[4] === 'own' || p[4] === 'tool');

  const syncToggle = (sel, btnId) => {
    const btn = $(btnId); if (!btn) return;
    const boxes = [...document.querySelectorAll(sel)];
    btn.disabled = !boxes.length;
    btn.textContent = boxes.some(d => d.open) ? 'Collapse all' : 'Expand all';
  };
  const wireToggle = (listId, sel, btnId) => {
    const btn = $(btnId);
    if (btn) btn.onclick = () => {
      const boxes = [...document.querySelectorAll(sel)];
      const openAny = boxes.some(d => d.open);
      boxes.forEach(d => d.open = !openAny);
      syncToggle(sel, btnId);
    };
    const host = $(listId);
    if (host) host.addEventListener('toggle', () => syncToggle(sel, btnId), true);
  };

  function renderPartsBar() {
    const bar = $('partsBar'); if (!bar) return;
    const opts = [['all', `All (${allParts.length})`], ['req', 'Required'], ['opt', 'Optional'], ['alt', 'Alternatives'], ['need', 'Still needed'], ['have', 'Have / Tools']];
    bar.innerHTML = `<div class="seg" role="group" aria-label="Filter parts">${opts.map(([k, l]) =>
      `<button class="seg-btn" type="button" data-pfilter="${k}" aria-pressed="${partFilter === k}">${esc(l)}</button>`).join('')}</div>
      <span class="spacer"></span>
      <button class="btn sm" type="button" id="partsToggleAll">Expand all</button>`;
    bar.querySelectorAll('[data-pfilter]').forEach(b => b.onclick = () => { partFilter = b.dataset.pfilter; renderPartsBar(); renderParts(); });
    wireToggle('partsList', '.parts-group', 'partsToggleAll');
    syncToggle('.parts-group', 'partsToggleAll');
  }

  function renderParts() {
    const openState = new Map([...document.querySelectorAll('.parts-group')].map(d => [d.dataset.gidx, d.open]));
    $('partsList').innerHTML = D.PARTS.map((g, gi) => {
      const items = g.items.filter(matchFilter);
      if (!items.length) return '';
      const sub = g.items.reduce((t, p) => t + p[2] * p[3], 0);
      const isOpen = openState.has(String(gi)) ? openState.get(String(gi)) : false;
      return `
      <details class="proj-phase parts-group${g.alt ? ' is-alt' : ''}" data-gidx="${gi}"${isOpen ? ' open' : ''}>
        <summary><span class="ph-num">${gi + 1}</span><span class="ph-name">${esc(g.group)}</span>${sub ? `<span class="file-chip">${fmtBr(sub)}</span>` : ''}<span class="pill" id="pgroup-${gi}"></span></summary>
        <div class="parts-grid">${items.map(([id, name, qty, price, need, note, links]) => `
          <div class="part-card">
            <div class="part-card-head">
              <label class="part-tick"><input type="checkbox" data-tick="p:${id}"${ticks['p:' + id] ? ' checked' : ''}><span class="pl-name">${qty > 1 ? `<b>${qty} ×</b> ` : ''}${esc(name)}</span></label>
              <span class="pl-side"><span class="need ${NEED[need][1]}">${NEED[need][0]}</span><span class="pl-price">${price ? fmtBr(price * qty) : '–'}</span>${note ? `<button type="button" class="info-btn" data-info-title="${esc(name)}" data-info-body="${esc(note)}" aria-label="Details for ${esc(name)}">i</button>` : ''}</span>
            </div>
            ${links && links.length ? `<div class="part-links">${links.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener"${l.stock ? '' : ' class="out"'}>${esc(l.label)} ↗<small>${fmtBr(l.price)}${l.stock ? '' : ' · out of stock'}</small></a>`).join('')}</div>` : ''}
            <div class="part-visuals">
              <div class="part-vis"><span class="part-vis-lbl">Real look</span>${artReal(id)}</div>
              <div class="part-vis part-vis-sch"><span class="part-vis-lbl">Schematic</span>${artSch(id)}</div>
            </div>
          </div>`).join('')}</div>
      </details>`;
    }).join('') || '<p class="hint">Nothing matches this filter.</p>';
    renderSummary();
    syncToggle('.parts-group', 'partsToggleAll');
  }
  renderPartsBar();
  renderParts();
  const reqBr = known(p => p[4] === 'req'), optBr = known(p => p[4] === 'opt');
  $('partsTotal').innerHTML = `Still to buy, required: <b>${fmtBr(reqBr)}</b>${optBr ? ` · optional: <b>${fmtBr(optBr)}</b>` : ''}. Parts marked "Have it" and tools aren't counted. Vector 4 prices and stock read on ${esc(HX_SHOP.checked)}: check at the counter.`;

  // ---------- Steps ----------
  if ($('stepsBar')) {
    $('stepsBar').innerHTML = `<span class="bar-note"><b>${D.STEPS.length}</b> build phases · collapsed until you open one</span><span class="spacer"></span><button class="btn sm" type="button" id="stepsToggleAll">Expand all</button>`;
  }
  $('stepsList').innerHTML = D.STEPS.map((ph, i) => {
    const [num, ...rest] = ph.phase.split(' · ');
    return `
    <details class="proj-phase step-phase${ph.alt ? ' is-alt' : ''}">
      <summary><span class="ph-num">${esc(num)}</span><span class="ph-name">${esc(rest.join(' · '))}</span>${ph.alt ? '<span class="need need-alt">Alternative · not counted</span>' : ''}<span class="pill" id="phase-${i}"></span></summary>
      <ol class="proj-steps">${ph.steps.map(([id, title, lines, check], k) => `
        <li>
          <div class="step-row">
            <label class="step-tick"><input type="checkbox" data-tick="s:${id}"${ticks['s:' + id] ? ' checked' : ''}><span class="st-num">${num}.${k + 1}</span><b>${esc(title)}</b></label>
            <button type="button" class="btn sm step-open" data-step-phase="${i}" data-step-idx="${k}">Details</button>
          </div>
        </li>`).join('')}</ol>
    </details>`;
  }).join('');
  wireToggle('stepsList', '.step-phase', 'stepsToggleAll');
  syncToggle('.step-phase', 'stepsToggleAll');
  $('stepsList').addEventListener('click', e => {
    const b = e.target.closest('[data-step-phase]');
    if (!b) return;
    const ph = D.STEPS[+b.dataset.stepPhase];
    const s = ph && ph.steps[+b.dataset.stepIdx];
    if (!s) return;
    const sections = [{ heading: 'Instructions', items: s[2] }];
    if (s[3]) sections.push({ heading: 'Done when', text: s[3] });
    UI.info({ title: s[1], message: ph.phase, sections });
  });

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
    <h4 class="proj-h4${w.alt ? ' is-alt' : ''}">${esc(w.device)}</h4>
    <div class="proj-table-wrap"><table class="proj-table wiring"><thead><tr><th>From</th><th>To</th><th class="col-info"></th></tr></thead>
      <tbody>${w.rows.map(r => `<tr><td>${dot(wireType(r))}${esc(r[0])}</td><td>${chips(r[1])}</td><td class="col-info">${r[2] ? `<button type="button" class="info-btn" data-info-title="${esc(r[0] + ' → ' + r[1])}" data-info-body="${esc(r[2])}" aria-label="Wiring note">i</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`).join('');
  $('wireKey').innerHTML = Object.values(WIRE).map(([c, l]) => `<span class="wk"><span class="wdot" style="background:${c}"></span>${l}</span>`).join('');
  const fileScope = f => /flash/i.test(f) ? 'flash' : /setup menu/i.test(f) ? 'menu' : /rc_link|rc_hop|platformio/i.test(f) ? 'link' : /TX \/ RX/i.test(f) ? 'all' : /TX/i.test(f) ? 'tx' : /Airframe/i.test(f) ? 'menu' : 'fc';
  let settingFilter = 'all';
  const matchSetting = r => settingFilter === 'all' ? true
    : page?.settingTabs ? page.settingTabs.some(t => t[0] === settingFilter && t[2].test(r[0]))
    : settingFilter === 'fc' ? /^(FC config|FC \(flash\))/.test(r[0])
    : settingFilter === 'menu' ? /setup menu/i.test(r[0])
    : settingFilter === 'air' ? /^(Airframe|platformio)/.test(r[0])
    : /^(rc_|TX|platformio)/.test(r[0]);
  function renderSettings() {
    const rows = D.SETTINGS.filter(matchSetting);
    if ($('settingsCount')) $('settingsCount').textContent = `${rows.length} / ${D.SETTINGS.length} settings`;
    if ($('settingsBar')) {
      const sopts = page?.settingTabs ? [['all', `All (${D.SETTINGS.length})`], ...page.settingTabs] : wing || page
        ? [['all', `All (${D.SETTINGS.length})`], ['link', 'RC link & TX'], ['air', 'Airframe & PWM']]
        : [['all', `All (${D.SETTINGS.length})`], ['fc', 'FC firmware'], ['menu', 'FC setup CLI'], ['link', 'RC link & TX']];
      $('settingsBar').innerHTML = `<div class="seg" role="group" aria-label="Filter settings">${sopts.map(([k, l]) =>
        `<button class="seg-btn" type="button" data-sfilter="${k}" aria-pressed="${settingFilter === k}">${esc(l)}</button>`).join('')}</div>`;
      $('settingsBar').querySelectorAll('[data-sfilter]').forEach(b => b.onclick = () => { settingFilter = b.dataset.sfilter; renderSettings(); });
    }
    $('settingsTable').innerHTML = `<thead><tr><th>File</th><th>Setting</th><th>Now</th><th class="col-info"></th></tr></thead><tbody>${rows.map(r =>
      `<tr><td><span class="file-chip scope-${fileScope(r[0])}">${esc(r[0])}</span></td><td><code class="set-key">${esc(r[1])}</code></td><td><span class="set-now">${esc(r[2])}</span></td><td class="col-info"><button type="button" class="info-btn" data-info-title="${esc(r[1])}" data-info-body="${esc(r[0] + ' · Current: ' + r[2] + '\n\n' + r[3])}" aria-label="Details for ${esc(r[1])}">i</button></td></tr>`).join('')}</tbody>`;
  }
  renderSettings();

  const troubleCat = ([p, c, f, own]) => {               // own = the row names its tab itself (page.troubleTabs)
    if (own && page?.troubleTabs) return page.troubleTabs.find(t => t[0] === own);
    const t = `${p} ${c} ${f}`.toLowerCase();
    if (/nrf24|link %|receiver alarm|band scan|channel \(0|radio re-set/.test(t)) return ['radio', 'Radio & link'];
    if (/arm|stick fault|gyro calibration|motors kept running/.test(t)) return ['arm', 'Arming & safety'];
    if (/motor|servo|aileron|elevator|rudder|prop|cg|tail-heavy|drift|wobbled|esc signal/.test(t)) return ['flight', wing ? 'Servos & flight' : 'Motors & flight'];
    if (/imu|battery|status light|gps|compass|barometer|mode|bec/.test(t)) return ['sensor', wing ? 'Power & BEC' : 'Sensors & power'];
    return ['app', 'App & USB'];
  };
  let troubleFilter = 'all', troubleQuery = '';
  function renderTrouble() {
    const q = troubleQuery.trim().toLowerCase();
    const rows = D.TROUBLE.map(r => ({ r, cat: troubleCat(r) })).filter(({ r, cat }) =>
      (troubleFilter === 'all' || cat[0] === troubleFilter) && (!q || r.join(' ').toLowerCase().includes(q)));
    if ($('troubleCount')) $('troubleCount').textContent = `${rows.length} / ${D.TROUBLE.length} checks`;
    $('troubleTable').innerHTML = rows.length
      ? `<thead><tr><th>Problem</th><th class="col-info">Fix</th></tr></thead><tbody>${rows.map(({ r, cat }, idx) =>
          `<tr class="tr-row tr-${cat[0]}" data-tr-idx="${idx}" style="cursor:pointer"><td><div class="tr-prob"><span class="tr-badge tr-${cat[0]}">${esc(cat[1])}</span><b>${esc(r[0])}</b></div></td><td class="col-info"><button type="button" class="btn sm tr-open" data-tr-prob="${esc(r[0])}" data-tr-cause="${esc(r[1])}" data-tr-fix="${esc(r[2])}">View</button></td></tr>`).join('')}</tbody>`
      : `<tbody><tr><td colspan="2" class="hint">No troubleshooting entry matches "${esc(troubleQuery)}".</td></tr></tbody>`;
    $('troubleTable').querySelectorAll('[data-tr-prob]').forEach(btn => {
      btn.onclick = ev => {
        ev.stopPropagation();
        UI.info({ title: btn.dataset.trProb, sections: [{ heading: 'Likely cause', text: btn.dataset.trCause }, { heading: 'How to fix', text: btn.dataset.trFix }] });
      };
    });
    $('troubleTable').querySelectorAll('tr.tr-row').forEach(tr => {
      tr.onclick = () => tr.querySelector('[data-tr-prob]')?.click();
    });
  }
  if ($('troubleBar')) {
    const topts = page?.troubleTabs ? [['all', `All (${D.TROUBLE.length})`], ...page.troubleTabs] : [['all', `All (${D.TROUBLE.length})`], ['radio', 'Radio & link'], ['arm', 'Arming & safety'], ['flight', wing ? 'Servos & flight' : 'Motors & flight'], ['sensor', wing ? 'Power & BEC' : 'Sensors & power'], ['app', 'App & USB']];
    $('troubleBar').innerHTML = `<div class="seg" role="group" aria-label="Filter troubleshooting">${topts.map(([k, l]) =>
      `<button class="seg-btn" type="button" data-tfilter="${k}" aria-pressed="${troubleFilter === k}">${esc(l)}</button>`).join('')}</div>
      <div class="search-wrap trouble-search"><input type="search" id="troubleSearch" placeholder="Search symptom, pin, error…" aria-label="Filter troubleshooting"></div>`;
    $('troubleBar').querySelectorAll('[data-tfilter]').forEach(b => b.onclick = () => {
      troubleFilter = b.dataset.tfilter;
      $('troubleBar').querySelectorAll('[data-tfilter]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.tfilter === troubleFilter)));
      renderTrouble();
    });
    const ts = $('troubleSearch');
    if (ts) ts.oninput = () => { troubleQuery = ts.value; renderTrouble(); };
  }
  renderTrouble();

  // ---------- Status (device cards) and roadmap ----------
  const devTheme = ['tx', 'rx', 'fc'];
  $('legend').innerHTML = Object.keys(STATUS).map(chip).join('');
  $('status').innerHTML = DEVICES.map((d, di) => {
    const simN = d.features.filter(f => f[0] === 'sim').length;
    const doneN = d.features.filter(f => f[0] === 'done').length;
    const readyPct = Math.round(100 * (simN + doneN) / d.features.length);
    return `
    <article class="dz-card proj-device dev-${devTheme[di] || 'fc'}">
      <div class="dz-card-head"><h3>${esc(d.name)}: what's done</h3><span class="pill dev-pill">${simN + doneN} / ${d.features.length} ready</span></div>
      <p class="proj-sub">${esc(d.sub)}</p>
      <div class="dev-meter" aria-hidden="true"><i style="width:${readyPct}%"></i></div>
      <ul class="proj-feats">${d.features.map(([s, t]) => `<li class="${STATUS[s].cls}">${chip(s)}<span>${chips(t)}</span></li>`).join('')}</ul>
      ${d.links && d.links.length ? `<div class="proj-links">${d.links.map(([l, href]) => `<a class="btn sm" href="${esc(href)}">${esc(l)}</a>`).join('')}</div>` : ''}
    </article>`;
  }).join('');
  const roadDone = ROAD.filter(([s]) => s === 'sim' || s === 'done').length;
  if ($('roadCount')) $('roadCount').textContent = `${roadDone} / ${ROAD.length} milestones ready`;
  $('road').innerHTML = ROAD.map(([s, when, t, sub]) =>
    `<li class="${STATUS[s].cls}"><span class="road-dot" aria-hidden="true">${STATUS[s].icon}</span><div class="road-body">${when ? `<span class="road-when">${esc(when)}</span>` : '<span class="road-when next">Next</span>'}<b>${esc(t)}</b></div>${sub ? `<button type="button" class="info-btn" data-info-title="${esc(t)}" data-info-body="${esc(sub)}" aria-label="Details for ${esc(t)}">i</button>` : ''}${chip(s)}</li>`).join('');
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

  if (page) page.system(svg, { node, arrow, el });
  else if (isC) {
    // The same transmitter and receiver as the quad; the plane's flight controller sits between them and the servos.
    const app = node(svg, 360, 14, 220, 84, 'Companion app', ['Live instruments, telemetry, Sim'], 'sim', { tag: 'TX (Bluetooth)' });
    const tx  = node(svg, 10, 142, 215, 134, 'Transmitter', ['ESP32 + nRF24 PA+LNA (adapter)', 'Same TX for every aircraft', 'MODE: Manual/Level/Cruise', '4×AA (4.8–6 V) → VIN'], 'sim');
    const rx  = node(svg, 360, 142, 205, 134, 'Receiver', ['Arduino Nano + nRF24 (rx_ppm)', 'Same as the quad', 'Alarm + RGB status light'], 'done');
    const fc  = node(svg, 665, 142, 205, 134, 'Plane flight controller', ['ESP32 · same board as quad', 'Level / Cruise / RTH / Circle', 'Link lost: home, then glide'], 'sim');
    const es  = node(svg, 895, 142, 100, 134, 'Airframe', ['ESC 30A BEC', '4 × servo', '2814 motor'], 'hw', { tag: 'To build' });
    arrow(svg, tx.x + tx.w, tx.cy - 18, rx.x, rx.cy - 18, ['2.4 GHz · 100/s', '16-channel hop']);
    arrow(svg, rx.x, rx.cy + 20, tx.x + tx.w, tx.cy + 20, ['link quality', '+ telemetry'], { dy: 36 });
    arrow(svg, rx.x + rx.w, rx.cy - 18, fc.x, fc.cy - 18, 'PPM · 8 ch');
    arrow(svg, fc.x, fc.cy + 20, rx.x + rx.w, rx.cy + 20, 'telemetry', { dy: 22 });
    arrow(svg, fc.x + fc.w, fc.cy, es.x, es.cy, 'servos + ESC', { dy: -75 });
    arrow(svg, tx.cx, tx.y, app.x, app.cy, 'Bluetooth', { dx: -30, dy: -6 });
    const S = [['IMU', 'MPU-6500/6050', 'required', 'sim'], ['Barometer', 'BMP280', 'optional', 'sim'], ['GPS', 'NEO-6M', 'optional', 'sim'],
               ['Battery sense', '33k / 10k + 100nF', 'optional', 'sim'], ['Status light', 'RGB LED (32/33)', 'optional', 'done'], ['Buzzer', 'GPIO 13', 'optional', 'done']];
    S.forEach(([t, l, req, st], i) => {
      const n = node(svg, 224 + i * 129, 330, 123, 84, t, [l], st, { optional: req === 'optional', tag: req === 'required' ? 'Required' : 'Optional' });
      el(svg, 'line', { x1: n.cx, y1: n.y, x2: fc.x + 25 + i * 31, y2: fc.y + fc.h, class: `dg-edge thin${req === 'optional' ? ' dashed' : ''}` });
    });
    el(svg, 'text', { x: 14, y: 372, class: 'dg-note' }, 'Without the flight controller, the receiver');
    el(svg, 'text', { x: 14, y: 390, class: 'dg-note' }, 'can drive the servos (target rx_pwm): alternative.');
  } else {
    const app = node(svg, 360, 14, 220, 84, 'Companion app', ['Live instruments, Bench (USB), log'], 'sim', { tag: 'Aircraft (Bluetooth)' });
    const tx  = node(svg, 10, 142, 215, 134, 'Transmitter', ['ESP32 + nRF24 PA+LNA (adapter)', 'Sticks, arm, MODE + AUX', 'Buzzer, RGB LED, OLED (opt)', '4×AA (4.8–6 V) → VIN'], 'sim');
    const rx  = node(svg, 360, 142, 205, 134, 'Receiver', ['Arduino Nano + nRF24', 'Failsafe: hand over / cut', 'Alarm + RGB status light'], 'done');
    const fc  = node(svg, 665, 142, 205, 134, 'Flight controller', ['ESP32 · 250 Hz · USB Bench', 'Auto-land, RTH, Alt/Pos hold', 'Blackbox, params, OLED (opt)'], 'sim');
    const es  = node(svg, 895, 142, 100, 134, 'Motors', ['4 × ESC 30A', '4 × motor', 'F450'], 'hw', { tag: 'To buy' });
    arrow(svg, tx.x + tx.w, tx.cy - 18, rx.x, rx.cy - 18, ['2.4 GHz · 100/s', '16-channel hop']);
    arrow(svg, rx.x, rx.cy + 20, tx.x + tx.w, tx.cy + 20, ['link quality', '+ telemetry'], { dy: 36 });
    arrow(svg, rx.x + rx.w, rx.cy - 18, fc.x, fc.cy - 18, 'PPM · 8 ch');
    arrow(svg, fc.x, fc.cy + 20, rx.x + rx.w, rx.cy + 20, 'telemetry', { dy: 22 });
    arrow(svg, fc.x + fc.w, fc.cy, es.x, es.cy, 'PWM', { dy: -75 });
    arrow(svg, tx.cx, tx.y, app.x, app.cy, 'Bluetooth', { dx: -30, dy: -6 });
    const S = [['IMU', 'MPU-6050', 'required', 'sim'], ['Barometer', 'BMP280', 'optional', 'sim'], ['GPS + compass', 'M8N', 'optional', 'sim'],
               ['Battery sense', '33k / 10k + 100nF', 'optional', 'sim'], ['Status light', 'RGB LED (32/33)', 'optional', 'done'], ['OLED + buzzer', '18/19 · GPIO 13', 'optional', 'done']];
    S.forEach(([t, l, req, st], i) => {
      const n = node(svg, 224 + i * 129, 330, 123, 84, t, [l], st, { optional: req === 'optional', tag: req === 'required' ? 'Required' : 'Optional' });
      el(svg, 'line', { x1: n.cx, y1: n.y, x2: fc.x + 25 + i * 31, y2: fc.y + fc.h, class: `dg-edge thin${req === 'optional' ? ' dashed' : ''}` });
    });
    el(svg, 'text', { x: 14, y: 372, class: 'dg-note' }, 'Optional parts are detected at start-up:');
    el(svg, 'text', { x: 14, y: 390, class: 'dg-note' }, 'missing = warning, it still flies.');
  }

  // ---------- Motor / control map ----------
  const mm = $('motorMap');
  const mdefs = el(mm, 'defs', {});
  const m2 = el(mdefs, 'marker', { id: 'arrowM', viewBox: '0 0 10 10', refX: 6, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' });
  el(m2, 'path', { d: 'M0,0 L10,5 L0,10 z', class: 'dg-arrowhead yellow' });
  if (page) page.map(mm, el);
  else if (isC) {
    // Top view of Cessna: wing, fuselage, prop, tail, CG mark and PWM channels
    el(mm, 'text', { x: 160, y: 18, class: 'mm-label', 'text-anchor': 'middle' }, 'NOSE / PROP (ESC: GPIO 27)');
    el(mm, 'line', { x1: 120, y1: 32, x2: 200, y2: 32, stroke: '#f1ab15', 'stroke-width': 4, 'stroke-linecap': 'round' });
    el(mm, 'path', { d: 'M148,46 L172,46 L167,252 L153,252 Z', class: 'mm-body' });
    el(mm, 'rect', { x: 24, y: 88, width: 272, height: 52, rx: 6, class: 'mm-body' }); // main wing
    el(mm, 'rect', { x: 34, y: 128, width: 72, height: 12, rx: 3, fill: '#f1ab15' });   // left aileron
    el(mm, 'rect', { x: 214, y: 128, width: 72, height: 12, rx: 3, fill: '#f1ab15' }); // right aileron
    el(mm, 'rect', { x: 102, y: 236, width: 116, height: 24, rx: 4, class: 'mm-body' }); // h-stab
    el(mm, 'rect', { x: 106, y: 252, width: 108, height: 9, rx: 2, fill: '#38bdf8' });  // elevator
    el(mm, 'rect', { x: 157, y: 224, width: 6, height: 42, rx: 2, fill: '#c4b5fd' });   // rudder
    el(mm, 'line', { x1: 24, y1: 103, x2: 296, y2: 103, stroke: '#34d399', 'stroke-width': 2, 'stroke-dasharray': '5 4' });
    el(mm, 'circle', { cx: 160, cy: 103, r: 6, fill: '#34d399' });
    el(mm, 'text', { x: 160, y: 80, class: 'mm-dir', 'text-anchor': 'middle' }, 'CG ~29% CHORD');
    el(mm, 'text', { x: 70, y: 156, class: 'mm-dir', 'text-anchor': 'middle' }, 'L AIL (GPIO 25)');
    el(mm, 'text', { x: 250, y: 156, class: 'mm-dir', 'text-anchor': 'middle' }, 'R AIL (GPIO 25)');
    el(mm, 'text', { x: 160, y: 280, class: 'mm-dir', 'text-anchor': 'middle' }, 'ELE (26) · RUD (23)');
  } else {
    const C = [160, 160], M = [[1, 240, 80, 'ccw'], [2, 240, 240, 'cw'], [3, 80, 240, 'ccw'], [4, 80, 80, 'cw']];
    for (const [, x, y] of M) el(mm, 'line', { x1: C[0], y1: C[1], x2: x, y2: y, class: 'mm-arm' });
    el(mm, 'rect', { x: 132, y: 128, width: 56, height: 64, rx: 6, class: 'mm-body' });
    el(mm, 'path', { d: 'M160,22 L174,48 L146,48 z', class: 'mm-nose' });
    el(mm, 'text', { x: 160, y: 16, class: 'mm-label', 'text-anchor': 'middle' }, 'FRONT');
    for (const [n, x, y, dir] of M) {
      el(mm, 'circle', { cx: x, cy: y, r: 34, class: 'mm-prop' });
      el(mm, 'text', { x, y: y + 9, class: 'mm-num', 'text-anchor': 'middle' }, String(n));
      const r = 44, a0 = dir === 'cw' ? -150 : -30, a1 = dir === 'cw' ? -30 : -150, rad = d => d * Math.PI / 180;
      const p0 = [x + r * Math.cos(rad(a0)), y + r * Math.sin(rad(a0))], p1 = [x + r * Math.cos(rad(a1)), y + r * Math.sin(rad(a1))];
      el(mm, 'path', { d: `M${p0[0].toFixed(1)},${p0[1].toFixed(1)} A${r},${r} 0 0 ${dir === 'cw' ? 1 : 0} ${p1[0].toFixed(1)},${p1[1].toFixed(1)}`, class: 'mm-spin', 'marker-end': 'url(#arrowM)' });
      el(mm, 'text', { x, y: y + (y < 160 ? 58 : -48), class: 'mm-dir', 'text-anchor': 'middle' }, dir === 'cw' ? 'CW' : 'CCW');
    }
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
    if (page) { page.power(pv, { box, wire, tag, el }); return; }
    if (isC) {
      wire([[140, 72], [178, 72]], 'hi'); wire([[246, 72], [290, 72]], 'hi');
      wire([[460, 56], [560, 56]], 'motor'); wire([[460, 72], [560, 72]], 'motor'); wire([[460, 88], [560, 88]], 'motor');
      box(20, 40, 120, 64, 'LiPo 3S', ['11.1 V · 2200+'], 'bat');
      box(178, 52, 68, 40, 'XT60', null);
      box(290, 32, 170, 84, 'ESC 30A + BEC', ['KEEP +5 V BEC wire', 'feeds FC, receiver, servos'], 'pdb');
      el(pv, 'circle', { cx: 590, cy: 72, r: 28, class: 'pw-motor' });
      el(pv, 'text', { x: 590, y: 76, class: 'pw-mnum', 'text-anchor': 'middle' }, '2814');
      wire([[375, 116], [375, 198], [150, 198], [150, 240]], 'v5');
      wire([[375, 198], [530, 198], [530, 240]], 'v5');
      el(pv, 'circle', { cx: 375, cy: 198, r: 4, class: 'pw-node v5' });
      tag(386, 188, '5 V BEC', 'v5');
      box(50, 240, 210, 72, 'Plane FC + receiver', ['ESP32 VIN · Nano 5 V (rx_ppm)', 'GPIO 25/26/27/23 signals out'], 'fc');
      box(430, 240, 260, 72, '4 × Micro servos (9g)', ['Ail (25) · Ele (26) · Rud (23)', '+5 V & GND from BEC'], 'sens');
      tag(50, 355, 'One 5 V supply only: the ESC red wire (2 A), or better a separate 3 A supply. All grounds joined.', 'note');
      return;
    }
    const res = (x, y, label) => {                          // vertical resistor zig-zag from y to y+34
      el(pv, 'polyline', { points: `${x},${y} ${x},${y + 5} ${x - 6},${y + 8} ${x + 6},${y + 13} ${x - 6},${y + 18} ${x + 6},${y + 23} ${x - 6},${y + 28} ${x},${y + 30} ${x},${y + 34}`, class: 'pw-wire sense' });
      tag(x + 12, y + 21, label, 'res');
    };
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
    wire([[332, 114], [332, 250]], 'v5'); wire([[332, 196], [120, 196], [120, 250]], 'v5');
    el(pv, 'circle', { cx: 332, cy: 196, r: 4, class: 'pw-node v5' });
    tag(340, 186, '5 V', 'v5');
    box(262, 250, 160, 64, 'ESP32 flight ctrl', ['VIN 5 V · 3V3 out'], 'fc');
    box(40, 250, 160, 64, 'Receiver (Nano)', ['5 V'], 'rx');
    wire([[500, 220], [500, 236]], 'sense'); res(500, 236, '33k');
    wire([[500, 270], [500, 284]], 'sense'); el(pv, 'circle', { cx: 500, cy: 277, r: 4, class: 'pw-node sense' });
    wire([[500, 277], [422, 277]], 'sense'); tag(430, 270, 'GPIO 35', 'sense');
    wire([[458, 277], [458, 297]], 'sense'); el(pv, 'circle', { cx: 458, cy: 277, r: 3.5, class: 'pw-node sense' });
    el(pv, 'path', { d: 'M449 297 h18 M449 303 h18', class: 'pw-wire sense' }); tag(424, 308, '100 nF', 'res');
    wire([[458, 303], [458, 330]], 'sense');
    res(500, 284, '10k'); wire([[500, 318], [500, 330]], 'sense');
    wire([[458, 330], [500, 330]], 'sense');
    el(pv, 'path', { d: 'M476 330 h36 M484 335 h20 M490 340 h8', class: 'pw-gnd' });
    wire([[342, 314], [342, 370], [540, 370]], 'v33'); tag(350, 362, '3.3 V', 'v33');
    box(540, 340, 200, 60, 'MPU-6050 · baro · mag · OLED', ['3.3 V from the ESP32'], 'sens');
    el(pv, 'path', { d: 'M645 222 v14', class: 'pw-wire v5 dashed' });
    el(pv, 'path', { d: 'M638 238 l14 14 M652 238 l-14 14', class: 'pw-x' });
    tag(600, 268, 'ESC red 5 V wires:', 'warn'); tag(600, 284, 'not connected', 'warn');
    tag(20, 408, 'All grounds connected together.', 'note');
  })();

  // ---------- Schematic sheet viewer & downloads ----------
  async function downloadSheet(url, name, fmt) {
    const saveBlob = (blob, file) => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    try {
      const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const raw = await r.text();
      if (fmt === 'svg') {
        saveBlob(new Blob([raw], { type: 'image/svg+xml' }), `${name}.svg`);
        UI.toast(`Downloaded ${name}.svg`);
        return;
      }
      if (fmt === 'pdf') {
        const paperSvg = raw.replace(/^<\?xml[^>]*>\s*/, '').replace(/<svg\b([^>]*)>/, (_, attrs) =>
          /\bclass=/.test(attrs) ? `<svg${attrs.replace(/\bclass="([^"]*)"/, 'class="$1 paper"')}>` : `<svg class="paper"${attrs}>`);
        UI.printHTML(`<!DOCTYPE html><html><head><title>${esc(name)}</title><style>@page{size:A4 landscape;margin:8mm}html,body{margin:0}svg{width:100%;height:auto;display:block}</style></head><body>${paperSvg}</body></html>`, name);
        return;
      }
      const img = new Image();
      const svgUrl = URL.createObjectURL(new Blob([raw], { type: 'image/svg+xml' }));
      await new Promise((res, rej) => {
        img.onload = () => {
          const c = document.createElement('canvas'); c.width = 2960; c.height = 2100;
          const ctx = c.getContext('2d'); ctx.fillStyle = '#fbf8ef'; ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(svgUrl);
          c.toBlob(b => {
            if (!b) { rej(new Error('PNG export failed')); return; }
            saveBlob(b, `${name}.png`); UI.toast(`Downloaded ${name}.png`); res();
          });
        };
        img.onerror = () => { URL.revokeObjectURL(svgUrl); rej(new Error('could not render sheet')); };
        img.src = svgUrl;
      });
    } catch (e) { UI.toast(`Download failed: ${e.message}`, 3500); }
  }
  document.querySelectorAll('[data-airframe]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    try { (await import('./airframe-guide.js')).openAirframeGuide(b.dataset.airframe); } catch (e) { console.error(e); UI.toast('Could not open the guide. Check the connection and try again.'); } finally { b.disabled = false; }
  });
  // Every sheet that has a wiring guide shows its button right here, not only inside the full-screen viewer
  document.querySelectorAll('.proj-sheet-card').forEach(c => {
    const sheet = c.querySelector('[data-sheet]'), bar = c.querySelector('.proj-sheet-actions'); if (!sheet || !bar || !window.BuildSteps?.has(sheet.dataset.sheet)) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm primary'; b.textContent = '▶ Wire it step by step';
    b.onclick = () => BuildSteps.open(sheet.dataset.sheet, sheet.dataset.title, b); bar.prepend(b);
  });
  // Soldering / breadboard guide (js/solder-guide.js), opened from the page itself
  document.querySelectorAll('[data-solder]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    try { (await import('./solder-guide.js')).openSolderGuide(b.dataset.solder, b.dataset.solderCraft || 'quad', b.dataset.solderMode || 'pb'); } catch (e) { console.error(e); UI.toast('Could not open the guide. Check the connection and try again.'); } finally { b.disabled = false; }
  });
  document.querySelectorAll('[data-dl-sheet]').forEach(b => b.onclick = () =>
    downloadSheet(b.dataset.dlSheet, b.dataset.dlName || 'hangarx-schematic', b.dataset.dlFmt || 'svg'));

  (() => {
    const viewer = $('sheetViewer'), stage = $('svStage'), page = $('svPage');
    let sc = 1, tx = 0, ty = 0, natW = 1480, natH = 1050, lastFocus = null;
    let curUrl = '', curName = 'hangarx-schematic', openGen = 0;
    const apply = () => { page.style.transform = `translate(${tx}px, ${ty}px) scale(${sc})`; };
    const fit = () => {
      const r = stage.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0 || natW <= 0 || natH <= 0) return;
      sc = Math.min(r.width / natW, r.height / natH) * 0.98;
      tx = (r.width - natW * sc) / 2; ty = (r.height - natH * sc) / 2; apply();
    };
    const zoomAt = (k, cx, cy) => {
      if (!(sc > 0) || !Number.isFinite(k) || k <= 0) return;
      const ns = Math.max(0.15, Math.min(6, sc * k));
      tx = cx - (cx - tx) * (ns / sc); ty = cy - (cy - ty) * (ns / sc); sc = ns; apply();
    };
    // "Build it step by step" in the middle of the bar (js/build-steps.js)
    const buildBtn = document.createElement('button');
    buildBtn.type = 'button'; buildBtn.className = 'btn sv-build'; buildBtn.id = 'svBuild';
    buildBtn.innerHTML = '<span class="sv-build-ico" aria-hidden="true">▶</span> Build it step by step';
    buildBtn.title = 'Walks you through this sheet one part and one wire at a time';
    $('svTitle').insertAdjacentElement('afterend', buildBtn);
    let curTitle = '';
    buildBtn.onclick = () => window.BuildSteps && curUrl && BuildSteps.open(curUrl, curTitle, buildBtn);
    async function open(url, title, dlName) {
      const myGen = ++openGen;
      lastFocus = document.activeElement;
      curUrl = url; curName = dlName || 'hangarx-schematic'; curTitle = title;
      buildBtn.hidden = !(window.BuildSteps && BuildSteps.has(url));
      $('svTitle').textContent = title;
      page.innerHTML = '<p class="hint anim-loading"><span class="anim" data-anim="prop-loader"></span>Loading…</p>';
      viewer.hidden = false; document.body.classList.add('no-scroll');
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const txt = await res.text();
        if (myGen !== openGen || viewer.hidden) return;
        page.innerHTML = txt.replace(/^<\?xml[^>]*>\s*/, '');
        const svg = page.querySelector('svg');
        if (!svg) throw new Error('Invalid sheet SVG');
        const vb = svg.viewBox.baseVal;
        natW = vb.width || 1480; natH = vb.height || 1050;
        svg.setAttribute('width', natW); svg.setAttribute('height', natH);
        // Wires draw themselves in on open. Each wire's dash is its FULL length (a capped
        // length left long wires drawn with a permanent gap: they looked unconnected), and
        // when it finishes the wire goes back to a plain solid line. Only wires animate.
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
          svg.querySelectorAll('path.wire').forEach((p, idx) => {
            try {
              const len = Math.ceil(p.getTotalLength()) + 2;
              p.style.setProperty('--wire-len', String(len));
              p.style.animationDelay = `${Math.min(280, idx * 6)}ms`;
              p.classList.add('sv-wire-draw');
              const done = () => { p.classList.remove('sv-wire-draw'); p.style.removeProperty('--wire-len'); p.style.animationDelay = ''; };
              p.addEventListener('animationend', done, { once: true });
              setTimeout(done, 2500);             // safety: never left dashed (hidden tab, paused animation)
            } catch {}
          });
        }
        // Enable clicking specific boards, parts, labels & lines to highlight and inspect
        let activeEl = null, trace = null;
        window.BuildSteps?.tracer(svg, url).then(t => { trace = t; }).catch(() => {});
        const untrace = () => { svg.classList.remove('sv-tracing'); svg.querySelectorAll('.sv-net').forEach(e => e.classList.remove('sv-net')); svg.querySelector('.sv-pins')?.remove(); };
        svg.style.cursor = 'crosshair';
        svg.addEventListener('click', ev => {
          const hit = ev.target?.closest?.('g[id], rect, path, line, polyline, polygon, circle, ellipse, text');
          untrace();
          // A wire, or a GND / 3V3 symbol: light up everything it joins
          const M = svg.getScreenCTM(), at = trace && M && new DOMPoint(ev.clientX, ev.clientY).matrixTransform(M.inverse());
          const net = at && hit?.tagName.toLowerCase() !== 'text' ? trace(at.x, at.y, Math.max(7, 12 / (M.a || 1))) : null;
          if (net) {
            if (activeEl) activeEl.classList.remove('sv-hit'); activeEl = null;
            svg.classList.add('sv-tracing'); net.els.forEach(e => e.classList.add('sv-net'));
            const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'sv-pins');
            g.innerHTML = net.pins.map(p => `<circle cx="${p.x}" cy="${p.y}" r="7"/>`).join(''); svg.appendChild(g);
            let tip = viewer.querySelector('.sv-tip'); if (!tip) { tip = document.createElement('div'); tip.className = 'sv-tip'; viewer.appendChild(tip); }
            tip.innerHTML = `<div class="sv-net-list"><b>${esc(net.name)}</b> joins ${net.pins.length} points<ul>${net.pins.map(p => `<li>${esc(p.text[0])} <b>${esc(p.text[1])}</b></li>`).join('')}</ul></div><button type="button" class="sv-tip-x" aria-label="Clear highlight">×</button>`;
            tip.hidden = false; tip.querySelector('.sv-tip-x').onclick = () => { untrace(); tip.hidden = true; };
            return;
          }
          if (!hit || hit === svg) { const t = viewer.querySelector('.sv-tip'); if (t) t.hidden = true; return; }
          if (activeEl) activeEl.classList.remove('sv-hit');
          activeEl = hit;
          hit.classList.add('sv-hit');
          let nearText = hit.tagName.toLowerCase() === 'text'
            ? hit.textContent.trim()
            : (hit.closest('g[id]')?.querySelector('text')?.textContent?.trim() || '');
          // If the clicked shape has no parent label, find the nearest SVG <text> inside or near its bbox
          if (!nearText && hit.getBBox) {
            try {
              const bb = hit.getBBox();
              const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
              let best = null, bestD = 110;
              svg.querySelectorAll('text').forEach(t => {
                const s = (t.textContent || '').trim();
                if (!s || s.length < 2) return;
                const tb = t.getBBox();
                const tx = tb.x + tb.width / 2, ty = tb.y + tb.height / 2;
                const inside = tx >= bb.x - 10 && tx <= bb.x + bb.width + 10 && ty >= bb.y - 10 && ty <= bb.y + bb.height + 10;
                const d = inside ? Math.hypot(tx - cx, ty - cy) * 0.25 : Math.hypot(tx - cx, ty - cy);
                if (d < bestD) { bestD = d; best = s; }
              });
              if (best) nearText = best;
            } catch {}
          }
          if (!nearText) {
            const tag = hit.tagName.toLowerCase();
            nearText = (tag === 'path' || tag === 'line' || tag === 'polyline') ? 'Signal / power wire'
              : (hit.getAttribute('id') || hit.getAttribute('aria-label') || 'Component');
          }
          const label = (nearText || 'Component').slice(0, 72);
          let tip = viewer.querySelector('.sv-tip');
          if (!tip) {
            tip = document.createElement('div');
            tip.className = 'sv-tip';
            viewer.appendChild(tip);
          }
          tip.innerHTML = `<b>Selected:</b> ${esc(label)} <button type="button" class="sv-tip-x" aria-label="Clear highlight">×</button>`;
          tip.hidden = false;
          tip.querySelector('.sv-tip-x').onclick = () => { if (activeEl) activeEl.classList.remove('sv-hit'); activeEl = null; tip.hidden = true; };
        });
      } catch {
        if (myGen !== openGen || viewer.hidden) return;
        page.innerHTML = '<p class="hint">Could not load the sheet.</p>';
      }
      if (myGen !== openGen || viewer.hidden) return;
      fit(); $('svClose').focus();
    }
    function close() {
      openGen++;
      viewer.hidden = true; document.body.classList.remove('no-scroll'); page.innerHTML = '';
      const tip = viewer.querySelector('.sv-tip'); if (tip) tip.hidden = true;
      if (lastFocus?.focus) lastFocus.focus();
    }
    document.querySelectorAll('[data-sheet]').forEach(b => {
      const card = b.closest('.proj-sheet-card');
      const dl = card && card.querySelector('[data-dl-name]');
      b.onclick = () => {
        document.querySelectorAll('.proj-sheet-card.active').forEach(c => c.classList.remove('active'));
        if (card) card.classList.add('active');
        open(b.dataset.sheet, b.dataset.title, dl ? dl.dataset.dlName : 'hangarx-schematic');
      };
    });
    if ($('svDlSvg')) $('svDlSvg').onclick = () => curUrl && downloadSheet(curUrl, curName, 'svg');
    if ($('svDlPng')) $('svDlPng').onclick = () => curUrl && downloadSheet(curUrl, curName, 'png');
    if ($('svPrint')) $('svPrint').onclick = () => curUrl && downloadSheet(curUrl, curName, 'pdf');
    $('svClose').onclick = close; $('svFit').onclick = fit;
    $('svIn').onclick = () => { const r = stage.getBoundingClientRect(); zoomAt(1.4, r.width / 2, r.height / 2); };
    $('svOut').onclick = () => { const r = stage.getBoundingClientRect(); zoomAt(1 / 1.4, r.width / 2, r.height / 2); };
    document.addEventListener('keydown', e => { if (!viewer.hidden && e.key === 'Escape' && !document.querySelector('.bs-overlay')) close(); });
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
      if (pinch > 0 && Number.isFinite(d) && d > 0) zoomAt(d / pinch, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
      pinch = d > 0 && Number.isFinite(d) ? d : null;
    });
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    stage.addEventListener('dblclick', fit);
    window.addEventListener('resize', () => { if (!viewer.hidden) fit(); });
  })();

  // ---------- Futuristic Directional Drawers/Modals (Parts, Buying, Steps, Wiring, Settings, Trouble, Status, Roadmap) ----------
  (() => {
    const totalFeats = DEVICES.reduce((a, d) => a + d.features.length, 0);
    const readyFeats = DEVICES.reduce((a, d) => a + d.features.filter(f => f[0] === 'done' || f[0] === 'sim').length, 0);
    const roadDone = ROAD.filter(r => r[0] === 'done' || r[0] === 'sim').length;
    const DRAWERS = [
      { id: 'parts',    title: 'Parts & Visual Guide', sub: 'Real looks + schematics', icon: '◈', pill: () => $('partsCount')?.textContent || '' },
      { id: 'buy',      title: 'Buying Checklist',     sub: 'Tick off as you shop',    icon: '◎', pill: () => $('buyCount')?.textContent || '' },
      { id: 'steps',    title: 'Build Steps',          sub: 'Phases & safety checks',  icon: '▸', pill: () => $('stepsCount')?.textContent || '' },
      { id: 'wiring',   title: 'Wiring Tables',        sub: 'Pin-to-pin connections',  icon: '⇄', pill: () => `${D.WIRING.length} boards` },
      { id: 'settings', title: page?.words?.settingsTitle || 'Settings to Check',    sub: page?.words?.settings || 'Firmware & airframe',     icon: '⚙', pill: () => `${D.SETTINGS.length} items` },
      { id: 'trouble',  title: 'Troubleshooting',      sub: 'Symptoms & quick fixes',  icon: '⚡', pill: () => `${D.TROUBLE.length} checks` },
      { id: 'status',   title: 'What\'s Done',         sub: page?.words?.status || 'TX, RX & airframe status', icon: '◉', pill: () => `${readyFeats} / ${totalFeats}` },
      { id: 'roadmap',  title: 'Roadmap',              sub: page?.words?.road || 'Milestones & flight plan', icon: '◇', pill: () => `${roadDone} / ${ROAD.length}` },
    ];
    const main = $('projMain'), hero = $('overview');
    if (!main || !hero) return;

    const sideFor = triggerEl => {
      if (typeof UI !== 'undefined' && UI.sideFor && triggerEl) return UI.sideFor(triggerEl);
      if (!triggerEl || !triggerEl.getBoundingClientRect) return 'left';
      const r = triggerEl.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const vw = window.innerWidth || 1200;
      if (cx < vw * 0.36) return 'left';
      if (cx > vw * 0.64) return 'right';
      return 'center';
    };

    // Build Command Hub grid right below the hero
    const hub = document.createElement('section');
    hub.className = 'drawer-hub';
    hub.setAttribute('aria-label', 'Project workspace panels');
    hub.innerHTML = DRAWERS.map(d => `
      <button type="button" class="hub-card" data-open-drawer="${d.id}">
        <span class="hub-ico" aria-hidden="true">${d.icon}</span>
        <span class="hub-txt"><b>${esc(d.title)}</b><small>${esc(d.sub)}</small></span>
        <span class="pill hub-pill" data-hub-pill="${d.id}">${esc(d.pill())}</span>
      </button>`).join('');
    hero.insertAdjacentElement('afterend', hub);

    // Build sleek frosted-glass Directional Drawer / Popup Modal shell
    const back = document.createElement('div');
    back.className = 'proj-drawer-back dir-left';
    back.hidden = true;
    back.innerHTML = `
      <aside class="proj-drawer" role="dialog" aria-modal="true" aria-labelledby="pdTitle">
        <div class="pd-head">
          <div class="pd-title-wrap"><span class="pd-led" aria-hidden="true"></span><b id="pdTitle"></b></div>
          <div class="pd-filter" id="buyFilter" role="group" aria-label="Show only" hidden>
            <button type="button" class="seg-btn" data-buy-filter="bought" aria-pressed="false">Bought <i></i></button>
            <button type="button" class="seg-btn" data-buy-filter="pending" aria-pressed="false">Pending <i></i></button>
            <button type="button" class="seg-btn" data-buy-filter="total" aria-pressed="false" title="Everything still to buy, added up">Totals <i></i></button>
          </div>
          <button type="button" class="btn sm" id="pdClose">Close ✕</button>
        </div>
        <div class="pd-body" id="pdBody"></div>
      </aside>`;
    document.body.appendChild(back);

    const body = back.querySelector('#pdBody');
    const titleEl = back.querySelector('#pdTitle');
    const closeBtn = back.querySelector('#pdClose');
    const stash = document.createElement('div');
    stash.hidden = true;
    document.body.appendChild(stash);

    // Move dense sections into the hidden drawer stash so the main page stays clean & futuristic
    const sections = new Map();
    for (const d of DRAWERS) {
      const sec = $(d.id);
      if (sec) { sections.set(d.id, sec); stash.appendChild(sec); }
    }

    let openId = null;
    const syncHubPills = () => {
      for (const d of DRAWERS) {
        const el = hub.querySelector(`[data-hub-pill="${d.id}"]`);
        if (el) el.textContent = d.pill();
      }
    };
    const openDrawer = (id, triggerEl) => {
      const meta = DRAWERS.find(d => d.id === id);
      const sec = sections.get(id);
      if (!meta || !sec) return;
      // Put back whatever the drawer holds (also a section still closing)
      for (const el of [...body.children]) if ([...sections.values()].includes(el)) stash.appendChild(el);
      openId = id;
      const dir = sideFor(triggerEl);
      back.classList.remove('dir-left', 'dir-right', 'dir-center', 'open');
      back.classList.add(`dir-${dir}`);
      titleEl.textContent = meta.title;
      $('buyFilter').hidden = id !== 'buy';
      window.__buyRender?.();
      body.appendChild(sec);
      body.scrollTop = 0;
      back.hidden = false;
      void back.offsetWidth;
      requestAnimationFrame(() => back.classList.add('open'));
      document.body.classList.add('modal-open');
      syncHubPills();
    };
    const closeDrawer = () => {
      if (!openId) return;
      back.classList.remove('open');
      const prev = openId; openId = null;
      setTimeout(() => {
        if (!openId) {
          back.hidden = true;
          if (sections.has(prev)) stash.appendChild(sections.get(prev));
          if (!document.querySelector('.modal-backdrop, .p3d-modal:not([hidden])')) {
            document.body.classList.remove('modal-open');
          }
        }
      }, 240);
      syncHubPills();
    };

    hub.addEventListener('click', e => {
      const b = e.target.closest('[data-open-drawer]');
      if (b) openDrawer(b.dataset.openDrawer, b);
    });
    // Intercept TOC links pointing to drawer sections so they slide open cleanly from their side
    const toc = $('toc');
    if (toc) toc.addEventListener('click', e => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute('href').slice(1);
      if (sections.has(id)) { e.preventDefault(); openDrawer(id, a); }
    });
    closeBtn.onclick = closeDrawer;
    back.addEventListener('pointerdown', e => { if (e.target === back) closeDrawer(); });
    document.addEventListener('keydown', e => {
      if (!back.hidden && e.key === 'Escape' && !document.querySelector('.modal-backdrop, .p3d-modal:not([hidden])')) closeDrawer();
    });
    // Keep pills updated whenever a checkbox ticks or async script (project-buy.js) populates #buyCount
    document.addEventListener('change', () => setTimeout(syncHubPills, 20));
    const buyEl = $('buyCount');
    if (buyEl && typeof MutationObserver !== 'undefined') {
      new MutationObserver(syncHubPills).observe(buyEl, { childList: true, characterData: true, subtree: true });
    }
    setTimeout(syncHubPills, 120);
    setTimeout(syncHubPills, 500);
    window.__projDrawer = { open: openDrawer, close: closeDrawer };
  })();
})();

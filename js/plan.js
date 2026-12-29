// Budget planner: shopping lists with local prices (Birr), what you own, what
// to buy first, and how many months your budget needs. Prices are what YOU
// enter or saw in a shop: they change, so check before buying.
(() => {
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const uid = p => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const br = n => `Br ${Math.round(n).toLocaleString('en-US')}`;

  const STATUS = { buy: 'To buy', bought: 'Bought', own: 'Have it', maybe: 'Maybe later' };
  const PRIO = { 1: 'Must have', 2: 'Needed', 3: 'Nice to have' };
  const CATS = ['Radio', 'Power', 'Motors & ESC', 'Electronics', 'Airframe', 'Tools & charging', 'Other'];

  // ---------- Templates ----------
  // Prices: as seen at Vector 4 Engineering (Addis Ababa) earlier in this project. Blank = unknown.
  const SEEN = 'Seen at Vector 4 Engineering · check current price';
  const I = (name, cat, qty, price, prio, extra = {}) => ({ id: uid('i'), name, cat, qty, price, status: 'buy', prio, note: price ? SEEN : 'Price unknown: check the shop', ...extra });
  const TEMPLATES = {
    plane: { label: 'Single-motor plane (Cessna-style, foam board)', items: () => [
      I('FlySky FS-i6 transmitter + FS-iA6B receiver', 'Radio', 1, 35000, 1, { note: `${SEEN} (was out of stock)` }),
      I('LiPo 3S 11.1 V (2200–3300 mAh)', 'Power', 1, 15500, 1, { note: 'Seen: 3300 mAh at Br 15,500 (out of stock) · check current price' }),
      I('Balance charger (IMAX B3 or B6)', 'Tools & charging', 1, 2000, 1, { note: 'Seen: B3 Br 2,000, B6 V2 Br 11,500 (both out of stock) · check current price' }),
      I('Brushless motor 2814 1400KV', 'Motors & ESC', 1, 3000, 1),
      I('ESC 30A', 'Motors & ESC', 1, 2000, 1),
      I('Propeller', 'Motors & ESC', 2, 2000, 2, { note: `${SEEN} · price per listing; size depends on the motor` }),
      I('Micro servo 9 g', 'Electronics', 4, 0, 1),
      I('Foam board sheets', 'Airframe', 4, 0, 1),
      I('Hot glue, tape, control horns, pushrods', 'Airframe', 1, 0, 2),
      I('Power module (battery monitor)', 'Electronics', 1, 2500, 3, { note: `${SEEN} · optional, for telemetry` }),
      I('Old toy transmitter (Striker HY-A-S005T)', 'Radio', 1, 0, 3, { status: 'own', note: 'Toy-grade: cannot fly the plane. Parts only (stick, buttons, buzzer).' }),
    ] },
    quad: { label: 'Quadcopter (F450 frame)', items: () => [
      I('FlySky FS-i6 transmitter + FS-iA6B receiver', 'Radio', 1, 35000, 1, { note: `${SEEN} (was out of stock)` }),
      I('F450 quad frame', 'Airframe', 1, 4500, 1),
      I('Brushless motor 1000KV', 'Motors & ESC', 4, 2250, 1),
      I('ESC 30A', 'Motors & ESC', 4, 2000, 1),
      I('Propellers (CW + CCW)', 'Motors & ESC', 4, 2000, 1, { note: `${SEEN} · price per listing` }),
      I('LiPo 3S 11.1 V 3300 mAh', 'Power', 1, 15500, 1, { note: `${SEEN} (was out of stock)` }),
      I('Balance charger (IMAX B3)', 'Tools & charging', 1, 2000, 1, { note: `${SEEN} (was out of stock)` }),
      I('Flight controller (KK2.0, or the Hangar-X ESP32 FC: see the Hangar-X plan)', 'Electronics', 1, 7500, 2, { note: 'KK2.0 seen at Br 7,500 (out of stock). The Hangar-X ESP32 flight controller replaces it: start the "Hangar-X quad + DIY radio" plan instead.' }),
      I('Power distribution / wiring / XT60', 'Power', 1, 0, 2),
    ] },
    handheld: { label: 'ESP32 handheld attitude indicator', items: () => [
      I('ESP32 DevKit', 'Electronics', 1, 0, 1),
      I('MPU-6050 (GY-521)', 'Electronics', 1, 0, 1),
      I('OLED 0.96" I²C display', 'Electronics', 1, 0, 1),
      I('LiPo 3.7 V 1200 mAh', 'Power', 1, 1200, 1, { note: `${SEEN} · fine for the handheld, not for a motor` }),
      I('TP4056 charger module (with protection)', 'Power', 1, 0, 1),
      I('3.3 V low-dropout regulator', 'Power', 1, 0, 2),
      I('Switch, wires, breadboard', 'Other', 1, 0, 2),
    ] },
    hxquad: { label: 'Hangar-X quad + DIY radio (ESP32)', items: () => [
      // Quad (quadcopter-new/PARTS.md)
      I('F450 quad frame', 'Airframe', 1, 4500, 1, { mass: 280 }),
      I('Brushless motor ~1000 KV', 'Motors & ESC', 4, 2250, 1, { mass: 55 }),
      I('ESC 30A (3.3 V signal, 250 Hz OK)', 'Motors & ESC', 4, 2000, 1, { mass: 25 }),
      I('Propellers 10x4.5 (CW + CCW)', 'Motors & ESC', 2, 2000, 1, { note: `${SEEN} · price per listing; buy spares`, mass: 10 }),
      I('LiPo 3S 11.1 V 3300 mAh', 'Power', 1, 15500, 1, { note: `${SEEN} (was out of stock)`, mass: 270 }),
      I('Balance charger (IMAX B3)', 'Tools & charging', 1, 2000, 1, { note: `${SEEN} (was out of stock)` }),
      I('Power module (5 V + battery sense)', 'Power', 1, 2500, 1, { mass: 15 }),
      I('ESP32 DevKit (flight controller)', 'Electronics', 1, 0, 1, { mass: 10 }),
      I('MPU-6050 (GY-521)', 'Electronics', 1, 0, 1, { mass: 3 }),
      I('PDB, XT60, wires, 1k/2k + 33k/10k + 220k/100k resistors', 'Power', 1, 0, 1),
      I('Capacitor 100 nF (GPIO 35 filter)', 'Electronics', 2, 0, 2, { note: 'One on flight controller GPIO 35, one on transmitter GPIO 35 · price unknown' }),
      I('Resistors 10 kΩ (ESC signal & ADC pull-downs)', 'Electronics', 5, 0, 3, { note: 'Optional: 4 on ESC signals + 1 on unused GPIO 35 · price unknown' }),
      I('BMP280 barometer + open-cell foam (optional)', 'Electronics', 1, 0, 2, { note: 'Optional: controlled descent when landing · price unknown', mass: 2 }),
      I('GPS NEO-M8N with compass (optional)', 'Electronics', 1, 0, 3, { note: 'Optional: home point + return-to-home · price unknown', mass: 22 }),
      I('Buzzer (optional)', 'Electronics', 1, 0, 3, { note: 'Optional: lost-model alarm · price unknown', mass: 2 }),
      I('RGB LED common cathode + 330 Ω resistors (optional)', 'Electronics', 3, 0, 3, { note: 'Status light on transmitter, receiver and flight controller · price unknown', mass: 1 }),
      I('OLED 0.96" SSD1306 I²C screen (optional)', 'Electronics', 2, 0, 3, { note: 'Status screens on the transmitter and the quad · price unknown', mass: 3 }),
      I('LiPo safety bag (optional)', 'Tools & charging', 1, 0, 2, { note: 'Charging and storage · price unknown' }),
      // DIY radio (rc-link-new/PARTS.md)
      I('ESP32 DevKit (transmitter)', 'Radio', 1, 0, 1),
      I('nRF24L01 PA+LNA (transmitter)', 'Radio', 1, 0, 1),
      I('nRF24L01 (receiver)', 'Radio', 1, 0, 1, { mass: 6 }),
      I('nRF24 adapter board (3.3 V regulator) + 100 µF cap', 'Radio', 2, 0, 1, { note: 'One on the transmitter and one on the receiver · price unknown' }),
      I('Receiver protection: 470 µF capacitor + BAT43 / 1N5819 diode', 'Radio', 1, 0, 1, { note: 'C2 across the Nano 5 V, D1 in the telemetry wire from the flight controller · price unknown' }),
      I('Resistors 100 kΩ (stick pull-downs, transmitter)', 'Radio', 4, 0, 1, { note: 'One per stick axis: a broken stick wire then shows as a fault · price unknown' }),
      I('Resistors 470 Ω (stick pot GND ends, transmitter)', 'Radio', 4, 0, 1, { note: 'One per stick axis; the calibration needs them · price unknown' }),
      I('Resistors 1 kΩ (stick pot 3.3 V ends, transmitter)', 'Radio', 4, 0, 1, { note: 'One per stick axis · price unknown' }),
      I('Arduino Nano (receiver)', 'Radio', 1, 0, 1, { mass: 7 }),
      I('2 × thumbsticks RJ1313T-55JB (5 kΩ)', 'Radio', 2, 0, 2, { status: 'own', note: 'You have them: left throttle axis stays put (no centering spring)' }),
      I('4 × AA battery holder + 4 × AA batteries (transmitter)', 'Radio', 1, 0, 1, { note: 'Alkaline or NiMH (4.8–6.0 V); old toy case may already have the holder · price unknown' }),
      I('Power switch, slide or toggle (transmitter)', 'Radio', 1, 0, 1, { note: 'Between 4×AA + and ESP32 VIN / nRF24 adapter · price unknown' }),
      I('Toggle switch, 2-position (Arm)', 'Radio', 1, 0, 1, { note: 'Or reuse from old toy transmitter · price unknown' }),
      I('Toggle switches, 3-position ON-OFF-ON', 'Radio', 2, 0, 1, { note: 'MODE and AUX switches (flight modes, Return home / Land now) · price unknown' }),
      I('Old toy transmitter (case, switches, buzzer)', 'Radio', 1, 0, 3, { status: 'own', note: 'Parts bin for the DIY transmitter' }),
    ] },
    hxcessna: { label: 'Hangar-X Cessna 172 / DA-40 + flight controller + DIY radio', items: () => [
      I('Foam board sheets (5 mm poster / XPS)', 'Airframe', 4, 0, 1, { mass: 180, note: 'Price local: stationery / craft shop' }),
      I('Hot glue, bamboo skewers, packing tape, control horns, pushrods', 'Airframe', 1, 0, 1, { mass: 45 }),
      I('Piano wire + wheels for tricycle landing gear (2.5 mm main + steerable nose)', 'Airframe', 1, 0, 2, { mass: 36 }),
      I('Brushless motor 2814 (~1400 KV) + prop adapter', 'Motors & ESC', 1, 3000, 1, { mass: 70 }),
      I('ESC 30A (with 5 V BEC ≥ 3 A -> powers FC, receiver, servos)', 'Motors & ESC', 1, 2000, 1, { mass: 28 }),
      I('Propellers 9×6 or 10×4.5 + spinner', 'Motors & ESC', 2, 2000, 1, { note: `${SEEN} · price per listing; buy spares`, mass: 16 }),
      I('Micro servos 9 g (SG90: 2× aileron, elevator, rudder)', 'Electronics', 4, 750, 1, { mass: 36 }),
      I('Servo Y-harness (both ailerons on FC GPIO 25)', 'Electronics', 1, 0, 1, { mass: 5 }),
      // Plane flight controller (plane-new, target fc): the quad's FC board
      I('ESP32 DevKit (plane flight controller)', 'Electronics', 1, 2500, 1, { mass: 10, note: 'Same price as the transmitter\'s ESP32 seen at Vector 4' }),
      I('MPU-6500 / MPU-6050 (GY-521)', 'Electronics', 1, 0, 1, { mass: 3, note: 'Required for Level / Cruise · price unknown' }),
      I('Resistors 1k + 2k (PPM), 33k + 10k + 100 nF (battery), perfboard + servo headers', 'Electronics', 1, 0, 1, { note: 'price unknown' }),
      I('BMP280 barometer (optional)', 'Electronics', 1, 0, 2, { mass: 2, note: 'Cruise height hold + Return home · price unknown' }),
      I('GPS NEO-6M (optional)', 'Electronics', 1, 0, 3, { mass: 12, note: 'Return home + circling over home · price unknown' }),
      I('LiPo 3S 11.1 V 2200–3300 mAh, XT60', 'Power', 1, 15500, 1, { note: 'Seen: 3300 mAh at Br 15,500 (out of stock); 2200 mAh is lighter if stocked', mass: 185 }),
      I('Balance charger (IMAX B3 or B6)', 'Tools & charging', 1, 2000, 1, { note: `${SEEN} (out of stock)` }),
      I('LiPo safety bag (optional)', 'Tools & charging', 1, 0, 2, { note: 'Charging and storage · price unknown' }),
      I('ESP32 DevKit (transmitter)', 'Radio', 1, 2500, 1),
      I('nRF24L01 PA+LNA (transmitter)', 'Radio', 1, 1250, 1, { note: `${SEEN} (out of stock)` }),
      I('nRF24L01 (receiver)', 'Radio', 1, 1250, 1),
      I('nRF24 adapter board (3.3 V regulator) + 100 µF cap', 'Radio', 2, 515, 1, { note: 'One TX + one RX (Br 500 adapter + Br 15 cap)' }),
      I('Receiver protection: 470 µF capacitor + BAT43 / 1N5819 diode', 'Radio', 1, 0, 1, { note: 'C2 across the Nano 5 V, D1 in the telemetry wire from the flight controller · price unknown' }),
      I('Resistors 100 kΩ (stick pull-downs, transmitter)', 'Radio', 4, 0, 1, { note: 'One per stick axis: a broken stick wire then shows as a fault · price unknown' }),
      I('Resistors 470 Ω (stick pot GND ends, transmitter)', 'Radio', 4, 0, 1, { note: 'One per stick axis; the calibration needs them · price unknown' }),
      I('Resistors 1 kΩ (stick pot 3.3 V ends, transmitter)', 'Radio', 4, 0, 1, { note: 'One per stick axis · price unknown' }),
      I('Arduino Nano (receiver, rx_ppm: the same as the quad\'s)', 'Radio', 1, 1750, 1, { mass: 7 }),
      I('2 × thumbsticks RJ1313T-55JB (5 kΩ)', 'Radio', 2, 750, 2, { status: 'own', note: 'You have them: left throttle axis stays put (no centering spring)' }),
      I('4 × AA battery holder + 4 × AA batteries (transmitter)', 'Radio', 1, 250, 1, { note: 'Holder Br 250 at Vector 4; AA batteries local' }),
      I('Switches (arm, 2× 3-pos mode/aux, power) + 220k/100k/100nF divider', 'Radio', 1, 780, 1),
      I('Buzzer + RGB LED + 2× 330 Ω (alarm + status on TX / RX / FC, optional)', 'Radio', 3, 210, 3),
      I('OLED 0.96" SSD1306 I²C screen on transmitter (optional)', 'Radio', 1, 950, 3),
    ] },
    blank: { label: 'Blank list', items: () => [] },
  };

  // ---------- Storage ----------
  const KEY = 'hangarx.plans';
  let state;
  try { state = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { state = null; }
  const EXAMPLE_VER = 5;   // 2: Project-C plane flight controller, one receiver for every aircraft; 3: your thumbsticks (owned); 4: stick pull-downs, receiver diode + 470 uF; 5: stick end resistors
  const make = (name, t) => ({ id: uid('b'), name, template: t, created: Date.now(), monthly: 0, items: TEMPLATES[t].items(), templateVer: EXAMPLE_VER });
  let staleExample = null;
  if (!state || !Array.isArray(state.list) || !state.list.length) { const p = make('RC plane', 'plane'); state = { list: [p], currentId: p.id }; }
  let plan = state.list.find(p => p.id === state.currentId) || state.list[0];
  // Example-project links (project.html): ?example=<template> opens that plan, creating it once.
  {
    const ex = new URLSearchParams(location.search).get('example');
    if (ex && TEMPLATES[ex]) {
      let p = state.list.find(x => x.example === ex);
      if (!p) { p = make(TEMPLATES[ex].label, ex); p.example = ex; state.list.unshift(p); }
      else if ((p.templateVer || 1) < EXAMPLE_VER) staleExample = p;
      plan = p; state.currentId = p.id;
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
      window.history.replaceState(null, '', location.pathname);
    }
  }
  let saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { saveT = 0; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { UI.toast(`Couldn't save: ${e.message}`, 4000); } }, 200); };
  // Leaving the page (another tab, closing, the phone switching apps) right after
  // an edit: save now instead of losing the last change to the short save delay.
  const flushSave = () => { if (saveT) { clearTimeout(saveT); saveT = 0; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* full: the toast already said so */ } } };
  addEventListener('pagehide', flushSave);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSave(); });
  
  let filter = 'all';

  // ---------- Numbers ----------
  const cost = i => Math.max(0, +i.qty || 0) * Math.max(0, +i.price || 0);
  function totals() {
    const t = { buy: 0, bought: 0, own: 0, maybe: 0, unknown: 0, n: plan.items.length };
    for (const i of plan.items) { const st = i.status in STATUS ? i.status : 'buy'; t[st] += cost(i); if (st === 'buy' && !(+i.price > 0)) t.unknown++; }
    return t;
  }
  // Buy in priority order (then cheapest first). With a monthly budget M, an item can be
  // bought in the month when your savings first cover everything up to and including it.
  function order() {
    const list = plan.items.filter(i => i.status === 'buy').sort((a, b) => a.prio - b.prio || cost(a) - cost(b));
    const m = +plan.monthly || 0; let run = 0;
    return list.map(i => { const c = cost(i); run += c; return { i, c, run, month: m > 0 ? Math.max(1, Math.ceil(run / m)) : null }; });
  }

  // ---------- Item pictures ----------
  // Drawn illustrations (line art, brand colours) picked from the item's name/category.
  // Users can replace any of them with a photo of the real part.
  const ART = {
    transmitter: '<rect x="28" y="22" width="64" height="44" rx="10"/><circle cx="46" cy="44" r="8"/><circle cx="74" cy="44" r="8"/><circle cx="46" cy="44" r="2" class="f"/><circle cx="74" cy="44" r="2" class="f"/><path d="M84 22 L92 4"/><rect x="52" y="28" width="16" height="7" rx="1.5" class="a"/>',
    receiver: '<rect x="34" y="26" width="52" height="32" rx="4"/><path d="M42 58v8M50 58v8M58 58v8M66 58v8M74 58v8"/><path d="M80 26 L94 10M86 26 L100 14"/><circle cx="44" cy="36" r="2.5" class="f a"/>',
    battery: '<rect x="20" y="26" width="72" height="32" rx="5"/><rect x="26" y="32" width="40" height="20" rx="2" class="a"/><path d="M92 34h10M92 42h12M92 50h10"/><path d="M74 36l-5 8h7l-5 8" class="a"/>',
    charger: '<rect x="24" y="20" width="62" height="44" rx="6"/><rect x="32" y="28" width="30" height="14" rx="2" class="a"/><circle cx="72" cy="35" r="5"/><path d="M32 52h8M46 52h8M60 52h8M86 42 C100 42 100 58 110 58"/>',
    motor: '<rect x="40" y="18" width="40" height="40" rx="8"/><path d="M40 30h40M40 46h40"/><circle cx="60" cy="38" r="5" class="a"/><path d="M60 10v8M52 66l-6 10M60 66v10M68 66l6 10"/>',
    esc: '<rect x="26" y="28" width="60" height="26" rx="5"/><path d="M14 34h12M14 41h12M14 48h12" class="a"/><path d="M86 33h18M86 41h18M86 49h18"/><text x="56" y="45" class="t">ESC</text>',
    propeller: '<path d="M60 40 C52 26 30 16 16 22 C26 32 46 38 60 40 Z"/><path d="M60 40 C68 54 90 64 104 58 C94 48 74 42 60 40 Z"/><circle cx="60" cy="40" r="5" class="a"/>',
    servo: '<rect x="30" y="30" width="52" height="30" rx="4"/><path d="M24 34h6v12h-6zM82 34h6v12h-6z"/><circle cx="46" cy="30" r="7" class="a"/><path d="M46 23 L80 16" class="a"/>',
    foam: '<path d="M18 52 L60 30 L102 44 L60 66 Z"/><path d="M18 46 L60 24 L102 38" class="a"/><path d="M18 40 L60 18 L102 32"/>',
    glue: '<rect x="22" y="34" width="54" height="16" rx="4"/><path d="M76 38h12l14 4-14 4H76" class="a"/><path d="M30 50v8h20v-8"/><path d="M22 42h-8"/>',
    board: '<rect x="22" y="20" width="76" height="44" rx="3"/><rect x="48" y="30" width="24" height="24" rx="2" class="a"/><path d="M28 20v-6M36 20v-6M44 20v-6M76 20v-6M84 20v-6M92 20v-6M28 64v6M36 64v6M84 64v6M92 64v6"/>',
    sensor: '<rect x="34" y="22" width="52" height="40" rx="3"/><rect x="50" y="34" width="20" height="16" rx="2" class="a"/><path d="M40 62v8M48 62v8M56 62v8M64 62v8M72 62v8M80 62v8"/>',
    display: '<rect x="24" y="18" width="72" height="48" rx="4"/><rect x="30" y="24" width="60" height="34" rx="1" class="a"/><path d="M34 46 L50 36 L60 42 L78 30"/>',
    frame: '<path d="M30 20 L90 60M90 20 L30 60"/><circle cx="30" cy="20" r="9"/><circle cx="90" cy="20" r="9"/><circle cx="30" cy="60" r="9"/><circle cx="90" cy="60" r="9"/><rect x="50" y="32" width="20" height="16" rx="2" class="a"/>',
    wire: '<path d="M18 30 C40 10 60 60 82 36 S104 30 108 44"/><path d="M18 46 C40 26 60 76 82 52 S104 46 108 60" class="a"/>',
    box: '<path d="M30 30 L60 18 L90 30 L90 56 L60 68 L30 56 Z"/><path d="M30 30 L60 42 L90 30M60 42v26" class="a"/>',
  };
  function artFor(i) {
    const n = `${i.name} ${i.cat}`.toLowerCase();
    const rules = [[/transmitter|radio\b|fs-i6|taranis/, 'transmitter'], [/receiver|fs-ia|rx\b/, 'receiver'], [/charger|imax/, 'charger'],
      [/lipo|battery|18650|cell|pack/, 'battery'], [/\besc\b|speed controller/, 'esc'], [/propell|prop\b/, 'propeller'], [/servo/, 'servo'],
      [/motor|kv\b/, 'motor'], [/foam|board sheet|depron/, 'foam'], [/glue|tape|horn|pushrod|tool/, 'glue'], [/frame|f450/, 'frame'],
      [/oled|lcd|tft|display|screen/, 'display'], [/mpu|gy-|sensor|gps|imu|baro|compass/, 'sensor'],
      [/arduino|esp32|esp8266|nano|uno|pico|stm32|controller|kk2|module|regulator|tp4056/, 'board'], [/wire|xt60|connector|cable|distribution/, 'wire']];
    const name = i.name.toLowerCase();                 // the item's own name wins over its category
    for (const [re, k] of rules) if (re.test(name)) return k;
    for (const [re, k] of rules) if (re.test(n)) return k;
    return 'box';
  }
  function picture(i) {
    const fig = el('div', 'item-pic');
    if (i.photo) { const img = el('img'); img.src = i.photo; img.alt = i.name; fig.appendChild(img); fig.classList.add('photo'); return fig; }
    fig.innerHTML = `<svg viewBox="0 0 120 80" aria-hidden="true">${ART[artFor(i)]}</svg>`;
    return fig;
  }

  // ---------- Render ----------
  let query = '', collapsed = new Set(), showCatTable = false, view = localStorage.getItem('hangarx.planView') || 'cards';
  const svgNS = 'http://www.w3.org/2000/svg';
  const icon = d => { const v = document.createElementNS(svgNS, 'svg'); v.setAttribute('viewBox', '0 0 24 24'); v.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(svgNS, 'path'); p.setAttribute('d', d); v.appendChild(p); return v; };
  const ICON = { check: 'M5 12.5l4.5 4.5L19 7.5', plus: 'M12 5v14M5 12h14', warn: 'M12 4l9 16H3L12 4zM12 10v4M12 17v.5', edit: 'M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4' };

  function render() {
    const t = totals(), ord = order(), lastMonth = ord.reduce((a, o) => Math.max(a, o.month || 0), 0);
    $('dzName').textContent = plan.name;
    $('dzSub').textContent = `Budget · ${plan.items.length} items · ${TEMPLATES[plan.template]?.label || 'Custom list'}`;
    $('planCount').textContent = state.list.length;
    document.title = `Hangar-X · ${plan.name}`;
    renderKpis(t, lastMonth);
    renderCats();
    renderFilter();
    renderList();
    renderTimeline(ord);
  }

  // Key figures: stat tiles (no chart needed for single numbers)
  function renderKpis(t, months) {
    const box = $('kpis'); box.textContent = '';
    const all = t.buy + t.bought, pct = all ? Math.round(t.bought / all * 100) : 0;
    const tile = (cls, label, value, sub, onClick) => {
      const d = el(onClick ? 'button' : 'div', `kpi ${cls}`); if (onClick) { d.type = 'button'; d.onclick = onClick; }
      d.append(el('span', 'kpi-label', label), el('span', 'kpi-value', value)); if (sub) d.append(sub);
      box.appendChild(d); return d;
    };
    const meter = el('div', 'kpi-meter'); const fill = el('i'); fill.style.width = `${pct}%`; meter.appendChild(fill);
    meter.setAttribute('role', 'progressbar'); meter.setAttribute('aria-valuenow', pct); meter.setAttribute('aria-valuemin', 0); meter.setAttribute('aria-valuemax', 100);
    const sub1 = el('div', 'kpi-sub'); sub1.append(meter, el('span', null, `${pct}% of ${br(all)} bought`));
    tile('hero', 'Still to buy', br(t.buy), sub1);
    tile('', 'Spent so far', br(t.bought), el('span', 'kpi-note', `${plan.items.filter(i => i.status === 'bought').length} bought · ${plan.items.filter(i => i.status === 'own').length} already owned`));
    tile('click', 'Time to finish', +plan.monthly ? (months ? `${months} month${months > 1 ? 's' : ''}` : 'Done') : 'Set budget',
      el('span', 'kpi-note', +plan.monthly ? `at ${br(plan.monthly)} a month · tap to change` : 'Tap to enter a monthly amount'), editBudget);
    const warn = tile(t.unknown ? 'warn click' : 'ok', 'Prices', t.unknown ? `${t.unknown} missing` : 'All set',
      el('span', 'kpi-note', t.unknown ? 'Not in totals yet · tap to see them' : 'Every item has a price'), t.unknown ? () => { filter = 'noprice'; render(); } : null);
    warn.querySelector('.kpi-label').prepend(icon(t.unknown ? ICON.warn : ICON.check));
    // Planned weight: everything with a weight entered (bought, owned or still to buy),
    // the same number the 3D tab's balance works with.
    const weighed = plan.items.filter(i => +i.mass > 0 && i.status !== 'maybe');
    const grams = weighed.reduce((a, i) => a + (+i.mass) * (+i.qty || 1), 0);
    tile('', 'Planned weight', grams ? (grams >= 1000 ? `${(grams / 1000).toFixed(2)} kg` : `${Math.round(grams)} g`) : '—',
      el('span', 'kpi-note', grams ? `${weighed.length} of ${plan.items.length} items have a weight` : 'Enter weights on items to see the total'));
  }

  // Cost by category: one series, one hue, sorted biggest first, values labelled
  function renderCats() {
    const rows = CATS.map(c => ({ c, v: plan.items.filter(i => i.cat === c && i.status !== 'maybe' && i.status !== 'own').reduce((a, i) => a + cost(i), 0) }))
      .filter(r => r.v > 0).sort((a, b) => b.v - a.v);
    const box = $('cats'); box.textContent = '';
    const total = rows.reduce((a, r) => a + r.v, 0), max = Math.max(1, ...rows.map(r => r.v));
    if (!rows.length) { box.appendChild(el('p', 'hint', 'Add prices to see where the money goes.')); }
    for (const r of rows) {
      const row = el('div', 'catbar'); row.setAttribute('role', 'listitem');
      const share = Math.round(r.v / total * 100);
      row.title = `${r.c}: ${br(r.v)} (${share}% of priced items)`;
      const track = el('div', 'catbar-track'); const bar = el('i'); bar.style.width = `${Math.max(2, r.v / max * 100)}%`; track.appendChild(bar);
      const head = el('div', 'catbar-head'); head.append(el('span', null, r.c), el('b', null, br(r.v)));
      row.append(head, track); box.appendChild(row);
    }
    const tb = $('catTableBox'); tb.textContent = ''; tb.hidden = !showCatTable;
    $('catTable').textContent = showCatTable ? 'Hide table' : 'Show as table'; $('catTable').setAttribute('aria-expanded', String(showCatTable));
    if (showCatTable && rows.length) {
      const table = el('table', 'cattable'); const h = el('tr'); h.append(el('th', null, 'Category'), el('th', null, 'Br'), el('th', null, '%')); table.appendChild(h);
      for (const r of rows) { const tr = el('tr'); tr.append(el('td', null, r.c), el('td', null, Math.round(r.v).toLocaleString('en-US')), el('td', null, `${Math.round(r.v / total * 100)}`)); table.appendChild(tr); }
      tb.appendChild(table);
    }
  }
  $('catTable').onclick = () => { showCatTable = !showCatTable; renderCats(); };

  const FILTERS = [['all', 'All'], ['buy', 'To buy'], ['bought', 'Bought'], ['own', 'Owned'], ['noprice', 'No price']];
  function renderFilter() {
    const f = $('filter'); f.textContent = '';
    for (const [k, label] of FILTERS) {
      const n = k === 'all' ? plan.items.length : k === 'noprice' ? plan.items.filter(i => i.status === 'buy' && !(+i.price > 0)).length : plan.items.filter(i => i.status === k).length;
      if (k === 'noprice' && !n && filter !== 'noprice') continue;
      const b = el('button', 'seg-btn'); b.type = 'button'; b.append(label, el('span', 'count-dot', String(n)));
      b.setAttribute('aria-pressed', String(filter === k)); b.onclick = () => { filter = k; render(); }; f.appendChild(b);
    }
  }
  $('search').oninput = e => { query = e.target.value.trim().toLowerCase(); renderList(); };
  (() => {
    const seg = el('div', 'seg view-toggle'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'View');
    for (const [k, label] of [['cards', 'Cards'], ['list', 'List']]) {
      const b = el('button', 'seg-btn', label); b.type = 'button'; b.dataset.view = k;
      b.onclick = () => { view = k; localStorage.setItem('hangarx.planView', k); seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.view === view))); renderList(); };
      b.setAttribute('aria-pressed', String(k === view)); seg.appendChild(b);
    }
    $('importBom').before(seg);
  })();

  function renderList() {
    const box = $('items'); box.textContent = '';
    const match = i => (filter === 'all' || (filter === 'noprice' ? i.status === 'buy' && !(+i.price > 0) : i.status === filter))
      && (!query || `${i.name} ${i.note} ${i.cat}`.toLowerCase().includes(query));
    const shown = plan.items.filter(match);
    if (!shown.length) {
      const e = el('div', 'empty-list');
      if (!plan.items.length) { const a = el('span', 'anim empty-anim'); a.dataset.anim = 'takeoff'; e.append(a); }
      e.append(el('b', null, plan.items.length ? 'Nothing matches' : 'Your list is empty'),
        el('span', null, plan.items.length ? 'Try another filter or search.' : 'Add items one by one, or bring in the parts list of a schematic.'));
      box.appendChild(e); return;
    }
    if (view === 'cards') {                    // one grid: things to buy first (by priority), then the rest
      const rank = i => ({ buy: 0, maybe: 1, bought: 2, own: 3 }[i.status] ?? 0);
      const grid = el('div', 'card-grid');
      shown.slice().sort((a, b) => rank(a) - rank(b) || a.prio - b.prio || cost(b) - cost(a)).forEach(i => grid.appendChild(itemCard(i)));
      box.appendChild(grid); return;
    }
    const cats = [...new Set([...CATS, ...shown.map(i => i.cat)])].filter(c => shown.some(i => i.cat === c));
    for (const c of cats) {
      const items = shown.filter(i => i.cat === c).sort((a, b) => a.prio - b.prio || (a.status === 'buy' ? 0 : 1) - (b.status === 'buy' ? 0 : 1));
      const open = !collapsed.has(c);
      const head = el('button', 'blist-cat' + (open ? ' open' : '')); head.type = 'button'; head.setAttribute('aria-expanded', String(open));
      const sum = items.filter(i => i.status !== 'own' && i.status !== 'maybe').reduce((a, i) => a + cost(i), 0);
      head.append(el('span', 'chev', '▸'), el('span', 'blist-cat-name', c), el('span', 'blist-cat-n', `${items.length}`), el('span', 'spacer'), el('b', null, sum ? br(sum) : ''));
      head.onclick = () => { open ? collapsed.add(c) : collapsed.delete(c); renderList(); };
      box.appendChild(head);
      if (!open) continue;
      for (const i of items) box.appendChild(itemRow(i));
    }
  }

  // Card view: picture, badges, cost, one-tap "bought"
  function itemCard(i) {
    const c = el('article', `pcard st-${i.status} pr-${i.prio}`); c.setAttribute('role', 'listitem');
    const pic = picture(i);
    const badges = el('div', 'pbadges');
    badges.append(el('span', `tag p${i.prio}`, PRIO[i.prio]));
    if (i.status === 'bought') badges.append(el('span', 'tag done', '✓ Bought'));
    else if (i.status === 'own') badges.append(el('span', 'tag own', '✓ Owned'));
    else if (i.status === 'maybe') badges.append(el('span', 'tag', 'Maybe later'));
    else if (!(+i.price > 0)) badges.append(el('span', 'tag warn', 'No price'));
    pic.appendChild(badges);
    if (i.qty > 1) pic.appendChild(el('span', 'pqty', `×${i.qty}`));
    const open = el('button', 'pcard-open'); open.type = 'button'; open.setAttribute('aria-label', `Edit ${i.name}`); open.onclick = () => editItem(i);
    open.appendChild(pic);
    const body = el('div', 'pcard-body');
    const name = el('button', 'pname', i.name); name.type = 'button'; name.title = i.note || i.name; name.onclick = () => editItem(i);
    const unit = el('div', 'punit', +i.price ? `${i.qty} × ${br(i.price)}` : `${i.qty} × price unknown`);
    const total = el('div', 'ptotal', i.status === 'own' ? 'Owned' : +i.price ? br(cost(i)) : '—');
    body.append(el('span', 'pcat', i.cat), name, unit, total);
    const foot = el('div', 'pcard-foot');
    if (i.status === 'own') foot.append(el('span', 'pnote', 'Already in your parts bin'));
    else if (!(+i.price > 0) && i.status === 'buy') {
      const b = el('button', 'add-price wide'); b.type = 'button'; b.append(icon(ICON.plus), 'Add price'); b.onclick = () => editPrice(i); foot.append(b);
    } else {
      const b = el('button', 'pbuy' + (i.status === 'bought' ? ' on' : '')); b.type = 'button';
      b.append(icon(ICON.check), i.status === 'bought' ? 'Bought' : 'Mark bought');
      b.setAttribute('aria-pressed', String(i.status === 'bought'));
      b.onclick = () => { i.status = i.status === 'bought' ? 'buy' : 'bought'; save(); render(); UI.toast(i.status === 'bought' ? `${i.name}: bought ✓` : `${i.name}: back on the list`); };
      foot.append(b);
    }
    c.append(open, body, foot);
    return c;
  }

  function itemRow(i) {
    const r = el('div', `bitem st-${i.status} pr-${i.prio}`); r.setAttribute('role', 'listitem');
    // Tick = bought (the most common action); owned/maybe are set in the item editor
    const tick = el('button', 'tick'); tick.type = 'button';
    tick.setAttribute('aria-pressed', String(i.status === 'bought' || i.status === 'own'));
    tick.setAttribute('aria-label', i.status === 'bought' ? `Mark ${i.name} as not bought` : `Mark ${i.name} as bought`);
    tick.title = i.status === 'own' ? 'You already have this' : i.status === 'bought' ? 'Bought · tap to undo' : 'Tap when bought';
    tick.appendChild(icon(ICON.check));
    tick.onclick = () => {
      if (i.status === 'own') return UI.toast('Marked as already owned: change it in the item editor');
      i.status = i.status === 'bought' ? 'buy' : 'bought'; save(); render();
      UI.toast(i.status === 'bought' ? `${i.name}: bought ✓` : `${i.name}: back on the list`);
    };
    const body = el('button', 'bitem-body'); body.type = 'button'; body.title = 'Edit item';
    const name = el('span', 'bitem-name', i.name);
    const meta = el('span', 'bitem-meta');
    meta.append(el('span', `tag p${i.prio}`, PRIO[i.prio]));
    if (i.status === 'own') meta.append(el('span', 'tag own', 'Already owned'));
    if (i.status === 'maybe') meta.append(el('span', 'tag', 'Maybe later'));
    meta.append(el('span', 'qty', `${i.qty} × ${+i.price ? br(i.price) : 'no price'}`));
    if (i.mass) meta.append(el('span', 'qty', `${i.mass} g`));
    if (i.note) { const n = el('span', 'note', i.note); n.title = i.note; meta.append(n); }
    body.append(name, meta); body.onclick = () => editItem(i);
    let right;
    if (!(+i.price > 0) && i.status === 'buy') {
      right = el('button', 'add-price'); right.type = 'button'; right.append(icon(ICON.plus), 'Price'); right.onclick = () => editPrice(i);
    } else right = el('span', 'bitem-total', i.status === 'own' ? '—' : br(cost(i)));
    r.append(tick, body, right);
    return r;
  }

  // Timeline: month by month at the monthly budget; months with no purchase = saving
  function renderTimeline(ord) {
    const box = $('timeline'); box.textContent = '';
    $('budgetBtn').textContent = +plan.monthly ? `${br(plan.monthly)}/mo` : 'Set budget';
    const priced = ord.filter(o => o.c > 0), unpriced = ord.filter(o => !(o.c > 0));
    if (!ord.length) { const e = el('div', 'empty-list'); const a = el('span', 'anim done-anim'); a.dataset.anim = 'hud-check'; a.dataset.loop = '0'; e.append(a, el('b', null, 'All bought'), el('span', null, 'Nothing left on this list. Time to build!')); box.appendChild(e); return; }
    if (!+plan.monthly) {
      const e = el('div', 'tl-cta');
      e.append(el('b', null, 'Plan it month by month'), el('span', null, 'Enter how much you can put aside each month. Nothing gets bought before you can afford it.'));
      const b = el('button', 'btn primary', 'Set monthly budget'); b.type = 'button'; b.onclick = editBudget; e.append(b);
      box.appendChild(e);
    } else {
      const m = +plan.monthly, months = new Map();
      for (const o of priced) { const k = o.month; (months.get(k) || months.set(k, []).get(k)).push(o); }
      const tl = el('ol', 'tl'); let prev = 0;
      for (const [month, list] of [...months.entries()].sort((a, b) => a[0] - b[0])) {
        if (month - prev > 1) { const gap = el('li', 'tl-gap'); gap.append(el('span', 'tl-dot'), el('span', null, `Saving · ${month - prev - 1} month${month - prev - 1 > 1 ? 's' : ''}`)); tl.appendChild(gap); }
        const spend = list.reduce((a, o) => a + o.c, 0);
        const li = el('li', 'tl-month');
        const head = el('div', 'tl-head'); head.append(el('span', 'tl-dot'), el('b', null, `Month ${month}`), el('span', 'spacer'), el('span', 'tl-amt', br(spend)));
        li.appendChild(head);
        for (const o of list) {
          const row = el('div', 'tl-item'); row.title = `${o.i.name}: ${br(o.c)} · ${PRIO[o.i.prio]}`;
          row.append(el('span', `pdot p${o.i.prio}`), el('span', 'tl-name', `${o.i.qty > 1 ? o.i.qty + '× ' : ''}${o.i.name}`), el('span', 'tl-price', br(o.c)));
          li.appendChild(row);
        }
        tl.appendChild(li); prev = month;
      }
      box.appendChild(tl);
      const last = priced.length ? priced[priced.length - 1].month : 0;
      if (last) box.appendChild(el('p', 'tl-foot', `Everything priced is bought by month ${last} at ${br(m)} a month. Big items wait until your savings cover them.`));
    }
    if (unpriced.length) {
      const u = el('div', 'tl-unpriced');
      const h = el('div', 'tl-head'); h.append(icon(ICON.warn), el('b', null, `Needs a price (${unpriced.length})`)); u.appendChild(h);
      for (const o of unpriced) { const b = el('button', 'tl-item link'); b.type = 'button'; b.append(el('span', `pdot p${o.i.prio}`), el('span', 'tl-name', o.i.name), el('span', 'tl-price', '+ price')); b.onclick = () => editPrice(o.i); u.appendChild(b); }
      box.appendChild(u);
    }
  }

  async function editPrice(i) {
    const v = await UI.prompt({ title: `Price · ${i.name}`, message: i.note || '', fields: [
      { key: 'price', label: 'Price each', type: 'number', value: +i.price || '', unit: 'Br', min: 1, max: 10000000, step: 1 },
      { key: 'qty', label: 'Quantity', type: 'number', value: i.qty, min: 1, max: 999, step: 1 } ], submitText: 'Save' });
    if (!v) return;
    i.price = v.price; i.qty = v.qty; if (/Price unknown/.test(i.note)) i.note = ''; save(); render(); UI.toast(`${i.name}: ${br(cost(i))}`);
  }
  async function editBudget() {
    const v = await UI.prompt({ title: 'Monthly budget', message: 'How much you can put aside each month without hurting day-to-day life.', fields: [
      { key: 'm', label: 'Per month', type: 'number', value: +plan.monthly || '', unit: 'Br', min: 0, max: 10000000, step: 100 } ] });
    if (v) { plan.monthly = v.m; save(); render(); }
  }

  // ---------- Editing ----------
  async function editItem(i) {
    const isNew = !i;
    const v = await UI.prompt({ title: isNew ? 'Add item' : 'Edit item', fields: [
      { key: 'name', label: 'Item', type: 'text', value: i?.name || '', maxlength: 80, placeholder: 'e.g. Micro servo 9 g' },
      { key: 'cat', label: 'Category', type: 'segmented', value: i?.cat || 'Electronics', options: CATS.map(c => ({ value: c, label: c })) },
      { key: 'qty', label: 'Quantity', type: 'number', value: i?.qty ?? 1, min: 1, max: 999, step: 1 },
      { key: 'price', label: 'Price each (0 = unknown)', type: 'number', value: i?.price ?? 0, unit: 'Br', min: 0, max: 10000000, step: 1 },
      { key: 'status', label: 'Status', type: 'segmented', value: i?.status || 'buy', options: Object.entries(STATUS).map(([k, l]) => ({ value: k, label: l })) },
      { key: 'prio', label: 'Priority', type: 'segmented', value: i?.prio || 2, options: Object.entries(PRIO).map(([k, l]) => ({ value: +k, label: `${k} · ${l}` })) },
      { key: 'mass', label: 'Weight (optional, for balance)', type: 'number', value: i?.mass ?? 0, unit: 'g', min: 0, max: 100000, step: 1 },
      { key: 'note', label: 'Note / shop', type: 'text', value: i?.note || '', maxlength: 160 } ],
      submitText: isNew ? 'Add' : 'Save', validate: v => !v.name && 'Name the item',
      actions: isNew ? [] : [
        { label: i.photo ? 'Change photo…' : 'Add a photo…', onClick: () => { document.querySelector('.modal-foot .btn').click(); setTimeout(() => pickPhoto(i), 50); } },
        ...(i.photo ? [{ label: 'Remove photo', onClick: () => { delete i.photo; save(); document.querySelector('.modal-foot .btn').click(); render(); UI.toast('Photo removed'); } }] : []),
        { label: 'Delete this item', onClick: () => { document.querySelector('.modal-foot .btn').click(); setTimeout(() => removeItem(i), 50); } }] });
    if (!v) return;
    if (isNew) plan.items.push({ id: uid('i'), ...v });
    else Object.assign(i, v);
    save(); render(); UI.toast(isNew ? 'Item added' : 'Saved');
  }
  // Photo of the real part: shrunk to a small JPEG so many fit in browser storage
  function pickPhoto(i) {
    const f = el('input'); f.type = 'file'; f.accept = 'image/*';
    f.onchange = async () => {
      const file = f.files[0]; if (!file) return;
      let url;
      try {
        url = URL.createObjectURL(file); const img = new Image();
        await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('not an image')); img.src = url; });
        const k = Math.min(1, 480 / Math.max(1, img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        i.photo = c.toDataURL('image/jpeg', 0.8); save(); render(); UI.toast('Photo added');
      } catch (e) { UI.toast(`Couldn't use that picture: ${e.message}`, 4000); }
      finally { if (url) URL.revokeObjectURL(url); }
    };
    f.click();
  }
  async function removeItem(i) {
    const ok = await UI.confirm({ title: `Delete “${i.name}”?`, confirmText: 'Delete', danger: true });
    if (!ok) return;
    plan.items = plan.items.filter(x => x.id !== i.id); save(); render(); UI.toast('Deleted');
  }
  $('addItem').onclick = () => editItem(null);
  $('budgetBtn').onclick = editBudget;

  // Bring in a schematic's parts list (counts by part and value)
  $('importBom').onclick = async () => {
    let schs = [];
    try { schs = (JSON.parse(localStorage.getItem('hangarx.schematics') || 'null') || {}).list || []; } catch { /* ignore */ }
    if (!schs.length) { UI.toast('No schematics yet: draw one in Design → Schematic first', 4000); return; }
    const v = await UI.prompt({ title: 'Add parts from a schematic', message: 'Each different part becomes an item with its quantity. Prices start unknown.', fields: [
      { key: 'id', label: 'Schematic', type: 'segmented', value: schs[0].id, options: schs.map(s => ({ value: s.id, label: s.name })) } ], submitText: 'Add parts' });
    if (!v) return;
    const s = schs.find(x => x.id === v.id); if (!s) return;
    // Group by part type + value (four ESCs → one line ×4), using the library's names
    let LIB = {};
    try { ({ LIBRARY: LIB } = await import('./schematic-parts.js')); } catch { /* fall back to part labels */ }
    const rows = new Map();
    for (const p of s.parts || []) {
      const def = LIB[p.kind], value = p.props?.value || '';
      const base = def && !def.custom ? def.label : (p.props?.label || p.kind);
      const name = [base, value].filter(Boolean).join(' · ');
      const k = `${p.kind}|${def && !def.custom ? value : name}`;
      const r = rows.get(k) || { name, qty: 0, cat: def ? ({ Power: 'Power', Motors: 'Motors & ESC', 'RC & flight': 'Radio', Connectors: 'Power' }[def.cat] || 'Electronics') : 'Electronics' };
      r.qty++; rows.set(k, r);
    }
    // Items already on the list: if they came from this schematic, follow its new
    // count (you added or removed parts there); items you typed yourself are left alone.
    let added = 0, updated = 0;
    const from = `From schematic “${s.name}”`;
    for (const r of rows.values()) {
      const same = plan.items.find(i => i.name === r.name);
      if (same) { if (same.note === from && +same.qty !== r.qty) { same.qty = r.qty; updated++; } continue; }
      plan.items.push({ id: uid('i'), name: r.name, cat: r.cat, qty: r.qty, price: 0, status: 'buy', prio: 2, note: from }); added++;
    }
    save(); render();
    const kept = rows.size - added - updated;
    UI.toast([`Added ${added} item${added === 1 ? '' : 's'}`, updated && `${updated} count${updated === 1 ? '' : 's'} updated`, kept && `${kept} already on the list`].filter(Boolean).join(' · '));
  };

  $('exportCsv').onclick = () => {
    const q = x => `"${String(x ?? '').replace(/"/g, '""')}"`;
    const lines = [['Item', 'Category', 'Qty', 'Price each (Br)', 'Total (Br)', 'Status', 'Priority', 'Weight (g)', 'Note'].map(q).join(','),
      ...plan.items.map(i => [i.name, i.cat, i.qty, +i.price || '', cost(i) || '', STATUS[i.status] || 'To buy', i.prio, i.mass || '', i.note].map(q).join(','))];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    a.download = `${plan.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'plan'}-shopping-list.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000); UI.toast('Shopping list downloaded');
  };

  // ---------- Plan management ----------
  function switchTo(p) { plan = p; state.currentId = p.id; filter = 'all'; save(); render(); }
  $('newPlan').onclick = async () => {
    const v = await UI.prompt({ title: 'New build plan', fields: [
      { key: 'name', label: 'Name', type: 'text', value: '', maxlength: 40, placeholder: 'e.g. Trainer plane' },
      { key: 't', label: 'Start from', type: 'segmented', value: 'plane', options: Object.entries(TEMPLATES).map(([k, t]) => ({ value: k, label: t.label })) } ],
      submitText: 'Create', validate: v => !v.name && 'Give it a name' });
    if (!v) return;
    const p = make(v.name, v.t); state.list.unshift(p); switchTo(p); UI.toast(`${p.name} created`);
  };
  $('openPlan').onclick = async () => {
    const v = await UI.prompt({ title: 'Open plan', fields: [{ key: 'id', label: `Your plans (${state.list.length})`, type: 'segmented', value: plan.id, options: state.list.map(p => ({ value: p.id, label: p.name })) }], submitText: 'Open' });
    if (v) { const p = state.list.find(p => p.id === v.id); if (p) switchTo(p); }
  };
  $('dupPlan').onclick = () => { const c = JSON.parse(JSON.stringify(plan)); c.id = uid('b'); c.name = `${plan.name} copy`; state.list.unshift(c); switchTo(c); UI.toast('Duplicated'); };
  $('delPlan').onclick = async () => {
    const ok = await UI.confirm({ title: `Delete “${plan.name}”?`, message: 'This removes the plan and its list.', confirmText: 'Delete', danger: true });
    if (!ok) return;
    state.list = state.list.filter(p => p.id !== plan.id); if (!state.list.length) state.list.push(make('New plan', 'blank'));
    switchTo(state.list[0]); UI.toast('Deleted');
  };
  $('dzName').onclick = async () => {
    const v = await UI.prompt({ title: 'Rename plan', fields: [{ key: 'n', label: 'Name', type: 'text', value: plan.name, maxlength: 40 }], validate: v => !v.n && 'Enter a name' });
    if (v) { plan.name = v.n; save(); render(); }
  };

  render();
  if (staleExample) (async () => {
    const p = staleExample;
    const ok = await UI.confirm({
      title: 'Newer Hangar-X parts list available',
      message: 'This saved example list is from an earlier version (now: the plane flight controller, one receiver for every aircraft, your thumbsticks marked as owned, the stick resistors). Update it? Your ticks, statuses and prices on it would be replaced.',
      confirmText: 'Update list',
    });
    p.templateVer = EXAMPLE_VER;
    if (ok) { p.items = TEMPLATES[p.example].items(); p.name = TEMPLATES[p.example].label; UI.toast('Updated to the latest list'); }
    save(); render();
  })();
  window.__plan = { get plan() { return plan; }, order, totals, render };   // for testing
})();

// project-buy.js — the buying checklist inside the Project page (#buy): tap a part
// when you have it (ticked + struck through), progress and money left per section,
// Vector 4 links. Same list as BUYING-CHECKLIST.html in the project folder; ticks
// are saved per device in localStorage 'hangarx.buying' (in the Full backup too).
(() => {
  'use strict';
  // [id, name, price in Br (0 = not on Vector 4 / unknown), note]
  const LIST = [
    { id: 'rc', title: 'Radio link: transmitter + receiver', n: 1, groups: [
      { title: 'Transmitter: required', required: true, items: [
        ['tx-esp32', 'ESP32 DevKit, 30-pin (ESP32-WROOM-32)', 2500, ''],
        ['tx-nrf', 'nRF24L01+ PA+LNA with antenna', 1250, 'Out of stock online; the plain nRF24 module (Br 1,250) works but has shorter range'],
        ['tx-adapter', 'nRF24 3.3 V adapter board', 500, ''],
        ['tx-cap100u', 'Capacitor 100 µF electrolytic (≥ 6.3 V)', 15, ''],
        ['tx-sticks', '2 × joystick gimbals', 1500, '2 × 750, or reuse the old transmitter\'s sticks'],
        ['tx-arm', 'Arm switch: 2-position toggle (SPST ON–OFF)', 200, 'Or reuse'],
        ['tx-sw3', '2 × 3-position toggle (SPDT ON–OFF–ON) for MODE and AUX', 400, '2 × 200. Ask whether they stock 3-position'],
        ['tx-power', 'Power switch (slide, toggle or rocker)', 150, 'Or reuse'],
        ['tx-holder', '4 × AA battery holder', 250, ''],
        ['tx-aa', '4 × AA batteries (alkaline or NiMH)', 0, 'Buy locally'],
        ['tx-div', 'Resistors 220 kΩ + 100 kΩ (battery monitor)', 20, ''],
        ['tx-pd', '4 × 100 kΩ resistors (stick wiper pull-downs)', 40, 'Broken stick wire fault detection'],
        ['tx-cap100n', 'Capacitor 100 nF ceramic ("104")', 10, ''],
        ['tx-case', 'Case', 0, 'Reuse the old toy transmitter shell'],
      ]},
      { title: 'Receiver: required', required: true, items: [
        ['rx-nano', 'Arduino Nano (ATmega328P, 5 V, 16 MHz)', 1750, ''],
        ['rx-nrf', 'nRF24L01 radio module', 1250, ''],
        ['rx-adapter', 'nRF24 3.3 V adapter board', 500, ''],
        ['rx-cap100u', 'Capacitor 100 µF electrolytic (≥ 6.3 V)', 15, ''],
        ['rx-c2', 'Capacitor 470 µF electrolytic (≥ 10 V)', 0, 'Across Nano 5 V / GND'],
        ['rx-d1', 'Schottky diode BAT43 or 1N5819 (telemetry)', 0, 'From FC GPIO 4 to Nano D0 (stripe toward FC)'],
      ]},
      { title: 'Shared by both (one pack is enough)', required: true, items: [
        ['sh-pcb', 'PCB / perfboard 10 × 15 cm', 150, ''],
        ['sh-headers', 'Pin headers', 150, ''],
        ['sh-jumpers', '40 jumper wires', 600, ''],
      ]},
      { title: 'Optional (both work without them)', required: false, items: [
        ['tx-buzzer', 'Transmitter buzzer (3.3 V active, "3–24 V")', 400, ''],
        ['tx-led', 'Transmitter status light: RGB LED (common cathode) + 2 × 330 Ω', 60, ''],
        ['tx-oled', 'Transmitter OLED 0.96" SSD1306 (I²C)', 950, 'Or 1.3" SH1106, Br 1,750'],
        ['tx-exp', 'Transmitter ESP32 30-pin expansion board', 850, 'Instead of perfboard'],
        ['rx-buzzer', 'Receiver buzzer (5 V active)', 150, ''],
        ['rx-led', 'Receiver status light: RGB LED (common cathode) + 2 × 330 Ω', 60, ''],
        ['rx-shifter', '3.3 V → 5 V logic level shifter', 0, 'Only if the quad\'s telemetry never shows up later (out of stock)'],
      ]},
    ]},
    { id: 'fc', title: 'Flight controller (the quad)', n: 2, groups: [
      { title: 'Required', required: true, items: [
        ['fc-frame', 'F450 frame (with power distribution board)', 4500, ''],
        ['fc-motors', '4 × brushless motors A2212 1000 KV', 12000, '4 × 3,000'],
        ['fc-esc', '4 × ESC 30 A', 12000, '4 × 3,000'],
        ['fc-props', 'Propellers 10 × 4.5 (2 CW + 2 CCW, plus spares)', 2000, 'Ask whether that is 1 pair or 2: you need at least 2 pairs'],
        ['fc-lipo', '3S LiPo 2200–3300 mAh, 25C+, XT60', 15500, '3300 mAh price; out of stock online (4000 mAh is Br 28,500)'],
        ['fc-xt60', 'XT60 connectors', 300, ''],
        ['fc-charger', 'LiPo balance charger (IMAX B3 or B6)', 2000, 'B3 price; B6 is Br 11,500. Both out of stock online'],
        ['fc-pm', 'Power module (5.3 V / 3 A BEC, XT60)', 2500, ''],
        ['fc-esp32', 'ESP32 DevKit, 30-pin', 2500, ''],
        ['fc-imu', 'IMU: MPU-6500 (or MPU-6050 / GY-521)', 950, ''],
        ['fc-ppmdiv', 'Resistors 1 kΩ + 2 kΩ (receiver PPM → ESP32)', 30, '2 kΩ isn\'t stocked: buy 3 × 1 kΩ, use 2 in series'],
        ['fc-misc', 'Foam tape (IMU), 12–14 AWG wire, heat-shrink, zip ties, standoffs', 0, 'Buy locally'],
      ]},
      { title: 'Optional (it flies without them; each adds a feature)', required: false, items: [
        ['fc-baro', 'Barometer BMP280 / BME280 + open-cell foam', 600, 'Altitude hold, controlled landing'],
        ['fc-m8n', 'GPS NEO-M8N with built-in compass', 9500, 'Position hold + return home. Either this, or the next item'],
        ['fc-hmc', 'HMC5883L compass (with your NEO-6M)', 950, 'Instead of the M8N: you already have the NEO-6M'],
        ['fc-batt', 'Battery monitor: 33 kΩ + 10 kΩ + 100 nF', 30, ''],
        ['fc-pulldown', '4 × 10 kΩ resistors (ESC pull-downs at boot)', 40, ''],
        ['fc-buzzer', 'Buzzer (3.3 V active)', 400, ''],
        ['fc-led', 'Status light: RGB LED (common cathode) + 2 × 330 Ω', 60, ''],
        ['fc-oled', 'OLED 0.96" SSD1306', 950, ''],
        ['fc-exp', 'ESP32 30-pin expansion board', 850, ''],
        ['fc-bag', 'LiPo safety bag', 0, 'Not on Vector 4, buy locally. Strongly recommended'],
      ]},
    ]},
  ];

  const LIST_C = { id: 'plane', title: 'Cessna 172 airframe & avionics (servo + motor)', n: 2, groups: [
    { title: 'Required', required: true, items: [
      ['c-foam', '4 × foam board sheets (5 mm)', 0, 'Stationery / craft shop (plus hot glue, bamboo/carbon spar, tape)'],
      ['c-link', 'Control horns, pushrods, plywood firewall & tricycle gear wire + wheels', 0, 'Buy locally or reuse wire/plastic'],
      ['c-motor', 'Brushless motor 2814 (~1400 KV) + prop adapter', 3000, 'Verify shaft & mount holes match your firewall'],
      ['c-esc', 'ESC 30 A (with 5 V BEC -> powers Nano + servos)', 3000, 'HW30A · keep the red +5 V BEC wire connected'],
      ['c-props', 'Propellers 9×6 or 10×4.5 + spinner (buy spares)', 2000, 'Ask whether price is 1 pc or 1 pair'],
      ['c-servos', '4 × micro servos 9 g (SG90: 2× aileron, elevator, rudder)', 3000, '4 × 750 seen on Vector 4'],
      ['c-ylead', 'Servo Y-harness (or split header for GPIO 25 ailerons)', 0, 'Links left & right aileron servos to FC GPIO 25'],
      ['c-esp32', 'ESP32 DevKit, 30-pin (Plane FC)', 2500, 'Flash plane-new target fc'],
      ['c-imu', 'IMU: MPU-6500 (or MPU-6050 / GY-521)', 950, 'Required for Level / Cruise'],
      ['c-ppmdiv', 'Resistors 1 kΩ + 2 kΩ (receiver PPM → ESP32)', 30, '2 kΩ isn\'t stocked: buy 3 × 1 kΩ, use 2 in series'],
      ['c-lipo', '3S LiPo 2200–3300 mAh, 25C+, XT60', 15500, '3300 mAh price (out of stock online; 2200 mAh is lighter if stocked locally)'],
      ['c-xt60', 'XT60 connectors', 300, ''],
      ['c-charger', 'LiPo balance charger (IMAX B3 or B6)', 2000, 'B3 price; B6 is Br 11,500. Both out of stock online'],
    ]},
    { title: 'Optional', required: false, items: [
      ['c-baro', 'Barometer BMP280 / BME280', 600, 'Cruise height hold + Return home'],
      ['c-gps', 'GPS NEO-6M (or M8N)', 0, 'Return home + circling over home'],
      ['c-batt', 'Battery monitor: 33 kΩ + 10 kΩ + 100 nF', 30, ''],
      ['c-bag', 'LiPo safety bag', 0, 'Not on Vector 4, buy locally. Strongly recommended'],
    ]},
  ]};

  const PID = document.body?.dataset?.project === 'c' ? 'c' : 'q';
  const ACTIVE_LIST = PID === 'c'
    ? [{ ...LIST[0], title: 'Radio link: transmitter + receiver (target rx_ppm)' }, LIST_C]
    : LIST;

  // Vector 4 product pages (slug after /product/), from transmitter.md, receiver.md
  // and flight-controller.md. Extra entries = alternatives mentioned in the note.
  const V4 = 'https://vector4engineering.com/product/';
  const LINKS = {
    'tx-esp32': ['esp32-wroom-wifi-board'], 'tx-nrf': ['nrf24l01-pa-lna', ['plain nRF24', 'nrf']], 'tx-adapter': ['nrf-adapter'],
    'tx-cap100u': ['electrolytic-capacitor'], 'tx-sticks': ['joystick-module'], 'tx-arm': ['toggle-switch'], 'tx-sw3': ['toggle-switch'],
    'tx-power': ['slide-switch-2', ['rocker KCD11', 'kcd11']], 'tx-holder': ['battery-holder'], 'tx-div': ['resistor'], 'tx-pd': ['resistor'], 'tx-cap100n': ['ceramic-capacitor'],
    'rx-nano': ['arduino-nano', ['RF Nano', 'rf-nano']], 'rx-nrf': ['nrf'], 'rx-adapter': ['nrf-adapter'], 'rx-cap100u': ['electrolytic-capacitor'], 'rx-c2': ['electrolytic-capacitor'],
    'sh-pcb': ['pcb-board-1015cm'], 'sh-headers': ['pin-header'], 'sh-jumpers': ['40-pieces-jumper-wires'],
    'tx-buzzer': ['buzzer-3-24v-2'], 'tx-led': ['rgb-led-diode', ['330 Ω resistor', 'resistor']], 'tx-oled': ['0-96-inch-oled-module', ['1.3" OLED', '1-3-inch-oled']],
    'tx-exp': ['esp32-expansion-board-30pin'], 'rx-buzzer': ['buzzer'], 'rx-led': ['rgb-led-diode', ['330 Ω resistor', 'resistor']], 'rx-shifter': ['757-i2c'],
      
    'fc-frame': ['f450'], 'fc-motors': ['brushless-dc-motor'], 'fc-esc': ['esc-30a'], 'fc-props': ['propeller'],
    'fc-lipo': ['lipo-battery-11-1v-3300mah', ['4000 mAh', 'lipo-battery-11-1v-4000mah']], 'fc-xt60': ['xt-60-connector'],
    'fc-charger': ['imax-b3-lipo-battery-charger', ['IMAX B6', 'imax-b6-v2-battery-charger']], 'fc-pm': ['power-module'],
    'fc-esp32': ['esp32-wroom-wifi-board'], 'fc-imu': ['mpu6500', ['MPU-6050', 'mpu6050']], 'fc-ppmdiv': ['resistor'],
    'fc-baro': ['gy-bme280'], 'fc-m8n': ['gps-module-neo-m8n'], 'fc-hmc': ['hmc5883l'], 'fc-batt': ['resistor', ['100 nF capacitor', 'ceramic-capacitor']],
    'fc-pulldown': ['resistor'], 'fc-buzzer': ['buzzer-3-24v-2'], 'fc-led': ['rgb-led-diode', ['330 Ω resistor', 'resistor']],
    'fc-oled': ['0-96-inch-oled-module'], 'fc-exp': ['esp32-expansion-board-30pin'],
    'c-motor': ['brushless-dc-motor'], 'c-esc': ['esc-30a'], 'c-props': ['propeller'],
    'c-lipo': ['lipo-battery-11-1v-3300mah', ['4000 mAh', 'lipo-battery-11-1v-4000mah']],
    'c-xt60': ['xt-60-connector'], 'c-charger': ['imax-b3-lipo-battery-charger', ['IMAX B6', 'imax-b6-v2-battery-charger']],
    'c-esp32': ['esp32-wroom-wifi-board'], 'c-imu': ['mpu6500', ['MPU-6050', 'mpu6050']], 'c-ppmdiv': ['resistor'],
    'c-baro': ['gy-bme280'], 'c-gps': ['gps-module-neo-m8n'], 'c-batt': ['resistor', ['100 nF capacitor', 'ceramic-capacitor']],
  };

  const KEY = PID === 'c' ? 'hangarx.buying.c' : 'hangarx.buying';
  const parseTicks = raw => {
    try {
      const v = JSON.parse(raw || '{}');
      return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    } catch { return {}; }
  };
  let ticks = parseTicks((() => { try { return localStorage.getItem(KEY); } catch { return null; } })());
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(ticks)); } catch { /* storage full */ } };
  const br = v => 'Br ' + (Number.isFinite(v) ? v : 0).toLocaleString('en-US');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let hideDone = false;

  function render() {
    const box = document.getElementById('buyList'); if (!box) return;
    box.textContent = '';
    let allN = 0, allHave = 0;
    for (const sec of ACTIVE_LIST) {
      const s = el('div', 'buy-sec');
      const head = el('div', 'buy-head');
      const h = el('h4'); h.append(el('span', 'buy-n', sec.n + '.'), sec.title);
      const sum = el('div', 'buy-sum');
      head.append(h, sum); s.append(head);
      const bar = el('div', 'buy-bar'); const fill = el('i'); bar.append(fill); s.append(bar);
      let need = 0, have = 0, n = 0, nHave = 0;
      for (const g of sec.groups) {
        s.append(el('div', 'buy-group', g.title));
        const ul = el('ul', 'buy-items');
        for (const [id, name, price, note] of g.items) {
          const done = !!ticks[id];
          if (g.required) { n++; need += price; if (done) { nHave++; have += price; } }
          if (hideDone && done) continue;
          const li = el('li', done ? 'done' : '');
          const lab = el('label');
          const cb = el('input'); cb.type = 'checkbox'; cb.checked = done;
          cb.onchange = () => { if (cb.checked) ticks[id] = Date.now(); else delete ticks[id]; save(); render(); };
          const txt = el('span', 'buy-txt');
          const nameRow = el('span', 'buy-name-row');
          nameRow.append(el('span', 'buy-name', name));
          if (note) {
            const ib = el('button', 'info-btn', 'i');
            ib.type = 'button';
            ib.dataset.infoTitle = name;
            ib.dataset.infoBody = note;
            ib.setAttribute('aria-label', `Details for ${name}`);
            nameRow.append(ib);
          }
          txt.append(nameRow);
          const ln = LINKS[id];
          if (ln) {
            const row = el('span', 'buy-links');
            const mk = (label, slug) => { const a = el('a', null, label + ' ↗'); a.href = V4 + slug + '/'; a.target = '_blank'; a.rel = 'noopener'; return a; };
            row.append(mk('Vector 4', ln[0]));
            for (const [label, slug] of ln.slice(1)) row.append(mk(label, slug));
            txt.append(row);
          }
          lab.append(cb, txt, el('span', 'buy-price', price ? br(price) : '—'));
          li.append(lab); ul.append(li);
        }
        s.append(ul);
      }
      allN += n; allHave += nHave;
      sum.innerHTML = `Required <b>${nHave} / ${n}</b> · left <b>${br(need - have)}</b> of ${br(need)}`;
      fill.style.width = (n ? 100 * nHave / n : 0) + '%';
      box.append(s);
    }
    const pill = document.getElementById('buyCount'); if (pill) pill.textContent = `${allHave} / ${allN} required`;
  }

  function wire() {
    const hide = document.getElementById('buyHide'), clear = document.getElementById('buyClear');
    if (hide) hide.onclick = () => { hideDone = !hideDone; hide.setAttribute('aria-pressed', String(hideDone)); hide.textContent = hideDone ? 'Show everything' : 'Hide what I have'; render(); };
    if (clear) clear.onclick = async () => {
      const ok = await UI.confirm({ title: 'Untick every part?', message: 'Clears all ticks in the buying checklist on this device.', confirmText: 'Untick all', danger: true });
      if (ok) { ticks = {}; save(); render(); }
    };
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
  addEventListener('storage', e => { if (e.key === KEY) { ticks = parseTicks(e.newValue); render(); } });
})();

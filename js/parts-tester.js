// Parts tester (Settings -> Bench (USB) -> Test parts…): tests every module before it is
// soldered. The tests run in the ESP32 (firmware folder parts-tester/, src/main.cpp);
// this screen shows the wires, starts a test, passes on what to do, and keeps the verdict.
// PINS below are the project's own pins (tools/check-parts.mjs compares them with the firmware).
window.PartsTester = (() => {
  const KEY = 'hangarx.partsTest';
  const SPI = [['SCK', '18'], ['MOSI', '23'], ['MISO', '19']];
  const RADIO = [['Adapter VCC', 'VIN (5 V)'], ['GND', 'GND'], ['CE', '4'], ['CSN', '5'], ...SPI];
  const PARTS = [                                  // [id, name, boards, wires { board: [[pin on the part, ESP32 pin]] }, note]
    ['nrf', 'Radio nRF24 + adapter', 'tx', RADIO, 'Screw the antenna on first.'],
    ['pair', 'Two radios together', 'tx', [['Radio 1', 'as in the test above'], ['Radio 2 CE', '26'], ['Radio 2 CSN', '25'], ['Radio 2, the rest', 'same wires as radio 1']], 'Antennas 20 cm to 1 m apart. The only test that proves both really send and receive.'],
    ['finger', 'Fingerprint sensor', 'tx', [['TX', '34'], ['RX', '2'], ['GND', 'GND'], ['Power', '3V3, if its label says 3.3 V']], 'Nothing is saved in it.'],
    ['lora', 'LoRa module E32-900', 'tx', [['VCC', 'VIN (5 V)'], ['GND', 'GND'], ['M0', '4'], ['M1', '5'], ['AUX', '18'], ['TXD', '19'], ['RXD', '23']], 'Works without an antenna: this test never sends. Take the radio off these pins first. Two modules? Test one, then the other.'],
    ['tag', 'Tag reader RC522', 'tx', [['3.3V and RST', '3V3'], ['GND', 'GND'], ['SDA', '12'], ...SPI], 'Never 5 V.'],
    ['sticks', 'Thumbsticks', 'tx', [['Roll middle', '36'], ['Pitch middle', '39'], ['Throttle middle', '33'], ['Yaw middle', '32'], ['Outer pins', '470 Ω to GND, 1 kΩ to 3V3']], 'Two 1 kΩ side by side replace a 470 Ω.'],
    ['switches', 'Switches', 'tx', [['ARM', '25 and GND'], ['MODE ends', '26 and 13'], ['AUX ends', '16 and 17'], ['Middle pins', 'GND']], ''],
    ['mpu', 'Motion sensor MPU-6050', 'fc', [['VCC', '3V3'], ['GND', 'GND'], ['SDA', '21'], ['SCL', '22']], ''],
    ['baro', 'Barometer BMP280', 'fc', [['VCC and CSB', '3V3'], ['GND and SDO', 'GND'], ['SDA', '21'], ['SCL', '22']], ''],
    ['gps', 'GPS', 'fc', [['VCC', 'VIN (5 V)'], ['GND', 'GND'], ['TX', '16'], ['RX', '17']], 'Works indoors: it only has to talk.'],
    ['compass', 'Compass', 'fc', [['VCC', '3V3'], ['GND', 'GND'], ['SDA', '18'], ['SCL', '19']], ''],
    ['oled', 'OLED screen', 'both', { tx: [['VCC', '3V3'], ['GND', 'GND'], ['SDA', '14'], ['SCL', '15']], fc: [['VCC', '3V3'], ['GND', 'GND'], ['SDA', '18'], ['SCL', '19']] }, 'Follow the names on the board: the pin order differs.'],
    ['buzzer', 'Buzzer + transistor', 'both', { tx: [['1 kΩ to the base', '27'], ['Buzzer +', '3V3'], ['Buzzer −', 'collector'], ['Emitter', 'GND']], fc: [['1 kΩ to the base', '13'], ['Buzzer +', 'VIN (5 V)'], ['Buzzer −', 'collector'], ['Emitter', 'GND']] }, ''],
    ['led', 'RGB LED', 'both', { tx: [['Red through 330 Ω', '21'], ['Green through 330 Ω', '22'], ['Longest leg', 'GND']], fc: [['Red through 330 Ω', '32'], ['Green through 330 Ω', '33'], ['Longest leg', 'GND']] }, 'Stays dark? Longest leg to 3V3 = common anode.'],
  ];
  const MARK = { PASS: ['pass', '✓ Good'], WARN: ['warn', '! Check'], FAIL: ['fail', '✕ Bad'] };
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let board = 'tx', running = '';

  function open() {
    if (document.querySelector('.pt-grid')) return;
    let now, grid, connect;
    const say = (text, cls = '') => { now.className = 'pt-now ' + cls; now.textContent = text; };
    const idle = () => {
      if (!window.Bench || !Bench.supported) return say('This browser has no USB serial. Use Chrome or Edge on a computer.');
      say(Bench.linked() ? 'Wire one part as shown, then press Test. Unplug the USB cable while you change wires.'
        : 'Put the Parts tester program on your ESP32 first (Bench → Upload firmware), then press Connect.');
    };
    const save = (id, v, why) => { const all = load(); all[id] = { v, why, t: Date.now() }; try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { UI.toast('Couldn\'t save the result: storage is full'); } draw(); };
    const onLine = e => { const m = /^DO\s+(.*)/.exec(e.detail); if (m && running) say(m[1], 'do'); };
    const onState = () => { if (!now.isConnected) return; connect.textContent = Bench.linked() ? 'Disconnect' : 'Connect'; if (!running) idle(); draw(); };

    async function run(id) {
      if (running) return;
      if (!Bench.linked()) { UI.toast('Connect the ESP32 first'); return; }
      running = id; draw(); say('Testing…');
      const b = board;
      try {
        const who = await Bench.ask(`board ${b}`, /parts tester ready \(board (tx|fc)\)/, 2500);
        if (!who.includes(`parts tester ready (board ${b})`)) throw new Error('This board isn\'t running the parts tester. Upload the Parts tester program to it (Bench → Upload firmware), then try again.');
        const text = await Bench.ask(id, new RegExp(`RESULT ${id} \\w+ .*\\n|STOPPED ${id}`), 60000);
        const m = new RegExp(`RESULT ${id} (\\w+) (.*)`).exec(text);
        running = '';
        if (!m) { if (text.includes('STOPPED')) say('Stopped. Nothing was saved.'); else throw new Error('No answer from the board. Press its EN button and test again.'); }
        else if (m[1] === 'ASK') {                 // only the person can tell
          say(m[2].trim(), 'do'); now.append(document.createElement('br'));
          for (const [label, v, why] of [['Yes, all right', 'PASS', 'You confirmed it.'], ['No', 'FAIL', m[2].trim()]]) {
            const y = el('button', 'btn' + (v === 'PASS' ? ' primary' : ''), label); y.type = 'button';
            y.onclick = () => { save(id, v, why); idle(); }; now.append(y);
          }
        } else { save(id, m[1], m[2].trim()); say(m[2].trim()); }
      } catch (e) { say(e.message === 'busy' ? 'Another command is still running. Try again in a moment.' : e.message === 'disconnected' ? 'The USB connection was lost.' : e.message); }
      running = ''; if (grid.isConnected) draw();
    }

    function draw() {
      const all = load();
      grid.textContent = '';
      for (const [id, name, on, wires, note] of PARTS) {
        if (on !== 'both' && on !== board) continue;
        const r = all[id], card = el('div', 'pt-card' + (running === id ? ' busy' : '')), h = el('h3', '', name);
        const [cls, label] = r && MARK[r.v] || ['', 'Not tested'];
        h.append(el('span', 'pt-mark ' + cls, label)); card.append(h);
        const ul = el('ul', 'pt-wires');
        for (const [from, to] of wires[board] || wires) { const li = el('li', '', `${from} → `); li.append(el('b', '', /^\d+( and |$)/.test(to) ? `GPIO ${to}` : to)); ul.append(li); }
        card.append(ul);
        if (note) card.append(el('p', 'pt-why', note));
        if (r && r.v !== 'PASS') card.append(el('p', 'pt-why', `Last time: ${r.why}`));
        const b = el('button', 'btn' + (running === id ? '' : ' primary'), running === id ? 'Stop' : r ? 'Test again' : 'Test'); b.type = 'button';
        b.disabled = !!running && running !== id;
        b.onclick = () => (running === id ? Bench.send('x') : run(id));
        card.append(b); grid.append(card);
      }
    }

    const done = UI.modal({
      title: 'Test parts before soldering', side: 'center',
      build(api) {
        const top = el('div', 'pt-top'), seg = el('div', 'seg');
        seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Which board the parts are for');
        for (const [k, label] of [['tx', 'Transmitter'], ['fc', 'Flight controller']]) {
          const b = el('button', 'seg-btn', label); b.type = 'button'; b.setAttribute('aria-pressed', String(k === board));
          b.onclick = () => { if (running) return; board = k; seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); draw(); idle(); };
          seg.append(b);
        }
        connect = el('button', 'btn', 'Connect'); connect.type = 'button'; connect.disabled = !window.Bench || !Bench.supported;
        connect.onclick = () => (Bench.linked() ? Bench.disconnect() : Bench.connect());
        now = el('div'); now.setAttribute('aria-live', 'polite'); grid = el('div', 'pt-grid');
        const head = el('div', 'pt-head'); head.append(top, now);
        top.append(seg, connect); api.body.append(head, grid);
        setTimeout(() => { connect.focus({ preventScroll: true }); const box = api.body.closest('.modal'); if (box) box.scrollTop = 0; }, 30);
        idle(); draw();
        if (window.Bench && Bench.linked()) connect.textContent = 'Disconnect';
      },
      buttons: [{ label: 'Close', primary: false, onClick: api => api.close(null) }],
    });
    addEventListener('bench-line', onLine); addEventListener('bench-state', onState);
    done.then(() => { if (running) Bench.send('x'); removeEventListener('bench-line', onLine); removeEventListener('bench-state', onState); });
  }
  const btn = document.getElementById('bParts'); if (btn) btn.onclick = open;
  return { open, PARTS, results: load };
})();

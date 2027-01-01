// lora-solder.js — the LoRa units for the soldering guide (solder-guide.js): where each part sits on the
// perfboard and on the breadboard, the texts that differ from the other boards, and the E32 module in 3D.
// Connections are NOT written here: the guide takes them from the schematics (hxlorair, hxloraground,
// hxlorarx) and checks every hole against them. Texts must match lora-link/ (WIRING.md, src/*).
import * as THREE from 'three';
import { canvasTex } from './solder-guide.js';

const PITCH = 2.54;
export const LORA_KEYS = ['lair', 'lground', 'lrx'];
const E32 = 'E32-900T20D', PINS = ['M0', 'M1', 'RXD', 'TXD', 'AUX', 'VCC', 'GND'];
// dir: which way the seven pins read on the user's own module, antenna plug pointing away: 'l' = M0 at the left
const order = dir => (dir === 'r' ? PINS.slice().reverse() : PINS);

// ------------------------------------------------------------------ texts
const ANT = '<b>Antenna on first</b>, and leave it on. Sending without one can damage the module.';
const LABELS = screen => `The <b>E32</b> has 7 pins in one row: M0, M1, RXD, TXD, AUX, VCC, GND. Hold it with the gold antenna plug pointing away from you and the metal can up. Is <b>M0 at the left</b> or at the right? Pick yours below: the layout and every wire change to match.<br><br>Wrong order here puts 5 V on a signal pin, so read the print on <b>your</b> module, not a picture.${screen ? '<br><br><b>OLED</b>: GND, VCC, SCL, SDA. Many are GND, VCC, <b>SDA, SCL</b>: follow your screen\'s own labels.' : ''}`;
const CAP = 'It sits right at the module and covers the short current peaks while sending. <b>A T27 or T30 type:</b> use <b>470 µF</b> here and a 5 V supply with 1 A to spare, never above 5.2 V.';
const PAIR = 'Type <b>mhz</b> and your frequency, then <b>id</b> and any number, for example <b>id 4711</b>. <b>The same two on both boards.</b> Not sure which frequency? See <b>My module</b> on this page.';
const MODULE_OK = 'Serial says <b>E32 module: ok, settings read back and correct</b>.';

const socketWords = (a, b) => ({ title: 'Socket for the E32 radio', text: `One <b>7-pin female header</b> in <b>${a}–${b}</b>. The module plugs in later and lies <b>toward row 1</b>, so its antenna plug sticks out over that edge. Keep the area under it empty.<br><br>No 7-pin one? Cut an 8-pin header (you lose one pin).`, done: 'The header stands straight; the module goes in and lies level.' });
const plugStep = (firstHole, tail) => ({ phase: 'Finish', title: 'Plug in the radio and the ESP32', view: 'top', plug: true, frame: 'all', holes: [firstHole], focus: [firstHole],
  text: `${ANT} An <b>SMA-male</b> one for your module's band (a pin in the middle).<br><br>E32 into its 7-pin socket, antenna plug over row 1. ESP32 into its sockets with <b>EN at ${firstHole}</b>, USB over row 30.${tail}<br><br>The antenna is a lever on seven thin pins: hold the module down with foam tape underneath and a small cable tie through the board.`,
  done: 'Antenna on, both modules seated, nothing bent.' });
const usbStep = (prog, board, extra, done) => ({ phase: 'Finish', title: 'First power: USB only', view: 'top', plug: true, frame: 'all',
  text: `${ANT}<br><br>Nothing on J1. Plug in USB and upload <b>${prog}</b> (project lora-link, or Settings → Bench (USB) → Upload firmware)${board.led === 'ca' ? ', with STATUS_LED_COMMON_ANODE set to 1' : ''}. Serial monitor at 115200.<br><br>${PAIR} Until then it sends nothing and the light flashes yellow: that is on purpose.<br><br>${extra}`, done });

// ------------------------------------------------------------------ perfboard, 24 × 30 holes
export function loraBoard(K, key, gap, dir) {
  const ESP = { lair: 'ESP32 tracker (aircraft)', lground: 'ESP32 ground unit', lrx: 'ESP32 LoRa receiver' }[key], FC = 'Flight controller';
  const ground = key === 'lground', names = order(dir), at = n => `${'OPQRSTU'[names.indexOf(n)]}`;
  const b = {
    key, lora: true, dir, cols: 24, rows: 30, size: '7 × 9 cm (24 × 30 holes)',
    title: { lair: 'LoRa aircraft unit', lground: 'LoRa ground unit', lrx: 'LoRa control receiver' }[key],
    template: { lair: 'hxlorair', lground: 'hxloraground', lrx: 'hxlorarx' }[key],
    firmware: `lora-link, env ${{ lair: 'track_air', lground: 'track_ground', lrx: 'ctl_rx' }[key]}`,
    labels: LABELS(ground),
    parts: [
      K.res('R3', 'B2', 'F2'), K.res('R4', 'B4', 'F4'), K.rgb('Status light', 'H3'),
      ...(key === 'lair' ? [{ ...K.res('R1', 'B6', 'F6'), more: ' It sits in the telemetry wire from the flight controller. This ESP32 only listens there, so a fault on this board can\'t disturb the flight controller.' }]
        : [K.res('R5', 'B6', 'F6'), K.npn('Q1', 'H7'), K.buzzer('Buzzer', 'C10', 'F10')]),
      K.esp32(ESP, 'B16', gap),
      { ...K.socket('U2', E32, 'E32', 'e32', 'O15', names), words: socketWords('O-15', 'U-15') },
      { ...K.elco('C1', `${at('VCC')}18`, `${at('GND')}18`), more: ` ${CAP}` },
      ...(key === 'lair' ? [K.header('J1', 'To the flight controller', 'W21', [['5V', [FC, '5V']], ['GND', [FC, 'GND']], ['TLM', [FC, 'TLM']]])]
        : key === 'lrx' ? [K.header('J1', 'To the flight controller', 'W21', [['PPM', [FC, 'PPM']], ['5V', [FC, '5V']], ['GND', [FC, 'GND']]])]
        : [K.header('J2', 'OLED screen', 'W22', [['GND', ['OLED', 'GND']], ['VCC', ['OLED', 'VCC']], ['SCL', ['OLED', 'SCL']], ['SDA', ['OLED', 'SDA']]])]),
    ],
    off: key === 'lair' ? [{ id: 'fc', label: FC, model: 'plug', names: ['5V', 'GND', 'TLM'], caption: 'to the flight controller', at: [64, 22], name: 'Cable to the flight controller',
      how: '<b>5V and GND</b> come from the 5 V supply that feeds the flight controller. <b>TLM</b> joins the flight controller\'s own <b>J1 TLM</b> pin, beside the wire that goes to the receiver. Solder it on there, or use a Y-lead: the receiver keeps its wire.<br><br>Make the cable now, but plug it in later.',
      wires: [['5V', ['J1', '5V'], 'red'], ['GND', ['J1', 'GND'], 'black'], ['TLM', ['J1', 'TLM'], 'blue']] }]
      : key === 'lrx' ? [{ id: 'fc', label: FC, model: 'plug', names: ['PPM', '5V', 'GND'], caption: 'to the flight controller', at: [64, 22], name: 'Cable to the flight controller',
        how: '<b>PPM</b> goes to the flight controller\'s J1 PPM. <b>First take the 2 kΩ resistor of its PPM divider out</b>: this signal is 3.3 V already, and with the 2 kΩ only about 2.2 V arrives. Going back to the Nano receiver? Put it back <b>before</b> you connect it, or 5 V reaches the ESP32.',
        wires: [['PPM', ['J1', 'PPM'], 'yellow'], ['5V', ['J1', '5V'], 'red'], ['GND', ['J1', 'GND'], 'black']] }]
      : [{ id: 'oled', label: 'OLED', model: 'oled', at: [70, 26], name: 'OLED screen', screen: ['link 98%', 'sats 9', 'h 32m  home 210m', '11.4V', 'fix 1s old'],
        wires: [['GND', ['J2', 'GND'], 'black'], ['VCC', ['J2', 'VCC'], 'red'], ['SCL', ['J2', 'SCL'], 'white'], ['SDA', ['J2', 'SDA'], 'green']] }],
    plug: { module: 'ESP32 DevKit', usb: 'the board edge past row 30' },
  };
  const EN = 'B-16';
  b.finish = () => (key === 'lair' ? [
    plugStep(EN, ' J1 stays empty for now.'),
    usbStep('track_air', b, '<b>data MISSING</b> is right for now: the flight controller isn\'t connected yet.', `${MODULE_OK} Then a line with "sent …" every 2 seconds.`),
    { phase: 'Finish', title: 'Connect it to the flight controller', view: 'top', off: 'fc', plug: true, frame: 'all',
      text: 'USB out, props off. Plug the cable onto <b>J1</b>, black = GND. Check <b>5 V</b> and the right way round with the multimeter first.<br><br>Power the aircraft. The light turns <b>green</b> when data and a fresh GPS position arrive, yellow until then.<br><br>Look at the normal transmitter too: its telemetry must still work exactly as before.', done: 'Green light (outside, with GPS), and the transmitter still shows telemetry.' },
    { phase: 'Finish', title: 'Into the aircraft', view: 'top', plug: true, frame: 'all',
      text: 'Wrap the board in wide clear heat-shrink or a thin plastic box. Leave the USB port and the antenna out. Nothing may touch the copper side.<ul class="sg-list"><li>Antenna <b>upright</b>, outside or under foam, never along carbon</li><li>As far as you can from the nRF24 antenna, the motors and the battery</li><li>Fixed with hook-and-loop <b>and</b> a cable tie</li></ul>Then check the balance again, and repeat the normal range check with this unit <b>on and off</b>: the control link must not get worse.',
      done: 'Firm, antenna upright, and the nRF24 link % is the same with LoRa on and off.' },
  ] : key === 'lground' ? [
    plugStep(EN, ' OLED cable on J2: check its GND and VCC twice.'),
    usbStep('track_ground', b, 'The screen starts up. The light blinks yellow slowly while it waits for the aircraft unit.', `${MODULE_OK} The screen is on.`),
    { phase: 'Finish', title: 'Does it hear the aircraft unit?', view: 'top', plug: true, frame: 'all',
      text: 'Switch the aircraft unit on, 1 to 2 m away, antennas on both. A new message arrives every second: link near 100 %, green light when the aircraft has a GPS position.<br><br>Now switch the aircraft unit off: after about 5 missed messages the screen says <b>NO SIGNAL</b>, the light turns red and it beeps. The last position stays on the screen.<br><br>Hears nothing? Type <b>show</b> on both boards and compare mhz and id.', done: 'Link near 100 %, and NO SIGNAL with a beep when you switch the other one off.' },
    { phase: 'Finish', title: 'Into a box', view: 'top', plug: true, frame: 'all',
      text: 'A plastic box, never metal. Inside about <b>100 × 80 × 40 mm</b>; measure your board first.<ul class="sg-list"><li>Antenna through the top edge: <b>6.5 mm</b> hole</li><li>Screen window: <b>25 × 14 mm</b></li><li>Status light: <b>5–6 mm</b> hole; buzzer: a few 2 mm holes above it</li><li>USB slot: <b>12 × 8 mm</b></li></ul>Board on 4 standoffs, screen held with small dabs of hot glue at its corners. Power: a USB power bank. Some switch off when little current flows, so try yours for half an hour.',
      done: 'Box closed, antenna upright, and it still runs after 30 minutes on the power bank.' },
  ] : [
    plugStep(EN, ' J1 stays empty for now.'),
    usbStep('ctl_rx', b, 'The light is yellow: it waits for the transmitter.', MODULE_OK),
    { phase: 'Finish', title: 'Connect it, and test the link loss', view: 'top', off: 'fc', plug: true, frame: 'all',
      text: '<b>PROPS OFF. Bench only: this link has never flown.</b> It is one-way, so the transmitter never says "link lost": the flight controller\'s own action is the only safety net.<br><br>Did you take the 2 kΩ out of the flight controller\'s PPM divider? Then plug in J1.<br><br>Arm on the bench, then switch the transmitter off: after about a quarter second the flight controller must say <b>link lost</b>. Switch it on again with ARM still on: it must <b>stay disarmed</b>.', done: 'Exactly like this, ten times in a row.' },
  ]);
  return b;
}

// ------------------------------------------------------------------ breadboard: the two units on the table
export function loraBreadboard(K, key, gap, dir) {
  const ground = key === 'lground', ESP = ground ? 'ESP32 ground unit' : 'ESP32 tracker (aircraft)', names = order(dir), row = n => 27 + names.indexOf(n), on = gap === 9;
  return {
    key, bb: true, lora: true, dir, gap, title: ground ? 'LoRa ground unit' : 'LoRa aircraft unit', template: ground ? 'hxloraground' : 'hxlorair', firmware: 'lora-link, env range',
    labels: LABELS(ground),
    parts: [
      ...(on ? [K.bbEsp(ESP, gap)] : []),
      { ref: 'U2', kind: 'e32', label: E32, h: 2.5, pins: names.map((n, i) => ({ n, hole: `j${27 + i}`, s: [[E32, n]] })),
        words: { title: 'E32 radio', text: `${ANT}<br><br>Press its 7 pins into <b>j27–j33</b>, antenna pointing <b>away to the right</b>: <b>${names[0]}</b> in j27, <b>${names[6]}</b> in j33. It covers the right rails there. Put something under the antenna end so it doesn't tip.`, done: `${names[0]} in row 27, ${names[6]} in row 33, antenna on.` } },
      K.bbRgb('Status light', 'c22'), K.bbRes('R3', 'f22', 'e22'), K.bbRes('R4', 'f24', 'e24'),
      { ...K.elco('C1', `g${row('VCC')}`, `g${row('GND')}`), words: { title: 'C1: 100 µF capacitor', text: `<b>Way round matters.</b> Long leg (+) in <b>g${row('VCC')}</b> (the module's VCC row), striped side (−) in <b>g${row('GND')}</b> (GND). ${CAP}` } },
      ...(ground ? [K.bbNpn('Q1', 'c44'), K.bbRes('R5', 'e45', 'f45'), K.buzzer('Buzzer', 'h53', 'h50')] : []),
    ],
    off: [
      ...(on ? [] : [{ id: 'esp', label: ESP, model: 'esp', at: [-92, -48], name: 'ESP32 beside the breadboard', esp: true }]),
      ...(ground ? [{ id: 'oled', label: 'OLED', model: 'oled', at: [78, 62], name: 'OLED screen 0.96″ (I²C)', screen: ['link 98%', 'sats 9', 'h 32m  home 210m', '11.4V', 'fix 1s old'],
        pins: [['GND', ['OLED', 'GND'], 'black'], ['VCC', ['OLED', 'VCC'], 'orange'], ['SCL', ['OLED', 'SCL'], 'white'], ['SDA', ['OLED', 'SDA'], 'green']] }] : []),
    ],
    rails: { GND: ['L-', 'R-'], '5V': ['R+'], '3V3': ['L+'] },
    omit: ground ? [] : ['Flight controller', 'R1'],
    omitWhy: ground ? 'Build the aircraft unit on a second breadboard: two radios are needed for every test.' : 'The flight controller cable and its resistor R1 stay off: on the table the two radios only talk to each other. Build the ground unit on a second breadboard.',
    checkRails: 'right + rail (5 V)',
    tests: [
      ['Upload "range" and choose a frequency', null, `${ANT}<br><br>New module? Run the <b>Parts tester</b> on it first (step "Test both modules" on this page): a fresh module still tells which type it is.<br><br>Plug in USB. Upload <b>range</b> (project lora-link, or Settings → Bench (USB) → Upload firmware). Serial monitor at 115200.<br><br>${PAIR} Leave the power as it is: it starts at the lowest step.`, MODULE_OK],
      ['Is it really the module you think?', 'U2', 'Type <b>show</b>. It names the band and the power steps it found. Compare with the print on the module. Different? Type the label, for example <b>label 900T20D</b>.<br><br><b>Module doesn\'t answer:</b> RXD and TXD swapped (E32 TXD → GPIO 19, RXD → GPIO 23), no 5 V at VCC, or M0 / M1 off. <b>AUX never moves:</b> its wire to GPIO 18.', 'Band and label agree.'],
      ['Do the two hear each other?', null, 'Both units on, antennas on, 1 to 2 m apart. Type <b>ping</b> on one: the other answers by itself. Type <b>stop</b> to end.<br><br><b>0 %</b> although both say ok: type show on both and compare mhz, id and air speed.', 'Link near 100 %, green light on both.'],
      ['Measure the real speed', null, 'Type <b>rate</b>. It sends 100 packets and prints packets per second. Write it down: you need it later to decide about the control link. The tracker doesn\'t care.', 'You know your own number.'],
      ...(ground ? [['Screen and buzzer', 'oled', 'Now upload <b>track_ground</b> here and <b>track_air</b> on the other unit. They keep mhz and id.<br><br>The screen starts, and a message arrives every second ("no position yet" is right without a flight controller). Switch the other unit off: <b>NO SIGNAL</b>, red light, beeps.<br><br>Dark screen: SDA → GPIO 14, SCL → GPIO 15. No sound: Q1\'s E-B-C order, or the buzzer\'s + leg.', 'Screen on; it beeps when the other unit is off.']] : []),
    ],
  };
}

// ------------------------------------------------------------------ 3D (mm)
const std = (color, r = 0.5, m = 0.1) => new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m });
let MT = null;
const mats = () => MT || (MT = { blue: std(0x17468f), black: std(0x1b1d22, 0.55), gold: std(0xd4ad52, 0.3, 0.8), steel: std(0xc4c9d0, 0.32, 0.75), ant: std(0x15161a, 0.6) });
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
const box = (w, h, d, mat, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
const printed = (w, h, d, side, draw, x, y, z) => { const top = std(0xffffff); top.map = canvasTex(w, d, draw, 20); return mesh(new THREE.BoxGeometry(w, h, d), [side, side, top, side, side, side], x, y, z); };
const named = (m, n) => { m.userData.pieceName = n; return m; };
export const E32_PIN_Z = 36 / 2 - 1.7;
// The module lies flat: 7 pins at +z, gold antenna plug at −z. Its shape is drawn from memory.
export function e32Model(pinsDown, dir = 'l') {
  const M = mats(), g = new THREE.Group(), W = 21, L = 36, y = pinsDown ? 9 : 0, names = order(dir);
  g.add(named(printed(W, 1.2, L, M.blue, (c, w, d) => {
    c.fillStyle = '#17468f'; c.fillRect(0, 0, w, d);
    names.forEach((n, i) => { const x = w / 2 + (i - 3) * PITCH; c.fillStyle = '#fff'; c.font = '700 1.25px sans-serif'; c.save(); c.translate(x + 0.45, d - 3.4); c.rotate(-Math.PI / 2); c.textAlign = 'left'; c.fillText(n, 0, 0); c.restore(); c.fillStyle = '#d4ad52'; c.beginPath(); c.arc(x, d - 1.7, 0.85, 0, 7); c.fill(); });
  }, 0, y + 0.6, 0), 'Circuit board'));
  g.add(named(printed(17, 2.6, 21, M.steel, (c, w, d) => {
    const gr = c.createLinearGradient(0, 0, w, d); gr.addColorStop(0, '#e0e3e7'); gr.addColorStop(1, '#aab0b7'); c.fillStyle = gr; c.fillRect(0, 0, w, d);
    c.fillStyle = '#22252a'; c.textAlign = 'center'; c.font = '700 1.75px sans-serif'; c.fillText('E32-900T20D', w / 2, 7); c.font = '1.3px sans-serif'; c.fillText('862–930 MHz', w / 2, 10.4); c.fillText('SX1276 · UART', w / 2, 13); c.fillText('20 dBm', w / 2, 15.6);
  }, 0, y + 2.5, -3.5), 'Metal shield, the radio chip is under it'));
  g.add(named(box(8, 5.4, 4, M.gold, 0, y + 1.4, -L / 2 - 0.5), 'SMA-K (female) antenna plug'));
  const thread = mesh(new THREE.CylinderGeometry(3.1, 3.1, 9, 24), M.gold, 0, y + 1.4, -L / 2 - 7); thread.rotation.x = Math.PI / 2; g.add(named(thread, 'SMA-K (female) antenna plug'));
  for (let i = 0; i < 6; i++) g.add(mesh(new THREE.TorusGeometry(3.15, 0.22, 6, 24), M.gold, 0, y + 1.4, -L / 2 - 4.2 - i * 1.3));
  names.forEach((n, i) => g.add(named(box(0.64, 9.5, 0.64, M.gold, (i - 3) * PITCH, y - 3.4, E32_PIN_Z), `Pin ${n}`)));
  g.add(named(box(7 * PITCH, 2.5, 2.5, M.black, 0, y - 1.25, E32_PIN_Z), 'Pin header'));
  return g;
}
// Screwed on along −z, then bent straight up (the usual jointed stick antenna)
export function antennaModel() {
  const M = mats(), g = new THREE.Group();
  const nut = mesh(new THREE.CylinderGeometry(4.4, 4.4, 8, 6), M.gold, 0, 0, -5); nut.rotation.x = Math.PI / 2; g.add(named(nut, 'SMA-MALE nut: thread inside, pin in the middle'));
  g.add(named(box(8.5, 9, 9, M.ant, 0, 0, -13), 'Joint'));
  g.add(named(mesh(new THREE.CylinderGeometry(3.6, 4.6, 92, 24), M.ant, 0, 49, -13), 'Antenna rod, 868 / 915 MHz'));
  return g;
}
// module + antenna as plugged in: origin = the middle pin on the board's surface
export function e32Plugged(dir, base = 9) {
  const g = new THREE.Group(), m = e32Model(true, dir), a = antennaModel();
  m.position.set(0, base - 9, -E32_PIN_Z); a.position.set(0, base + 1.4, -E32_PIN_Z - 27); g.add(m, a); return g;
}

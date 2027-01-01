// lora-solder.js — the two LoRa boards for the soldering guide (solder-guide.js): where each part sits on
// the perfboard and on the breadboard, the texts that differ from the other boards, and the E32 in 3D.
// Connections are NOT written here: the guide takes them from the schematics (hxlorasend, hxloralisten)
// and checks every hole against them. Texts must match lora-link/ (WIRING.md, src/lab/main.cpp).
import * as THREE from 'three';
import { canvasTex } from './solder-guide.js';

const PITCH = 2.54;
export const LORA_KEYS = ['lsend', 'llisten'];
const E32 = 'E32-900T20D', PINS = ['M0', 'M1', 'RXD', 'TXD', 'AUX', 'VCC', 'GND'];
// dir: which way the seven pins read on the user's own module, antenna plug pointing away: 'l' = M0 at the left
const order = dir => (dir === 'r' ? PINS.slice().reverse() : PINS);
const ESPS = { lsend: 'ESP32 LoRa transmitter', llisten: 'ESP32 LoRa receiver' }, TITLE = { lsend: 'LoRa transmitter', llisten: 'LoRa receiver' };
const SHEET = { lsend: 'hxlorasend', llisten: 'hxloralisten' }, PROG = { lsend: 'send', llisten: 'listen' };
export const LORA_SCREEN = ['98%   spot 1', 'no. 214', 'got 214  missed 4', 'hello'];   // example values

// ------------------------------------------------------------------ texts
const QUIET = '<b>No antenna yet? That is fine.</b> The program sends nothing until you type <b>antenna yes</b>.';
const LABELS = screen => `The <b>E32</b> has 7 pins in one row: M0, M1, RXD, TXD, AUX, VCC, GND. Hold it with the gold antenna plug pointing away from you and the metal can up. Is <b>M0 at the left</b> or at the right? Pick yours below: the layout and every wire change to match.<br><br>Wrong order here puts 5 V on a signal pin, so read the print on <b>your</b> module, not a picture.${screen ? '<br><br><b>OLED</b>: GND, VCC, SCL, SDA. Many are GND, VCC, <b>SDA, SCL</b>: follow your screen\'s own labels.' : ''}`;
const CAP = 'It sits right at the module and covers the short current peaks while sending. <b>A T27 or T30 type:</b> use <b>470 µF</b> here and a 5 V supply with 1 A to spare, never above 5.2 V.';
const UPLOAD = prog => `upload <b>${prog}</b> (project lora-link, or Settings → Bench (USB) → Upload firmware). Serial monitor at 115200, line ending "New line".`;
const PAIR = 'Type <b>mhz</b> and your frequency, then <b>id</b> and any number, for example <b>id 4711</b>. <b>The same two on both boards.</b> Not sure which frequency? See <b>My module</b> on this page.';
const MODULE_OK = 'The line "E32 module" says <b>SILENT: no antenna yet</b>, and <b>fitted:</b> names your module. That is right.';
const TRY = screen => ['Light' + (screen ? ', buzzer and screen' : ''), screen ? 'Q1' : 'Status light', `Type <b>try</b>. The light goes <b>red, yellow, green</b>${screen ? ', then the buzzer beeps. The screen shows "screen works"' : ''}.<br><br>A color missing: that leg or its resistor. All dark: the light's common leg, or the LED type is the other one (switch at the top).${screen ? '<br>No sound: Q1\'s E-B-C order, or the buzzer\'s + leg.<br>Dark screen: SDA → GPIO 14, SCL → GPIO 15, and its own pin order.' : ' (It also says "buzzer": only the receiver has one.)'}`, screen ? 'Three colors, a beep, and text on the screen.' : 'Three colors, one after the other.'];
const LOOP = where => `<b>Unplug the E32.</b> Put one jumper wire from <b>${where('RXD')}</b> (GPIO 23) to <b>${where('TXD')}</b> (GPIO 19). Type <b>loop</b>.<br><br>The board now talks to itself: 10 messages out, 10 back in. Take the wire out afterwards.`;
const CABLE = where => `Both boards on USB, <b>both E32 unplugged</b>. Three jumper wires between the boards:<ul class="sg-list"><li><b>${where('RXD')}</b> here → <b>${where('TXD')}</b> on the other board</li><li><b>${where('TXD')}</b> here → <b>${where('RXD')}</b> on the other board</li><li><b>${where('GND')}</b> → <b>${where('GND')}</b></li></ul>Type <b>cable</b> on both. Messages, text, button and answers now run through the wires, exactly as they will over the radio. Type <b>say hello</b> on the transmitter.<br><br>Done? Type <b>cable off</b> on both, take the three wires out, USB out, then plug the modules back in.`;
const RADIO = '<b>Both antennas screwed on?</b> Then type <b>antenna yes</b> on both boards, 1 to 2 m apart. Before you ever unscrew one: <b>antenna no</b>.<br><br>';

const socketWords = (a, b) => ({ title: 'Socket for the E32 radio', text: `One <b>7-pin female header</b> in <b>${a}–${b}</b>. The module plugs in later and lies <b>toward row 1</b>, so its antenna plug sticks out over that edge. Keep the area under it empty.<br><br>No 7-pin one? Cut an 8-pin header (you lose one pin). The socket is also where the test wires go while you have no antenna, so don't solder the module in.`, done: 'The header stands straight; the module goes in and lies level.' });

// ------------------------------------------------------------------ perfboard, 24 × 30 holes
export function loraBoard(K, key, gap, dir) {
  const ESP = ESPS[key], rx = key === 'llisten', names = order(dir), at = n => `${'OPQRSTU'[names.indexOf(n)]}`, hole = n => `${at(n)}-15 (${n})`;
  const b = {
    key, lora: true, dir, cols: 24, rows: 30, size: '7 × 9 cm (24 × 30 holes)', title: TITLE[key], template: SHEET[key], firmware: `lora-link, env ${PROG[key]}`,
    labels: LABELS(rx),
    parts: [
      K.res('R1', 'B2', 'F2'), K.res('R2', 'B4', 'F4'), K.rgb('Status light', 'H3'),
      ...(rx ? [K.res('R3', 'B6', 'F6'), K.npn('Q1', 'H7'), K.buzzer('Buzzer', 'C10', 'F10')] : []),
      K.esp32(ESP, 'B16', gap),
      { ...K.socket('U2', E32, 'E32', 'e32', 'O15', names), words: socketWords('O-15', 'U-15') },
      { ...K.elco('C1', `${at('VCC')}18`, `${at('GND')}18`), more: ` ${CAP}` },
      ...(rx ? [K.header('J1', 'OLED screen', 'W22', [['GND', ['OLED', 'GND']], ['VCC', ['OLED', 'VCC']], ['SCL', ['OLED', 'SCL']], ['SDA', ['OLED', 'SDA']]])] : []),
    ],
    off: rx ? [{ id: 'oled', label: 'OLED', model: 'oled', at: [70, 26], name: 'OLED screen', screen: LORA_SCREEN,
      wires: [['GND', ['J1', 'GND'], 'black'], ['VCC', ['J1', 'VCC'], 'red'], ['SCL', ['J1', 'SCL'], 'white'], ['SDA', ['J1', 'SDA'], 'green']] }] : [],
    plug: { module: 'ESP32 DevKit', usb: 'the board edge past row 30' },
  };
  const step = (title, text, done, more = {}) => ({ phase: 'Finish', title, view: 'top', plug: true, frame: 'all', text, done, ...more });
  const [tt, , tx, td] = TRY(rx);
  b.finish = () => [
    step('Plug in the ESP32, leave the radio out', `ESP32 into its sockets with <b>EN at B-16</b>, USB over row 30.${rx ? ' OLED cable on J1: check its GND and VCC twice.' : ''}<br><br>The E32 stays in its bag for now.`, 'ESP32 seated, no pin beside the socket.', { radio: 'none', holes: ['B-16'], focus: ['B-16'] }),
    step('First power, and the program', `Plug in USB and ${UPLOAD(PROG[key])}${b.led === 'ca' ? ' Set STATUS_LED_COMMON_ANODE to 1 first.' : ''}<br><br>It says <b>the module doesn't answer</b>: of course, it isn't there yet.`, `It starts with "Hangar-X id=lora-${PROG[key]}".`, { radio: 'none' }),
    step(tt, tx, td, { radio: 'none' }),
    step('Talk to itself: one wire', LOOP(hole), 'RESULT loop: <b>10 of 10</b> came back. 0 of 10: the wire, or the joints at GPIO 23 and GPIO 19.', { radio: 'none', jump: 'loop', holes: [`${at('RXD')}-15`, `${at('TXD')}-15`], focus: [`${at('RXD')}-15`, `${at('TXD')}-15`] }),
    step('Both boards, three wires, no radio', `Is the other board ready too?<br><br>${CABLE(hole)}`, rx ? 'The screen shows the message number, 100 % and your text.' : 'Green light here: the receiver answers.', { radio: 'none', jump: 'cable' }),
    step('Plug in the radio, still silent', `USB out. Jumper wires out. E32 into its 7-pin socket, antenna plug over row 1. Hold it down with foam tape underneath and a small cable tie through the board: the antenna is a lever on seven thin pins.<br><br>USB in. ${PAIR}<br><br>${QUIET}`, MODULE_OK),
    step('On the air', `${RADIO}${rx ? 'The screen counts the messages. Switch the transmitter off: <b>LOST</b>, red light, beeps.' : 'A message goes out every second. Hold the <b>BOOT</b> button: the receiver shows BUTTON and beeps.'}<br><br>Hears nothing? Type <b>show</b> on both and compare mhz, id and air speed.`, rx ? 'Near 100 %, and LOST when the transmitter is off.' : 'Green light: the receiver answers.', { radio: 'full' }),
    step('Into a box', `A plastic box, never metal. Inside about <b>100 × 80 × 40 mm</b>; measure your board first.<ul class="sg-list"><li>Antenna through the top edge: <b>6.5 mm</b> hole</li><li>Status light: <b>5–6 mm</b> hole${rx ? '; buzzer: a few 2 mm holes above it' : ''}</li>${rx ? '<li>Screen window: <b>25 × 14 mm</b></li>' : '<li>A 4 mm hole above BOOT, to press it with a stick</li>'}<li>USB slot: <b>12 × 8 mm</b></li></ul>Board on 4 standoffs. Power: a USB power bank. Some switch off when little current flows, so try yours for half an hour.`, 'Box closed, antenna upright, still running after 30 minutes.', { radio: 'full' }),
  ];
  return b;
}

// ------------------------------------------------------------------ breadboard: nothing soldered
export function loraBreadboard(K, key, gap, dir) {
  const rx = key === 'llisten', ESP = ESPS[key], names = order(dir), row = n => 27 + names.indexOf(n), on = gap === 9, hole = n => `a free hole in row ${row(n)} (${n})`;
  return {
    key, bb: true, lora: true, dir, gap, title: TITLE[key], template: SHEET[key], firmware: `lora-link, env ${PROG[key]}`,
    labels: LABELS(rx),
    parts: [
      ...(on ? [K.bbEsp(ESP, gap)] : []),
      { ref: 'U2', kind: 'e32', label: E32, h: 2.5, pins: names.map((n, i) => ({ n, hole: `j${27 + i}`, s: [[E32, n]] })),
        words: { title: 'E32 radio', text: `Press its 7 pins into <b>j27–j33</b>, antenna plug pointing <b>away to the right</b>: <b>${names[0]}</b> in j27, <b>${names[6]}</b> in j33. It covers the right rails there. Put something under the antenna end so it doesn't tip.<br><br>${QUIET}`, done: `${names[0]} in row 27, ${names[6]} in row 33.` } },
      K.bbRgb('Status light', 'c22'), K.bbRes('R1', 'f22', 'e22'), K.bbRes('R2', 'f24', 'e24'),
      { ...K.elco('C1', `g${row('VCC')}`, `g${row('GND')}`), words: { title: 'C1: 100 µF capacitor', text: `<b>Way round matters.</b> Long leg (+) in <b>g${row('VCC')}</b> (the module's VCC row), striped side (−) in <b>g${row('GND')}</b> (GND). ${CAP}` } },
      ...(rx ? [K.bbNpn('Q1', 'c44'), K.bbRes('R3', 'e45', 'f45'), K.buzzer('Buzzer', 'h53', 'h50')] : []),
    ],
    off: [
      ...(on ? [] : [{ id: 'esp', label: ESP, model: 'esp', at: [-92, -48], name: 'ESP32 beside the breadboard', esp: true }]),
      ...(rx ? [{ id: 'oled', label: 'OLED', model: 'oled', at: [78, 62], name: 'OLED screen 0.96″ (I²C)', screen: LORA_SCREEN,
        pins: [['GND', ['OLED', 'GND'], 'black'], ['VCC', ['OLED', 'VCC'], 'orange'], ['SCL', ['OLED', 'SCL'], 'white'], ['SDA', ['OLED', 'SDA'], 'green']] }] : []),
    ],
    rails: { GND: ['L-', 'R-'], '5V': ['R+'], '3V3': ['L+'] },
    omit: [],
    omitWhy: `Build the ${rx ? 'transmitter' : 'receiver'} on a second breadboard. Only one ESP32 so far? Everything up to the loop test works with one.`,
    checkRails: 'right + rail (5 V)',
    tests: [
      ['Upload the program', null, `New module? Run the <b>Parts tester</b> on it first (build step "Ask both modules who they are"): a fresh module still tells which type it is.<br><br>Plug in USB and ${UPLOAD(PROG[key])}<br><br>${PAIR} Leave the power as it is: it starts at the lowest step.<br><br>${QUIET}`, MODULE_OK],
      ['Is it really the module you think?', 'U2', 'Type <b>show</b>. It names the band and the power steps it found. Compare with the print on the module. Different? Type the label, for example <b>label 900T20D</b>.<br><br><b>Module doesn\'t answer:</b> RXD and TXD swapped (E32 TXD → GPIO 19, RXD → GPIO 23), no 5 V at VCC, or M0 / M1 off. This only reads the module: nothing goes on the air.', 'Band and label agree.'],
      (() => { const t = TRY(rx); return rx ? t : [t[0], 'Status light', t[2], t[3]]; })(),
      ['Talk to itself: one wire', null, LOOP(hole), 'RESULT loop: <b>10 of 10</b> came back.', { radio: 'none', jump: 'loop', holes: [`j${row('RXD')}`, `j${row('TXD')}`], focus: [`j${row('RXD')}`, `j${row('TXD')}`] }],
      ['Both boards, three wires, no radio', null, CABLE(hole), rx ? 'The screen shows the message number, 100 % and your text.' : 'Green light here: the receiver answers.', { radio: 'none', jump: 'cable' }],
      ['Later, with both antennas on', null, `<b>Stop here until you have antennas</b> (or the wires from the Antenna part of this page).<br><br>${RADIO}${rx ? 'The screen counts the messages and shows the text. Transmitter off: <b>LOST</b>, red light, beeps.' : 'A message goes out every second. Hold <b>BOOT</b>: the receiver shows BUTTON. Then type <b>rate</b>: it measures how many messages a second your modules can really do.'}<br><br>0 % although both are fine: type show on both and compare mhz, id and air speed.`, 'Near 100 %, green light on both.', { radio: 'full' }],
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
  a.userData.antenna = true;
  m.position.set(0, base - 9, -E32_PIN_Z); a.position.set(0, base + 1.4, -E32_PIN_Z - 27); g.add(m, a); return g;
}

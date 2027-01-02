// solder-guide.js — 3D step-by-step soldering guide for the Hangar-X transmitter and
// receiver on perfboard. Opened from the 3D inspector's "Solder it step by step" button.
//
// Only the PLACEMENT of the parts is written by hand below (which hole each pin goes in).
// Every connection is taken from the project schematic (SCHEMATIC_TEMPLATES) and checked:
// every wired schematic pin has a hole or a harness wire, no hole is used twice, no
// two different connections meet. Wires are generated per connection (shortest tree),
// so the board can only be wired the way the schematic says.
import * as THREE from 'three';
import './oled-font.js';
import './oled-view.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { SCHEMATIC_TEMPLATES, wiringNets } from './schematic-parts.js';
import { mountScene, mountSteps } from './assembly.js';
import { LORA_KEYS, loraBoard, loraBreadboard, e32Plugged } from './lora-solder.js';

const PITCH = 2.54, BT = 1.6, TOP = BT / 2, BOT = -BT / 2, MARGIN = 4;
const LET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
// Holes are written column-row, e.g. K-26 (a plain 'R2' would read like the resistor R2)
const parseHole = s => { const m = /^([A-Z])-?(\d+)$/.exec(s); return { c: LET.indexOf(m[1]), r: +m[2] }; };
const holeName = (c, r) => `${LET[c]}-${r}`;
const normBoard = b => { b.parts.forEach(p => p.pins.forEach(pin => { const h = parseHole(pin.hole); pin.hole = holeName(h.c, h.r); })); return b; };
const STORE = 'hangarx.solder';
const loadState = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } };
const saveState = o => { try { localStorage.setItem(STORE, JSON.stringify({ ...loadState(), ...o })); } catch { /* storage full or blocked */ } };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------------------------------------------------------------- resistor colour code
const COLOURS = [['black', '#151515'], ['brown', '#5a3210'], ['red', '#d42a1e'], ['orange', '#f07a12'], ['yellow', '#f2d21b'],
  ['green', '#2f9e44'], ['blue', '#2563c9'], ['violet', '#8b3fc6'], ['gray', '#8a8f98'], ['white', '#f4f4f4']];
function bandsOf(value) {
  const m = /^([\d.]+)\s*([kKM]?)/.exec(String(value)); if (!m) return null;
  const ohms = Math.round(+m[1] * (m[2] === 'M' ? 1e6 : /k/i.test(m[2]) ? 1e3 : 1));
  const s = String(ohms), d = [+s[0], +(s[1] || 0)], exp = s.length - 2;
  return [d[0], d[1], Math.max(0, exp)];
}
const bandWords = v => { const b = bandsOf(v); return b ? `${b.map(i => COLOURS[i][0]).join('-')}-gold` : ''; };

// ---------------------------------------------------------------- part placement helpers
// A part: { ref, kind, label (schematic label), pins: [{ n, hole, s: [[label, pin]…] }], h (height mm), … }
const two = (kind, ref, a, b, extra = {}) => ({ ref, kind, label: ref, pins: [{ n: '1', hole: a, s: [[ref, '1']] }, { n: '2', hole: b, s: [[ref, '2']] }], ...extra });
const res = (ref, a, b) => two('res', ref, a, b, { h: 2.5 });
const ceramic = (ref, a, b) => two('ceramic', ref, a, b, { h: 6 });
function elco(ref, plus, minus, uf = 100) { return { ref, kind: 'elco', label: ref, uf, h: uf > 200 ? 16 : 11.5, pins: [{ n: '+', hole: plus, s: [[ref, '1']] }, { n: '−', hole: minus, s: [[ref, '2']] }] }; }
// Schottky diode: anode, cathode (the end with the stripe)
function diode(ref, a, k) { return { ref, kind: 'diode', label: ref, h: 2.5, pins: [{ n: 'A', hole: a, s: [[ref, 'A']] }, { n: 'K', hole: k, s: [[ref, 'K']] }] }; }
function npn(ref, e) {
  const { c, r } = parseHole(e);
  return { ref, kind: 'npn', label: ref, h: 5, pins: ['E', 'B', 'C'].map((n, i) => ({ n, hole: holeName(c + i, r), s: [[ref, n]] })) };
}
function rgb(label, first) {
  const { c, r } = parseHole(first);
  return { ref: 'LED1', kind: 'rgb', label, h: 8.6, pins: ['R', 'GND', 'G', 'B'].map((n, i) => ({ n, hole: holeName(c + i, r), s: n === 'B' ? [] : [[label, n]] })) };
}
function buzzer(label, plus, minus) { return { ref: 'BZ1', kind: 'buzzer', label, h: 9.5, pins: [{ n: '+', hole: plus, s: [[label, '+']] }, { n: '−', hole: minus, s: [[label, '-']] }] }; }
// Male pin header (vertical strip, row down) for an off-board plug: pins: [[name, [label, pin] | null]]
function header(ref, title, first, pins) {
  const { c, r } = parseHole(first);
  return { ref, kind: 'male', label: ref, title, h: 2.5, pins: pins.map(([n, s], i) => ({ n, hole: holeName(c, r + i), s: s ? [s] : [] })) };
}
const ESP_L = ['EN', 'VP/36', 'VN/39', '34', '35', '32', '33', '25', '26', '27', '14', '12', '13', 'GND', 'VIN'];
const ESP_R = ['23', '22', 'TX0', 'RX0', '21', '19', '18', '5', '17', '16', '4', '2', '15', 'GND', '3V3'];
// ESP32 DevKit V1 (30-pin) in two 15-pin female headers, antenna toward row 1, USB at the far edge
function esp32(label, first, gap) {
  const { c, r } = parseHole(first);
  const id = (n, side) => n === 'GND' ? (side ? 'GND_2' : 'GND') : n;
  const pins = [...ESP_L.map((n, i) => ({ n, hole: holeName(c, r + i), s: [[label, id(n, 0)]] })),
                ...ESP_R.map((n, i) => ({ n, hole: holeName(c + gap, r + i), s: [[label, id(n, 1)]] }))];
  return { ref: 'U1', kind: 'esp32', label, h: 8.5, gap, pins, at: { c, r } };
}
// Arduino Nano turned round (USB at the far edge): the board's left column carries its right-hand pins
const NANO_L = ['D13', '3V3', 'REF', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', '5V', 'RST', 'GND', 'VIN'];
const NANO_R = ['D12', 'D11', 'D10', 'D9', 'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'GND', 'RST', 'RX0', 'TX1'];
function nano(label, first) {
  const { c, r } = parseHole(first);
  const id = (n, side) => (n === 'GND' || n === 'RST') && side ? `${n}_2` : n;
  const pins = [...NANO_R.map((n, i) => ({ n, hole: holeName(c, r + 14 - i), s: [[label, id(n, 1)]] })),
                ...NANO_L.map((n, i) => ({ n, hole: holeName(c + 6, r + 14 - i), s: [[label, id(n, 0)]] }))];
  return { ref: 'U1', kind: 'nano', label, h: 8.5, pins, at: { c, r } };
}
// The nRF24 adapter as sold (YL-105): a 2-pin header (VCC GND) and a 6-pin header (CE CSN SCK MO MI IRQ),
// pins pointing up. It can't plug into the board, so the board gets an 8-pin male header and a cable.
const RADIO_PINS = ['VCC', 'GND', 'CE', 'CSN', 'SCK', 'MOSI', 'MISO', 'IRQ'];
const radioMap = (adp, nrf) => ({ VCC: [[adp, 'VIN']], GND: [[adp, 'GND'], [nrf, 'GND']], CE: [[nrf, 'CE']], CSN: [[nrf, 'CSN']], SCK: [[nrf, 'SCK']], MOSI: [[nrf, 'MOSI']], MISO: [[nrf, 'MISO']], IRQ: [] });
const RADIO_WIRES = { VCC: 'red', GND: 'black', CE: 'yellow', CSN: 'white', SCK: 'green', MOSI: 'blue', MISO: 'purple' };
function radioHeader(ref, adp, nrf, first) {
  const { c, r } = parseHole(first), map = radioMap(adp, nrf);
  return { ref, kind: 'male', radio: true, label: ref, title: 'Radio adapter', h: 2.5, pins: RADIO_PINS.map((n, i) => ({ n, hole: holeName(c + i, r), s: map[n] })) };
}
const radioCable = (ref, at) => ({ id: 'radio', label: null, model: 'radio', at, name: 'Radio adapter + nRF24 module',
  wires: Object.entries(RADIO_WIRES).map(([n, col]) => [n, [ref, n], col]) });
// The light's longest leg: GND on a common-cathode LED (as in the schematic), the plus side on a common-anode one
function withLed(board, led) {
  board.led = led;
  if (led === 'ca') {
    const u1 = (board.parts.find(p => p.ref === 'U1') || board.off.find(o => o.esp)).label;
    board.moves = [...(board.moves || []), { pin: ['Status light', 'GND'], to: [u1, board.key === 'rx' ? '5V' : '3V3'] }];
  }
  return board;
}
const ledPlus = board => (board.key === 'rx' ? '5 V' : '3.3 V');
const LED_TEST = 'Not sure which type you have? Multimeter in diode mode (or a 3 V coin cell with a 330 Ω resistor): <b>red</b> probe on the longest leg and the other legs light up = <b>common anode</b>; <b>black</b> probe on the longest leg = <b>common cathode</b>. <br><br><b>LED on a small board with 4 pins</b> (one marked −, three tiny resistors): that is common cathode and works too. Don\'t push it into these holes, its pins are in another order: run wires from − to the longest-leg hole, R to the red hole and G to the green hole, and leave B free. The 330 Ω resistors can stay. A board with only 3 pins is a different part: don\'t use it.';
const ledFirmware = board => (board.led === 'ca' ? ' Before you upload, set <b>STATUS_LED_COMMON_ANODE</b> to <b>1</b> in rc-link-new/include/status_led.h, or the colors come out inverted.' : '');

// Sensor module (GY-521 IMU, GY-BMP280) in a single-row female header; the module lies over the board toward +rows
function socket(ref, label, short, mod, first, names, unused = []) {
  const { c, r } = parseHole(first);
  return { ref, kind: 'socket', label, short, mod, h: 8.5, pins: names.map((n, i) => ({ n, hole: holeName(c + i, r), s: unused.includes(n) ? [] : [[label, n]] })) };
}

// ---------------------------------------------------------------- the boards
const C1_MOVE = 'The schematic puts C1 on the radio\'s 3.3 V side, but the adapter board hides that side (it already has its own small capacitors there). On your board C1 goes across the adapter\'s VCC and GND input pins instead: it still catches the AA batteries\' dips when the radio transmits.';
function txBoard(gap) {
  const ESP = 'ESP32 transmitter', NRF = 'nRF24L01 (PA+LNA)', ADP = 'nRF adapter 3.3V';
  const L = 'Left stick: yaw (X) / throttle (Y)', R = 'Right stick: roll (X) / pitch (Y)', OLED = 'OLED (optional)', BAT = '4×AA battery pack', FIN = 'Fingerprint (optional)', TAG = 'Tag reader (optional)';
  return {
    key: 'tx', title: 'Transmitter', template: 'hxtx', cols: 24, rows: 30, size: '7 × 9 cm (24 × 30 holes)', firmware: 'rc-link-new, target tx',
    parts: [
      res('R1', 'B2', 'F2'), res('R2', 'B4', 'F4'), res('R3', 'B6', 'F6'), res('R4', 'B8', 'F8'), res('R5', 'B10', 'F10'),
      ceramic('C2', 'H3', 'I3'), npn('Q1', 'H10'), rgb('Status light', 'H7'),
      header('J5', 'Power in', 'W8', [['+6V', ['SW4', '2']], ['GND', [BAT, '-']]]),
      header('J4', 'OLED screen', 'W12', [['GND', [OLED, 'GND']], ['VCC', [OLED, 'VCC']], ['SCL', [OLED, 'SCL']], ['SDA', [OLED, 'SDA']]]),
      header('J1', 'Left stick', 'W17', [['YAW−', [L, 'X1_GND']], ['YAW', [L, 'X2_OUT']], ['YAW+', [L, 'X3_3V3']], ['THR−', [L, 'Y1_GND']], ['THR', [L, 'Y2_OUT']], ['THR+', [L, 'Y3_3V3']]]),
      header('J2', 'Right stick', 'W24', [['ROLL−', [R, 'X1_GND']], ['ROLL', [R, 'X2_OUT']], ['ROLL+', [R, 'X3_3V3']], ['PITCH−', [R, 'Y1_GND']], ['PITCH', [R, 'Y2_OUT']], ['PITCH+', [R, 'Y3_3V3']]]),
      header('J3', 'Switches', 'T18', [['GND', ['SW1', '2']], ['ARM', ['SW1', '1']], ['MODE↑', ['SW2 mode', 'A']], ['MODE↓', ['SW2 mode', 'B']], ['AUX↑', ['SW3 aux', 'A']], ['AUX↓', ['SW3 aux', 'B']]]),
      header('J7', 'Fingerprint', 'T4', [['3V3', [FIN, '3V3']], ['GND', [FIN, 'GND']], ['TX', [FIN, 'TX']], ['RX', [FIN, 'RX']]]),
      header('J8', 'Tag reader', 'T9', [['SDA', [TAG, 'SDA']], ['SCK', [TAG, 'SCK']], ['MOSI', [TAG, 'MOSI']], ['MISO', [TAG, 'MISO']], ['IRQ', null], ['GND', [TAG, 'GND']], ['RST', [TAG, 'RST']], ['3.3V', [TAG, '3.3V']]]),
      esp32(ESP, 'B16', gap), radioHeader('J6', ADP, NRF, 'Q2'),
      buzzer('Buzzer', 'N9', 'Q9'), elco('C1', 'Q4', 'R4'),
      // stick resistors: 100k wiper to GND (R6-R9), then per pot 470 ohm at the GND end + 1k at the 3V3 end
      res('R6', 'N13', 'R13'), res('R7', 'N14', 'R14'), res('R8', 'N16', 'R16'), res('R9', 'N17', 'R17'),
      res('R10', 'N19', 'R19'), res('R11', 'N20', 'R20'), res('R12', 'N22', 'R22'), res('R13', 'N23', 'R23'),
      res('R14', 'N25', 'R25'), res('R15', 'N26', 'R26'), res('R16', 'N28', 'R28'), res('R17', 'N29', 'R29'),
    ],
    moves: [{ pin: ['C1', '1'], to: [ADP, 'VIN'], why: C1_MOVE }],
    internal: [[ADP, 'VOUT'], [NRF, 'VCC']],
    off: [
      radioCable('J6', [14, -76]),
      { id: 'bat', label: BAT, model: 'aa', at: [112, -30], name: '4×AA battery holder',
        wires: [['+', ['SW4', '1'], 'red'], ['-', ['J5', 'GND'], 'black']] },
      { id: 'psw', label: 'SW4', model: 'rocker', at: [68, -36], name: 'Power switch (SW4)',
        wires: [['2', ['J5', '+6V'], 'red']] },
      { id: 'oled', label: OLED, model: 'oled', at: [70, -10], name: 'OLED screen 0.96″ (I²C)',
        wires: [['GND', ['J4', 'GND'], 'black'], ['VCC', ['J4', 'VCC'], 'red'], ['SCL', ['J4', 'SCL'], 'white'], ['SDA', ['J4', 'SDA'], 'green']] },
      { id: 'fin', label: FIN, model: 'finger', at: [122, 14], name: 'Fingerprint sensor (optional)',
        wires: [['3V3', ['J7', '3V3'], 'red'], ['GND', ['J7', 'GND'], 'black'], ['TX', ['J7', 'TX'], 'yellow'], ['RX', ['J7', 'RX'], 'white']] },
      { id: 'tag', label: TAG, model: 'rc522', at: [122, 58], name: 'Tag reader RC522 (optional)',
        wires: [['SDA', ['J8', 'SDA'], 'white'], ['SCK', ['J8', 'SCK'], 'green'], ['MOSI', ['J8', 'MOSI'], 'blue'], ['MISO', ['J8', 'MISO'], 'purple'],
                ['GND', ['J8', 'GND'], 'black'], ['RST', ['J8', 'RST'], 'orange'], ['3.3V', ['J8', '3.3V'], 'red']] },
      { id: 'ls', label: L, model: 'stick', at: [74, 16], name: 'Left stick (yaw / throttle)',
        wires: [['X1_GND', ['J1', 'YAW−'], 'black'], ['X2_OUT', ['J1', 'YAW'], 'yellow'], ['X3_3V3', ['J1', 'YAW+'], 'red'],
                ['Y1_GND', ['J1', 'THR−'], 'black'], ['Y2_OUT', ['J1', 'THR'], 'yellow'], ['Y3_3V3', ['J1', 'THR+'], 'red']] },
      { id: 'rs', label: R, model: 'stick', at: [74, 42], name: 'Right stick (roll / pitch)',
        wires: [['X1_GND', ['J2', 'ROLL−'], 'black'], ['X2_OUT', ['J2', 'ROLL'], 'yellow'], ['X3_3V3', ['J2', 'ROLL+'], 'red'],
                ['Y1_GND', ['J2', 'PITCH−'], 'black'], ['Y2_OUT', ['J2', 'PITCH'], 'yellow'], ['Y3_3V3', ['J2', 'PITCH+'], 'red']] },
      { id: 'sw1', label: 'SW1', model: 'rocker', at: [8, 66], name: 'ARM switch (SW1, 2-position)',
        wires: [['1', ['J3', 'ARM'], 'white'], ['2', ['SW2 mode', 'COM'], 'black', 1]] },
      { id: 'sw2', label: 'SW2 mode', model: 'toggle3', at: [30, 66], name: 'MODE switch (SW2, 3-position)',
        wires: [['A', ['J3', 'MODE↑'], 'white'], ['B', ['J3', 'MODE↓'], 'white'], ['COM', ['SW3 aux', 'COM'], 'black', 1]] },
      { id: 'sw3', label: 'SW3 aux', model: 'toggle3', at: [52, 66], name: 'AUX switch (SW3, 3-position)',
        wires: [['A', ['J3', 'AUX↑'], 'white'], ['B', ['J3', 'AUX↓'], 'white'], ['COM', ['J3', 'GND'], 'black']] },
    ],
    plug: { module: 'ESP32 DevKit', usb: 'the board edge past row 30' },
  };
}
// Quad flight controller (quadcopter-new, target fc). Frame wiring (LiPo, XT60, PDB, ESC power, motors) is in the build steps.
function fcBoard(gap) {
  const ESP = 'ESP32 flight controller', RX = 'Receiver (rc-link-new, rx_ppm)', PM = 'Power module / 5V BEC', GPS = 'GPS + compass (optional)', OLED = 'OLED (optional)';
  const escs = [1, 2, 3, 4].map(i => `ESC ${i}`);
  return {
    key: 'fc', title: 'Quad flight controller', template: 'hxfc', cols: 24, rows: 30, size: '7 × 9 cm (24 × 30 holes)', firmware: 'quadcopter-new, target fc',
    parts: [
      res('R1', 'B2', 'F2'), res('R2', 'B4', 'F4'), res('R3', 'B6', 'F6'), res('R4', 'B8', 'F8'), res('R5', 'B10', 'F10'), res('R6', 'B12', 'F12'), res('R7', 'H5', 'L5'),
      ceramic('C1', 'H8', 'I8'), npn('Q1', 'H11'), rgb('Status light', 'H3'),
      header('J6', 'Power in (5 V)', 'W2', [['5V', [PM, '5V']], ['GND', [PM, 'GND']]]),
      header('J7', 'Battery sense', 'W5', [['BAT+', ['PDB', '1+']]]),
      header('J1', 'Receiver', 'W7', [['PPM', [RX, 'PPM']], ['5V', [RX, '5V']], ['GND', [RX, 'GND']], ['TLM', [RX, 'TLM']]]),
      header('J8', 'GPS + compass', 'W12', [['VCC', [GPS, 'VCC']], ['GND', [GPS, 'GND']], ['TX', [GPS, 'TX']], ['RX', [GPS, 'RX']], ['SDA', [GPS, 'SDA']], ['SCL', [GPS, 'SCL']]]),
      header('J9', 'OLED screen', 'W19', [['GND', [OLED, 'GND']], ['VCC', [OLED, 'VCC']], ['SCL', [OLED, 'SCL']], ['SDA', [OLED, 'SDA']]]),
      ...escs.map((e, i) => header(`J${2 + i}`, `${e} signal`, `${'NPRT'[i]}26`, [['S', [e, 'SIG']], ['+', null], ['−', [e, 'GND']]])),
      esp32(ESP, 'B16', gap),
      socket('U3', 'MPU-6050 (required)', 'IMU', 'mpu', 'N8', ['VCC', 'GND', 'SCL', 'SDA', 'XDA', 'XCL', 'AD0', 'INT'], ['XDA', 'XCL', 'INT']),
      socket('U4', 'BMP280 (optional)', 'barometer', 'bmp', 'N17', ['VCC', 'GND', 'SCL', 'SDA', 'CSB', 'SDO']),
      buzzer('Buzzer (optional)', 'N3', 'Q3'),
    ],
    elsewhere: ['LiPo 3S 11.1V', 'XT60', 'PDB', PM, ...escs, 'M1', 'M2', 'M3', 'M4'],
    off: [
      { id: 'pm', label: PM, model: 'plug', names: ['5V', 'GND'], caption: 'from the power module', at: [64, -40], name: 'Power module 5 V lead',
        wires: [['5V', ['J6', '5V'], 'red'], ['GND', ['J6', 'GND'], 'black']] },
      { id: 'bs', label: 'PDB', model: 'plug', names: ['1+'], caption: 'from PDB battery +', at: [64, -22], name: 'Battery sense wire',
        wires: [['1+', ['J7', 'BAT+'], 'red']] },
      { id: 'rxc', label: RX, model: 'plug', names: ['PPM', '5V', 'GND', 'TLM'], caption: 'to the receiver board', at: [64, -6], name: 'Cable to the receiver',
        wires: [['PPM', ['J1', 'PPM'], 'yellow'], ['5V', ['J1', '5V'], 'red'], ['GND', ['J1', 'GND'], 'black'], ['TLM', ['J1', 'TLM'], 'blue']] },
      { id: 'gps', label: GPS, model: 'gps', at: [82, 14], name: 'GPS + compass (on its mast)',
        wires: [['VCC', ['J8', 'VCC'], 'red'], ['GND', ['J8', 'GND'], 'black'], ['TX', ['J8', 'TX'], 'blue'], ['RX', ['J8', 'RX'], 'blue'], ['SDA', ['J8', 'SDA'], 'green'], ['SCL', ['J8', 'SCL'], 'white']] },
      { id: 'oled', label: OLED, model: 'oled', at: [70, 40], name: 'OLED screen (optional)', screen: '1 0 12 READY\n5 17 34 16 0\n5 17 34 5 0\n3 13 33 5 5\n2 40 18 12 8\n3 52 20 2 4\n3 42 20 7 4\n0 57 26 12.4V 4.13\n0 40 38 RX ok\n3 40 41 27 10\n7 42 49 BARO\n3 70 41 21 10\n7 72 49 MAG\n3 94 41 21 10\n7 96 49 GPS\n0 0 62 GPS 12 sats FIX',   // (its own page, from the test fc_screen)
       
        wires: [['GND', ['J9', 'GND'], 'black'], ['VCC', ['J9', 'VCC'], 'red'], ['SCL', ['J9', 'SCL'], 'white'], ['SDA', ['J9', 'SDA'], 'green']] },
      ...escs.map((e, i) => ({ id: `esc${i + 1}`, label: e, model: 'servo', names: ['SIG', '5V', 'GND'], at: [-14 + i * 18, 66], name: `${e} signal lead (${['front-right', 'rear-right', 'rear-left', 'front-left'][i]})`, noRed: true,
        wires: [['SIG', [`J${2 + i}`, 'S'], 'white'], ['GND', [`J${2 + i}`, '−'], 'black']] })),
    ],
    plug: { module: 'ESP32 DevKit', usb: 'the board edge past row 30' },
  };
}
// Plane flight controller (plane-new, target fc): same ESP32 board, servo + ESC headers. The ESC's BEC powers everything.
// twin = the Q400: both ESC red wires stay out, 5 V comes in on J10, the right ESC gets its own header J9 (GPIO 19).
function planeFcBoard(gap, twin = false) {
  const ESP = 'ESP32 flight controller', RX = 'Receiver: same as the quad (rx_ppm)', GPS = 'GPS NEO-6M (optional)', ESC = twin ? 'Left ESC 30A' : 'ESC 30A', ESC_R = 'Right ESC 30A', PM = 'Power module / 5V BEC', XT = twin ? 'XT60 + Y' : 'XT60';
  const sv = [['Left aileron (9g)', 'left aileron'], ['Right aileron (9g)', 'right aileron'], ['Elevator (9g)', 'elevator'], [twin ? 'Rudder (9g)' : 'Rudder + nose wheel (9g)', 'rudder']];
  return {
    key: 'pfc', title: twin ? 'Q400 flight controller' : 'Plane flight controller', template: twin ? 'hxq400fc' : 'hxplanefc', cols: 24, rows: 30, size: '7 × 9 cm (24 × 30 holes)', firmware: 'plane-new, target fc',
    parts: [
      res('R1', 'B2', 'F2'), res('R2', 'B4', 'F4'), res('R3', 'B6', 'F6'), res('R4', 'B8', 'F8'), res('R5', 'B10', 'F10'), res('R6', 'B12', 'F12'), res('R7', 'H5', 'L5'),
      ceramic('C1', 'H8', 'I8'), npn('Q1', 'H11'), rgb('Status light', 'H3'),
      header('J7', 'Battery sense', 'W5', [['BAT+', [XT, 'out+']]]),
      header('J1', 'Receiver', 'W7', [['PPM', [RX, 'PPM']], ['5V', [RX, '5V']], ['GND', [RX, 'GND']], ['TLM', [RX, 'TLM']]]),
      header('J8', 'GPS', 'W12', [['VCC', [GPS, 'VCC']], ['RX', [GPS, 'RX']], ['TX', [GPS, 'TX']], ['GND', [GPS, 'GND']]]),
      ...sv.map(([l, n], i) => header(`J${2 + i}`, n, `${'NPRT'[i]}26`, [['S', [l, 'SIG']], ['+', [l, '+']], ['−', [l, '-']]])),
      header('J6', twin ? 'left ESC' : 'ESC (power in)', 'V26', [['S', [ESC, 'SIG']], ['+', twin ? null : [ESC, '5V']], ['−', [ESC, 'GND']]]),
      ...(twin ? [header('J9', 'right ESC', 'W19', [['S', [ESC_R, 'SIG']], ['+', null], ['−', [ESC_R, 'GND']]]), header('J10', 'Power in (5 V)', 'W2', [['5V', [PM, '5V']], ['GND', [PM, 'GND']]])] : []),
      esp32(ESP, 'B16', gap),
      socket('U3', 'MPU-6500/6050 (required)', 'IMU', 'mpu', 'N8', ['VCC', 'GND', 'SCL', 'SDA', 'XDA', 'XCL', 'AD0', 'INT'], ['XDA', 'XCL', 'INT']),
      socket('U4', 'BMP280 (optional)', 'barometer', 'bmp', 'N17', ['VCC', 'GND', 'SCL', 'SDA', 'CSB', 'SDO']),
      buzzer('Buzzer (optional)', 'N3', 'Q3'),
    ],
    elsewhere: twin ? ['LiPo 3S 11.1V', XT, PM, ESC, ESC_R, 'ML', 'MR', 'Nose wheel (9g)'] : ['LiPo 3S 11.1V', XT, ESC, 'M'],
    off: [
      { id: 'bs', label: XT, model: 'plug', names: ['out+'], caption: 'from battery + (after the XT60)', at: [64, -24], name: 'Battery sense wire',
        wires: [['out+', ['J7', 'BAT+'], 'red']] },
      { id: 'rxc', label: RX, model: 'plug', names: ['PPM', '5V', 'GND', 'TLM'], caption: 'to the receiver board', at: [64, -6], name: 'Cable to the receiver',
        wires: [['PPM', ['J1', 'PPM'], 'yellow'], ['5V', ['J1', '5V'], 'red'], ['GND', ['J1', 'GND'], 'black'], ['TLM', ['J1', 'TLM'], 'blue']] },
      { id: 'gps', label: GPS, model: 'gps', names: ['VCC', 'RX', 'TX', 'GND'], at: [82, 18], name: 'GPS NEO-6M',
        wires: [['VCC', ['J8', 'VCC'], 'red'], ['RX', ['J8', 'RX'], 'blue'], ['TX', ['J8', 'TX'], 'blue'], ['GND', ['J8', 'GND'], 'black']] },
      ...sv.map(([l, n], i) => ({ id: `sv${i}`, label: l, model: 'servo', names: ['SIG', '+', '-'], at: [-14 + i * 18, 66], name: `${n[0].toUpperCase() + n.slice(1)} servo`,
        wires: [['SIG', [`J${2 + i}`, 'S'], 'white'], ['+', [`J${2 + i}`, '+'], 'red'], ['-', [`J${2 + i}`, '−'], 'black']] })),
      ...(twin ? [[ESC, 'J6', 'Left', 'esc', [58, 66]], [ESC_R, 'J9', 'Right', 'escR', [76, 48]]].map(([l, j, side, id, at]) => ({ id, label: l, model: 'servo', names: ['SIG', '5V', 'GND'], at, name: `${side} ESC signal lead`, noRed: true,
        wires: [['SIG', [j, 'S'], 'white'], ['GND', [j, '−'], 'black']] })).concat([{ id: 'pm', label: PM, model: 'plug', names: ['5V', 'GND'], caption: 'from the power module', at: [64, -42], name: 'Power module 5 V lead',
        wires: [['5V', ['J10', '5V'], 'red'], ['GND', ['J10', 'GND'], 'black']] }]) : [{ id: 'esc', label: ESC, model: 'servo', names: ['SIG', '5V', 'GND'], at: [58, 66], name: 'ESC signal + BEC lead',
        wires: [['SIG', ['J6', 'S'], 'white'], ['5V', ['J6', '+'], 'red'], ['GND', ['J6', '−'], 'black']] }]),
    ],
    plug: { module: 'ESP32 DevKit', usb: 'the board edge past row 30' },
  };
}
function rxBoard() {
  const NANO = 'Arduino Nano receiver', NRF = 'nRF24L01', ADP = 'nRF adapter 3.3V', FC = 'Flight controller (PPM=GPIO34, TLM=GPIO4)';
  return {
    key: 'rx', title: 'Receiver', template: 'hxrx', cols: 18, rows: 24, size: '5 × 7 cm (18 × 24 holes)', firmware: 'rc-link-new, target rx_ppm',
    parts: [
      res('R3', 'B2', 'F2'), res('R4', 'B4', 'F4'), res('R5', 'J7', 'N7'),
      npn('Q1', 'J9'), rgb('Status light', 'B7'),
      header('J1', 'To the flight controller', 'P16', [['PPM', [FC, 'PPM']], ['5V', [FC, '5V']], ['GND', [FC, 'GND']], ['TLM', [FC, 'TLM']]]),
      nano(NANO, 'B10'), radioHeader('J2', ADP, NRF, 'J2'),
      buzzer('Alarm buzzer (optional)', 'J13', 'M13'), elco('C1', 'J4', 'K4'),
      diode('D1', 'J21', 'N21'), elco('C2', 'P22', 'Q22', 470),
    ],
    moves: [{ pin: ['C1', '1'], to: [ADP, 'VIN'], why: C1_MOVE }],
    internal: [[ADP, 'VOUT'], [NRF, 'VCC']],
    off: [
      radioCable('J2', [4, -68]),
      { id: 'fc', label: null, model: 'plug4', at: [52, 10], name: '4-wire cable to the flight controller',
        wires: [['PPM', ['J1', 'PPM'], 'yellow'], ['5V', ['J1', '5V'], 'red'], ['GND', ['J1', 'GND'], 'black'], ['TLM', ['J1', 'TLM'], 'blue']] },
    ],
    plug: { module: 'Arduino Nano', usb: 'the board edge past row 24' },
  };
}

// ---------------------------------------------------------------- connections from the schematic
function netsFor(board) {
  const sch = SCHEMATIC_TEMPLATES[board.template].build();
  const byLabel = new Map(); sch.parts.forEach(p => { if (!byLabel.has(p.props.label)) byLabel.set(p.props.label, p); });
  const key = (label, pin) => { const p = byLabel.get(label); return p ? `${p.id}|${pin}` : null; };
  // Same as checkWiring: a part's same-name pins (GND, GND_2) and its ground pins are one connection
  const extra = [];
  const nm = pin => pin.replace(/_\d+$/, '').toUpperCase();
  for (const p of sch.parts) {
    const used = [...new Set(sch.wires.flatMap(w => [w.a, w.b]).filter(e => e.part === p.id).map(e => e.pin))];
    const g = new Map();
    for (const pin of used) { const n = nm(pin), k = (n === 'GND' || (/-$/.test(n) && p.kind !== 'buzzer')) ? 'GND' : n; if (!g.has(k)) g.set(k, []); g.get(k).push(pin); }
    for (const pins of g.values()) for (let i = 1; i < pins.length; i++) extra.push({ a: { part: p.id, pin: pins[0] }, b: { part: p.id, pin: pins[i] } });
  }
  const nets = wiringNets({ wires: [...sch.wires, ...extra] });
  const netOf = new Map();
  nets.forEach((n, i) => n.forEach(e => netOf.set(`${e.part}|${e.pin}`, i)));
  const problems = [], netName = new Map(), moved = new Set();
  for (const mv of board.moves || []) {
    const a = key(...mv.pin), b = key(...mv.to);
    if (b != null && !netOf.has(b) && /^(3V3|5V)$/.test(mv.to[1])) { netOf.set(b, nets.length); netName.set(nets.length, mv.to[1]); nets.push([]); }
    if (a == null || b == null || !netOf.has(b)) { problems.push(`Move ${mv.pin.join(' ')}: unknown pin`); continue; }
    netOf.set(a, netOf.get(b)); moved.add(a);
  }
  // Net names: rails from the schematic's supply symbols, else the board pin's name
  for (const w of sch.wires) if (w.net) { const k = `${w.a.part}|${w.a.pin}`; if (netOf.has(k) && !moved.has(k)) netName.set(netOf.get(k), w.net); }
  const netType = new Map();
  for (const w of sch.wires) { const i = netOf.get(`${w.a.part}|${w.a.pin}`); if (i != null && !netType.has(i)) netType.set(i, w.type || 'signal'); }
  const size = new Map(); for (const [, i] of netOf) size.set(i, (size.get(i) || 0) + 1);
  return { sch, byLabel, key, netOf, netName, netType, size, problems };
}

// Check the layout against the schematic and build the connection list
function analyse(board) {
  const N = netsFor(board), problems = [...N.problems];
  const pinNet = s => { const k = N.key(...s); if (k == null) { problems.push(`Unknown schematic pin: ${s.join(' · ')}`); return null; } return N.netOf.has(k) ? N.netOf.get(k) : -1 - problems.length; };
  const covered = new Set();
  const holes = new Map();             // hole -> { part, pin }
  for (const part of board.parts) for (const pin of part.pins) {
    const h = parseHole(pin.hole);
    if (h.c < 0 || h.c >= board.cols || h.r < 1 || h.r > board.rows) problems.push(`${part.ref} ${pin.n}: hole ${pin.hole} is off the board`);
    if (holes.has(pin.hole)) problems.push(`Hole ${pin.hole} used twice (${holes.get(pin.hole).part.ref} and ${part.ref})`);
    holes.set(pin.hole, { part, pin });
    const nets = [...new Set(pin.s.map(pinNet))];
    if (nets.length > 1) problems.push(`${part.ref} ${pin.n} joins two different connections`);
    pin.net = pin.s.length ? nets[0] : null;
    pin.s.forEach(s => { const k = N.key(...s); if (k) covered.add(k); });
  }
  const hdr = new Map(board.parts.filter(p => p.kind === 'male').map(p => [p.ref, p]));
  for (const o of board.off) for (const w of o.wires) {
    const a = [o.label, w[0]], b = w[1];
    const an = o.label ? pinNet(a) : null;
    let bn;
    if (hdr.has(b[0])) { const p = hdr.get(b[0]).pins.find(x => x.n === b[1]); if (!p) { problems.push(`Header pin ${b.join('.')} missing`); continue; } bn = p.net; }
    else { bn = pinNet(b); const k = N.key(...b); if (k) covered.add(k); }
    if (o.label) { const k = N.key(...a); if (k) covered.add(k); if (an !== bn) problems.push(`Harness ${o.name}: ${w[0]} → ${b.join(' ')} joins two different connections`); }
  }
  for (const s of board.internal || []) { const k = N.key(...s); if (k) covered.add(k); }
  // Parts wired elsewhere (frame power wiring, motors): their own steps live in the build manual
  for (const label of board.elsewhere || []) { const p = N.byLabel.get(label); if (!p) { problems.push(`Unknown part: ${label}`); continue; } for (const k of N.netOf.keys()) if (k.startsWith(p.id + '|')) covered.add(k); }
  // Every schematic pin that is wired to something must be somewhere on the real board
  for (const [k, i] of N.netOf) if (N.size.get(i) > 1 && !covered.has(k)) {
    const [pid, pin] = k.split('|'); const p = N.sch.parts.find(x => x.id === pid);
    problems.push(`Not built: ${p?.props.label || pid} pin ${pin}`);
  }
  // Connections: on-board holes of each net -> shortest tree of wires
  const byNet = new Map();
  for (const part of board.parts) for (const pin of part.pins) if (pin.net != null && pin.net >= 0) {
    if (!byNet.has(pin.net)) byNet.set(pin.net, []);
    byNet.get(pin.net).push({ part, pin, ...parseHole(pin.hole) });
  }
  const links = [];
  for (const [net, pts] of byNet) {
    if (pts.length < 2) continue;
    const inTree = [pts[0]], rest = pts.slice(1);
    while (rest.length) {
      let best = null;
      for (const a of inTree) for (const b of rest) {
        const d = Math.abs(a.c - b.c) + Math.abs(a.r - b.r);
        // pins of the same part that are joined inside it (two GND pins on the DevKit) still get a wire: better grounding
        if (!best || d < best.d) best = { a, b, d };
      }
      links.push({ net, a: best.a, b: best.b, d: best.d });
      inTree.push(best.b); rest.splice(rest.indexOf(best.b), 1);
    }
  }
  return { N, problems, links, holes, connections: links.length + board.off.reduce((s, o) => s + o.wires.length, 0) };
}

// ---------------------------------------------------------------- words
function pinWords(part, pin) {
  switch (part.kind) {
    case 'esp32': return /^\d+$/.test(pin.n) ? `ESP32 GPIO ${pin.n}` : /^V[PN]\/(\d+)$/.test(pin.n) ? `ESP32 GPIO ${pin.n.split('/')[1]} (${pin.n.split('/')[0]})` : `ESP32 ${pin.n}`;
    case 'nano': return `Nano ${pin.n}`;
    case 'socket': return `${part.short} ${pin.n}`;
    case 'e32': return `E32 ${pin.n}`;
    case 'male': return `${part.ref} ${pin.n}`;
    case 'rgb': return `LED ${pin.n === 'GND' ? 'longest leg' : pin.n}`;
    case 'npn': return `Q1 ${({ E: 'emitter', B: 'base', C: 'collector' })[pin.n]}`;
    case 'buzzer': return `buzzer ${pin.n}`;
    case 'elco': return `${part.ref} ${pin.n}`;
    case 'diode': return `${part.ref} ${pin.n === 'K' ? 'cathode (stripe)' : 'anode'}`;
    default: return `${part.ref}`;
  }
}
const WIRE_COLOURS = { black: 0x1a1a1a, red: 0xd93025, orange: 0xf08a24, yellow: 0xf1c21b, green: 0x2fa84f, white: 0xeeeeee, blue: 0x2f6fde, purple: 0x8e44d0, brown: 0x8a5a2b, gray: 0x9aa0a8 };
function wireColour(A, net, link) {
  const name = A.N.netName.get(net), type = A.N.netType.get(net);
  if (name === 'GND' || type === 'ground') return 'black';
  if (name === '3V3') return 'orange';
  if (type === 'power') return 'red';
  if (type === 'sda') return 'green';
  if (type === 'scl') return 'white';
  if (type === 'data') return 'blue';
  if (type === 'sense') return 'yellow';
  const kinds = [link.a.part.kind, link.b.part.kind];
  if (link.a.part.radio || link.b.part.radio) return 'blue';
  if (kinds.includes('male')) return 'white';
  return 'purple';
}
const netLabel = (A, net, link) => A.N.netName.get(net)
  || [link.a, link.b].map(e => e.part.kind === 'esp32' || e.part.kind === 'nano' ? pinWords(e.part, e.pin) : null).find(Boolean)
  || `${pinWords(link.a.part, link.a.pin)} line`;

// ---------------------------------------------------------------- steps
// R10-R17: the resistor at each end of the 4 stick pots
function potResistorWords(ref) {
  const n = +(/^R(1[0-7])$/.exec(ref) || [])[1]; if (!n) return '';
  const pot = ['yaw', 'throttle', 'roll', 'pitch'][(n - 10) >> 1];
  return ` It sits between the <b>${pot}</b> pot\'s ${n % 2 ? '3.3 V' : 'GND'} end and ${n % 2 ? '3V3' : 'GND'}. With it the stick never reaches ${n % 2 ? '3.3 V' : '0 V'} in normal use, so a reading there means a broken wire (without the 470 Ω ones the calibration is refused).${n % 2 ? '' : ' No 470 Ω? Use <b>two 1 kΩ side by side</b>: solder the second one across the legs of the first (500 Ω, works the same).'}`;
}
function makeSteps(board, A, gap) {
  const steps = [];
  const P = ref => board.parts.find(p => p.ref === ref);
  const tools = 'Soldering iron (330–350 °C), thin solder with flux, flux pen, side cutters, wire strippers, multimeter with a beep (continuity) mode, solid-core wire (24 AWG) in several colours, tape or Blu-Tack to hold parts.';
  steps.push({ phase: 'Prepare', title: `${board.title} board: what you need`, view: 'top', frame: 'all',
    text: `A ${board.size} perfboard with a <b>separate copper ring round every hole</b>. Turn yours over: long copper lines mean strip board, which joins every hole in a line. Don't use that one here, it would short this layout. A bigger board is fine.<br><br>Columns are letters (A at the left), rows are numbers (1 at the far edge). Holes are written column-row, like <b>K-26</b>. Letters printed on your board may run the other way: go by this picture, and mark A-1 with a pen.<br><br><b>Tools:</b> ${tools}`,
    done: 'Everything is on the desk, the iron is hot and its tip is shiny.' });
  if (board.key !== 'rx') steps.push({ phase: 'Prepare', title: 'Measure your ESP32', view: 'top', frame: 'esp', espCheck: true,
    text: `Hold the ESP32 above the perfboard and count the holes from one pin row to the other. Most 30-pin DevKit V1 boards are <b>9 holes</b> (22.9 mm), some are 10 (25.4 mm). Pick yours: the whole layout moves to match.<br><br>Check its pins read <b>EN, VP, VN, 34, 35…</b> down one side and <b>23, 22, TX0, RX0…</b> down the other. A 38-pin board has a different order: don't use this layout with it.`,
    done: 'The highlighted holes line up with your ESP32\'s pins.' });
  steps.push({ phase: 'Prepare', title: 'Check the modules\' labels', view: 'top', frame: 'all',
    e32Check: !!board.lora, text: board.labels ? board.labels : board.key === 'fc' || board.key === 'pfc'
      ? `Compare the labels on your modules: <b>MPU-6050 (GY-521)</b> VCC, GND, SCL, SDA, XDA, XCL, AD0, INT · <b>BMP280</b> VCC, GND, SCL, SDA, CSB, SDO · <b>GPS</b> ${board.key === 'fc' ? 'VCC, GND, TX, RX, SDA, SCL' : 'VCC, RX, TX, GND'}. If yours differ, follow your board's labels for those wires.`
      : board.key === 'tx'
      ? 'Look at the labels printed on your boards and compare: <b>radio adapter</b> 2 pins VCC, GND and 6 pins CE, CSN, SCK, MO (MOSI), MI (MISO), IRQ · <b>OLED</b> GND, VCC, SCL, SDA (many are GND, VCC, <b>SDA, SCL</b>: with those two swapped the screen stays dark; some are VCC, GND: swapping those kills it). If yours differ, follow your board\'s labels for those wires, not the positions here.'
      : 'Look at the labels printed on your boards and compare: <b>radio adapter</b> 2 pins VCC, GND and 6 pins CE, CSN, SCK, MO (MOSI), MI (MISO), IRQ · <b>Nano</b> D12, D11 … D2, GND, RST, RX0, TX1 down one side. If yours differ, follow your board\'s labels.',
    done: 'Labels match, or you have noted the differences.' });

  // Place lowest parts first so the board can lie flat while you solder
  const order = ['res', 'diode', 'ceramic', 'npn', 'rgb', 'male', 'esp32', 'nano', 'socket', 'buzzer', 'elco'];
  const placed = board.parts.slice().sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const values = ref => A.N.byLabel.get(ref)?.props.value || '';
  const twoK = v => (/^2k/i.test(v) ? '<br><br><b>No 2 kΩ?</b> Solder two 1 kΩ resistors end to end, or use one 1.8 kΩ. Not 2.2 kΩ: that lets too much voltage onto the ESP32 pin.' : '');
  for (const part of placed) {
    const hs = part.pins.map(p => p.hole), span = `${hs[0]}–${hs[hs.length - 1]}`;
    let title, text, done = 'Shiny cone-shaped joints, no solder touching the next pad. Leftover legs cut short.';
    switch (part.kind) {
      case 'res': { const v = values(part.ref); title = `${part.ref}: ${v}Ω resistor`;
        text = `Color bands <b>${bandWords(v)}</b>. Bend both legs down 4 holes apart and push them through <b>${hs[0]}</b> and <b>${hs[1]}</b> (either way round). Flip the board, solder both legs, cut the leftover wire.${twoK(v)}`
          + (/^R[6-9]$/.test(part.ref) && board.key === 'tx' ? ' It pulls a stick\'s middle wire to GND: if that wire ever breaks, the transmitter sees 0 V and reports a stick fault instead of a wandering throttle.' : '')
            + (board.key === 'tx' ? potResistorWords(part.ref) : ''); break; }
      case 'ceramic': title = `${part.ref}: 100 nF capacitor`;
        text = `Small disc marked <b>104</b> (68 nF, marked <b>683</b>, works just as well here). Legs in <b>${hs[0]}</b> and <b>${hs[1]}</b>, either way round. Solder and trim.`; break;
      case 'npn': title = 'Q1: NPN transistor (buzzer driver)';
        text = `S8050 or 2N2222, three legs. <b>Flat side with the writing facing row ${board.rows}</b>, legs <b>E-B-C</b> into <b>${hs.join(', ')}</b> (left to right from the flat side). Leave it 3–4 mm above the board so the heat doesn't reach it.`; break;
      case 'rgb': title = 'Status light: RGB LED';
        text = `The <b>longest leg</b> goes in <b>${part.pins[1].hole}</b>${board.led === 'ca' ? `: on your common-anode LED it gets <b>${ledPlus(board)}</b>` : ': on a common-cathode LED it goes to <b>GND</b>'}. The single leg beside it goes in <b>${part.pins[0].hole}</b> (red), the other two in <b>${part.pins[2].hole}</b> (green) and <b>${part.pins[3].hole}</b> (blue, not used). On some LEDs green and blue are swapped: check which one lights green.<br><br>${LED_TEST}${ledFirmware(board)}`; break;
      case 'male': title = `${part.ref}: ${part.pins.length}-pin header (${part.title})`;
        text = `Male pin header, <b>${part.pins.length} pins</b>, short pins down into <b>${span}</b>. Solder ONE pin, check it stands straight, then solder the rest. Pins ${part.radio ? 'left to right' : 'top to bottom'}: ${part.pins.map(p => `<b>${esc(p.n)}</b>`).join(' · ')}.`;
        done = 'The header stands straight; a plug slides on without force.'; break;
      case 'esp32': title = 'Sockets for the ESP32';
        text = `Two <b>15-pin female headers</b>: one in <b>${hs[0]}–${hs[14]}</b>, one in <b>${hs[15]}–${hs[29]}</b>. <b>Tip:</b> plug the ESP32 into both headers first and solder them like that: they then line up exactly. Take the ESP32 out again before wiring.`;
        done = 'The ESP32 plugs in and out without bending pins.'; break;
      case 'nano': title = 'Sockets for the Arduino Nano';
        text = `Two <b>15-pin female headers</b>, 6 holes apart: <b>${hs[0]}–${hs[14]}</b> and <b>${hs[15]}–${hs[29]}</b>. <b>Tip:</b> plug the Nano into both headers first and solder them like that. Take it out again before wiring.`;
        done = 'The Nano plugs in and out without bending pins.'; break;
      case 'socket': title = `Socket for the ${part.short === 'IMU' ? 'IMU (MPU-6050)' : 'barometer (BMP280)'}`;
        text = `One <b>${part.pins.length}-pin female header</b> in <b>${span}</b>. The module plugs in with its board lying over the holes below the header (toward row ${board.rows}).`
          + (part.short === 'IMU' ? ` Mount it flat; the X arrow toward the nose is ideal, but any way round works: the setup menu's <b>o</b> measures how it's mounted. Keep it away from the buzzer if you can, and fix the module with a dab of hot glue or foam tape against vibration.` : ' Cover its tiny hole with a piece of foam later: wind from the props fools the barometer.');
        done = 'The module plugs in and sits level.'; break;
      case 'buzzer': title = 'Buzzer (active, 12095)';
        text = `The bare 2-pin 12 mm buzzer. Long leg = <b>+</b> (also marked + on top) in <b>${part.pins[0].hole}</b>, short leg in <b>${part.pins[1].hole}</b>. Leave the paper seal on until the board is finished.`; break;
      case 'elco': title = `${part.ref}: ${part.uf} µF capacitor`;
        text = `Electrolytic capacitor (10 V or more): <b>the way round matters</b>. Long leg (+) in <b>${part.pins[0].hole}</b>, the side with the stripe (−) in <b>${part.pins[1].hole}</b>. Backwards it can pop.`
          + (part.ref === 'C1' && board.moves?.length ? `<br><br><i>Note:</i> ${esc(board.moves[0].why)}` : part.uf > 200 ? '<br><br>It sits across the Nano\'s 5 V and GND and rides through the dips when servos or the radio pull current, so the Nano doesn\'t reset in the air.' : ''); break;
      case 'diode': title = `${part.ref}: Schottky diode (1N5819)`;
        text = `<b>The way round matters.</b> The end with the <b>stripe</b> (cathode) goes in <b>${part.pins[1].hole}</b>, the other end in <b>${part.pins[0].hole}</b>. It sits in the telemetry line from the flight controller: the Nano's USB chip pulls RX0 up to 5 V, and the diode keeps that 5 V away from the ESP32's 3.3 V pin while its LOW still gets through.`; break;
    }
    if (part.words) ({ title, text, done } = part.words); if (part.more) text += part.more;
    steps.push({ phase: 'Place & solder', title, text, done, ledCheck: part.kind === 'rgb', view: 'top', place: part.ref, holes: hs, focus: hs });
  }

  // Wires on the solder side
  const netOrder = n => (A.N.netName.get(n) === 'GND' ? 0 : A.N.netType.get(n) === 'power' || A.N.netName.get(n) ? 1 : 2);
  const links = A.links.slice().sort((x, y) => netOrder(x.net) - netOrder(y.net) || x.net - y.net);
  steps.push({ phase: 'Wire', title: 'Flip the board: wiring side', view: 'bottom', frame: 'all',
    text: 'All wires go on the copper side, from joint to joint. Strip about 3 mm, tin the end, lay it on the joint and touch it with the iron. Keep wires flat and short; insulated wires may cross each other.<br><br>Seen from this side, <b>column A is on the right</b>.',
    done: 'Board flipped, copper side up.' });
  links.forEach((ln, i) => {
    ln.colour = wireColour(A, ln.net, ln);
    const a = `${pinWords(ln.a.part, ln.a.pin)} (<b>${ln.a.pin.hole}</b>)`, b = `${pinWords(ln.b.part, ln.b.pin)} (<b>${ln.b.pin.hole}</b>)`;
    const bridge = ln.d === 1;
    const len = Math.max(2, Math.round((ln.d * PITCH + 8) / 5) * 0.5);
    steps.push({ phase: 'Wire', title: `${bridge ? 'Bridge' : 'Wire'} ${i + 1} of ${links.length}: ${esc(netLabel(A, ln.net, ln))}`, view: 'bottom', link: ln, holes: [ln.a.pin.hole, ln.b.pin.hole], focus: [ln.a.pin.hole, ln.b.pin.hole],
      text: bridge
        ? `${a} and ${b} are next to each other: join their two pads with a blob of solder (or bend one leg over to the other pad).`
        : `<span class="sg-sw" style="--c:#${WIRE_COLOURS[ln.colour].toString(16).padStart(6, '0')}"></span><b>${ln.colour}</b> wire, about <b>${len} cm</b>: from ${a} to ${b}.`,
      done: 'Multimeter beep between the two holes.' });
  });

  // Checks before anything expensive is plugged in
  const espLike = board.parts.find(p => p.kind === 'esp32' || p.kind === 'nano');
  const pinHole = (part, n) => part?.pins.find(p => p.n === n)?.hole;
  const gnd = pinHole(espLike, 'GND');
  const sup = board.key === 'rx' ? pinHole(espLike, '5V') : pinHole(espLike, '3V3');
  const vin = board.lora ? pinHole(espLike, 'VIN') : board.key === 'tx' ? pinHole(P('J5'), '+6V') : board.key === 'rx' ? pinHole(P('J1'), '5V') : board.key === 'fc' ? pinHole(P('J6'), '5V') : pinHole(P('J6'), '+');
  steps.push({ phase: 'Check', title: `${board.key === 'rx' ? '5V' : '3V3'} is not shorted to GND`, view: 'bottom', holes: [sup, gnd], focus: [sup, gnd],
    text: `Nothing plugged in yet. Multimeter on beep: probes on <b>${sup}</b> and <b>${gnd}</b>. It must <b>NOT</b> beep. (A beep = a solder blob or wire joining the supply to ground: find it before going on.)`, done: 'Silence.' });
  if (board.key === 'fc' || board.key === 'pfc') {
    const bs = pinHole(P('J7'), 'BAT+'), g35 = pinHole(espLike, '35');
    steps.push({ phase: 'Check', title: 'Battery sense divider', view: 'bottom', holes: [bs, g35], focus: [bs, g35],
      text: `Multimeter on resistance (20k range): <b>${g35}</b> (GPIO 35) to <b>${gnd}</b> reads about <b>10 kΩ</b>, and <b>${bs}</b> to <b>${g35}</b> about <b>33 kΩ</b>. This divider keeps the 12.6 V battery under 3.3 V on the ESP32: if it's wrong, the ESP32 pin dies.`, done: 'About 10 kΩ and 33 kΩ.' });
  }
  steps.push({ phase: 'Check', title: 'Power in is not shorted to GND', view: 'bottom', holes: [vin, gnd], focus: [vin, gnd],
    text: `Probes on <b>${vin}</b> and <b>${gnd}</b>: must <b>NOT</b> beep.`, done: 'Silence.' });
  steps.push({ phase: 'Check', title: 'No bridges between neighbouring pins', view: 'bottom', frame: 'all',
    text: `Look along both rows of the ${espLike.kind === 'esp32' ? 'ESP32' : 'Nano'} socket and the headers with a light behind the board. Beep any two neighbouring pins that look close: they must not beep (except two GND pins).`, done: 'No accidental bridges.' });

  // Off-board parts: harness
  for (const o of board.off) {
    const lines = o.wires.map(w => {
      const to = Array.isArray(w[1]) && P(w[1][0]) ? `<b>${w[1][0]} ${esc(w[1][1])}</b>` : `${esc(w[1][0])} <b>${esc(w[1][1])}</b>`;
      return `<li><span class="sg-sw" style="--c:#${WIRE_COLOURS[w[2]].toString(16).padStart(6, '0')}"></span>${o.label ? `<b>${esc(w[0])}</b>` : esc(w[0])} → ${to}${w[3] ? ' (short link at the part)' : ''}</li>`;
    }).join('');
    const extra = o.how ? o.how : o.model === 'stick' ? 'Each stick has two 3-pin pots: 6 wires, one per pin, to its 6-pin header. <b>Don\'t join the pots\' ends together:</b> each end has its own resistor on the board. The middle pin of each pot is the output (yellow). Which end of a pot is − doesn\'t matter: the BOOT calibration finds each direction.'
      : o.model === 'radio' ? `Seven <b>female-to-female</b> jumper wires, as short as you can (10 cm or less), from ${o.wires[0][1][0]} to the adapter's pins. Read the labels on the adapter: MO = MOSI, MI = MISO. IRQ stays empty. No female wires? Solder thin wires straight onto the adapter's pins. Check VCC and GND twice.`
      : o.model === 'oled' ? 'Use a 4-wire female-to-female jumper cable and match the names, pin by pin: some screens have VCC and GND the other way round.'
      : o.model === 'finger' ? 'No sensor? Leave J7 empty. The names here are the <b>sensor\'s own</b>: its TX goes to GPIO 34, its RX to GPIO 2 (the board already crosses them). <b>Follow the label, not the wire colors:</b> they differ between makers. A bigger sensor may have 6 wires: leave the two touch wires (WAKEUP / TOUCH and its 3.3 V) unconnected and insulated. If its label says 5 V only, it won\'t answer on this 3.3 V pin: nothing breaks, ask before moving its supply.'
      : o.model === 'rc522' ? 'No reader? Leave J8 empty. J8 has the <b>same order as the reader\'s own 8 pins</b>, so an 8-wire female-to-female cable goes straight across; IRQ stays empty. <b>3.3 V only: 5 V kills this board.</b> Keep the cable short (10 cm or less): it shares the radio\'s data wires. If the transmitter ever won\'t start with the reader plugged in, unplug J8: its SDA wire must not be pulled up to 3.3 V on GPIO 12.'
      : o.model === 'aa' ? 'Red lead (+) goes to the power switch, black (−) straight to J5 GND. Leave the batteries OUT for now.'
      : o.model === 'servo' && o.noRed ? '<b>Pull the red (+5 V) wire out of the ESC\'s plug</b> (lift the little tab with a pin) and tape it back: ESCs feeding 5 V together would fight each other. The board gets its 5 V from the power module.'
      : o.model === 'servo' && o.label === 'ESC 30A' ? 'The ESC\'s plug brings the <b>5 V from its BEC</b>: it powers the ESP32, receiver and all servos. The 30 A ESC sold at Vector 4 gives only <b>2 A</b>: fine on the bench, little for 4 servos in flight. Safer: a separate 5 V / 3 A supply on J6 + and −, and then <b>take the ESC\'s red wire out of its plug</b> (never join two supplies). Brown/black wire = − every time.'
      : o.model === 'servo' ? 'Servo plug: brown/black = −, red = +, orange/yellow/white = signal. Both ailerons can share one header with a Y-lead instead.' + (o.label === 'Rudder (9g)' ? ' The nose wheel servo shares this header through a <b>Y-lead</b>.' : '')
      : o.model === 'gps' ? (board.key === 'fc' ? 'GPS on its mast, arrow to the front. Compass wires (SDA/SCL) go to J8 too: they use their own I²C bus (GPIO 18/19), so a broken mast cable can\'t stop the IMU.' : 'GPS on top of the fuselage with a clear view of the sky.')
      : o.model === 'plug' && o.id === 'rxc' ? 'A 4-wire cable between this board\'s J1 and the receiver board\'s J1, pin for pin: PPM, 5V, GND, TLM.'
      : o.model === 'plug' && o.id === 'bs' ? `One thin wire from battery + (${board.key === 'fc' ? 'the PDB\'s pad' : 'after the XT60'}) to J7. Add a small fuse or keep it short and well insulated: it\'s the full battery voltage.`
      : o.model === 'plug' && o.id === 'pm' ? 'The power module\'s 5 V lead (2 A or more). Check its polarity with the multimeter before plugging it in.'
      : o.model === 'plug4' ? 'A 4-wire cable with a female plug for J1; the other end goes to the flight controller (PPM → GPIO 34 side, TLM → GPIO 4). Unplug TLM while uploading to the Nano.'
      : /toggle|rocker/.test(o.model) ? (o.model === 'toggle3' ? 'Solder the wires to the switch pins, then slide heat-shrink over each joint. A 6-pin switch is two switches in one: use <b>one row of three</b> and leave the other row empty. The middle pin is COM. Check with the multimeter: in the middle position COM beeps to neither side.' : 'Solder one wire to each of the switch\'s 2 pins (either way round), then slide heat-shrink over each joint.') : '';
    steps.push({ phase: 'Harness', title: o.name, view: 'top', off: o.id, frame: 'off',
      text: `${extra}<ul class="sg-list">${lines}</ul>`, done: 'Tug each wire gently: none comes loose; heat-shrink over the joints.' });
  }

  // Modules in, first power
  if (board.finish) steps.push(...board.finish());
  else if (board.key === 'fc' || board.key === 'pfc') {
    steps.push({ phase: 'Finish', title: 'Plug in the ESP32 and the sensors', view: 'top', plug: true, frame: 'all', holes: [P('U1').pins[0].hole], focus: [P('U1').pins[0].hole],
      text: `ESP32 into its sockets with <b>EN at ${P('U1').pins[0].hole}</b>, USB over ${board.plug.usb}. IMU and barometer into their sockets. Plug the leads onto the headers: black/brown = − or GND every time.`,
      done: 'Everything seated, nothing bent.' });
    steps.push({ phase: 'Finish', title: 'First power: USB only, props OFF', view: 'top', plug: true, frame: 'all',
      text: `<b>Propellers off.</b> No flight battery. Plug in USB, upload <b>${board.firmware}</b>${board.led === 'ca' ? ' (with STATUS_LED_COMMON_ANODE set to 1)' : ''}, open the serial monitor at 115200 and type <b>s</b>: it lists the IMU, barometer, GPS${board.key === 'fc' ? ', compass' : ''} and battery it found. Then <b>o</b> (IMU mounting, 3 still poses) and hold BOOT 2–5 s on a level surface.`
        + (board.key === 'pfc' ? ' With the battery connected later, <b>t</b> wiggles each control surface so you can check its direction.' : ''),
      done: 'Serial lists every sensor; the status light goes green.' });
  } else if (board.key === 'tx') {
    steps.push({ phase: 'Finish', title: 'Plug in the ESP32 and the radio', view: 'top', plug: true, frame: 'all', holes: [P('U1').pins[0].hole], focus: [P('U1').pins[0].hole],
      text: `ESP32 into its sockets with <b>EN at ${P('U1').pins[0].hole}</b> and the USB port over ${board.plug.usb}. Radio module into the adapter's socket, antenna screwed on (never power the PA+LNA radio without its antenna), its cable on J6. Plug the OLED, sticks, switches and power leads onto J1–J5, and the fingerprint sensor (J7) and tag reader (J8) if you fit them: black wire = GND pin every time (on the sticks: the − pins).`,
      done: 'Everything seated, nothing bent.' });
    steps.push({ phase: 'Finish', title: 'First power: USB only', view: 'top', plug: true, frame: 'all',
      text: `Power switch <b>OFF</b>, no batteries. Plug in USB and upload <b>${board.firmware}</b> from the Mac${board.led === 'ca' ? ' (with STATUS_LED_COMMON_ANODE set to 1)' : ''}. Open the serial monitor at 115200: it reports the radio and the screen it found. The OLED shows the start screen, the status light lights up. Then calibrate the sticks: hold BOOT 2 s. With the extras fitted (<b>J7 unplugged while uploading</b>: the fingerprint sensor sits on GPIO 2) it also says <b>Fingerprint sensor found</b> and <b>Tag reader found</b>: type <b>f</b> to add your finger, <b>t</b> to tie a tag to the model on the screen.`,
      done: 'Serial says the radio was found; the OLED works; sticks move the numbers.' });
  } else {
    steps.push({ phase: 'Finish', title: 'Plug in the Nano and the radio', view: 'top', plug: true, frame: 'all', holes: [P('U1').pins.find(p => p.n === 'D13').hole], focus: [P('U1').pins.find(p => p.n === 'D13').hole],
      text: `Nano into its sockets with <b>D13 at ${P('U1').pins.find(p => p.n === 'D13').hole}</b> and the USB port over ${board.plug.usb}. Radio module into the adapter's socket, its cable on J2.`,
      done: 'Everything seated, nothing bent.' });
    steps.push({ phase: 'Finish', title: 'First power: USB only', view: 'top', plug: true, frame: 'all',
      text: `Flight-controller cable unplugged. Upload <b>${board.firmware}</b> from the Windows PC${board.led === 'ca' ? ' (with STATUS_LED_COMMON_ANODE set to 1)' : ''}. Serial at 115200 says which radio it found; the status light blinks while it waits for the transmitter. Switch the transmitter on: the light turns green.`,
      done: 'Green light with the transmitter on; red/yellow and the alarm when it\'s off.' });
  }
  return steps;
}

// ================================================================ BREADBOARD MODE
// The same transmitter / receiver, plugged into an 830-hole breadboard with jumper wires: no
// soldering. Use it to test every part before soldering. Holes are written the way breadboards
// print them: column letter + row (e.g. f22); rails as L−/L+/R+/R− and a row. A breadboard joins
// a–e of one row, f–j of one row, and each rail along its length. The checker proves no row or
// rail holds two different connections (a short) and every connection is complete.
const BB_ROWS = 63, BB_LET = 'abcdefghij';
const BB_RAILS = { 'L-': -3.6, 'L+': -2.6, 'R+': 13.6, 'R-': 14.6 };            // x in pitches (a = 0, j = 11)
const BB_RAIL_WORDS = { 'L-': 'left − rail (blue)', 'L+': 'left + rail (red)', 'R+': 'right + rail (red)', 'R-': 'right − rail (blue)' };
const bbRailRow = r => r >= 3 && r <= 61 && (r - 3) % 6 !== 5;                    // 10 groups of 5, like a real 830
const bbX = ci => (ci < 5 ? ci : ci + 2);
function bbParse(h) {
  let m = /^([a-j])(\d+)$/.exec(h); if (m) { const ci = BB_LET.indexOf(m[1]); return { t: 'T', ci, r: +m[2], strip: `${ci < 5 ? 'L' : 'R'}${m[2]}`, xu: bbX(ci) }; }
  m = /^([LR][+-])(\d+)$/.exec(h); if (m) return { t: 'R', rail: m[1], r: +m[2], strip: m[1], xu: BB_RAILS[m[1]] };
  return null;
}
const bbPosMM = h => { const p = bbParse(h); return { x: (p.xu - 5.5) * PITCH, z: (p.r - 32) * PITCH }; };
const bbHoles = strip => /^[LR]\d+$/.test(strip)
  ? [0, 1, 2, 3, 4].map(i => `${BB_LET[(strip[0] === 'L' ? 0 : 5) + i]}${strip.slice(1)}`)
  : Array.from({ length: BB_ROWS }, (_, i) => i + 1).filter(bbRailRow).map(r => `${strip}${r}`);
const bbAt = (h, dr = 0, dc = 0) => { const p = bbParse(h); return p.t === 'T' ? `${BB_LET[p.ci + dc]}${p.r + dr}` : `${p.rail}${p.r + dr}`; };
function bbWords(h) {
  const p = bbParse(h); if (!p) return h;
  return p.t === 'R' ? `${BB_RAIL_WORDS[p.rail]} at row ${p.r}` : h;
}

// part builders (pins in breadboard holes; a part's legs must sit in different rows / strips)
const bbRes = (ref, a, b) => two('res', ref, a, b, { h: 2.5 });
function bbNpn(ref, e) { return { ref, kind: 'npn', label: ref, h: 5, pins: ['E', 'B', 'C'].map((n, i) => ({ n, hole: bbAt(e, i), s: [[ref, n]] })) }; }
function bbRgb(label, first) { return { ref: 'LED1', kind: 'rgb', label, h: 8.6, pins: ['R', 'GND', 'G', 'B'].map((n, i) => ({ n, hole: bbAt(first, i), s: n === 'B' ? [] : [[label, n]] })) }; }
function bbRadio(adp, nrf, at) {   // lies beside the breadboard: female ends on its pins
  const map = radioMap(adp, nrf);
  return { id: 'radio', label: adp, model: 'radio', at, name: 'Radio adapter + nRF24 module', pins: Object.entries(RADIO_WIRES).map(([n, col]) => [n, map[n][0], col]) };
}
function bbEsp(label, gap) {   // DevKit V1 straddling the channel: left pins in b, right pins in i (9 holes apart), rows 3–17
  const id = (n, side) => n === 'GND' ? (side ? 'GND_2' : 'GND') : n;
  return { ref: 'U1', kind: 'esp32', label, h: 2.5, gap, pins: [...ESP_L.map((n, i) => ({ n, hole: `b${3 + i}`, s: [[label, id(n, 0)]] })), ...ESP_R.map((n, i) => ({ n, hole: `i${3 + i}`, s: [[label, id(n, 1)]] }))] };
}
function bbNano(label) {       // Nano across the channel in d and h, rows 3–17, USB toward row 20
  const id = (n, side) => (n === 'GND' || n === 'RST') && side ? `${n}_2` : n;
  return { ref: 'U1', kind: 'nano', label, h: 2.5, pins: [...NANO_R.map((n, i) => ({ n, hole: `d${17 - i}`, s: [[label, id(n, 1)]] })), ...NANO_L.map((n, i) => ({ n, hole: `h${17 - i}`, s: [[label, id(n, 0)]] }))] };
}
// Holes a part body sits over (can't take a wire)
function bbCovers(part) {
  const P = part.pins.map(p => bbPosMM(p.hole)), out = [];
  const mid = P.reduce((a, b) => ({ x: a.x + b.x / P.length, z: a.z + b.z / P.length }), { x: 0, z: 0 });
  const rect = (x0, x1, z0, z1) => out.push(h => { const q = bbPosMM(h); return q.x > x0 && q.x < x1 && q.z > z0 && q.z < z1; });
  const circ = r => out.push(h => { const q = bbPosMM(h); return Math.hypot(q.x - mid.x, q.z - mid.z) < r; });
  const xs = P.map(p => p.x), zs = P.map(p => p.z);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  if (part.kind === 'esp32') rect(x0 - 0.62 * PITCH, x1 + 0.62 * PITCH, z0 - 2.6 * PITCH, z1 + 2.6 * PITCH);
  if (part.kind === 'nano') rect(x0 - 0.6 * PITCH, x1 + 0.6 * PITCH, z0 - 0.8 * PITCH, z1 + 2.8 * PITCH);
  if (part.kind === 'e32') rect(x0 - 0.45 * PITCH, x1 + 99, z0 - 1.5 * PITCH, z1 + 1.5 * PITCH);   // lies over the right rails
  if (part.kind === 'elco') circ(part.uf > 200 ? 4.3 : 3.3);
  if (part.kind === 'buzzer') circ(6.1);
  return h => out.some(f => f(h));
}

function bbTxBoard(gap) {
  const ESP = 'ESP32 transmitter', NRF = 'nRF24L01 (PA+LNA)', ADP = 'nRF adapter 3.3V';
  const L = 'Left stick: yaw (X) / throttle (Y)', R = 'Right stick: roll (X) / pitch (Y)', OLED = 'OLED (optional)', FIN = 'Fingerprint (optional)';
  const onBoard = gap === 9;
  const parts = [
    ...(onBoard ? [bbEsp(ESP, gap)] : []),
    bbRes('R2', 'a7', 'L-7'),                       // GPIO 35 held at 0 V: no AA pack on the bench
    bbRgb('Status light', 'c22'), bbRes('R3', 'f22', 'e22'), bbRes('R4', 'f24', 'e24'),
    bbNpn('Q1', 'c44'), bbRes('R5', 'e45', 'f45'),
    buzzer('Buzzer', 'h53', 'h50'),
    elco('C1', 'h30', 'h31'),
    // 100k from each stick wiper to the − rail: a broken stick wire then reads 0 V (a stick fault)
    // and per pot 470 ohm at the GND end, 1k at the 3V3 end (the left + rail is 3V3 here)
    bbRes('R10', 'L-27', 'c27'), bbRes('R6', 'L-29', 'c29'), bbRes('R11', 'L+31', 'c31'),
    bbRes('R12', 'L-35', 'c35'), bbRes('R7', 'L-37', 'c37'), bbRes('R13', 'L+39', 'c39'),
    bbRes('R14', 'L-49', 'c49'), bbRes('R8', 'L-51', 'c51'), bbRes('R15', 'L+53', 'c53'),
    bbRes('R16', 'L-57', 'c57'), bbRes('R9', 'L-59', 'c59'), bbRes('R17', 'L+61', 'c61'),
  ];
  const stickPins = (lab) => [['X1_GND', [lab, 'X1_GND'], 'black'], ['X2_OUT', [lab, 'X2_OUT'], 'yellow'], ['X3_3V3', [lab, 'X3_3V3'], 'orange'],
    ['Y1_GND', [lab, 'Y1_GND'], 'black'], ['Y2_OUT', [lab, 'Y2_OUT'], 'yellow'], ['Y3_3V3', [lab, 'Y3_3V3'], 'orange']];
  const off = [
    ...(onBoard ? [] : [{ id: 'esp', label: ESP, model: 'esp', at: [-92, -48], name: 'ESP32 beside the breadboard', esp: true }]),
    bbRadio(ADP, NRF, [78, -16]),
    { id: 'ls', label: L, model: 'stick', at: [-70, 16], name: 'Left stick (yaw / throttle)', pins: stickPins(L) },
    { id: 'rs', label: R, model: 'stick', at: [-70, 56], name: 'Right stick (roll / pitch)', pins: stickPins(R) },
    { id: 'oled', label: OLED, model: 'oled', at: [78, 62], name: 'OLED screen 0.96″ (I²C)', pins: [['GND', [OLED, 'GND'], 'black'], ['VCC', [OLED, 'VCC'], 'orange'], ['SCL', [OLED, 'SCL'], 'white'], ['SDA', [OLED, 'SDA'], 'green']] },
    { id: 'fin', label: FIN, model: 'finger', at: [84, 24], name: 'Fingerprint sensor (optional)', pins: [['3V3', [FIN, '3V3'], 'orange'], ['GND', [FIN, 'GND'], 'black'], ['TX', [FIN, 'TX'], 'yellow'], ['RX', [FIN, 'RX'], 'white']] },
    { id: 'arm', label: 'SW1', loose: true, at: [-40, -50], name: 'ARM switch wire', side: -1, pins: [['1', ['SW1', '1'], 'white']], how: 'free end into the − rail = ARM <b>on</b>; out = off' },
    { id: 'mode', label: 'SW2 mode', loose: true, at: [-40, -45], name: 'MODE switch wires', side: -1, pins: [['A', ['SW2 mode', 'A'], 'purple'], ['B', ['SW2 mode', 'B'], 'blue']], how: 'MODE↑ wire into the − rail = up · both out = middle · MODE↓ wire in = down' },
    { id: 'aux', label: 'SW3 aux', loose: true, at: [40, -45], name: 'AUX switch wires', side: 1, pins: [['A', ['SW3 aux', 'A'], 'purple'], ['B', ['SW3 aux', 'B'], 'blue']], how: 'AUX↑ into the − rail = up · both out = middle (off) · AUX↓ in = down' },
  ];
  return {
    key: 'tx', bb: true, title: 'Transmitter', template: 'hxtx', firmware: 'rc-link-new, target tx', gap,
    parts, off, rails: { GND: ['L-', 'R-'], '3V3': ['R+', 'L+'] },
    moves: [{ pin: ['C1', '1'], to: [ADP, 'VIN'], why: C1_MOVE }],
    internal: [[ADP, 'VOUT'], [NRF, 'VCC'], [NRF, 'GND']],
    bench: [['SW1', '2'], ['SW2 mode', 'COM'], ['SW3 aux', 'COM']],
    omit: ['4×AA battery pack', 'SW4', 'R1', 'C2', 'Tag reader (optional)'],
    omitWhy: 'The 4×AA pack, power switch SW4 and the battery divider\'s R1/C2 stay off the breadboard: USB powers everything on the bench. R2 alone holds GPIO 35 at 0 V, so the transmitter reports "batt --" instead of reading noise. The tag reader waits for the soldered board too: it shares three wires with the radio, and an ESP32 pin has only one free hole here.',
  };
}
function bbRxBoard() {
  const NANO = 'Arduino Nano receiver', NRF = 'nRF24L01', ADP = 'nRF adapter 3.3V';
  return {
    key: 'rx', bb: true, title: 'Receiver', template: 'hxrx', firmware: 'rc-link-new, target rx_ppm',
    parts: [
      bbNano(NANO),
      elco('C1', 'c24', 'c25'),
      bbRgb('Status light', 'h36'), bbRes('R4', 'g36', 'g32'), bbRes('R3', 'g38', 'g42'),
      bbNpn('Q1', 'i46'), bbRes('R5', 'g47', 'g51'),
      buzzer('Alarm buzzer (optional)', 'c49', 'c46'),
      elco('C2', 'R+40', 'R-40', 470),
    ],
    off: [bbRadio(ADP, NRF, [-76, -30])], rails: { GND: ['L-', 'R-'], '5V': ['L+', 'R+'] },
    moves: [{ pin: ['C1', '1'], to: [ADP, 'VIN'], why: C1_MOVE }],
    internal: [[ADP, 'VOUT'], [NRF, 'VCC'], [NRF, 'GND']],
    omit: ['Flight controller (PPM=GPIO34, TLM=GPIO4)', 'D1'],
    omitWhy: 'The telemetry diode D1 and the cable to the flight controller stay off: on the bench the receiver only has to hear the transmitter. USB powers it.',
  };
}

// Check the breadboard against the schematic and work out every jumper
function bbAnalyse(board) {
  const N = netsFor(board), problems = [...N.problems];
  const netOfPin = s => { const k = N.key(...s); if (k == null) { problems.push(`Unknown schematic pin: ${s.join(' · ')}`); return null; } return N.netOf.has(k) ? N.netOf.get(k) : null; };
  const covered = new Set(), mark = s => { const k = N.key(...s); if (k) covered.add(k); };
  const holes = new Map(), occ = new Map();      // hole -> {part, pin} ; hole -> net id (or 'nc:…')
  const use = (h, net, why) => {
    const p = bbParse(h); if (!p || (p.t === 'T' && (p.r < 1 || p.r > BB_ROWS)) || (p.t === 'R' && !bbRailRow(p.r))) { problems.push(`${why}: no hole ${h} on the breadboard`); return; }
    if (occ.has(h)) problems.push(`Hole ${h} used twice (${why})`);
    occ.set(h, net);
  };
  for (const part of board.parts) for (const pin of part.pins) {
    const nets = [...new Set(pin.s.map(netOfPin))];
    if (nets.length > 1) problems.push(`${part.ref} ${pin.n} joins two different connections`);
    pin.net = pin.s.length && nets[0] != null ? nets[0] : `nc:${part.ref}.${pin.n}`;
    pin.s.forEach(mark);
    use(pin.hole, pin.net, `${part.ref} ${pin.n}`); holes.set(pin.hole, { part, pin });
  }
  const coverFns = board.parts.map(bbCovers);
  const isCovered = h => !occ.has(h) && coverFns.some(f => f(h));
  // endpoints: off-board pins (sticks, OLED, switch wires, an ESP32 beside the board)
  const ends = [];
  for (const o of board.off) {
    if (o.esp) {
      const esp = N.byLabel.get(o.label);
      const pins = [...new Set(N.sch.wires.flatMap(w => [w.a, w.b]).filter(e => e.part === esp.id).map(e => e.pin).concat((board.moves || []).filter(m => m.to[0] === o.label).map(m => m.to[1])))];
      o.pins = pins.map(pn => [pn, [o.label, pn], null]);
    }
    for (const [n, s, colour] of o.pins) { const net = netOfPin(s); mark(s); ends.push({ item: o, n, net, colour, pos: { x: o.at ? o.at[0] : 0, z: o.at ? o.at[1] : 0 } }); }
  }
  for (const s of [...(board.internal || []), ...(board.bench || [])]) mark(s);
  for (const label of board.omit || []) { const p = N.byLabel.get(label); if (!p) { problems.push(`Unknown part: ${label}`); continue; } for (const k of N.netOf.keys()) if (k.startsWith(p.id + '|')) covered.add(k); }
  for (const [k, i] of N.netOf) if (N.size.get(i) > 1 && !covered.has(k)) {
    const [pid, pin] = k.split('|'); problems.push(`Not built: ${N.sch.parts.find(x => x.id === pid)?.props.label || pid} pin ${pin}`);
  }
  // loose switch wires: their free end touches the − rail when "on"; place it beside that rail
  const looseEnd = (e, h) => { const q = bbPosMM(h); return { x: (e.item.side < 0 ? BB_RAILS['L-'] - 3.2 - 5.5 : BB_RAILS['R-'] + 3.2 - 5.5) * PITCH, z: q.z + 1.2 }; };
  // Nodes per net
  const nets = new Map(); const nodeOf = net => { if (!nets.has(net)) nets.set(net, { strips: new Set(), ends: [] }); return nets.get(net); };
  for (const [h, net] of occ) if (typeof net === 'number') nodeOf(net).strips.add(bbParse(h).strip);
  for (const e of ends) if (e.net != null) nodeOf(e.net).ends.push(e);
  for (const [net, nd] of nets) { const nm = N.netName.get(net); for (const r of board.rails?.[nm] || []) nd.strips.add(r); }
  // short check: one connection per row / rail
  const stripNets = new Map();
  for (const [h, net] of occ) { const s = bbParse(h).strip; if (!stripNets.has(s)) stripNets.set(s, new Set()); stripNets.get(s).add(net); }
  for (const [net, nd] of nets) for (const s of nd.strips) { if (!stripNets.has(s)) stripNets.set(s, new Set()); stripNets.get(s).add(net); }
  for (const [s, set] of stripNets) if (set.size > 1) problems.push(`Short: ${/^[LR]\d/.test(s) ? `row ${s.slice(1)} (${s[0] === 'L' ? 'a–e' : 'f–j'})` : BB_RAIL_WORDS[s]} would join ${set.size} different connections`);
  const free = s => bbHoles(s).filter(h => !occ.has(h) && !isCovered(h));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const pair = (sa, sb, farEnd) => { let best = null; for (const ha of free(sa)) for (const hb of free(sb)) { const d = dist(bbPosMM(ha), bbPosMM(hb)), c = d - (farEnd ? bbParse(ha).r * 2 : 0); if (!best || c < best.c) best = { ha, hb, d, c }; } return best; };
  const nearestFree = (s, p) => { let best = null; for (const h of free(s)) { const d = dist(bbPosMM(h), p); if (!best || d < best.d) best = { h, d }; } return best; };
  const links = [], offWires = [];
  const netWords = net => N.netName.get(net) || null;
  // Rails first, then supplies, then signals, so jumpers come out in a sensible order
  const order = [...nets.keys()].sort((a, b) => (netWords(a) === 'GND' ? 0 : netWords(a) ? 1 : 2) - (netWords(b) === 'GND' ? 0 : netWords(b) ? 1 : 2) || a - b);
  for (const net of order) {
    const nd = nets.get(net), S = [...nd.strips];
    const rails = S.filter(s => BB_RAILS[s] != null);
    const tree = S.length ? [rails[0] || S[0]] : [];
    // Join the rails of a connection to each other first, at the far end (like a real build)
    for (const r of rails.slice(1)) {
      const p = pair(tree[0], r, true); if (!p) { problems.push(`No free rail hole to join ${BB_RAIL_WORDS[r]}`); continue; }
      occ.set(p.ha, net); occ.set(p.hb, net); links.push({ net, a: { hole: p.ha }, b: { hole: p.hb }, d: p.d / PITCH, rails: true }); tree.push(r);
    }
    let rest = S.filter(s => !tree.includes(s));
    while (rest.length) {
      let best = null;
      for (const a of tree) for (const b of rest) {
        const p = pair(a, b); if (!p) continue;
        const ra = BB_RAILS[a] != null, rb = BB_RAILS[b] != null;
        // Prefer the rails: a row joins its rail, not another part's row; rails join each other at the far end
        const cost = p.d + (rails.length && !ra && !rb ? 30 : 0);
        if (!best || cost < best.cost) best = { ...p, b, cost };
      }
      if (!best) { problems.push(`No free hole to join ${netWords(net) || 'a connection'} in ${rest.join(', ')}`); break; }
      occ.set(best.ha, net); occ.set(best.hb, net);
      links.push({ net, a: { hole: best.ha }, b: { hole: best.hb }, d: best.d / PITCH });
      tree.push(best.b); rest = rest.filter(s => s !== best.b);
    }
    // endpoints: each gets one wire to the nearest row/rail of its connection (or straight to another off-board pin)
    const eps = nd.ends.slice().sort((x, y) => (x.item.esp ? 0 : 1) - (y.item.esp ? 0 : 1));
    if (!tree.length) {
      if (eps.length === 2) {
        const [x, y] = eps[0].item.esp ? eps : [eps[1], eps[0]];
        const free = y.item.loose ? { x: (y.item.side < 0 ? BB_RAILS['L-'] - 3.2 - 5.5 : BB_RAILS['R-'] + 3.2 - 5.5) * PITCH, z: -60 + offWires.filter(w => w.loose).length * 4 } : null;
        offWires.push({ net, from: y, toEnd: x, loose: !!y.item.loose, free });
      }
      else if (eps.length > 2) problems.push(`${eps.map(e => `${e.item.name} ${e.n}`).join(', ')}: ${eps.length} off-board pins and no row to meet in`);
      continue;
    }
    for (const e of eps) {
      let best = null;
      for (const s of tree) { const f = nearestFree(s, e.pos); if (f) { f.d += rails.length && BB_RAILS[s] == null ? 30 : 0; if (!best || f.d < best.d) best = f; } }
      if (!best) { problems.push(`No free hole for ${e.item.name} ${e.n}`); continue; }
      occ.set(best.h, net);
      offWires.push({ net, from: e, hole: best.h, loose: !!e.item.loose, free: e.item.loose ? looseEnd(e, best.h) : null });
    }
  }
  // Final proof: rows + jumpers + wires make each connection one piece, and no piece holds two
  const uf = new Map(), find = x => { while (uf.has(x) && uf.get(x) !== x) x = uf.get(x); return x; }, join = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) uf.set(ra, rb); };
  for (const [h] of occ) join(`h:${h}`, `s:${bbParse(h).strip}`);
  for (const ln of links) join(`h:${ln.a.hole}`, `h:${ln.b.hole}`);
  for (const w of offWires) { if (w.hole) join(`e:${w.from.item.id}.${w.from.n}`, `h:${w.hole}`); else join(`e:${w.from.item.id}.${w.from.n}`, `e:${w.toEnd.item.id}.${w.toEnd.n}`); }
  const members = new Map();
  const add = (r, net) => { if (!members.has(r)) members.set(r, new Set()); members.get(r).add(net); };
  for (const [h, net] of occ) add(find(`h:${h}`), net);
  for (const e of ends) if (e.net != null) add(find(`e:${e.item.id}.${e.n}`), e.net);
  for (const set of members.values()) if (set.size > 1) problems.push(`Short: ${[...set].map(n => typeof n === 'number' ? (netWords(n) || `connection ${n}`) : n.slice(3)).join(' + ')} meet`);
  for (const [net, nd] of nets) {
    const roots = new Set();
    for (const [h, n] of occ) if (n === net) roots.add(find(`h:${h}`));
    nd.ends.forEach(e => roots.add(find(`e:${e.item.id}.${e.n}`)));
    if (roots.size > 1) problems.push(`Not complete: ${netWords(net) || `connection ${net}`} is in ${roots.size} pieces`);
  }
  return { N, problems, links, offWires, holes, occ, isCovered, connections: links.length + offWires.length };
}

function bbColour(A, net, fallback) {
  const name = A.N.netName.get(net), type = A.N.netType.get(net);
  if (name === 'GND' || type === 'ground') return 'black';
  if (name === '3V3') return 'orange';
  if (type === 'power' || name === '5V') return 'red';
  if (fallback) return fallback;
  return ['yellow', 'green', 'blue', 'white', 'purple', 'brown', 'gray'][net % 7];
}
// What's in a hole's row (for the step text)
function bbRowWords(A, board, h) {
  const p = bbParse(h); if (p.t === 'R') return `<b>${BB_RAIL_WORDS[p.rail]}</b>, row ${p.r}`;
  const rank = e => (['esp32', 'nano'].includes(e.part.kind) ? 0 : 1);
  const inRow = bbHoles(p.strip).map(x => A.holes.get(x)).filter(Boolean).sort((x, y) => rank(x) - rank(y))[0];
  return `<b>${h}</b>${inRow ? ` (${pinWords(inRow.part, inRow.pin)} row)` : ''}`;
}

function makeBbSteps(board, A) {
  const steps = [], tx = board.key === 'tx', esp = board.key !== 'rx', P = ref => board.parts.find(p => p.ref === ref);
  const espOn = esp && board.gap === 9;
  steps.push({ phase: 'Prepare', title: `${board.title} on a breadboard: what you need`, view: 'top', frame: 'all',
    text: `<b>No soldering.</b> An <b>830-hole breadboard</b>, a box of <b>jumper wires</b> (male-male and female-male), a USB cable${esp ? ' (micro-USB for the ESP32 DevKit)' : ' (mini-USB for the Nano)'} and the parts below. Use this to prove every part works before you solder the perfboard version.<br><br>${esc(board.omitWhy)}`,
    done: 'Parts, breadboard and wires on the desk. USB unplugged.' });
  steps.push({ phase: 'Prepare', title: 'How a breadboard connects', view: 'top', frame: 'all',
    text: 'Inside, each row is two metal strips: holes <b>a–e</b> are joined, and <b>f–j</b> are joined; the channel in the middle separates them. The long rails at both edges are joined along their length: <b>red line = +</b>, <b>blue line = −</b>. If your rails\' lines have a break halfway, the rails are split there: bridge each one with a short wire.<br><br>Holes here are written like the breadboard prints them: <b>f22</b> = column f, row 22.',
    done: 'You can find f22 and the left − rail on your breadboard.' });
  if (esp) steps.push({ phase: 'Prepare', title: 'Measure your ESP32', view: 'top', frame: 'all', espCheck: true,
    text: `Count the holes between the ESP32's two pin rows. <b>9 holes</b> (most 30-pin DevKit V1): it straddles the channel and leaves one free hole (a and j) beside every pin. <b>10 holes</b>: it can't leave free holes on both sides, so it lies beside the breadboard and every pin gets a female-to-male wire. Pick yours: the layout changes to match.`,
    done: espOn ? 'The highlighted rows match your ESP32 pins.' : 'ESP32 next to the breadboard, USB toward you.' });
  steps.push({ phase: 'Prepare', title: 'Check the modules\' labels', view: 'top', frame: 'all',
    e32Check: !!board.lora, text: board.labels ? board.labels : tx ? 'Compare: <b>radio adapter</b> 2 pins VCC, GND and 6 pins CE, CSN, SCK, MO (MOSI), MI (MISO), IRQ · <b>OLED</b> GND, VCC, SCL, SDA (many are GND, VCC, <b>SDA, SCL</b>). If yours differ, follow your board\'s labels for those wires.'
      : 'Compare: <b>radio adapter</b> 2 pins VCC, GND and 6 pins CE, CSN, SCK, MO (MOSI), MI (MISO), IRQ · <b>Nano</b> D12 … D2, GND, RST, RX0, TX1 down one side. If yours differ, follow your board\'s labels.',
    done: 'Labels match, or you noted the differences.' });
  // Modules and parts
  const order = ['esp32', 'nano', 'e32', 'res', 'rgb', 'npn', 'buzzer', 'elco'];
  for (const part of board.parts.slice().sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))) {
    const hs = part.pins.map(p => p.hole); let title, text, done = 'Legs pushed in all the way, in the highlighted holes.';
    const rowOf = h => bbWords(h);
    switch (part.kind) {
      case 'esp32': title = 'ESP32 across the channel'; text = `Press the ESP32 in with <b>EN in ${hs[0]}</b> and <b>23 in ${hs[15]}</b>, antenna toward row 1, USB toward you. Rock it gently down: both rows of pins all the way in. Hole <b>a</b> and <b>j</b> of rows 3–17 stay free for wires.`; done = 'Seated flat; a3 and j3 still free.'; break;
      case 'nano': title = 'Arduino Nano across the channel'; text = `Press the Nano in with <b>TX1 in d3</b> and <b>VIN in h3</b>: pins in columns <b>d</b> and <b>h</b>, rows 3–17, USB toward row 20. Holes a–c and i–j of those rows stay free for wires.`; done = 'Seated flat; a–c and i–j free.'; break;
      case 'res': { const v = A.N.byLabel.get(part.ref)?.props.value || ''; title = `${part.ref}: ${v}Ω resistor`;
        text = `Color bands <b>${bandWords(v)}</b>. One leg in ${rowOf(hs[0])}, the other in ${rowOf(hs[1])} (either way round).${part.ref === 'R2' && tx ? ' It holds GPIO 35 at 0 V while there\'s no battery pack.' : ''}${tx ? potResistorWords(part.ref) : ''}`; break; }
      case 'rgb': title = 'Status light: RGB LED'; text = `Legs down one column: <b>red</b> in ${hs[0]}, the <b>longest leg</b> in ${hs[1]} (${board.led === 'ca' ? `common anode: ${ledPlus(board)}` : 'common cathode: GND'}), <b>green</b> in ${hs[2]}, blue in ${hs[3]} (not used). On some LEDs green and blue are swapped.<br><br>${LED_TEST}${ledFirmware(board)}`; break;
      case 'npn': title = 'Q1: NPN transistor'; text = `S8050 or 2N2222. Legs <b>E, B, C</b> in <b>${hs.join(', ')}</b> (one leg per row). Read the legs off the flat side: E-B-C from left to right with the writing facing you, then turn it so E goes into ${hs[0]}.`; break;
      case 'buzzer': title = `${part.label.replace(' (optional)', '')} (active)`; text = `Long leg <b>+</b> in <b>${part.pins[0].hole}</b>, short leg in <b>${part.pins[1].hole}</b>. Bend the legs a little if they don't reach: they're 3 rows apart.`; break;
      case 'elco': title = `${part.ref}: ${part.uf} µF capacitor`; text = part.ref === 'C1'
        ? `<b>Way round matters.</b> Long leg (+) in <b>${part.pins[0].hole}</b> (the row that will feed the adapter's VCC), striped side (−) in <b>${part.pins[1].hole}</b> (GND). It steadies the radio's supply when it transmits.`
        : `<b>Way round matters.</b> Long leg (+) in the ${bbWords(part.pins[0].hole)}, striped side (−) in the ${bbWords(part.pins[1].hole)}. It keeps the Nano's 5 V steady when the radio or servos pull current.`; break;
    }
    if (part.words) ({ title, text, done } = part.words);
    steps.push({ phase: 'Place', title, text, done, ledCheck: part.kind === 'rgb', view: 'top', place: part.ref, holes: part.kind === 'esp32' || part.kind === 'nano' ? [hs[0], hs[14], hs[15], hs[29]] : hs, focus: hs });
  }
  // Jumpers on the board
  A.links.forEach((ln, i) => {
    ln.colour = bbColour(A, ln.net);
    const name = A.N.netName.get(ln.net);
    steps.push({ phase: 'Jumpers', title: `Jumper ${i + 1} of ${A.links.length}${name ? `: ${name}` : ''}`, view: 'top', link: ln, holes: [ln.a.hole, ln.b.hole], focus: [ln.a.hole, ln.b.hole],
      text: `<span class="sg-sw" style="--c:#${WIRE_COLOURS[ln.colour].toString(16).padStart(6, '0')}"></span><b>${ln.colour}</b> male-male wire from ${bbRowWords(A, board, ln.a.hole)} to ${bbRowWords(A, board, ln.b.hole)}.`,
      done: 'Both ends pushed fully in.' });
  });
  // Off-board parts and switch wires
  for (const o of board.off) {
    const ws = A.offWires.filter(w => w.from.item === o);
    if (!ws.length) continue;
    const lines = ws.map(w => {
      const colour = w.from.colour || bbColour(A, w.net); w.colour = colour;
      const sw = `<span class="sg-sw" style="--c:#${WIRE_COLOURS[colour].toString(16).padStart(6, '0')}"></span>`;
      const fromWords = w.from.item.esp ? `ESP32 <b>${esc(w.from.n.replace(/_2$/, ''))}</b>` : `<b>${esc(w.from.n.replace('_', ' '))}</b>`;
      if (w.toEnd) return `<li>${sw}${w.from.item.loose ? `free wire on ESP32 <b>${esc(w.toEnd.n)}</b>` : `${fromWords} → ESP32 <b>${esc(w.toEnd.n)}</b> (female-female)`}</li>`;
      if (w.loose) return `<li>${sw}${o.label === 'SW1' ? 'ARM' : o.label.startsWith('SW2') ? `MODE${w.from.n === 'A' ? '↑' : '↓'}` : `AUX${w.from.n === 'A' ? '↑' : '↓'}`}: one end in ${bbRowWords(A, board, w.hole)}, the other end free</li>`;
      return `<li>${sw}${fromWords} → ${bbRowWords(A, board, w.hole)}</li>`;
    }).join('');
    const extra = o.esp ? 'The ESP32 lies next to the breadboard, USB toward you. Each wire: female end on the ESP32 pin, male end in the breadboard.'
      : o.model === 'stick' ? 'Female-to-male wires on the stick\'s 6 pins (or solder short wires to them later). The pot ends go to their resistors\' rows, not straight to the rails. Which end of a pot is GND doesn\'t matter: the BOOT calibration finds each direction.'
      : o.model === 'radio' ? 'Plug the radio into the adapter\'s socket and screw on the antenna first (never power the PA+LNA radio without it). Then female-to-male wires from the adapter\'s pins: MO = MOSI, MI = MISO, IRQ stays empty. Keep them short. Only male-male wires? Put a female header on the adapter\'s pins and plug them into that.'
      : o.model === 'oled' ? 'Female-to-male wires from the OLED\'s 4 pins. Match the names: some screens have VCC and GND the other way round.'
      : o.model === 'finger' ? 'Optional: skip it if you don\'t want the pilot lock yet. Its TX goes to GPIO 34, its RX to GPIO 2. Follow the names on the sensor, not the wire colors. It pulls on GPIO 2: <b>unplug it to upload</b>.'
      : o.loose ? `These wires stand in for the switch: ${o.how}. Start with every free end <b>out</b> (switches off).` : '';
    steps.push({ phase: 'Off-board', title: o.name, view: 'top', off: o.id, frame: 'off', text: `${extra}<ul class="sg-list">${lines}</ul>`, done: o.loose ? 'Free ends out (off).' : 'Every wire firmly on its pin.' });
  }
  // Check, then test each part
  const sup = board.checkRails || (tx ? 'right + rail' : 'left + rail');
  steps.push({ phase: 'Check', title: 'Look before power', view: 'top', frame: 'all',
    text: `USB still unplugged. Check the colored wires against the finished picture (<b>Finished</b> button). With a multimeter on beep: probe the <b>${sup}</b> and the <b>− rail</b>: it must <b>not</b> beep. A wire one row off is the usual mistake.`, done: 'No beep between + and −; every wire in its row.' });
  if (board.tests) for (const [title, on, text, done, extra] of board.tests) {
    const part = P(on), hs = part?.pins.map(p => p.hole);
    steps.push({ phase: 'Test', title, view: 'top', frame: on && !part ? 'off' : 'all', ...(on && !part ? { off: on } : {}), ...(hs ? { holes: hs, focus: hs } : {}), text, done, ...extra });
  } else if (tx) {
    steps.push({ phase: 'Test', title: 'Upload and start', view: 'top', frame: 'all',
      text: 'Plug USB into the ESP32. Upload <b>rc-link-new</b>, environment <b>tx</b> (PlatformIO on the Mac)' + (board.led === 'ca' ? ', with <b>STATUS_LED_COMMON_ANODE</b> set to <b>1</b> in include/status_led.h' : '') + ', then open the serial monitor at <b>115200</b>. You should hear the power-on chirp (3 quick rising beeps).', done: 'Serial shows <b>Hangar-X transmitter ready</b>.' });
    steps.push({ phase: 'Test', title: 'Test: radio', view: 'top', off: 'radio', frame: 'off',
      text: 'Serial says <b>Radio: nRF24, 16-channel hopping, 100 packets/s</b>.<br><br>If it says <b>No radio found … Retrying</b>: unplug USB, check the 6 radio wires (CE, CSN, SCK, MOSI, MISO and the VCC row), C1\'s way round, and that the module sits straight on the adapter. Still nothing with the wiring right: the module (or adapter) is faulty. That\'s what this test is for.', done: 'Radio found.' });
    steps.push({ phase: 'Test', title: 'Test: screen', view: 'top', off: 'oled', frame: 'off',
      text: 'Serial says <b>Status screen found.</b> and the OLED shows the main page. If not: SDA and SCL swapped (SDA = GPIO 14, SCL = GPIO 15), or VCC not on the 3V3 rail.', done: 'Screen shows the transmitter page.' });
    steps.push({ phase: 'Test', title: 'Test: fingerprint sensor (optional)', view: 'top', off: 'fin', frame: 'off',
      text: 'Serial says <b>Fingerprint sensor found, 0 fingers saved</b>. Type <b>f</b>, touch, lift, touch again: your finger is saved and the transmitter now starts locked. <b>f0</b> takes the lock off again.<br><br><b>No fingerprint sensor answering</b>: swap its TX and RX wires, then check its label for the supply voltage.', done: 'Your finger opens it, another one doesn\'t.' });
    steps.push({ phase: 'Test', title: 'Test: light and buzzer', view: 'top', frame: 'all', holes: [...P('LED1').pins.map(p => p.hole), P('BZ1').pins[0].hole], focus: [...P('LED1').pins.map(p => p.hole), P('BZ1').pins[0].hole],
      text: 'With no receiver yet, the transmitter is in <b>link lost</b>: the light flashes <b>red fast</b> and the buzzer beeps fast. That is the right answer here.<br><br>No light, or it is off when it should be on: wrong LED type picked (go back to the LED step) or the LED is turned. No sound: check Q1\'s E-B-C order and the buzzer\'s + leg in the 3V3 row.', done: 'Red flashing and fast beeps.' });
    steps.push({ phase: 'Test', title: 'Test: sticks (calibration)', view: 'top', off: 'ls', frame: 'off',
      text: 'Hold <b>BOOT</b> on the ESP32 for 2 s and follow the 3 steps in the serial monitor (rest, all corners, one pose). It ends with <b>Calibration saved</b>. Then the status line shows <b>thr / roll / pitch / yaw</b> moving between about 1000 and 2000 as you move the sticks.<br><br><b>Calibration REJECTED</b> names the stick: check its 3 wires (output in the GPIO row, each end in its resistor\'s row). "Reaches 0 V" = its 470 Ω resistor is missing or bypassed.', done: 'All four numbers follow the sticks.' });
    steps.push({ phase: 'Test', title: 'Test: switches in the Sim', view: 'top', off: 'arm', frame: 'off',
      text: 'Close the serial monitor. In the app open <b>Sim</b> → <b>Radio</b> → <b>TX / RX Bench Test</b> → <b>Connect TX (ESP32)</b>. Your sticks now fly the simulated aircraft. Push the switch wires\' free ends into the − rail: ARM, MODE and AUX change on screen.', done: 'Sticks and all three switches work in the Sim.' });
  } else {
    steps.push({ phase: 'Test', title: 'Upload and start', view: 'top', frame: 'all',
      text: 'Plug USB into the Nano. Upload <b>rc-link-new</b>, environment <b>rx_ppm</b>, from the Windows PC' + (board.led === 'ca' ? ', with <b>STATUS_LED_COMMON_ANODE</b> set to <b>1</b> in include/status_led.h' : '') + '. You should hear the power-on chirp (3 quick rising beeps).', done: 'Chirp, then the light comes on.' });
    steps.push({ phase: 'Test', title: 'Test: radio', view: 'top', off: 'radio', frame: 'off',
      text: 'Transmitter OFF. The light <b>blinks yellow slowly</b>: radio found, waiting for the transmitter.<br><br><b>Solid red</b> = no radio found: unplug, check the 6 radio wires and C1\'s way round. With the wiring right and still red, the module or adapter is faulty.', done: 'Slow yellow blink.' });
    steps.push({ phase: 'Test', title: 'Test: link with the transmitter', view: 'top', frame: 'all',
      text: 'Switch the transmitter on (on its own breadboard or USB). Within a second the receiver\'s light turns <b>green</b>, and the transmitter\'s screen shows <b>RX</b> near 100%. Then switch the transmitter off: red fast flashing and, after a while, the lost-model alarm.', done: 'Green with the transmitter on, red with it off.' });
    steps.push({ phase: 'Test', title: 'Test: both radios in the Sim', view: 'top', frame: 'all',
      text: 'In the app open <b>Sim</b> → <b>Radio</b> → <b>TX / RX Bench Test</b> → <b>Connect RX (Nano)</b>. The transmitter\'s sticks now reach the Sim <b>over the radio</b>: the link % shows how well the pair talks. Walk away with the transmitter to see it drop.', done: 'The Sim flies from the transmitter, through the receiver.' });
  }
  return steps;
}

// ---------------------------------------------------------------- 3D: materials & helpers
const std = (color, rough = 0.6, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
const MAT = {
  black: std(0x141518, 0.55), plastic: std(0x1b1c20, 0.7), gold: std(0xd6b04c, 0.32, 1), tin: std(0xc9ced6, 0.22, 1),
  lead: std(0xb9bec6, 0.35, 0.9), resBody: std(0xdcc79e, 0.55), elco: std(0x1c3f8c, 0.45), elcoTop: std(0xaab0b8, 0.3, 0.9),
  ceramic: std(0xc98a2e, 0.5), led: std(0xf4f4f4, 0.08, 0, { transparent: true, opacity: 0.55 }), shield: std(0xb8bdc4, 0.28, 0.95),
  pcbBlack: std(0x16181c, 0.5), pcbBlue: std(0x1c4fae, 0.5), pcbGreen: std(0x1f6a3a, 0.55), ant: std(0x111111, 0.6), chip: std(0x0e0f12, 0.4),
  hl: std(0xf1ab15, 0.4, 0, { emissive: 0xf1ab15, emissiveIntensity: 0.9 }),
};
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (r, h, m, seg = 20) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m);
function canvasTex(w, h, draw, scale = 8) {
  const c = document.createElement('canvas'); c.width = Math.round(w * scale); c.height = Math.round(h * scale);
  const g = c.getContext('2d'); g.scale(scale, scale); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// A box with a printed top face
function printedBox(w, h, d, side, drawTop) {
  const top = new THREE.MeshStandardMaterial({ map: canvasTex(w, d, drawTop), roughness: side.roughness, metalness: side.metalness });
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [side, side, top, side, side, side]);
}
function tube(points, radius, mat, seg = 64) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  return new THREE.Mesh(new THREE.TubeGeometry(curve, seg, radius, 8, false), mat);
}
// Path with rounded corners through points (for bottom-side wires)
function roundedPath(pts, r = 1.2) {
  const path = new THREE.CurvePath();
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const start = i === 0 ? a : a.clone().add(b.clone().sub(a).setLength(Math.min(r, a.distanceTo(b) / 2)));
    const end = i === pts.length - 2 ? b : b.clone().add(a.clone().sub(b).setLength(Math.min(r, a.distanceTo(b) / 2)));
    if (start.distanceTo(end) > 1e-3) path.add(new THREE.LineCurve3(start, end));
    if (i < pts.length - 2) {
      const c = pts[i + 2], next = b.clone().add(c.clone().sub(b).setLength(Math.min(r, b.distanceTo(c) / 2)));
      if (end.distanceTo(next) > 1e-3) path.add(new THREE.QuadraticBezierCurve3(end, b.clone(), next));
    }
  }
  return path;
}
function textSprite(text, { color = '#111', bg = '#f1ab15', size = 3.2 } = {}) {
  const pad = 10, fs = 40, c = document.createElement('canvas'), g = c.getContext('2d');
  g.font = `700 ${fs}px Rajdhani, system-ui, sans-serif`;
  const w = Math.ceil(g.measureText(text).width) + pad * 2; c.width = w; c.height = fs + pad * 1.6;
  g.font = `700 ${fs}px Rajdhani, system-ui, sans-serif`;
  g.fillStyle = bg; const r = 12; g.beginPath(); g.roundRect(0, 0, c.width, c.height, r); g.fill();
  g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, pad, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(size * c.width / c.height, size, 1); s.renderOrder = 10; return s;
}

// ---------------------------------------------------------------- 3D: the board
function boardGeom(board) {
  const W = (board.cols - 1) * PITCH + 2 * MARGIN, D = (board.rows - 1) * PITCH + 2 * MARGIN;
  const pos = h => { const { c, r } = typeof h === 'string' ? parseHole(h) : h; return new THREE.Vector3((c - (board.cols - 1) / 2) * PITCH, 0, (r - 1 - (board.rows - 1) / 2) * PITCH); };
  return { W, D, pos };
}
function buildBoardMesh(board, G) {
  const S = 12, { W, D } = G;
  const draw = bottom => (g) => {
    g.fillStyle = '#1f6a3a'; g.fillRect(0, 0, W, D);
    g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 0.3; g.strokeRect(0.6, 0.6, W - 1.2, D - 1.2);
    for (let c = 0; c < board.cols; c++) for (let r = 1; r <= board.rows; r++) {
      const x = MARGIN + c * PITCH, z = bottom ? D - (MARGIN + (r - 1) * PITCH) : MARGIN + (r - 1) * PITCH;
      g.fillStyle = '#c9ced6'; g.beginPath(); g.arc(x, z, 0.95, 0, 7); g.fill();
      g.fillStyle = '#0b0c0e'; g.beginPath(); g.arc(x, z, 0.5, 0, 7); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,.85)'; g.font = '700 1.7px Rajdhani, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const label = (t, x, z) => { g.save(); g.translate(x, z); if (bottom) g.rotate(Math.PI); g.fillText(t, 0, 0); g.restore(); };
    for (let c = 0; c < board.cols; c++) {
      const x = MARGIN + c * PITCH;
      label(LET[c], x, bottom ? D - 1.6 : 1.6); label(LET[c], x, bottom ? 1.6 : D - 1.6);
    }
    for (let r = 1; r <= board.rows; r += (r < 2 ? 1 : 1)) {
      const z = bottom ? D - (MARGIN + (r - 1) * PITCH) : MARGIN + (r - 1) * PITCH;
      if (r === 1 || r % 2 === 0 || r === board.rows) { label(String(r), 1.6, z); label(String(r), W - 1.6, z); }
    }
  };
  const g = new THREE.Group();
  const edge = std(0x2a5a36, 0.6);
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, BT * 0.98, D), edge); g.add(body);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: canvasTex(W, D, draw(false), S), roughness: 0.55, metalness: 0.15 }));
  top.rotation.x = -Math.PI / 2; top.position.y = TOP; g.add(top);
  const bot = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: canvasTex(W, D, draw(true), S), roughness: 0.55, metalness: 0.15 }));
  bot.rotation.x = Math.PI / 2; bot.position.y = BOT; g.add(bot);
  top.userData.surface = 'top'; bot.userData.surface = 'bottom';
  return g;
}

// ---------------------------------------------------------------- 3D: parts on the board
function legs(points, m = MAT.lead) { return tube(points, 0.3, m, 24); }
function solderJoint() { const j = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.1, 16), MAT.tin); j.rotation.x = Math.PI; j.position.y = BOT - 0.5; return j; }
function partModel(part, G, opts = {}) {
  const g = new THREE.Group(); g.userData.ref = part.ref;
  const P = part.pins.map(p => G.pos(p.hole));
  const mid = P.reduce((a, b) => a.clone().add(b), new THREE.Vector3()).multiplyScalar(1 / P.length);
  const leg = (p, top) => legs([new THREE.Vector3(p.x, top, p.z), new THREE.Vector3(p.x, TOP, p.z), new THREE.Vector3(p.x, BOT - 1.6, p.z)]);
  switch (part.kind) {
    case 'res': {
      const a = P[0], b = P[1], len = a.distanceTo(b), dir = b.clone().sub(a).normalize(), y = TOP + 1.35;
      const body = cyl(1.15, Math.min(6.4, len - 2.4), MAT.resBody, 18); body.rotation.z = Math.PI / 2;
      const holder = new THREE.Group(); holder.position.set(mid.x, y, mid.z); holder.rotation.y = -Math.atan2(dir.z, dir.x); holder.add(body);
      const bandsC = bandsOf(part.value || ''), xs = [-2.2, -1.3, -0.4, 2.2];
      [...(bandsC || [1, 0, 2]), 'gold'].forEach((bi, i) => {
        const m = std(bi === 'gold' ? 0xc9a24a : new THREE.Color(COLOURS[bi][1]).getHex(), 0.45, bi === 'gold' ? 0.8 : 0);
        const band = cyl(1.2, 0.45, m, 18); band.rotation.z = Math.PI / 2; band.position.x = xs[i]; holder.add(band);
      });
      g.add(holder);
      const half = Math.min(6.4, len - 2.4) / 2;
      for (const [p, s] of [[a, -1], [b, 1]]) {
        const end = mid.clone().add(dir.clone().multiplyScalar(s * half));
        g.add(legs([new THREE.Vector3(end.x, y, end.z), new THREE.Vector3(p.x - dir.x * s * 0.6, y, p.z - dir.z * s * 0.6), new THREE.Vector3(p.x, y - 0.8, p.z), new THREE.Vector3(p.x, BOT - 1.6, p.z)]));
      }
      break;
    }
    case 'ceramic': {
      const disc = cyl(2.4, 1.3, MAT.ceramic, 24); disc.rotation.x = Math.PI / 2; disc.position.set(mid.x, TOP + 4.2, mid.z);
      const dir = P[1].clone().sub(P[0]); disc.rotation.z = 0; disc.rotation.y = Math.atan2(dir.x, dir.z) + Math.PI / 2; g.add(disc);
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.4), new THREE.MeshBasicMaterial({ map: canvasTex(2.6, 1.4, (c) => { c.fillStyle = '#6b3d0b'; c.font = '700 1.1px sans-serif'; c.textAlign = 'center'; c.fillText('104', 1.3, 1.05); }, 40), transparent: true }));
      lab.position.set(0, 0.66, 0); lab.rotation.x = -Math.PI / 2; disc.add(lab);
      P.forEach(p => g.add(leg(p, TOP + 2.4)));
      break;
    }
    case 'npn': {
      // TO-92: flat face toward +z (row numbers increasing)
      const hold = new THREE.Group(), dirN = P[2].clone().sub(P[0]);
      hold.position.set(mid.x, 0, mid.z); hold.rotation.y = Math.atan2(-dirN.z, dirN.x); g.add(hold);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 4.6, 24, 1, false, Math.PI / 2, Math.PI), MAT.chip);
      body.position.set(0, TOP + 4.6, 0); hold.add(body);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), new THREE.MeshStandardMaterial({ map: canvasTex(4.6, 4.6, (c) => {
        c.fillStyle = '#0e0f12'; c.fillRect(0, 0, 4.6, 4.6); c.fillStyle = '#cfd3da'; c.font = '700 0.9px sans-serif'; c.textAlign = 'center'; c.fillText('S8050', 2.3, 1.9); c.fillText('E B C', 2.3, 3.2);
      }, 40), roughness: 0.5 }));
      face.position.set(0, TOP + 4.6, 0.01); hold.add(face);
      P.forEach(p => g.add(leg(p, TOP + 2.4)));
      break;
    }
    case 'rgb': {
      const y = TOP + 3.6;
      const rim = cyl(2.9, 1, MAT.led, 24); rim.position.set(mid.x, y, mid.z); g.add(rim);
      const dome = new THREE.Mesh(new THREE.CapsuleGeometry(2.5, 4.4, 8, 20), MAT.led); dome.position.set(mid.x, y + 3.2, mid.z); g.add(dome);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 10), std(0xff5a3c, 0.4, 0, { emissive: 0x401008 })); glow.position.set(mid.x, y + 2.5, mid.z); g.add(glow);
      const dirL = P[3].clone().sub(P[0]).normalize();
      P.forEach((p, i) => g.add(legs([new THREE.Vector3(mid.x + dirL.x * (i - 1.5) * 0.9, y, mid.z + dirL.z * (i - 1.5) * 0.9), new THREE.Vector3(p.x, TOP + (i === 1 ? 1.2 : 1.6), p.z), new THREE.Vector3(p.x, BOT - 1.6, p.z)])));
      break;
    }
    case 'buzzer': {
      const b = cyl(6, 9.5, MAT.chip, 36); b.position.set(mid.x, TOP + 4.75, mid.z); g.add(b);
      const seal = new THREE.Mesh(new THREE.CircleGeometry(4.2, 32), new THREE.MeshStandardMaterial({ map: canvasTex(8.4, 8.4, (c) => {
        c.fillStyle = '#f2f2f2'; c.beginPath(); c.arc(4.2, 4.2, 4.2, 0, 7); c.fill(); c.fillStyle = '#222'; c.font = '700 0.9px sans-serif'; c.textAlign = 'center';
        c.fillText('REMOVE SEAL', 4.2, 3.6); c.fillText('AFTER WASHING', 4.2, 4.8); c.font = '700 1.8px sans-serif'; c.fillText('+', 1.6, 4.9);
      }, 30), roughness: 0.8 }));
      seal.rotation.x = -Math.PI / 2; seal.position.set(mid.x, TOP + 9.52, mid.z); g.add(seal);
      P.forEach(p => g.add(leg(p, TOP + 0.5)));
      break;
    }
    case 'diode': {
      const a = P[0], b = P[1], dir = b.clone().sub(a).normalize(), y = TOP + 1.4;
      const holder = new THREE.Group(); holder.position.set(mid.x, y, mid.z); holder.rotation.y = -Math.atan2(dir.z, dir.x);
      const body = cyl(1.3, 5, MAT.chip, 18); body.rotation.z = Math.PI / 2; holder.add(body);
      const band = cyl(1.34, 0.8, std(0xd8dce2, 0.35, 0.6), 18); band.rotation.z = Math.PI / 2; band.position.x = 1.9; holder.add(band);
      g.add(holder);
      for (const [p, sgn] of [[a, -1], [b, 1]]) { const end = mid.clone().add(dir.clone().multiplyScalar(sgn * 2.5)); g.add(legs([new THREE.Vector3(end.x, y, end.z), new THREE.Vector3(p.x, y, p.z), new THREE.Vector3(p.x, BOT - 1.6, p.z)])); }
      break;
    }
    case 'elco': {
      if (part.uf > 200) { const bb = cyl(4.1, 15, MAT.elco, 28); bb.position.set(mid.x, TOP + 7.7, mid.z); g.add(bb); const tp = cyl(4, 0.2, MAT.elcoTop, 28); tp.position.set(mid.x, TOP + 15.25, mid.z); g.add(tp); P.forEach(p => g.add(leg(p, TOP + 0.4))); break; }
      const b = cyl(3.15, 11, MAT.elco, 28); b.position.set(mid.x, TOP + 5.7, mid.z); g.add(b);
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(3.17, 3.17, 10.6, 28, 1, true, 0, 1.1), std(0xdcdfe4, 0.5, 0, { side: THREE.DoubleSide }));
      const toMinus = P[1].clone().sub(mid); stripe.rotation.y = Math.atan2(toMinus.x, toMinus.z) - 0.55 - Math.PI / 2;
      stripe.position.copy(b.position); g.add(stripe);
      const top = cyl(3.05, 0.2, MAT.elcoTop, 28); top.position.set(mid.x, TOP + 11.25, mid.z); g.add(top);
      P.forEach(p => g.add(leg(p, TOP + 0.4)));
      break;
    }
    case 'male': {
      P.forEach(p => {
        const base = box(2.5, 2.5, 2.5, MAT.plastic); base.position.set(p.x, TOP + 1.25, p.z); g.add(base);
        const pin = box(0.64, 11.6, 0.64, MAT.gold); pin.position.set(p.x, TOP + 2.5 + 6 - 5.8 + 0.3 - 3, p.z); pin.position.y = TOP + 2.8; g.add(pin);
      });
      const lab = textSprite(`${part.ref} ${part.title}`, { size: 2.2, bg: 'rgba(0,0,0,.75)', color: '#f1ab15' });
      lab.position.set(P[0].x + 7, TOP + 4, (P[0].z + P[P.length - 1].z) / 2); lab.userData.partLabel = true; g.add(lab); g.userData.label = lab;
      break;
    }
    case 'esp32': case 'nano': case 'socket': {
      // female header strips
      const rows = part.kind === 'socket' ? [P] : [P.slice(0, 15), P.slice(15)];
      for (const rowPts of rows) {
        const a = rowPts[0], b = rowPts[rowPts.length - 1], len = a.distanceTo(b) + 2.5, m = a.clone().add(b).multiplyScalar(0.5);
        const along = Math.abs(b.x - a.x) > Math.abs(b.z - a.z);
        const strip = printedBox(along ? len : 2.5, 8.5, along ? 2.5 : len, MAT.plastic, (c, w, d) => {
          c.fillStyle = '#1b1c20'; c.fillRect(0, 0, w, d); c.fillStyle = '#050505';
          for (let i = 0; i < rowPts.length; i++) { const t = 1.25 + i * PITCH; c.fillRect(along ? t - 0.5 : 0.75, along ? 0.75 : t - 0.5, 1, 1); }
        });
        strip.position.set(m.x, TOP + 4.25, m.z); g.add(strip);
      }
      P.forEach(p => g.add(legs([new THREE.Vector3(p.x, TOP + 1, p.z), new THREE.Vector3(p.x, BOT - 1.6, p.z)], MAT.gold)));
      break;
    }
  }
  // solder joints under every pin (shown once the part is soldered)
  const joints = new THREE.Group(); joints.userData.joints = true;
  P.forEach(p => { const j = solderJoint(); j.position.x = p.x; j.position.z = p.z; joints.add(j); });
  g.add(joints);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.userData.part = part.ref; } });
  return g;
}

// ---------------------------------------------------------------- 3D: modules (plugged in at the end)
function espModule(part, G, gap, o = {}) {
  const g = new THREE.Group(), p0 = G.pos(part.pins[0].hole), p14 = G.pos(part.pins[14].hole);
  const W = gap * PITCH + (o.bb ? 3.4 : 5.6), L = 51.5, y = o.baseY ?? TOP + 8.5 + 2.5;
  const cx = p0.x + gap * PITCH / 2, cz = (p0.z + p14.z) / 2 - 1.2;
  const pcb = printedBox(W, 1.6, L, MAT.pcbBlack, (c, w, d) => {
    c.fillStyle = '#16181c'; c.fillRect(0, 0, w, d);
    c.fillStyle = '#e8e8e8'; c.font = '700 1.25px sans-serif'; c.textBaseline = 'middle';
    const z0 = d / 2 + 1.2 - 7 * PITCH;
    ESP_L.forEach((n, i) => { c.textAlign = 'left'; c.fillText(n.replace('/', ' '), 3.2, z0 + i * PITCH); });
    ESP_R.forEach((n, i) => { c.textAlign = 'right'; c.fillText(n, w - 3.2, z0 + i * PITCH); });
    for (let i = 0; i < 15; i++) for (const x of [2.8 - 2.8 + (w - gap * PITCH) / 2, (w + gap * PITCH) / 2]) { c.fillStyle = '#c9a85a'; c.beginPath(); c.arc(x, z0 + i * PITCH, 0.85, 0, 7); c.fill(); }
    c.fillStyle = '#f1ab15'; c.font = '700 1.6px sans-serif'; c.textAlign = 'center'; c.fillText('ESP32 DEVKIT V1', w / 2, d - 9);
  });
  pcb.position.set(cx, y + 0.8, cz); g.add(pcb);
  const mod = box(18, 0.8, 25.5, MAT.pcbBlack); mod.position.set(cx, y + 2, cz - L / 2 + 12.75); g.add(mod);
  const can = printedBox(16, 2.6, 17.5, MAT.shield, (c, w, d) => {
    const gr = c.createLinearGradient(0, 0, w, d); gr.addColorStop(0, '#d7dbe0'); gr.addColorStop(1, '#a9aeb5'); c.fillStyle = gr; c.fillRect(0, 0, w, d);
    c.fillStyle = '#3a3d42'; c.font = '700 1.6px sans-serif'; c.textAlign = 'center'; c.fillText('ESP-WROOM-32', w / 2, 6); c.font = '1.1px sans-serif'; c.fillText('Espressif', w / 2, 8.5); c.fillText('FCC ID 2AC7Z-ESPWROOM32', w / 2, 10.5);
  });
  can.position.set(cx, y + 3.7, cz - L / 2 + 16.5); g.add(can);
  const antenna = new THREE.Mesh(new THREE.PlaneGeometry(16, 6), new THREE.MeshStandardMaterial({ map: canvasTex(16, 6, (c) => {
    c.fillStyle = '#16181c'; c.fillRect(0, 0, 16, 6); c.strokeStyle = '#c9a85a'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(1, 5);
    for (let i = 0; i < 7; i++) { c.lineTo(1 + i * 2, 1); c.lineTo(2 + i * 2, 1); c.lineTo(2 + i * 2, 5); c.lineTo(3 + i * 2, 5); } c.stroke();
  }, 20) }));
  antenna.rotation.x = -Math.PI / 2; antenna.position.set(cx, y + 2.42, cz - L / 2 + 3.5); g.add(antenna);
  const usb = box(7.6, 2.8, 5.6, MAT.shield); usb.position.set(cx, y + 2.9, cz + L / 2 - 2.2); g.add(usb);
  for (const dx of [-7.5, 7.5]) { const btn = box(3.6, 1.6, 3, MAT.shield), cap = cyl(0.9, 0.8, MAT.black, 12); btn.position.set(cx + dx, y + 2.4, cz + L / 2 - 5); cap.position.set(cx + dx, y + 3.4, cz + L / 2 - 5); g.add(btn, cap); }
  const chip = box(5, 1, 5, MAT.chip); chip.position.set(cx, y + 2.1, cz + L / 2 - 13); g.add(chip);
  const reg = box(6.5, 1.6, 3.5, MAT.chip); reg.position.set(cx - 5, y + 2.4, cz + L / 2 - 20); g.add(reg);
  part.pins.forEach(pp => { const p = G.pos(pp.hole); const pin = box(0.64, 9, 0.64, MAT.gold); pin.position.set(p.x, y - 3.5, p.z); g.add(pin); });
  return g;
}
function nanoModule(part, G, o = {}) {
  const g = new THREE.Group(), pts = part.pins.map(p => G.pos(p.hole));
  const cx = (pts[0].x + pts[15].x) / 2, cz = pts.reduce((s, p) => s + p.z, 0) / pts.length + 1.5;
  const y = o.baseY ?? TOP + 8.5 + 2.5;
  const pcb = printedBox(18.5, 1.6, 45, MAT.pcbBlue, (c, w, d) => {
    c.fillStyle = '#1c4fae'; c.fillRect(0, 0, w, d); c.fillStyle = '#eef2ff'; c.font = '700 1.15px sans-serif'; c.textBaseline = 'middle';
    const z0 = d / 2 - 1.5 - 7 * PITCH;
    NANO_R.slice().reverse().forEach((n, i) => { c.textAlign = 'left'; c.fillText(n, 3, z0 + i * PITCH); });
    NANO_L.slice().reverse().forEach((n, i) => { c.textAlign = 'right'; c.fillText(n, w - 3, z0 + i * PITCH); });
    c.fillStyle = '#f1ab15'; c.textAlign = 'center'; c.font = '700 1.6px sans-serif'; c.fillText('NANO', w / 2, 6);
  });
  pcb.position.set(cx, y + 0.8, cz); g.add(pcb);
  const mcu = printedBox(7.2, 1.1, 7.2, MAT.chip, (c, w, d) => { c.fillStyle = '#0e0f12'; c.fillRect(0, 0, w, d); c.fillStyle = '#c8ccd2'; c.font = '0.8px sans-serif'; c.textAlign = 'center'; c.fillText('ATMEGA328P', w / 2, d / 2); });
  mcu.rotation.y = Math.PI / 4; mcu.position.set(cx, y + 2.15, cz - 3); g.add(mcu);
  const usb = box(7.8, 3.9, 9.2, MAT.shield); usb.position.set(cx, y + 3.5, cz + 22.5 - 3.2); g.add(usb);
  const ch = box(4, 1, 6, MAT.chip); ch.position.set(cx, y + 2.1, cz + 9); g.add(ch);
  const btn = box(3, 1.5, 3, MAT.shield); btn.position.set(cx, y + 2.4, cz + 3.5); g.add(btn);
  pts.forEach(p => { const pin = box(0.64, 9, 0.64, MAT.gold); pin.position.set(p.x, y - 3.5, p.z); g.add(pin); });
  return g;
}
function sensorModule(part, G) {
  const g = new THREE.Group(), pts = part.pins.map(p => G.pos(p.hole));
  const n = pts.length, cx = (pts[0].x + pts[n - 1].x) / 2, z0 = pts[0].z, y = TOP + 8.5;
  if (part.mod === 'e32') { const o = e32Plugged(part.pins[0].n === 'M0' ? 'l' : 'r'); o.position.set(cx, TOP, z0); return o; }
  const mpu = part.mod === 'mpu', W = mpu ? 21.2 : 15, D = mpu ? 16 : 11.5;
  const pcb = printedBox(W, 1.6, D, mpu ? MAT.pcbBlue : std(0x6a2c91, 0.5), (c, w, d) => {
    c.fillStyle = mpu ? '#1c4fae' : '#6a2c91'; c.fillRect(0, 0, w, d); c.fillStyle = '#fff'; c.font = '700 1.05px sans-serif'; c.textAlign = 'center';
    part.pins.forEach((p, i) => c.fillText(p.n, w / 2 + (i - (n - 1) / 2) * PITCH, 3));
    c.font = '700 1.4px sans-serif'; c.fillText(mpu ? 'GY-521' : 'GY-BMP280', w / 2, d - 2);
    if (mpu) { c.strokeStyle = '#fff'; c.lineWidth = 0.25; c.beginPath(); c.moveTo(3, d - 5); c.lineTo(7, d - 5); c.lineTo(6, d - 5.6); c.moveTo(7, d - 5); c.lineTo(6, d - 4.4); c.stroke(); c.fillText('X', 8, d - 4.6); }
  });
  pcb.position.set(cx, y + 0.8, z0 + D / 2 - 1.3); g.add(pcb);
  const chip = box(mpu ? 4 : 2.5, 0.9, mpu ? 4 : 2, MAT.chip); chip.position.set(cx, y + 2, z0 + D / 2); g.add(chip);
  pts.forEach(p => { const pin = box(0.64, 9, 0.64, MAT.gold); pin.position.set(p.x, y - 3.5, p.z); g.add(pin); });
  return g;
}

// ---------------------------------------------------------------- 3D: off-board parts (return { obj, pins: {name: Vector3 local} })
// The lit part of a 0.96" screen. The transmitter's plays pages recorded from its real firmware
// (js/oled-view.js); others show one page in the same layout as their own firmware.
let liveTex = null;
export const playScreen = () => { if (window.OledView.live.tick()) liveTex.needsUpdate = true; };
const screenTex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
export const liveScreen = () => (liveTex ||= screenTex(window.OledView.live.canvas));
function stillScreen(lines) {
  const c = document.createElement('canvas'); c.width = 768; c.height = 384;
  window.OledView.paint(c, window.OledView.raster(typeof lines === 'string' ? lines : lines.map((t, i) => `${i ? 0 : 1} 0 ${[12, 26, 38, 50, 62][i]} ${t}`).join('\n')));
  return screenTex(c);
}
export function offModel(o) {
  const kind = o.model, below = !!o.below;      // below: the pins point down (mounted under a lid)
  const g = new THREE.Group(), pins = {};
  const pinAt = (n, x, y, z) => { pins[n] = new THREE.Vector3(x, y, z); const p = box(0.64, 4, 0.64, MAT.gold); p.position.set(x, y - 2, z); g.add(p); };
  switch (kind) {
    case 'oled': {
      const pcb = printedBox(27, 1.6, 27.5, MAT.pcbBlue, (c, w, d) => { c.fillStyle = '#1c4fae'; c.fillRect(0, 0, w, d); c.fillStyle = '#fff'; c.font = '700 1.3px sans-serif'; c.textAlign = 'center'; ['GND', 'VCC', 'SCL', 'SDA'].forEach((n, i) => c.fillText(n, w / 2 + (i - 1.5) * PITCH, 4.2)); });
      pcb.position.y = 0.8; g.add(pcb);
      const glass = box(26, 1.4, 19, MAT.black); glass.position.set(0, 2.3, 2.5); g.add(glass);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(23, 11.5), new THREE.MeshBasicMaterial({ map: o.screen ? stillScreen(o.screen) : liveScreen(), toneMapped: false }));
      scr.rotation.x = -Math.PI / 2; scr.position.set(0, 3.06, 2.2); g.add(scr);
      if (!o.screen) { scr.userData.oledScreen = true; scr.onBeforeRender = playScreen; }   // only while someone can see it
      ['GND', 'VCC', 'SCL', 'SDA'].forEach((n, i) => pinAt(n, (i - 1.5) * PITCH, below ? -2 : 6, -12));
      break;
    }
    case 'finger': {   // R307 / AS608: a block with a glass window, 4 of its wires used
      const body = box(44, 14, 20, std(0x1b1d22, 0.55)); body.position.y = 7; g.add(body);
      const rim = box(20, 1, 18, MAT.shield); rim.position.set(9, 14.2, 0); g.add(rim);
      const glass = printedBox(16, 0.8, 15, std(0x0c1a2b, 0.15), (c, w, d) => {
        c.fillStyle = '#0c1a2b'; c.fillRect(0, 0, w, d); c.strokeStyle = '#5cc8ff'; c.lineWidth = 0.45;
        for (let r = 1.2; r < 6; r += 1.2) { c.beginPath(); c.arc(w / 2, d / 2 + 1, r, Math.PI * 1.05, Math.PI * 1.95); c.stroke(); }
      });
      glass.position.set(9, 15, 0); g.add(glass);
      ['3V3', 'GND', 'TX', 'RX'].forEach((n, i) => pinAt(n, -24, 8, (i - 1.5) * PITCH));
      break;
    }
    case 'rc522': {   // tag reader: antenna loop on the board, 8 pins along one edge
      const names = ['SDA', 'SCK', 'MOSI', 'MISO', 'IRQ', 'GND', 'RST', '3.3V'];
      const pcb = printedBox(40, 1.6, 60, MAT.pcbBlue, (c, w, d) => {
        c.fillStyle = '#1c4fae'; c.fillRect(0, 0, w, d); c.strokeStyle = '#c9a85a'; c.lineWidth = 0.5;
        for (let i = 0; i < 4; i++) c.strokeRect(2 + i, 24 + i, w - 4 - 2 * i, d - 27 - 2 * i);
        c.fillStyle = '#fff'; c.font = '700 1.2px sans-serif'; c.textAlign = 'center'; names.forEach((n, i) => c.fillText(n, w / 2 + (i - 3.5) * PITCH, 5));
        c.font = '700 2.4px sans-serif'; c.fillText('RFID-RC522', w / 2, 21);
      });
      pcb.position.y = 0.8; g.add(pcb);
      const chip = box(5, 1, 5, MAT.chip); chip.position.set(0, 2.1, -17); g.add(chip);
      names.forEach((n, i) => pinAt(n, (i - 3.5) * PITCH, below ? -2 : 6, -27.5));
      break;
    }
    case 'radio': {   // YL-105 adapter lying flat, pins and 2×4 socket up; radio plugged in, standing over it
      const pcb = printedBox(27, 1.6, 20, MAT.pcbBlack, (c, w, d) => {
        c.fillStyle = '#16181c'; c.fillRect(0, 0, w, d); c.fillStyle = '#ddd'; c.font = '700 1.1px sans-serif'; c.textAlign = 'center';
        ['CE', 'CSN', 'SCK', 'MO', 'MI', 'IRQ'].forEach((n, i) => c.fillText(n, w / 2 - 2.5 + i * PITCH, d - 4));
        ['VCC', 'GND'].forEach((n, i) => c.fillText(n, w / 2 - 11 + i * PITCH, d - 4));
      });
      pcb.position.y = 0.8; g.add(pcb);
      const reg = box(6.5, 1.6, 3.5, MAT.chip); reg.position.set(-8.5, 2.4, -3); g.add(reg);
      const sock = box(10.4, 8.5, 5.4, MAT.plastic); sock.position.set(4, 5.8, -4); g.add(sock);
      const mod = printedBox(16, 1.2, 41, MAT.pcbBlack, (c, w, d) => { c.fillStyle = '#111'; c.fillRect(0, 0, w, d); c.fillStyle = '#c9a85a'; c.font = '700 1.3px sans-serif'; c.textAlign = 'center'; c.fillText('nRF24L01+PA+LNA', w / 2, d - 3); });
      mod.position.set(4, 11.2, -20); g.add(mod);
      const shield = box(11, 2.4, 13, MAT.shield); shield.position.set(4, 13, -18); g.add(shield);
      const sma = cyl(2.2, 8, MAT.gold, 16); sma.rotation.x = Math.PI / 2; sma.position.set(4, 12.5, -44); g.add(sma);
      if (!o.noAnt) { const ant = cyl(3.6, 108, MAT.ant, 16); ant.position.set(4, 66, -48); g.add(ant); }
      ['VCC', 'GND'].forEach((n, i) => pinAt(n, -11 + i * PITCH, 9, 8));
      ['CE', 'CSN', 'SCK', 'MOSI', 'MISO', 'IRQ'].forEach((n, i) => pinAt(n, -2.5 + i * PITCH, 9, 8));
      break;
    }
    case 'stick': {
      const base = box(16, 9, 16, std(0x30343b, 0.6)); base.position.y = 4.5; g.add(base);
      const frame = box(17, 1, 17, MAT.shield); frame.position.y = 9.5; g.add(frame);
      const stick = cyl(1.4, 14, MAT.black, 12); stick.position.y = 16; stick.rotation.x = 0.18; g.add(stick);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(4.5, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), std(0x2a2c31, 0.8)); cap.position.set(0, 22.5, 1.3); g.add(cap);
      ['X1_GND', 'X2_OUT', 'X3_3V3'].forEach((n, i) => pinAt(n, -9.5, 3, (i - 1) * 2.5));
      ['Y1_GND', 'Y2_OUT', 'Y3_3V3'].forEach((n, i) => pinAt(n, 9.5, 3, (i - 1) * 2.5));
      break;
    }
    case 'toggle': case 'toggle3': {
      const body = box(8, 10, 13, std(0x2b4f9c, 0.5)); body.position.y = 5; g.add(body);
      const bush = cyl(3, 7, MAT.shield, 20); bush.position.y = 13.5; g.add(bush);
      const lever = cyl(1, 11, MAT.shield, 12); lever.position.set(0, 21, 1.5); lever.rotation.x = 0.35; g.add(lever);
      const names = kind === 'toggle3' ? ['A', 'COM', 'B'] : ['1', '2'];
      names.forEach((n, i) => pinAt(n, 0, -0.5, (i - (names.length - 1) / 2) * 4.7));
      break;
    }
    case 'rocker': {     // KCD11: snaps into an 8.5 × 13.5 mm hole from the front
      const body = box(8.4, 12, 13.4, MAT.plastic); body.position.y = 6; g.add(body);
      const rim = box(10.4, 1.4, 15.4, MAT.black); rim.position.y = 12.7; g.add(rim);
      const cap = box(7, 3, 11, std(0xd93025, 0.4)); cap.position.y = 14; cap.rotation.x = 0.16; g.add(cap);
      ['1', '2'].forEach((n, i) => pinAt(n, 0, -0.5, (i - 0.5) * 6));
      break;
    }
    case 'aa': {
      const holder = box(58, 15, 62, std(0x141414, 0.7)); holder.position.y = 7.5; g.add(holder);
      for (let i = 0; i < 4; i++) { const cell = cyl(7, 50, std(i % 2 ? 0xe8b923 : 0x1f1f1f, 0.4, 0.2), 24); cell.rotation.x = Math.PI / 2; cell.position.set(-21.75 + i * 14.5, 12, 0); g.add(cell); }
      pins['+'] = new THREE.Vector3(-20, 8, -31); pins['-'] = new THREE.Vector3(-14, 8, -31);
      break;
    }
    case 'plug': case 'servo': {
      const names = o.names, n = names.length;
      const hous = box(n * PITCH + 0.4, 2.6, 14, MAT.plastic); hous.position.y = 1.3; g.add(hous);
      const cols = kind === 'servo' ? [0x6b4226, 0xd93025, 0xf08a24] : null;
      if (kind === 'servo') {
        const body = box(12, 22, 23, std(0x15171b, 0.5)); body.position.set(0, 11, 24); g.add(body);
        const horn = box(3, 1.5, 16, std(0xeeeeee, 0.5)); horn.position.set(0, 23, 20); g.add(horn);
        if (o.label === 'ESC 30A') { body.scale.set(2, 0.45, 1.6); horn.visible = false; }
      }
      const lab = textSprite(o.caption || o.name, { size: 2.4, bg: 'rgba(0,0,0,.75)', color: '#f1ab15' }); lab.position.set(0, kind === 'servo' ? 30 : 6, 10); g.add(lab);
      names.forEach((nm, i) => { pins[nm] = new THREE.Vector3((i - (n - 1) / 2) * PITCH, 1.3, -7); });
      if (o.noRed) { const red = tube([new THREE.Vector3(0, 1.3, -7), new THREE.Vector3(3, 4, -12), new THREE.Vector3(6, 1, -14)], 0.5, std(0xd93025, 0.5)); g.add(red); const tape = box(3, 1.4, 3, std(0x222222, 0.9)); tape.position.set(6, 1, -14); g.add(tape); }
      void cols;
      break;
    }
    case 'gps': {
      const puck = cyl(13, 6, std(0x16181c, 0.45), 40); puck.position.y = 3; g.add(puck);
      const top = new THREE.Mesh(new THREE.CircleGeometry(12.5, 40), new THREE.MeshStandardMaterial({ map: canvasTex(25, 25, (c) => {
        c.fillStyle = '#16181c'; c.fillRect(0, 0, 25, 25); c.fillStyle = '#f1ab15'; c.beginPath(); c.moveTo(12.5, 4); c.lineTo(16, 10); c.lineTo(9, 10); c.fill();
        c.fillStyle = '#ddd'; c.font = '700 2.4px sans-serif'; c.textAlign = 'center'; c.fillText('GPS', 12.5, 15); c.font = '1.6px sans-serif'; c.fillText('front', 12.5, 3);
      }, 20), roughness: 0.6 }));
      top.rotation.x = -Math.PI / 2; top.rotation.z = Math.PI; top.position.y = 6.02; g.add(top);
      const names = o.names || ['VCC', 'GND', 'TX', 'RX', 'SDA', 'SCL'];
      names.forEach((nm, i) => { pins[nm] = new THREE.Vector3((i - (names.length - 1) / 2) * 2, 2, -13); });
      break;
    }
    case 'plug4': {
      const hous = box(10.4, 2.6, 14, MAT.plastic); hous.position.y = 1.3; g.add(hous);
      const lab = textSprite('to flight controller', { size: 2.6, bg: 'rgba(0,0,0,.75)', color: '#f1ab15' }); lab.position.set(0, 6, 10); g.add(lab);
      ['PPM', '5V', 'GND', 'TLM'].forEach((n, i) => { pins[n] = new THREE.Vector3((i - 1.5) * PITCH, 1.3, -7); });
      break;
    }
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return { obj: g, pins };
}

// ---------------------------------------------------------------- 3D: breadboard mode
const BB_TH = 8.5;
function bbGeom() {
  const W = 21.4 * PITCH, D = 66 * PITCH;
  const pos = h => { if (h && h.isVector3) return h.clone(); const q = bbPosMM(h); return new THREE.Vector3(q.x, 0, q.z); };
  const all = [];
  for (let r = 1; r <= BB_ROWS; r++) { for (const c of BB_LET) all.push(`${c}${r}`); if (bbRailRow(r)) for (const k of Object.keys(BB_RAILS)) all.push(`${k}${r}`); }
  const nearest = (x, z) => { let best = null; for (const h of all) { const q = bbPosMM(h), d = Math.hypot(q.x - x, q.z - z); if (d < 1.3 && (!best || d < best.d)) best = { h, d }; } return best ? best.h : null; };
  return { W, D, pos, nearest, bb: true };
}
function buildBreadboardMesh(G) {
  const { W, D } = G, X = xu => (xu - 5.5) * PITCH + W / 2, Z = r => (r - 32) * PITCH + D / 2;
  const tex = canvasTex(W, D, (g) => {
    g.fillStyle = '#f2f1ea'; g.fillRect(0, 0, W, D);
    g.fillStyle = '#dedcd3'; g.fillRect(X(4) + 1.3, 1.5, X(7) - X(4) - 2.6, D - 3);              // centre channel
    for (const [xu, col] of [[-4.3, '#2f6fde'], [-1.9, '#d93025'], [12.9, '#d93025'], [15.3, '#2f6fde']]) { g.fillStyle = col; g.fillRect(X(xu) - 0.25, Z(1.5), 0.5, Z(62.5) - Z(1.5)); }
    g.fillStyle = '#d93025'; g.font = '700 2px Rajdhani, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('+', X(-1.9), Z(0.6)); g.fillText('+', X(12.9), Z(0.6)); g.fillStyle = '#2f6fde'; g.fillText('−', X(-4.3), Z(0.6)); g.fillText('−', X(15.3), Z(0.6));
    const hole = (x, z) => { g.fillStyle = '#3a3a38'; g.fillRect(x - 0.55, z - 0.55, 1.1, 1.1); g.fillStyle = '#121212'; g.fillRect(x - 0.4, z - 0.4, 0.8, 0.8); };
    for (let r = 1; r <= BB_ROWS; r++) {
      for (let ci = 0; ci < 10; ci++) hole(X(bbX(ci)), Z(r));
      if (bbRailRow(r)) for (const xu of Object.values(BB_RAILS)) hole(X(xu), Z(r));
    }
    g.fillStyle = '#6b6a64'; g.font = '700 1.45px Rajdhani, system-ui, sans-serif';
    for (let ci = 0; ci < 10; ci++) { g.fillText(BB_LET[ci], X(bbX(ci)), Z(0.15)); g.fillText(BB_LET[ci], X(bbX(ci)), Z(63.85)); }
    for (let r = 1; r <= BB_ROWS; r++) if (r === 1 || r % 5 === 0) { g.fillText(String(r), X(-1.15), Z(r)); g.fillText(String(r), X(12.15), Z(r)); }
  }, 10);
  const grp = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, BB_TH, D), std(0xe9e7df, 0.7)); body.position.y = TOP - BB_TH / 2; grp.add(body);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }));
  top.rotation.x = -Math.PI / 2; top.position.y = TOP + 0.01; top.userData.surface = 'top'; grp.add(top);
  return grp;
}
// Dupont jumper: plastic housings at both ends, a flexible arc between
function dupont(p, m = MAT.plastic) { const h = box(2.4, 9, 2.4, m); h.position.set(p.x, p.y + 4.5, p.z); return h; }
function bbJumper(a, b, colour, k, { fromY = TOP, toY = TOP, female = false } = {}) {
  const g = new THREE.Group(), m = std(WIRE_COLOURS[colour], 0.5);
  const A0 = a.clone().setY(fromY), B0 = b.clone().setY(toY);
  g.add(dupont(A0)); if (!female) g.add(dupont(B0));
  const d = A0.distanceTo(B0), h = 6 + Math.min(22, d * 0.2) + (k % 4) * 1.4;
  const top = Math.max(A0.y, B0.y) + 9;
  const lerp = t => A0.clone().lerp(B0, t);
  const pts = [A0.clone().setY(A0.y + 9), lerp(0.12).setY(top + h * 0.7), lerp(0.5).setY(top + h), lerp(0.88).setY(top + h * 0.7), B0.clone().setY(B0.y + 9)];
  const t = tube(pts, 0.55, m); t.castShadow = true; g.add(t);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData.mat = m;
  return g;
}

// Modules that plug straight into the breadboard
function bbModuleFor(part, G, gap) {
  const base = TOP + 2.5;
  const plugged = () => { const m = e32Plugged(part.pins[0].n === 'M0' ? 'l' : 'r', 2.5), g = new THREE.Group(), p = G.pos(part.pins[3].hole); m.rotation.y = -Math.PI / 2; m.position.set(p.x, TOP, p.z); g.add(m); return g; };   // antenna to the right
  const o = part.kind === 'e32' ? plugged() : part.kind === 'esp32' ? espModule(part, G, gap, { baseY: base, bb: true })
    : nanoModule(part, G, { baseY: base });
  o.userData.ref = part.ref;
  o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.userData.part = part.ref; } });
  return o;
}

// ---------------------------------------------------------------- the guide UI
const KIT = { res, rgb, npn, buzzer, elco, header, esp32, socket, bbEsp, bbRgb, bbRes, bbNpn };      // what lora-solder.js builds its boards from
let ui = null;
// craft: the aircraft the receiver goes into ('quad', 'cessna', 'da40' or 'q400')
export function openSolderGuide(which = 'tx', craft = 'quad', mode = null) {
  if (!ui) ui = createUi();
  ui.show(which, craft, mode);
}

function createUi() {
  if (!document.querySelector('link[data-solder-css]')) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/solder.css'; l.dataset.solderCss = '1'; document.head.appendChild(l);
  }
  const root = document.createElement('div');
  root.className = 'sg-modal'; root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Soldering guide');
  root.innerHTML = `
    <div class="sg-bar">
      <b class="sg-title" id="sgTitle">Solder it step by step</b>
      <div class="seg sg-modes" id="sgModes" title="Solder a perfboard, or plug everything into a breadboard first (no soldering) to test the parts"><button type="button" class="seg-btn" data-mode="pb">Perfboard</button><button type="button" class="seg-btn" data-mode="bb">Breadboard</button></div>
      <div class="seg sg-boards"><button type="button" class="seg-btn" data-board="tx">Transmitter</button><button type="button" class="seg-btn" data-board="rx">Receiver</button><button type="button" class="seg-btn" data-board="fc">Quad FC</button><button type="button" class="seg-btn" data-board="pfc">Plane FC</button><button type="button" class="seg-btn" data-board="lsend">LoRa transmitter</button><button type="button" class="seg-btn" data-board="llisten">LoRa receiver</button></div>
      <span class="sg-check" id="sgCheck"></span>
      <span class="spacer"></span>
      <button type="button" class="btn sm" id="sgFlip" title="Flip the board (F)">Flip ⟲</button>
      <button type="button" class="btn sm" id="sgDone" title="Show the finished board">Finished</button>
      <button type="button" class="btn primary sm" id="sgClose">Close ✕</button>
    </div>
    <div class="sg-stage" id="sgStage"><div class="sg-pick" id="sgPick" hidden></div></div>
    <div class="sg-card" id="sgCard">
      <div class="sg-progress"><i id="sgBar"></i></div>
      <div class="sg-head"><span class="sg-phase" id="sgPhase"></span><span class="sg-count" id="sgCount"></span></div>
      <h3 id="sgStepTitle"></h3>
      <div class="sg-text" id="sgText"></div>
      <div class="sg-esp" id="sgEsp" hidden>Pin rows <button type="button" class="seg-btn" data-gap="9">9 holes apart</button><button type="button" class="seg-btn" data-gap="10">10 holes apart</button></div>
      <div class="sg-esp" id="sgLed" hidden>My LED <button type="button" class="seg-btn" data-led="cc">Common cathode</button><button type="button" class="seg-btn" data-led="ca">Common anode</button></div>
      <div class="sg-esp" id="sgE32" hidden>M0 is <button type="button" class="seg-btn" data-e32="l">at the left</button><button type="button" class="seg-btn" data-e32="r">at the right</button></div>
      <div class="sg-donewhen" id="sgDoneWhen"></div>
      <div class="sg-nav"><button type="button" class="btn" id="sgBack">← Back</button><button type="button" class="btn sm sg-steps-btn" id="sgList">All steps</button><button type="button" class="btn primary" id="sgNext">Next →</button></div>
    </div>
    <div class="sg-listpanel" id="sgListPanel" hidden></div>`;
  document.body.appendChild(root);
  const $ = id => root.querySelector('#' + id);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15; renderer.outputColorSpace = THREE.SRGBColorSpace;
  $('sgStage').appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0d1016);
  scene.fog = new THREE.Fog(0x0d1016, 400, 900);
  const camera = new THREE.PerspectiveCamera(38, 1, 1, 7000);
  scene.add(new THREE.HemisphereLight(0xf3f6ff, 0x2a3040, 1.3));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(60, 160, 90); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -160, right: 160, top: 160, bottom: -160, near: 1, far: 500 }); sun.shadow.bias = -0.0005; scene.add(sun);
  const warm = new THREE.DirectionalLight(0xffd58a, 0.7); warm.position.set(-90, 60, -80); scene.add(warm);
  const under = new THREE.DirectionalLight(0xbcd3ff, 0.6); under.position.set(0, -120, 40); scene.add(under);
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), std(0x1a2a24, 0.95)); mat.rotation.x = -Math.PI / 2; mat.position.y = -42; mat.receiveShadow = true; scene.add(mat);
  const matGrid = new THREE.GridHelper(3000, 300, 0x3a5a4a, 0x24382f); matGrid.position.y = -41.9; scene.add(matGrid);
  const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.screenSpacePanning = true;

  let board, A, G, steps, idx = 0, boardKey = 'tx', espGap = loadState().espGap || 9, led = loadState().led === 'ca' ? 'ca' : 'cc', finished = false;
  let mode = loadState().mode === 'bb' ? 'bb' : 'pb', bbMode = false, e32 = loadState().e32 === 'r' ? 'r' : 'l';
  const hasBb = () => ['tx', 'rx', 'lsend', 'llisten'].includes(boardKey), lora = () => LORA_KEYS.includes(boardKey);
  const twinFc = () => boardKey === 'pfc' && craft === 'q400';
  const progKey = () => (bbMode ? `bb-${boardKey}` : twinFc() ? 'pfc-q400' : boardKey);
  const OFF_PHASES = ['Harness', 'Finish', 'Off-board', 'Check', 'Test'];
  let world = null, boardGroup = null, partObjs = new Map(), wireObjs = [], offObjs = new Map(), harness = [], modules = [], marks = null, flip = 0, flipTo = 0;

  function build() {
    highlight = {};
    if (world) { scene.remove(world); world.traverse(o => { o.geometry?.dispose?.(); if (o.material) [].concat(o.material).forEach(m => { if (!Object.values(MAT).includes(m)) { m.map?.dispose?.(); m.dispose?.(); } }); }); }
    bbMode = mode === 'bb' && hasBb();
    if (bbMode) { board = withLed(lora() ? loraBreadboard(KIT, boardKey, espGap, e32) : boardKey === 'tx' ? bbTxBoard(espGap) : bbRxBoard(), led); A = bbAnalyse(board); G = bbGeom(); }
    else { board = withLed(normBoard(lora() ? loraBoard(KIT, boardKey, espGap, e32) : boardKey === 'tx' ? txBoard(espGap) : boardKey === 'fc' ? fcBoard(espGap) : boardKey === 'pfc' ? planeFcBoard(espGap, twinFc()) : rxBoard()), led); A = analyse(board); G = boardGeom(board); }
    board.parts.forEach(p => { if (p.kind === 'res' || p.kind === 'ceramic') p.value = A.N.byLabel.get(p.ref)?.props.value || ''; });
    dropMount();
    steps = bbMode ? makeBbSteps(board, A) : [...makeSteps(board, A, espGap), ...(lora() ? [] : mountSteps(boardKey, mountCraft()))];
    world = new THREE.Group(); scene.add(world);
    boardGroup = new THREE.Group(); world.add(boardGroup);
    const pcb = bbMode ? buildBreadboardMesh(G) : buildBoardMesh(board, G); pcb.traverse(o => { if (o.isMesh) o.receiveShadow = true; }); boardGroup.add(pcb);
    partObjs = new Map();
    for (const part of board.parts) {
      const o = bbMode && ['esp32', 'nano', 'e32'].includes(part.kind) ? bbModuleFor(part, G, espGap) : partModel(part, G);
      boardGroup.add(o); partObjs.set(part.ref, o);
    }
    $('sgTitle').textContent = bbMode ? 'Breadboard it step by step' : 'Solder it step by step';
    $('sgModes').hidden = !hasBb();
    root.querySelectorAll('[data-board]').forEach(b => { b.hidden = LORA_KEYS.includes(b.dataset.board) !== lora(); });
    root.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === (bbMode ? 'bb' : 'pb')));
    $('sgFlip').hidden = bbMode;
    if (bbMode) { buildBbRest(); return; }
    // wires on the solder side
    wireObjs = A.links.map((ln, i) => {
      const a = G.pos(ln.a.pin.hole), b = G.pos(ln.b.pin.hole);
      const col = WIRE_COLOURS[ln.colour || wireColour(A, ln.net, ln)];
      if (ln.d === 1) {
        const blob = new THREE.Mesh(new THREE.CapsuleGeometry(0.85, a.distanceTo(b), 6, 12), MAT.tin);
        blob.position.set((a.x + b.x) / 2, BOT - 0.55, (a.z + b.z) / 2); blob.rotation.z = Math.abs(a.x - b.x) > 0.1 ? Math.PI / 2 : 0; blob.rotation.x = Math.abs(a.z - b.z) > 0.1 ? Math.PI / 2 : 0;
        return blob;
      }
      const lift = BOT - 1.1 - (i % 6) * 0.5;
      const corner = (i % 2) ? new THREE.Vector3(a.x, lift, b.z) : new THREE.Vector3(b.x, lift, a.z);
      const pts = [new THREE.Vector3(a.x, BOT - 0.4, a.z), new THREE.Vector3(a.x, lift, a.z), corner, new THREE.Vector3(b.x, lift, b.z), new THREE.Vector3(b.x, BOT - 0.4, b.z)]
        .filter((p, k, arr) => k === 0 || p.distanceTo(arr[k - 1]) > 0.05);
      const m = std(col, 0.5);
      const w = new THREE.Mesh(new THREE.TubeGeometry(roundedPath(pts, 1.4), 48, 0.5, 8, false), m);
      w.castShadow = true; return w;
    });
    wireObjs.forEach(w => boardGroup.add(w));
    // modules
    modules = [];
    const u1 = board.parts.find(p => p.ref === 'U1');
    modules.push(u1.kind === 'esp32' ? espModule(u1, G, espGap) : nanoModule(u1, G));
    board.parts.filter(p => p.kind === 'socket').forEach(p => modules.push(sensorModule(p, G)));
    modules.forEach(m => { m.traverse(o => { if (o.isMesh) o.castShadow = true; }); boardGroup.add(m); });
    // off-board parts + harness (top side)
    offObjs = new Map(); harness = [];
    const hdr = new Map(board.parts.filter(p => p.kind === 'male').map(p => [p.ref, p]));
    const pinWorld = new Map();
    for (const o of board.off) {
      const m = offModel(o); m.obj.position.set(o.at[0], 0, o.at[1]); boardGroup.add(m.obj);
      const lab = textSprite(o.name, { size: 2.6, bg: 'rgba(0,0,0,.7)', color: '#f1ab15' }); lab.position.set(0, 30, 0); m.obj.add(lab);
      offObjs.set(o.id, m.obj);
      for (const [n, v] of Object.entries(m.pins)) pinWorld.set(`${o.label ?? o.id}|${n}`, v.clone().add(m.obj.position));
    }
    for (const o of board.off) {
      const wires = new THREE.Group(); wires.userData.off = o.id;
      for (const w of o.wires) {
        const a = pinWorld.get(`${o.label ?? o.id}|${w[0]}`);
        let b;
        if (hdr.has(w[1][0])) { const hp = hdr.get(w[1][0]).pins.find(p => p.n === w[1][1]); b = G.pos(hp.hole); b.y = TOP + 8; }
        else b = pinWorld.get(`${w[1][0]}|${w[1][1]}`);
        if (!a || !b) continue;
        const midP = a.clone().add(b).multiplyScalar(0.5); midP.y = Math.max(a.y, b.y) + (w[3] ? 3 : 10);
        const pts = [a, a.clone().add(new THREE.Vector3(0, 4, 0)), midP, b.clone().add(new THREE.Vector3(0, 6, 0)), b];
        const t = tube(pts, 0.55, std(WIRE_COLOURS[w[2]], 0.5)); t.castShadow = true; wires.add(t);
        if (hdr.has(w[1][0])) { const plug = box(2.5, 6, 2.5, MAT.plastic); plug.position.set(b.x, TOP + 8, b.z); wires.add(plug); }
      }
      boardGroup.add(wires); harness.push(wires);
    }
    marks = new THREE.Group(); boardGroup.add(marks);
    // a soft glow pad under the board
    $('sgCheck').innerHTML = A.problems.length
      ? `<span class="bad">⚠ ${A.problems.length} layout problem${A.problems.length > 1 ? 's' : ''}</span>`
      : `<span class="ok">✓ Checked against the schematic · ${A.connections} connections</span>`;
    $('sgCheck').title = A.problems.length ? A.problems.join('\n') : 'Every wired pin of the schematic is placed, no hole is used twice and no two connections meet.';
    root.querySelectorAll('[data-board]').forEach(b => b.classList.toggle('on', b.dataset.board === boardKey));
    $('sgList').textContent = `All ${steps.length} steps`;
  }

  function buildBbRest() {
    wireObjs = A.links.map((ln, i) => bbJumper(G.pos(ln.a.hole), G.pos(ln.b.hole), ln.colour || bbColour(A, ln.net), i));
    wireObjs.forEach(w => boardGroup.add(w));
    modules = [];
    offObjs = new Map(); harness = [];
    const pinWorld = new Map();
    for (const o of board.off) {
      if (o.loose) continue;
      let obj;
      if (o.esp) {
        // ESP32 lying beside the breadboard: pins at virtual positions, wires on its pins from below
        const x0 = o.at[0] - espGap * PITCH / 2, z0 = o.at[1] - 7 * PITCH;
        const pins = [...ESP_L.map((n, i) => ({ n, id: n === 'GND' ? 'GND' : n, hole: new THREE.Vector3(x0, 0, z0 + i * PITCH) })),
                      ...ESP_R.map((n, i) => ({ n, id: n === 'GND' ? 'GND_2' : n, hole: new THREE.Vector3(x0 + espGap * PITCH, 0, z0 + i * PITCH) }))];
        obj = new THREE.Group(); obj.add(espModule({ pins }, G, espGap, { baseY: TOP + 6 }));
        pins.forEach(pp => pinWorld.set(`${o.id}|${pp.id}`, pp.hole.clone().setY(TOP + 1)));
      } else {
        const m = offModel(o); m.obj.position.set(o.at[0], TOP - BB_TH, o.at[1]); obj = m.obj;
        for (const [n, v] of Object.entries(m.pins)) pinWorld.set(`${o.id}|${n}`, v.clone().add(m.obj.position));
      }
      const lab = textSprite(o.name, { size: 2.6, bg: 'rgba(0,0,0,.7)', color: '#f1ab15' }); lab.position.set(o.esp ? o.at[0] : 0, 30, o.esp ? o.at[1] : 0); obj.add(lab);
      boardGroup.add(obj); offObjs.set(o.id, obj);
    }
    for (const o of board.off) {
      const grp = new THREE.Group(); grp.userData.off = o.id;
      A.offWires.filter(w => w.from.item === o).forEach((w, k) => {
        const col = w.colour || w.from.colour || bbColour(A, w.net);
        if (w.loose) {
          const a = w.hole ? G.pos(w.hole) : pinWorld.get(`${w.toEnd.item.id}|${w.toEnd.n}`), end = new THREE.Vector3(w.free.x, TOP + 1.5, w.free.z);
          if (!a) return;
          grp.add(bbJumper(a, end, col, k, { fromY: w.hole ? TOP : a.y, toY: TOP + 0.5 }));
          const name = o.label === 'SW1' ? 'ARM' : o.label.startsWith('SW2') ? `MODE${w.from.n === 'A' ? '↑' : '↓'}` : `AUX${w.from.n === 'A' ? '↑' : '↓'}`;
          const lab = textSprite(name, { size: 2.2, bg: 'rgba(0,0,0,.75)', color: '#f1ab15' }); lab.position.set(end.x + (o.side < 0 ? -5 : 5), TOP + 6, end.z); grp.add(lab);
          return;
        }
        const from = pinWorld.get(`${o.id}|${w.from.n}`); if (!from) return;
        const to = w.hole ? G.pos(w.hole).setY(TOP) : pinWorld.get(`${w.toEnd.item.id}|${w.toEnd.n}`);
        if (!to) return;
        grp.add(bbJumper(to, from, col, k, { fromY: to.y, toY: from.y, female: true }));
      });
      boardGroup.add(grp); harness.push(grp);
    }
    marks = new THREE.Group(); boardGroup.add(marks);
    $('sgCheck').innerHTML = A.problems.length
      ? `<span class="bad">⚠ ${A.problems.length} layout problem${A.problems.length > 1 ? 's' : ''}</span>`
      : `<span class="ok">✓ Checked against the schematic · ${A.connections} wires · no shorts</span>`;
    $('sgCheck').title = A.problems.length ? A.problems.join('\n') : 'Every schematic connection is made, and no breadboard row or rail joins two different connections.';
    root.querySelectorAll('[data-board]').forEach(b => b.classList.toggle('on', b.dataset.board === boardKey));
    $('sgList').textContent = `All ${steps.length} steps`;
  }

  // ---------- the last chapter: into the case, onto the frame, into the plane
  let craft = 'quad', mount = null, anim = null;
  const mountCraft = () => (boardKey === 'tx' ? 'tx' : boardKey === 'fc' ? 'quad' : boardKey === 'pfc' ? (craft === 'da40' || craft === 'q400' ? craft : 'cessna') : craft);
  function dropMount() {
    if (!mount) return;
    scene.remove(mount.root); anim = null;
    mount.root.traverse(o => { o.geometry?.dispose?.(); if (o.material) [].concat(o.material).forEach(m => { if (!Object.values(MAT).includes(m)) { m.map?.dispose?.(); m.dispose?.(); } }); });
    mount = null;
  }
  function applyMount(a) {
    if (!mount) { mount = mountScene(mountCraft()); mount.root.position.y = -42 - mount.floor; scene.add(mount.root); mount.setLid(a.lid); }
    mount.root.visible = true;
    mount.show(a.ids, a.wires);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) { mount.setLid(a.lid); a.drop.forEach(id => mount.setDrop(id, 0)); return; }
    a.drop.forEach(id => mount.setDrop(id, 1));
    anim = { t0: performance.now(), drop: a.drop, lid0: mount.lidT, lid1: a.lid, moved: a.drop.length > 0 };
  }
  function stepMount(now) {
    if (!anim || !mount) return;
    const e = k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
    let busy = false;
    if (anim.lid0 !== anim.lid1) { const k = Math.min(1, (now - anim.t0 - 250) / 1900); if (k > 0) mount.setLid(anim.lid0 + (anim.lid1 - anim.lid0) * e(k), k >= 1); busy = k < 1; }
    anim.drop.forEach((id, i) => { const k = Math.max(0, Math.min(1, (now - anim.t0 - 350 - i * 260) / 800)); mount.setDrop(id, 1 - e(k)); if (k < 1) busy = true; });
    if (!busy) { const a = anim; anim = null; if (steps[idx].asm?.wires && a.moved) mount.show(steps[idx].asm.ids, true); }   // wires to the settled parts
  }

  // LoRa boards: the radio is out, in without antenna, or complete, and the test wires of "loop" and "cable"
  function loraExtras(st, all) {
    const u2 = board.parts.find(p => p.ref === 'U2'), o = bbMode ? partObjs.get('U2') : modules[1], radio = all ? 'full' : st.radio || 'bare';
    if (radio === 'none') o.visible = false;
    o.traverse(x => { if (x.userData.antenna) x.visible = radio === 'full'; });
    if (!st.jump) return;
    const used = new Set(A.links.flatMap(l => [l.a.hole, l.b.hole])); board.parts.forEach(p => p !== u2 && (p.pins || []).forEach(q => used.add(q.hole)));
    const at = n => { const h = u2.pins.find(p => p.n === n).hole, free = bbMode && ['h', 'i', 'f', 'g'].map(c => c + h.slice(1)).find(x => !used.has(x)); return G.pos(free || h).clone().setY(TOP + (bbMode ? 0 : 8)); };
    const wire = (a, b, col) => { const m = a.clone().add(b).multiplyScalar(0.5); m.y = Math.max(a.y, b.y) + 12; const t = tube([a, a.clone().add(new THREE.Vector3(0, 7, 0)), m, b.clone().add(new THREE.Vector3(0, 7, 0)), b], 0.7, std(col, 0.5)); t.castShadow = true; marks.add(t); };
    const tag = (t, p, dy) => { const l = textSprite(t, { size: 2.6 }); l.position.set(p.x, p.y + dy, p.z); marks.add(l); };
    if (st.jump === 'loop') { const a = at('RXD'), b = at('TXD'); wire(a, b, 0xf1ab15); tag('GPIO 23 to GPIO 19', a, 19); return; }
    [['RXD', 'GPIO 23 → GPIO 19 over there', 0xf1ab15], ['TXD', 'GPIO 19 → GPIO 23 over there', 0xeeeeee], ['GND', 'GND → GND', 0x2b2e35]].forEach(([n, t, col], i) => {
      const a = at(n), b = bbMode ? new THREE.Vector3(a.x + 52, TOP, a.z - 14 + i * 14) : new THREE.Vector3(a.x + (i - 1) * 14, TOP, a.z - 62); wire(a, b, col); tag(t, b, 4 + i * 4); });
  }

  // ---------- step display
  const placedUpTo = i => { const s = new Set(); for (let k = 0; k <= i; k++) if (steps[k].place) s.add(steps[k].place); return s; };
  function apply() {
    const st = steps[idx], showAll = finished, asm = showAll ? null : st.asm;
    boardGroup.visible = !asm; if (mount) mount.root.visible = !!asm; anim = null;
    if (asm) applyMount(asm);
    const wide = asm ? 300 : 160; if (sun.shadow.camera.right !== wide) { Object.assign(sun.shadow.camera, { left: -wide, right: wide, top: wide, bottom: -wide }); sun.shadow.camera.updateProjectionMatrix(); }
    scene.fog.near = asm ? 900 : 400; scene.fog.far = asm ? 2600 : 900;
    $('sgFlip').hidden = bbMode || !!asm;
    const placed = showAll ? new Set(board.parts.map(p => p.ref)) : placedUpTo(idx);
    const wiredUpTo = showAll ? Infinity : steps.slice(0, idx + 1).filter(s => s.link).length;
    for (const [ref, o] of partObjs) {
      const on = placed.has(ref), cur = st.place === ref && !showAll;
      o.visible = on;
      const joints = o.children.find(c => c.userData.joints);
      if (joints) joints.visible = on && !bbMode;
      o.traverse(m => { if (m.isMesh && m.material && !m.userData.joints) m.userData.cur = cur; });
    }
    let wi = 0;
    A.links.forEach((ln, i) => { wireObjs[i].visible = false; });
    const order = steps.filter(s => s.link).map(s => s.link);
    order.forEach((ln, k) => { const i = A.links.indexOf(ln); wireObjs[i].visible = k < wiredUpTo; if (st.link === ln && !showAll) wi = i; });
    const harnessDone = new Set(steps.slice(0, idx + 1).filter(s => s.off).map(s => s.off));
    const anyTop = st.view === 'top' || showAll;
    const offPhase = showAll || OFF_PHASES.includes(st.phase);
    for (const [id, o] of offObjs) o.visible = (showAll || harnessDone.has(id) || st.off === id) && anyTop && offPhase;
    harness.forEach(h => { h.visible = (showAll || harnessDone.has(h.userData.off)) && anyTop && offPhase; });
    modules.forEach(m => { m.visible = showAll || !!st.plug; });
    // highlight current part / wire
    highlight = { part: st.place && !showAll ? partObjs.get(st.place) : null, wire: st.link && !showAll ? wireObjs[A.links.indexOf(st.link)] : null };
    // hole marks + labels
    marks.traverse(o => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
    marks.clear();
    if (!showAll && st.holes) {
      const bottom = st.view === 'bottom';
      st.holes.forEach((h, k) => {
        if (!h) return;
        const p = G.pos(h);
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.75, 28), new THREE.MeshBasicMaterial({ color: 0xf1ab15, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false }));
        ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, bottom ? BOT - 0.08 : TOP + (bbMode ? 0.12 : 0.08), p.z); ring.renderOrder = 9; marks.add(ring);
        // Few holes: label each, stacked so neighbours don't overlap. Long rows: just the two ends.
        const n = st.holes.length, show = n <= 4 || k === 0 || k === n - 1;
        if (show) {
          const hp = holeInfo(h), lift = n <= 4 ? k * 4 : (k ? 4 : 0);
          const lab = textSprite(hp ? `${h} · ${hp}` : h, { size: 2.6 });
          lab.position.set(p.x, bottom ? BOT - 7 - lift : TOP + 14 + lift, p.z); marks.add(lab);
        }
      });
    }
    if (board.lora) loraExtras(showAll ? {} : st, showAll);
    flipTo = (showAll ? 0 : st.view === 'bottom') ? 1 : 0;
    syncLabels();
    // card
    $('sgPhase').textContent = showAll ? 'Finished board' : st.phase;
    $('sgCount').textContent = showAll ? '' : `Step ${idx + 1} of ${steps.length}`;
    $('sgStepTitle').innerHTML = showAll ? `${board.title}: the finished ${bbMode ? 'breadboard' : 'board'}` : st.title;
    $('sgText').innerHTML = !showAll ? st.text : bbMode
      ? `All parts and ${A.links.length} jumpers on the breadboard${A.offWires.length ? `, plus ${A.offWires.length} wires to the off-board parts` : ''}. Drag to look around; tap any hole to see what's in it.`
      : `All parts, ${A.links.length} wires on the solder side and ${board.off.length} off-board parts. Drag to look around; <b>Flip</b> shows the copper side. Tap any pin to see what it connects to.`;
    $('sgDoneWhen').innerHTML = showAll || !st.done ? '' : `<b>Done when:</b> ${st.done}`;
    $('sgEsp').hidden = !st.espCheck || showAll;
    $('sgLed').hidden = !st.ledCheck || showAll;
    $('sgE32').hidden = !st.e32Check || showAll;
    root.querySelectorAll('[data-e32]').forEach(b => b.classList.toggle('on', b.dataset.e32 === e32));
    root.querySelectorAll('[data-led]').forEach(b => b.classList.toggle('on', b.dataset.led === led));
    root.querySelectorAll('[data-gap]').forEach(b => b.classList.toggle('on', +b.dataset.gap === espGap));
    $('sgBack').disabled = idx === 0 && !showAll;
    $('sgNext').textContent = showAll ? 'Back to steps' : idx === steps.length - 1 ? 'Finish ✓' : 'Next →';
    $('sgBar').style.width = `${showAll ? 100 : ((idx + 1) / steps.length) * 100}%`;
    $('sgDone').classList.toggle('on', showAll);
    saveState({ [progKey()]: idx, espGap });
    frameStep(st, showAll);
    renderList();
    requestAnimationFrame(resize);
  }
  let highlight = {};
  function syncLabels() { for (const o of partObjs.values()) if (o.userData.label) o.userData.label.visible = !flipTo; }
  function holeInfo(h) {
    const e = A.holes.get(h); if (!e) return bbMode && bbParse(h)?.t === 'R' ? BB_RAIL_WORDS[bbParse(h).rail] : '';
    return pinWords(e.part, e.pin);
  }

  // ---------- camera
  let camAnim = null;
  function worldPointsFor(st, showAll) {
    const pts = [];
    const add = v => pts.push(v);
    if (!showAll && st.asm && mount) {      // where things end up, not where they are flying
      const keep = mount.lidT; mount.setLid(st.asm.lid, false); st.asm.drop.forEach(id => mount.setDrop(id, 0)); mount.root.updateMatrixWorld(true);
      const b = new THREE.Box3(), names = mount.match ? mount.match(st.asm.focus) : st.asm.focus;
      for (const n of names) { const o = mount.objs.get(n); if (o) o.traverse(m => { if (m.isMesh && !m.userData.helper) b.expandByObject(m); }); }
      mount.setLid(keep, false); if (anim) anim.drop.forEach(id => mount.setDrop(id, 1));
      if (!b.isEmpty()) return [b.min.clone(), b.max.clone()];
    }
    const flipNow = flipTo ? -1 : 1;
    boardGroup.rotation.z = flipTo * Math.PI; boardGroup.position.y = 0; boardGroup.updateMatrixWorld(true);   // measure it where it will end up (the loop sets the turn again)
    const w = v => new THREE.Vector3(v.x * flipNow, v.y * flipNow, v.z);
    if (!showAll && st.focus && st.focus.filter(Boolean).length) st.focus.filter(Boolean).forEach(h => { const p = G.pos(h); add(w(p)); });
    else if (!showAll && st.frame === 'esp') board.parts.find(p => p.ref === 'U1').pins.forEach(pp => add(w(G.pos(pp.hole))));
    else if (!showAll && st.frame === 'off' && st.off && bbMode) {
      const o = offObjs.get(st.off); if (o) { const b = new THREE.Box3().setFromObject(o); add(b.min.clone()); add(b.max.clone()); }
      A.offWires.filter(wr => wr.from.item.id === st.off).forEach(wr => { if (wr.hole) add(G.pos(wr.hole)); if (wr.free) add(new THREE.Vector3(wr.free.x, 0, wr.free.z)); });
      if (pts.length < 2) { add(new THREE.Vector3(-G.W / 2, 0, -G.D / 2)); add(new THREE.Vector3(G.W / 2, 0, G.D / 2)); }
    } else if (!showAll && st.frame === 'off' && st.off) {
      const o = offObjs.get(st.off);
      if (o) { const b = new THREE.Box3().setFromObject(o); if (!b.isEmpty()) { add(b.min.clone()); add(b.max.clone()); } }
      const offDef = board.off.find(x => x.id === st.off);
      const hdrPts = offDef ? offDef.wires.map(wr => board.parts.find(p => p.ref === wr[1][0])?.pins.find(p => p.n === wr[1][1])).filter(Boolean) : [];
      hdrPts.forEach(p => add(w(G.pos(p.hole))));
    } else {
      add(new THREE.Vector3(-G.W / 2, 0, -G.D / 2)); add(new THREE.Vector3(G.W / 2, 0, G.D / 2));
      if (showAll || st.phase === 'Finish') for (const o of offObjs.values()) { const b = new THREE.Box3().setFromObject(o); add(b.min); add(b.max); }
    }
    return pts;
  }
  function frameStep(st, showAll) {
    const pts = worldPointsFor(st, showAll);
    if (!pts.length) pts.push(new THREE.Vector3(-G.W / 2, 0, -G.D / 2), new THREE.Vector3(G.W / 2, 0, G.D / 2));
    const box3 = new THREE.Box3().setFromPoints(pts);
    const c = box3.getCenter(new THREE.Vector3()), size = Math.max(!showAll && st.asm ? 150 : 48, box3.getSize(new THREE.Vector3()).length());
    const tall = !showAll && st.asm ? Math.max(1, 0.95 / camera.aspect) : 1;      // phones: the width is what limits
    const dist = size * 0.47 * tall / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) + 50;
    const dir = (!showAll && st.asm ? (mount?.hasLid ? new THREE.Vector3(0.06, 1, st.asm.lid ? 0.55 : 0.95) : new THREE.Vector3(0.75, 0.8, 1)) : new THREE.Vector3(0.12, 1, 0.62)).normalize();
    const to = c.clone().add(dir.multiplyScalar(dist));
    camAnim = { t0: performance.now(), from: camera.position.clone(), to, tFrom: controls.target.clone(), tTo: c };
  }

  // ---------- loop
  let raf = 0, last = performance.now();
  function loop(now) {
    raf = requestAnimationFrame(loop);
    stepMount(now);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    // flip the board around its long axis
    flip += (flipTo - flip) * Math.min(1, dt * 5);
    boardGroup.rotation.z = flip * Math.PI;
    boardGroup.position.y = Math.sin(flip * Math.PI) * 30;
    if (camAnim) {
      const k = Math.min(1, (now - camAnim.t0) / 750), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      camera.position.lerpVectors(camAnim.from, camAnim.to, e); controls.target.lerpVectors(camAnim.tFrom, camAnim.tTo, e);
      if (k >= 1) camAnim = null;
    }
    const pulse = 0.5 + 0.5 * Math.sin(now / 220);
    if (highlight.part) highlight.part.traverse(m => { if (m.isMesh && m.material?.emissive && !m.userData.hlMat) { m.userData.hlMat = m.material; m.material = m.material.clone(); } if (m.userData.hlMat) { m.material.emissive.setHex(0xf1ab15); m.material.emissiveIntensity = 0.15 + pulse * 0.5; } });
    for (const [, o] of partObjs) if (o !== highlight.part) o.traverse(m => { if (m.userData.hlMat) { m.material.dispose(); m.material = m.userData.hlMat; delete m.userData.hlMat; } });
    wireObjs.forEach(w => { const mt = w.material || w.userData.mat; if (mt?.emissive) { const on = w === highlight.wire; mt.emissive.setHex(on ? 0xf1ab15 : 0x000000); mt.emissiveIntensity = on ? 0.25 + pulse * 0.6 : 0; } });
    marks.children.forEach(m => { if (m.geometry?.type === 'RingGeometry') { const s = 1 + pulse * 0.35; m.scale.set(s, s, s); } });
    if (renderer.getContext?.()?.isContextLost?.()) return;
    controls.update();
    if (mount?.root.visible) { const d = camera.position.distanceTo(controls.target); scene.fog.near = Math.max(900, d * 1.5); scene.fog.far = Math.max(2600, d * 3); }   // a 1.6 m plane is seen from far away
    renderer.render(scene, camera);
  }
  function resize() {
    const r = $('sgStage').getBoundingClientRect();
    renderer.setSize(Math.max(200, r.width), Math.max(200, r.height), false);
    renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    camera.aspect = Math.max(200, r.width) / Math.max(200, r.height);
    // Keep the work clear of the step card: shift the picture left (wide screens) or up (phones)
    const card = $('sgCard').getBoundingClientRect(), W = Math.max(200, r.width), Hh = Math.max(200, r.height);
    if (W > 640) camera.setViewOffset(W, Hh, Math.min(card.width / 2, W * 0.25), 0, W, Hh);
    else camera.setViewOffset(W, Hh, 0, Math.min(card.height / 2, Hh * 0.28), W, Hh);
    camera.updateProjectionMatrix();
  }

  // Tap a hole: rings on every hole that is the same connection (both sides of the board)
  const ringG = new THREE.TorusGeometry(1.9, 0.42, 8, 28).rotateX(Math.PI / 2), ringM = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true });
  let rings = null;
  function beepRings(list) {
    if (rings) { rings.removeFromParent(); rings.dispose(); rings = null; }
    if (!list) return;
    rings = new THREE.InstancedMesh(ringG, ringM, list.length); rings.renderOrder = 20; rings.raycast = () => {}; rings.frustumCulled = false;
    const m = new THREE.Matrix4(); list.forEach((k, i) => { const p = G.pos(k); rings.setMatrixAt(i, m.makeTranslation(p.x, flipTo ? -0.6 : TOP + 0.4, p.z)); });
    boardGroup.add(rings);
  }

  // ---------- tap a pin / part
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let downAt = null;
  renderer.domElement.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const pick = $('sgPick'); beepRings(null);
    if (!finished && steps[idx].asm && mount) {      // name the part that was tapped
      const h = ray.intersectObject(mount.root, true).find(x => x.object.isMesh && isVisible(x.object) && !(x.object.material.opacity < 0.3));
      let o = h?.object, piece = '', part = '';
      while (o && !part) { piece ||= o.userData.pieceName || ''; part = o.userData.partName || o.userData.itemName || ''; o = o.parent; }
      pick.hidden = !(piece || part); pick.innerHTML = [part && `<b>${esc(part)}</b>`, piece && piece !== part && esc(piece)].filter(Boolean).join('<br>');
      return;
    }
    const hits = ray.intersectObjects(boardGroup.children, true).filter(h => h.object.visible && isVisible(h.object));
    if (!hits.length) { pick.hidden = true; return; }
    const hit = hits[0];
    const local = boardGroup.worldToLocal(hit.point.clone());
    let html = '', h = null;
    if (bbMode) h = G.nearest(local.x, local.z);
    else {
      const c = Math.round(local.x / PITCH + (board.cols - 1) / 2), rr = Math.round(local.z / PITCH + (board.rows - 1) / 2) + 1;
      const near = c >= 0 && c < board.cols && rr >= 1 && rr <= board.rows && Math.hypot(local.x - (c - (board.cols - 1) / 2) * PITCH, local.z - (rr - 1 - (board.rows - 1) / 2) * PITCH) < 1.3;
      h = near ? holeName(c, rr) : null;
    }
    const info = h ? A.holes.get(h) : null;
    if (bbMode && h && !info) {
      const p = bbParse(h), net = A.occ.get(h);
      const row = p.t === 'R' ? BB_RAIL_WORDS[p.rail] : `row ${p.r}, ${p.ci < 5 ? 'a–e' : 'f–j'}`;
      const inRow = p.t === 'T' ? bbHoles(p.strip).map(x => A.holes.get(x)).filter(Boolean).map(x => pinWords(x.part, x.pin)) : [];
      html = `<b>${h}</b> · ${row}${net != null && typeof net === 'number' ? `<br>${A.N.netName.get(net) ? `${A.N.netName.get(net)} · ` : ''}${inRow.length ? `joined to ${inRow.join(', ')}` : 'a wire end'}` : inRow.length ? `<br>joined to ${inRow.join(', ')}` : '<br><i>free hole</i>'}`;
      $('sgPick').innerHTML = html; $('sgPick').hidden = false; return;
    }
    if (info) {
      const others = A.links.filter(l => l.a.pin === info.pin || l.b.pin === info.pin).map(l => (l.a.pin === info.pin ? l.b : l.a)).map(x => `${pinWords(x.part, x.pin)} (${x.pin.hole})`);
      const harnessTo = board.off.flatMap(o => o.wires.filter(w => w[1][0] === info.part.ref && w[1][1] === info.pin.n).map(w => `${o.name}: ${w[0]}`));
      const mates = bbMode ? [] : [...A.holes].filter(([k, v]) => k !== h && v.pin.net != null && v.pin.net >= 0 && v.pin.net === info.pin.net).map(([k]) => k);
      if (mates.length) beepRings([h, ...mates]);
      const q = bbMode ? null : parseHole(h), by = q ? [...A.holes].filter(([k, v]) => { const o = parseHole(k); return Math.abs(o.c - q.c) + Math.abs(o.r - q.r) === 1 && v.pin.net !== info.pin.net; }).map(([k]) => k) : [];
      html = `<b>${h}</b> · ${pinWords(info.part, info.pin)}${others.length || harnessTo.length ? `<br>→ ${[...others, ...harnessTo].join('<br>→ ')}` : '<br><i>not connected</i>'}${mates.length ? `<div class="sg-beep"><b>Meter on beep, power off</b><br>Beeps with: ${mates.join(', ')}${by.length ? `<br>Silent with its neighbors: ${by.join(', ')}` : ''}</div>` : ''}`;
    } else if (hit.object.userData.part) {
      const part = board.parts.find(p => p.ref === hit.object.userData.part);
      html = `<b>${part.ref}</b> · ${esc(part.kind === 'male' ? part.title : part.label)}<br>holes ${part.pins[0].hole}–${part.pins[part.pins.length - 1].hole}`;
    } else if (bbMode) { pick.hidden = true; return;
    } else if (h) html = `<b>${h}</b> · free hole`;
    if (!html) { pick.hidden = true; return; }
    pick.innerHTML = html; pick.hidden = false;
  });
  const isVisible = o => { while (o) { if (!o.visible) return false; o = o.parent; } return true; };

  // ---------- step list
  function renderList() {
    const panel = $('sgListPanel'); if (panel.hidden) return;
    let phase = '', html = '';
    steps.forEach((s, i) => {
      if (s.phase !== phase) { phase = s.phase; html += `<div class="sg-lp-phase">${esc(phase)}</div>`; }
      html += `<button type="button" class="sg-lp-step${i === idx ? ' on' : ''}${i < idx ? ' done' : ''}" data-step="${i}"><span>${i + 1}</span>${s.title.replace(/<[^>]+>/g, '')}</button>`;
    });
    panel.innerHTML = html;
    panel.querySelector('.on')?.scrollIntoView({ block: 'center' });
  }
  $('sgList').onclick = () => { const p = $('sgListPanel'); p.hidden = !p.hidden; renderList(); };
  $('sgListPanel').onclick = e => { const b = e.target.closest('[data-step]'); if (!b) return; idx = +b.dataset.step; finished = false; $('sgListPanel').hidden = true; apply(); };

  // ---------- controls
  const go = d => {
    if (finished) { finished = false; apply(); return; }
    if (d > 0 && idx === steps.length - 1) { if (steps[idx].asm) { hide(); if (typeof UI !== 'undefined') UI.toast(`${board.title}: finished`, 2600, { icon: 'check' }); return; } finished = true; apply(); return; }
    idx = Math.max(0, Math.min(steps.length - 1, idx + d)); $('sgPick').hidden = true; apply();
  };
  $('sgNext').onclick = () => go(1); $('sgBack').onclick = () => go(-1);
  $('sgFlip').onclick = () => { flipTo = flipTo ? 0 : 1; syncLabels(); frameStep(steps[idx], finished); };
  $('sgDone').onclick = () => { finished = !finished; apply(); };
  $('sgClose').onclick = () => hide();
  root.querySelectorAll('[data-board]').forEach(b => b.onclick = () => { if (b.dataset.board === boardKey) return; boardKey = b.dataset.board; finished = false; build(); idx = Math.min(loadState()[progKey()] || 0, steps.length - 1); apply(); });
  root.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { if (b.dataset.mode === mode && (mode === 'bb') === bbMode) return; mode = b.dataset.mode; saveState({ mode }); finished = false; $('sgPick').hidden = true; build(); idx = Math.min(loadState()[progKey()] || 0, steps.length - 1); apply(); });
  root.querySelectorAll('[data-led]').forEach(b => b.onclick = () => { led = b.dataset.led; saveState({ led }); const keep = idx; build(); idx = keep; apply(); });
  root.querySelectorAll('[data-e32]').forEach(b => b.onclick = () => { e32 = b.dataset.e32; saveState({ e32 }); const keep = idx; build(); idx = keep; apply(); });
  root.querySelectorAll('[data-gap]').forEach(b => b.onclick = () => { espGap = +b.dataset.gap; saveState({ espGap }); const keep = idx; build(); idx = keep; apply(); });
  const onKey = e => {
    if (root.hidden || e.target.closest?.('input, textarea')) return;
    if (e.key === 'ArrowRight') { go(1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { go(-1); e.preventDefault(); }
    else if (e.key === 'Escape') { e.stopImmediatePropagation(); hide(); }
    else if ((e.key === 'f' || e.key === 'F') && !bbMode) $('sgFlip').click();
  };
  document.addEventListener('keydown', onKey, true);
  const ro = new ResizeObserver(resize); ro.observe($('sgStage'));

  function show(which, c = 'quad', m = null) {
    if (m && m !== mode) { mode = m; saveState({ mode }); if (board && boardKey === which) build(); }
    if (c !== craft) { craft = c; if (board && boardKey === which) build(); }
    root.hidden = false; document.body.classList.add('modal-open', 'sg-open');
    if (which !== boardKey || !board) { boardKey = which; build(); }
    idx = Math.min(loadState()[progKey()] || 0, steps.length - 1); finished = false;
    resize();
    camera.position.set(0, 260, 200); controls.target.set(0, 0, 0);
    apply();
    last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  }
  function hide() {
    root.hidden = true; cancelAnimationFrame(raf); raf = 0;
    document.body.classList.remove('sg-open');
    if (!document.querySelector('.p3d-modal:not([hidden]), .modal-backdrop, .proj-drawer-back.open')) document.body.classList.remove('modal-open');
  }
  window.__solder = { get A() { return A; }, get steps() { return steps; }, get board() { return board; }, get bb() { return bbMode; }, go: i => { idx = i; finished = false; apply(); }, get idx() { return idx; } };
  return { show, hide };
}

// For tests: analyse every board without any 3D
export function checkLayouts(gap = 9, led = 'cc') {
  const row = (name, A) => ({ board: name, problems: A.problems, wires: A.links.length, connections: A.connections });
  return [...[txBoard(gap), rxBoard(), fcBoard(gap), planeFcBoard(gap), planeFcBoard(gap, true)].map(b => row(b.template === 'hxq400fc' ? 'pfc-q400' : b.key, analyse(withLed(normBoard(b), led)))),
    ...[bbTxBoard(gap), bbRxBoard()].map(b => row(`bb-${b.key}`, bbAnalyse(withLed(b, led)))),
    ...['l', 'r'].flatMap(d => [...LORA_KEYS.map(k => row(`${k}-${d}`, analyse(withLed(normBoard(loraBoard(KIT, k, gap, d)), led)))),
      ...['lsend', 'llisten'].map(k => row(`bb-${k}-${d}`, bbAnalyse(withLed(loraBreadboard(KIT, k, gap, d), led))))])];
}

// The finished board as one model (mm, board centre = origin, row 1 towards -z), for the
// 3D inspector and the "into the case / onto the frame" steps. Same parts, same holes.
export function boardAssembly(key, { gap = loadState().espGap || 9, led = loadState().led === 'ca' ? 'ca' : 'cc' } = {}) {
  const make = { tx: txBoard, fc: fcBoard, pfc: planeFcBoard, rx: rxBoard }[key];
  const board = withLed(normBoard(make ? make(gap) : loraBoard(KIT, key, gap, loadState().e32 === 'r' ? 'r' : 'l')), led), A = analyse(board), G = boardGeom(board), g = new THREE.Group();
  board.parts.forEach(p => { if (p.kind === 'res' || p.kind === 'ceramic') p.value = A.N.byLabel.get(p.ref)?.props.value || ''; });
  const name = (o, n) => { o.userData.pieceName = n; g.add(o); return o; };
  name(buildBoardMesh(board, G), `Perfboard ${board.size}`);
  for (const part of board.parts) {
    const o = partModel(part, G);
    if (o.userData.label) o.remove(o.userData.label);
    name(o, part.kind === 'male' ? `${part.ref} header: ${part.title}` : part.kind === 'socket' ? `Socket for the ${part.short}` : /esp32|nano/.test(part.kind) ? 'Sockets for the module' : part.kind === 'res' ? `${part.ref}: ${part.value}Ω resistor` : part.kind === 'elco' ? `${part.ref}: ${part.uf} µF capacitor` : part.kind === 'npn' ? 'Q1: buzzer transistor' : part.kind === 'rgb' ? 'Status light' : part.kind === 'buzzer' ? 'Buzzer' : part.ref);
  }
  const u1 = board.parts.find(p => p.ref === 'U1');
  name(u1.kind === 'esp32' ? espModule(u1, G, gap) : nanoModule(u1, G), u1.kind === 'esp32' ? 'ESP32 DevKit' : 'Arduino Nano');
  board.parts.filter(p => p.kind === 'socket').forEach(p => name(sensorModule(p, G), p.short === 'IMU' ? 'IMU (MPU-6050)' : p.mod === 'e32' ? 'E32 LoRa module + antenna' : 'Barometer (BMP280)'));
  const plug = (ref, n) => { const pin = board.parts.find(p => p.ref === ref)?.pins.find(p => p.n === n); return pin ? G.pos(pin.hole).setY(TOP + 8) : null; };
  const at = ref => { const P = board.parts.find(p => p.ref === ref).pins.map(p => G.pos(p.hole)); return P.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / P.length); };
  return { obj: g, board, G, plug, at };
}
// Materials here are shared by every part: a model that fades or highlights parts needs its own
export function ownMaterials(root) {
  const m = new Map(), own = x => { if (!m.has(x)) m.set(x, x.clone()); return m.get(x); };
  root.traverse(o => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material); });
  return root;
}
export { WIRE_COLOURS, tube, textSprite, canvasTex, espModule };

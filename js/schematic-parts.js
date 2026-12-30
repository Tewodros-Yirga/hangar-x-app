// Schematic parts library: components with named pins, drawn as SVG.
// Grid: positions are in grid units (1 unit = 10 px on the sheet).
// Pin = { id, name, x, y, dir } where (x, y) is the wire end point relative to
// the part's top-left corner and dir is the way the pin points out ('l','r','u','d').
// Pin names follow the labels printed on common boards and modules. Layouts and
// order vary between makers: always check against the exact board you buy.

const S = 2;                                  // pin spacing (grid units)
const CH_PIN = 0.56, CH_TITLE = 0.8, CH_NOTE = 0.62;   // approx. character widths (grid units)
const even = v => Math.ceil(v / 2) * 2;

// Rectangular block with pins on any side, sized from its pin names, title and note.
// The title gets its own band (top; bottom if there are top pins; centre if both),
// so it never sits on top of pin labels. Duplicate names get unique ids (GND, GND_2…).
function block(spec, title = '', note = '') {
  const { left = [], right = [], top = [], bottom = [], w = 0, minH = 0 } = spec;
  const nm = n => typeof n === 'object' ? n.name : n;
  const len = list => Math.max(0, ...list.map(n => String(nm(n)).length));
  const notes = String(note || '').split('\n').map(t => t.trim()).filter(Boolean).slice(0, 3);
  const textW = Math.max(Math.min(32, String(title).length) * CH_TITLE, ...notes.map(n => Math.min(48, n.length) * CH_NOTE));
  const textH = 1.6 + notes.length * 1.4;
  const sideL = left.length ? len(left) * CH_PIN + 1.2 : 0, sideR = right.length ? len(right) * CH_PIN + 1.2 : 0;
  const bandT = top.length ? len(top) * CH_PIN + 1.4 : 0, bandB = bottom.length ? len(bottom) * CH_PIN + 1.4 : 0;
  const place = !top.length ? 'top' : !bottom.length ? 'bottom' : 'centre';
  const rows = Math.max(left.length, right.length), cols = Math.max(top.length, bottom.length);
  const colStart = Math.max(2, Math.ceil(sideL) + 1), colEnd = Math.max(1, Math.ceil(sideR));
  const rowStart = place === 'top' ? Math.max(2, Math.ceil(textH + 0.6)) : Math.max(2, Math.ceil(bandT) + (rows ? 1 : 0));
  const width = even(Math.max(10, w, colStart + Math.max(0, cols - 1) * S + 1 + colEnd,
    (place === 'centre' ? sideL + sideR : 0) + textW + 2, sideL + sideR + 2));
  const rowsEnd = rows ? rowStart + (rows - 1) * S + 1 : 0;
  const height = even(Math.max(4, minH,
    place === 'top' ? Math.max(rowsEnd + 1, textH + 1.4 + bandB) : 0,
    place === 'bottom' ? Math.max(rowsEnd + textH + 1, bandT + textH + 1) : 0,
    place === 'centre' ? Math.max(rowsEnd + 1, bandT + bandB + textH + 1) : 0));
  const pins = [], seen = {};
  const id = n => { if (typeof n === 'object') return n.id; const base = String(n).replace(/\s+/g, '_'); seen[base] = (seen[base] || 0) + 1; return seen[base] > 1 ? `${base}_${seen[base]}` : base; };
  left.forEach((n, i) => n && pins.push({ id: id(n), name: nm(n), x: -1, y: rowStart + i * S, dir: 'l' }));
  right.forEach((n, i) => n && pins.push({ id: id(n), name: nm(n), x: width + 1, y: rowStart + i * S, dir: 'r' }));
  top.forEach((n, i) => n && pins.push({ id: id(n), name: nm(n), x: colStart + i * S, y: -1, dir: 'u' }));
  bottom.forEach((n, i) => n && pins.push({ id: id(n), name: nm(n), x: colStart + i * S, y: height + 1, dir: 'd' }));
  // y of the first text line's centre
  const ty = place === 'top' ? 1.4 : place === 'bottom' ? height - textH + 0.6 : bandT + (height - bandT - bandB - textH) / 2 + 0.8;
  return { w: width, h: height, pins, text: { x: width / 2, y: ty, title: String(title), notes } };
}

// Two-terminal symbols (resistor, LED, diode, capacitor, switch, fuse…): pins left/right
const twoPin = (a = '1', b = '2') => ({ w: 6, h: 2, pins: [{ id: a, name: a, x: -1, y: 1, dir: 'l' }, { id: b, name: b, x: 7, y: 1, dir: 'r' }], symbol: true });
const range = (prefix, a, b) => Array.from({ length: b - a + 1 }, (_, i) => `${prefix}${a + i}`);
const part = (cat, label, def, defaults = {}) => ({ cat, label, defaults: { label, ...defaults }, ...def });
const B = (cat, label, spec, defaults = {}) => ({ cat, label, defaults: { label, ...defaults }, spec });
const threePin = (cat, label, names, defaults) => B(cat, label, { left: names, w: 8 }, defaults);

export const LIBRARY = {
  // ================= Boards =================
  arduino_uno: B('Boards', 'Arduino UNO', { left: ['0','1','2','3','4','5','6','7','8','9','10','11','12','13','GND','AREF','SDA','SCL'],
    right: ['A5','A4','A3','A2','A1','A0','Vin','GND','GND','5V','3.3V','RST','IOREF'], w: 16 }),
  arduino_nano: B('Boards', 'Arduino Nano', { left: ['D13','3V3','REF','A0','A1','A2','A3','A4','A5','A6','A7','5V','RST','GND','VIN'],
    right: ['D12','D11','D10','D9','D8','D7','D6','D5','D4','D3','D2','GND','RST','RX0','TX1'] }),
  arduino_mega: B('Boards', 'Arduino Mega 2560', { left: [...range('D', 0, 21)],
    right: [...range('A', 0, 15), 'Vin', 'GND', 'GND', '5V', '3.3V', 'AREF'],
    top: range('D', 22, 37), bottom: range('D', 38, 53) }),
  arduino_promini: B('Boards', 'Arduino Pro Mini', { left: ['TXO','RXI','RST','GND','2','3','4','5','6','7','8','9'],
    right: ['RAW','GND','RST','VCC','A3','A2','A1','A0','13','12','11','10'], bottom: ['A4/SDA','A5/SCL'] }),
  esp32: B('Boards', 'ESP32 DevKit (30-pin)', { left: ['EN','VP/36','VN/39','34','35','32','33','25','26','27','14','12','13','GND','VIN'],
    right: ['23','22','TX0','RX0','21','19','18','5','17','16','4','2','15','GND','3V3'] }, { label: 'ESP32 DevKit' }),
  esp32cam: B('Boards', 'ESP32-CAM', { left: ['5V','GND','IO12','IO13','IO15','IO14','IO2','IO4'], right: ['3V3','IO16','IO0','GND','VCC','U0R','U0T','GND'] }),
  esp8266: B('Boards', 'ESP8266 NodeMCU', { left: ['A0','RSV','RSV','SD3','SD2','SD1','CMD','SD0','CLK','GND','3V3','EN','RST','GND','Vin'],
    right: ['D0','D1','D2','D3','D4','3V3','GND','D5','D6','D7','D8','RX','TX','GND','3V3'] }, { label: 'NodeMCU ESP8266' }),
  pico: B('Boards', 'Raspberry Pi Pico', { left: ['GP0','GP1','GND','GP2','GP3','GP4','GP5','GND','GP6','GP7','GP8','GP9','GND','GP10','GP11','GP12','GP13','GND','GP14','GP15'],
    right: ['VBUS','VSYS','GND','3V3_EN','3V3','ADC_VREF','GP28','AGND','GP27','GP26','RUN','GP22','GND','GP21','GP20','GP19','GP18','GND','GP17','GP16'] }),
  bluepill: B('Boards', 'STM32 Blue Pill', { left: ['B12','B13','B14','B15','A8','A9','A10','A11','A12','A15','B3','B4','B5','B6','B7','B8','B9','5V','GND','3V3'],
    right: ['VB','C13','C14','C15','A0','A1','A2','A3','A4','A5','A6','A7','B0','B1','B10','B11','R','3V3','GND','GND'] }),

  // ================= Sensors =================
  mpu6050: B('Sensors', 'GY-521 MPU-6050 (IMU)', { top: ['VCC','GND','SCL','SDA','XDA','XCL','AD0','INT'], minH: 5 }, { label: 'MPU-6050' }),
  mpu9250: B('Sensors', 'GY-9250 MPU-9250 (9-axis)', { top: ['VCC','GND','SCL','SDA','EDA','ECL','AD0','INT','NCS','FSYNC'] }, { label: 'MPU-9250' }),
  gy87: B('Sensors', 'GY-87 10-DOF (IMU+compass+baro)', { top: ['VCC_IN','3.3V','GND','SCL','SDA','FSYNC','INTA','DRDY'] }, { label: 'GY-87' }),
  gy271: B('Sensors', 'GY-271 compass (HMC/QMC5883L)', { top: ['VCC','GND','SCL','SDA','DRDY'] }, { label: 'GY-271' }),
  bmp280: B('Sensors', 'GY-BMP280 barometer', { top: ['VCC','GND','SCL','SDA','CSB','SDO'] }, { label: 'BMP280' }),
  bmp180: B('Sensors', 'GY-68 BMP180 barometer', { top: ['VIN','GND','SCL','SDA'] }, { label: 'BMP180' }),
  hcsr04: B('Sensors', 'HC-SR04 ultrasonic', { top: ['VCC','Trig','Echo','GND'] }, { label: 'HC-SR04' }),
  ina219: B('Sensors', 'INA219 current/voltage (I²C)', { left: ['VIN+','VIN-'], right: ['VCC','GND','SCL','SDA'] }, { label: 'INA219' }),
  acs712: B('Sensors', 'ACS712 current sensor', { left: ['IP+','IP-'], right: ['VCC','OUT','GND'] }, { label: 'ACS712' }),
  voltsensor: B('Sensors', 'Voltage sensor (0–25 V)', { left: ['VCC','GND'], right: ['S','+','-'] }, { label: 'Voltage sensor' }),
  gps: B('Sensors', 'GPS NEO-6M (GY-NEO6MV2)', { left: ['VCC','RX','TX','GND'] }, { label: 'GPS NEO-6M' }),
  gpsm8n: B('Sensors', 'GPS M8N with compass', { left: ['VCC','GND','TX','RX','SDA','SCL'] }, { label: 'GPS M8N' }),

  // ================= Displays & storage =================
  rc522: B('Sensors', 'RC522 tag reader (13.56 MHz)', { bottom: ['SDA','SCK','MOSI','MISO','IRQ','GND','RST','3.3V'], minH: 6 }, { label: 'RC522' }),
  finger: B('Sensors', 'Fingerprint sensor (R307 / AS608)', { bottom: ['3V3','GND','TX','RX'], minH: 6 }, { label: 'Fingerprint' }),
  oled: B('Displays', 'OLED 0.96" (I²C)', { top: ['GND','VCC','SCL','SDA'], minH: 6 }, { label: 'OLED I²C' }),
  oledspi: B('Displays', 'OLED 0.96" (SPI, 7-pin)', { top: ['GND','VCC','D0','D1','RES','DC','CS'], minH: 6 }, { label: 'OLED SPI' }),
  tft7735: B('Displays', 'TFT 1.8" ST7735 (SPI)', { top: ['LED','SCK','SDA','A0','RESET','CS','GND','VCC'], minH: 8 }, { label: 'TFT ST7735' }),
  lcd1602: B('Displays', 'LCD 16×2 with I²C backpack', { left: ['GND','VCC','SDA','SCL'] }, { label: 'LCD 1602 I²C' }),
  sdcard: B('Displays', 'Micro SD card module', { left: ['GND','VCC','MISO','MOSI','SCK','CS'] }, { label: 'SD card' }),

  // ================= Wireless & radio =================
  hc05: B('Wireless', 'HC-05 Bluetooth', { left: ['STATE','RXD','TXD','GND','VCC','EN'] }, { label: 'HC-05 Bluetooth' }),
  hc06: B('Wireless', 'HC-06 Bluetooth', { left: ['VCC','GND','TXD','RXD'] }, { label: 'HC-06 Bluetooth' }),
  esp01: B('Wireless', 'ESP-01 WiFi (ESP8266)', { left: ['GND','GPIO2','GPIO0','RXD'], right: ['TXD','CH_PD','RST','VCC'] }, { label: 'ESP-01 WiFi' }),
  nrf24: B('Wireless', 'nRF24L01 2.4 GHz radio', { left: ['GND','VCC','CE','CSN','SCK','MOSI','MISO','IRQ'] }, { label: 'nRF24L01' }),
  e32: B('Wireless', 'EBYTE E32 LoRa radio (UART, 868/915 MHz)', { left: ['M0','M1','RXD','TXD','AUX','VCC','GND'] }, { label: 'E32-900T20D' }),
  hc12: B('Wireless', 'HC-12 433 MHz radio', { left: ['VCC','GND','RXD','TXD','SET'] }, { label: 'HC-12' }),

  // ================= RC & flight =================
  receiver: B('RC & flight', 'RC receiver (6 ch, generic)', { bottom: ['CH1','CH2','CH3','CH4','CH5','CH6'], left: ['+5V','GND'], minH: 6 }, { label: 'Receiver' }),
  fsia6b: B('RC & flight', 'FlySky FS-iA6B receiver', { bottom: ['CH1','CH2','CH3','CH4','CH5','CH6'], left: ['VCC','GND'], right: ['i-BUS','SENS'], minH: 6 }, { label: 'FS-iA6B' }),
  kk2: B('RC & flight', 'KK2.0 / KK2.1 flight controller', { left: ['AIL','ELE','THR','RUD','AUX','+5V','GND'], right: ['M1','M2','M3','M4','M5','M6','M7','M8'] }, { label: 'KK2 flight board' }),
  fcf4: B('RC & flight', 'F4 flight controller (generic)', { left: ['BAT+','GND','5V','RX1','TX1','RX2','TX2','SBUS'], right: ['M1','M2','M3','M4','LED','BZ+','BZ-','VTX'], top: ['CAM','VID'] }, { label: 'F4 flight controller' }),
  fpvcam: B('RC & flight', 'FPV camera', { left: ['VCC','GND','VIDEO'] }, { label: 'FPV camera' }),
  vtx: B('RC & flight', 'Video transmitter (VTX)', { left: ['VIN','GND','VIDEO'] }, { label: 'VTX 5.8 GHz' }),

  // ================= Input =================
  joystick: B('Input', 'Joystick module (KY-023)', { left: ['GND','+5V','VRx','VRy','SW'] }, { label: 'Joystick' }),
  gimbal: B('Input', 'Stick pot / gimbal (3.3 V)', { left: ['GND','3.3V','VRx','VRy','SW'] }, { label: 'Stick (3.3V)' }),
  thumbstick: B('Input', '2-axis thumbstick, 2 pots (RJ1313T, no button)', { left: ['X1 GND','X2 OUT','X3 3V3'], right: ['Y1 GND','Y2 OUT','Y3 3V3'] }, { label: 'Thumbstick 5k' }),
  pot: threePin('Input', 'Potentiometer', ['1','W','3'], { label: 'RV1', value: '10k' }),
  button: part('Input', 'Push button', twoPin(), { label: 'SW', value: '' }),
  switch: part('Input', 'Switch', twoPin(), { label: 'SW1', value: '' }),
  switch3: threePin('Input', '3-position switch (ON-OFF-ON)', ['A','COM','B'], { label: 'SW1', value: '' }),

  // ================= Power & batteries =================
  lipo1s: B('Power', 'LiPo 1S 3.7 V', { right: ['+','-'], minH: 5, w: 18 }, { label: 'LiPo 1S 3.7V', note: '1200 mAh' }),
  lipo2s: B('Power', 'LiPo 2S 7.4 V', { right: ['+','-'], minH: 5, w: 18 }, { label: 'LiPo 2S 7.4V', note: '1500 mAh' }),
  lipo: B('Power', 'LiPo 3S 11.1 V', { right: ['+','-'], minH: 5, w: 26 }, { label: 'LiPo 3S 11.1V', note: '2200 mAh, 20C or higher' }),
  lipo4s: B('Power', 'LiPo 4S 14.8 V', { right: ['+','-'], minH: 5, w: 18 }, { label: 'LiPo 4S 14.8V', note: '1500 mAh' }),
  lipo6s: B('Power', 'LiPo 6S 22.2 V', { right: ['+','-'], minH: 5, w: 18 }, { label: 'LiPo 6S 22.2V', note: '1300 mAh' }),
  li18650: B('Power', 'Li-ion 18650 cell', { right: ['+','-'], minH: 5 }, { label: '18650 3.7V' }),
  bat9v: B('Power', '9 V battery', { right: ['+','-'], minH: 5 }, { label: '9V battery' }),
  aapack: B('Power', 'AA battery pack', { right: ['+','-'], minH: 5 }, { label: '4×AA 6V' }),
  balance3s: B('Power', 'LiPo balance lead (3S)', { left: ['GND','1S','2S','3S'] }, { label: 'Balance lead 3S' }),
  lipoalarm: B('Power', 'LiPo voltage alarm', { left: ['GND','1S','2S','3S','4S'] }, { label: 'LiPo alarm' }),
  xt60: B('Power', 'Battery connector (XT60)', { left: [{ id: 'in+', name: '+' }, { id: 'in-', name: '-' }], right: [{ id: 'out+', name: '+' }, { id: 'out-', name: '-' }] }, { label: 'XT60' }),
  pdb: B('Power', 'Power distribution board', { left: ['BAT+','BAT-'], right: ['1+','1-','2+','2-','3+','3-','4+','4-'] }, { label: 'PDB' }),
  powermod: B('Power', 'Power module (V/I sense)', { left: ['BAT+','BAT-'], right: ['OUT+','OUT-','5V','GND','CURR','VOLT'] }, { label: 'Power module' }),
  bec: B('Power', 'BEC / regulator module', { left: ['IN+','IN-'], right: ['OUT+','OUT-'] }, { label: '5V BEC' }),
  lm2596: B('Power', 'LM2596 buck (step-down)', { left: ['IN+','IN-'], right: ['OUT+','OUT-'] }, { label: 'LM2596 buck' }),
  mt3608: B('Power', 'MT3608 boost (step-up)', { left: ['VIN+','VIN-'], right: ['VOUT+','VOUT-'] }, { label: 'MT3608 boost' }),
  ams1117: threePin('Power', 'AMS1117 3.3 V regulator', ['VIN','GND','VOUT'], { label: 'AMS1117-3.3' }),
  lm7805: threePin('Power', '7805 5 V regulator', ['IN','GND','OUT'], { label: '7805' }),
  tp4056: B('Power', 'TP4056 LiPo charger', { left: ['B+','B-'], right: ['OUT+','OUT-'], top: ['USB'] }, { label: 'TP4056 charger' }),

  // ================= Motors & drivers =================
  esc: B('Motors', 'ESC (speed controller)', { left: ['SIG','5V','GND'], right: ['A','B','C'], top: ['+','-'], minH: 8, w: 20 }, { label: 'ESC', note: '' }),
  esc4in1: B('Motors', '4-in-1 ESC', { left: ['S1','S2','S3','S4','GND','CURR','BAT+','BAT-'], right: ['M1A','M1B','M1C','M2A','M2B','M2C','M3A','M3B','M3C','M4A','M4B','M4C'] }, { label: '4-in-1 ESC' }),
  motor: part('Motors', 'Brushless motor', { w: 6, h: 6, round: true, pins: [{ id: 'A', name: 'A', x: -1, y: 1, dir: 'l' }, { id: 'B', name: 'B', x: -1, y: 3, dir: 'l' }, { id: 'C', name: 'C', x: -1, y: 5, dir: 'l' }] }, { label: 'M1', spin: 'cw' }),
  dcmotor: part('Motors', 'DC motor', { w: 6, h: 6, round: true, pins: [{ id: '+', name: '+', x: -1, y: 2, dir: 'l' }, { id: '-', name: '-', x: -1, y: 4, dir: 'l' }] }, { label: 'M', spin: 'cw' }),
  stepper: B('Motors', 'Stepper motor (bipolar)', { left: ['A+','A-','B+','B-'] }, { label: 'Stepper' }),
  servo: B('Motors', 'Servo', { left: ['SIG','+','-'], w: 14 }, { label: 'Servo' }),
  a4988: B('Motors', 'A4988 stepper driver', { left: ['EN','MS1','MS2','MS3','RST','SLP','STEP','DIR'], right: ['VMOT','GND','2B','2A','1A','1B','VDD','GND'] }, { label: 'A4988' }),
  l298n: B('Motors', 'L298N motor driver', { left: ['IN1','IN2','IN3','IN4','ENA','ENB'], right: ['OUT1','OUT2','OUT3','OUT4'], top: ['+12V','GND','+5V'] }, { label: 'L298N' }),
  pca9685: B('Motors', 'PCA9685 16-ch servo driver', { left: ['GND','OE','SCL','SDA','VCC','V+'], right: range('PWM', 0, 15) }, { label: 'PCA9685' }),
  relay: B('Motors', 'Relay module (1 ch)', { left: ['VCC','GND','IN'], right: ['COM','NO','NC'] }, { label: 'Relay' }),

  // ================= Passives & discrete =================
  resistor:  part('Passives', 'Resistor', twoPin(), { label: 'R1', value: '1k' }),
  capacitor: part('Passives', 'Capacitor', twoPin(), { label: 'C1', value: '100nF' }),
  ecap:      part('Passives', 'Electrolytic capacitor', twoPin('+', '-'), { label: 'C1', value: '470µF' }),
  inductor:  part('Passives', 'Inductor', twoPin(), { label: 'L1', value: '10µH' }),
  fuse:      part('Passives', 'Fuse', twoPin(), { label: 'F1', value: '5A' }),
  crystal:   part('Passives', 'Crystal', twoPin(), { label: 'Y1', value: '16MHz' }),
  diode:     part('Passives', 'Diode', twoPin('A', 'K'), { label: 'D1', value: '1N4001' }),
  led:       part('Passives', 'LED', twoPin('A', 'K'), { label: 'LED', value: '' }),
  rgbled:    B('Passives', 'RGB LED (common cathode)', { left: ['R','GND','G','B'] }, { label: 'RGB LED' }),
  npn:       threePin('Passives', 'NPN transistor', ['B','C','E'], { label: 'Q1', value: '2N2222' }),
  mosfet:    threePin('Passives', 'N-channel MOSFET', ['G','D','S'], { label: 'Q1', value: 'IRLZ44N' }),
  buzzer:    B('Passives', 'Buzzer', { left: ['+','-'] }, { label: 'Buzzer' }),

  // ================= Connectors =================
  xt30: B('Connectors', 'XT30 connector', { left: ['+','-'], right: ['+','-'] }, { label: 'XT30' }),
  jst: B('Connectors', 'JST-PH 2-pin', { left: ['+','-'], right: ['+','-'] }, { label: 'JST-PH' }),
  servohdr: B('Connectors', 'Servo header (3-pin)', { left: ['S','+','-'] }, { label: 'Servo plug' }),
  usb: B('Connectors', 'USB (power)', { right: ['5V','D-','D+','GND'] }, { label: 'USB' }),
  header: B('Connectors', 'Pin header (6-pin)', { left: ['1','2','3','4','5','6'] }, { label: 'J1' }),

  // ================= Custom =================
  custom: { cat: 'Custom', label: 'Custom block', defaults: { label: 'Module', left: 'IN1, IN2, GND', right: 'OUT1, OUT2, VCC' }, custom: true },
};

// Geometry of a part. Blocks are sized from the part's own name and note, so a
// renamed part never overflows its box. Custom blocks also take their pins from props.
const memo = new Map();
export function shapeOf(part) {
  const def = LIBRARY[part.kind];
  if (!def) return { w: 8, h: 4, pins: [] };
  if (!def.spec && !def.custom) return def;
  const pr = part.props || {};
  const title = pr.label ?? def.defaults.label, note = pr.note ?? def.defaults.note ?? '';
  const list = t => String(t || '').split(',').map(x => x.trim()).filter(Boolean).slice(0, 40);
  const spec = def.custom ? { left: list(pr.left), right: list(pr.right) } : def.spec;
  const key = `${part.kind}|${title}|${note}|${def.custom ? pr.left + '|' + pr.right : ''}`;
  let sh = memo.get(key);
  if (!sh) { sh = block(spec, title, note); memo.set(key, sh); if (memo.size > 2000) memo.clear(); }
  return sh;
}

// Rotate a point (grid units, relative to top-left) by the part's rotation about its centre
export function rotatePoint(x, y, w, h, rot) {
  const cx = w / 2, cy = h / 2, dx = x - cx, dy = y - cy;
  switch (((rot % 360) + 360) % 360) {
    case 90: return [cx - dy, cy + dx];
    case 180: return [cx - dx, cy - dy];
    case 270: return [cx + dy, cy - dx];
    default: return [x, y];
  }
}
const DIRS = ['u', 'r', 'd', 'l'];
export function rotateDir(dir, rot) { return DIRS[((DIRS.indexOf(dir) + Math.round(rot / 90)) % 4 + 4) % 4]; }   // negative rotations too

// World position (grid units) and direction of a pin
export function pinWorld(part, pinId) {
  const sh = shapeOf(part);
  const pin = sh.pins.find(p => p.id === pinId) || sh.pins.find(p => p.id === String(pinId).replace(/^(\D+?)(\d)$/, '$1_$2'));
  if (!pin) return null;
  const [x, y] = rotatePoint(pin.x, pin.y, sh.w, sh.h, part.rot || 0);
  return { x: part.x + x, y: part.y + y, dir: rotateDir(pin.dir, part.rot || 0), name: pin.name };
}

// ---------- Wire types (colours follow common practice and the old schematic) ----------
export const WIRE_TYPES = {
  power:  { label: 'Power +', color: '#e53935' },
  ground: { label: 'Ground', color: '#222222' },
  signal: { label: 'Signal / PWM', color: '#f1ab15' },
  sda:    { label: 'I²C SDA', color: '#8e6bd6' },
  scl:    { label: 'I²C SCL', color: '#38b6d8' },
  sense:  { label: 'Sense / analog', color: '#e86bd0' },
  motor:  { label: 'Motor phase', color: '#3a3a3a' },
  data:   { label: 'Data / serial', color: '#2fa05a' },
};

// ---------- Templates ----------
let n = 0;
const id = p => `${p}${Date.now().toString(36)}${(n++).toString(36)}`;
const P = (kind, x, y, props = {}, rot = 0) => ({ id: id('c'), kind, x, y, rot, props: { ...LIBRARY[kind].defaults, ...props } });
const W = (a, ap, b, bp, type = 'signal', current = 'low') => ({ id: id('w'), a: { part: a.id, pin: ap }, b: { part: b.id, pin: bp }, type, current });
// Buzzer driver: an active buzzer draws ~25-30 mA, more than a GPIO should supply for
// long, so an NPN transistor switches it: GPIO -> 1k -> base, emitter -> GND,
// collector -> buzzer -, buzzer + -> the supply. Pin HIGH = buzzer on (same as before).
// Adds the transistor and its resistor to parts; returns the wires.
function buzzerDriver(parts, buz, io, ioPin, sup, supPin, gnd, gndPin) {
  const used = parts.map(p => /^R(\d+)$/.exec(p.props.label || '')).filter(Boolean).map(m => +m[1]);
  const rn = (used.length ? Math.max(...used) : 0) + 1;
  const q = placeFree(parts, P('npn', 0, 0, { label: 'Q1', value: 'S8050 / 2N2222' }), buz.x + 18, buz.y);
  parts.push(q);
  const r = placeFree(parts, P('resistor', 0, 0, { label: `R${rn}`, value: '1k' }), q.x - 4, q.y - 4);
  parts.push(r);
  return [W(buz, '-', q, 'C'), W(buz, '+', sup, supPin, 'power'), W(q, 'E', gnd, gndPin, 'ground'),
          W(q, 'B', r, '1'), W(r, '2', io, ioPin)];
}
// Puts a new part at the free spot nearest (tx, ty): not on another part (1 square of
// air around it), not on any pin's way out, clear of the legend, title block and notes,
// and with room for its own pins' way out.
function partBox(p) {
  const sh = shapeOf(p), swap = (p.rot || 0) % 180 !== 0, w = swap ? sh.h : sh.w, h = swap ? sh.w : sh.h;
  const cx = p.x + sh.w / 2, cy = p.y + sh.h / 2;
  return [Math.ceil(cx - w / 2), Math.ceil(cy - h / 2), Math.floor(cx + w / 2), Math.floor(cy + h / 2)];
}
function pinExits(p, k0 = 0) {
  const out = [];
  for (const pin of shapeOf(p).pins) {
    const t = pinWorld(p, pin.id), st = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] }[t.dir];
    for (let k = k0; k <= 3; k++) out.push([t.x + st[0] * k, t.y + st[1] * k]);
  }
  return out;
}
export function placeFree(parts, np, tx, ty) {
  const boxes = parts.map(partBox), exits = parts.flatMap(p => pinExits(p));
  const inBox = ([x, y], [x0, y0, x1, y1], m = 0) => x >= x0 - m && x <= x1 + m && y >= y0 - m && y <= y1 + m;
  const reserved = [[0, 0, 50, 22], [106, 92, 148, 105], [0, 89, 77, 105]];      // legend, title block, notes
  const cands = [];
  for (let y = 2; y <= 96; y++) for (let x = 2; x <= 140; x++) cands.push([x, y, Math.hypot(x - tx, y - ty)]);
  cands.sort((a, b) => a[2] - b[2]);
  for (const [x, y] of cands) {
    np.x = x; np.y = y;
    const b = partBox(np);
    if (b[0] < 2 || b[1] < 2 || b[2] > 146 || b[3] > 103) continue;
    const corners = [[b[0], b[1]], [b[2], b[3]], [b[0], b[3]], [b[2], b[1]]];
    if (reserved.some(r => !(b[2] < r[0] || b[0] > r[2] || b[3] < r[1] || b[1] > r[3]))) continue;
    if (boxes.some(o => !(b[2] + 1 < o[0] || b[0] - 1 > o[2] || b[3] + 1 < o[1] || b[1] - 1 > o[3]))) continue;
    if (exits.some(e => inBox(e, b))) continue;
    if (pinExits(np, 1).some(e => boxes.some(o => inBox(e, o)))) continue;
    if (corners.length) return np;
  }
  return np;
}
// Hangar-X sheets: low-current supply wires (GND, 3V3, 5V) are drawn as symbols / net
// labels at each pin instead of long wires, like a professional schematic: every
// point with the same symbol is connected. rails: [[name, [partKind, pin], ...], ...].
// The wires stay in the sheet (the wiring check and the net highlight still use them).
function labelNets(sch, rails) {
  if (sch.parts.some(p => p.kind === 'npn') && !(sch.notes || []).some(n => /NPN/.test(n)))
    sch.notes = [...(sch.notes || []), 'Buzzer via Q1 NPN (S8050/2N2222): GPIO -> 1k -> base, emitter GND, collector -> buzzer -, buzzer + to the supply (HIGH = beep).'];
  const nets = wiringNets(sch);
  const netIdx = new Map();
  nets.forEach((n, i) => n.forEach(e => netIdx.set(`${e.part}|${e.pin}`, i)));
  for (const w of sch.wires) {
    if (w.current === 'high' || (w.type !== 'power' && w.type !== 'ground')) continue;
    const ni = netIdx.get(`${w.a.part}|${w.a.pin}`);
    for (const [name, ...refs] of rails)
      if (refs.some(([kind, pin]) => sch.parts.some(p => p.kind === kind && netIdx.get(`${p.id}|${pin}`) === ni))) { w.net = name; break; }
  }
  return sch;
}

// Your YMFC-AL quadcopter, after quadcopter-old/Schematics.pdf
function ymfc() {
  const uno = P('arduino_uno', 54, 30), rx = P('receiver', 22, 40), mpu = P('mpu6050', 34, 70);
  const bat = P('lipo', 74, 6, { label: 'LiPo battery 3 cell 11.1V only!', note: '20C or higher, 2200mAh or 3800mAh' });
  const conn = P('xt60', 104, 7, { label: 'Battery connector' });
  const d1 = P('diode', 102, 19, { label: 'D1', value: '1N4001 *3' }, 180);
  const r3 = P('resistor', 90, 19, { label: 'R3', value: '1.5k' }), r2 = P('resistor', 90, 24, { label: 'R2', value: '1k' });
  const r1 = P('resistor', 30, 58, { label: 'R1', value: '330' }, 90), led = P('led', 26, 64, { label: 'LED' }, 90);
  const names = [['ESC 1', 'right front counterclockwise', 'ccw'], ['ESC 2', 'right rear clockwise', 'cw'], ['ESC 3', 'left rear counterclockwise', 'ccw'], ['ESC 4', 'left front clockwise', 'cw']];
  const escs = names.map(([l, note], i) => P('esc', 92, 32 + i * 16, { label: l, note }));
  const motors = names.map(([, , spin], i) => P('motor', 122, 33 + i * 16, { label: `M${i + 1}`, spin }));
  const parts = [uno, rx, mpu, bat, conn, d1, r3, r2, r1, led, ...escs, ...motors];
  const wires = [
    W(rx, 'CH1', uno, '8'), W(rx, 'CH2', uno, '9'), W(rx, 'CH3', uno, '10'), W(rx, 'CH4', uno, '11'),
    W(rx, '+5V', uno, '5V', 'power'), W(rx, 'GND', uno, 'GND', 'ground'),
    W(mpu, 'SDA', uno, 'SDA', 'sda'), W(mpu, 'SCL', uno, 'SCL', 'scl'), W(mpu, 'VCC', uno, '5V', 'power'), W(mpu, 'GND', uno, 'GND', 'ground'),
    W(uno, '12', r1, '1'), W(r1, '2', led, 'A'), W(led, 'K', uno, 'GND', 'ground'),
    W(bat, '+', conn, 'in+', 'power', 'high'), W(bat, '-', conn, 'in-', 'ground', 'high'),
    W(conn, 'out+', d1, 'A', 'power'), W(d1, 'K', uno, 'Vin', 'power'), W(d1, 'K', r3, '1', 'power'),
    W(r3, '2', uno, 'A0', 'sense'), W(r2, '1', uno, 'A0', 'sense'), W(r2, '2', uno, 'GND_2', 'ground'),
  ];
  escs.forEach((e, i) => {
    wires.push(W(uno, String(4 + i), e, 'SIG'), W(e, 'GND', uno, 'GND_3', 'ground'),
      W(conn, 'out+', e, '+', 'power', 'high'), W(conn, 'out-', e, '-', 'ground', 'high'),
      W(e, 'A', motors[i], 'A', 'motor', 'high'), W(e, 'B', motors[i], 'B', 'motor', 'high'), W(e, 'C', motors[i], 'C', 'motor', 'high'));
  });
  return { parts, wires, meta: { project: 'Quadcopter', title: 'Schematic', author: 'Tewodros', page: 'Page 1 of 1' },
    notes: ['*1 = do not connect the +5V BEC wire of the ESCs', '*2 = switch 2 of the 3 wires to reverse the direction of the motor',
            '*3 = 1N4001 or similar', '*4 = for the YMFC-3D the L3G4200D or L3GD20H can also be used',
            'Based on the YMFC-AL design by Joop Brokking. Provided "as is", without warranty of any kind.'] };
}

// ESP32 handheld attitude indicator (stage 2 hardware)
function handheld() {
  const esp = P('esp32', 92, 22), mpu = P('mpu6050', 118, 24), oled = P('oled', 122, 46, { label: 'OLED 0.96" I²C' });
  const bat = P('lipo1s', 4, 22, { label: 'LiPo 1S 3.7V', note: '1200 mAh' }), chg = P('tp4056', 40, 22, { label: 'TP4056 charger', note: 'with protection' });
  const sw = P('switch', 60, 24, { label: 'SW1', value: 'power' }), ldo = P('bec', 72, 22, { label: '3.3V LDO' });
  const ra = P('resistor', 70, 40, { label: 'R1', value: '100k' }, 90), rb = P('resistor', 70, 52, { label: 'R2', value: '100k' }, 90);
  const parts = [esp, mpu, oled, bat, chg, sw, ldo, ra, rb];
  const wires = [
    W(bat, '+', chg, 'B+', 'power'), W(bat, '-', chg, 'B-', 'ground'),
    W(chg, 'OUT+', sw, '1', 'power'), W(sw, '2', ldo, 'IN+', 'power'), W(chg, 'OUT-', ldo, 'IN-', 'ground'),
    W(ldo, 'OUT+', esp, '3V3', 'power'), W(ldo, 'OUT-', esp, 'GND', 'ground'),
    W(mpu, 'VCC', esp, '3V3', 'power'), W(mpu, 'GND', esp, 'GND_2', 'ground'), W(mpu, 'SDA', esp, '21', 'sda'), W(mpu, 'SCL', esp, '22', 'scl'),
    W(oled, 'VCC', esp, '3V3', 'power'), W(oled, 'GND', esp, 'GND_2', 'ground'), W(oled, 'SDA', esp, '21', 'sda'), W(oled, 'SCL', esp, '22', 'scl'),
    W(sw, '2', ra, '1', 'sense'), W(ra, '2', esp, '34', 'sense'), W(rb, '1', esp, '34', 'sense'), W(rb, '2', esp, 'GND', 'ground'),
  ];
  return { parts, wires, meta: { project: 'Handheld attitude indicator', title: 'Schematic', author: '', page: 'Page 1 of 1' },
    notes: ['MPU-6050 and OLED share the I²C bus (GPIO21 = SDA, GPIO22 = SCL).',
            'A 1-cell LiPo (3.0–4.2 V) is too low for the DevKit VIN regulator: feed 3V3 from a low-dropout 3.3 V regulator.',
            'R1/R2 halve the battery voltage for GPIO34 (an ADC1 pin) so the app can show battery level.',
            'Check every pin against your exact board before soldering.'] };
}

// RC plane: receiver drives servos and the ESC; the ESC's BEC powers the receiver
function rcPlane() {
  const rx = P('receiver', 44, 22), bat = P('lipo', 4, 54, { label: 'LiPo 3S 11.1V', note: '2200 mAh, 25C' }), conn = P('xt60', 40, 55);
  const esc = P('esc', 58, 54, { label: 'ESC 30A', note: 'BEC powers the receiver' }), mot = P('motor', 92, 55, { label: 'M', spin: 'ccw' });
  const ail = P('servo', 90, 18, { label: 'Aileron servo' }), ele = P('servo', 90, 28, { label: 'Elevator servo' }), rud = P('servo', 90, 38, { label: 'Rudder servo' });
  const parts = [rx, bat, conn, esc, mot, ail, ele, rud];
  const wires = [
    W(bat, '+', conn, 'in+', 'power', 'high'), W(bat, '-', conn, 'in-', 'ground', 'high'),
    W(conn, 'out+', esc, '+', 'power', 'high'), W(conn, 'out-', esc, '-', 'ground', 'high'),
    W(esc, 'A', mot, 'A', 'motor', 'high'), W(esc, 'B', mot, 'B', 'motor', 'high'), W(esc, 'C', mot, 'C', 'motor', 'high'),
    W(rx, 'CH3', esc, 'SIG'), W(esc, '5V', rx, '+5V', 'power'), W(esc, 'GND', rx, 'GND', 'ground'),
    W(rx, 'CH1', ail, 'SIG'), W(rx, 'CH2', ele, 'SIG'), W(rx, 'CH4', rud, 'SIG'),
    W(ail, '+', rx, '+5V', 'power'), W(ail, '-', rx, 'GND', 'ground'),
    W(ele, '+', rx, '+5V', 'power'), W(ele, '-', rx, 'GND', 'ground'),
    W(rud, '+', rx, '+5V', 'power'), W(rud, '-', rx, 'GND', 'ground'),
  ];
  return { parts, wires, meta: { project: 'RC plane', title: 'Wiring', author: '', page: 'Page 1 of 1' },
    notes: ['CH1 aileron, CH2 elevator, CH3 throttle, CH4 rudder (common Mode 2 order; check your transmitter).',
            'Swap any 2 of the 3 motor wires to reverse the motor.'] };
}

// ---------- Hangar-X example project (matches rc-link-new/ and quadcopter-new/ WIRING.md) ----------

// Quadcopter: ESP32 flight controller (firmware quadcopter-new, target fc)
function hxFc() {
  const esp = P('esp32', 56, 30, { label: 'ESP32 flight controller' }, 180);
  const mpu = P('mpu6050', 22, 50, { label: 'MPU-6050 (required)' });
  const baro = P('bmp280', 22, 62, { label: 'BMP280 (optional)' });
  const gps = P('gpsm8n', 22, 24, { label: 'GPS + compass (optional)' }, 180);
  const rx = P('custom', 30, 74, { label: 'Receiver (rc-link-new, rx_ppm)', left: '', right: 'PPM, 5V, GND, TLM' });
  const rp1 = P('resistor', 62, 75, { label: 'R1', value: '1k' }), rp2 = P('resistor', 71, 80, { label: 'R2', value: '2k' }, 90);
  const rb1 = P('resistor', 86, 89, { label: 'R3', value: '33k' }), rb2 = P('resistor', 96, 89, { label: 'R4', value: '10k' });
  const cbat = P('capacitor', 86, 94, { label: 'C1', value: '100nF' });
  const buz = P('buzzer', 2, 40, { label: 'Buzzer (optional)' }, 180);
  const bat = P('lipo', 56, 4, { label: 'LiPo 3S 11.1V', note: '2200-3300 mAh' });
  const conn = P('xt60', 88, 4), pm = P('powermod', 104, 2, { label: 'Power module / 5V BEC' });
  const pdb = P('pdb', 134, 46, { label: 'PDB' }, 180);
  const names = [['ESC 1', 'front-right CCW', 'ccw'], ['ESC 2', 'rear-right CW', 'cw'], ['ESC 3', 'rear-left CCW', 'ccw'], ['ESC 4', 'front-left CW', 'cw']];
  const escs = names.map(([l, note], i) => P('esc', 90, 21 + i * 18, { label: l, note }));
  const mots = names.map(([, , spin], i) => P('motor', 117, 22 + i * 18, { label: `M${i + 1}`, spin }));
  const sl = P('rgbled', 2, 72, { label: 'Status light' }, 180), slr = P('resistor', 20, 72, { label: 'R5', value: '330' }), slg = P('resistor', 20, 79, { label: 'R6', value: '330' });
  const oled = P('oled', 2, 58, { label: 'OLED (optional)' });
  const parts = [esp, mpu, baro, gps, rx, rp1, rp2, rb1, rb2, cbat, buz, sl, slr, slg, oled, bat, conn, pm, pdb, ...escs, ...mots];
  const wires = [
    W(oled, 'SDA', esp, '18', 'sda'), W(oled, 'SCL', esp, '19', 'scl'), W(oled, 'VCC', esp, '3V3', 'power'), W(oled, 'GND', esp, 'GND', 'ground'),
    W(esp, '32', slr, '2'), W(slr, '1', sl, 'R'), W(esp, '33', slg, '2'), W(slg, '1', sl, 'G'), W(sl, 'GND', esp, 'GND', 'ground'),
    W(bat, '+', conn, 'in+', 'power', 'high'), W(bat, '-', conn, 'in-', 'ground', 'high'),
    W(conn, 'out+', pm, 'BAT+', 'power', 'high'), W(conn, 'out-', pm, 'BAT-', 'ground', 'high'),
    W(pm, 'OUT+', pdb, 'BAT+', 'power', 'high'), W(pm, 'OUT-', pdb, 'BAT-', 'ground', 'high'),
    W(pm, '5V', esp, 'VIN', 'power'), W(pm, 'GND', esp, 'GND', 'ground'),
    W(mpu, 'VCC', esp, '3V3', 'power'), W(mpu, 'GND', esp, 'GND_2', 'ground'), W(mpu, 'SDA', esp, '21', 'sda'), W(mpu, 'SCL', esp, '22', 'scl'),
    W(baro, 'VCC', esp, '3V3', 'power'), W(baro, 'GND', esp, 'GND_2', 'ground'), W(baro, 'SDA', esp, '21', 'sda'), W(baro, 'SCL', esp, '22', 'scl'),
    W(baro, 'CSB', esp, '3V3', 'power'), W(baro, 'SDO', esp, 'GND_2', 'ground'),   // I2C mode, address 0x76
    W(mpu, 'AD0', esp, 'GND_2', 'ground'),                                        // address 0x68
    W(gps, 'VCC', pm, '5V', 'power'), W(gps, 'GND', esp, 'GND_2', 'ground'), W(gps, 'TX', esp, '16', 'data'), W(gps, 'RX', esp, '17', 'data'),
    W(gps, 'SDA', esp, '18', 'sda'), W(gps, 'SCL', esp, '19', 'scl'),   // compass on its own I2C bus
    W(rx, 'PPM', rp1, '1'), W(rp1, '2', esp, '34'), W(rp2, '1', esp, '34'), W(rp2, '2', rx, 'GND', 'ground'),
    W(rx, '5V', pm, '5V', 'power'), W(rx, 'GND', esp, 'GND', 'ground'),
    W(pdb, '1+', rb1, '1', 'sense'), W(rb1, '2', esp, '35', 'sense'), W(rb2, '1', esp, '35', 'sense'), W(rb2, '2', pdb, '1-', 'ground'),
    W(cbat, '1', esp, '35', 'sense'), W(cbat, '2', pdb, '1-', 'ground'),
    ...buzzerDriver(parts, buz, esp, '13', pm, '5V', esp, 'GND_2'),
    W(esp, '4', rx, 'TLM', 'data'),
  ];
  const sig = ['25', '26', '27', '23'];   // ESC 4 on GPIO 23 (GPIO 14 pulses at boot)
  escs.forEach((e, i) => {
    wires.push(W(esp, sig[i], e, 'SIG'), W(e, 'GND', esp, 'GND', 'ground'),
      W(pdb, `${i + 1}+`, e, '+', 'power', 'high'), W(pdb, `${i + 1}-`, e, '-', 'ground', 'high'),
      W(e, 'A', mots[i], 'A', 'motor', 'high'), W(e, 'B', mots[i], 'B', 'motor', 'high'), W(e, 'C', mots[i], 'C', 'motor', 'high'));
  });
  return { parts, wires, meta: { project: 'Hangar-X quadcopter', title: 'Flight controller', author: 'Tewodros', page: 'Page 1 of 3' },
    notes: ['Firmware: quadcopter-new, target fc. Required: MPU-6050 + receiver. Optional: baro, GPS+compass, batt divider, buzzer, RGB LED, OLED.',
            'R1/R2 drop PPM 5 V->3.3 V. R3/R4+C1 (100nF) = 3S monitor (3.3 V max; no divider? 10k from GPIO35 to GND). GPIO4 -> RX0 telemetry.',
            'ESC +5V BEC wires NOT connected; optional 10k from each ESC signal to GND keeps boot quiet. GPS VCC on 5 V (check module has 3.3 V reg).',
            'Compass (QMC5883L/P or HMC) + OLED on own I2C bus (GPIO18/19): mast cable fault cannot stop IMU (GPIO21/22).',
            'USB + battery at once: only if DevKit has USB protection diode (else unplug BEC 5 V / flight pack).',
            'Check every pin against your exact boards before soldering.'] };
}

// RC link transmitter (firmware rc-link-new, target tx)
function hxTx() {
  const esp = P('esp32', 78, 30, { label: 'ESP32 transmitter' });
  const nrf = P('nrf24', 112, 36, { label: 'nRF24L01 (PA+LNA)' });
  const adp = P('ams1117', 110, 18, { label: 'nRF adapter 3.3V' });
  const cap = P('capacitor', 100, 30, { label: 'C1', value: '100uF' });
  const jl = P('thumbstick', 22, 26, { label: 'Left stick: yaw (X) / throttle (Y)' }), jr = P('thumbstick', 22, 41, { label: 'Right stick: roll (X) / pitch (Y)' });
  const arm = P('switch', 54, 57, { label: 'SW1', value: 'arm' }), mode = P('switch3', 56, 60, { label: 'SW2 mode', value: '' }), aux = P('switch3', 104, 58, { label: 'SW3 aux', value: '' });
  const buz = P('buzzer', 34, 62, { label: 'Buzzer' }, 180);
  const bat = P('aapack', 14, 72, { label: '4×AA battery pack', note: '4.8–6.0 V (alkaline / NiMH)' });
  const psw = P('switch', 42, 75, { label: 'SW4', value: 'power' });
  const ra = P('resistor', 90, 74, { label: 'R1', value: '220k' }), rb = P('resistor', 100, 78, { label: 'R2', value: '100k' }, 90);
  const cbat = P('capacitor', 90, 82, { label: 'C2', value: '100nF' });
  const sl = P('rgbled', 132, 60, { label: 'Status light' }), slr = P('resistor', 118, 60, { label: 'R3', value: '330' }), slg = P('resistor', 118, 64, { label: 'R4', value: '330' });
  const oled = P('oled', 112, 75, { label: 'OLED (optional)' });
  const fin = P('finger', 62, 3, { label: 'Fingerprint (optional)' }), tag = P('rc522', 90, 7, { label: 'Tag reader (optional)' });
  const parts = [esp, nrf, adp, cap, jl, jr, arm, mode, aux, sl, slr, slg, psw, oled, fin, tag, buz, bat, ra, rb, cbat];
  const wires = [
    W(bat, '+', psw, '1', 'power'), W(bat, '-', esp, 'GND', 'ground'),
    W(psw, '2', esp, 'VIN', 'power'), W(psw, '2', adp, 'VIN', 'power'),
    W(adp, 'GND', esp, 'GND_2', 'ground'), W(adp, 'VOUT', nrf, 'VCC', 'power'),
    W(nrf, 'GND', esp, 'GND_2', 'ground'),
    W(cap, '1', nrf, 'VCC', 'power'), W(cap, '2', nrf, 'GND', 'ground'),
    W(nrf, 'CE', esp, '4'), W(nrf, 'CSN', esp, '5'), W(nrf, 'SCK', esp, '18', 'data'), W(nrf, 'MOSI', esp, '23', 'data'), W(nrf, 'MISO', esp, '19', 'data'),
    // Each stick = 2 pots, 3 pins each (datasheet VR1 / VR2: 1, 2 = wiper, 3). Which end gets GND doesn't
    // matter: the calibration finds each stick's direction. The ends go through resistors (below).
    W(jl, 'X2_OUT', esp, '32', 'sense'), W(jl, 'Y2_OUT', esp, '33', 'sense'),
    W(jr, 'X2_OUT', esp, 'VP/36', 'sense'), W(jr, 'Y2_OUT', esp, 'VN/39', 'sense'),
    W(arm, '1', esp, '25'), W(arm, '2', esp, 'GND', 'ground'), W(mode, 'A', esp, '26'), W(mode, 'B', esp, '13'), W(mode, 'COM', esp, 'GND', 'ground'),
    W(aux, 'A', esp, '16'), W(aux, 'B', esp, '17'), W(aux, 'COM', esp, 'GND_2', 'ground'),
    W(oled, 'SDA', esp, '14', 'sda'), W(oled, 'SCL', esp, '15', 'scl'), W(oled, 'VCC', esp, '3V3', 'power'), W(oled, 'GND', esp, 'GND', 'ground'),
    // Pilot lock: 3.3 V and GND, crossed serial wires. Aircraft tags: shares the radio's SPI wires, own select pin.
    W(fin, '3V3', esp, '3V3', 'power'), W(fin, 'GND', esp, 'GND', 'ground'), W(fin, 'TX', esp, '34', 'data'), W(fin, 'RX', esp, '2', 'data'),
    W(tag, 'SDA', esp, '12'), W(tag, 'SCK', esp, '18', 'data'), W(tag, 'MOSI', esp, '23', 'data'), W(tag, 'MISO', esp, '19', 'data'),
    W(tag, 'GND', esp, 'GND_2', 'ground'), W(tag, 'RST', esp, '3V3', 'power'), W(tag, '3.3V', esp, '3V3', 'power'),
    W(esp, '21', slr, '1'), W(slr, '2', sl, 'R'), W(esp, '22', slg, '1'), W(slg, '2', sl, 'G'), W(sl, 'GND', esp, 'GND_2', 'ground'),
    ...buzzerDriver(parts, buz, esp, '27', esp, '3V3', esp, 'GND'),
    W(psw, '2', ra, '1', 'sense'), W(ra, '2', esp, '35', 'sense'), W(rb, '1', esp, '35', 'sense'), W(rb, '2', esp, 'GND', 'ground'),
    W(cbat, '1', esp, '35', 'sense'), W(cbat, '2', esp, 'GND', 'ground'),
  ];
  // Around each of the 4 pots: 470 ohm at the GND end, 1k at the 3.3 V end, 100k from the wiper to
  // GND. In normal use the wiper then stays between about 0.24 V and 2.8 V (5k pot), and any
  // broken stick wire reads 0 V or nearly 3.3 V, which the firmware reports as a stick fault
  // instead of a stick at full deflection. Pin 1 = the supply side.
  // (positions checked with the strict router: every wire routes cleanly)
  const potParts = [];
  [[jl, 'X', 6, 26, 0, 'R6', 'R10', 'R11'], [jl, 'Y', 57, 26, 180, 'R7', 'R12', 'R13'],
   [jr, 'X', 6, 41, 0, 'R8', 'R14', 'R15'], [jr, 'Y', 57, 41, 180, 'R9', 'R16', 'R17']].forEach(([st, ax, x, y, rot, wiper, low, high]) => {
    const add = (dy, lab, value, pin, sup, type) => {
      const r = P('resistor', x, y + dy, { label: lab, value }, rot);
      potParts.push(r); wires.push(W(r, '1', esp, sup, type), W(r, '2', st, pin, 'sense'));
    };
    add(0, low, '470', `${ax}1_GND`, 'GND', 'ground');
    add(5, wiper, '100k', `${ax}2_OUT`, 'GND', 'ground');
    add(10, high, '1k', `${ax}3_3V3`, '3V3', 'power');
  });
  parts.push(...potParts.sort((a, b) => parseInt(a.props.label.slice(1), 10) - parseInt(b.props.label.slice(1), 10)));
  return { parts, wires, meta: { project: 'Hangar-X RC link', title: 'Transmitter', author: 'Tewodros', page: 'Page 2 of 3' },
    notes: ['Firmware: rc-link-new, target tx. Sticks: RJ1313T thumbsticks, 2 x 5k pots each, on 3V3 (not 5 V), ADC1 only. BOOT (GPIO0) = calibration (hold 2 s).',
            'Power: 4×AA (4.8–6.0 V) via SW4 feeds ESP32 VIN and the nRF24 adapter board (+ C1 100uF at radio). Switch SW4 OFF when plugging USB.',
            'Switches close to GND. R1/R2 (220k/100k) + C2 (100nF) = 4×AA monitor on GPIO35 (no divider? 10k to GND).',
            'SW2 mode (3-pos) 26 / middle / 13: quad Position hold / Stabilize / Altitude hold; plane Cruise / Manual / Level (unplugged = Stabilize).',
            'SW3 aux (3-pos) 16 / middle / 17: Return home / off / Land now (plane: Circle). Same transmitter for every aircraft.',
            'Every pot: 470 ohm at its GND end, 1k at its 3V3 end, 100k (R6-R9) wiper to GND: a broken stick wire then reads as a stick fault. All 12 needed.'] };
}

// RC link receiver (firmware rc-link-new, target rx_ppm): the same for the quad and the planes
function hxRx() {
  const nano = P('arduino_nano', 60, 30, { label: 'Arduino Nano receiver' });
  const nrf = P('nrf24', 98, 30, { label: 'nRF24L01' });
  const adp = P('ams1117', 98, 56, { label: 'nRF adapter 3.3V' });
  const cap = P('capacitor', 112, 26, { label: 'C1', value: '100uF' });
  const fc = P('custom', 118, 66, { label: 'Flight controller (PPM=GPIO34, TLM=GPIO4)', left: 'PPM, 5V, GND, TLM', right: '' });
  const buz = P('buzzer', 30, 38, { label: 'Alarm buzzer (optional)' }, 180);
  const rl = P('resistor', 45, 50, { label: 'R3', value: '330' }), rr = P('resistor', 45, 54, { label: 'R4', value: '330' }), led = P('rgbled', 26, 50, { label: 'Status light' });
  const parts = [nano, nrf, adp, cap, fc, buz, rl, rr, led];
  const wires = [
    W(nrf, 'CE', nano, 'D7'), W(nrf, 'CSN', nano, 'D8'), W(nrf, 'MOSI', nano, 'D11', 'data'), W(nrf, 'MISO', nano, 'D12', 'data'), W(nrf, 'SCK', nano, 'D13', 'data'),
    W(adp, 'VIN', nano, '5V', 'power'), W(adp, 'GND', nano, 'GND_2', 'ground'), W(adp, 'VOUT', nrf, 'VCC', 'power'), W(nrf, 'GND', nano, 'GND_2', 'ground'),
    W(cap, '1', nrf, 'VCC', 'power'), W(cap, '2', nrf, 'GND', 'ground'),
    W(nano, 'D2', fc, 'PPM'),          // 5 V PPM: the 1k/2k divider that makes it 3.3 V is on the flight-controller board (one divider only)
    W(fc, '5V', nano, '5V', 'power'), W(fc, 'GND', nano, 'GND_2', 'ground'), W(fc, 'TLM', nano, 'RX0', 'data'),
    ...buzzerDriver(parts, buz, nano, 'A2', nano, '5V', nano, 'GND'),
    W(nano, 'A3', rl, '2'), W(rl, '1', led, 'G'), W(nano, 'A4', rr, '2'), W(rr, '1', led, 'R'), W(led, 'GND', nano, 'GND', 'ground'),
  ];
  // D1: Schottky in the telemetry wire (cathode to the ESP32): the Nano's USB chip pulls RX0 up to 5 V
  // through 1k, which must never reach the 3.3 V ESP32 pin. C2: 470 uF reservoir on the Nano's 5 V.
  const d1 = placeFree(parts, P('diode', 0, 0, { label: 'D1', value: 'BAT43 / 1N5819' }), 100, 82); parts.push(d1);
  wires.splice(wires.findIndex(w => w.a.part === fc.id && w.a.pin === 'TLM'), 1, W(d1, 'K', fc, 'TLM', 'data'), W(d1, 'A', nano, 'RX0', 'data'));
  const c2 = placeFree(parts, P('capacitor', 0, 0, { label: 'C2', value: '470uF' }, 90), 40, 74); parts.push(c2);
  wires.push(W(c2, '1', nano, '5V', 'power'), W(c2, '2', nano, 'GND', 'ground'));
  return { parts, wires, meta: { project: 'Hangar-X RC link', title: 'Receiver', author: 'Tewodros', page: 'Page 3 of 3' },
    notes: ['Firmware: rc-link-new, target rx_ppm. The SAME receiver for the quad and the planes: PPM on D2 to their flight controller.',
            'Moving it between aircraft needs no re-flashing. (Plane without a flight controller only: target rx, 8 PWM outputs: alternative sheet.)',
            'PPM leaves D2 at 5 V: the 1k/2k divider is on the flight-controller board, NOT here (two in a row = 1.8 V, too low). nRF24 via the adapter + C1 100uF.',
            'Bind: A5 to GND while powering up (a jumper or wire, then remove it) = listen for a new transmitter. Same in rx and rx_pwm.',
            'FC telemetry (GPIO4) into RX0 through D1 (Schottky, stripe to the FC): keeps 5 V off the ESP32. Unplug it while uploading over USB.',
            'C2 470uF on the Nano 5 V: rides through servo/radio dips (and set the brownout fuse to 4.3 V if you have an ISP programmer).',
            'Status light (A3 green, A4 red, 330 Ω) and buzzer (A2) are optional. Uploaded from Windows (Mac cannot run AVR compiler).'] };
}


// Cessna 172 (Project-C): 2814 motor, 30A ESC with 5 V BEC, Arduino Nano (target rx), 4x 9g servos
function hxPlane() {
  const bat = P('lipo', 42, 10, { label: 'LiPo 3S 11.1V', note: '2200 mAh, 25C+' });
  const conn = P('xt60', 74, 11);
  const esc = P('esc', 92, 8, { label: 'ESC 30A', note: '5V BEC powers Nano & servos' });
  const mot = P('motor', 124, 10, { label: 'M', spin: 'cw' });
  const nano = P('arduino_nano', 46, 36, { label: 'Arduino Nano (rx PWM)' });
  const ailL = P('servo', 98, 32, { label: 'Left aileron (9g)' });
  const ailR = P('servo', 98, 44, { label: 'Right aileron (9g)' });
  const ele = P('servo', 98, 56, { label: 'Elevator servo (9g)' });
  const rud = P('servo', 98, 68, { label: 'Rudder + nose (9g)' });
  const buz = P('buzzer', 10, 36, { label: 'Alarm buzzer (opt)' }, 180);
  const led = P('rgbled', 10, 52, { label: 'Status light' }), slg = P('resistor', 26, 52, { label: 'R3', value: '330' }), slr = P('resistor', 26, 56, { label: 'R4', value: '330' });
  const rad = P('custom', 10, 70, { label: 'nRF24 + 3.3V adapter (Page 3)', left: '', right: 'CE, CSN, SCK, MOSI, MISO, 5V, GND' });
  const parts = [bat, conn, esc, mot, nano, ailL, ailR, ele, rud, buz, led, slg, slr, rad];
  const wires = [
    W(bat, '+', conn, 'in+', 'power', 'high'), W(bat, '-', conn, 'in-', 'ground', 'high'),
    W(conn, 'out+', esc, '+', 'power', 'high'), W(conn, 'out-', esc, '-', 'ground', 'high'),
    W(esc, 'A', mot, 'A', 'motor', 'high'), W(esc, 'B', mot, 'B', 'motor', 'high'), W(esc, 'C', mot, 'C', 'motor', 'high'),
    W(nano, 'D4', esc, 'SIG'), W(esc, '5V', nano, '5V', 'power'), W(esc, 'GND', nano, 'GND', 'ground'),
    W(nano, 'D2', ailL, 'SIG'), W(nano, 'D2', ailR, 'SIG'),
    W(nano, 'D3', ele, 'SIG'), W(nano, 'D5', rud, 'SIG'),
    ...[ailL, ailR, ele, rud].flatMap(s => [W(nano, '5V', s, '+', 'power'), W(s, '-', nano, 'GND_2', 'ground')]),
    ...buzzerDriver(parts, buz, nano, 'A2', nano, '5V', nano, 'GND'),
    W(nano, 'A3', slg, '1'), W(slg, '2', led, 'G'), W(nano, 'A4', slr, '1'), W(slr, '2', led, 'R'), W(led, 'GND', nano, 'GND', 'ground'),
    W(rad, 'CE', nano, 'D7'), W(rad, 'CSN', nano, 'D8'), W(rad, 'SCK', nano, 'D13', 'data'), W(rad, 'MOSI', nano, 'D11', 'data'), W(rad, 'MISO', nano, 'D12', 'data'),
    W(rad, '5V', nano, '5V', 'power'), W(rad, 'GND', nano, 'GND', 'ground'),
  ];
  return { parts, wires, meta: { project: 'Hangar-X Cessna 172', title: 'Without a flight controller (alternative)', author: 'Tewodros', page: 'Alt 1b' },
    notes: ['ALTERNATIVE (no self-levelling, no return home): receiver flashed with target rx (8 PWM outputs) drives the servos directly.',
            'Unlike the quadcopter, KEEP the ESC red +5V BEC wire connected: it powers the Nano (5V pin) and all four 9 g servos.',
            'CH1 (D2) drives both aileron servos via a Y-harness; CH2 (D3) elevator; CH3 (D4) throttle ESC; CH4 (D5) rudder + nose wheel.',
            'Radio module + 3.3 V adapter + 100 uF capacitor are shown in full on Page 3.',
            'Swap any two of the 3 motor wires (A/B/C) if the prop spins backwards. Check CG at ~29% wing chord with battery inside.'] };
}

// Plane (Project-C): ESP32 flight controller (firmware plane-new, target fc). Same
// board and pins as the quad's FC; the four outputs drive servos + the ESC, and the
// receiver is the SAME one as the quad (rx_ppm), so one transmitter + receiver fly both.
function hxPlaneFc() {
  const esp = P('esp32', 56, 30, { label: 'ESP32 flight controller' }, 180);
  const mpu = P('mpu6050', 22, 50, { label: 'MPU-6500/6050 (required)' });
  const baro = P('bmp280', 22, 62, { label: 'BMP280 (optional)' });
  const gps = P('gps', 22, 26, { label: 'GPS NEO-6M (optional)' }, 180);
  const rx = P('custom', 30, 76, { label: 'Receiver: same as the quad (rx_ppm)', left: '', right: 'PPM, 5V, GND, TLM' });
  const rp1 = P('resistor', 64, 77, { label: 'R1', value: '1k' }), rp2 = P('resistor', 73, 82, { label: 'R2', value: '2k' }, 90);
  const rb1 = P('resistor', 112, 80, { label: 'R3', value: '33k' }), rb2 = P('resistor', 122, 84, { label: 'R4', value: '10k' }, 90);
  const cbat = P('capacitor', 104, 86, { label: 'C1', value: '100nF' });
  const buz = P('buzzer', 2, 40, { label: 'Buzzer (optional)' }, 180);
  const sl = P('rgbled', 2, 70, { label: 'Status light' }, 180), slr = P('resistor', 20, 70, { label: 'R5', value: '330' }), slg = P('resistor', 20, 77, { label: 'R6', value: '330' });
  const bat = P('lipo', 52, 8, { label: 'LiPo 3S 11.1V', note: '2200-3300 mAh, 25C+' });
  const conn = P('xt60', 84, 9);
  const esc = P('esc', 104, 8, { label: 'ESC 30A', note: '5V BEC · motor 2814' });
  const mot = P('motor', 134, 10, { label: 'M', spin: 'cw' });
  const ailL = P('servo', 96, 30, { label: 'Left aileron (9g)' }), ailR = P('servo', 96, 41, { label: 'Right aileron (9g)' });
  const ele = P('servo', 96, 52, { label: 'Elevator (9g)' }), rud = P('servo', 96, 63, { label: 'Rudder + nose wheel (9g)' });
  const parts = [esp, mpu, baro, gps, rx, rp1, rp2, rb1, rb2, cbat, buz, sl, slr, slg, bat, conn, esc, mot, ailL, ailR, ele, rud];
  const wires = [
    W(bat, '+', conn, 'in+', 'power', 'high'), W(bat, '-', conn, 'in-', 'ground', 'high'),
    W(conn, 'out+', esc, '+', 'power', 'high'), W(conn, 'out-', esc, '-', 'ground', 'high'),
    W(esc, 'A', mot, 'A', 'motor', 'high'), W(esc, 'B', mot, 'B', 'motor', 'high'), W(esc, 'C', mot, 'C', 'motor', 'high'),
    W(esc, '5V', esp, 'VIN', 'power'), W(esc, 'GND', esp, 'GND', 'ground'), W(esp, '27', esc, 'SIG'),
    W(esp, '25', ailL, 'SIG'), W(esp, '25', ailR, 'SIG'), W(esp, '26', ele, 'SIG'), W(esp, '23', rud, 'SIG'),
    ...[ailL, ailR, ele, rud].flatMap(sv => [W(esc, '5V', sv, '+', 'power'), W(sv, '-', esp, 'GND', 'ground')]),
    W(mpu, 'VCC', esp, '3V3', 'power'), W(mpu, 'GND', esp, 'GND_2', 'ground'), W(mpu, 'SDA', esp, '21', 'sda'), W(mpu, 'SCL', esp, '22', 'scl'),
    W(mpu, 'AD0', esp, 'GND_2', 'ground'),
    W(baro, 'VCC', esp, '3V3', 'power'), W(baro, 'GND', esp, 'GND_2', 'ground'), W(baro, 'SDA', esp, '21', 'sda'), W(baro, 'SCL', esp, '22', 'scl'),
    W(baro, 'CSB', esp, '3V3', 'power'), W(baro, 'SDO', esp, 'GND_2', 'ground'),
    W(gps, 'VCC', esc, '5V', 'power'), W(gps, 'GND', esp, 'GND_2', 'ground'), W(gps, 'TX', esp, '16', 'data'), W(gps, 'RX', esp, '17', 'data'),
    W(rx, 'PPM', rp1, '1'), W(rp1, '2', esp, '34'), W(rp2, '1', esp, '34'), W(rp2, '2', rx, 'GND', 'ground'),
    W(rx, '5V', esc, '5V', 'power'), W(rx, 'GND', esp, 'GND', 'ground'), W(esp, '4', rx, 'TLM', 'data'),
    W(conn, 'out+', rb1, '1', 'sense'), W(rb1, '2', esp, '35', 'sense'), W(rb2, '1', esp, '35', 'sense'), W(rb2, '2', conn, 'out-', 'ground'),
    W(cbat, '1', esp, '35', 'sense'), W(cbat, '2', conn, 'out-', 'ground'),
    ...buzzerDriver(parts, buz, esp, '13', esc, '5V', esp, 'GND_2'),
    W(esp, '32', slr, '2'), W(slr, '1', sl, 'R'), W(esp, '33', slg, '2'), W(slg, '1', sl, 'G'), W(sl, 'GND', esp, 'GND', 'ground'),
  ];
  return { parts, wires, meta: { project: 'Hangar-X Cessna 172 / DA-40', title: 'Flight controller & servos', author: 'Tewodros', page: 'Page 1 of 3' },
    notes: ['Firmware: plane-new, target fc. Same ESP32 board and pins as the quad FC. Receiver + transmitter: the SAME as the quad (pages 2-3).',
            'GPIO25 both ailerons (Y-lead), 26 elevator, 27 ESC (50 Hz), 23 rudder + nose wheel. MODE: Manual / Level / Cruise; AUX: Return home / Circle.',
            'KEEP the ESC red +5V BEC wire: it feeds ESP32 VIN, the receiver and all 4 servos. Use a BEC of 3 A or more.',
            'R1/R2 drop PPM 5 V->3.3 V. R3/R4 + C1 = 3S monitor on GPIO35. GPIO4 -> receiver RX0 telemetry. GPS (16/17) + baro = Return home.',
            'Before flying: setup o (IMU mounting), BOOT 2-5 s level, t (surface directions). Check every pin against your boards.'] };
}

// Plane receiver sheet (target rx: direct PWM headers instead of FC PPM divider)
function hxRxPlane() {
  const nano = P('arduino_nano', 60, 28, { label: 'Arduino Nano (rx PWM)' });
  const nrf = P('nrf24', 98, 28, { label: 'nRF24L01' });
  const adp = P('ams1117', 98, 54, { label: 'nRF adapter 3.3V' });
  const cap = P('capacitor', 112, 24, { label: 'C1', value: '100uF' });
  const hdr = P('custom', 100, 68, { label: 'Servos & ESC (5V BEC)', left: 'D2 AIL, D3 ELE, D4 ESC, D5 RUD, D6 ARM, D9 MODE, A0 AUX, A1 LINK, 5V, GND', right: '' });
  const buz = P('buzzer', 30, 36, { label: 'Alarm buzzer (optional)' }, 180);
  const rl = P('resistor', 45, 48, { label: 'R3', value: '330' }), rr = P('resistor', 45, 52, { label: 'R4', value: '330' }), led = P('rgbled', 26, 48, { label: 'Status light' });
  const parts = [nano, nrf, adp, cap, hdr, buz, rl, rr, led];
  const wires = [
    W(nrf, 'CE', nano, 'D7'), W(nrf, 'CSN', nano, 'D8'), W(nrf, 'MOSI', nano, 'D11', 'data'), W(nrf, 'MISO', nano, 'D12', 'data'), W(nrf, 'SCK', nano, 'D13', 'data'),
    W(adp, 'VIN', nano, '5V', 'power'), W(adp, 'GND', nano, 'GND_2', 'ground'), W(adp, 'VOUT', nrf, 'VCC', 'power'), W(nrf, 'GND', nano, 'GND_2', 'ground'),
    W(cap, '1', nrf, 'VCC', 'power'), W(cap, '2', nrf, 'GND', 'ground'),
    W(nano, 'D2', hdr, 'D2_AIL'), W(nano, 'D3', hdr, 'D3_ELE'), W(nano, 'D4', hdr, 'D4_ESC'), W(nano, 'D5', hdr, 'D5_RUD'),
    W(nano, 'D6', hdr, 'D6_ARM'), W(nano, 'D9', hdr, 'D9_MODE'), W(nano, 'A0', hdr, 'A0_AUX'), W(nano, 'A1', hdr, 'A1_LINK'),
    W(hdr, '5V', nano, '5V', 'power'), W(hdr, 'GND', nano, 'GND_2', 'ground'),
    ...buzzerDriver(parts, buz, nano, 'A2', nano, '5V', nano, 'GND'),
    W(nano, 'A3', rl, '2'), W(rl, '1', led, 'G'), W(nano, 'A4', rr, '2'), W(rr, '1', led, 'R'), W(led, 'GND', nano, 'GND', 'ground'),
  ];
  return { parts, wires, meta: { project: 'Hangar-X Cessna 172', title: 'Receiver, PWM outputs (alternative)', author: 'Tewodros', page: 'Alt 3c' },
    notes: ['Firmware: rc-link-new, target rx (8 PWM servo outputs; no PPM divider needed). Extra channels: D6 ARM, D9 MODE, A0 AUX1.',
            'ESC BEC +5V feeds both the servo power rail and Nano 5V. nRF24 is powered from 5V via the 3.3V adapter + C1 100uF.',
            'Failsafe (after 250 ms lost link): cuts throttle to 1000 us, disarms, centres surfaces to glide (tune RC_FAILSAFE_US for circling).',
            'Status light (A3 green, A4 red, 330 ohm) and lost-model alarm buzzer (A2) are optional. Uploaded from Windows PC.'] };
}

// ---- LoRa link (firmware lora-link): the E32 sits on the nRF24's five pins on every board ----
const e32Wires = (e, esp, cap, sup, supPin, gnd, gndPin) => [
  W(e, 'M0', esp, '4'), W(e, 'M1', esp, '5'), W(e, 'RXD', esp, '23', 'data'), W(e, 'TXD', esp, '19', 'data'), W(e, 'AUX', esp, '18'),
  W(e, 'VCC', sup, supPin, 'power'), W(e, 'GND', gnd, gndPin, 'ground'), W(cap, '1', e, 'VCC', 'power'), W(cap, '2', e, 'GND', 'ground')];
const LORA_NOTES = ['PROTOTYPE, not flown. Fit the antenna BEFORE power: sending without one can destroy the module. It needs an SMA MALE 868/915 MHz antenna.',
  'Pins: M0 4, M1 5, E32 RXD <- 23, E32 TXD -> 19, AUX -> 18. C1 100uF right at the module. E32 VCC 2.3-5.5 V, signals 3.3 V.'];
function loraSheet(label, title, page, extra, notes) {
  const esp = P('esp32', 62, 32, { label }), e = P('e32', 102, 34), cap = P('capacitor', 100, 26, { label: 'C1', value: '100uF' });
  const sl = P('rgbled', 118, 62, { label: 'Status light' }), rr = P('resistor', 100, 62, { label: 'R3', value: '330' }), rg = P('resistor', 100, 66, { label: 'R4', value: '330' });
  const parts = [esp, e, cap, sl, rr, rg];
  const wires = [...e32Wires(e, esp, cap, esp, 'VIN', esp, 'GND_2'),
    W(esp, '21', rr, '1'), W(rr, '2', sl, 'R'), W(esp, '22', rg, '1'), W(rg, '2', sl, 'G'), W(sl, 'GND', esp, 'GND_2', 'ground')];
  extra(parts, wires, esp);
  return { parts, wires, meta: { project: 'Hangar-X LoRa link', title, author: 'Tewodros', page }, notes: [...LORA_NOTES, ...notes] };
}
const hxLoraAir = () => loraSheet('ESP32 tracker (aircraft)', 'Tracker, in the aircraft', 'Page 1 of 4', (parts, wires, esp) => {
  const fc = P('custom', 16, 38, { label: 'Flight controller', note: 'TLM = GPIO 4', left: '', right: 'TLM, 5V, GND' }), r = P('resistor', 46, 32, { label: 'R1', value: '1k' });
  parts.push(fc, r); wires.push(W(fc, 'TLM', r, '1', 'data'), W(r, '2', esp, '34', 'data'), W(fc, '5V', esp, 'VIN', 'power'), W(fc, 'GND', esp, 'GND', 'ground'));
}, ['Firmware: lora-link, env track_air. TLM joins the flight controller\'s GPIO 4 on ITS side of the receiver\'s diode D1. R1 + input-only pin 34: it can only listen.',
    'No Hangar-X flight controller? env track_air_gps: GPS TX -> 16, GPS RX -> 17, VCC 3V3 or 5 V as printed on it, GND.']);
const hxLoraGround = () => loraSheet('ESP32 ground unit', 'Tracker, on the ground', 'Page 2 of 4', (parts, wires, esp) => {
  const oled = P('oled', 26, 72, { label: 'OLED' }), buz = P('buzzer', 16, 46, { label: 'Buzzer' }, 180);
  parts.push(oled, buz);
  wires.push(W(oled, 'SDA', esp, '14', 'sda'), W(oled, 'SCL', esp, '15', 'scl'), W(oled, 'VCC', esp, '3V3', 'power'), W(oled, 'GND', esp, 'GND', 'ground'), ...buzzerDriver(parts, buz, esp, '27', esp, '3V3', esp, 'GND'));
}, ['Firmware: lora-link, env track_ground. Power: USB (laptop or power bank): the 5 V then comes out of the VIN pin.']);
const hxLoraRx = () => loraSheet('ESP32 LoRa receiver', 'Control receiver', 'Page 3 of 4', (parts, wires, esp) => {
  const fc = P('custom', 14, 30, { label: 'Flight controller', note: 'PPM = GPIO 34', left: '', right: 'PPM, 5V, GND' }), buz = P('buzzer', 16, 56, { label: 'Buzzer' }, 180);
  parts.push(fc, buz);
  wires.push(W(esp, '25', fc, 'PPM'), W(fc, '5V', esp, 'VIN', 'power'), W(fc, 'GND', esp, 'GND', 'ground'), ...buzzerDriver(parts, buz, esp, '27', esp, 'VIN', esp, 'GND'));
}, ['Firmware: lora-link, env ctl_rx. PPM leaves at 3.3 V: take the 2k resistor (R2) OUT of the flight-controller board, or its GPIO 34 gets only 2.2 V.',
    'Back to the 5 V Nano receiver: put that 2k back first. No telemetry comes back on this link.']);
// The transmitter keeps everything except the radio (and the tag reader, which shares the radio's wires)
function hxLoraTx() {
  const t = hxTx(), nrf = t.parts.find(p => p.kind === 'nrf24'), esp = t.parts.find(p => p.kind === 'esp32'), adp = t.parts.find(p => p.kind === 'ams1117'), cap = t.parts.find(p => p.props.value === '100uF');
  const gone = new Set(t.parts.filter(p => ['nrf24', 'rc522', 'finger', 'oled'].includes(p.kind) || p === cap).map(p => p.id));
  const e = P('e32', 112, 36); cap.x = 116; cap.y = 31; adp.props.label = 'nRF adapter: 3.3 V for the E32';
  t.parts = [...t.parts.filter(p => !gone.has(p.id)), e, cap];
  t.wires = [...t.wires.filter(w => !gone.has(w.a.part) && !gone.has(w.b.part)), ...e32Wires(e, esp, cap, adp, 'VOUT', esp, 'GND_2')];
  t.meta = { project: 'Hangar-X LoRa link', title: 'Control transmitter', author: 'Tewodros', page: 'Page 4 of 4' };
  t.notes = [...LORA_NOTES, 'Firmware: lora-link, env ctl_tx. The nRF24 transmitter with its radio unplugged; sticks, switches and their calibration stay as they are.',
    'E32 power: from the nRF24 adapter\'s 3.3 V socket pin. NOT from the 4xAA pack: fresh cells give over 6 V, the E32 takes 5.5 V at most.', 'The screen, fingerprint sensor and tag reader are not used by this program (unplug the tag reader: it shares the radio pins).'];
  return t;
}

// Project Q400 (Dash 8, twin): the plane flight controller with a second ESC on GPIO 19 and a separate 5 V supply
function hxQ400Fc() {
  const esp = P('esp32', 56, 32, { label: 'ESP32 flight controller' }, 180);
  const mpu = P('mpu6050', 22, 50, { label: 'MPU-6500/6050 (required)' });
  const baro = P('bmp280', 22, 62, { label: 'BMP280 (optional)' });
  const gps = P('gps', 22, 26, { label: 'GPS NEO-6M (optional)' }, 180);
  const rx = P('custom', 30, 76, { label: 'Receiver: same as the quad (rx_ppm)', left: '', right: 'PPM, 5V, GND, TLM' });
  const rp1 = P('resistor', 64, 77, { label: 'R1', value: '1k' }), rp2 = P('resistor', 73, 82, { label: 'R2', value: '2k' }, 90);
  const rb1 = P('resistor', 100, 79, { label: 'R3', value: '33k' }), rb2 = P('resistor', 113, 82, { label: 'R4', value: '10k' }, 90);
  const cbat = P('capacitor', 92, 85, { label: 'C1', value: '100nF' });
  const buz = P('buzzer', 2, 40, { label: 'Buzzer (optional)' }, 180);
  const sl = P('rgbled', 2, 70, { label: 'Status light' }, 180), slr = P('resistor', 20, 70, { label: 'R5', value: '330' }), slg = P('resistor', 20, 77, { label: 'R6', value: '330' });
  const bat = P('lipo', 54, 4, { label: 'LiPo 3S 11.1V', note: '3300 mAh, 25C+' });
  const conn = P('xt60', 86, 4, { label: 'XT60 + Y' });
  const pm = P('powermod', 60, 14, { label: 'Power module / 5V BEC' });
  const escL = P('esc', 112, 6, { label: 'Left ESC 30A', note: 'red 5V wire OUT' }), escR = P('esc', 112, 24, { label: 'Right ESC 30A', note: 'red 5V wire OUT' });
  const motL = P('motor', 138, 8, { label: 'ML', spin: 'cw' }), motR = P('motor', 138, 26, { label: 'MR', spin: 'ccw' });
  const ailL = P('servo', 94, 42, { label: 'Left aileron (9g)' }), ailR = P('servo', 94, 53, { label: 'Right aileron (9g)' }), ele = P('servo', 94, 64, { label: 'Elevator (9g)' });
  const rud = P('servo', 124, 42, { label: 'Rudder (9g)' }), nose = P('servo', 124, 53, { label: 'Nose wheel (9g)' });
  const parts = [esp, mpu, baro, gps, rx, rp1, rp2, rb1, rb2, cbat, buz, sl, slr, slg, bat, conn, pm, escL, escR, motL, motR, ailL, ailR, ele, rud, nose];
  const wires = [
    W(bat, '+', conn, 'in+', 'power', 'high'), W(bat, '-', conn, 'in-', 'ground', 'high'),
    W(conn, 'out+', pm, 'BAT+', 'power'), W(conn, 'out-', pm, 'BAT-', 'ground'),
    ...[[escL, motL, '27'], [escR, motR, '19']].flatMap(([e, m, pin]) => [
      W(conn, 'out+', e, '+', 'power', 'high'), W(conn, 'out-', e, '-', 'ground', 'high'),
      W(e, 'A', m, 'A', 'motor', 'high'), W(e, 'B', m, 'B', 'motor', 'high'), W(e, 'C', m, 'C', 'motor', 'high'),
      W(esp, pin, e, 'SIG'), W(e, 'GND', esp, 'GND', 'ground')]),
    W(pm, '5V', esp, 'VIN', 'power'), W(pm, 'GND', esp, 'GND', 'ground'),
    W(esp, '25', ailL, 'SIG'), W(esp, '25', ailR, 'SIG'), W(esp, '26', ele, 'SIG'), W(esp, '23', rud, 'SIG'), W(esp, '23', nose, 'SIG'),
    ...[ailL, ailR, ele, rud, nose].flatMap(sv => [W(pm, '5V', sv, '+', 'power'), W(sv, '-', esp, 'GND', 'ground')]),
    W(mpu, 'VCC', esp, '3V3', 'power'), W(mpu, 'GND', esp, 'GND_2', 'ground'), W(mpu, 'SDA', esp, '21', 'sda'), W(mpu, 'SCL', esp, '22', 'scl'),
    W(mpu, 'AD0', esp, 'GND_2', 'ground'),
    W(baro, 'VCC', esp, '3V3', 'power'), W(baro, 'GND', esp, 'GND_2', 'ground'), W(baro, 'SDA', esp, '21', 'sda'), W(baro, 'SCL', esp, '22', 'scl'),
    W(baro, 'CSB', esp, '3V3', 'power'), W(baro, 'SDO', esp, 'GND_2', 'ground'),
    W(gps, 'VCC', pm, '5V', 'power'), W(gps, 'GND', esp, 'GND_2', 'ground'), W(gps, 'TX', esp, '16', 'data'), W(gps, 'RX', esp, '17', 'data'),
    W(rx, 'PPM', rp1, '1'), W(rp1, '2', esp, '34'), W(rp2, '1', esp, '34'), W(rp2, '2', rx, 'GND', 'ground'),
    W(rx, '5V', pm, '5V', 'power'), W(rx, 'GND', esp, 'GND', 'ground'), W(esp, '4', rx, 'TLM', 'data'),
    W(conn, 'out+', rb1, '1', 'sense'), W(rb1, '2', esp, '35', 'sense'), W(rb2, '1', esp, '35', 'sense'), W(rb2, '2', esp, 'GND', 'ground'),
    W(cbat, '1', esp, '35', 'sense'), W(cbat, '2', esp, 'GND', 'ground'),
    ...buzzerDriver(parts, buz, esp, '13', pm, '5V', esp, 'GND_2'),
    W(esp, '32', slr, '2'), W(slr, '1', sl, 'R'), W(esp, '33', slg, '2'), W(slg, '1', sl, 'G'), W(sl, 'GND', esp, 'GND', 'ground'),
  ];
  return { parts, wires, meta: { project: 'Hangar-X Dash 8 Q400', title: 'Flight controller (twin)', author: 'Tewodros', page: 'Page 1 of 3' },
    notes: ['Firmware: plane-new, target fc, setting twin = 1. Receiver + transmitter: the SAME as every aircraft (pages 2-3).',
            'GPIO27 LEFT ESC, GPIO19 RIGHT ESC (same throttle). GPIO25 both ailerons, 26 elevator, 23 rudder + nose wheel (Y-leads).',
            '5 V comes ONLY from the power module: pull the red wire out of BOTH ESC plugs and insulate it. Never join two 5 V supplies.',
            'Seen from behind: left prop clockwise, right prop counter-clockwise. Wrong way: swap two of the three motor wires.',
            'R1/R2 drop PPM 5 V->3.3 V. R3/R4 + C1 = 3S monitor on GPIO35. GPIO4 -> receiver RX0 through the diode on the receiver board.'] };
}
export const SCHEMATIC_TEMPLATES = {
  ymfc: { label: 'YMFC-AL quadcopter (your old schematic)', build: ymfc },
  handheld: { label: 'ESP32 handheld attitude indicator', build: handheld },
  rcplane: { label: 'RC plane (receiver, ESC, servos)', build: rcPlane },
  hxfc: { label: 'Hangar-X quad: ESP32 flight controller', build: () => labelNets(hxFc(), [['GND', ['esp32', 'GND'], ['esp32', 'GND_2']], ['3V3', ['esp32', '3V3']], ['5V', ['powermod', '5V']]]) },
  hxplanefc: { label: 'Hangar-X plane: ESP32 flight controller, ESC & servos', build: () => labelNets(hxPlaneFc(), [['GND', ['esp32', 'GND'], ['esp32', 'GND_2']], ['3V3', ['esp32', '3V3']], ['5V', ['esc', '5V']]]) },
  hxq400fc: { label: 'Hangar-X Q400 twin: ESP32 flight controller, 2 ESCs & servos', build: () => labelNets(hxQ400Fc(), [['GND', ['esp32', 'GND'], ['esp32', 'GND_2']], ['3V3', ['esp32', '3V3']], ['5V', ['powermod', '5V']]]) },
  hxplane: { label: 'Hangar-X plane without a flight controller (receiver to servos)', build: () => labelNets(hxPlane(), [['GND', ['arduino_nano', 'GND'], ['arduino_nano', 'GND_2']], ['5V', ['arduino_nano', '5V']]]) },
  hxtx: { label: 'Hangar-X RC transmitter (ESP32 + nRF24)', build: () => labelNets(hxTx(), [['GND', ['esp32', 'GND'], ['esp32', 'GND_2']], ['3V3', ['esp32', '3V3']]]) },
  hxrx: { label: 'Hangar-X RC receiver (Nano + nRF24), quad and plane', build: () => labelNets(hxRx(), [['GND', ['arduino_nano', 'GND'], ['arduino_nano', 'GND_2']], ['5V', ['arduino_nano', '5V']]]) },
  hxrxplane: { label: 'Hangar-X RC receiver, PWM outputs (plane without FC)', build: () => labelNets(hxRxPlane(), [['GND', ['arduino_nano', 'GND'], ['arduino_nano', 'GND_2']], ['5V', ['arduino_nano', '5V']]]) },
  hxlorair: { label: 'LoRa tracker: in the aircraft (ESP32 + E32)', build: () => labelNets(hxLoraAir(), [['GND', ['esp32', 'GND'], ['esp32', 'GND_2']], ['3V3', ['esp32', '3V3']], ['5V', ['esp32', 'VIN']]]) },
  hxloraground: { label: 'LoRa tracker: on the ground (ESP32 + E32)', build: () => labelNets(hxLoraGround(), [['GND', ['esp32', 'GND'], ['esp32', 'GND_2']], ['3V3', ['esp32', '3V3']], ['5V', ['esp32', 'VIN']]]) },
  hxlorarx: { label: 'LoRa control: receiver (ESP32 + E32)', build: () => labelNets(hxLoraRx(), [['GND', ['esp32', 'GND'], ['esp32', 'GND_2']], ['3V3', ['esp32', '3V3']], ['5V', ['esp32', 'VIN']]]) },
  hxloratx: { label: 'LoRa control: transmitter (ESP32 + E32)', build: () => labelNets(hxLoraTx(), [['GND', ['esp32', 'GND'], ['esp32', 'GND_2']], ['3V3', ['esp32', '3V3']]]) },
  blank: { label: 'Blank sheet', build: () => ({ parts: [], wires: [], meta: { project: '', title: 'Schematic', author: '', page: 'Page 1 of 1' }, notes: [] }) },
};
export const newId = id;

// =====================================================================
// Wiring check (ERC): classic mistakes to catch before soldering.
// Works on the nets (groups of pins joined by wires; a resistor or any
// other part separates nets). Conservative on purpose: it names likely
// mistakes, it doesn't prove a circuit right.
// =====================================================================
export function wiringNets(sch) {
  const parent = new Map(), key = e => `${e.part}|${e.pin}`;
  const find = k => { while (parent.get(k) !== k) { parent.set(k, parent.get(parent.get(k))); k = parent.get(k); } return k; };
  const add = k => { if (!parent.has(k)) parent.set(k, k); };
  for (const w of sch.wires) { const a = key(w.a), b = key(w.b); add(a); add(b); parent.set(find(a), find(b)); }
  const nets = new Map();
  for (const k of parent.keys()) { const r = find(k); if (!nets.has(r)) nets.set(r, []); nets.get(r).push(k); }
  return [...nets.values()].map(keys => keys.map(k => { const [part, pin] = k.split('|'); return { part, pin }; }));
}

export function checkWiring(sch) {
  const partBy = new Map(sch.parts.map(p => [p.id, p]));
  const name = e => (e.pin || '').replace(/_\d+$/, '').toUpperCase();
  const label = e => { const p = partBy.get(e.part); return `${p ? (p.props?.label || p.kind) : '?'} ${e.pin}`; };
  const kind = e => (partBy.get(e.part) || {}).kind;
  // A buzzer's - is switched by a transistor (low-side driver), not a ground.
  const isGnd = e => { const n = name(e); return n === 'GND' || (/-$/.test(n) && kind(e) !== 'buzzer'); };
  const is5V = e => ['5V', 'VIN'].includes(name(e)) && kind(e) !== 'custom';      // a 5 V rail (not a module's "+5V" input label)
  const is3V3 = e => ['3V3', '3.3V'].includes(name(e));
  const isSupply = e => is5V(e) || is3V3(e) || /^(B\+|BAT\+|OUT\+|IN\+|\+)$/.test(name(e));
  const isEspGpio = e => kind(e) === 'esp32' && /^(\d+|VP\/36|VN\/39|TX0|RX0)$/.test(e.pin);
  const isNanoIo = e => ['arduino_nano', 'arduino_uno', 'arduino_mega', 'arduino_promini'].includes(kind(e)) && /^(D\d+|A\d|TX\d?|RX\d?)$/.test(name(e));
  const isTx = e => /^(TX|TXD|TX\d)$/.test(name(e)), isRx = e => /^(RX|RXD|RX\d)$/.test(name(e));
  const issues = [];
  // Inside a part: pins with the same name (GND, GND_2) are one connection, and so
  // are its ground pins (a charger's B- and OUT-, a regulator's IN- and OUT-).
  const extra = [];
  for (const p of sch.parts) {
    const used = [...new Set(sch.wires.flatMap(w => [w.a, w.b]).filter(e => e.part === p.id).map(e => e.pin))];
    const groups = new Map();
    for (const pin of used) {
      const e = { part: p.id, pin }, k = isGnd(e) ? 'GND' : name(e);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(pin);
    }
    for (const pins of groups.values()) for (let i = 1; i < pins.length; i++) extra.push({ a: { part: p.id, pin: pins[0] }, b: { part: p.id, pin: pins[i] } });
  }
  const nets = wiringNets({ wires: [...sch.wires, ...extra] });
  for (const net of nets) {
    const parts = [...new Set(net.map(e => e.part))];
    const f = fn => net.filter(fn);
    const g = f(isGnd), s5 = f(is5V), s3 = f(is3V3), sup = f(isSupply), io = f(isEspGpio);
    if (s5.length && s3.length)
      issues.push({ level: 'error', text: `5 V joined to 3.3 V: ${label(s5[0])} ↔ ${label(s3[0])}`, parts });
    if (g.length && sup.length)
      issues.push({ level: 'error', text: `Supply shorted to ground: ${label(sup[0])} ↔ ${label(g[0])}`, parts });
    if (io.length && s5.length)
      issues.push({ level: 'error', text: `5 V straight onto an ESP32 pin (3.3 V max): ${label(io[0])} ↔ ${label(s5[0])}. Use a divider.`, parts });
    const nano = f(isNanoIo);
    if (io.length && nano.length)
      issues.push({ level: 'warn', text: `ESP32 ${io[0].pin} wired straight to ${label(nano[0])} (5 V logic): fine if the ESP32 sends, needs a divider if the 5 V board sends.`, parts });
    const tx = f(isTx), rx = f(isRx);
    if (tx.length > 1 && !rx.length) issues.push({ level: 'warn', text: `TX wired to TX: ${tx.map(label).join(' ↔ ')} (TX goes to RX)`, parts });
    if (rx.length > 1 && !tx.length) issues.push({ level: 'warn', text: `RX wired to RX: ${rx.map(label).join(' ↔ ')} (RX goes to TX)`, parts });
    const sda = f(e => name(e) === 'SDA'), scl = f(e => name(e) === 'SCL');
    if (sda.length && scl.length) issues.push({ level: 'error', text: `SDA joined to SCL: ${label(sda[0])} ↔ ${label(scl[0])}`, parts });
  }
  const gndNets = nets.filter(net => net.some(isGnd));
  if (gndNets.length > 1)
    issues.push({ level: 'warn', text: `Grounds in ${gndNets.length} separate groups: every ground must be connected together.`,
      parts: [...new Set(gndNets.slice(1).flat().map(e => e.part))] });
  return issues;
}

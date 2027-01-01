// parts-master.js — the ONE parts list of the Hangar-X builds.
// The app's Parts guide, the buying checklist, the Budget examples, every PARTS.md, the
// three root shopping guides and BUYING-CHECKLIST.html are all made from it:
//   node tools/update-shop.mjs        live Vector 4 prices + stock -> js/shop-prices.js
//   node tools/make-parts-docs.mjs    rewrites the documents
//   node tools/check-parts.mjs        compares this list with the schematics, links, docs
// Never type a price here: prices only come from js/shop-prices.js (0 = not sold there).
//
// Item: id = buying-checklist tick, pid = Parts-guide tick + picture, n = how many,
//   shop = [[slug, count, what to ask for]], alt = [[label, slug]], need = req | opt | tool,
//   have = Teddy already has it ('yes', or a text when something still needs checking),
//   sch = what it covers on the schematic, ask = check this at the counter.
const HX_BOM = (() => {
  'use strict';
  const LED_ASK = 'Vector 4 lists this LED as COMMON ANODE. Either type works, but the wiring and one firmware setting differ, so test one with a multimeter first (diode mode, red probe on the longest leg: if the others light, it is common anode).';
  const LED = (id, pid, who, have) => ({ id, pid, name: `RGB LED 5 mm, 4 legs + 2 × 330 Ω (${who} status light)`, n: 1, need: 'opt', shop: [['rgb-led-diode', 1], ['resistor', 2, '330 Ω']], have, mass: 1,
    sch: ['rgbled*1', 'resistor:330*2'], note: 'Green = good, yellow = waiting or warning, red = problem. Common cathode: longest leg to GND. Common anode: longest leg to the plus side and STATUS_LED_COMMON_ANODE = 1 in the firmware (see WIRING.md).', ask: LED_ASK });
  const BUZ = (id, pid, who, plus, have) => ({ id, pid, name: `Buzzer 12095, active, 2 pins (${who})`, n: 1, need: 'opt', shop: [['buzzer', 1]], have, mass: 2, sch: ['buzzer*1'],
    note: `+ leg to ${plus}, − leg to the transistor's collector. It needs the transistor driver (next item): an ESP32 or Nano pin should not feed it directly.`, ask: 'Must be ACTIVE: it beeps by itself on 3–5 V. One that only clicks is passive (then set BUZZER_IS_PASSIVE true).' });
  const NPN = (id, pid, who, pin) => ({ id, pid, name: `Buzzer driver: NPN transistor S8050 or 2N2222 + 1 kΩ (${who})`, n: 1, need: 'opt', shop: [['s8050-npn-transistor', 1], ['resistor', 1, '1 kΩ']], alt: [['2N2222', '2n2222-npn-transistor']],
    sch: ['npn*1', 'resistor:1k*1'], note: `${pin} → 1 kΩ → base, emitter → GND, collector → buzzer −. Needed whenever you fit the bare 2-pin buzzer; a 3-pin "active buzzer module" has it built in. Legs, writing facing you: E, B, C.` });
  const OLED = (id, pid, who, have) => ({ id, pid, name: `OLED screen 0.96" SSD1306, I²C, 4 pins (${who})`, n: 1, need: 'opt', shop: [['0-96-inch-oled-module', 1]], alt: [['1.3" SH1106', '1-3-inch-oled']], have, mass: 3, sch: ['oled*1'],
    note: 'Pins GND, VCC, SCL, SDA; some boards print GND, VCC, SDA, SCL, so follow the labels on yours. 1.3" boards need OLED_SH1106 = true. The screen out of the old toy transmitter is not an I²C OLED unless it has these four pins.' });

  // ------------------------------------------------------------ Transmitter
  const TX = { key: 'tx', title: 'Transmitter (in your hands)', items: [
    { id: 'tx-esp32', pid: 'tx-esp', name: 'ESP32 DevKit V1, 30-pin (ESP32-WROOM-32)', n: 1, need: 'req', shop: [['esp32-wroom-wifi-board', 1]], have: 'yes', sch: ['esp32*1'], ask: '30 pins (15 + 15), not 38, and a WROOM module, not WROVER.' },
    { id: 'tx-nrf', pid: 'tx-nrf', name: 'nRF24L01+ radio module (PA+LNA with antenna for range)', n: 1, need: 'req', shop: [['nrf24l01-pa-lna', 1]], have: 'Waiting for this version to be back in stock. The one you had doesn\'t work, so you need two: one here, one in the receiver.', sch: ['nrf24*1'], note: 'Must be the plus version: the old chip has no 250 kbps mode and the firmware refuses it. Never power the PA+LNA one without its antenna.', ask: 'Read the chip: it must say nRF24L01+ (with the plus).' },
    { id: 'tx-adapter', pid: 'tx-adp', name: 'nRF24 adapter board (3.3 V regulator, YL-105)', n: 1, need: 'req', shop: [['nrf-adapter', 1]], have: 'yes', sch: ['ams1117*1'], note: 'Its pins: a 2-pin header (VCC, GND) and a 6-pin header (CE, CSN, SCK, MO, MI, IRQ). They point up, so it joins the board with a cable. Needs about 4.8 V in.' },
    { id: 'tx-cap100u', pid: 'tx-cap', name: 'Capacitor 100 µF electrolytic (10 V or more)', n: 1, need: 'req', shop: [['electrolytic-capacitor', 1, '100 µF']], have: 'yes', sch: ['capacitor:100uF*1'], note: 'Across the radio supply. The long leg is +.' },
    { id: 'tx-sticks', pid: 'sticks', name: '2-axis stick assemblies from the old transmitter (RJ1313T, 5 kΩ)', n: 2, need: 'req', shop: [], alt: [['new joystick module (10 kΩ, both axes spring back)', 'joystick-module']], have: 'yes', sch: ['thumbstick*2'], note: 'Six pins each, three per pot: the middle one is the wiper. Left stick = throttle / yaw; its throttle axis stays where you leave it. Before soldering, measure end to end on each pot: about 5 kΩ.' },
    { id: 'tx-ends470', pid: 'tx-ends', name: 'Resistors 470 Ω (stick pot GND ends)', n: 4, need: 'req', shop: [['resistor', 4, '470 Ω']], have: 'Not bought yet.', sch: ['resistor:470*4'], note: 'One per stick axis. Calibration is refused without them. Not bought? Two 1 kΩ side by side (both ends joined) make 500 Ω, which works just as well: 8 extra 1 kΩ for the 4 places.' },
    { id: 'tx-ends1k', pid: 'tx-ends1k', name: 'Resistors 1 kΩ (stick pot 3.3 V ends)', n: 4, need: 'req', shop: [['resistor', 4, '1 kΩ']], have: 'yes', sch: ['resistor:1k*4'], note: 'One per stick axis, between the pot and 3.3 V. 1 kΩ in all: transmitter 5 (4 here + 1 buzzer driver), receiver 1, one flight controller 4. That is 10; you have about 10 to 16, so buy real 470 Ω ones instead of pairing 1 kΩ.' },
    { id: 'tx-pd', pid: 'tx-pd', name: 'Resistors 100 kΩ (stick wiper pull-downs)', n: 4, need: 'req', shop: [['resistor', 4, '100 kΩ']], have: 'yes', sch: ['resistor:100k*4'], note: 'A broken stick wire then reads 0 V and is reported as a stick fault.' },
    { id: 'tx-arm', pid: 'switches', name: 'ARM switch: 2-position rocker KCD11 (ON-OFF, 2 pins)', n: 1, need: 'req', shop: [['kcd11', 1]], have: 'yes', sch: ['switch*1'], note: 'Either pin to GPIO 25, the other to GND. Mount it so ON is a deliberate push.' },
    { id: 'tx-sw3', pid: 'switches3', name: 'MODE and AUX switches: 3-position toggle ON-OFF-ON (MTS-203)', n: 2, need: 'req', shop: [['toggle-switch', 2]], alt: [['3-position slide switch', 'slide-switch-2']], have: 'yes', sch: ['switch3*2'], note: 'Six pins = two switches in one. Use one row of three only: middle pin to GND, outer pins to the GPIOs. Check with a multimeter: in the middle position the middle pin must connect to nothing.', ask: 'Three positions with the middle OFF.' },
    { id: 'tx-power', pid: 'pwr-sw', name: 'Power switch: 2-position rocker KCD11', n: 1, need: 'req', shop: [['kcd11', 1]], have: 'yes', sch: ['switch*1'], note: 'Between the 4×AA + wire and everything else.' },
    { id: 'tx-holder', pid: 'tx-aa', name: '4 × AA battery holder', n: 1, need: 'req', shop: [['battery-holder', 1]], sch: ['aapack*1'], have: 'Look in the old case first: it may already have a 4×AA holder.', note: 'Series holder: 6 V alkaline or 4.8 V NiMH.' },
    { id: 'tx-aa', pid: 'tx-cells', name: '4 × AA batteries (alkaline or NiMH)', n: 1, need: 'req', shop: [], local: 'any supermarket' },
    { id: 'tx-div', pid: 'r-tx', name: 'Resistors 220 kΩ + 100 kΩ (transmitter battery monitor)', n: 1, need: 'req', shop: [['resistor', 1, '220 kΩ'], ['resistor', 1, '100 kΩ']], have: 'yes', sch: ['resistor:220k*1', 'resistor:100k*1'] },
    { id: 'tx-cap100n', pid: 'tx-cap-batt', name: 'Ceramic capacitor 100 nF (code 104), GPIO 35 to GND', n: 1, need: 'req', shop: [['ceramic-capacitor', 1, '100 nF']], have: 'yes', sch: ['capacitor:100nF*1'], note: 'The 68 nF ones you bought (code 683) work here: it only smooths the reading.' },
    { id: 'tx-case', pid: 'case', name: 'Case of the old toy transmitter', n: 1, need: 'req', shop: [], have: 'yes', local: 'reused' },
    { id: 'tx-boot', pid: 'case', name: 'Push button for the case front (second BOOT button)', n: 1, need: 'req', shop: [], have: 'Use one of the push buttons from the old transmitter.', local: 'reused', note: 'Across the two contacts of the ESP32\'s own BOOT button, so you can calibrate and change pages with the case closed.' },
    BUZ('tx-buzzer', 'tx-buzz', 'transmitter', '3.3 V', 'yes'), NPN('tx-npn', 'tx-npn', 'transmitter', 'GPIO 27'),
    { id: 'tx-finger', pid: 'tx-finger', name: 'Fingerprint sensor, R307 / AS608 type (pilot lock)', n: 1, need: 'opt', shop: [['r307-finger-print-sensor', 1]], alt: [['AS608', 'as608']], have: 'yes', sch: ['finger*1'], ask: 'Read its label before connecting: this board gives it 3.3 V. A 5 V type stays silent.', note: 'The transmitter then arms only after a saved finger touched it. TX → GPIO 34, RX → GPIO 2, 3.3 V, GND. See "Pilot lock" in rc-link-new/WIRING.md.' },
    { id: 'tx-tag', pid: 'tx-tag', name: 'Tag reader RC522 (13.56 MHz) with card and key fob (aircraft tags)', n: 1, need: 'opt', shop: [['rfid', 1]], have: 'yes', sch: ['rc522*1'], note: 'Stick one tag on each aircraft: touching it with the transmitter selects the right model number. 3.3 V only. More tags: the shop sells an "RFID Card"; ask for the 13.56 MHz kind (MIFARE / NTAG), not 125 kHz. See "Aircraft tags" in rc-link-new/WIRING.md.' },
    LED('tx-led', 'tx-led', 'transmitter', 'yes'), OLED('tx-oled', 'tx-oled', 'transmitter', 'yes'),
  ] };

  // --------------------------------------------------------------- Receiver
  const RX = { key: 'rx', title: 'Receiver (in the aircraft: the same one for quad and planes)', items: [
    { id: 'rx-nano', pid: 'nano', name: 'Arduino Nano (ATmega328P, 5 V, 16 MHz)', n: 1, need: 'req', shop: [['arduino-nano', 1]], have: 'yes', mass: 7, sch: ['arduino_nano*1'], note: 'Uploaded from the Windows PC.' },
    { id: 'rx-nrf', pid: 'rx-nrf', name: 'nRF24L01+ radio module (PA+LNA with antenna for range)', n: 1, need: 'req', shop: [['nrf24l01-pa-lna', 1]], have: 'Waiting for this version to be back in stock: buy it together with the transmitter\'s.', mass: 6, sch: ['nrf24*1'], ask: 'Read the chip: nRF24L01+ (with the plus).' },
    { id: 'rx-adapter', pid: 'rx-adp', name: 'nRF24 adapter board (3.3 V regulator, YL-105)', n: 1, need: 'req', shop: [['nrf-adapter', 1]], have: 'yes', sch: ['ams1117*1'], note: "The Nano's own 3.3 V pin is too weak for the radio. Hot-glue the module into its socket: vibration can work it loose." },
    { id: 'rx-cap100u', pid: 'rx-cap', name: 'Capacitor 100 µF electrolytic (10 V or more)', n: 1, need: 'req', shop: [['electrolytic-capacitor', 1, '100 µF']], have: 'yes', sch: ['capacitor:100uF*1'], note: 'Across the radio supply. The long leg is +.' },
    { id: 'rx-c2', pid: 'rx-c2', name: 'Capacitor 470 µF electrolytic (10 V or more)', n: 1, need: 'req', shop: [['electrolytic-capacitor', 1, '470 µF 25 V']], have: 'Not bought yet.', sch: ['capacitor:470uF*1'], note: 'Across the Nano 5 V / GND: it rides through power dips so the receiver never resets in the air. Bench tests on USB work without it; fit it before flying.' },
    { id: 'rx-d1', pid: 'rx-d1', name: 'Schottky diode 1N5819 (telemetry wire)', n: 1, need: 'req', shop: [['1n5819-schottky-diode', 1]], sch: ['diode*1'], note: "Between Nano D0 and flight controller GPIO 4, stripe toward the flight controller: it keeps the Nano's 5 V off the ESP32. BAT43 works too (not sold at Vector 4). A normal 1N4007 is not a good swap.", ask: 'Schottky: 1N5819.' },
    BUZ('rx-buzzer', 'rx-alarm', 'receiver, lost-model alarm', '5 V', 'yes'), NPN('rx-npn', 'rx-npn', 'receiver', 'A2'),
    LED('rx-led', 'rx-led', 'receiver', 'yes'),
    { id: 'rx-bind', pid: 'rx-bind', name: 'Jumper cap or a short wire (bind: A5 to GND, once)', n: 1, need: 'opt', shop: [['jumper-cap', 1]], note: 'Only for binding. Take it out afterwards.' },
    { id: 'rx-shifter', pid: 'shifter', name: 'Logic level shifter 3.3 V → 5 V (only if telemetry never appears)', n: 1, need: 'opt', shop: [['757-i2c', 1]], note: "Don't buy it up front: the Schottky diode normally does the job." },
  ] };

  // ------------------------------------------------- Boards, headers, wires
  const SHARED = { key: 'shared', title: 'Boards, headers and wires (for all the electronics)', items: [
    { id: 'sh-pcb', pid: 'perf', name: 'Perfboard with a SEPARATE copper ring round every hole (7×9 cm; receiver 5×7 cm)', n: 1, need: 'req', shop: [['pcb-board-1015cm', 1]], have: 'yes', note: 'One board per device: transmitter and flight controller 24 × 30 holes, receiver 18 × 24 holes. A bigger one (10×15 cm) is fine: use one corner or cut it.', ask: 'Vector 4 sells two 10×15 cm boards that look alike. Right: a separate ring round every hole. Wrong: long copper lines (strip board), which join every hole in a line.' },
    { id: 'sh-headers', pid: 'hdr-male', name: 'Male pin header strip, 40 pins', n: 1, need: 'req', shop: [['pin-header', 1]], have: 'yes', note: 'For the plugs J1–J8 and the radio cable.' },
    { id: 'sh-female', pid: 'hdr-female', name: 'Female pin header strips, 40 pins (cut to 15 for the ESP32 and the Nano)', n: 2, need: 'req', shop: [['pin-header', 2, 'female']], note: 'Two 15-pin rows per ESP32 or Nano, 8 + 6 pins for the sensors. A cut wastes one pin, so a strip gives two 15-pin pieces: two strips cover the transmitter and the receiver, one more per flight controller.', ask: 'FEMALE strips, 2.54 mm. Is the listed price per strip?' },
    { id: 'sh-jumpers', pid: 'jumpers', name: 'Jumper wires', n: 1, need: 'req', shop: [['40-pieces-jumper-wires', 1]], have: 'Check the ends: the plugs in the guide need FEMALE ends; male-male ones only fit the breadboard.', note: 'Female-female for screens, sensors and the radio cable; female-male for the breadboard test. No female ones? Cut a wire and solder its end straight on.', ask: "Vector 4 lists only male-male. Ask for female-female and female-male." },
    { id: 'sh-breadboard', pid: 'breadboard', name: 'Breadboard, 830 holes (test everything before soldering)', n: 1, need: 'opt', shop: [['breadboard', 1]] },
  ] };

  // ------------------------------------------- Flight controller electronics
  const fcItems = (p, q) => {   // p = id prefix, q = picture prefix: quad 'fc' / plane 'c'
    const quad = p === 'fc';
    return [
      { id: `${p}-esp32`, pid: quad ? 'fc-esp' : 'pfc-esp', name: 'ESP32 DevKit V1, 30-pin (flight controller)', n: 1, need: 'req', shop: [['esp32-wroom-wifi-board', 1]], mass: 10, sch: ['esp32*1'], note: quad ? 'A second one: the first is in the transmitter.' : 'Same board as the quad\'s: flash plane-new, target fc.', ask: '30 pins, WROOM module.' },
      { id: `${p}-imu`, pid: quad ? 'mpu' : 'pfc-imu', name: 'IMU: MPU-6050 (GY-521) or MPU-6500', n: 1, need: 'req', shop: [['mpu6050', 1]], alt: [['MPU-6500 (less noise)', 'mpu6500']], have: 'You have one MPU-6050, untested: setup command s says "IMU ok" when it works. A second aircraft needs its own.', mass: 3, sch: ['mpu6050*1'], note: 'Powered from 3.3 V. AD0 to GND. An MPU-6500 board has more pins: NCS to 3.3 V.' },
      { id: `${p}-ppmdiv`, pid: quad ? 'r-ppm' : 'pfc-res', name: 'PPM divider: 1 kΩ + 2 kΩ', n: 1, need: 'req', shop: [['resistor', 3, '1 kΩ']], have: 'yes', sch: ['resistor:1k*1', 'resistor:2k*1'], note: '2 kΩ is not sold: put two 1 kΩ in series, or use 1.8 kΩ (3.2 V, also fine). Not 2.2 kΩ: that gives 3.4 V, too much for the pin.' },
      { id: `${p}-batt`, pid: quad ? 'r-batt' : 'pfc-batt', name: 'Battery monitor: 33 kΩ + 10 kΩ', n: 1, need: 'opt', shop: [['resistor', 1, '33 kΩ'], ['resistor', 1, '10 kΩ']], have: 'yes', sch: ['resistor:33k*1', 'resistor:10k*1'], note: 'For a 3S pack only (4S needs 47 kΩ + 10 kΩ and a setting). Without it: one 10 kΩ from GPIO 35 to GND.' },
      { id: `${p}-battcap`, pid: quad ? 'r-batt-cap' : 'pfc-battcap', name: 'Ceramic capacitor 100 nF (code 104), GPIO 35 to GND', n: 1, need: 'opt', shop: [['ceramic-capacitor', 1, '100 nF']], have: 'yes', sch: ['capacitor:100nF*1'], note: 'Your 68 nF ones (code 683) work here too.' },
      { id: `${p}-baro`, pid: quad ? 'baro' : 'pfc-baro', name: 'Barometer BMP280 / BME280', n: 1, need: 'opt', shop: [['gy-bme280', 1]], mass: 2, sch: ['bmp280*1'], note: quad ? 'Altitude hold and a soft automatic landing. Cover it with open-cell foam.' : 'Cruise height hold, Return home and the landing flare. Inside the fuselage, under open-cell foam.', ask: 'BMP280 or BME280 (not MS5611 or BMP180).' },
      ...(quad ? [
        { id: 'fc-m8n', pid: 'gps', name: 'GPS NEO-M8N with built-in compass', n: 1, need: 'opt', shop: [['gps-module-neo-m8n', 1]], mass: 22, sch: ['gpsm8n*1'], note: 'Position hold and Return home. Cheaper: the NEO-6M you have + the separate compass (next item).', ask: 'Does it have a compass inside (4 GPS wires + SDA and SCL)?' },
        { id: 'fc-hmc', pid: 'compass', name: 'Compass HMC5883L (GY-273), to go with your NEO-6M', n: 1, need: 'opt', shop: [['hmc5883l', 1]], alt: [['NEO-6M GPS', 'gps-module-neo-6m']], note: 'Instead of the M8N. SDA → GPIO 18, SCL → GPIO 19, on the mast.' },
        { id: 'fc-pulldown', pid: 'r-esc-pd', name: 'Resistors 10 kΩ (ESC signal pull-downs)', n: 4, need: 'opt', shop: [['resistor', 4, '10 kΩ']], have: 'yes', note: 'Keep the ESC signals quiet while the ESP32 starts.' },
      ] : [
        { id: 'c-gps', pid: 'pfc-gps', name: 'GPS NEO-6M', n: 1, need: 'opt', shop: [['gps-module-neo-6m', 1]], alt: [['NEO-M8N', 'gps-module-neo-m8n']], have: 'yes', mass: 12, sch: ['gps*1'], note: 'Return home and circling over home. Without it, a lost link glides down at once.' },
      ]),
      BUZ(`${p}-buzzer`, quad ? 'fc-buzz' : 'pfc-buzz', 'flight controller', '5 V'), NPN(`${p}-npn`, quad ? 'fc-npn' : 'pfc-npn', 'flight controller', 'GPIO 13'),
      LED(`${p}-led`, quad ? 'fc-led' : 'pfc-led', 'flight controller', 'yes'),
      ...(quad ? [OLED('fc-oled', 'fc-oled', 'flight controller', 'yes'),
        { id: 'fc-exp', pid: 'exp', name: 'ESP32 30-pin expansion board (instead of soldering)', n: 1, need: 'opt', shop: [['esp32-expansion-board-30pin', 1]], note: 'Good for the bench. The dividers and the buzzer driver still need a small perfboard.' }] : []),
    ];
  };
  const LIPO = (id, pid) => ({ id, pid, name: 'LiPo 3S 11.1 V, 2200–3300 mAh, 25C or more', n: 1, need: 'req', shop: [['lipo-battery-11-1v-3300mah', 1]], alt: [['4000 mAh', 'lipo-battery-11-1v-4000mah'], ['5200 mAh (heavy)', 'lipo-battery-11-1v-5200mah']], mass: 270, sch: ['lipo*1'], ask: 'Which plug is on it (XT60?) and what C rating? Every 3S pack was out of stock online.' });
  const CHARGER = (id, pid) => ({ id, pid, name: 'LiPo balance charger (IMAX B3 or B6)', n: 1, need: 'req', shop: [['imax-b3-lipo-battery-charger', 1]], alt: [['IMAX B6 V2', 'imax-b6-v2-battery-charger']], ask: 'Both were out of stock online: ask when they come. The only charger in stock is a big 1080 W one: far too expensive for this.' });
  const XT = (id, pid, name) => ({ id, pid, name, n: 1, need: 'req', shop: [['xt-60-connector', 1]], mass: 8, sch: ['xt60*1'] });
  const BAG = (id, pid) => ({ id, pid, name: 'LiPo safety bag', n: 1, need: 'opt', shop: [], local: 'not sold at Vector 4; strongly recommended', note: 'Charge and store the pack in it, never unattended.' });

  // ------------------------------------------------------------------- Quad
  const QUAD = { key: 'quad', title: 'Quad: frame, motors, power', items: [
    { id: 'fc-frame', pid: 'frame', name: 'F450 frame (its bottom plate is the power distribution board)', n: 1, need: 'req', shop: [['f450', 1]], mass: 280, sch: ['pdb*1'] },
    { id: 'fc-motors', pid: 'motors', name: 'Brushless motors A2212 1000 KV', n: 4, need: 'req', shop: [['brushless-dc-motor', 4]], mass: 55, sch: ['motor*4'], ask: 'Two with left-hand and two with right-hand prop nuts, or all the same plus nylon lock nuts.' },
    { id: 'fc-esc', pid: 'escs', name: 'ESC 30 A (HW30A, 2–4S)', n: 4, need: 'req', shop: [['esc-30a', 4]], mass: 25, sch: ['esc*4'], note: 'Must accept a 3.3 V signal at 250 Hz. Cut or tape over all four red +5 V signal-plug wires.' },
    { id: 'fc-props', pid: 'props', name: 'Propellers 10×4.5 (CW + CCW pairs)', n: 2, need: 'req', shop: [['propeller', 2]], mass: 20, note: 'You need 2 CW + 2 CCW, plus spares.', ask: 'What is in one pack? If it is 2 CW + 2 CCW, one pack is enough.' },
    LIPO('fc-lipo', 'lipo3s'), XT('fc-xt60', 'xt60', 'XT60 connectors'),
    { id: 'fc-pm', pid: 'pm', name: 'Power module 5.3 V / 3 A', n: 1, need: 'req', shop: [['power-module', 1]], mass: 15, sch: ['powermod*1'], note: 'Feeds the ESP32 (VIN) and the receiver.', ask: 'Which connectors does it have (XT60)?' },
    CHARGER('fc-charger', 'charger'),
    { id: 'fc-misc', pid: 'foam', name: 'Soft double-sided foam tape, open-cell foam, 12–14 AWG wire, zip ties, 4 nylon M3 standoffs', n: 1, need: 'req', shop: [], local: 'hardware or electronics shop', note: 'Foam tape goes under the IMU, open-cell foam over the barometer.' },
    BAG('fc-bag', 'lipobag'),
  ] };
  const QUADFC = { key: 'fc', title: 'Quad flight controller and sensors', items: fcItems('fc') };

  // ------------------------------------------------------------------ Plane
  const PLANE = { key: 'plane', title: 'Plane: airframe, motor, servos, power', items: [
    { id: 'c-foam', pid: 'foamboard', name: 'Foam board sheets, 5 mm', n: 4, need: 'req', shop: [], local: 'stationery or craft shop', mass: 45 },
    { id: 'c-link', pid: 'pushrods', name: 'Wing spar tubes, control horns, pushrods, hinge tape, 2 × M4 nylon bolts', n: 1, need: 'req', shop: [], local: 'hobby or kite shop (tubes), or reuse wire and plastic', mass: 45, note: 'Spar: Cessna 2 × 34 cm of 8 mm carbon tube (or hardwood dowel), DA-40 2 × 25 cm of 6 mm carbon tube. Pushrods: 1.5 to 2 mm steel wire.' },
    { id: 'c-gear', pid: 'gear-tri', name: 'Landing gear: 2.5 mm wire + 3 wheels', n: 1, need: 'req', shop: [], local: 'hobby or hardware shop', mass: 36 },
    { id: 'c-firewall', pid: 'foam', name: 'Plywood firewall (3 mm) and hook-and-loop battery strap', n: 1, need: 'req', shop: [], local: 'hardware shop', mass: 15 },
    { id: 'c-motor', pid: 'motor2814', name: 'Brushless motor 2814 1400 KV + prop adapter', n: 1, need: 'req', shop: [['brushless-motor-2814-1400kv', 1]], mass: 70, sch: ['motor*1'], ask: 'Is the prop adapter included, and which size?' },
    { id: 'c-esc', pid: 'esc-bec', name: 'ESC 30 A with 5 V BEC (HW30A)', n: 1, need: 'req', shop: [['esc-30a', 1]], mass: 28, sch: ['esc*1'], note: 'Its built-in 5 V supply is a linear 2 A type. That is little for 4 servos + ESP32 + receiver: see the separate 5 V supply below.', ask: 'Check the motor\'s maximum current with your propeller stays under 30 A.' },
    { id: 'c-bec', pid: 'c-bec', name: 'Separate 5 V supply, 3 A or more (the power module works)', n: 1, need: 'opt', shop: [['power-module', 1]], mass: 15, note: 'Strongly advised before flying: a stalled servo can pull the ESC\'s 2 A supply down and restart the flight controller. With it fitted, take the ESC\'s red +5 V wire out of its plug: two supplies must not be joined.' },
    { id: 'c-servocap', pid: 'c-servocap', name: 'Capacitor 470 µF or more across the servo 5 V rail', n: 1, need: 'opt', shop: [['electrolytic-capacitor', 1, '470 µF 25 V']] },
    { id: 'c-props', pid: 'prop-plane', name: 'Propeller 9×6 or 10×4.5 + spinner', n: 1, need: 'req', shop: [['propeller', 1]], mass: 16, note: 'Buy spares. The 10×4.5 at Vector 4 fits this motor size; the motor turns fast, so check its current.', ask: 'How many propellers are in one pack?' },
    { id: 'c-servos', pid: 'servos', name: 'Micro servos 9 g (SG90): 2 ailerons, elevator, rudder', n: 4, need: 'req', shop: [['servo-motor-sg90', 4]], alt: [['MG90S (metal gears)', 'mg90s-servo-motor']], mass: 9, sch: ['servo*4'] },
    { id: 'c-ylead', pid: 'aileron-y', name: 'Servo Y-lead (both ailerons on GPIO 25)', n: 1, need: 'opt', shop: [], local: 'not needed with the soldered board, which has a header for each aileron', mass: 5 },
    LIPO('c-lipo', 'lipo2200'), XT('c-xt60', 'xt60', 'XT60 connectors'), CHARGER('c-charger', 'charger'), BAG('c-bag', 'lipobag'),
  ] };
  const PLANEFC = { key: 'pfc', title: 'Plane flight controller and sensors', items: fcItems('c') };

  // ------------------------------------------- LoRa long-range link (lora-link/)
  const E32 = (id, pid, have, note) => ({ id, pid, name: 'E32-900T20D LoRa module (EBYTE, SX1276, 862–930 MHz, UART)', n: 1, need: 'req', shop: [['lora-e32-transmitter-receiver-module', 1]], have, sch: ['e32*1'], note,
    ask: 'E32-900T20D: "900" is the band, "20" the power (20 dBm), "D" the type with pins. The programs work with any E32 with a T in its name, but both must have the same band. Not E32-…M…, E22 or E220.' });
  const ANT = (id, pid) => ({ id, pid, name: 'Antenna 868/915 MHz with SMA-MALE plug', n: 1, need: 'req', shop: [], local: 'yours came without. Vector 4\'s page says an 862–930 MHz antenna comes with the module, so ask them for it. We saw no separate one in their shop. Other shops: "868 MHz antenna, SMA male". Another band on your label? Then an antenna for that one',
    ask: 'Is it for the band on your module\'s label (900 and 868: 868 MHz, 433: 433 MHz)? Is there a pin in the middle of the plug? The short black ones for Wi-Fi are the wrong band.',
    note: 'Never transmit without it: the power goes back into the module and can damage it, most of all at 1 W (T30 types). SMA male = a pin in the middle and the thread INSIDE the nut. Not an RP-SMA one, and not a 2.4 GHz Wi-Fi or nRF24 antenna: they look the same.' });
  const LCAP = (id, pid) => ({ id, pid, name: 'Capacitor 100 µF electrolytic (10 V or more)', n: 1, need: 'req', shop: [['electrolytic-capacitor', 1, '100 µF']], have: 'Check your box: two are already planned for the nRF24 radios.', sch: ['capacitor:100uF*1'], note: 'Right at the module, across VCC and GND. The long leg is +. For a T27 or T30 type take 470 µF: it can draw up to 750 mA.' });
  const LAIR = { key: 'lair', title: 'LoRa: unit in the aircraft (tracker)', items: [
    E32('la-e32', 'la-e32', 'yes', 'You have two. Test both with the parts tester: that works without an antenna. They only talk to each other, never to an nRF24.'), ANT('la-ant', 'la-ant'),
    { id: 'la-esp32', pid: 'la-esp', name: 'ESP32 DevKit V1, 30-pin (LoRa, aircraft)', n: 1, need: 'req', shop: [['esp32-wroom-wifi-board', 1]], have: 'The one you have is meant for the transmitter. You can borrow it for the bench test.', mass: 10, sch: ['esp32*1'], ask: '30 pins, WROOM module.' },
    LCAP('la-cap', 'la-cap'),
    { id: 'la-tap', pid: 'la-tap', name: 'Resistor 1 kΩ (telemetry tap)', n: 1, need: 'req', shop: [['resistor', 1, '1 kΩ']], have: 'yes', sch: ['resistor:1k*1'], note: 'Between the flight controller\'s GPIO 4 and this ESP32\'s GPIO 34. It only listens, so a fault here can\'t stop the normal telemetry.' },
    LED('la-led', 'la-led', 'LoRa, aircraft', 'yes'),
  ] };
  const LGROUND = { key: 'lground', title: 'LoRa: unit on the ground', items: [
    E32('lg-e32', 'lg-e32', 'yes', 'Your second one.'), ANT('lg-ant', 'lg-ant'),
    { id: 'lg-esp32', pid: 'lg-esp', name: 'ESP32 DevKit V1, 30-pin (LoRa, ground)', n: 1, need: 'req', shop: [['esp32-wroom-wifi-board', 1]], sch: ['esp32*1'], ask: '30 pins, WROOM module.' },
    LCAP('lg-cap', 'lg-cap'),
    OLED('lg-oled', 'lg-oled', 'LoRa, ground', 'You have two: one is for the transmitter, the other is free until the flight controller is built.'),
    BUZ('lg-buzzer', 'lg-buzz', 'LoRa, ground', '5 V'), NPN('lg-npn', 'lg-npn', 'LoRa, ground', 'GPIO 27'), LED('lg-led', 'lg-led', 'LoRa, ground', 'yes'),
  ] };
  const LRX = { key: 'lrx', title: 'LoRa control link: receiver (later, after the tracker works)', items: [
    { id: 'lr-unit', pid: 'lr-unit', name: 'The aircraft unit above, with another program and one wire moved', n: 1, need: 'opt', shop: [], local: 'nothing to buy', sch: ['esp32*1', 'e32*1', 'capacitor:100uF*1', 'rgbled*1', 'resistor:330*2'], note: 'It takes the place of the nRF24 receiver. On the flight controller, take the 2 kΩ of the PPM divider out: this receiver already gives 3.3 V.' },
    BUZ('lr-buzzer', 'lr-buzz', 'LoRa receiver, lost-model alarm', '5 V'), NPN('lr-npn', 'lr-npn', 'LoRa receiver', 'GPIO 27'),
  ] };
  const LTX = { key: 'ltx', title: 'LoRa control link: transmitter (later, after the tracker works)', items: [
    { id: 'lt-tx', pid: 'lt-tx', name: 'Your nRF24 transmitter, finished and calibrated', n: 1, need: 'opt', shop: [], local: 'Project-Q, phase 1',
      sch: ['esp32*1', 'ams1117*1', 'thumbstick*2', 'switch*2', 'switch3*2', 'rgbled*1', 'resistor:330*2', 'buzzer*1', 'aapack*1', 'resistor:220k*1', 'resistor:100k*5', 'capacitor:100nF*1', 'npn*1', 'resistor:1k*5', 'resistor:470*4'], note: 'Sticks, switches and battery stay as they are. Only the radio is swapped, on the same five pins.' },
    { id: 'lt-e32', pid: 'lt-e32', name: 'E32, antenna and 100 µF from the ground unit', n: 1, need: 'opt', shop: [], local: 'nothing to buy', sch: ['e32*1', 'capacitor:100uF*1'], note: 'In place of the nRF24, powered by the same 3.3 V adapter board.' },
  ] };

  // ---------------------------------------------------------- Q400 twin airframe
  // Its flight controller is the plane's (list pfc): same board, same program, so it is never listed twice.
  const MOVE = 'The same as the quad\'s: you can move them over instead of buying again.';
  const Q400 = { key: 'q400', title: 'Q400: airframe, two motors, servos, power', items: [
    { id: 'q4-foam', pid: 'foamboard', name: 'LIGHT foam board 5 mm (KT board / depron type), 50 × 70 cm sheets', n: 8, need: 'req', shop: [], local: 'stationery, sign or craft shop', mass: 45, ask: 'Weigh a sheet: 50 × 70 cm should be about 90 g or less. Paper-faced board is often heavier, and this plane has no weight to spare.', note: 'The parts need about 1.45 m² (4.2 sheets); 8 sheets leave room for the long pieces and a mistake. The mass is what stays in the plane.' },
    { id: 'q4-ply', pid: 'q4-ply', name: 'Plywood 3 mm, about 20 × 30 cm (2 firewalls, 4 nacelle ribs, gear ribs, wing seats)', n: 1, need: 'req', shop: [], local: 'hardware or hobby shop', mass: 20 },
    { id: 'q4-spar', pid: 'q4-spar', name: 'Wing spars: carbon tube 10 mm, 52 cm + 2 × carbon tube 8 mm, 31 cm', n: 1, need: 'req', shop: [], local: 'hobby or kite shop. Instead: a straight 12 mm hardwood dowel in the middle and 8 mm dowels outside', mass: 45, note: 'Sizes are outside / inside 10/8 and 8/6 mm. The bending check is in Project-Q400 → Materials. Bamboo varies from stick to stick: load-test it first.' },
    { id: 'q4-link', pid: 'pushrods', name: 'Control horns, pushrods, hinge tape, 3 mm bamboo sticks, M4 nylon bolts', n: 1, need: 'req', shop: [], local: 'hobby or hardware shop', mass: 20, note: 'Includes the 25 cm elevator pushrod that runs up inside the fin.' },
    { id: 'q4-gear', pid: 'gear-tri', name: 'Landing gear: 3 mm spring wire, 4 wheels about 45 mm, 2 nose wheels about 33 mm', n: 1, need: 'req', shop: [], local: 'hobby or hardware shop', mass: 84, note: 'Fixed legs that look like the real ones. Retracts are heavy and not sold at Vector 4: leave them out.' },
    { id: 'q4-motors', pid: 'q4-motors', name: 'Brushless motors A2212 1000 KV', n: 2, need: 'req', shop: [['brushless-dc-motor', 2]], mass: 56, sch: ['motor*2'], note: MOVE, ask: 'One with a left-hand and one with a right-hand prop nut, or nylon lock nuts for both.' },
    { id: 'q4-esc', pid: 'q4-escs', name: 'ESC 30 A (HW30A, 2–4S)', n: 2, need: 'req', shop: [['esc-30a', 2]], mass: 25, sch: ['esc*2'], note: MOVE + ' Both the same make, so they start together. Pull the red +5 V wire out of BOTH plugs.' },
    { id: 'q4-props', pid: 'q4-props', name: 'Propellers 10×4.5: one CW + one CCW', n: 1, need: 'req', shop: [['propeller', 1]], mass: 28, note: MOVE + ' Buy spares. Six-blade or 3-blade props look better but are not sold at Vector 4 and need another thrust test.', ask: 'Does one pack hold both a CW and a CCW propeller?' },
    { ...LIPO('q4-lipo', 'lipo3s'), name: 'LiPo 3S 11.1 V 3300 mAh, 25C or more', mass: 280, note: 'The quad\'s pack fits. Heavier packs (4000 mAh and more) push the plane over its weight.' },
    { ...XT('q4-xt60', 'xt60', 'XT60 connectors for the Y-harness'), note: 'One plug for the battery. Behind it the wires split to the two ESCs and the power module.' },
    { id: 'q4-harness', pid: 'q4-harness', name: 'Silicone wire for the Y-harness: 12–14 AWG trunk, 14–16 AWG branches (about 40 cm each side)', n: 1, need: 'req', shop: [], local: 'electronics or RC shop. A ready-made XT60 Y-cable also works', mass: 30, note: 'Estimate: up to about 15 A per motor and 32 A together at full throttle. Measure with a wattmeter or clamp meter if you can.' },
    { id: 'q4-pm', pid: 'pm', name: 'Power module 5.3 V / 3 A (the only 5 V supply in the plane)', n: 1, need: 'req', shop: [['power-module', 1]], mass: 20, sch: ['powermod*1'], note: MOVE + ' Feeds the flight controller, the receiver and all five servos.', ask: 'Which connectors does it have (XT60)?' },
    { id: 'q4-servocap', pid: 'c-servocap', name: 'Capacitor 470–1000 µF across the servo 5 V line', n: 1, need: 'opt', shop: [['electrolytic-capacitor', 1, '470 µF 25 V']], note: 'Five servos moving at once pull the 5 V down for a moment: this fills the dip.' },
    { id: 'q4-servos', pid: 'q4-servos', name: 'Micro servos 9 g (SG90): 2 ailerons, elevator, rudder, nose wheel', n: 5, need: 'req', shop: [['servo-motor-sg90', 5]], alt: [['MG90S (metal gears, for the nose wheel)', 'mg90s-servo-motor']], mass: 9, sch: ['servo*5'] },
    { id: 'q4-ylead', pid: 'q4-ylead', name: 'Servo Y-leads: ailerons, and rudder + nose wheel; about 3 m of servo wire', n: 1, need: 'req', shop: [], local: 'RC shop, or solder them from servo wire', mass: 5, note: 'The soldered board has a header for each aileron, so only the rudder + nose wheel Y is really needed. The tail servos need about 80 cm of extension each.' },
    CHARGER('q4-charger', 'charger'), BAG('q4-bag', 'lipobag'),
  ] };

  // ------------------------------------------------------------------ Tools
  const TOOLS = { key: 'tools', title: 'Tools', items: [
    { id: 't-iron', pid: 'iron', name: 'Soldering iron 60 W', n: 1, need: 'tool', shop: [['soldering-iron-60w', 1]], have: 'yes' },
    { id: 't-solder', pid: 'solder', name: 'Solder (150 g)', n: 1, need: 'tool', shop: [['soldering-lead', 1]], alt: [['200 g', 'soldering-lead-200g']], have: 'yes' },
    { id: 't-flux', pid: 'flux', name: 'Soldering flux', n: 1, need: 'tool', shop: [['soldering-flux', 1]], note: 'Not required, but it makes every joint easier.' },
    { id: 't-meter', pid: 'meter', name: 'Multimeter', n: 1, need: 'tool', shop: [['ut33d', 1]], alt: [['MASTECH MY68', 'mastech-my68-autorange-digital-multimeter']], note: 'You really need one: checking for shorts before the first battery, telling the LED type, finding switch pins.' },
    { id: 't-shrink', pid: 'shrink', name: 'Heat-shrink tube', n: 1, need: 'tool', shop: [['shrink-tube', 5]], alt: [['bigger sizes', 'shrink-tube-68mm']] },
    { id: 't-glue', pid: 'glue', name: 'Glue gun + glue sticks', n: 1, need: 'tool', shop: [['glue-gun', 1], ['glue-stick', 2]], have: 'yes' },
    { id: 't-usb', pid: 'usb', name: 'USB data cable for each board (not charge-only)', n: 1, need: 'tool', shop: [], local: 'any phone shop' },
    { id: 't-pc', pid: 'pc', name: 'Windows PC with VS Code + PlatformIO (uploads the Nano)', n: 1, need: 'tool', shop: [], have: 'yes', local: '' },
  ] };

  const DEVICES = { tx: TX, rx: RX, shared: SHARED, quad: QUAD, fc: QUADFC, plane: PLANE, pfc: PLANEFC, q400: Q400, tools: TOOLS, lair: LAIR, lground: LGROUND, lrx: LRX, ltx: LTX };
  const PROJECT = { q: ['tx', 'rx', 'shared', 'quad', 'fc', 'tools'], c: ['tx', 'rx', 'shared', 'plane', 'pfc', 'tools'], q400: ['tx', 'rx', 'shared', 'q400', 'pfc', 'tools'], lora: ['lair', 'lground', 'lrx', 'ltx', 'tools'] };
  // schematic -> the lists that must cover it
  const SCHEMATICS = { hxtx: ['tx'], hxrx: ['rx'], hxfc: ['quad', 'fc'], hxplanefc: ['plane', 'pfc'], hxq400fc: ['q400', 'pfc'],
    hxlorair: ['lair'], hxloraground: ['lground'], hxlorarx: ['lrx'], hxloratx: ['ltx'] };

  const shop = () => (typeof HX_SHOP !== 'undefined' ? HX_SHOP : globalThis.HX_SHOP);
  const url = slug => shop().base + slug + '/';
  const unit = slug => shop().items[slug]?.[1] || 0;
  const inStock = slug => !!shop().items[slug]?.[2];
  const price = it => it.shop.reduce((t, [s, k]) => t + unit(s) * k, 0);   // for the whole line (all n)
  const links = it => [...it.shop.map(([s, k, what]) => ({ slug: s, label: what || shop().items[s]?.[0] || s, n: k, url: url(s), price: unit(s), stock: inStock(s) })),
    ...(it.alt || []).map(([label, s]) => ({ slug: s, label: 'or ' + label, alt: true, url: url(s), price: unit(s), stock: inStock(s) }))];
  const slugs = () => { const all = new Set(); for (const d of Object.values(DEVICES)) for (const it of d.items) { it.shop.forEach(x => all.add(x[0])); (it.alt || []).forEach(x => all.add(x[1])); } return [...all]; };
  // Other things the Budget examples and docs price: ready-made radio, handheld, Nano with radio
  const EXTRA = ['flysky-fs-i6-2-4g-6ch-transmitter-and-fs-ia6b-receiver', 'flysky-fs-ia10b-10ch-2-4ghz-afhds-receiver', 'rf-nano', 'lipo-battery-3-7v-1200mah', 'skyrc-pc1080', 'mini-breadboard'];
  // Shopping tally: the same thing needed in several places becomes one line (count + spec).
  // Specs are written out here only where the shop's own name doesn't say enough.
  const SPEC = {
    'resistor': '¼ W, 5 % or better', 'nrf': 'chip must say nRF24L01+', 'nrf24l01-pa-lna': 'with antenna; chip must say nRF24L01+',
    'esp32-wroom-wifi-board': 'DevKit V1, 30 pins, WROOM', 'arduino-nano': 'ATmega328P, 5 V, 16 MHz', 'nrf-adapter': '3.3 V regulator board, 8-pin socket',
    'electrolytic-capacitor': '10 V or more', 'ceramic-capacitor': 'code 104 (68 nF, code 683, also works)', '1n5819-schottky-diode': 'Schottky, 1 A 40 V',
    's8050-npn-transistor': 'NPN, 3 legs (2N2222 also works)', 'buzzer': 'active, 2 pins, 3–5 V', 'rgb-led-diode': '5 mm, 4 legs', 'pin-header': '40 pins, 2.54 mm',
    'kcd11': '2 positions, 2 pins', 'toggle-switch': '3 positions, middle OFF', 'battery-holder': '4 × AA in series', 'pcb-board-1015cm': 'separate ring round every hole',
    '40-pieces-jumper-wires': 'female-female and female-male', 'breadboard': '830 holes', '0-96-inch-oled-module': 'SSD1306, I²C, 4 pins', 'mpu6050': 'GY-521 board',
    'gy-bme280': 'BMP280 or BME280, I²C', 'gps-module-neo-m8n': 'with compass inside', 'hmc5883l': 'GY-273 board', 'gps-module-neo-6m': 'with antenna',
    'f450': 'with power distribution bottom plate', 'brushless-dc-motor': 'A2212, 1000 KV', 'esc-30a': '30 A, 2–4S', 'propeller': '10 × 4.5', 'power-module': '5.3 V, 3 A',
    'lipo-battery-11-1v-3300mah': '3S, 11.1 V, 25C or more', 'imax-b3-lipo-battery-charger': 'balance charger, 2S–3S', 'xt-60-connector': 'male + female pair', 'servo-motor-sg90': '9 g',
    'brushless-motor-2814-1400kv': '2814, 1400 KV, with prop adapter', 'shrink-tube': 'mixed sizes', 'ut33d': 'with diode and beep modes', 'jumper-cap': '2.54 mm', '757-i2c': '3.3 V to 5 V',
    'esp32-expansion-board-30pin': 'for the 30-pin board', 'soldering-flux': '',
    'lora-e32-transmitter-receiver-module': 'E32-900T20D, 862–930 MHz, with its antenna',
  };
  const VALUE = /^[\d.]+ (k?Ω|[µn]F)/;   // the spec given with the part is its value: 470 Ω, 100 µF...
  // items = parts still to buy; returns [{ key, count, name, spec, must, unit, total, url, stock, uses }]
  const tally = items => {
    const by = new Map();
    const add = (key, line, count, must, name) => {
      const l = by.get(key) || by.set(key, { key, count: 0, must: 0, uses: [], ...line }).get(key);
      l.count += count; if (must) l.must += count;
      if (!l.uses.includes(name)) l.uses.push(name);
    };
    for (const it of items) {
      const must = it.need !== 'opt';
      for (const [s, k, what] of it.shop) {
        const v = what && VALUE.exec(what) ? VALUE.exec(what)[0] : '';
        const title = s === 'resistor' ? 'Resistor' : s === 'pin-header' ? `Pin header strip, ${what === 'female' ? 'FEMALE' : 'male'}` : (shop().items[s]?.[0] || s);
        add(`${s}|${v || what || ''}`, { name: v ? `${title} ${v}` : title, spec: SPEC[s] ?? '', unit: unit(s), url: url(s), stock: inStock(s) }, k, must, it.name);
      }
      if (!it.shop.length) add(it.name, { name: it.name, spec: it.local || '', unit: 0, url: '', stock: true }, it.n, must, it.name);
    }
    return [...by.values()].map(l => ({ ...l, total: l.unit * l.count }));
  };
  return { DEVICES, PROJECT, tally, SCHEMATICS, EXTRA, price, links, url, unit, inStock, slugs };
})();
globalThis.HX_BOM = HX_BOM;

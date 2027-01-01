// project-lora-data.js — Project LoRa: a long-range link with two EBYTE E32 modules (any E32-…T… type)
// (project-lora.html). Load after project-data.js. Must match the firmware in lora-link/
// (include/lora_board.h, include/lora_link.h, src/*/main.cpp) and lora-link/WIRING.md.
HX_PROJECTS.lora = (() => {
  const STEPS = [
    { phase: '0 · Before anything sends', steps: [
      ['l0-1', 'Choose the frequency (both modules must match!)', ['Read the labels on your modules and pick them under My module: it shows the frequency to type. The same on both.', '868: stay away from 880–915 and 925–960 MHz. Mobile phones and their masts use those: they would drown your signal, and you would disturb them.', 'Start with the lowest power: 10 dBm (10 mW) on a T20 type. A T30 type can\'t go below 21 dBm (about 125 mW), and its 30 dBm is 1 W.', 'Radio rules normally hold for a whole country, also in an empty field. We don\'t know what is allowed in Ethiopia on 433 or 868 MHz, or how much power: ask the communications regulator before long range, and before you use a 433T30D at all.'], 'You know which MHz and how many dBm you will type.'],
      ['l0-2', 'Get two matching antennas', ['One per module, for its band (see My module). 868 MHz ones are often sold as 868/915.', 'The plug must be SMA-MALE: a pin in the middle, the thread inside the nut. RP-SMA, 2.4 GHz and wrong-band antennas look the same and are wrong.', 'None to be found? A straight wire in the socket\'s middle works for tests on the table: about 82 mm for 868 MHz, 164 mm for 433 MHz (see Antenna). Not in an aircraft.', 'NEVER let a module send without an antenna: that can damage it, most of all the 1 W type.'], 'One matching antenna per module, screwed on.'],
      ['l0-3', 'Test both modules (no antenna needed)', ['Put the Parts tester on one ESP32 (Settings → Bench (USB) → Upload firmware).', 'Test parts… → LoRa module: seven wires, then Test. It only reads the module and never sends.', 'Then the second module on the same wires. It says which type each one is. Both must have the same band: a 433 and an 868 can never talk.', 'Do this BEFORE any other program: an untouched module still has its factory channel, and that helps to recognize it.', 'Don\'t upload the range or tracker programs yet: those do send.'], 'Both modules answer, with the same band, and that fits their labels.'],
    ] },
    { phase: '1 · Two modules on the table', steps: [
      ['l1-1', 'Wire both boards the same way', ['Easiest: Step by step, number 1, higher up on this page. It shows every wire on a breadboard.', 'Screw both antennas on first, and leave them on from now on.', 'E32 M0 → GPIO 4, M1 → GPIO 5, AUX → GPIO 18, TXD → GPIO 19, RXD → GPIO 23.', 'E32 VCC → VIN (5 V from USB), GND → GND. Not the 3V3 pin: it is too weak for sending.', '100 µF right at the module, long leg to VCC. For a T27 or T30 type: 470 µF, and a USB supply that can give 1 A.'], 'Antenna on, seven wires each, checked twice.'],
      ['l1-2', 'Upload "range" to both', ['Project lora-link, env range (or Settings → Bench (USB) → Upload firmware).', 'Serial monitor 115200. Type mhz and your allowed frequency, then id and any number, for example id 4711. Same two on both boards.', 'Leave the power as it is: it starts at the lowest step your module has.', 'Type show: it names the module it found. Not what the label says? Type the label, for example label 900T20D.'], '"E32 module: ok, settings read back and correct" on both.'],
      ['l1-3', 'Do they hear each other?', ['Both antennas on? Boards 1 to 2 m apart.', 'Type ping on one board. The other one answers by itself.'], 'Link near 100 %, green light on both.'],
      ['l1-4', 'Measure the real speed', ['Type rate. It sends 100 packets, as fast as the module\'s AUX pin allows, and prints packets per second.', 'Write the number down. We expect about 20–35 a second; under 20 is too slow for control. The tracker doesn\'t care.'], 'You know your own number.'],
    ] },
    { phase: '2 · Tracker, first real use', steps: [
      ['l2-1', 'Aircraft unit: listen to the flight controller', ['To solder it: Step by step, number 2 on this page.', 'Antenna on before you upload. The board remembers mhz and id, so the tracker starts sending the moment it has power.', 'Wire from the flight controller\'s GPIO 4 through 1 kΩ to this ESP32\'s GPIO 34. Join it on the flight controller\'s side of the receiver\'s diode D1.', '5 V and GND from the aircraft\'s 5 V supply.', 'Upload track_air. No Hangar-X flight controller? Use track_air_gps with a GPS on GPIO 16 / 17.', 'A new board? Type the same mhz and id first.'], 'Serial says "data ok". The normal telemetry on the transmitter still works.'],
      ['l2-2', 'Ground unit', ['To solder it: Step by step, number 2 on this page.', 'Same radio wiring. OLED: SDA → GPIO 14, SCL → GPIO 15, VCC → 3V3.', 'Buzzer + → 3V3, − through the NPN transistor on GPIO 27.', 'Upload track_ground, power it from USB (laptop or power bank).', 'Some power banks switch off when little current flows: try yours for half an hour. The last position is saved every 30 s and comes back after a restart, marked as old.'], 'The screen shows height, battery and position, a new one every second.'],
      ['l2-2b', 'See it on your phone', ['Chrome on Android: Live → Data source → Aircraft (Bluetooth) → HangarX-TRK.', 'The map, height, battery and signal come from the tracker. It sends no attitude, so there is no artificial horizon.', 'Press "Find my aircraft": distance and an arrow to the last known place. It stays saved when the signal is gone.'], 'The arrow points at the aircraft unit when you walk around it outside.'],
      ['l2-3', 'Walk test', ['Someone holds the aircraft unit, you walk away with the ground unit.', 'Phone connected to HangarX-TRK: Live → Range test → Start beside the aircraft unit. It draws the link for every distance.', 'Without the phone: the screen shows the link over the last 20 messages. Note where it drops below 90 % and where it stops. Type stats for the totals.', 'Second walk: the aircraft unit lies in the grass. That is how you will have to find it, and the range is much shorter.', 'Antennas upright. 20 dBm only if your rules allow it.'], 'Two numbers, measured: held up, and lying in the grass.'],
      ['l2-4', 'Put it in the aircraft', ['Antenna upright, away from carbon, motors, battery and the nRF24 antenna.', 'Repeat the nRF24 range check with the LoRa unit switched on: the control link must not get worse.', 'First flights stay inside your normal range. The tracker is there to find the aircraft, not to fly further.'], 'nRF24 link % the same with LoRa on and off.'],
    ] },
    { phase: '3 · Control link, bench only for now', steps: [
      ['l3-1', 'Only after the tracker works', ['PROPS OFF for this whole phase. This program has never flown.', 'It is one-way: no telemetry, no "link lost" at the transmitter. The flight controller\'s own link-loss action is the only safety net.'], ''],
      ['l3-2', 'Receiver', ['Take the ground or aircraft unit, upload ctl_rx.', 'GPIO 25 → flight controller PPM input. Take the 2 kΩ resistor of the PPM divider OUT: this signal is already 3.3 V. Going back to the Nano receiver? Put it back first.'], 'Light yellow: waiting for the transmitter.'],
      ['l3-3', 'Transmitter', ['Calibrate the sticks with the normal transmitter program first.', 'Switch off. Take out the nRF24, unplug the tag reader, connect the E32 to the same five pins and to the 3.3 V of the nRF24 adapter board. (A T27 or T30 type needs its own 5 V supply, 1 A.)', 'Never to the 4×AA pack: fresh cells give over 6 V, the module takes 5.5 V at most (some types 5.2 V).', 'Upload ctl_tx, same mhz and id as the receiver.'], 'It prints packets per second and all sticks.'],
      ['l3-4', 'Arming and link loss', ['Arms only with throttle down, AUX in the middle, and the switch turned off and on again.', 'Armed on the bench, props off: switch the transmitter off. After about a quarter second the flight controller must say "link lost".', 'Switch it on again with ARM still on: it must stay disarmed.'], 'All three behave exactly like this, ten times in a row.'],
      ['l3-5', 'Decide with your measured number', ['Keep nRF24 for normal flying. LoRa control is slower to react.', 'Before any flight: a full range walk with the aircraft disarmed, and a new look at the rules.'], 'A decision, not a hope.'],
    ] },
  ];

  const RADIO = [
    ['E32 M0', 'GPIO 4', 'M0 and M1 choose the mode: both low = send and receive, both high = settings. The program switches them.'],
    ['E32 M1', 'GPIO 5', ''],
    ['E32 AUX', 'GPIO 18', 'Low = busy. The program sends only while it is high, so never more than one packet waits in the module. It also measures the real speed.'],
    ['E32 TXD (data)', 'GPIO 19', 'The module talks, the ESP32 listens. Names are from the module\'s side.'],
    ['E32 RXD (data)', 'GPIO 23', 'The ESP32 talks, the module listens. 3.3 V signals only: an ESP32 is right, a 5 V Nano needs a divider here.'],
  ];
  const WIRING = [
    { device: 'Radio (the same on every board)', rows: [...RADIO,
      ['100 µF capacitor', 'E32 VCC and GND, right at the module', 'Long leg to VCC. It covers the short current peaks while sending. 470 µF for a T27 or T30 type.']] },
    { device: 'Tracker: aircraft unit (track_air)', rows: [
      ['E32 VCC and ESP32 VIN', '5 V of the aircraft', 'From the 5 V supply that feeds the flight controller. Not from an ESP32 3V3 pin.'], ['GND', 'GND of the flight controller', ''],
      ['Flight controller telemetry, GPIO 4', '1 kΩ → GPIO 34', 'GPIO 34 can only listen, so a fault here can\'t disturb the flight controller. Join the wire on the flight controller\'s side of diode D1.'],
      ['Status light red / green', 'GPIO 21 / GPIO 22, each through 330 Ω', ''], ['GPS TX (only track_air_gps)', 'GPIO 16', 'For an aircraft without our flight controller. GPS RX → GPIO 17.']] },
    { device: 'Tracker: ground unit (track_ground)', rows: [
      ['E32 VCC', 'VIN (5 V from USB)', 'With USB plugged in, 5 V comes out of the VIN pin.'], ['OLED SDA / SCL', 'GPIO 14 / GPIO 15', 'VCC to 3V3.'],
      ['Buzzer −', 'NPN collector; GPIO 27 → 1 kΩ → base', 'Buzzer + to 3V3, emitter to GND.'], ['Status light red / green', 'GPIO 21 / GPIO 22, each through 330 Ω', '']] },
    { device: 'Control receiver (ctl_rx), bench only', rows: [
      ['PPM out, GPIO 25', 'Flight controller GPIO 34', 'Take the 2 kΩ resistor of the divider out. With it, only about 2.2 V arrives: too low to be read reliably.'], ['E32 VCC and ESP32 VIN', '5 V of the aircraft', ''],
      ['Buzzer −', 'NPN collector; GPIO 27 → 1 kΩ → base', 'Buzzer + to 5 V.']] },
    { device: 'Control transmitter (ctl_tx), bench only', rows: [
      ['E32 VCC', '3.3 V of the nRF24 adapter board', 'Not the 4×AA pack: fresh cells give over 6 V and the module takes 5.5 V at most. A T27 or T30 type instead: its own 5 V supply, 1 A (5.2 V at most). The adapter is too weak for it.'], ['Sticks, switches, buzzer, light', 'unchanged', 'Same pins as the nRF24 transmitter, that is why the E32 uses the nRF24\'s five pins. Unplug the nRF24 and the tag reader.']] },
    { device: 'Control transmitter: on your soldered transmitter board', rows: [
      ['E32 M0', 'J6 CE', 'The E32 uses the nRF24\'s five signal pins. Unplug the radio cable from J6 and make a new one.'], ['E32 M1', 'J6 CSN', ''], ['E32 AUX', 'J6 SCK', ''], ['E32 RXD', 'J6 MOSI', ''], ['E32 TXD', 'J6 MISO', ''],
      ['E32 GND', 'J6 GND', 'Together with the adapter\'s GND.'],
      ['E32 VCC', 'VCC hole of the adapter\'s 2×4 radio socket (3.3 V)', 'NEVER J6 VCC: that is the battery, over 6 V with fresh cells. J6 VCC goes only to the adapter\'s own VCC pin. Measure 3.3 V before you connect the module.'],
      ['100 µF capacitor', 'E32 VCC and GND, right at the module', 'Long leg to VCC.']] },
    { device: 'With a 5 V Arduino Nano (not supplied, for reference)', alt: true, rows: [
      ['Nano TX → E32 RXD', '1 kΩ in series, 2 kΩ to GND', 'The module\'s signals are 3.3 V. The same divider for M0 and M1. TXD and AUX go straight to the Nano.'],
      ['Why we don\'t supply it', 'only one serial port', 'The Nano\'s single serial port already carries USB and telemetry, and a software one is not reliable at 115200. An ESP32 has three ports and needs no dividers.']] },
  ];

  const SETTINGS = [
    ['USB, all programs', 'mhz', 'not chosen', 'Depends on your module: show tells you, and so does My module. The programs refuse to send until you choose one. Same on both boards. Ask the regulator first.'],
    ['USB, all programs', 'id', 'not chosen', 'Your pair\'s own number, 1 to 65534. Messages with another number are ignored. It is not a secret and not encryption.'],
    ['USB, all programs', 'dbm', 'the lowest step', 'T20 types: 10, 14, 17, 20. T30 types: 21, 24, 27, 30. show lists yours. Raise it only when you need it and your rules allow it.'],
    ['USB, all programs', 'label', 'not set', 'Only when the program can\'t tell the type, or names the wrong one: type what is printed on it, for example label 900T20D. label 0 forgets it.'],
    ['USB, range only', 'air', '19200', 'Speed on the air, in bit/s. Slower goes further. The tracker always uses 2400, the control link 19200.'],
    ['USB, aircraft unit', 'every', '1', 'Seconds between two messages, 1 to 30. 1 finds the aircraft best. More = less time on the air, which some rules limit. The ground unit is told and waits longer.'],
    ['USB, ground unit', 'stats / forget', '', 'stats: messages heard, missed and the longest silence. forget: deletes the position saved from the last time.'],
    ['lora_link.h', 'tracker lost', '5 missed', 'After 5 missed messages in a row it shows NO SIGNAL and beeps. The last position stays on the screen, also after a restart.'],
    ['lora_link.h', 'hold, then link lost', '250 ms', 'Control: keeps the last sticks this long, then tells the flight controller "link lost". Two good packets in a row bring it back.'],
    ['status_led.h', 'STATUS_LED_COMMON_ANODE', '0', '1 if your RGB LED\'s longest leg is +.'],
  ];

  const TROUBLE = [
    ['"The module doesn\'t answer"', 'TXD and RXD swapped, no 5 V, or M0 / M1 not connected', 'E32 TXD → GPIO 19, RXD → GPIO 23. Measure 5 V at VCC. Swap M0 and M1 back.', 'module'],
    ['"NOT SENDING: choose mhz and id first"', 'This is on purpose', 'Type mhz and id in the serial monitor, the same on both boards.', 'module'],
    ['"Wrong band" or "doesn\'t say which type it is"', 'mhz is for another type, or an older module that doesn\'t name itself', 'Read the label and type it, for example label 900T20D. Then the mhz from My module. Nothing was sent or changed in the module.', 'module'],
    ['AUX stays low, or never moves', 'AUX wire off, or the supply is too weak', 'AUX → GPIO 18. Feed the module from 5 V, 100 µF at its pins. Power off and on.', 'module'],
    ['Both modules say ok, but link 0 %', 'Different mhz, id or air speed, or two modules of different bands', 'Type show on both and compare line by line. A 433 and an 868 can never hear each other.', 'link'],
    ['"Other pair ID heard" or "ANOTHER program version"', 'The ground unit hears a tracker, but not yours', 'Type show on both boards: mhz and id must be the same. Version: upload both programs again.', 'tracker'],
    ['"Old, before restart" on the screen', 'The ground unit was off and has heard nothing since', 'It is the last place from before. Its age is unknown. It goes away with the first fresh position.', 'tracker'],
    ['Long-short beep on the ground unit', 'The flight battery is low', 'Land. The screen says BATTERY LOW or BATTERY EMPTY.', 'tracker'],
    ['Signal gone after a landing far away', 'Close to the ground the range is many times shorter', 'Walk to the last known place, hold the ground unit high. A battery that popped out ends the tracker too.', 'tracker'],
    ['Short range', 'Wrong antenna, or antenna near metal', 'It must be an 868/915 MHz one, SMA male, not RP-SMA. Both upright, high, away from metal. A wire antenna is for the table only.', 'link'],
    ['nRF24 and E32 don\'t talk to each other', 'They never can', 'Different band, different kind of signal. Always two of the same.', 'link'],
    ['The board restarts when it sends', 'Current peak pulls the supply down', '100 µF right at the module, short thick wires, not from the 3V3 pin.', 'module'],
    ['Aircraft unit: "data MISSING"', 'No telemetry on the wire', 'Is it on the flight controller\'s GPIO 4, before the diode? Do both boards share GND? Is the flight controller on?', 'tracker'],
    ['Ground unit: "no position yet"', 'The GPS has no fix', 'Outside, open sky, wait a few minutes. The flight controller needs a GPS.', 'tracker'],
    ['Flight controller doesn\'t see the LoRa receiver', '2 kΩ of the PPM divider still fitted', 'Take it out: this receiver already gives 3.3 V.', 'control'],
    ['ctl_tx: "NO STICK CALIBRATION"', 'It uses the one saved by the normal program', 'Upload the normal transmitter program, calibrate, then upload ctl_tx again.', 'control'],
    ['The sticks feel slow', 'LoRa is slow: that is the price of range', 'Type rate in the range program. Under 20 packets a second: don\'t use it for control.', 'control'],
  ];

  const PROTO = ['hw', 'Not tried on real modules yet'];
  const DEVICES = [
    { name: 'Tracker: aircraft unit', sub: 'ESP32 + E32 · lora-link, env track_air', links: [['Schematic', 'schematic.html?example=hxlorair']], features: [
      ['sim', 'Position, height, battery and flight mode, once a second'], ['sim', 'Listens to the flight controller\'s telemetry wire: no second GPS'], ['done', 'Or its own GPS (track_air_gps)'], ['sim', 'Sends how old the position is'], ['sim', 'Measures its own time on the air'], PROTO] },
    { name: 'Tracker: ground unit', sub: 'ESP32 + E32 + OLED · lora-link, env track_ground', links: [['Schematic', 'schematic.html?example=hxloraground']], features: [
      ['done', 'Shows height, battery, distance and coordinates'], ['sim', 'Keeps the last position when the signal is gone, also after a restart, and beeps'], ['sim', 'Counts missed messages; the link % falls at once when they stop'], ['sim', 'Names the reason when it hears a tracker that isn\'t yours'], ['sim', 'Position on the app\'s Live map, Find my aircraft'], PROTO] },
    { name: 'Control link', sub: 'ESP32 + E32 on both sides · env ctl_tx / ctl_rx · bench prototype', links: [['Transmitter', 'schematic.html?example=hxloratx'], ['Receiver', 'schematic.html?example=hxlorarx']], features: [
      ['sim', 'Never queues a second packet: the delay doesn\'t grow'], ['sim', 'Holds 250 ms, then "link lost" to the flight controller'], ['sim', 'Same PPM and arming rules as the nRF24 link'], ['planned', 'Telemetry back to the transmitter'], ['hw', 'Speed, range and reaction: measure before any flight']] },
  ];
  const ROAD = [
    ['sim', '30 Dec', 'Firmware and tests', 'Own driver for the E32, five programs, 95 checks against a make-believe module on the laptop. All six builds compile. Its timing is a guess from a library\'s description: only real modules can prove it.'],
    ['hw', '', 'Two antennas', 'You have both modules. Test them now, find 868 MHz antennas.'],
    ['hw', '', 'Two modules on the table', 'range: ping and rate. Your real packets per second.'],
    ['hw', '', 'Tracker walk test, then in the aircraft', 'Beside the nRF24, which keeps flying the aircraft.'],
    ['hw', '', 'Control link on the bench', 'Props off. Decide with measured numbers.'],
  ];

  const page = {
    DEVICES, ROAD, wing: false, firmware: '5 / 5', models: './lora-model.js', firstModel: ['hxloraground', 'Ground unit'],
    crafts: [['hxloraair', 'Aircraft unit'], ['hxlorae32', 'E32 module']], craftTitle: 'In the aircraft',
    buy: [{ title: 'Tracker (first)', keys: ['lair', 'lground'] }, { title: 'Control link (later)', keys: ['lrx', 'ltx'] }, { title: 'Tools', keys: ['tools'] }],
    settingTabs: [['usb', 'Typed over USB', /^USB/], ['code', 'In the code', /^(track|lora|status)/]],
    troubleTabs: [['module', 'Module'], ['link', 'Link & range'], ['tracker', 'Tracker'], ['control', 'Control link']],
    system(svg, { node, arrow, el }) {
      const tx = node(svg, 10, 14, 215, 100, 'Transmitter', ['ESP32 + nRF24', 'flies the aircraft, unchanged'], 'sim');
      const rx = node(svg, 395, 14, 205, 100, 'Receiver', ['Nano + nRF24', 'unchanged'], 'sim');
      const fc = node(svg, 770, 14, 220, 100, 'Flight controller', ['quad or plane', 'unchanged'], 'sim');
      arrow(svg, tx.x + tx.w, tx.cy, rx.x, rx.cy, ['2.4 GHz, fast']); arrow(svg, rx.x + rx.w, rx.cy, fc.x, fc.cy, 'PPM');
      const gr = node(svg, 10, 178, 215, 118, 'Tracker: ground', ['ESP32 + E32 + screen', 'where is the aircraft?', 'keeps the last position'], 'sim');
      const ai = node(svg, 770, 178, 220, 118, 'Tracker: aircraft', ['ESP32 + E32', 'position, height, battery', 'once a second'], 'sim');
      arrow(svg, ai.x, ai.cy, gr.x + gr.w, gr.cy, ['868 / 915 MHz LoRa, slow but far', 'its own pair, the nRF24 never notices it']);
      arrow(svg, fc.cx, fc.y + fc.h, ai.cx, ai.y, 'listens only', { dx: -56, dy: 5 });
      const lt = node(svg, 10, 346, 215, 84, 'LoRa transmitter', ['the E32 in the nRF24\'s place'], 'sim', { optional: true, tag: 'Later' });
      const lr = node(svg, 395, 346, 205, 84, 'LoRa receiver', ['ESP32 + E32, same PPM'], 'sim', { optional: true, tag: 'Later' });
      const f2 = node(svg, 770, 346, 220, 84, 'Same flight controller', ['link lost: it acts by itself'], 'sim', { optional: true });
      arrow(svg, lt.x + lt.w, lt.cy, lr.x, lr.cy, ['one way', 'est. 20–35 / s'], { dashed: true }); arrow(svg, lr.x + lr.w, lr.cy, f2.x, f2.cy, 'PPM', { dashed: true });
      el(svg, 'text', { x: 395, y: 330, class: 'dg-note' }, 'Later, bench only: LoRa instead of the nRF24');
    },
    map(svg, el) {                                          // the module from above, with our pin numbers
      const P = [['M0', '4'], ['M1', '5'], ['RXD', '23'], ['TXD', '19'], ['AUX', '18'], ['VCC', '5 V *'], ['GND', 'GND']];
      el(svg, 'rect', { x: 86, y: 52, width: 148, height: 200, rx: 7, fill: '#15356b', stroke: '#6f8fc4' });
      el(svg, 'rect', { x: 104, y: 70, width: 112, height: 112, rx: 4, fill: '#b9bfc7', stroke: '#777' });
      el(svg, 'text', { x: 160, y: 120, fill: '#1b1d22', 'font-size': 13, 'font-weight': 700, 'text-anchor': 'middle' }, 'E32');
      el(svg, 'text', { x: 160, y: 138, fill: '#33373e', 'font-size': 10.5, 'text-anchor': 'middle' }, '862–930 MHz');
      el(svg, 'rect', { x: 146, y: 42, width: 28, height: 10, fill: '#d4ad52' }); el(svg, 'rect', { x: 151, y: 24, width: 18, height: 18, fill: '#d4ad52' });
      el(svg, 'text', { x: 180, y: 34, class: 'mm-dir' }, 'ANTENNA FIRST');
      P.forEach(([n, g], i) => { const x = 100 + i * 20;
        el(svg, 'circle', { cx: x, cy: 240, r: 4.5, fill: '#d4ad52' });
        el(svg, 'text', { x: x + 4, y: 230, fill: '#fff', 'font-size': 11, 'font-weight': 700, transform: `rotate(-90 ${x + 4} 230)` }, n);
        el(svg, 'line', { x1: x, y1: 246, x2: x, y2: 260, stroke: '#f1ab15', 'stroke-width': 2 });
        el(svg, 'text', { x: x + 4, y: 294, fill: '#f1ab15', 'font-size': 11.5, 'font-weight': 700, transform: `rotate(-90 ${x + 4} 294)` }, g); });
      el(svg, 'text', { x: 12, y: 280, class: 'pw-tag note' }, 'ESP32 GPIO');
    },
    power(svg, { box, wire, tag }) {
      wire([[180, 66], [270, 66]], 'v5'); wire([[225, 66], [225, 122], [520, 122], [520, 100]], 'v5'); tag(188, 56, '5 V', 'v5');
      box(20, 34, 160, 64, 'Aircraft 5 V', ['the FC\'s 5 V supply'], 'pm'); box(270, 34, 160, 64, 'ESP32', ['VIN pin'], 'fc'); box(480, 34, 250, 66, 'E32 + 100 µF', ['in the aircraft'], 'rx');
      wire([[180, 196], [270, 196]], 'v5'); wire([[430, 196], [480, 196]], 'v5'); tag(188, 186, 'USB', 'v5'); tag(438, 186, 'VIN', 'v5');
      box(20, 164, 160, 64, 'Laptop or', ['power bank (USB)'], 'pm'); box(270, 164, 160, 64, 'ESP32', ['5 V out on VIN'], 'fc'); box(480, 164, 250, 64, 'E32 + 100 µF', ['on the ground'], 'rx');
      wire([[180, 318], [270, 318]], 'hi'); wire([[430, 318], [480, 318]], 'v33'); tag(434, 308, '3.3 V', 'v33');
      box(20, 286, 160, 64, '4 × AA', ['4.8 to over 6 V'], 'bat'); box(270, 286, 160, 64, 'nRF24 adapter', ['makes 3.3 V'], 'pdb'); box(480, 286, 250, 64, 'E32 + 100 µF', ['LoRa transmitter, later'], 'rx');
      tag(20, 384, '* 5 V, 5.2 V at most. T20 types 150 mA; T27 and T30 types 1 A and 470 µF. Never the ESP32\'s 3V3 pin.', 'note');
    },
  };
  return { id: 'lora', PARTS: HX_BOM.PROJECT.lora.map(HX_PROJECTS.groupOf), STEPS, WIRING, SETTINGS, TROUBLE, page };
})();

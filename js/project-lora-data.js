// project-lora-data.js — Project LoRa: an experiment with two EBYTE E32 modules (any E32-…T… type),
// one transmitter and one receiver (project-lora.html). Load after project-data.js. Must match the
// firmware in lora-link/ (include/lora_board.h, src/lab/main.cpp) and lora-link/WIRING.md.
HX_PROJECTS.lora = (() => {
  const STEPS = [
    { phase: '0 · Today, without antennas', steps: [
      ['x0-1', 'Know your two modules', ['Read the label on both, for example E32-900T20D. Same number after "E32-" on both? Then they can hear each other.', 'Pick it under My module: it shows the frequency to type and the antenna to buy.', 'Look at the pins with the gold plug pointing away from you: is M0 at the left or at the right? Write it down, the guides ask for it.', 'Two small bags, two stickers: TRANSMITTER and RECEIVER.'], 'Both labels written down, and they match.'],
      ['x0-2', 'Ask both modules who they are', ['Upload the Parts tester (Settings → Bench (USB) → Test parts), part "LoRa module E32". It needs no antenna: it only reads the module and never sends.', 'Seven jumper wires: VCC → VIN, GND → GND, M0 → 4, M1 → 5, AUX → 18, TXD → 19, RXD → 23.', 'Do this before any other program changes the module: a fresh one still tells its type best.'], 'PASS for both. If not, you know it before you solder.'],
      ['x0-3', 'Put it together on a breadboard', ['Step by step, number 1, on this page: one wire at a time, in the exact hole.', 'Start with the transmitter. The receiver needs a second ESP32, so it can wait.', 'The module may be plugged in: the program keeps it silent.'], 'Every wire checked twice, 5 V only at VIN and VCC.'],
      ['x0-4', 'Upload the two programs', ['Project lora-link: send on the transmitter, listen on the receiver (or Settings → Bench (USB) → Upload firmware).', 'Open the Control desk on this page and press Connect, one board after the other. Or use a serial monitor: 115200, line ending "New line", h shows all commands.', 'Type mhz and the number from My module, then id and any number, for example id 4711. The same two on both boards.'], 'It says "SILENT: no antenna yet". That is exactly right.'],
      ['x0-5', 'Try light, buzzer and screen', ['Type try. Red, yellow, green, a beep (receiver), and text on the screen.'], 'You saw all three colors.'],
      ['x0-6', 'One board talks to itself', ['Unplug the E32. One jumper wire from GPIO 23 to GPIO 19. Type loop.', 'Ten messages go out and must come back. This tests the board, both data pins and the program.'], 'RESULT loop: 10 of 10.'],
      ['x0-7', 'Both boards, three wires, no radio', ['Both E32 unplugged. GPIO 23 here → GPIO 19 there, GPIO 19 here → GPIO 23 there, GND → GND.', 'Type cable on both. The messages run through the wires just as they will through the air.', 'Type say hello, press BOOT on the transmitter, then pull one data wire out: the receiver must say LOST, and come back when you put it in again.', 'Type cable off on both when you are done.'], 'Everything works, only the radio is missing.'],
    ] },
    { phase: '1 · Solder both boards', steps: [
      ['x1-1', 'Transmitter', ['Step by step, number 2. You can do this before the antennas arrive.', 'The E32 goes into a socket, never soldered in: you need to take it out for the wire tests.'], 'loop says 10 of 10 on the soldered board too.'],
      ['x1-2', 'Receiver', ['Same board plus screen, buzzer and its transistor.'], 'try shows light, sound and screen; cable works with the transmitter.'],
    ] },
    { phase: '2 · Antennas', steps: [
      ['x2-1', 'Buy the right two', ['For the band on your label: 868 MHz for 868 and 900 types. Often sold as "868/915".', 'SMA MALE: thread inside the nut, and a pin in the middle. RP-SMA looks the same but has a hole in the middle: wrong.', 'Not the short black ones from Wi-Fi routers (2.4 GHz).', 'The Vector 4 page says an antenna comes with this module. Yours came without, so ask them first.'], 'Two antennas, pin in the middle, right band.'],
      ['x2-2', 'Or cut two wires for a table test', ['See the Antenna part of this page: length, how to hold it, and what it can\'t do.', 'Only for a T20 type on its lowest power, a few meters, a few minutes.'], 'The wire sits firmly in the middle hole and doesn\'t touch the gold ring.'],
      ['x2-3', 'Screw them on', ['USB out. Turn only the nut, by hand. Hold the gold plug with the other hand so the module doesn\'t bend.', 'The antenna stands upright, and stays on from now on.'], 'Both firm. No tool used.'],
      ['x2-4', 'Check the frequency once more', ['868 is fine for 868 and 900 types. Stay away from 880–915 and 925–960 MHz: mobile phones and their masts.', 'Radio rules normally hold for a whole country, also in an empty field. We found no Ethiopian document for this band: ask the communications regulator before long range or more power.'], 'You know which MHz and how many dBm you will use.'],
    ] },
    { phase: '3 · First radio contact', steps: [
      ['x3-1', 'Let them talk', ['Both on USB, 1 to 2 m apart. Not closer: two antennas side by side are too loud for each other.', 'Type antenna yes on both boards.', 'The receiver starts to count, the transmitter\'s light turns green when it gets answers.'], 'Near 100 % on the screen, green light on both.'],
      ['x3-2', 'Send something', ['Type say and up to 12 letters. Hold BOOT on the transmitter: the receiver shows BUTTON and beeps.', 'Switch the transmitter off: LOST, red light, beeps.'], 'Text, button and LOST all work.'],
      ['x3-3', 'Measure the real speed', ['Type rate on the transmitter: 100 messages as fast as the module allows.', 'Compare with the number in the Range part. The real one is slower: the module adds its own time.'], 'Your own number of messages per second, written down.'],
      ['x3-4', 'Take an antenna off? This order', ['Type antenna no first. The program remembers it, also without power.', 'Then USB out, then unscrew.'], 'It says "SILENT" again.'],
    ] },
    { phase: '4 · Experiments', steps: [
      ['x4-1', 'Walk away', ['Transmitter stays at home, upright and high, on a power bank. You carry the receiver.', 'Stand still for two minutes at each place. BOOT on the receiver starts a new spot at zero.', 'Write each place into the notebook below: meters and %.'], 'The distance where it drops under 90 %, and where it stops.'],
      ['x4-2', 'High or low', ['Same place twice: transmitter on the ground, then 2 m up.', 'The ground swallows much of the signal. This usually changes more than extra power.'], 'Two numbers from the same place.'],
      ['x4-3', 'Upright or lying', ['At a place where you get about 80 %: turn the receiver\'s antenna flat, then upright again. Both must stand the same way.'], 'You see the difference in %.'],
      ['x4-4', 'Slow goes farther', ['At the edge of your range, type air 300 on both boards (and the same again later with air 2400 and 19200).', 'Slow messages are long: at air 300 one takes at least 0.7 s, so type every 5 too.'], 'A table: speed, distance, %.'],
      ['x4-5', 'Walls', ['Through one wall, two walls, a floor, a metal door. Same distance each time.'], 'You know what stops it in your house.'],
      ['x4-6', 'More power, last', ['Only if your rules allow it. dbm 14, 17, 20 on the transmitter.', 'The answers come back with the receiver\'s own power, so set both.', '6 dB more is about twice as far in free air, less near the ground.'], 'Compare it with "high or low": which one helped more?'],
    ] },
  ];

  const RADIO = [
    ['E32 M0', 'GPIO 4', 'M0 and M1 choose the mode: both low = send and receive, both high = settings, silent. The program switches them, and leaves them high while there is no antenna.'],
    ['E32 M1', 'GPIO 5', ''],
    ['E32 AUX', 'GPIO 18', 'Low = busy. The program sends only while it is high.'],
    ['E32 TXD (data)', 'GPIO 19', 'The module talks, the ESP32 listens. Names are from the module\'s side.'],
    ['E32 RXD (data)', 'GPIO 23', 'The ESP32 talks, the module listens. 3.3 V signals only.'],
    ['E32 VCC', 'VIN', '5 V, straight from USB. Never the 3V3 pin: it is too weak for sending.'],
    ['E32 GND', 'GND', ''],
    ['100 µF capacitor', 'E32 VCC and GND, right at the module', 'Long leg to VCC. 470 µF for a T27 or T30 type.'],
    ['Status light red / green', 'GPIO 21 / GPIO 22, each through 330 Ω', 'Common leg to GND.'],
  ];
  const WIRING = [
    { device: 'Both boards: radio and light', rows: RADIO },
    { device: 'Transmitter (send)', rows: [['Button', 'BOOT on the ESP32 board', 'Nothing to wire. It is GPIO 0: don\'t hold it while you plug in USB.']] },
    { device: 'Receiver (listen)', rows: [
      ['OLED SDA / SCL', 'GPIO 14 / GPIO 15', 'VCC to 3V3, GND to GND.'],
      ['Buzzer −', 'NPN collector; GPIO 27 → 1 kΩ → base', 'Buzzer + to 3V3, emitter to GND.'],
      ['Button', 'BOOT on the ESP32 board', 'Starts a new spot: counting from zero.']] },
    { device: 'No antenna: loop test (one board)', rows: [['GPIO 23', 'GPIO 19 of the same board', 'E32 unplugged. Type loop.']] },
    { device: 'No antenna: cable test (two boards)', rows: [
      ['GPIO 23, transmitter', 'GPIO 19, receiver', 'Both E32 unplugged. Type cable on both.'], ['GPIO 19, transmitter', 'GPIO 23, receiver', 'The answers come back here.'], ['GND', 'GND', 'Without it nothing works. Each board has its own USB: don\'t join the 5 V.']] },
  ];

  const SETTINGS = [
    ['Both boards', 'antenna yes / no', 'no', 'The lock. While it says no, the module is kept in its silent mode. Remembered without power. Type no BEFORE you unscrew an antenna.'],
    ['Both boards', 'mhz', 'not chosen', 'From My module. Same on both boards.'],
    ['Both boards', 'id', 'not chosen', 'Your pair\'s own number, 1 to 65534. Messages with another number are ignored. It is not a secret and not encryption: anyone with such a module can listen.'],
    ['Both boards', 'dbm', 'the lowest step', 'T20 types: 10, 14, 17, 20. show lists yours.'],
    ['Both boards', 'air', '2400', '300, 1200, 2400, 4800, 9600 or 19200 bit/s. Slower goes farther. Must be the same on both boards.'],
    ['Both boards', 'label', 'not set', 'Only when it can\'t tell the type, or names the wrong one: label 900T20D. label 0 forgets it.'],
    ['Both boards', 'try · loop · cable · show', '', 'Tests without radio, and all settings with what the module says.'],
    ['Transmitter', 'say', 'hello', 'The text in every message, up to 12 letters.'],
    ['Transmitter', 'every', '1', 'Seconds between two messages, 1 to 30.'],
    ['Transmitter', 'pause · go · rate', '', 'Stop, go on, and the speed test.'],
    ['Receiver', 'spot · result', '', 'spot (or BOOT): prints the result and starts again at zero. result: the numbers so far.'],
    ['In the code', 'STATUS_LED_COMMON_ANODE', '0', '1 if your RGB LED\'s longest leg is + (status_led.h).'],
  ];

  const TROUBLE = [
    ['"SILENT: no antenna yet"', 'On purpose', 'Antenna screwed on? Type antenna yes. Not yet? Use loop and cable.', 'noant'],
    ['loop: 0 of 10', 'The wire isn\'t where you think', 'GPIO 23 to GPIO 19 on the same board, and the E32 unplugged. On a soldered board: the joints of those two pins.', 'noant'],
    ['cable: "A LoRa module is connected"', 'An E32 is still plugged in', 'Take it out: the module and the other board would talk on the same wire.', 'noant'],
    ['cable: nothing arrives', 'Data wires not crossed, or no GND', '23 → 19 and 19 → 23, never 23 → 23. GND to GND. cable typed on BOTH boards? A restart ends cable mode.', 'noant'],
    ['"The module doesn\'t answer"', 'TXD and RXD swapped, no 5 V, or M0 / M1 not connected', 'E32 TXD → GPIO 19, RXD → GPIO 23. Measure 5 V at VCC. Is the pin order mirrored on your module?', 'module'],
    ['"NOT SENDING: choose mhz and id first"', 'On purpose', 'Type both, the same on both boards.', 'module'],
    ['"Wrong band" or "doesn\'t say which type it is"', 'mhz is for another type, or an older module', 'Type its label, for example label 900T20D, then the mhz from My module.', 'module'],
    ['AUX stays low, or never moves', 'AUX wire off, or the supply is too weak', 'AUX → GPIO 18. 5 V and 100 µF at the module. USB out and in.', 'module'],
    ['The board restarts when it sends', 'The current peak pulls the supply down', '100 µF right at the module, short wires, another USB cable or port. Not from the 3V3 pin.', 'module'],
    ['Both say ok, but nothing arrives', 'Different mhz, id or air speed, or two bands', 'Type show on both and compare line by line. A 433 and an 868 can never hear each other.', 'link'],
    ['"ANOTHER id" or "ANOTHER program version"', 'It hears a unit, but not a matching one', 'Same id on both. Version: upload both programs again.', 'link'],
    ['Bad when very close, good at 3 m', 'Too loud: the receiver is overloaded', 'Keep 1 to 2 m between the antennas, lowest power.', 'link'],
    ['Good receiver %, but the transmitter\'s light is red', 'Messages arrive, the answers don\'t', 'The receiver\'s antenna, or its power is lower. Type show there.', 'link'],
    ['Short range', 'Wrong antenna, lying flat, near metal or near the ground', 'Right band, SMA male with a pin. Both upright and high. A wire antenna is for the table only.', 'link'],
    ['Dark screen', 'SDA and SCL swapped, or another pin order', 'SDA → 14, SCL → 15. Read the print on your screen. Everything else works without it.', 'board'],
    ['No sound', 'Q1 turned around, or the buzzer\'s legs', 'E-B-C order of Q1, buzzer + to 3V3. Type try.', 'board'],
    ['Upload fails, or it waits for download', 'BOOT was held, or a wrong port', 'Let go of BOOT and press EN. Some boards want BOOT held only while the upload starts.', 'board'],
  ];

  const PROTO = ['hw', 'Not tried on real modules yet'];
  const DEVICES = [
    { name: 'Transmitter', sub: 'ESP32 + E32 · lora-link, env send', links: [['Schematic', 'schematic.html?example=hxlorasend']], features: [
      ['sim', 'Stays silent until you say the antenna is on, and remembers it'], ['sim', 'A numbered message with your text, every 1 to 30 s'], ['sim', 'Its button, answers from the receiver, speed test'], ['sim', 'loop and cable: everything without a radio'], PROTO] },
    { name: 'Receiver', sub: 'ESP32 + E32 + screen · lora-link, env listen', links: [['Schematic', 'schematic.html?example=hxloralisten']], features: [
      ['sim', 'Counts what arrives and what is missing, for each spot'], ['sim', 'Answers every message, says LOST when they stop'], ['sim', 'Names the reason when it hears the wrong unit'], ['done', 'Screen with %, message number and text'], PROTO] },
  ];
  const ROAD = [
    ['sim', '1 Jan', 'Two programs', 'send and listen, tested on the laptop with make-believe modules, and with make-believe wires for loop and cable. Only real modules can prove the rest.'],
    ['hw', '', 'Everything without antennas', 'Parts tester, breadboard, try, loop, cable.'],
    ['hw', '', 'Both boards soldered', ''],
    ['hw', '', 'Two antennas', 'For the band on your label, SMA male.'],
    ['hw', '', 'First contact, then the walk', 'Your own numbers go into the notebook.'],
  ];

  const page = {
    DEVICES, ROAD, wing: false, firmware: '2 / 2', models: './lora-model.js', firstModel: ['hxloralisten', 'Receiver'],
    crafts: [['hxlorasend', 'Transmitter'], ['hxlorae32', 'E32 module']], craftTitle: 'Transmitter',
    buy: [{ title: 'Transmitter', keys: ['lsend'] }, { title: 'Receiver', keys: ['llisten'] }, { title: 'Tools', keys: ['tools'] }],
    words: { steps: 'from the bag to the first walk', hw: 'no real module tried yet', settingsTitle: 'Commands', settings: 'What you can type', status: 'Transmitter & receiver', road: 'What comes next' },
    settingTabs: [['both', 'Both boards', /^(Both|In the)/], ['one', 'Only one of them', /^(Transm|Receiv)/]],
    troubleTabs: [['noant', 'Without antenna'], ['module', 'Module'], ['link', 'On the air'], ['board', 'Board']],
    system(svg, { node, arrow, el }) {
      el(svg, 'text', { x: 10, y: 20, class: 'dg-note' }, 'NOW, WITHOUT ANTENNAS: three wires carry the messages');
      const a = node(svg, 10, 34, 290, 120, 'Transmitter board', ['ESP32, program send', 'type: cable', 'the E32 stays unplugged'], 'sim');
      const b = node(svg, 700, 34, 290, 120, 'Receiver board', ['ESP32, program listen', 'type: cable', 'the E32 stays unplugged'], 'sim');
      arrow(svg, a.x + a.w, a.y + 38, b.x, b.y + 38, 'GPIO 23 → 19: messages'); arrow(svg, b.x, b.y + 88, a.x + a.w, a.y + 88, 'GPIO 19 ← 23: answers (and GND to GND)');
      el(svg, 'text', { x: 10, y: 232, class: 'dg-note' }, 'LATER, BOTH ANTENNAS ON: the same programs over the air');
      const t = node(svg, 10, 246, 290, 150, 'Transmitter', ['ESP32 + E32 + antenna', 'number, your text, button', 'light: green = answered', 'type: antenna yes'], 'sim');
      const r = node(svg, 700, 246, 290, 150, 'Receiver', ['ESP32 + E32 + antenna', 'screen, light, buzzer', 'counts what is missing', 'type: antenna yes'], 'sim');
      arrow(svg, t.x + t.w, t.y + 48, r.x, r.y + 48, 'LoRa: one message a second'); arrow(svg, r.x, r.y + 108, t.x + t.w, t.y + 108, 'an answer to every message');
    },
    map(svg, el) {                                          // the module from above, with our pin numbers
      const P = [['M0', '4'], ['M1', '5'], ['RXD', '23'], ['TXD', '19'], ['AUX', '18'], ['VCC', 'VIN'], ['GND', 'GND']];
      el(svg, 'rect', { x: 86, y: 52, width: 148, height: 200, rx: 7, fill: '#15356b', stroke: '#6f8fc4' });
      el(svg, 'rect', { x: 104, y: 70, width: 112, height: 112, rx: 4, fill: '#b9bfc7', stroke: '#777' });
      el(svg, 'text', { x: 160, y: 120, fill: '#1b1d22', 'font-size': 13, 'font-weight': 700, 'text-anchor': 'middle' }, 'E32');
      el(svg, 'text', { x: 160, y: 138, fill: '#33373e', 'font-size': 10.5, 'text-anchor': 'middle' }, 'yours may be mirrored');
      el(svg, 'rect', { x: 146, y: 42, width: 28, height: 10, fill: '#d4ad52' }); el(svg, 'rect', { x: 151, y: 24, width: 18, height: 18, fill: '#d4ad52' });
      el(svg, 'text', { x: 180, y: 34, class: 'mm-dir' }, 'ANTENNA PLUG');
      P.forEach(([n, g], i) => { const x = 100 + i * 20;
        el(svg, 'circle', { cx: x, cy: 240, r: 4.5, fill: '#d4ad52' });
        el(svg, 'text', { x: x + 4, y: 230, fill: '#fff', 'font-size': 11, 'font-weight': 700, transform: `rotate(-90 ${x + 4} 230)` }, n);
        el(svg, 'line', { x1: x, y1: 246, x2: x, y2: 260, stroke: '#f1ab15', 'stroke-width': 2 });
        el(svg, 'text', { x: x + 4, y: 294, fill: '#f1ab15', 'font-size': 11.5, 'font-weight': 700, transform: `rotate(-90 ${x + 4} 294)` }, g); });
      el(svg, 'text', { x: 12, y: 280, class: 'pw-tag note' }, 'ESP32 GPIO');
    },
    power(svg, { box, wire, tag }) {
      wire([[200, 86], [290, 86]], 'v5'); wire([[450, 86], [500, 86]], 'v5'); tag(208, 76, 'USB', 'v5'); tag(458, 76, 'VIN', 'v5');
      box(20, 50, 180, 74, 'Laptop or', ['power bank (USB)'], 'pm'); box(290, 50, 160, 74, 'ESP32', ['5 V out on VIN'], 'fc'); box(500, 50, 240, 74, 'E32 + 100 µF', ['VCC and GND'], 'rx');
      wire([[370, 124], [370, 210], [500, 210]], 'v33'); tag(380, 200, '3V3', 'v33');
      box(500, 174, 240, 74, 'Screen, buzzer +', ['receiver only'], 'rx');
      tag(20, 300, 'The same on both boards. Each has its own USB: never join the two 5 V.', 'note');
      tag(20, 330, 'T20 types: about 150 mA. T27 and T30 types: 1 A, 470 µF, 5.2 V at most.', 'note');
      tag(20, 360, 'Never feed the E32 from the ESP32\'s 3V3 pin.', 'note');
    },
  };
  return { id: 'lora', PARTS: HX_BOM.PROJECT.lora.map(HX_PROJECTS.groupOf), STEPS, WIRING, SETTINGS, TROUBLE, page };
})();

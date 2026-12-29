// project-data.js — the content of the Hangar-X build manuals:
//   HX_PROJECTS.q -> Project-Q: Quadcopter (F450 + ESP32 FC + DIY radio)
//   HX_PROJECTS.c -> Project-C: Cessna 172 (foam board + Nano PWM rx + DIY radio)
//
// Must match the firmware: quadcopter-new/src/fc/config.h, rc-link-new/include/rc_link.h,
// rc-link-new/src/tx/main.cpp, rc-link-new/src/rx/main.cpp (and their WIRING.md).
// Prices: only ones seen at Vector 4 Engineering (V4); never guessed. 0 = unknown.
const HX_PROJECTS = (() => {
  const V4 = 'Seen at Vector 4 · check current price';

  // ---------------------------------------------------------------- Parts ---
  // [id, name, qty, price (Br each, 0 = unknown), need ('req' | 'opt' | 'own' | 'tool'), note]
  const PARTS = [
    { group: 'Quad: frame, motors, power', items: [
      ['frame', 'F450 quad frame (its bottom plate is the power distribution board)', 1, 4500, 'req', V4],
      ['motors', 'Brushless motors, ~1000 KV (2212 size)', 4, 2250, 'req', `${V4}. 2 with CW and 2 with CCW prop nuts, or all the same with nylon lock nuts`],
      ['escs', 'ESC 30 A (BLHeli or SimonK)', 4, 2000, 'req', `${V4}. Must accept a 3.3 V signal at 250 Hz (most do)`],
      ['props', 'Propellers 10×4.5, CW + CCW pairs', 2, 2000, 'req', `${V4} (price per listing). Buy spares: they break`],
      ['lipo3s', 'LiPo 3S 11.1 V, 2200–3300 mAh, 25 C or more', 1, 15500, 'req', `${V4} (3300 mAh, was out of stock)`],
      ['xt60', 'XT60 connector pair', 1, 0, 'req', 'Battery to power module'],
      ['pm', 'Power module: 5 V output + battery sense (or a separate 5 V BEC)', 1, 2500, 'req', V4],
      ['charger', 'LiPo balance charger (IMAX B3 or B6)', 1, 2000, 'req', `${V4}: B3 Br 2,000, B6 V2 Br 11,500 (both were out of stock)`],
      ['lipobag', 'LiPo safety bag', 1, 0, 'opt', 'Charge and store the pack in it'],
    ] },
    { group: 'Flight controller and sensors', items: [
      ['fc-esp', 'ESP32 DevKit (30-pin, ESP32-WROOM-32)', 1, 0, 'req', 'USB chip CP2102 or CH340'],
      ['mpu', 'MPU-6050 (GY-521) gyro + accelerometer', 1, 0, 'req', 'Required: it won\'t arm without it'],
      ['r-ppm', 'Resistors 1 kΩ + 2 kΩ', 1, 0, 'req', 'PPM divider, 5 V → 3.3 V into GPIO 34'],
      ['perf', 'Perfboard, pin headers, Dupont wires, servo-style plugs', 1, 0, 'req', ''],
      ['foam', 'Soft double-sided foam tape (vibration mount)', 1, 0, 'req', 'Under the MPU-6050 / flight controller'],
      ['baro', 'BMP280 barometer (GY-BMP280)', 1, 0, 'opt', 'Optional: steady descent when landing, touchdown detection'],
      ['baro-foam', 'Open-cell foam (piece)', 1, 0, 'opt', 'Covers the barometer against prop wash and light'],
      ['gps', 'GPS NEO-M8N with compass (QMC5883L) + mast', 1, 0, 'opt', 'Optional: home point, return-to-home (needs the compass too)'],
      ['r-batt', 'Resistors 33 kΩ + 10 kΩ', 1, 0, 'opt', 'Optional battery monitor: low warning, battery landing'],
      ['r-batt-cap', 'Capacitor 100 nF', 1, 0, 'opt', 'Optional battery monitor: GPIO 35 to GND next to the pin for a steadier reading'],
      ['r-esc-pd', 'Resistors 10 kΩ ×5 (optional pull-downs)', 1, 0, 'opt', '4 × ESC signals to GND (quieter boot) + 1 on GPIO 35 if no battery divider fitted'],
      ['fc-buzz', 'Buzzer (active) + NPN transistor (S8050 / 2N2222) + 1 kΩ to drive it (or a 3-pin "active buzzer module", which has them built in)', 1, 0, 'opt', 'Optional: lost-model alarm, warnings'],
      ['fc-led', 'RGB LED (common cathode) + 2 × 330 Ω', 1, 0, 'opt', 'Optional status light: green / yellow / red'],
      ['fc-oled', 'OLED 0.96" SSD1306 I²C (or 1.3" SH1106)', 1, 0, 'opt', 'Optional screen on the quad: ready or why not, battery, sensors, last landing reason'],
    ] },
    { group: 'Receiver (on the quad)', items: [
      ['nano', 'Arduino Nano', 1, 0, 'req', 'Uploaded from the Windows PC'],
      ['rx-nrf', 'nRF24L01 module', 1, 0, 'req', ''],
      ['rx-adp', 'nRF24 adapter board (3.3 V regulator)', 1, 0, 'req', 'The Nano\'s own 3.3 V pin is too weak for the radio'],
      ['rx-cap', 'Capacitor 100 µF', 1, 0, 'req', 'Across the nRF24 power pins'],
      ['rx-c2', 'Capacitor 470 µF (electrolytic, ≥ 10 V)', 1, 0, 'req', 'Across the Nano 5 V / GND: rides through power dips so the receiver never resets in the air'],
      ['rx-d1', 'Schottky diode BAT43 or 1N5819', 1, 0, 'req', 'In the telemetry wire (stripe toward the flight controller): keeps the Nano\'s 5 V off the ESP32 pin'],
      ['rx-alarm', 'Buzzer + NPN transistor (S8050 / 2N2222) + 1 kΩ to drive it (or a 3-pin "active buzzer module", which has them built in)', 1, 0, 'opt', 'Optional lost-model alarm'],
      ['rx-led', 'RGB LED (common cathode) + 2 × 330 Ω', 1, 0, 'opt', 'Optional status light: green / yellow / red'],
    ] },
    { group: 'Transmitter (in your hands)', items: [
      ['tx-esp', 'ESP32 DevKit (30-pin)', 1, 0, 'req', ''],
      ['tx-nrf', 'nRF24L01 PA+LNA (with antenna)', 1, 0, 'req', 'The long-range version'],
      ['tx-adp', 'nRF24 adapter board (3.3 V regulator)', 1, 0, 'req', 'Used on both TX and RX: feeds the PA+LNA radio a dedicated 3.3 V from 4×AA'],
      ['tx-cap', 'Capacitor 100 µF', 1, 0, 'req', 'Across the nRF24 power pins'],
      ['tx-pd', 'Resistors 100 kΩ (stick pull-downs)', 4, 0, 'req', 'From each stick\'s middle pin to GND: if a stick wire breaks, the transmitter sees 0 V and reports a stick fault instead of a wandering throttle'],
      ['tx-ends', 'Resistors 470 Ω + 1 kΩ (stick pot ends)', 4, 0, 'req', '4 of each. 470 Ω at the GND end and 1 kΩ at the 3.3 V end of every stick pot: the stick then never touches 0 V or 3.3 V by itself, so a broken wire can be told apart. Without the 470 Ω ones the calibration is refused. Price unknown'],
      ['sticks', 'Two 2-axis thumbsticks RJ1313T-55JB (5 kΩ, ±30°)', 2, 0, 'own', 'You have them. Left = throttle/yaw: the throttle axis stays where you leave it (no centering spring). Pin 1 → 470 Ω → GND, 2 wiper → ADC, 3 → 1 kΩ → 3.3 V. Calibrate once (BOOT 2 s)'],
      ['switches', 'Toggle switch, 2-position (arm)', 1, 0, 'req', 'ON-OFF, small panel toggle'],
      ['switches3', 'Toggle switches, 3-position ON-OFF-ON (mode, aux)', 2, 0, 'req', 'SPDT with a center-off position, 3 pins'],
      ['pwr-sw', 'Power switch (slide or toggle)', 1, 0, 'req', 'Between 4×AA + and ESP32 VIN / nRF24 adapter'],
      ['tx-buzz', 'Buzzer', 1, 0, 'own', 'From the old toy transmitter'],
      ['tx-npn', 'NPN transistor S8050 / 2N2222 + 1 kΩ (buzzer driver)', 1, 0, 'req', 'GPIO 27 → 1 kΩ → base, emitter → GND, collector → buzzer −; buzzer + → 3.3 V. Not needed with a 3-pin buzzer module'],
      ['tx-led', 'RGB LED (common cathode) + 2 × 330 Ω', 1, 0, 'opt', 'Optional status light: green / yellow / red'],
      ['tx-oled', 'OLED 0.96" SSD1306 I²C (or 1.3" SH1106)', 1, 0, 'opt', 'Optional screen in your hands: link, both batteries, mode, why; short BOOT press = next of 5 pages (link, flight, sticks, timers)'],
      ['tx-aa', '4 × AA battery holder + 4 × AA batteries', 1, 0, 'req', 'Alkaline or NiMH rechargeable (4.8–6.0 V); old toy transmitter may already have the holder'],
      ['r-tx', 'Resistors 220 kΩ + 100 kΩ + capacitor 100 nF', 1, 0, 'req', 'Transmitter 4×AA monitor on GPIO 35 (220k/100k divides 6.4 V to 2.0 V; 100 nF steadies ADC)'],
      ['case', 'Case', 1, 0, 'own', 'The old toy transmitter case'],
    ] },
    { group: 'Tools', items: [
      ['iron', 'Soldering iron, solder, flux', 1, 0, 'tool', 'Thick wire for battery and ESC power'],
      ['meter', 'Multimeter', 1, 0, 'tool', 'Check every supply and every short before plugging in'],
      ['shrink', 'Heat-shrink tubing, zip ties, tape', 1, 0, 'tool', ''],
      ['usb', 'USB data cable (not charge-only)', 1, 0, 'tool', ''],
      ['pc', 'Windows PC with VS Code + PlatformIO', 1, 0, 'tool', 'For uploading the Nano (this Mac can\'t compile for it)'],
    ] },
  ];

  // --------------------------------------------------------------- Steps ----
  // Each step: [id, title, details (array of lines), check (what "done" looks like)]
  const STEPS = [
    { phase: '0 · Before you start', steps: [
      ['s0-1', 'Software', ['VS Code + PlatformIO on the Mac (installed) and on the Windows PC.', 'Open hangar-x.code-workspace so each firmware is its own folder.'], 'Both machines build the projects.'],
      ['s0-2', 'Safety rules', ['PROPS OFF for everything until "First flights".', 'Charge LiPos on a balance charger, supervised, in the LiPo bag.', 'Unplug the flight battery before touching wiring.'], ''],
    ] },
    { phase: '1 · Transmitter', steps: [
      ['s1-1', 'Power path', ['4 × AA + (4.8–6.0 V) → power switch → ESP32 VIN AND nRF24 adapter VIN; pack − → GND.', 'Switch power OFF before plugging USB into the DevKit.'], 'Multimeter reads 4.8–6.0 V at VIN and 3.3 V at the ESP32 3V3 pin and nRF24 adapter VOUT.'],
      ['s1-2', 'Radio (nRF24 PA+LNA)', ['CE → GPIO 4, CSN → GPIO 5, SCK → GPIO 18, MOSI → GPIO 23, MISO → GPIO 19.', 'VCC/GND through the nRF24 adapter board (VIN from switch, GND → GND), plus 100 µF across the radio\'s VCC/GND.'], ''],
      ['s1-3', 'Sticks', ['Middle (wiper) pins: roll → GPIO 36, pitch → GPIO 39, throttle → GPIO 33, yaw → GPIO 32.', 'Outer pins, each through its own resistor: 470 Ω to GND, 1 kΩ to the ESP32 3V3 (never 5 V). Don\'t join the outer pins of two pots.', 'A 100 kΩ resistor from each middle pin to GND (R6–R9). Together they turn any broken stick wire into a stick fault.'], ''],
      ['s1-4', 'Switches, buzzer, screen, LED, battery sense', ['Arm switch: GPIO 25 ↔ GND.', 'MODE switch (3-pos): middle pin → GND, ends → GPIO 26 (up) and GPIO 13 (down).', 'AUX switch (3-pos): middle pin → GND, ends → GPIO 16 (up) and GPIO 17 (down).', 'Buzzer + → 3.3 V, buzzer − switched by GPIO 27 through an NPN transistor (S8050 / 2N2222): pin → 1 kΩ → base, emitter → GND, collector → buzzer −.', 'Status light (RGB, common cathode): red → 330 Ω → GPIO 21, green → 330 Ω → GPIO 22, common → GND.', 'OLED screen (optional, 0.96" SSD1306 or 1.3" SH1106): SDA → GPIO 14, SCL → GPIO 15, VCC → 3.3 V, GND → GND (set OLED_SH1106 in src/tx/oled.h for 1.3").', 'Switched 4×AA + → 220 kΩ → GPIO 35 → 100 kΩ → GND, plus 100 nF from GPIO 35 to GND (or 10 kΩ to GND if no divider).'], ''],
      ['s1-5', 'Upload the transmitter', ['rc-link-new, build target tx, over USB. Serial monitor 115200.'], '"Hangar-X transmitter ready", and a status line every second.'],
      ['s1-6', 'Calibrate the sticks', ['Hold BOOT 2 s (disarmed). 1: sticks resting, throttle at the bottom, press BOOT.', '2: move every stick to all its corners, press BOOT.', '3: throttle/yaw stick top-right, the other stick bottom-right (towards you), press BOOT. Stick directions are found by themselves.'], 'Status line: sticks 1000–2000, center 1500, no "[NOT CALIBRATED]". If rejected, the message names the stick and why.'],
      ['s1-7', 'Arm-switch check', ['Arm switch on with throttle UP: it must beep and show ARM BLOCKED.', 'Same with AUX not in the middle: ARM BLOCKED.', 'Switch off, throttle down, AUX middle, switch on: ARMED, LED on.'], ''],
    ] },
    { phase: '2 · Receiver', steps: [
      ['s2-1', 'Radio', ['nRF24: CE → D7, CSN → D8, SCK → D13, MOSI → D11, MISO → D12.', 'Power through the adapter board from the Nano 5 V; 100 µF across the radio\'s VCC/GND.', '470 µF (C2) across the Nano 5 V / GND, + to 5 V.'], ''],
      ['s2-2', 'Alarm (optional)', ['Buzzer + → 5 V, buzzer − switched by A2 through an NPN transistor (S8050 / 2N2222): pin → 1 kΩ → base, emitter → GND, collector → buzzer −.', 'Status light (RGB, common cathode): green leg → 330 Ω → A3, red leg → 330 Ω → A4, common leg → GND.'], ''],
      ['s2-3', 'Upload from Windows', ['rc-link-new, build target rx_ppm (the quad version).', 'If the telemetry wire is already on D0, unplug it for the upload.', 'Upload fails on an older Nano clone? Change board to nanoatmega328.'], ''],
      ['s2-3b', 'Bind to the transmitter', ['Pick a model number on the transmitter: screen page 6 (hold BOOT 2–4 s, release = next) or serial m0 … m7. One number per aircraft you fly.', 'Power the receiver with A5 wired to GND (a new receiver is in bind mode anyway): its light flashes yellow fast.', 'Transmitter on page 6: hold BOOT 5 s (or type b). Then remove the A5 wire: it only counts at a real power-up, not after a reset, and the light blips yellow while it is still in.', 'After every firmware update of the radio: reflash transmitter AND receiver, then bind once.'], 'Receiver light green; the transmitter shows M0 (your model) and the RX link %. A receiver bound to another model ignores this transmitter.'],
      ['s2-4', 'First link test (props off, quad not needed)', ['Power the receiver from USB, the transmitter on its battery.'], 'Transmitter status: link 9x %, rx quality 9x %. Switch the transmitter off: the receiver alarm beeps and flashes.'],
    ] },
    { phase: '3 · Frame and power', steps: [
      ['s3-1', 'Assemble the F450', ['Arms onto the bottom plate (the PDB). Use the colored arms for the FRONT.'], ''],
      ['s3-2', 'Motors and numbering', ['1 front-right CCW, 2 rear-right CW, 3 rear-left CCW, 4 front-left CW (seen from above, nose forward).', 'Label each arm with its number.'], ''],
      ['s3-3', 'Power wiring', ['ESC power leads → PDB pads (red +, black −).', 'Battery (XT60) → power module → PDB main pads.', 'ESC 3 motor wires → motor (direction is fixed later in step 5-7).'], ''],
      ['s3-4', 'ESC 5 V wires', ['Do NOT connect the ESCs\' red 5 V wires to the flight controller: the power module feeds 5 V. Only signal + ground.'], ''],
      ['s3-5', 'Short check', ['Before the first battery plug-in: multimeter in continuity mode between battery + and −.'], 'No beep (no short).'],
    ] },
    { phase: '4 · Flight controller and sensors', steps: [
      ['s4-1', 'Mount the boards', ['ESP32 on perfboard. MPU-6050 near the center, FLAT, on soft foam tape.', 'Note which way the MPU\'s X arrow points: the axis settings are checked in step 5-2.'], ''],
      ['s4-2', 'ESC signals', ['ESC 1 → GPIO 25, ESC 2 → GPIO 26, ESC 3 → GPIO 27, ESC 4 → GPIO 23, each ESC signal ground → GND.', 'Optional but good: a 10 kΩ resistor from each ESC signal to GND keeps them quiet while the ESP32 starts.', 'Cut or tape over the red (+5 V) wire of every ESC plug: the power module already feeds 5 V.'], ''],
      ['s4-3', 'I²C bus', ['SDA → GPIO 21, SCL → GPIO 22 for the MPU-6050 and the barometer (both on the board). The compass does NOT go here (step 4-5).', 'Their VCC → ESP32 3.3 V, GND → GND. MPU AD0 → GND (address 0x68).'], ''],
      ['s4-4', 'Receiver connection', ['Nano D2 (PPM) → 1 kΩ → GPIO 34, and 2 kΩ from GPIO 34 to GND.', 'ESP32 GPIO 4 (telemetry) → Schottky diode D1 → Nano D0 (RX0): the stripe (cathode) toward the ESP32.', 'Nano 5 V + GND from the power module 5 V.'], ''],
      ['s4-5', 'GPS, compass and OLED screen on the second I²C bus (optional)', ['GPS TX → GPIO 16, GPS RX → GPIO 17, VCC → 5 V (most modules; check yours), GND.', 'Compass SDA → GPIO 18, SCL → GPIO 19 (its own I²C bus, so a mast-cable fault can\'t stop the IMU). Mast at the back, away from battery leads and ESCs.', 'OLED screen (optional, 0.96" SSD1306 or 1.3" SH1106): SDA → GPIO 18, SCL → GPIO 19, VCC → 3.3 V, GND → GND (updates only while disarmed).'], ''],
      ['s4-6', 'Barometer, battery sense, buzzer, status light (optional)', ['Barometer on the I²C bus (GPIO 21 / GPIO 22), under a bit of open-cell foam.', 'PDB + → 33 kΩ → GPIO 35 → 10 kΩ → GND, plus 100 nF from GPIO 35 to GND (no divider fitted? 10 kΩ from GPIO 35 to GND).', 'Buzzer + → 5 V, buzzer − switched by GPIO 13 through an NPN transistor (S8050 / 2N2222): pin → 1 kΩ → base, emitter → GND, collector → buzzer −.', 'Status light (RGB, common cathode): red → 330 Ω → GPIO 32, green → 330 Ω → GPIO 33, common → GND.'], ''],
      ['s4-7', 'Flight controller power', ['Power module 5 V → ESP32 VIN, GND → GND. Never the 3S pack directly.'], 'With the battery in: 5 V at VIN, 3.3 V at the sensors.'],
      ['s4-8', 'Upload the flight controller', ['quadcopter-new, build target fc, over USB (flight battery unplugged).'], 'Serial monitor (115200): sensor messages, then "Hangar-X FC ready".'],
    ] },
    { phase: '5 · Bench setup (PROPS OFF)', steps: [
      ['s5-1', 'Status', ['Serial monitor: type s + Enter.'], 'IMU ok; the optional parts you fitted are found.'],
      ['s5-2', 'IMU mounting', ['Type o: 1 flat, 2 nose lifted 30–45°, 3 left side lifted 30–45°, Enter each time (hold still).', 'Then type i and check: right side down → roll +; nose up → pitch +; nose turning right → yaw rate +.'], 'Saved; i shows the right signs. Any mounting works, even upside down.'],
      ['s5-3', 'Receiver channels', ['Type r. Move each stick and switch.'], 'roll pitch throttle yaw arm mode aux1 status: 1000–2000, center 1500. MODE: middle 1000 / down 1500 / up 2000. AUX: middle 1000 / up 1500 / down 2000.'],
      ['s5-4', 'Level calibration', ['On a flat surface: hold BOOT 2–5 s, release (1 beep at 2 s).'], 'Rising beeps ending long = saved (three low beeps = rejected).'],
      ['s5-5', 'Compass calibration (if fitted)', ['After 5-2. Hold BOOT 5 s+, release (2 beeps at 5 s). Turn the quad slowly in every direction (nose down, each side, upside down), press BOOT.', 'It also finds how the compass is turned. Type c: nose north ≈ 0, east ≈ 90. Set your field\'s declination via set decl_deg (or DECLINATION_DEG).'], 'Rising beeps ending long = saved; "compass mounting found"; headings right.'],
      ['s5-6', 'ESC calibration', ['Battery unplugged. Type e, then y. Plug the battery in, wait for the ESC beeps, press Enter.'], 'ESCs confirm with beeps.'],
      ['s5-7', 'Motor order and direction', ['Type m, then 1–4: each spins slowly for 2 s.', 'Wrong motor: swap ESC signal wires. Wrong direction: swap two of its motor wires.'], 'Each number spins the right motor, the right way (see the motor map).'],
      ['s5-7b', 'Motor vibration check', ['PROPS OFF, battery in. Type vibration, then y (or Bench (USB) → Vibration check).', 'Each motor spins gently for 2 s; the frame shake is measured for each.'], 'No motor clearly higher than the others.'],
      ['s5-8', 'Arm and link-loss test (props off)', ['Arm with the switch (throttle low): motors idle.', 'Switch the transmitter off: armed at idle on the bench, it disarms straight away (on the ground it never starts a landing).'], 'Motors stop by themselves; the receiver alarm sounds.'],
    ] },
    { phase: '6 · Telemetry and the app', steps: [
      ['s6-1', 'Connect the app', ['Live → Data source → Aircraft (Bluetooth) → pick HangarX-TX (Chrome on Android, Windows, Mac, Linux).'], 'Badge "Live · quad"; the horizon follows the quad.'],
      ['s6-2', 'Compare with real values', ['Battery voltage vs. the multimeter. Outside: GPS satellites and position.'], 'Values agree.'],
    ] },
    { phase: '7 · First flights (props ON, outdoors, calm, over grass)', steps: [
      ['s7-1', 'Before every flight', ['EMERGENCY STOP: throttle stick DOWN + arm switch OFF stops the motors at any height. Arm switch off with the throttle up only makes it land itself. Throttle stick broken (STICK FAULT)? Arm switch OFF + hold BOOT 0.5 s.', 'Not under trees, roofs or wires: return home climbs to 15 m and flies straight home (no obstacle sensing).', 'Props balanced (before the first hover, and after any crash).', 'Battery charged; props tight, right way round, right motors.', 'For return-to-home: GPS good fix (s) for at least 5 s with the quad still, compass calibrated, then arm.'], ''],
      ['s7-2', 'First hover', ['Arm, throttle up gently to about 1 m. It should hold level with the sticks centered.', 'Drifts? Land, redo level calibration.'], 'Steady hover, lands cleanly.'],
      ['s7-3', 'Link-loss test, close by', ['At 3–5 m height switch the transmitter off. Switch it back on during the descent.'], 'It levels, descends, and gives you control back.'],
      ['s7-4', 'Battery warning', ['Fly until the LOW beeps. Land. Note the voltage.'], ''],
      ['s7-5', 'Altitude hold', ['MODE down. Hover at 2–3 m, then center the throttle stick (it engages in the middle band).', 'Stick up = climb, down = sink, below about 1/4 = direct throttle. MODE middle = Stabilise at once.'], 'Holds its height within about half a metre.'],
      ['s7-6', 'Position hold', ['Needs a good GPS fix and a calibrated compass. MODE up, throttle centered, roll/pitch centered.', 'Push pitch, let go: it brakes and holds the new spot.'], 'Stays within a couple of metres; slow drift = check the compass.'],
      ['s7-7', 'Return-to-home', ['Only after 7-2 to 7-6 work. ~20 m away, calm air: AUX up (or switch the transmitter off). AUX middle gives you control back at once.'], 'Climbs, comes home, lands within a few metres.'],
      ['s7-8', 'Land now', ['AUX down: it lands where it is; you can still steer. AUX middle cancels.'], 'Lands and disarms by itself.'],
    ] },
  ];

  // -------------------------------------------------------------- Wiring ----
  // [from, to, note]
  const WIRING = [
    { device: 'Flight controller (ESP32)', rows: [
      ['ESC 1 signal (front-right, CCW)', 'GPIO 25', ''],
      ['ESC 2 signal (rear-right, CW)', 'GPIO 26', ''],
      ['ESC 3 signal (rear-left, CCW)', 'GPIO 27', ''],
      ['ESC 4 signal (front-left, CW)', 'GPIO 23', 'not GPIO 14: it pulses while the ESP32 boots'],
      ['ESC signal grounds', 'GND', 'ESC red 5 V wires NOT connected'],
      ['Receiver PPM (Nano D2) → 1 kΩ', 'GPIO 34', 'plus 2 kΩ from GPIO 34 to GND (5 V → 3.3 V)'],
      ['Telemetry out', 'GPIO 4 → D1 → Nano D0 (RX0)', '38400 baud; Schottky D1 on the receiver board, stripe toward GPIO 4'],
      ['MPU-6050 SDA / SCL', 'GPIO 21 / GPIO 22', 'VCC 3.3 V, AD0 → GND (0x68)'],
      ['Barometer SDA / SCL (optional)', 'GPIO 21 / GPIO 22', '0x76 or 0x77'],
      ['Compass SDA / SCL (optional, on the mast)', 'GPIO 18 / GPIO 19', 'Its own I²C bus · QMC5883L (0x0D), QMC5883P (0x2C) or HMC5883L (0x1E)'],
      ['GPS TX / RX (optional)', 'GPIO 16 / GPIO 17', 'VCC 5 V on most modules (check yours)'],
      ['Battery divider middle (optional)', 'GPIO 35', 'PDB + → 33 kΩ → GPIO 35 → 10 kΩ → GND, plus 100 nF to GND'],
      ['Buzzer (optional)', 'GPIO 13 → 1 kΩ → NPN base', '+ → 5 V, − → NPN collector, emitter → GND (S8050 / 2N2222)'],
      ['Power module 5 V', 'VIN', 'never the 3S pack directly'],
      ['LED / BOOT button', 'GPIO 2 / GPIO 0', 'on the board'],
      ['Status light red / green (optional)', 'GPIO 32 / GPIO 33', 'RGB common cathode, 330 Ω each'],
      ['OLED screen SDA / SCL (optional)', 'GPIO 18 / GPIO 19', 'compass bus; VCC 3.3 V'],
    ] },
    { device: 'Receiver (Arduino Nano)', rows: [
      ['nRF24 CE / CSN', 'D7 / D8', ''],
      ['nRF24 SCK / MOSI / MISO', 'D13 / D11 / D12', ''],
      ['nRF24 VCC', 'adapter board from 5 V', '100 µF across VCC/GND'],
      ['PPM out (rx_ppm, every aircraft)', 'D2', '5 V PPM to the FC cable; the 1 kΩ / 2 kΩ divider is on the FC board (only one)'],
      ['Bind (once)', 'A5 → GND at power-up', 'a jumper or wire, removed after binding'],
      ['Telemetry in', 'D0 (RX0) via D1', 'from FC GPIO 4 through a Schottky (stripe toward the FC). Unplug to upload'],
      ['Power reservoir', '5 V / GND', '470 µF (C2), + to 5 V'],
      ['Alarm buzzer (optional)', 'A2 → 1 kΩ → NPN base', '+ → 5 V, − → NPN collector, emitter → GND'],
      ['Status light green / red (optional)', 'A3 / A4', 'RGB common cathode, 330 Ω each'],
      ['Power', '5 V + GND', 'from the FC cable: quad = power module 5 V, plane = ESC BEC'],
    ] },
    { device: 'Transmitter (ESP32)', rows: [
      ['nRF24 CE / CSN', 'GPIO 4 / GPIO 5', ''],
      ['nRF24 SCK / MOSI / MISO', 'GPIO 18 / GPIO 23 / GPIO 19', ''],
      ['nRF24 VCC', 'nRF24 adapter board VOUT (100 µF across module)', 'adapter VIN from switched 4×AA'],
      ['Right stick: roll X2 / pitch Y2 (middle pins)', 'GPIO 36 / GPIO 39', 'RJ1313T thumbstick: 2 pots, 3 pins each'],
      ['Left stick: yaw X2 / throttle Y2 (middle pins)', 'GPIO 32 / GPIO 33', 'the throttle axis stays where you leave it'],
      ['Both sticks: X1, Y1 / X3, Y3 (R10–R17)', 'each → 470 Ω → GND / each → 1 kΩ → ESP32 3V3', 'one resistor per pin, never 5 V; which end is GND doesn\'t matter (calibration finds it)'],
      ['Stick pull-downs (R6–R9)', 'each middle pin → 100 kΩ → GND', 'a broken stick wire then reads 0 V = stick fault'],
      ['Arm switch', 'GPIO 25 ↔ GND', 'on = closed'],
      ['MODE switch (3-pos)', 'GPIO 26 / GPIO 13, middle pin GND', 'up Position hold, middle Stabilise, down Altitude hold (plane: Cruise / Manual / Level). Unplugged = Stabilise'],
      ['AUX switch (3-pos)', 'GPIO 16 / GPIO 17, middle pin GND', 'up Return home, middle off, down Land now'],
      ['Buzzer', 'GPIO 27 → 1 kΩ → NPN base', '+ → 3.3 V, − → NPN collector, emitter → GND (S8050 / 2N2222)'],
      ['Battery divider middle', 'GPIO 35', 'switched + → 220 kΩ → GPIO 35 → 100 kΩ → GND, plus 100 nF to GND'],
      ['Power', 'VIN + GND', '4×AA (4.8–6.0 V) → power switch → VIN & nRF24 adapter (switch OFF on USB)'],
      ['BOOT button / LED', 'GPIO 0 / GPIO 2', 'stick calibration / armed'],
      ['Status light red / green (optional)', 'GPIO 21 / GPIO 22', 'RGB common cathode, 330 Ω each'],
      ['OLED screen SDA / SCL (optional)', 'GPIO 14 / GPIO 15', 'VCC 3.3 V; OLED_SH1106 for the 1.3"'],
    ] },
  ];

  WIRING.push(
  );

  // ------------------------------------------------------------ Settings ----
  // [where, setting, default, what to do]
  const SETTINGS = [
    ['FC (flash)', 'IMU mounting', 'measured', 'Setup command o (step 5-2); config.h GYRO_* only default.'],
    ['FC (flash)', 'Compass mounting', 'measured', 'Found during the compass calibration (step 5-5).'],
    ['FC setup menu', 'decl_deg', '0', 'Your field\'s magnetic declination (NOAA calculator, east = +): set decl_deg 2.5'],
    ['FC config.h', 'BATTERY_CELLS / BATTERY_DIVIDER', '3 / 4.3', '33k/10k is for 3S ONLY (4S would overload GPIO 35): for 4S use 47k/10k, 4 and 5.7. Compare s with a multimeter.'],
    ['FC config.h', 'CELL_LOW_V / CELL_CRITICAL_V', '3.5 / 3.3', 'Adjust after watching the voltage under load.'],
    ['FC config.h', 'GPS_BAUD', '9600 (auto)', '9600, 38400 and 115200 are tried automatically.'],
    ['FC config.h', 'HOVER_THROTTLE_US', '1450', 'Learned in flight; set near your real hover later.'],
    ['FC setup menu', 'PID gains (set pid_p_roll …)', 'YMFC 1.3 / 0.04 / 18', 'Tune over USB without re-uploading: params, set NAME VALUE, defaults. "Find the edge, then back off".'],
    ['FC config.h', 'LAND_* / HOLD_* / RTH_*', 'starting values', 'Only simulated so far: watch the first tests.'],
    ['FC config.h', 'ALT_* / POS_*', 'starting values', 'Altitude/position hold: simulated only; adjust after steps 7-5 and 7-6.'],
    ['rc_link.h', 'RC_PA_BENCH / RC_PA_FLIGHT', 'LOW / HIGH', 'Automatic: LOW until the first arming, then HIGH until power-off. MAX (3) for the longest range.'],
    ['rc_hop.h', 'RC_HOP_TABLE', '16 channels, 2403-2478 MHz', 'The link hops every packet. Band scan at your field (transmitter serial monitor, type s): swap hop channels only if 4+ are busy.'],
    ['TX main.cpp', 'STICK_EXPO', '0.3 / 0.3 / 0 / 0.2', 'Softer sticks near the center (roll, pitch, throttle, yaw). 0 = straight.'],
    ['TX main.cpp', 'BATTERY_CELLS / BATTERY_DIVIDER', '4 / 3.2', '4 × AA with 220k/100k (low 4.6 V / critical 4.4 V: NiMH sits near 1.2 V per cell, so warning lower; brownout below ~4.2 V).'],
    ['FC (flash)', 'Receiver channel order', 'Hangar-X order', 'Only for another brand of PPM receiver: setup command p.'],
    ['TX / RX / FC', 'BUZZER_IS_PASSIVE', 'false', 'true if a buzzer only clicks (a passive one then also plays the pitch of each sound).'],
  ];

  // ------------------------------------------------------ Troubleshooting ---
  const TROUBLE = [
    ['Transmitter prints "No nRF24 radio found"', 'Wiring or power of the radio', 'Check CE/CSN/SPI pins; add the 100 µF capacitor or adapter board.'],
    ['Link % low on the bench', 'Power level, power supply, channel', 'Capacitor at the radio; try another channel (0–83); LOW power is normal at 1 m.'],
    ['Receiver alarm flashing', 'Link lost (no valid packets)', 'Transmitter on? Same firmware version on all three devices (protocol 6)?'],
    ['Transmitter screen says "RX FW v…", light flashes red/yellow, trill + long low beep', 'Transmitter and receiver run different firmware versions (they ignore each other)', 'Reflash the transmitter AND the receiver (and the flight controller) from the same copy of the code; the app shows the same warning.'],
    ['Which beep is which?', 'Every event has its own rhythm (rc-link-new/SOUNDS.md)', 'Rising 3 = power on · double blip = link found · one long = armed · two falling = disarmed · 1/2/3 short = MODE · dah-dit-dah = Return home · 4 fast falling = Land now · di-di-dah = GPS home saved · hi-lo siren = lost model.'],
    ['Quad won\'t arm', 'It says why: transmitter beeps 3 times every 2 s', 'Read WHY on the transmitter status line or the app alert (throttle, AUX, upright, battery, IMU, switch cycle).'],
    ['Short chirp every 2 s while flying', 'The MODE you picked needs a sensor that isn\'t working', 'Position hold needs GPS fix + compass + barometer; Altitude hold needs the barometer. It flies the next mode down meanwhile.'],
    ['FC LED blinks fast at power-up (status light red)', 'IMU not found', 'Check SDA/SCL/VCC/GND (address 0x68/0x69 and MPU-6050/6500 are found automatically).'],
    ['Transmitter or receiver status light solid red at power-up', 'No radio found (nRF24)', 'Check CE/CSN/SPI wires and the radio\'s power (adapter board / capacitor).'],
    ['Won\'t arm, setup s says GYRO CALIBRATION MOVED', 'The quad moved during the start-up gyro calibration (about 4 s)', 'Power-cycle and don\'t touch it until the yellow light turns green.'],
    ['Switched arm off in the air but the motors kept running', 'By design: switch off with throttle up = it lands itself (a brushed switch or a rebooted transmitter shouldn\'t drop it)', 'To stop the motors at once: throttle stick DOWN + arm switch OFF.'],
    ['Transmitter long-beeps, status says STICK FAULT', 'A stick pot reads the very end of its range: GND or 3.3 V wire broken', 'The quad is asked to Land now (a plane: Return home). Motors off at once on the quad with a broken throttle stick: arm switch OFF and hold BOOT 0.5 s. Fix the wire (strain relief); clears when disarmed.'],
    ['Transmitter status shows "radio re-set"', 'The nRF24 lost its settings (power spikes) and was set up again', 'Add the 100 µF capacitor / adapter board; check the power wiring.'],
    ['It wobbled, or landed / behaved oddly', 'Look at what it recorded', 'App: Settings → Bench (USB) → Open in flight log (or setup menu b): the last 60 s with attitude, PID, motors, height, battery, link, reason.'],
    ['Why is it landing / why did a mode switch off?', 'The flight controller sends a reason', 'Transmitter status line: "WHY: …"; app: the alert banner (e.g. "No signal from the receiver · check its wire").'],
    ['Battery warnings but no battery sense wired', 'GPIO 35 floating (no divider)', 'Fit the divider, or a single 10 kΩ from GPIO 35 to GND.'],
    ['What does the status light color mean?', 'Green = good, yellow = waiting / warning, red = problem', 'Full table per device: rc-link-new/WIRING.md and quadcopter-new/WIRING.md.'],
    ['A motor spins the wrong way', 'Two motor wires', 'Swap any two of its three wires.'],
    ['The wrong motor spins in the motor test', 'ESC signal order', 'Move the ESC signal wires to match 25/26/27/23.'],
    ['Drifts in a hover with sticks centered', 'Level not calibrated, or mounting not measured', 'Setup command o, then level calibration (BOOT 2–5 s); check i.'],
    ['App shows "No telemetry"', 'FC → Nano wire, protocol version, or the diode turned round', 'Check GPIO 4 → D1 → D0 (stripe toward the ESP32); flash TX, RX and FC with the same version.'],
    ['App can\'t find HangarX-TX', 'Browser or another phone connected', 'Chrome (not Safari/Firefox); disconnect other phones; transmitter on.'],
    ['Nano upload fails', 'D0 in use, or bootloader', 'Unplug the telemetry wire; try board nanoatmega328.'],
    ['GPS never gets a fix', 'Sky view, time', 'Outdoors, clear sky, wait several minutes (first fix can take 5+). The baud rate is found automatically.'],
    ['Compass heading wrong', 'Calibration, mounting, declination', 'Calibrate again away from metal, turning through big angles; check c; set the declination.'],
  ];

  const Q = {
    id: 'q',
    PARTS, STEPS, WIRING, SETTINGS, TROUBLE, V4,
  };

  // =========================================================================
  // Project-C: Cessna 172 (foam board, 2814 motor, 30A ESC BEC, Nano PWM rx)
  // Shares the exact same DIY transmitter (target tx) & radio link as Project-Q.
  // =========================================================================
  const TX_GROUP = PARTS[3];

  const C_PARTS = [
    { group: 'Airframe: Cessna 172 (foam board)', items: [
      ['foamboard', 'Foam board sheets (5 mm poster / XPS foam board)', 4, 0, 'req', 'Cut fuselage cabin, ~1 m cambered high wing, wing struts & tail (or DA-40 low-wing)'],
      ['pushrods', 'Control horns, pushrods (music wire), hinges, hot glue & tape', 1, 0, 'req', 'Ailerons, elevator, rudder hinges + slop-free pushrods'],
      ['gear-tri', 'Tricycle landing gear (2.5 mm wire + 3 wheels)', 1, 0, 'req', 'Steerable nose wheel links to the rudder servo'],
      ['foam', 'Wooden motor firewall & Velcro battery strap', 1, 0, 'req', 'Glue plywood firewall firmly to the nose before flying'],
    ] },
    { group: 'Motor, ESC BEC & servos', items: [
      ['motor2814', 'Brushless motor 2814 (~1400 KV) + prop adapter', 1, 3000, 'req', `${V4} · check shaft & mount holes match firewall`],
      ['esc-bec', 'ESC 30 A with built-in 5 V BEC', 1, 2000, 'req', `${V4}. KEEP the red +5V wire connected: it powers the receiver and all 4 servos`],
      ['prop-plane', 'Propeller 9×6 or 10×4.5 + spinner', 2, 2000, 'req', `${V4} (price per listing; match to your motor KV). Buy spares`],
      ['servos', 'Micro servos 9 g (SG90: 2× aileron, elevator, rudder)', 4, 750, 'req', `${V4}. Plug into the flight controller: aileron Y → GPIO 25, elevator 26, rudder 23 (+/− from the BEC rail)`],
      ['aileron-y', 'Servo Y-harness (or split header)', 1, 0, 'req', 'Joins left and right aileron servos onto one FC output (GPIO 25)'],
      ['lipo2200', 'LiPo 3S 11.1 V, 2200–3300 mAh, 25 C+, XT60', 1, 15500, 'req', `${V4} (3300 mAh price; 2200 mAh is lighter if stocked locally). Slide inside cabin to balance CG`],
      ['xt60', 'XT60 connector pair', 1, 300, 'req', `${V4} · battery to ESC`],
      ['charger', 'LiPo balance charger (IMAX B3 or B6)', 1, 2000, 'req', `${V4}: B3 Br 2,000, B6 V2 Br 11,500 (both were out of stock)`],
      ['lipobag', 'LiPo safety bag', 1, 0, 'opt', 'Charge and store the pack in it'],
    ] },
    { group: 'Receiver (same as Project-Q: one receiver for every aircraft)', items: [
      ['nano', 'Arduino Nano', 1, 1750, 'req', `${V4}. Flash rc-link-new target rx_ppm: the SAME firmware as the quad's receiver`],
      ['rx-nrf', 'nRF24L01 module', 1, 1250, 'req', `${V4} · short whip/PCB antenna clear of carbon & battery wires`],
      ['rx-adp', 'nRF24 adapter board (3.3 V regulator)', 1, 500, 'req', `${V4}. The Nano's own 3.3 V pin is too weak for the radio`],
      ['rx-cap', 'Capacitor 100 µF (electrolytic, ≥ 6.3 V)', 1, 15, 'req', `${V4}. Across the nRF24 adapter VOUT/GND at the radio`],
      ['rx-c2', 'Capacitor 470 µF (electrolytic, ≥ 10 V)', 1, 0, 'req', 'Across the Nano 5 V / GND: the plane\'s servos share the BEC, so dips are likely. Price: check'],
      ['rx-d1', 'Schottky diode BAT43 or 1N5819', 1, 0, 'req', 'In the telemetry wire from the flight controller, stripe toward the ESP32. Price: check'],
      ['perf', 'Perfboard, 3-pin servo headers, jumper wires', 1, 900, 'req', 'Servo header block on the FC board: signals from GPIO 25/26/23 + ESC on 27, common +5 V BEC rail + GND'],
      ['rx-alarm', 'Buzzer (5 V active, optional) + NPN transistor (S8050 / 2N2222) + 1 kΩ to drive it (or a 3-pin "active buzzer module", which has them built in)', 1, 150, 'opt', `${V4} (buzzer only). Lost-model alarm on A2`],
      ['rx-led', 'RGB LED (common cathode) + 2 × 330 Ω', 1, 60, 'opt', `${V4}. Status light on A3 (green) and A4 (red)`],
    ] },
    { group: 'Plane flight controller (self-levelling, return home, failsafe glide)', items: [
      ['pfc-esp', 'ESP32 DevKit (30-pin, ESP32-WROOM-32)', 1, 0, 'req', 'Same board as the quad FC: flash plane-new, target fc. Price: check (not on the V4 list)'],
      ['pfc-imu', 'MPU-6500 / MPU-6050 (GY-521)', 1, 0, 'req', 'Required for Level / Cruise: mount flat near the CG on soft foam tape'],
      ['pfc-res', 'Resistors 1 kΩ + 2 kΩ (PPM), 33 kΩ + 10 kΩ + 100 nF (battery)', 1, 0, 'req', 'PPM 5 V → 3.3 V into GPIO 34; 3S battery reading on GPIO 35'],
      ['pfc-baro', 'BMP280 barometer (GY-BMP280)', 1, 0, 'opt', 'Cruise height hold + Return home'],
      ['pfc-gps', 'GPS NEO-6M (or M8N)', 1, 0, 'opt', 'Return home + circling over home; without it a link loss glides down at once'],
      ['pfc-buzz', 'Buzzer (active) + NPN (S8050 / 2N2222) + 1 kΩ, RGB LED + 2 × 330 Ω', 1, 0, 'opt', 'Warnings, lost-model beeper and status light'],
    ] },
    TX_GROUP,
    { group: 'Tools', items: [...PARTS[4].items.slice(0, 4), ['pc-rx', 'Windows PC with VS Code + PlatformIO', 1, 0, 'tool', 'For uploading the Nano (env rx_ppm; this Mac can\'t compile AVR)']] },
  ];

  const C_STEPS = [
    { phase: '0 · Before you start', steps: [
      ['c0-1', 'Software', ['VS Code + PlatformIO on the Mac and Windows PC.', 'Open hangar-x.code-workspace: rc-link-new = the transmitter (tx) and the receiver (rx_ppm), the same for every aircraft; plane-new = the plane flight controller (fc).'], 'All three build cleanly.'],
      ['c0-2', 'Propeller safety', ['Keep the propeller OFF the motor until Phase 7 (First flight).', 'A 2814 motor on 3S starts fast and can cut fingers or pull the plane off the bench.'], ''],
    ] },
    STEPS[1],
    { phase: '2 · Receiver (the same as Project-Q)', steps: [
      ['c2-1', 'Already built for the quad?', ['Then you\'re done: the same receiver (rx_ppm) flies the planes. No re-flashing.'], ''],
      ['c2-2', 'Otherwise: build it once', ['nRF24: CE → D7, CSN → D8, SCK → D13, MOSI → D11, MISO → D12, through the 3.3 V adapter + 100 µF.', '470 µF across the Nano 5 V / GND; telemetry from the FC into D0 through a Schottky diode (stripe toward the FC).', 'Buzzer + → 5 V, buzzer − switched by A2 through an NPN (1 kΩ to the base, emitter → GND); status light green → 330 Ω → A3, red → 330 Ω → A4.', 'Upload rc-link-new, target rx_ppm, from Windows (unplug the telemetry wire on D0 for the upload).', 'Bind it once (Project-Q step 2 · Bind): a receiver per aircraft gets its own model number on the transmitter (page 6); one receiver moved between aircraft keeps its binding.'], 'Transmitter shows link 9x %. TX off → the receiver beeps and flashes red.'],
    ] },
    { phase: '3 · Airframe (Cessna 172 or DA-40 foam board)', steps: [
      ['c3-1', 'Print & cut 1:1 foam-board sheets', ['Open Sketch → Cut plans… (or the C172 / DA-40 template links at the top) and download Tiled PDF at 100 % for A4/Letter.', 'Verify the 100 mm calibration bar with a ruler, tape sheets together, and trace onto 5 mm foam board.'], 'Every part matches true scale before cutting.'],
      ['c3-2', 'Cut & glue fuselage + hardwood firewall', ['Glue the foam-board fuselage sides, cabin windshield frame, bottom & nose bay (or DA-40 pod + slender tailboom).', 'Epoxy/hot-glue the 3 mm plywood motor firewall squarely into the nose (~1–2° right/down thrust angle helps counter torque).'], ''],
      ['c3-3', 'Build the cambered wing & hinges', ['Fold/crease the 108 cm Cessna cambered airfoil wing (1.8° dihedral + NACA 2412 ribs) or 114 cm tapered DA-40 wing + winglets, gluing the spar in the 25% slot.', 'Bevel and tape-hinge ailerons/flaps, glue control horns on the underside, and mount struts.'], ''],
      ['c3-4', 'Tail surfaces & tricycle landing gear', ['Mount vertical fin + rudder and horizontal stabilizer + elevator square to the wing.', 'Install main 2.5 mm wire gear slightly behind CG and steerable nose gear coupled to the rudder servo.'], 'Wing & tail sit straight with zero twist.'],
    ] },
    { phase: '4 · Install motor, ESC BEC & servos', steps: [
      ['c4-1', 'Motor & 30A ESC (PROPS OFF)', ['Bolt motor 2814 onto the firewall; run its 3 wires inside to the ESC.', 'Unlike the quad, KEEP the ESC red +5V BEC wire intact! ESC signal → flight controller GPIO 27; the BEC +5 V and GND feed the FC, the receiver and the servos.'], ''],
      ['c4-2', 'Install the 4 servos & pushrods', ['Aileron servos (L & R) in the wing → Y-harness → FC GPIO 25 (reverse arm direction by flipping servo orientation vs center).', 'Elevator servo → GPIO 26; rudder + nose gear servo → GPIO 23. Center sticks, then tighten pushrod clevises at 90° servo arm.'], 'All 3 surfaces sit flush at trim when sticks are centered.'],
      ['c4-3', 'Mount FC + receiver & balance CG (~29% MAC)', ['Flight controller with its IMU flat near the CG on foam tape; receiver (Nano + nRF24) away from thick battery leads, antenna clear.', 'With the 3S battery strapped inside, lift the plane by your fingertips under the wing at ~28–30% chord back from the leading edge. Slide the battery forward/back until the nose sits level or 2° nose-down.'], 'Plane balances at 25–30% chord without adding dead weight! Never fly tail-heavy.'],
    ] },
    { phase: '4b · Flight controller setup (PROPS OFF)', steps: [
      ['c4b-1', 'Flash and wire the flight controller', ['Mac: pio run -d plane-new -e fc -t upload (ESP32).', 'Wiring table: servos and ESC on GPIO 25/26/27/23, receiver PPM into GPIO 34 through 1 kΩ (+ 2 kΩ to GND), telemetry GPIO 4 → Nano RX0.'], 'Serial monitor (115200) says "Hangar-X plane FC ready".'],
      ['c4b-2', 'Mounting, level and surface directions (PROPS OFF)', ['Type o: three poses (level, nose up, LEFT wing up) save how the IMU is mounted.', 'Hold BOOT 2-5 s with the plane level: level calibration.', 'Type t: each surface moves once; answer y if it went the asked way, n to reverse it.'], 'MODE Manual: sticks move the surfaces the right way. MODE Level: tilt the plane RIGHT, the right aileron goes DOWN (it fights back).'],
      ['c4b-3', 'Fly it in the Sim first', ['Sim page → Cessna 172 or DA-40, Power-up: Plane flight controller ticked.', 'Take off in Level, try Cruise, AUX Return home and Circle, then Radio link lost: it should fly home, circle, then glide down.'], 'You know what each switch does before the field.'],
    ] },
    { phase: '5 · Bench checks & failsafe (PROPS OFF)', steps: [
      ['c5-1', 'Check all 4 control directions (MODE Manual)', ['Roll stick RIGHT → RIGHT aileron UP, LEFT aileron DOWN.', 'Pitch stick BACK (pull towards you) → elevator UP; forward → elevator DOWN.', 'Yaw stick RIGHT → rudder swings RIGHT (and nose wheel turns RIGHT). Wrong way? FC setup t reverses it (no re-flashing).', 'Then MODE Level: tilt the plane right, the right aileron goes DOWN (it fights back).'], 'Every surface moves the exact way a real pilot expects.'],
      ['c5-2', 'Throttle arming & ESC range check', ['With TX throttle down & ARM OFF, plug in 3S LiPo: motor must stay completely silent (disarmed).', 'Wait until arm switch is ON and throttle slowly raised before motor spins. Swap any two motor wires if it spins backwards (looking from cockpit, puller prop sucks air backwards).'], 'Throttle locked low while disarmed; motor blows air smoothly aft.'],
      ['c5-3', 'Failsafe test (PROPS OFF)', ['On the ground, armed, throttle at ~30%: switch the transmitter OFF.', 'Not flown yet, so the flight controller just disarms (motor off). In the air it would fly home and circle (GPS) or glide down in circles with the motor off: try that in the Sim.'], 'Motor stops on TX loss; receiver alarm beeps; the TX screen says LINK LOST.'],
    ] },
    { phase: '6 · Simulator hardware check & field range walk', steps: [
      ['c6-0', 'Fly the Sim with your real TX/RX over USB (PROPS OFF)', ['Open Sim → choose Cessna 172 or DA-40 → under Real radio (USB test), plug in your flashed Nano RX (Connect RX · 38400) with TX running on batteries.', 'Verify every stick, switch, runway takeoff roll, climb and TX failsafe works over the real RF air link before putting a prop on.'], 'Physical TX & RX fly the simulated plane smoothly over real RF.'],
      ['c6-1', 'Ground range test', ['Set plane tail-safe on the ground (or props off), switch TX ON and walk 50–100+ m away.', 'Check TX screen / serial status (`link 9x %`) and Bluetooth telemetry in Live → Quad/TX (`HangarX-TX` shows TX battery & RX link %).'], 'Link stays rock-solid across your field.'],
      ['c6-2', 'Pre-flight control walk-around', ['Install propeller tightly with adapter/spinner nut, check balanced.', 'Confirm CG mark (~29% MAC), hatch latch, antenna clear, 3S battery >= 11.8 V and TX 4×AA >= 5.2 V.'], ''],
    ] },
    { phase: '7 · First flights (calm morning, wide grass field)', steps: [
      ['c7-1', 'Taxi & launch into wind (MODE Level)', ['Stand facing into any breeze. MODE Level, AUX off. Arm at low throttle; check aileron/elevator/rudder directions one last time.', 'Smoothly advance throttle to 75–100%: steer gently with rudder on the runway until it lifts off, or give a firm level hand launch straight into wind (never throw steeply nose-up).'], 'Clean climb without steep bank or stall.'],
      ['c7-2', 'Climb, let go, try the modes', ['Climb to 25–30 m. Let go of the sticks: in Level the wings level themselves. Wobbles? Land and lower roll_p / pitch_p (set NAME VALUE).', 'Try Cruise (holds height + heading), then AUX Return home and Circle high up; AUX off takes it back. Manual only once you\'re comfortable.'], ''],
      ['c7-3', 'Landing approach', ['Reduce throttle to ~25–35% on final, glide over grass, cut throttle just above the ground and flare gently with elevator until main wheels touch first. Flip ARM OFF after touchdown.'], 'Smooth touchdown on main gear, zero damage.'],
    ] },
  ];

  const C_WIRING = [
    { device: 'Plane flight controller (ESP32, plane-new target fc)', rows: [
      ['Receiver PPM (Nano D2) → 1 kΩ', 'GPIO 34', '+ 2 kΩ from GPIO 34 to GND (5 V → 3.3 V)'],
      ['Telemetry out', 'GPIO 4 → D1 → Nano D0 (RX0)', 'Mode / height / battery back to the transmitter screen and the app (Schottky D1 on the receiver)'],
      ['Aileron servos (Y-lead)', 'GPIO 25', 'Servo + / − from the ESC BEC rail'],
      ['Elevator servo', 'GPIO 26', ''],
      ['ESC signal (throttle)', 'GPIO 27', '50 Hz pulses; motor off while disarmed'],
      ['Rudder + nose wheel servo', 'GPIO 23', ''],
      ['ESC +5 V BEC', 'ESP32 VIN + Nano 5V + servo rail', 'BEC must give 3 A or more (4 servos + ESP32 + radio)'],
      ['MPU-6500 / BMP280 SDA / SCL', 'GPIO 21 / GPIO 22', 'MPU flat; measure its mounting with setup o'],
      ['GPS TX / RX (optional)', 'GPIO 16 / GPIO 17', 'On top, away from the motor wires'],
      ['Battery divider middle (optional)', 'GPIO 35', '33 kΩ from + , 10 kΩ to GND, plus 100 nF to GND (3S)'],
      ['Buzzer (via NPN + 1 kΩ) / status light R / G (optional)', 'GPIO 13 / 32 / 33', 'buzzer + → 5 V, − → NPN collector'],
    ] },
    WIRING[1],
    WIRING[2],
    { device: 'Alternative without a flight controller: receiver (target rx) straight to the servos', alt: true, rows: [
      ['ESC 30A signal (throttle)', 'Nano D4', 'CH3 throttle (starts at 1000 us / off at boot & disarm)'],
      ['ESC red +5 V BEC wire', 'Nano 5V + servo + rail', 'KEEP CONNECTED: powers Nano and all 4 servos (unlike the quad!)'],
      ['ESC 3-phase wires (A/B/C)', 'Motor 2814', 'Swap any 2 wires if prop spins the wrong way'],
      ['Aileron servos (L & R via Y-lead)', 'Nano D2', 'CH1 roll · power +5 V / GND from ESC BEC rail'],
      ['Elevator servo', 'Nano D3', 'CH2 pitch'],
      ['Rudder + nose steering servo', 'Nano D5', 'CH4 yaw'],
      ['Arm / Mode / Aux1 spares', 'Nano D6 / D9 / A0', 'CH5–CH7 PWM outputs available for flaps, lights or retracts'],
      ['Link status pin', 'Nano A1', 'CH8: 1000 us OK / 2000 us failsafe'],
    ] },
  ];

  const C_SETTINGS = [
    ['Receiver', 'build target', 'rx_ppm (same as the quad)', 'One receiver for every aircraft: link loss is flagged to the flight controller, which flies home or glides.'],
    ['rc_link.h', 'RC_PA_BENCH / RC_PA_FLIGHT', 'LOW / HIGH', 'Automatic: LOW until the first arming, then HIGH until power-off (MAX 3 for longest range).'],
    ['rc_hop.h', 'RC_HOP_TABLE', '16 channels, 2403–2478 MHz', 'Run TX band scan (serial s, disarmed): swap channels only if 4+ hop channels are busy.'],
    ['TX main.cpp', 'STICK_EXPO', '0.3 / 0.3 / 0 / 0.2', 'Softer stick response near center; reduce to 0.1–0.2 if controls feel too numb.'],
    ['TX main.cpp', 'BATTERY_CELLS / BATTERY_DIVIDER', '4 / 3.2', '4 × AA with 220k/100k (low 4.6 V / critical 4.4 V). Compare with a multimeter once.'],
    ['Airframe', 'CG balance point', '28–30% wing chord', 'Measure back from leading edge. Slightly nose-heavy (~28%) flies peacefully; tail-heavy crashes.'],
    ['TX / RX', 'BUZZER_IS_PASSIVE', 'false', 'Set true if buzzer only clicks instead of beeping.'],
    ['Plane FC (set NAME VALUE)', 'roll_p / pitch_p', '12 / 14', 'Self-levelling strength. Wobbles in Level: lower; lazy: raise. Tuned in the simulator: check on the first flights.'],
    ['Plane FC', 'pitch_trim', '3°', 'Nose-up angle with the sticks centered in Level. Plane slowly climbs: lower it; sinks: raise it.'],
    ['Plane FC', 'rev_ail / rev_ele / rev_rud', '0', 'Set by the surface check (setup t). In Level, tilt right: the RIGHT aileron must go DOWN.'],
    ['Plane FC', 'rth_alt_m / circle_r / cruise_thr', '30 m / 35 m / 1620 us', 'Return-home height, circle size and the throttle for automatic flight.'],
  ];

  const C_TROUBLE = [
    ['Servos twitch or the FC / Nano resets when sticks move fast', 'ESC BEC overloaded or loose 5 V wire', 'BEC of 3 A or more (4 servos + ESP32 + radio); pushrods free, no binding at full travel.'],
    ['In Level the plane rolls the WRONG way (or fights you)', 'Servo reversed or IMU mounting not measured', 'Setup menu t (surface directions) and o (IMU mounting). Tilt right in Level: right aileron must go DOWN.'],
    ['Plane FC won\'t arm', 'IMU mounting not measured, AUX not off, or throttle up', 'Type s in the FC serial monitor: it says why. Mounting: setup o.'],
    ['Transmitter long-beeps, screen says STICK FAULT', 'A stick wire broke', 'It asks the plane to Return home (needs GPS; without it you keep flying with the sticks that still work). Motor off: arm switch OFF. Land, then fix the wire.'],
    ['Aileron, elevator, or rudder moves the wrong way', 'Servo geometry or channel sense', 'Flip the servo horn 180°, swap aileron side slots, or check TX stick calibration (step 1-6).'],
    ['Motor won\'t spin when raising throttle', 'Arm switch OFF, throttle wasn\'t at bottom, or ESC needs endpoint calibration', 'Turn ARM ON with throttle at 0 and AUX off; check the ESC plug on FC GPIO 27. FC serial says why it won\'t arm.'],
    ['Prop blows air forwards instead of backwards', 'Two of the three motor wires swapped', 'Unplug battery, swap any two wires between the 30A ESC and the 2814 motor.'],
    ['Plane pitches violently up then stalls on launch', 'Tail-heavy CG (battery too far back)', 'NEVER fly tail-heavy: slide the 3S battery forward until the plane sits level/slightly nose-down at ~29% chord.'],
    ['Transmitter prints "No nRF24 radio found"', 'Wiring or 3.3 V power of the radio', 'Check CE/CSN/SPI pins; fit nRF adapter + 100 µF capacitor across VCC/GND.'],
    ['Link % low / Receiver alarm flashing', 'Channel interference, radio mismatch or protocol version', 'Both sides flashed with the same version (the transmitter screen says "RX FW" if not)? Antennas fitted?'],
    ['App can\'t find HangarX-TX', 'Browser or another phone connected', 'Chrome on Android/Windows/Mac/Linux (not Safari/Firefox); disconnect other devices.'],
  ];

  const C = {
    id: 'c',
    PARTS: C_PARTS,
    STEPS: C_STEPS,
    WIRING: C_WIRING,
    SETTINGS: C_SETTINGS,
    TROUBLE: C_TROUBLE,
    V4,
  };

  return { q: Q, c: C };
})();
const HX_PROJECT = HX_PROJECTS.q;

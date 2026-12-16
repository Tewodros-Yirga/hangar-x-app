// project-data.js — the content of the Hangar-X build manual (Design → Project).
// One place for the quad, the flight controller, the receiver and the transmitter:
// parts, build steps, wiring, settings, first flights, troubleshooting.
//
// Must match the firmware: quadcopter-new/src/fc/config.h, rc-link-new/include/rc_link.h,
// rc-link-new/src/tx/main.cpp, rc-link-new/src/rx/main.cpp (and their WIRING.md).
// Prices: only ones seen at Vector 4 Engineering (V4); never guessed. 0 = unknown.
const HX_PROJECT = (() => {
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
      ['fc-buzz', 'Buzzer (active)', 1, 0, 'opt', 'Optional: lost-model alarm, warnings'],
      ['fc-led', 'RGB LED (common cathode) + 2 × 330 Ω', 1, 0, 'opt', 'Optional status light: green / yellow / red'],
      ['fc-oled', 'OLED 0.96" SSD1306 I²C (or 1.3" SH1106)', 1, 0, 'opt', 'Optional screen on the quad: ready or why not, battery, sensors, last landing reason'],
    ] },
    { group: 'Receiver (on the quad)', items: [
      ['nano', 'Arduino Nano', 1, 0, 'req', 'Uploaded from the Windows PC'],
      ['rx-nrf', 'nRF24L01 module', 1, 0, 'req', ''],
      ['rx-adp', 'nRF24 adapter board (3.3 V regulator)', 1, 0, 'req', 'The Nano\'s own 3.3 V pin is too weak for the radio'],
      ['rx-cap', 'Capacitor 100 µF', 1, 0, 'req', 'Across the nRF24 power pins'],
      ['rx-alarm', 'Buzzer', 1, 0, 'opt', 'Optional lost-model alarm'],
      ['rx-led', 'RGB LED (common cathode) + 2 × 330 Ω', 1, 0, 'opt', 'Optional status light: green / yellow / red'],
      ['shifter', 'Logic level shifter (1 channel)', 1, 0, 'opt', 'Only if telemetry from the flight controller doesn\'t arrive (3.3 V → 5 V)'],
    ] },
    { group: 'Transmitter (in your hands)', items: [
      ['tx-esp', 'ESP32 DevKit (30-pin)', 1, 0, 'req', ''],
      ['tx-nrf', 'nRF24L01 PA+LNA (with antenna)', 1, 0, 'req', 'The long-range version'],
      ['tx-adp', 'nRF24 adapter board (3.3 V regulator)', 1, 0, 'req', 'Used on both TX and RX: feeds the PA+LNA radio a dedicated 3.3 V from 4×AA'],
      ['tx-cap', 'Capacitor 100 µF', 1, 0, 'req', 'Across the nRF24 power pins'],
      ['sticks', 'Two 2-axis stick assemblies (or joystick modules)', 2, 0, 'own', 'From the old toy transmitter if they work; joystick modules otherwise'],
      ['switches', 'Toggle switch, 2-position (arm)', 1, 0, 'req', 'ON-OFF, small panel toggle'],
      ['switches3', 'Toggle switches, 3-position ON-OFF-ON (mode, aux)', 2, 0, 'req', 'SPDT with a centre-off position, 3 pins'],
      ['pwr-sw', 'Power switch (slide or toggle)', 1, 0, 'req', 'Between 4×AA + and ESP32 VIN / nRF24 adapter'],
      ['tx-buzz', 'Buzzer', 1, 0, 'own', 'From the old toy transmitter'],
      ['tx-led', 'RGB LED (common cathode) + 2 × 330 Ω', 1, 0, 'opt', 'Optional status light: green / yellow / red'],
      ['tx-oled', 'OLED 0.96" SSD1306 I²C (or 1.3" SH1106)', 1, 0, 'opt', 'Optional screen in your hands: link, both batteries, mode, why'],
      ['tx-aa', '4 × AA battery holder + 4 × AA batteries', 1, 0, 'req', 'Alkaline or NiMH rechargeable (4.8–6.0 V); old toy transmitter may already have the holder'],
      ['r-tx', 'Resistors 220 kΩ + 100 kΩ + capacitor 100 nF', 1, 0, 'req', 'Transmitter 4×AA monitor on GPIO 35 (220k/100k divides 6.4 V to 2.0 V; 100 nF steadies ADC)'],
      ['case', 'Case', 1, 0, 'own', 'The old toy transmitter case'],
    ] },
    { group: 'Alternative radio: LoRa (optional experiment, instead of BOTH nRF24s)', alt: true, items: [
      ['lora-mod', 'LoRa module AI-Thinker Ra-01 (SX1278, 433 MHz, spring antenna), one per side', 2, 1950, 'alt', `${V4}. Or Ra-02 (Br 2,250, needs a 433 MHz IPEX antenna). NOT the E32 (UART, too slow). Both boards find it by themselves`],
      ['lora-res', 'Resistors 1 kΩ (receiver: 5 V → 3.3 V dividers on 4 lines)', 12, 0, 'alt', 'Per line: 1 kΩ in series + 2 × 1 kΩ to GND (2 kΩ isn\'t stocked). The transmitter needs none'],
      ['lora-ant', 'Antenna for 433 MHz (comes with the Ra-01)', 2, 0, 'alt', 'Always on before power: transmitting without one can damage the chip'],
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
      ['s1-3', 'Sticks', ['Middle (wiper) pins: roll → GPIO 36, pitch → GPIO 39, throttle → GPIO 33, yaw → GPIO 32.', 'Outer pins → ESP32 3V3 and GND (never 5 V).'], ''],
      ['s1-4', 'Switches, buzzer, screen, LED, battery sense', ['Arm switch: GPIO 25 ↔ GND.', 'MODE switch (3-pos): middle pin → GND, ends → GPIO 26 (up) and GPIO 13 (down).', 'AUX switch (3-pos): middle pin → GND, ends → GPIO 16 (up) and GPIO 17 (down).', 'Buzzer + → GPIO 27, − → GND.', 'Status light (RGB, common cathode): red → 330 Ω → GPIO 21, green → 330 Ω → GPIO 22, common → GND.', 'OLED screen (optional, 0.96" SSD1306 or 1.3" SH1106): SDA → GPIO 14, SCL → GPIO 15, VCC → 3.3 V, GND → GND (set OLED_SH1106 in src/tx/oled.h for 1.3").', 'Switched 4×AA + → 220 kΩ → GPIO 35 → 100 kΩ → GND, plus 100 nF from GPIO 35 to GND (or 10 kΩ to GND if no divider).'], ''],
      ['s1-5', 'Upload the transmitter', ['rc-link-new, build target tx, over USB. Serial monitor 115200.'], '"Hangar-X transmitter ready", and a status line every second.'],
      ['s1-6', 'Calibrate the sticks', ['Hold BOOT 2 s (disarmed). 1: sticks resting, throttle at the bottom, press BOOT.', '2: move every stick to all its corners, press BOOT.', '3: throttle/yaw stick top-right, the other stick bottom-right (towards you), press BOOT. Stick directions are found by themselves.'], 'Status line: sticks 1000–2000, centre 1500, no "[NOT CALIBRATED]". If rejected, the message names the stick and why.'],
      ['s1-7', 'Arm-switch check', ['Arm switch on with throttle UP: it must beep and show ARM BLOCKED.', 'Same with AUX not in the middle: ARM BLOCKED.', 'Switch off, throttle down, AUX middle, switch on: ARMED, LED on.'], ''],
    ] },
    { phase: '2 · Receiver', steps: [
      ['s2-1', 'Radio', ['nRF24: CE → D7, CSN → D8, SCK → D13, MOSI → D11, MISO → D12.', 'Power through the adapter board from the Nano 5 V; 100 µF across the radio\'s VCC/GND.'], ''],
      ['s2-2', 'Alarm (optional)', ['Buzzer + → A2, − → GND.', 'Status light (RGB, common cathode): green leg → 330 Ω → A3, red leg → 330 Ω → A4, common leg → GND.'], ''],
      ['s2-3', 'Upload from Windows', ['rc-link-new, build target rx_ppm (the quad version).', 'If the telemetry wire is already on D0, unplug it for the upload.', 'Upload fails on an older Nano clone? Change board to nanoatmega328.'], ''],
      ['s2-4', 'First link test (props off, quad not needed)', ['Power the receiver from USB, the transmitter on its battery.'], 'Transmitter status: link 9x %, rx quality 9x %. Switch the transmitter off: the receiver alarm beeps and flashes.'],
    ] },
    { phase: '2b · Alternative: LoRa radio (instead of the nRF24s)', alt: true, steps: [
      ['sL-1', 'Check before buying', ['433.92 MHz at 10 mW: check it is allowed where you fly (Ethiopia: the Ethiopian Communication Authority). Both values are in rc_lora.h.', 'Buy two Ra-01 (or Ra-02 with antennas): one for each side. An nRF24 and a LoRa module can\'t talk to each other.'], ''],
      ['sL-2', 'Antenna and wires first', ['Solder the spring antenna to the ANT pad (Ra-01). Never power the module without it.', 'The pads are not breadboard pitch: solder thin wires to 3.3V, GND, NSS, RESET, SCK, MOSI, MISO. DIO0-DIO5 stay free.'], ''],
      ['sL-3', 'Transmitter wiring', ['Unplug the nRF24. NSS → GPIO 5, RESET → GPIO 4, SCK → GPIO 18, MOSI → GPIO 23, MISO → GPIO 19.', '3.3V → nRF adapter VOUT (or ESP32 3V3), GND → GND, 100 µF across 3.3V/GND at the module.'], ''],
      ['sL-4', 'Receiver wiring (with dividers)', ['Unplug the nRF24. Nano D8 → 1 kΩ → NSS, D7 → 1 kΩ → RESET, D13 → 1 kΩ → SCK, D11 → 1 kΩ → MOSI; from each of those 4 module pins 2 × 1 kΩ to GND.', 'MISO → D12 directly. 3.3V → nRF adapter VOUT (NOT the Nano 3V3 pin), 100 µF across it.'], 'Multimeter: about 3.3 V on NSS and RESET with the Nano powered.'],
      ['sL-5', 'Power-up check', ['Same firmware, nothing to change: both boards find the radio at start-up.'], 'Transmitter serial monitor: "Radio: LoRa SX127x, 433.92 MHz, 50 packets/s".'],
      ['sL-6', 'First LoRa link test (props off)', ['As step 2-4. The link runs at 50 packets/s; the status line ends with "LoRa -xx dBm" (signal strength of the replies).'], 'link 9x %, rx quality 9x %. Transmitter off: receiver alarm.'],
      ['sL-7', 'Range walk', ['Walk away with the transmitter (receiver on the ground, props off) and watch link % and dBm.', 'Compare with the nRF24 at the same place, if you have both.'], 'You know your usable range.'],
    ] },
    { phase: '3 · Frame and power', steps: [
      ['s3-1', 'Assemble the F450', ['Arms onto the bottom plate (the PDB). Use the coloured arms for the FRONT.'], ''],
      ['s3-2', 'Motors and numbering', ['1 front-right CCW, 2 rear-right CW, 3 rear-left CCW, 4 front-left CW (seen from above, nose forward).', 'Label each arm with its number.'], ''],
      ['s3-3', 'Power wiring', ['ESC power leads → PDB pads (red +, black −).', 'Battery (XT60) → power module → PDB main pads.', 'ESC 3 motor wires → motor (direction is fixed later in step 5-7).'], ''],
      ['s3-4', 'ESC 5 V wires', ['Do NOT connect the ESCs\' red 5 V wires to the flight controller: the power module feeds 5 V. Only signal + ground.'], ''],
      ['s3-5', 'Short check', ['Before the first battery plug-in: multimeter in continuity mode between battery + and −.'], 'No beep (no short).'],
    ] },
    { phase: '4 · Flight controller and sensors', steps: [
      ['s4-1', 'Mount the boards', ['ESP32 on perfboard. MPU-6050 near the centre, FLAT, on soft foam tape.', 'Note which way the MPU\'s X arrow points: the axis settings are checked in step 5-2.'], ''],
      ['s4-2', 'ESC signals', ['ESC 1 → GPIO 25, ESC 2 → GPIO 26, ESC 3 → GPIO 27, ESC 4 → GPIO 23, each ESC signal ground → GND.', 'Optional but good: a 10 kΩ resistor from each ESC signal to GND keeps them quiet while the ESP32 starts.', 'Cut or tape over the red (+5 V) wire of every ESC plug: the power module already feeds 5 V.'], ''],
      ['s4-3', 'I²C bus', ['SDA → GPIO 21, SCL → GPIO 22 for the MPU-6050 and the barometer (both on the board). The compass does NOT go here (step 4-5).', 'Their VCC → ESP32 3.3 V, GND → GND. MPU AD0 → GND (address 0x68).'], ''],
      ['s4-4', 'Receiver connection', ['Nano D2 (PPM) → 1 kΩ → GPIO 34, and 2 kΩ from GPIO 34 to GND.', 'ESP32 GPIO 4 (telemetry) → Nano D0 (RX0).', 'Nano 5 V + GND from the power module 5 V.'], ''],
      ['s4-5', 'GPS, compass and OLED screen on the second I²C bus (optional)', ['GPS TX → GPIO 16, GPS RX → GPIO 17, VCC → 5 V (most modules; check yours), GND.', 'Compass SDA → GPIO 18, SCL → GPIO 19 (its own I²C bus, so a mast-cable fault can\'t stop the IMU). Mast at the back, away from battery leads and ESCs.', 'OLED screen (optional, 0.96" SSD1306 or 1.3" SH1106): SDA → GPIO 18, SCL → GPIO 19, VCC → 3.3 V, GND → GND (updates only while disarmed).'], ''],
      ['s4-6', 'Barometer, battery sense, buzzer, status light (optional)', ['Barometer on the I²C bus (GPIO 21 / GPIO 22), under a bit of open-cell foam.', 'PDB + → 33 kΩ → GPIO 35 → 10 kΩ → GND, plus 100 nF from GPIO 35 to GND (no divider fitted? 10 kΩ from GPIO 35 to GND).', 'Buzzer + → GPIO 13, − → GND.', 'Status light (RGB, common cathode): red → 330 Ω → GPIO 32, green → 330 Ω → GPIO 33, common → GND.'], ''],
      ['s4-7', 'Flight controller power', ['Power module 5 V → ESP32 VIN, GND → GND. Never the 3S pack directly.'], 'With the battery in: 5 V at VIN, 3.3 V at the sensors.'],
      ['s4-8', 'Upload the flight controller', ['quadcopter-new, build target fc, over USB (flight battery unplugged).'], 'Serial monitor (115200): sensor messages, then "Hangar-X FC ready".'],
    ] },
    { phase: '5 · Bench setup (PROPS OFF)', steps: [
      ['s5-1', 'Status', ['Serial monitor: type s + Enter.'], 'IMU ok; the optional parts you fitted are found.'],
      ['s5-2', 'IMU mounting', ['Type o: 1 flat, 2 nose lifted 30–45°, 3 left side lifted 30–45°, Enter each time (hold still).', 'Then type i and check: right side down → roll +; nose up → pitch +; nose turning right → yaw rate +.'], 'Saved; i shows the right signs. Any mounting works, even upside down.'],
      ['s5-3', 'Receiver channels', ['Type r. Move each stick and switch.'], 'roll pitch throttle yaw arm mode aux1 status: 1000–2000, centre 1500. MODE: down 1000 / middle 1500 / up 2000. AUX: middle 1000 / up 1500 / down 2000.'],
      ['s5-4', 'Level calibration', ['On a flat surface: hold BOOT 2–5 s, release (1 beep at 2 s).'], 'One long beep = saved.'],
      ['s5-5', 'Compass calibration (if fitted)', ['After 5-2. Hold BOOT 5 s+, release (2 beeps at 5 s). Turn the quad slowly in every direction (nose down, each side, upside down), press BOOT.', 'It also finds how the compass is turned. Type c: nose north ≈ 0, east ≈ 90. Set your field\'s declination via set decl_deg (or DECLINATION_DEG).'], 'One long beep = saved; "compass mounting found"; headings right.'],
      ['s5-6', 'ESC calibration', ['Battery unplugged. Type e, then y. Plug the battery in, wait for the ESC beeps, press Enter.'], 'ESCs confirm with beeps.'],
      ['s5-7', 'Motor order and direction', ['Type m, then 1–4: each spins slowly for 2 s.', 'Wrong motor: swap ESC signal wires. Wrong direction: swap two of its motor wires.'], 'Each number spins the right motor, the right way (see the motor map).'],
      ['s5-7b', 'Motor vibration check', ['PROPS OFF, battery in. Type vibration, then y (or Bench (USB) → Vibration check).', 'Each motor spins gently for 2 s; the frame shake is measured for each.'], 'No motor clearly higher than the others.'],
      ['s5-8', 'Arm and link-loss test (props off)', ['Arm with the switch (throttle low): motors idle.', 'Switch the transmitter off: armed at idle on the bench, it disarms straight away (on the ground it never starts a landing).'], 'Motors stop by themselves; the receiver alarm sounds.'],
    ] },
    { phase: '6 · Telemetry and the app', steps: [
      ['s6-1', 'Connect the app', ['Live → Data source → Quad (Bluetooth) → pick HangarX-TX (Chrome on Android, Windows, Mac, Linux).'], 'Badge "Live · quad"; the horizon follows the quad.'],
      ['s6-2', 'Compare with real values', ['Battery voltage vs. the multimeter. Outside: GPS satellites and position.'], 'Values agree.'],
    ] },
    { phase: '7 · First flights (props ON, outdoors, calm, over grass)', steps: [
      ['s7-1', 'Before every flight', ['EMERGENCY STOP: throttle stick DOWN + arm switch OFF stops the motors at any height. Arm switch off with the throttle up only makes it land itself.', 'Not under trees, roofs or wires: return home climbs to 15 m and flies straight home (no obstacle sensing).', 'Props balanced (before the first hover, and after any crash).', 'Battery charged; props tight, right way round, right motors.', 'For return-to-home: GPS good fix (s) for at least 5 s with the quad still, compass calibrated, then arm.'], ''],
      ['s7-2', 'First hover', ['Arm, throttle up gently to about 1 m. It should hold level with the sticks centred.', 'Drifts? Land, redo level calibration.'], 'Steady hover, lands cleanly.'],
      ['s7-3', 'Link-loss test, close by', ['At 3–5 m height switch the transmitter off. Switch it back on during the descent.'], 'It levels, descends, and gives you control back.'],
      ['s7-4', 'Battery warning', ['Fly until the LOW beeps. Land. Note the voltage.'], ''],
      ['s7-5', 'Altitude hold', ['MODE middle. Hover at 2–3 m, then centre the throttle stick (it engages in the middle band).', 'Stick up = climb, down = sink, below about 1/4 = direct throttle. MODE down = Stabilise at once.'], 'Holds its height within about half a metre.'],
      ['s7-6', 'Position hold', ['Needs a good GPS fix and a calibrated compass. MODE up, throttle centred, roll/pitch centred.', 'Push pitch, let go: it brakes and holds the new spot.'], 'Stays within a couple of metres; slow drift = check the compass.'],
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
      ['Telemetry out', 'GPIO 4 → Nano D0 (RX0)', '38400 baud, transmit only'],
      ['MPU-6050 SDA / SCL', 'GPIO 21 / GPIO 22', 'VCC 3.3 V, AD0 → GND (0x68)'],
      ['Barometer SDA / SCL (optional)', 'GPIO 21 / GPIO 22', '0x76 or 0x77'],
      ['Compass SDA / SCL (optional, on the mast)', 'GPIO 18 / GPIO 19', 'Its own I²C bus · QMC5883L (0x0D), QMC5883P (0x2C) or HMC5883L (0x1E)'],
      ['GPS TX / RX (optional)', 'GPIO 16 / GPIO 17', 'VCC 5 V on most modules (check yours)'],
      ['Battery divider middle (optional)', 'GPIO 35', 'PDB + → 33 kΩ → GPIO 35 → 10 kΩ → GND, plus 100 nF to GND'],
      ['Buzzer + (optional)', 'GPIO 13', '− to GND'],
      ['Power module 5 V', 'VIN', 'never the 3S pack directly'],
      ['LED / BOOT button', 'GPIO 2 / GPIO 0', 'on the board'],
      ['Status light red / green (optional)', 'GPIO 32 / GPIO 33', 'RGB common cathode, 330 Ω each'],
      ['OLED screen SDA / SCL (optional)', 'GPIO 18 / GPIO 19', 'compass bus; VCC 3.3 V'],
    ] },
    { device: 'Receiver (Arduino Nano)', rows: [
      ['nRF24 CE / CSN', 'D7 / D8', ''],
      ['nRF24 SCK / MOSI / MISO', 'D13 / D11 / D12', ''],
      ['nRF24 VCC', 'adapter board from 5 V', '100 µF across VCC/GND'],
      ['PPM out (quad: rx_ppm)', 'D2', '→ 1 kΩ → FC GPIO 34'],
      ['Telemetry in', 'D0 (RX0)', 'from FC GPIO 4. Unplug to upload'],
      ['Alarm buzzer (optional)', 'A2', ''],
      ['Status light green / red (optional)', 'A3 / A4', 'RGB common cathode, 330 Ω each'],
      ['Power', '5 V + GND', 'from the power module'],
    ] },
    { device: 'Transmitter (ESP32)', rows: [
      ['nRF24 CE / CSN', 'GPIO 4 / GPIO 5', ''],
      ['nRF24 SCK / MOSI / MISO', 'GPIO 18 / GPIO 23 / GPIO 19', ''],
      ['nRF24 VCC', 'nRF24 adapter board VOUT (100 µF across module)', 'adapter VIN from switched 4×AA'],
      ['Roll / pitch stick (wiper)', 'GPIO 36 / GPIO 39', 'pots on ESP32 3V3'],
      ['Throttle / yaw stick (wiper)', 'GPIO 33 / GPIO 32', ''],
      ['Arm switch', 'GPIO 25 ↔ GND', 'on = closed'],
      ['MODE switch (3-pos)', 'GPIO 26 / GPIO 13, middle pin GND', 'up Position hold, middle Altitude hold, down Stabilise'],
      ['AUX switch (3-pos)', 'GPIO 16 / GPIO 17, middle pin GND', 'up Return home, middle off, down Land now'],
      ['Buzzer +', 'GPIO 27', ''],
      ['Battery divider middle', 'GPIO 35', 'switched + → 220 kΩ → GPIO 35 → 100 kΩ → GND, plus 100 nF to GND'],
      ['Power', 'VIN + GND', '4×AA (4.8–6.0 V) → power switch → VIN & nRF24 adapter (switch OFF on USB)'],
      ['BOOT button / LED', 'GPIO 0 / GPIO 2', 'stick calibration / armed'],
      ['Status light red / green (optional)', 'GPIO 21 / GPIO 22', 'RGB common cathode, 330 Ω each'],
      ['OLED screen SDA / SCL (optional)', 'GPIO 14 / GPIO 15', 'VCC 3.3 V; OLED_SH1106 for the 1.3"'],
    ] },
  ];

  WIRING.push(
    { device: 'Alternative: transmitter with LoRa (Ra-01 / Ra-02)', alt: true, rows: [
      ['LoRa NSS', 'GPIO 5', 'where nRF24 CSN was'],
      ['LoRa RESET', 'GPIO 4', 'where nRF24 CE was'],
      ['LoRa SCK / MOSI / MISO', 'GPIO 18 / GPIO 23 / GPIO 19', 'same as the nRF24 (ESP32 is 3.3 V: no dividers)'],
      ['LoRa 3.3V', 'nRF24 adapter VOUT (or ESP32 3V3)', '100 µF across 3.3V/GND'],
      ['LoRa DIO0–DIO5', 'not connected', 'status is read over SPI'],
      ['Antenna', '433 MHz on ANT', 'always on before power'],
    ] },
    { device: 'Alternative: receiver with LoRa (Ra-01 / Ra-02)', alt: true, rows: [
      ['LoRa NSS', 'D8 → 1 kΩ', 'plus 2 × 1 kΩ from the module pin to GND'],
      ['LoRa RESET', 'D7 → 1 kΩ', 'plus 2 × 1 kΩ to GND'],
      ['LoRa SCK', 'D13 → 1 kΩ', 'plus 2 × 1 kΩ to GND'],
      ['LoRa MOSI', 'D11 → 1 kΩ', 'plus 2 × 1 kΩ to GND'],
      ['LoRa MISO', 'D12', 'direct (3.3 V out of the chip)'],
      ['LoRa 3.3V', 'nRF24 adapter VOUT', 'NOT the Nano 3V3 pin (too weak); 100 µF across'],
      ['Antenna', '433 MHz on ANT', 'always on before power'],
    ] },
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
    ['rc_lora.h', 'LORA_FREQ_HZ / LORA_POWER_FLIGHT_DBM', '433.92 MHz / 10 dBm', 'Only with the optional LoRa module (Ra-01/Ra-02). Check the frequency and power are allowed where you fly. Never power it without its antenna.'],
    ['TX main.cpp', 'STICK_EXPO', '0.3 / 0.3 / 0 / 0.2', 'Softer sticks near the centre (roll, pitch, throttle, yaw). 0 = straight.'],
    ['TX main.cpp', 'BATTERY_CELLS / BATTERY_DIVIDER', '4 / 3.2', '4 × AA with 220k/100k (low 4.6 V / critical 4.4 V: NiMH sits near 1.2 V per cell, so warning lower; brownout below ~4.2 V).'],
    ['FC (flash)', 'Receiver channel order', 'Hangar-X order', 'Only for another brand of PPM receiver: setup command p.'],
    ['TX / RX / FC', 'BUZZER_IS_PASSIVE', 'false', 'true if a buzzer only clicks.'],
  ];

  // ------------------------------------------------------ Troubleshooting ---
  const TROUBLE = [
    ['Transmitter prints "No radio found (nRF24 or LoRa SX127x)"', 'Wiring or power of the radio', 'Check CE/CSN/SPI pins (LoRa: RESET/NSS); add the 100 µF capacitor or adapter board.'],
    ['LoRa fitted but the transmitter says "Radio: nRF24…" or nothing', 'The LoRa chip didn\'t answer at start-up', 'Check NSS → GPIO 5, RESET → GPIO 4, 3.3 V; receiver: the 4 dividers (about 3.3 V on each line) and its 3.3 V from the adapter.'],
    ['LoRa on both sides, link 0 %', 'Different radios or settings on the two sides', 'Both sides LoRa (not one nRF24)? Same LORA_FREQ_HZ and LORA_SYNC_WORD, same firmware (protocol 5)? Antennas on?'],
    ['LoRa link works but weak (low dBm, link % drops)', 'Antenna, power level, or the dividers', 'Antennas straight and away from wires/ESCs; it uses 2 dBm until the first arming, then 10 dBm.'],
    ['Link % low on the bench', 'Power level, power supply, channel', 'Capacitor at the radio; try another channel (0–83); LOW power is normal at 1 m.'],
    ['Receiver alarm flashing', 'Link lost (no valid packets)', 'Transmitter on? Same firmware version on all three devices (protocol 5)?'],
    ['Quad won\'t arm', 'It says why: transmitter beeps 3 times every 2 s', 'Read WHY on the transmitter status line or the app alert (throttle, AUX, upright, battery, IMU, switch cycle).'],
    ['Short chirp every 2 s while flying', 'The MODE you picked needs a sensor that isn\'t working', 'Position hold needs GPS fix + compass + barometer; Altitude hold needs the barometer. It flies the next mode down meanwhile.'],
    ['FC LED blinks fast at power-up (status light red)', 'IMU not found', 'Check SDA/SCL/VCC/GND (address 0x68/0x69 and MPU-6050/6500 are found automatically).'],
    ['Transmitter or receiver status light solid red at power-up', 'No radio found (nRF24 or LoRa)', 'Check CE/CSN/SPI wires and the radio\'s power (adapter board / capacitor).'],
    ['Won\'t arm, setup s says GYRO CALIBRATION MOVED', 'The quad moved during the start-up gyro calibration (about 4 s)', 'Power-cycle and don\'t touch it until the yellow light turns green.'],
    ['Switched arm off in the air but the motors kept running', 'By design: switch off with throttle up = it lands itself (a brushed switch or a rebooted transmitter shouldn\'t drop it)', 'To stop the motors at once: throttle stick DOWN + arm switch OFF.'],
    ['Transmitter long-beeps, status says STICK FAULT', 'A stick pot reads the very end of its range: GND or 3.3 V wire broken', 'The quad is asked to Land now. Fix the wire (strain relief); clears when disarmed.'],
    ['Transmitter status shows "radio re-set"', 'The nRF24 lost its settings (power spikes) and was set up again', 'Add the 100 µF capacitor / adapter board; check the power wiring.'],
    ['It wobbled, or landed / behaved oddly', 'Look at what it recorded', 'App: Settings → Bench (USB) → Open in flight log (or setup menu b): the last 60 s with attitude, PID, motors, height, battery, link, reason.'],
    ['Why is it landing / why did a mode switch off?', 'The flight controller sends a reason', 'Transmitter status line: "WHY: …"; app: the alert banner (e.g. "No signal from the receiver · check its wire").'],
    ['Battery warnings but no battery sense wired', 'GPIO 35 floating (no divider)', 'Fit the divider, or a single 10 kΩ from GPIO 35 to GND.'],
    ['What does the status light colour mean?', 'Green = good, yellow = waiting / warning, red = problem', 'Full table per device: rc-link-new/WIRING.md and quadcopter-new/WIRING.md.'],
    ['A motor spins the wrong way', 'Two motor wires', 'Swap any two of its three wires.'],
    ['The wrong motor spins in the motor test', 'ESC signal order', 'Move the ESC signal wires to match 25/26/27/23.'],
    ['Drifts in a hover with sticks centred', 'Level not calibrated, or mounting not measured', 'Setup command o, then level calibration (BOOT 2–5 s); check i.'],
    ['App shows "No telemetry"', 'FC → Nano wire, protocol version, or 3.3 V too low for Nano RX0', 'Check GPIO 4 → D0; ensure TX, RX and FC all use protocol 5; add a 3.3 V → 5 V level shifter if needed.'],
    ['App can\'t find HangarX-TX', 'Browser or another phone connected', 'Chrome (not Safari/Firefox); disconnect other phones; transmitter on.'],
    ['Nano upload fails', 'D0 in use, or bootloader', 'Unplug the telemetry wire; try board nanoatmega328.'],
    ['GPS never gets a fix', 'Sky view, time', 'Outdoors, clear sky, wait several minutes (first fix can take 5+). The baud rate is found automatically.'],
    ['Compass heading wrong', 'Calibration, mounting, declination', 'Calibrate again away from metal, turning through big angles; check c; set the declination.'],
  ];

  return { PARTS, STEPS, WIRING, SETTINGS, TROUBLE, V4 };
})();

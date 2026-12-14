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
      ['fc-buzz', 'Buzzer (active)', 1, 0, 'opt', 'Optional: lost-model alarm, warnings'],
    ] },
    { group: 'Receiver (on the quad)', items: [
      ['nano', 'Arduino Nano', 1, 0, 'req', 'Uploaded from the Windows PC'],
      ['rx-nrf', 'nRF24L01 module', 1, 0, 'req', ''],
      ['rx-adp', 'nRF24 adapter board (3.3 V regulator)', 1, 0, 'req', 'The Nano\'s own 3.3 V pin is too weak for the radio'],
      ['rx-cap', 'Capacitor 100 µF', 1, 0, 'req', 'Across the nRF24 power pins'],
      ['rx-alarm', 'Buzzer + LED + 220 Ω resistor', 1, 0, 'opt', 'Optional lost-model alarm'],
      ['shifter', 'Logic level shifter (1 channel)', 1, 0, 'opt', 'Only if telemetry from the flight controller doesn\'t arrive (3.3 V → 5 V)'],
    ] },
    { group: 'Transmitter (in your hands)', items: [
      ['tx-esp', 'ESP32 DevKit (30-pin)', 1, 0, 'req', ''],
      ['tx-nrf', 'nRF24L01 PA+LNA (with antenna)', 1, 0, 'req', 'The long-range version'],
      ['tx-adp', 'nRF24 adapter board or 100 µF capacitor', 1, 0, 'req', ''],
      ['sticks', 'Two 2-axis stick assemblies (or joystick modules)', 2, 0, 'own', 'From the old toy transmitter if they work; joystick modules otherwise'],
      ['switches', 'Toggle switches (arm, mode)', 2, 0, 'req', 'The flight-mode layout is still being designed (may become a 3-position switch)'],
      ['pwr-sw', 'Power switch (slide or toggle)', 1, 0, 'req', 'Between the charger board and the regulator'],
      ['tx-buzz', 'Buzzer', 1, 0, 'own', 'From the old toy transmitter'],
      ['lipo1s', 'LiPo 1S 3.7 V 1200 mAh', 1, 1200, 'req', V4],
      ['tp4056', 'TP4056 charger board WITH protection', 1, 0, 'req', 'Never charge a bare cell straight from USB'],
      ['ldo', 'Low-dropout 3.3 V regulator, 500 mA or more', 1, 0, 'req', 'The DevKit\'s own regulator won\'t run from one cell'],
      ['r-tx', 'Resistors 100 kΩ ×2', 1, 0, 'req', 'Transmitter battery monitor'],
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
      ['s1-1', 'Power path', ['1S LiPo → TP4056 (B+/B−) → power switch → 3.3 V regulator → ESP32 3V3 + GND.'], 'Multimeter reads 3.3 V at the regulator output BEFORE the ESP32 is connected.'],
      ['s1-2', 'Radio (nRF24 PA+LNA)', ['CE → GPIO 4, CSN → GPIO 5, SCK → GPIO 18, MOSI → GPIO 23, MISO → GPIO 19.', 'VCC/GND through the adapter board, or 100 µF across VCC/GND at the module.'], ''],
      ['s1-3', 'Sticks', ['Middle (wiper) pins: roll → GPIO 36, pitch → GPIO 39, throttle → GPIO 33, yaw → GPIO 32.', 'Outer pins → 3.3 V and GND (never 5 V).'], ''],
      ['s1-4', 'Switches, buzzer, battery sense', ['Arm switch: GPIO 25 ↔ GND. Mode switch: GPIO 26 ↔ GND.', 'Buzzer + → GPIO 27, − → GND.', 'Battery + → 100 k → GPIO 35 → 100 k → GND.'], ''],
      ['s1-5', 'Upload the transmitter', ['rc-link-new, build target tx, over USB. Serial monitor 115200.'], '"Hangar-X transmitter ready", and a status line every second.'],
      ['s1-6', 'Calibrate the sticks', ['Hold BOOT 2 s. Let the sticks rest centred, throttle at the bottom, press BOOT.', 'Move every stick to all its corners, press BOOT.'], 'Status line: sticks 1000–2000, centre 1500, no "[NOT CALIBRATED]".'],
      ['s1-7', 'Arm-switch check', ['Arm switch on with throttle UP: it must beep and show ARM BLOCKED.', 'Switch off, throttle down, switch on: ARMED, LED on.'], ''],
    ] },
    { phase: '2 · Receiver', steps: [
      ['s2-1', 'Radio', ['nRF24: CE → D7, CSN → D8, SCK → D13, MOSI → D11, MISO → D12.', 'Power through the adapter board from the Nano 5 V; 100 µF across the radio\'s VCC/GND.'], ''],
      ['s2-2', 'Alarm (optional)', ['Buzzer + → A2. LED + 220 Ω → A3. Both to GND.'], ''],
      ['s2-3', 'Upload from Windows', ['rc-link-new, build target rx_ppm (the quad version).', 'If the telemetry wire is already on D0, unplug it for the upload.', 'Upload fails on an older Nano clone? Change board to nanoatmega328.'], ''],
      ['s2-4', 'First link test (props off, quad not needed)', ['Power the receiver from USB, the transmitter on its battery.'], 'Transmitter status: link 9x %, rx quality 9x %. Switch the transmitter off: the receiver alarm beeps and flashes.'],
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
      ['s4-2', 'ESC signals', ['ESC 1 → GPIO 25, ESC 2 → GPIO 26, ESC 3 → GPIO 27, ESC 4 → GPIO 14, each ESC signal ground → GND.'], ''],
      ['s4-3', 'I²C bus', ['SDA → GPIO 21, SCL → GPIO 22 for the MPU-6050, the barometer and the compass.', 'Their VCC → ESP32 3.3 V, GND → GND. MPU AD0 → GND (address 0x68).'], ''],
      ['s4-4', 'Receiver connection', ['Nano D2 (PPM) → 1 kΩ → GPIO 34, and 2 kΩ from GPIO 34 to GND.', 'ESP32 GPIO 4 (telemetry) → Nano D0 (RX0).', 'Nano 5 V + GND from the power module 5 V.'], ''],
      ['s4-5', 'GPS + compass on the mast (optional)', ['GPS TX → GPIO 16, GPS RX → GPIO 17, VCC → 5 V (most modules; check yours), GND.', 'Compass SDA/SCL → the I²C bus. Mast at the back, away from battery leads and ESCs.'], ''],
      ['s4-6', 'Barometer, battery sense, buzzer (optional)', ['Barometer on the I²C bus, under a bit of open-cell foam.', 'PDB + → 33 kΩ → GPIO 35 → 10 kΩ → GND.', 'Buzzer + → GPIO 13, − → GND.'], ''],
      ['s4-7', 'Flight controller power', ['Power module 5 V → ESP32 VIN, GND → GND. Never the 3S pack directly.'], 'With the battery in: 5 V at VIN, 3.3 V at the sensors.'],
      ['s4-8', 'Upload the flight controller', ['quadcopter-new, build target fc, over USB (flight battery unplugged).'], 'Serial monitor (115200): sensor messages, then "Hangar-X FC ready".'],
    ] },
    { phase: '5 · Bench setup (PROPS OFF)', steps: [
      ['s5-1', 'Status', ['Serial monitor: type s + Enter.'], 'IMU ok; the optional parts you fitted are found.'],
      ['s5-2', 'IMU directions', ['Type i. Tilt by hand: right side down → roll +; nose up → pitch +; nose turning right → yaw rate +.', 'Wrong sign: flip that GYRO_*_INVERT in config.h, upload again.'], 'All three signs right.'],
      ['s5-3', 'Receiver channels', ['Type r. Move each stick and switch.'], 'roll pitch throttle yaw arm mode aux1 status: 1000–2000, centre 1500.'],
      ['s5-4', 'Level calibration', ['On a flat surface: hold BOOT 2–5 s, release (1 beep at 2 s).'], 'One long beep = saved.'],
      ['s5-5', 'Compass calibration (if fitted)', ['Hold BOOT 5 s+, release (2 beeps at 5 s). Rotate the quad in every direction, press BOOT.', 'Type c: nose north ≈ 0, east ≈ 90. Set DECLINATION_DEG for your field.'], 'One long beep = saved; headings right.'],
      ['s5-6', 'ESC calibration', ['Battery unplugged. Type e, then y. Plug the battery in, wait for the ESC beeps, press Enter.'], 'ESCs confirm with beeps.'],
      ['s5-7', 'Motor order and direction', ['Type m, then 1–4: each spins slowly for 2 s.', 'Wrong motor: swap ESC signal wires. Wrong direction: swap two of its motor wires.'], 'Each number spins the right motor, the right way (see the motor map).'],
      ['s5-8', 'Arm and link-loss test (props off)', ['Arm with the switch (throttle low): motors idle.', 'Switch the transmitter off: it starts its automatic landing, then disarms after the touchdown checks or the time limit.'], 'Motors stop by themselves; the receiver alarm sounds.'],
    ] },
    { phase: '6 · Telemetry and the app', steps: [
      ['s6-1', 'Connect the app', ['Live → Data source → Quad (Bluetooth) → pick HangarX-TX (Chrome on Android, Windows, Mac, Linux).'], 'Badge "Live · quad"; the horizon follows the quad.'],
      ['s6-2', 'Compare with real values', ['Battery voltage vs. the multimeter. Outside: GPS satellites and position.'], 'Values agree.'],
    ] },
    { phase: '7 · First flights (props ON, outdoors, calm, over grass)', steps: [
      ['s7-1', 'Before every flight', ['Battery charged; props tight, right way round, right motors.', 'Transmitter power level HIGH (RC_PA_LEVEL), not the bench LOW.', 'For return-to-home: GPS good fix (s), compass calibrated, then arm.'], ''],
      ['s7-2', 'First hover', ['Arm, throttle up gently to about 1 m. It should hold level with the sticks centred.', 'Drifts? Land, redo level calibration.'], 'Steady hover, lands cleanly.'],
      ['s7-3', 'Link-loss test, close by', ['At 3–5 m height switch the transmitter off. Switch it back on during the descent.'], 'It levels, descends, and gives you control back.'],
      ['s7-4', 'Battery warning', ['Fly until the LOW beeps. Land. Note the voltage.'], ''],
      ['s7-5', 'Return-to-home', ['Only after 7-2 to 7-4 work. ~20 m away, calm air, then switch the transmitter off. Be ready to switch it back on.'], 'Climbs, comes home, lands within a few metres.'],
    ] },
  ];

  // -------------------------------------------------------------- Wiring ----
  // [from, to, note]
  const WIRING = [
    { device: 'Flight controller (ESP32)', rows: [
      ['ESC 1 signal (front-right, CCW)', 'GPIO 25', ''],
      ['ESC 2 signal (rear-right, CW)', 'GPIO 26', ''],
      ['ESC 3 signal (rear-left, CCW)', 'GPIO 27', ''],
      ['ESC 4 signal (front-left, CW)', 'GPIO 14', ''],
      ['ESC signal grounds', 'GND', 'ESC red 5 V wires NOT connected'],
      ['Receiver PPM (Nano D2) → 1 kΩ', 'GPIO 34', 'plus 2 kΩ from GPIO 34 to GND (5 V → 3.3 V)'],
      ['Telemetry out', 'GPIO 4 → Nano D0 (RX0)', '38400 baud, transmit only'],
      ['MPU-6050 SDA / SCL', 'GPIO 21 / GPIO 22', 'VCC 3.3 V, AD0 → GND (0x68)'],
      ['Barometer SDA / SCL (optional)', 'GPIO 21 / GPIO 22', '0x76 or 0x77'],
      ['Compass SDA / SCL (optional)', 'GPIO 21 / GPIO 22', 'QMC 0x0D / HMC 0x1E'],
      ['GPS TX / RX (optional)', 'GPIO 16 / GPIO 17', 'VCC 5 V on most modules (check yours)'],
      ['Battery divider middle (optional)', 'GPIO 35', 'PDB + → 33 kΩ → GPIO 35 → 10 kΩ → GND'],
      ['Buzzer + (optional)', 'GPIO 13', '− to GND'],
      ['Power module 5 V', 'VIN', 'never the 3S pack directly'],
      ['LED / BOOT button', 'GPIO 2 / GPIO 0', 'on the board'],
    ] },
    { device: 'Receiver (Arduino Nano)', rows: [
      ['nRF24 CE / CSN', 'D7 / D8', ''],
      ['nRF24 SCK / MOSI / MISO', 'D13 / D11 / D12', ''],
      ['nRF24 VCC', 'adapter board from 5 V', '100 µF across VCC/GND'],
      ['PPM out (quad: rx_ppm)', 'D2', '→ 1 kΩ → FC GPIO 34'],
      ['Telemetry in', 'D0 (RX0)', 'from FC GPIO 4. Unplug to upload'],
      ['Alarm buzzer / LED (optional)', 'A2 / A3', 'LED with 220 Ω'],
      ['Power', '5 V + GND', 'from the power module'],
    ] },
    { device: 'Transmitter (ESP32)', rows: [
      ['nRF24 CE / CSN', 'GPIO 4 / GPIO 5', ''],
      ['nRF24 SCK / MOSI / MISO', 'GPIO 18 / GPIO 23 / GPIO 19', ''],
      ['nRF24 VCC', 'adapter or 3.3 V + 100 µF', ''],
      ['Roll / pitch stick (wiper)', 'GPIO 36 / GPIO 39', 'pots on 3.3 V'],
      ['Throttle / yaw stick (wiper)', 'GPIO 33 / GPIO 32', ''],
      ['Arm switch', 'GPIO 25 ↔ GND', 'on = closed'],
      ['Mode switch', 'GPIO 26 ↔ GND', ''],
      ['Buzzer +', 'GPIO 27', ''],
      ['Battery divider middle', 'GPIO 35', '+ → 100 k → 35 → 100 k → GND'],
      ['Power', '3V3 + GND', 'LiPo → TP4056 → switch → 3.3 V regulator'],
      ['BOOT button / LED', 'GPIO 0 / GPIO 2', 'stick calibration / armed'],
    ] },
  ];

  // ------------------------------------------------------------ Settings ----
  // [where, setting, default, what to do]
  const SETTINGS = [
    ['FC config.h', 'GYRO_*_AXIS / _INVERT', 'guess', 'Bench check with setup command i (step 5-2).'],
    ['FC config.h', 'COMPASS_*_AXIS / _INVERT', 'guess', 'Check with c after compass calibration.'],
    ['FC config.h', 'DECLINATION_DEG', '0', 'Your field\'s magnetic declination (NOAA calculator, east = +).'],
    ['FC config.h', 'BATTERY_CELLS / BATTERY_DIVIDER', '3 / 4.3', 'Match your pack and resistors; compare s with a multimeter.'],
    ['FC config.h', 'CELL_LOW_V / CELL_CRITICAL_V', '3.5 / 3.3', 'Adjust after watching the voltage under load.'],
    ['FC config.h', 'GPS_BAUD', '9600', 'Some M8N modules use 38400.'],
    ['FC config.h', 'HOVER_THROTTLE_US', '1450', 'Learned in flight; set near your real hover later.'],
    ['FC config.h', 'PID gains', 'YMFC 1.3 / 0.04 / 18', 'Tune carefully if it wobbles ("find the edge, then back off").'],
    ['FC config.h', 'LAND_* / HOLD_* / RTH_*', 'starting values', 'Only simulated so far: watch the first tests.'],
    ['rc_link.h', 'RC_PA_LEVEL', '1 (LOW)', 'HIGH (2) or MAX (3) before flying.'],
    ['rc_link.h', 'RC_RF_CHANNEL', '80', 'Quietest channel 0–83 at your field (RF24 scanner example).'],
    ['TX main.cpp', 'STICK_REVERSE', 'all false', 'If a stick works backwards.'],
    ['TX / RX / FC', 'BUZZER_IS_PASSIVE', 'false', 'true if a buzzer only clicks.'],
  ];

  // ------------------------------------------------------ Troubleshooting ---
  const TROUBLE = [
    ['Transmitter prints "nRF24 not found"', 'Wiring or power of the radio', 'Check CE/CSN/SPI pins; add the 100 µF capacitor or adapter board.'],
    ['Link % low on the bench', 'Power level, power supply, channel', 'Capacitor at the radio; try another channel (0–83); LOW power is normal at 1 m.'],
    ['Receiver alarm flashing', 'Link lost (no valid packets)', 'Transmitter on? Same firmware version on both sides (protocol 3)?'],
    ['Quad won\'t arm', 'Switch already on, throttle up, IMU failed, battery critical, or link lost', 'Switch off and on again with throttle low; check s in the setup menu.'],
    ['FC LED blinks fast at power-up', 'MPU-6050 not found', 'Check SDA/SCL/VCC/GND and the address (AD0).'],
    ['A motor spins the wrong way', 'Two motor wires', 'Swap any two of its three wires.'],
    ['The wrong motor spins in the motor test', 'ESC signal order', 'Move the ESC signal wires to match 25/26/27/14.'],
    ['Drifts in a hover with sticks centred', 'Level not calibrated, or axis setting wrong', 'Redo level calibration (BOOT 2–5 s); check i.'],
    ['App shows "No telemetry"', 'FC → Nano wire, or 3.3 V too low for the Nano', 'Check GPIO 4 → D0; add a level shifter.'],
    ['App can\'t find HangarX-TX', 'Browser or another phone connected', 'Chrome (not Safari/Firefox); disconnect other phones; transmitter on.'],
    ['Nano upload fails', 'D0 in use, or bootloader', 'Unplug the telemetry wire; try board nanoatmega328.'],
    ['GPS never gets a fix', 'Sky view, time, baud', 'Outdoors, wait several minutes; try GPS_BAUD 38400.'],
    ['Compass heading wrong', 'Calibration, axes, declination', 'Recalibrate away from metal; check c; set the declination.'],
  ];

  return { PARTS, STEPS, WIRING, SETTINGS, TROUBLE, V4 };
})();

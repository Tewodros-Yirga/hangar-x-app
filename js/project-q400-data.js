// project-q400-data.js — everything the Dash 8 Q400 build manual shows (project-q400.html, js/project.js).
// Model: 1:20 of the real aircraft, js/q400-model.js. Cut plans: js/sketch.js (q400-*).
// Firmware: plane-new, target fc, setting twin = 1 (preset q400). Parts: list 'q400' in js/parts-master.js.
// Weights, currents, speeds and strengths here are ESTIMATES unless a line says "measured".
(() => {
  'use strict';
  const Q = HX_PROJECTS.q, C = HX_PROJECTS.c;

  const STEPS = [
    { phase: '0 · Before you start', steps: [
      ['q0-1', 'Is this the right plane now?', ['This is a SECOND plane. Fly the Cessna (Project-C) well first: the Q400 carries about a third more weight on every bit of wing, flies faster and lands faster.', 'Fly it in the Sim until ten landings in a row are easy, also with "Left engine fails" and "Right engine fails".'], 'You land the Cessna for real, and the Q400 in the Sim, without thinking about it.'],
      ['q0-2', 'Propellers stay OFF', ['Both propellers stay in the box until Phase 8 (one exception: the thrust test in 7.8). Two motors = two ways to get hurt, and either one can start by itself while you are testing.'], ''],
      ['q0-3', 'What you can move over', ['From the quad: 2 motors, 2 ESCs, a CW + CCW propeller pair, the 3S 3300 battery, the power module.', 'From the Cessna or DA-40: the whole flight controller board and the receiver.', 'Moved a flight controller? Redo phase 6: the settings and the mounting belong to the aircraft.'], ''],
      ['q0-4', 'Test every part before soldering', ['App: Settings → Bench (USB) → Upload firmware → Parts tester, then Test parts.'], 'Every part says Good.'],
    ] },
    C.STEPS[1],
    C.STEPS[2],
    { phase: '3 · Fuselage and tail', steps: [
      ['q3-1', 'Weigh the board first', ['Weigh one full sheet and divide by its area. You want about 250 g/m² or less: a 50 × 70 cm sheet weighs 90 g or less.', 'Heavier board? See Materials: above about 385 g/m² the plane passes 1.4 kg, the limit where you stop.'], 'The number is written on your plan.'],
      ['q3-2', 'Print and cut', ['Sketch → Cut plans… → the four Q400 plans → Tiled PDF at 100 %.', 'Measure the 100 mm check bar before you cut anything.'], 'The bar is exactly 100 mm.'],
      ['q3-3', 'Three fuselage sections', ['See it in 3D: Step by step, number 1, on this page.', 'Score the red dashed lines on the inside, fold 45°, tape outside: nose (x 25–400), center tube (400–1000), tail cone (1000–1640).', 'Glue the formers in square: F1, F2, F3, F4, F5, F6, F7. F3 and F4 carry the wing.', 'Plywood inside: nose gear plate (x 110–190), wing seats behind F3 and in front of F4.'], 'Each section is straight and doesn\'t twist in your hands.'],
      ['q3-4', 'Join them straight', ['F2 to F2 and F5 to F5: glue, two bamboo pins each, thin card collar outside.', 'Lay the tube on a flat table, top down, and sight along the top edge while the glue sets.'], 'The top line is straight from nose to tail: within 3 mm over 1.6 m.'],
      ['q3-5', 'Tail servos, fin, T-tail', ['Two servos side by side in the tail cone at x 1380, arms up through the slot: elevator and rudder.', 'Elevator pushrod (1.5–2 mm steel, about 25 cm) runs up INSIDE the fin: fit it before the second fin skin.', 'Fin tab through the slot, then the tailplane on top. Check from behind: tailplane level with the wing seats, fin upright.', 'Extension wires for both servos: about 80 cm, twisted, along the tube.'], 'The elevator moves freely by hand through its whole range, with no slack.'],
    ] },
    { phase: '4 · Wing, nacelles, landing gear', steps: [
      ['q4-1', 'Spars', ['Middle: 520 mm, 10 mm carbon tube (or a 12 mm hardwood dowel), level, 52 mm behind the leading edge.', 'Outer: 2 × 310 mm, 8 mm, from 190 to 500 mm out, beside the middle one and 2.5° up. Glue and bind with thread between the nacelle ribs.', 'Sand carbon tube before gluing, and wear a mask: the dust is harmful.'], 'You can lift the plane\'s weight at the wing tips without a creak (full test: step 4.5).'],
      ['q4-2', 'Skins and ribs', ['Thread the ribs onto the spars: A in the middle and at the body sides, B (plywood) at 195 and 245 mm, C 265, D 380, E 500, F at the tip.', 'Servo wires go in now. Fold the skin round the leading edge and glue it; the outer panel lies 20 mm higher at the tip.'], 'Both tips are equally high and neither panel is twisted.'],
      ['q4-3', 'Ailerons', ['470 to 682 mm out. Cut, bevel, tape hinge on top.', 'One servo per side at 570 mm, both on GPIO 25.'], ''],
      ['q4-4', 'Nacelles and firewalls', ['Centers exactly 220 mm from the middle. Sides glued to ribs B, plywood firewall 46 × 46 mm square to the wing.', 'Both motors point straight ahead: no side thrust, because the propellers turn opposite ways.', 'Gear rib at x 765: 3 mm wire leg sewn on and glued, wheels about 50 mm behind the balance point.'], 'A ruler across both firewalls touches both flat. Distance between the motor shafts: 440 mm.'],
      ['q4-5', 'Wing load test', ['Finished wing on two soft supports, 32 cm each side of the middle. Hang 3.6 kg from the middle, slowly (that is 3 g for 1.2 kg).', 'Water bottles in a bag work well. Hold for a minute.'], 'It bends evenly, nothing cracks, and it springs back straight. Creaks or stays bent: stronger spar before you go on.'],
      ['q4-6', 'Nose gear', ['Leg through the plate at x 145, servo right behind it.', 'The nose wheel turns less than the rudder: use the inner hole of the servo arm.'], 'The nose wheel is straight when the rudder is.'],
    ] },
    { phase: '5 · Motors, power, wiring (PROPS OFF)', steps: [
      ['q5-1', 'Pull BOTH red ESC wires', ['Lift the little tab in each ESC\'s 3-pin plug, pull the RED wire out, put heat-shrink over it.', 'The power module is the only 5 V supply. Two supplies joined together fight each other and can fail.', 'Bench only, without a power module: exactly ONE red wire back in. It gives 2 A: never fly like that.'], 'Two insulated red wires. Multimeter: no connection between them and any header.'],
      ['q5-2', 'Y-harness', ['XT60 → splits to left ESC, right ESC and the power module. Keep both sides the same length.', 'Trunk 12–14 AWG, branches 14–16 AWG (estimate). Every joint soldered and in heat-shrink.', 'Longer battery wires stress the ESCs: keep the ESCs near the wing\'s front edge and don\'t add more than needed. Common advice: a low-ESR capacitor (25 V or more) across + and − at each ESC.'], 'No battery yet: the multimeter shows no short between + and − at the XT60.'],
      ['q5-3', 'Motors and ESCs', ['A2212 on each firewall, ESC below it in the air stream: foam tape + zip tie.', 'LEFT ESC signal → GPIO 27. RIGHT ESC signal → GPIO 19. Left and right as seen from the pilot\'s seat.'], 'Labels L and R on both ESCs and both plugs.'],
      ['q5-4', 'Servos', ['Left and right aileron → GPIO 25. Elevator → GPIO 26. Rudder and nose wheel (Y-lead) → GPIO 23.', '+ and − from the power module\'s 5.3 V. 470–1000 µF across that line helps.'], ''],
      ['q5-5', 'Boards', ['Step by step, number 4 on this page: this board has one more plug than the Cessna\'s, J9 for the right ESC, and J10 for 5 V in.', 'Flight controller flat at the balance point (x 701), receiver behind it, radio, power module and GPS behind the wing (x 850–880).', 'Motor wires, battery wires and the radio\'s antenna: as far apart as you can.'], ''],
    ] },
    { phase: '6 · Flight controller setup (PROPS OFF)', steps: [
      ['q6-1', 'Upload and load the Q400 settings', ['Upload plane-new, target fc (app: Settings → Bench → Upload firmware).', 'Serial 115200: type  preset q400.  It sets twin = 1 and the calmer Q400 values.'], 'It answers "Two motors: right ESC on GPIO 19".'],
      ['q6-2', 'Mounting, level, surfaces', ['o = how the IMU is mounted (3 poses). BOOT 2–5 s with the plane level.', 't = each surface moves once: y if right, n to reverse. Check the nose wheel too: right stick = nose wheel right.'], 'Level mode, tilt the plane right: the RIGHT aileron goes down.'],
      ['q6-3', 'Model number on the transmitter', ['Give this plane its own number, for example M3 (quad M0, Cessna M1, DA-40 M2), and bind its receiver once.'], 'The screen shows M3 and the link %.'],
    ] },
    { phase: '7 · Twin checks (PROPS OFF)', steps: [
      ['q7-1', 'Calibrate both ESCs together', ['Setup e: it sends full, then zero, to both at the same moment. Follow the text on the screen.', 'Do it again whenever you change one ESC.'], 'Both ESCs beep the same tune.'],
      ['q7-2', 'Right motor, right direction', ['Setup m: the LEFT motor turns for 2 s, then the RIGHT one.', 'Seen from behind: left CLOCKWISE, right COUNTER-CLOCKWISE (the inner blades go down).', 'Wrong motor: swap the two signal plugs. Wrong direction: swap any two of that motor\'s three wires.'], 'LEFT is left, RIGHT is right, both turn the right way.'],
      ['q7-3', 'They start together', ['Arm, raise the throttle very slowly.', 'One starts clearly earlier? Calibrate again (7.1). Still? Use two ESCs of the same make.'], 'Both start within a hair of the same stick position and sound the same at half throttle.'],
      ['q7-4', 'One-motor test', ['Unplug the battery. Unplug one motor\'s three wires (tape the ends apart), battery in, throttle to half: only the other one runs. Then the other side.', 'Battery out again before you connect the motor.'], 'You have seen and heard what one motor sounds like. Everything is plugged back in.'],
      ['q7-5', 'Failsafe on the ground', ['Armed at idle, transmitter off.'], 'Both motors stop and stay stopped. The receiver alarm sounds.'],
      ['q7-6', '5 V under load', ['Move all sticks fast for 20 s with a multimeter on the 5 V line.'], 'It stays above 4.8 V and nothing restarts.'],
      ['q7-7', 'Weigh and balance', ['Ready to fly, battery in: weigh it. About 1.2 kg is the target; above 1.4 kg, don\'t fly it.', 'Lift it under the wing 48 mm behind the leading edge in the middle (27 % of the mean chord). Slide the battery until it sits level or slightly nose-down.', 'Not level inside the tray? Type weight and balance point into the calculator (Weight + balance): it says how far to slide the battery.', 'Our estimate puts the battery\'s middle 54 to 58 cm from the nose, and the tray ends right there. So build the nose light and mount the boards no further forward than shown. The lift test decides, not the estimate and not the 3D view.'], 'Weight written down, balance point marked, battery position marked.'],
      ['q7-8', 'Measure the thrust', ['Propellers on, for this test only: tie the tail to a luggage scale, plane held by a second person from behind, no one in front or beside the propellers.', 'Battery full. One motor at a time, then both, 5 s each. Read grams.', 'What to expect (estimate): 700 to 800 g each at sea level, about a fifth less in Addis Ababa\'s thin air: 550 to 650 g each.', 'Type the numbers into the calculator (Weight + balance): it compares both sides and the plane\'s weight.'], 'Both sides within about 10 %. Together at least 90 % of the plane\'s weight; below 65 % don\'t fly it (our rule of thumb). Then propellers OFF again.'],
    ] },
    { phase: '8 · First flights', steps: [
      ['q8-1', 'Range and Sim check', ['Range walk as for the Cessna (Project-C phase 6): 100 m, both motors running slowly on one of the checks.', 'In the Sim: take-off, circuit, landing, "Left engine fails" at 20 m, link lost.'], ''],
      ['q8-2', 'Take-off', ['Hard runway or very short grass, at least 80 m, into a light wind (under 3 m/s). Level mode, battery full.', 'Left propeller clockwise, right one counter-clockwise, both nuts tight. Nobody in line with the propellers.', 'Throttle up slowly over 3 seconds, steer with the rudder stick. It swings to one side? Throttle off, stop, find out why.', 'Let it build speed, then lift off gently. Climb shallow and straight to 30 m before the first turn.'], ''],
      ['q8-3', 'In the air', ['Fly it faster than the Cessna: never slow and tight at the same time. Wide turns, 30° at most.', 'High up, throttle back slowly and learn how slow it still feels solid. Our estimate for the stall: about 9 m/s at sea level, 10 m/s at Addis Ababa\'s height.', 'First flight 4 minutes, then land and look at everything.'], ''],
      ['q8-4', 'ONE MOTOR STOPS', ['1  THROTTLE BACK, to a third or less. The swing comes from the good motor.', '2  WINGS LEVEL, nose slightly down. Keep your speed.', '3  LAND ahead or with wide turns toward the GOOD motor.', 'At Addis Ababa\'s height one motor can\'t hold it up for long: in our Sim it sinks about half a meter a second. Land soon.', 'Never turn hard toward the dead motor at low speed. The flight controller can\'t see a stopped motor: it only holds the rudder against the turn.'], 'You can say these three steps out loud before every flight.'],
      ['q8-5', 'Landing', ['Long straight approach with a little power, about 13 m/s. Throttle closed over the threshold, small flare, main wheels first.', 'Too short or crooked: power up slowly, wings level, go around.'], ''],
    ] },
  ];

  const WIRING = [
    { device: 'Flight controller (ESP32, plane-new target fc, twin = 1)', rows: [
      ['LEFT ESC signal', 'GPIO 27', 'Left as seen from the pilot\'s seat. Motor turns clockwise seen from behind.'],
      ['RIGHT ESC signal', 'GPIO 19', 'Only used with twin = 1. Motor turns counter-clockwise seen from behind.'],
      ['Both ESC grounds', 'GND', 'Black or brown wire of each ESC plug'],
      ['Both ESC red +5 V wires', 'NOT CONNECTED', 'Pulled out of the plugs and insulated: the power module is the only 5 V supply.'],
      ['Left + right aileron servos', 'GPIO 25', 'Two headers on the soldered board, or one with a Y-lead'],
      ['Elevator servo', 'GPIO 26', 'In the tail cone: pushrod up inside the fin'],
      ['Rudder servo + nose wheel servo', 'GPIO 23', 'Y-lead: the nose wheel steers with the rudder'],
      ['Power module 5.3 V', 'ESP32 VIN + Nano 5V + servo rail', 'About 3 A. Five stalled servos would want more (estimate): no surface may bind.'],
      ['Receiver PPM (Nano D2) → 1 kΩ', 'GPIO 34', '+ 2 kΩ from GPIO 34 to GND (two 1 kΩ in a row, or 1.8 kΩ)'],
      ['Telemetry out', 'GPIO 4 → D1 → Nano D0 (RX0)', 'Schottky diode D1 sits on the receiver board'],
      ['MPU-6500 / BMP280 SDA / SCL', 'GPIO 21 / GPIO 22', 'IMU flat at the balance point; setup o measures its mounting'],
      ['GPS TX / RX (optional)', 'GPIO 16 / GPIO 17', 'Under the top skin behind the wing, clear view of the sky'],
      ['Battery divider middle', 'GPIO 35', '33 kΩ from battery +, 10 kΩ to GND, plus 100 nF to GND (3S)'],
      ['Buzzer (via NPN + 1 kΩ) / status light R / G', 'GPIO 13 / 32 / 33', 'Optional, as on the other planes'],
    ] },
    { device: 'Battery and Y-harness', rows: [
      ['LiPo 3S 3300 mAh', 'XT60', 'At full throttle up to about 32 A in all (estimate: 2 × 15 A + electronics)'],
      ['XT60 + and −', 'Left ESC, right ESC', '12–14 AWG up to the split, 14–16 AWG to each ESC. Reason: 15 A for minutes at a time in a warm nacelle; the wires must stay cool enough to touch.'],
      ['XT60 + and −', 'Power module BAT+ / BAT−', 'A thin branch is enough: under 2 A from the battery'],
      ['Left ESC A B C', 'Left motor', 'Swap any two = other direction'],
      ['Right ESC A B C', 'Right motor', 'Swap any two = other direction'],
    ] },
    Q.WIRING[1],
    Q.WIRING[2],
  ];

  const SETTINGS = [
    ['Plane FC', 'preset q400', 'type it once', 'Sets everything below that is marked "preset". preset c172 / preset da40 go back to one motor.'],
    ['Plane FC', 'twin', '1 (preset)', 'Second motor on GPIO 19. With 0 the right motor never turns.'],
    ['Plane FC', 'twin_yaw', '0', 'Differential thrust with the rudder stick, in microseconds (0 = off, at most 300). Leave it off for the first flights; 100 makes ground turns tighter.'],
    ['Plane FC', 'yaw_d', '4', 'Automatic rudder against an unwanted turn in Level, Cruise and Return home. Tail wags: lower it. 0 = off.'],
    ['Plane FC', 'roll_p / roll_d', '9 / 2.2 (preset)', 'Softer than on the Cessna: the engines sit far out. From the simulator, check in flight.'],
    ['Plane FC', 'pitch_p / pitch_d', '13 / 3 (preset)', 'Nose nods up and down: lower pitch_p.'],
    ['Plane FC', 'max_bank / circle_r', '30° / 60 m (preset)', 'Wide, gentle turns: this plane must not be flown slow and tight.'],
    ['Plane FC', 'rth_alt_m / cruise_thr / slow_mps', '40 m / 1680 / 11 (preset)', 'Return-home height, throttle for automatic flight, and the speed below which the nose goes down.'],
    ['Plane FC', 'rev_ail / rev_ele / rev_rud', '0', 'Set by setup t.'],
    ['Airframe', 'Balance point', '48 mm (27 %)', 'Behind the leading edge in the middle of the wing. 45–50 mm is fine to start; never further back.'],
    ['Airframe', 'Flying weight', '1.2 kg, stop at 1.4 kg', 'Weigh it ready to fly.'],
    ['Transmitter', 'Model number', 'M3', 'Page 6, or serial m3. Each aircraft\'s receiver is bound to its own number.'],
    ['Receiver', 'build target', 'rx_ppm', 'The same receiver as every other aircraft.'],
  ];

  const TROUBLE = [
    ['It shakes or buzzes in the air', 'A propeller out of balance, or play in a control surface', 'Fly 10 s with the throttle held still, land, disarm. App: Settings → Bench (USB) → Shake spectrum (or type spectrum). If it is a propeller, balance both: it can\'t say which side.'],
    ['It swings to one side when the throttle goes up (take-off run)', 'One motor is weaker or starts later, or the nose wheel isn\'t straight', 'Throttle off first. Then: ESC calibration (setup e), same propeller on both sides, nose wheel straight, wheels turn freely. Raise the throttle slowly.'],
    ['One motor starts later than the other', 'The ESCs learned different end points', 'Setup e calibrates both together. Still different: use two ESCs of the same make, or compare the propellers and motor bearings.'],
    ['The right motor never turns', 'twin is 0, or its plug is on the wrong header', 'Type s: it must list two motors. If not: preset q400. Then check GPIO 19 / header J9.'],
    ['Left throttle moves the right motor', 'The two ESC signal plugs are swapped', 'Setup m names each motor as it turns. Swap the plugs.'],
    ['One motor stops in flight', 'Battery lead, motor wire, ESC too hot, propeller nut', 'Throttle back, wings level, land. Find the cause before the next flight. The flight controller can\'t detect it: there is no current or speed sensor.'],
    ['Flight controller restarts when the servos move (brownout)', 'The 5 V supply can\'t keep up, or a surface binds', 'One supply only, 3 A or more. Free every pushrod, add 470–1000 µF on the servo line, short thick 5 V wires. Setup s shows the restart reason.'],
    ['ESCs warm up with the motors off, or 5 V is odd', 'Two 5 V supplies are joined', 'Battery out at once. Both ESC red wires must be out of their plugs.'],
    ['An ESC gets too hot', 'No air through the nacelle, or the motor draws too much', 'Open the front and rear of the nacelle. Measure the current with this propeller: it must stay well below 30 A.'],
    ['The tail wags left and right in Level', 'yaw_d too high, or slack in the rudder pushrod', 'set yaw_d 2. Remove the slack.'],
    ['Slow nose nodding (elevator)', 'Slack or bending in the long pushrod inside the fin', 'Stiffer rod, a guide halfway up the fin, then lower pitch_p.'],
    ['Drops a wing when slow', 'Too slow or too heavy, tail-heavy', 'Nose down, power on gently, wings level. Fly faster, weigh it again, move the battery forward.'],
    ['Nose wheel shakes or digs in', 'Leg too soft, too much steering', 'Thicker wire, inner hole of the servo arm, larger wheel on grass.'],
    ['Receiver alarm or low link %', 'Antenna near the battery or motor wires, or another program version', 'Move the antenna away from the wires. Same protocol on transmitter, receiver and flight controller.'],
  ];

  // ------------------------------------------------------------------- cards, roadmap, drawings
  const DEVICES = [
    { name: 'Q400 airframe', sub: 'Foam board 1:20 · 142 cm span · 164 cm long · about 1.2 kg', links: [['Cut plans', 'sketch.html?template=q400-body'], ['Budget', 'plan.html?example=hxq400']],
      features: [
        ['done', 'Cut plans at full size: fuselage in three sections, wing, T-tail, nacelles, firewalls'],
        ['done', 'Weight, balance and spar strength calculated (estimates)'],
        ['sim',  'Flies in the Sim: take-off, circuit, landing, one motor stopped'],
        ['hw',   'Build it, weigh it, load-test the wing'],
        ['hw',   'Measure the thrust and current of both motors'],
      ] },
    { name: 'Twin flight controller', sub: 'ESP32 · plane-new, target fc, twin = 1 · the same board as the Cessna\'s', links: [['Schematic', 'schematic.html?example=hxq400fc'], ['Fly it in the Sim', 'fly.html?aircraft=3']],
      features: [
        ['sim',  'Two motors: left GPIO 27, right GPIO 19, the same throttle for both'],
        ['sim',  'Automatic rudder against an unwanted turn (Level, Cruise, Return home)'],
        ['sim',  'Optional differential thrust with the rudder stick (off by default)'],
        ['done', 'Setup: preset q400, m = one motor at a time, e = both ESCs together'],
        ['sim',  'Everything from the Cessna: Manual / Level / Cruise, Return home, link-loss glide, flight recorder'],
        ['planned', 'Noticing a stopped motor needs a current or speed sensor: not built'],
        ['hw',   'Bench check of both motors and all surfaces'],
      ] },
    { name: 'Transmitter + receiver', sub: 'rc-link-new, targets tx and rx_ppm · the same for every aircraft', links: [['Transmitter schematic', 'schematic.html?example=hxtx'], ['Receiver schematic', 'schematic.html?example=hxrx']],
      features: [
        ['done', 'Nothing new to build: only a new model number (M3)'],
        ['sim',  'Link lost: flies home and circles, then glides down with the motors off'],
        ['hw',   'Range walk with both motors running'],
      ] },
  ];
  const ROAD = [
    ['sim',  '30 Dec', 'Twin-engine flight controller', 'Second motor, automatic rudder, preset q400: flown in the simulator'],
    ['done', '30 Dec', 'Build manual, schematic, cut plans', 'This page'],
    ['hw',   'First', 'Fly the Cessna', 'The Q400 is the second plane'],
    ['hw',   'Then', 'Airframe', 'Light board, spar, wing load test at 3 g'],
    ['hw',   '', 'Twin bench checks (props off)', 'Calibration, places, directions, one-motor test, 5 V under load'],
    ['hw',   '', 'Weight, balance, thrust', 'Under 1.4 kg, 48 mm, both motors alike'],
    ['hw',   '', 'First flight', 'Level mode, calm air, long runway'],
  ];

  function system(svg, { node, arrow, el }) {
    const app = node(svg, 360, 14, 220, 84, 'Companion app', ['Live instruments, telemetry, Sim'], 'sim', { tag: 'TX (Bluetooth)' });
    const tx = node(svg, 10, 142, 205, 134, 'Transmitter', ['ESP32 + nRF24 PA+LNA', 'Same TX for every aircraft', 'Model number M3', '4×AA (4.8–6 V)'], 'sim');
    const rx = node(svg, 335, 142, 190, 134, 'Receiver', ['Arduino Nano (rx_ppm)', 'Same as every aircraft', 'Alarm + status light'], 'done');
    const fc = node(svg, 610, 142, 190, 134, 'Flight controller', ['ESP32 · plane-new fc', 'twin = 1 (preset q400)', 'Level / Cruise / RTH'], 'sim');
    const le = node(svg, 868, 62, 124, 88, 'Left motor', ['ESC · GPIO 27', 'clockwise'], 'hw', { tag: 'To build' });
    const re = node(svg, 868, 162, 124, 88, 'Right motor', ['ESC · GPIO 19', 'counter-clockw.'], 'hw', { tag: 'To build' });
    const sv = node(svg, 868, 262, 124, 72, '5 servos', ['GPIO 25, 26, 23'], 'hw', { tag: 'To build' });
    arrow(svg, tx.x + tx.w, tx.cy - 18, rx.x, rx.cy - 18, ['2.4 GHz · 100/s']);
    arrow(svg, rx.x, rx.cy + 20, tx.x + tx.w, tx.cy + 20, ['link + telemetry'], { dy: 22 });
    arrow(svg, rx.x + rx.w, rx.cy - 18, fc.x, fc.cy - 18, 'PPM');
    arrow(svg, fc.x, fc.cy + 20, rx.x + rx.w, rx.cy + 20, 'telemetry', { dy: 22 });
    for (const n of [le, re, sv]) arrow(svg, fc.x + fc.w, fc.cy + (n.cy - fc.cy) * 0.35, n.x, n.cy, '');
    arrow(svg, tx.cx, tx.y, app.x, app.cy, 'Bluetooth', { dx: -30, dy: -6 });
    [['IMU', 'MPU-6500/6050', 'required'], ['Barometer', 'BMP280', 'optional'], ['GPS', 'NEO-6M', 'optional'], ['Battery sense', '33k / 10k + 100nF', 'optional'], ['Buzzer + light', '13 · 32/33', 'optional']].forEach(([t, l, req], i) => {
      const n = node(svg, 224 + i * 131, 340, 124, 84, t, [l], i === 4 ? 'done' : 'sim', { optional: req === 'optional', tag: req === 'required' ? 'Required' : 'Optional' });
      el(svg, 'line', { x1: n.cx, y1: n.y, x2: fc.x + 25 + i * 32, y2: fc.y + fc.h, class: `dg-edge thin${req === 'optional' ? ' dashed' : ''}` });
    });
    el(svg, 'text', { x: 14, y: 372, class: 'dg-note' }, 'New for the twin: only the');
    el(svg, 'text', { x: 14, y: 390, class: 'dg-note' }, 'right motor on GPIO 19.');
  }

  function map(mm, el) {
    const Y = '#f1ab15';
    el(mm, 'path', { d: 'M160,24 C151,30 149,44 149,60 L149,222 L156,274 L164,274 L171,222 L171,60 C171,44 169,30 160,24 Z', class: 'mm-body' });
    el(mm, 'path', { d: 'M16,120 L16,130 L108,140 L212,140 L304,130 L304,120 L212,110 L108,110 Z', class: 'mm-body' });
    for (const [x0, x1, t] of [[22, 66, 'a'], [254, 298, 'b']]) el(mm, 'path', { d: t === 'a' ? `M${x0},124 L${x1},128 L${x1},135.5 L${x0},130.7 Z` : `M${x0},128 L${x1},124 L${x1},130.7 L${x0},135.5 Z`, fill: Y });
    for (const [x, dir, num, pin] of [[111, 'cw', 'L', 27], [209, 'ccw', 'R', 19]]) {
      el(mm, 'rect', { x: x - 7, y: 90, width: 14, height: 74, rx: 6, class: 'mm-body' });
      el(mm, 'line', { x1: x - 28, y1: 86, x2: x + 28, y2: 86, stroke: Y, 'stroke-width': 4, 'stroke-linecap': 'round' });
      // turning direction seen from behind = over the top toward the right (cw) or left (ccw)
      const s = dir === 'cw' ? 1 : -1;
      el(mm, 'path', { d: `M${x - s * 22},76 Q${x},58 ${x + s * 20},74`, class: 'mm-spin', 'marker-end': 'url(#arrowM)' });
      el(mm, 'text', { x: num === 'L' ? 70 : 250, y: 46, class: 'mm-label', 'text-anchor': 'middle' }, `${num === 'L' ? 'LEFT' : 'RIGHT'} (GPIO ${pin})`);
      el(mm, 'text', { x: num === 'L' ? 62 : 258, y: 60, class: 'mm-dir', 'text-anchor': 'middle' }, dir === 'cw' ? 'clockwise' : 'counter-clockwise');
    }
    el(mm, 'circle', { cx: 160, cy: 119, r: 5.5, fill: '#34d399' });
    el(mm, 'text', { x: 160, y: 154, class: 'mm-dir', 'text-anchor': 'middle' }, 'CG 27 %');
    el(mm, 'path', { d: 'M126,256 L160,250 L194,256 L194,264 L126,264 Z', class: 'mm-body' });
    el(mm, 'rect', { x: 126, y: 264, width: 68, height: 6, rx: 2, fill: Y });
    el(mm, 'rect', { x: 157.5, y: 252, width: 5, height: 28, rx: 2, fill: '#fff' });
    el(mm, 'text', { x: 50, y: 154, class: 'mm-dir', 'text-anchor': 'middle' }, 'L AIL (25)');
    el(mm, 'text', { x: 270, y: 154, class: 'mm-dir', 'text-anchor': 'middle' }, 'R AIL (25)');
    el(mm, 'text', { x: 60, y: 266, class: 'mm-dir', 'text-anchor': 'middle' }, 'ELEVATOR (26)');
    el(mm, 'text', { x: 258, y: 266, class: 'mm-dir', 'text-anchor': 'middle' }, 'RUDDER (23)');
    el(mm, 'text', { x: 160, y: 14, class: 'mm-dir', 'text-anchor': 'middle' }, 'NOSE WHEEL (23)');
    el(mm, 'text', { x: 160, y: 294, class: 'mm-dir', 'text-anchor': 'middle' }, 'Arrows: turning as seen from behind');
  }

  function power(pv, { box, wire, tag, el }) {
    wire([[132, 72], [160, 72]], 'hi'); wire([[222, 72], [262, 72]], 'hi');
    wire([[262, 72], [262, 52], [470, 52]], 'hi'); wire([[262, 72], [262, 142], [470, 142]], 'hi'); wire([[262, 142], [262, 214]], 'hi');
    el(pv, 'circle', { cx: 262, cy: 72, r: 4.5, class: 'pw-node' }); el(pv, 'circle', { cx: 262, cy: 142, r: 4.5, class: 'pw-node' });
    tag(274, 100, 'Y-harness');
    for (const [y, side, pin, spin] of [[20, 'Left', 27, 'CW'], [110, 'Right', 19, 'CCW']]) {
      for (const d of [22, 32, 42]) wire([[620, y + d], [664, y + d]], 'motor');
      box(470, y, 150, 66, `${side} ESC 30A`, [`signal: GPIO ${pin}`, 'red 5 V wire OUT'], 'esc');
      el(pv, 'circle', { cx: 690, cy: y + 32, r: 27, class: 'pw-motor' });
      el(pv, 'text', { x: 690, y: y + 37, class: 'pw-mnum', 'text-anchor': 'middle' }, spin);
    }
    box(14, 40, 118, 64, 'LiPo 3S', ['3300 mAh'], 'bat'); box(160, 52, 62, 40, 'XT60', null);
    box(190, 214, 164, 66, 'Power module', ['5.3 V / 3 A', 'the ONLY 5 V supply'], 'pm');
    wire([[354, 247], [410, 247]], 'v5'); wire([[410, 247], [410, 224], [470, 224]], 'v5'); wire([[410, 247], [410, 334], [470, 334]], 'v5'); wire([[410, 312], [160, 312], [160, 330]], 'v5');
    el(pv, 'circle', { cx: 410, cy: 247, r: 4, class: 'pw-node v5' }); el(pv, 'circle', { cx: 410, cy: 312, r: 4, class: 'pw-node v5' });
    tag(362, 238, '5.3 V', 'v5');
    box(470, 194, 260, 66, 'Flight controller', ['ESP32 VIN'], 'fc');
    box(470, 296, 260, 80, '5 servos (9 g)', ['ailerons 25 · elevator 26', 'rudder + nose wheel 23'], 'sens');
    box(40, 330, 230, 44, 'Receiver (Nano 5V)', null, 'rx');
    tag(14, 394, 'All grounds joined. Never two 5 V supplies.', 'note');
  }

  HX_PROJECTS.q400 = {
    id: 'q400', PARTS: HX_BOM.PROJECT.q400.map(HX_PROJECTS.groupOf), STEPS, WIRING, SETTINGS, TROUBLE,
    page: { DEVICES, ROAD, wing: true, firmware: '3 / 3', crafts: [['hxq400', 'Q400']], craftTitle: 'Dash 8 Q400',
      buy: [{ title: 'Radio link: transmitter + receiver', keys: ['tx', 'rx', 'shared'] }, { title: 'Q400 airframe, motors, power', keys: ['q400'] }, { title: 'Flight controller (the same as the Cessna\'s)', keys: ['pfc'] }, { title: 'Tools', keys: ['tools'] }],
      system, map, power },
  };
})();

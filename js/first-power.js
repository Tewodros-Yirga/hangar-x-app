// First power-up (Settings -> Bench (USB) -> First power-up…): takes a new set of boards from
// "program uploaded" to "ready for the arm test", one step at a time. It reads what each
// board says over USB and ticks a step only when that proves it ("Checked"). Steps no wire can
// prove are ticked by hand ("You confirmed it"). It never spins a motor by itself.
// The texts it waits for are the firmware's own (tools/check-parts.mjs compares them).
window.FirstPower = (() => {
  const KEY = 'hangarx.firstPower';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const store = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { UI.toast('Couldn\'t save your progress: storage is full'); } };
  const mark = (id, how) => { const s = load(); s.done = { ...s.done, [id]: how }; store(s); };
  const CANCEL = new Error('cancelled');
  const plane = () => load().craft === 'plane';
  const fcName = () => plane() ? 'plane flight controller' : 'quad flight controller';
  const thing = () => plane() ? 'plane' : 'quad';

  // ---------- What the lines mean ----------
  // "HX,roll,pitch,throttle,yaw,arm,mode,aux,failsafe,quality": the transmitter's live stream (r)
  const stream = l => { const m = /^HX,(\d+),(\d+),(\d+),(\d+),(\d+),(\d+),(\d+),(\d),(\d+)$/.exec(l.trim()); return m && { roll: +m[1], pitch: +m[2], thr: +m[3], yaw: +m[4], arm: +m[5], mode: +m[6], aux: +m[7] }; };
  // "model 0  disarmed  link  98%  thr ...  | rx quality  99%": its status line, once a second
  const status = l => { const m = /model (\d)\s.*link\s+(\d+)%( WEAK| LOST)?\s+thr/.exec(l); if (!m) return null; const q = /rx quality\s+(\d+)%(\s+FAILSAFE)?/.exec(l);
    return { cal: !l.includes('[NOT CALIBRATED]'), link: +m[2], lost: m[3] === ' LOST', rx: q ? +q[1] : 0, fs: !!(q && q[2]) }; };
  const RANGE = 'Stick at its end already? This aircraft\'s stick range is below 100 %: set it to 100 % for this test (Settings → Transmitter).';
  // Eight numbers = the flight controller's receiver view (r): ... status > 1700 = link lost
  const channels = l => { const m = /^\s*(\d{3,4})\s+(\d{3,4})\s+(\d{3,4})\s+(\d{3,4})\s+(\d{3,4})\s+(\d{3,4})\s+(\d{3,4})\s+(\d{3,4})(\s|$)/.exec(l); return m && { roll: +m[1], pitch: +m[2], thr: +m[3], yaw: +m[4], lost: +m[8] > 1700 }; };
  const angles = l => { const m = /roll\s+(-?[\d.]+)\s+pitch\s+(-?[\d.]+)/.exec(l); return m && !/link/.test(l) ? { roll: +m[1], pitch: +m[2] } : null; };

  const AXES = { roll: 'ROLL', pitch: 'PITCH', thr: 'THROTTLE', yaw: 'YAW' };
  const PUSH = [['thr', 1, 'Push the THROTTLE (left stick) all the way UP.'], ['yaw', 1, 'Throttle back DOWN. Push YAW (left stick) all the way RIGHT.'],
    ['pitch', 1, 'Pull PITCH (right stick) all the way DOWN, towards you.'], ['roll', 1, 'Push ROLL (right stick) all the way RIGHT.']];

  // ---------- The steps ----------
  // run(c): c.say(text) shows the instruction, c.see(fn, seconds) waits until fn(line) returns
  // something, c.type(text) sends a command. Returning a text = checked; throwing = what's wrong.
  const program = (id, name) => ({ upload: id, run: async c => {
    c.say('Asking the board who it is…'); c.type('version');
    const h = await c.see(l => Uploader.readHello(l + '\n'), 5, `The board didn't answer. Upload the ${name} program first.`);
    if (h.protocol !== Uploader.PROTOCOL) throw new Error(`This board has an older program (radio language ${h.protocol}, needed: ${Uploader.PROTOCOL}). Upload the new one.`);
    return `The ${h.name} runs version ${h.version}.`;
  } });
  const watchSticks = async (c, read, from, to) => c.see(l => { const s = read(l); if (s) c.sticks(s, from); return s && to(s); }, 120);

  const STEPS = [
    { id: 'tx-up', b: 'tx', g: 'Transmitter', t: 'Program on the transmitter', safe: ['Power switch OFF: the USB cable powers it.'],
      todo: 'Upload the Transmitter program, then connect it here and check.', ...program('tx', 'Transmitter') },
    { id: 'tx-cal', b: 'tx', g: 'Transmitter', t: 'Calibrate the sticks', safe: ['ARM switch off. The aircraft has no power.'],
      todo: 'The transmitter learns where each stick\'s middle and ends are. Three short steps, each ended with the BOOT button on the ESP32.',
      run: async c => {
        c.say('Hold the BOOT button on the ESP32 for 2 seconds, then let go.');
        const TELL = { 1: 'Let the sticks rest in the middle, THROTTLE at the bottom. Press BOOT.', 3: 'Left stick in its TOP-RIGHT corner, right stick in its BOTTOM-RIGHT corner. Hold them there and press BOOT.' };
        let bad = '';
        await c.see(l => {
          const step = /^([123])\/3 /.exec(l); if (step && TELL[step[1]]) c.say(TELL[step[1]]);
          const range = [...l.matchAll(/(\w+) (\d+)-(\d+)  /g)];
          if (range.length === 4 || (step && step[1] === '2')) {
            const left = range.filter(m => m[3] - m[2] < 1500).map(m => m[1].toUpperCase());
            c.say(range.length && !left.length ? 'All four sticks moved. Go round the corners once more, then press BOOT.' : `Move both sticks to all their corners a few times.${range.length ? ` Still to do: ${left.join(', ')}.` : ''}`);
          }
          const m = /Calibration (REJECTED|ABORTED)[: (]+(.*?)\)?\.?(?: Kept.*)?$/.exec(l); if (m) { bad = m[2]; return true; }
          if (/NOT SAVED/.test(l)) { bad = 'the ESP32 couldn\'t save it. Press EN and try again'; return true; }
          return /^Calibration saved/.test(l);
        }, 240, 'Nothing happened. Hold BOOT for a full 2 seconds with the ARM switch off.');
        if (bad) throw new Error(`Not accepted: ${bad}. Nothing was changed. Press Start and do it again.`);
        return 'Saved in the transmitter.';
      } },
    { id: 'tx-dir', b: 'tx', g: 'Transmitter', t: 'Stick directions', safe: ['ARM switch off.'], todo: 'Push one stick at a time and watch the picture: the dot must follow your hand.',
      run: async c => {
        const s = await c.see(status, 5, 'No status from the transmitter. Press its EN button and try again.');
        if (!s.cal) throw new Error('The sticks aren\'t calibrated yet: do the step before this one first.');
        c.live('r', 'x'); c.say('Let both sticks go, THROTTLE at the bottom.');
        await watchSticks(c, stream, null, s => {
          const off = ['roll', 'pitch', 'yaw'].filter(k => Math.abs(s[k] - 1500) > 60);
          c.hint(s.thr > 1100 ? 'The throttle isn\'t at the bottom.' : off.length ? `${off.map(k => AXES[k]).join(' and ')} should rest at 1500. If you aren't touching it, calibrate again.` : '');
          return s.thr <= 1100 && !off.length;
        });
        for (const [axis, dir, text] of PUSH) {
          c.say(text);
          await watchSticks(c, stream, axis, s => {
            const wrong = Object.keys(AXES).find(k => k !== axis && (k === 'thr' ? s.thr > 1850 && axis !== 'yaw' : Math.abs(s[k] - 1500) > 400));
            const back = axis !== 'thr' && s[axis] < 1150;
            c.hint(back ? `${AXES[axis]} goes the wrong way. Pushed the other way? If not, calibrate again (step 3 of it sets the direction).`
              : wrong && s[axis] < 1850 ? `That moves ${AXES[wrong]}. Wrong stick, or its middle wire is on the wrong pin.`
              : axis !== 'thr' && s[axis] > 1720 ? RANGE : '');
            return s[axis] > 1900;
          });
          c.hint('');
        }
        return 'All four sticks go the right way.';
      } },
    { id: 'tx-sw', b: 'tx', g: 'Transmitter', t: 'Switches and the arm lock', safe: ['Receiver and aircraft OFF: you will switch ARM on.'], todo: 'Every switch position, and proof that it refuses to arm with the throttle up.',
      run: async c => {
        c.say('Checking that no aircraft is listening…');
        await c.see(l => { const s = status(l); if (!s) return; if (s.link > 0 && !s.lost) { c.say('A receiver is answering. Switch the receiver and the aircraft OFF first.'); return; } return true; }, 120);
        c.live('r', 'x');
        const pos = v => v < 1300 ? 'middle' : v > 1700 ? 'hi' : 'mid';
        const want = async (text, ok, names) => { c.say(text); await c.see(l => { const s = stream(l); if (!s) return; if (ok(s)) return true; c.hint(names ? names(s) : ''); }, 120); c.hint(''); };
        const MODE = { middle: 'MODE reads: middle.', hi: 'MODE reads: up.', mid: 'MODE reads: down.' }, AUX = { middle: 'AUX reads: middle.', hi: 'AUX reads: down.', mid: 'AUX reads: up.' };
        await want('ARM off, THROTTLE down, MODE and AUX in the MIDDLE.', s => s.arm < 1300 && s.thr < 1100 && s.mode < 1300 && s.aux < 1300, s => s.arm > 1300 ? 'ARM is on.' : s.thr >= 1100 ? 'The throttle is up.' : `${MODE[pos(s.mode)]} ${AUX[pos(s.aux)]}`);
        for (const [text, key, p] of [['MODE switch UP.', 'mode', 'hi'], ['MODE switch DOWN.', 'mode', 'mid'], ['MODE back to the MIDDLE.', 'mode', 'middle'],
          ['AUX switch UP.', 'aux', 'mid'], ['AUX switch DOWN.', 'aux', 'hi'], ['AUX back to the MIDDLE.', 'aux', 'middle']])
          await want(text, s => pos(s[key]) === p, s => (key === 'mode' ? MODE : AUX)[pos(s[key])] + (pos(s[key]) !== 'middle' ? ' Other way round? Swap the switch\'s two outer wires.' : ''));
        await want('Now the arm lock. THROTTLE to the middle or higher.', s => s.thr > 1400);
        c.say('Leave the throttle up and switch ARM ON. It must refuse, with a sound.');
        const r = await c.see(l => { if (/^ARM BLOCKED/.test(l)) return l; const s = stream(l); if (s && s.arm > 1700) return 'ARMED'; }, 120);
        if (r === 'ARMED') throw new Error('It ARMED with the throttle up. Don\'t fly this transmitter: switch ARM off, calibrate again and repeat this step.');
        await want('It refused: right. Now ARM off and THROTTLE down.', s => s.arm < 1300 && s.thr < 1100);
        await c.pause(700);
        c.say('Switch ARM ON. Now it may arm.');
        await c.see(l => { const m = /^ARM BLOCKED: (.*?)\. Switch/.exec(l); if (m) c.hint(`Refused: ${m[1]}. Switch ARM off, fix it, and on again.`); const s = stream(l); return s && s.arm > 1700; }, 180);
        await want('Armed. Switch ARM OFF again.', s => s.arm < 1300);
        return 'All switches work, and it won\'t arm with the throttle up.';
      } },

    { id: 'rx-up', b: '', g: 'Receiver', t: 'Program on the receiver', hand: 'It\'s uploaded', upload: 'rx_ppm', safe: ['Nothing on D0 and D1 of the Nano while uploading.'],
      todo: 'Upload the Receiver program to the Nano. The uploader hears it start and ticks this step for you.' },
    { id: 'bind', b: 'tx', g: 'Receiver', t: 'Bind receiver and transmitter', safe: [() => `Aircraft: ${plane() ? 'propeller' : 'props'} off.`, 'Antennas screwed on, 20 cm to 1 m apart.'],
      todo: 'The receiver learns to obey only your transmitter. First: receiver off, a wire from A5 to GND, receiver on (its light shows it is waiting). Then press Start.',
      run: async c => {
        c.type('b'); c.say('Binding… keep them close together. This takes up to 20 seconds.');
        const r = await c.see(l => /^BOUND:|^Bind: no receiver|^Can't bind|reflash both/.test(l) && l, 30, 'The transmitter didn\'t start binding. Is ARM off?');
        if (/reflash/.test(r)) throw new Error('The receiver has another version. Upload the new program to both.');
        if (!/^BOUND/.test(r)) throw new Error(/^Can't/.test(r) ? r : 'No receiver answered. Was the A5–GND wire in BEFORE it got power? Is its antenna on?');
        return r.replace(/^BOUND: /, 'Bound: ');
      } },
    { id: 'link', b: 'tx', g: 'Receiver', t: 'Radio link', safe: ['REMOVE the A5–GND wire, then switch the receiver off and on.'], todo: 'The link must stay good for 5 seconds, in both directions.',
      run: async c => {
        let good = 0;
        await c.see(l => { const s = status(l); if (!s) return; good = s.link >= 90 && s.rx >= 90 && !s.lost ? good + 1 : 0;
          c.say(good ? `Good link: ${good} of 5 seconds.` : 'Waiting for the receiver…'); c.hint(`Transmitter hears ${s.link} %, receiver hears ${s.rx} %.`); return good >= 5; }, 90,
        'No steady link. Both antennas on? 100 µF at both radios? Is the A5 wire removed, and the receiver restarted?');
        return 'Over 90 % both ways for 5 seconds.';
      } },

    { id: 'fc-up', b: 'fc', g: 'Flight controller', t: 'Program on the flight controller', safe: [() => plane() ? 'PROPELLER OFF.' : 'PROPS OFF.', 'Flight battery unplugged.'],
      todo: () => `Move the USB cable to the flight controller. Upload the ${plane() ? 'Plane' : 'Quad'} flight controller program, then connect and check.`, upload: () => plane() ? 'fc-plane' : 'fc-quad', run: c => program('', fcName()).run(c) },
    { id: 'fc-parts', b: 'fc', g: 'Flight controller', t: 'Sensors found', safe: [() => plane() ? 'PROPELLER OFF.' : 'PROPS OFF.'], todo: 'It lists what it found. Only the motion sensor is a must; compare the rest with what you soldered.',
      run: async c => {
        c.type('s'); c.say('Reading…');
        const got = [];
        await c.see(l => { got.push(l); return plane() ? /^receiver /.test(l) : /^loop timing/.test(l); }, 6, 'No answer. Is it still starting? Wait for its ready beep and try again.');
        const all = got.join('\n'), has = [];
        if (!/IMU (\(required\) : )?ok/.test(all)) throw new Error('The motion sensor (MPU-6050) doesn\'t answer: check 3V3, GND, SDA → GPIO 21, SCL → GPIO 22.');
        const part = (name, yes) => has.push(`${name}: ${yes ? 'found' : 'not found'}`);
        if (plane()) { part('Barometer', /baro ok/.test(all)); part('GPS', !/GPS -- /.test(all)); part('Battery sensor', !/battery -- /.test(all)); }
        else { part('Barometer', /barometer\s+: ok/.test(all)); part('GPS', !/GPS\s+: not fitted/.test(all)); part('Compass', !/compass\s+: not fitted/.test(all)); part('Battery sensor', /battery\s+: [\d.]+ V \(/.test(all)); }
        const s = load(); s.compass = /compass\s+: (NOT )?calibrated/.test(all); store(s);
        return `Motion sensor: good. ${has.join(' · ')}.${has.includes('Battery sensor: not found') ? ' (The battery only shows when it is plugged in.)' : ''}`;
      } },
    { id: 'fc-mount', b: 'fc', g: 'Flight controller', t: 'How the sensor is mounted', safe: [() => plane() ? 'PROPELLER OFF.' : 'PROPS OFF.', 'Flight battery unplugged.'], todo: () => `Three still poses teach it which way is up, forward and left. Have a flat table ready for the ${thing()}.`,
      run: async c => {
        const POSE = { 1: () => plane() ? 'Stand the plane level.' : 'Stand the quad on the flat table.', 2: () => 'Lift the NOSE about 40°, tail stays down.', 3: () => plane() ? 'Level again, then lift the LEFT wing about 40°.' : 'Flat again, then lift the LEFT side about 40°.' };
        c.type('o'); c.say('Starting…'); let pose = 0, moved = false;
        const r = await c.see(l => {
          const p = /^([123])\/3 /.exec(l); if (p) { pose = +p[1]; c.say(`${pose} of 3: ${POSE[pose]()} Hold it still and press the button.${moved ? ' (It moved last time.)' : ''}`); c.press('It\'s still: measure', () => { c.say('Measuring… don\'t move.'); c.type(''); }); moved = false; }
          if (/^It moved/.test(l)) moved = true;
          return /^(Saved|NOT saved|cancelled)/.test(l) && l;
        }, 420, 'No answer from the flight controller.');
        if (!/^Saved/.test(r)) throw new Error(/^NOT/.test(r) ? `${r.replace(/ Try o again\.?/, '')} Press Start and do the three poses again.` : 'Stopped. Nothing was saved.');
        return 'Saved in the flight controller.';
      }, stop: 'x' },
    { id: 'fc-level', b: 'fc', g: 'Flight controller', t: 'Level', safe: [() => plane() ? 'PROPELLER OFF.' : 'PROPS OFF.'], todo: () => `The ${thing()} stands exactly level. It remembers this as "level".`,
      run: async c => {
        c.say('Hold BOOT on the flight controller for 3 seconds, let go, and don\'t touch anything.');
        const r = await c.see(l => { if (/^Level calibration/.test(l)) c.say('Measuring… don\'t touch it.'); return /^(Level saved|REJECTED)/.test(l) && l; }, 90, 'Nothing happened. Hold BOOT between 2 and 5 seconds.');
        if (/^REJ/.test(r)) throw new Error(/upside/.test(r) && !plane() ? 'It thinks it\'s upside down: do the step before this one again.' : 'It isn\'t level enough. Use a flat table (check the mounting step too).');
        return r.replace(/^Level saved: /, 'Saved: ');
      } },
    { id: 'fc-tilt', b: 'fc', g: 'Flight controller', t: 'Tilt check', safe: [() => plane() ? 'PROPELLER OFF.' : 'PROPS OFF.'], todo: 'If this is wrong it flips at take-off, so the board has to prove it.',
      run: async c => {
        if (plane()) c.poll('i', 250); else c.live('i', 'x');
        for (const [axis, other, text, bad] of [['roll', 'pitch', 'Tilt it to the RIGHT: right side down, about 40°.', 'roll'], ['pitch', 'roll', 'Level again, then lift the NOSE about 40°.', 'pitch']]) {
          c.say(text); let wrong = 0, ok = 0;
          await c.see(l => {
            const a = angles(l); if (!a) return;
            ok = a[axis] > 25 && Math.abs(a[other]) < 20 ? ok + 1 : 0;
            wrong = a[axis] < -25 || Math.abs(a[other]) > 35 ? wrong + 1 : 0;
            c.hint(`Roll ${Math.round(a.roll)}°, pitch ${Math.round(a.pitch)}°.${wrong > 4 ? ` Are you sure you tilted it that way? Then ${bad} is wrong: do the mounting step again.` : ''}`);
            return ok >= 3;
          }, 150);
        }
        return 'Right side down and nose up both read correctly.';
      } },
    { id: 'fc-rx', b: 'fc', g: 'Flight controller', t: 'Sticks reach the flight controller', safe: [() => plane() ? 'PROPELLER OFF, flight battery unplugged.' : 'PROPS OFF, flight battery unplugged.', 'ARM off. Transmitter ON (its own batteries), receiver wired in.'], todo: 'The whole chain: stick, radio, receiver, wire, flight controller.',
      run: async c => {
        if (plane()) c.poll('r', 200); else c.live('r', 'x');
        c.say('Move both sticks to all their corners.'); const seen = {};
        await c.see(l => {
          if (/no PPM signal/.test(l)) { c.hint('No signal from the receiver: check D2 → 1 kΩ → GPIO 34 and the shared ground.'); return; }
          const s = channels(l); if (!s) return; c.sticks(s);
          if (s.lost) { c.hint('The receiver works but doesn\'t hear the transmitter. Is it on?'); return; }
          for (const k in AXES) { const r = seen[k] ||= [9999, 0]; r[0] = Math.min(r[0], s[k]); r[1] = Math.max(r[1], s[k]); }
          const left = Object.keys(AXES).filter(k => seen[k][0] > 1100 || seen[k][1] < 1900);
          c.hint(left.length ? `Still to do: ${left.map(k => AXES[k]).join(', ')}.${left.every(k => k !== 'thr' && seen[k][0] < 1280 && seen[k][1] > 1720) ? ` ${RANGE}` : ''}` : ''); return !left.length;
        }, 180);
        return 'All four sticks arrive with full travel.';
      } },
    { id: 'fc-loss', b: 'fc', g: 'Flight controller', t: 'It notices a lost link', safe: [() => plane() ? 'PROPELLER OFF, flight battery unplugged.' : 'PROPS OFF, flight battery unplugged.'], todo: () => `This is what makes it ${plane() ? 'come home' : 'land'} by itself when the radio fails.`,
      run: async c => {
        if (plane()) c.poll('r', 200); else c.live('r', 'x');
        const until = lost => c.see(l => { const s = channels(l); if (/no PPM signal/.test(l)) c.hint('No signal from the receiver at all: it must stay powered.'); else if (s) c.hint(''); return s && s.lost === lost; }, 120);
        c.say('Transmitter ON. Waiting for the link…'); await until(false);
        c.say('Now switch the TRANSMITTER OFF.'); await until(true);
        c.say('It noticed. Switch the transmitter back ON.'); await until(false);
        return 'Lost and found again, both noticed.';
      } },
    { id: 'fc-compass', b: 'fc', g: 'Flight controller', t: 'Compass', only: () => !plane() && load().compass, safe: ['PROPS OFF.', 'Away from steel, speakers and magnets.'], todo: 'Turn it slowly in every direction so the compass learns the magnetic field.',
      run: async c => {
        c.say('Hold BOOT for more than 5 seconds, then let go.');
        const r = await c.see(l => { if (/COMPASS CALIBRATION/.test(l)) c.say('Turn it slowly: a full circle flat, nose down, nose up, on each side, upside down. Then press BOOT.'); return /^(Saved\. Offsets|REJECTED|No compass)/.test(l) && l; }, 180, 'Nothing happened. Hold BOOT longer than 5 seconds.');
        if (!/^Saved/.test(r)) throw new Error(/^No/.test(r) ? r : 'It wasn\'t turned in every direction. Start again and take your time.');
        return 'Saved. Turn the nose north and compare with your phone.';
      } },
    { id: 'fc-esc', b: 'fc', g: 'Flight controller', t: () => plane() ? 'ESC' : 'ESCs and motors', hand: 'Done, it\'s right', safe: [() => plane() ? 'PROPELLER OFF. Really off.' : 'PROPS OFF. All four, really off.'],
      todo: () => plane() ? 'Close this guide. In Bench: "ESC cal (e)" and follow the terminal. The motor must start smoothly afterwards.'
        : 'Close this guide. In Bench: "ESC cal (e)", then "Motor test (m)". Motor 1 = front right, 2 = rear right, 3 = rear left, 4 = front left. 1 and 3 turn counterclockwise, 2 and 4 clockwise.' },
    { id: 'fc-surf', b: 'fc', g: 'Flight controller', t: 'Control surfaces', only: plane, safe: ['PROPELLER OFF, flight battery plugged in.'], todo: 'Each surface moves once. You say if it went the right way; if not, it is reversed and saved.',
      run: async c => {
        c.type('t'); c.say('Starting…');
        const r = await c.see(l => { const m = /^(\w+): does (.*?)\s+y = yes/.exec(l); if (m) { c.say(`${m[1].toUpperCase()}: does ${m[2]}`); c.press('Yes', () => c.type('y')); c.press('No, reverse it', () => c.type('n'), true); } return /^(Done|stopped)/.test(l) && l; }, 280);
        if (/^stopped/.test(r)) throw new Error('Stopped before the last surface.');
        return 'All surfaces move the right way.';
      }, stop: 'x' },
  ];
  const val = v => typeof v === 'function' ? v() : v;
  const list = () => STEPS.filter(s => !s.only || s.only());

  // ---------- The screen ----------
  function open(at) {
    if (document.querySelector('.fp-card')) return;
    let api, head, card, all, cur = null, job = null, err = '';
    const first = () => list().find(s => !(load().done || {})[s.id]) || null;
    const right = s => { const w = window.Bench && Bench.linked() && Bench.who(); return !!w && (s.b === 'tx' ? w.id === 'tx' : w.id === (plane() ? 'fc-plane' : 'fc-quad')); };

    function stop() { if (job) { const j = job; job = null; j.end(); } }

    // One running check. Every wait listens to the board's lines and ends when the step is left.
    function start(s, say, hint, keys, pic) {
      const waits = new Set(); let ended = false, timer = 0, closeLive = '';
      const c = {
        say: t => { say.textContent = t; keys.textContent = ''; }, hint: t => { if (hint.textContent !== t) hint.textContent = t; }, type: t => Bench.quiet(t),
        press: (label, fn, second) => { const b = el('button', 'btn' + (second ? '' : ' primary'), label); b.type = 'button'; b.onclick = () => { keys.textContent = ''; fn(); }; keys.append(b); },
        live: (on, off) => { closeLive = off; Bench.quiet(on); }, poll: (t, ms) => { timer = setInterval(() => Bench.quiet(t), ms); },
        pause: ms => new Promise((r, x) => { const w = { drop: x }; waits.add(w); setTimeout(() => { waits.delete(w); ended ? x(CANCEL) : r(); }, ms); }),
        sticks: (v, axis) => drawSticks(pic, v, axis),
        see: (fn, seconds, why) => new Promise((resolve, reject) => {
          const w = { drop: e => { clearTimeout(t); waits.delete(w); reject(e); }, line: l => { let r; try { r = fn(l); } catch (e) { return w.drop(e); } if (r) { clearTimeout(t); waits.delete(w); resolve(r); } } };
          const t = setTimeout(() => w.drop(new Error(why || 'That took too long. Press Start to try again.')), seconds * 1000);
          waits.add(w);
        }),
      };
      const onLine = e => { for (const w of [...waits]) if (w.line) w.line(e.detail); };
      addEventListener('bench-line', onLine);
      const clean = () => { if (ended) return; ended = true; clearInterval(timer); removeEventListener('bench-line', onLine); if (closeLive && Bench.linked()) Bench.quiet(closeLive); };
      const me = { end: (e = CANCEL) => { if (!closeLive && s.stop && !ended) closeLive = s.stop; clean(); for (const w of [...waits]) w.drop(e); } };
      job = me;
      s.run(c).then(text => { clean(); if (job !== me) return; job = null; mark(s.id, { ok: 1, why: text }); show(s, ''); },
        e => { clean(); if (job !== me) return; job = null; show(s, e.message); });
    }

    function drawSticks(box, v, axis) {
      if (!box.firstChild) box.innerHTML = [0, 1].map(i => `<svg viewBox="0 0 100 100" role="img" aria-label="${i ? 'Right' : 'Left'} stick"><rect x="6" y="6" width="88" height="88" rx="14"/><path d="M50 12V88M12 50H88"/><circle class="goal" r="12"/><circle class="dot" r="8"/></svg>`).join('');
      const p = us => 14 + Math.max(0, Math.min(1, (us - 1000) / 1000)) * 72, [l, r] = box.children;
      const put = (svg, x, y, goal) => { const d = svg.querySelector('.dot'), g = svg.querySelector('.goal'); d.setAttribute('cx', x); d.setAttribute('cy', y); g.style.display = goal ? '' : 'none'; if (goal) { g.setAttribute('cx', goal[0]); g.setAttribute('cy', goal[1]); } };
      put(l, p(v.yaw), 100 - p(v.thr), axis === 'thr' ? [50, 14] : axis === 'yaw' ? [86, 86] : null);
      put(r, p(v.roll), p(v.pitch), axis === 'pitch' ? [50, 86] : axis === 'roll' ? [86, 50] : null);      // (pitch pulled towards you = 2000 = down)
    }

    function show(s, error) {
      stop(); cur = s; err = error; card.textContent = '';
      const steps = list(), done = load().done || {}, n = steps.filter(x => done[x.id]).length;
      head.querySelector('.fp-count').textContent = `${n} of ${steps.length} done`;
      head.querySelector('.fp-bar i').style.width = `${n / steps.length * 100}%`;
      if (!s) {
        card.append(el('p', 'fp-kick', 'All steps done'), el('h3', '', 'Ready for the arm test'),
          el('p', '', `Still with the ${plane() ? 'propeller' : 'props'} OFF: plug in the flight battery, arm, and switch the transmitter off once. Then follow "First flights" in the build manual.`));
        const a = el('a', 'btn primary', 'Open the build manual'); a.href = `project-${plane() ? 'c' : 'q'}.html#steps`; card.append(a); draw(); return;
      }
      const d = done[s.id], i = steps.indexOf(s);
      card.append(el('p', 'fp-kick', `Step ${i + 1} of ${steps.length} · ${s.g}`), el('h3', '', val(s.t)), el('p', '', val(s.todo)));
      const safe = el('ul', 'up-before'); for (const x of s.safe) safe.append(el('li', '', val(x))); card.append(safe);
      const say = el('p', 'fp-say'), hint = el('p', 'fp-hint'), keys = el('div', 'btn-row'), pic = el('div', 'fp-sticks'), row = el('div', 'btn-row');
      say.setAttribute('aria-live', 'polite');
      if (error) { say.textContent = error; say.classList.add('bad'); } else if (d) { say.textContent = `✓ ${d.ok ? 'Checked' : 'You confirmed it'}${d.why ? `: ${d.why}` : ''}`; say.classList.add('good'); }
      card.append(say, pic, hint, keys, row);
      const btn = (label, fn, main) => { const b = el('button', 'btn' + (main ? ' primary' : ''), label); b.type = 'button'; b.onclick = fn; row.append(b); return b; };
      const next = steps.slice(i + 1).find(x => !done[x.id]) || first();
      if (d && !error) btn('Next step', () => show(next && next !== s ? next : null, ''), true).focus({ preventScroll: true });
      if (s.run) {
        const ready = right(s), linked = Bench.linked();
        if (!ready && !(d && !error)) {
          if (!say.textContent) say.textContent = !Bench.supported ? 'This browser has no USB serial. Use Chrome or Edge on a computer.'
            : !linked ? `Plug the ${s.b === 'tx' ? 'transmitter' : fcName()} into this computer and connect.`
              : Bench.who() ? `This is the ${Bench.who().name}. This step needs the ${s.b === 'tx' ? 'transmitter' : fcName()}: disconnect and plug that one in.` : 'Waiting for the board to say who it is… Nothing? Its program may be missing: upload it.';
          btn(linked ? 'Disconnect' : 'Connect', () => (linked ? Bench.disconnect() : Bench.connect()), !linked).disabled = !Bench.supported;
        }
        if (ready) btn(d && !error ? 'Check again' : 'Start', () => { row.textContent = ''; say.className = 'fp-say do'; hint.textContent = ''; const x = el('button', 'btn', 'Stop'); x.type = 'button'; x.onclick = () => show(s, ''); row.append(x); start(s, say, hint, keys, pic); }, !(d && !error));
      }
      if (s.upload) btn('Upload firmware…', () => { api.close('upload'); });
      if (s.hand && !d) btn(s.hand, () => { mark(s.id, { ok: 0 }); show(s, ''); }, !s.run);
      else if (s.run && !d) { const b = btn('Skip', () => { if (next && next !== s) show(steps[i + 1] || null, ''); }); b.title = 'Leaves it open: you can come back'; if (i === steps.length - 1) b.hidden = true; }
      draw();
    }

    function draw() {
      const done = load().done || {}; all.textContent = ''; let g = '';
      for (const s of list()) {
        if (s.g !== g) { g = s.g; all.append(el('li', 'fp-g', g)); }
        const d = done[s.id], li = el('li'), b = el('button', 'fp-item' + (s === cur ? ' on' : '') + (d ? ' done' : '')); b.type = 'button';
        b.append(el('i', '', d ? '✓' : ''), el('span', '', val(s.t))); if (s === cur) b.setAttribute('aria-current', 'step'); b.onclick = () => show(s, ''); li.append(b); all.append(li);
      }
    }

    // The board came, went, or said its name: refresh the buttons, and end a check that lost its board
    const onState = () => { if (!card.isConnected) return; if (job) { if (!Bench.linked()) { const j = job, s = cur; job = null; j.end(); show(s, 'The USB connection was lost. Plug it in again, connect, and press Start.'); } return; } if (!Uploader.busy()) show(cur, err); };      // (what went wrong stays readable)

    UI.modal({ title: 'First power-up', side: 'center',
      build(a) {
        api = a; const wrap = el('div', 'fp'), main = el('div');
        head = el('div', 'fp-head'); const seg = el('div', 'seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Your aircraft');
        for (const [k, label] of [['quad', 'Quad'], ['plane', 'Plane']]) {
          const b = el('button', 'seg-btn', label); b.type = 'button'; b.setAttribute('aria-pressed', String(k === (load().craft || 'quad')));
          b.onclick = () => { const s = load(); if ((s.craft || 'quad') === k) return; s.craft = k; if (s.done) for (const id in s.done) if (id.startsWith('fc-')) delete s.done[id]; store(s);      // the transmitter and receiver steps count for every aircraft
            seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); show(first(), ''); };
          seg.append(b);
        }
        const bar = el('div', 'up-bar fp-bar'); bar.append(el('i')); head.append(seg, el('span', 'fp-count'), bar);
        card = el('div', 'fp-card'); all = el('ol', 'fp-list'); main.append(head, card); wrap.append(main, all); a.body.append(wrap);
        show(STEPS.find(s => s.id === at) || first(), '');
      },
      buttons: [{ label: 'Start over', onClick: async () => { if (await UI.confirm({ title: 'Start over?', message: 'Clears the ticks in this guide. Nothing on your boards changes.', confirmText: 'Clear' })) { const { craft } = load(); store({ craft }); show(first(), ''); } } },
        { label: 'Close', onClick: x => x.close(null) }],
    }).then(async r => {
      const back = cur && cur.id; stop(); removeEventListener('bench-state', onState);
      if (r === 'upload') { await Uploader.open(); open(back); }
    });
    addEventListener('bench-state', onState);
  }

  // The uploader heard a new program start: that step is proven
  addEventListener('hx-uploaded', e => { const s = STEPS.find(x => val(x.upload) === e.detail.id); if (s) mark(s.id, { ok: 1, why: `version ${e.detail.version} started after the upload.` }); });
  const btn = document.getElementById('bFirst'); if (btn) btn.onclick = () => open();
  return { open, STEPS, parse: { stream, status, channels, angles } };
})();

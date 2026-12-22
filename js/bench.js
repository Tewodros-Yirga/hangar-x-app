// Bench (USB): talks to the flight controller or the transmitter over USB with
// Web Serial (Chrome/Edge on a computer, Chrome on Android with a USB-OTG cable).
// It types the same setup-menu commands you'd type in a serial monitor, shows the
// replies, reads the tunable settings into a table, and fetches the blackbox:
// as a CSV file, or straight into the flight log for the replay and score.
// The boards ignore the setup menu while armed.
(() => {
  const $ = id => document.getElementById(id);
  const out = $('bOut');
  let port = null, writer = null, reading = false;
  let capture = null;
  let lineBuf = '';                                // { text, until, resolve, timer } while a command waits for its answer

  if (!('serial' in navigator)) {
    $('bHint').textContent = 'This browser has no USB serial (Web Serial). Use Chrome or Edge on a computer, or Chrome on Android with a USB-OTG cable.';
    $('bConnect').disabled = true;
  }

  function print(text) {
    out.textContent += text;
    if (out.textContent.length > 60000) out.textContent = out.textContent.slice(-40000);   // keep it light
    out.scrollTop = out.scrollHeight;
  }

  async function readLoop() {
    const decoder = new TextDecoderStream();
    port.readable.pipeTo(decoder.writable).catch(() => {});
    const reader = decoder.readable.getReader();
    reading = true;
    try {
      while (reading) {
        const { value, done } = await reader.read();
        if (done) break;
        print(value);
        // IMU live ("roll  12.3   pitch  -4.5 | ..."): the 3D quad mirrors the real one
        lineBuf += value;
        const lines = lineBuf.split('\n'); lineBuf = lines.pop();
        for (const l of lines) {
          const m = l.match(/roll\s+(-?[\d.]+)\s+pitch\s+(-?[\d.]+)/);
          if (m) dispatchEvent(new CustomEvent('bench-attitude', { detail: { roll: +m[1], pitch: +m[2], heading: 0 } }));
        }
        if (capture) {
          capture.text += value;
          if (capture.until.test(capture.text)) { clearTimeout(capture.timer); const c = capture; capture = null; c.resolve(c.text); }
        }
      }
    } catch (e) { print(`\n[read stopped: ${e.message}]\n`); }
    finally { reader.releaseLock(); }
  }

  async function connect() {
    try {
      port = await navigator.serial.requestPort();
      await port.open({ baudRate: 115200 });
      const enc = new TextEncoderStream();
      enc.readable.pipeTo(port.writable).catch(() => {});
      writer = enc.writable.getWriter();
      readLoop();
      $('bState').textContent = 'Connected';
      $('bConnect').textContent = 'Disconnect';
      print('[connected: press a button, or type h for help]\n');
    } catch (e) { if (e.name !== 'NotFoundError') UI.toast(`Couldn't connect: ${e.message}`, 4000); port = null; }
  }
  async function disconnect() {
    reading = false;
    try { await writer.close(); } catch { }
    try { await port.close(); } catch { }
    port = null; writer = null;
    $('bState').textContent = 'Not connected';
    $('bConnect').textContent = 'Connect a board…';
  }
  $('bConnect').onclick = () => (port ? disconnect() : connect());
  navigator.serial && navigator.serial.addEventListener('disconnect', () => { if (port) disconnect(); });

  async function send(line) {
    if (!writer) { UI.toast('Connect a board first'); return false; }
    print(`> ${line}\n`);
    await writer.write(line + '\n');
    return true;
  }
  // Sends a command and waits for its answer (until the pattern shows up).
  function ask(line, until, ms = 8000) {
    return new Promise(async (resolve, reject) => {
      if (capture) { reject(new Error('busy')); return; }
      capture = { text: '', until, resolve, timer: setTimeout(() => { const c = capture; capture = null; c ? resolve(c.text) : reject(new Error('timeout')); }, ms) };
      if (!(await send(line))) { clearTimeout(capture.timer); capture = null; reject(new Error('not connected')); }
    });
  }

  // ---------- Buttons ----------
  const button = (box, label, fn, cls = '') => { const b = document.createElement('button'); b.className = 'btn ' + cls; b.type = 'button'; b.textContent = label; b.onclick = fn; $(box).appendChild(b); };
  button('bFc', 'Status', () => send('s'));
  button('bFc', 'IMU live', () => send('i'));
  button('bFc', 'Receiver live', () => send('r'));
  button('bFc', 'Compass live', () => send('c'));
  button('bFc', 'Stop live view', () => send('x'));
  button('bFc', 'IMU mounting (o)', () => send('o'));
  button('bFc', 'Next pose ⏎', () => send(''));
  button('bFc', 'Motor test (m)', async () => { if (await UI.confirm({ title: 'Motor test (PROPS OFF)', message: 'Remove all propellers, plug in the battery, then type 1–4 in the terminal to spin one motor for 2 s.', confirmText: 'Open test' })) send('m'); });
  button('bFc', 'ESC cal (e)', async () => { if (await UI.confirm({ title: 'ESC calibration (PROPS OFF)', message: 'Remove all propellers and UNPLUG the flight battery first, then follow the prompts in the terminal.', confirmText: 'Start' })) send('e'); });
  button('bFc', 'Battery cal (v)', () => send('v'));
  button('bFc', 'RX order (p)', () => send('p'));
  button('bFc', 'Vibration check (props off)', async () => { if (await UI.confirm({ title: 'Vibration check', message: 'PROPS OFF, battery plugged in. Each motor spins gently for 2 s in turn.', confirmText: 'Start' })) { await send('vibration'); setTimeout(() => send('y'), 400); } });
  button('bFc', 'Settings', readParams, 'primary');
  button('bFc', 'Help', () => send('h'));
  button('bTx', 'Band scan', () => send('s'), 'primary');
  button('bTx', 'Stop', () => send('x'));
  $('bForm').onsubmit = e => { e.preventDefault(); send($('bLine').value); $('bLine').value = ''; };

  // ---------- Tunable settings ----------
  async function readParams() {
    try {
      const text = await ask('params', /--- tunable[\s\S]*\n\s*\n/, 4000);
      const rows = [...text.matchAll(/^(\w+)\s+(-?[\d.]+)\s+\(default (-?[\d.]+), (-?[\d.e+-]+)\.\.(-?[\d.e+-]+)\)\s+(.*)$/gm)];
      if (!rows.length) { $('bParams').textContent = 'No settings in the answer (is this the flight controller?).'; return; }
      const t = document.createElement('table'); t.className = 'param-table';
      for (const [, name, val, def, lo, hi, help] of rows) {
        const tr = t.insertRow();
        tr.insertCell().innerHTML = `<b>${name}</b><div class="help"></div>`;
        tr.cells[0].querySelector('.help').textContent = `${help} (default ${def}, ${lo}–${hi})`;
        const inp = document.createElement('input'); inp.type = 'number'; inp.step = 'any'; inp.value = val; inp.min = lo; inp.max = hi;
        tr.insertCell().appendChild(inp);
        const b = document.createElement('button'); b.className = 'btn'; b.type = 'button'; b.textContent = 'Save';
        b.onclick = async () => {
          const r = await ask(`set ${name} ${inp.value}`, /saved|Not set/, 3000).catch(e => e.message);
          UI.toast(/saved/.test(r) ? `${name} = ${inp.value} saved on the quad` : `Not saved: ${(r.match(/Not set: (.*)/) || [, r])[1]}`, 3500);
        };
        tr.insertCell().appendChild(b);
      }
      $('bParams').textContent = ''; $('bParams').appendChild(t);
      const reset = document.createElement('button'); reset.className = 'btn danger'; reset.type = 'button'; reset.textContent = 'All back to defaults';
      reset.onclick = async () => { if (await UI.confirm({ title: 'Reset all tunable settings?', message: 'Back to the config.h values.', confirmText: 'Reset', danger: true })) { await ask('defaults', /defaults\./, 3000).catch(() => {}); readParams(); } };
      $('bParams').appendChild(reset);
    } catch (e) { UI.toast(`Couldn't read the settings: ${e.message}`, 3500); }
  }

  // ---------- Blackbox ----------
  // The flight controller's CSV -> a flight-log recording (replay, charts, score).
  // The flight recorder's CSV (quad: blackbox.h; plane: plane_blackbox.h, the same
  // columns plus heading, gs_mps, lat, lon, sats, mode; m1-m4 = aileron, elevator, ESC, rudder).
  function blackboxToSession(csv, cells) {
    const [head, ...rows] = csv.trim().split(/\r?\n/); const col = head.split(',');
    const k = n => col.indexOf(n);
    const plane = k('gs_mps') >= 0;
    const frames = rows.map(r => r.split(',').map(Number)).filter(v => v.length === col.length).map(v => {
      const volts = v[k('batt_v')], pct = volts > 0 ? Math.max(0, Math.min(100, (volts / cells - 3.3) / 0.9 * 100)) : null;
      const lat = plane && v[k('lat')] ? v[k('lat')] : 0, lon = plane && v[k('lon')] ? v[k('lon')] : 0;
      // Sessions.FIELDS: t pitch roll heading airspeed altitude vs battery sats rssi lat lon acc phase event
      return [Math.round(v[k('t_s')] * 1000), v[k('pitch')], v[k('roll')],
              plane ? v[k('heading')] : 0, plane ? v[k('gs_mps')] * 1.94384 : 0,    // GPS speed, knots
              v[k('alt_m')] * 3.28084, v[k('vs_mps')] * 196.85, pct,
              plane ? v[k('sats')] : 0, null, lat, lon, null,
              plane ? v[k('phase')] : null, k('event') >= 0 ? v[k('event')] : null,
              // recorder extras for the replay's output chart (us, volts)
              v[k('throttle')], v[k('m1')], v[k('m2')], v[k('m3')], v[k('m4')], volts || null];
    });
    if (frames.length < 2) throw new Error('too short to replay');
    const t0 = frames[0][0]; for (const f of frames) f[0] -= t0;   // the ring may start mid-flight: replay from 0
    const end = Date.now(), start = end - frames[frames.length - 1][0];
    return { id: end, start, end, aircraft: plane ? 'Plane (flight recorder)' : 'Quad (blackbox)', source: plane ? 'plane' : 'quad',
             servos: plane, fields: [...Sessions.FIELDS, 'thr', 'm1', 'm2', 'm3', 'm4', 'volts'], frames };
  }
  window.__benchTest = { blackboxToSession };
  async function fetchBlackbox() {
    const text = await ask('b', /\(\d+ rows, \d+ s\)|No flight recorded|unavailable/, 30000);
    const i = text.indexOf('t_s,roll,');
    if (i < 0) throw new Error(/No flight recorded/.test(text) ? 'no flight recorded yet' : 'no blackbox in the answer');
    const lines = text.slice(i).split(/\r?\n/).filter(l => /^[-\d.]/.test(l) || l.startsWith('t_s,'));
    return lines.join('\n');
  }
  $('bBbCsv').onclick = async () => {
    try {
      const csv = await fetchBlackbox();
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = `hangarx-blackbox-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) { UI.toast(`Blackbox: ${e.message}`, 3500); }
  };
  $('bBbLog').onclick = async () => {
    try {
      const session = blackboxToSession(await fetchBlackbox(), Settings.get().cells || 3);
      await Sessions.add(session);
      location.href = `session.html?id=${session.id}`;
    } catch (e) { UI.toast(`Blackbox: ${e.message}`, 3500); }
  };
})();

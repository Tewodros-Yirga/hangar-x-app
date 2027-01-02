// Bench (USB): talks to the flight controller or the transmitter over USB with
// Web Serial (Chrome/Edge on a computer, Chrome on Android with a USB-OTG cable).
// It types the same setup-menu commands you'd type in a serial monitor, shows the
// replies, reads the tunable settings into a table, and fetches the blackbox:
// as a CSV file, or straight into the flight log for the replay and score.
// The boards ignore the setup menu while armed.
(() => {
  const $ = id => document.getElementById(id);
  const out = $('bOut');
  let link = null;                                 // the open board: { port, writer, reader, pipes }
  let busy = false;                                // opening or closing
  let capture = null;
  let who = null;                                  // what the board said it is (Uploader.readHello)
  let lineBuf = '';                                // { text, until, resolve, timer } while a command waits for its answer

  if (!('serial' in navigator)) {
    const hint = $('bHint') || $('bState');
    if (hint) hint.textContent = 'No USB serial (Web Serial) in this browser. Use Chrome or Edge on desktop, or Chrome on Android with a USB-OTG cable.';
    if ($('bConnect')) $('bConnect').disabled = true;
  }

  function print(text) {
    out.textContent += text;
    if (out.textContent.length > 60000) out.textContent = out.textContent.slice(-40000);   // keep it light
    out.scrollTop = out.scrollHeight;
  }

  async function readLoop(l) {
    try {
      for (;;) {
        const { value, done } = await l.reader.read();
        if (done) break;
        if (!capture?.idle) print(value);          // (a whole flight would only push everything else out of the terminal)
        // IMU live ("roll  12.3   pitch  -4.5 | ..."): the 3D quad mirrors the real one
        lineBuf += value;
        const lines = lineBuf.split('\n'); lineBuf = lines.pop();
        for (const s of lines) {
          dispatchEvent(new CustomEvent('bench-line', { detail: s.replace(/\r$/, '') }));      // (the parts tester listens)
          const m = s.match(/roll\s+(-?[\d.]+)\s+pitch\s+(-?[\d.]+)/);
          if (m) {
            const roll = +m[1], pitch = +m[2];
            if (Number.isFinite(roll) && Number.isFinite(pitch)) dispatchEvent(new CustomEvent('bench-attitude', { detail: { roll, pitch, heading: 0 } }));
          }
          const fc = s.match(/Hangar-X (plane )?FC (ready|setup)/);      // the board says which one it is
          if (fc) setBoard(fc[1] ? 'plane' : 'quad');
          const hello = window.Uploader && Uploader.readHello(s + '\n');
          if (hello) {
            const first = !who; who = hello; showState();
            if (hello.id === 'fc-quad' || hello.id === 'fc-plane') setBoard(hello.id === 'fc-quad' ? 'quad' : 'plane');
            if (first && hello.protocol !== Uploader.PROTOCOL) UI.toast(`This board speaks radio language ${hello.protocol}, the newest is ${Uploader.PROTOCOL}. Upload new firmware to all your boards together.`, 9000);
          }
        }
        if (capture) {
          capture.text += value;
          if (capture.idle) { clearTimeout(capture.timer); capture.timer = setTimeout(capture.giveUp, capture.idle); }
          if (capture.until.test(capture.idle ? capture.text.slice(-200 - value.length) : capture.text)) { clearTimeout(capture.timer); const c = capture; capture = null; c.resolve(c.text); }
        }
      }
    } catch (e) { if (link === l) print(`\n[read stopped: ${e.message}]\n`); }
    if (link === l) disconnect();                  // the board went away by itself
  }

  const showState = () => {
    $('bState').textContent = !link ? 'Not connected' : who ? `Connected: ${who.name}, version ${who.version}` : 'Connected';
    $('bConnect').textContent = link ? 'Disconnect' : 'Connect a board…';
    $('bConnect').disabled = busy;
    dispatchEvent(new Event('bench-state'));
  };
  async function connect() {
    if (busy || link) return;
    busy = true; showState();
    let port = null;
    try {
      port = await navigator.serial.requestPort();
      await port.open({ baudRate: 115200, bufferSize: 32768 });   // (the default 255 bytes loses rows of a long blackbox)
      const dec = new TextDecoderStream(), enc = new TextEncoderStream();
      const pipes = [port.readable.pipeTo(dec.writable).catch(() => {}), enc.readable.pipeTo(port.writable).catch(() => {})];
      link = { port, reader: dec.readable.getReader(), writer: enc.writable.getWriter(), pipes };
      who = null; readLoop(link);
      const l = link; setTimeout(() => { if (link === l && !who && !capture) l.writer.write('version\n').catch(() => {}); }, 700);   // (it may have started long ago)
      print('[connected: press a button, or type h for help]\n');
    } catch (e) { if (e.name !== 'NotFoundError') UI.toast(`Couldn't connect: ${e.message}`, 4000); }
    busy = false; showState();
  }
  // The port only closes once both streams have let go of it: end them, wait, then close.
  async function disconnect() {
    const l = link; if (!l) return;
    link = null; who = null; busy = true; lineBuf = ''; showState();
    if (capture) { clearTimeout(capture.timer); const c = capture; capture = null; c.reject(new Error('disconnected')); }
    const within = (p, ms) => Promise.race([Promise.resolve(p).catch(() => {}), new Promise(r => setTimeout(r, ms))]);
    await within(l.reader.cancel(), 1000);
    await within(l.writer.close(), 1000);
    l.writer.abort().catch(() => {});              // (a write stuck in an unplugged board)
    await within(Promise.all(l.pipes), 1000);
    await within(l.port.close(), 2000);
    busy = false; showState();
  }
  $('bConnect').onclick = () => (link ? disconnect() : connect());
  navigator.serial && navigator.serial.addEventListener('disconnect', e => { if (link && (e.target === link.port || e.target === navigator.serial)) disconnect(); });

  async function send(line) {
    if (!link) { UI.toast('Connect a board first'); return false; }
    print(`> ${line}\n`);
    try { await link.writer.write(line + '\n'); return true; }
    catch (e) { UI.toast(`Write failed: ${e.message}`, 3500); return false; }
  }
  // Sends a command and waits for its answer (until the pattern shows up).
  // idle: a long answer. It may take as long as it needs while something keeps arriving (ms = the longest silence).
  function ask(line, until, ms = 8000, idle = false) {
    return new Promise(async (resolve, reject) => {
      if (capture) { reject(new Error('busy')); return; }
      const giveUp = () => { const c = capture; capture = null; c ? resolve(c.text) : reject(new Error('timeout')); };
      capture = { text: '', until, resolve, reject, giveUp, idle: idle ? ms : 0, timer: setTimeout(giveUp, ms) };
      try {
        if (!(await send(line))) { clearTimeout(capture.timer); capture = null; reject(new Error('not connected')); }
      } catch (e) { clearTimeout(capture.timer); capture = null; reject(e); }
    });
  }

  // ---------- Buttons ----------
  const button = (box, label, fn, cls = '') => { const b = document.createElement('button'); b.className = 'btn ' + cls; b.type = 'button'; b.textContent = label; b.onclick = fn; $(box).appendChild(b); };
  // commands stand in small groups with a title: look, set up, motors (props off)
  let grp = 'bFc';
  const group = (title, note = '', cls = '') => { const d = document.createElement('div'); d.className = 'bench-grp ' + cls; d.innerHTML = '<h4></h4><div class="btn-row wrap"></div>'; d.firstChild.textContent = title; if (note) { const s = document.createElement('small'); s.textContent = note; d.firstChild.append(s); } grp = 'bGrp' + $('bFc').children.length; d.lastChild.id = grp; $('bFc').appendChild(d); };
  const cmd = (label, line) => button(grp, label, () => send(line));
  const risky = (label, line, title, message, confirmText = 'Start') =>
    button(grp, label, async () => { if (await UI.confirm({ title, message, confirmText })) return send(line); });
  // which frequency it shook at in the last flight, as a picture
  const shake = (how, kind) => button(grp, 'Shake spectrum', async () => {
    try {
      const t = await ask('spectrum', /\(spectrum end\)|No spectrum yet[^\n]*|Unknown|=== Hangar-X/, 4000);
      if (!SpectrumView.open(t)) UI.toast(/No spectrum yet/.test(t) ? `Nothing recorded yet: ${how}, land, then try again` : `No answer: is the newest ${kind} program on the board?`, 5000);
    } catch (e) { UI.toast(e.message === 'busy' ? 'Wait for the last command to finish' : e.message, 3500); }
  });
  const BOARDS = {
    quad() {
      group('Look');
      cmd('Self test', 'check'); cmd('Status', 's'); cmd('IMU live', 'i'); cmd('Receiver live', 'r'); cmd('Compass live', 'c'); cmd('Stop live view', 'x');
      shake('hover for 10 s', 'quad');
      group('Set up');
      cmd('IMU mounting (o)', 'o'); cmd('Next pose ⏎', ''); cmd('Battery cal (v)', 'v'); cmd('RX order (p)', 'p');
      group('Motors', 'props off', 'warn');
      risky('Motor test (m)', 'm', 'Motor test (PROPS OFF)', 'Remove all propellers, plug in the battery, then type 1–4 in the terminal to spin one motor for 2 s.', 'Open test');
      risky('ESC cal (e)', 'e', 'ESC calibration (PROPS OFF)', 'Remove all propellers and UNPLUG the flight battery first, then follow the prompts in the terminal.');
      button(grp, 'Vibration check', async () => { if (await UI.confirm({ title: 'Vibration check', message: 'PROPS OFF, battery plugged in. Each motor spins gently for 2 s in turn.', confirmText: 'Start' })) { if (await send('vibration')) setTimeout(() => { if (link) send('y'); }, 400); } });
    },
    plane() {
      group('Look');
      cmd('Self test', 'check'); cmd('Status', 's'); cmd('Angles', 'i'); cmd('Receiver', 'r');
      shake('fly 10 s with the throttle held still', 'plane');
      group('Set up');
      cmd('IMU mounting (o)', 'o'); cmd('Next pose ⏎', '');
      cmd('Learned trims', 'trim');
      risky('Save trims', 'trim save', 'Use the learned trims?', 'The ailerons and elevator will rest where they were in straight flight.', 'Save');
      group('Motor and surfaces', 'propeller off', 'warn');
      risky('Surface check (t)', 't', 'Surface check (PROPELLER OFF)', 'Remove the propeller and plug in the flight battery. Each surface moves once: answer Yes or No.');
      risky('ESC cal (e)', 'e', 'ESC calibration (PROPELLER OFF)', 'Remove the propeller and UNPLUG the flight battery first, then follow the prompts in the terminal.');
      group('Answer the board');
      cmd('Yes (y)', 'y'); cmd('No (n)', 'n'); cmd('Cancel (x)', 'x');
    },
  };
  const BOARD_KEY = 'hx.benchBoard';
  let board = '';
  function setBoard(name) {
    if (name === board) return;
    board = name;
    try { localStorage.setItem(BOARD_KEY, name); } catch { }
    $('bBoard').querySelectorAll('[data-board]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.board === name)));
    $('bFc').textContent = '';
    BOARDS[name]();
    group('More');
    button(grp, 'Settings', readParams, 'primary');
    button(grp, 'Help', () => send('h'));
    $('bTwin').hidden = name !== 'quad';           // the 3D model is the quad
  }
  $('bBoard').onclick = e => { const b = e.target.closest('[data-board]'); if (b) setBoard(b.dataset.board); };
  { const saved = localStorage.getItem(BOARD_KEY);
    setBoard(BOARDS[saved] ? saved : Settings.get().aircraftType === 'Quadcopter' ? 'quad' : 'plane'); }

  // Transmitter: each model number remembers its own receiver (rc-link-new, protocol 7)
  const answer = async (line, until, ms) => {
    try {
      const t = await ask(line, until, ms), m = t.match(until);
      UI.toast(m ? m[0].trim() : 'No answer (is this the transmitter?)', 5000);
    } catch (e) { UI.toast(e.message === 'busy' ? 'Wait for the last command to finish' : e.message, 3500); }
  };
  button('bTx', 'Bind receiver', async () => {
    if (await UI.confirm({ title: 'Bind a receiver', message: 'Set the model number first. Then power the receiver up with A5 wired to GND, within 1 m, and press Bind. It takes up to 20 s.', confirmText: 'Bind' }))
      answer('b', /BOUND: .*|Bind: no receiver.*|Can't bind.*/, 25000);
  }, 'primary');
  button('bTx', 'Model…', async () => {
    const v = await UI.prompt({ title: 'Model number', message: 'One per aircraft. Only the receiver bound to that number answers.', submitText: 'Select',
      fields: [{ key: 'm', label: 'Model', type: 'segmented', value: null, options: [...Array(8).keys()].map(n => ({ value: n, label: String(n) })) }],
      validate: v => v.m == null && 'Pick a number' });
    if (v) answer(`m${v.m}`, /Model \d selected[^.]*|Can't change the model.*/, 3000);
  });
  button('bTx', 'Band scan', () => send('s'));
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
          UI.toast(/saved/.test(r) ? `${name} = ${inp.value} saved on the board` : `Not saved: ${(r.match(/Not set: (.*)/) || [, r])[1]}`, 3500);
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
  // The flight controller's CSV -> a flight-log recording (Sessions.fromBlackbox).
  const blackboxToSession = (csv, cells) => Sessions.fromBlackbox(csv, cells);
  window.__benchTest = { blackboxToSession };
  window.Bench = { ask, send, who: () => who,
    quiet: line => { if (link) link.writer.write(line + '\n').catch(() => {}); },      // (not shown in the terminal: the guide polls)
    connect, disconnect, linked: () => !!link, supported: 'serial' in navigator };
  async function fetchBlackbox() {
    UI.toast('Reading the flight: up to half a minute', 6000);
    const text = await ask('b', /\(\d+ rows, \d+ s\)|No flight recorded|unavailable|older firmware/, 5000, true);
    const i = text.indexOf('t_s,roll,');
    if (i < 0) throw new Error(/No flight recorded/.test(text) ? 'no flight recorded yet'
      : /older firmware/.test(text) ? 'the saved flight is from older firmware: fly once to record a new one' : 'no blackbox in the answer');
    const lines = text.slice(i).split(/\r?\n/).filter(l => /^[-\d.]/.test(l) || l.startsWith('t_s,'));
    // Never pass half a flight off as a whole one.
    const said = text.match(/\((\d+) rows, \d+ s\)/), columns = lines[0].split(',').length;
    const good = lines.slice(1).filter(l => l.split(',').length === columns).length;
    if (!said || good < said[1] * 0.98) throw new Error(`only ${good}${said ? ` of ${said[1]}` : ''} rows arrived. Try again, without a USB hub`);
    print(`[flight read: ${good} rows]\n`);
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
      const same = (await Sessions.all()).find(s => s.bb && s.bb === session.bb);
      if (same) { location.href = `session.html?id=${same.id}`; return; }      // read before: open that one, don't count the flight twice
      const set = Settings.get(), quadSet = set.aircraftType === 'Quadcopter';
      if (quadSet === (session.source === 'quad')) session.aircraft = set.aircraftName;      // the aircraft chosen in Settings, so its flights stay together
      session.cells = set.cells || 3; if (Packs.current()) session.pack = Packs.current();
      await Sessions.add(session);
      location.href = `session.html?id=${session.id}`;
    } catch (e) { UI.toast(`Blackbox: ${e.message}`, 3500); }
  };
})();

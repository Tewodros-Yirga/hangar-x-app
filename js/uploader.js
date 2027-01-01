// Upload firmware from the app (Settings -> Bench -> Upload firmware…), no VS Code needed.
// It takes .hxfw files made by tools/make-firmware.mjs or by GitHub Actions: one file per
// device, with a checksum for every piece. ESP32: Espressif's esptool-js (vendor/esptool).
// Nano: js/avr-upload.js. Saved settings on the boards (calibration, binding…) are kept.
window.Uploader = (() => {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const BEFORE = {
    tx: ['Power switch OFF: USB powers the board.', 'Fingerprint sensor (J7) unplugged.'],
    rx_ppm: ['Flight battery unplugged.', 'Nothing connected to D0 and D1 (the telemetry wire).'],
    rx_pwm: ['PROPELLER OFF, flight battery unplugged.', 'Nothing connected to D0 and D1.'],
    'fc-quad': ['PROPS OFF.', 'Flight battery unplugged.'], 'fc-plane': ['PROPELLER OFF.', 'Flight battery unplugged.'],
    tester: ['No aircraft or battery connected.'],
    'lora-send': ['Nothing to fear without an antenna: it stays silent until you type  antenna yes.'], 'lora-listen': ['Nothing to fear without an antenna: it stays silent until you type  antenna yes.'],
    'lora-range': ['Antenna screwed onto the LoRa module.'], 'lora-ground': ['Antenna screwed onto the LoRa module.'],
    'lora-air': ['Antenna screwed onto the LoRa module.', 'Flight battery unplugged.'],
    'lora-tx': ['Antenna screwed onto the LoRa module.', 'Power switch OFF: USB powers the board.'], 'lora-rx': ['PROPS OFF.', 'Antenna screwed onto the LoRa module.', 'Flight battery unplugged.'],
  };
  const CHIP = { esp32: 'ESP32', atmega328p: 'Arduino Nano' };
  let busy = false;

  // Reads and checks a .hxfw file. Throws with a plain reason.
  async function parse(text) {
    let p; try { p = JSON.parse(text); } catch { throw new Error('This isn\'t a Hangar-X firmware file (.hxfw)'); }
    if (!p || p.format !== 'hxfw' || !CHIP[p.chip] || !BEFORE[p.id] || !Array.isArray(p.parts) || !p.parts.length) throw new Error('This isn\'t a Hangar-X firmware file (.hxfw)');
    if (p.v !== 1) throw new Error('This file needs a newer version of the app');
    for (const part of p.parts) {
      try { part.data = Uint8Array.from(atob(part.b64), c => c.charCodeAt(0)); } catch { throw new Error('The file is damaged. Download it again'); }
      const sum = [...new Uint8Array(await crypto.subtle.digest('SHA-256', part.data))].map(b => b.toString(16).padStart(2, '0')).join('');
      if (sum !== part.sha256 || !Number.isInteger(part.at) || part.at < 0) throw new Error('The file is damaged. Download it again');
      delete part.b64;
    }
    return p;
  }

  const NAMES = { tx: 'transmitter', rx_ppm: 'receiver', rx_pwm: 'receiver without flight controller', 'fc-quad': 'quad flight controller', 'fc-plane': 'plane flight controller', tester: 'parts tester', 'lora-send': 'LoRa transmitter', 'lora-listen': 'LoRa receiver', 'lora-range': 'LoRa range test', 'lora-air': 'LoRa tracker, aircraft', 'lora-ground': 'LoRa tracker, ground', 'lora-tx': 'LoRa stick transmitter', 'lora-rx': 'LoRa stick receiver' };
  const PROTOCOL = 7;                              // RC_PROTOCOL_CURRENT in rc_link.h (tools/check-parts.mjs compares them)
  // "Hangar-X id=tx protocol=7 version=1a2b3c4": every program says this when it starts (hx_id.h)
  function readHello(text) {
    const m = /Hangar-X id=([\w-]+) protocol=(\d+) version=([\w+]+)\s/.exec(text);
    return m && { id: m[1], name: NAMES[m[1]] || m[1], protocol: +m[2], version: m[3] };
  }
  // Restarts the board and listens for that line. null = it said nothing we know (a new or older board).
  async function whoIs(port, chip, ms) {
    await port.open({ baudRate: chip === 'esp32' ? 115200 : 38400 });
    const reader = port.readable.getReader(), dec = new TextDecoder(), sleep = t => new Promise(r => setTimeout(r, t));
    let text = '', timer;
    try {
      const listen = (async () => { for (;;) { const { value, done } = await reader.read(); if (done) return null; text += dec.decode(value, { stream: true }); const h = readHello(text); if (h) return h; } })().catch(() => null);
      if (chip === 'esp32') {                      // EN low, then let go; BOOT stays high: a normal start
        await port.setSignals({ dataTerminalReady: false, requestToSend: true }); await sleep(100);
        text = ''; await port.setSignals({ dataTerminalReady: false, requestToSend: false });
      } else {
        await port.setSignals({ dataTerminalReady: false, requestToSend: false }); await sleep(100);
        text = ''; await port.setSignals({ dataTerminalReady: true, requestToSend: true });
      }
      return await Promise.race([listen, new Promise(r => { timer = setTimeout(() => r(null), ms); })]);
    } finally { clearTimeout(timer); try { await reader.cancel(); } catch { } reader.releaseLock(); try { await port.close(); } catch { } }
  }

  const portBusy = e => /open|locked/i.test(e.message) && /port|serial/i.test(e.message);

  async function flashEsp(port, p, { progress, say }) {
    const { ESPLoader, Transport } = await import('../vendor/esptool/esptool.js');
    const transport = new Transport(port), quiet = { clean() {}, write() {}, writeLine() {} };
    const loader = new ESPLoader({ transport, baudrate: 460800, romBaudrate: 115200, terminal: quiet });
    try {
      let chip;
      try { chip = await loader.main(); }
      catch (e) { if (portBusy(e)) throw e; throw new Error('The ESP32 didn\'t answer. Hold its BOOT button, press Upload again, and let go when writing starts'); }
      if (loader.chip.CHIP_NAME !== 'ESP32') throw new Error(`This is an ${loader.chip.CHIP_NAME}, not the plain ESP32 this program is for`);
      say(`${chip} found. Writing…`);
      const total = p.parts.reduce((a, x) => a + x.data.length, 0), before = p.parts.map((_, i) => p.parts.slice(0, i).reduce((a, x) => a + x.data.length, 0));
      await loader.writeFlash({ fileArray: p.parts.map(x => ({ data: x.data, address: x.at })), flashMode: 'keep', flashFreq: 'keep', flashSize: 'keep', eraseAll: false, compress: true,
        reportProgress: (i, done) => progress((before[i] + done) / total) })        // (it compares an MD5 of every piece by itself)
        .catch(e => { throw new Error(/MD5/.test(e.message) ? 'What was written doesn\'t match. Upload again; if it keeps failing, the board\'s memory is bad'
          : 'The upload stopped half way. Check the USB cable and upload again: until then the board won\'t start'); });
      await loader.after('hard_reset');
      return chip;
    } finally { try { await transport.disconnect(); } catch { } }
  }

  function open(first) {
    if (document.querySelector('.up-body')) return Promise.resolve();
    let body, api;
    const line = (text, cls = '') => el('p', 'up-line ' + cls, text);
    const fail = e => { if (body.isConnected) { api.setError(e.message || String(e)); } else UI.toast(e.message || String(e), 5000); };
    const take = async source => { api.setError(''); try { ready(await parse(typeof source === 'string' ? source : await source.text())); } catch (e) { fail(e); } };

    async function choose() {
      body.textContent = '';
      body.append(line('One file per device. The program is replaced; saved settings (calibration, binding, tags) stay.'));
      const input = el('input'); input.type = 'file'; input.accept = '.hxfw'; input.hidden = true;
      input.onchange = () => { if (input.files[0]) take(input.files[0]); };
      const drop = el('button', 'up-drop', 'Choose a firmware file (.hxfw), or drop it here'); drop.type = 'button'; drop.onclick = () => input.click();
      drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over');
      drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) take(e.dataTransfer.files[0]); };
      const local = el('div', 'up-list'); body.append(local, drop, input);
      const how = el('details', 'up-how'); how.append(el('summary', '', 'Where do I get the files?'));
      how.append(line('GitHub: Hangar-x → Actions → newest "Firmware build" → Artifacts → hangarx-firmware. Unzip it. It has every device, also the Nano receiver.'),
        line('Or on the Mac: node tools/make-firmware.mjs, then open the app from localhost: the files show up here by themselves.'));
      body.append(how);
      if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {          // files built on this computer
        try {
          const r = await fetch('firmware/index.json', { cache: 'no-store' });
          if (r.ok) for (const f of await r.json()) {
            const b = el('button', 'up-item'); b.type = 'button'; b.append(el('b', '', f.name), el('small', '', `${CHIP[f.chip]} · ${f.commit} · ${new Date(f.built).toLocaleString()}`));
            b.onclick = async () => { try { const g = await fetch('firmware/' + encodeURIComponent(f.file), { cache: 'no-store' }); if (!g.ok) throw new Error('That file is gone. Build it again'); take(await g.text()); } catch (e) { fail(e); } };
            local.append(b);
          }
        } catch { }
      }
    }

    function ready(p) {
      body.textContent = '';
      const h = el('div', 'up-item on'); h.append(el('b', '', p.name), el('small', '', `${CHIP[p.chip]} · version ${p.commit} · ${new Date(p.built).toLocaleString()}`)); body.append(h);
      if (p.protocol) body.append(line(`Radio language ${p.protocol}: transmitter, receiver and flight controller must all have the same number.`));
      const ul = el('ul', 'up-before'); for (const t of BEFORE[p.id]) ul.append(el('li', '', t)); body.append(ul);
      const ok = el('label', 'up-ok'), box = el('input'); box.type = 'checkbox'; ok.append(box, ` Done, and the ${CHIP[p.chip]} is plugged into this computer`); body.append(ok);
      const bar = el('div', 'up-bar'), fill = el('i'); bar.append(fill); bar.hidden = true;
      const msg = line(''); msg.setAttribute('aria-live', 'polite');
      const row = el('div', 'btn-row'), go = el('button', 'btn primary', 'Upload'), back = el('button', 'btn', 'Other file'); go.type = back.type = 'button'; go.disabled = true;
      box.onchange = () => { go.disabled = !box.checked || busy; };
      back.onclick = () => { if (!busy) { api.setError(''); choose(); } };
      row.append(go, back); body.append(bar, msg, row);
      const sure = question => new Promise(done => {                         // asked in place, before anything is written
        msg.textContent = question; row.hidden = true;
        const r = el('div', 'btn-row up-sure'), no = el('button', 'btn primary', 'No, keep it'), yes = el('button', 'btn danger', 'Yes, replace it'); no.type = yes.type = 'button';
        const end = v => { r.remove(); row.hidden = false; gone.disconnect(); done(v); };
        no.onclick = () => end(false); yes.onclick = () => end(true); r.append(no, yes); row.after(r); no.focus();
        const gone = new MutationObserver(() => { if (!body.isConnected) end(false); }); gone.observe(document.body, { childList: true, subtree: true });
      });
      go.onclick = async () => {
        if (busy) return;
        if (!('serial' in navigator)) return fail(new Error('This browser has no USB serial. Use Chrome or Edge on a computer.'));
        api.setError('');
        let port; try { port = await navigator.serial.requestPort(); } catch (e) { if (e.name !== 'NotFoundError') fail(e); return; }
        busy = true; go.disabled = back.disabled = box.disabled = true; bar.hidden = false; fill.style.width = '0'; msg.textContent = 'Connecting…';
        const hold = e => { e.preventDefault(); e.returnValue = ''; }; addEventListener('beforeunload', hold);
        const ui = { progress: x => { fill.style.width = `${Math.round(Math.min(1, x) * 100)}%`; }, say: t => { msg.textContent = t; } };
        try {
          if (window.Bench && Bench.linked()) await Bench.disconnect();         // the port can only be open once
          const now = await whoIs(port, p.chip, p.chip === 'esp32' ? 1500 : 3000);
          if (now && now.id !== p.id && now.id !== 'tester' && !(await sure(`This board is now the ${now.name.toUpperCase()}. Make it the ${NAMES[p.id].toUpperCase()}?`))) {
            bar.hidden = true; msg.textContent = 'Nothing was changed.'; return;
          }
          msg.textContent = now ? `Now on the board: ${now.name}, version ${now.version}. Connecting…` : 'Connecting…';
          await (p.chip === 'esp32' ? flashEsp(port, p, ui) : AvrUpload.flash(port, p.parts[0].data, ui));
          fill.style.width = '100%'; msg.textContent = 'Written and checked. Starting it…';
          const after = await whoIs(port, p.chip, 5000).catch(() => null);
          if (after && after.id === p.id && after.version === p.commit) dispatchEvent(new CustomEvent('hx-uploaded', { detail: after }));      // (the first power-up guide ticks it)
          msg.textContent = after && after.id === p.id && after.version === p.commit ? `Done. The ${NAMES[p.id]} started the new program, version ${after.version}.`
            : p.hello ? 'Written and checked, but the board didn\'t report in. Press its EN (RESET) button. If nothing happens, upload again.'
              : 'Written and checked. (This older file can\'t report that it started.)';
          go.textContent = 'Upload again';
          if (!body.isConnected) UI.toast(`${p.name}: upload done`, 5000);
        } catch (e) {
          bar.hidden = true; msg.textContent = '';
          fail(portBusy(e) ? new Error('The port is in use. Close the serial monitor in VS Code (or the other tab) and try again') : e);
        }
        finally { busy = false; removeEventListener('beforeunload', hold); back.disabled = box.disabled = false; go.disabled = !box.checked; }
      };
    }

    return UI.modal({ title: 'Upload firmware', side: 'center',
      build(a) { api = a; body = el('div', 'up-body'); a.body.append(body); choose(); if (first) take(first); },
      buttons: [{ label: 'Close', onClick: a => { if (busy) UI.toast('Uploading: keep this open and the cable in'); else a.close(null); } }] });
  }
  const btn = document.getElementById('bUpload'); if (btn) btn.onclick = () => open();
  return { open, parse, readHello, PROTOCOL, busy: () => busy };
})();

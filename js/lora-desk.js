// lora-desk.js — the two LoRa boards on the page (project-lora.html #desk): plug in one or both with USB
// and press buttons instead of typing. Web Serial (Chrome or Edge), 115200. Everything shown comes from the
// boards' own lines: LoraDesk.read() must fit lora-link/src/lab/main.cpp and include/lora_board.h
// (tools/test-calcs.mjs checks it against the firmware's texts).
(() => {
  'use strict';
  // one line from a board -> what it means (null = just text)
  const RULES = [
    [/Hangar-X id=(\S+) protocol=\d+ version=(\S+)/, m => ({ id: m[1], version: m[2] })],
    [/^frequency (\d+) MHz, pair ID (\d+), power (.+), air speed (\d+) bit/, m => ({ mhz: +m[1], pair: +m[2], power: m[3], air: +m[4] })],
    [/^fitted: (.+?) MHz type/, m => ({ fitted: m[1] })],
    [/^E32 module: (.*)/, m => ({ module: m[1] })],
    [/^Antenna: (?:you said )?(yes|no)\./, m => ({ antenna: m[1] === 'yes' })],
    [/^Cable mode: /, () => ({ cable: true })], [/^Cable mode off/, () => ({ cable: false })],
    [/^A LoRa module is connected/, () => ({ warn: 'Unplug the E32 first: this test runs through wires.' })],
    [/^RESULT loop: (\d+) of (\d+)/, m => ({ loop: +m[1], of: +m[2], cable: false })],
    [/^RESULT spot \d+: /, (m, l) => ({ spot: l })],
    [/^RESULT (?:the receiver (?:got|didn't)|\d+ bytes)/, (m, l) => ({ rate: l.replace('RESULT ', '') })],
    [/^try: (.+)/, m => ({ trying: m[1] })],
    [/^message (\d+)  "(.*)"(  BUTTON)?  link (\d+) %  missed (\d+)/, m => ({ number: +m[1], text: m[2], button: !!m[3], pct: +m[4], missed: +m[5] })],
    [/^LOST: /, () => ({ lost: true })],
    [/^sent message (\d+), (\d+) of the last (\d+) answered(?:.*the receiver hears (\d+) %)?/, m => ({ sent: +m[1], answered: +m[2], of: +m[3], pct: m[4] == null ? null : +m[4] })],
    [/^paused$/, () => ({ paused: true })],
  ];
  const read = line => { for (const [re, f] of RULES) { const m = re.exec(line); if (m) return f(m, line); } return null; };
  window.LoraDesk = { read };
  const box = document.getElementById('deskBoards'); if (!box) return;
  const ROLE = { 'lora-send': 'Transmitter', 'lora-listen': 'Receiver' };
  const has = 'serial' in navigator, boards = [];
  document.getElementById('deskNo').hidden = has;

  class Desk {
    constructor(i) {
      this.i = i; this.s = {}; this.log = [];
      this.el = document.createElement('div'); this.el.className = 'desk-b';
      this.el.innerHTML = `<div class="desk-h"><b></b><span class="pill"></span><button class="btn sm primary" type="button" data-do="link">Connect</button></div>
        <div class="desk-big" aria-live="polite"><output></output><p></p></div>
        <div class="desk-go"></div><details><summary>What the board says</summary><pre tabindex="0"></pre><form><input type="text" aria-label="Type a command" autocomplete="off" maxlength="31" placeholder="type a command, h = help"><button class="btn sm" type="submit">Send</button></form></details>`;
      this.el.querySelector('[data-do]').onclick = () => (this.port ? this.close() : this.open());
      this.el.querySelector('form').onsubmit = e => { e.preventDefault(); const f = e.target.firstChild; if (f.value.trim()) this.say(f.value.trim()); f.value = ''; };
      box.append(this.el); this.draw();
    }
    async open() {
      if (this.busy) return; this.busy = true;
      let port = null;
      try {
        port = await navigator.serial.requestPort();
        if (boards.some(b => b.port === port)) { UI.toast('That board is already connected here.'); return; }
        await port.open({ baudRate: 115200, bufferSize: 8192 });
        this.port = port; this.s = {}; this.log = []; this.reader = port.readable.getReader(); this.writer = port.writable.getWriter(); this.loop(port);
        setTimeout(() => { if (this.port === port && !this.s.id) this.say('show'); }, 1500);      // it may have started long ago
        setTimeout(() => { if (this.port === port && !this.s.id) { this.s.deaf = true; this.draw(); } }, 6000);
      } catch (e) { if (e.name !== 'NotFoundError') UI.toast(`Couldn't connect: ${e.message}`, 4500); } finally { this.busy = false; this.draw(); }
    }
    async loop(port) {
      const dec = new TextDecoder(); let buf = '';
      try { for (;;) { const { value, done } = await this.reader.read(); if (done) break; buf += dec.decode(value, { stream: true }); const l = buf.split('\n'); buf = l.pop().slice(-400); l.forEach(x => this.line(x.replace(/\r$/, ''))); } } catch { /* unplugged */ }
      if (this.port === port) this.close();
    }
    async close() {
      const p = this.port; if (!p) return; this.port = null; this.s = {}; this.draw();
      const calm = x => Promise.race([Promise.resolve(x).catch(() => {}), new Promise(r => setTimeout(r, 800))]);
      await calm(this.reader.cancel()); this.reader.releaseLock(); await calm(this.writer.close()); try { this.writer.releaseLock(); } catch { /* gone */ } await calm(p.close());
    }
    async say(t) { if (!this.port) return; this.print('> ' + t); try { await this.writer.write(new TextEncoder().encode(t + '\n')); } catch (e) { UI.toast(`Not sent: ${e.message}`); } }
    print(t) { this.log.push(t); if (this.log.length > 300) this.log.splice(0, 100); const p = this.el.querySelector('pre'), end = p.scrollTop + p.clientHeight > p.scrollHeight - 30; p.textContent = this.log.join('\n'); if (end) p.scrollTop = p.scrollHeight; }
    line(t) {
      if (!t) return; this.print(t); const e = read(t); if (!e) return;
      const s = this.s;
      if (e.id) { s.deaf = false; }
      if (e.number != null) s.lost = false;
      if (e.cable != null || e.antenna != null) { s.pct = null; s.number = s.sent = null; s.lost = false; }
      if (e.warn) { UI.toast(e.warn, 5000); return; }
      const sp = e.rate && /= ([\d.]+) messages/.exec(e.rate); if (sp) s.speed = sp[1];
      Object.assign(s, e); s.last = e.loop != null ? 'loop' : e.trying ? 'try' : e.rate ? 'rate' : e.number != null || e.lost || e.sent != null ? 'link' : s.last;
      if (e.spot) { const f = document.getElementById('logPaste'); if (f) { f.value = e.spot; f.oninput(); UI.toast('The result is in the notebook: type the meters there.', 4500); } }
      this.draw();
    }
    words() {                                             // the big text and the line under it
      const s = this.s;
      if (!this.port) return ['–', has ? 'Plug the board in with USB, then Connect.' : ''];
      if (s.deaf) return ['No answer', 'Is send or listen on this board? Press its EN button once. Upload them in Settings → Bench (USB) → Upload firmware.'];
      if (!s.id) return ['…', 'Waiting for its first words.'];
      if (!ROLE[s.id]) return ['Other program', `This board runs "${s.id}". Upload send or listen first.`];
      if (s.last === 'try' && s.trying !== 'done') return [s.trying, 'Do you see or hear it?'];
      if (s.last === 'loop') return [`${s.loop} of ${s.of}`, s.loop === s.of ? 'This board and its program work. Take the wire out.' : 'Check the wire from GPIO 23 to GPIO 19.'];
      if (s.last === 'rate' && !s.lost) return ['Speed', s.rate];
      if (s.lost) return ['LOST', 'Nothing arrives any more.'];
      if (s.number != null) return [`${s.pct} %`, `message ${s.number}: “${s.text}”${s.button ? ' · BUTTON' : ''} · missed ${s.missed}`];
      if (s.sent != null) return [s.pct != null && s.answered ? `${s.pct} %` : s.of > 1 ? 'No answer' : 'Sending', `message ${s.sent} sent, ${s.answered} of the last ${s.of} answered${s.speed ? ` · speed test: ${s.speed} messages a second` : ''}`];
      if (s.cable) return ['Cable mode', 'Waiting for the other board.'];
      if (/^SILENT/.test(s.module || '')) return ['Silent', 'The module is fine. Nothing is sent until the antenna is on.'];
      if (/answer/.test(s.module || '')) return ['No module', 'Right for the wire tests. Otherwise check its seven wires.'];
      if (/^NOT SENDING/.test(s.module || '')) return ['Silent', 'Choose frequency and pair number below.'];
      return s.module === undefined ? ['Ready', ''] : /^ok/.test(s.module) ? ['Ready', 'Listening for the other board.'] : ['Look here', s.module];
    }
    draw() {
      const s = this.s, on = !!this.port, role = ROLE[s.id], [big, small] = this.words(), q = x => this.el.querySelector(x);
      q('.desk-h b').textContent = role || `Board ${this.i + 1}`;
      q('.pill').textContent = !on ? 'not connected' : role ? (s.cable ? 'cable mode' : s.antenna ? 'antenna on' : 'antenna locked') : 'connected';
      q('[data-do]').textContent = on ? 'Disconnect' : 'Connect'; q('[data-do]').disabled = !has || this.busy; q('[data-do]').classList.toggle('primary', !on);
      q('output').textContent = big; q('.desk-big p').textContent = small; this.el.dataset.tone = s.lost || (s.last === 'loop' && s.loop !== s.of) ? 'bad' : s.pct >= 80 || (s.last === 'loop' && s.loop === s.of) ? 'good' : '';
      q('details').hidden = !on;
      const sig = `${on}${role}${s.cable}${s.antenna}`; if (sig === this.sig) return; this.sig = sig;
      const go = q('.desk-go'); go.replaceChildren(); if (!on || !role) return;
      const b = (t, f, c = '') => { const x = document.createElement('button'); x.type = 'button'; x.className = 'btn sm ' + c; x.textContent = t; x.onclick = typeof f === 'string' ? () => this.say(f) : f; go.append(x); };
      b('Light & sound', 'try'); b('Loop test', () => this.ask('Loop test', 'E32 unplugged? One jumper wire from GPIO 23 to GPIO 19 on this board.', 'Start', 'loop'));
      if (s.cable) b('Cable mode off', 'cable off'); else b('Cable mode', () => this.ask('Cable mode', 'Both E32 unplugged? GPIO 23 here to GPIO 19 there, GPIO 19 here to GPIO 23 there, GND to GND. Start it on both boards.', 'Start', 'cable'));
      if (s.antenna) b('Lock: antenna off', 'antenna no'); else b('Antenna is on…', () => this.ask('Is the antenna screwed on?', 'Really on this board\'s module, the right one for its band? From now on it sends, also after every restart. Sending without an antenna can damage it.', 'Yes, it is on', 'antenna yes'));
      if (s.id === 'lora-send') { b('Say…', async () => { const v = await UI.prompt({ title: 'Say', message: 'Up to 12 letters. They are in every message.', fields: [{ key: 'text', label: 'Text', value: 'hello' }], submitText: 'Send' }), t = String(v?.text ?? '').trim(); if (t) this.say('say ' + t.replace(/[^\x20-\x7e]/g, '?').slice(0, 12)); }); b('Speed test', 'rate'); }
      else { b('New spot', 'spot'); b('Result → notebook', 'result'); }
    }
    async ask(title, message, confirmText, cmd) { if (await UI.confirm({ title, message, confirmText })) this.say(cmd); }
  }
  boards.push(new Desk(0), new Desk(1));
  if (has) navigator.serial.addEventListener('disconnect', e => boards.forEach(b => { if (b.port && (e.target === b.port || e.port === b.port)) b.close(); }));
  document.getElementById('deskPair').onsubmit = e => {
    e.preventDefault(); const mhz = Number(document.getElementById('deskMhz').value), id = Number(document.getElementById('deskId').value), on = boards.filter(b => b.port);
    if (!Number.isInteger(mhz) || mhz < 160 || mhz > 931 || !Number.isInteger(id) || id < 1 || id > 65534) { UI.toast('MHz from My module, and a pair number from 1 to 65534'); return; }
    if (!on.length) { UI.toast('Connect a board first'); return; }
    on.forEach(b => { b.say('mhz ' + mhz); setTimeout(() => b.say('id ' + id), 1800); });      // the board sets the module up after each one
    UI.toast(`Sent to ${on.length === 1 ? 'one board. Do the same with the other one' : 'both boards'}.`, 3500);
  };
})();

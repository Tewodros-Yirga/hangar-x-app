// Uploads a program to an Arduino Nano over USB (Web Serial), like avrdude does: the
// STK500 v1 protocol of the Nano's own bootloader. Writes only the program memory: what the
// receiver saved (its binding) stays. Every page is read back and compared.
//   await AvrUpload.flash(port, bytes, { progress: done01 => …, say: text => … })
window.AvrUpload = (() => {
  const OK = 0x10, INSYNC = 0x14, EOP = 0x20, PAGE = 128;
  const CHIPS = { '1e950f': 'ATmega328P', '1e9514': 'ATmega328', '1e9516': 'ATmega328PB' };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  class Link {
    constructor(port) { this.port = port; this.buf = []; this.wake = null; }
    async open(baudRate) {
      await this.port.open({ baudRate }); this.buf = []; this.closed = false;
      this.reader = this.port.readable.getReader(); this.writer = this.port.writable.getWriter();
      this.loop = (async () => { try { for (;;) { const { value, done } = await this.reader.read(); if (done) break; this.buf.push(...value); if (this.wake) this.wake(); } } catch { } this.closed = true; if (this.wake) this.wake(); })();
    }
    async close() {
      try { await this.reader.cancel(); } catch { }
      await this.loop; this.reader.releaseLock(); this.writer.releaseLock();
      try { await this.port.close(); } catch { }
    }
    async reset() {                                // DTR starts the bootloader, which listens for about a second
      await this.port.setSignals({ dataTerminalReady: false, requestToSend: false }); await sleep(100);
      await this.port.setSignals({ dataTerminalReady: true, requestToSend: true }); await sleep(60);
      this.buf = [];
    }
    async take(n, ms) {
      const end = Date.now() + ms;
      while (this.buf.length < n) {
        const left = end - Date.now();
        if (this.closed) throw new Error('The USB cable was unplugged');
        if (left <= 0) throw new Error('no answer');
        await new Promise(r => { const t = setTimeout(r, left); this.wake = () => { clearTimeout(t); r(); }; }); this.wake = null;
      }
      return this.buf.splice(0, n);
    }
    async ask(bytes, answer = 0, ms = 1000) {      // command -> INSYNC, answer bytes, OK
      await this.writer.write(Uint8Array.from([...bytes, EOP]));
      const r = await this.take(answer + 2, ms);
      if (r[0] !== INSYNC || r[r.length - 1] !== OK) throw new Error('The bootloader answered something unexpected');
      return r.slice(1, -1);
    }
    async sync() {
      for (let i = 0; i < 8; i++) {
        this.buf = [];
        try { await this.ask([0x30], 0, 150); await sleep(30); this.buf = []; return true; } catch (e) { if (this.closed) throw e; }
      }
      return false;
    }
  }

  async function flash(port, bytes, { progress = () => {}, say = () => {} } = {}) {
    if (!bytes.length || bytes.length > 30720) throw new Error('This program doesn\'t fit in a Nano');
    let link = null;
    for (const baud of [115200, 57600, 115200, 57600]) {        // new and old bootloader
      const l = new Link(port); await l.open(baud);
      let ok = false;
      try { await l.reset(); ok = await l.sync(); } catch (e) { await l.close(); throw e; }
      if (ok) { link = l; break; }
      await l.close();
    }
    if (!link) throw new Error('The Nano didn\'t answer. Unplug everything from D0 and D1, check the cable, and try again');
    try {
      const sig = (await link.ask([0x75], 3)).map(b => b.toString(16).padStart(2, '0')).join('');
      if (!CHIPS[sig]) throw new Error(`This isn't a Nano with an ATmega328 (chip ${sig})`);
      say(`${CHIPS[sig]} found. Writing…`);
      await link.ask([0x50]);
      const pages = Math.ceil(bytes.length / PAGE);
      const page = i => { const p = new Uint8Array(PAGE).fill(0xFF); p.set(bytes.subarray(i * PAGE, (i + 1) * PAGE)); return p; };
      const address = async i => { const w = i * PAGE / 2; await link.ask([0x55, w & 255, w >> 8]); };
      for (let i = 0; i < pages; i++) { await address(i); await link.ask([0x64, 0, PAGE, 0x46, ...page(i)], 0, 2000); progress((i + 1) / pages * 0.6); }
      say('Checking…');
      for (let i = 0; i < pages; i++) {
        await address(i);
        const back = await link.ask([0x74, 0, PAGE, 0x46], PAGE, 2000), want = page(i);
        if (back.some((b, k) => b !== want[k])) throw new Error('What was written doesn\'t match. Upload again; if it keeps failing, the Nano is bad');
        progress(0.6 + (i + 1) / pages * 0.4);
      }
      await link.ask([0x51]);
      return CHIPS[sig];
    } catch (e) { throw e.message === 'no answer' ? new Error('The Nano stopped answering. Unplug it, plug it in again and repeat the upload') : e; }
    finally { await link.close(); }
  }
  return { flash };
})();

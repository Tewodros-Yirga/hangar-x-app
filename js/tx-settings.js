// tx-settings.js — the transmitter's settings, over Bluetooth (or in the Sim).
// Protocol: rc-link-new/src/tx/phone_settings.h (keep the numbers in step).
// It can never arm, fly, or change anything while armed: the transmitter refuses.
//
//   TxSettings.open(TxSettings.bluetooth())      from a tap (the browser shows its chooser)
//   TxSettings.open(transport)                   transport: { name, start(onPage), send(bytes), stop(), hint(), beforeBind() }
const TxSettings = (() => {
  const C = { HELLO: 1, CODE: 2, MODEL: 3, NAME: 4, EXPO: 5, BIND: 6, LEARN_TAG: 7, FORGET_TAGS: 8, ADD_FINGER: 9, REMOVE_LOCK: 10 };
  const R = { OK: 1, NEED_CODE: 2, WRONG_CODE: 3, ARMED: 4, BAD: 5, NO_SENSOR: 6, LOCKED: 7, FULL: 8, FAILED: 9 };
  const F = { CODE_SHOWN: 1, PAIRED: 2, ARMED: 4, TAG_READER: 8, FINGER: 16, LOCKED: 32, LEARNING: 64, BINDING: 128 };
  const SET = '6e7a0003-4858-4b1d-9a3c-2f1e8d5c0a01';
  const NAME_LEN = 10;

  // A page from the transmitter -> what it means (null = a telemetry page: not ours)
  function decode(dv) {
    if (!dv || dv.byteLength < 1) return null;
    const p = dv.getUint8(0);
    if (p === 2 && dv.byteLength >= 16) {
      const b = i => dv.getUint8(i);
      return { page: 2, reply: b(1), cmd: b(2), result: b(3), flags: b(4), model: b(5), expo: b(6), expoYaw: b(7), fingers: b(8), fingerStep: b(9),
               tagModels: b(10), tags: b(11), linkId: dv.getUint16(12, true), lastTag: b(14), touches: b(15) };
    }
    if (p === 3 && dv.byteLength >= 12) {
      let name = ''; for (let i = 2; i < 12 && dv.getUint8(i); i++) name += String.fromCharCode(dv.getUint8(i));
      return { page: 3, model: dv.getUint8(1) & 7, name };
    }
    return null;
  }

  function bluetooth() {
    let device, chr, set, onValue, onGone;
    return {
      name: 'Bluetooth',
      async start(onPage, onLost) {
        if (!navigator.bluetooth) throw new Error('This browser has no Web Bluetooth: use Chrome on Android, Windows, Mac or Linux.');
        device = await navigator.bluetooth.requestDevice({ filters: [{ name: QuadSource.NAME }], optionalServices: [QuadSource.SERVICE] });
        onGone = () => onLost('The transmitter disconnected.');
        device.addEventListener('gattserverdisconnected', onGone);
        const svc = await (await device.gatt.connect()).getPrimaryService(QuadSource.SERVICE);
        try { set = await svc.getCharacteristic(SET); }
        catch { throw new Error('This transmitter has older firmware without phone settings: upload rc-link-new (tx) again.'); }
        chr = await svc.getCharacteristic(QuadSource.TLM);
        onValue = e => onPage(e.target.value);
        chr.addEventListener('characteristicvaluechanged', onValue);
        await chr.startNotifications();
      },
      send: bytes => set.writeValueWithResponse(bytes),
      stop() {
        if (chr && onValue) chr.removeEventListener('characteristicvaluechanged', onValue);
        if (device) { device.removeEventListener('gattserverdisconnected', onGone); if (device.gatt?.connected) device.gatt.disconnect(); }
      },
    };
  }

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (text, onclick, cls = 'btn') => { const b = el('button', cls, text); b.type = 'button'; b.onclick = onclick; return b; };

  async function open(tp) {
    const names = Array(8).fill('');
    let st = null, waiting = null, seen = null, api = null, stage = 'connect', closed = false, dirtyExpo = false, dirtyName = false;

    const WORDS = {
      [R.NEED_CODE]: 'The code ran out: connect again for a new one.', [R.WRONG_CODE]: 'Wrong code. Look at the transmitter\'s screen again.',
      [R.ARMED]: 'Not while armed. Disarm first.', [R.BAD]: 'The transmitter didn\'t accept that value.',
      [R.NO_SENSOR]: 'That sensor isn\'t answering: check its wires.', [R.LOCKED]: 'Locked: touch the fingerprint sensor with a saved finger first.',
      [R.FULL]: 'No room left: remove the saved ones first.', [R.FAILED]: 'It didn\'t work: see the transmitter\'s screen.',
    };
    const onPage = dv => {
      const p = decode(dv); if (!p || closed) return;
      if (p.page === 3) { if (names[p.model] !== p.name) { names[p.model] = p.name; draw(); } return; }
      st = p;
      if (waiting && p.cmd === waiting.cmd && p.reply !== waiting.before) { const w = waiting; waiting = null; clearTimeout(w.timer); seen = p.reply; w.done(p.result); }
      else if (!waiting) seen = p.reply;
      if (stage === 'settings' && !(p.flags & F.PAIRED)) { stage = 'lost'; note('The transmitter restarted or let go of the connection. Close this and connect again.', true); }
      draw();
    };
    // One command at a time; resolves with its result code.
    const ask = async (bytes, ms = 5000) => {
      if (waiting) return null;
      const done = new Promise((res, rej) => { waiting = { cmd: bytes[0], before: seen, done: res, timer: setTimeout(() => { waiting = null; rej(new Error('No answer from the transmitter.')); }, ms) }; });
      done.catch(() => {});
      draw();
      try { await tp.send(Uint8Array.from(bytes)); return await done; }
      catch (e) { if (waiting) { clearTimeout(waiting.timer); waiting = null; } throw e; }
      finally { draw(); }
    };
    let msg, body;
    const note = (t, bad) => { if (msg) { msg.textContent = t || ''; msg.className = `txs-msg${bad ? ' bad' : ''}`; } };
    const run = async (bytes, okText, ms) => {
      try {
        const r = await ask(bytes, ms); if (r == null) return false;
        note(r === R.OK ? okText : WORDS[r] || `Refused (${r}).`, r !== R.OK); return r === R.OK;
      } catch (e) { if (!closed) note(e.message, true); return false; }
    };

    const ui = {};
    const section = (title, info) => { const s = el('section', 'txs-sec'); s.append(el('h3', '', title)); if (info) s.append(el('p', 'txs-info', info)); body.append(s); return s; };
    const row = (...kids) => { const d = el('div', 'txs-row'); d.append(...kids); return d; };
    function showCode() {
      stage = 'code'; body.replaceChildren();
      const f = el('form', 'txs-code'), i = el('input');
      i.inputMode = 'numeric'; i.maxLength = 7; i.autocomplete = 'off'; i.placeholder = '000 000'; i.setAttribute('aria-label', 'The 6-digit code on the transmitter');
      const ok = btn('Connect', null, 'btn primary'); ok.type = 'submit'; ok.onclick = null;
      f.append(el('p', 'txs-info', tp.hint?.() || 'The transmitter\'s screen now shows 6 digits (also on USB serial, if it has no screen). Type them here:'), i, ok);
      f.onsubmit = async e => {
        e.preventDefault();
        const v = i.value.replace(/\D/g, ''); if (v.length !== 6) { note('The code has 6 digits.', true); return; }
        const n = +v;
        try {
          const r = await ask([C.CODE, n & 255, n >> 8 & 255, n >> 16 & 255]);
          if (r === R.OK) { note(''); showSettings(); }
          else if (r != null) { note(WORDS[r] || 'Refused.', true); i.select(); if (r === R.NEED_CODE) hello(); }
        } catch (err) { note(err.message, true); }
      };
      body.append(f); setTimeout(() => i.focus(), 50);
    }
    function showSettings() {
      stage = 'settings'; body.replaceChildren();
      ui.armed = el('p', 'txs-armed', 'Armed: nothing can be changed until you disarm.'); body.append(ui.armed);

      let s = section('Aircraft', 'One model number per aircraft: its receiver obeys only that one.');
      ui.models = el('div', 'txs-models'); ui.m = [];
      for (let m = 0; m < 8; m++) { const b = btn('', () => { dirtyName = false; run([C.MODEL, m], `Model ${m} selected.`); }, 'txs-model'); ui.m.push(b); ui.models.append(b); }
      ui.name = el('input'); ui.name.maxLength = NAME_LEN; ui.name.placeholder = 'e.g. QUAD'; ui.name.setAttribute('aria-label', 'Name of this model');
      ui.name.oninput = () => { dirtyName = true; };
      ui.saveName = btn('Save name', async () => {
        const t = ui.name.value.replace(/[^\x20-\x7e]/g, '').trim(), m = st.model;
        if (await run([C.NAME, m, ...[...t].map(c => c.charCodeAt(0))], 'Name saved.')) { names[m] = t; dirtyName = false; draw(); }
      });
      ui.bind = btn('Bind its receiver', async () => {
        tp.beforeBind?.(); note('Binding, up to 20 s. The receiver must be in bind mode (A5 to GND at power-up).');
        await run([C.BIND], 'Bound: this receiver now obeys this model. Remove the A5 wire.', 26000);
      });
      s.append(ui.models, row(ui.name, ui.saveName, ui.bind));

      s = section('Stick feel (expo)', 'Higher = gentler around the middle. Full stick stays full stick.');
      const slider = (label, k) => {
        const l = el('label', 'txs-slide'), i = el('input'), v = el('b'); i.type = 'range'; i.min = 0; i.max = 70; i.step = 5;
        i.oninput = () => { dirtyExpo = true; v.textContent = `${i.value}%`; }; l.append(el('span', '', label), i, v); ui[k] = i; ui[`${k}V`] = v; return l;
      };
      ui.saveExpo = btn('Save', async () => { if (await run([C.EXPO, +ui.expo.value, +ui.yaw.value], 'Stick feel saved.')) { dirtyExpo = false; draw(); } });
      s.append(slider('Roll / pitch', 'expo'), slider('Yaw / rudder', 'yaw'), row(ui.saveExpo));

      s = section('Aircraft tags', 'Stick a tag on each aircraft: touching it selects the right model.');
      ui.tagSt = el('p', 'txs-st');
      ui.learn = btn('Tie a tag to this model', () => run([C.LEARN_TAG], 'Hold the tag to the reader (20 s).'));
      ui.forget = btn('Forget this model\'s tags', async () => {
        if (await run([C.FORGET_TAGS, st.model], 'Tags forgotten.')) draw();
      });
      s.append(ui.tagSt, row(ui.learn, ui.forget));

      s = section('Pilot lock', 'With a finger saved, the transmitter arms only after a touch.');
      ui.lockSt = el('p', 'txs-st');
      ui.addF = btn('Add a finger', () => run([C.ADD_FINGER], 'Touch the sensor, lift, touch again.'));
      let sure = 0;
      ui.offF = btn('Remove the lock', () => {
        if (Date.now() - sure > 4000) { sure = Date.now(); note('This erases every saved finger. Press again to do it.', true); return; }
        sure = 0; run([C.REMOVE_LOCK], 'Lock removed.');
      });
      s.append(ui.lockSt, row(ui.addF, ui.offF));
      draw();
    }
    function draw() {
      if (stage !== 'settings' && stage !== 'lost' || !st || !ui.m) return;
      const f = st.flags, off = !!waiting || !!(f & F.ARMED) || stage === 'lost';
      ui.armed.hidden = !(f & F.ARMED);
      ui.m.forEach((b, m) => {
        b.replaceChildren(el('b', '', `M${m}`), el('small', '', names[m] || '–'));
        b.classList.toggle('on', m === st.model); b.setAttribute('aria-pressed', m === st.model); b.classList.toggle('has-tag', !!(st.tagModels >> m & 1)); b.disabled = off;
        b.title = `Model ${m}${st.tagModels >> m & 1 ? ' · has a tag' : ''}`;
      });
      if (!dirtyName && document.activeElement !== ui.name) ui.name.value = names[st.model];
      if (!dirtyExpo) { ui.expo.value = st.expo; ui.yaw.value = st.expoYaw; ui.expoV.textContent = `${st.expo}%`; ui.yawV.textContent = `${st.expoYaw}%`; }
      const rd = !!(f & F.TAG_READER), fg = !!(f & F.FINGER);
      ui.tagSt.textContent = !rd ? 'No tag reader fitted (or not answering).' : f & F.LEARNING ? `Hold the tag for model ${st.model} to the reader…`
        : `${st.tags} tag${st.tags === 1 ? '' : 's'} saved${st.tagModels >> st.model & 1 ? ', this model has one' : ', none for this model'}.`;
      ui.lockSt.textContent = !fg ? 'No fingerprint sensor fitted (or not answering).' : st.fingerStep ? ['', 'Touch the sensor.', 'Lift your finger.', 'Same finger again.'][Math.min(3, st.fingerStep)]
        : !st.fingers ? 'No finger saved: the lock is off.' : `${st.fingers} finger${st.fingers === 1 ? '' : 's'} saved · ${f & F.LOCKED ? 'locked now' : 'unlocked'}.`;
      ui.learn.disabled = off || !rd; ui.forget.disabled = off || !(st.tagModels >> st.model & 1);
      ui.addF.disabled = off || !fg; ui.offF.disabled = off || !st.fingers;
      for (const k of ['saveName', 'bind', 'saveExpo', 'name', 'expo', 'yaw']) ui[k].disabled = off;
    }
    async function hello() {
      try {
        const r = await ask([C.HELLO]);
        if (r === R.OK) showSettings(); else if (r === R.NEED_CODE) showCode();
        else if (r === R.LOCKED) note('Too many wrong codes. Switch the transmitter off and on, then try again.', true);
      } catch (e) { note(e.message, true); }
    }
    const done = UI.modal({ title: 'Transmitter settings', side: 'right', buttons: [{ label: 'Close', onClick: a => a.close(null) }],
      build: a => { api = a; msg = el('p', 'txs-msg', `Connecting (${tp.name})…`); msg.setAttribute('role', 'status'); body = el('div', 'txs'); a.body.append(msg, body); } });
    done.then(() => { closed = true; if (waiting) { clearTimeout(waiting.timer); waiting = null; } tp.stop(); });
    try { await tp.start(onPage, t => { if (!closed) { stage = 'lost'; note(`${t} Close this and connect again.`, true); draw(); } }); if (closed) { tp.stop(); return; } note(''); await hello(); }
    catch (e) { if (!closed) { if (e.name === 'NotFoundError') api.close(null); else note(e.message, true); } }
    return done;
  }
  return { open, bluetooth, decode, C, R, F };
})();

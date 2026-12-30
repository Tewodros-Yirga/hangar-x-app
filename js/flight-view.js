// flight-view.js — Live screen, "Big numbers": only what matters while flying, large enough to
// read in the sun at arm's length, with the buttons at the bottom where a thumb reaches them.
// It repeats what the Live screen already worked out (js/app.js calls update() after drawing).
const FlightView = (() => {
  const $ = id => document.getElementById(id), T = {};
  let box = null, back = null, armedAt = 0, flewMs = 0, wasArmed = false;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const put = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  const isOpen = () => !!box && !box.hidden;

  function build() {
    box = el('div', 'fv'); box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Big numbers');
    T.alert = el('div', 'fv-alert'); T.state = el('div', 'fv-state'); T.link = el('span', 'fv-link'); T.phase = el('b'); T.state.append(T.link, T.phase);
    const grid = el('div', 'fv-grid');
    for (const [k, name] of [['batt', 'Battery'], ['height', 'Height'], ['home', 'Home'], ['sig', 'Signal'], ['time', 'Time']]) {
      const d = el('div', `fv-t fv-${k}`), v = el('div', 'fv-v'); T[k] = d; T[`${k}N`] = el('small', '', name); T[`${k}V`] = el('b'); T[`${k}U`] = el('i'); T[`${k}S`] = el('span', 'fv-s');
      v.append(T[`${k}V`], T[`${k}U`]); d.append(T[`${k}N`], v, T[`${k}S`]); grid.append(d);
    }
    const bar = el('div', 'fv-bar'), btn = (text, cls, fn) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; bar.append(b); return b; };
    T.exit = btn('Close', 'fv-b', close);
    T.sun = btn('Sunlight', 'fv-b', () => { const s = Settings.get(); s.daylight = !s.daylight; Settings.save(s); T.sun.setAttribute('aria-pressed', !!s.daylight); });
    T.sun.setAttribute('aria-pressed', !!Settings.get().daylight);
    T.rec = btn('REC', 'fv-b fv-rec', () => $('rec').click());
    box.append(T.alert, T.state, grid, bar); document.body.append(box);
    box.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      if (e.key === 'Tab') {                                  // stay inside
        const b = [...bar.children], i = b.indexOf(document.activeElement); e.preventDefault(); b[(i + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus();
      }
    });
  }
  function open(from) {
    if (!box) build();
    back = from || document.activeElement; box.hidden = false; document.documentElement.classList.add('fv-on'); T.exit.focus();
    history.pushState({ fv: 1 }, '');                         // the phone's Back button closes it
  }
  function hide() { if (!isOpen()) return; box.hidden = true; document.documentElement.classList.remove('fv-on'); back?.focus?.(); }
  function close() { if (history.state?.fv) history.back(); else hide(); }
  addEventListener('popstate', hide);

  // The aircraft's own armed time (keeps counting while the link is lost; kept after landing)
  function armed(on, now = Date.now()) {
    if (on && !wasArmed) armedAt = now;
    if (on) flewMs = now - armedAt;
    wasArmed = on;
  }
  function reset() { armedAt = flewMs = 0; wasArmed = false; }

  // v: { f, U, link, stale, alert, info, low, cellV, real, recMs }
  function update(v) {
    if (!isOpen()) return;
    const { f, U } = v, txt = id => $(id).textContent;
    put(T.alert, v.alert); T.alert.classList.toggle('show', !!v.alert); T.alert.classList.toggle('info', v.info);
    put(T.link, txt('badge')); T.link.className = `fv-link ${v.link}`; put(T.phase, txt('phase'));
    put(T.battV, txt('batt')); put(T.battU, '%'); put(T.battS, v.cellV != null ? `${v.cellV.toFixed(2)} V per cell` : ''); T.batt.classList.toggle('bad', !!v.low);
    put(T.heightV, f && Number.isFinite(f.altitude) ? String(Math.round(U.alt(f.altitude))) : '--'); put(T.heightU, U.altShort);
    const h = txt('homeDist').split(' '); put(T.homeV, h[0]); put(T.homeU, h[1] || ''); put(T.homeS, txt('homeBrg') !== '--' ? `go ${txt('homeBrg')}` : '');
    put(T.sigV, txt('rssi')); put(T.sigU, txt('rssiUnit').replace('% link', '%')); T.sig.classList.toggle('bad', v.link === 'lost' || v.link === 'weak');
    const ms = v.real ? (wasArmed ? Date.now() - armedAt : flewMs) : v.recMs, s = Math.floor(ms / 1000);
    put(T.timeN, v.real ? (wasArmed ? 'Armed for' : 'Last flight') : 'Recording'); put(T.timeV, ms ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '0:00');
    for (const k of ['batt', 'height', 'home']) T[k].classList.toggle('old', !!v.stale);
    put(T.heightN, v.stale ? 'Height (last)' : 'Height'); put(T.homeN, v.stale ? 'Home (last)' : 'Home'); put(T.battN, v.stale ? 'Battery (last)' : 'Battery');
    put(T.rec, v.recOn ? 'Stop' : 'REC'); T.rec.classList.toggle('on', !!v.recOn);
  }
  return { open, isOpen, update, armed, reset };
})();

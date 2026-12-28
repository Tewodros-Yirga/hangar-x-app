// callouts.js — hands-free spoken callouts (the browser's own speechSynthesis, no
// downloads). Pages call Callouts.update(state) with a plain summary of the aircraft
// several times a second; it speaks only on CHANGES ("Armed", "Altitude hold",
// "Home set", "Link lost", "Battery low, 10.6 volts") and repeats warnings at a
// calm interval while they last. Urgent ones cut in; the rest queue.
const Callouts = (() => {
  const ok = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const MODE_WORDS = {
    'Flying': 'Stabilise', 'Alt hold': 'Altitude hold', 'Pos hold': 'Position hold', 'RTH': 'Returning home', 'FS glide': 'Link lost, gliding down',
    'Auto-land': 'Link lost, landing', 'Battery land': 'Battery critical, landing', 'RTH · climb': 'Returning home',
    'RTH · fly home': 'Returning home', 'RTH · hover': 'Returning home', 'RTH · land': 'Landing at home', 'Land now': 'Landing now',
    'IMU FAILED': 'I M U failed, motors stopped', 'Alt hold (n/a)': 'Altitude hold',
  };
  let enabled = false;
  const st = { armed: null, mode: null, home: null, link: 'ok', batt: 'ok', warn: '' };
  const lastSaid = new Map();                 // text -> time, so repeats stay calm

  function say(text, { urgent = false, every = 0 } = {}) {
    if (!enabled || !ok || !text) return;
    const now = Date.now(), prev = lastSaid.get(text) || 0;
    if (every && now - prev < every) return;
    lastSaid.set(text, now);
    if (urgent) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.05; u.pitch = urgent ? 1.15 : 1;
    speechSynthesis.speak(u);
  }

  // s: { armed, mode, why, home, linkPct, linkLost, battLow, battCrit, volts, warn }
  function update(s) {
    if (!s) return;
    if (st.armed !== null && s.armed !== st.armed) say(s.armed ? 'Armed' : 'Disarmed', { urgent: true });
    st.armed = s.armed;

    const mode = s.mode ? (MODE_WORDS[s.mode] || s.mode) : null;
    if (mode && st.mode !== null && mode !== st.mode && s.armed) {
      const why = (s.why || '').split(' · ')[0];      // an automatic phase: say why too
      say(why && !mode.toLowerCase().includes(why.toLowerCase()) ? `${mode}. ${why}` : mode);
    }
    st.mode = mode;

    if (st.home === false && s.home) say('Home set');
    st.home = s.home == null ? st.home : !!s.home;

    const link = s.linkLost ? 'lost' : s.linkPct != null && s.linkPct < 80 ? 'weak' : 'ok';
    if (link === 'lost') say('Link lost', { urgent: st.link !== 'lost', every: st.link === 'lost' ? 20000 : 0 });
    else if (link === 'weak') say('Link weak', { every: 20000 });
    else if (st.link === 'lost') say('Link restored');
    st.link = link;

    const v = Number.isFinite(s.volts) && s.volts > 0 ? `, ${s.volts.toFixed(1)} volts` : '';
    const batt = s.battCrit ? 'crit' : s.battLow ? 'low' : 'ok';
    if (batt === 'crit') say(`Battery critical${v}. Land now`, { urgent: st.batt !== 'crit', every: 15000 });
    else if (batt === 'low') say(`Battery low${v}`, { every: 30000 });
    st.batt = batt;

    const warn = (s.warn || '').split(' · ')[0];
    if (warn && warn !== st.warn) say(warn.replace(/^Won't/, 'Will not'), { every: 8000 });
    st.warn = warn;
  }

  function reset() { Object.assign(st, { armed: null, mode: null, home: null, link: 'ok', batt: 'ok', warn: '' }); lastSaid.clear(); }
  return {
    supported: ok,
    get enabled() { return enabled; },
    set enabled(v) { enabled = !!v; if (!enabled && ok) speechSynthesis.cancel(); },
    update, reset, say: t => say(t, { urgent: true }),
  };
})();

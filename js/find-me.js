// Find my aircraft: remembers where a REAL aircraft was last seen (nRF24 link or LoRa tracker,
// over Bluetooth) and leads you there: distance, direction arrow, how old the position is.
// The position stays in this browser. It leaves it only when you press "Open in maps".
window.Finder = (() => {
  const KEY = 'hangarx.lastSeen';
  const D = Math.PI / 180;
  let last = null, savedAt = 0;
  try { const p = JSON.parse(localStorage.getItem(KEY)); if (p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Number.isFinite(p.t)) last = p; } catch { /* nothing saved */ }

  // p = { lat, lon, ageS, atLeast, noAge, altFt, name }   atLeast: at least that old. noAge: the tracker's
  // ground unit had it from before a restart, nobody knows when: only better than nothing.
  function seen(p) {
    if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon) || !(p.lat || p.lon)) return;
    if (p.noAge && last) return;
    const t = Date.now() - (p.ageS || 0) * 1000;
    if (last && !last.noAge && t < last.t - 2000) return;                     // older than what we have
    if (last && p.atLeast && last.lat === p.lat && last.lon === p.lon && !last.noAge) return; // same place, age unknown: keep the better age
    last = { lat: p.lat, lon: p.lon, t, atLeast: !!p.atLeast, noAge: !!p.noAge, altFt: Number.isFinite(p.altFt) ? Math.round(p.altFt) : null, name: p.name || 'Aircraft' };
    if (Date.now() - savedAt > 2000) save();
  }
  function save() { if (!last) return; savedAt = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(last)); } catch { /* storage full: still in memory */ } }
  addEventListener('pagehide', save);

  // metres and degrees from north, a -> b
  function way(a, b) {
    const la = a.lat * D, lb = b.lat * D, dl = (b.lon - a.lon) * D;
    const h = Math.sin((lb - la) / 2) ** 2 + Math.cos(la) * Math.cos(lb) * Math.sin(dl / 2) ** 2;
    return { m: 12742000 * Math.asin(Math.min(1, Math.sqrt(h))),
             deg: (Math.atan2(Math.sin(dl) * Math.cos(lb), Math.cos(la) * Math.sin(lb) - Math.sin(la) * Math.cos(lb) * Math.cos(dl)) / D + 360) % 360 };
  }
  const ago = s => s < 5 ? 'now' : s < 100 ? `${Math.round(s)} s ago` : s < 5400 ? `${Math.round(s / 60)} min ago` : s < 129600 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} days ago`;
  const dist = m => m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`;
  const WIND = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function open(origin) {
    if (!last) {
      UI.modal({ title: 'Find my aircraft', origin,
        message: 'No position yet. Connect the aircraft or its LoRa tracker with "Aircraft (Bluetooth)". From then on this page remembers the last place it was seen, even after the signal is gone.',
        buttons: [{ label: 'Close', primary: true, onClick: a => a.close(null) }] });
      return;
    }
    let me = null, meT = 0, err = '', compass = null, compassT = 0, watch = null, timer = null, turn = 0;
    const U = Settings.units();
    const dial = el('div', 'find-dial'), arrow = el('div', 'find-arrow'), big = el('div', 'find-m', '--'), way1 = el('div', 'find-way'), info = el('p', 'find-info'), pos = el('p', 'find-pos');
    arrow.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 6 78 84 50 68 22 84Z"/></svg>';
    dial.append(el('i', 'find-top'), arrow);
    const onTurn = e => {
      if (e.alpha == null || e.absolute === false) return;
      let c = PhoneSource.headingFrom(e.alpha, e.beta, e.gamma);
      const flat = Math.cos(e.beta * D) * Math.cos(e.gamma * D);
      if (Math.abs(flat) > 0.866) c += (screen.orientation && screen.orientation.angle) || 0;     // lying flat: the top of the picture, not of the phone
      compass = (c + 360) % 360; compassT = Date.now(); draw();
    };
    function draw() {
      const w = me && way(me, last), age = Math.max(0, (Date.now() - last.t) / 1000), hasC = compass != null && Date.now() - compassT < 3000;
      big.textContent = w ? dist(w.m) : '--';
      const near = w && w.m < Math.max(8, me.acc || 0);
      if (w) {
        const want = w.deg - (hasC ? compass : 0); turn += ((want - turn) % 360 + 540) % 360 - 180;      // the short way round
        arrow.style.transform = `rotate(${turn.toFixed(1)}deg)`;
      }
      dial.classList.toggle('idle', !w); dial.classList.toggle('near', !!near);
      way1.textContent = !w ? (err || 'Looking for your own position…') : near ? 'You are there. Look around, also up in the trees.' : hasC ? `Follow the arrow · ${WIND[Math.round(w.deg / 45) % 8]}` : `Walk ${WIND[Math.round(w.deg / 45) % 8]} (${Math.round(w.deg) % 360}°) · no compass here: up is north`;
      info.textContent = `${last.noAge ? 'Seen before the tracker restarted, time unknown' : `Last seen ${last.atLeast ? 'more than ' : ''}${ago(age)}`}${last.altFt != null ? ` at ${Math.round(U.alt(last.altFt))} ${U.altShort} height` : ''}${me ? ` · your GPS ±${Math.round(me.acc)} m${Date.now() - meT > 15000 ? ' (old)' : ''}` : ''}`;
      pos.textContent = `${last.name} · ${last.lat.toFixed(6)}, ${last.lon.toFixed(6)}`;
    }
    const at = () => `${last.lat.toFixed(6)},${last.lon.toFixed(6)}`;
    UI.modal({ title: 'Find my aircraft', side: 'center',
      build(api) { const box = el('div', 'find'); way1.setAttribute('aria-live', 'polite'); box.append(dial, big, way1, info, pos); api.body.append(box); draw(); },
      buttons: [
        { label: 'Copy position', onClick: () => navigator.clipboard?.writeText(at()).then(() => UI.toast('Position copied'), () => UI.toast(at(), 6000)) },
        { label: 'Open in maps', onClick: () => { /Android/i.test(navigator.userAgent) ? location.href = `geo:${at()}?q=${at()}(Aircraft)` : window.open(`https://www.openstreetmap.org/?mlat=${last.lat}&mlon=${last.lon}#map=18/${last.lat}/${last.lon}`, '_blank', 'noopener'); } },
        { label: 'Close', primary: true, onClick: a => a.close(null) }],
    }).then(() => { clearInterval(timer); if (watch != null) navigator.geolocation.clearWatch(watch); removeEventListener('deviceorientationabsolute', onTurn); });
    addEventListener('deviceorientationabsolute', onTurn);
    timer = setInterval(draw, 1000);
    if (navigator.geolocation) watch = navigator.geolocation.watchPosition(p => { me = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy || 0 }; meT = Date.now(); err = ''; draw(); },
      e => { if (!me) { err = e.code === 1 ? 'Allow location for this page to see distance and direction.' : 'No GPS position yet. Go outside, under open sky.'; draw(); } }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
    else { err = 'This device has no GPS.'; draw(); }
  }
  return { seen, open, way, get last() { return last; } };
})();

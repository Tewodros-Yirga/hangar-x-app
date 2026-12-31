// route-plan.js — "Plan a flight": points on the map, then what each leg takes with today's wind and air, whether the
// battery and your limits allow it, and files for other map apps (GPX, KML). The flight controller does NOT fly this
// route by itself: you fly it, and the Live map shows the next point.
const RoutePlan = (() => {
  'use strict';
  const KEY = 'hangarx.route', D = Math.PI / 180, R = 6371000;
  // ---- the sums (tested in tools/test-calcs.mjs) ----
  const dist = (a, b) => { const p = (b[0] - a[0]) * D, l = (b[1] - a[1]) * D, h = Math.sin(p / 2) ** 2 + Math.cos(a[0] * D) * Math.cos(b[0] * D) * Math.sin(l / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(h))); };
  const bearing = (a, b) => { const l = (b[1] - a[1]) * D; return (Math.atan2(Math.sin(l) * Math.cos(b[0] * D), Math.cos(a[0] * D) * Math.sin(b[0] * D) - Math.sin(a[0] * D) * Math.cos(b[0] * D) * Math.cos(l)) / D + 360) % 360; };
  // air at the field: density compared with sea level, and the height at which standard air is this thin
  function air(elev, temp) { const p = 101325 * (1 - 2.25577e-5 * elev) ** 5.25588, rho = p / (287.05 * (temp + 273.15)); return { rho, sigma: rho / 1.225, da: (1 - (rho / 1.225) ** (1 / 4.25588)) / 2.25577e-5 }; }
  // each leg: how fast over the ground and which way the nose points (the wind triangle). null = the wind is stronger than the aircraft
  function legs(pts, { speed, wind = 0, from = 0 }) {
    return pts.slice(1).map((b, i) => { const a = pts[i], m = dist(a, b), brg = bearing(a, b), x = wind * Math.sin((from - brg) * D), h = wind * Math.cos((from - brg) * D), k = speed * speed - x * x, gs = k > 0 ? Math.sqrt(k) - h : 0;
      return { m, brg, gs: gs > 0.5 ? gs : null, s: gs > 0.5 ? m / gs : null, nose: k > 0 ? (brg + Math.asin(x / speed) / D + 360) % 360 : null }; });
  }
  function plan(r) {
    const A = air(r.elev, r.temp), speed = r.speed / Math.sqrt(A.sigma), pts = r.back && r.pts.length > 1 ? [...r.pts, r.pts[0]] : r.pts, L = legs(pts, { speed, wind: r.wind, from: r.from }), total = L.reduce((t, l) => t + l.m, 0), sec = L.some(l => l.s == null) ? null : L.reduce((t, l) => t + l.s, 0), far = r.pts.length ? Math.max(...r.pts.map(p => dist(r.pts[0], p))) : 0;
    const say = [], add = (bad, t) => say.push([bad, t]);
    if (sec == null) add(2, 'The wind is stronger than your speed on one leg: the aircraft would not get there.');
    else if (sec > 0) { const use = sec / 60 / r.minutes; if (use > 0.95) add(2, `Too long: ${(sec / 60).toFixed(1)} minutes of flying, one battery lasts ${r.minutes}.`); else if (use > 0.7) add(1, `Tight: it takes ${Math.round(use * 100)} % of the battery. Stay under 70 %, so there is something left for landing.`); else add(0, `Battery: about ${Math.round(use * 100)} % of it.`); }
    if (r.maxDist && far > r.maxDist) add(1, `${Math.round(far)} m away at the farthest point: your limit in Settings is ${Math.round(r.maxDist)} m. Past a few hundred meters you can't see which way it points.`);
    if (r.maxAlt && r.height > r.maxAlt) add(1, `${r.height} m is higher than your limit of ${Math.round(r.maxAlt)} m.`);
    if (!r.quad && r.wind > r.speed * 0.5) add(1, 'More than half your flying speed is wind: wait for a calmer day.');
    return { air: A, speed, legs: L, total, sec, far, say, pts };
  }
  const esc = s => String(s).replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]), f7 = v => (+v).toFixed(7);
  const closed = r => (r.back && r.pts.length > 1 ? [...r.pts, r.pts[0]] : r.pts);
  const gpx = r => `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Hangar-X" xmlns="http://www.topografix.com/GPX/1/1">\n<rte><name>${esc(r.name || 'Hangar-X route')}</name>\n${closed(r).map((p, i) => `<rtept lat="${f7(p[0])}" lon="${f7(p[1])}"><ele>${r.elev + r.height}</ele><name>${i ? i + 1 : 'Start'}</name></rtept>`).join('\n')}\n</rte>\n</gpx>\n`;
  const kml = r => `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${esc(r.name || 'Hangar-X route')}</name>\n<Placemark><name>Route</name><LineString><extrude>1</extrude><altitudeMode>relativeToGround</altitudeMode><coordinates>${closed(r).map(p => `${f7(p[1])},${f7(p[0])},${r.height}`).join(' ')}</coordinates></LineString></Placemark>\n${r.pts.map((p, i) => `<Placemark><name>${i ? i + 1 : 'Start'}</name><Point><coordinates>${f7(p[1])},${f7(p[0])},0</coordinates></Point></Placemark>`).join('\n')}\n</Document></kml>\n`;
  // flying it: which point is next. It counts as reached within `near` meters
  function follower(pts, near = 25) { let i = 1; return ll => { while (i < pts.length && dist(ll, pts[i]) < near) i++; return i >= pts.length ? { done: true } : { n: i + 1, m: dist(ll, pts[i]), brg: bearing(ll, pts[i]) }; }; }
  const api = { dist, bearing, air, legs, plan, gpx, kml, follower, load: () => { try { const r = JSON.parse(localStorage.getItem(KEY)); return r && Array.isArray(r.pts) ? r : null; } catch { return null; } }, closed };
  if (typeof document === 'undefined') return api;

  // ---- the screen ----
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const FIELDS = [['speed', 'Speed', 'm/s', 2, 60, 'Cruising speed as the aircraft feels it (at sea level). In thin air it really flies faster; that is worked out for you.'], ['height', 'Height', 'm', 5, 300, 'Above the ground.'], ['minutes', 'Battery lasts', 'min', 1, 90, 'Minutes of flying on a full battery. Until you have measured it, this is a guess: take it low.'], ['wind', 'Wind', 'm/s', 0, 20, 'At flying height it is stronger than on the ground.'], ['from', 'Wind from', '°', 0, 360, '0 = north, 90 = east, 180 = south, 270 = west.'], ['temp', 'Temperature', '°C', -10, 50, 'Warm air is thinner.'], ['elev', 'Field height', 'm', 0, 4500, 'Above sea level. Addis Ababa: about 2,300 m.']];
  api.open = (origin, SET, here) => {
    const quad = /quad|copter/i.test(SET.aircraftType || '') || /quad/i.test(SET.aircraftName || ''), r = { pts: [], back: true, speed: quad ? 6 : Math.max(5, Math.round((SET.vcruise || 25) * 0.5144)), height: 40, minutes: 8, wind: 0, from: 270, temp: 22, elev: 2300, name: '', ...api.load() }; Object.assign(r, { quad, maxDist: SET.maxDistM, maxAlt: SET.maxAltFt ? SET.maxAltFt * 0.3048 : 0 });
    let map = null, line, marks = [];
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...r, quad: undefined, maxDist: undefined, maxAlt: undefined })); } catch { UI.toast('Could not save: storage is full'); } dispatchEvent(new Event('hx-route')); };
    const file = (text, type, ext) => { const a = el('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = `hangarx-route.${ext}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
    const need = f => () => { if (r.pts.length < 2) return UI.toast('Tap at least two points on the map first'); f(); };
    return UI.modal({ title: 'Plan a flight', origin, side: 'center', buttons: [{ label: 'GPX', onClick: need(() => file(gpx(r), 'application/gpx+xml', 'gpx')) }, { label: 'KML', onClick: need(() => file(kml(r), 'application/vnd.google-earth.kml+xml', 'kml')) }, { label: 'Done', primary: true, onClick: m => m.close(true) }], build: m => {
      const box = el('div', 'rp'), left = el('div', 'rp-left'), pane = el('div', 'rp-map'), bar = el('div', 'rp-bar'), side = el('div', 'rp-side'), sum = el('div', 'rp-sum'), say = el('div', 'rp-say'), form = el('div', 'rp-form'), list = el('ol', 'rp-legs'), airNote = el('p', 'rp-air');
      const b = (t, f) => { const x = el('button', 'btn', t); x.type = 'button'; x.onclick = f; bar.append(x); return x; };
      b('Undo', () => { r.pts.pop(); draw(); }); b('Clear', () => { r.pts = []; draw(); }); const back = b('', () => { r.back = !r.back; draw(); });
      for (const [k, name, unit, lo, hi, info] of FIELDS) { const l = el('label', '', name), i = el('input'); l.title = info; i.type = 'number'; i.min = lo; i.max = hi; i.step = k === 'speed' || k === 'wind' ? 0.5 : 1; i.value = r[k]; i.inputMode = 'decimal'; i.oninput = () => { const v = Number(i.value), ok = i.value !== '' && v >= lo && v <= hi; i.setAttribute('aria-invalid', String(!ok)); if (ok) { r[k] = v; draw(true); } }; const w = el('span', 'rp-in'); w.append(i, el('i', '', unit)); l.append(w); form.append(l); }
      say.setAttribute('aria-live', 'polite'); left.append(pane, bar); side.append(sum, say, form, airNote, list, el('p', 'rp-air', 'You fly this route yourself: the aircraft does not follow it. Near a city or an airport you may need permission first.')); box.append(left, side); m.body.append(box);
      function draw(keep) {
        const P = plan(r), t = P.sec == null ? '–' : `${Math.floor(P.sec / 60)}:${String(Math.round(P.sec % 60)).padStart(2, '0')}`; back.textContent = r.back ? 'Ends at the start' : 'Ends at the last point'; back.setAttribute('aria-pressed', String(!!r.back));
        sum.replaceChildren(...[['Distance', P.total >= 1000 ? `${(P.total / 1000).toFixed(2)} km` : `${Math.round(P.total)} m`], ['Time', r.pts.length > 1 ? t : '–'], ['Farthest', `${Math.round(P.far)} m`]].map(([a, c]) => { const d = el('div'); d.append(el('small', '', a), el('b', '', c)); return d; }));
        say.replaceChildren(...(r.pts.length < 2 ? [el('p', 'info', 'Tap the map: the first point is where you stand, then the way you want to fly. Drag a point to move it.')] : P.say.map(([l, x]) => el('p', ['good', 'check', 'fix'][l], x))));
        const da = Math.round(P.air.da / 50) * 50, up = Math.round((1 / Math.sqrt(P.air.sigma) - 1) * 100); airNote.textContent = `The air today is like at ${da.toLocaleString('en-US')} m: ${Math.round((1 - P.air.sigma) * 100)} % thinner than at sea level.${quad ? ' The motors need more power to hover.' : up > 0 ? ` Takeoff, stall and landing are ${up} % faster over the ground.` : ''}`;
        list.replaceChildren(...P.legs.map((l, i) => { const x = el('li'); x.append(el('b', '', `${i ? i + 1 : 'Start'} → ${i + 2 > r.pts.length ? 'start' : i + 2}`), el('span', '', `${Math.round(l.m)} m`), el('span', '', `${String(Math.round(l.brg) % 360).padStart(3, '0')}°`), el('span', '', l.s == null ? 'too windy' : `${Math.round(l.s)} s at ${l.gs.toFixed(0)} m/s`)); return x; }));
        save(); if (!map) return; line.setLatLngs(P.pts); if (keep) return;
        for (const k of marks) k.remove(); marks = r.pts.map((p, i) => L.marker(p, { draggable: true, title: i ? `Point ${i + 1}` : 'Start', icon: L.divIcon({ className: 'rp-pin', html: `<b>${i ? i + 1 : 'S'}</b>`, iconSize: [30, 30], iconAnchor: [15, 15] }) }).addTo(map).on('drag', e => { const q = e.target.getLatLng(); r.pts[i] = [q.lat, q.lng]; line.setLatLngs(closed(r)); }).on('dragend', () => draw(true)));
      }
      setTimeout(() => {
        if (!window.L) { pane.append(el('p', 'hint', 'The map could not be loaded.')); return; }
        map = L.map(pane, { zoomControl: true }); L.control.scale({ imperial: false }).addTo(map); const o = { maxZoom: 19, crossOrigin: true }, sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { ...o, attribution: 'Imagery &copy; Esri' }), st = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { ...o, attribution: '&copy; OpenStreetMap contributors' }); (SET.mapLayer === 'Street' ? st : sat).addTo(map); L.control.layers({ Satellite: sat, Street: st }).addTo(map);
        line = L.polyline([], { color: '#f1ab15', weight: 3, interactive: false }).addTo(map); if (r.pts.length > 1) map.fitBounds(L.latLngBounds(r.pts).pad(0.3)); else map.setView(r.pts[0] || here || [SET.field?.lat ?? 9, SET.field?.lon ?? 38.75], 16);
        map.on('click', e => { if (r.pts.length >= 30) return UI.toast('30 points is the most'); r.pts.push([e.latlng.lat, e.latlng.lng]); draw(); }); draw();
      }, 220);
      draw();
    } }).then(v => { map?.remove(); map = null; return v; });
  };
  return api;
})();
if (typeof module !== 'undefined') module.exports = RoutePlan;

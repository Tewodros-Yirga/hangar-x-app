// MapView: real map (satellite / street) using Leaflet, with the aircraft,
// home point and flight path on top. Needs internet for the map pictures
// ("tiles"). If Leaflet or the tiles can't load, it reports offline and the
// app falls back to the self-drawn map (Instruments.map).
const MapView = (() => {
  let map, plane, home, path, followBtn, homeLine, ring, layers = [];
  let follow = true, online = null, loads = 0, lastPan = 0, lastPath = 0, pathEnd = null, pathN = -1;
  let onStatus = () => {};

  const PLANE_SVG = `<svg viewBox="0 0 28 28" width="28" height="28">
      <path d="M14 2 L21 24 L14 19 L7 24 Z" fill="#fff" stroke="#000" stroke-width="2" stroke-linejoin="round"/></svg>`;

  function init(el, btn, statusCb, prefs = {}) {
    onStatus = statusCb || onStatus;
    followBtn = btn;
    if (!window.L) { setOnline(false); return false; }

    map = L.map(el, { zoomControl: true, attributionControl: true }).setView([9.0, 38.75], 17);
    const satellite = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 19, attribution: 'Imagery &copy; Esri', crossOrigin: true });
    const street = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors', crossOrigin: true });
    (prefs.layer === 'Street' ? street : satellite).addTo(map);
    L.control.layers({ Satellite: satellite, Street: street }, null, { position: 'topright' }).addTo(map);

    // Online check: if no map picture loads within 6 s, treat as offline
    for (const layer of [satellite, street]) layer.on('tileload', () => { loads++; if (online !== true) setOnline(true); });
    setTimeout(() => { if (!loads) setOnline(false); }, 6000);

    // the flight path fades with age: 5 pieces, oldest faintest
    path = [0.12, 0.25, 0.42, 0.65, 0.95].map(o => L.polyline([], { color: '#f1ab15', weight: 3, opacity: o, interactive: false }).addTo(map));
    homeLine = L.polyline([], { color: '#ffffff', weight: 1.5, opacity: 0.7, dashArray: '4 6', interactive: false }).addTo(map);
    layers = [satellite, street];
    plane = L.marker([9.0, 38.75], {
      icon: L.divIcon({ className: 'plane-icon', html: `<div class="plane">${PLANE_SVG}</div>`, iconSize: [28, 28], iconAnchor: [14, 14] }),
      interactive: false, keyboard: false,
    });

    // Dragging the map stops following; the button turns it back on
    map.on('dragstart', () => setFollow(false));
    btn.onclick = () => setFollow(true);
    setFollow(prefs.follow !== false);
    return true;
  }

  function setOnline(v) { online = v; onStatus(v); }
  function setFollow(v) {
    follow = v;
    followBtn.classList.toggle('on', v);
    followBtn.textContent = v ? 'Following' : 'Follow plane';
  }

  // Called every frame; throttles map work so it stays smooth on phones
  function update({ homeLL, posLL, heading, trackLL, maxDistM }) {
    if (!map || !posLL || !Number.isFinite(posLL[0]) || !Number.isFinite(posLL[1])) return;
    const homeOk = homeLL && Number.isFinite(homeLL[0]) && Number.isFinite(homeLL[1]);
    if (homeOk && !home) {
      home = L.marker(homeLL, {
        icon: L.divIcon({ className: 'home-icon', html: '<div class="home-glow"><i></i><i></i><div class="home">H</div></div>', iconSize: [22, 22], iconAnchor: [11, 11] }),
        interactive: false, keyboard: false,
      }).addTo(map);
      // The distance limit from Settings, as a ring around home
      if (maxDistM) ring = L.circle(homeLL, { radius: maxDistM, color: '#f1ab15', weight: 1.5, opacity: 0.6, fill: false, dashArray: '6 6', interactive: false }).addTo(map);
      map.setView(homeLL, 17);
    }
    homeLine.setLatLngs(homeOk ? [posLL, homeLL] : []);   // straight line back home
    if (!map.hasLayer(plane)) plane.addTo(map);
    plane.setLatLng(posLL);
    const el = plane.getElement();
    if (el) el.firstChild.style.transform = `rotate(${Number.isFinite(heading) ? heading : 0}deg)`;

    const now = performance.now();
    const mark = trackLL.at(-1);                       // the replay's track never changes: laying it out again costs a lot
    if (now - lastPath > 250 && (mark !== pathEnd || trackLL.length !== pathN)) {
      const n = trackLL.length, P = path.length; pathEnd = mark; pathN = n;
      path.forEach((pl, i) => pl.setLatLngs(trackLL.slice(Math.floor(n * i / P), Math.min(n, Math.floor(n * (i + 1) / P) + 1))));
      lastPath = now;
    }
    if (follow && now - lastPan > 500) { map.panTo(posLL, { animate: true, duration: 0.4 }); lastPan = now; }
  }

  function reset() {
    pathEnd = null; pathN = -1;
    if (path) path.forEach(pl => pl.setLatLngs([]));
    if (homeLine) homeLine.setLatLngs([]);
    if (ring) { map.removeLayer(ring); ring = null; }
    if (home) { map.removeLayer(home); home = null; }
    if (plane && map.hasLayer(plane)) map.removeLayer(plane);
  }
  // the planned route (route-plan.js), under the flight path
  let route = null;
  function plan(pts) { if (!map) return; route?.remove(); route = null; if (pts?.length > 1) { route = L.layerGroup([L.polyline(pts, { color: '#000', weight: 6, opacity: 0.45, interactive: false }), L.polyline(pts, { color: '#ffffff', weight: 3, opacity: 0.95, dashArray: '9 7', interactive: false }), ...pts.map((p, i) => L.circleMarker(p, { radius: 5, color: '#ffffff', weight: 2, fillColor: '#000', fillOpacity: 0.8, interactive: false }))]).addTo(map); } }
  function invalidate() { if (map) map.invalidateSize(); }

  // Keep the map of this area offline for good: copies the tiles already seen
  // here (both map styles, zoom 13-19) from the normal map cache, which drops the
  // oldest tiles after 1500, into a kept cache the offline app checks first.
  // Nothing new is downloaded (tile servers don't allow bulk downloads): pan and
  // zoom around the field once while online, then press this.
  async function keepArea() {
    if (!map || !('caches' in window)) return { kept: 0, missing: 0 };
    const from = await caches.open('hangarx-tiles-v1'), to = await caches.open('hangarx-field-v1');
    const b = map.getBounds(); let kept = 0, missing = 0;
    for (let z = 13; z <= 19; z++) {
      const p1 = map.project(b.getNorthWest(), z).divideBy(256).floor(), p2 = map.project(b.getSouthEast(), z).divideBy(256).floor();
      if ((p2.x - p1.x + 1) * (p2.y - p1.y + 1) > 400) continue;           // too zoomed out for this level
      for (let x = p1.x; x <= p2.x; x++) for (let y = p1.y; y <= p2.y; y++) for (const layer of layers) {
        const url = L.Util.template(layer._url, { x, y, z, s: 'a', r: '' });
        const hit = await from.match(url);
        if (hit) { await to.put(url, hit); kept++; } else missing++;
      }
    }
    return { kept, missing };
  }

  return { init, update, reset, plan, invalidate, keepArea, get online() { return online; } };
})();

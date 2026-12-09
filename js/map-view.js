// MapView: real map (satellite / street) using Leaflet, with the aircraft,
// home point and flight path on top. Needs internet for the map pictures
// ("tiles"). If Leaflet or the tiles can't load, it reports offline and the
// app falls back to the self-drawn map (Instruments.map).
const MapView = (() => {
  let map, plane, home, path, followBtn;
  let follow = true, online = null, loads = 0, lastPan = 0, lastPath = 0;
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

    path = L.polyline([], { color: '#f1ab15', weight: 3, opacity: 0.9 }).addTo(map);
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
  function update({ homeLL, posLL, heading, trackLL }) {
    if (!map || !posLL) return;
    if (homeLL && !home) {
      home = L.marker(homeLL, {
        icon: L.divIcon({ className: 'home-icon', html: '<div class="home">H</div>', iconSize: [22, 22], iconAnchor: [11, 11] }),
        interactive: false, keyboard: false,
      }).addTo(map);
      map.setView(homeLL, 17);
    }
    if (!map.hasLayer(plane)) plane.addTo(map);
    plane.setLatLng(posLL);
    const el = plane.getElement();
    if (el) el.firstChild.style.transform = `rotate(${heading}deg)`;

    const now = performance.now();
    if (now - lastPath > 250) { path.setLatLngs(trackLL); lastPath = now; }
    if (follow && now - lastPan > 500) { map.panTo(posLL, { animate: true, duration: 0.4 }); lastPan = now; }
  }

  function reset() {
    if (path) path.setLatLngs([]);
    if (home) { map.removeLayer(home); home = null; }
    if (plane && map.hasLayer(plane)) map.removeLayer(plane);
  }
  function invalidate() { if (map) map.invalidateSize(); }

  return { init, update, reset, invalidate, get online() { return online; } };
})();

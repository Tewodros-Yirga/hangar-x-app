// map3d.js — Standalone MapLibre GL 3D vector city & terrain explorer for Hangar-X.
// Defaults to zero-key OpenFreeMap 3D vector tiles; supports user-provided style URL
// and Gebeta Maps API key stored strictly in localStorage.
(() => {
  const $ = id => document.getElementById(id);
  const DEFAULT_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
  const LS_STYLE = 'hangarx.map3d.styleUrl';
  const LS_KEY = 'hangarx.map3d.apiKey';

  const PLACES = {
    bole:   { center: [38.7997, 8.9778], zoom: 15.2, pitch: 60, bearing: -20 },
    meskel: { center: [38.7613, 9.0108], zoom: 16.0, pitch: 62, bearing: 25 },
    entoto: { center: [38.7610, 9.0840], zoom: 14.3, pitch: 66, bearing: 170 },
    piassa: { center: [38.7525, 9.0332], zoom: 16.0, pitch: 60, bearing: -35 },
  };

  const statusEl = $('m3Status');
  const showStatus = msg => {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.hidden = !msg;
  };

  let customStyle = localStorage.getItem(LS_STYLE) || '';
  let apiKey = localStorage.getItem(LS_KEY) || '';
  if ($('m3StyleUrl')) $('m3StyleUrl').value = customStyle;
  if ($('m3ApiKey')) $('m3ApiKey').value = apiKey;

  const resolveStyle = () => {
    const raw = (customStyle || DEFAULT_STYLE).trim();
    if (!apiKey) return raw;
    const sep = raw.includes('?') ? '&' : '?';
    return raw.includes('apiKey=') || raw.includes('key=') ? raw : `${raw}${sep}apiKey=${encodeURIComponent(apiKey)}`;
  };

  let map = null;
  const panel = $('m3Panel');
  $('m3KeyBtn').onclick = () => { panel.hidden = !panel.hidden; };
  $('m3ClosePanel').onclick = () => { panel.hidden = true; };
  $('m3Apply').onclick = () => {
    customStyle = ($('m3StyleUrl').value || '').trim();
    apiKey = ($('m3ApiKey').value || '').trim();
    if (customStyle) localStorage.setItem(LS_STYLE, customStyle); else localStorage.removeItem(LS_STYLE);
    if (apiKey) localStorage.setItem(LS_KEY, apiKey); else localStorage.removeItem(LS_KEY);
    panel.hidden = true;
    showStatus('');
    if (map) map.setStyle(resolveStyle());
    if (typeof UI !== 'undefined') UI.toast('3D map style updated');
  };
  $('m3Clear').onclick = () => {
    customStyle = ''; apiKey = '';
    localStorage.removeItem(LS_STYLE);
    localStorage.removeItem(LS_KEY);
    $('m3StyleUrl').value = '';
    $('m3ApiKey').value = '';
    panel.hidden = true;
    showStatus('');
    if (map) map.setStyle(DEFAULT_STYLE);
  };

  if (typeof maplibregl === 'undefined') {
    showStatus('MapLibre GL could not load (offline or CDN blocked). Connect to the internet to load the 3D vector map.');
    return;
  }

  let is3d = true;
  let orbiting = false;
  let orbitRaf = 0;

  map = new maplibregl.Map({
    container: 'map3dCanvas',
    style: resolveStyle(),
    center: PLACES.bole.center,
    zoom: PLACES.bole.zoom,
    pitch: PLACES.bole.pitch,
    bearing: PLACES.bole.bearing,
    antialias: true,
    maxPitch: 85,
  });

  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 120, unit: 'metric' }), 'bottom-left');

  function ensure3dBuildings() {
    const layers = map.getStyle()?.layers || [];
    const labelLayerId = layers.find(l => l.type === 'symbol' && l.layout && l.layout['text-field'])?.id;
    // Check if style already has a 3D extrusion building layer; if not, add one on the building source
    const existing = layers.filter(l => l.type === 'fill-extrusion');
    if (existing.length) {
      existing.forEach(l => map.setLayoutProperty(l.id, 'visibility', is3d ? 'visible' : 'none'));
      return;
    }
    const bldLayer = layers.find(l => /building/i.test(l.id) && l.source);
    if (!bldLayer) return;
    try {
      map.addLayer({
        id: 'hx-3d-buildings',
        source: bldLayer.source,
        'source-layer': bldLayer['source-layer'] || 'building',
        type: 'fill-extrusion',
        minzoom: 13.5,
        layout: { visibility: is3d ? 'visible' : 'none' },
        paint: {
          'fill-extrusion-color': [
            'interpolate', ['linear'], ['coalesce', ['get', 'render_height'], ['get', 'height'], 8],
            0, '#2a3345',
            18, '#3b4a64',
            45, '#55688a',
            90, '#d89b28',
          ],
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], ['get', 'height'], 9],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], ['get', 'min_height'], 0],
          'fill-extrusion-opacity': 0.88,
        },
      }, labelLayerId);
    } catch {}
  }

  map.on('style.load', () => {
    showStatus('');
    ensure3dBuildings();
  });

  map.on('error', e => {
    const msg = e?.error?.message || '';
    if (msg && /401|403|Failed to fetch|NetworkError/i.test(msg)) {
      showStatus('Could not load vector style/tiles — check your Style URL, API key, or network connection.');
    }
  });

  const syncHud = () => {
    const c = map.getCenter();
    const p = Math.round(map.getPitch());
    if ($('m3Coords')) $('m3Coords').textContent = `${c.lat.toFixed(4)}, ${c.lng.toFixed(4)} · z${map.getZoom().toFixed(1)}`;
    if ($('m3Pitch')) $('m3Pitch').value = String(p);
    if ($('m3PitchV')) $('m3PitchV').textContent = `${p}°`;
  };
  map.on('move', syncHud);
  map.on('pitch', syncHud);

  document.querySelectorAll('[data-fly]').forEach(btn => {
    btn.onclick = () => {
      const p = PLACES[btn.dataset.fly];
      if (!p) return;
      document.querySelectorAll('[data-fly]').forEach(x => x.classList.toggle('primary', x === btn));
      map.flyTo({ ...p, duration: 1400, essential: true });
    };
  });

  $('m3Toggle3d').onclick = () => {
    is3d = !is3d;
    $('m3Toggle3d').classList.toggle('on', is3d);
    map.easeTo({ pitch: is3d ? 60 : 0, duration: 500 });
    ensure3dBuildings();
  };

  const stepOrbit = () => {
    if (!orbiting) return;
    map.rotateTo((map.getBearing() + 0.18) % 360, { duration: 0 });
    orbitRaf = requestAnimationFrame(stepOrbit);
  };
  $('m3Orbit').onclick = () => {
    orbiting = !orbiting;
    $('m3Orbit').classList.toggle('on', orbiting);
    if (orbiting) stepOrbit();
    else cancelAnimationFrame(orbitRaf);
  };

  $('m3Reset').onclick = () => map.easeTo({ bearing: 0, pitch: is3d ? 60 : 0, duration: 600 });
  $('m3Pitch').oninput = e => map.setPitch(+e.target.value);
})();

// map3d.js — Pure MapLibre GL 5.1 3D map viewer for Hangar-X.
// Renders strictly the user-configured Style URL + API key (stored in localStorage)
// with no OpenFreeMap or Google Open Buildings fallback.
(() => {
  const $ = id => document.getElementById(id);
  const TERRARIUM_TILES = ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'];
  const LS_STYLE = 'hangarx.map3d.styleUrl';
  const LS_KEY = 'hangarx.map3d.apiKey';

  const PLACES = {
    bole:   { center: [38.7997, 8.9778], zoom: 15.6, pitch: 65, bearing: -22 },
    meskel: { center: [38.7613, 9.0108], zoom: 16.2, pitch: 68, bearing: 25 },
    entoto: { center: [38.7610, 9.0840], zoom: 14.5, pitch: 72, bearing: 170 },
    piassa: { center: [38.7525, 9.0332], zoom: 16.2, pitch: 66, bearing: -35 },
  };

  const SKIES = {
    day:    { 'sky-color': '#3a95f5', 'sky-horizon-blend': 0.55, 'horizon-color': '#d9eeff', 'horizon-fog-blend': 0.65, 'fog-color': '#cce4fa', 'fog-ground-blend': 0.45, 'atmosphere-blend': 0.8 },
    golden: { 'sky-color': '#2f538a', 'sky-horizon-blend': 0.62, 'horizon-color': '#ff9848', 'horizon-fog-blend': 0.75, 'fog-color': '#e89d68', 'fog-ground-blend': 0.55, 'atmosphere-blend': 0.85 },
    night:  { 'sky-color': '#060a16', 'sky-horizon-blend': 0.45, 'horizon-color': '#182b4f', 'horizon-fog-blend': 0.6,  'fog-color': '#0b1224', 'fog-ground-blend': 0.5,  'atmosphere-blend': 0.7 },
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
    const raw = customStyle.trim();
    if (!raw) return null;
    if (!apiKey) return raw;
    const sep = raw.includes('?') ? '&' : '?';
    return raw.includes('apiKey=') || raw.includes('key=') ? raw : `${raw}${sep}apiKey=${encodeURIComponent(apiKey)}`;
  };

  let map = null;
  let is3d = true;
  let terrainOn = true;
  let theme = 'day';
  let orbiting = false;
  let orbitRaf = 0;

  const panel = $('m3Panel');
  $('m3KeyBtn').onclick = () => { panel.hidden = !panel.hidden; };
  $('m3ClosePanel').onclick = () => { panel.hidden = true; };

  function initMap(styleUrl) {
    if (typeof maplibregl === 'undefined') {
      showStatus('MapLibre GL could not load (offline or CDN blocked).');
      return;
    }
    if (!styleUrl) {
      showStatus('Open "Style / API Key" to enter your Gebeta Maps Style URL and API key.');
      panel.hidden = false;
      return;
    }
    showStatus('');
    if (map) {
      map.setStyle(styleUrl);
      return;
    }
    map = new maplibregl.Map({
      container: 'map3dCanvas',
      style: styleUrl,
      center: PLACES.bole.center,
      zoom: PLACES.bole.zoom,
      pitch: PLACES.bole.pitch,
      bearing: PLACES.bole.bearing,
      antialias: true,
      maxPitch: 85,
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 120, unit: 'metric' }), 'bottom-left');

    map.on('style.load', () => {
      showStatus('');
      applyTerrain();
      applyStyle3D();
    });
    map.on('error', e => {
      const msg = e?.error?.message || '';
      if (msg && /401|403|Failed to fetch|NetworkError/i.test(msg)) {
        showStatus('Could not load style/tiles — check your Style URL, API key, or network.');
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
  }

  function applyTerrain() {
    if (!map || !map.isStyleLoaded()) return;
    try {
      if (!map.getSource('hx-terrain')) {
        map.addSource('hx-terrain', {
          type: 'raster-dem',
          tiles: TERRARIUM_TILES,
          tileSize: 256,
          encoding: 'terrarium',
          maxzoom: 14,
        });
      }
      map.setTerrain(terrainOn ? { source: 'hx-terrain', exaggeration: 1.8 } : null);
    } catch {}
  }

  function applyStyle3D() {
    if (!map || !map.isStyleLoaded()) return;
    try { if (map.setSky) map.setSky(SKIES[theme] || SKIES.day); } catch {}
    const layers = map.getStyle()?.layers || [];
    for (const l of layers) {
      if (l.type === 'fill-extrusion') {
        try {
          map.setLayoutProperty(l.id, 'visibility', is3d ? 'visible' : 'none');
          map.setPaintProperty(l.id, 'fill-extrusion-vertical-gradient', true);
        } catch {}
      }
    }
  }

  $('m3Apply').onclick = () => {
    customStyle = ($('m3StyleUrl').value || '').trim();
    apiKey = ($('m3ApiKey').value || '').trim();
    if (customStyle) localStorage.setItem(LS_STYLE, customStyle); else localStorage.removeItem(LS_STYLE);
    if (apiKey) localStorage.setItem(LS_KEY, apiKey); else localStorage.removeItem(LS_KEY);
    panel.hidden = true;
    initMap(resolveStyle());
    if (typeof UI !== 'undefined') UI.toast('3D map style updated');
  };

  $('m3Clear').onclick = () => {
    customStyle = ''; apiKey = '';
    localStorage.removeItem(LS_STYLE);
    localStorage.removeItem(LS_KEY);
    $('m3StyleUrl').value = '';
    $('m3ApiKey').value = '';
    if (map) { map.remove(); map = null; }
    showStatus('Cleared. Enter your Style URL & API key to load the 3D map.');
    panel.hidden = false;
  };

  document.querySelectorAll('[data-fly]').forEach(btn => {
    btn.onclick = () => {
      const p = PLACES[btn.dataset.fly];
      if (!p || !map) return;
      document.querySelectorAll('[data-fly]').forEach(x => x.classList.toggle('primary', x === btn));
      map.flyTo({ ...p, duration: 1400, essential: true });
    };
  });

  document.querySelectorAll('[data-m3theme]').forEach(btn => {
    btn.onclick = () => {
      theme = btn.dataset.m3theme;
      document.querySelectorAll('[data-m3theme]').forEach(x => x.classList.toggle('on', x === btn));
      applyStyle3D();
    };
  });

  $('m3Toggle3d').onclick = () => {
    is3d = !is3d;
    $('m3Toggle3d').classList.toggle('on', is3d);
    if (map) map.easeTo({ pitch: is3d ? 65 : 0, duration: 500 });
    applyStyle3D();
  };

  $('m3Terrain').onclick = () => {
    terrainOn = !terrainOn;
    $('m3Terrain').classList.toggle('on', terrainOn);
    applyTerrain();
  };

  const stepOrbit = () => {
    if (!orbiting || !map) return;
    map.rotateTo((map.getBearing() + 0.18) % 360, { duration: 0 });
    orbitRaf = requestAnimationFrame(stepOrbit);
  };
  $('m3Orbit').onclick = () => {
    orbiting = !orbiting;
    $('m3Orbit').classList.toggle('on', orbiting);
    if (orbiting) stepOrbit();
    else cancelAnimationFrame(orbitRaf);
  };

  $('m3Reset').onclick = () => map && map.easeTo({ bearing: 0, pitch: is3d ? 65 : 0, duration: 600 });
  $('m3Pitch').oninput = e => map && map.setPitch(+e.target.value);

  initMap(resolveStyle());
})();

// map3d.js — Standalone MapLibre GL 3D vector city & terrain explorer for Hangar-X.
// Includes 3D Terrarium hill/mountain terrain, atmospheric sky, vibrant Day/Golden/Night
// themes, 3D extruded buildings, and localStorage Style/API Key support.
(() => {
  const $ = id => document.getElementById(id);
  const DEFAULT_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
  const TERRARIUM_TILES = ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'];
  const LS_STYLE = 'hangarx.map3d.styleUrl';
  const LS_KEY = 'hangarx.map3d.apiKey';

  const PLACES = {
    bole:   { center: [38.7997, 8.9778], zoom: 15.2, pitch: 62, bearing: -20 },
    meskel: { center: [38.7613, 9.0108], zoom: 16.0, pitch: 64, bearing: 25 },
    entoto: { center: [38.7610, 9.0840], zoom: 14.3, pitch: 68, bearing: 170 },
    piassa: { center: [38.7525, 9.0332], zoom: 16.0, pitch: 62, bearing: -35 },
  };

  const THEMES = {
    day: {
      sky: { 'sky-color': '#4da6ff', 'sky-horizon-blend': 0.55, 'horizon-color': '#d8ecff', 'horizon-fog-blend': 0.65, 'fog-color': '#cfe6fa', 'fog-ground-blend': 0.55 },
      light: { anchor: 'viewport', color: '#fff8eb', intensity: 0.45, position: [1.3, 180, 35] },
      land: '#d9d4c7', park: '#52995a', wood: '#3a7a47', water: '#2482c9', roadMajor: '#3a404d', roadMinor: '#5a606d',
      bld: ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], ['get', 'height'], 8], 0, '#d8c5a8', 10, '#c89b7b', 22, '#7d9db8', 45, '#4b7aa1', 85, '#f0b849'],
    },
    golden: {
      sky: { 'sky-color': '#355c96', 'sky-horizon-blend': 0.6, 'horizon-color': '#ff9d52', 'horizon-fog-blend': 0.72, 'fog-color': '#e8a26d', 'fog-ground-blend': 0.6 },
      light: { anchor: 'viewport', color: '#ffb86c', intensity: 0.6, position: [1.4, 240, 22] },
      land: '#b8a58e', park: '#4d7c49', wood: '#355f38', water: '#2a5f8a', roadMajor: '#33343d', roadMinor: '#514e55',
      bld: ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], ['get', 'height'], 8], 0, '#c99b72', 12, '#b86c52', 26, '#876d7c', 55, '#d98a4a', 90, '#ffd070'],
    },
    night: {
      sky: { 'sky-color': '#070b18', 'sky-horizon-blend': 0.45, 'horizon-color': '#18294a', 'horizon-fog-blend': 0.6, 'fog-color': '#0c1324', 'fog-ground-blend': 0.55 },
      light: { anchor: 'viewport', color: '#8ab4ff', intensity: 0.35, position: [1.2, 140, 45] },
      land: '#141923', park: '#162b24', wood: '#10211c', water: '#0e2c4d', roadMajor: '#2e384d', roadMinor: '#1e2433',
      bld: ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], ['get', 'height'], 8], 0, '#1f283b', 14, '#2a3954', 32, '#3a547d', 65, '#f1ab15', 100, '#38bdf8'],
    },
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
  let is3d = true;
  let terrainOn = true;
  let theme = 'day';
  let orbiting = false;
  let orbitRaf = 0;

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

  function applyTerrain() {
    if (!map.isStyleLoaded()) return;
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
      map.setTerrain(terrainOn ? { source: 'hx-terrain', exaggeration: 1.35 } : null);
    } catch {}
  }

  function applyThemeAnd3D() {
    const T = THEMES[theme] || THEMES.day;
    try { if (map.setSky) map.setSky(T.sky); } catch {}
    try { if (map.setLight) map.setLight(T.light); } catch {}

    const layers = map.getStyle()?.layers || [];
    const labelLayerId = layers.find(l => l.type === 'symbol' && l.layout && l.layout['text-field'])?.id;

    // Restyle ground, parks, water, and roads so the 3D world pops cleanly
    for (const l of layers) {
      try {
        if (l.type === 'background') map.setPaintProperty(l.id, 'background-color', T.land);
        else if (l.type === 'fill') {
          if (/water/i.test(l.id)) map.setPaintProperty(l.id, 'fill-color', T.water);
          else if (/wood|forest/i.test(l.id)) map.setPaintProperty(l.id, 'fill-color', T.wood);
          else if (/park|grass|green|garden|pitch/i.test(l.id)) map.setPaintProperty(l.id, 'fill-color', T.park);
          else if (/landuse|landcover|residential/i.test(l.id)) map.setPaintProperty(l.id, 'fill-color', T.land);
        } else if (l.type === 'line') {
          if (/motorway|trunk|primary|highway/i.test(l.id) && !/casing/i.test(l.id)) {
            map.setPaintProperty(l.id, 'line-color', T.roadMajor);
          } else if (/road|street|secondary|tertiary/i.test(l.id) && !/casing|label/i.test(l.id)) {
            map.setPaintProperty(l.id, 'line-color', T.roadMinor);
          }
        }
      } catch {}
    }

    // Add or restyle 3D extruded buildings
    const existing = layers.filter(l => l.type === 'fill-extrusion');
    if (existing.length) {
      existing.forEach(l => {
        try {
          map.setLayoutProperty(l.id, 'visibility', is3d ? 'visible' : 'none');
          map.setPaintProperty(l.id, 'fill-extrusion-color', T.bld);
          map.setPaintProperty(l.id, 'fill-extrusion-opacity', 0.92);
        } catch {}
      });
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
        minzoom: 13.0,
        layout: { visibility: is3d ? 'visible' : 'none' },
        paint: {
          'fill-extrusion-color': T.bld,
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], ['get', 'height'], 9],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], ['get', 'min_height'], 0],
          'fill-extrusion-opacity': 0.92,
        },
      }, labelLayerId);
    } catch {}
  }

  map.on('style.load', () => {
    showStatus('');
    applyTerrain();
    applyThemeAnd3D();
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

  document.querySelectorAll('[data-m3theme]').forEach(btn => {
    btn.onclick = () => {
      theme = btn.dataset.m3theme;
      document.querySelectorAll('[data-m3theme]').forEach(x => x.classList.toggle('on', x === btn));
      applyThemeAnd3D();
    };
  });

  $('m3Toggle3d').onclick = () => {
    is3d = !is3d;
    $('m3Toggle3d').classList.toggle('on', is3d);
    map.easeTo({ pitch: is3d ? 62 : 0, duration: 500 });
    applyThemeAnd3D();
  };

  $('m3Terrain').onclick = () => {
    terrainOn = !terrainOn;
    $('m3Terrain').classList.toggle('on', terrainOn);
    applyTerrain();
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

  $('m3Reset').onclick = () => map.easeTo({ bearing: 0, pitch: is3d ? 62 : 0, duration: 600 });
  $('m3Pitch').oninput = e => map.setPitch(+e.target.value);
})();

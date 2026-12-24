// map3d.js — Standalone MapLibre GL 5.1 3D vector city & terrain explorer for Hangar-X.
// Includes MapLibre v5 atmospheric sky, 3D Terrarium hill/mountain terrain, vertical-gradient
// 3D building shading, Addis Ababa Google Open Buildings + OSM binary tile overlay,
// Day/Golden/Night themes, and localStorage Style/API Key support.
(() => {
  const $ = id => document.getElementById(id);
  const DEFAULT_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
  const TERRARIUM_TILES = ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'];
  const LS_STYLE = 'hangarx.map3d.styleUrl';
  const LS_KEY = 'hangarx.map3d.apiKey';
  const ADDIS_BBOX = [8.93, 38.68, 9.12, 38.86];
  const ZC = 15;
  const lon2tx = (lon, z) => (lon + 180) / 360 * 2 ** z;
  const lat2ty = (lat, z) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z; };
  const tx2lon = (x, z) => x / 2 ** z * 360 - 180;
  const ty2lat = (y, z) => { const n = Math.PI - 2 * Math.PI * y / 2 ** z; return Math.atan(Math.sinh(n)) * 180 / Math.PI; };

  const PLACES = {
    bole:   { center: [38.7997, 8.9778], zoom: 15.6, pitch: 65, bearing: -22 },
    meskel: { center: [38.7613, 9.0108], zoom: 16.2, pitch: 68, bearing: 25 },
    entoto: { center: [38.7610, 9.0840], zoom: 14.5, pitch: 72, bearing: 170 },
    piassa: { center: [38.7525, 9.0332], zoom: 16.2, pitch: 66, bearing: -35 },
  };

  const THEMES = {
    day: {
      sky: { 'sky-color': '#3a95f5', 'sky-horizon-blend': 0.55, 'horizon-color': '#d9eeff', 'horizon-fog-blend': 0.65, 'fog-color': '#cce4fa', 'fog-ground-blend': 0.45, 'atmosphere-blend': 0.8 },
      light: { anchor: 'viewport', color: '#fff8ea', intensity: 0.72, position: [1.35, 200, 32] },
      land: '#d8d2c3', park: '#4b9454', wood: '#367543', water: '#1e7dc4', roadMajor: '#343b48', roadMinor: '#565d6b',
      bld: ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], ['get', 'height'], 8], 0, '#d9c6aa', 8, '#c89a78', 18, '#7ea0bd', 40, '#46769e', 80, '#f1ab15'],
    },
    golden: {
      sky: { 'sky-color': '#2f538a', 'sky-horizon-blend': 0.62, 'horizon-color': '#ff9848', 'horizon-fog-blend': 0.75, 'fog-color': '#e89d68', 'fog-ground-blend': 0.55, 'atmosphere-blend': 0.85 },
      light: { anchor: 'viewport', color: '#ffb464', intensity: 0.82, position: [1.45, 240, 20] },
      land: '#b5a188', park: '#497845', wood: '#315b34', water: '#255982', roadMajor: '#2f313b', roadMinor: '#4e4b53',
      bld: ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], ['get', 'height'], 8], 0, '#cc9c72', 10, '#b8684e', 24, '#876b7c', 50, '#d98845', 85, '#ffd068'],
    },
    night: {
      sky: { 'sky-color': '#060a16', 'sky-horizon-blend': 0.45, 'horizon-color': '#182b4f', 'horizon-fog-blend': 0.6, 'fog-color': '#0b1224', 'fog-ground-blend': 0.5, 'atmosphere-blend': 0.7 },
      light: { anchor: 'viewport', color: '#84b0ff', intensity: 0.55, position: [1.2, 140, 42] },
      land: '#121722', park: '#142922', wood: '#0e1f1a', water: '#0c2847', roadMajor: '#2d374d', roadMinor: '#1b2230',
      bld: ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], ['get', 'height'], 8], 0, '#1e283c', 12, '#2a3a56', 28, '#3b5882', 60, '#f1ab15', 95, '#38bdf8'],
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

  // Stream Addis Ababa's Google Open Buildings (.bin tiles from world/addis) for dense 3D neighborhoods
  let addisIndex = null;
  const tileFeatCache = new Map();
  let lastTileKey = '';

  fetch('world/addis/index.json')
    .then(r => (r.ok ? r.json() : null))
    .then(ix => { if (ix && ix.tiles) { addisIndex = ix; refreshAddisBuildings(); } })
    .catch(() => {});

  async function loadAddisTileFeatures(tx, ty) {
    const k = `${tx}_${ty}`;
    if (tileFeatCache.has(k)) return tileFeatCache.get(k);
    const count = addisIndex?.tiles?.[k];
    if (!count) { tileFeatCache.set(k, []); return []; }
    try {
      const res = await fetch(`world/addis/b/${k}.bin`);
      if (!res.ok) { tileFeatCache.set(k, []); return []; }
      const dv = new DataView(await res.arrayBuffer());
      const nwLon = tx2lon(tx, ZC), nwLat = ty2lat(ty, ZC);
      const feats = [];
      let o = 0;
      for (let n = 0; n < count; n++) {
        const nv = dv.getUint8(o), flags = dv.getUint8(o + 1), h = dv.getUint16(o + 2, true) / 10;
        o += 4;
        const ring = [];
        for (let i = 0; i < nv; i++, o += 4) {
          ring.push([nwLon + dv.getInt16(o, true) / 1e6, nwLat + dv.getInt16(o + 2, true) / 1e6]);
        }
        // Only add Google Open Buildings footprints (0x80) so we don't duplicate OSM vector buildings
        if ((flags & 0x80) && ring.length >= 3) {
          ring.push(ring[0]);
          feats.push({
            type: 'Feature',
            properties: { height: h },
            geometry: { type: 'Polygon', coordinates: [ring] },
          });
        }
      }
      tileFeatCache.set(k, feats);
      return feats;
    } catch {
      tileFeatCache.set(k, []);
      return [];
    }
  }

  async function refreshAddisBuildings() {
    if (!addisIndex || !map.isStyleLoaded() || !is3d || map.getZoom() < 13.5) return;
    const c = map.getCenter();
    if (c.lat < ADDIS_BBOX[0] || c.lat > ADDIS_BBOX[2] || c.lng < ADDIS_BBOX[1] || c.lng > ADDIS_BBOX[3]) return;
    const ctx = Math.floor(lon2tx(c.lng, ZC)), cty = Math.floor(lat2ty(c.lat, ZC));
    const key = `${ctx}_${cty}`;
    if (key === lastTileKey && map.getSource('hx-google-bld')) return;
    lastTileKey = key;

    const tasks = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      tasks.push(loadAddisTileFeatures(ctx + dx, cty + dy));
    }
    const groups = await Promise.all(tasks);
    const features = groups.flat().slice(0, 18000); // keep GPU smooth
    const src = map.getSource('hx-google-bld');
    const data = { type: 'FeatureCollection', features };
    if (src) src.setData(data);
    else {
      const T = THEMES[theme] || THEMES.day;
      const labelLayerId = (map.getStyle()?.layers || []).find(l => l.type === 'symbol' && l.layout && l.layout['text-field'])?.id;
      map.addSource('hx-google-bld', { type: 'geojson', data });
      map.addLayer({
        id: 'hx-google-3d',
        type: 'fill-extrusion',
        source: 'hx-google-bld',
        minzoom: 13.5,
        layout: { visibility: is3d ? 'visible' : 'none' },
        paint: {
          'fill-extrusion-color': T.bld,
          'fill-extrusion-height': ['coalesce', ['get', 'height'], 6],
          'fill-extrusion-base': 0,
          'fill-extrusion-opacity': 0.94,
          'fill-extrusion-vertical-gradient': true,
        },
      }, labelLayerId);
    }
  }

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
      map.setTerrain(terrainOn ? { source: 'hx-terrain', exaggeration: 1.8 } : null);
    } catch {}
  }

  function applyThemeAnd3D() {
    const T = THEMES[theme] || THEMES.day;
    try { if (map.setSky) map.setSky(T.sky); } catch {}
    try { if (map.setLight) map.setLight(T.light); } catch {}

    const layers = map.getStyle()?.layers || [];
    const labelLayerId = layers.find(l => l.type === 'symbol' && l.layout && l.layout['text-field'])?.id;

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

    const existing = layers.filter(l => l.type === 'fill-extrusion');
    if (existing.length) {
      existing.forEach(l => {
        try {
          map.setLayoutProperty(l.id, 'visibility', is3d ? 'visible' : 'none');
          map.setPaintProperty(l.id, 'fill-extrusion-color', T.bld);
          map.setPaintProperty(l.id, 'fill-extrusion-opacity', 0.94);
          map.setPaintProperty(l.id, 'fill-extrusion-vertical-gradient', true);
        } catch {}
      });
    } else {
      const bldLayer = layers.find(l => /building/i.test(l.id) && l.source);
      if (bldLayer) {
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
              'fill-extrusion-opacity': 0.94,
              'fill-extrusion-vertical-gradient': true,
            },
          }, labelLayerId);
        } catch {}
      }
    }
    refreshAddisBuildings();
  }

  map.on('style.load', () => {
    lastTileKey = '';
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
  map.on('moveend', refreshAddisBuildings);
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
    map.easeTo({ pitch: is3d ? 65 : 0, duration: 500 });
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

  $('m3Reset').onclick = () => map.easeTo({ bearing: 0, pitch: is3d ? 65 : 0, duration: 600 });
  $('m3Pitch').oninput = e => map.setPitch(+e.target.value);
})();

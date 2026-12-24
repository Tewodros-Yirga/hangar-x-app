// map3d.js — the 3D Map tab: Addis Ababa in 3D with MapLibre GL (vendored, works offline once cached).
//   • Real terrain (AWS Terrain Tiles, true scale) with hill-shading, so Entoto and the valleys read
//   • OpenStreetMap buildings (OpenFreeMap vector tiles) + the Google Open Buildings footprints from
//     our own world data (world/addis/b/*.bin), loaded for the whole visible area, not just the centre
//   • Realistic colours: per-building variety (cream, ochre, terracotta, pale blue, concrete; glass
//     for towers), natural ground, asphalt roads, murky rivers — no chart-style height colouring
//   • Day / Golden / Night light, decluttered labels (toggle), Style URL / API key kept in this browser
(() => {
  const $ = id => document.getElementById(id);
  const DEFAULT_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
  const TERRARIUM = ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'];
  const LS_STYLE = 'hangarx.map3d.styleUrl', LS_KEY = 'hangarx.map3d.apiKey', LS_LABELS = 'hangarx.map3d.labels';
  const ADDIS_BBOX = [8.93, 38.68, 9.12, 38.86];          // [south, west, north, east] of our baked buildings
  const ZC = 15;                                            // the world data's tile zoom
  const lon2tx = (lon, z) => (lon + 180) / 360 * 2 ** z;
  const lat2ty = (lat, z) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z; };
  const tx2lon = (x, z) => x / 2 ** z * 360 - 180;
  const ty2lat = (y, z) => { const n = Math.PI - 2 * Math.PI * y / 2 ** z; return Math.atan(Math.sinh(n)) * 180 / Math.PI; };

  const PLACES = {
    bole:   { center: [38.7997, 8.9778], zoom: 15.3, pitch: 63, bearing: -22 },
    meskel: { center: [38.7613, 9.0108], zoom: 16.0, pitch: 66, bearing: 25 },
    entoto: { center: [38.7560, 9.0700], zoom: 13.6, pitch: 74, bearing: 5 },    // looking north at the ridge
    piassa: { center: [38.7525, 9.0332], zoom: 16.0, pitch: 64, bearing: -35 },
  };

  // Building colours: a stable per-building variety index, then a palette by height band.
  const H = ['coalesce', ['get', 'render_height'], ['get', 'height'], 8];
  const V = ['%', ['+', ['floor', ['*', H, 7.3]], ['abs', ['to-number', ['coalesce', ['get', 'v'], ['id'], 0]]]], 8];
  const pick = list => ['match', V, ...list.flatMap((c, i) => i < list.length - 1 ? [i, c] : []), list[list.length - 1]];
  const bldColor = P => ['case', ['>=', H, 35], pick(P.glass), ['>=', H, 12], pick(P.concrete), pick(P.house)];

  const THEMES = {
    day: {
      sky: { 'sky-color': '#5d9fe0', 'sky-horizon-blend': 0.6, 'horizon-color': '#dceaf5', 'horizon-fog-blend': 0.7, 'fog-color': '#d9e4ec', 'fog-ground-blend': 0.55, 'atmosphere-blend': 0.85 },
      light: { anchor: 'map', color: '#fff6e8', intensity: 0.45, position: [1.5, 215, 40] },
      land: '#ddd4c1', resid: '#e2dacb', park: '#8fb06c', grass: '#a5bd80', wood: '#5f8a4c', water: '#6b93ad', sand: '#e2d4ad',
      roadMajor: '#62666c', roadMid: '#7c7f84', roadMinor: '#a39d92', casing: '#c9c3b7', runway: '#56595f', taxiway: '#6c6f74', apron: '#cbc7bd',
      hsShadow: '#4f4233', hsHigh: '#fffaf0', hsExag: 0.42,
      house: ['#e9ddc6', '#dac4a1', '#c9a47e', '#b77b5c', '#dfd9cc', '#c9cbc1', '#b9c6cc', '#e3d0af'],
      concrete: ['#e8e5de', '#d5d2cb', '#c9c4b9', '#dbd5c8', '#c1c5c8', '#ece9e2', '#d0c9bc', '#bcb8b1'],
      glass: ['#7f9db6', '#6d89a2', '#91a9bb', '#62809a', '#97acb8', '#7a93a5', '#a6b9c5', '#6e8d93'],
    },
    golden: {
      sky: { 'sky-color': '#3f6297', 'sky-horizon-blend': 0.7, 'horizon-color': '#f4a15e', 'horizon-fog-blend': 0.8, 'fog-color': '#e8b48a', 'fog-ground-blend': 0.6, 'atmosphere-blend': 0.9 },
      light: { anchor: 'map', color: '#ffc17a', intensity: 0.55, position: [1.5, 255, 72] },
      land: '#d2c1a2', resid: '#d8c8ab', park: '#86a160', grass: '#9cb071', wood: '#577843', water: '#5d7f99', sand: '#dcc79a',
      roadMajor: '#5d5f64', roadMid: '#77787b', roadMinor: '#9c9282', casing: '#c4b8a3', runway: '#52555a', taxiway: '#676a6e', apron: '#c6bfb0',
      hsShadow: '#3f2f22', hsHigh: '#ffe6c4', hsExag: 0.5,
      house: ['#e6d3b4', '#d6b98f', '#c79a6e', '#b3704f', '#dccfb8', '#c8c1b0', '#bcbfb8', '#e0c69c'],
      concrete: ['#e6dccb', '#d6cbb8', '#c9bba4', '#dacbb2', '#c4bfb4', '#eadfcd', '#cfc1aa', '#bdb3a2'],
      glass: ['#8a8fa0', '#7a8192', '#9a9aa4', '#6f788c', '#a49c9c', '#838a98', '#b0a7a1', '#768592'],
    },
    night: {
      sky: { 'sky-color': '#070b17', 'sky-horizon-blend': 0.5, 'horizon-color': '#1a2846', 'horizon-fog-blend': 0.65, 'fog-color': '#0d1427', 'fog-ground-blend': 0.55, 'atmosphere-blend': 0.7 },
      light: { anchor: 'map', color: '#8fb1ff', intensity: 0.3, position: [1.5, 200, 30] },
      land: '#1a1e27', resid: '#1d212b', park: '#18291f', grass: '#1b2a20', wood: '#13211a', water: '#0f2134', sand: '#242424',
      roadMajor: '#4a4436', roadMid: '#3c3a34', roadMinor: '#2c2d31', casing: '#2a2c33', runway: '#2a2c30', taxiway: '#2f3135', apron: '#2b2d31',
      hsShadow: '#000000', hsHigh: '#2f3a52', hsExag: 0.35,
      house: ['#3a3d45', '#463f37', '#4a4234', '#3c3a40', '#33363d', '#5b4a32', '#3f4148', '#4d4436'],   // a few with warm lit windows
      concrete: ['#3c4049', '#454a54', '#4b4a46', '#3a3f48', '#615236', '#42464f', '#4e4f55', '#393d45'],
      glass: ['#2e4766', '#355276', '#6b5a3a', '#2a3f5c', '#7a6640', '#30496a', '#3b5576', '#806a42'],
    },
  };

  const statusEl = $('m3Status');
  const showStatus = msg => { if (!statusEl) return; statusEl.textContent = msg; statusEl.hidden = !msg; };

  let customStyle = localStorage.getItem(LS_STYLE) || '';
  let apiKey = localStorage.getItem(LS_KEY) || '';
  let labelsOn = localStorage.getItem(LS_LABELS) === '1';
  if ($('m3StyleUrl')) $('m3StyleUrl').value = customStyle;
  if ($('m3ApiKey')) $('m3ApiKey').value = apiKey;
  const resolveStyle = () => {
    const raw = (customStyle || DEFAULT_STYLE).trim();
    if (!apiKey) return raw;
    const sep = raw.includes('?') ? '&' : '?';
    return raw.includes('apiKey=') || raw.includes('key=') ? raw : `${raw}${sep}apiKey=${encodeURIComponent(apiKey)}`;
  };

  let map = null, is3d = true, terrainOn = true, theme = 'day', orbiting = false, orbitRaf = 0;

  const panel = $('m3Panel');
  $('m3KeyBtn').onclick = () => { panel.hidden = !panel.hidden; };
  $('m3ClosePanel').onclick = () => { panel.hidden = true; };
  $('m3Apply').onclick = () => {
    customStyle = ($('m3StyleUrl').value || '').trim();
    apiKey = ($('m3ApiKey').value || '').trim();
    if (customStyle) localStorage.setItem(LS_STYLE, customStyle); else localStorage.removeItem(LS_STYLE);
    if (apiKey) localStorage.setItem(LS_KEY, apiKey); else localStorage.removeItem(LS_KEY);
    panel.hidden = true; showStatus('');
    if (map) map.setStyle(resolveStyle());
    if (typeof UI !== 'undefined') UI.toast('3D map style updated');
  };
  $('m3Clear').onclick = () => {
    customStyle = ''; apiKey = '';
    localStorage.removeItem(LS_STYLE); localStorage.removeItem(LS_KEY);
    $('m3StyleUrl').value = ''; $('m3ApiKey').value = '';
    panel.hidden = true; showStatus('');
    if (map) map.setStyle(DEFAULT_STYLE);
  };

  if (typeof maplibregl === 'undefined') {
    showStatus('The 3D map engine could not load. Open this tab once with an internet connection so it is kept for offline use.');
    return;
  }

  map = new maplibregl.Map({
    container: 'map3dCanvas', style: resolveStyle(),
    center: PLACES.bole.center, zoom: PLACES.bole.zoom, pitch: PLACES.bole.pitch, bearing: PLACES.bole.bearing,
    maxPitch: 85, antialias: true, fadeDuration: 150,
  });
  window.__m3 = map;                                       // (tests)
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 120, unit: 'metric' }), 'bottom-left');
  // the base style references a few icons its sprite doesn't have: a blank image instead of console noise
  map.on('styleimagemissing', e => { if (!map.hasImage(e.id)) map.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) }); });

  // ------------------------------------------------------------------ terrain ---
  // One DEM source for the 3D surface, a second one for hill-shading (MapLibre's recommended setup).
  function setupTerrain() {
    if (!map.getSource('hx-dem')) map.addSource('hx-dem', { type: 'raster-dem', tiles: TERRARIUM, tileSize: 256, encoding: 'terrarium', maxzoom: 14 });
    if (!map.getSource('hx-dem-hs')) map.addSource('hx-dem-hs', { type: 'raster-dem', tiles: TERRARIUM, tileSize: 256, encoding: 'terrarium', maxzoom: 14 });
    if (!map.getLayer('hx-hillshade')) {
      const before = ['waterway_tunnel', 'water', 'aeroway_fill'].find(id => map.getLayer(id));   // over the land cover, under water/roads
      map.addLayer({ id: 'hx-hillshade', type: 'hillshade', source: 'hx-dem-hs', paint: { 'hillshade-illumination-direction': 300, 'hillshade-illumination-anchor': 'map' } }, before);
    }
    if (map.getLayer('natural_earth')) map.setLayoutProperty('natural_earth', 'visibility', 'none');   // a blurry world-scale relief image
    map.setTerrain(terrainOn ? { source: 'hx-dem', exaggeration: 1.0 } : null);                      // true scale: Entoto really is ~650 m above the city
  }

  // ------------------------------------------------------- Google Open Buildings ---
  // Footprints OSM doesn't have yet, from our own baked world data. Loaded for the tiles you can
  // actually see (nearest first), kept in a cache, merged into one GeoJSON source.
  let addisIndex = null;
  const tileCache = new Map();
  let shownKey = '', loading = false, again = false;
  fetch('world/addis/index.json').then(r => (r.ok ? r.json() : null)).then(ix => { if (ix && ix.tiles) { addisIndex = ix; refreshGoogle(); } }).catch(() => {});

  async function tileFeatures(tx, ty) {
    const k = `${tx}_${ty}`;
    if (tileCache.has(k)) return tileCache.get(k);
    const count = addisIndex?.tiles?.[k];
    const p = (async () => {
      if (!count) return [];
      try {
        const res = await fetch(`world/addis/b/${k}.bin`); if (!res.ok) return [];
        const dv = new DataView(await res.arrayBuffer()), nwLon = tx2lon(tx, ZC), nwLat = ty2lat(ty, ZC), out = [];
        let o = 0;
        for (let n = 0; n < count; n++) {
          const nv = dv.getUint8(o), flags = dv.getUint8(o + 1), h = dv.getUint16(o + 2, true) / 10; o += 4;
          if (!(flags & 0x80) || nv < 3) { o += nv * 4; continue; }   // OSM ones come from the vector tiles already
          const ring = [];
          for (let i = 0; i < nv; i++, o += 4) ring.push([nwLon + dv.getInt16(o, true) / 1e6, nwLat + dv.getInt16(o + 2, true) / 1e6]);
          ring.push(ring[0]);
          const v = Math.abs((Math.round(ring[0][0] * 1e6) * 31) ^ Math.round(ring[0][1] * 1e6)) % 8;
          out.push({ type: 'Feature', properties: { height: Math.max(3, h * (0.75 + (v % 5) * 0.12)), v }, geometry: { type: 'Polygon', coordinates: [ring] } });
        }
        return out;
      } catch { return []; }
    })();
    tileCache.set(k, p);
    return p;
  }

  async function refreshGoogle() {
    if (!addisIndex || !map.getStyle() || !is3d) return;
    if (loading) { again = true; return; }
    const z = map.getZoom(), c = map.getCenter();
    if (z < 13 || c.lat < ADDIS_BBOX[0] - 0.05 || c.lat > ADDIS_BBOX[2] + 0.05 || c.lng < ADDIS_BBOX[1] - 0.05 || c.lng > ADDIS_BBOX[3] + 0.05) return;
    // tiles in view (pitched views see far: keep the nearest ~30 within ~5 km)
    const b = map.getBounds(), ctx = lon2tx(c.lng, ZC), cty = lat2ty(c.lat, ZC);
    const x0 = Math.floor(lon2tx(b.getWest(), ZC)), x1 = Math.floor(lon2tx(b.getEast(), ZC)), y0 = Math.floor(lat2ty(b.getNorth(), ZC)), y1 = Math.floor(lat2ty(b.getSouth(), ZC));
    const want = [];
    for (let tx = Math.max(x0, Math.floor(ctx) - 5); tx <= Math.min(x1, Math.floor(ctx) + 5); tx++)
      for (let ty = Math.max(y0, Math.floor(cty) - 5); ty <= Math.min(y1, Math.floor(cty) + 5); ty++)
        if (addisIndex.tiles[`${tx}_${ty}`]) want.push([tx, ty, Math.hypot(tx + 0.5 - ctx, ty + 0.5 - cty)]);
    want.sort((a, b2) => a[2] - b2[2]);
    const phone = matchMedia('(pointer: coarse)').matches;   // phones: a smaller budget (GeoJSON tiling runs on the phone too)
    const pick30 = want.slice(0, z > 15 ? (phone ? 9 : 16) : (phone ? 16 : 30)), key = pick30.map(t => `${t[0]}_${t[1]}`).sort().join(',');
    if (key === shownKey && map.getSource('hx-google-bld')) return;
    loading = true;
    try {
      const groups = await Promise.all(pick30.map(([tx, ty]) => tileFeatures(tx, ty)));
      const data = { type: 'FeatureCollection', features: groups.flat().slice(0, phone ? 40000 : 90000) };
      shownKey = key;
      const src = map.getSource('hx-google-bld');
      if (src) src.setData(data);
      else {
        map.addSource('hx-google-bld', { type: 'geojson', data, maxzoom: 16, tolerance: 0.4, buffer: 16 });
        map.addLayer({ id: 'hx-google-3d', type: 'fill-extrusion', source: 'hx-google-bld', minzoom: 13,
          layout: { visibility: is3d ? 'visible' : 'none' },
          paint: { 'fill-extrusion-color': bldColor(THEMES[theme]), 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-base': 0,
            'fill-extrusion-opacity': 1, 'fill-extrusion-vertical-gradient': true } }, firstSymbol());
      }
    } finally {
      loading = false;
      if (again) { again = false; refreshGoogle(); }
    }
  }
  const firstSymbol = () => (map.getStyle()?.layers || []).find(l => l.type === 'symbol')?.id;

  // ------------------------------------------------------------- the look ---
  const set = (id, prop, v) => { if (map.getLayer(id)) try { map.setPaintProperty(id, prop, v); } catch { /* not this layer type */ } };
  function applyLook() {
    const T = THEMES[theme] || THEMES.day, layers = map.getStyle()?.layers || [];
    try { map.setSky(T.sky); } catch { /* older engine */ }
    try { map.setLight(T.light); } catch { /* ignore */ }
    for (const l of layers) {
      const id = l.id;
      if (l.type === 'background') set(id, 'background-color', T.land);
      else if (l.type === 'fill') {
        if (id === 'water') set(id, 'fill-color', T.water);
        else if (/wood/.test(id)) set(id, 'fill-color', T.wood);
        else if (/grass|pitch|cemetery/.test(id)) set(id, 'fill-color', T.grass);
        else if (/^park$/.test(id)) { set(id, 'fill-color', T.park); set(id, 'fill-opacity', 0.75); }
        else if (/residential|landuse_(hospital|school|track)/.test(id)) set(id, 'fill-color', T.resid);
        else if (/sand/.test(id)) set(id, 'fill-color', T.sand);
        else if (id === 'aeroway_fill') set(id, 'fill-color', T.apron);
        else if (id === 'building') set(id, 'fill-color', T.house[4]);
        else if (/road_area_pattern/.test(id)) set(id, 'fill-opacity', theme === 'night' ? 0.12 : 1);
      } else if (l.type === 'line') {
        if (/waterway/.test(id)) set(id, 'line-color', T.water);
        // runways/taxiways at their real width (45 m / 23 m) at every zoom, not hairlines
        else if (id === 'aeroway_runway') { set(id, 'line-color', T.runway); set(id, 'line-width', ['interpolate', ['exponential', 2], ['zoom'], 10, 0.3, 18, 76]); }
        else if (id === 'aeroway_taxiway') { set(id, 'line-color', T.taxiway); set(id, 'line-width', ['interpolate', ['exponential', 2], ['zoom'], 10, 0.15, 18, 39]); }
        // footpaths and rail are white by design: at night they glared like neon
        else if (/path|pedestrian|pier|rail|transit/.test(id)) set(id, 'line-opacity', theme === 'night' ? 0.18 : 1);
        else if (/casing/.test(id) && /road|bridge|tunnel/.test(id)) set(id, 'line-color', T.casing);
        else if (/motorway|trunk_primary/.test(id)) set(id, 'line-color', T.roadMajor);
        else if (/secondary_tertiary|_link$/.test(id)) set(id, 'line-color', T.roadMid);
        else if (/minor|street|service_track/.test(id)) set(id, 'line-color', T.roadMinor);
      } else if (l.type === 'fill-extrusion') {
        map.setLayoutProperty(id, 'visibility', is3d ? 'visible' : 'none');
        set(id, 'fill-extrusion-color', bldColor(T));
        set(id, 'fill-extrusion-opacity', 1);
        set(id, 'fill-extrusion-vertical-gradient', true);
      } else if (l.type === 'hillshade') {
        set(id, 'hillshade-shadow-color', T.hsShadow); set(id, 'hillshade-highlight-color', T.hsHigh);
        set(id, 'hillshade-accent-color', T.hsShadow); set(id, 'hillshade-exaggeration', T.hsExag);
      }
    }
    applyLabels();
  }
  // a realistic 3D view: no badge clutter. Place and road names come back with Labels.
  function applyLabels() {
    for (const l of map.getStyle()?.layers || []) {
      if (l.type !== 'symbol') continue;
      const always = /^label_(city|city_capital|town|state|country)/.test(l.id) || l.id === 'airport';
      const vis = always || (labelsOn && !/one_way|shield/.test(l.id));
      try { map.setLayoutProperty(l.id, 'visibility', vis ? 'visible' : 'none'); } catch { /* ignore */ }
    }
    $('m3Labels')?.classList.toggle('on', labelsOn);
  }

  map.on('style.load', () => {
    shownKey = '';
    showStatus('');
    // (no "is the style loaded?" check here: this event IS the style being ready; the old check made terrain never load)
    try { setupTerrain(); } catch (e) { console.warn('terrain', e); }
    applyLook();
    refreshGoogle();
  });
  map.on('error', e => {
    const msg = e?.error?.message || '';
    if (msg && /401|403/.test(msg)) showStatus('The map style or tiles were refused — check your Style URL or API key (Style / API Key).');
  });

  const syncHud = () => {
    const c = map.getCenter(), p = Math.round(map.getPitch());
    if ($('m3Coords')) $('m3Coords').textContent = `${c.lat.toFixed(4)}, ${c.lng.toFixed(4)} · z${map.getZoom().toFixed(1)}`;
    if ($('m3Pitch')) $('m3Pitch').value = String(p);
    if ($('m3PitchV')) $('m3PitchV').textContent = `${p}°`;
  };
  map.on('move', syncHud);
  map.on('moveend', refreshGoogle);

  document.querySelectorAll('[data-fly]').forEach(btn => {
    btn.onclick = () => {
      const p = PLACES[btn.dataset.fly]; if (!p) return;
      document.querySelectorAll('[data-fly]').forEach(x => x.classList.toggle('primary', x === btn));
      map.flyTo({ ...p, duration: 1800, essential: true });
    };
  });
  document.querySelectorAll('[data-m3theme]').forEach(btn => {
    btn.onclick = () => {
      theme = btn.dataset.m3theme;
      document.querySelectorAll('[data-m3theme]').forEach(x => x.classList.toggle('on', x === btn));
      applyLook();
    };
  });
  $('m3Toggle3d').onclick = () => {
    is3d = !is3d;
    $('m3Toggle3d').classList.toggle('on', is3d);
    map.easeTo({ pitch: is3d ? 62 : 0, duration: 500 });
    applyLook(); refreshGoogle();
  };
  $('m3Terrain').onclick = () => {
    terrainOn = !terrainOn;
    $('m3Terrain').classList.toggle('on', terrainOn);
    map.setTerrain(terrainOn ? { source: 'hx-dem', exaggeration: 1.0 } : null);
    if (map.getLayer('hx-hillshade')) map.setLayoutProperty('hx-hillshade', 'visibility', terrainOn ? 'visible' : 'none');
  };
  if ($('m3Labels')) $('m3Labels').onclick = () => { labelsOn = !labelsOn; localStorage.setItem(LS_LABELS, labelsOn ? '1' : '0'); applyLabels(); };
  const stepOrbit = () => { if (!orbiting) return; map.rotateTo((map.getBearing() + 0.12) % 360, { duration: 0 }); orbitRaf = requestAnimationFrame(stepOrbit); };
  $('m3Orbit').onclick = () => {
    orbiting = !orbiting;
    $('m3Orbit').classList.toggle('on', orbiting);
    if (orbiting) stepOrbit(); else cancelAnimationFrame(orbitRaf);
  };
  map.on('dragstart', () => { if (orbiting) $('m3Orbit').click(); });   // grabbing the map stops the orbit
  $('m3Reset').onclick = () => map.easeTo({ bearing: 0, pitch: is3d ? 62 : 0, duration: 600 });
  $('m3Pitch').oninput = e => map.setPitch(+e.target.value);
})();

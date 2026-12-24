// map3d.js — the 3D Map tab: Addis Ababa in 3D with MapLibre GL (vendored, works offline once cached).
//   • Real terrain (AWS Terrain Tiles, true scale) with hill-shading, so Entoto and the valleys read
//   • OpenStreetMap buildings (OpenFreeMap vector tiles) + the Google Open Buildings footprints baked
//     into our own vector tiles (world/addis/mvt), so the whole city streams at every zoom
//   • Facades (windows, ribbon glazing, glass curtain walls) + roof caps; roads at their real width
//   • Optional: your own Gebeta Maps (or any MapLibre) style URL + key, kept only in this browser
//   • Realistic colours: per-building variety (cream, ochre, terracotta, pale blue, concrete; glass
//     for towers), natural ground, asphalt roads, murky rivers — no chart-style height colouring
//   • Day / Golden / Night light, decluttered labels (toggle), Style URL / API key kept in this browser
(() => {
  const $ = id => document.getElementById(id);
  const DEFAULT_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
  const TERRARIUM = ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'];
  const LS_STYLE = 'hangarx.map3d.styleUrl', LS_KEY = 'hangarx.map3d.apiKey', LS_LABELS = 'hangarx.map3d.labels';

  const PLACES = {
    bole:   { center: [38.7997, 8.9778], zoom: 15.3, pitch: 63, bearing: -22 },
    meskel: { center: [38.7613, 9.0108], zoom: 16.0, pitch: 66, bearing: 25 },
    entoto: { center: [38.7560, 9.0700], zoom: 13.6, pitch: 74, bearing: 5 },    // looking north at the ridge
    piassa: { center: [38.7525, 9.0332], zoom: 16.0, pitch: 64, bearing: -35 },
  };

  // Building colours: a stable per-building variety index, then a palette by height band.
  const H = ['coalesce', ['get', 'render_height'], ['get', 'h'], 8];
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
    if (!customStyle) return DEFAULT_STYLE;          // never send your key to the default (OpenFreeMap) server
    const raw = customStyle.trim();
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
    pixelRatio: Math.min(devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 2 : 3),   // phones: 2x is sharp enough and cheaper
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

  // ------------------------------------------------------------- buildings ---
  // Google Open Buildings (the footprints OSM doesn't have) baked into our own vector tiles
  // (tools/make-map-tiles.mjs -> world/addis/mvt), so MapLibre streams the WHOLE city at any
  // zoom like the base map. OSM buildings come from the base map; both get the same look:
  // a facade pattern on the walls (windows, ribbon glazing or a glass curtain wall) and a
  // solid roof cap on top (corrugated sheet colours, concrete, dark roofs on towers).
  const MVT = location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '') + 'world/addis/mvt/{z}/{x}/{y}.pbf';
  const K = ['case', ['>', H, 30], 2, ['>', H, 10], ['case', ['<', V, 3], 2, 1], 0];          // 0 house, 1 office, 2 glass
  const BASE = ['coalesce', ['get', 'render_min_height'], 0];
  const ROOF = {
    day:    { house: ['#8e9194', '#9b4b33', '#6f757a', '#2f5d86', '#7e3c2b', '#a9abad', '#5b6c3f', '#b4663f'], flat: ['#bdb8ae', '#a9a59d', '#c7c2b7', '#9d9a94', '#b3aea3', '#cfcabe', '#a6a299', '#c0bcb3'], tower: '#3f4448' },
    golden: { house: ['#8f8a84', '#a4532f', '#7a756f', '#3a5f7c', '#874029', '#aea69c', '#66703f', '#bd6b3a'], flat: ['#c4b49a', '#b2a48d', '#cbbca2', '#a49783', '#b9aa92', '#d2c3a9', '#ab9e88', '#c3b49c'], tower: '#463f3a' },
    night:  { house: ['#2c2e31', '#3a2620', '#26292c', '#1d2836', '#33231d', '#303235', '#232a1f', '#3b2a20'], flat: ['#2b2d31', '#27292c', '#2f3134', '#25272a', '#2c2e31', '#313337', '#28292c', '#2e3033'], tower: '#16181b' },
  };
  const roofColor = R => ['case', ['==', K, 2], R.tower, ['==', K, 1], pick(R.flat), pick(R.house)];
  const roofTop = ['+', H, ['case', ['==', K, 0], 0.35, 0.9]];     // a sheet edge on houses, a parapet on flat roofs

  // facade images, drawn here (no image files): 64 px, one per theme x kind x variety
  const PAT_RATIO = 4;
  function facade(th, k, v) {
    const T = THEMES[th], night = th === 'night', S = 64, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), rnd = (i) => ((Math.sin((v + 1) * 91.7 + i * 37.3 + k * 13.1) * 43758.5) % 1 + 1) % 1;
    const wall = k === 0 ? T.house[v] : k === 1 ? T.concrete[v] : T.glass[v];
    if (k === 2) {                                   // glass curtain wall: sky reflection, floor lines, mullions
      const gr = g.createLinearGradient(0, 0, S, S);
      gr.addColorStop(0, night ? '#0f1826' : shade(wall, 1.18)); gr.addColorStop(1, night ? '#070b12' : shade(wall, 0.82));
      g.fillStyle = gr; g.fillRect(0, 0, S, S);
      for (let f = 0; f < 2; f++) {
        if (night && rnd(f) < 0.45) { g.fillStyle = rnd(f + 9) < 0.5 ? '#ffd79a' : '#cfe3ff'; g.globalAlpha = 0.75; g.fillRect(0, f * 32 + 4, S, 24); g.globalAlpha = 1; }
        g.fillStyle = night ? '#1b2230' : shade(wall, 0.6); g.fillRect(0, f * 32, S, 4);          // floor slab band
      }
      g.fillStyle = night ? '#141a24' : shade(wall, 0.72);
      for (let x = 0; x < S; x += 16) g.fillRect(x, 0, 2, S);                                   // mullions
    } else if (k === 1) {                            // office: concrete with ribbon windows, 2 floors
      g.fillStyle = wall; g.fillRect(0, 0, S, S);
      for (let f = 0; f < 2; f++) {
        const y = f * 32 + 9, lit = night && rnd(f) < 0.55;
        g.fillStyle = night ? (lit ? '#f2c27a' : '#161a21') : '#3c4a58'; g.fillRect(0, y, S, 15);
        if (!night) { g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, y, S, 4); }       // sky in the glass
        g.fillStyle = shade(wall, 0.8); for (let x = 0; x < S; x += 16) g.fillRect(x, y, 2, 15);
        g.fillStyle = shade(wall, 0.88); g.fillRect(0, y + 15, S, 2);                          // sill shadow
      }
    } else {                                         // house: plastered wall, framed windows, 2 storeys
      g.fillStyle = wall; g.fillRect(0, 0, S, S);
      g.fillStyle = 'rgba(0,0,0,0.05)'; g.fillRect(0, 56, S, 8);                               // dirt splash low on the wall
      for (let f = 0; f < 2; f++) for (let w = 0; w < 2; w++) {
        const x = 8 + w * 32, y = f * 32 + 8, lit = night && rnd(f * 2 + w) < 0.4;
        g.fillStyle = night ? '#2a2b2e' : '#f1ede4'; g.fillRect(x - 2, y - 2, 20, 18);       // frame
        g.fillStyle = night ? (lit ? '#ffc977' : '#121519') : '#3b4652'; g.fillRect(x, y, 16, 14);
        if (!night) { g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(x, y, 16, 4); }
        g.fillStyle = night ? '#2a2b2e' : '#e9e4d9'; g.fillRect(x + 7, y, 2, 14);            // window bar
      }
    }
    return g.getImageData(0, 0, S, S);
  }
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16), cl = x => Math.max(0, Math.min(255, Math.round(x * f)));
    return `rgb(${cl(n >> 16)},${cl((n >> 8) & 255)},${cl(n & 255)})`;
  }
  function ensurePatterns(th) {
    for (let k = 0; k < 3; k++) for (let v = 0; v < 8; v++) {
      const id = `hx-${th}-${k}-${v}`;
      if (!map.hasImage(id)) map.addImage(id, facade(th, k, v), { pixelRatio: PAT_RATIO });
    }
  }
  const patternExpr = th => ['concat', `hx-${th}-`, ['to-string', K], '-', ['to-string', V]];

  function setupBuildings() {
    if (!map.getSource('hx-bld')) map.addSource('hx-bld', { type: 'vector', tiles: [MVT], minzoom: 12, maxzoom: 15, bounds: [38.68, 8.93, 38.86, 9.12] });
    const before = firstSymbol();
    // two wall layers: plain colour from afar (a window pattern turns into speckle), facades from z15
    const walls = (id, src, srcLayer, filter, minzoom, maxzoom = 24) => {
      if (map.getLayer(id)) return;
      map.addLayer({ id, type: 'fill-extrusion', source: src, 'source-layer': srcLayer, minzoom, maxzoom, ...(filter ? { filter } : {}),
        paint: { 'fill-extrusion-height': H, 'fill-extrusion-base': BASE, 'fill-extrusion-vertical-gradient': true } }, before);
    };
    const roof = (id, src, srcLayer, filter) => {
      if (map.getLayer(id)) return;
      map.addLayer({ id, type: 'fill-extrusion', source: src, 'source-layer': srcLayer, minzoom: 14.5, ...(filter ? { filter } : {}),
        paint: { 'fill-extrusion-height': roofTop, 'fill-extrusion-base': H, 'fill-extrusion-vertical-gradient': false } }, before);
    };
    walls('hx-bld-far', 'hx-bld', 'b', null, 12, 15);
    walls('hx-bld-walls', 'hx-bld', 'b', null, 15);
    roof('hx-bld-roof', 'hx-bld', 'b');
    if (map.getLayer('building-3d') && map.getSource('openmaptiles')) {   // the base map's OSM buildings: same treatment
      map.setLayerZoomRange('building-3d', 15, 24);
      walls('hx-osm-far', 'openmaptiles', 'building', ['!', ['has', 'hide_3d']], 13, 15);
      roof('hx-osm-roof', 'openmaptiles', 'building', ['!', ['has', 'hide_3d']]);
    }
    if (map.getLayer('building')) map.setLayoutProperty('building', 'visibility', 'none');   // flat 2D footprints under the 3D ones
  }
  const firstSymbol = () => (map.getStyle()?.layers || []).find(l => l.type === 'symbol')?.id;

  // ---------------------------------------------------------------- roads ---
  // Real width in metres at every zoom (the base style draws a main road ~2.6 m wide at street
  // level). px = metres x 2^zoom / 77330 at Addis' latitude (512 px tiles, cos 9°).
  const PX22 = 2 ** 22 / 77330;
  const realW = (m, floor = 0) => ['interpolate', ['exponential', 2], ['zoom'], 10, floor, 22, m * PX22];
  const ROAD_M = [                     // [layer id test, carriageway m, with kerbs + pavement m]
    [/motorway_link|(^|_)link/, 7, 10], [/motorway/, 22, 27], [/trunk_primary/, 15, 20], [/secondary_tertiary/, 10.5, 14.5],
    [/minor|street/, 7, 9.5], [/service_track/, 4.5, 6], [/path_pedestrian/, 2.4, 3.4],
  ];
  function roadWidth(id) {
    for (const [re, m, mc] of ROAD_M) if (re.test(id)) return /casing/.test(id) ? mc : m;
    return 0;
  }
  function setupLanes() {
    if (!map.getSource('openmaptiles')) return;           // only on the OpenMapTiles schema (the default map)
    const before = firstSymbol();
    const major = ['all', ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'], true, false], ['!=', ['get', 'brunnel'], 'tunnel'], ['!=', ['get', 'ramp'], 1]];
    if (!map.getLayer('hx-lane-centre')) map.addLayer({ id: 'hx-lane-centre', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation', minzoom: 16, filter: major,
      layout: { 'line-cap': 'butt', 'line-join': 'round' }, paint: { 'line-width': realW(0.18), 'line-dasharray': [16, 22] } }, before);
    const edge = sign => ({ id: `hx-lane-edge-${sign > 0 ? 'r' : 'l'}`, type: 'line', source: 'openmaptiles', 'source-layer': 'transportation', minzoom: 16.5,
      filter: ['all', ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], true, false], ['!=', ['get', 'brunnel'], 'tunnel'], ['!=', ['get', 'ramp'], 1]],
      paint: { 'line-width': realW(0.15), 'line-offset': ['interpolate', ['exponential', 2], ['zoom'], 10, 0, 22, ['*', sign * PX22, ['match', ['get', 'class'], 'motorway', 10.3, 6.8]]] } });
    for (const sgn of [1, -1]) { const L = edge(sgn); if (!map.getLayer(L.id)) map.addLayer(L, before); }
  }

  // ------------------------------------------------------------- the look ---
  const set = (id, prop, v) => { if (map.getLayer(id)) try { map.setPaintProperty(id, prop, v); } catch { /* not this layer type */ } };
  function applySky() {
    const T = THEMES[theme] || THEMES.day;
    try { map.setSky(T.sky); } catch { /* older engine */ }
    try { map.setLight(T.light); } catch { /* ignore */ }
  }
  function applyLook() {
    const T = THEMES[theme] || THEMES.day, layers = map.getStyle()?.layers || [];
    ensurePatterns(theme);
    applySky();
    if (customStyle) return;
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
        if (/^hx-lane/.test(id)) { set(id, 'line-color', theme === 'night' ? '#6d6a60' : '#f1eee6'); continue; }
        const rw = /^(road|bridge|tunnel)_/.test(id) && !/rail|hatching/.test(id) ? roadWidth(id) : 0;
        if (rw) set(id, 'line-width', realW(rw, /casing/.test(id) ? 0.6 : 0.4));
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
        set(id, 'fill-extrusion-opacity', 1);
        if (/roof/.test(id)) set(id, 'fill-extrusion-color', roofColor(ROOF[theme] || ROOF.day));
        else { set(id, 'fill-extrusion-color', bldColor(T)); if (!/-far$/.test(id)) set(id, 'fill-extrusion-pattern', patternExpr(theme)); set(id, 'fill-extrusion-vertical-gradient', true); }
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
    showStatus('');
    // (no "is the style loaded?" check here: this event IS the style being ready; the old check made terrain never load)
    try { setupTerrain(); } catch (e) { console.warn('terrain', e); }
    if (customStyle) { applySky(); return; }      // your own (e.g. Gebeta) style: shown as its designers made it, plus terrain + sky
    try { setupBuildings(); setupLanes(); } catch (e) { console.warn('buildings', e); }
    applyLook();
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
    applyLook();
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

// Settings: aircraft profile, battery, speeds, limits, map, scoring, units,
// simulator field. Stored in the browser and shared by all screens.
// Stored units are always kt / ft / m (distance); display units are converted.
const Settings = (() => {
  const KEY = 'hangarx.settings';
  const DEFAULTS = {
    // Aircraft
    aircraftName: 'Cessna build',
    aircraftType: 'Cessna 172 style',
    customType: '',
    wingspanCm: 100,
    weightG: 900,
    motor: '2814 1400KV',
    prop: '',
    notes: '',
    // Battery
    cells: 3,
    capacityMah: 2200,
    lowBattery: 25,          // %
    lowCellV: 3.5,           // volts per cell under load
    // Speeds (kt). Placeholders for a small foam trainer: measure your own.
    vs: 18,                  // stall
    vcruise: 32,
    vne: 50,                 // never exceed
    // Limits
    maxAltFt: 400,
    maxDistM: 500,
    // Map
    mapLayer: 'Satellite',   // 'Satellite' | 'Street'
    mapFollow: true,
    // Scoring
    strictness: 'normal',    // 'lenient' | 'normal' | 'strict'
    // Alerts
    autoRec: true,           // Live: record by itself while the real aircraft is armed
    voice: true,             // speak warnings (battery, link, landing...) on the Live screen
    // Display
    units: 'aviation',       // 'aviation' (kt, ft, ft/min) or 'metric' (km/h, m, m/s)
    daylight: false,         // light, high-contrast screens for bright sun (instruments and maps stay as they are)
    // Simulator
    field: { lat: 9.0, lon: 38.75 },   // arbitrary until set
  };

  function get() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
      return { ...DEFAULTS, ...saved, field: { ...DEFAULTS.field, ...(saved.field || {}) } };
    } catch { return { ...DEFAULTS, field: { ...DEFAULTS.field } }; }
  }
  function save(s) { localStorage.setItem(KEY, JSON.stringify(s)); apply(s); syncProfile(s); }

  // ---------- Aircraft profiles ----------
  // Each aircraft keeps its own airframe, battery, speeds and limits; switching
  // profile swaps just those (units, map, scoring stay as they are).
  const PKEY = 'hangarx.profiles';
  const AIRCRAFT_KEYS = ['aircraftName', 'aircraftType', 'customType', 'wingspanCm', 'weightG', 'motor', 'prop', 'notes',
                         'cells', 'capacityMah', 'lowBattery', 'lowCellV', 'vs', 'vcruise', 'vne', 'maxAltFt', 'maxDistM'];
  const pick = s => Object.fromEntries(AIRCRAFT_KEYS.map(k => [k, s[k]]));
  function readProfiles() {
    try { const p = JSON.parse(localStorage.getItem(PKEY) || 'null'); if (p && Array.isArray(p.list) && p.list.length) return p; } catch { }
    // First time: the current aircraft, plus the Hangar-X quad from the build manual
    const cur = get();
    const p = { current: 'a1', list: [
      { id: 'a1', values: pick(cur) },
      { id: 'hxquad', values: { ...pick(cur), aircraftName: 'Hangar-X quad', aircraftType: 'Quadcopter', customType: '', wingspanCm: 45, weightG: 1020,
        motor: '2212 1000KV', prop: '10x4.5', notes: 'F450 + ESP32 flight controller (build manual)', cells: 3, capacityMah: 3300, lowCellV: 3.5 } },
    ] };
    localStorage.setItem(PKEY, JSON.stringify(p));
    return p;
  }
  function syncProfile(s) {                        // edits go into the profile in use
    const p = readProfiles(), cur = p.list.find(x => x.id === p.current);
    if (cur) { cur.values = pick(s); localStorage.setItem(PKEY, JSON.stringify(p)); }
  }
  const profiles = () => { const p = readProfiles(); return { current: p.current, list: p.list.map(x => ({ id: x.id, name: x.values.aircraftName || 'Aircraft', type: x.values.aircraftType })) }; };
  function switchProfile(id) {
    const p = readProfiles(), to = p.list.find(x => x.id === id); if (!to) return;
    syncProfile(get());                             // keep the one we leave
    p.current = id; localStorage.setItem(PKEY, JSON.stringify({ ...readProfiles(), current: id }));
    const s = { ...get(), ...to.values }; localStorage.setItem(KEY, JSON.stringify(s)); apply(s);
  }
  // Starting values for the Hangar-X builds (placeholders: weigh and measure your own)
  const PRESETS = {
    q400: { aircraftType: 'Dash 8 Q400 style', customType: '', wingspanCm: 142, weightG: 1200, motor: '2 × 2212 1000KV', prop: '10x4.5, one CW and one CCW',
      notes: 'Twin (plane-new, preset q400)', cells: 3, capacityMah: 3300, lowCellV: 3.5, vs: 17, vcruise: 31, vne: 50 },
    quad: { aircraftType: 'Quadcopter', customType: '', wingspanCm: 45, weightG: 1020, motor: '2212 1000KV', prop: '10x4.5', notes: 'F450 + ESP32 flight controller', cells: 3, capacityMah: 3300, lowCellV: 3.5 },
  };
  function newProfile(name, preset) {
    const p = readProfiles(), id = `a${Date.now().toString(36)}`;
    p.list.push({ id, values: { ...pick(get()), ...(PRESETS[preset] || {}), aircraftName: name } }); localStorage.setItem(PKEY, JSON.stringify(p));
    switchProfile(id);
  }
  function deleteProfile(id) {
    const p = readProfiles(); if (p.list.length < 2) return false;
    p.list = p.list.filter(x => x.id !== id); const next = p.list[0].id;
    const wasCurrent = p.current === id;
    if (wasCurrent) p.current = next;
    localStorage.setItem(PKEY, JSON.stringify(p));
    if (wasCurrent) {                              // load the next one; the deleted one's values go nowhere
      const s = { ...get(), ...p.list[0].values }; localStorage.setItem(KEY, JSON.stringify(s)); apply(s);
    }
    return true;
  }

  const typeLabel = s => s.aircraftType === 'Other' ? (s.customType || 'Other') : s.aircraftType;

  // Display units. Data is always stored as kt / ft / ft-per-min.
  function units(s = get()) {
    const metric = s.units === 'metric';
    return {
      metric,
      speed: kt => metric ? kt * 1.852 : kt,
      speedIn: v => metric ? v / 1.852 : v,          // display -> kt
      speedUnit: metric ? 'KM/H' : 'KT',
      speedShort: metric ? 'km/h' : 'kt',
      speedTape: metric ? { step: 10, labelEvery: 20, range: 50 } : { step: 5, labelEvery: 10, range: 25 },
      alt: ft => metric ? ft * 0.3048 : ft,
      altIn: v => metric ? v / 0.3048 : v,           // display -> ft
      altUnit: metric ? 'M' : 'FT',
      altShort: metric ? 'm' : 'ft',
      altTape: metric ? { step: 5, labelEvery: 20, range: 60 } : { step: 20, labelEvery: 100, range: 200 },
      vs: fpm => metric ? fpm * 0.00508 : fpm,
      vsUnit: metric ? 'VS m/s' : 'VS ft/min',
      vsText: fpm => { const v = Number.isFinite(fpm) ? fpm : 0; return metric ? (v > 0 ? '+' : '') + (v * 0.00508).toFixed(1) : (v > 0 ? '+' : '') + Math.round(v / 10) * 10; },
    };
  }

  // Speed-tape colour bands in display units: below stall, normal, above Vne
  function speedBands(s = get()) {
    const U = units(s);
    return [
      { from: 0, to: U.speed(s.vs), style: 'caution' },
      { from: U.speed(s.vs), to: U.speed(s.vne), style: 'normal' },
      { from: U.speed(s.vne), to: U.speed(s.vne) * 3, style: 'barber' },
    ];
  }

  // Push settings into other modules
  function apply(s = get()) {
    if (typeof SimSource !== 'undefined') { SimSource.FIELD = { ...s.field }; SimSource.CELLS = s.cells; }
    if (typeof document !== 'undefined' && document.documentElement.classList) document.documentElement.classList.toggle('daylight', !!s.daylight);
  }
  apply();

  return { get, save, units, speedBands, typeLabel, DEFAULTS, profiles, switchProfile, newProfile, deleteProfile };
})();

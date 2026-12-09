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
    // Display
    units: 'aviation',       // 'aviation' (kt, ft, ft/min) or 'metric' (km/h, m, m/s)
    // Simulator
    field: { lat: 9.0, lon: 38.75 },   // arbitrary until set
  };

  function get() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
      return { ...DEFAULTS, ...saved, field: { ...DEFAULTS.field, ...(saved.field || {}) } };
    } catch { return { ...DEFAULTS, field: { ...DEFAULTS.field } }; }
  }
  function save(s) { localStorage.setItem(KEY, JSON.stringify(s)); apply(s); }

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
      vsText: fpm => metric ? (fpm > 0 ? '+' : '') + (fpm * 0.00508).toFixed(1) : (fpm > 0 ? '+' : '') + Math.round(fpm / 10) * 10,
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
  }
  apply();

  return { get, save, units, speedBands, typeLabel, DEFAULTS };
})();

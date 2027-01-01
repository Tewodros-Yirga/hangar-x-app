// Settings screen: each row is a button that opens a modal to edit it.
// Choices (units, map view, scoring) are button groups that save on tap.
(() => {
  const $ = id => document.getElementById(id);
  const S = () => Settings.get();
  const U = () => Settings.units();
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const kb = b => b >= 1073741824 ? `${(b / 1073741824).toFixed(1)} GB` : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`;

  function save(patch, msg = 'Saved') { Settings.save({ ...S(), ...patch }); render(); UI.toast(msg); }

  // ---------- Editors (one modal each) ----------
  const edit = {
    async name() {
      const v = await UI.prompt({ title: 'Aircraft name', fields: [{ key: 'name', label: 'Name', type: 'text', value: S().aircraftName, maxlength: 40 }],
        validate: v => !v.name && 'Enter a name' });
      if (v) save({ aircraftName: v.name });
    },
    async type() {
      const s = S();
      const opts = ['Cessna 172 style', 'Diamond DA-40 style', 'Dash 8 Q400 style', 'Quadcopter', 'Other'].map(x => ({ value: x, label: x }));
      const v = await UI.prompt({ title: 'Aircraft type', fields: [
        { key: 'type', label: 'Type', type: 'segmented', value: s.aircraftType, options: opts },
        { key: 'custom', label: 'Describe it', type: 'text', value: s.customType, maxlength: 40,
          placeholder: 'e.g. Piper Cub style, flying wing', showIf: v => v.type === 'Other' },
      ], validate: v => v.type === 'Other' && !v.custom && 'Describe the aircraft type' });
      if (v) save({ aircraftType: v.type, customType: v.type === 'Other' ? v.custom : s.customType });
    },
    async airframe() {
      const s = S();
      const v = await UI.prompt({ title: 'Airframe', fields: [
        { key: 'span', label: 'Wingspan', type: 'number', value: s.wingspanCm, unit: 'cm', min: 10, max: 500, step: 1 },
        { key: 'weight', label: 'All-up weight', type: 'number', value: s.weightG, unit: 'g', min: 50, max: 20000, step: 10,
          hint: 'Ready to fly, with the battery in.' },
      ] });
      if (v) save({ wingspanCm: v.span, weightG: v.weight });
    },
    async power() {
      const s = S();
      const v = await UI.prompt({ title: 'Motor and propeller', fields: [
        { key: 'motor', label: 'Motor', type: 'text', value: s.motor, maxlength: 40, placeholder: 'e.g. 2814 1400KV' },
        { key: 'prop', label: 'Propeller', type: 'text', value: s.prop, maxlength: 40, placeholder: 'e.g. 9x6' },
      ] });
      if (v) save({ motor: v.motor, prop: v.prop });
    },
    async notes() {
      const v = await UI.prompt({ title: 'Notes', fields: [{ key: 'notes', label: 'Notes', type: 'textarea', rows: 5, value: S().notes, maxlength: 300,
        placeholder: 'CG position, control throws, anything to remember' }] });
      if (v) save({ notes: v.notes });
    },
    async pack() {
      const s = S();
      const v = await UI.prompt({ title: 'Battery pack', fields: [
        { key: 'cells', label: 'Cells', type: 'segmented', value: s.cells,
          options: [1, 2, 3, 4, 6].map(n => ({ value: n, label: `${n}S` })), hint: 'About 3.7 V per cell nominal: 3S = 11.1 V.' },
        { key: 'cap', label: 'Capacity', type: 'number', value: s.capacityMah, unit: 'mAh', min: 100, max: 20000, step: 50 },
      ] });
      if (v) save({ cells: v.cells, capacityMah: v.cap });
    },
    async warnings() {
      const s = S();
      const v = await UI.prompt({ title: 'Battery warnings', message: 'The warning triggers on whichever comes first.', fields: [
        { key: 'pct', label: 'Below charge', type: 'number', value: s.lowBattery, unit: '%', min: 10, max: 60, step: 1 },
        { key: 'cell', label: 'Or below voltage', type: 'number', value: s.lowCellV, unit: 'V/cell', min: 3.0, max: 3.9, step: 0.05,
          hint: 'A LiPo is ~4.2 V/cell full; avoid going much below 3.5 V/cell under load.' },
      ] });
      if (v) save({ lowBattery: v.pct, lowCellV: v.cell });
    },
    async speeds() {
      const s = S(), u = U();
      const v = await UI.prompt({ title: 'V-speeds', message: `In ${u.speedShort}. Placeholders until you measure your own aircraft.`, fields: [
        { key: 'vs', label: 'Stall (Vs)', type: 'number', value: Math.round(u.speed(s.vs)), unit: u.speedShort, min: 1, max: 500, step: 1 },
        { key: 'vc', label: 'Cruise', type: 'number', value: Math.round(u.speed(s.vcruise)), unit: u.speedShort, min: 1, max: 500, step: 1 },
        { key: 'vne', label: 'Never exceed (Vne)', type: 'number', value: Math.round(u.speed(s.vne)), unit: u.speedShort, min: 1, max: 500, step: 1 },
      ], validate: v => !(v.vs < v.vc && v.vc < v.vne) && 'Speeds must go stall < cruise < never exceed' });
      if (v) save({ vs: u.speedIn(v.vs), vcruise: u.speedIn(v.vc), vne: u.speedIn(v.vne) });
    },
    async limits() {
      const s = S(), u = U();
      const v = await UI.prompt({ title: 'Limits', message: 'Your own limits, not legal ones. Check the rules for flying RC aircraft where you live.', fields: [
        { key: 'alt', label: 'Max altitude', type: 'number', value: Math.round(u.alt(s.maxAltFt)), unit: u.altShort, min: 10, max: 10000, step: 10 },
        { key: 'dist', label: 'Max distance from home', type: 'number', value: s.maxDistM, unit: 'm', min: 20, max: 20000, step: 10 },
      ] });
      if (v) save({ maxAltFt: u.altIn(v.alt), maxDistM: v.dist });
    },
    async field() {
      const s = S();
      const v = await UI.prompt({ title: 'Simulator field', message: 'Where the fake flight takes off. Set it to your runway so the map shows your real field.', fields: [
        { key: 'lat', label: 'Latitude', type: 'number', value: s.field.lat, min: -90, max: 90, step: 0.000001 },
        { key: 'lon', label: 'Longitude', type: 'number', value: s.field.lon, min: -180, max: 180, step: 0.000001 },
      ], actions: [{ label: 'Use my current location', onClick: ({ set, status }) => {
        if (!('geolocation' in navigator) || !window.isSecureContext) { status('Location needs a secure page: open the app over https (the published address)'); return; }
        status('Getting location…');
        navigator.geolocation.getCurrentPosition(p => {
          set('lat', p.coords.latitude.toFixed(6)); set('lon', p.coords.longitude.toFixed(6));
          status(`Got it (±${Math.round(p.coords.accuracy)} m)`);
        }, err => status(`Couldn't get location: ${err.message}`), { enableHighAccuracy: true, timeout: 15000 });
      } }] });
      if (v) save({ field: { lat: v.lat, lon: v.lon } });
    },
  };

  // ---------- Data actions ----------
  const validSession = s => s && typeof s === 'object'
    && (typeof s.id === 'number' || typeof s.id === 'string')
    && Number.isFinite(s.start) && Number.isFinite(s.end)
    && Array.isArray(s.fields) && s.fields.every(f => typeof f === 'string')
    && Array.isArray(s.frames) && s.frames.length >= 2   // a replay needs at least two moments
    && s.frames.every(r => Array.isArray(r) && r.every(v => v === null || typeof v === 'number'));
  // ---------- Full backup: everything Hangar-X keeps in this browser ----------
  // Flights (IndexedDB) + every store of ours: settings, 3D designs, schematics,
  // sketches, budgets, build ticks, Sim landings. One file, for a new phone or laptop.
  // Restore also reads the older flights-only .json exports.
  // Every store of ours by name, so a new one is never forgotten (hangarx.sessions = flights from before IndexedDB).
  const isStore = k => (/^hangarx\.[\w.]+$/.test(k) && k !== 'hangarx.sessions') || k === 'hx.landings' || k === 'hx.drills';
  const BACKUP_AT = 'hx.backupAt';
  async function backupAll() {
    const stores = {};
    for (const k of Object.keys(localStorage).filter(isStore)) stores[k] = localStorage.getItem(k);
    const sessions = await Sessions.all();
    const data = { app: 'hangar-x', kind: 'full-backup', version: 1, exported: new Date().toISOString(), stores, sessions };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    a.download = `hangarx-backup-${new Date().toISOString().slice(0, 10)}.hangarx`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    try { localStorage.setItem(BACKUP_AT, String(Date.now())); } catch { /* storage full: only the reminder is lost */ }
    render(); UI.toast(`Backup downloaded · ${sessions.length} flight(s) and everything you made`, 3500);
  }
  $('restoreFile').onchange = async e => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const full = !!data && data.app === 'hangar-x' && data.kind === 'full-backup' && !!data.stores && typeof data.stores === 'object';
      const incoming = Array.isArray(data) ? data : data && data.sessions;
      if (!full && !Array.isArray(incoming)) throw new Error('not a Hangar-X backup');
      let keys = full ? Object.keys(data.stores).filter(k => isStore(k) && typeof data.stores[k] === 'string') : [];
      for (const k of keys) if (!k.endsWith('.owned')) JSON.parse(data.stores[k]);            // each must be valid JSON before anything is replaced
      const have = new Set((await Sessions.all()).map(s => String(s.id)));
      const flights = (Array.isArray(incoming) ? incoming : []).filter(validSession).filter(s => !have.has(String(s.id)))
        .map(s => ({ id: s.id, start: s.start, end: s.end, fields: s.fields, frames: s.frames,
                     aircraft: String(s.aircraft || 'Aircraft').slice(0, 40), source: String(s.source || 'import').slice(0, 20), servos: s.servos === true,
                     // a Sim flight must stay one: it doesn't count as a real flight
                     ...(s.sim && typeof s.sim === 'object' ? { sim: { place: String(s.sim.place || '').slice(0, 20), x: +s.sim.x || 0, z: +s.sim.z || 0 } } : {}),
                     ...(typeof s.pack === 'string' && s.pack ? { pack: s.pack.slice(0, 20) } : {}), ...(s.cells >= 1 && s.cells <= 12 ? { cells: Math.round(s.cells) } : {}), ...(typeof s.bb === 'string' ? { bb: s.bb.slice(0, 20) } : {}) }));
      if (!keys.length && !flights.length) { UI.toast('Nothing new in this file (flights already here or invalid)', 4000); return; }
      if (keys.length) {
        const v = await UI.prompt({ title: 'Restore this backup', submitText: 'Restore',
          message: `Adds ${flights.length} flight(s). "Everything" also replaces the settings, designs, schematics, sketches, budgets and build ticks on this device.`,
          fields: [{ key: 'what', label: 'Bring in', type: 'segmented', value: 'all', options: [{ value: 'all', label: 'Everything' }, { value: 'flights', label: 'Flights only' }] }],
          validate: v => v.what === 'flights' && !flights.length && 'No new flights in this file' });
        if (!v) return;
        if (v.what === 'flights') keys = [];
      } else if (!(await UI.confirm({ title: `Add ${flights.length} flight(s)?`, message: 'They will be added to your log.', confirmText: 'Add' }))) return;
      await restore(keys, data.stores, flights);
      if (!keys.length) { render(); UI.toast(`${flights.length} flight(s) added`, 2500, { icon: 'check' }); return; }
      UI.toast('Restored. Reloading…', 2500, { icon: 'check' }); setTimeout(() => location.reload(), 900);
    } catch (err) { UI.toast(`Restore failed, nothing was changed: ${err.message}`, 5000); }
  };
  // All or nothing: if anything can't be written (storage full), everything goes back as it was.
  async function restore(keys, stores, flights) {
    const before = keys.map(k => [k, localStorage.getItem(k)]);
    try {
      for (const k of keys) localStorage.setItem(k, stores[k]);
      if (flights.length) await Sessions.addAll(flights);          // last, in one transaction
    } catch (err) {
      for (const k of keys) localStorage.removeItem(k);            // free the space first
      for (const [k, v] of before) if (v != null) localStorage.setItem(k, v);
      throw err;
    }
  }

  async function wipe() {
    const n = await Sessions.count();
    if (!n) { UI.toast('No flights to delete'); return; }
    const ok = await UI.confirm({ title: `Delete all ${n} flights?`, message: 'This cannot be undone. Back up first if you want to keep them.',
      confirmText: 'Delete all', danger: true });
    if (!ok) return;
    await Sessions.clear(); render(); UI.toast('All flights deleted');
  }
  async function reset() {
    const ok = await UI.confirm({ title: 'Reset settings to defaults?', message: 'Your flights are kept.', confirmText: 'Reset', danger: true });
    if (ok) save(Settings.DEFAULTS, 'Defaults restored');
  }

  function lastBackup() {
    const at = +localStorage.getItem(BACKUP_AT);
    if (!at) return 'No backup made on this device yet.';
    const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5);
    return `Last backup: ${d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`}.`;
  }

  // ---------- Building blocks ----------
  function card(title, hint) {
    const c = el('section', 'card set-card');
    c.appendChild(el('h3', null, title));
    if (hint) c._hint = hint;
    return c;
  }
  function row(c, label, value, onClick) {
    const b = el('button', 'set-row'); b.type = 'button';
    b.appendChild(el('span', 'set-label', label));
    b.appendChild(el('span', 'set-value', value));
    b.appendChild(el('span', 'set-chev', '›'));
    b.onclick = onClick;
    c.appendChild(b);
  }
  function segmented(c, label, current, options, onPick) {
    const wrap = el('div', 'set-seg');
    if (label) wrap.appendChild(el('span', 'set-label', label));
    const seg = el('div', 'seg');
    for (const o of options) {
      const b = el('button', 'seg-btn', o.label); b.type = 'button';
      b.setAttribute('aria-pressed', String(o.value === current));
      b.onclick = () => { if (o.value !== current) onPick(o.value); };
      seg.appendChild(b);
    }
    wrap.appendChild(seg);
    c.appendChild(wrap);
  }
  const hint = (c, text) => c.appendChild(el('p', 'hint', text));

  let unsubPwa = null;
  // ---------- Render ----------
  async function render() {
    if (unsubPwa) { unsubPwa(); unsubPwa = null; }
    const s = S(), u = U();
    const root = $('sections'); root.textContent = '';

    let c = card('Aircraft');
    const pr = Settings.profiles();
    segmented(c, 'Profile', pr.current, pr.list.map(x => ({ value: x.id, label: x.name })), id => { Settings.switchProfile(id); render(); UI.toast('Aircraft switched'); });
    const pb = el('div', 'btn-row set-list-gap');
    const nb = el('button', 'btn', '+ New aircraft'); nb.type = 'button';
    nb.onclick = async () => {
      const v = await UI.prompt({ title: 'New aircraft', message: 'Then change what differs.', fields: [{ key: 'name', label: 'Name', type: 'text', value: '', maxlength: 40 },
        { key: 'from', label: 'Start with', type: 'segmented', value: 'copy', options: [{ value: 'copy', label: 'A copy of this one' }, { value: 'quad', label: 'F450 quad' }, { value: 'q400', label: 'Q400 twin' }] }], validate: v => !v.name && 'Enter a name' });
      if (v) { Settings.newProfile(v.name, v.from); render(); UI.toast(`${v.name} added`); }
    };
    const db = el('button', 'btn danger', 'Delete this one'); db.type = 'button'; db.hidden = pr.list.length < 2;
    db.onclick = async () => {
      if (await UI.confirm({ title: `Delete “${s.aircraftName}”?`, message: 'Only this aircraft profile; flights stay.', confirmText: 'Delete', danger: true })) { Settings.deleteProfile(pr.current); render(); }
    };
    pb.append(nb, db); c.appendChild(pb);
    row(c, 'Name', s.aircraftName, edit.name);
    row(c, 'Type', Settings.typeLabel(s), edit.type);
    row(c, 'Airframe', `${s.wingspanCm} cm span · ${s.weightG} g`, edit.airframe);
    row(c, 'Motor & prop', [s.motor, s.prop].filter(Boolean).join(' · ') || 'Not set', edit.power);
    row(c, 'Notes', s.notes ? (s.notes.length > 28 ? s.notes.slice(0, 28) + '…' : s.notes) : 'None', edit.notes);
    root.appendChild(c);

    c = card('Transmitter');
    row(c, 'Model, stick feel, tags, lock', 'Connect', () => TxSettings.open(TxSettings.bluetooth()));
    root.appendChild(c);

    c = card('Battery');
    row(c, 'Pack', `${s.cells}S · ${s.capacityMah} mAh`, edit.pack);
    row(c, 'Warn at', `${s.lowBattery}% or ${s.lowCellV.toFixed(2)} V/cell`, edit.warnings);
    root.appendChild(c);

    c = card('Speeds');
    row(c, 'V-speeds', `${Math.round(u.speed(s.vs))} / ${Math.round(u.speed(s.vcruise))} / ${Math.round(u.speed(s.vne))} ${u.speedShort}`, edit.speeds);
    const top = (s.vne * 1.2) || 1, pct = v => `${Math.max(0, Math.min(100, v / top * 100))}%`;
    const bar = el('div', 'bandpreview');
    const add = (cls, style) => { const i = el('i', cls); Object.assign(i.style, style); bar.appendChild(i); };
    add('c', { width: pct(s.vs) });
    add('n', { left: pct(s.vs), width: `calc(${pct(s.vne)} - ${pct(s.vs)})` });
    add('b', { left: pct(s.vne), right: '0' });
    const cr = el('b', null, 'cruise'); cr.style.left = pct(s.vcruise); bar.appendChild(cr);
    c.appendChild(bar);
    hint(c, 'Stall · cruise · never exceed. Drives the speed-tape bands and the stall and overspeed warnings.');
    root.appendChild(c);

    c = card('Limits');
    row(c, 'Max altitude', `${Math.round(u.alt(s.maxAltFt))} ${u.altShort}`, edit.limits);
    row(c, 'Max distance', `${s.maxDistM} m from home`, edit.limits);
    root.appendChild(c);

    c = card('Display');
    segmented(c, 'Units', s.units, [{ value: 'aviation', label: 'Aviation · kt, ft' }, { value: 'metric', label: 'Metric · km/h, m' }],
      v => save({ units: v }, 'Units changed'));
    segmented(c, 'Screen', !!s.daylight, [{ value: false, label: 'Dark' }, { value: true, label: 'Daylight (sun)' }],
      v => save({ daylight: v }));
    segmented(c, 'Effects', localStorage.getItem('hx.fx') || 'auto',
      [{ value: 'auto', label: 'Auto' }, { value: 'full', label: 'Full' }, { value: 'lite', label: 'Light' }, { value: 'off', label: 'Off' }],
      v => { v === 'auto' ? localStorage.removeItem('hx.fx') : localStorage.setItem('hx.fx', v); location.reload(); });
    segmented(c, 'Start page', localStorage.getItem('hx.start') || 'home', [{ value: 'home', label: 'Home' }, { value: 'live', label: 'Live' }],
      v => { v === 'home' ? localStorage.removeItem('hx.start') : localStorage.setItem('hx.start', v); render(); UI.toast(`The app opens on ${v === 'home' ? 'Home' : 'Live'}`); });
    segmented(c, 'Map view', s.mapLayer, [{ value: 'Satellite', label: 'Satellite' }, { value: 'Street', label: 'Street' }],
      v => save({ mapLayer: v }));
    segmented(c, 'Follow aircraft', s.mapFollow, [{ value: true, label: 'On' }, { value: false, label: 'Off' }],
      v => save({ mapFollow: v }));
    hint(c, 'Effects: the moving aviation backdrop. Auto keeps it full on a computer and light on a phone (for speed). Light is calmer and much faster; Off removes it. The simulator has its own Graphics setting.');
    root.appendChild(c);

    c = card('Automatic recording');
    segmented(c, null, s.autoRec, [{ value: true, label: 'On' }, { value: false, label: 'Off' }], v => save({ autoRec: v }));
    hint(c, 'The Live screen records every flight of the real aircraft by itself: from arming until 5 seconds after disarming. Armed for less than 10 seconds is not kept. REC still works by hand.');
    root.appendChild(c);

    c = card('Spoken alerts');
    segmented(c, null, s.voice, [{ value: true, label: 'On' }, { value: false, label: 'Off' }], v => save({ voice: v }));
    hint(c, 'The Live screen says warnings out loud (low battery, link lost, returning home, landing, won\'t arm...), so you can keep your eyes on the aircraft. Uses the phone\'s own voice.');
    root.appendChild(c);

    c = card('Stability scoring');
    segmented(c, null, s.strictness, [{ value: 'lenient', label: 'Lenient' }, { value: 'normal', label: 'Normal' }, { value: 'strict', label: 'Strict' }],
      v => save({ strictness: v }));
    hint(c, 'Lenient for learning or gusty days; strict for a check-ride mindset. Applies to playback of all flights.');
    root.appendChild(c);

    c = card('Simulator field');
    row(c, 'Location', `${s.field.lat.toFixed(5)}, ${s.field.lon.toFixed(5)}`, edit.field);
    root.appendChild(c);

    c = card('Backup and storage');
    const bi = el('button', 'info-btn', 'i'); bi.type = 'button';
    bi.dataset.infoTitle = 'Backup';
    bi.dataset.infoBody = 'Everything Hangar-X keeps is only on this device. A backup puts it all in one file: flights, settings, 3D designs, schematics, sketches, budgets, build ticks and Sim landings. Restore reads that file (or an older flight export) here or on another device. It holds your real GPS positions: keep it private.';
    bi.setAttribute('aria-label', 'Backup info');
    c.querySelector('h3')?.append(bi);
    const info = el('p', 'hint', 'Checking storage…'); c.appendChild(info);
    const meter = el('div', 'meter'); const fill = el('i'); meter.appendChild(fill); c.appendChild(meter);
    const bb = el('div', 'btn-row');
    const mk = (label, fn, cls = '') => { const b = el('button', 'btn ' + cls, label); b.type = 'button'; b.onclick = fn; bb.appendChild(b); };
    mk('Back up everything', () => backupAll().catch(e => UI.toast(`Backup failed: ${e.message}`, 4000)), 'primary');
    mk('Restore…', () => $('restoreFile').click());
    mk('Delete all flights', wipe, 'danger');
    c.appendChild(bb);
    root.appendChild(c);

    c = card('App');
    const appInfo = el('p', 'hint'); c.appendChild(appInfo);
    const ab = el('div', 'btn-row'); const ib = el('button', 'btn primary', 'Install on this device'); ib.type = 'button';
    ib.onclick = async () => { if (await PWA.install()) UI.toast('Installing…'); };
    ab.appendChild(ib); c.appendChild(ab);
    unsubPwa = PWA.onChange(st => {
      appInfo.textContent = !st.supported ? 'Offline mode and installing need a secure page (open it through the server with the Chrome flag, or HTTPS).'
        : st.installed ? 'Installed. Opens full screen from your home screen.'
        : st.canInstall ? 'Add Hangar-X to your home screen so it opens full screen, like an app.'
        : 'Not installable right now. In Chrome, try the ⋮ menu → "Add to Home screen".';
      if (st.supported) appInfo.textContent += st.offlineReady ? ' Offline copy ready: the app opens without a network.' : ' Preparing offline copy…';
      ib.hidden = !st.canInstall || st.installed;
    });
    root.appendChild(c);

    c = card('Reset');
    hint(c, 'Put every setting back to its default. Flights are kept.');
    const rb = el('div', 'btn-row'); const b = el('button', 'btn danger', 'Reset to defaults'); b.type = 'button'; b.onclick = reset; rb.appendChild(b); c.appendChild(rb);
    root.appendChild(c);

    // Storage numbers (async)
    try {
      const [n, use] = await Promise.all([Sessions.count(), Sessions.usage()]);
      info.textContent = `${n} flight${n === 1 ? '' : 's'} saved on this device` +
        (use ? ` · ${kb(use.used)} used of ${kb(use.quota)} available` + (use.persisted ? ' · protected from automatic clearing' : '') : '') +
        `. ${lastBackup()}`;
      if (use && use.quota) fill.style.width = `${Math.max(1, Math.min(100, use.used / use.quota * 100))}%`;
    } catch (e) { info.textContent = `Can't open flight storage: ${e.message}`; }
  }

  // ---------- Setup | Flight log switcher (#log in the address opens the log) ----------
  const views = { setup: $('view-setup'), log: $('view-log'), bench: $('view-bench') };
  function show(name) {
    const parts = ['parts', 'upload', 'first'].includes(name) ? name : ''; if (parts) name = 'bench';   // #parts, #upload, #first = the bench with that window open
    if (!views[name]) name = 'setup';
    for (const [k, v] of Object.entries(views)) v.hidden = k !== name;
    document.querySelectorAll('.subnav [data-view]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.view === name)));
    if (name === 'log') FlightLog.render(); else if (name === 'setup') render();
    if (parts) { const go = () => ({ parts: PartsTester, upload: Uploader, first: FirstPower })[parts].open(); if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true }); }
  }
  document.querySelectorAll('.subnav [data-view]').forEach(b => b.onclick = () => {
    history.replaceState(null, '', b.dataset.view === 'setup' ? location.pathname : '#' + b.dataset.view);
    show(b.dataset.view);
  });
  addEventListener('hashchange', () => show(location.hash.slice(1) || 'setup'));
  FlightLog.mount({ list: $('list'), empty: $('empty'), count: $('count'), sample: $('sample'), progress: $('progress'),
    changed: n => { $('logCount').textContent = n || ''; } });
  show(location.hash.slice(1) || 'setup');
})();

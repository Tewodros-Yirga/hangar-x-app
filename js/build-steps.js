// "Build it step by step": walks one schematic sheet from the main board outwards,
// one part or one wire per step, showing it on the real sheet (done = normal,
// this step = yellow glow with its pins named, still to do = faded).
// Steps come from the sheet's template in schematic-parts.js; the drawing is the
// exported SVG (the same file the viewer shows), matched by pin positions.
// Order: main board, then parts by how close they are to it (each part followed by
// its signal wires), then every ground, then every supply wire, and the battery /
// power source LAST, so everything is wired with the power off.
(() => {
  'use strict';
  const G = 10;                                             // px per grid unit (schematic.js)
  // sheet file -> template key (same list as tools/export-project-schematics.mjs)
  const SHEETS = {
    'project-q/schematic-flight-controller.svg': 'hxfc',
    'project-q/schematic-transmitter.svg': 'hxtx',
    'project-q/schematic-receiver.svg': 'hxrx',
    'project-c/schematic-flight-controller.svg': 'hxplanefc',
    'project-c/schematic-transmitter.svg': 'hxtx',
    'project-c/schematic-receiver.svg': 'hxrx',
    'project-c/schematic-no-fc-servos.svg': 'hxplane',
    'project-c/schematic-receiver-pwm.svg': 'hxrxplane',
    'project-lora/schematic-transmitter.svg': 'hxlorasend',
    'project-lora/schematic-receiver.svg': 'hxloralisten',
    'project-q400/schematic-flight-controller.svg': 'hxq400fc',
    'project-q400/schematic-transmitter.svg': 'hxtx',
    'project-q400/schematic-receiver.svg': 'hxrx',
  };
  const keyFor = url => SHEETS[String(url).replace(/^.*?(project-[a-z0-9]+\/[^?#]+).*$/, '$1')];
  let lib = null;
  const loadLib = () => lib || (lib = import('./schematic-parts.js'));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- the step list ----------
  const isSource = (p, L) => {
    const cat = String(L.LIBRARY[p.kind]?.cat || ''), s = `${p.kind} ${p.props?.label || ''}`;
    return /power/i.test(cat) && /lipo|battery|aapack|pack|powermod|power module|cell/i.test(s);
  };
  const isBoard = (p, L) => /board/i.test(String(L.LIBRARY[p.kind]?.cat || ''));
  function buildSteps(sch, L) {
    const byId = new Map(sch.parts.map(p => [p.id, p]));
    const name = p => p.props?.label || L.LIBRARY[p.kind]?.label || p.kind;
    const pinName = (p, pinId) => {
      const n = L.pinWorld(p, pinId)?.name ?? pinId;
      if (p.kind === 'esp32') {
        if (/^\d+$/.test(n)) return `GPIO ${n}`;
        const m = /^([A-Z]+)\/(\d+)$/.exec(n); if (m) return `GPIO ${m[2]} (${m[1]})`;
      }
      if (/^\d$/.test(n) && p.kind !== 'esp32') return `pin ${n}`;
      return n;
    };
    const deg = new Map(sch.parts.map(p => [p.id, 0]));
    const adj = new Map(sch.parts.map(p => [p.id, new Set()]));
    for (const w of sch.wires) {
      deg.set(w.a.part, deg.get(w.a.part) + 1); deg.set(w.b.part, deg.get(w.b.part) + 1);
      adj.get(w.a.part).add(w.b.part); adj.get(w.b.part).add(w.a.part);
    }
    const boards = sch.parts.filter(p => isBoard(p, L));
    const centre = (boards.length ? boards : sch.parts).reduce((a, b) => (deg.get(b.id) > deg.get(a.id) ? b : a));
    // breadth-first from the board; ties keep the template's order
    const dist = new Map([[centre.id, 0]]), q = [centre.id];
    while (q.length) { const id = q.shift(); for (const n of adj.get(id)) if (!dist.has(n)) { dist.set(n, dist.get(id) + 1); q.push(n); } }
    const idx = new Map(sch.parts.map((p, i) => [p.id, i]));
    const src = new Set(sch.parts.filter(p => isSource(p, L)).map(p => p.id));
    const order = sch.parts.filter(p => p.id !== centre.id && !src.has(p.id))
      .sort((a, b) => (dist.get(a.id) ?? 99) - (dist.get(b.id) ?? 99) || idx.get(a.id) - idx.get(b.id));
    const sources = sch.parts.filter(p => src.has(p.id));
    const seenNet = new Set();
    const kindOf = w => w.net === 'GND' || w.type === 'ground' ? 'ground' : (w.net || w.type === 'power') ? 'power' : 'signal';
    const end = (e) => { const p = byId.get(e.part); return { part: p, pin: e.pin, name: name(p), pinName: pinName(p, e.pin) }; };
    const wireStep = (w, phase) => {
      let a = end(w.a), b = end(w.b);
      // read it from the part you are working on towards the board
      if (b.part.id !== centre.id && (a.part.id === centre.id || (dist.get(a.part.id) ?? 99) < (dist.get(b.part.id) ?? 99))) [a, b] = [b, a];
      const t = L.WIRE_TYPES[w.type]?.label || 'Wire', k = kindOf(w);
      let text = `Connect <b>${esc(a.name)}</b> ${esc(a.pinName)} to <b>${esc(b.name)}</b> ${esc(b.pinName)}.`;
      if (w.net && !seenNet.has(w.net)) { seenNet.add(w.net); text += ` On the sheet this is the <b>${esc(w.net)}</b> symbol: every ${w.net === 'GND' ? '⏚' : w.net} point is one connection, so wire them all together.`; }
      if (w.current === 'high') text += ' Thick wire: this one carries the motor / battery current.';
      return { kind: 'wire', phase, wire: w, a, b, tag: w.net ? `${w.net} rail` : t, tone: k, text };
    };
    const placeStep = (p, phase, extra = '') => {
      const v = p.props?.value ? ` (${p.props.value})` : '';
      const type = L.LIBRARY[p.kind]?.label;
      let tip = '';
      if (p.kind === 'resistor') tip = ' Resistors have no direction.';
      else if (p.kind === 'capacitor' && /u\s*f|µf/i.test(p.props?.value || '')) tip = ' Electrolytic: the stripe side is −, the longer leg +.';
      else if (p.kind === 'npn') tip = ' Check the E / B / C order on your exact transistor before soldering.';
      return { kind: 'part', phase, part: p, tag: type && type !== name(p) ? type : 'Part', tone: 'part',
        text: `${extra}Place the <b>${esc(name(p))}</b>${esc(v)}.${tip}` };
    };
    const steps = [];
    const placed = new Set([centre.id]);
    const used = new Set();
    steps.push({ ...placeStep(centre, 'Start', 'Start with the main board. Keep everything unplugged (no battery, no USB) until the last steps. '), tag: 'Main board' });
    const P1 = 'Parts and signal wires';
    for (const p of order) {
      steps.push(placeStep(p, P1));
      placed.add(p.id);
      for (const w of sch.wires) {
        if (used.has(w.id) || kindOf(w) !== 'signal') continue;
        if ((w.a.part === p.id || w.b.part === p.id) && placed.has(w.a.part) && placed.has(w.b.part)) { used.add(w.id); steps.push(wireStep(w, P1)); }
      }
    }
    const later = w => !used.has(w.id) && !src.has(w.a.part) && !src.has(w.b.part);
    const byOrder = (x, y) => Math.max(idx.get(x.a.part), idx.get(x.b.part)) - Math.max(idx.get(y.a.part), idx.get(y.b.part));
    for (const w of sch.wires.filter(w => later(w) && kindOf(w) === 'signal').sort(byOrder)) { used.add(w.id); steps.push(wireStep(w, P1)); }
    for (const w of sch.wires.filter(w => later(w) && kindOf(w) === 'ground').sort(byOrder)) { used.add(w.id); steps.push(wireStep(w, 'Ground')); }
    for (const w of sch.wires.filter(w => later(w) && kindOf(w) === 'power').sort(byOrder)) { used.add(w.id); steps.push(wireStep(w, 'Supply')); }
    for (const p of sources) {
      steps.push(placeStep(p, 'Power source (last)', 'Last: the power source. Leave it unplugged / switched off for now. '));
      placed.add(p.id);
      const ws = sch.wires.filter(w => !used.has(w.id) && (w.a.part === p.id || w.b.part === p.id));
      ws.sort((x, y) => (kindOf(x) === 'ground' ? 0 : 1) - (kindOf(y) === 'ground' ? 0 : 1));
      for (const w of ws) { used.add(w.id); steps.push(wireStep(w, 'Power source (last)')); }
    }
    for (const w of sch.wires) if (!used.has(w.id)) { used.add(w.id); steps.push(wireStep(w, 'Power source (last)')); }
    steps.push({ kind: 'done', phase: 'Check', tag: 'Done', tone: 'part',
      text: `All ${sch.parts.length} parts placed and ${sch.wires.length} wires connected. Before you plug in the power: check every joint against this sheet, look for shorts between neighbouring pins, and follow the power-up checks in Build steps.` });
    return { steps, centre };
  }

  // ---------- match template items to the exported drawing ----------
  function mapSvg(svg, sch, L) {
    const parts = new Map(), wires = new Map(), boxes = new Map();
    const pos = new Map();
    svg.querySelectorAll('g[data-part]').forEach(g => {
      const m = /translate\(\s*([-\d.]+)[ ,]+([-\d.]+)\s*\)/.exec(g.getAttribute('transform') || '');
      if (m) pos.set(`${Math.round(+m[1])},${Math.round(+m[2])}`, g);
    });
    for (const p of sch.parts) {
      const g = pos.get(`${p.x * G},${p.y * G}`);
      if (g) parts.set(p.id, g);
      const sh = L.shapeOf(p), swap = (p.rot || 0) % 180 !== 0, w = swap ? sh.h : sh.w, h = swap ? sh.w : sh.h;
      const cx = (p.x + sh.w / 2) * G, cy = (p.y + sh.h / 2) * G;
      boxes.set(p.id, [cx - w * G / 2, cy - h * G / 2, cx + w * G / 2, cy + h * G / 2]);
    }
    const ends = new Map();
    svg.querySelectorAll('path.wire').forEach(path => {
      const pts = (path.getAttribute('d') || '').match(/-?\d+(\.\d+)?/g)?.map(Number) || [];
      if (pts.length < 4) return;
      const a = `${pts[0]},${pts[1]}`, b = `${pts[pts.length - 2]},${pts[pts.length - 1]}`;
      const k = [a, b].sort().join('|');
      if (!ends.has(k)) ends.set(k, []);
      ends.get(k).push({ path, pts });
    });
    const rails = new Map();
    svg.querySelectorAll('g.rail').forEach(g => {
      const lead = g.querySelector('.rail-lead');
      if (lead) rails.set(`${lead.getAttribute('x1')},${lead.getAttribute('y1')}`, g);
    });
    const pinPt = e => { const p = sch.parts.find(q => q.id === e.part); const w = p && L.pinWorld(p, e.pin); return w ? [w.x * G, w.y * G] : null; };
    for (const w of sch.wires) {
      const a = pinPt(w.a), b = pinPt(w.b);
      if (!a || !b) continue;
      if (w.net) {
        const els = [rails.get(`${a[0]},${a[1]}`), rails.get(`${b[0]},${b[1]}`)].filter(Boolean);
        wires.set(w.id, { els, pts: [a, b], rail: true });
      } else {
        const list = ends.get([`${a[0]},${a[1]}`, `${b[0]},${b[1]}`].sort().join('|')) || [];
        const hit = list.shift();
        wires.set(w.id, { els: hit ? [hit.path] : [], pts: hit ? pairs(hit.pts) : [a, b], ends: [a, b] });
      }
    }
    return { parts, wires, boxes };
  }
  const pairs = a => { const o = []; for (let i = 0; i + 1 < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; };

  // ---------- the popup ----------
  let ui = null, openGen = 0;
  function close() {
    openGen++;
    if (!ui) return;
    cancelAnimationFrame(ui.raf);
    const { root, back } = ui; ui = null;
    root.classList.remove('open');
    setTimeout(() => root.remove(), 220);
    window.removeEventListener('keydown', onKey, true);
    if (back?.focus) back.focus();
  }
  function onKey(e) {
    if (!ui) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); }
    else if (e.key === 'ArrowRight' || (e.key === 'Enter' && e.target?.tagName !== 'BUTTON')) { e.preventDefault(); go(ui.i + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(ui.i - 1); }
  }

  function setView(box, instant) {
    const { svg, full } = ui;
    const asp = Math.max(1, ui.stage.clientWidth) / Math.max(1, ui.stage.clientHeight);   // layout size: the box may still be scaling in
    let [x0, y0, x1, y1] = box || [full.x, full.y, full.x + full.width, full.y + full.height];
    if (box) {                                    // padding, a sensible minimum size, the stage's shape
      const pad = 70; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
      let w = Math.max(x1 - x0, 380), h = Math.max(y1 - y0, 260);
      if (w / h < asp) w = h * asp; else h = w / asp;
      w = Math.min(w, full.width); h = Math.min(h, full.height);
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      x0 = Math.max(full.x, Math.min(full.x + full.width - w, cx - w / 2));
      y0 = Math.max(full.y, Math.min(full.y + full.height - h, cy - h / 2));
      x1 = x0 + w; y1 = y0 + h;
    }
    const to = [x0, y0, x1 - x0, y1 - y0], from = ui.vb || to;
    cancelAnimationFrame(ui.raf);
    if (instant || matchMedia('(prefers-reduced-motion: reduce)').matches) { ui.vb = to; svg.setAttribute('viewBox', to.join(' ')); return; }
    const t0 = performance.now(), dur = 420;
    const step = now => {
      if (!ui) return;
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      ui.vb = from.map((v, i) => v + (to[i] - v) * e);
      svg.setAttribute('viewBox', ui.vb.join(' '));
      if (k < 1) ui.raf = requestAnimationFrame(step);
    };
    ui.raf = requestAnimationFrame(step);
  }

  const elsOf = s => !s ? [] : s.kind === 'part' ? [ui.map.parts.get(s.part.id)].filter(Boolean) : s.kind === 'wire' ? (ui.map.wires.get(s.wire.id)?.els || []) : [];
  function boxOf(s) {
    if (s.kind === 'part') return ui.map.boxes.get(s.part.id);
    if (s.kind === 'wire') {
      const m = ui.map.wires.get(s.wire.id), pts = [...(m?.pts || [])];
      for (const e of [s.a, s.b]) { const b = ui.map.boxes.get(e.part.id); if (b && m?.rail) pts.push([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]); }
      if (!pts.length) return null;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [px, py] of pts) {
        if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
        if (px < x0) x0 = px; if (px > x1) x1 = px;
        if (py < y0) y0 = py; if (py > y1) y1 = py;
      }
      return x0 <= x1 && y0 <= y1 ? [x0, y0, x1, y1] : null;
    }
    return null;
  }
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent && parent.appendChild(e); return e; };

  function go(i) {
    if (!ui) return;
    const { steps } = ui;
    i = Math.max(0, Math.min(steps.length - 1, i));
    ui.i = i;
    const s = steps[i];
    // classes on the drawing
    ui.svg.querySelectorAll('.bs-done, .bs-now').forEach(e => e.classList.remove('bs-done', 'bs-now'));
    for (let k = 0; k < i; k++) elsOf(steps[k]).forEach(e => e.classList.add('bs-done'));
    const now = elsOf(s);
    now.forEach(e => e.classList.add('bs-now'));
    ui.svg.classList.toggle('bs-all', s.kind === 'done');
    // markers: a ring + name on each pin of this wire, brackets round a new part
    ui.marks.textContent = '';
    if (s.kind === 'wire') {
      const m = ui.map.wires.get(s.wire.id);
      const pinsXY = m?.rail ? m.pts : (m?.ends || [m?.pts?.[0], m?.pts?.[m.pts.length - 1]]);
      [s.a, s.b].forEach((e, n) => {
        const L = ui.L, p = L.pinWorld(e.part, e.pin);
        const xy = p ? [p.x * G, p.y * G] : pinsXY?.[n];
        if (!xy) return;
        el('circle', { cx: xy[0], cy: xy[1], r: 9, class: 'bs-ring' }, ui.marks);
        const label = `${e.pinName}`;
        const w = 12 + label.length * 7.2, up = n === 0 ? -1 : 1;
        const g = el('g', { class: 'bs-tagbox', transform: `translate(${xy[0]} ${xy[1] + up * 24})` }, ui.marks);
        el('rect', { x: -w / 2, y: -11, width: w, height: 22, rx: 5 }, g);
        el('text', { x: 0, y: 5, 'text-anchor': 'middle' }, g).textContent = label;
      });
      if (!m?.rail && m?.els?.[0]) {                // draw the wire in
        const flow = m.els[0].cloneNode(); flow.removeAttribute('data-wire'); flow.setAttribute('class', 'bs-flow');
        ui.marks.insertBefore(flow, ui.marks.firstChild);
        try { const len = Math.ceil(flow.getTotalLength()); flow.style.setProperty('--len', len); } catch {}
      }
    } else if (s.kind === 'part') {
      const b = ui.map.boxes.get(s.part.id);
      if (b) el('rect', { x: b[0] - 8, y: b[1] - 8, width: b[2] - b[0] + 16, height: b[3] - b[1] + 16, rx: 8, class: 'bs-bracket' }, ui.marks);
    }
    setView(s.kind === 'done' ? null : boxOf(s));
    // the card
    const r = ui.root;
    r.querySelector('.bs-phase').textContent = s.phase;
    r.querySelector('.bs-count').textContent = `Step ${i + 1} of ${steps.length}`;
    r.querySelector('.bs-bar i').style.width = `${((i + 1) / steps.length) * 100}%`;
    const tag = r.querySelector('.bs-tag'); tag.textContent = s.tag; tag.className = `bs-tag t-${s.tone}`;
    r.querySelector('.bs-text').innerHTML = s.text;
    r.querySelector('.bs-chips').innerHTML = s.kind === 'wire'
      ? `<span class="bs-chip"><small>${esc(s.a.name)}</small>${esc(s.a.pinName)}</span><span class="bs-arrow">→</span><span class="bs-chip"><small>${esc(s.b.name)}</small>${esc(s.b.pinName)}</span>`
      : '';
    r.querySelector('.bs-back').disabled = i === 0;
    const next = r.querySelector('.bs-next');
    next.textContent = i === steps.length - 1 ? 'Finish' : 'Next';
    const card = r.querySelector('.bs-card');
    card.classList.remove('bs-swap'); void card.offsetWidth; card.classList.add('bs-swap');
  }

  async function open(url, title, back) {
    const key = keyFor(url);
    if (!key) { if (window.UI) UI.toast('No step-by-step guide for this sheet yet.'); return; }
    const myGen = ++openGen;
    let L, sch, steps, raw;
    try {
      L = await loadLib();
      if (myGen !== openGen) return;
      sch = L.SCHEMATIC_TEMPLATES[key].build();
      ({ steps } = buildSteps(sch, L));
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      raw = await res.text();
      if (myGen !== openGen) return;
    } catch (e) {
      if (myGen === openGen && window.UI) window.UI.toast(`Could not open guide: ${e.message || e}`, 3500);
      return;
    }
    if (ui) {
      const prevGen = openGen;
      close();
      openGen = prevGen;
    }
    const root = document.createElement('div');
    root.className = 'bs-overlay';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', `Build it step by step: ${title}`);
    root.innerHTML = `
      <div class="bs-box">
        <div class="bs-head"><span class="bs-kicker">Build it step by step</span><b>${esc(title)}</b><span class="spacer"></span>
          <button type="button" class="btn bs-overview" aria-pressed="false">Whole sheet</button>
          <button type="button" class="btn bs-x" aria-label="Close">×</button></div>
        <div class="bs-stage"></div>
        <div class="bs-card">
          <div class="bs-meta"><span class="bs-phase"></span><span class="bs-count"></span></div>
          <div class="bs-bar"><i></i></div>
          <span class="bs-tag"></span>
          <p class="bs-text"></p>
          <div class="bs-chips"></div>
          <div class="bs-nav"><button type="button" class="btn bs-back">Back</button><button type="button" class="btn primary bs-next">Next</button></div>
        </div>
      </div>`;
    document.body.appendChild(root);
    const stage = root.querySelector('.bs-stage');
    stage.innerHTML = raw.replace(/^<\?xml[^>]*>\s*/, '');
    const svg = stage.querySelector('svg');
    if (!svg) { root.remove(); if (window.UI) window.UI.toast('Could not read schematic SVG.'); return; }
    svg.removeAttribute('width'); svg.removeAttribute('height');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.classList.add('bs-on');
    const vb = svg.viewBox.baseVal;
    const full = { x: vb.x, y: vb.y, width: vb.width || 1480, height: vb.height || 1050 };
    const marks = el('g', { class: 'bs-marks' }, svg);
    ui = { root, stage, svg, marks, full, steps, L, i: 0, back, map: mapSvg(svg, sch, L), vb: null, raf: 0, overview: false };
    root.querySelector('.bs-x').onclick = close;
    root.querySelector('.bs-back').onclick = () => { if (ui) go(ui.i - 1); };
    root.querySelector('.bs-next').onclick = () => { if (!ui) return; if (ui.i === steps.length - 1) close(); else go(ui.i + 1); };
    const ov = root.querySelector('.bs-overview');
    ov.onclick = () => {
      if (!ui) return;
      ui.overview = !ui.overview; ov.setAttribute('aria-pressed', String(ui.overview)); ov.classList.toggle('on', ui.overview);
      setView(ui.overview ? null : (ui.steps[ui.i].kind === 'done' ? null : boxOf(ui.steps[ui.i])));
    };
    root.addEventListener('click', e => { if (e.target === root) close(); });
    window.addEventListener('keydown', onKey, true);
    requestAnimationFrame(() => root.classList.add('open'));
    setView(null, true);
    go(0);
    root.querySelector('.bs-next').focus();
  }

  // Tap a wire on a sheet: everything it joins. -> (x, y) => { els, pins: [{x, y, text}], name } or null
  async function tracer(svg, url) {
    const key = keyFor(url); if (!key) return null;
    const L = await loadLib(), sch = L.SCHEMATIC_TEMPLATES[key].build(), m = mapSvg(svg, sch, L), by = new Map(sch.parts.map(p => [p.id, p]));
    const nets = L.wiringNets(sch), netOf = new Map(); nets.forEach((n, i) => n.forEach(e => netOf.set(`${e.part}|${e.pin}`, i)));
    const spot = e => { const w = L.pinWorld(by.get(e.part), e.pin); return w && { x: w.x * G, y: w.y * G }; };
    const say = e => { const p = by.get(e.part); let n = L.pinWorld(p, e.pin)?.name ?? e.pin; if (p.kind === 'esp32') n = /^\d+$/.test(n) ? `GPIO ${n}` : n.replace(/^([A-Z]+)\/(\d+)$/, 'GPIO $2 ($1)'); else if (/^\d$/.test(n)) n = `pin ${n}`; return [p.props?.label || L.LIBRARY[p.kind]?.label || p.kind, n]; };
    const far = (x, y, [ax, ay], [bx, by2]) => { const dx = bx - ax, dy = by2 - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - ax - t * dx, y - ay - t * dy); };
    return (x, y, reach = 9) => {
      let best = reach, net = -1;
      for (const w of sch.wires) {
        const q = m.wires.get(w.id); if (!q) continue; const i = netOf.get(`${w.a.part}|${w.a.pin}`);
        if (q.rail) { for (const p of q.pts) { const d = Math.hypot(x - p[0], y - p[1]); if (d < Math.min(best, reach) || (d < 26 && net < 0)) { best = Math.min(best, d); net = i; } } }
        else for (let k = 0; k + 1 < q.pts.length; k++) { const d = far(x, y, q.pts[k], q.pts[k + 1]); if (d < best) { best = d; net = i; } }
      }
      if (net < 0) return null;
      const mine = sch.wires.filter(w => netOf.get(`${w.a.part}|${w.a.pin}`) === net);
      return { name: mine.find(w => w.net)?.net || L.WIRE_TYPES[mine[0]?.type]?.label || 'Wire', els: mine.flatMap(w => m.wires.get(w.id)?.els || []), pins: nets[net].map(e => ({ ...spot(e), text: say(e) })) };
    };
  }

  window.BuildSteps = {
    open, tracer, has: url => !!keyFor(url),
    // for tests: the step list of a template key
    async plan(key) { const L = await loadLib(); return buildSteps(L.SCHEMATIC_TEMPLATES[key].build(), L).steps; },
    async coverage(url) {
      const key = keyFor(url);
      if (!key) throw new Error(`No template for ${url}`);
      const L = await loadLib(), sch = L.SCHEMATIC_TEMPLATES[key].build(), { steps } = buildSteps(sch, L);
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const raw = await res.text(), div = document.createElement('div');
      div.innerHTML = raw.replace(/^<\?xml[^>]*>\s*/, ''); document.body.appendChild(div);
      const svg = div.querySelector('svg');
      const m = svg ? mapSvg(svg, sch, L) : { parts: new Map(), wires: new Map() };
      div.remove();
      const wireIds = steps.filter(s => s.kind === 'wire').map(s => s.wire.id), partIds = steps.filter(s => s.kind === 'part').map(s => s.part.id);
      return {
        steps: steps.length, parts: sch.parts.length, wires: sch.wires.length,
        partSteps: partIds.length, uniqueParts: new Set(partIds).size, wireSteps: wireIds.length, uniqueWires: new Set(wireIds).size,
        unmappedParts: sch.parts.filter(p => !m.parts.has(p.id)).map(p => p.props?.label || p.kind),
        unmappedWires: sch.wires.filter(w => !(m.wires.get(w.id)?.els.length)).length,
      };
    },
  };
})();

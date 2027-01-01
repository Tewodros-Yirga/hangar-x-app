// Sketch: a precise drawing board in millimetres. Pages print at true size, so
// plans and templates (wing ribs, fuselage sides…) can be printed and cut out.
(() => {
  const $ = id => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const svg = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v); if (parent) parent.appendChild(e); return e; };
  const uid = p => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const r1 = v => Math.round(v * 10) / 10;

  const PAGES = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594], Letter: [279.4, 215.9] };
  const COLORS = [['ink', 'Ink (black on paper)'], ['#f1ab15', 'Yellow'], ['#e53935', 'Red'], ['#2f6fd0', 'Blue'], ['#2fa05a', 'Green'], ['#38b6d8', 'Cyan'], ['#8e6bd6', 'Purple'], ['#8d8f98', 'Gray']];
  const WIDTHS = [0.25, 0.5, 0.8, 1.2, 2];
  const DASHES = { solid: null, dashed: '4 2', dotted: '0.4 1.6', centre: '8 2 2 2' };
  const TOOLS = [
    ['select', 'Select', 'V'], ['pan', 'Pan', 'H'], ['pencil', 'Pencil', 'P'], ['line', 'Line', 'L'], ['arrow', 'Arrow', 'A'],
    ['rect', 'Rectangle', 'R'], ['ellipse', 'Ellipse', 'E'], ['poly', 'Polyline', 'O'], ['dim', 'Dimension', 'D'], ['text', 'Text', 'T'], ['eraser', 'Eraser', 'X'],
  ];

  // =====================================================================
  // Storage
  // =====================================================================
  const KEY = 'hangarx.sketches';
  let state;
  try { state = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { state = null; }
  const CUT_PLANS = {
    'c172-fuse': { label: 'Cessna 172 · Body (A1, version 2)', size: 'A1', orient: 'landscape', ver: 2, build: () => buildTrainerBody('c172') },
    'c172-wing': { label: 'Cessna 172 · 108 cm wing + ribs (A1, version 2)', size: 'A1', orient: 'landscape', ver: 2, build: () => buildTrainerWing('c172') },
    'c172-tail': { label: 'Cessna 172 · Tail + plywood (A2)', size: 'A2', orient: 'landscape', ver: 2, build: () => buildTrainerTail('c172') },
    'da40-body': { label: 'DA-40 · Body (A1, version 2)', size: 'A1', orient: 'landscape', ver: 2, build: () => buildTrainerBody('da40') },
    'da40-wing': { label: 'DA-40 · Wing, winglets + ribs (A1, version 2)', size: 'A1', orient: 'landscape', ver: 2, build: () => buildTrainerWing('da40') },
    'da40-tail': { label: 'DA-40 · Tail + plywood (A2)', size: 'A2', orient: 'landscape', ver: 2, build: () => buildTrainerTail('da40') },
    'q400-body': { label: 'Q400 · Nose + center tube, formers (A1)', size: 'A1', orient: 'landscape', build: buildQ400Body },
    'q400-aft':  { label: 'Q400 · Tail cone, formers, nose gear (A1)', size: 'A1', orient: 'landscape', build: buildQ400Aft },
    'q400-wing': { label: 'Q400 · 142 cm Wing & Ribs (A1)', size: 'A1', orient: 'landscape', build: buildQ400Wing },
    'q400-tail': { label: 'Q400 · T-Tail, Nacelles & Firewalls (A1)', size: 'A1', orient: 'landscape', build: buildQ400Tail },
    'hw-pack':   { label: 'Motor drill patterns, horns + servo pockets (A4)', size: 'A4', orient: 'landscape', build: buildHwPack },
  };
  function makeSketch(name, template = 'blank') {
    const plan = CUT_PLANS[template];
    const s = { id: uid('k'), name, created: Date.now(), page: { size: plan ? plan.size : 'A4', orient: plan ? plan.orient : 'landscape' }, units: 'mm', snap: 5, objs: [], template, ...(plan?.ver ? { planVer: plan.ver } : {}) };
    if (template === 'rib') s.objs = ribTemplate(170, '2412');
    else if (plan) s.objs = plan.build();
    return s;
  }
  if (!state || !Array.isArray(state.list) || !state.list.length) {
    const f = { id: uid('k'), name: 'My first sketch', created: Date.now(), page: { size: 'A4', orient: 'landscape' }, units: 'mm', snap: 5, objs: [] };
    state = { list: [f], currentId: f.id };
  }
  let sk = state.list.find(s => s.id === state.currentId) || state.list[0];
  let saveTimer = 0;
  const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { saveTimer = 0;
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { UI.toast('Storage is full: remove a picture or download and delete old sketches', 5000); } }, 300); };
  // Leaving the page (another tab, closing, the phone switching apps) right after
  // an edit: save now instead of losing the last change to the short save delay.
  const flushSave = () => { if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* full: the toast already said so */ } } };
  addEventListener('pagehide', flushSave);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSave(); });
  

  const history = [], future = [];
  const remember = () => { history.push(JSON.stringify(sk.objs)); if (history.length > 120) history.shift(); future.length = 0; };
  function undo() { if (!history.length) return UI.toast('Nothing to undo'); future.push(JSON.stringify(sk.objs)); sk.objs = JSON.parse(history.pop()); sel.clear(); changed(); }
  function redo() { if (!future.length) return UI.toast('Nothing to redo'); history.push(JSON.stringify(sk.objs)); sk.objs = JSON.parse(future.pop()); sel.clear(); changed(); }

  // Defaults for new shapes (changed from the properties panel when nothing is selected)
  const style = { stroke: 'ink', width: 0.5, dash: 'solid', fill: 'none', size: 6 };

  // =====================================================================
  // SVG setup
  // =====================================================================
  const root = $('sheet');
  const css = svg('style', {}, root);
  css.textContent = `
    .page{fill:#0f1a2b} .grid-minor{stroke:#1a2a44;stroke-width:1;vector-effect:non-scaling-stroke} .grid-major{stroke:#25395c;stroke-width:1;vector-effect:non-scaling-stroke} .page-edge{fill:none;stroke:#3a5683;stroke-width:0.4}
    .ink{stroke:#e9f0ff} .ink-fill{fill:#e9f0ff} text{font-family:system-ui,-apple-system,Segoe UI,sans-serif}
    svg.paper .page{fill:#fff} svg.paper .grid-minor{stroke:#eef1f5} svg.paper .grid-major{stroke:#d9e0e8} svg.paper .page-edge{stroke:#bbb}
    svg.paper .ink{stroke:#111} svg.paper .ink-fill{fill:#111}
    .hit{fill:none;stroke:transparent;stroke-width:4;stroke-linecap:round;cursor:move}
    .sel{fill:none;stroke:#f1ab15;stroke-width:0.35;stroke-dasharray:1.5 1} .handle{fill:#0d0e12;stroke:#f1ab15;stroke-width:0.4;cursor:nwse-resize}
    .marquee{fill:rgba(241,171,21,.08);stroke:#f1ab15;stroke-width:0.3;stroke-dasharray:1 1}
  `;
  const defs = svg('defs', {}, root);
  const L = {}; for (const n of ['page', 'objs', 'overlay']) L[n] = svg('g', { 'data-layer': n }, root);

  let vb = { x: -20, y: -20, w: 340, h: 250 };
  const applyVB = () => root.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
  const pageSize = () => { const [a, b] = PAGES[sk.page.size] || PAGES.A4; return sk.page.orient === 'portrait' ? [Math.min(a, b), Math.max(a, b)] : [Math.max(a, b), Math.min(a, b)]; };
  function fit() {
    const r = root.getBoundingClientRect(), [pw, ph] = pageSize();
    const scale = Math.max((pw + 30) / Math.max(1, r.width), (ph + 40) / Math.max(1, r.height - 110));
    vb = { w: r.width * scale, h: r.height * scale }; vb.x = pw / 2 - vb.w / 2; vb.y = ph / 2 - vb.h / 2; applyVB();
  }
  function zoomAt(f, cx, cy) { const nw = Math.min(5000, Math.max(8, vb.w * f)), k = nw / vb.w; vb.x = cx - (cx - vb.x) * k; vb.y = cy - (cy - vb.y) * k; vb.w = nw; vb.h *= k; applyVB(); }
  const toPage = e => { const p = root.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const ctm = root.getScreenCTM(); return ctm ? p.matrixTransform(ctm.inverse()) : p; };
  let fitted = false;
  new ResizeObserver(() => {
    const r = root.getBoundingClientRect();
    if (!r.width || !r.height) return;
    if (!fitted) { fit(); fitted = true; } else { vb.h = vb.w * r.height / r.width; applyVB(); }
  }).observe(root);

  function drawPage() {
    L.page.textContent = ''; defs.textContent = '';
    const [pw, ph] = pageSize();
    svg('rect', { class: 'page', x: 0, y: 0, width: pw, height: ph }, L.page);
    if (showGrid) {                                   // real lines: stay 1 px crisp at any zoom
      const g = svg('g', { 'data-grid': '1' }, L.page);
      for (let x = 5; x < pw; x += 5) svg('line', { class: x % 10 ? 'grid-minor' : 'grid-major', x1: x, y1: 0, x2: x, y2: ph }, g);
      for (let y = 5; y < ph; y += 5) svg('line', { class: y % 10 ? 'grid-minor' : 'grid-major', x1: 0, y1: y, x2: pw, y2: y }, g);
    }
    svg('rect', { class: 'page-edge', x: 0, y: 0, width: pw, height: ph }, L.page);
  }

  // =====================================================================
  // Drawing objects
  // =====================================================================
  const strokeAttrs = o => {
    const a = { 'stroke-width': o.width || 0.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: o.opacity ?? 1 };
    if (o.stroke === 'ink') a.class = 'ink'; else a.stroke = o.stroke;
    if (DASHES[o.dash]) a['stroke-dasharray'] = DASHES[o.dash];
    return a;
  };
  const fillAttrs = o => o.fill && o.fill !== 'none' ? (o.fill === 'ink' ? { class: 'ink-fill', 'fill-opacity': 0.25 } : { fill: o.fill, 'fill-opacity': 0.25 }) : { fill: 'none' };
  function arrowHead(g, x1, y1, x2, y2, o) {
    const len = Math.max(2.5, (o.width || 0.5) * 5), ang = Math.atan2(y2 - y1, x2 - x1), sp = 0.45;
    const p = [[x2, y2], [x2 - len * Math.cos(ang - sp), y2 - len * Math.sin(ang - sp)], [x2 - len * Math.cos(ang + sp), y2 - len * Math.sin(ang + sp)]];
    const a = strokeAttrs(o); delete a['stroke-dasharray'];
    const head = svg('polygon', { points: p.map(q => q.join(',')).join(' '), ...a }, g);
    if (o.stroke === 'ink') head.setAttribute('class', 'ink ink-fill'); else head.setAttribute('fill', o.stroke);
  }
  const fmtLen = mm => sk.units === 'cm' ? `${(mm / 10).toFixed(mm < 100 ? 2 : 1)} cm` : `${mm < 100 ? mm.toFixed(1) : Math.round(mm)} mm`;
  function smoothPath(pts) {
    if (!pts.length) return '';
    if (pts.length < 3) return `M${pts.map(p => p.join(' ')).join(' L')}`;
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length - 1; i++) { const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2; d += ` Q${pts[i][0]} ${pts[i][1]} ${mx} ${my}`; }
    const l = pts[pts.length - 1]; return d + ` L${l[0]} ${l[1]}`;
  }
  function drawObj(o, parent = L.objs) {
    const g = svg('g', { 'data-id': o.id }, parent);
    const S = strokeAttrs(o), F = fillAttrs(o);
    const both = { ...S, ...F, class: [S.class, F.class].filter(Boolean).join(' ') || null };
    let hitD = null;
    switch (o.type) {
      case 'path': { const d = smoothPath(o.pts); svg('path', { d, fill: 'none', ...S }, g); hitD = d; break; }
      case 'line': case 'arrow': {
        svg('line', { x1: o.x1, y1: o.y1, x2: o.x2, y2: o.y2, ...S }, g);
        if (o.type === 'arrow' || o.arrowEnd) arrowHead(g, o.x1, o.y1, o.x2, o.y2, o);
        if (o.arrowStart) arrowHead(g, o.x2, o.y2, o.x1, o.y1, o);
        hitD = `M${o.x1} ${o.y1} L${o.x2} ${o.y2}`; break;
      }
      case 'rect': svg('rect', { x: o.x, y: o.y, width: o.w, height: o.h, rx: o.r || 0, ...both }, g); hitD = `M${o.x} ${o.y} h${o.w} v${o.h} h${-o.w} Z`; break;
      case 'ellipse': svg('ellipse', { cx: o.x + o.w / 2, cy: o.y + o.h / 2, rx: Math.abs(o.w / 2), ry: Math.abs(o.h / 2), ...both }, g);
        hitD = `M${o.x} ${o.y + o.h / 2} a${o.w / 2} ${o.h / 2} 0 1 0 ${o.w} 0 a${o.w / 2} ${o.h / 2} 0 1 0 ${-o.w} 0`; break;
      case 'poly': { const d = `M${o.pts.map(p => p.join(' ')).join(' L')}${o.closed ? ' Z' : ''}`; svg('path', { d, ...(o.closed ? both : { ...S, fill: 'none' }) }, g); hitD = d; break; }
      case 'dim': {
        const dx = o.x2 - o.x1, dy = o.y2 - o.y1, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, off = o.off ?? 8;
        const a = [o.x1 + nx * off, o.y1 + ny * off], b = [o.x2 + nx * off, o.y2 + ny * off], ext = Math.sign(off || 1) * 2;
        const thin = { ...S, 'stroke-width': Math.min(0.35, S['stroke-width']) };
        svg('line', { x1: o.x1, y1: o.y1, x2: a[0] + nx * ext, y2: a[1] + ny * ext, ...thin }, g);
        svg('line', { x1: o.x2, y1: o.y2, x2: b[0] + nx * ext, y2: b[1] + ny * ext, ...thin }, g);
        svg('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], ...S }, g);
        const ho = { ...o, width: Math.min(0.5, o.width || 0.5), dash: 'solid' };
        arrowHead(g, a[0], a[1], b[0], b[1], ho); arrowHead(g, b[0], b[1], a[0], a[1], ho);
        let ang = Math.atan2(dy, dx) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
        const mx = (a[0] + b[0]) / 2 + nx * 1.6 * Math.sign(off || 1), my = (a[1] + b[1]) / 2 + ny * 1.6 * Math.sign(off || 1);
        const t = svg('text', { x: mx, y: my, 'font-size': o.size || 3.5, 'text-anchor': 'middle', 'dominant-baseline': 'middle', transform: `rotate(${ang} ${mx} ${my})` }, g);
        t.textContent = o.label || fmtLen(len);
        if (o.stroke === 'ink') t.setAttribute('class', 'ink-fill'); else t.setAttribute('fill', o.stroke);
        t.setAttribute('paint-order', 'stroke'); t.setAttribute('stroke', 'transparent');
        hitD = `M${a[0]} ${a[1]} L${b[0]} ${b[1]} M${o.x1} ${o.y1} L${o.x2} ${o.y2}`; break;
      }
      case 'text': {
        const lines = String(o.text).split('\n');
        lines.forEach((line, i) => {
          const t = svg('text', { x: o.x, y: o.y + i * (o.size || 6) * 1.25, 'font-size': o.size || 6, 'font-weight': o.bold ? 700 : 500, opacity: o.opacity ?? 1 }, g);
          t.textContent = line;
          if (o.stroke === 'ink') t.setAttribute('class', 'ink-fill'); else t.setAttribute('fill', o.stroke);
        });
        // getBBox() fails while the sheet is hidden (Firefox): then estimate the box
        let bb; try { bb = g.getBBox(); } catch { bb = { x: o.x, y: o.y - (o.size || 6), width: Math.max(...lines.map(l => l.length)) * (o.size || 6) * 0.6, height: lines.length * (o.size || 6) * 1.25 }; }
        svg('rect', { x: bb.x, y: bb.y, width: bb.width, height: bb.height, fill: 'transparent', style: 'cursor:move' }, g);
        break;
      }
      case 'image': svg('image', { href: o.href, x: o.x, y: o.y, width: o.w, height: o.h, preserveAspectRatio: 'none', opacity: o.opacity ?? 0.6 }, g);
        svg('rect', { x: o.x, y: o.y, width: o.w, height: o.h, fill: 'transparent', style: o.locked ? '' : 'cursor:move' }, g); break;
    }
    if (hitD) svg('path', { d: hitD, class: 'hit' }, g);
    if (o.locked) g.setAttribute('data-locked', '1');
    return g;
  }
  function render() { L.objs.textContent = ''; for (const o of sk.objs) drawObj(o); drawSelection(); }

  // =====================================================================
  // Geometry helpers
  // =====================================================================
  const byId = id => sk.objs.find(o => o.id === id);
  function bbox(o) {
    switch (o.type) {
      case 'path': case 'poly': {
        if (!o.pts.length) return { x: 0, y: 0, w: 0, h: 0 };
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (const [px, py] of o.pts) { if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
        return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      }
      case 'line': case 'arrow': case 'dim': return { x: Math.min(o.x1, o.x2), y: Math.min(o.y1, o.y2), w: Math.abs(o.x2 - o.x1), h: Math.abs(o.y2 - o.y1) };
      case 'text': { const g = L.objs.querySelector(`[data-id="${o.id}"]`); let b; try { b = g ? g.getBBox() : null; } catch { b = null; } b = b || { x: o.x, y: o.y - (o.size || 6), width: 10, height: o.size || 6 }; return { x: b.x, y: b.y, w: b.width, h: b.height }; }
      default: return { x: Math.min(o.x, o.x + o.w), y: Math.min(o.y, o.y + o.h), w: Math.abs(o.w), h: Math.abs(o.h) };
    }
  }
  function moveObj(o, dx, dy) {
    if (o.pts) o.pts = o.pts.map(([x, y]) => [r1(x + dx), r1(y + dy)]);
    if ('x1' in o) { o.x1 = r1(o.x1 + dx); o.y1 = r1(o.y1 + dy); o.x2 = r1(o.x2 + dx); o.y2 = r1(o.y2 + dy); }
    else if ('x' in o) { o.x = r1(o.x + dx); o.y = r1(o.y + dy); }
  }
  // Scale an object from a fixed anchor point
  function scaleObj(o, orig, ax, ay, sx, sy) {
    const X = x => r1(ax + (x - ax) * sx), Y = y => r1(ay + (y - ay) * sy);
    if (orig.pts) o.pts = orig.pts.map(([x, y]) => [X(x), Y(y)]);
    else if (o.type === 'text') { o.x = X(orig.x); o.y = Y(orig.y); o.size = Math.max(1, r1(orig.size * Math.abs(sy))); }
    else {
      o.x = X(orig.x); o.y = Y(orig.y); o.w = r1(orig.w * sx); o.h = r1(orig.h * sy);
      // Dragged past the opposite corner: keep width/height positive (SVG draws
      // nothing for a negative rect/image width, so the shape used to vanish).
      if (o.w < 0) { o.x = r1(o.x + o.w); o.w = -o.w; }
      if (o.h < 0) { o.y = r1(o.y + o.h); o.h = -o.h; }
    }
  }

  // =====================================================================
  // Selection & handles
  // =====================================================================
  const sel = new Set();
  function drawSelection() {
    L.overlay.textContent = '';
    if (!sel.size) return renderProps();
    const ids = [...sel].filter(byId);
    const k = vb.w / Math.max(1, root.getBoundingClientRect().width);            // px -> mm at current zoom
    for (const id of ids) { const b = bbox(byId(id)); svg('rect', { class: 'sel', x: b.x - 1, y: b.y - 1, width: b.w + 2, height: b.h + 2 }, L.overlay); }
    if (ids.length === 1) {
      const o = byId(ids[0]), hs = 7 * k;
      if (o.locked) return renderProps();
      const pts = ['line', 'arrow', 'dim'].includes(o.type) ? [['p1', o.x1, o.y1], ['p2', o.x2, o.y2]]
        : (() => { const b = bbox(o); return [['nw', b.x, b.y], ['n', b.x + b.w / 2, b.y], ['ne', b.x + b.w, b.y], ['e', b.x + b.w, b.y + b.h / 2],
          ['se', b.x + b.w, b.y + b.h], ['s', b.x + b.w / 2, b.y + b.h], ['sw', b.x, b.y + b.h], ['w', b.x, b.y + b.h / 2]]; })();
      for (const [h, x, y] of pts) svg('rect', { class: 'handle', 'data-handle': h, x: x - hs / 2, y: y - hs / 2, width: hs, height: hs, rx: hs * 0.2, 'stroke-width': 1.2 * k }, L.overlay);
    }
    renderProps();
  }

  // =====================================================================
  // Tools & pointer
  // =====================================================================
  let tool = 'select', snapOn = true, showGrid = true;
  function setTool(t) {
    if (poly) finishPoly();
    tool = t;
    document.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === t)));
    root.style.cursor = t === 'pan' ? 'grab' : t === 'select' ? 'default' : t === 'eraser' ? 'not-allowed' : 'crosshair';
    hint();
  }
  function hint(extra) {
    $('readout').textContent = extra || {
      select: 'Tap to select · drag to move · drag empty space to box-select · Shift adds', pan: 'Drag to move around · scroll or pinch to zoom',
      pencil: 'Draw freely', line: 'Drag to draw · Shift keeps 15° angles', arrow: 'Drag to draw an arrow', rect: 'Drag to draw · Shift for a square',
      ellipse: 'Drag to draw · Shift for a circle', poly: 'Tap each corner · double-tap or Enter to finish · tap the first point to close',
      dim: 'Drag between two points to measure', text: 'Tap where the text goes', eraser: 'Tap or drag over shapes to delete them' }[tool];
  }
  const snapV = (v, e) => (snapOn && !(e && e.altKey)) ? Math.round(v / sk.snap) * sk.snap : r1(v);
  const snapP = (p, e) => [snapV(p.x, e), snapV(p.y, e)];
  function constrain(x1, y1, x2, y2, e, square) {
    if (!e || !e.shiftKey) return [x2, y2];
    const dx = x2 - x1, dy = y2 - y1;
    if (square) { const m = Math.max(Math.abs(dx), Math.abs(dy)); return [x1 + Math.sign(dx || 1) * m, y1 + Math.sign(dy || 1) * m]; }
    const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12), len = Math.hypot(dx, dy);
    return [r1(x1 + len * Math.cos(ang)), r1(y1 + len * Math.sin(ang))];
  }

  let drag = null, poly = null, clipboard = null;
  const pointers = new Map();

  root.addEventListener('pointerdown', e => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    root.setPointerCapture(e.pointerId);
    if (pointers.size === 2) { drag = { kind: 'pinch' }; preview = null; L.overlay.querySelectorAll('[data-preview]').forEach(n => n.remove()); return; }
    const pt = toPage(e);
    if (e.button === 1 || e.button === 2 || tool === 'pan' || spaceDown) { drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, vx: vb.x, vy: vb.y }; root.style.cursor = 'grabbing'; return; }
    const handle = e.target.closest('[data-handle]');
    const g = e.target.closest('[data-id]'), hitId = g && !g.hasAttribute('data-locked') ? g.dataset.id : null;
    if (tool === 'select') {
      if (handle && sel.size === 1) {
        const o = byId([...sel][0]);
        drag = { kind: 'resize', h: handle.dataset.handle, o, orig: JSON.parse(JSON.stringify(o)), b: bbox(o), moved: false }; return;
      }
      if (hitId) {
        if (e.shiftKey) { sel.has(hitId) ? sel.delete(hitId) : sel.add(hitId); }
        else if (!sel.has(hitId)) { sel.clear(); sel.add(hitId); }
        drag = { kind: 'move', last: [snapV(pt.x, e), snapV(pt.y, e)], moved: false };
      } else {
        if (!e.shiftKey) sel.clear();
        drag = { kind: 'marquee', x: pt.x, y: pt.y };
      }
      drawSelection(); return;
    }
    if (tool === 'eraser') { drag = { kind: 'erase', done: false }; eraseAt(e); return; }
    if (tool === 'text') { addText(pt, e); return; }
    if (tool === 'poly') { polyClick(pt, e); return; }
    const [x, y] = snapP(pt, e);
    if (tool === 'pencil') { drag = { kind: 'pencil', pts: [[r1(pt.x), r1(pt.y)]] }; return; }
    drag = { kind: 'shape', x1: x, y1: y, x2: x, y2: y };
  });

  let preview = null;
  root.addEventListener('pointermove', e => {
    const prev = pointers.get(e.pointerId);
    if (prev) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (drag?.kind === 'pinch' && pointers.size === 2 && prev) {
      const ps = [...pointers.values()], other = [...pointers.entries()].find(([k]) => k !== e.pointerId)[1];
      const before = Math.hypot(prev.x - other.x, prev.y - other.y), after = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y);
      const mid = toPage({ clientX: (ps[0].x + ps[1].x) / 2, clientY: (ps[0].y + ps[1].y) / 2 });
      if (before > 0) zoomAt(before / after, mid.x, mid.y);
      const k = vb.w / root.getBoundingClientRect().width;             // two-finger pan
      vb.x -= (e.clientX - prev.x) / 2 * k; vb.y -= (e.clientY - prev.y) / 2 * k; applyVB();
      return;
    }
    const pt = toPage(e);
    if (!drag) { if (tool === 'poly' && poly) drawPolyPreview(pt, e); else if (tool !== 'select' && tool !== 'pan') hint(`X ${r1(pt.x)}  Y ${r1(pt.y)} mm`); return; }
    if (drag.kind === 'pan') { const k = vb.w / root.getBoundingClientRect().width; vb.x = drag.vx - (e.clientX - drag.sx) * k; vb.y = drag.vy - (e.clientY - drag.sy) * k; applyVB(); return; }
    if (drag.kind === 'erase') { eraseAt(e); return; }
    if (drag.kind === 'move') {
      const p = [snapV(pt.x, e), snapV(pt.y, e)], dx = p[0] - drag.last[0], dy = p[1] - drag.last[1];
      if (!dx && !dy) return;
      if (!drag.moved) { remember(); drag.moved = true; }
      for (const id of sel) { const o = byId(id); if (o && !o.locked) moveObj(o, dx, dy); }
      drag.last = p; render(); hint(`Moved · ${sel.size} selected`); return;
    }
    if (drag.kind === 'resize') { resizeTo(pt, e); return; }
    if (drag.kind === 'marquee') {
      L.overlay.querySelectorAll('.marquee').forEach(n => n.remove());
      svg('rect', { class: 'marquee', x: Math.min(drag.x, pt.x), y: Math.min(drag.y, pt.y), width: Math.abs(pt.x - drag.x), height: Math.abs(pt.y - drag.y) }, L.overlay);
      drag.x2 = pt.x; drag.y2 = pt.y; return;
    }
    if (drag.kind === 'pencil') { const l = drag.pts[drag.pts.length - 1]; if (Math.hypot(pt.x - l[0], pt.y - l[1]) > 0.6) drag.pts.push([r1(pt.x), r1(pt.y)]); showPreview({ type: 'path', pts: drag.pts, ...style }); return; }
    if (drag.kind === 'shape') {
      let [x2, y2] = snapP(pt, e);
      [x2, y2] = constrain(drag.x1, drag.y1, x2, y2, e, tool === 'rect' || tool === 'ellipse');
      drag.x2 = x2; drag.y2 = y2;
      showPreview(shapeFromDrag());
      const w = drag.x2 - drag.x1, h = drag.y2 - drag.y1;
      hint(tool === 'rect' || tool === 'ellipse' ? `${fmtLen(Math.abs(w))} × ${fmtLen(Math.abs(h))}` : `${fmtLen(Math.hypot(w, h))} · ${r1(-Math.atan2(h, w) * 180 / Math.PI)}°`);
    }
  });

  root.addEventListener('pointerup', e => {
    pointers.delete(e.pointerId);
    if (!drag) return;
    if (drag.kind === 'pan') root.style.cursor = tool === 'pan' ? 'grab' : '';
    if (drag.kind === 'marquee' && drag.x2 != null) {
      const x0 = Math.min(drag.x, drag.x2), x1 = Math.max(drag.x, drag.x2), y0 = Math.min(drag.y, drag.y2), y1 = Math.max(drag.y, drag.y2);
      for (const o of sk.objs) { if (o.locked) continue; const b = bbox(o); if (b.x >= x0 && b.y >= y0 && b.x + b.w <= x1 && b.y + b.h <= y1) sel.add(o.id); }
      drawSelection(); hint(sel.size ? `${sel.size} selected` : undefined);
    }
    if (drag.kind === 'pencil' && drag.pts.length > 1) { remember(); add({ type: 'path', pts: simplify(drag.pts, 0.25), ...styleCopy() }); }
    if (drag.kind === 'shape') {
      const o = shapeFromDrag();
      const size = Math.hypot(drag.x2 - drag.x1, drag.y2 - drag.y1);
      if (size >= 1) { remember(); add(o); }
    }
    if ((drag.kind === 'move' || drag.kind === 'resize') && drag.moved) changed();
    if (drag.kind === 'erase' && drag.done) changed();
    clearPreview();
    if (pointers.size === 0) drag = null;
  });
  root.addEventListener('pointercancel', e => {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) { clearPreview(); drag = null; }
  });
  root.addEventListener('dblclick', e => {
    if (tool === 'poly' && poly) { finishPoly(); return; }
    const g = e.target.closest('[data-id]'); const o = g && byId(g.dataset.id);
    if (o && o.type === 'text') editText(o);
    if (o && o.type === 'dim') editDim(o);
  });
  root.addEventListener('wheel', e => { e.preventDefault(); const c = toPage(e); zoomAt(Math.exp(e.deltaY * 0.0012), c.x, c.y); drawSelection(); }, { passive: false });
  root.addEventListener('contextmenu', e => e.preventDefault());

  const styleCopy = () => ({ stroke: style.stroke, width: style.width, dash: style.dash, fill: style.fill });
  function shapeFromDrag() {
    const { x1, y1, x2, y2 } = drag, base = styleCopy();
    if (tool === 'line') return { type: 'line', x1, y1, x2, y2, ...base, fill: 'none' };
    if (tool === 'arrow') return { type: 'arrow', x1, y1, x2, y2, ...base, fill: 'none' };
    if (tool === 'dim') return { type: 'dim', x1, y1, x2, y2, off: 8, ...base, fill: 'none', size: 3.5 };
    return { type: tool === 'ellipse' ? 'ellipse' : 'rect', x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1), ...base };
  }
  function showPreview(o) { clearPreview(); preview = drawObj({ ...o, id: '__preview' }, L.overlay); preview.setAttribute('data-preview', '1'); preview.style.pointerEvents = 'none'; }
  function clearPreview() { if (preview) { preview.remove(); preview = null; } }
  function add(o) { o.id = uid('o'); sk.objs.push(o); sel.clear(); sel.add(o.id); changed(); return o; }

  // Ramer–Douglas–Peucker: fewer points, same shape
  function simplify(pts, tol) {
    if (pts.length < 3) return pts;
    const d = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / l; };
    let max = 0, idx = 0;
    for (let i = 1; i < pts.length - 1; i++) { const v = d(pts[i], pts[0], pts[pts.length - 1]); if (v > max) { max = v; idx = i; } }
    if (max <= tol) return [pts[0], pts[pts.length - 1]];
    return simplify(pts.slice(0, idx + 1), tol).slice(0, -1).concat(simplify(pts.slice(idx), tol));
  }

  function resizeTo(pt, e) {
    const { h, o, orig, b } = drag;
    if (!drag.moved) { remember(); drag.moved = true; }
    const [x, y] = snapP(pt, e);
    if (h === 'p1' || h === 'p2') {
      const [cx, cy] = h === 'p1' ? [orig.x2, orig.y2] : [orig.x1, orig.y1];
      const [nx, ny] = constrain(cx, cy, x, y, e, false);
      if (h === 'p1') { o.x1 = nx; o.y1 = ny; } else { o.x2 = nx; o.y2 = ny; }
    } else {
      const left = h.includes('w'), right = h.includes('e'), top = h.includes('n'), bottom = h.includes('s');
      const ax = left ? b.x + b.w : right ? b.x : b.x + b.w / 2, ay = top ? b.y + b.h : bottom ? b.y : b.y + b.h / 2;
      let sx = (left || right) && b.w ? (x - ax) / ((left ? b.x : b.x + b.w) - ax) : 1;
      let sy = (top || bottom) && b.h ? (y - ay) / ((top ? b.y : b.y + b.h) - ay) : 1;
      if (o.type === 'text') { const s = (left || right) && !(top || bottom) ? sx : sy; sx = sy = s; }
      if (e.shiftKey && (left || right) && (top || bottom)) { const s = Math.max(Math.abs(sx), Math.abs(sy)); sx = Math.sign(sx || 1) * s; sy = Math.sign(sy || 1) * s; }
      if (!isFinite(sx) || !isFinite(sy)) return;
      scaleObj(o, orig, ax, ay, sx, sy);
    }
    render();
    const nb = bbox(o); hint(`${fmtLen(nb.w)} × ${fmtLen(nb.h)}`);
  }

  function eraseAt(e) {
    const g = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-id]');
    if (!g || g.hasAttribute('data-locked') || g.dataset.id === '__preview') return;
    if (!drag.done) { remember(); drag.done = true; }
    sk.objs = sk.objs.filter(o => o.id !== g.dataset.id); sel.delete(g.dataset.id); render();
  }

  // Polyline: tap corners, double-tap / Enter to finish, tap first point to close
  function polyClick(pt, e) {
    const p = snapP(pt, e);
    if (!poly) { poly = { pts: [p] }; return; }
    const last = poly.pts[poly.pts.length - 1], c = e.shiftKey ? constrain(last[0], last[1], p[0], p[1], e, false) : p;
    const first = poly.pts[0], k = vb.w / root.getBoundingClientRect().width;
    if (poly.pts.length > 2 && Math.hypot(c[0] - first[0], c[1] - first[1]) < 10 * k) { poly.closed = true; finishPoly(); return; }
    if (c[0] !== last[0] || c[1] !== last[1]) poly.pts.push(c);
    drawPolyPreview(pt, e);
  }
  function drawPolyPreview(pt, e) {
    if (!poly) return;
    const last = poly.pts[poly.pts.length - 1], p = snapP(pt, e), c = e && e.shiftKey ? constrain(last[0], last[1], p[0], p[1], e, false) : p;
    showPreview({ type: 'poly', pts: [...poly.pts, c], ...styleCopy(), fill: 'none' });
    hint(`${poly.pts.length} points · ${fmtLen(Math.hypot(c[0] - last[0], c[1] - last[1]))} · double-tap or Enter to finish`);
  }
  function finishPoly() {
    const p = poly; poly = null; clearPreview();
    if (p && p.pts.length >= 2) { remember(); add({ type: 'poly', pts: p.pts, closed: !!p.closed, ...styleCopy() }); }
    hint();
  }

  async function addText(pt, e) {
    const v = await UI.prompt({ title: 'Add text', fields: [
      { key: 't', label: 'Text', type: 'textarea', rows: 3, value: '', maxlength: 500 },
      { key: 's', label: 'Size', type: 'segmented', value: style.size, options: [3.5, 5, 6, 8, 12, 18].map(s => ({ value: s, label: `${s} mm` })) },
      { key: 'b', label: 'Weight', type: 'segmented', value: false, options: [{ value: false, label: 'Normal' }, { value: true, label: 'Bold' }] } ],
      submitText: 'Add', validate: v => !v.t && 'Type some text' });
    if (!v) return;
    remember(); const [x, y] = snapP(pt, e);
    add({ type: 'text', x, y, text: v.t, size: v.s, bold: v.b, stroke: style.stroke, width: 0.5, dash: 'solid', fill: 'none' });
    style.size = v.s;
  }
  async function editText(o) {
    const v = await UI.prompt({ title: 'Edit text', fields: [{ key: 't', label: 'Text', type: 'textarea', rows: 3, value: o.text, maxlength: 500 }], validate: v => !v.t && 'Type some text' });
    if (v) { remember(); o.text = v.t; changed(); }
  }
  async function editDim(o) {
    const v = await UI.prompt({ title: 'Dimension', message: `Measured length: ${fmtLen(Math.hypot(o.x2 - o.x1, o.y2 - o.y1))}`, fields: [
      { key: 'label', label: 'Custom label (empty = measured length)', type: 'text', value: o.label || '', maxlength: 40 },
      { key: 'off', label: 'Offset from the part', type: 'number', value: o.off ?? 8, unit: 'mm', min: -200, max: 200, step: 0.5 } ] });
    if (v) { remember(); o.label = v.label; o.off = v.off; changed(); }
  }

  // =====================================================================
  // Airfoil / rib generator (NACA 4-digit) — handy for wing ribs and templates
  // =====================================================================
  function nacaPoints(chord, code, n = 40) {
    const m = +code[0] / 100, p = +code[1] / 10, t = +code.slice(2) / 100, pts = [];
    const xs = []; for (let i = 0; i <= n; i++) xs.push(0.5 * (1 - Math.cos(Math.PI * i / n)));
    const at = x => { const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4);
      const yc = !m ? 0 : x < p ? m / (p * p) * (2 * p * x - x * x) : m / ((1 - p) ** 2) * ((1 - 2 * p) + 2 * p * x - x * x); return [yc + yt, yc - yt]; };
    for (const x of xs.slice().reverse()) pts.push([x * chord, -at(x)[0] * chord]);
    for (const x of xs.slice(1)) pts.push([x * chord, -at(x)[1] * chord]);
    return pts.map(([x, y]) => [r1(x), r1(y)]);
  }
  function ribTemplate(chord, code, ox = 40, oy = 90) {
    const base = { stroke: 'ink', width: 0.5, dash: 'solid', fill: 'none' };
    const pts = nacaPoints(chord, code).map(([x, y]) => [r1(x + ox), r1(y + oy)]);
    const t = +code.slice(2) / 100;
    return [
      { id: uid('o'), type: 'poly', pts, closed: true, ...base },
      { id: uid('o'), type: 'line', x1: ox, y1: oy, x2: ox + chord, y2: oy, ...base, width: 0.25, dash: 'centre' },
      { id: uid('o'), type: 'rect', x: r1(ox + chord * 0.25 - 3), y: r1(oy - chord * t * 0.55), w: 6, h: r1(chord * t * 1.1), ...base, width: 0.35, dash: 'dashed' },
      { id: uid('o'), type: 'dim', x1: ox, y1: oy, x2: ox + chord, y2: oy, off: chord * t + 14, ...base, size: 3.5 },
      { id: uid('o'), type: 'text', x: ox, y: oy + chord * t + 34, text: `NACA ${code} rib · chord ${chord} mm\nSpar slot at 25% chord (dashed). Print at 100% (actual size).`, size: 4.5, ...base },
    ];
  }
  async function insertAirfoil() {
    const v = await UI.prompt({ title: 'Insert airfoil (wing rib)', message: 'NACA 4-digit: e.g. 2412 (Cessna 172), 0012 (symmetric tail), 4412 (high lift).', fields: [
      { key: 'code', label: 'NACA code', type: 'text', value: '2412', maxlength: 4 },
      { key: 'chord', label: 'Chord', type: 'number', value: 170, unit: 'mm', min: 20, max: 800, step: 1 } ],
      submitText: 'Insert', validate: v => !/^\d{4}$/.test(v.code) ? 'Use 4 digits, like 2412' : (+v.code.slice(2) < 4 || +v.code.slice(2) > 30) ? 'Thickness (last 2 digits) should be 04–30' : '' });
    if (!v) return;
    remember();
    const [pw, ph] = pageSize(), ox = r1(Math.max(10, (pw - v.chord) / 2)), oy = r1(ph / 2);
    const objs = ribTemplate(v.chord, v.code, ox, oy);
    sk.objs.push(...objs); sel.clear(); objs.forEach(o => sel.add(o.id)); changed();
    if (v.chord > pw - 20) UI.toast(`That rib is wider than this page (${pw} mm): switch to A3 or landscape`, 4500);
    setTool('select');
  }

  // Mounting-hole templates: print at 100 %, tape to the plate, drill through.
  // Hole sizes are clearance holes (screw + 0.2 mm). Motor patterns vary by
  // brand: the label says to check against the motor before drilling.
  const MOUNTS = {
    fc305: { label: 'Flight controller 30.5 × 30.5 (M3)', kind: 'square', s: 30.5, hole: 3.2 },
    fc20:  { label: 'Flight controller 20 × 20 (M2)', kind: 'square', s: 20, hole: 2.2 },
    m2212: { label: 'Motor 2212 cross 16 / 19 (M3)', kind: 'cross', a: 19, b: 16, hole: 3.2, centre: 8 },
    m22xx: { label: 'Motor 22xx square 16 × 16 (M3)', kind: 'square', s: 16, hole: 3.2, centre: 8 },
    m1806: { label: 'Motor 18xx / 14xx 12 × 12 (M2)', kind: 'square', s: 12, hole: 2.2, centre: 6 },
  };
  function mountTemplate(key, cx, cy, custom) {
    const m = custom || MOUNTS[key];
    const base = { stroke: 'ink', width: 0.35, dash: 'solid', fill: 'none' };
    const holes = m.kind === 'cross'
      ? [[-m.a / 2, 0], [m.a / 2, 0], [0, -m.b / 2], [0, m.b / 2]]
      : [[-m.s / 2, -m.s / 2], [m.s / 2, -m.s / 2], [-m.s / 2, m.s / 2], [m.s / 2, m.s / 2]];
    const R = m.kind === 'cross' ? Math.max(m.a, m.b) / 2 + 8 : m.s / 2 + 8;
    const out = [];
    const circ = (x, y, d, extra = {}) => out.push({ id: uid('o'), type: 'ellipse', x: r1(cx + x - d / 2), y: r1(cy + y - d / 2), w: d, h: d, ...base, ...extra });
    for (const [x, y] of holes) {
      circ(x, y, m.hole, { width: 0.3 });
      out.push({ id: uid('o'), type: 'line', x1: r1(cx + x - 3), y1: r1(cy + y), x2: r1(cx + x + 3), y2: r1(cy + y), ...base, width: 0.18 });   // drill-point cross
      out.push({ id: uid('o'), type: 'line', x1: r1(cx + x), y1: r1(cy + y - 3), x2: r1(cx + x), y2: r1(cy + y + 3), ...base, width: 0.18 });
    }
    if (m.centre) circ(0, 0, m.centre, { dash: 'dashed', width: 0.25 });
    out.push({ id: uid('o'), type: 'line', x1: r1(cx - R), y1: cy, x2: r1(cx + R), y2: cy, ...base, width: 0.18, dash: 'centre' });
    out.push({ id: uid('o'), type: 'line', x1: cx, y1: r1(cy - R), x2: cx, y2: r1(cy + R), ...base, width: 0.18, dash: 'centre' });
    if (m.kind === 'cross') {
      out.push({ id: uid('o'), type: 'dim', x1: r1(cx - m.a / 2), y1: cy, x2: r1(cx + m.a / 2), y2: cy, off: -(R + 2), ...base, size: 3 });
      out.push({ id: uid('o'), type: 'dim', x1: cx, y1: r1(cy - m.b / 2), x2: cx, y2: r1(cy + m.b / 2), off: R + 2, ...base, size: 3 });
    } else {
      out.push({ id: uid('o'), type: 'dim', x1: r1(cx - m.s / 2), y1: r1(cy - m.s / 2), x2: r1(cx + m.s / 2), y2: r1(cy - m.s / 2), off: -(8), ...base, size: 3 });
      out.push({ id: uid('o'), type: 'dim', x1: r1(cx + m.s / 2), y1: r1(cy - m.s / 2), x2: r1(cx + m.s / 2), y2: r1(cy + m.s / 2), off: -(8), ...base, size: 3 });
    }
    const note = `${m.label}\nHoles Ø${m.hole} mm${m.centre ? ` · center Ø${m.centre} (dashed)` : ''}` +
      `\nPrint at 100 %, check with a ruler,\ntape on, center-punch the crosses.${key && key.startsWith('m') ? '\nCheck against your motor first.' : ''}`;
    out.push({ id: uid('o'), type: 'text', x: r1(cx - R), y: r1(cy + R + 14), text: note, size: 3, ...base });
    return out;
  }
  async function insertMount() {
    const v = await UI.prompt({ title: 'Mounting holes (drill template)', message: 'Clearance holes at true size. Pick a pattern, or choose Custom for your own square pattern.', fields: [
      { key: 'k', label: 'Pattern', type: 'segmented', value: 'fc305', options: [...Object.entries(MOUNTS).map(([k, m]) => ({ value: k, label: m.label })), { value: 'custom', label: 'Custom square' }] },
      { key: 's', label: 'Custom: hole spacing', type: 'number', value: 25, unit: 'mm', min: 4, max: 200, step: 0.1 },
      { key: 'd', label: 'Custom: hole size', type: 'number', value: 3.2, unit: 'mm', min: 1, max: 12, step: 0.1 } ],
      submitText: 'Insert' });
    if (!v) return;
    remember();
    const [pw, ph] = pageSize(), cx = r1(pw / 2), cy = r1(ph / 2 - 10);
    const objs = v.k === 'custom' ? mountTemplate(null, cx, cy, { label: `Custom ${v.s} × ${v.s}`, kind: 'square', s: v.s, hole: v.d }) : mountTemplate(v.k, cx, cy);
    sk.objs.push(...objs); sel.clear(); objs.forEach(o => sel.add(o.id)); changed();
    setTool('select'); UI.toast('Template added · move it where you want it, Download → PDF at 100 %', 4500);
  }

  // =====================================================================
  // Project-C Full-Size 1:1 Foam-Board & Hardware Cutting Plans (mm)
  // Designed to tile cleanly onto A4 / Letter sheets via Download -> Tiled PDF.
  // =====================================================================
  function cutHelpers() {
    const base = { stroke: 'ink', width: 0.5, dash: 'solid', fill: 'none' };
    const dash = { stroke: '#2f6fd0', width: 0.35, dash: 'dashed', fill: 'none' };
    const fold = { stroke: '#e53935', width: 0.35, dash: 'dashed', fill: 'none' };
    const ctr  = { stroke: '#8d8f98', width: 0.25, dash: 'centre', fill: 'none' };
    const out = [];
    const pt = pts => pts.map(([x, y]) => [r1(x), r1(y)]);
    const poly = (pts, closed = true, st = base) => out.push({ id: uid('o'), type: 'poly', pts: pt(pts), closed, ...st });
    const ln = (x1, y1, x2, y2, st = base) => out.push({ id: uid('o'), type: 'line', x1: r1(x1), y1: r1(y1), x2: r1(x2), y2: r1(y2), ...st });
    const rect = (x, y, w, h, st = base, r = 0) => out.push({ id: uid('o'), type: 'rect', x: r1(x), y: r1(y), w: r1(w), h: r1(h), r, ...st });
    const circ = (cx, cy, d, st = base) => out.push({ id: uid('o'), type: 'ellipse', x: r1(cx - d / 2), y: r1(cy - d / 2), w: r1(d), h: r1(d), ...st });
    const dim = (x1, y1, x2, y2, off = 10, label = '') => out.push({ id: uid('o'), type: 'dim', x1: r1(x1), y1: r1(y1), x2: r1(x2), y2: r1(y2), off, size: 3.5, label, ...base, width: 0.3 });
    const txt = (x, y, text, size = 4, bold = false) => out.push({ id: uid('o'), type: 'text', x: r1(x), y: r1(y), text, size, bold, ...base });
    const cross = (cx, cy, r = 3) => { ln(cx - r, cy, cx + r, cy, ctr); ln(cx, cy - r, cx, cy + r, ctr); };
    const ribCut = (ox, oy, chord, code, title) => {
      const pts = nacaPoints(chord, code).map(([x, y]) => [ox + x, oy + y]);
      const t = +code.slice(2) / 100;
      poly(pts, true);
      ln(ox, oy, ox + chord, oy, ctr);
      rect(ox + chord * 0.25 - 3, oy - chord * t * 0.55, 6, chord * t * 1.1, dash);
      dim(ox, oy, ox + chord, oy, chord * t + 10);
      txt(ox, oy + chord * t + 16, `${title} · NACA ${code} (${chord} mm)`, 3.2);
    };
    const stamp = (x, y, title, sub) => {
      txt(x, y, title, 6, true);
      txt(x, y + 8, sub, 3.5);
      // 100 mm ruler check bar
      ln(x, y + 18, x + 100, y + 18); ln(x, y + 15, x, y + 21); ln(x + 50, y + 16, x + 50, y + 20); ln(x + 100, y + 15, x + 100, y + 21);
      txt(x + 104, y + 19, '100 mm check bar (verify ruler before cutting)', 3.2);
    };
    return { out, base, dash, fold, ctr, poly, ln, rect, circ, dim, txt, cross, ribCut, stamp };
  }

  // ------------------------------------------- Project-C: Cessna 172 and DA-40 ---
  // Every size comes from js/trainer-plans.js, which the 3D building guide uses too.
  const tPart = (c, part, cut = 1, ply = false) => ({ ...c.base, part, cut, ...(ply ? { ply: true } : {}) });
  function buildTrainerBody(key) {
    const c = cutHelpers(), T = HXTrainer.craft(key), { S, slant } = T, J = S.joint;
    c.stamp(20, 22, `PROJECT-C · ${S.name.toUpperCase()} · BODY (1:1)`, '5 mm foam board. Solid = cut. Red dashed = score inside and fold. Blue dashed = where another part goes. The covers fit BETWEEN the two sides.');
    const topY = Math.max(...S.top.map(p => p[1])), h = topY - Math.min(...S.bot.map(p => p[1]));
    let y = 54;
    for (let k = 0; k < 2; k++) {                                // the two sides, each in two lengths
      const o = y + topY;
      for (const [a, b, ox, nm] of [[0, J, 25, 'Side, front'], [J, S.len, 37, 'Side, rear']]) c.poly(T.flat(T.side(a, b)).map(([u, v]) => [ox + u, o - v]), true, tPart(c, `${nm} ${k ? 'right' : 'left'}`));
      c.txt(25 + 140, o + 4, `${k ? 'RIGHT' : 'LEFT'} SIDE, front · x 0 to ${J}${k ? ' · turn it over: lines on the inside' : ''}`, 3.6); c.txt(37 + slant(J) + 40, o - 6, `${k ? 'RIGHT' : 'LEFT'} SIDE, rear`, 3.4);
      for (const f of T.formers) { const u = slant(f.x), ox = f.x < J ? 25 : 37; c.ln(ox + u, o - (f.y + f.h / 2), ox + u, o - (f.y - f.h / 2), c.dash); c.txt(ox + u + 2, o - f.y - (f.name.includes('below') ? 0 : 14), f.name, 3); }
      for (const [x] of S.wide.slice(1, -1)) c.ln((x < J ? 25 : 37) + slant(x), o - T.top(x), (x < J ? 25 : 37) + slant(x), o - T.bot(x), c.fold);
      const [t0, t1] = S.tray, seg = [[t0, Math.min(t1, J)], [J, t1]]; for (const [a, b] of seg) if (b > a) { const ox = a < J ? 25 : 37; c.ln(ox + slant(a), o - T.trayY, ox + slant(b), o - T.trayY, c.dash); }
      c.txt(25 + slant(t0) + 4, o - T.trayY + 5, 'battery tray', 2.8);
      c.ln(25 + slant(T.cgX), o - topY + 2, 25 + slant(T.cgX), o - topY + 16, c.ctr); if (!k) c.txt(25 + slant(T.cgX) + 2, o - topY + 12, `BALANCE x ${T.cgX}`, 3, true);
      if (S.tail.through) c.txt(37 + slant(S.tail.le[0]) - 40, o - S.tail.y + 12, 'tailplane slides in here', 2.8);
      y += h + 9;
    }
    c.dim(25, y - 4, 25 + slant(J), y - 4, 4, `${r1(slant(J))} mm`); c.dim(37 + slant(J), y - 4, 37 + slant(S.len), y - 4, 4, `${r1(slant(S.len) - slant(J))} mm`);
    y += 12;
    // covers: two rows, longest first
    const rows = [[25, y - 3], [25, y + 84]], list = T.covers.slice().sort((p, q) => q[1].len - p[1].len);
    for (const [nm, v] of list) { const w = Math.max(...v.pts.map(p => p[1])), r = rows[0][0] + v.len < 815 ? rows[0] : rows[1]; const ox = r[0], oy = r[1] + 43;
      c.poly(v.pts.map(([u, q]) => [ox + u, oy + q]), true, tPart(c, nm)); for (const [u, q] of v.folds) c.ln(ox + u, oy - q, ox + u, oy + q, c.fold); c.txt(ox + 4, oy - 2, `${nm.toUpperCase()}`, 3.3, true); c.txt(ox + 4, oy + 4, `x ${v.a} to ${v.b}`, 2.9); r[0] += v.len + 8; }
    // formers, the tray, the doublers of the joint
    const inBox = (w, hh) => { if (rows[1][0] + w > 815) { rows[1][0] = 25; rows[1][1] += 89; } const p = rows[1].slice(); rows[1][0] += w + 8; return p; };
    { const [t0, t1] = S.tray, [x, y0] = inBox(t1 - t0), oy = y0 + 43; c.poly([...T.tray.map(([u, q]) => [x + u - t0, oy + q]), ...T.tray.slice().reverse().map(([u, q]) => [x + u - t0, oy - q])], true, tPart(c, 'Battery tray')); for (const u of [20, 60, 100, 140, 180].filter(u => u + 24 < t1 - t0)) for (const q of [-20, 16]) c.rect(x + u, oy + q, 18, 4); c.txt(x + 6, oy - 8, `BATTERY TRAY · x ${t0} to ${t1}`, 3.2); c.txt(x + 6, oy - 2, `battery's middle about x ${Math.round(HXTrainer.balance(T).battery)}`, 3); }
    for (const f of T.formers) { const [x, y0] = inBox(f.w); c.rect(x, y0, f.w, f.h, tPart(c, f.name)); const cx = x + f.w / 2, cy = y0 + f.h / 2; if (f.open.round) c.circ(cx, cy - (f.open.round[1] - f.y), f.open.round[2]); if (f.open.rect) { const [a, b, w, hh] = f.open.rect; c.rect(cx + a, cy - (b + hh - f.y), w, hh); } c.txt(x + 2, y0 + f.h - 3, `${f.name} · ${r1(f.w)} × ${r1(f.h)}`, 2.7); }
    for (let k = 0; k < 2; k++) { const hh = T.top(J) - T.bot(J) - 12, [x, y0] = inBox(60); c.rect(x, y0, 60, hh, tPart(c, `Joint doubler ${k + 1}`)); c.ln(x + 30, y0, x + 30, y0 + hh, c.ctr); c.txt(x + 2, y0 + hh / 2, 'JOINT\ninside', 2.8); }
    return c.out;
  }
  function buildTrainerWing(key) {
    const c = cutHelpers(), T = HXTrainer.craft(key), { S, W } = T, wx = 30, half = W.half, root = T.chord(0), fy = 54 + root * T.kl;
    c.stamp(20, 22, `PROJECT-C · ${S.name.toUpperCase()} · ${half * 2} MM WING, ONE HALF, AND RIBS (1:1)`, 'Cut every skin twice (flip the second). Score inside along the leading edge and fold. The leading edge is one straight line.');
    const st = W.chord.map(p => p[0]), P = (s, k) => [wx + s, fy + T.chord(s) * k];    // k: below 0 = bottom skin, above 0 = top skin, as parts of the chord along the surface
    c.poly([...st.map(s => P(s, -T.kl)), ...st.slice().reverse().map(s => P(s, T.ku))], true, tPart(c, 'Wing half skin', 2));
    c.ln(wx, fy, wx + half, fy, c.fold); c.txt(wx + 12, fy - 3, 'LEADING EDGE FOLD', 3.5); c.txt(wx + 12, P(0, -T.kl)[1] + 8, 'BOTTOM SKIN', 4, true); c.txt(wx + 12, P(0, T.ku)[1] - 5, 'TOP SKIN', 4, true);
    for (const k of [-1, 1]) c.ln(wx, fy + k * (W.spar + 3), wx + W.reach, fy + k * (W.spar + 3), c.dash); c.txt(wx + 60, fy + W.spar + 9, `SPAR · ${W.spar} mm behind the leading edge, out to ${W.reach} mm`, 3);
    for (const [s, n] of W.ribs) if (s) { c.ln(...P(s, -T.kl), ...P(s, 0), c.dash); c.txt(wx + s + 2, fy - 10, `${n} ${s}`, 2.8); }
    c.ln(wx + 34, fy - W.cg - 8, wx + 34, fy - W.cg + 8, c.ctr); c.ln(wx + 24, fy - W.cg, wx + 44, fy - W.cg, c.ctr); c.txt(wx + 47, fy - W.cg + 1, `BALANCE POINT, ${W.cg} mm`, 3.2, true);
    const [a, b, k] = W.ail; c.poly([P(a, T.ku), P(a, T.ku * k), P(b, T.ku * k), P(b, T.ku)], false, c.fold); c.poly([P(a, -T.kl), P(a, -T.kl * k), P(b, -T.kl * k), P(b, -T.kl)], false, c.dash);
    c.txt(wx + a + 30, P((a + b) / 2, T.ku * 0.88)[1], `AILERON ${b - a} mm · tape hinge on top`, 3.1); c.txt(wx + a + 40, P((a + b) / 2, -T.kl * 0.85)[1], 'cut away below it', 2.9);
    const [vs, vx] = W.servo; c.rect(wx + vs - 15, fy - vx - 12, 30, 24); c.txt(wx + vs + 18, fy - vx - 2, `SERVO lies on its side, 30 × 24\n(check yours). Arm toward the tail`, 2.9);
    c.dim(wx, P(0, -T.kl)[1], wx + half, P(0, -T.kl)[1], -5, `${half} mm, cut 2`);
    // ribs: less one skin all round
    let x = 30, y = P(0, T.ku)[1] + 30; for (const [s, n, ply] of W.ribs) { const r = T.rib(s), cut = s ? 2 : 1; if (x + r.c > 815) { x = 30; y += 46; } r.parts.forEach((q, i) => c.poly(q.map(([u, v]) => [x + u, y - v]), true, tPart(c, `Rib ${n} · ${s} mm${r.split ? (i ? ', rear' : ', front') : ''}`, cut, !!ply))); if (r.hole) c.circ(x + r.hole[0], y - r.hole[1], r.hole[2]); c.txt(x, y + 16, `Rib ${n} · ${s} mm · cut ${cut}${ply ? ' · 3 mm PLYWOOD' : ''}${r.split ? ' · 2 pieces, the spar runs between' : ''}`, 3); x += r.c + 18; }
    const nx = 600; c.txt(nx, 60, `SPAR: 2 tubes, ${W.tube} mm carbon,\n${W.reach} mm long${W.tube === 8 ? ' (or hardwood dowel)' : ' (carbon only)'}.\nThey meet in the middle. Two plywood\nbraces hold them at ${W.dih}° each side.\n\nDIHEDRAL: lay one half flat, pack\nthe other tip up ${Math.round(2 * half * T.tan)} mm, then glue.\n\nRibs are drawn without the\n5 mm skins: that is right.`, 3.6);
    if (S.winglet) for (let i = 0; i < 2; i++) { c.poly(S.winglet.map(([u, v]) => [nx + 10 + i * 104, 260 - v].map((q, j) => (j ? q : q + u))), true, tPart(c, `Winglet ${i + 1}`)); c.txt(nx + 24 + i * 104, 268, 'glue on, 75° up', 3); }
    return c.out;
  }
  function buildTrainerTail(key) {
    const c = cutHelpers(), T = HXTrainer.craft(key), { S, W } = T, t = S.tail;
    c.stamp(15, 18, `PROJECT-C · ${S.name.toUpperCase()} · TAIL AND PLYWOOD PARTS (1:1)`, '5 mm foam board unless it says plywood. Solid = cut. Red dashed = hinge. Blue dashed = where another part goes.');
    const all = [...T.fin, ...T.rudder, ...T.finTab], x0 = Math.min(...all.map(p => p[0])), y1 = Math.max(...all.map(p => p[1])), F = ([x, y]) => [20 + x - x0, 50 + y1 - y], [tb, ta] = T.finTab;
    const fin = [...T.fin, [tb[0], T.top(tb[0])], tb, ta, [ta[0], T.top(ta[0])]]; c.poly(fin.map(F), true, tPart(c, 'Fin')); c.poly(T.rudder.map(([x, y]) => F([x + 10, y])), true, tPart(c, 'Rudder'));
    c.txt(...F([S.tab[0] + (S.high ? 50 : 18), T.top(x0) + 12]), 'FIN · its tab goes\nthrough the top', 3); c.txt(...F([T.rudder[0][0] + 24, T.rudder[0][1] + 30]), 'RUDDER', 3);
    const hx = 20 + t.half, hy = 50 + y1 - Math.min(...all.map(p => p[1])) + 22, H = ([s, x]) => [hx + s, hy + x - t.le[0]]; c.poly(T.stab.map(H), true, tPart(c, 'Tailplane')); c.poly(T.elev.map(([s, x]) => H([s, x + 6])), true, tPart(c, 'Elevator')); c.txt(hx - 60, hy + 34, `TAILPLANE · ${t.half * 2} mm`, 3.3); c.txt(hx - 60, hy + t.hinge - t.le[0] + 22, 'ELEVATOR · tape hinge on top', 3.1);
    c.ln(...H([0, t.le[0]]), ...H([0, t.hinge]), c.ctr);
    // right column: plywood
    let x = 400, y = 54; const fw = T.firewall; c.rect(x, y, fw.w, fw.h, tPart(c, 'Firewall (plywood)', 1, true)); c.out.push(...mountTemplate('m2212', x + fw.w / 2, y + fw.h / 2 + fw.y).filter(o => o.type !== 'text' && o.type !== 'dim')); c.txt(x, y + fw.h + 6, `FIREWALL ${r1(fw.w)} × ${r1(fw.h)} · 3 mm ply\nmotor's shaft ${r1(fw.h / 2 - fw.y)} mm above the lower edge.\nHold your motor on it before you drill`, 2.9);
    x = 490; for (let i = 0; i < 2; i++) { c.rect(x, 54 + i * 36, 50, 28, tPart(c, `Wing seat ${i + 1} (plywood)`, 1, true)); c.circ(x + 25, 68 + i * 36, 4.2); } c.txt(x, 130, 'WING SEATS · 3 mm ply\nM4 nylon bolt,\nnut glued on', 2.9);
    y = 150; c.rect(400, y, 70, 40, tPart(c, 'Main gear plate (plywood)', 1, true)); for (const d of [15, 55]) for (const e of [14, 26]) c.circ(400 + d, y + e, 2); c.txt(400, y + 46, `MAIN GEAR PLATE · x ${S.gear.main}`, 2.9); c.rect(490, y, 50, 40, tPart(c, 'Nose gear plate (plywood)', 1, true)); c.circ(515, y + 20, 4); c.txt(490, y + 46, `NOSE PLATE · x ${S.gear.nose}`, 2.9);
    const B = T.brace, q = B.half * B.tan; y = 222; for (let i = 0; i < 2; i++) { const o = y + i * 20; c.poly([[400, o], [400 + B.half, o + q], [400 + 2 * B.half, o], [400 + 2 * B.half, o + B.h], [400 + B.half, o + q + B.h], [400, o + B.h]].map(([a, b]) => [a, b]), true, tPart(c, `Spar brace ${i + 1} (plywood)`, 1, true)); } c.txt(400, y + 47, `SPAR BRACES · 3 mm ply · one on each side of the tubes · bends ${W.dih}° each way`, 2.9);
    if (T.strut) for (let i = 0; i < 2; i++) { c.rect(290, 330 + i * 26, T.strut + 20, 18, tPart(c, `Wing strut ${i + 1}`)); c.txt(296, 342 + i * 26, `WING STRUT · ${r1(T.strut + 20)} mm`, 3); }
    return c.out;
  }

  // ----------------------------------------------------------- Dash 8 Q400, 1:20 ---
  // All sizes in mm, x from the tip of the nose. Outlines carry part/cut so the tools can check
  // areas and overlaps (window.__sk.Q400). The fuselage is an octagon, 135 mm across its flats.
  // Outline and stations = js/q400-model.js (x in mm from the nose tip); the wing's 30 % line runs straight.
  const Q400 = {
    span: 1420, len: 1640, dia: 135, foam: 5,
    root: 175, tip: 90, straight: 260, airfoil: '4415',         // level middle to 260 mm, then taper and 2.5° up
    nacelleY: 220, nacelleW: 56, prop: 254, wingX: 653, cg: 48, // cg = mm behind the leading edge in the middle (27 % of the 153 mm mean chord)
    nose: [[25, 62], [60, 92], [110, 120], [170, 135]], cut1: 400, cut2: 1000, tailDia: 40,
    chord(y) { return y <= this.straight ? this.root : this.root - (this.root - this.tip) * (y - this.straight) / (this.span / 2 - this.straight); },
  };
  const Q_T = Math.tan(Math.PI / 8);                            // half a flat = across-flats / 2 × this
  const qPart = (c, part, cut = 1) => ({ ...c.base, part, cut });
  // An octagonal former: across = size over the flats, hole = lightening hole
  function qFormer(c, x, y, across, hole, name, cut, sub) {
    const r = across / 2, k = r * Q_T, cx = x + r, cy = y + r;
    c.poly([[-k, -r], [k, -r], [r, -k], [r, k], [k, r], [-k, r], [-r, k], [-r, -k]].map(([a, b]) => [cx + a, cy + b]), true, qPart(c, name, cut));
    if (hole) c.circ(cx, cy, hole);
    c.ln(cx, y + 2, cx, y + (across - hole) / 2 - 2, c.ctr);
    c.txt(x, y + across + 6, `${name} · cut ${cut}${sub ? `\n${sub}` : ''}`, 3);
  }
  // Left half of the tail cone, unfolded: big octagon -> small one, both tops level (the belly rises)
  function qTailHalf() {
    const oct = (d, x) => { const r = d / 2, z0 = Q400.dia / 2 - r, k = r * Q_T; return [[0, r], [k, r], [r, k], [r, -k], [k, -r], [0, -r]].map(([y, z]) => [x, y, z + z0]); };
    const A = oct(Q400.dia, 0), B = oct(Q400.tailDia, Q400.len - Q400.cut2), dist = (p, q) => Math.hypot(...p.map((v, i) => v - q[i]));
    const fa = [[0, 0]], fb = [[dist(A[0], B[0]), 0]];
    const third = (P, Q, dp, dq) => {                            // the point dp from P and dq from Q, below the line PQ on the page
      const L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), a = (dp * dp - dq * dq + L * L) / (2 * L), h = Math.sqrt(Math.max(0, dp * dp - a * a));
      const ux = (Q[0] - P[0]) / L, uy = (Q[1] - P[1]) / L; return [P[0] + ux * a - uy * h, P[1] + uy * a + ux * h];
    };
    for (let i = 1; i < A.length; i++) { fa.push(third(fa[i - 1], fb[i - 1], dist(A[i - 1], A[i]), dist(B[i - 1], A[i]))); fb.push(third(fa[i], fb[i - 1], dist(A[i], B[i]), dist(B[i - 1], B[i]))); }
    return { fa, fb };
  }

  function buildQ400Body() {
    const c = cutHelpers(), W = Q400.dia * Q_T, half = W * 4;    // half the way round = 4 flats
    c.stamp(20, 22, 'DASH 8 Q400 1:20 · CENTER TUBE, NOSE AND FORMERS (1:1)',
      '5 mm foam board. Solid = cut. Red dashed = score inside, then fold 45°. Blue dashed = opening or part inside. The seams run along the top and the belly.');
    // Center tube, x 400 to 1000
    const mx = 25, my = 60, ml = Q400.cut2 - Q400.cut1, X = x => mx + x - Q400.cut1;
    c.poly([[mx, my], [mx + ml, my], [mx + ml, my + half], [mx, my + half]], true, qPart(c, 'Center tube half', 2));
    for (let i = 0; i < 4; i++) c.ln(mx, my + W * (i + 0.5), mx + ml, my + W * (i + 0.5), c.fold);
    c.txt(mx + 8, my + 52, 'CENTER TUBE, left half · cut 2 (flip the second) · top edge of this drawing = middle of the TOP', 4);
    c.txt(mx + 8, my + half - 8, 'This edge = middle of the BELLY', 3.5);
    c.dim(mx, my + half, mx + ml, my + half, 7, '600 mm · x 400 to 1000');
    // Wing opening, former stations, joints
    c.rect(X(695), my, 90, 20, c.dash); c.txt(X(697), my + 34, 'Opening under the wing', 3);
    c.rect(X(420), my, 200, 20, c.dash); c.txt(X(425), my + 34, 'Battery hatch', 3);
    for (const [x, n] of [[653, 'F3 · wing front edge'], [828, 'F4 · wing rear edge']]) { c.ln(X(x), my, X(x), my + half, c.dash); c.txt(X(x) + 3, my + half - 42, n, 3); }
    c.ln(X(653 + Q400.cg), my + 36, X(653 + Q400.cg), my + half - 40, c.ctr); c.txt(X(653 + Q400.cg) + 3, my + 130, 'BALANCE POINT\nx 701', 3);
    c.txt(X(400) + 4, my + 96, 'JOINT 1\nto the nose (F2 + F2)', 3); c.txt(X(1000) - 52, my + 96, 'JOINT 2\nto the tail cone\n(F5 + F5)', 3);
    // Nose, x 0 to 400: eight petals in front of a straight tube
    const nx = 25, ny = 308, R = Q400.nose, sl = [0]; for (let i = 1; i < R.length; i++) sl.push(sl[i - 1] + Math.hypot(R[i][0] - R[i - 1][0], (R[i][1] - R[i - 1][1]) / 2));
    const p0 = nx + sl[3], end = p0 + Q400.cut1 - R[3][0], wAt = i => R[i][1] * Q_T / 2;
    const pts = [[end, ny]];
    pts.push([p0, ny], ...[2, 1, 0].map(i => [nx + sl[i], ny]), [nx, ny + wAt(0)], ...[1, 2].map(i => [nx + sl[i], ny + wAt(i)]), [p0, ny + W / 2]);
    for (let k = 1; k <= 3; k++) { const m = ny + W * k; pts.push(...[2, 1, 0].map(i => [nx + sl[i], m - wAt(i)]), ...[0, 1, 2].map(i => [nx + sl[i], m + wAt(i)]), [p0, m + W / 2]); }
    pts.push(...[2, 1, 0].map(i => [nx + sl[i], ny + half - wAt(i)]), [nx, ny + half], ...[1, 2].map(i => [nx + sl[i], ny + half]), [p0, ny + half], [end, ny + half]);
    c.poly(pts, true, qPart(c, 'Nose half', 2));
    for (let i = 0; i < 4; i++) c.ln(p0, ny + W * (i + 0.5), end, ny + W * (i + 0.5), c.fold);
    for (const i of [1, 2]) for (let k = 0; k <= 4; k++) c.ln(nx + sl[i], ny + Math.max(0, W * k - wAt(i)), nx + sl[i], ny + Math.min(half, W * k + wAt(i)), c.fold);
    c.ln(p0, ny, p0, ny + half, c.dash);
    c.txt(p0 + 8, ny + 12, 'NOSE, left half · cut 2 (flip the second) · TOP edge', 3.6); c.txt(p0 + 4, ny + 96, 'F1', 3.5); c.txt(end - 46, ny + 96, 'JOINT 1 (F2)', 3);
    c.txt(p0 + 8, ny + half - 8, 'BELLY edge · x 170 to 400 is straight', 3.2);
    c.dim(nx, ny + half, end, ny + half, 7, `${r1(end - nx)} mm unfolded = x 25 to 400`);
    c.txt(nx, ny + half + 24, 'Pull the petals together with tape, then glue. Sand a foam block for the first 25 mm (62 mm across).', 3.4);
    // Formers (across the flats = 135 less two skins)
    const inner = Q400.dia - 2 * Q400.foam;
    qFormer(c, 490, 308, inner, 85, 'F2', 2, 'Joint 1'); qFormer(c, 660, 308, inner, 85, 'F3', 1, 'x 653, wing front edge');
    qFormer(c, 490, 450, inner, 70, 'F1', 1, 'x 170, end of the nose petals'); qFormer(c, 660, 450, inner, 85, 'F4', 1, 'x 828, wing rear edge');
    return c.out;
  }

  function buildQ400Aft() {
    const c = cutHelpers(), { fa, fb } = qTailHalf(), ox = 25, oy = 72;
    c.stamp(20, 22, 'DASH 8 Q400 1:20 · TAIL CONE, FORMERS, BATTERY TRAY, NOSE GEAR (1:1)',
      '5 mm foam board unless it says plywood. Solid = cut. Red dashed = score inside and fold 45°. Blue dashed = where another part goes.');
    const at = ([x, y]) => [ox + x, oy + y];
    c.poly([...fa, ...fb.slice().reverse()].map(at), true, qPart(c, 'Tail cone half', 2));
    for (let i = 1; i < 5; i++) c.ln(...at(fa[i]), ...at(fb[i]), c.fold);
    c.txt(ox + 60, oy + 12, 'TAIL CONE, left half · cut 2 (flip the second) · TOP edge: level with the top of the tube', 4);
    c.txt(ox + 4, oy + 96, 'JOINT 2 (F5)', 3.2); c.txt(ox + 60, oy + 163, 'The belly rises to the tail', 3.4);
    c.dim(...at(fa[0]), ...at(fb[0]), -6, '640 mm · x 1000 to 1640');
    c.ln(ox + 400, oy + 3, ox + 560, oy + 3, c.dash); c.txt(ox + 424, oy + 26, 'Fin slot, x 1400 to 1560', 3);
    c.rect(ox + 362, oy, 34, 14, c.dash); c.txt(ox + 345, oy + 36, 'Servo arms, x 1362 to 1396', 3);
    c.rect(ox + 350, oy + 58, 58, 32, c.dash); c.txt(ox + 353, oy + 76, 'Servo hatch (one side)', 3);
    const f6 = 340 / 640; c.ln(...at(fa[1]).map((v, i) => v + (fb[1][i] - fa[1][i]) * f6), ...at(fa[4]).map((v, i) => v + (fb[4][i] - fa[4][i]) * f6), c.dash); c.txt(ox + 327, oy + 76, 'F6', 3.5);
    const inner = Q400.dia - 2 * Q400.foam, mid = Q400.dia - (Q400.dia - Q400.tailDia) * f6 - 2 * Q400.foam;
    qFormer(c, 700, 60, inner, 85, 'F5', 2, 'Joint 2');
    qFormer(c, 700, 215, mid, 40, 'F6', 1, 'x 1340, in front of\nthe two tail servos');
    qFormer(c, 790, 215, Q400.tailDia - 10, 0, 'F7', 1, 'tail end');
    // Trays, wing seats (plywood), nose gear plate (plywood)
    c.poly([[25, 330], [385, 330], [385, 394], [25, 394]], true, qPart(c, 'Battery tray', 1)); c.txt(150, 346, 'BATTERY TRAY · cut 1 · x 285 to 645, through the hole of F2', 3.4);
    c.txt(150, 356, 'start with the battery at the rear end (middle at x 575); slide it to balance', 3); c.txt(150, 366, 'top face 23 mm below the middle of the tube', 3);
    for (const x of [50, 110, 170, 230, 290, 345]) for (const y of [334, 386]) c.rect(x, y, 22, 4, c.base); c.txt(50, 364, 'strap slots', 3);
    c.poly([[405, 330], [573, 330], [573, 414], [405, 414]], true, qPart(c, 'FC tray', 1)); c.txt(412, 346, 'FC TRAY · cut 1 · x 656 to 824, between F3 and F4\nfront: flight controller (at the balance point)\nrear: receiver. Power module, radio and GPS go\nbehind F4 (x 850 to 880)', 3.4);
    for (let i = 0; i < 2; i++) { const x = 595 + i * 66; c.poly([[x, 340], [x + 50, 340], [x + 50, 380], [x, 380]], true, { ...qPart(c, `Wing seat ${i + 1} (plywood)`, 1), ply: true }); c.circ(x + 25, 360, 5); }
    c.txt(595, 392, 'WING SEATS · 3 mm plywood · inside the top flat,\nbehind F3 and in front of F4; M4 nylon bolt,\nnut glued below', 3);
    c.poly([[25, 440], [105, 440], [105, 490], [25, 490]], true, { ...qPart(c, 'Nose gear plate (plywood)', 1), ply: true }); c.circ(60, 465, 4); for (const y of [453, 477]) c.circ(88, y, 2);
    c.txt(25, 500, 'NOSE GEAR PLATE · 3 mm plywood\non the belly inside, x 110 to 190;\nservo behind the leg, x 185', 3);
    // Joint collars: bridge the two straight joints outside
    c.poly([[140, 440], [364, 440], [364, 480], [140, 480]], true, qPart(c, 'Joint collar half (thin card)', 4)); for (let i = 0; i < 4; i++) c.ln(140 + Q400.dia * Q_T * (i + 0.5), 440, 140 + Q400.dia * Q_T * (i + 0.5), 480, c.fold);
    c.txt(140, 490, 'JOINT COLLAR half · cut 4 · thin card, not foam: outside over joints 1 and 2', 3);
    c.txt(400, 446, 'ORDER\n1  Formers square into each section\n2  F2 to F2 and F5 to F5, two bamboo pins each, sight along the top edge\n3  Collars over the joints\n4  Fin slot last, with the tailplane level to the wing', 3.6);
    return c.out;
  }

  function buildQ400Wing() {
    const c = cutHelpers(), q = Q400, hs = q.span / 2, wx = 40, wy = 62;
    c.stamp(20, 22, 'DASH 8 Q400 1:20 · 1420 MM WING, ONE HALF, AND RIBS (1:1)',
      'Cut every skin twice (flip the second). Score and fold along the leading edge. The middle is level and straight; the outer panel tapers and rises 2.5°.');
    // the curved surfaces are longer than the chord: measure them on the airfoil
    const P = nacaPoints(1000, q.airfoil, 80), mid = P.reduce((b, p, i) => (p[0] < P[b][0] ? i : b), 0);
    const arc = (a, b) => { let t = 0; for (let i = a + 1; i <= b; i++) t += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return t / 1000; };
    const ku = arc(0, mid), kl = arc(mid, P.length - 1), fy = wy + q.root * kl;
    // Middle panel (half of it): x = mm from the middle of the wing
    const y0 = fy - q.root * kl, y9 = fy + q.root * ku;
    c.poly([[wx, y0], [wx + q.straight, y0], [wx + q.straight, y9], [wx, y9]], true, qPart(c, 'Wing middle half skin', 2));
    c.ln(wx, fy, wx + q.straight, fy, c.fold);
    // Outer panel: its leading edge is swept, so on the flat sheet the chord lines lean by the same angle
    const run = hs - q.straight, back = 0.3 * (q.root - q.tip), L = Math.hypot(run, back), sn = back / L, ox = wx + q.straight + 14;
    const at = (y, k) => { const ch = q.chord(y), t = (y - q.straight) / run * L; return [ox + t + ch * Math.abs(k) * sn, fy + ch * (k > 0 ? k * ku : k * kl)]; };   // k = -1 bottom rear edge .. 0 leading edge .. 1 top rear edge
    c.poly([at(q.straight, 0), at(q.straight, 1), at(hs, 1), at(hs, 0), at(hs, -1), at(q.straight, -1)], true, qPart(c, 'Wing outer skin', 2));
    c.ln(...at(q.straight, 0), ...at(hs, 0), c.fold);
    for (const s of [-1, 1]) { c.ln(wx, fy + s * 55, wx + q.straight, fy + s * 55, c.dash); c.ln(...at(q.straight, s * 0.37), ...at(500, s * 0.39), c.dash); }
    c.txt(wx + 8, y0 + 10, 'BOTTOM SKIN', 4, true); c.txt(wx + 8, y9 - 6, 'TOP SKIN', 4, true); c.txt(ox + 20, y0 + 14, 'BOTTOM SKIN', 4, true); c.txt(ox + 20, y9 - 14, 'TOP SKIN', 4, true);
    c.txt(wx + 8, fy - 4, 'LEADING EDGE FOLD', 3.5); c.txt(ox + 20, fy - 4, 'LEADING EDGE FOLD', 3.5);
    c.txt(wx + 90, fy + 62, 'Middle spar 52 mm behind the leading edge', 3); c.txt(ox + 30, fy + 76, 'Outer spar beside it, out to 500 mm', 3);
    c.ln(wx + 34, fy - q.cg - 8, wx + 34, fy - q.cg + 8, c.ctr); c.ln(wx + 24, fy - q.cg, wx + 44, fy - q.cg, c.ctr); c.txt(wx + 46, fy - q.cg + 6, `BALANCE POINT, ${q.cg} mm`, 3.2, true);
    c.ln(wx + q.dia / 2, y0, wx + q.dia / 2, fy - 62, c.dash); c.txt(wx + q.dia / 2 + 3, y0 + 24, 'Body side', 3);
    c.rect(wx + q.nacelleY - q.nacelleW / 2, y0, q.nacelleW, q.root * kl, c.dash); c.txt(wx + 195, fy - 80, 'Nacelle', 3);
    c.dim(wx, y0, wx + q.straight, y0, -6, '260 mm · middle panel'); c.dim(...at(q.straight, -1), ...at(hs, -1), -8, 'outer panel, 450 mm of span');
    c.dim(wx, y0, wx, fy, 12, ''); c.dim(wx, fy, wx, y9, 12, '');
    // Aileron: 27 % of the chord, 470 to 682 mm from the middle; the bottom skin ends at the hinge
    const ya = 470, yb = 682;
    c.poly([at(ya, 1), at(ya, 0.73), at(yb, 0.73), at(yb, 1)], false, c.fold); c.poly([at(ya, -1), at(ya, -0.73), at(yb, -0.73), at(yb, -1)], false, c.dash);
    c.txt(ox + 236, at(560, 0.73)[1] + 19, 'AILERON 212 mm · tape hinge on top', 3.2); c.txt(ox + 250, at(560, -0.85)[1] + 3, 'cut away below it', 3);
    const [svx, svy] = at(570, -0.5); c.rect(svx - 11.5, svy - 6, 23, 12.5); c.txt(svx - 48, svy + 14, 'Servo 23 × 12.5, 570 mm out', 3);
    // Ribs: the airfoil less one skin all round, with the spar holes
    const rib = (x0, oy, ch, name, cut, ply, holes = []) => {
      const pts = nacaPoints(ch, q.airfoil, 60), m = pts.reduce((b, p, i) => (p[0] < pts[b][0] ? i : b), 0);
      const up = pts.slice(0, m + 1).reverse(), lo = pts.slice(m), on = (a, x) => { let i = 1; while (i < a.length - 1 && a[i][0] < x) i++; const [p, r] = [a[i - 1], a[i]]; return p[1] + (r[1] - p[1]) * (x - p[0]) / Math.max(1e-6, r[0] - p[0]); };
      const U = [], D = []; for (let x = 5; x <= ch - 4; x += 3) { const u = on(up, x) + q.foam, d = on(lo, x) - q.foam; if (d - u > 1.5) { U.push([x0 + x, oy + u]); D.push([x0 + x, oy + d]); } }
      c.poly([...U, ...D.reverse()], true, { ...qPart(c, name, cut), ply });
      for (const [x, d] of holes) c.circ(x0 + x, oy + (on(up, x) + on(lo, x)) / 2, d);
      c.txt(x0, oy + 17, `${name} · cut ${cut}${ply ? ' · 3 mm PLYWOOD' : ''}`, 3);
    };
    const y1 = y9 + 34, r2 = y1 + 40;
    rib(40, y1, 175, 'Rib A · middle, body sides', 3, false, [[52.5, 10]]); rib(235, y1, 175, 'Rib B · nacelle sides, 195 and 245 mm', 4, true, [[52.5, 10], [63, 8]]); rib(430, y1, q.chord(265), 'Rib C · 265 mm', 2, false, [[62, 8]]); rib(620, y1, q.chord(380), 'Rib D · 380 mm', 2, false, [[56, 8]]);
    rib(40, r2, q.chord(500), 'Rib E · 500 mm: the outer spar ends here', 2, false); rib(190, r2, q.tip, 'Rib F · tip', 2, false);
    c.txt(300, r2 - 6, 'Ribs are drawn without the 5 mm skins. Middle spar 520 mm long, 10 mm carbon tube (or a 12 mm wooden dowel: drill 12).\nTwo outer spars 310 mm, 8 mm, from 190 to 500 mm out: beside the middle one through both ribs B, glued and bound with thread.\nPack the outer panel up 20 mm at the tip while the joint at 260 mm dries: that is the 2.5°.', 3.2);
    return c.out;
  }

  function buildQ400Tail() {
    const c = cutHelpers();
    c.stamp(20, 22, 'DASH 8 Q400 1:20 · T-TAIL, FIN, NACELLES AND PLYWOOD FIREWALLS (1:1)',
      '5 mm foam board unless it says plywood. Solid = cut. Red dashed = hinge or score. Blue dashed = where another part goes.');
    // Tailplane 460 mm, chord 100 -> 76 with the elevator
    const tx = 262, ty = 66;
    c.poly([[tx, ty], [tx + 230, ty + 20], [tx + 230, ty + 96], [tx, ty + 100], [tx - 230, ty + 96], [tx - 230, ty + 20]], true, qPart(c, 'Tailplane + elevator', 1));
    c.ln(tx - 230, ty + 68, tx + 230, ty + 68, c.fold); c.ln(tx, ty, tx, ty + 68, c.ctr); c.rect(tx - 7.5, ty + 4, 15, 62, c.dash);
    c.txt(tx - 205, ty + 52, 'TAILPLANE · cut 1 · on top of the fin', 3.4); c.txt(tx - 205, ty + 86, 'ELEVATOR · one piece · tape hinge', 3.4);
    c.dim(tx - 230, ty + 96, tx + 230, ty + 96, 12, '460 mm'); c.txt(tx + 12, ty + 40, 'fin below', 3);
    // Fin + rudder skin: x from the nose, y above the top of the tail cone (216 mm high), and a tab into the cone
    const fx = 34, fy = 424, F = (x, y) => [fx + x - 1260, fy - y];
    c.poly([F(1260, 0), F(1305, 8), F(1372, 35), F(1498, 216), F(1640, 216), F(1622, 0), F(1560, 0), F(1560, -12), F(1402, -12), F(1402, 0)], true, qPart(c, 'Fin + rudder skin', 2));
    c.ln(...F(1562, 0), ...F(1598, 216), c.fold); c.ln(...F(1395, 4), ...F(1556, 214), c.dash);
    c.txt(...F(1432, 24), 'FIN + RUDDER · cut 2\nglue over the core', 3.4); c.txt(...F(1580, 60), 'rudder', 3); c.txt(...F(1414, 90), 'elevator\npushrod\ninside', 3);
    c.dim(...F(1640, 0), ...F(1640, 216), 10, '216 mm'); c.txt(...F(1410, -9), 'tab through the slot, x 1402 to 1560', 2.8);
    // Fin core: a frame between the two skins, open in the middle for the pushrod
    const kx = 452, K = (x, y) => [kx + x - 1352, fy - y];
    c.poly([K(1352, 4), K(1378, 35), K(1503, 216), K(1594, 216), K(1558, 0), K(1545, 0), K(1578, 203), K(1511, 203), K(1392, 31), K(1369, 4)], true, qPart(c, 'Fin core frame', 1));
    c.txt(...K(1470, 80), 'FIN CORE · cut 1\nkeep this open:\nthe pushrod runs here', 3.2); c.txt(kx, fy + 9, 'Bamboo stick 3 mm along the front edge', 3);
    // Nacelle: side (4), bottom (2), top (2). x from the nose, y above the ground
    const nx = 34, ny = 458, N = (x, y) => [nx + x - 545, ny + 205 - y];
    c.poly([N(545, 205), N(650, 205), N(656, 190), N(830, 190), N(965, 188), N(965, 180), N(910, 160), N(830, 146), N(740, 142), N(610, 142), N(545, 160)], true, qPart(c, 'Nacelle side', 4));
    c.ln(...N(588, 202), ...N(588, 151), c.dash); c.txt(...N(591, 176), 'firewall', 3); c.ln(...N(765, 187), ...N(765, 146), c.dash); c.txt(...N(768, 166), 'gear rib', 3);
    c.txt(...N(660, 181), 'the wing sits on this edge', 3); c.txt(...N(620, 150), 'NACELLE SIDE · cut 4 (flip two)', 3.4); c.dim(...N(545, 142), ...N(965, 142), 5, '420 mm');
    c.poly([[nx, 540], [nx + 383, 540], [nx + 383, 586], [nx, 586]], true, qPart(c, 'Nacelle bottom', 2)); for (const d of [23, 153, 243, 324]) c.ln(nx + d, 540, nx + d, 586, c.fold);
    c.txt(nx + 28, 552, 'NACELLE BOTTOM · cut 2\nbetween the sides, from the firewall back', 3.4); c.rect(nx + 162, 556, 20, 14, c.dash); c.txt(nx + 186, 565, 'wheel leg', 3);
    c.poly([[475, 540], [540, 540], [540, 586], [475, 586]], true, qPart(c, 'Nacelle top', 2)); c.txt(479, 552, 'NACELLE TOP\ncut 2 · lifts off:\nthe ESC is below', 3);
    // Plywood: firewalls 46 x 46, gear ribs
    for (let i = 0; i < 2; i++) {
      const x = 530 + i * 75; c.poly([[x, 66], [x + 46, 66], [x + 46, 112], [x, 112]], true, { ...qPart(c, `Firewall ${i ? 'right' : 'left'} (plywood)`, 1), ply: true });
      c.out.push(...mountTemplate('m2212', x + 23, 86).filter(o => o.type !== 'text' && o.type !== 'dim'));
      c.txt(x, 119, `FIREWALL ${i ? 'right' : 'left'}\n3 mm plywood\nthis edge down`, 3);
      const g = 690 + i * 70; c.poly([[g, 66], [g + 46, 66], [g + 46, 106], [g, 106]], true, { ...qPart(c, `Gear rib ${i + 1} (plywood)`, 1), ply: true });
      for (const yy of [72, 84, 96]) for (const xx of [19, 27]) c.circ(g + xx, yy, 2);
    }
    c.txt(690, 119, 'GEAR RIBS · 3 mm plywood · sew the 3 mm\nwire leg on through the small holes, glue', 3);
    c.txt(530, 146, 'Motor holes: cross 16 / 19 mm for the A2212. Hold the motor against the drawing first.\nBoth motors point straight ahead: the two propeller discs lie in one plane.\nESC: foam tape + zip tie, in the air stream, so you can change it.\nLeave the front and the rear end of the nacelle open: the air cools motor and ESC.', 3.4);
    return c.out;
  }

  function buildHwPack() {
    const c = cutHelpers();
    c.stamp(15, 16, 'PROJECTS C AND Q400 · MOTOR DRILL PATTERNS, SERVO POCKETS & CONTROL HORNS (A4 1:1)',
      'Print at 100 % on standard A4/Letter. The firewall itself is on your plane\'s own plan; trace the horns onto rigid plastic.');
    // drill patterns only: the plywood's outline is on each plane's own plan
    c.out.push(...mountTemplate('m2212', 50, 82)); c.out.push(...mountTemplate('m22xx', 132, 79));

    // 4x Control horns (22 mm arm, 3 adjustment clevis holes Ø 1.4 mm)
    for (let i = 0; i < 4; i++) {
      const hx = 195 + (i % 2) * 44, hy = 52 + Math.floor(i / 2) * 42;
      c.poly([[hx, hy + 26], [hx + 16, hy + 26], [hx + 14, hy + 22], [hx + 18, hy + 4], [hx + 11, hy + 2], [hx + 4, hy + 22]]);
      for (let h = 0; h < 3; h++) c.circ(hx + 13 + h * 1.5, hy + 7 + h * 4, 1.4);
      c.txt(hx, hy + 34, `Horn #${i + 1}`, 2.8);
    }
    // 4x SG90 Micro servo cutouts (22.8 × 12.4 mm + mounting screw pilot crosses)
    for (let i = 0; i < 4; i++) {
      const sx = 20 + i * 44, sy = 152;
      c.rect(sx, sy, 23, 12.5);
      c.cross(sx - 3.5, sy + 6.25, 2); c.cross(sx + 26.5, sy + 6.25, 2);
      c.txt(sx - 4, sy + 20, `SG90 #${i + 1}`, 3);
    }
    c.dim(20, 152, 43, 152, -7, '23×12.5 mm');
    return c.out;
  }

  async function insertCutPlan() {
    const v = await UI.prompt({
      title: 'Cutting plans (1:1 true scale)',
      message: 'Creates a full-size drawing at true scale (mm). Use Download → PDF on A4/Letter sheets (tiled) to print any A1 sheet on a home printer.',
      fields: [
        { key: 'id', label: 'Sheet', type: 'segmented', value: 'c172-fuse', options: Object.entries(CUT_PLANS).map(([k, p]) => ({ value: k, label: p.label })) },
      ],
      submitText: 'Open cut plan',
    });
    if (!v) return;
    const plan = CUT_PLANS[v.id];
    const existing = state.list.find(s => s.template === v.id || s.name === plan.label);
    const s = existing || makeSketch(plan.label, v.id);
    if (!existing) state.list.unshift(s);
    switchTo(s);
    UI.toast(`${plan.label} ready · Download → Tiled PDF (A4/Letter) to print at 100%`, 5000);
  }

  // Picture to trace over (shrunk to keep storage small)
  $('insertImg').onclick = () => $('imgFile').click();
  $('imgFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    let url;
    try {
      url = URL.createObjectURL(f); const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('not an image')); img.src = url; });
      const max = 1600, k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const href = c.toDataURL('image/jpeg', 0.82);
      const [pw, ph] = pageSize(), w = Math.min(pw - 20, ph - 20) * c.width / Math.max(c.width, c.height), h = w * c.height / c.width;
      remember(); add({ type: 'image', href, x: r1((pw - w) / 2), y: r1((ph - h) / 2), w: r1(w), h: r1(h), opacity: 0.6, stroke: 'ink', width: 0.5, dash: 'solid', fill: 'none' });
      UI.toast('Picture added · resize it, then Lock it to trace over', 4000);
    } catch (err) { UI.toast(`Couldn't add the picture: ${err.message}`, 4000); }
    finally { if (url) URL.revokeObjectURL(url); }
  };

  // =====================================================================
  // Panels
  // =====================================================================
  function renderTools() {
    const box = $('tools'); box.textContent = '';
    for (const [t, label, key] of TOOLS) {
      const b = el('button', 'tool-btn'); b.type = 'button'; b.dataset.tool = t; b.title = `${label} (${key})`;
      b.append(el('b', null, label), el('small', null, key));
      b.setAttribute('aria-pressed', String(t === tool)); b.onclick = () => setTool(t); box.appendChild(b);
    }
    const af = el('button', 'tool-btn wide'); af.type = 'button'; af.append(el('b', null, 'Airfoil rib…'), el('small', null, 'NACA')); af.onclick = insertAirfoil; box.appendChild(af);
    const mt = el('button', 'tool-btn wide'); mt.type = 'button'; mt.append(el('b', null, 'Mounting holes…'), el('small', null, 'FC / motor')); mt.onclick = insertMount; box.appendChild(mt);
    const cp = el('button', 'tool-btn wide'); cp.type = 'button'; cp.append(el('b', null, 'Cut plans…'), el('small', null, 'C172 / DA-40 / Q400')); cp.onclick = insertCutPlan; box.appendChild(cp);
  }
  function seg(container, label, options, current, onPick, swatch = false) {
    const wrap = el('div', 'prop-row'); if (label) wrap.appendChild(el('span', 'prop-label', label));
    const s = el('div', 'seg wrap');
    for (const [v, text] of options) {
      const b = el('button', 'seg-btn' + (swatch ? ' sw' : ''), swatch ? '' : text); b.type = 'button';
      if (swatch) { b.style.setProperty('--sw', v === 'ink' ? 'linear-gradient(135deg,#fff 50%,#111 50%)' : v === 'none' ? 'repeating-linear-gradient(45deg,#333 0 3px,#0e0f13 3px 6px)' : v); b.title = text; b.setAttribute('aria-label', text); }
      b.setAttribute('aria-pressed', String(v === current)); b.onclick = () => onPick(v); s.appendChild(b);
    }
    wrap.appendChild(s); container.appendChild(wrap);
  }
  // Apply a style change to the selection (or to the defaults when nothing is selected)
  function setStyle(key, v) {
    const objs = [...sel].map(byId).filter(Boolean);
    if (objs.length) { remember(); for (const o of objs) o[key] = v; changed(); }
    else { style[key] = v; renderProps(); }
  }
  function renderProps() {
    const box = $('props'); box.textContent = '';
    const objs = [...sel].map(byId).filter(Boolean), o = objs[0], src = o || style;
    const head = el('div', 'dz-card-head');
    head.appendChild(el('h3', null, objs.length > 1 ? `${objs.length} selected` : o ? ({ path: 'Freehand', line: 'Line', arrow: 'Arrow', rect: 'Rectangle', ellipse: 'Ellipse', poly: 'Polyline', dim: 'Dimension', text: 'Text', image: 'Picture' }[o.type]) : 'Style for new shapes'));
    if (o) { const b = bbox(o); head.appendChild(el('span', 'pill', `${fmtLen(b.w)} × ${fmtLen(b.h)}`)); }
    box.appendChild(head);
    seg(box, 'Color', COLORS, src.stroke, v => setStyle('stroke', v), true);
    if (!o || o.type !== 'image') {
      seg(box, 'Line width', WIDTHS.map(w => [w, `${w}`]), src.width, v => setStyle('width', v));
      seg(box, 'Line style', [['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted'], ['centre', 'Center']], src.dash || 'solid', v => setStyle('dash', v));
    }
    if (!o || ['rect', 'ellipse', 'poly'].includes(o.type)) seg(box, 'Fill', [['none', 'None'], ...COLORS], src.fill || 'none', v => setStyle('fill', v), true);
    if (o && (o.type === 'line' || o.type === 'arrow')) seg(box, 'Arrowheads', [['none', 'None'], ['end', 'End'], ['both', 'Both']],
      o.type === 'arrow' && o.arrowStart ? 'both' : o.type === 'arrow' || o.arrowEnd ? (o.arrowStart ? 'both' : 'end') : 'none',
      v => { remember(); o.type = v === 'none' ? 'line' : 'arrow'; o.arrowStart = v === 'both'; o.arrowEnd = false; changed(); });
    if (o && o.type === 'image') {
      seg(box, 'See-through', [[0.3, '30%'], [0.6, '60%'], [1, 'Solid']], o.opacity ?? 0.6, v => { remember(); o.opacity = v; changed(); });
    }
    if (o && o.type === 'text') { const b = el('button', 'set-row'); b.type = 'button'; b.append(el('span', 'set-label', 'Text'), el('span', 'set-value', o.text.split('\n')[0]), el('span', 'set-chev', '›')); b.onclick = () => editText(o); box.appendChild(b); }
    if (o && o.type === 'dim') { const b = el('button', 'set-row'); b.type = 'button'; b.append(el('span', 'set-label', 'Label & offset'), el('span', 'set-value', o.label || fmtLen(Math.hypot(o.x2 - o.x1, o.y2 - o.y1))), el('span', 'set-chev', '›')); b.onclick = () => editDim(o); box.appendChild(b); }
    if (objs.length) {
      const r = el('div', 'btn-row');
      const mk = (t, fn, cls = '') => { const b = el('button', 'btn ' + cls, t); b.type = 'button'; b.onclick = fn; r.appendChild(b); };
      mk('Duplicate', duplicate); mk('To front', () => reorder(1)); mk('To back', () => reorder(-1));
      mk(objs.every(q => q.locked) ? 'Unlock' : 'Lock', () => { remember(); const lock = !objs.every(q => q.locked); objs.forEach(q => { q.locked = lock; }); changed(); UI.toast(lock ? 'Locked: it stays put while you trace over it' : 'Unlocked'); });
      mk('Delete', deleteSel, 'danger');
      box.appendChild(r);
    } else {
      const ib = el('button', 'info-btn', 'i'); ib.type = 'button';
      ib.setAttribute('aria-label', 'Sketch tips & shortcuts');
      ib.dataset.infoTitle = 'Sketch tips & shortcuts';
      ib.dataset.infoBody = 'Everything is in millimeters and prints at true size. Hold Shift for straight angles and squares; hold Alt to place freely. Double-tap text or a dimension to edit it. Keys: Ctrl+C/V copy · Ctrl+D duplicate · Del delete · Ctrl+Z undo · arrows nudge · Space+drag pans.';
      head.appendChild(ib);
      if (sk.objs.some(q => q.locked)) { const b = el('button', 'btn', 'Unlock all'); b.type = 'button'; b.onclick = () => { remember(); sk.objs.forEach(q => { q.locked = false; }); changed(); }; box.appendChild(b); }
    }
  }
  function renderPage() {
    const box = $('pageCtl'); box.textContent = '';
    seg(box, 'Paper', Object.keys(PAGES).map(k => [k, k]), sk.page.size, v => { sk.page.size = v; changed(); fit(); });
    seg(box, 'Orientation', [['landscape', 'Landscape'], ['portrait', 'Portrait']], sk.page.orient, v => { sk.page.orient = v; changed(); fit(); });
    seg(box, 'Snap step', [[1, '1 mm'], [5, '5 mm'], [10, '10 mm']], sk.snap, v => { sk.snap = v; renderPage(); save(); });
    seg(box, 'Show sizes in', [['mm', 'mm'], ['cm', 'cm']], sk.units, v => { sk.units = v; changed(); });
    seg(box, 'Look', [['blueprint', 'Blueprint'], ['paper', 'Paper']], root.classList.contains('paper') ? 'paper' : 'blueprint', v => { root.classList.toggle('paper', v === 'paper'); renderPage(); });
  }
  function renderTitle() {
    $('dzName').textContent = sk.name;
    const [pw, ph] = pageSize();
    $('dzSub').textContent = `Sketch · ${sk.page.size} ${sk.page.orient} (${pw}×${ph} mm) · ${sk.objs.length} shapes`;
    document.title = `Hangar-X · ${sk.name}`;
  }
  function changed() { drawPage(); render(); renderPage(); renderTitle(); save(); }

  // =====================================================================
  // Edit actions
  // =====================================================================
  function duplicate() {
    const objs = [...sel].map(byId).filter(Boolean); if (!objs.length) return;
    remember(); sel.clear();
    for (const o of objs) { const c = JSON.parse(JSON.stringify(o)); c.id = uid('o'); c.locked = false; moveObj(c, 5, 5); sk.objs.push(c); sel.add(c.id); }
    changed();
  }
  function deleteSel() {
    if (!sel.size) return; remember();
    sk.objs = sk.objs.filter(o => !sel.has(o.id)); sel.clear(); changed(); UI.toast('Deleted · Ctrl+Z to undo');
  }
  function reorder(dir) {
    remember();
    const picked = sk.objs.filter(o => sel.has(o.id)), rest = sk.objs.filter(o => !sel.has(o.id));
    sk.objs = dir > 0 ? [...rest, ...picked] : [...picked, ...rest]; changed();
  }
  $('undoBtn').onclick = undo; $('redoBtn').onclick = redo;
  const tgl = (id, fn) => { $(id).onclick = () => { const on = $(id).getAttribute('aria-pressed') !== 'true'; $(id).setAttribute('aria-pressed', String(on)); fn(on); }; };
  tgl('tSnap', on => { snapOn = on; });
  tgl('tGrid', on => { showGrid = on; drawPage(); });
  $('zoomIn').onclick = () => { zoomAt(0.8, vb.x + vb.w / 2, vb.y + vb.h / 2); drawSelection(); };
  $('zoomOut').onclick = () => { zoomAt(1.25, vb.x + vb.w / 2, vb.y + vb.h / 2); drawSelection(); };
  $('zoomFit').onclick = () => { fit(); drawSelection(); };

  let spaceDown = false;
  addEventListener('keydown', e => {
    if (document.body.classList.contains('modal-open') || /INPUT|TEXTAREA/.test(e.target?.tagName || '')) return;
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (k === ' ') { spaceDown = true; root.style.cursor = 'grab'; e.preventDefault(); return; }
    if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && k === 'y') { e.preventDefault(); redo(); return; }
    if (mod && k === 'd') { e.preventDefault(); duplicate(); return; }
    if (mod && k === 'c') { const objs = [...sel].map(byId).filter(Boolean); if (objs.length) { clipboard = JSON.stringify(objs); UI.toast(`Copied ${objs.length}`); } return; }
    if (mod && k === 'v') { if (!clipboard) return; remember(); sel.clear(); for (const o of JSON.parse(clipboard)) { o.id = uid('o'); moveObj(o, 10, 10); sk.objs.push(o); sel.add(o.id); } clipboard = JSON.stringify([...sel].map(byId).filter(Boolean)); changed(); return; }
    if (mod && k === 'a') { e.preventDefault(); sk.objs.forEach(o => { if (!o.locked) sel.add(o.id); }); drawSelection(); return; }
    if (k === 'delete' || k === 'backspace') { if (sel.size) { e.preventDefault(); deleteSel(); } return; }
    if (k === 'escape') { if (poly) finishPoly(); else { sel.clear(); drawSelection(); } return; }
    if (k === 'enter' && poly) { finishPoly(); return; }
    if (k === 'f' && !mod) { fit(); drawSelection(); return; }
    if (k.startsWith('arrow') && sel.size) {
      e.preventDefault(); const st = e.shiftKey ? 10 : 1; remember();
      const [dx, dy] = { arrowleft: [-st, 0], arrowright: [st, 0], arrowup: [0, -st], arrowdown: [0, st] }[k];
      for (const id of sel) { const o = byId(id); if (o && !o.locked) moveObj(o, dx, dy); } changed(); return;
    }
    const t = TOOLS.find(([, , key]) => key.toLowerCase() === k); if (t && !mod) setTool(t[0]);
  });
  addEventListener('keyup', e => { if (e.key === ' ') { spaceDown = false; root.style.cursor = ''; setTool(tool); } });

  // =====================================================================
  // Sketch management
  // =====================================================================
  function switchTo(s) { sk = s; state.currentId = s.id; sel.clear(); history.length = future.length = 0; changed(); fit(); }
  $('newSk').onclick = async () => {
    const v = await UI.prompt({ title: 'New sketch', fields: [
      { key: 'name', label: 'Name', type: 'text', value: '', maxlength: 40, placeholder: 'e.g. Wing plan v1' },
      { key: 't', label: 'Start with', type: 'segmented', value: 'blank', options: [
        { value: 'blank', label: 'Blank page' },
        { value: 'rib', label: 'Wing rib (NACA 2412)' },
        ...Object.entries(CUT_PLANS).map(([k, p]) => ({ value: k, label: p.label })),
      ] } ],
      submitText: 'Create', validate: v => !v.name && !CUT_PLANS[v.t] && 'Give it a name' });
    if (!v) return;
    const s = makeSketch(v.name || CUT_PLANS[v.t]?.label || 'Sketch', v.t); state.list.unshift(s); switchTo(s); UI.toast(`${s.name} created`);
  };
  $('openSk').onclick = async () => {
    const v = await UI.prompt({ title: 'Open sketch', fields: [
      { key: 'id', label: `Your sketches (${state.list.length})`, type: 'segmented', value: sk.id, options: state.list.map(s => ({ value: s.id, label: s.name })) } ],
      submitText: 'Open', actions: [{ label: 'Import a sketch file…', onClick: () => $('importFile').click() }] });
    if (v) switchTo(state.list.find(s => s.id === v.id));
  };
  $('dupSk').onclick = () => { const c = JSON.parse(JSON.stringify(sk)); c.id = uid('k'); c.name = `${sk.name} copy`; c.created = Date.now(); state.list.unshift(c); switchTo(c); UI.toast('Duplicated'); };
  $('delSk').onclick = async () => {
    const ok = await UI.confirm({ title: `Delete “${sk.name}”?`, message: 'This removes the sketch. Download it first if you want a copy.', confirmText: 'Delete', danger: true });
    if (!ok) return;
    state.list = state.list.filter(s => s.id !== sk.id); if (!state.list.length) state.list.push(makeSketch('New sketch'));
    switchTo(state.list[0]); UI.toast('Deleted');
  };
  $('dzName').onclick = async () => {
    const v = await UI.prompt({ title: 'Rename sketch', fields: [{ key: 'n', label: 'Name', type: 'text', value: sk.name, maxlength: 40 }], validate: v => !v.n && 'Enter a name' });
    if (v) { sk.name = v.n; renderTitle(); save(); }
  };

  // Import: accept only known shapes with numeric geometry; pictures must be data: images
  const num = v => Number.isFinite(v);
  const okPts = p => Array.isArray(p) && p.length >= 2 && p.length <= 20000 && p.every(q => Array.isArray(q) && q.length === 2 && q.every(num));
  const colour = c => c === 'ink' || c === 'none' || /^#[0-9a-f]{6}$/i.test(c);
  function cleanObj(o) {
    if (!o || typeof o !== 'object') return null;
    const base = { id: uid('o'), stroke: colour(o.stroke) && o.stroke !== 'none' ? o.stroke : 'ink', width: num(o.width) ? Math.min(10, Math.max(0.05, o.width)) : 0.5,
      dash: DASHES.hasOwnProperty(o.dash) ? o.dash : 'solid', fill: colour(o.fill) ? o.fill : 'none', locked: !!o.locked, ...(num(o.opacity) ? { opacity: Math.min(1, Math.max(0, o.opacity)) } : {}) };
    switch (o.type) {
      case 'path': case 'poly': return okPts(o.pts) ? { ...base, type: o.type, pts: o.pts, closed: !!o.closed } : null;
      case 'line': case 'arrow': case 'dim': return [o.x1, o.y1, o.x2, o.y2].every(num) ? { ...base, type: o.type, x1: o.x1, y1: o.y1, x2: o.x2, y2: o.y2, arrowStart: !!o.arrowStart,
        ...(o.type === 'dim' ? { off: num(o.off) ? o.off : 8, size: num(o.size) ? o.size : 3.5, label: String(o.label || '').slice(0, 40) } : {}) } : null;
      case 'rect': case 'ellipse': return [o.x, o.y, o.w, o.h].every(num) ? { ...base, type: o.type, x: Math.min(o.x, o.x + o.w), y: Math.min(o.y, o.y + o.h), w: Math.abs(o.w), h: Math.abs(o.h), r: num(o.r) ? o.r : 0 } : null;
      case 'text': return [o.x, o.y].every(num) ? { ...base, type: 'text', x: o.x, y: o.y, text: String(o.text || '').slice(0, 500), size: num(o.size) ? o.size : 6, bold: !!o.bold } : null;
      case 'image': return [o.x, o.y, o.w, o.h].every(num) && typeof o.href === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(o.href) ? { ...base, type: 'image', x: Math.min(o.x, o.x + o.w), y: Math.min(o.y, o.y + o.h), w: Math.abs(o.w), h: Math.abs(o.h), href: o.href } : null;
      default: return null;
    }
  }
  $('importFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const data = JSON.parse(await f.text()), s = data && data.sketch ? data.sketch : data;
      if (!s || typeof s.name !== 'string' || !Array.isArray(s.objs)) throw new Error('not a Hangar-X sketch file');
      const objs = s.objs.map(cleanObj).filter(Boolean);
      const copy = { id: uid('k'), name: s.name.slice(0, 40), created: Date.now(), page: { size: PAGES[s.page?.size] ? s.page.size : 'A4', orient: s.page?.orient === 'portrait' ? 'portrait' : 'landscape' },
        units: s.units === 'cm' ? 'cm' : 'mm', snap: [1, 5, 10].includes(s.snap) ? s.snap : 5, objs };
      state.list.unshift(copy); switchTo(copy);
      UI.toast(`Imported “${copy.name}”` + (objs.length < s.objs.length ? ` · skipped ${s.objs.length - objs.length} unknown shapes` : ''));
    } catch (err) { UI.toast(`Import failed: ${err.message}`, 4000); }
  };

  // =====================================================================
  // Downloads: PDF (true scale), PNG, SVG, sketch file
  // =====================================================================
  const safeName = () => sk.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'sketch';
  function saveBlob(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
  function pageSVG(withGrid) {
    const keep = new Set(sel); sel.clear(); render();
    const [pw, ph] = pageSize(), c = root.cloneNode(true);
    keep.forEach(id => sel.add(id)); render();
    c.setAttribute('class', 'paper'); c.setAttribute('viewBox', `0 0 ${pw} ${ph}`); c.setAttribute('width', `${pw}mm`); c.setAttribute('height', `${ph}mm`);
    c.querySelectorAll('[data-layer="overlay"] > *, .hit, .page-edge').forEach(n => n.remove());
    if (!withGrid) c.querySelectorAll('[data-grid]').forEach(n => n.remove());
    return new XMLSerializer().serializeToString(c);
  }
  function toPNG(dpi = 200, grid) {
    return new Promise((res, rej) => {
      const [pw, ph] = pageSize(), px = v => Math.round(v / 25.4 * dpi), img = new Image();
      const url = URL.createObjectURL(new Blob([pageSVG(grid)], { type: 'image/svg+xml' }));
      img.onload = () => { const c = document.createElement('canvas'); c.width = px(pw); c.height = px(ph); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); c.toBlob(b => b ? res(b) : rej(new Error('could not create PNG')), 'image/png'); };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('could not draw the page')); };
      img.src = url;
    });
  }
  function printPDF(grid) {
    const [pw, ph] = pageSize();
    UI.printHTML(`<!DOCTYPE html><html><head><title>${safeName()}</title><style>@page{size:${pw}mm ${ph}mm;margin:0}html,body{margin:0}svg{display:block}</style></head><body>${pageSVG(grid)}</body></html>`);
  }
  // Big page on small paper: tiles of the drawing at true scale. Each sheet shows
  // a little of its neighbours in its margin; cut along the dashed line on one
  // sheet, lay it over the next and line up the round cross marks, then tape.
  const SHEETS = { A4: [210, 297], Letter: [215.9, 279.4] };
  function tilePlan(sheet) {
    const [pw, ph] = pageSize(), m = 10, [a, b] = SHEETS[sheet] || SHEETS.A4;
    const opt = [[a, b], [b, a]].map(([sw, sh]) => { const uw = sw - 2 * m, uh = sh - 2 * m, cols = Math.ceil(pw / uw - 1e-6), rows = Math.ceil(ph / uh - 1e-6); return { sw, sh, uw, uh, cols, rows, n: cols * rows, m }; });
    return opt[0].n <= opt[1].n ? opt[0] : opt[1];
  }
  function tiledHTML(grid, sheet) {
    const [pw, ph] = pageSize(), t = tilePlan(sheet), inner = new DOMParser().parseFromString(pageSVG(grid), 'image/svg+xml').documentElement;
    inner.setAttribute('x', 0); inner.setAttribute('y', 0); inner.setAttribute('width', pw); inner.setAttribute('height', ph);
    const art = new XMLSerializer().serializeToString(inner);
    const cross = (x, y) => `<circle cx="${x}" cy="${y}" r="2.5" fill="none" stroke="#000" stroke-width="0.2"/><path d="M${x - 5} ${y}H${x + 5}M${x} ${y - 5}V${y + 5}" stroke="#000" stroke-width="0.2"/>`;
    let pages = '';
    for (let r = 0; r < t.rows; r++) for (let c = 0; c < t.cols; c++) {
      const x0 = c * t.uw, y0 = r * t.uh, x1 = Math.min(pw, x0 + t.uw), y1 = Math.min(ph, y0 + t.uh), fs = 3.2;
      const marks = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => cross(x, y)).join('');
      const name = `Sheet ${r + 1}.${c + 1}`;
      pages += `<svg xmlns="http://www.w3.org/2000/svg" width="${t.sw}mm" height="${t.sh}mm" viewBox="${x0 - t.m} ${y0 - t.m} ${t.sw} ${t.sh}">${art}` +
        `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="none" stroke="#000" stroke-width="0.2" stroke-dasharray="2 1.5"/>${marks}` +
        `<text x="${x0}" y="${y0 - 3}" font-size="${fs}" font-family="sans-serif">${name} · row ${r + 1}/${t.rows}, column ${c + 1}/${t.cols} · ${sk.name.replace(/[<&>]/g, '')}</text>` +
        `<path d="M${x0} ${y1 + 5}h50" stroke="#000" stroke-width="0.3"/><path d="M${x0} ${y1 + 3.5}v3M${x0 + 50} ${y1 + 3.5}v3" stroke="#000" stroke-width="0.3"/>` +
        `<text x="${x0 + 53}" y="${y1 + 6}" font-size="${fs}" font-family="sans-serif">50 mm: measure this to check the scale</text></svg>`;
    }
    return { html: `<!DOCTYPE html><html><head><title>${safeName()}-tiled</title><style>@page{size:${t.sw}mm ${t.sh}mm;margin:0}html,body{margin:0}svg{display:block;break-after:page;page-break-after:always}svg svg{break-after:auto}</style></head><body>${pages}</body></html>`, t };
  }

  // DXF (R12, mm) for laser cutters / CNC / CAD: outlines only. Text, sizes
  // (dimensions) and pictures are left out; the page's top-left becomes (0, height).
  function toDXF() {
    const [, ph] = pageSize(), L = [], f = v => (+v).toFixed(3), Y = y => ph - y;
    const ent = (type, pairs) => { L.push('0', type, '8', '0'); for (const [c, v] of pairs) L.push(String(c), String(v)); };
    const poly = (pts, closed) => { if (pts.length < 2) return; ent('POLYLINE', [[66, 1], [70, closed ? 1 : 0], [10, f(0)], [20, f(0)], [30, f(0)]]);
      for (const [x, y] of pts) ent('VERTEX', [[10, f(x)], [20, f(Y(y))], [30, f(0)]]); L.push('0', 'SEQEND', '8', '0'); };
    let n = 0, skipped = 0;
    for (const o of sk.objs) {
      switch (o.type) {
        case 'line': case 'arrow': ent('LINE', [[10, f(o.x1)], [20, f(Y(o.y1))], [30, f(0)], [11, f(o.x2)], [21, f(Y(o.y2))], [31, f(0)]]); n++; break;
        case 'path': poly(o.pts, false); n++; break;
        case 'poly': poly(o.pts, !!o.closed); n++; break;
        case 'rect': {
          const r = Math.min(o.r || 0, o.w / 2, o.h / 2), pts = [];
          if (r > 0.05) { const cs = [[o.x + o.w - r, o.y + r, -90], [o.x + o.w - r, o.y + o.h - r, 0], [o.x + r, o.y + o.h - r, 90], [o.x + r, o.y + r, 180]];
            for (const [cx, cy, a0] of cs) for (let i = 0; i <= 6; i++) { const a = (a0 + i * 15) * Math.PI / 180; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } }
          else pts.push([o.x, o.y], [o.x + o.w, o.y], [o.x + o.w, o.y + o.h], [o.x, o.y + o.h]);
          poly(pts, true); n++; break;
        }
        case 'ellipse': {
          const cx = o.x + o.w / 2, cy = o.y + o.h / 2, rx = Math.abs(o.w / 2), ry = Math.abs(o.h / 2);
          if (Math.abs(rx - ry) < 1e-3) ent('CIRCLE', [[10, f(cx)], [20, f(Y(cy))], [30, f(0)], [40, f(rx)]]);
          else { const pts = []; for (let i = 0; i < 72; i++) { const a = i / 72 * 2 * Math.PI; pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); } poly(pts, true); }
          n++; break;
        }
        default: skipped++;
      }
    }
    const head = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES'];
    return { text: [...head, ...L, '0', 'ENDSEC', '0', 'EOF'].join('\r\n') + '\r\n', n, skipped };
  }

  $('download').onclick = async () => {
    const [pw, ph] = pageSize();
    const v = await UI.prompt({ title: 'Download', message: `“${sk.name}” · ${sk.page.size} ${sk.page.orient}, ${pw}×${ph} mm, true scale`, fields: [
      { key: 'f', label: 'Format', type: 'segmented', value: 'pdf', options: [{ value: 'pdf', label: 'PDF (print, true size)' }, { value: 'tile', label: 'PDF on A4 sheets (tiled)' }, { value: 'tileL', label: 'PDF on Letter sheets (tiled)' }, { value: 'dxf', label: 'DXF (laser / CNC)' }, { value: 'png', label: 'Picture (PNG)' }, { value: 'svg', label: 'Vector (SVG)' }, { value: 'hxk', label: 'Sketch file' }] },
      { key: 'g', label: 'Grid', type: 'segmented', value: false, options: [{ value: false, label: 'No grid' }, { value: true, label: 'With grid' }] } ], submitText: 'Download' });
    if (!v) return;
    try {
      if (v.f === 'pdf') { printPDF(v.g); UI.toast('Choose “Save as PDF”, and print at 100% / Actual size so sizes stay true', 5500); }
      else if (v.f === 'tile' || v.f === 'tileL') { const { html, t } = tiledHTML(v.g, v.f === 'tile' ? 'A4' : 'Letter'); UI.printHTML(html);
        UI.toast(`${t.n} sheet${t.n > 1 ? 's' : ''} (${t.rows} × ${t.cols}). Print at 100 %, cut on the dashed line, line up the round marks, tape`, 7000); }
      else if (v.f === 'dxf') { const d = toDXF(); if (!d.n) return UI.toast('Nothing to cut: DXF keeps lines and shapes only', 4000);
        saveBlob(new Blob([d.text], { type: 'application/dxf' }), `${safeName()}.dxf`); UI.toast(`DXF downloaded: ${d.n} outline${d.n > 1 ? 's' : ''} in mm${d.skipped ? ` (${d.skipped} text/size/picture left out)` : ''}`, 5000); }
      else if (v.f === 'png') { saveBlob(await toPNG(200, v.g), `${safeName()}.png`); UI.toast('Picture downloaded (200 dpi)'); }
      else if (v.f === 'svg') { saveBlob(new Blob([pageSVG(v.g)], { type: 'image/svg+xml' }), `${safeName()}.svg`); UI.toast('SVG downloaded (true size in mm)'); }
      else { saveBlob(new Blob([JSON.stringify({ app: 'hangar-x', kind: 'sketch', version: 1, exported: new Date().toISOString(), sketch: sk })], { type: 'application/json' }), `${safeName()}.hxk`); UI.toast('Sketch file downloaded'); }
    } catch (e) { UI.toast(`Download failed: ${e.message}`, 4000); }
  };

  // =====================================================================
  // Start
  // =====================================================================
  const reqTpl = new URLSearchParams(location.search).get('template');
  if (reqTpl && CUT_PLANS[reqTpl]) {
    let found = state.list.find(s => (s.template === reqTpl && (s.planVer || 1) === (CUT_PLANS[reqTpl].ver || 1)) || s.name === CUT_PLANS[reqTpl].label)   // an older drawing of the same plan is kept, but not opened;
    if (!found) { found = makeSketch(CUT_PLANS[reqTpl].label, reqTpl); state.list.unshift(found); }
    sk = found; state.currentId = found.id;
  }
  renderTools(); setTool('select'); changed(); applyVB();
  window.__sk = { get sk() { return sk; }, setTool, pageSVG, toPNG, render: changed, nacaPoints, mountTemplate, tilePlan, tiledHTML, toDXF, CUT_PLANS, Q400, makeSketch, switchTo };   // for testing
})();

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
  const COLORS = [['ink', 'Ink (black on paper)'], ['#f1ab15', 'Yellow'], ['#e53935', 'Red'], ['#2f6fd0', 'Blue'], ['#2fa05a', 'Green'], ['#38b6d8', 'Cyan'], ['#8e6bd6', 'Purple'], ['#8d8f98', 'Grey']];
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
  function makeSketch(name, template = 'blank') {
    const s = { id: uid('k'), name, created: Date.now(), page: { size: 'A4', orient: 'landscape' }, units: 'mm', snap: 5, objs: [] };
    if (template === 'rib') s.objs = ribTemplate(170, '2412');
    return s;
  }
  if (!state || !Array.isArray(state.list) || !state.list.length) { const f = makeSketch('My first sketch'); state = { list: [f], currentId: f.id }; }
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
  const toPage = e => { const p = root.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(root.getScreenCTM().inverse()); };
  let fitted = false;
  new ResizeObserver(() => { if (!fitted) { fit(); fitted = true; } else { const r = root.getBoundingClientRect(); vb.h = vb.w * r.height / Math.max(1, r.width); applyVB(); } }).observe(root);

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
      case 'path': case 'poly': { const xs = o.pts.map(p => p[0]), ys = o.pts.map(p => p[1]); return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; }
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
    const note = `${m.label}\nHoles Ø${m.hole} mm${m.centre ? ` · centre Ø${m.centre} (dashed)` : ''}` +
      `\nPrint at 100 %, check with a ruler,\ntape on, centre-punch the crosses.${key && key.startsWith('m') ? '\nCheck against your motor first.' : ''}`;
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

  // Picture to trace over (shrunk to keep storage small)
  $('insertImg').onclick = () => $('imgFile').click();
  $('imgFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const url = URL.createObjectURL(f), img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('not an image')); img.src = url; });
      const max = 1600, k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      const href = c.toDataURL('image/jpeg', 0.82);
      const [pw, ph] = pageSize(), w = Math.min(pw - 20, ph - 20) * c.width / Math.max(c.width, c.height), h = w * c.height / c.width;
      remember(); add({ type: 'image', href, x: r1((pw - w) / 2), y: r1((ph - h) / 2), w: r1(w), h: r1(h), opacity: 0.6, stroke: 'ink', width: 0.5, dash: 'solid', fill: 'none' });
      UI.toast('Picture added · resize it, then Lock it to trace over', 4000);
    } catch (err) { UI.toast(`Couldn't add the picture: ${err.message}`, 4000); }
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
    seg(box, 'Colour', COLORS, src.stroke, v => setStyle('stroke', v), true);
    if (!o || o.type !== 'image') {
      seg(box, 'Line width', WIDTHS.map(w => [w, `${w}`]), src.width, v => setStyle('width', v));
      seg(box, 'Line style', [['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted'], ['centre', 'Centre']], src.dash || 'solid', v => setStyle('dash', v));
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
      box.appendChild(el('p', 'hint', 'Pick a tool on the left. These styles apply to new shapes; select a shape to change it.'));
      const tips = el('ul', 'tips');
      for (const t of ['Everything is in millimetres and prints at true size.', 'Hold Shift for straight angles and squares; hold Alt to place freely.',
        'Double-tap text or a dimension to edit it.', 'Keys: Ctrl+C/V copy · Ctrl+D duplicate · Del delete · Ctrl+Z undo · arrows nudge · Space+drag pans'])
        tips.appendChild(el('li', null, t));
      box.appendChild(tips);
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
    if (document.body.classList.contains('modal-open') || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (k === ' ') { spaceDown = true; root.style.cursor = 'grab'; e.preventDefault(); return; }
    if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && k === 'y') { e.preventDefault(); redo(); return; }
    if (mod && k === 'd') { e.preventDefault(); duplicate(); return; }
    if (mod && k === 'c') { const objs = [...sel].map(byId).filter(Boolean); if (objs.length) { clipboard = JSON.stringify(objs); UI.toast(`Copied ${objs.length}`); } return; }
    if (mod && k === 'v') { if (!clipboard) return; remember(); sel.clear(); for (const o of JSON.parse(clipboard)) { o.id = uid('o'); moveObj(o, 10, 10); sk.objs.push(o); sel.add(o.id); } clipboard = JSON.stringify([...sel].map(byId)); changed(); return; }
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
      { key: 't', label: 'Start with', type: 'segmented', value: 'blank', options: [{ value: 'blank', label: 'Blank page' }, { value: 'rib', label: 'Wing rib (NACA 2412)' }] } ],
      submitText: 'Create', validate: v => !v.name && 'Give it a name' });
    if (!v) return;
    const s = makeSketch(v.name, v.t); state.list.unshift(s); switchTo(s); UI.toast(`${s.name} created`);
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
  const okPts = p => Array.isArray(p) && p.length <= 20000 && p.every(q => Array.isArray(q) && q.length === 2 && q.every(num));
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
      img.onload = () => { const c = document.createElement('canvas'); c.width = px(pw); c.height = px(ph); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); c.toBlob(res, 'image/png'); };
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
  renderTools(); setTool('select'); changed(); applyVB();
  window.__sk = { get sk() { return sk; }, setTool, pageSVG, toPNG, render: changed, nacaPoints, mountTemplate, tilePlan, tiledHTML, toDXF };   // for testing
})();

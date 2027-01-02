// Schematic editor: place parts with named pins, wire them, annotate, export.
// The sheet is SVG (A4 landscape), so downloads are sharp at any size.
import { LIBRARY, shapeOf, pinWorld, WIRE_TYPES, SCHEMATIC_TEMPLATES, newId, wiringNets, checkWiring } from './schematic-parts.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const G = 10;                                    // px per grid unit
const SHEET = { w: 148, h: 105 };                // A4 landscape in grid units
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const svg = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (parent) parent.appendChild(e); return e; };
const txt = (parent, x, y, s, attrs = {}) => { const t = svg('text', { x, y, ...attrs }, parent); t.textContent = s; return t; };
const today = () => new Date().toISOString().slice(0, 10);

// =====================================================================
// Storage
// =====================================================================
const KEY = 'hangarx.schematics';
let state;
try { state = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { state = null; }
// Sheets made from a template that no longer exists (e.g. the removed alternative-radio sheets) go;
// a part kind no longer in the library is dropped with its wires, so old saves still open.
if (state && Array.isArray(state.list)) {
  state.list = state.list.filter(x => x && (!x.template || SCHEMATIC_TEMPLATES[x.template] || x.template === 'blank' || !x.example));
  for (const x of state.list) if (Array.isArray(x.parts)) {
    const gone = new Set(x.parts.filter(p => !p || !LIBRARY[p.kind]).map(p => p?.id));
    if (gone.size) { x.parts = x.parts.filter(p => p && LIBRARY[p.kind]); x.wires = (x.wires || []).filter(w => !gone.has(w?.a?.part) && !gone.has(w?.b?.part)); }
  }
  if (!state.list.some(x => x.id === state.currentId)) state.currentId = state.list[0]?.id;
}
const EXAMPLE_VER = 12;   // 12: fingerprint sensor and tag reader (TX); 11: 470 ohm / 1k at every stick pot end (TX); 10: PPM divider only on the FC sheet (receiver sends 5 V PPM), bind note; 9: alternative-radio sheets removed; 8: stick wiper pull-downs (TX), telemetry diode + 470 uF (RX); 7: GND / 3V3 / 5V symbols, clean routing
function makeSchematic(name, template) {
  const t = SCHEMATIC_TEMPLATES[template].build();
  return { id: newId('s'), name, template, created: Date.now(), templateVer: EXAMPLE_VER, dirty: false,
           parts: t.parts, wires: t.wires, texts: [], shapes: [], meta: { date: today(), ...t.meta }, notes: t.notes };
}
if (!state || !Array.isArray(state.list) || !state.list.length) {
  const first = makeSchematic('YMFC-AL quadcopter', 'ymfc');
  state = { list: [first], currentId: first.id };
}
let sch = state.list.find(s => s.id === state.currentId) || state.list[0];
// Example-project links (project.html): ?example=<template> opens that example, creating it once.
let staleExample = null;
{
  const ex = new URLSearchParams(location.search).get('example');
  if (ex && SCHEMATIC_TEMPLATES[ex]) {
    let s = state.list.find(x => x.example === ex);
    if (!s) { s = makeSchematic(SCHEMATIC_TEMPLATES[ex].label, ex); s.example = ex; state.list.unshift(s); }
    else if ((s.templateVer || 0) < EXAMPLE_VER) {
      if (s.templateVer && !s.dirty) {
        const fresh = makeSchematic(SCHEMATIC_TEMPLATES[ex].label, ex);
        Object.assign(s, { parts: fresh.parts, wires: fresh.wires, texts: [], shapes: [], meta: fresh.meta, notes: fresh.notes, templateVer: EXAMPLE_VER, dirty: false });
      } else staleExample = ex;
    }
    sch = s; state.currentId = s.id;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
    window.history.replaceState(null, '', location.pathname);   // window.: this file has its own undo "history"
  }
}
let saveTimer = 0;
const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { saveTimer = 0; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { UI.toast(`Couldn't save: ${e.message}`, 4000); } }, 250); };
// Leaving the page (another tab, closing, the phone switching apps) right after
// an edit: save now instead of losing the last change to the short save delay.
const flushSave = () => { if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* full: the toast already said so */ } } };
addEventListener('pagehide', flushSave);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSave(); });


const history = [], future = [];
const snap = () => JSON.stringify({ parts: sch.parts, wires: sch.wires, texts: sch.texts, shapes: sch.shapes });
const restore = s => Object.assign(sch, JSON.parse(s));
function remember() { sch.dirty = true; history.push(snap()); if (history.length > 100) history.shift(); future.length = 0; }
function undo() { if (!history.length) return UI.toast('Nothing to undo'); future.push(snap()); restore(history.pop()); sel = null; changed(); }
function redo() { if (!future.length) return UI.toast('Nothing to redo'); history.push(snap()); restore(future.pop()); sel = null; changed(); }

// =====================================================================
// Sheet setup: layers, pan & zoom
// =====================================================================
const root = $('sheet');
const style = svg('style', {}, root);
style.textContent = `
  .sheet-bg{fill:#0e1015} .grid-line{stroke:#1b1e26;stroke-width:1} .frame{fill:none;stroke:rgba(241,171,21,.55);stroke-width:1.6}
  .ink{fill:#f3f4f8} .ink-dim{fill:#b4bac8} .stroke{stroke:#e4e7f0} .body{fill:#1a1d26;stroke:#e4e7f0;stroke-width:1.6}
  .pin-stub{stroke:#cfd5e3;stroke-width:1.4} .pin-dot{fill:#0e1015;stroke:#f1ab15;stroke-width:1.2} .nc{fill:none;stroke:#8a919e;stroke-width:1.5;stroke-linecap:round} .rail-name{font:700 10px ui-monospace,Menlo,Consolas,monospace}
  .lbl{font:600 11px ui-monospace,Menlo,Consolas,monospace} .ttl{font:700 13px system-ui,sans-serif;fill:#ffd27a} .pin-name{font:600 8.5px ui-monospace,Menlo,monospace}
  .note{font:500 11px system-ui,sans-serif} .wire{fill:none;stroke-linejoin:round;stroke-linecap:round} .junction{fill:#f1ab15}
  .user-text{font:600 14px system-ui,sans-serif} .shape{fill:none;stroke:#f1ab15;stroke-width:1.6}
  .tb-line{stroke:rgba(241,171,21,.55);stroke-width:1.2;fill:none}
  .cat-boards .body{fill:#12223a;stroke:#4da3ff;stroke-width:1.9} .cat-boards .ttl{fill:#84c5ff}
  .cat-sensors .body{fill:#1d1736;stroke:#a78bfa;stroke-width:1.7} .cat-sensors .ttl{fill:#c7b8ff}
  .cat-displays .body{fill:#0f2530;stroke:#38bdf8;stroke-width:1.8} .cat-displays .ttl{fill:#7dd3fc}
  .cat-wireless .body{fill:#0f281f;stroke:#34d399;stroke-width:1.8} .cat-wireless .ttl{fill:#6ee7b7}
  .cat-rcflight .body{fill:#142230;stroke:#60a5fa;stroke-width:1.7} .cat-rcflight .ttl{fill:#93c5fd}
  .cat-input .body{fill:#13252a;stroke:#60a5fa;stroke-width:1.7} .cat-input .ttl{fill:#93c5fd}
  .cat-power .body{fill:#2b1714;stroke:#f87171;stroke-width:1.8} .cat-power .ttl{fill:#fca5a5}
  .cat-motors .body{fill:#261f10;stroke:#f1ab15;stroke-width:1.9} .cat-motors .ttl{fill:#ffd27a}
  .cat-passives .body{fill:#231e14;stroke:#fbbf24;stroke-width:1.6} .cat-passives .pin-stub{stroke:#fbbf24} .cat-passives .lbl{fill:#fde68a}
  .cat-custom .body{fill:#162432;stroke:#38bdf8;stroke-width:1.8} .cat-custom .ttl{fill:#7dd3fc}
  .w-ground{stroke:#cfd5e3} .w-motor{stroke:#9ca3b4}
  svg.paper .sheet-bg{fill:#fbf8ef} svg.paper .grid-line{stroke:#ede7d5;stroke-width:0.8} svg.paper .grid-line.major{stroke:#ddd4ba;stroke-width:1.1} svg.paper .frame{stroke:#1f2937;stroke-width:1.8}
  svg.paper .ink{fill:#111827} svg.paper .ink-dim{fill:#374151} svg.paper .stroke{stroke:#1f2937} svg.paper .body{fill:#fbf8ef;stroke:#1f2937;stroke-width:1.6}
  svg.paper .ttl{fill:#111827} svg.paper .pin-stub{stroke:#1f2937} svg.paper .pin-dot{fill:#fbf8ef;stroke:#1f2937} svg.paper .nc{stroke:#6b7280} svg.paper .junction{fill:#111827} svg.paper .shape{stroke:#b45309} svg.paper .tb-line{stroke:#1f2937}
  svg.paper .cat-boards .body{fill:#eef4ff;stroke:#1d4ed8} svg.paper .cat-sensors .body{fill:#f4f0ff;stroke:#6d28d9} svg.paper .cat-displays .body{fill:#ecf8ff;stroke:#0284c7}
  svg.paper .cat-wireless .body{fill:#ebfbf4;stroke:#047857} svg.paper .cat-rcflight .body{fill:#eff6ff;stroke:#2563eb} svg.paper .cat-input .body{fill:#eef6ff;stroke:#2563eb}
  svg.paper .cat-power .body{fill:#fef1f1;stroke:#b91c1c} svg.paper .cat-motors .body{fill:#fef8e8;stroke:#b45309}
  svg.paper .cat-passives .body{fill:#fbf8ef;stroke:#1f2937} svg.paper .cat-passives .pin-stub{stroke:#1f2937} svg.paper .cat-passives .lbl{fill:#111827}
  svg.paper .cat-custom .body{fill:#eef8ff;stroke:#0369a1}
  svg.paper .w-power{stroke:#c81e1e} svg.paper .w-ground{stroke:#111827} svg.paper .w-signal{stroke:#b45309} svg.paper .w-sda{stroke:#6d28d9}
  svg.paper .w-scl{stroke:#0369a1} svg.paper .w-sense{stroke:#be185d} svg.paper .w-motor{stroke:#4b5563} svg.paper .w-data{stroke:#047857}
  .hit{fill:transparent;stroke:transparent;cursor:pointer} .sel-outline{fill:none;stroke:#f1ab15;stroke-width:1.5;stroke-dasharray:5 3}
  .pin-hit{fill:transparent;cursor:crosshair} .pin-hot{fill:#f1ab15;stroke:#f1ab15} .wire-sel{stroke:#f1ab15 !important;filter:drop-shadow(0 0 3px #f1ab15)}
`;
const L = {};
for (const name of ['bg', 'frame', 'shapes', 'wires', 'parts', 'texts', 'overlay']) L[name] = svg('g', { 'data-layer': name }, root);

let vb = { x: -40, y: -40, w: SHEET.w * G + 80, h: SHEET.h * G + 80 };
const applyVB = () => root.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
function fit() {
  const r = root.getBoundingClientRect(), pad = 30, sw = SHEET.w * G, sh = SHEET.h * G;
  // (160 px for the tool bars; on a very short screen keep at least half the height)
  const scale = Math.max(sw / Math.max(1, r.width - pad * 2), sh / Math.max(r.height * 0.5, r.height - 160, 1));
  vb = { w: r.width * scale, h: r.height * scale }; vb.x = sw / 2 - vb.w / 2; vb.y = sh / 2 - vb.h / 2 + 10 * scale;
  applyVB();
}
function zoomAt(f, cx, cy) {
  const nw = Math.min(6000, Math.max(120, vb.w * f)), k = nw / vb.w;
  vb.x = cx - (cx - vb.x) * k; vb.y = cy - (cy - vb.y) * k; vb.w = nw; vb.h *= k; applyVB();
}
function toSheet(e) {          // client -> sheet px
  const p = root.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
  const ctm = root.getScreenCTM();
  return ctm ? p.matrixTransform(ctm.inverse()) : p;
}
new ResizeObserver(() => {
  const r = root.getBoundingClientRect();
  if (!r.width || !r.height) return;
  if (!fitted) { fit(); fitted = true; } else { vb.h = vb.w * r.height / r.width; applyVB(); }
}).observe(root);
let fitted = false;

// =====================================================================
// Drawing
// =====================================================================
function drawBackground() {
  L.bg.textContent = '';
  svg('rect', { class: 'sheet-bg', x: 0, y: 0, width: SHEET.w * G, height: SHEET.h * G, rx: 2 }, L.bg);
  const grid = svg('g', {}, L.bg);
  for (let x = 2; x < SHEET.w; x += 2) svg('line', { class: x % 10 === 0 ? 'grid-line major' : 'grid-line', x1: x * G, y1: 0, x2: x * G, y2: SHEET.h * G }, grid);
  for (let y = 2; y < SHEET.h; y += 2) svg('line', { class: y % 10 === 0 ? 'grid-line major' : 'grid-line', x1: 0, y1: y * G, x2: SHEET.w * G, y2: y * G }, grid);
}

function drawFrame() {
  const f = L.frame; f.textContent = '';
  svg('rect', { class: 'frame', x: 6, y: 6, width: SHEET.w * G - 12, height: SHEET.h * G - 12 }, f);
  // Legend (top-left), like the old schematic
  const lg = svg('g', { transform: 'translate(20 20)' }, f);
  svg('rect', { class: 'tb-line', x: 0, y: 0, width: 300, height: 192 }, lg);
  txt(lg, 14, 20, 'Crossing, not joined', { class: 'note ink-dim' }); txt(lg, 160, 20, 'Connected (dot)', { class: 'note ink-dim' });
  svg('line', { class: 'pin-stub', x1: 20, y1: 50, x2: 100, y2: 50 }, lg); svg('line', { class: 'pin-stub', x1: 60, y1: 30, x2: 60, y2: 70 }, lg);
  svg('line', { class: 'pin-stub', x1: 170, y1: 50, x2: 250, y2: 50 }, lg); svg('line', { class: 'pin-stub', x1: 210, y1: 30, x2: 210, y2: 70 }, lg);
  svg('circle', { class: 'junction', cx: 210, cy: 50, r: 3.5 }, lg);
  svg('line', { class: 'wire', x1: 14, y1: 88, x2: 80, y2: 88, stroke: '#888', 'stroke-width': 1.6 }, lg); txt(lg, 88, 92, 'Low current wiring', { class: 'note ink-dim' });
  svg('line', { class: 'wire', x1: 14, y1: 108, x2: 80, y2: 108, stroke: '#888', 'stroke-width': 3.6 }, lg); txt(lg, 88, 112, 'High current wiring', { class: 'note ink-dim' });
  svg('line', { class: 'pin-stub', x1: 14, y1: 128, x2: 74, y2: 128 }, lg); ncMark(lg, 80, 128); txt(lg, 88, 132, 'Pin not used (nothing connected)', { class: 'note ink-dim' });
  railSymbol(lg, 'GND', 44, 140, 'd', WIRE_TYPES.ground.color); txt(lg, 88, 158, 'GND: every ⏚ is connected together', { class: 'note ink-dim' });
  railSymbol(lg, '3V3', 30, 176, 'r', WIRE_TYPES.power.color, 14); txt(lg, 88, 180, '3V3 / 5V: same name = connected', { class: 'note ink-dim' });
  // Wire colour key
  const keys = Object.entries(WIRE_TYPES), kx = 320;
  keys.forEach(([k, t], i) => {
    const y = 26 + i * 12;
    svg('line', { class: `wire w-${k}`, x1: kx, y1: y, x2: kx + 22, y2: y, stroke: t.color, 'stroke-width': 2.4 }, f);
    txt(f, kx + 28, y + 3.5, t.label, { class: 'pin-name ink-dim' });
  });
  // Title block (bottom-right)
  const m = sch.meta, tw = 380, th = 90, tx = SHEET.w * G - tw - 20, ty = SHEET.h * G - th - 20;
  const tb = svg('g', { transform: `translate(${tx} ${ty})` }, f);
  svg('rect', { class: 'tb-line', x: 0, y: 0, width: tw, height: th }, tb);
  svg('line', { class: 'tb-line', x1: 0, y1: 30, x2: tw, y2: 30 }, tb); svg('line', { class: 'tb-line', x1: 0, y1: 60, x2: tw, y2: 60 }, tb);
  svg('line', { class: 'tb-line', x1: 190, y1: 30, x2: 190, y2: th }, tb);
  txt(tb, 10, 21, `Project: ${m.project || ''}`, { class: 'ttl ink' });
  txt(tb, 10, 51, `Name: ${m.title || ''}`, { class: 'note ink' }); txt(tb, 200, 51, `Drawn: ${m.author || ''}`, { class: 'note ink' });
  txt(tb, 10, 81, `Date: ${m.date || ''}`, { class: 'note ink' }); txt(tb, 200, 81, m.page || '', { class: 'note ink' });
  txt(tb, tw, th + 14, 'Hangar-X', { class: 'pin-name ink-dim', 'text-anchor': 'end' });
  // Notes (bottom-left)
  (sch.notes || []).slice(0, 8).forEach((n, i) => txt(f, 24, SHEET.h * G - 24 - ((sch.notes.length > 8 ? 8 : sch.notes.length) - 1 - i) * 16, n, { class: 'note ink-dim' }));
}

const isTwoPin = kind => !!LIBRARY[kind]?.symbol;

// Text that stays upright even when its part is rotated
function upright(node, rot) {
  if (!rot) return node;
  const x = +node.getAttribute('x'), y = +node.getAttribute('y'), prev = node.getAttribute('transform') || '';
  node.setAttribute('transform', `${prev} rotate(${-rot} ${x} ${y - 4})`.trim());
  return node;
}

// "Not connected on purpose": a small × at the tip of a pin no wire uses.
function ncMark(g, x, y) {
  const d = 4;
  svg('path', { class: 'nc', d: `M${x - d} ${y - d} L${x + d} ${y + d} M${x - d} ${y + d} L${x + d} ${y - d}` }, g);
}
// A supply net drawn as a symbol at the pin (Hangar-X sheets, wire.net): a short
// lead out of the pin, then the ground sign or a flag with the rail's name.
const DIRV = { r: [1, 0], l: [-1, 0], u: [0, -1], d: [0, 1] };
function railSymbol(g, name, x, y, dir, color, lead = 16) {
  const [ux, uy] = DIRV[dir], px = -uy, py = ux;        // along the lead / across it
  const ex = x + ux * lead, ey = y + uy * lead;
  const st = { stroke: color, 'stroke-width': 2, 'stroke-linecap': 'round', fill: 'none' };
  svg('line', { ...st, class: 'rail-lead', x1: x, y1: y, x2: ex, y2: ey }, g);
  if (name === 'GND') {
    [[7, 0], [4.5, 3.2], [2, 6.4]].forEach(([half, off]) => svg('line', { ...st, x1: ex + ux * off - px * half, y1: ey + uy * off - py * half, x2: ex + ux * off + px * half, y2: ey + uy * off + py * half }, g));
  } else {
    svg('line', { ...st, x1: ex - px * 6, y1: ey - py * 6, x2: ex + px * 6, y2: ey + py * 6 }, g);
    const tx = ex + ux * 5, ty = ey + uy * 5;
    txt(g, tx, ty + (dir === 'u' ? -2 : dir === 'd' ? 9 : 3.5), name,
        { class: 'rail-name', fill: color, 'text-anchor': dir === 'r' ? 'start' : dir === 'l' ? 'end' : 'middle' });
  }
}
// The outline a supply symbol covers at pin q, in sheet px: [x0, y0, x1, y1]
// (lead + sign + name, as railSymbol draws them; 10 px monospace ~ 6.2 px per letter).
function symbolRect(q, name) {
  const [ux, uy] = DIRV[q.dir], x = q.x * G, y = q.y * G;
  const along = name === 'GND' ? 16 + 7 : 16 + 5 + (q.dir === 'l' || q.dir === 'r' ? name.length * 6.2 : 10);
  const across = name === 'GND' ? 7 : (q.dir === 'l' || q.dir === 'r' ? 6 : Math.max(6, name.length * 3.1));
  const ex = x + ux * along, ey = y + uy * along;
  const px = Math.abs(uy) * across, py = Math.abs(ux) * across;
  return [Math.min(x, ex) - px, Math.min(y, ey) - py, Math.max(x, ex) + px, Math.max(y, ey) + py];
}
// Grid cells (wire lanes) inside that outline, with a small margin.
function symbolCells(q, name) {
  const [x0, y0, x1, y1] = symbolRect(q, name), m = 2, cells = [];
  for (let gy = Math.ceil((y0 - m) / G); gy <= Math.floor((y1 + m) / G); gy++)
    for (let gx = Math.ceil((x0 - m) / G); gx <= Math.floor((x1 + m) / G); gx++)
      if (!(gx === q.x && gy === q.y)) cells.push([gx, gy]);
  return cells;
}
let usedPins = new Set();                                  // "partId|pinId" with at least one wire (set by render)

function drawPart(p) {
  const def = LIBRARY[p.kind], sh = shapeOf(p), W = sh.w * G, H = sh.h * G;
  const R = p.rot || 0;
  const catCls = 'cat-' + (def?.cat || 'custom').toLowerCase().replace(/[^a-z]+/g, '');
  const g = svg('g', { class: catCls, transform: `translate(${p.x * G} ${p.y * G}) rotate(${p.rot || 0} ${W / 2} ${H / 2})`, 'data-part': p.id }, L.parts);
  svg('rect', { class: 'hit', x: -6, y: -6, width: W + 12, height: H + 12 }, g);
  const pr = p.props || {};
  if (isTwoPin(p.kind)) {
    const y = H / 2;
    svg('line', { class: 'pin-stub', x1: -G, y1: y, x2: 12, y2: y }, g); svg('line', { class: 'pin-stub', x1: W - 12, y1: y, x2: W + G, y2: y }, g);
    const s = { class: 'pin-stub', fill: 'none' };
    const k = p.kind;
    if (k === 'resistor') svg('polyline', { ...s, points: `12,${y} 16,${y - 6} 22,${y + 6} 28,${y - 6} 34,${y + 6} 40,${y - 6} 44,${y + 6} 48,${y}` }, g);
    else if (k === 'capacitor' || k === 'ecap') {
      svg('line', { ...s, x1: 12, y1: y, x2: 27, y2: y }, g); svg('line', { ...s, x1: 33, y1: y, x2: 48, y2: y }, g);
      svg('line', { ...s, x1: 27, y1: y - 9, x2: 27, y2: y + 9 }, g);
      if (k === 'ecap') { svg('path', { ...s, d: `M36 ${y - 9} Q31 ${y} 36 ${y + 9}` }, g); txt(g, 20, y - 6, '+', { class: 'pin-name ink' }); }
      else svg('line', { ...s, x1: 33, y1: y - 9, x2: 33, y2: y + 9 }, g);
    }
    else if (k === 'inductor') { svg('line', { ...s, x1: 12, y1: y, x2: 14, y2: y }, g); svg('path', { ...s, d: `M14 ${y} a4 4 0 0 1 8 0 a4 4 0 0 1 8 0 a4 4 0 0 1 8 0 a4 4 0 0 1 8 0` }, g); svg('line', { ...s, x1: 46, y1: y, x2: 48, y2: y }, g); }
    else if (k === 'fuse') { svg('line', { ...s, x1: 12, y1: y, x2: 48, y2: y }, g); svg('rect', { ...s, x: 18, y: y - 5, width: 24, height: 10, rx: 2 }, g); }
    else if (k === 'crystal') { svg('line', { ...s, x1: 12, y1: y, x2: 22, y2: y }, g); svg('line', { ...s, x1: 38, y1: y, x2: 48, y2: y }, g);
      svg('line', { ...s, x1: 22, y1: y - 8, x2: 22, y2: y + 8 }, g); svg('line', { ...s, x1: 38, y1: y - 8, x2: 38, y2: y + 8 }, g); svg('rect', { ...s, x: 25, y: y - 7, width: 10, height: 14 }, g); }
    else if (k === 'switch') { svg('line', { ...s, x1: 12, y1: y, x2: 20, y2: y }, g); svg('line', { ...s, x1: 20, y1: y, x2: 40, y2: y - 9 }, g); svg('line', { ...s, x1: 40, y1: y, x2: 48, y2: y }, g); svg('circle', { class: 'pin-dot', cx: 20, cy: y, r: 2 }, g); svg('circle', { class: 'pin-dot', cx: 40, cy: y, r: 2 }, g); }
    else if (k === 'button') { svg('line', { ...s, x1: 12, y1: y, x2: 20, y2: y }, g); svg('line', { ...s, x1: 40, y1: y, x2: 48, y2: y }, g); svg('circle', { class: 'pin-dot', cx: 20, cy: y, r: 2 }, g); svg('circle', { class: 'pin-dot', cx: 40, cy: y, r: 2 }, g);
      svg('line', { ...s, x1: 17, y1: y - 7, x2: 43, y2: y - 7 }, g); svg('line', { ...s, x1: 30, y1: y - 7, x2: 30, y2: y - 13 }, g); }
    else {     // diode / LED: triangle + bar (anode left, cathode right)
      svg('line', { ...s, x1: 12, y1: y, x2: 48, y2: y }, g);
      svg('polygon', { class: 'body', points: `22,${y - 8} 22,${y + 8} 36,${y}` }, g);
      svg('line', { ...s, x1: 37, y1: y - 8, x2: 37, y2: y + 8 }, g);
      if (k === 'led') for (const dx of [0, 6]) svg('path', { ...s, d: `M${28 + dx} ${y - 10} L${34 + dx} ${y - 16} M${34 + dx} ${y - 16} L${30 + dx} ${y - 16} M${34 + dx} ${y - 16} L${34 + dx} ${y - 12}` }, g);
    }
    // turned 90/270: the name starts beside the part instead of sitting on its symbol
    const side = R === 90 ? 'start' : R === 270 ? 'end' : 'middle';
    upright(txt(g, W / 2, R === 180 ? H + 8 : side === 'middle' ? -8 : -6, `${pr.label ?? def.defaults.label ?? ''}${(pr.value ?? def.defaults.value) ? '  ' + (pr.value ?? def.defaults.value) : ''}`, { class: 'lbl ink', 'text-anchor': side }), R);
  } else if (def?.round) {
    const r = Math.min(W, H) / 2;
    sh.pins.forEach(pin => svg('line', { class: 'pin-stub', x1: pin.x * G, y1: pin.y * G, x2: Math.max(0, W / 2 - Math.sqrt(Math.max(0, r * r - (pin.y * G - H / 2) ** 2))), y2: pin.y * G }, g));
    svg('circle', { class: 'body', cx: W / 2, cy: H / 2, r }, g);
    upright(txt(g, W / 2, H / 2 + 5, pr.label ?? def.defaults.label ?? 'M', { class: 'ttl ink', 'text-anchor': 'middle' }), R);
    const a = pr.spin === 'ccw' ? -1 : 1, rr = r * 0.68;     // rotation arrow
    svg('path', { class: 'stroke', fill: 'none', 'stroke-width': 1.2, d: `M ${W / 2 - rr * 0.7} ${H / 2 - rr * 0.7 * a} A ${rr} ${rr} 0 0 ${a > 0 ? 1 : 0} ${W / 2 + rr * 0.7} ${H / 2 - rr * 0.7 * a}` }, g);
    upright(txt(g, W / 2, H + 14, pr.spin === 'ccw' ? 'CCW' : 'CW', { class: 'pin-name ink-dim', 'text-anchor': 'middle' }), R);
  } else {
    svg('rect', { class: 'body', x: 0, y: 0, width: W, height: H, rx: 3 }, g);
    // Labels stay readable: they turn with the part at 90°/270°, and are flipped back at 180°
    const flip = R === 180, swap = a => flip ? ({ start: 'end', end: 'start' }[a] || a) : a;
    const label = (x, y, s2, cls, anchor, vertical) => {
      const t = txt(g, x, y, s2, { class: cls, 'text-anchor': swap(anchor), 'dominant-baseline': 'middle' });
      const tf = [vertical ? `rotate(-90 ${x} ${y})` : '', flip ? `rotate(180 ${x} ${y})` : ''].filter(Boolean).join(' ');
      if (tf) t.setAttribute('transform', tf);
      return t;
    };
    for (const pin of sh.pins) {
      const ex = pin.dir === 'l' ? 0 : pin.dir === 'r' ? W : pin.x * G, ey = pin.dir === 'u' ? 0 : pin.dir === 'd' ? H : pin.y * G;
      svg('line', { class: 'pin-stub', x1: ex, y1: ey, x2: pin.x * G, y2: pin.y * G }, g);
      if (pin.dir === 'l') label(ex + 4, ey, pin.name, 'pin-name ink-dim', 'start');
      else if (pin.dir === 'r') label(ex - 4, ey, pin.name, 'pin-name ink-dim', 'end');
      else if (pin.dir === 'u') label(ex, 4, pin.name, 'pin-name ink-dim', 'end', true);       // reads upward, ends at the top edge
      else label(ex, H - 4, pin.name, 'pin-name ink-dim', 'start', true);                     // reads upward from the bottom edge
    }
    const tx = sh.text ? sh.text.x * G : W / 2, ty = sh.text ? sh.text.y * G : H / 2;
    const lines = [sh.text ? sh.text.title : (pr.label || def?.label || p.kind), ...(sh.text ? sh.text.notes : [])];
    lines.forEach((l, i) => {
      const t = label(tx, ty + (i ? 4 + i * 14 : 0), l, i ? 'note ink-dim' : 'ttl ink', 'middle');
      if (!i) {                                            // very long names shrink to fit the box
        const room = W - 8, len = t.getComputedTextLength ? t.getComputedTextLength() : 0;
        if (len > room && room > 0) { t.setAttribute('textLength', room); t.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
      }
    });
  }
  for (const pin of sh.pins) if (!usedPins.has(`${p.id}|${pin.id}`)) ncMark(g, pin.x * G, pin.y * G);
  // Pin hit targets (for wiring)
  for (const pin of sh.pins) svg('circle', { class: 'pin-hit', cx: pin.x * G, cy: pin.y * G, r: 5, 'data-pin': pin.id, 'data-part': p.id }, g);
  if (sel && sel.kind === 'part' && sel.id === p.id) svg('rect', { class: 'sel-outline', x: -8, y: -8, width: W + 16, height: H + 16, rx: 4 }, g);
}

// ---------- Wire routing ----------
// Simple dog-leg route (used while dragging, and as a fallback)
const STEP = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };
function simpleRoute(a, b) {
  const A1 = [a.x + STEP[a.dir][0], a.y + STEP[a.dir][1]], B1 = [b.x + STEP[b.dir][0], b.y + STEP[b.dir][1]];
  const horiz = a.dir === 'l' || a.dir === 'r', pts = [[a.x, a.y], A1];
  if (horiz) { const mx = Math.round((A1[0] + B1[0]) / 2); pts.push([mx, A1[1]], [mx, B1[1]]); }
  else { const my = Math.round((A1[1] + B1[1]) / 2); pts.push([A1[0], my], [B1[0], my]); }
  pts.push(B1, [b.x, b.y]);
  return pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
}

// Smart route: A* on the grid around parts and sheet furniture, few bends, spread from other wires
const GW = SHEET.w + 1, GH = SHEET.h + 1;
function blockedGrid() {
  const g = new Uint8Array(GW * GH);
  const mark = (x0, y0, x1, y1) => { for (let y = Math.max(0, y0); y <= Math.min(SHEET.h, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(SHEET.w, x1); x++) g[y * GW + x] = 1; };
  for (const p of sch.parts) {
    const sh = shapeOf(p), swap = (p.rot || 0) % 180 !== 0;
    const w = swap ? sh.h : sh.w, h = swap ? sh.w : sh.h;
    const cx = p.x + sh.w / 2, cy = p.y + sh.h / 2;
    mark(Math.ceil(cx - w / 2), Math.ceil(cy - h / 2), Math.floor(cx + w / 2), Math.floor(cy + h / 2));
  }
  // Pin tips: no wire may pass through another pin's end (on paper that looks like a
  // connection, or a loose end). Each wire starts one step out from its own pins.
  for (const p of sch.parts) for (const pin of shapeOf(p).pins) {
    const w = pinWorld(p, pin.id);
    if (w && w.x >= 0 && w.y >= 0 && w.x <= SHEET.w && w.y <= SHEET.h) g[w.y * GW + w.x] = 1;
  }
  // Two-pin parts (resistors, capacitors, switches...) print their name above them:
  // no wire may run through that text.
  for (const p of sch.parts) {
    if (!isTwoPin(p.kind)) continue;
    const sh = shapeOf(p), W = sh.w * G, H = sh.h * G, pr = p.props || {}, def = LIBRARY[p.kind];
    const text = `${pr.label ?? def.defaults.label ?? ''}${(pr.value ?? def.defaults.value) ? '  ' + (pr.value ?? def.defaults.value) : ''}`;
    const a = (p.rot || 0) * Math.PI / 180, lx = W / 2, ly = p.rot === 180 ? H + 8 + 5 : -8 - 5;           // label centre (local), rotated with the part
    const wx = p.x * G + W / 2 + (lx - W / 2) * Math.cos(a) - (ly - H / 2) * Math.sin(a);
    const wy = p.y * G + H / 2 + (lx - W / 2) * Math.sin(a) + (ly - H / 2) * Math.cos(a);
    const half = text.length * 3.4 + 3, rr = p.rot || 0;
    const xa = rr === 90 ? wx - 3 : rr === 270 ? wx - 2 * half : wx - half, xb = rr === 90 ? wx + 2 * half : rr === 270 ? wx + 3 : wx + half;
    for (let gy = Math.ceil((wy - 9) / G); gy <= Math.floor((wy + 9) / G); gy++)
      for (let gx = Math.ceil(xa / G); gx <= Math.floor(xb / G); gx++)
        if (gx >= 0 && gy >= 0 && gx <= SHEET.w && gy <= SHEET.h) g[gy * GW + gx] = 1;
  }
  // the outermost lanes are outside the drawn frame (6 px in): never route there
  for (let x = 0; x <= SHEET.w; x++) { g[x] = 1; g[SHEET.h * GW + x] = 1; }
  for (let y = 0; y <= SHEET.h; y++) { g[y * GW] = 1; g[y * GW + SHEET.w] = 1; }
  mark(1, 1, 49, 21);                                     // legend + wire colour key
  mark(SHEET.w - 41, SHEET.h - 12, SHEET.w - 1, SHEET.h - 1);   // title block
  if ((sch.notes || []).length) mark(1, SHEET.h - 3 - Math.min(8, sch.notes.length) * 1.6, 75, SHEET.h - 1);   // notes
  return g;
}
// Track usage per grid cell, by net: a horizontal run, a vertical run, a corner.
// -1 = free, n = used by net n, -2 = used by several nets.
const ROUTE = { best: new Float64Array(GW * GH * 4), prev: new Int32Array(GW * GH * 4), stamp: new Int32Array(GW * GH * 4), run: 0, hf: new Float64Array(4096), hs: new Int32Array(4096) };
function astar(start, goal, blocked, U, net, strict) {
  const { best, prev, stamp } = ROUTE, run = ++ROUTE.run;     // the same tables every time (run = which entries belong to this search)
  const at = s => (stamp[s] === run ? best[s] : Infinity), put = (s, v, p) => { stamp[s] = run; best[s] = v; prev[s] = p; };
  let hf = ROUTE.hf, hs = ROUTE.hs, n = 0;                     // a heap in two plain number lists
  const push = (f, s) => {
    if (n === hf.length) { const a = new Float64Array(n * 2), b = new Int32Array(n * 2); a.set(hf); b.set(hs); hf = ROUTE.hf = a; hs = ROUTE.hs = b; }
    let i = n++; while (i > 0) { const j = (i - 1) >> 1; if (hf[j] <= f) break; hf[i] = hf[j]; hs[i] = hs[j]; i = j; } hf[i] = f; hs[i] = s;
  };
  let topF = 0, topS = 0;
  const pop = () => {
    topF = hf[0]; topS = hs[0]; n--; if (!n) return;
    const f = hf[n], s = hs[n]; let i = 0;
    for (;;) { const l = 2 * i + 1, r = l + 1; let m = i, v = f; if (l < n && hf[l] < v) { m = l; v = hf[l]; } if (r < n && hf[r] < v) m = r; if (m === i) break; hf[i] = hf[m]; hs[i] = hs[m]; i = m; }
    hf[i] = f; hs[i] = s;
  };
  const D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const other = v => v !== -1 && v !== net;               // used by a different net
  const si = start[1] * GW + start[0], gi = goal[1] * GW + goal[0];
  const h = i => Math.abs(i % GW - goal[0]) + Math.abs(((i / GW) | 0) - goal[1]);
  for (let d = 0; d < 4; d++) { put(si * 4 + d, 0, -1); push(h(si), si * 4 + d); }
  let found = -1, guard = 0;
  while (n && guard++ < 400000) {
    pop(); const f = topF, s = topS, i = s >> 2, d = s & 3, g0 = best[s];
    if (f - h(i) > g0 + 1e-9) continue;
    if (i === gi) { found = s; break; }
    const x = i % GW, y = (i / GW) | 0;
    for (let nd = 0; nd < 4; nd++) {
      if ((nd ^ 1) === d && g0 > 0) continue;            // no U-turns
      const nx = x + D[nd][0], ny = y + D[nd][1];
      if (nx < 0 || ny < 0 || nx > SHEET.w || ny > SHEET.h) continue;
      const ni = ny * GW + nx;
      if (blocked[ni] && ni !== gi) continue;
      let cost = g0 + 1;
      const bend = nd !== d && g0 > 0, horiz = nd < 2;
      // a corner where another net runs would look like a T-junction (a connection)
      if (bend) { if (other(U.h[i]) || other(U.v[i]) || other(U.c[i])) { if (strict) continue; cost += 60; } cost += 4; }
      // running along another net's wire would look like one wire
      const along = horiz ? U.h[ni] : U.v[ni], across = horiz ? U.v[ni] : U.h[ni];
      if (other(along) || other(U.c[ni])) { if (strict) continue; cost += 60; }
      if (other(across)) cost += 2;                        // a plain crossing is fine, just not too many
      if (U.h[ni] === net || U.v[ni] === net) cost -= 0.3; // the same net may share a track (a bus)
      const ns = ni * 4 + nd;
      if (cost < at(ns)) { put(ns, cost, s); push(cost + h(ni), ns); }
    }
  }
  if (found < 0) return null;
  const cells = [];
  for (let s = found; s >= 0; s = prev[s]) { const i = s >> 2; cells.push([i % GW, (i / GW) | 0]); if (s >> 2 === si && best[s] === 0) break; }
  return cells.reverse();
}
let routeReport = { strictFail: [], fail: [] };          // wires that couldn't be routed cleanly (checked by tools)
function markRoute(U, pts, net) {
  const set = (arr, i) => { arr[i] = arr[i] === -1 || arr[i] === net ? net : -2; };
  const ok = (x, y) => x >= 0 && y >= 0 && x <= SHEET.w && y <= SHEET.h;
  for (let k = 1; k < pts.length; k++) {
    const [x0, y0] = pts[k - 1], [x1, y1] = pts[k];
    if (y0 === y1) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) { if (ok(x, y0)) set(U.h, y0 * GW + x); }
    else for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) { if (ok(x0, y)) set(U.v, y * GW + x0); }
  }
  for (let k = 1; k < pts.length - 1; k++) { const [x, y] = pts[k]; if (ok(x, y)) set(U.c, y * GW + x); }
}
const sheetRouteCache = new Map();                         // layout key -> the whole sheet's routes
// Routed sheets are also remembered between visits (finding the ways takes most of a second on a phone). The mark covers
// everything the router looks at: every wire end, the occupied grid and the router itself, so a changed part is routed anew.
const ROUTER = 1, routeStore = {                           // change ROUTER when astar(), markRoute() or the retry order changes
  list: null,
  mark(key, ends, blocked) {
    let a = 2166136261, b = 5381; const eat = c => { a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; };
    const t = ROUTER + key + ends.map(e => [e.w.id, e.w.net || '', e.net, e.a.x, e.a.y, e.a.dir, e.b.x, e.b.y, e.b.dir]).join(';');
    for (let i = 0; i < t.length; i++) eat(t.charCodeAt(i)); for (let i = 0; i < blocked.length; i++) eat(blocked[i]);
    return `${t.length}.${a >>> 0}.${b >>> 0}`;
  },
  read() { if (!this.list) { try { this.list = JSON.parse(localStorage.getItem('hx.routes')) || []; } catch { this.list = []; } if (!Array.isArray(this.list)) this.list = []; } return this.list; },
  get(k) { const x = this.read().find(e => e.k === k); return x ? { out: new Map(x.r), report: x.p } : null; },
  put(k, best) {
    this.list = [{ k, r: [...best.out], p: best.report }, ...this.read().filter(e => e.k !== k)].slice(0, 6);
    clearTimeout(this.t); this.t = setTimeout(() => { try { localStorage.setItem('hx.routes', JSON.stringify(this.list)); } catch { /* full: it only saves time */ } }, 800);
  },
};
function smartRoutes() {
  const nets = wiringNets(sch);
  const netOf = e => nets.findIndex(n => n.some(x => x.part === e.part && x.pin === e.pin));
  // Re-route when anything that changes the picture changes: a part's place,
  // turn or properties (labels and pins resize its block), the set of wires,
  // or the number of notes (reserved area).
  const key0 = sch.parts.map(p => `${p.id}${p.x},${p.y},${p.rot},${JSON.stringify(p.props)}`).join('|')
    + '/' + sch.wires.map(w => `${w.id}${w.a.part}${w.a.pin}${w.b.part}${w.b.pin}${w.net || ''}`).join(',') + '/' + (sch.notes || []).length;
  const hit = sheetRouteCache.get(key0);
  if (hit) { routeReport = hit.report; return hit.out; }
  const ends = sch.wires.map(w => {
    const a = endPoint(w.a), b = endPoint(w.b); if (!a || !b) return null;
    return { w, a, b, net: netOf(w.a), A1: [a.x + STEP[a.dir][0], a.y + STEP[a.dir][1]], B1: [b.x + STEP[b.dir][0], b.y + STEP[b.dir][1]] };
  }).filter(Boolean);
  const mark = routeStore.mark(key0, ends, blockedGrid()), kept = routeStore.get(mark);
  if (kept) { routeReport = kept.report; sheetRouteCache.set(key0, kept); return kept.out; }
  const inside = q => q[0] >= 0 && q[1] >= 0 && q[0] <= SHEET.w && q[1] <= SHEET.h;
  // One pass in a given order. Wires that can't get a clean route are reported.
  const pass = order => {
    const blocked = blockedGrid(), out = new Map(), report = { strictFail: [], fail: [] };
    const U = { h: new Int32Array(GW * GH).fill(-1), v: new Int32Array(GW * GH).fill(-1), c: new Int32Array(GW * GH).fill(-1) };
    // every pin's short exit belongs to its own net from the start
    for (const e of ends) { markRoute(U, [[e.a.x, e.a.y], e.A1], e.net); markRoute(U, [[e.b.x, e.b.y], e.B1], e.net); }
    // supply symbols: the whole symbol (lead, sign, name) is theirs alone
    for (const e of ends) if (e.w.net) for (const q of [e.a, e.b]) for (const [x, y] of symbolCells(q, e.w.net))
      if (x >= 0 && y >= 0 && x <= SHEET.w && y <= SHEET.h) blocked[y * GW + x] = 1;
    for (const e of order) {
      if (e.w.net) continue;
      const { w, a, b, A1, B1, net } = e;
      let cells = inside(A1) && inside(B1) ? astar(A1, B1, blocked, U, net, true) : null;
      if (!cells) report.strictFail.push(w.id);
      if (!cells && inside(A1) && inside(B1)) cells = astar(A1, B1, blocked, U, net, false);   // crowded: least-bad route
      if (!cells) report.fail.push(w.id);
      let pts;
      if (cells) {
        const raw = [[a.x, a.y], ...cells, [b.x, b.y]];
        pts = raw.filter((p, i) => i === 0 || i === raw.length - 1 || (raw[i - 1][0] !== raw[i + 1][0] && raw[i - 1][1] !== raw[i + 1][1]));   // keep corners
      } else pts = simpleRoute(a, b);
      markRoute(U, pts, net);
      out.set(w.id, pts);
    }
    return { out, report };
  };
  // Rip up and retry: the wires that didn't route cleanly go first next time.
  let order = ends.slice(), best = null;
  for (let it = 0; it < 12; it++) {
    const r = pass(order);
    if (!best || r.report.strictFail.length < best.report.strictFail.length) best = r;
    if (!r.report.strictFail.length) break;
    const bad = new Set(r.report.strictFail);
    order = [...order.filter(e => bad.has(e.w.id)), ...order.filter(e => !bad.has(e.w.id))];
  }
  routeReport = best.report;
  sheetRouteCache.set(key0, best);
  if (sheetRouteCache.size > 40) sheetRouteCache.clear();
  routeStore.put(mark, best);
  return best.out;
}
const partById = id => sch.parts.find(p => p.id === id);
function endPoint(e) { const p = partById(e.part); return p && pinWorld(p, e.pin); }

let fastRoutes = false;                                    // true while dragging: skip the smart router
function drawWires() {
  L.wires.textContent = '';
  const use = new Map();                                   // pin -> how many wires (for junction dots)
  const routes = fastRoutes ? null : smartRoutes();
  // A selected wire: light up every wire of the same connection (net)
  let netWires = null;
  if (sel && sel.kind === 'wire') {
    const sw = sch.wires.find(w => w.id === sel.id);
    const net = sw && wiringNets(sch).find(n => n.some(e => e.part === sw.a.part && e.pin === sw.a.pin));
    if (net) { const inNet = new Set(net.map(e => `${e.part}|${e.pin}`)); netWires = new Set(sch.wires.filter(w => inNet.has(`${w.a.part}|${w.a.pin}`)).map(w => w.id)); }
  }
  const drawnSym = new Set();
  for (const w of sch.wires) {
    const a = endPoint(w.a), b = endPoint(w.b); if (!a || !b) continue;
    if (w.net) {                                          // supply net: a symbol at each pin, no long wire
      const t = WIRE_TYPES[w.type] || WIRE_TYPES.power;
      const hi = sel && sel.kind === 'wire' && (sel.id === w.id || (netWires && netWires.has(w.id)));
      for (const [e, q] of [[w.a, a], [w.b, b]]) {
        const k = `${e.part}|${e.pin}`;
        const sg = svg('g', { class: 'rail' + (hi ? ' wire-net' : ''), 'data-rail': w.net }, L.wires);
        if (!drawnSym.has(k)) { drawnSym.add(k); railSymbol(sg, w.net, q.x * G, q.y * G, q.dir, hi ? '#f1ab15' : t.color); }
        const [ux, uy] = DIRV[q.dir];
        svg('path', { class: 'hit', d: `M${q.x * G} ${q.y * G} L${q.x * G + ux * 18} ${q.y * G + uy * 18}`, 'stroke-width': 10, 'data-wire': w.id, fill: 'none' }, L.wires);
      }
      continue;
    }
    const pts = routes ? routes.get(w.id) : simpleRoute(a, b);
    const t = WIRE_TYPES[w.type] || WIRE_TYPES.signal;
    const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x * G} ${y * G}`).join(' ');
    svg('path', { class: 'hit', d, 'stroke-width': 10, 'data-wire': w.id, fill: 'none' }, L.wires);
    const path = svg('path', { class: `wire w-${w.type}` + (sel && sel.kind === 'wire' && sel.id === w.id ? ' wire-sel' : netWires && netWires.has(w.id) ? ' wire-net' : ''), d, stroke: t.color, 'stroke-width': w.current === 'high' ? 4.0 : 2.1, 'data-wire': w.id }, L.wires);
    path.style.pointerEvents = 'none';
    for (const [e, pt] of [[w.a, pts[1]], [w.b, pts[pts.length - 2]]]) {
      const k = `${e.part}:${e.pin}`, u = use.get(k) || { n: 0, at: pt };
      u.n++; use.set(k, u);
    }
  }
  for (const u of use.values()) if (u.n >= 2) svg('circle', { class: 'junction', cx: u.at[0] * G, cy: u.at[1] * G, r: 3.2 }, L.wires);
}

function drawTexts() {
  L.texts.textContent = ''; L.shapes.textContent = '';
  for (const t of sch.texts) {
    const node = txt(L.texts, t.x * G, t.y * G, t.text, { class: 'user-text ink', 'font-size': t.size || 14, 'data-text': t.id });
    node.style.cursor = 'move';
    if (sel && sel.kind === 'text' && sel.id === t.id) {
      let bb; try { bb = node.getBBox(); } catch { bb = { x: t.x * G, y: t.y * G - (t.size || 14), width: String(t.text).length * (t.size || 14) * 0.6, height: (t.size || 14) * 1.2 }; }
      svg('rect', { class: 'sel-outline', x: bb.x - 4, y: bb.y - 3, width: bb.width + 8, height: bb.height + 6 }, L.texts);
    }
  }
  for (const s of sch.shapes) {
    const a = { 'data-shape': s.id };
    if (s.type === 'rect') svg('rect', { class: 'shape', x: Math.min(s.x1, s.x2) * G, y: Math.min(s.y1, s.y2) * G, width: Math.abs(s.x2 - s.x1) * G, height: Math.abs(s.y2 - s.y1) * G, rx: 3, ...a }, L.shapes);
    else svg('line', { class: 'shape', x1: s.x1 * G, y1: s.y1 * G, x2: s.x2 * G, y2: s.y2 * G, ...a }, L.shapes);
    const hit = s.type === 'rect'
      ? svg('rect', { class: 'hit', x: Math.min(s.x1, s.x2) * G, y: Math.min(s.y1, s.y2) * G, width: Math.abs(s.x2 - s.x1) * G, height: Math.abs(s.y2 - s.y1) * G, fill: 'none', 'stroke-width': 10, ...a }, L.shapes)
      : svg('line', { class: 'hit', x1: s.x1 * G, y1: s.y1 * G, x2: s.x2 * G, y2: s.y2 * G, 'stroke-width': 10, ...a }, L.shapes);
    hit.style.fill = 'none';
    if (sel && sel.kind === 'shape' && sel.id === s.id) svg(s.type === 'rect' ? 'rect' : 'line', s.type === 'rect'
      ? { class: 'sel-outline', x: Math.min(s.x1, s.x2) * G - 4, y: Math.min(s.y1, s.y2) * G - 4, width: Math.abs(s.x2 - s.x1) * G + 8, height: Math.abs(s.y2 - s.y1) * G + 8 }
      : { class: 'sel-outline', x1: s.x1 * G, y1: s.y1 * G, x2: s.x2 * G, y2: s.y2 * G }, L.shapes);
  }
}

function render() {
  drawFrame();
  usedPins = new Set(sch.wires.flatMap(w => [`${w.a.part}|${w.a.pin}`, `${w.b.part}|${w.b.pin}`]));
  L.parts.textContent = ''; sch.parts.forEach(drawPart);
  drawWires(); drawTexts();
}
let sel = null;          // { kind: 'part'|'wire'|'text'|'shape', id }
function changed() { render(); renderProps(); renderSheetInfo(); renderTitle(); save(); }

// =====================================================================
// Tools & pointer handling
// =====================================================================
let tool = 'select', wireType = 'signal', wireCurrent = 'low';
function setTool(t) {
  tool = t; pending = null; L.overlay.textContent = '';
  document.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === t)));
  root.style.cursor = t === 'select' ? 'default' : 'crosshair';
  $('readout').textContent = { select: 'Drag parts to move · drag the sheet to pan · scroll or pinch to zoom', wire: 'Tap a pin, then tap another pin to connect them',
    text: 'Tap where the text should go', line: 'Drag to draw a line', rect: 'Drag to draw a box' }[t];
}
document.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));

let drag = null, pending = null;                       // pending = wire start
const pointers = new Map();
const snapG = v => Math.round(v / G);

root.addEventListener('pointerdown', e => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) { drag = { kind: 'pinch' }; return; }
  const pt = toSheet(e), t = e.target;
  const pinEl = t.closest('[data-pin]'), partEl = t.closest('[data-part]'), wireEl = t.closest('[data-wire]'), textEl = t.closest('[data-text]'), shapeEl = t.closest('[data-shape]');
  root.setPointerCapture(e.pointerId);
  if (tool === 'wire') {
    if (!pinEl) { if (pending) { pending = null; L.overlay.textContent = ''; UI.toast('Wire canceled'); } return; }
    const end = { part: pinEl.dataset.part, pin: pinEl.dataset.pin };
    if (!pending) { pending = end; drawRubber(pt); return; }
    if (pending.part === end.part && pending.pin === end.pin) return;
    remember();
    const w = { id: newId('w'), a: pending, b: end, type: wireType, current: wireCurrent };
    sch.wires.push(w); pending = null; L.overlay.textContent = ''; sel = { kind: 'wire', id: w.id }; changed();
    return;
  }
  if (tool === 'text') {
    UI.prompt({ title: 'Add text', fields: [{ key: 't', label: 'Text', type: 'text', value: '', maxlength: 120, placeholder: 'e.g. *1 = do not connect' },
      { key: 's', label: 'Size', type: 'segmented', value: 14, options: [{ value: 11, label: 'Small' }, { value: 14, label: 'Normal' }, { value: 20, label: 'Large' }] }],
      submitText: 'Add', validate: v => !v.t && 'Type some text' }).then(v => {
      if (!v) return; remember();
      const t2 = { id: newId('t'), x: snapG(pt.x), y: snapG(pt.y), text: v.t, size: v.s };
      sch.texts.push(t2); sel = { kind: 'text', id: t2.id }; setTool('select'); changed();
    });
    return;
  }
  if (tool === 'line' || tool === 'rect') { drag = { kind: 'draw', x1: snapG(pt.x), y1: snapG(pt.y), x2: snapG(pt.x), y2: snapG(pt.y) }; return; }
  // Select tool
  if (partEl) {
    const p = partById(partEl.dataset.part); if (!p) return;
    sel = { kind: 'part', id: p.id };
    drag = { kind: 'part', p, ox: pt.x - p.x * G, oy: pt.y - p.y * G, moved: false };
  } else if (wireEl) { sel = { kind: 'wire', id: wireEl.dataset.wire }; drag = null; }
  else if (textEl) {
    const tt = sch.texts.find(q => q.id === textEl.dataset.text); if (!tt) return;
    sel = { kind: 'text', id: tt.id }; drag = { kind: 'text', t: tt, ox: pt.x - tt.x * G, oy: pt.y - tt.y * G, moved: false };
  }
  else if (shapeEl) { sel = { kind: 'shape', id: shapeEl.dataset.shape }; drag = null; }
  else { sel = null; drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, vx: vb.x, vy: vb.y }; }
  render(); renderProps();
});

root.addEventListener('pointermove', e => {
  const prev = pointers.get(e.pointerId);
  if (prev) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (drag?.kind === 'pinch' && pointers.size === 2 && prev) {
    const [p1, p2] = [...pointers.values()];
    const others = [...pointers.entries()].find(([k]) => k !== e.pointerId)[1];
    const before = Math.hypot(prev.x - others.x, prev.y - others.y), after = Math.hypot(p1.x - p2.x, p1.y - p2.y);
    if (before > 0) { const c = toSheet({ clientX: (p1.x + p2.x) / 2, clientY: (p1.y + p2.y) / 2 }); zoomAt(before / after, c.x, c.y); }
    return;
  }
  const pt = toSheet(e);
  if (tool === 'wire' && pending) { drawRubber(pt); highlightPin(e.target); return; }
  if (tool === 'wire') { highlightPin(e.target); return; }
  if (!drag) return;
  if (drag.kind === 'pan') {
    const k = vb.w / root.getBoundingClientRect().width;
    vb.x = drag.vx - (e.clientX - drag.sx) * k; vb.y = drag.vy - (e.clientY - drag.sy) * k; applyVB();
  } else if (drag.kind === 'part') {
    const nx = snapG(pt.x - drag.ox), ny = snapG(pt.y - drag.oy);
    if (nx !== drag.p.x || ny !== drag.p.y) { if (!drag.moved) { remember(); drag.moved = true; } drag.p.x = nx; drag.p.y = ny; fastRoutes = true; render(); }
  } else if (drag.kind === 'text') {
    const nx = snapG(pt.x - drag.ox), ny = snapG(pt.y - drag.oy);
    if (nx !== drag.t.x || ny !== drag.t.y) { if (!drag.moved) { remember(); drag.moved = true; } drag.t.x = nx; drag.t.y = ny; drawTexts(); }
  } else if (drag.kind === 'draw') {
    drag.x2 = snapG(pt.x); drag.y2 = snapG(pt.y);
    L.overlay.textContent = '';
    if (tool === 'rect') svg('rect', { class: 'sel-outline', x: Math.min(drag.x1, drag.x2) * G, y: Math.min(drag.y1, drag.y2) * G, width: Math.abs(drag.x2 - drag.x1) * G, height: Math.abs(drag.y2 - drag.y1) * G }, L.overlay);
    else svg('line', { class: 'sel-outline', x1: drag.x1 * G, y1: drag.y1 * G, x2: drag.x2 * G, y2: drag.y2 * G }, L.overlay);
  }
});

root.addEventListener('pointerup', e => {
  pointers.delete(e.pointerId);
  if (drag?.kind === 'draw') {
    L.overlay.textContent = '';
    if (drag.x1 !== drag.x2 || drag.y1 !== drag.y2) {
      remember(); const s = { id: newId('g'), type: tool === 'rect' ? 'rect' : 'line', x1: drag.x1, y1: drag.y1, x2: drag.x2, y2: drag.y2 };
      sch.shapes.push(s); sel = { kind: 'shape', id: s.id }; changed();
    }
  } else if (drag?.moved) { fastRoutes = false; changed(); }
  if (pointers.size === 0) drag = null;
});
root.addEventListener('pointercancel', e => {
  pointers.delete(e.pointerId);
  if (pointers.size === 0) { fastRoutes = false; drag = null; L.overlay.textContent = ''; }
});
root.addEventListener('dblclick', e => { const partEl = e.target.closest('[data-part]'); if (partEl && tool === 'select') editPart(partById(partEl.dataset.part)); });
root.addEventListener('wheel', e => { e.preventDefault(); const c = toSheet(e); zoomAt(Math.exp(e.deltaY * 0.0012), c.x, c.y); }, { passive: false });

function drawRubber(pt) {
  L.overlay.textContent = '';
  const a = endPoint(pending); if (!a) return;
  svg('line', { x1: a.x * G, y1: a.y * G, x2: pt.x, y2: pt.y, stroke: WIRE_TYPES[wireType].color, 'stroke-width': 2, 'stroke-dasharray': '6 4' }, L.overlay);
  svg('circle', { class: 'pin-hot', cx: a.x * G, cy: a.y * G, r: 4 }, L.overlay);
}
let hot = null;
function highlightPin(target) {
  const pin = target.closest && target.closest('[data-pin]');
  if (hot && hot !== pin) hot.classList.remove('pin-hot');
  hot = pin || null;
  if (pin) { pin.classList.add('pin-hot'); const p = partById(pin.dataset.part); const w = p && pinWorld(p, pin.dataset.pin);
    $('readout').textContent = w ? `${p.props.label || LIBRARY[p.kind].label} · pin ${w.name}` : ''; }
}

$('zoomIn').onclick = () => zoomAt(0.8, vb.x + vb.w / 2, vb.y + vb.h / 2);
$('zoomOut').onclick = () => zoomAt(1.25, vb.x + vb.w / 2, vb.y + vb.h / 2);
$('zoomFit').onclick = fit;

// Wire type picker (also sets the selected wire's type)
function renderWireTypes() {
  const box = $('wireTypes'); box.textContent = '';
  for (const [k, t] of Object.entries(WIRE_TYPES)) {
    const b = el('button', 'seg-btn sw'); b.type = 'button'; b.style.setProperty('--sw', t.color); b.title = t.label; b.setAttribute('aria-label', t.label);
    b.setAttribute('aria-pressed', String(k === wireType));
    b.onclick = () => { wireType = k; renderWireTypes(); const w = sel?.kind === 'wire' && sch.wires.find(q => q.id === sel.id); if (w) { remember(); w.type = k; changed(); } else UI.toast(`Wire color: ${t.label}`); };
    box.appendChild(b);
  }
  const hc = el('button', 'seg-btn', wireCurrent === 'high' ? 'High A' : 'Low A'); hc.type = 'button'; hc.title = 'Low or high current wire';
  hc.setAttribute('aria-pressed', String(wireCurrent === 'high'));
  hc.onclick = () => { wireCurrent = wireCurrent === 'high' ? 'low' : 'high'; renderWireTypes(); const w = sel?.kind === 'wire' && sch.wires.find(q => q.id === sel.id); if (w) { remember(); w.current = wireCurrent; changed(); } };
  box.appendChild(hc);
}

$('tPaper').onclick = () => { const on = !root.classList.contains('paper'); root.classList.toggle('paper', on); $('tPaper').setAttribute('aria-pressed', String(on)); };
$('undoBtn').onclick = undo;

// =====================================================================
// Library
// =====================================================================
let libQuery = '', libOpen = new Set(['Boards']);
function renderLibrary() {
  const box = $('library'); box.textContent = '';
  const search = el('input', 'lib-search'); search.type = 'search'; search.placeholder = `Search ${Object.keys(LIBRARY).length} parts… (e.g. bluetooth, gy, lipo)`;
  search.value = libQuery; search.setAttribute('aria-label', 'Search parts');
  search.oninput = () => { libQuery = search.value; renderLibrary(); const s = $('library').querySelector('.lib-search'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); };
  box.appendChild(search);
  const q = libQuery.trim().toLowerCase();
  const cats = {};
  for (const [k, d] of Object.entries(LIBRARY)) {
    if (q && !`${d.label} ${d.cat} ${d.defaults.label} ${k}`.toLowerCase().includes(q)) continue;
    (cats[d.cat] = cats[d.cat] || []).push([k, d]);
  }
  if (!Object.keys(cats).length) box.appendChild(el('p', 'hint', 'No parts match. Try another word, or use Custom block for anything else.'));
  for (const [cat, items] of Object.entries(cats)) {
    const open = !!q || libOpen.has(cat);
    const head = el('button', 'lib-cat' + (open ? ' open' : ''), `${cat}  ·  ${items.length}`); head.type = 'button';
    head.setAttribute('aria-expanded', String(open));
    head.onclick = () => { open ? libOpen.delete(cat) : libOpen.add(cat); renderLibrary(); };
    box.appendChild(head);
    if (!open) continue;
    for (const [k, d] of items) {
      const b = el('button', 'lib-item'); b.type = 'button';
      b.append(el('b', null, d.label), el('small', null, k === 'custom' ? 'your own name and pins' : `${shapeOf({ kind: k, props: d.defaults }).pins.length} pins`));
      b.onclick = () => addPart(k);
      box.appendChild(b);
    }
  }
}
function addPart(kind) {
  remember();
  const def = LIBRARY[kind], sh = shapeOf({ kind, props: def.defaults });
  // Drop it in the middle of what's on screen
  const cx = snapG(vb.x + vb.w / 2) - Math.round(sh.w / 2), cy = snapG(vb.y + vb.h / 2) - Math.round(sh.h / 2);
  const same = sch.parts.filter(p => p.kind === kind).length;
  const props = { ...def.defaults };
  if (/^(R|RV|D|C|L|F|Y|Q|SW|M|J)\d+$/.test(props.label || '')) props.label = props.label.replace(/\d+$/, String(same + 1));
  const p = { id: newId('c'), kind, x: Math.max(2, cx), y: Math.max(2, cy), rot: 0, props };
  sch.parts.push(p); sel = { kind: 'part', id: p.id }; setTool('select'); changed();
  UI.toast(`${def.label} added · drag it into place`);
}

// =====================================================================
// Properties panel
// =====================================================================
function row(container, label, value, onClick) {
  const b = el('button', 'set-row'); b.type = 'button';
  b.append(el('span', 'set-label', label), el('span', 'set-value', value), el('span', 'set-chev', '›'));
  b.onclick = onClick; container.appendChild(b);
}
function actions(container, list) {
  const r = el('div', 'btn-row');
  for (const [label, fn, cls] of list) { const b = el('button', 'btn ' + (cls || ''), label); b.type = 'button'; b.onclick = fn; r.appendChild(b); }
  container.appendChild(r);
}
async function editPart(p) {
  const def = LIBRARY[p.kind], fields = [{ key: 'label', label: 'Name', type: 'text', value: p.props.label || '', maxlength: 60 }];
  if ('value' in def.defaults) fields.push({ key: 'value', label: 'Value', type: 'text', value: p.props.value || '', maxlength: 30, placeholder: 'e.g. 1k, 100nF, 1N4001' });
  if ('note' in def.defaults || def.custom || p.kind === 'lipo' || p.kind === 'esc') fields.push({ key: 'note', label: 'Note (shown inside)', type: 'textarea', rows: 2, value: p.props.note || '', maxlength: 160 });
  if (p.kind === 'motor') fields.push({ key: 'spin', label: 'Spin', type: 'segmented', value: p.props.spin || 'cw', options: [{ value: 'cw', label: 'Clockwise' }, { value: 'ccw', label: 'Counter-clockwise' }] });
  if (def.custom) {
    fields.push({ key: 'left', label: 'Left pins (comma separated)', type: 'text', value: p.props.left || '', maxlength: 400 });
    fields.push({ key: 'right', label: 'Right pins (comma separated)', type: 'text', value: p.props.right || '', maxlength: 400 });
  }
  const v = await UI.prompt({ title: `Edit ${def.label}`, fields });
  if (!v) return;
  remember(); Object.assign(p.props, v);
  if (def.custom) {                                      // drop wires whose pins no longer exist
    const pins = new Set(shapeOf(p).pins.map(q => q.id));
    sch.wires = sch.wires.filter(w => !((w.a.part === p.id && !pins.has(w.a.pin)) || (w.b.part === p.id && !pins.has(w.b.pin))));
  }
  changed();
}
function renderProps() {
  const box = $('props'); box.textContent = '';
  const head = (t, pill) => { const h = el('div', 'dz-card-head'); h.appendChild(el('h3', null, t)); if (pill) h.appendChild(el('span', 'pill', pill)); box.appendChild(h); };
  if (!sel) {
    const h = el('div', 'dz-card-head');
    h.appendChild(el('h3', null, 'How to draw'));
    const ib = el('button', 'info-btn', 'i'); ib.type = 'button';
    ib.dataset.infoTitle = 'Schematic drawing tips & shortcuts';
    ib.dataset.infoBody = 'Tap a part in the library to add it. Wire tool: tap a pin, then another pin (pick color first or change it after). "High A" draws thick high-current wires (battery, ESC, motors). Double-tap a part to rename it or set its value. Keys: V select · W wire · T text · L line · B box · R rotate · Del delete · Ctrl+D duplicate · Ctrl+Z undo · F fit.';
    ib.setAttribute('aria-label', 'How to draw info');
    h.appendChild(ib);
    box.appendChild(h);
    return;
  }
  if (sel.kind === 'part') {
    const p = partById(sel.id); if (!p) { sel = null; return renderProps(); }
    const def = LIBRARY[p.kind]; head(p.props.label || def.label, def.label);
    row(box, 'Name & details', [p.props.value, p.props.note].filter(Boolean).join(' · ') || 'Edit', () => editPart(p));
    const pins = shapeOf(p).pins, used = pins.filter(pin => sch.wires.some(w => (w.a.part === p.id && w.a.pin === pin.id) || (w.b.part === p.id && w.b.pin === pin.id)));
    box.appendChild(el('p', 'hint', `${pins.length} pins · ${used.length} connected${used.length ? ': ' + used.map(q => q.name).join(', ') : ''}`));
    actions(box, [['Rotate ⟳', () => rotateSel()], ['Duplicate', duplicateSel], ['Delete', deleteSel, 'danger']]);
  } else if (sel.kind === 'wire') {
    const w = sch.wires.find(q => q.id === sel.id); if (!w) { sel = null; return renderProps(); }
    const a = partById(w.a.part), b = partById(w.b.part), an = a && pinWorld(a, w.a.pin), bn = b && pinWorld(b, w.b.pin);
    head('Wire', WIRE_TYPES[w.type]?.label);
    box.appendChild(el('p', 'hint', `${a?.props.label || '?'} · ${an?.name || w.a.pin}  →  ${b?.props.label || '?'} · ${bn?.name || w.b.pin}`));
    actions(box, [['Delete wire', deleteSel, 'danger']]);
  } else if (sel.kind === 'text') {
    const t = sch.texts.find(q => q.id === sel.id); if (!t) { sel = null; return renderProps(); }
    head('Text');
    row(box, 'Text', t.text, async () => { const v = await UI.prompt({ title: 'Edit text', fields: [{ key: 't', label: 'Text', type: 'text', value: t.text, maxlength: 120 }], validate: v => !v.t && 'Type some text' }); if (v) { remember(); t.text = v.t; changed(); } });
    actions(box, [['Delete', deleteSel, 'danger']]);
  } else if (sel.kind === 'shape') {
    head(sch.shapes.find(q => q.id === sel.id)?.type === 'rect' ? 'Box' : 'Line');
    actions(box, [['Delete', deleteSel, 'danger']]);
  }
}
function rotateSel() { const p = sel?.kind === 'part' && partById(sel.id); if (!p) return; remember(); p.rot = ((p.rot || 0) + 90) % 360; changed(); }
function duplicateSel() {
  const p = sel?.kind === 'part' && partById(sel.id); if (!p) return;
  remember(); const c = JSON.parse(JSON.stringify(p)); c.id = newId('c'); c.x += 4; c.y += 4; sch.parts.push(c); sel = { kind: 'part', id: c.id }; changed();
}
function deleteSel() {
  if (!sel) return; remember();
  if (sel.kind === 'part') { sch.parts = sch.parts.filter(p => p.id !== sel.id); sch.wires = sch.wires.filter(w => w.a.part !== sel.id && w.b.part !== sel.id); }
  if (sel.kind === 'wire') sch.wires = sch.wires.filter(w => w.id !== sel.id);
  if (sel.kind === 'text') sch.texts = sch.texts.filter(t => t.id !== sel.id);
  if (sel.kind === 'shape') sch.shapes = sch.shapes.filter(s => s.id !== sel.id);
  sel = null; changed(); UI.toast('Deleted · Ctrl+Z to undo');
}

// =====================================================================
// Sheet info: title block, notes, bill of materials
// =====================================================================
// Wiring check: list the issues; tap one to select its first part.
$('ercBtn').onclick = () => {
  const issues = checkWiring(sch), box = $('erc');
  box.textContent = '';
  if (!issues.length) { const p = document.createElement('p'); p.className = 'erc-ok'; p.textContent = 'No classic mistakes found. (Still check every pin against your real boards.)'; box.appendChild(p); return; }
  for (const it of issues) {
    const b = document.createElement('button'); b.type = 'button'; b.className = `erc-item ${it.level}`;
    b.textContent = (it.level === 'error' ? '✖ ' : '⚠ ') + it.text;
    b.onclick = () => { const id = (it.parts || [])[0]; if (id) { sel = { kind: 'part', id }; render(); } };
    box.appendChild(b);
  }
};

function bom() {
  const rows = new Map();
  for (const p of sch.parts) {
    const def = LIBRARY[p.kind], name = def.custom ? (p.props.label || 'Custom block') : def.label;
    const k = `${name}|${p.props.value || ''}`;
    const r = rows.get(k) || { name, value: p.props.value || '', qty: 0, refs: [] };
    r.qty++; r.refs.push(p.props.label || ''); rows.set(k, r);
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name));
}
function renderSheetInfo() {
  const m = sch.meta; $('metaVal').textContent = [m.project, m.date].filter(Boolean).join(' · ') || 'Edit';
  $('notesVal').textContent = `${(sch.notes || []).length} note${(sch.notes || []).length === 1 ? '' : 's'}`;
  const box = $('bom'); box.textContent = '';
  box.appendChild(el('div', 'prop-sec', `Parts list (${sch.parts.length})`));
  for (const r of bom()) { const d = el('div', 'stat'); d.append(el('span', null, `${r.name}${r.value ? ' · ' + r.value : ''}`), el('b', null, `×${r.qty}`)); box.appendChild(d); }
  if (!sch.parts.length) box.appendChild(el('p', 'hint', 'No parts yet.'));
}
$('metaBtn').onclick = async () => {
  const m = sch.meta;
  const v = await UI.prompt({ title: 'Title block', fields: [
    { key: 'project', label: 'Project', type: 'text', value: m.project || '', maxlength: 60 }, { key: 'title', label: 'Drawing name', type: 'text', value: m.title || '', maxlength: 60 },
    { key: 'author', label: 'Drawn by', type: 'text', value: m.author || '', maxlength: 40 }, { key: 'date', label: 'Date', type: 'text', value: m.date || today(), maxlength: 20 },
    { key: 'page', label: 'Page', type: 'text', value: m.page || 'Page 1 of 1', maxlength: 20 } ] });
  if (v) { Object.assign(sch.meta, v); sch.dirty = true; changed(); }
};
$('notesBtn').onclick = async () => {
  const v = await UI.prompt({ title: 'Notes', message: 'One note per line. They print at the bottom-left of the sheet.', fields: [
    { key: 'n', label: 'Notes', type: 'textarea', rows: 7, value: (sch.notes || []).join('\n'), maxlength: 1200 } ] });
  if (v) { sch.notes = v.n.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 8); sch.dirty = true; changed(); }
};

// =====================================================================
// Schematic management
// =====================================================================
function renderTitle() {
  $('dzName').textContent = sch.name;
  $('dzSub').textContent = `Schematic · ${sch.parts.length} parts · ${sch.wires.length} wires`;
  document.title = `Hangar-X · ${sch.name}`;
}
function switchTo(s) { sch = s; state.currentId = s.id; sel = null; history.length = future.length = 0; changed(); fit(); }
$('newSch').onclick = async () => {
  const v = await UI.prompt({ title: 'New schematic', fields: [
    { key: 'name', label: 'Name', type: 'text', value: '', maxlength: 40, placeholder: 'e.g. Plane wiring v1' },
    { key: 't', label: 'Start from', type: 'segmented', value: 'blank', options: Object.entries(SCHEMATIC_TEMPLATES).map(([k, t]) => ({ value: k, label: t.label })) } ],
    submitText: 'Create', validate: v => !v.name && 'Give it a name' });
  if (!v) return;
  const s = makeSchematic(v.name, v.t); state.list.unshift(s); switchTo(s); UI.toast(`${s.name} created`);
};
$('openSch').onclick = async () => {
  const v = await UI.prompt({ title: 'Open schematic', fields: [
    { key: 'id', label: `Your schematics (${state.list.length})`, type: 'segmented', value: sch.id, options: state.list.map(s => ({ value: s.id, label: s.name })) } ],
    submitText: 'Open', actions: [{ label: 'Import a schematic file…', onClick: () => $('importFile').click() }] });
  if (v) { const s = state.list.find(s => s.id === v.id); if (s) switchTo(s); }
};
$('dupSch').onclick = () => { const c = JSON.parse(JSON.stringify(sch)); c.id = newId('s'); c.name = `${sch.name} copy`; c.created = Date.now(); state.list.unshift(c); switchTo(c); UI.toast('Duplicated'); };
$('delSch').onclick = async () => {
  const ok = await UI.confirm({ title: `Delete “${sch.name}”?`, message: 'This removes the schematic. Download it first if you want a copy.', confirmText: 'Delete', danger: true });
  if (!ok) return;
  state.list = state.list.filter(s => s.id !== sch.id);
  if (!state.list.length) state.list.push(makeSchematic('New schematic', 'blank'));
  switchTo(state.list[0]); UI.toast('Deleted');
};
$('dzName').onclick = async () => {
  const v = await UI.prompt({ title: 'Rename schematic', fields: [{ key: 'n', label: 'Name', type: 'text', value: sch.name, maxlength: 40 }], validate: v => !v.n && 'Enter a name' });
  if (v) { sch.name = v.n; renderTitle(); save(); }
};
const okEnd = e => e && typeof e.part === 'string' && typeof e.pin === 'string';
function validSchematic(s) {
  return s && typeof s.name === 'string' && Array.isArray(s.parts) && Array.isArray(s.wires)
    && s.parts.every(p => p && LIBRARY[p.kind] && Number.isFinite(p.x) && Number.isFinite(p.y) && p.props && typeof p.props === 'object' && Object.values(p.props).every(v => typeof v === 'string' || Number.isFinite(v)))
    && s.wires.every(w => w && okEnd(w.a) && okEnd(w.b) && WIRE_TYPES[w.type]);
}
$('importFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const data = JSON.parse(await f.text()), s = data && data.schematic ? data.schematic : data;
    if (!validSchematic(s)) throw new Error('not a Hangar-X schematic file');
    const clean = str => String(str ?? '').slice(0, 200);
    const copy = { id: newId('s'), name: clean(s.name).slice(0, 40), template: 'blank', created: Date.now(),
      parts: s.parts.map(p => ({ id: String(p.id), kind: p.kind, x: p.x, y: p.y, rot: [0, 90, 180, 270].includes(p.rot) ? p.rot : 0, props: Object.fromEntries(Object.entries(p.props).map(([k, v]) => [k, typeof v === 'string' ? clean(v) : v])) })),
      wires: s.wires.map(w => ({ id: String(w.id), a: { part: String(w.a.part), pin: String(w.a.pin) }, b: { part: String(w.b.part), pin: String(w.b.pin) }, type: w.type, current: w.current === 'high' ? 'high' : 'low', ...(typeof w.net === 'string' && w.net ? { net: clean(w.net).slice(0, 20) } : {}) })),
      texts: (Array.isArray(s.texts) ? s.texts : []).filter(t => t && Number.isFinite(t.x) && Number.isFinite(t.y)).map(t => ({ id: String(t.id), x: t.x, y: t.y, text: clean(t.text), size: Number.isFinite(t.size) ? t.size : 14 })),
      shapes: (Array.isArray(s.shapes) ? s.shapes : []).filter(g => g && ['rect', 'line'].includes(g.type) && [g.x1, g.y1, g.x2, g.y2].every(Number.isFinite)).map(g => ({ id: String(g.id), type: g.type, x1: g.x1, y1: g.y1, x2: g.x2, y2: g.y2 })),
      meta: Object.fromEntries(Object.entries(s.meta && typeof s.meta === 'object' && !Array.isArray(s.meta) ? s.meta : {}).map(([k, v]) => [k, clean(v)])), notes: (Array.isArray(s.notes) ? s.notes : []).map(clean).slice(0, 8) };
    state.list.unshift(copy); switchTo(copy); UI.toast(`Imported “${copy.name}”`);
  } catch (err) { UI.toast(`Import failed: ${err.message}`, 4000); }
};

// =====================================================================
// Downloads: PDF (print), PNG, SVG, parts list (CSV), schematic file
// =====================================================================
function saveBlob(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
const safeName = () => sch.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'schematic';
// Standalone SVG of the whole sheet, without selection or hit areas
function sheetSVG(paper = true) {
  const keepSel = sel; sel = null; render();
  const clone = root.cloneNode(true);
  sel = keepSel; render();
  if (paper) clone.setAttribute('class', 'paper'); else clone.removeAttribute('class');
  clone.setAttribute('viewBox', `0 0 ${SHEET.w * G} ${SHEET.h * G}`);
  clone.setAttribute('width', SHEET.w * G); clone.setAttribute('height', SHEET.h * G);
  clone.querySelectorAll('.hit, .pin-hit, [data-layer="overlay"] > *').forEach(n => n.remove());
  if (!paper) clone.querySelectorAll('[data-layer="bg"] g').forEach(n => n.remove());          // keep drafting grid on paper
  return new XMLSerializer().serializeToString(clone);
}
function toPNG(scale = 2, paper = true) {
  return new Promise((resolve, reject) => {
    const img = new Image(), url = URL.createObjectURL(new Blob([sheetSVG(paper)], { type: 'image/svg+xml' }));
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = SHEET.w * G * scale; c.height = SHEET.h * G * scale;
      const ctx = c.getContext('2d'); ctx.fillStyle = paper ? '#fbf8ef' : '#0e1015'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); c.toBlob(b => b ? resolve(b) : reject(new Error('could not create PNG')), 'image/png');
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('could not draw the sheet')); };
    img.src = url;
  });
}
function printPDF() {
  UI.printHTML(`<!DOCTYPE html><html><head><title>${safeName()}</title><style>@page{size:A4 landscape;margin:8mm}html,body{margin:0}svg{width:100%;height:auto;display:block}</style></head><body>${sheetSVG()}</body></html>`);
}
$('download').onclick = async () => {
  const v = await UI.prompt({ title: 'Download', message: `“${sch.name}” on an A4 landscape sheet`, fields: [
    { key: 'f', label: 'Format', type: 'segmented', value: 'pdf', options: [
      { value: 'pdf', label: 'PDF (print)' }, { value: 'png', label: 'Picture (PNG)' }, { value: 'pngdark', label: 'Highlighted PNG' }, { value: 'svg', label: 'Vector (SVG)' },
      { value: 'csv', label: 'Parts list (CSV)' }, { value: 'hxs', label: 'Schematic file' } ] } ], submitText: 'Download' });
  if (!v) return;
  try {
    if (v.f === 'pdf') { printPDF(); UI.toast('In the print window, choose “Save as PDF”', 4000); }
    else if (v.f === 'png') { saveBlob(await toPNG(2, true), `${safeName()}.png`); UI.toast('Picture downloaded'); }
    else if (v.f === 'pngdark') { saveBlob(await toPNG(2, false), `${safeName()}-dark.png`); UI.toast('Highlighted picture downloaded'); }
    else if (v.f === 'svg') { saveBlob(new Blob([sheetSVG(root.classList.contains('paper'))], { type: 'image/svg+xml' }), `${safeName()}.svg`); UI.toast('SVG downloaded'); }
    else if (v.f === 'csv') {
      const q = s => `"${String(s).replace(/"/g, '""')}"`;
      const lines = [['Qty', 'Part', 'Value', 'References'].map(q).join(','), ...bom().map(r => [r.qty, r.name, r.value, r.refs.join(' ')].map(q).join(','))];
      saveBlob(new Blob([lines.join('\n')], { type: 'text/csv' }), `${safeName()}-parts.csv`); UI.toast('Parts list downloaded');
    } else {
      saveBlob(new Blob([JSON.stringify({ app: 'hangar-x', kind: 'schematic', version: 1, exported: new Date().toISOString(), schematic: sch }, null, 1)], { type: 'application/json' }), `${safeName()}.hxs`);
      UI.toast('Schematic file downloaded');
    }
  } catch (e) { UI.toast(`Download failed: ${e.message}`, 4000); }
};

// =====================================================================
// Keyboard
// =====================================================================
addEventListener('keydown', e => {
  if (document.body.classList.contains('modal-open') || /INPUT|TEXTAREA/.test(e.target?.tagName || '')) return;
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if (mod && k === 'y') { e.preventDefault(); redo(); }
  else if (mod && k === 'd') { e.preventDefault(); duplicateSel(); }
  else if (k === 'delete' || k === 'backspace') { if (sel) { e.preventDefault(); deleteSel(); } }
  else if (k === 'escape') { if (pending) { pending = null; L.overlay.textContent = ''; } else { sel = null; render(); renderProps(); } }
  else if (k === 'r') rotateSel();
  else if (k === 'f') fit();
  else if ({ v: 'select', w: 'wire', t: 'text', l: 'line', b: 'rect' }[k]) setTool({ v: 'select', w: 'wire', t: 'text', l: 'line', b: 'rect' }[k]);
});

// =====================================================================
// Start
// =====================================================================
drawBackground(); renderLibrary(); renderWireTypes(); setTool('select'); changed(); applyVB();
if (staleExample) (async () => {
  const s = state.list.find(x => x.example === staleExample);
  if (!s) return;
  const ok = await UI.confirm({
    title: 'Newer Hangar-X schematic available',
    message: 'This saved example sheet is from an earlier version of the Hangar-X templates. Update it to the latest template? (Your own changes to it would be replaced.)',
    confirmText: 'Update sheet',
  });
  if (!ok) { s.templateVer = EXAMPLE_VER; s.dirty = true; save(); return; }
  const fresh = makeSchematic(SCHEMATIC_TEMPLATES[staleExample].label, staleExample);
  Object.assign(s, { parts: fresh.parts, wires: fresh.wires, texts: [], shapes: [], meta: fresh.meta, notes: fresh.notes, templateVer: EXAMPLE_VER, dirty: false });
  sel = null; save(); changed(); fit(); UI.toast('Updated to the latest template');
})();
window.__sch = { get routeReport() { return routeReport; }, get sch() { return sch; }, render: () => changed(), create: t => { const s = makeSchematic(SCHEMATIC_TEMPLATES[t].label, t); state.list.unshift(s); switchTo(s); }, sheetSVG, toPNG, setTool };   // for testing

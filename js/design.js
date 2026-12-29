// Design workspace (3D model): build any aircraft from parts, inspect it in 3D,
// and download it. Uses three.js (vendored, MIT). UI.* modals come from js/ui.js.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { TransformControls } from '../vendor/three/TransformControls.js';
import { STLExporter } from '../vendor/three/STLExporter.js';
import { GLTFExporter } from '../vendor/three/GLTFExporter.js';
import { PART_TYPES, COLORS, TEMPLATES, buildDesign, newDesign, newPart, uidPart, autoBalance } from './design-model.js';

const $ = id => document.getElementById(id);
// UI (modals/toasts) is a global from js/ui.js, shared with modules through the global scope
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const r2 = v => Math.round(v * 100) / 100;
const fmt = (v, step) => step >= 1 ? String(Math.round(v)) : step >= 0.1 ? v.toFixed(1) : v.toFixed(2);

// =====================================================================
// Storage (designs are small JSON; kept in localStorage)
// =====================================================================
const KEY = 'hangarx.designs';
let state;
try { state = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { state = null; }
if (!state || !Array.isArray(state.designs) || !state.designs.length) {
  const first = newDesign('My Cessna', 'cessna');
  state = { designs: [first], currentId: first.id };
}
let design = state.designs.find(d => d.id === state.currentId) || state.designs[0];
// Example-project links (project.html): ?example=<template> opens that example, creating it once.
{
  const ex = new URLSearchParams(location.search).get('example');
  if (ex && TEMPLATES[ex]) {
    let d = state.designs.find(x => x.example === ex);
    if (!d) { d = newDesign(TEMPLATES[ex].label, ex); d.example = ex; state.designs.unshift(d); }
    design = d; state.currentId = d.id;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
    window.history.replaceState(null, '', location.pathname);   // window.: this file has its own undo "history"
  }
}
let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { UI.toast(`Couldn't save: ${e.message}`, 4000); }
    saveTimer = 0;
  }, 250);
}
// Leaving the page (another tab, closing, the phone switching apps) right after
// an edit: save now instead of losing the last change to the short save delay.
const flushSave = () => { if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* full: the toast already said so */ } } };
addEventListener('pagehide', flushSave);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSave(); });


// Undo / redo (per session)
const history = [], future = [];
function remember() { history.push(JSON.stringify(design.parts)); if (history.length > 80) history.shift(); future.length = 0; }
function undo() { if (!history.length) return UI.toast('Nothing to undo'); future.push(JSON.stringify(design.parts)); design.parts = JSON.parse(history.pop()); afterChange(); }
function redo() { if (!future.length) return UI.toast('Nothing to redo'); history.push(JSON.stringify(design.parts)); design.parts = JSON.parse(future.pop()); afterChange(); }

// =====================================================================
// Scene
// =====================================================================
const view = $('view');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.22;
view.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1e2636);
scene.fog = new THREE.Fog(0x1e2636, 700, 1500);
const camera = new THREE.PerspectiveCamera(38, 1, 1, 5000);
camera.position.set(140, 90, 150);

scene.add(new THREE.HemisphereLight(0xf3f7ff, 0x3b4860, 1.4));
const sun = new THREE.DirectionalLight(0xffffff, 2.0);
sun.position.set(120, 220, 90); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight(0xffdf9a, 0.8); rim.position.set(-150, 70, -160); scene.add(rim);
const fill = new THREE.DirectionalLight(0xbcd3ff, 0.9); fill.position.set(-120, 80, 140); scene.add(fill);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.ShadowMaterial({ opacity: 0.35 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const grid = new THREE.GridHelper(600, 60, 0xb88b26, 0x39455c);   // 10 cm squares
grid.material.transparent = true; grid.material.opacity = 0.68; scene.add(grid);

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true; orbit.dampingFactor = 0.08; orbit.target.set(0, 15, 0);
orbit.maxDistance = 1500; orbit.minDistance = 5; orbit.autoRotateSpeed = 1.2;

const gizmo = new TransformControls(camera, renderer.domElement);
gizmo.setTranslationSnap(0.5); gizmo.setRotationSnap(THREE.MathUtils.degToRad(5)); gizmo.setSize(0.9);
scene.add(gizmo.getHelper());
const selBox = new THREE.BoxHelper(undefined, 0xf1ab15); selBox.visible = false; scene.add(selBox);

let model = null, objects = new Map(), selectedId = null, tool = 'select', wire = false, spinProps = true, showCG = true, bal = null, xray = false, explodeF = 0, xrayMats = [], frameRaf = 0;

// CG marker (the classic black/yellow quartered ball) and the recommended CG band on the wing
const cgGroup = new THREE.Group(); scene.add(cgGroup);
function drawCG() {
  cgGroup.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); });
  cgGroup.clear(); cgGroup.visible = showCG;
  if (!bal || !bal.cg) return;
  const box = new THREE.Box3().setFromObject(model);
  const size = box.isEmpty() ? 100 : box.getSize(new THREE.Vector3()).length(), r = Math.max(1, size * 0.018);
  const ball = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const q = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12, i * Math.PI / 2, Math.PI / 2), new THREE.MeshBasicMaterial({ color: i % 2 ? 0x111111 : 0xf1ab15, depthTest: false }));
    q.renderOrder = 10; ball.add(q);
  }
  ball.position.copy(bal.cg); cgGroup.add(ball);
  const drop = new THREE.Line(new THREE.BufferGeometry().setFromPoints([bal.cg, new THREE.Vector3(bal.cg.x, 0, bal.cg.z)]),
    new THREE.LineDashedMaterial({ color: 0xf1ab15, dashSize: 1.5, gapSize: 1, depthTest: false }));
  drop.computeLineDistances(); drop.renderOrder = 9; cgGroup.add(drop);
  if (bal.wing && bal.wing.range) {
    const w = bal.wing, z1 = w.zLE - w.range[0] / 100 * w.mac, z2 = w.zLE - w.range[1] / 100 * w.mac;
    const band = new THREE.Mesh(new THREE.PlaneGeometry(w.half * 2, Math.abs(z1 - z2)),
      new THREE.MeshBasicMaterial({ color: 0xf1ab15, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthTest: false }));
    band.rotation.x = -Math.PI / 2; band.position.set(0, w.y + 2.2, (z1 + z2) / 2); band.renderOrder = 8; cgGroup.add(band);
  }
}

function resize() {
  const w = view.clientWidth, h = view.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false); renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(view);

// =====================================================================
// Build / refresh
// =====================================================================
function rebuild() {
  if (model) {
    scene.remove(model);
    // Free the old shapes on the graphics card (every edit rebuilds the model; shared
    // base materials are cached, cloned X-ray materials are tracked in xrayMats).
    model.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }
  for (const m of xrayMats) m.dispose();
  xrayMats = [];
  const built = buildDesign(design, { wire });
  model = built.root; objects = built.objects; scene.add(model);
  bal = built.balance; drawCG();
  applyXray(); applyExplode();
  renderStats(built.stats);
  attachSelection();
  $('emptyHint').hidden = design.parts.length > 0;
  // Shadow box follows the model size
  const box = new THREE.Box3().setFromObject(model), size = box.isEmpty() ? 100 : box.getSize(new THREE.Vector3()).length();
  const s = Math.max(60, size * 0.8), cam = sun.shadow.camera;
  cam.left = cam.bottom = -s; cam.right = cam.top = s; cam.updateProjectionMatrix();
}

function afterChange({ list = true, props = true } = {}) {
  rebuild();
  if (list) renderParts();
  if (props) renderProps();
  renderTitle();
  save();
}

function setSelBox(objs) {
  if (objs.length > 1) { const h = groupBounds(objs); selBox.setFromObject(h); h.geometry.dispose(); h.material.dispose(); }
  else selBox.setFromObject(objs[0]);
}
function attachSelection() {
  const objs = selectedId && objects.get(selectedId);
  if (objs && objs.length) {
    setSelBox(objs);
    selBox.visible = true;
    if (tool !== 'select' && !explodeF) { gizmo.attach(objs[0]); gizmo.setMode(tool); } else gizmo.detach();
  } else { selBox.visible = false; gizmo.detach(); }
  renderReadout();
}
// BoxHelper around a main part and its mirror copy
function groupBounds(objs) {
  const box = new THREE.Box3(); objs.forEach(o => box.expandByObject(o));
  const helper = new THREE.Mesh(new THREE.BoxGeometry(...box.getSize(new THREE.Vector3()).toArray()));
  helper.position.copy(box.getCenter(new THREE.Vector3())); helper.updateMatrixWorld();
  return helper;
}

const part = id => design.parts.find(p => p.id === id);
function select(id) { selectedId = id; attachSelection(); renderParts(); renderProps(); }

// =====================================================================
// Picking in 3D
// =====================================================================
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let downAt = null;
renderer.domElement.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!downAt || gizmo.dragging) return;
  if (Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;     // it was a drag, not a click
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObject(model, true).find(h => h.object.material && !h.object.userData.noPick && !(xray && h.object.material.opacity < 0.2));   // X-ray: pick what's inside   // skips propeller discs
  let o = hit && hit.object;
  while (o && !o.userData.partId) o = o.parent;
  select(o ? o.userData.partId : null);
});

// Moving / rotating with the gizmo
gizmo.addEventListener('dragging-changed', e => {
  orbit.enabled = !e.value;
  if (e.value) remember();
  else commitGizmo();
});
gizmo.addEventListener('objectChange', () => {
  const objs = objects.get(selectedId); if (!objs) return;
  const [main, mirror] = objs;
  if (mirror) { mirror.position.set(-main.position.x, main.position.y, main.position.z); mirror.rotation.set(main.rotation.x, -main.rotation.y, -main.rotation.z); }
  setSelBox(objs);
  renderReadout(main);
});
function commitGizmo() {
  const p = part(selectedId), main = objects.get(selectedId)?.[0];
  if (!p || !main) return;
  p.pos = main.position.toArray().map(r2);
  p.rot = [main.rotation.x, main.rotation.y, main.rotation.z].map(v => r2(THREE.MathUtils.radToDeg(v)));
  afterChange({ list: false });
}

// =====================================================================
// Tools, views, display toggles
// =====================================================================
function setTool(t) {
  tool = t;
  document.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === t)));
  if (t !== 'select' && !selectedId) UI.toast('Select a part first: tap it in 3D or in the list');
  attachSelection();
}
document.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));

function frame(dir) {
  cancelAnimationFrame(frameRaf); frameRaf = 0;
  const box = new THREE.Box3().setFromObject(model);
  const ctr = box.isEmpty() ? new THREE.Vector3(0, 10, 0) : box.getCenter(new THREE.Vector3());
  const radius = box.isEmpty() ? 60 : box.getSize(new THREE.Vector3()).length() / 2;
  const vfov = THREE.MathUtils.degToRad(camera.fov), hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
  const dist = radius / Math.sin(Math.min(vfov, hfov) / 2) * 0.92;
  const to = ctr.clone().add(dir.clone().normalize().multiplyScalar(dist));
  const from = camera.position.clone(), fromT = orbit.target.clone(), t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / 450), e = 1 - Math.pow(1 - k, 3);
    camera.position.lerpVectors(from, to, e); orbit.target.lerpVectors(fromT, ctr, e);
    frameRaf = k < 1 ? requestAnimationFrame(step) : 0;
  };
  frameRaf = requestAnimationFrame(step);
}
const VIEWS = { iso: new THREE.Vector3(1, 0.62, 1.05), top: new THREE.Vector3(0, 1, 0.001), side: new THREE.Vector3(1, 0.02, 0), front: new THREE.Vector3(0, 0.02, 1) };
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => frame(VIEWS[b.dataset.view]));

const toggle = (id, fn) => { const b = $(id); b.onclick = () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); fn(on); }; };
toggle('tSpin', on => { spinProps = on; });
toggle('tAuto', on => { orbit.autoRotate = on; });
toggle('tWire', on => { wire = on; rebuild(); });
toggle('tGrid', on => { grid.visible = on; });
toggle('tCG', on => { showCG = on; cgGroup.visible = on && !explodeF; });
toggle('tXray', on => { xray = on; rebuild(); });

// X-ray: the shell (frame plates, arms, fuselage, wings, case, canopy) and the
// propellers turn see-through so the electronics inside show. Materials are
// shared between parts, so see-through copies are made per rebuild.
const SHELL_TYPES = new Set(['fuselage', 'wing', 'fin', 'canopy', 'propeller']);
const SHELL_NAME = /plate|frame|arm|case|cover|shell|canopy|fuselage|landing|gear|leg|body/i;
function applyXray() {
  if (!xray || !model) return;
  const copies = new Map();
  for (const o of model.children) {
    const p = part(o.userData.partId); if (!p || !(SHELL_TYPES.has(p.type) || SHELL_NAME.test(p.name))) continue;
    o.traverse(m => {
      if (!m.isMesh || !m.material || m.userData.noPick) return;
      let c = copies.get(m.material);
      if (!c) { c = m.material.clone(); c.transparent = true; c.opacity = 0.14; c.depthWrite = false; copies.set(m.material, c); xrayMats.push(c); }
      m.material = c; m.castShadow = false;
    });
  }
}
// Exploded view: parts move out from the middle, and each height level is lifted
// a little more than the one below, so stacked boards come apart. Only the view
// changes: weights, balance and sizes use the real positions.
function applyExplode() {
  if (!model) return;
  const kids = model.children;
  kids.forEach(o => { if (!o.userData.base) o.userData.base = o.position.clone(); o.position.copy(o.userData.base); });
  cgGroup.visible = showCG && !explodeF;
  if (!explodeF) { model.updateMatrixWorld(true); return; }
  model.updateMatrixWorld(true);
  const all = new THREE.Box3().setFromObject(model), mid = all.getCenter(new THREE.Vector3()), tall = Math.max(4, all.getSize(new THREE.Vector3()).length());
  const centres = kids.map(o => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()));
  const levels = [...new Set(centres.map(c => Math.round(c.y * 2) / 2))].sort((a, b) => a - b);
  const step = tall * 0.05;
  kids.forEach((o, i) => {
    const c = centres[i], lvl = levels.indexOf(Math.round(c.y * 2) / 2);
    o.position.x += (c.x - mid.x) * 0.7 * explodeF;
    o.position.z += (c.z - mid.z) * 0.7 * explodeF;
    o.position.y += (lvl - (levels.length - 1) / 2) * step * explodeF;
  });
  model.updateMatrixWorld(true);
}
$('explode').oninput = e => {
  const was = explodeF; explodeF = +e.target.value;
  applyExplode();
  if (!!was !== !!explodeF) { attachSelection(); if (explodeF && tool !== 'select') UI.toast('Moving parts is paused while the view is exploded'); }
  else { const objs = selectedId && objects.get(selectedId); if (objs && objs.length) setSelBox(objs); }
};

// =====================================================================
// Left panel: parts list
// =====================================================================
function renderParts() {
  const list = $('partList'); list.textContent = '';
  $('partCount').textContent = design.parts.length || '';
  for (const p of design.parts) {
    const row = el('button', 'part-row' + (p.id === selectedId ? ' on' : '')); row.type = 'button';
    row.setAttribute('role', 'option'); row.setAttribute('aria-selected', String(p.id === selectedId));
    const dot = el('i', 'swatch'); dot.style.background = '#' + COLORS[p.color].toString(16).padStart(6, '0');
    const txt = el('span', 'part-txt');
    txt.append(el('b', null, p.name), el('small', null, PART_TYPES[p.type].label.split(' (')[0] + (p.mirror ? ' · ×2' : '')));
    row.append(dot, txt);
    row.onclick = () => select(p.id === selectedId ? null : p.id);
    list.appendChild(row);
  }
  if (!design.parts.length) list.appendChild(el('p', 'hint', 'No parts yet.'));
}

// =====================================================================
// Right panel: properties of the selected part
// =====================================================================
// lo / hi: what may be typed (the slider's own range is only the usual one)
function numberRow(container, { label, unit, min, max, step, get, set, lo = -1e6, hi = 1e6 }) {
  const row = el('div', 'prop-row');
  const head = el('div', 'prop-head');
  head.appendChild(el('span', 'prop-label', label));
  const chip = el('button', 'prop-val'); chip.type = 'button';
  const show = () => { chip.textContent = `${fmt(get(), step)}${unit ? ' ' + unit : ''}`; };
  show(); head.appendChild(chip); row.appendChild(head);
  const slider = el('input'); slider.type = 'range'; slider.min = min; slider.max = max; slider.step = step;
  slider.value = Math.min(max, Math.max(min, get()));
  let touched = false;
  slider.addEventListener('pointerdown', () => { if (!touched) { remember(); touched = true; } });
  slider.addEventListener('keydown', () => { if (!touched) { remember(); touched = true; } });
  slider.addEventListener('input', () => { set(+slider.value); show(); scheduleRebuild(); });
  slider.addEventListener('change', () => { touched = false; renderParts(); renderTitle(); save(); });
  chip.onclick = async () => {
    const v = await UI.prompt({ title: label, fields: [{ key: 'v', label: `${label}${unit ? ` (${unit})` : ''}`, type: 'number', value: fmt(get(), step), step, min: lo, max: hi }] });
    if (!v) return;
    remember(); set(v.v); slider.value = v.v; show(); afterChange({ props: false });
  };
  row.appendChild(slider);
  container.appendChild(row);
}
let rebuildQueued = false;
function scheduleRebuild() { if (rebuildQueued) return; rebuildQueued = true; requestAnimationFrame(() => { rebuildQueued = false; rebuild(); }); }

function segRow(container, label, options, current, onPick) {
  const wrap = el('div', 'prop-row');
  wrap.appendChild(el('span', 'prop-label', label));
  const seg = el('div', 'seg wrap');
  for (const [v, text, swatch] of options) {
    const b = el('button', 'seg-btn' + (swatch ? ' sw' : ''), swatch ? '' : text); b.type = 'button';
    if (swatch) { b.style.setProperty('--sw', swatch); b.title = text; b.setAttribute('aria-label', text); }
    b.setAttribute('aria-pressed', String(v === current));
    b.onclick = () => { if (v !== current) onPick(v); };
    seg.appendChild(b);
  }
  wrap.appendChild(seg); container.appendChild(wrap);
}

function renderProps() {
  const box = $('props'); box.textContent = '';
  const p = part(selectedId);
  if (!p) {
    const head = el('div', 'dz-card-head');
    head.appendChild(el('h3', null, 'How to build'));
    const ib = el('button', 'info-btn', 'i'); ib.type = 'button';
    ib.dataset.infoTitle = 'How to build in 3D';
    ib.dataset.infoBody = 'Tap a part in 3D or in the list to edit it. Move / Rotate: drag the arrows and rings (snaps to 0.5 cm and 5°). Mirror makes a matching left/right copy. Tap any number to type an exact value. Keys: V select · G move · R rotate · Del delete · Ctrl+D duplicate · Ctrl+Z undo · F frame.';
    ib.setAttribute('aria-label', 'How to build info');
    head.appendChild(ib);
    box.appendChild(head);
    return;
  }
  const head = el('div', 'dz-card-head');
  const name = el('button', 'prop-name', p.name); name.type = 'button'; name.title = 'Rename';
  name.onclick = async () => { const v = await UI.prompt({ title: 'Rename part', fields: [{ key: 'n', label: 'Name', type: 'text', value: p.name, maxlength: 40 }], validate: v => !v.n && 'Enter a name' }); if (v) { remember(); p.name = v.n; afterChange(); } };
  head.append(name, el('span', 'pill', PART_TYPES[p.type].label.split(' (')[0]));
  box.appendChild(head);

  segRow(box, 'Color', Object.keys(COLORS).map(c => [c, c, '#' + COLORS[c].toString(16).padStart(6, '0')]), p.color, v => { remember(); p.color = v; afterChange(); });
  segRow(box, 'Mirror left/right', [[true, 'On'], [false, 'Off']], !!p.mirror, v => { remember(); p.mirror = v; afterChange(); });
  const def = PART_TYPES[p.type];
  if (def.choice) segRow(box, def.choice.label, def.choice.options, p.p[def.choice.key], v => { remember(); p.p[def.choice.key] = v; afterChange(); });

  const sec = t => box.appendChild(el('div', 'prop-sec', t));
  sec('Size');
  for (const [key, label, unit, min, max, step] of def.params)
    numberRow(box, { label, unit, min, max, step, lo: min, hi: ['cm', 'mm', 'in'].includes(unit) ? max * 5 : max, get: () => p.p[key], set: v => { p.p[key] = v; } });
  sec('Weight');
  numberRow(box, { label: p.estimate ? 'Weight (typical, please weigh)' : 'Weight', unit: 'g', min: 0, max: 3000, step: 1, lo: 0, hi: 1e5, get: () => +p.mass || 0, set: v => { p.mass = v; delete p.estimate; } });
  if (p.type === 'motor') numberRow(box, { label: 'Max thrust (from datasheet)', unit: 'g', min: 0, max: 8000, step: 10, lo: 0, hi: 1e5, get: () => +p.thrust || 0, set: v => { p.thrust = v; } });
  if (p.mirror) box.appendChild(el('p', 'hint', 'Mirrored: the weight counts twice (left and right).'));
  sec('Position');
  ['X (right)', 'Y (up)', 'Z (forward)'].forEach((label, i) =>
    numberRow(box, { label, unit: 'cm', min: i === 1 ? -20 : -200, max: 200, step: 0.5, get: () => p.pos[i], set: v => { p.pos[i] = v; } }));
  sec('Rotation');
  ['Pitch (X)', 'Yaw (Y)', 'Roll (Z)'].forEach((label, i) =>
    numberRow(box, { label, unit: '°', min: -180, max: 180, step: 1, get: () => p.rot[i], set: v => { p.rot[i] = v; } }));

  const actions = el('div', 'btn-row');
  const dup = el('button', 'btn', 'Duplicate'); dup.type = 'button'; dup.onclick = duplicatePart;
  const del = el('button', 'btn danger', 'Delete'); del.type = 'button'; del.onclick = deletePart;
  actions.append(dup, del); box.appendChild(actions);
}

function renderStats(stats) {
  const box = $('stats'); box.textContent = '';
  for (const s of stats) {
    if (s.section) { box.appendChild(el('div', 'prop-sec', s.section)); continue; }
    if (s.note) { box.appendChild(el('p', 'hint', s.note)); continue; }
    if (s.fix) {
      const b = el('button', 'btn primary fix-btn', `Balance it: move battery ${s.value}`); b.type = 'button';
      b.onclick = () => { remember(); const f = autoBalance(design); afterChange(); if (f) UI.toast(`${f.name} moved ${f.dz > 0 ? 'forward' : 'back'} ${Math.abs(f.dz).toFixed(1)} cm`); };
      box.appendChild(b); continue;
    }
    const row = el('div', 'stat' + (s.warn ? ' warn' : ''));
    row.append(el('span', null, s.label), el('b', null, s.value));
    box.appendChild(row);
    if (s.hint) box.appendChild(el('div', 'stat-hint' + (s.warn ? ' warn' : ''), s.hint));
  }
  // Use this design's weight for the aircraft profile in use (Settings -> Aircraft),
  // so the Live screen and the flight log work with the same numbers.
  if (bal && bal.mass > 0 && typeof Settings !== 'undefined') {
    const cur = Settings.get(), g = Math.round(bal.mass);
    const b = el('button', 'btn', cur.weightG === g ? `Profile “${cur.aircraftName}” uses this weight` : `Use ${g} g for “${cur.aircraftName}”`); b.type = 'button';
    b.disabled = cur.weightG === g;
    b.onclick = () => { Settings.save({ ...Settings.get(), weightG: g }); UI.toast(`“${cur.aircraftName}” is now ${g} g (Settings → Aircraft)`); renderStats(stats); };
    box.appendChild(b);
  }
}

function renderReadout(obj) {
  const p = part(selectedId), r = $('readout');
  if (!p) { r.textContent = `${design.parts.length} parts · drag to orbit · scroll or pinch to zoom`; return; }
  const pos = obj ? obj.position.toArray() : p.pos;
  const rot = obj ? [obj.rotation.x, obj.rotation.y, obj.rotation.z].map(v => THREE.MathUtils.radToDeg(v)) : p.rot;
  r.textContent = `${p.name}  ·  X ${pos[0].toFixed(1)}  Y ${pos[1].toFixed(1)}  Z ${pos[2].toFixed(1)} cm  ·  ${rot.map(v => v.toFixed(0)).join(' / ')}°`;
}

function renderTitle() {
  $('dzName').textContent = design.name;
  $('dzSub').textContent = `${TEMPLATES[design.template]?.label || 'Custom'} · ${state.designs.length} design${state.designs.length === 1 ? '' : 's'}`;
  document.title = `Hangar-X · ${design.name}`;
}

// =====================================================================
// Part actions
// =====================================================================
async function addPart() {
  const v = await UI.prompt({ title: 'Add a part', fields: [
    { key: 'type', label: 'Part type', type: 'segmented', value: 'wing', options: Object.entries(PART_TYPES).map(([k, t]) => ({ value: k, label: t.label.split(' (')[0] })) },
  ], submitText: 'Add' });
  if (!v) return;
  remember();
  const np = newPart(v.type);
  const ref = part(selectedId);                          // place it next to the selected part
  if (ref) np.pos = [ref.pos[0], ref.pos[1] + 5, ref.pos[2]];
  design.parts.push(np); selectedId = np.id;
  afterChange();
  if (tool === 'select') setTool('translate');
  UI.toast(`${np.name} added · drag the arrows to place it`);
}
function duplicatePart() {
  const p = part(selectedId); if (!p) return;
  remember();
  const c = JSON.parse(JSON.stringify(p)); c.id = uidPart(); c.name = `${p.name} copy`; c.pos[0] += 5;
  design.parts.push(c); selectedId = c.id; afterChange(); UI.toast('Duplicated');
}
function deletePart() {
  const p = part(selectedId); if (!p) return;
  remember();
  design.parts = design.parts.filter(q => q.id !== p.id); selectedId = null;
  afterChange(); UI.toast(`${p.name} deleted · Ctrl+Z to undo`);
}
$('addPart').onclick = addPart;

// =====================================================================
// Design actions
// =====================================================================
function switchTo(d) {
  design = d; state.currentId = d.id; selectedId = null; history.length = future.length = 0;
  afterChange(); frame(VIEWS.iso);
}
$('newDesign').onclick = async () => {
  const v = await UI.prompt({ title: 'New design', fields: [
    { key: 'name', label: 'Name', type: 'text', value: '', placeholder: 'e.g. Trainer v1', maxlength: 40 },
    { key: 'template', label: 'Start from', type: 'segmented', value: 'cessna', options: Object.entries(TEMPLATES).map(([k, t]) => ({ value: k, label: t.label })) },
  ], submitText: 'Create', validate: v => !v.name && 'Give it a name' });
  if (!v) return;
  const d = newDesign(v.name, v.template); state.designs.unshift(d); switchTo(d); UI.toast(`${d.name} created`);
};
$('openDesign').onclick = async () => {
  const v = await UI.prompt({ title: 'Open design', fields: [
    { key: 'id', label: `Your designs (${state.designs.length})`, type: 'segmented', value: design.id, options: state.designs.map(d => ({ value: d.id, label: d.name })) },
  ], submitText: 'Open', actions: [{ label: 'Import a design file…', onClick: () => $('importFile').click() }] });
  if (v) { const d = state.designs.find(d => d.id === v.id); if (d) switchTo(d); }
};
$('dupDesign').onclick = () => {
  const c = JSON.parse(JSON.stringify(design)); c.id = `d${Date.now().toString(36)}`; c.name = `${design.name} copy`; c.created = Date.now();
  state.designs.unshift(c); switchTo(c); UI.toast('Design duplicated');
};
$('delDesign').onclick = async () => {
  const ok = await UI.confirm({ title: `Delete “${design.name}”?`, message: 'This removes the design and all its parts. Download it first if you want a copy.', confirmText: 'Delete', danger: true });
  if (!ok) return;
  state.designs = state.designs.filter(d => d.id !== design.id);
  if (!state.designs.length) state.designs.push(newDesign('My Cessna', 'cessna'));
  switchTo(state.designs[0]); UI.toast('Design deleted');
};
$('dzName').onclick = async () => {
  const v = await UI.prompt({ title: 'Rename design', fields: [{ key: 'n', label: 'Name', type: 'text', value: design.name, maxlength: 40 }], validate: v => !v.n && 'Enter a name' });
  if (v) { design.name = v.n; renderTitle(); save(); }
};

// Import a design file (.hxd / .json), checking its shape first
const finite = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
function validDesign(d) {
  return d && typeof d.name === 'string' && Array.isArray(d.parts) && d.parts.every(p => p && PART_TYPES[p.type] && typeof p.name === 'string'
    && COLORS[p.color] !== undefined && finite(p.pos) && finite(p.rot) && p.p && typeof p.p === 'object'
    && Object.values(p.p).every(v => Number.isFinite(v) || typeof v === 'string'));
}
$('importFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text()), d = data && data.design ? data.design : data;
    if (!validDesign(d)) throw new Error('not a Hangar-X design file');
    const copy = { id: `d${Date.now().toString(36)}`, name: String(d.name).slice(0, 40), template: TEMPLATES[d.template] ? d.template : 'blank', created: Date.now(),
      parts: d.parts.map(p => ({ id: uidPart(), type: p.type, name: p.name.slice(0, 40), color: p.color, pos: p.pos, rot: p.rot, mirror: !!p.mirror, p: { ...p.p },
        ...(p.role ? { role: String(p.role) } : {}),
        // weight & balance data travels with the file too (it was dropped before)
        ...(Number.isFinite(+p.mass) && +p.mass >= 0 && p.mass !== undefined ? { mass: +p.mass } : {}),
        ...(p.estimate ? { estimate: true } : {}),
        ...(Number.isFinite(+p.thrust) && +p.thrust > 0 ? { thrust: +p.thrust } : {}) })) };
    state.designs.unshift(copy); switchTo(copy); UI.toast(`Imported “${copy.name}”`);
  } catch (err) { UI.toast(`Import failed: ${err.message}`, 4000); }
};

// =====================================================================
// Downloads: PNG, STL (3D printing), GLB (3D model), design file
// =====================================================================
function saveBlob(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const safeName = () => design.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'design';
// A copy of the model without propeller discs and helpers, for exporting
// onlyPart: just that part (for printing one piece; mirrored copies included).
function exportable(scaleToMm = false, onlyPart = null) {
  const g = new THREE.Group();
  model.updateMatrixWorld(true);
  model.traverse(o => {
    if (!o.isMesh || (o.material.transparent && o.material.opacity < 0.2)) return;
    let q = o; while (q && !q.userData.partId) q = q.parent;
    const pid = q ? q.userData.partId : null;
    if (onlyPart && pid !== onlyPart) return;
    const m = new THREE.Mesh(o.geometry.clone().applyMatrix4(o.matrixWorld), o.material);
    m.name = pid ? part(pid)?.name || 'part' : 'part';
    g.add(m);
  });
  if (scaleToMm) g.scale.setScalar(10);
  g.updateMatrixWorld(true);
  return g;
}
function disposeExport(g) { g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
$('download').onclick = async () => {
  const v = await UI.prompt({ title: 'Download', message: `“${design.name}”`, fields: [
    { key: 'f', label: 'Format', type: 'segmented', value: 'png', options: [
      { value: 'png', label: 'Picture (PNG)' }, { value: 'stl', label: '3D print (STL)' },
      ...(selectedId ? [{ value: 'stlpart', label: `Only “${(part(selectedId) || {}).name || 'part'}” (STL)` }] : []),
      { value: 'glb', label: '3D model (GLB)' }, { value: 'hxd', label: 'Design file' } ] },
  ], submitText: 'Download' });
  if (!v) return;
  try {
    if (v.f === 'png') {
      const was = [gizmo.getHelper().visible, selBox.visible]; gizmo.getHelper().visible = false; selBox.visible = false;
      renderer.render(scene, camera);
      renderer.domElement.toBlob(b => { if (!b) return UI.toast('Could not create PNG', 4000); saveBlob(b, `${safeName()}.png`); UI.toast('Picture downloaded'); });
      [gizmo.getHelper().visible, selBox.visible] = was;
    } else if (v.f === 'stl') {
      const exp = exportable(true);
      try {
        const data = new STLExporter().parse(exp, { binary: true });
        saveBlob(new Blob([data], { type: 'model/stl' }), `${safeName()}.stl`);
      } finally { disposeExport(exp); }
      UI.toast('STL of the whole model (millimeters). To 3D-print one piece, select it first and choose "Only …".', 5000);
    } else if (v.f === 'stlpart') {
      const p = part(selectedId), exp = exportable(true, selectedId);
      try {
        const data = new STLExporter().parse(exp, { binary: true });
        saveBlob(new Blob([data], { type: 'model/stl' }), `${safeName()}-${(p.name || 'part').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-')}.stl`);
      } finally { disposeExport(exp); }
      UI.toast(`STL of “${p.name}” (millimeters, true size)`, 3500);
    } else if (v.f === 'glb') {
      const exp = exportable(false);
      try {
        const buf = await new GLTFExporter().parseAsync(exp, { binary: true });
        saveBlob(new Blob([buf], { type: 'model/gltf-binary' }), `${safeName()}.glb`);
      } finally { disposeExport(exp); }
      UI.toast('GLB downloaded (units: centimeters)', 3500);
    } else {
      const data = { app: 'hangar-x', kind: 'design', version: 1, exported: new Date().toISOString(), design };
      saveBlob(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }), `${safeName()}.hxd`);
      UI.toast('Design file downloaded');
    }
  } catch (e) { UI.toast(`Download failed: ${e.message}`, 4000); }
};

// =====================================================================
// Keyboard shortcuts
// =====================================================================
addEventListener('keydown', e => {
  if (document.body.classList.contains('modal-open') || /INPUT|TEXTAREA/.test(e.target?.tagName || '') && e.target?.type !== 'range') return;
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if (mod && k === 'y') { e.preventDefault(); redo(); }
  else if (mod && k === 'd') { e.preventDefault(); duplicatePart(); }
  else if (k === 'delete' || k === 'backspace') { if (selectedId) { e.preventDefault(); deletePart(); } }
  else if (k === 'v') setTool('select');
  else if (k === 'g') setTool('translate');
  else if (k === 'r') setTool('rotate');
  else if (k === 'escape') select(null);
  else if (k === 'f') { const o = objects.get(selectedId); if (o) frameObject(o[0]); else frame(VIEWS.iso); }
});
function frameObject(o) {
  const box = new THREE.Box3().setFromObject(o), ctr = box.getCenter(new THREE.Vector3());
  const dir = camera.position.clone().sub(orbit.target);
  if (dir.lengthSq() < 1e-6) dir.set(1, 0.62, 1.05);
  const dist = Math.max(20, box.getSize(new THREE.Vector3()).length() * 1.6);
  orbit.target.copy(ctr); camera.position.copy(ctr.clone().add(dir.normalize().multiplyScalar(dist)));
}

// =====================================================================
// Loop
// =====================================================================
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (spinProps && model) model.traverse(o => { if (o.userData.spin) o.userData.spin.rotation.z += (o.userData.dir || -1) * dt * 40; });
  if (renderer.getContext?.()?.isContextLost?.()) return;
  orbit.update();
  renderer.render(scene, camera);
}

resize();
afterChange();
frame(VIEWS.iso);
requestAnimationFrame(loop);
window.__design = { get design() { return design; }, refresh: () => afterChange(), select, setTool, create: t => { const d = newDesign(TEMPLATES[t].label, t); state.designs.unshift(d); switchTo(d); }, undo, frame: () => frame(VIEWS.iso), cam: () => [camera.position.clone().sub(orbit.target).normalize().toArray().map(v => +v.toFixed(3)), camera.up.toArray()] };   // for testing

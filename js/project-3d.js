// project-3d.js — 2-up side-by-side 3D cards (Transmitter + Quad/Cessna/DA-40)
// + Fullscreen Interactive 3D Inspector (explode/disintegrate slider, X-ray,
// click-to-highlight part raycasting, view presets, labels).
import * as THREE from 'three';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { buildTransmitter, buildCraft } from './assembly.js';

const $ = id => document.getElementById(id);
const PID = document.body?.dataset?.project || 'q', page = (typeof HX_PROJECTS !== 'undefined' && HX_PROJECTS[PID]?.page) || {};
// The models beside the transmitter: [builder key, short name]
const CRAFTS = page.crafts || (PID === 'c' ? [['hxc172', 'C172'], ['hxda40', 'DA-40']] : [['hxquad', 'Quad']]);
// A project with models of its own names their file: MODELS = { key: { title, build, iso, view } }
const OWN = page.models ? (await import(page.models)).MODELS : {}, FIRST = page.firstModel || ['hxtx', 'Transmitter'];
const host = $('view3d');
if (!host) throw new Error('missing #view3d');

const VIEWS = { iso: [-0.75, 0.8, -1.25], top: [0.001, 1, -0.02], front: [0, 0.3, 1], behind: [0, 0.5, -1] };
let xray = false, helpers = true, craftKey = CRAFTS[0][0];

// Build the 2-up side-by-side preview grid (50% TX, 50% Aircraft) inside #model
const modelSec = host.closest('.proj-card');
const oldTools = modelSec?.querySelector('.proj-3d-tools');
if (oldTools) oldTools.hidden = true;
const oldSeg = modelSec?.querySelector('.dz-card-head .seg');
if (oldSeg) oldSeg.hidden = true;

host.className = 'p3d-grid';
host.innerHTML = `
  <button type="button" class="p3d-card" data-inspect="${FIRST[0]}" aria-label="Inspect ${FIRST[1]} in 3D">
    <div class="p3d-head"><b>${FIRST[1]}</b><span class="p3d-tag">Inspect ⤢</span></div>
    <div class="p3d-thumb" id="thumbTx"><span class="hint">Rendering…</span></div>
  </button>
  <div class="p3d-card p3d-card-wrap">
    <div class="p3d-head">
      <b>${page.craftTitle || (PID === 'c' ? 'Aircraft' : 'Quadcopter')}</b>
      ${CRAFTS.length > 1 ? `<div class="p3d-mini-seg">${CRAFTS.map(([k, l], i) => `<button type="button"${i ? '' : ' class="on"'} data-pick-craft="${k}">${l}</button>`).join('')}</div>` : ''}
      <button type="button" class="p3d-tag" data-inspect-craft="1">Inspect ⤢</button>
    </div>
    <button type="button" class="p3d-thumb" id="thumbCraft" data-inspect-craft="1" aria-label="Inspect aircraft in 3D"><span class="hint">Rendering…</span></button>
  </div>`;

// Build Fullscreen 3D Inspector Modal
const modal = document.createElement('div');
modal.className = 'p3d-modal';
modal.hidden = true;
modal.setAttribute('role', 'dialog');
modal.setAttribute('aria-modal', 'true');
modal.innerHTML = `
  <div class="p3d-mbar">
    <b id="p3dTitle">3D Inspector</b>
    <button type="button" class="btn sm p3d-solder" id="p3dSolder" title="Build this board on perfboard, one step at a time">🔧 <span>Solder it step by step</span></button>
    <div class="seg"><button type="button" class="seg-btn" data-mview="iso">3D</button><button type="button" class="seg-btn" data-mview="top">Top</button><button type="button" class="seg-btn" data-mview="front">Front</button><button type="button" class="seg-btn" data-mview="behind">Behind</button></div>
    <button type="button" class="btn sm" id="p3dSpin" title="Toggle turntable (S)">Spin</button>
    <button type="button" class="btn sm" id="p3dXray" hidden>X-ray</button>
    <button type="button" class="btn sm on" id="p3dLabels">Labels</button>
    <span class="spacer"></span>
    <button type="button" class="btn primary sm" id="p3dClose">Close ✕</button>
  </div>
  <div class="p3d-stage" id="p3dStage"></div>
  <svg class="p3d-lines" id="p3dLines" aria-hidden="true"></svg>
  <div class="p3d-tags" id="p3dTags"></div>
  <div class="p3d-dock">
    <button type="button" class="btn primary sm" id="p3dGo">Take it apart</button>
    <input type="range" id="p3dExplode" min="0" max="1" step="0.01" value="0" aria-label="How far the parts are pulled apart">
    <span class="p3d-tip">Tap a part to see its name</span>
  </div>
  <div class="p3d-part-card" id="p3dPartCard" hidden>
    <b id="p3dPartName"></b>
    <span id="p3dPartWeight"></span>
    <button type="button" class="sv-tip-x" id="p3dPartClear" aria-label="Clear selection">×</button>
  </div>`;
document.body.appendChild(modal);

let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); }
catch {
  $('thumbTx').textContent = 'No WebGL';
  $('thumbCraft').textContent = 'No WebGL';
}

const scene = new THREE.Scene();
// studio backdrop: soft light behind the model, so black plastic stands out
{ const c = document.createElement('canvas'); c.width = 512; c.height = 320; const g = c.getContext('2d'), gr = g.createRadialGradient(256, 165, 20, 256, 165, 330);
  gr.addColorStop(0, '#4a4c52'); gr.addColorStop(0.5, '#26272b'); gr.addColorStop(1, '#0d0e10'); g.fillStyle = gr; g.fillRect(0, 0, 512, 320);
  scene.background = new THREE.CanvasTexture(c); scene.background.colorSpace = THREE.SRGBColorSpace; }
const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 2000);
scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3a3e, 1.5));
const key = new THREE.DirectionalLight(0xffffff, 2.25); key.position.set(40, 80, 50); key.castShadow = true;
key.shadow.mapSize.set(1024, 1024); key.shadow.camera.left = key.shadow.camera.bottom = -65; key.shadow.camera.right = key.shadow.camera.top = 65;
key.shadow.bias = -0.0006; scene.add(key);
const rim = new THREE.DirectionalLight(0xffdf9a, 0.9); rim.position.set(-50, 35, -60); scene.add(rim);
const fill = new THREE.DirectionalLight(0xdfe6f2, 1.0); fill.position.set(-45, 28, 55); scene.add(fill);
const studioPad = new THREE.Mesh(
  new THREE.CircleGeometry(70, 64),
  (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 30, 128, 128, 128);
    gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    return new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.9, metalness: 0.05, transparent: true, alphaMap: new THREE.CanvasTexture(c) }); })()
);
studioPad.rotation.x = -Math.PI / 2; studioPad.position.y = -0.03; studioPad.receiveShadow = true; scene.add(studioPad);
const grid = new THREE.GridHelper(110, 22, 0xb88b26, 0x55575e); grid.material.transparent = true; grid.material.opacity = 0.32; scene.add(grid);

if (renderer) {
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.24;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
}

const controls = renderer ? new OrbitControls(camera, renderer.domElement) : null;
if (controls) { controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.49; }

let model = null, activeKey = null, baseParts = [], selectedPart = null, origEmissive = [];
// Two-level explode: nothing selected = the whole model comes apart into its parts;
// a part selected = that part comes apart into its pieces and everything else fades back.
let globalAmt = 0, subAmt = 0, dimmed = [], tween = 0;
const CRAFT = { hxquad: 'quad', hxc172: 'cessna', hxda40: 'da40', hxq400: 'q400' };
const buildModel = (k, opts) => (OWN[k] ? OWN[k].build(opts) : k === 'hxtx' ? buildTransmitter(opts) : buildCraft(CRAFT[k], opts));

// Where each part goes when the model is fully apart: cm, first match wins. Layers in the
// order you'd really take it to pieces, so nothing crosses or hides behind another part.
const arm = n => ({ 1: [-1, 1], 2: [-1, -1], 3: [1, -1], 4: [1, 1] }[n]);
const APART = {
  hxquad: [
    [/^Propeller (\d)/, n => [arm(n)[0] * 5, 19, arm(n)[1] * 5], 'Propellers ×4'], [/^Motor (\d)/, n => [arm(n)[0] * 5, 11, arm(n)[1] * 5], 'Motors ×4'],
    [/^F450 arm (\d)/, n => [arm(n)[0] * 5, 0, arm(n)[1] * 5], 'Arms ×4'], [/^ESC (\d)/, n => [arm(n)[0] * 5, -5, arm(n)[1] * 5], 'ESCs ×4'],
    [/^GPS/, [0, 24, -3], 'GPS + compass'], [/^OLED/, [4, 16, 0], 'OLED screen'], [/^Radio/, [-4, 16, 0], 'Radio'], [/^Flight/, [0, 16, 0], 'Flight controller'],
    [/^F450 top/, [0, 10.5, 0], 'Top plate'], [/^Receiver/, [0, 5, 0], 'Receiver'], [/^F450 bottom/, [0, -2, 0], 'Bottom plate'], [/^Power/, [0, -7, -5], 'Power module'],
    [/^Battery strap/, [0, -10, 0], 'Straps + leads'], [/^Battery/, [0, -15, 0], 'Battery'], [/^Landing/, [0, -23, 0], 'Landing gear'],
  ],
  hxc172: [
    [/^Main wing/, [0, 42, 0], 'Wing'], [/^GPS/, [0, 33, -4], 'GPS'], [/^Radio/, [0, 25, -13], 'Radio'], [/^Battery/, [0, 24, 1], 'Battery'], [/^Flight/, [0, 16.5, -2], 'Flight controller'],
    [/^Receiver/, [0, 16.5, 4], 'Receiver'], [/^4 ×/, [0, 24, -22], 'Servos + push rods'], [/^ESC/, [0, 15, 15], 'ESC'], [/^Motor/, [0, 0, 14], 'Motor'], [/^Propeller/, [0, 0, 25], 'Propeller + spinner'],
    [/^Tail/, [0, 6, -20], 'Tail'], [/^Landing/, [0, -16, 0], 'Landing gear'], [/^Exterior/, [0, 9, -8], 'Antenna + exhaust'], [/^Fuselage/, [0, 0, 0], 'Fuselage'],
  ],
  hxda40: [
    [/^Main wing/, [0, -18, 0], 'Wing'], [/^GPS/, [0, 34, -3], 'GPS'], [/^Radio/, [0, 25, -13], 'Radio'], [/^Battery/, [0, 25, 2], 'Battery'], [/^Flight/, [0, 16.5, -2], 'Flight controller'],
    [/^Receiver/, [0, 16.5, 5], 'Receiver'], [/^4 ×/, [0, 24, -24], 'Servos + push rods'], [/^ESC/, [0, 15, 16], 'ESC'], [/^Motor/, [0, 0, 14], 'Motor'], [/^Propeller/, [0, 0, 25], 'Propeller + spinner'],
    [/^Tail/, [0, 7, -20], 'Tail'], [/^Landing/, [0, -30, 0], 'Landing gear'], [/^Exterior/, [0, 9, -8], 'Antenna + exhaust'], [/^Fuselage/, [0, 0, 0], 'Fuselage'],
  ],
  // part names from js/q400-model.js; "left" is +x, "right" is -x
  hxq400: [
    [/^Main wing/, [0, 48, 0], 'Wing'], [/^Wing spar/, [0, 38, 0], 'Spar tubes'], [/^GPS/, [0, 26, 6], 'GPS'], [/^Flight/, [0, 26, 0], 'Flight controller'], [/^Receiver/, [0, 26, 12], 'Receiver'], [/^Radio/, [0, 26, -14], 'Radio'],
    [/^Battery 3S/, [0, 20, 14], 'Battery'], [/^Power module/, [0, 20, 6], 'Power module'], [/^Battery wires/, [0, 14, 8], 'Y-harness'], [/^5 ×/, [0, 30, -4], '5 servos'],
    ...['left', 'right'].flatMap(s => { const k = s === 'left' ? 1 : -1; return [[new RegExp(`^Propeller, ${s}`), [k * 8, 0, 34], `Propeller, ${s}`], [new RegExp(`^Motor, ${s}`), [k * 8, 0, 24], `Motor, ${s}`],
      [new RegExp(`^Firewall, ${s}`), [k * 8, 0, 17], 'Firewall'], [new RegExp(`^ESC 30 A, ${s}`), [k * 8, 13, 12], `ESC, ${s}`], [new RegExp(`^Nacelle, ${s}`), [k * 8, 0, 4], 'Nacelle'], [new RegExp(`^Main gear, ${s}`), [k * 8, -16, 0], 'Main gear']]; }),
    [/^Nose gear/, [0, -16, 6], 'Nose gear'], [/^T-tail/, [0, 14, -16], 'T-tail'], [/^Fuselage/, [0, 0, 0], 'Fuselage'],
  ],
};
// best angle for the pulled-apart view (from straight up, and round the vertical)
const APART_VIEW = { hxtx: { phi: 1.22, th: 0.42 }, hxquad: { phi: 1.24, th: -2.55 }, hxc172: { phi: 1.24, th: 0.86 }, hxda40: { phi: 1.22, th: 0.86 }, hxq400: { phi: 1.2, th: 0.86 } };
function apartOf(k, obj) {
  if (obj.userData.apart) return { off: obj.userData.apart, tag: obj.userData.tag };
  for (const [re, off, tag] of APART[k] || []) { const m = re.exec(obj.userData.partName); if (m) return { off: typeof off === 'function' ? off(m[1]) : off, tag }; }
  return { off: [0, 0, 0], tag: '' };
}

function clearSelection() {
  cancelAnimationFrame(tween); tween = 0;
  if (selectedPart) {
    origEmissive.forEach(({ mat, em }) => { if (mat && mat.emissive) mat.emissive.copy(em); });
    const was = baseParts.find(b => b.obj === selectedPart);
    if (was && subAmt > 0) was.kids.forEach(k => k.c.position.copy(k.pos));   // put its pieces back
  }
  if (camHome) { glideCamera(camHome.t, camHome.d); camHome = null; }
  selectedPart = null; origEmissive = []; subAmt = 0;
  setDim(false);
  $('p3dPartCard').hidden = true;
  syncSlider();
}

// Fade every part except the selected one (focus while it is taken apart)
function setDim(on) {
  if (on && dimmed.length) return;                          // already faded
  dimmed.forEach(({ m, t, o, d }) => { m.transparent = t; m.opacity = o; m.depthWrite = d; m.needsUpdate = true; });
  dimmed = [];
  if (!on || !model) return;
  const seen = new Set();
  model.root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    let n = o; while (n && !n.userData.partName) n = n.parent;
    if (n === selectedPart) return;
    for (const m of [].concat(o.material)) {
      if (seen.has(m)) continue; seen.add(m);
      dimmed.push({ m, t: m.transparent, o: m.opacity, d: m.depthWrite });
      m.transparent = true; m.opacity = Math.min(m.opacity, 0.07); m.depthWrite = false; m.needsUpdate = true;
    }
  });
}

// The slider and its button show whatever they act on: the selected part, or the whole model
function syncSlider() {
  const v = selectedPart ? subAmt : globalAmt, one = selectedPart && baseParts.find(b => b.obj === selectedPart)?.kids.length > 1;
  $('p3dExplode').value = String(v);
  $('p3dGo').textContent = v > 0.5 ? 'Put it together' : one ? 'Take this part apart' : 'Take it apart';
}

// Camera glide: to a point at a distance, eased
let camTween = 0, camHome = null;
function glideCamera(target, dist, ms = 520) {
  if (!controls) return;
  cancelAnimationFrame(camTween);
  const t0 = performance.now(), fromT = controls.target.clone(), fromP = camera.position.clone();
  const dirv = fromP.clone().sub(fromT).normalize(), toP = target.clone().addScaledVector(dirv, dist);
  const step = now => {
    const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
    controls.target.lerpVectors(fromT, target, e);
    camera.position.lerpVectors(fromP, toP, e);
    if (k < 1) camTween = requestAnimationFrame(step);
  };
  camTween = requestAnimationFrame(step);
}
// Close in on the selected part while it comes apart; back out when it's put together
function focusPart(on) {
  if (!controls || !selectedPart) return;
  if (on && !camHome) {
    camHome = { t: controls.target.clone(), d: camera.position.distanceTo(controls.target) };
    const box = new THREE.Box3().setFromObject(selectedPart);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3()).length();
    glideCamera(box.getCenter(new THREE.Vector3()), Math.max(18, size * 3 + 10));   // room for the pieces spreading out
  } else if (!on && camHome) {
    glideCamera(camHome.t, camHome.d);
    camHome = null;
  }
}

// Smoothly move the current target (part or whole model) to amount b
function animateExplode(b) {
  if (selectedPart) focusPart(b > 0.02);
  cancelAnimationFrame(tween);
  const a = selectedPart ? subAmt : globalAmt, t0 = performance.now(), whole = !selectedPart && controls;
  const sph = whole ? new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)) : null, from = sph && { phi: sph.phi, th: sph.theta };
  const to = sph && (b > 0.5 ? { ...(OWN[activeKey]?.view || APART_VIEW[activeKey]) } : (() => { const q = new THREE.Spherical().setFromVector3(isoOf(activeKey)); return { phi: q.phi, th: q.theta }; })());
  if (to) { while (to.th - from.th > Math.PI) to.th -= 2 * Math.PI; while (to.th - from.th < -Math.PI) to.th += 2 * Math.PI; }
  const step = now => {
    const k = Math.min(1, (now - t0) / 900), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    applyExplode(a + (b - a) * e);
    if (whole) {
      const d = camera.position.distanceTo(controls.target), q = new THREE.Spherical(d, from.phi + (to.phi - from.phi) * e, from.th + (to.th - from.th) * e);
      const v = new THREE.Vector3().setFromSpherical(q), fit = fitDist(globalAmt, v);
      camera.position.copy(controls.target).addScaledVector(v.normalize(), fit);
    }
    if (k < 1) tween = requestAnimationFrame(step);
  };
  tween = requestAnimationFrame(step);
}

function disposeModel() {
  clearSelection();
  cancelAnimationFrame(tween); tween = 0;
  if (!model) return;
  scene.remove(model.root);
  const seenGeo = new Set(), seenMat = new Set(), seenTex = new Set();
  const texKeys = ['map', 'bumpMap', 'roughnessMap', 'metalnessMap', 'emissiveMap'];
  model.root.traverse(o => {
    if (o.geometry && !seenGeo.has(o.geometry)) { seenGeo.add(o.geometry); o.geometry.dispose(); }
    if (!o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || seenMat.has(m)) continue;
      seenMat.add(m);
      for (const k of texKeys) {
        const t = m[k];
        if (t && !seenTex.has(t) && !t.userData?.shared) { seenTex.add(t); t.dispose(); }
      }
      m.dispose();
    }
  });
  model = null; baseParts = [];
}

// Box of the whole model with everything `amt` apart (from each part's own box: no re-measuring)
function boxAt(amt) {
  const box = new THREE.Box3(), q = new THREE.Box3();
  for (const b of baseParts) if (!b.box.isEmpty()) box.union(q.copy(b.box).translate(b.off.clone().multiplyScalar(amt)));
  if (box.isEmpty()) box.set(new THREE.Vector3(-20, 0, -20), new THREE.Vector3(20, 20, 20));
  return box;
}
const liftAt = amt => Math.max(0, (amt > 0.01 ? 1.5 : 0) - boxAt(amt).min.y);
// Distance at which that box just fills the picture, seen from direction dir
function fitDist(amt, dir) {
  const box = boxAt(amt);
  const f = dir.clone().normalize(), right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), f).normalize(), up = new THREE.Vector3().crossVectors(f, right);
  const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), th = tv * camera.aspect, c = box.getCenter(new THREE.Vector3());
  // Room for the name tags at the sides and the control at the bottom
  const wide = !modal.hidden && camera.aspect > 1, kx = wide ? 0.78 : 0.94, ky = modal.hidden ? 0.94 : 0.84;
  let d = 0;
  for (const b of baseParts) for (let i = 0; i < 8; i++) {
    if (b.box.isEmpty()) continue;
    const p = new THREE.Vector3(i & 1 ? b.box.max.x : b.box.min.x, i & 2 ? b.box.max.y : b.box.min.y, i & 4 ? b.box.max.z : b.box.min.z).addScaledVector(b.off, amt).sub(c), z = p.dot(f);
    d = Math.max(d, z + Math.abs(p.dot(right)) / (th * kx), z + Math.abs(p.dot(up)) / (tv * ky));
  }
  return d || 60;
}
const centerAt = amt => boxAt(amt).getCenter(new THREE.Vector3()).add(new THREE.Vector3(0, liftAt(amt), 0));

function frameModel(dir, w = 640, h = 480) {
  if (!model || !renderer) return;
  cancelAnimationFrame(camTween); camHome = null;
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  const ctr = centerAt(globalAmt), n = dir.clone().normalize();
  camera.position.copy(ctr).addScaledVector(n, fitDist(globalAmt, n));
  if (controls) { controls.target.copy(ctr); controls.update(); }
  else camera.lookAt(ctr);
}

function applyExplode(amt) {
  if (!baseParts.length || !model) return;
  const sel = selectedPart && baseParts.find(b => b.obj === selectedPart);
  if (sel) {
    subAmt = amt;
    if (sel.kids.length > 1) sel.kids.forEach(k => k.c.position.copy(k.pos).addScaledVector(k.dir, amt * k.dist));
    setDim(amt > 0.02);
    // Taken apart: show the pieces in their real colours; together: the selection glow
    origEmissive.forEach(({ mat, em }) => { if (mat.emissive) amt > 0.02 ? mat.emissive.copy(em) : mat.emissive.setHex(0x6b4700); });
  } else {
    // The camera follows so the model always fits, keeping the user's own angle and zoom
    const before = globalAmt;
    if (controls && before !== amt) {
      const dir = camera.position.clone().sub(controls.target), len = dir.length();
      const zoom = len / Math.max(1, fitDist(before, dir)), move = centerAt(amt).sub(centerAt(before));
      controls.target.add(move);
      camera.position.copy(controls.target).addScaledVector(dir.normalize(), zoom * fitDist(amt, dir));
    }
    globalAmt = amt;
    baseParts.forEach(b => b.obj.position.copy(b.pos).addScaledVector(b.off, amt));
  }
  // Motor numbers and spin arrows belong to the assembled model: hide them while it's apart
  const apart = Math.max(globalAmt, subAmt);
  model.root.traverse(o => { if (o.userData.helper) o.visible = helpers && apart < 0.04; });
  model.root.position.y = liftAt(globalAmt);                       // never through the floor
  grid.material.opacity = Math.max(0.1, 0.32 - globalAmt * 0.2);
  syncSlider();
  if (controls) { controls.maxPolarAngle = apart > 0.05 ? Math.PI * 0.82 : Math.PI * 0.49; controls.update(); }
  if (renderer && !modal.hidden) renderer.render(scene, camera);
}

// ---- name tags: one per kind of part, in two tidy columns, with a line to the part
let tags = [];
function buildTags() {
  $('p3dTags').innerHTML = ''; $('p3dLines').innerHTML = ''; tags = [];
  const seen = new Set();
  for (const b of baseParts) {
    if (!b.tag || seen.has(b.tag)) continue; seen.add(b.tag);
    const el = document.createElement('button'); el.type = 'button'; el.className = 'p3d-tagname'; el.textContent = b.tag;
    el.onclick = () => selectPart(b.obj);
    const ln = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'), dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); dot.setAttribute('r', '3');
    $('p3dTags').appendChild(el); $('p3dLines').append(ln, dot);
    tags.push({ b, el, ln, dot, w: 0 });
  }
}
const tagV = new THREE.Vector3();
function drawTags() {
  const on = helpers && globalAmt > 0.35 && !(selectedPart && subAmt > 0.02);
  $('p3dTags').classList.toggle('on', on); $('p3dLines').classList.toggle('on', on);
  if (!on) return;
  const st = $('p3dStage'), W = st.clientWidth, H = st.clientHeight, top = st.offsetTop, phone = W < 720, gap = phone ? 22 : 30, low = H - (phone ? 96 : 84);
  model.root.updateMatrixWorld();
  for (const t of tags) {
    if (!t.w) t.w = t.el.offsetWidth;
    t.b.box.getCenter(tagV).addScaledVector(t.b.off, globalAmt); tagV.y += model.root.position.y; tagV.project(camera);
    t.x = (tagV.x + 1) / 2 * W; t.y = (1 - tagV.y) / 2 * H;
  }
  // half to each side by position, so neither column gets crowded
  const byX = tags.slice().sort((a, b) => a.x - b.x), half = Math.ceil(byX.length / 2);
  for (const [side, col] of [[-1, byX.slice(0, half)], [1, byX.slice(half)]]) {
    col.sort((a, b) => a.y - b.y);
    let y = 14; for (const t of col) { t.ty = Math.max(y, t.y); y = t.ty + gap; }
    let y2 = low; for (let i = col.length - 1; i >= 0; i--) { col[i].ty = Math.min(y2, col[i].ty); y2 = col[i].ty - gap; }
    for (const t of col) {
      const reach = phone ? 0 : Math.min(W * 0.1, 130), x = side < 0 ? 12 + reach : W - 12 - reach - t.w, edge = side < 0 ? x + t.w + 3 : x - 3;
      t.el.style.transform = `translate(${x.toFixed(1)}px, ${(top + t.ty - 12).toFixed(1)}px)`;
      t.ln.setAttribute('points', `${edge.toFixed(1)},${(top + t.ty).toFixed(1)} ${(edge - side * 14).toFixed(1)},${(top + t.ty).toFixed(1)} ${t.x.toFixed(1)},${(top + t.y).toFixed(1)}`);
      t.dot.setAttribute('cx', t.x.toFixed(1)); t.dot.setAttribute('cy', (top + t.y).toFixed(1));
    }
  }
}

function loadIntoScene(k, opts = { xray }) {
  disposeModel();
  activeKey = k;
  model = buildModel(k, opts);
  model.root.traverse(o => { if (o.userData.helper) o.visible = helpers; });
  scene.add(model.root);
  globalAmt = 0; subAmt = 0;
  model.root.updateMatrixWorld(true);
  baseParts = model.root.children.filter(c => c.userData.partName).map(obj => {
    const box = new THREE.Box3().setFromObject(obj), pc = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length() || 1;
    const { off, tag } = apartOf(k, obj), inv = obj.quaternion.clone().invert(), scale = obj.scale.x || 1;
    // Its pieces: each moves out from the part's centre, further the further out it sits.
    // A piece nearly as big as the whole (a circuit board) stays put and the rest lifts off it.
    const boxes = obj.children.map(c => new THREE.Box3().setFromObject(c)), sizes = boxes.map(b => (b.isEmpty() ? 0 : b.getSize(new THREE.Vector3()).length()));
    const base = obj.children.length > 3 ? sizes.findIndex(v => v > size * 0.8) : -1;
    const kids = obj.children.filter(c => c.isMesh || c.isGroup).map(c => {
      const kb = new THREE.Box3().setFromObject(c), o = kb.isEmpty() ? new THREE.Vector3() : kb.getCenter(new THREE.Vector3()).sub(pc), d = o.length();
      const dir = d < 0.05 ? new THREE.Vector3(0, 1, 0) : o.clone().normalize();
      dir.y += 0.35; dir.normalize();                               // a little lift so pieces clear each other
      let dist = Math.max(0.8, size * 0.12) + d * 1.1;
      if (base >= 0) { if (c === obj.children[base]) dist = 0; else { dir.set(o.x * 0.5, size * 0.4, o.z * 0.5); dist = dir.length(); dir.normalize(); } }
      return { c, pos: c.position.clone(), dir: dir.applyQuaternion(inv), dist: dist / scale };
    });
    return { obj, pos: obj.position.clone(), box, off: new THREE.Vector3(...off), tag, kids };
  });
  buildTags();
}

const isoOf = k => (OWN[k] ? OWN[k].iso.clone() : k === 'hxtx' ? new THREE.Vector3(0.42, 1.15, 1.1) : k === 'hxquad' ? new THREE.Vector3(...VIEWS.iso) : new THREE.Vector3(0.95, 0.48, 1.05));
// The preview pictures are ready-made files (tools/make-project-pictures.mjs): building both models just for
// them froze a phone for two seconds. The model itself is built when it is opened.
function renderThumbnail(k, targetId) {
  const box = $(targetId); if (!box || !renderer) return;
  const i = new Image(); i.alt = `${k} 3D preview`; i.decoding = 'async'; i.onerror = () => drawThumbnail(k, box); i.src = `img/p3d/${k}.webp`; box.replaceChildren(i);
}
function drawThumbnail(k, box) {
  loadIntoScene(k, { xray: false });
  const dir = isoOf(k);
  frameModel(dir, 560, 420);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/webp', 0.9);
  if (box) box.innerHTML = `<img src="${url}" alt="${k} 3D preview">`;
}

function refreshThumbs() {
  renderThumbnail(FIRST[0], 'thumbTx');
  renderThumbnail(craftKey, 'thumbCraft');
}

function openInspector(k) {
  if (!renderer) return;
  modal.hidden = false;
  document.body.classList.add('modal-open');
  const stage = $('p3dStage');
  stage.innerHTML = '';
  stage.appendChild(renderer.domElement);
  $('p3dTitle').textContent = OWN[k] ? `${OWN[k].title} · 3D Inspector` : k === 'hxtx' ? 'Transmitter · 3D Inspector'
    : k === 'hxc172' ? 'Cessna 172 · 3D Inspector'
    : k === 'hxda40' ? 'Diamond DA-40 · 3D Inspector'
    : k === 'hxq400' ? 'Dash 8 Q400 · 3D Inspector'
    : 'F450 Quadcopter · 3D Inspector';
  $('p3dSolder').hidden = !!OWN[k] && !OWN[k].solder;
  $('p3dXray').hidden = (k !== 'hxc172' && k !== 'hxda40' && k !== 'hxq400');
  $('p3dXray').classList.toggle('on', xray);
    $('p3dSolder').querySelector('span').textContent = k === 'hxtx' || OWN[k] ? 'Solder it step by step' : 'Solder its boards step by step';
  if (controls) { controls.autoRotate = false; controls.autoRotateSpeed = 1.6; }
  $('p3dSpin')?.classList.remove('on');
  studioPad.material.opacity = 1;
  grid.material.opacity = 0.32;
  if (controls) controls.maxPolarAngle = Math.PI * 0.49;
  loadIntoScene(k, { xray });
  syncSlider();
  const w = Math.max(300, stage.clientWidth), h = Math.max(240, stage.clientHeight);
  const dir = isoOf(k);
  frameModel(dir, w, h);
  renderer.render(scene, camera);
  startLoop();
}

function closeInspector() {
  modal.hidden = true;
  if (!document.querySelector('.modal-backdrop, .proj-drawer-back.open')) {
    document.body.classList.remove('modal-open');
  }
  studioPad.material.opacity = 1;
  grid.material.opacity = 0.32;
  if (controls) controls.maxPolarAngle = Math.PI * 0.49;
  stopLoop();
  clearSelection();
  refreshThumbs();
}

// The transmitter's floating screen, while it shows
const floatScreens = () => { const l = []; model.root.traverseVisible(o => { if (o.userData.oledScreen && o.userData.helper) l.push(o); }); return l; };
// Raycast part click-to-highlight inside Fullscreen Inspector
const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
let downPos = null;
if (renderer) {
  renderer.domElement.addEventListener('pointerdown', e => { downPos = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (modal.hidden || !model || !downPos || Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]) > 6) return;
    const r = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const meshes = [];
    model.root.traverse(o => { if (o.isMesh && o.visible && !o.userData.helper && !o.parent?.userData?.helper) meshes.push(o); });
    if (raycaster.intersectObjects(floatScreens(), false).length) { UI.toast(`Screen page: ${OledView.film.next()}`, 1400); return; }
    const hits = raycaster.intersectObjects(meshes.filter(m => !(selectedPart && subAmt > 0.02) || isIn(m, selectedPart)), false);
    if (!hits.length) { clearSelection(); return; }
    const glow = hits[0].object.userData.oledScreen;          // the screen: a tap shows its next page
    let node = hits[0].object;
    while (node && !node.userData.partName && node.parent) node = node.parent;
    if (!node || !node.userData.partName) { clearSelection(); return; }
    if (node === selectedPart) {                               // same part again: name the piece
      $('p3dPartWeight').textContent = glow ? `Page: ${OledView.film.next()} · tap for the next one` : pieceOf(hits[0].object) || ($('p3dPartWeight').dataset.mass || '');
      return;
    }
    selectPart(node, hits[0].object);
    if (glow) $('p3dPartWeight').textContent = `Page: ${OledView.film.next()} · tap for the next one`;
  });
}

const pieceOf = o => { while (o && !o.userData.partName) { if (o.userData.pieceName) return o.userData.pieceName; o = o.parent; } return ''; };
function selectPart(node, hit) {
  clearSelection();
  selectedPart = node;
  node.traverse(o => {
    for (const m of o.isMesh ? [].concat(o.material) : []) if (m?.emissive && !origEmissive.some(e => e.mat === m)) {   // shared materials: save once
      origEmissive.push({ mat: m, em: m.emissive.clone() }); m.emissive.setHex(0x6b4700);
    }
  });
  const mass = node.userData.massG ? `~${node.userData.massG} g typical` : '';
  $('p3dPartName').textContent = node.userData.partName;
  $('p3dPartWeight').dataset.mass = mass;
  $('p3dPartWeight').textContent = [hit && pieceOf(hit) !== node.userData.partName ? pieceOf(hit) : '', mass].filter(Boolean).join(' · ');
  $('p3dPartCard').hidden = false;
  syncSlider();
}
function isIn(o, part) { while (o) { if (o === part) return true; o = o.parent; } return false; }

let rafId = 0;
const tick = () => { rafId = requestAnimationFrame(tick); if (!modal.hidden && controls && renderer && !renderer.getContext?.()?.isContextLost?.()) { controls.update(); renderer.render(scene, camera); drawTags(); } };
const startLoop = () => { if (!rafId) rafId = requestAnimationFrame(tick); };
const stopLoop = () => { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } };

host.addEventListener('click', e => {
  const craftPick = e.target.closest('[data-pick-craft]');
  if (craftPick) {
    craftKey = craftPick.dataset.pickCraft;
    host.querySelectorAll('[data-pick-craft]').forEach(b => b.classList.toggle('on', b === craftPick));
    renderThumbnail(craftKey, 'thumbCraft');
    return;
  }
  const txBtn = e.target.closest('[data-inspect]');
  if (txBtn) { openInspector(txBtn.dataset.inspect); return; }
  const crBtn = e.target.closest('[data-inspect-craft]');
  if (crBtn) { openInspector(craftKey); }
});

$('p3dClose').onclick = closeInspector;
// Soldering guide: the transmitter board from the transmitter, the receiver board from an aircraft
if (!document.querySelector('link[data-solder-css]')) {
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/solder.css'; l.dataset.solderCss = '1'; document.head.appendChild(l);
}
$('p3dSolder').onclick = async () => {
  const btn = $('p3dSolder'); btn.disabled = true;
  try { const m = await import('./solder-guide.js'); m.openSolderGuide(OWN[activeKey]?.solder || (activeKey === 'hxtx' ? 'tx' : activeKey === 'hxquad' ? 'fc' : 'pfc'), CRAFT[activeKey] || CRAFT[craftKey], OWN[activeKey] ? 'pb' : null); }
  catch (err) { console.error(err); if (typeof UI !== 'undefined') UI.toast('Could not open the soldering guide'); }
  finally { btn.disabled = false; }
};
$('p3dPartClear').onclick = () => { clearSelection(); applyExplode(globalAmt); };
$('p3dGo').onclick = () => animateExplode((selectedPart ? subAmt : globalAmt) > 0.5 ? 0 : 1);
$('p3dExplode').oninput = e => { cancelAnimationFrame(tween); tween = 0; if (selectedPart) focusPart(+e.target.value > 0.02); applyExplode(+e.target.value); };
const toggleSpin = () => {
  if (!controls) return;
  controls.autoRotate = !controls.autoRotate;
  $('p3dSpin')?.classList.toggle('on', controls.autoRotate);
};
if ($('p3dSpin')) $('p3dSpin').onclick = toggleSpin;
$('p3dXray').onclick = () => { xray = !xray; $('p3dXray').classList.toggle('on', xray); loadIntoScene(activeKey, { xray }); applyExplode(+$('p3dExplode').value); };
$('p3dLabels').onclick = () => { helpers = !helpers; $('p3dLabels').classList.toggle('on', helpers); model?.root.traverse(o => { if (o.userData.helper) o.visible = helpers; }); };
modal.querySelectorAll('[data-mview]').forEach(b => b.onclick = () => {
  const st = $('p3dStage');
  frameModel(b.dataset.mview === 'iso' ? isoOf(activeKey) : new THREE.Vector3(...VIEWS[b.dataset.mview]), Math.max(300, st.clientWidth), Math.max(240, st.clientHeight));
});
document.addEventListener('keydown', e => {
  if (modal.hidden || /INPUT|TEXTAREA/.test(e.target?.tagName || '')) return;
  const k = e.key.toLowerCase();
  if (e.key === 'Escape') closeInspector();
  else if (k === 's') toggleSpin();
  else if (k === 'e') { const cur = selectedPart ? subAmt : globalAmt; animateExplode(cur > 0.5 ? 0 : 1); }
  else if (k === 'l' && !$('p3dLabels').hidden) $('p3dLabels').click();
  else if (k === 'x' && !$('p3dXray').hidden) $('p3dXray').click();
  else if (k === 'r') { const st = $('p3dStage'); frameModel(isoOf(activeKey), Math.max(300, st.clientWidth), Math.max(240, st.clientHeight)); }
});
window.addEventListener('resize', () => {
  if (!modal.hidden && renderer) {
    const st = $('p3dStage');
    if (!st.clientWidth || !st.clientHeight) return;
    renderer.setSize(st.clientWidth, st.clientHeight, false);
    camera.aspect = st.clientWidth / Math.max(1, st.clientHeight);
    camera.updateProjectionMatrix();
  }
});

// Initial crisp 2-up thumbnails
refreshThumbs();
window.OledView?.film.load();   // the transmitter's screen pages
// Testing / automation: select a part by (the start of) its name, like a click would
function selectByName(name) {
  const b = baseParts.find(p => p.obj.userData.partName.startsWith(name));
  if (!b) return false;
  selectPart(b.obj);
  return true;
}
window.__p3d = { drawThumbnail, models: () => [FIRST[0], ...CRAFTS.map(c => c[0])], openInspector, closeInspector, applyExplode, animateExplode, selectByName, parts: () => baseParts.map(b => b.obj.userData.partName), get craftKey() { return craftKey; } };

// project-3d.js — 2-up side-by-side 3D cards (Transmitter + Quad/Cessna/DA-40)
// + Fullscreen Interactive 3D Inspector (explode/disintegrate slider, X-ray,
// click-to-highlight part raycasting, view presets, labels, nRF24/LoRa toggle).
import * as THREE from 'three';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { buildQuad, buildTransmitter, buildCessna, buildDa40 } from './quad-model.js';

const $ = id => document.getElementById(id);
const PID = document.body?.dataset?.project === 'c' ? 'c' : 'q';
const host = $('view3d');
if (!host) throw new Error('missing #view3d');

const VIEWS = { iso: [-0.75, 0.95, -1.25], top: [0.001, 1, -0.02], front: [0, 0.3, 1], behind: [0, 0.5, -1] };
let radio = 'nrf24', xray = false, helpers = true, craftKey = PID === 'c' ? 'hxc172' : 'hxquad';

// Build the 2-up side-by-side preview grid (50% TX, 50% Aircraft) inside #model
const modelSec = host.closest('.proj-card');
const oldTools = modelSec?.querySelector('.proj-3d-tools');
if (oldTools) oldTools.hidden = true;
const oldSeg = modelSec?.querySelector('.dz-card-head .seg');
if (oldSeg) oldSeg.hidden = true;

host.className = 'p3d-grid';
host.innerHTML = `
  <button type="button" class="p3d-card" data-inspect="hxtx" aria-label="Inspect Transmitter in 3D">
    <div class="p3d-head"><b>Transmitter</b><span class="p3d-tag">Inspect ⤢</span></div>
    <div class="p3d-thumb" id="thumbTx"><span class="hint">Rendering…</span></div>
  </button>
  <div class="p3d-card p3d-card-wrap">
    <div class="p3d-head">
      <b>${PID === 'c' ? 'Aircraft' : 'Quadcopter'}</b>
      ${PID === 'c' ? `<div class="p3d-mini-seg"><button type="button" class="on" data-pick-craft="hxc172">C172</button><button type="button" data-pick-craft="hxda40">DA-40</button></div>` : ''}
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
    <div class="seg"><button type="button" class="seg-btn" data-mview="iso">3D</button><button type="button" class="seg-btn" data-mview="top">Top</button><button type="button" class="seg-btn" data-mview="front">Front</button><button type="button" class="seg-btn" data-mview="behind">Behind</button></div>
    <label class="p3d-exp"><span>Explode</span><input type="range" id="p3dExplode" min="0" max="1" step="0.02" value="0"><em id="p3dExpPct">0%</em></label>
    <button type="button" class="btn sm" id="p3dSpin" title="Toggle turntable (S)">Spin</button>
    <button type="button" class="btn sm" id="p3dXray" hidden>X-ray</button>
    <button type="button" class="btn sm on" id="p3dLabels">Labels</button>
    <div class="seg"><button type="button" class="seg-btn on" data-mradio="nrf24">nRF24</button><button type="button" class="seg-btn" data-mradio="lora">LoRa</button></div>
    <span class="spacer"></span>
    <button type="button" class="btn primary sm" id="p3dClose">Close ✕</button>
  </div>
  <div class="p3d-stage" id="p3dStage"></div>
  <div class="p3d-hint" aria-hidden="true">Drag to orbit · Scroll to zoom · Click part to inspect · <b>R</b> reset · <b>E</b> explode · <b>S</b> spin</div>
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
scene.background = new THREE.Color(0x161c28);
const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 2000);
scene.add(new THREE.HemisphereLight(0xf3f7ff, 0x3b4860, 1.45));
const key = new THREE.DirectionalLight(0xffffff, 2.25); key.position.set(40, 80, 50); key.castShadow = true;
key.shadow.mapSize.set(1024, 1024); key.shadow.camera.left = key.shadow.camera.bottom = -65; key.shadow.camera.right = key.shadow.camera.top = 65;
key.shadow.bias = -0.0006; scene.add(key);
const rim = new THREE.DirectionalLight(0xffdf9a, 0.9); rim.position.set(-50, 35, -60); scene.add(rim);
const fill = new THREE.DirectionalLight(0xbcd3ff, 0.95); fill.position.set(-45, 28, 55); scene.add(fill);
const studioPad = new THREE.Mesh(
  new THREE.CircleGeometry(56, 64),
  new THREE.MeshStandardMaterial({ color: 0x20293a, roughness: 0.92, metalness: 0.05, transparent: true, opacity: 1 })
);
studioPad.rotation.x = -Math.PI / 2; studioPad.position.y = -0.03; studioPad.receiveShadow = true; scene.add(studioPad);
const grid = new THREE.GridHelper(100, 20, 0xb88b26, 0x344056); grid.material.transparent = true; grid.material.opacity = 0.55; scene.add(grid);

if (renderer) {
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.24;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
}

const controls = renderer ? new OrbitControls(camera, renderer.domElement) : null;
if (controls) { controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.49; }

let model = null, activeKey = null, baseParts = [], selectedPart = null, origEmissive = [];
const buildModel = (k, opts) => k === 'hxtx' ? buildTransmitter(opts)
  : k === 'hxc172' ? buildCessna(opts)
  : k === 'hxda40' ? buildDa40(opts)
  : buildQuad(opts);

function clearSelection() {
  if (selectedPart) {
    origEmissive.forEach(({ mat, em }) => { if (mat && mat.emissive) mat.emissive.copy(em); });
  }
  selectedPart = null; origEmissive = [];
  $('p3dPartCard').hidden = true;
}

function disposeModel() {
  clearSelection();
  if (!model) return;
  scene.remove(model.root);
  model.root.traverse(o => {
    if (o.isMesh || o.isSprite) {
      o.geometry && o.geometry.dispose();
      if (o.material) { o.material.map && o.material.map.dispose(); o.material.dispose(); }
    }
  });
  model = null; baseParts = [];
}

function frameModel(dir, w = 640, h = 480) {
  if (!model || !renderer) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  const box = new THREE.Box3();
  model.root.traverse(o => { if (o.isMesh && !o.userData.helper && !(o.parent && o.parent.userData.helper)) box.expandByObject(o); });
  const ctr = box.getCenter(new THREE.Vector3()), radius = box.getSize(new THREE.Vector3()).length() / 2;
  const vfov = THREE.MathUtils.degToRad(camera.fov), hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
  const dist = radius / Math.sin(Math.min(vfov, hfov) / 2) * 0.92;
  camera.position.copy(ctr.clone().add(dir.clone().normalize().multiplyScalar(dist)));
  if (controls) { controls.target.copy(ctr); controls.update(); }
  else camera.lookAt(ctr);
}

function applyExplode(amt) {
  if (!baseParts.length || !model) return;
  baseParts.forEach(({ obj, pos, dir }) => {
    obj.position.copy(pos).addScaledVector(dir, amt * 26);
  });
  // Keep every exploded part strictly above the ground disc (no clipping underneath!)
  model.root.position.y = 0;
  model.root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  model.root.traverse(o => {
    if (o.isMesh && !o.userData.helper && !(o.parent && o.parent.userData.helper)) {
      box.expandByObject(o);
    }
  });
  const minClear = amt > 0.01 ? 1.5 : 0;
  if (Number.isFinite(box.min.y) && box.min.y < minClear) {
    model.root.position.y = minClear - box.min.y;
  }
  studioPad.material.opacity = Math.max(0.28, 1 - amt * 0.65);
  grid.material.opacity = Math.max(0.22, 0.55 - amt * 0.25);
  const pctEl = $('p3dExpPct');
  if (pctEl) pctEl.textContent = `${Math.round(amt * 100)}%`;
  if (controls) {
    controls.maxPolarAngle = amt > 0.05 ? Math.PI * 0.82 : Math.PI * 0.49;
    controls.update();
  }
  if (renderer && !modal.hidden) renderer.render(scene, camera);
}

function loadIntoScene(k, opts = { radio, xray }) {
  disposeModel();
  activeKey = k;
  model = buildModel(k, opts);
  model.root.traverse(o => { if (o.userData.helper) o.visible = helpers; });
  scene.add(model.root);
  // Capture part groups for smooth Explode / Disintegrate slider
  const ctr = new THREE.Box3().setFromObject(model.root).getCenter(new THREE.Vector3());
  baseParts = model.root.children.filter(c => c.userData.partName).map(obj => {
    const pb = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());
    const dir = pb.sub(ctr);
    if (dir.lengthSq() < 0.01) dir.set(0, 1, 0);
    else dir.normalize();
    return { obj, pos: obj.position.clone(), dir };
  });
}

function renderThumbnail(k, targetId) {
  if (!renderer) return;
  loadIntoScene(k, { radio, xray: false });
  const dir = k === 'hxtx' ? new THREE.Vector3(0.35, 1.05, 1.2)
            : (k === 'hxc172' || k === 'hxda40') ? new THREE.Vector3(0.95, 0.48, 1.05)
            : new THREE.Vector3(...VIEWS.iso);
  frameModel(dir, 560, 420);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  const box = $(targetId);
  if (box) box.innerHTML = `<img src="${url}" alt="${k} 3D preview">`;
}

function refreshThumbs() {
  renderThumbnail('hxtx', 'thumbTx');
  renderThumbnail(craftKey, 'thumbCraft');
}

function openInspector(k) {
  if (!renderer) return;
  modal.hidden = false;
  document.body.classList.add('modal-open');
  const stage = $('p3dStage');
  stage.innerHTML = '';
  stage.appendChild(renderer.domElement);
  $('p3dTitle').textContent = k === 'hxtx' ? 'Transmitter · 3D Inspector'
    : k === 'hxc172' ? 'Cessna 172 · 3D Inspector'
    : k === 'hxda40' ? 'Diamond DA-40 · 3D Inspector'
    : 'F450 Quadcopter · 3D Inspector';
  $('p3dXray').hidden = (k !== 'hxc172' && k !== 'hxda40');
  $('p3dXray').classList.toggle('on', xray);
  $('p3dLabels').hidden = (k === 'hxtx');
  $('p3dExplode').value = '0';
  if ($('p3dExpPct')) $('p3dExpPct').textContent = '0%';
  if (controls) { controls.autoRotate = false; controls.autoRotateSpeed = 1.6; }
  $('p3dSpin')?.classList.remove('on');
  studioPad.material.opacity = 1;
  grid.material.opacity = 0.55;
  if (controls) controls.maxPolarAngle = Math.PI * 0.49;
  loadIntoScene(k, { radio, xray });
  const w = Math.max(300, stage.clientWidth), h = Math.max(240, stage.clientHeight);
  const dir = k === 'hxtx' ? new THREE.Vector3(0.35, 1.05, 1.2)
            : (k === 'hxc172' || k === 'hxda40') ? new THREE.Vector3(0.95, 0.48, 1.05)
            : new THREE.Vector3(...VIEWS.iso);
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
  grid.material.opacity = 0.55;
  if (controls) controls.maxPolarAngle = Math.PI * 0.49;
  stopLoop();
  clearSelection();
  refreshThumbs();
}

// Raycast part click-to-highlight inside Fullscreen Inspector
const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
let downPos = null;
if (renderer) {
  renderer.domElement.addEventListener('pointerdown', e => { downPos = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (modal.hidden || !downPos || Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]) > 6) return;
    const r = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const meshes = [];
    model.root.traverse(o => { if (o.isMesh && o.visible && !o.userData.helper && !o.parent?.userData?.helper) meshes.push(o); });
    const hits = raycaster.intersectObjects(meshes, false);
    clearSelection();
    if (!hits.length) return;
    let node = hits[0].object;
    while (node && !node.userData.partName && node.parent) node = node.parent;
    if (!node || !node.userData.partName) return;
    selectedPart = node;
    node.traverse(o => {
      if (o.isMesh && o.material && o.material.emissive && !origEmissive.some(e => e.mat === o.material)) {   // shared materials: save once
        origEmissive.push({ mat: o.material, em: o.material.emissive.clone() });
        o.material.emissive.setHex(0x6b4700);
      }
    });
    $('p3dPartName').textContent = node.userData.partName;
    $('p3dPartWeight').textContent = node.userData.massG ? `~${node.userData.massG} g typical` : '';
    $('p3dPartCard').hidden = false;
  });
}

let rafId = 0;
const tick = () => { rafId = requestAnimationFrame(tick); if (!modal.hidden && controls && renderer) { controls.update(); renderer.render(scene, camera); } };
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
  const txBtn = e.target.closest('[data-inspect="hxtx"]');
  if (txBtn) { openInspector('hxtx'); return; }
  const crBtn = e.target.closest('[data-inspect-craft]');
  if (crBtn) { openInspector(craftKey); }
});

$('p3dClose').onclick = closeInspector;
$('p3dPartClear').onclick = clearSelection;
$('p3dExplode').oninput = e => applyExplode(+e.target.value);
const toggleSpin = () => {
  if (!controls) return;
  controls.autoRotate = !controls.autoRotate;
  $('p3dSpin')?.classList.toggle('on', controls.autoRotate);
};
if ($('p3dSpin')) $('p3dSpin').onclick = toggleSpin;
$('p3dXray').onclick = () => { xray = !xray; $('p3dXray').classList.toggle('on', xray); loadIntoScene(activeKey, { radio, xray }); applyExplode(+$('p3dExplode').value); };
$('p3dLabels').onclick = () => { helpers = !helpers; $('p3dLabels').classList.toggle('on', helpers); model?.root.traverse(o => { if (o.userData.helper) o.visible = helpers; }); };
modal.querySelectorAll('[data-mview]').forEach(b => b.onclick = () => {
  const st = $('p3dStage');
  frameModel(new THREE.Vector3(...VIEWS[b.dataset.mview]), Math.max(300, st.clientWidth), Math.max(240, st.clientHeight));
});
modal.querySelectorAll('[data-mradio]').forEach(b => b.onclick = () => {
  radio = b.dataset.mradio;
  modal.querySelectorAll('[data-mradio]').forEach(x => x.classList.toggle('on', x === b));
  loadIntoScene(activeKey, { radio, xray }); applyExplode(+$('p3dExplode').value);
});
document.addEventListener('keydown', e => {
  if (modal.hidden) return;
  const k = e.key.toLowerCase();
  if (e.key === 'Escape') closeInspector();
  else if (k === 's') toggleSpin();
  else if (k === 'e') { const ex = $('p3dExplode'); const next = +ex.value > 0.2 ? 0 : 0.75; ex.value = String(next); applyExplode(next); }
  else if (k === 'l' && !$('p3dLabels').hidden) $('p3dLabels').click();
  else if (k === 'x' && !$('p3dXray').hidden) $('p3dXray').click();
  else if (k === 'r') { const st = $('p3dStage'); frameModel(new THREE.Vector3(...VIEWS.iso), Math.max(300, st.clientWidth), Math.max(240, st.clientHeight)); }
});
window.addEventListener('resize', () => {
  if (!modal.hidden && renderer) {
    const st = $('p3dStage');
    renderer.setSize(st.clientWidth, st.clientHeight, false);
    camera.aspect = st.clientWidth / Math.max(1, st.clientHeight);
    camera.updateProjectionMatrix();
  }
});

// Initial crisp 2-up thumbnails
refreshThumbs();
window.__p3d = { openInspector, closeInspector, applyExplode, get craftKey() { return craftKey; } };

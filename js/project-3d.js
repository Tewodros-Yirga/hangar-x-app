// project-3d.js — detailed 3D models for the build manual (Design → Project):
// the Hangar-X F450 quad and the DIY transmitter, with named, weighed parts.
// Built straight from three.js shapes (more detail than the 3D-tab templates).
// Units: cm. Axes: nose = +z, up = +y, so the quad's RIGHT is -x (same as the 3D tab).
// Motor numbering (YMFC, as everywhere): 1 front-right CCW, 2 rear-right CW,
// 3 rear-left CCW, 4 front-left CW. Weights are typical: weigh your own parts.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { buildQuad, buildTransmitter } from './quad-model.js';

const $ = id => document.getElementById(id);
const host = $('view3d'), list = $('modelParts');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ------------------------------------------------------------ The viewer ---
const VIEWS = { iso: [-0.75, 0.95, -1.25], top: [0.001, 1, -0.02], front: [0, 0.3, 1], behind: [0, 0.5, -1] };
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true }); }
catch { $('view3dNote').textContent = 'This device can\'t show 3D (no WebGL). The parts list is still below.'; }

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d0e12);
const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 2000);
scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x1a1b22, 0.85));
const key = new THREE.DirectionalLight(0xffffff, 2.1); key.position.set(40, 80, 50); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); key.shadow.camera.left = key.shadow.camera.bottom = -40; key.shadow.camera.right = key.shadow.camera.top = 40;
key.shadow.bias = -0.0006; scene.add(key);
const rim = new THREE.DirectionalLight(0xffd88a, 0.3); rim.position.set(-50, 30, -60); scene.add(rim);
const fill = new THREE.DirectionalLight(0x9fb4ff, 0.35); fill.position.set(-40, 20, 50); scene.add(fill);
const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.ShadowMaterial({ opacity: 0.45 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const grid = new THREE.GridHelper(100, 20, 0x6a5420, 0x24262d); grid.material.transparent = true; grid.material.opacity = 0.45; scene.add(grid);

let controls = null, model = null, current = 'hxquad', selected = null, helpers = true;
if (renderer) {
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.innerHTML = '';
  host.appendChild(renderer.domElement);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.49;
}

function resize() {
  if (!renderer) return;
  const w = host.clientWidth, h = host.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
}
function frameModel(dir = new THREE.Vector3(...VIEWS.iso)) {
  const box = new THREE.Box3();
  model.root.traverse(o => { if (o.isMesh && !o.userData.helper && !(o.parent && o.parent.userData.helper)) box.expandByObject(o); });
  const ctr = box.getCenter(new THREE.Vector3()), radius = box.getSize(new THREE.Vector3()).length() / 2;
  const vfov = THREE.MathUtils.degToRad(camera.fov), hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
  const dist = radius / Math.sin(Math.min(vfov, hfov) / 2) * 0.9;
  camera.position.copy(ctr.clone().add(dir.normalize().multiplyScalar(dist)));
  controls.target.copy(ctr); controls.update();
}
function highlight(name) {
  selected = name;
  for (const p of model.parts) p.g.traverse(o => { if (o.isMesh && o.material.emissive && !o.material.userData.glow) o.material.emissive.setHex(o.material.userData.base ?? 0); });
  const p = model.parts.find(x => x.name === name);
  if (p) p.g.traverse(o => { if (o.isMesh && o.material.emissive) o.material.emissive.setHex(0x6a4a08); });
  list.querySelectorAll('li').forEach(li => li.classList.toggle('on', li.dataset.part === name));
}
function show(key) {
  current = key;
  if (model) { scene.remove(model.root); model.root.traverse(o => { if (o.isMesh || o.isSprite) { o.geometry && o.geometry.dispose(); o.material.map && o.material.map.dispose(); o.material.dispose(); } }); }
  model = key === 'hxtx' ? buildTransmitter() : buildQuad();
  model.root.traverse(o => { if (o.isMesh && o.material.emissive) o.material.userData.base = o.material.emissive.getHex(); });
  model.root.traverse(o => { if (o.userData.helper) o.visible = helpers; });
  scene.add(model.root);
  let total = 0;
  list.innerHTML = model.parts.map(p => {
    const g = p.mass * p.count; total += g;
    return `<li data-part="${esc(p.name)}"><span>${esc(p.name)}</span><span class="pl-price">${g ? `${Math.round(g)} g` : ''}</span></li>`;
  }).join('');
  $('modelTotal').innerHTML = `Total about <b>${total >= 1000 ? (total / 1000).toFixed(2) + ' kg' : Math.round(total) + ' g'}</b> (typical weights: weigh your own parts).`;
  if (renderer) { resize(); frameModel(new THREE.Vector3(...(key === 'hxtx' ? [0.35, 1.05, 1.2] : VIEWS.iso))); }
  document.querySelectorAll('[data-model]').forEach(b => b.classList.toggle('on', b.dataset.model === key));
  const hb = $('helpersBtn'); if (hb) hb.hidden = key !== 'hxquad';
}

list.addEventListener('click', e => {
  const li = e.target.closest('li[data-part]');
  if (li && model) highlight(selected === li.dataset.part ? null : li.dataset.part);
});
document.querySelectorAll('[data-model]').forEach(b => b.onclick = () => b.dataset.model !== current && show(b.dataset.model));
// Default: from behind, above and to the right: the way the pilot sees the quad. Top: nose up.
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => model && frameModel(new THREE.Vector3(...VIEWS[b.dataset.view])));
const helpersBtn = $('helpersBtn');
if (helpersBtn) helpersBtn.onclick = () => {
  helpers = !helpers; helpersBtn.classList.toggle('on', helpers);
  model.root.traverse(o => { if (o.userData.helper) o.visible = helpers; });
};

if (renderer) {
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    const r = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(model.parts.map(p => p.g), true)[0];
    let o = hit && hit.object;
    while (o && !o.userData.partName) o = o.parent;
    highlight(o ? o.userData.partName : null);
    const li = o && [...list.children].find(l => l.dataset.part === o.userData.partName);
    if (li) li.scrollIntoView({ block: 'nearest' });
  });
  new ResizeObserver(resize).observe(host);
  let visible = true;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(host);
  const loop = () => { requestAnimationFrame(loop); if (!visible) return; controls.update(); renderer.render(scene, camera); };
  loop();
}
show('hxquad');
window.__p3d = { show, highlight, camera, frameModel, THREE, get model() { return model; }, get parts() { return list.children.length; } };   // for testing

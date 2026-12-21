// project-3d.js — detailed 3D models for the build manual (Design → Project):
// the Hangar-X F450 quad and the DIY transmitter, with named, weighed parts.
// Built straight from three.js shapes (more detail than the 3D-tab templates).
// Units: cm. Axes: nose = +z, up = +y, so the quad's RIGHT is -x (same as the 3D tab).
// Motor numbering (YMFC, as everywhere): 1 front-right CCW, 2 rear-right CW,
// 3 rear-left CCW, 4 front-left CW. Weights are typical: weigh your own parts.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { buildQuad, buildTransmitter, buildCessna, buildDa40 } from './quad-model.js';

const $ = id => document.getElementById(id);
const host = $('view3d');
const PID = document.body?.dataset?.project === 'c' ? 'c' : 'q';

// ------------------------------------------------------------ The viewer ---
const VIEWS = { iso: [-0.75, 0.95, -1.25], top: [0.001, 1, -0.02], front: [0, 0.3, 1], behind: [0, 0.5, -1] };
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); }
catch { $('view3dNote').textContent = 'This device can\'t show 3D (no WebGL).'; }

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1e2636);
const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 2000);
scene.add(new THREE.HemisphereLight(0xf3f7ff, 0x3b4860, 1.45));
const key = new THREE.DirectionalLight(0xffffff, 2.25); key.position.set(40, 80, 50); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); key.shadow.camera.left = key.shadow.camera.bottom = -65; key.shadow.camera.right = key.shadow.camera.top = 65;
key.shadow.bias = -0.0006; scene.add(key);
const rim = new THREE.DirectionalLight(0xffdf9a, 0.85); rim.position.set(-50, 35, -60); scene.add(rim);
const fill = new THREE.DirectionalLight(0xbcd3ff, 0.95); fill.position.set(-45, 28, 55); scene.add(fill);
const studioPad = new THREE.Mesh(new THREE.CircleGeometry(54, 64), new THREE.MeshStandardMaterial({ color: 0x252f42, roughness: 0.92, metalness: 0.05 }));
studioPad.rotation.x = -Math.PI / 2; studioPad.position.y = -0.03; studioPad.receiveShadow = true; scene.add(studioPad);
const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.ShadowMaterial({ opacity: 0.35 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const grid = new THREE.GridHelper(100, 20, 0xb88b26, 0x39455c); grid.material.transparent = true; grid.material.opacity = 0.65; scene.add(grid);

let controls = null, model = null, current = PID === 'c' ? 'hxc172' : 'hxquad', helpers = true, radio = 'nrf24', xray = false;
if (renderer) {
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.22;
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
function show(key) {
  current = key;
  if (model) { scene.remove(model.root); model.root.traverse(o => { if (o.isMesh || o.isSprite) { o.geometry && o.geometry.dispose(); o.material.map && o.material.map.dispose(); o.material.dispose(); } }); }
  model = key === 'hxtx' ? buildTransmitter({ radio })
        : key === 'hxc172' ? buildCessna({ radio, xray })
        : key === 'hxda40' ? buildDa40({ radio, xray })
        : buildQuad({ radio });
  model.root.traverse(o => { if (o.userData.helper) o.visible = helpers; });
  scene.add(model.root);
  if (renderer) { resize(); frameModel(new THREE.Vector3(...(key === 'hxtx' ? [0.35, 1.05, 1.2] : (key === 'hxc172' || key === 'hxda40') ? [0.95, 0.48, 1.05] : VIEWS.iso))); renderer.render(scene, camera); }
  document.querySelectorAll('[data-model]').forEach(b => b.classList.toggle('on', b.dataset.model === key));
  const hb = $('helpersBtn'); if (hb) hb.hidden = key === 'hxtx';
  const xb = $('xrayBtn'); if (xb) xb.hidden = (key !== 'hxc172' && key !== 'hxda40');
}

document.querySelectorAll('[data-model]').forEach(b => b.onclick = () => b.dataset.model !== current && show(b.dataset.model));
// Radio: the nRF24 build or the LoRa Ra-01 alternative (receiver on the quad + transmitter antenna).
document.querySelectorAll('[data-radio]').forEach(b => b.onclick = () => {
  if (b.dataset.radio === radio) return;
  radio = b.dataset.radio;
  document.querySelectorAll('[data-radio]').forEach(x => x.classList.toggle('on', x.dataset.radio === radio));
  show(current);
});
// Default: from behind, above and to the right: the way the pilot sees the quad. Top: nose up.
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { if (!model) return; frameModel(new THREE.Vector3(...VIEWS[b.dataset.view])); if (renderer) renderer.render(scene, camera); });
const helpersBtn = $('helpersBtn');
if (helpersBtn) helpersBtn.onclick = () => {
  helpers = !helpers; helpersBtn.classList.toggle('on', helpers);
  model.root.traverse(o => { if (o.userData.helper) o.visible = helpers; });
  if (renderer) renderer.render(scene, camera);
};

const xrayBtn = $('xrayBtn');
if (xrayBtn) xrayBtn.onclick = () => { xray = !xray; xrayBtn.classList.toggle('on', xray); show(current); };

if (renderer) {
  new ResizeObserver(resize).observe(host);
  let visible = true;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(host);
  const loop = () => { requestAnimationFrame(loop); if (!visible) return; controls.update(); renderer.render(scene, camera); };
  loop();
}
show(current);
window.__p3d = { show, camera, frameModel, THREE, get model() { return model; }, get radio() { return radio; }, get xray() { return xray; } };   // for testing

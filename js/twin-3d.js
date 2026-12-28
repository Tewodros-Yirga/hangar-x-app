// twin-3d.js — the Hangar-X F450 model as a "3D twin": it turns to the attitude it
// is sent. Used by the flight replay (event 'replay-attitude'), the Live screen
// with the quad connected ('live-attitude') and the Bench page's IMU check
// ('bench-attitude'). Any element with class "twin3d" and data-event="<name>"
// gets one. It draws only while visible and while attitude is arriving.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { buildQuad } from './quad-model.js';

for (const host of document.querySelectorAll('.twin3d[data-event]')) start(host);

function start(host) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch { host.textContent = 'This device can\'t show 3D (no WebGL).'; return; }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1e2636);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 2000);
  camera.position.set(-38, 34, -62);                       // behind, above, to the right: the pilot's view
  scene.add(new THREE.HemisphereLight(0xf3f7ff, 0x3b4860, 1.4));
  const key = new THREE.DirectionalLight(0xffffff, 2.15); key.position.set(40, 80, 50); scene.add(key);
  const fill = new THREE.DirectionalLight(0xbcd3ff, 0.9); fill.position.set(-45, 28, 55); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffdf9a, 0.75); rim.position.set(-50, 35, -60); scene.add(rim);
  const grid = new THREE.GridHelper(120, 24, 0xb88b26, 0x39455c); grid.material.transparent = true; grid.material.opacity = 0.65; scene.add(grid);

  const model = buildQuad();
  model.root.traverse(o => { if (o.userData.helper || o.isSprite) o.visible = false; });   // no labels or arrows here
  const quad = new THREE.Group(); quad.add(model.root); scene.add(quad);
  quad.rotation.order = 'YXZ';                              // heading, then pitch, then roll
  const box = new THREE.Box3().setFromObject(model.root), ctr = box.getCenter(new THREE.Vector3());
  model.root.position.set(-ctr.x, -ctr.y + 8, -ctr.z);      // turn about the middle, a little above the grid

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 8, 0); controls.enableDamping = true; controls.update();

  // Nose = +z, up = +y, right = -x. Pitch + = nose up, roll + = right side down,
  // heading + = clockwise from above.
  let lastData = 0;
  addEventListener(host.dataset.event, e => {
    const d = e.detail || {};
    const pitch = Number.isFinite(d.pitch) ? d.pitch : 0;
    const roll = Number.isFinite(d.roll) ? d.roll : 0;
    const heading = Number.isFinite(d.heading) ? d.heading : 0;
    quad.rotation.set(-pitch * Math.PI / 180, -heading * Math.PI / 180, roll * Math.PI / 180);
    lastData = performance.now();
  });

  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(host); resize();
  let visible = true;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(host);
  let dragging = false;
  renderer.domElement.addEventListener('pointerdown', () => { dragging = true; });
  addEventListener('pointerup', () => { dragging = false; });
  let drawn = false;
  const loop = () => {
    requestAnimationFrame(loop);
    if (!visible || !host.clientWidth || !host.clientHeight || host.closest('[hidden]') || renderer.getContext?.()?.isContextLost?.()) return;
    if (drawn && !dragging && performance.now() - lastData > 1500) return;   // nothing new: save the battery
    controls.update(); renderer.render(scene, camera); drawn = true;
  };
  loop();
  (window.__twin3d = window.__twin3d || {})[host.dataset.event] = { quad };   // for testing
}

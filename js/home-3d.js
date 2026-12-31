// home-3d.js — the aircraft on the start page: the same detailed models as the build guides, turning slowly over a lit
// ring with their propellers running. A sheet of light builds each one when you choose it. Drag to turn it.
import * as THREE from 'three';
import { stage, still, dispose, YEL } from './lab3d.js';
import { buildQuad, buildCessna, buildDa40 } from './quad-model.js';
import { buildQ400 } from './q400-model.js';

const host = document.getElementById('hmStage'), MAKE = { quad: buildQuad, c172: buildCessna, da40: buildDa40, q400: buildQ400 };
try {
  const S = stage(host, [21, 9.5, 29], [0, 0.4, 0], { min: 18, max: 60, wide: 1.5 });
  S.camera.fov = 32; S.controls.autoRotate = !still; S.controls.autoRotateSpeed = 0.55; S.controls.maxPolarAngle = 1.62; S.controls.enableZoom = false;
  const rim = new THREE.DirectionalLight(0xffd28a, 2.2); rim.position.set(-18, 12, -34); S.scene.add(rim);

  // the ring: marks every 10 degrees, two thin circles, a soft pool of light
  const ringG = new THREE.Group(); ringG.position.y = -5.4; S.scene.add(ringG);
  const line = (r0, r1, o) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 96), new THREE.MeshBasicMaterial({ color: YEL, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; ringG.add(m); return m; };
  line(12.9, 13.0, 0.9); line(15.2, 15.24, 0.35);
  { const p = []; for (let i = 0; i < 72; i++) { const a = i * Math.PI / 36, r = i % 6 ? 13.5 : 14.3; p.push(Math.cos(a) * 13.2, 0, Math.sin(a) * 13.2, Math.cos(a) * r, 0, Math.sin(a) * r); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); ringG.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: YEL, transparent: true, opacity: 0.55 }))); }
  { const c = document.createElement('canvas'); c.width = c.height = 256; const k = c.getContext('2d'), l = k.createRadialGradient(128, 128, 0, 128, 128, 128);
    l.addColorStop(0, 'rgba(0,0,0,.62)'); l.addColorStop(0.45, 'rgba(0,0,0,.34)'); l.addColorStop(0.78, 'rgba(241,171,21,.10)'); l.addColorStop(1, 'rgba(241,171,21,0)'); k.fillStyle = l; k.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = -0.02; ringG.add(m); }

  const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e5), hold = new THREE.Group(); S.scene.add(hold);
  const sheet = new THREE.Mesh(new THREE.RingGeometry(0.1, 12.6, 72), new THREE.MeshBasicMaterial({ color: YEL, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })); sheet.rotation.x = -Math.PI / 2; sheet.visible = false; S.scene.add(sheet);
  let spin = [], grow = null, t = 0;
  function show(id) {
    for (const o of [...hold.children]) { hold.remove(o); dispose(o); o.traverse(x => { for (const m of [].concat(x.material || [])) if (!m.map?.userData?.shared) m.dispose(); }); }
    const M = MAKE[id](), g = M.root; spin = [];
    g.traverse(o => {
      if (o.userData.helper || o.isSprite) o.visible = false;
      if (o.userData.ctrl === 'prop' || o.userData.ctrl === 'propR') spin.push([o, 'z', o.userData.ctrl === 'propR' ? -1 : 1]);
      const n = id === 'quad' && /^Propeller (\d)/.exec(o.userData.partName || ''); if (n && o.children[0]) spin.push([o.children[0], 'y', n[1] % 2 ? 1 : -1]);
      for (const m of [].concat(o.material || [])) m.clippingPlanes = [cut];
    });
    const b = new THREE.Box3(), q = new THREE.Box3(); g.updateMatrixWorld(true); g.traverse(o => { if (o.isMesh && o.visible) b.union(q.setFromObject(o)); });
    const s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), k = 23.5 / Math.max(s.x, s.z);
    g.scale.setScalar(k); g.position.copy(c).multiplyScalar(-k); hold.add(g);
    const H = s.y * k / 2 + 0.3; ringG.position.y = -H - 0.9;
    if (still) { cut.constant = 1e5; grow = null; } else { grow = { y: -H, end: H, v: 2 * H / 1.1 }; sheet.visible = true; }
  }
  show(window.HxHome?.craft || 'quad');
  addEventListener('hx-craft', e => show(e.detail));
  S.run(dt => {
    t += dt; for (const [o, ax, d] of spin) o.rotation[ax] += dt * 9 * d * (still ? 0 : 1);
    const bob = still ? 0 : Math.sin(t * 0.9) * 0.16; hold.position.y = bob; hold.rotation.z = still ? 0 : Math.sin(t * 0.6) * 0.012; ringG.rotation.y -= dt * (still ? 0 : 0.05);
    if (grow) { grow.y += grow.v * dt; cut.constant = grow.y + bob; sheet.position.y = grow.y + bob; sheet.material.opacity = 0.2 * Math.min(1, (grow.end - grow.y) * 1.5 + 0.1); if (grow.y > grow.end) { grow = null; cut.constant = 1e5; sheet.visible = false; } }
  });
  window.__home3d = { S, show };
} catch (err) { console.error(err); host.classList.add('off'); }

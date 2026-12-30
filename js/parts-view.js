// parts-view.js — the "Every part" viewer of the Aircraft Lab: pick one of the 43 parts, see it work, take it apart.
import * as THREE from 'three';
import { $, stage, whenNear, labels, frame, apart, dispose, still } from './lab3d.js';
import { PART_MODELS } from './parts-3d.js';

/* global HX_ENGINE_DATA */
const D = HX_ENGINE_DATA, N = D.PARTS.length;
const FACTS = [['role', 'What it does'], ['stress', 'Forces on it'], ['fail', 'How it fails'], ['fly', 'What the pilot does'], ['tol', 'How exact'], ['sub', 'Materials']].filter(([k]) => D.PARTS.some(p => p[k]));

whenNear('pt3d', host => {
  const S = stage(host, [6, 4, 8], [0, 0, 0], { min: 1, max: 60, wide: 1.3 }), L = labels(host, S, $('ptLegend'));
  S.renderer.localClippingEnabled = true;
  let cur = null, n = -1, t = 0, hand = false, k = 0, want = 0, v = 0, fact = 'role', names = true;
  const mv = $('ptMove'), ap = $('ptApart');
  const seen = new Set(JSON.parse(localStorage.getItem('hangarx.labParts') || '[]'));

  // a name without an owner is tied to the smallest loose piece it touches, so it moves along with it
  const stick = c => { c.g.updateMatrixWorld(true); const P = []; c.g.traverse(o => { if (o.userData.ex?.some(Boolean)) { const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()); P.push([o, b, s.x * s.y * s.z]); } }); P.sort((a, b) => a[2] - b[2]); return c.lab.map(([t, at, o]) => { if (o) return [t, at, o]; const p = new THREE.Vector3(...at), h = P.find(q => q[1].distanceToPoint(p) < 0.05); return h ? [t, h[0].worldToLocal(p).toArray(), h[0]] : [t, at]; }); };
  const text = () => {
    const p = D.PARTS[n]; $('ptName').textContent = p.name;
    $('ptFacts').innerHTML = FACTS.filter(([q]) => p[q]).map(([q, w]) => `<button type="button" class="eng-chip" data-fact="${q}" aria-pressed="${q === fact}">${w}</button>`).join('');
    $('ptText').innerHTML = p[fact] || p.role;
  };
  const show = (i, scroll) => {
    n = (i + N) % N; if (cur) { S.scene.remove(cur.g); dispose(cur.g); }
    cur = PART_MODELS[n](); S.scene.add(cur.g); t = 0; k = want = 0; hand = false;
    v = cur.v0 ?? 0; cur.move?.(v);
    let any = false; cur.g.traverse(o => { if (o.userData.ex?.some(Boolean)) any = true; });
    ap.closest('label').hidden = !any || !!cur.noApart; ap.value = 0;
    mv.closest('label').hidden = !cur.move; mv.min = cur.bi ? -100 : 0; mv.value = v * 100; $('ptMoveN').textContent = cur.mv || '';
    const dir = [...(cur.dir || [0.75, 0.5, 1])];
    frame(S, cur.g, dir, true); L.set(stick(cur)); L.show(names);
    fact = 'role'; $('ptCap').textContent = cur.cap; text();
    seen.add(n); try { localStorage.setItem('hangarx.labParts', JSON.stringify([...seen])); } catch {}
    $('ptCount').textContent = `${seen.size} of ${N} seen`; $('ptPos').textContent = `${n + 1} / ${N}`;
    document.querySelectorAll('[data-pt]').forEach(b => { const me = +b.dataset.pt === n; b.setAttribute('aria-pressed', me); b.classList.toggle('seen', seen.has(+b.dataset.pt)); if (me) { const l = $('ptList'); l.scrollTo({ top: b.offsetTop - l.clientHeight / 2, left: b.offsetLeft - l.clientWidth / 2, behavior: still ? 'auto' : 'smooth' }); } });
    if (scroll) $('parts3d').scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
  };

  let fam = ''; $('ptList').innerHTML = D.PARTS.map((p, i) => { const h = p.fam !== fam ? `<span class="pt-fam">${(fam = p.fam, D.FAM?.[fam] || fam)}</span>` : ''; return `${h}<button type="button" data-pt="${i}" aria-pressed="false">${p.name}</button>`; }).join('');
  $('ptList').onclick = e => { const b = e.target.closest('[data-pt]'); if (b) show(+b.dataset.pt); };
  $('ptFacts').onclick = e => { const b = e.target.closest('[data-fact]'); if (b) { fact = b.dataset.fact; text(); } };
  $('ptPrev').onclick = () => show(n - 1); $('ptNext').onclick = () => show(n + 1);
  mv.oninput = () => { hand = true; v = mv.value / 100; const w = cur.move(v); if (typeof w === 'string') $('ptMoveN').textContent = `${cur.mv}: ${w}`; };
  // the camera steps back so that everything stays in the picture
  const goApart = x => { want = x; apart(cur.g, x); const b = new THREE.Box3(); cur.g.updateMatrixWorld(true); cur.g.traverseVisible(o => { if (o.isMesh && !o.userData.skipFit) b.expandByObject(o); }); apart(cur.g, k); const s = b.getBoundingSphere(new THREE.Sphere()), d = S.camera.position.clone().sub(S.controls.target).normalize().multiplyScalar(s.radius * 2.35), c = s.center; S.look([c.x + d.x, c.y + d.y, c.z + d.z], [c.x, c.y, c.z]); };
  ap.oninput = () => goApart(ap.value / 100);
  $('ptNames').onclick = e => { names = !names; e.currentTarget.setAttribute('aria-pressed', names); L.show(names); $('ptLegend').hidden = !names; };

  S.run(dt => {
    t += dt;
    // each part shows its movement by itself until you touch the slider
    if (cur.move && !hand && !still && cur.auto !== false) { v = cur.bi ? Math.sin(t * 1.1) : (1 - Math.cos(t * 1.1)) / 2; const w = cur.move(v); mv.value = v * 100; if (typeof w === 'string') $('ptMoveN').textContent = `${cur.mv}: ${w}`; }
    if (Math.abs(k - want) > 0.001) { k += (want - k) * Math.min(1, dt * 9); apart(cur.g, k); }
    cur.tick?.(still ? 0 : dt, t); L.tick();
  });
  // "More about these parts" buttons jump here
  document.addEventListener('click', e => { const b = e.target.closest('[data-open-part]'); if (b) show(+b.dataset.openPart, true); const f = e.target.closest('[data-open-family]'); if (f) { const i = D.PARTS.findIndex(p => p.fam === f.dataset.openFamily); if (i >= 0) show(i, true); } });
  const h = +(location.hash.match(/^#part-(\d+)$/)?.[1] || 1) - 1; show(h);
  (window.__lab ||= {}).part = { show, set: (x, y) => { hand = true; if (x != null) { v = x; cur.move?.(x); } if (y != null) goApart(y); }, get cur() { return cur; }, S };
});

// engine.js — the generated world as the Sim sees it: same calls as the Addis world (enable, update,
// groundAt, setNight...), so aircraft, physics and cameras don't know the difference. Streams ground tiles
// and trees around the camera, renders the picture (world -> clouds -> screen).
import * as G from './ground.js';
import { clamp, smooth } from './noise.js';
import { createLooks } from './looks.js';
import { treeModels } from './trees.js';
import { createAirfield } from './airfield.js';
import { createTraffic } from './traffic.js';
import { createLife } from './life.js';
import { createGrass } from './grass.js';
import { createUndergrowth } from './undergrowth.js';
import { createRail } from './rail.js';
import { createPeople, AIRPORT_JOBS } from './people.js';
import { createFalls } from './falls.js';
import { createApron } from './apron.js';
import { createAirTraffic } from './airtraffic.js';
import { createMetro } from './metro.js';
import { createLandside, landsideJobs, PLAZA } from './landside.js';
import { createFountains } from './fountains.js';
import { createWonders } from './wonders.js';
import { createCoast, coastJobs } from './coast.js';
import { network } from './signals.js';
import { glowPoints } from './airfield.js';

const fz = { x: 0, y: 0, z: 1, t: 0 }; let turn = 0;   // how fast the view turns (for the cloud history)
const hal = (i, b) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r - .5; };
export function createValley(THREE, { scene, renderer, quality, ultra = () => false, phone = false, sunDir, weather, sunEl, onError = () => {} }) {
  const L = createLooks(THREE), { U } = L, root = new THREE.Group(); root.visible = false; root.matrixAutoUpdate = false; /* never moves: otherwise every one of its ~5,000 still objects is worked out again each frame */ scene.add(root);
  const still = o => { o.traverse(c => { c.updateMatrix(); c.matrixAutoUpdate = false; }); return o; };
  const T = { cloud: 1, msaa: -1, steady: 1, shadow: 1, hide: null };   // (measuring: switch parts off)
  let on = false, ready = false, loaded = null, ground = null, map = null, W = [], seq = 0, err = '', stage = '', want = 0;   // stage: what is still being made (shown while you wait); want: the latest enable/disable wins
  const low = { x: 0, z: 0, vx: 0, vz: 0, ux: 0, uz: 1, low: false, people: 0, cars: 0 };   // a low, fast aircraft: what people and drivers react to
  const you = { x: 0, y: 999, z: 0 };   // the aircraft being flown (whoever asks for the ground with a height)
  let street = null;   // distance to the nearest city street
  const wait = new Map(), ask = (w, m, t) => new Promise((ok, no) => { const id = ++seq; wait.set(id, { ok, no }); W[w].postMessage({ id, ...m }, t || []); });
  const Q = { ultra: { tile: 2.2, near: 160, mid: 1050, far: 5400, dpr: 1, cloud: 1500, hist: 1, steps: 50, msaa: 4 }, high: { tile: 1.6, near: 95, mid: 640, far: 3600, dpr: 1, cloud: 620, hist: .64, steps: 36, msaa: 4 }, medium: { tile: 1.25, near: 60, mid: 480, far: 2000, dpr: 1, cloud: 580, hist: .7, steps: 30, msaa: 4 }, phone: { tile: 1.0, near: 45, mid: 330, far: 1500, dpr: 1, cloud: 420, hist: .6, steps: 22, msaa: 0 }, low: { tile: 1.0, near: 15, mid: 350, far: 1200, cloud: 380, hist: .7, steps: 20, msaa: 2 } }, q = () => (ultra() ? Q.ultra : phone && quality() === 'medium' ? Q.phone : Q[quality()]) || Q.medium;

  async function load() {
    if (loaded) return loaded;
    return loaded = (async () => {
      stage = 'Downloading the valley';
      for (let i = 0; i < 2; i++) { const w = new Worker(new URL('./gen-worker.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data: d }) => { const p = wait.get(d.id); if (!p) return; wait.delete(d.id); d.err ? (console.error('world worker', d.err), p.no(new Error(d.err))) : p.ok(d); }; w.onerror = e => { console.error('world worker', e.message); for (const p of wait.values()) p.no(new Error(e.message)); wait.clear(); }; W.push(w); }
      const base = new URL('../../world/valley/', import.meta.url).href, [a, , H, calm] = await Promise.all([ask(0, { t: 'init', base }), ask(1, { t: 'init', base }), unzip(base + 'height.bin'), unzip(base + 'calm.bin')]);
      const h = new Float32Array(G.N * G.N); for (let j = 0; j < G.N; j++) { let p = 0; for (let i = 0; i < G.N; i++) { const k = j * G.N + i, z = H[k] | H[G.N * G.N + k] << 8; p = (p + ((z >> 1) ^ -(z & 1))) & 0xffff; h[k] = p / 10 - 500; } }
      stage = 'Shaping the land';
      ground = G.makeGround(h, calm); map = a.map; map.parks = ground.level(map); indexBuildings(); indexRoads();
      const tex = (d, n, wrap, aniso = 2) => { const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; if (!wrap) t.onUpdate = () => { t.onUpdate = null; t.image = { width: n, height: n, data: null }; }; return t; };
      { const N = MN, k = G.N / N, h = k / 2; masks = new Uint8Array(N * N * 3); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (j * N + i) * 3, p = ((j * k + (k >> 1)) * G.N + i * k + (k >> 1)) * 4, q = ((j * h + (h >> 1)) * G.N / 2 + i * h + (h >> 1)) * 4; masks[o] = a.A[p + 2]; masks[o + 1] = a.B[q]; masks[o + 2] = a.B[q + 1]; } } // small copy for lookups: the big ones leave memory once uploaded
      U.uA.value = tex(a.A, G.N); U.uB.value = tex(a.B, G.N / 2); U.uWx.value = tex(a.W, 256, true, 4);
      const g = new THREE.DataArrayTexture(a.g, 256, 256, 4); g.wrapS = g.wrapT = THREE.RepeatWrapping; g.magFilter = THREE.LinearFilter; g.minFilter = THREE.LinearMipmapLinearFilter; g.generateMipmaps = true; g.anisotropy = 8; g.needsUpdate = true; U.uG.value = g;
      const c3 = new THREE.Data3DTexture(a.D, 128, 128, 128); c3.format = THREE.RGFormat; c3.wrapS = c3.wrapT = c3.wrapR = THREE.RepeatWrapping; c3.magFilter = c3.minFilter = THREE.LinearFilter; c3.unpackAlignment = 1; c3.needsUpdate = true; L.cloud.uniforms.uN.value = c3;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), L.sky); dome.frustumCulled = false; dome.renderOrder = 4; /* sky last: only where nothing else is */ root.add(dome);
      // the far plains: endless ground under the horizon, so the world never shows an edge
      build().catch(e => { err = e.message || String(e); console.error(e); onError(err); }).finally(() => { stage = ''; });
      return true;
    })().catch(e => {
      for (const w of W.splice(0)) w.terminate();
      wait.clear();
      loaded = null; stage = '';
      throw e;
    });
  }
  const unzip = async u => { const r = await fetch(u); if (!r.ok || !r.body) throw new Error(`HTTP ${r.status} ${u}`); return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); };
  const geo = (o) => { const g = new THREE.BufferGeometry(); for (const [k, a, n, norm] of o) g.setAttribute(k, new THREE.BufferAttribute(a, n, !!norm)); return g; };
  // once a shape is on the graphics chip, the page doesn't need its own copy
  const drop = function () { this.array = new this.array.constructor(0); }, leanAttrs = g => { for (const k in g.attributes) g.attributes[k].onUpload(drop); return g; }, lean = g => { leanAttrs(g); g.index?.onUpload(drop); return g; };
  const details = [], casters = 1 << 3; let traffic = null, field = null, life = null, grass = null, rail = null, people = null, apron = null, metro = null, land = null, coast = null, jets = null, sights = null, air = null, under = null; const MN = 1024; let masks = null;
  const cast = o => { o.layers.enable(3); return o; };
  const rest = () => new Promise(r => setTimeout(r));   // lets the page breathe between two big pieces of work
  async function build() {
    field = createAirfield(THREE, L, ground); root.add(still(field.group)); field.group.traverse(o => { if (o.isMesh && o.userData.cast) cast(o); });
    await rest(); life = createLife(THREE, L, ground); root.add(life.group);
    await rest(); grass = createGrass(THREE, L, ground, (x, z) => roadAt(x, z, null) != null || buildingAt(x, z) || pavedCity(x, z) || roadAt(x + 1.8, z, null) != null || roadAt(x - 1.8, z, null) != null || roadAt(x, z + 1.8, null) != null || roadAt(x, z - 1.8, null) != null, forestAt); root.add(grass.mesh);
    under = createUndergrowth(THREE, L, ground, (x, z) => (x > 500 && x < G.LANDSIDE[1] && z > 480 && z < 1130) || roadAt(x, z, null) != null || buildingAt(x, z) || metroNear(x, z), maskAt); root.add(under.group);
    await rest(); rail = createRail(THREE, L, ground, solid); root.add(rail.group); rail.group.traverse(o => { if (o.isMesh && !o.isInstancedMesh) cast(still(o)); });
    await rest(); root.add(still(createFalls(THREE, L, ground)));
    await rest(); apron = createApron(THREE, L, solid, field); root.add(apron.group); await rest(); air = createAirTraffic(THREE, L, solid, field); root.add(air.group);
    await rest(); metro = createMetro(THREE, L, ground, solid, map); root.add(metro.group); await rest(); coast = createCoast(THREE, L, ground, solid, glowPoints); still(coast.still); root.add(coast.group); await rest(); land = createLandside(THREE, L, solid, glowPoints); root.add(still(land.group)); await rest(); jets = createFountains(THREE, L, ground, map, PLAZA); root.add(jets.group); await rest(); sights = createWonders(THREE, L, ground, map, glowPoints); root.add(sights.group);
    stage = 'Building the city, roads and people';
    const w = ask(1, { t: 'water' }).then(o => { const g = geo([['position', o.P, 3], ['wd', o.F, 3]]); g.setIndex(new THREE.BufferAttribute(o.ix, 1)); g.computeBoundingSphere(); lean(g); const m = new THREE.Mesh(g, L.water); m.renderOrder = 5; root.add(still(m)); });
    const r = ask(1, { t: 'roads' }).then(o => { street = o.st; const T = new THREE.DataTexture(o.st, G.STREETS.n, G.STREETS.n, THREE.RedFormat); T.minFilter = T.magFilter = THREE.LinearFilter; T.needsUpdate = true; U.uSt.value = T; U.uCy.value = G.floorAt(G.CITY.x, G.CITY.z); for (const t of o.tiles) { const g = geo([['position', t.p, 3], ['rd', t.f, 3]]); const n = new Float32Array(t.p.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.computeBoundingSphere(); lean(g); const m = new THREE.Mesh(g, L.road); m.renderOrder = 1; root.add(still(m)); } root.add(cast(still(solid(o.br)))); const net = network(map, o.J); traffic = createTraffic(THREE, L, map, o.lamps, net); root.add(traffic.group); const jobs = landsideJobs(metro, traffic, land.bays), all = { apron: AIRPORT_JOBS, land: jobs, coast: coastJobs(coast, ground), cars: jobs.cars }; people = createPeople(THREE, L, map, net, o.doors, ground, all, metro); root.add(people.mesh); });
    const c = ask(1, { t: 'city' }).then(o => { for (const t of o.c) { const a = cast(still(solid(t.a))), f = still(solid(t.f)); f.visible = false; root.add(a, f); blocks.push({ a, f, s: a.geometry.boundingSphere }); } for (const k in o.det) { const q = o.det[k]; details.push({ k, s: { center: new THREE.Vector3(q[0] / q[3], q[1] / q[3] + 8, q[2] / q[3]), radius: 150 }, m: null }); } dirtyShadow = true; });
    const done = await Promise.allSettled([w, r, c]); W[1]?.terminate();   // its job is done: gives back a few hundred MB (one part failing doesn't stop the others)
    const bad = done.find(p => p.status === 'rejected'); if (bad) throw bad.reason;
  }
  const solid = m => { const g = geo([['position', m.p, 3], ['normal', m.n, 4, true], ['color', m.c, 4, true], ['fac', m.f, 4]]); g.setIndex(new THREE.BufferAttribute(m.i, 1)); g.computeBoundingSphere(); lean(g); return new THREE.Mesh(g, L.bld); };

  // --- ground tiles: a quadtree, finer near you; a parent stays until all its children are ready -------
  const blocks = [];   // city blocks: full shape near you, a simpler one far away
  const tiles = new Map(), N1 = 49, tIndex = (() => { const ix = [], id = (i, j) => j * N1 + i; for (let j = 0; j < 48; j++) for (let i = 0; i < 48; i++) ix.push(id(i, j), id(i, j + 1), id(i + 1, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1)); const b = N1 * N1; const sk = (e, s, f) => { for (let k = 0; k < 48; k++) { const a = e(k), c = e(k + 1), d = b + s * N1 + k, g = d + 1; f ? ix.push(a, c, d, c, g, d) : ix.push(a, d, c, c, d, g); } }; sk(k => id(k, 0), 0, 1); sk(k => id(k, 48), 1, 0); sk(k => id(0, k), 2, 0); sk(k => id(48, k), 3, 1); return new THREE.BufferAttribute(new Uint16Array(ix), 1); })();
  let flying = 0; const need = [];
  function tile(x, z, s) {
    const k = `${x},${z},${s}`; let t = tiles.get(k); if (t) { t.seen = frame; return t; }
    t = { k, x, z, s, seen: frame, mesh: null, busy: false }; tiles.set(k, t); return t;
  }
  const distTo = (x, z, s, c) => { const dx = Math.max(x - c.x, 0, c.x - x - s), dz = Math.max(z - c.z, 0, c.z - z - s); return Math.hypot(dx, dz, Math.max(0, c.y - 60) * .8); };
  function walk(x, z, s, c, out) {
    const d = distTo(x, z, s, c), t = tile(x, z, s); if (!t.mesh && !t.busy) need.push([d / s, t]);
    if (s > 250 && d < s * q().tile) { const h = s / 2, mark = out.length; let all = true; for (const [a, b] of [[0, 0], [h, 0], [0, h], [h, h]]) if (!walk(x + a, z + b, h, c, out)) all = false; if (all) return true; out.length = mark; }
    if (t.mesh) { out.push(t); return true; } return false;
  }
  function pump() {
    need.sort((a, b) => a[0] - b[0]);
    for (const [, t] of need) { if (flying >= 10) break; t.busy = true; flying++; ask(0, { t: 'tile', x: t.x, z: t.z, s: t.s }).then(o => { flying--; t.busy = false; if (!tiles.has(t.k)) return; const g = geo([['position', o.P, 3], ['wet', o.W, 1]]); g.setAttribute('normal', new THREE.BufferAttribute(o.Q, 4, true)); g.setIndex(tIndex); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(t.s / 2, (o.lo + o.hi) / 2, t.s / 2), Math.hypot(t.s * .71, (o.hi - o.lo) / 2)); leanAttrs(g); t.mesh = new THREE.Mesh(g, L.terrain); t.mesh.position.set(t.x, 0, t.z); t.mesh.receiveShadow = t.s <= 250; t.mesh.renderOrder = .5;   // after trees and houses: hidden ground costs nothing
      still(t.mesh); t.mesh.visible = false; root.add(t.mesh); }, () => { flying--; t.busy = false; }); }
    need.length = 0;
  }
  // --- trees: 200 m cells, three shapes by distance ---------------------------------------------------
  const cells = new Map(), models = treeModels(THREE), farBoth = (() => { const g = new THREE.BufferGeometry(), S = [0, 1].map(k => models[k][2]); for (const n of ['position', 'normal', 'color']) g.setAttribute(n, new THREE.Float32BufferAttribute(S.flatMap(q => [...q.attributes[n].array]), 3)); g.setAttribute('sp', new THREE.Float32BufferAttribute(S.flatMap((q, k) => Array(q.attributes.position.count).fill(k)), 1)); const n0 = S[0].attributes.position.count; g.setIndex([...S[0].index.array, ...[...S[1].index.array].map(i => i + n0)]); return g; })(); let tbusy = 0;
// Inside the cells around you only the trees within 60 m get the full model; the rest of the cell uses the light one.
  // Both lists are sorted by distance (the light one from the far end), so each draws one unbroken run.
  let nfD = new Float32Array(0), nfIx = new Uint32Array(0), nfB = new Float32Array(0);
  function nearFirst(ib, c, far) { const a = ib.array, n = a.length / 8; if (!n) return 0; if (nfD.length < n) { nfD = new Float32Array(n); nfIx = new Uint32Array(n); nfB = new Float32Array(n * 8); } const D = nfD, ix = nfIx.subarray(0, n), b = nfB; let k = 0; for (let i = 0; i < n; i++) { ix[i] = i; D[i] = (a[i * 8] - c.x) ** 2 + (a[i * 8 + 2] - c.z) ** 2 + Math.max(0, c.y - a[i * 8 + 1] - 17) ** 2; if (D[i] < 3600) k++; } ix.sort(far ? (p, q) => D[q] - D[p] : (p, q) => D[p] - D[q]); b.set(a); for (let i = 0; i < n; i++) a.set(b.subarray(ix[i] * 8, ix[i] * 8 + 8), i * 8); ib.needsUpdate = true; return k; }
  function plant(c) {
    const Z = q(), R = Math.ceil(Z.far / 200), cx = Math.floor(c.x / 200), cz = Math.floor(c.z / 200), want = [];
    const high = Math.max(0, c.y - 40);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const x = cx + i, z = cz + j, d = Math.hypot(Math.max(0, Math.abs((x + .5) * 200 - c.x) - 100), Math.max(0, Math.abs((z + .5) * 200 - c.z) - 100)); if (d > Z.far) continue; const k = x + '_' + z; let o = cells.get(k); if (!o) { o = { x, z, k, m: null }; cells.set(k, o); } o.seen = frame; o.d = Math.hypot(d, high); if (!o.m && !o.busy) want.push(o); }
    want.sort((a, b) => a.d - b.d); for (const o of want) { if (tbusy >= 5) break; tbusy++; o.busy = true; ask(0, { t: 'trees', x: o.x, z: o.z }).then(r => { tbusy--; o.busy = false; if (!cells.has(o.k)) return; const mk = (a, src, mat) => { const ib = new THREE.InstancedInterleavedBuffer(a, 8), g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (const n in src.attributes) g.setAttribute(n, src.attributes[n]); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.instanceCount = a.length / 8; let lo = 1e9, hi = -1e9; for (let i = 1; i < a.length; i += 8) { lo = Math.min(lo, a[i]); hi = Math.max(hi, a[i]); } g.boundingSphere = new THREE.Sphere(new THREE.Vector3((o.x + .5) * 200, (lo + hi) / 2 + 9, (o.z + .5) * 200), 150 + (hi - lo) / 2 + 14); const m = new THREE.Mesh(g, mat); m.visible = false; m.userData.ib = ib; still(m); root.add(m); return m; };
      const all = new Float32Array(r.L[0].length + r.L[1].length); all.set(r.L[0]); all.set(r.L[1], r.L[0].length); o.m = []; if (all.length) { o.m[2] = [mk(all, farBoth, L.treeFar)]; for (const lod of [0, 1]) o.m[lod] = r.L.map((a, sp) => a.length ? mk(lod ? a.slice() : a, models[sp][lod], L.tree) : null).filter(Boolean); } o.a = r.L; o.lod = -1; if (o.d < 900) dirtyShadow = true; }, () => { tbusy--; o.busy = false; }); }
    for (const [k, o] of cells) { if (frame - o.seen > 8) { if (o.m) for (const l of o.m) l?.forEach(m => { root.remove(m); m.geometry.dispose(); }); cells.delete(k); continue; } if (!o.m) continue; const lod = o.d < Math.min(Z.near, 66) ? 0 : o.d < Z.mid ? 1 : 2; if (o.lod !== lod) { o.lod = lod; o.m.forEach((l, i) => l.forEach(m => { m.visible = i === lod || (lod === 0 && i === 1); if (i < 2 && m.visible) m.layers.enable(3); if (i === 1 && lod === 1) m.geometry.instanceCount = m.userData.ib.array.length / 8; })); }
      // nearest trees first: leaves have holes, so the chip can only skip what is behind them if they are already drawn
      if (!o.m[lod]) continue; const ro = Math.min(.49, o.d / 8000); if (o.ro !== ro) { o.ro = ro; for (const l of [lod, 1]) if (l === lod || lod === 0) for (const m of o.m[l]) { m.renderOrder = ro; if (l === 1) m.material = o.d > 260 ? L.treeMid : L.tree; } }
      if (lod === 0 && (o.sl !== lod || Math.hypot(c.x - o.sx, c.z - o.sz, c.y - o.sy) > 5)) { o.sx = c.x; o.sy = c.y; o.sz = c.z; for (const m of o.m[0]) m.geometry.instanceCount = nearFirst(m.userData.ib, c); for (const m of o.m[1]) m.geometry.instanceCount = m.userData.ib.array.length / 8 - nearFirst(m.userData.ib, c, true); } o.sl = lod; }
  }
  // --- near shadows: buildings, trees and bridges drawn once from the sun, reused until you move on -----
  const SR = 760, mkSRT = sz => { const t = new THREE.WebGLRenderTarget(sz, sz); t.depthTexture = new THREE.DepthTexture(sz, sz, THREE.UnsignedIntType); t.depthTexture.compareFunction = THREE.LessEqualCompare; t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.LinearFilter; return t; };
  let sRT = mkSRT(2048);
  const sCam = new THREE.OrthographicCamera(-SR, SR, SR, -SR, 400, 4600); sCam.layers.set(3); let dirtyShadow = true, sAt = new THREE.Vector3(1e9, 0, 0), sSun = new THREE.Vector3(), sT = 0;
  function nearShadow(cam, now) {
    const go = quality() !== 'low' && U.uSun.value.y > .06 && cam.y - ground.heightAt(cam.x, cam.z) < 1500; if (!go) { U.uLon.value = 0; return; }
    const sz = quality() === 'medium' ? 1024 : 2048, resize = sRT.width !== sz;
    if (resize) { sRT.depthTexture?.dispose(); sRT.dispose(); sRT = mkSRT(sz); U.uLSSz.value = sz; }
    const f = _f.set(-_e[8], 0, -_e[10]).normalize(), cx = cam.x + f.x * SR * .55, cz = cam.z + f.z * SR * .55;
    if (!resize && !(dirtyShadow && now - sT > 900) && Math.hypot(cx - sAt.x, cz - sAt.z) < 170 && sSun.dot(U.uSun.value) > .99995) return;
    sT = now; dirtyShadow = false; sAt.set(cx, ground.heightAt(cx, cz), cz); sSun.copy(U.uSun.value); sCam.position.copy(sAt).addScaledVector(sSun, 3000); sCam.up.set(0, 1, 0); sCam.lookAt(sAt); sCam.updateMatrixWorld(); sCam.updateProjectionMatrix();
    U.uLS.value = L.dummyD; U.uLon.value = 0; const a = renderer.shadowMap.autoUpdate, rt = renderer.getRenderTarget(); renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(sRT); renderer.clear(); renderer.render(scene, sCam); renderer.setRenderTarget(rt); renderer.shadowMap.autoUpdate = a;
    U.uLM.value.multiplyMatrices(sCam.projectionMatrix, sCam.matrixWorldInverse); U.uLS.value = sRT.depthTexture; U.uLon.value = 1;
  }
  const _f = new THREE.Vector3(); let _e = new Float32Array(16);

  // --- light and weather ------------------------------------------------------------------------------
  let shadeSun = new THREE.Vector3(), shadeBusy = false, cov = .42, over = 0, haze = 1;
  function light(dt) {
    const e = sunEl(), wx = weather(), k = 1 - Math.exp(-dt / 6), S = U.uSun.value.copy(sunDir).normalize();   // weather drifts in, never snaps
    const T = { clear: [.12, 0, .8], few: [.43, 0, 1], overcast: [.86, .75, 1.6], rain: [.95, 1, 3.6], mist: [.5, .45, 9] }[wx] || [.43, 0, 1]; if (!light.init) { [cov, over, haze] = T; light.init = 1; } cov += (T[0] - cov) * k; over += (T[1] - over) * k; haze += (T[2] - haze) * k;
    U.uCov.value = cov; U.uOver.value = over; U.uHaze.value = haze; U.uDay.value = smooth(-7, 9, e); U.uGold.value = smooth(-5, 2, e) * (1 - smooth(7, 20, e)); U.uWet.value = wx === 'rain' ? 1 : 0;
    const c = smooth(1, 24, e); U.uSunC.value.set(1.9, 1.9 * (.42 + .53 * c), 1.9 * (.13 + .72 * c)).multiplyScalar(smooth(-3, 6, e));
    if (!shadeBusy && shadeSun.dot(S) < .99985) { shadeBusy = true; shadeSun.copy(S); ask(0, { t: 'shade', sun: [S.x, S.y, S.z] }).then(r => { const n = G.N / 2; if (U.uShade.value.image?.width === n) { U.uShade.value.image.data.set(r.o); U.uShade.value.needsUpdate = true; } else { const t = new THREE.DataTexture(r.o, n, n, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; U.uShade.value = t; } shadeBusy = false; }, () => { shadeBusy = false; }); }
  }

  // --- what the aircraft can stand on or hit ------------------------------------------------------------
  const grid = new Map(); const PODIUM = { 4: [1.5, 1.45, 9], 6: [1.9, 1.7, 14], 10: [1.18, 1.18, 5], 11: [1.35, 1.35, 5], 12: [1.1, 1.1, 4.2] };   // the wider base of each tower type: width, depth, height (keep in step with architecture.js)
  const podium = b => { let [k, w, d] = [PODIUM[b[6]], b[3], b[4]]; if (b[6] === 3) { const v = Math.sin(b[7] * 12.9898 + 6 * 78.233 + b[0] * .37) * 43758.5453; if (v - Math.floor(v) < .5) k = [1.15, 1.12, 4.6]; } if (!k) return null; if (b[6] === 6 || b[6] === 10) d = w; if (b[6] === 11) w = d = Math.min(w, d); return { b, w: w * k[0], d: d * k[1], round: b[6] === 10, top: b[8] + k[2], name: 'a building' }; };
  function indexBuildings() { for (const b of map.buildings) for (const o of [{ b, w: b[3], d: b[4], top: b[8] + b[5], name: 'a building' }, podium(b)]) { if (!o) continue; const r = Math.hypot(o.w, o.d) / 2; for (let i = Math.floor((b[0] - r) / 80); i <= Math.floor((b[0] + r) / 80); i++) for (let j = Math.floor((b[1] - r) / 80); j <= Math.floor((b[1] + r) / 80); j++) { const k = i * 1e5 + j; grid.has(k) ? grid.get(k).push(o) : grid.set(k, [o]); } } }
  // roads are solid too: land on the highway, drive over the viaduct, fly under it
  const rgrid = new Map(), ORD = [.34, .3, .26, .2, .22, .28]; function indexRoads() { for (const r of map.roads) for (let i = 0; i + 7 < r.p.length; i += 4) { const p = r.p, w = r.w / 2, o = [p[i], p[i + 1] + ORD[r.c], p[i + 2], p[i + 4], p[i + 5] + ORD[r.c], p[i + 6], w, p[i + 3] && p[i + 7]]; for (let a = Math.floor((Math.min(o[0], o[3]) - w) / 40); a <= Math.floor((Math.max(o[0], o[3]) + w) / 40); a++) for (let b = Math.floor((Math.min(o[2], o[5]) - w) / 40); b <= Math.floor((Math.max(o[2], o[5]) + w) / 40); b++) { const k = a * 1e5 + b; rgrid.has(k) ? rgrid.get(k).push(o) : rgrid.set(k, [o]); } } }
  function roadAt(x, z, y) { let h = null; for (const o of rgrid.get(Math.floor(x / 40) * 1e5 + Math.floor(z / 40)) || []) { const dx = o[3] - o[0], dz = o[5] - o[2], t = clamp(((x - o[0]) * dx + (z - o[2]) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (Math.hypot(o[0] + dx * t - x, o[2] + dz * t - z) > o[6]) continue; const d = o[1] + (o[4] - o[1]) * t; if (o[7] && (y == null || y < d - 1.2)) continue; h = h == null ? d : Math.max(h, d); } return h; }
  function buildingAt(x, z) { let hit = null; for (const o of grid.get(Math.floor(x / 80) * 1e5 + Math.floor(z / 80)) || []) { const [bx, bz, a] = o.b, c = Math.cos(a), s = Math.sin(a), u = ((x - bx) * c + (z - bz) * s) / o.w, v = (-(x - bx) * s + (z - bz) * c) / o.d; if ((o.round ? u * u + v * v < .25 : Math.abs(u) < .5 && Math.abs(v) < .5) && (!hit || o.top > hit.top)) hit = o; } return hit; }   // (the tower itself wins over its base)
  function treeAt(x, z, y) { const o = cells.get(Math.floor(x / 200) + '_' + Math.floor(z / 200)); if (!o?.m) return null; for (let sp = 0; sp < 2; sp++) { const a = o.a[sp]; for (let i = 0; i < a.length; i += 8) { const dx = a[i] - x, dz = a[i + 2] - z; if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue; const h = (y - a[i + 1]) / (a[i + 3] * 17); if (h < 1 && h > (sp ? .22 : .08) && Math.hypot(dx, dz) < a[i + 3] * (sp ? 3.6 : 3.4 * (1 - h))) return { name: 'a tree' }; } } return null; }

  // is a small thing (within r metres) at x,y,z in the picture? (a cone around the view, with a margin for the frame it is late)
  const view = L.view = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: -1, c: -2, sees(x, y, z, r) { const dx = x - view.x, dy = y - view.y, dz = z - view.z, d = Math.hypot(dx, dy, dz); return d < r + 6 || dx * view.fx + dy * view.fy + dz * view.fz > d * view.c - r; } };
  let gl4 = [], sunP = new THREE.Vector4(); const glowSize = (w, h) => { if (gl4[0]?.width === w && gl4[0]?.height === h) return; gl4.forEach(t => t.dispose()); const mk = k => new THREE.WebGLRenderTarget(Math.max(2, w >> k), Math.max(2, h >> k), { type: THREE.HalfFloatType, depthBuffer: false }); gl4 = [mk(0), mk(0), mk(2), mk(2), mk(1)]; };
  let keep = [], keepCut = true, sf = 0, actor = null; const JP = new THREE.Matrix4(), QV = new THREE.Matrix4(), CV = new THREE.Matrix4(), IV = new THREE.Matrix4(), AM = new THREE.Matrix4(), AI = new THREE.Matrix4(), lastP = new THREE.Vector3(1e9, 0, 0), aP = new THREE.Vector3();
  let dbusy = 0, frame = 0, scan = 0, last = 0, colour = null, small = null, hist = [], fr = 0, cut = true; const PV = new THREE.Matrix4(); const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), L.comp), qs = new THREE.Scene(), qc = new THREE.Camera(), size = new THREE.Vector2(); quad.frustumCulled = false; qs.add(quad);
  return {
    tune: T, looks: L, follow(o) { actor = o; }, get danger() { return low; }, get living() { return { people, traffic }; }, root, get on() { return on; }, get ready() { return ready; }, get status() { return err; }, get stage() { return stage; }, get runways() { return []; }, regionName: 'valley', heading: 0,
    credit: 'Hangar-X Valley: a world generated for this simulator (no map data)',
    get debug() { return { tiles: tiles.size, shown: [...tiles.values()].filter(t => t.mesh?.visible).length, flying, cells: cells.size, planted: [...cells.values()].filter(c => c.m).length, tbusy, err }; },
    async elevationAt() { return G.FIELD_ELEV; }, elevationField: () => G.FIELD_ELEV,
    async enable() { const w = ++want; await load(); if (w !== want) return false; /* another place was picked meanwhile */ on = true; root.visible = true; return true; },
    disable() { want++; on = false; root.visible = false; keepCut = true; cut = true; last = 0; },
    resetRenderTargets() { U.uLS.value = L.dummyD; U.uLon.value = 0; colour?.depthTexture?.dispose(); colour?.dispose(); colour = null; small?.dispose(); small = null; hist.forEach(t => t.dispose()); hist = []; keep.forEach(t => t.dispose()); keep = []; gl4.forEach(t => t.dispose()); gl4 = []; sRT.depthTexture?.dispose(); sRT.dispose(); sRT = mkSRT(quality() === 'medium' ? 1024 : 2048); U.uLSSz.value = sRT.width; dirtyShadow = true; cut = keepCut = true; },
    setNight(k) { U.uNight.value = k; traffic?.night(k); field?.night(k); },
    get chart() { return ready ? { map, ground, maskAt } : null; }, get atc() { return air?.atc; }, get air() { return air; }, get life() { return { traffic, people, apron, metro, land, sights, jets, coast, boats: life }; }, get under() { return under; }, maskAt,
    groundAt(x, z, y, probe) { if (y != null && !probe) /* (probe: only looking, e.g. for a camera) */ { you.x = x; you.y = y; you.z = z; } const t = ground.heightAt(x, z), b = buildingAt(x, z), w = b ? -1e9 : water(x, z), r = b ? { ground: Math.max(t, b.top), terrain: t, roof: b.top, building: b } : { ground: Math.max(t, w, roadAt(x, z, y) ?? -1e9), terrain: t, roof: null, building: null }; r.water = !b && t < w - .3 && r.ground === w; if (y != null && !probe) r.obstacle = field?.hit(x, z, y) || rail?.hit(x, z, y) || apron?.hit(x, z, y) || air?.hit(x, z, y) || metro?.hit(x, z, y) || land?.hit(x, z, y) || sights?.hit(x, z, y) || coast?.hit(x, z, y) || life?.hit(x, z, y) || treeAt(x, z, y) || (!b && y < w + .1 && t < w - .3 ? { name: 'the water' } : null); return r; },
    update(cam) {
      if (!on || !ground) return; const now = performance.now(), dt = Math.min(.1, (now - (last || now)) / 1000); last = now; U.uTime.value = now / 1000 % 4096; { const wx = U.uWind.value.x, wy = U.uWind.value.y, wl = Math.hypot(wx, wy); U.uOff.value.x -= dt * (wl > .1 ? wx * 1.8 : 4.2); U.uOff.value.y -= dt * (wl > .1 ? wy * 1.8 : 1.4); } light(dt); { if (T.you) Object.assign(you, T.you(now / 1000)); const h = you.y > 900 ? 999 : you.y - ground.heightAt(you.x, you.z), k = dt > 0 ? 1 / dt : 0; low.vx += ((you.x - low.x) * k - low.vx) * Math.min(1, dt * 8); low.vz += ((you.z - low.z) * k - low.vz) * Math.min(1, dt * 8); if (Math.abs(you.x - low.x) + Math.abs(you.z - low.z) > 200) low.vx = low.vz = 0; low.x = you.x; low.z = you.z; const v = Math.hypot(low.vx, low.vz); low.ux = v > .5 ? low.vx / v : 0; low.uz = v > .5 ? low.vz / v : 1; low.low = h < 16 && v > 6; low.people = low.cars = 0; }
      traffic?.update(dt, cam, low, ultra() ? 4000 : { high: 2600, medium: 1500 }[quality()] || 900); life?.update(dt, now / 1000, cam); grass?.update(cam, quality()); under?.update(cam, quality()); { const t = Math.min(1, forestAt(cam.x, cam.z) * 1.6) * Math.min(1, Math.max(0, (62 - cam.y + ground.heightAt(cam.x, cam.z)) / 45)); U.uCan.value += (t - U.uCan.value) * (1 - Math.exp(-dt * 2.1)); } rail?.update(dt); apron?.update(dt, now / 1000, cam); air?.update(dt, now / 1000, you); jets?.update(cam, ultra() ? 'ultra' : quality()); sights?.update(dt, now / 1000, cam); coast?.update(dt, now / 1000, cam); metro?.update(dt); people?.update(dt, now / 1000, cam, quality(), low); field?.update(now / 1000, cam);
      if (now - scan < 90) return; scan = now; frame++;
      const out = [], S = 8000, R = 6, bx = Math.floor(cam.x / S), bz = Math.floor(cam.z / S); let all = true; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (!walk((bx + i) * S, (bz + j) * S, S, cam, out) && Math.abs(i) < 2 && Math.abs(j) < 2) all = false; pump(); const show = new Set(out);
      for (const [k, t] of tiles) { if (t.mesh) t.mesh.visible = show.has(t); if (frame - t.seen > 25 && !t.busy) { if (t.mesh) { root.remove(t.mesh); t.mesh.geometry.dispose(); } tiles.delete(k); } }
      { const R = ultra() ? 5000 : { high: 1900, medium: 900 }[quality()] || 500; for (const b of blocks) { const d = Math.hypot(b.s.center.x - cam.x, b.s.center.y - cam.y, b.s.center.z - cam.z) - b.s.radius, n = d < R + (b.a.visible ? 80 : 0); if (n !== b.a.visible) { b.a.visible = n; b.f.visible = !n; if (n) dirtyShadow = true; } } }
      plant(cam); const far = ultra() ? 1600 : quality() === 'high' ? 700 : quality() === 'medium' ? (phone ? 300 : 420) : 200, wantD = [];
      for (const d of details) { d.d = Math.hypot(d.s.center.x - cam.x, d.s.center.y - cam.y, d.s.center.z - cam.z) - d.s.radius; if (d.m) { d.m.visible = d.d < far; if (d.d > far * 2.0) { root.remove(d.m); d.m.geometry.dispose(); d.m = null; } } else if (!d.busy && !d.empty && d.d < far) wantD.push(d); }
      wantD.sort((a, b) => a.d - b.d);
      for (const d of wantD) { if (dbusy >= 4) break; d.busy = true; dbusy++; ask(0, { t: 'detail', k: d.k }).then(o => { d.busy = false; dbusy--; if (!o.d.p.length) { d.empty = true; return; } if (d.d < far * 2.0) { d.m = cast(still(solid(o.d))); d.m.visible = d.d < far; root.add(d.m); dirtyShadow = true; } }, () => { d.busy = false; dbusy--; }); }
      if (all) ready = true;
    },
    // world -> texture, clouds marched against its depth, both to the screen
    render(camera) {
      const t0 = performance.now(); draw(camera); T.cpu = (T.cpu || 0) * .95 + (performance.now() - t0) * .05;
    },
  };
  // what the ground is made of here (0..1), read from the same maps the ground is painted with
  function maskAt(x, z) { const u = (x + G.HALF) / (2 * G.HALF), v = (z + G.HALF) / (2 * G.HALF); if (!masks || u < 0 || v < 0 || u >= 1 || v >= 1) return { forest: 0, farm: 0, town: 0 }; const o = ((v * MN | 0) * MN + (u * MN | 0)) * 3; return { forest: masks[o] / 255, town: masks[o + 1] / 255, farm: masks[o + 2] / 255 }; }
  function forestAt(x, z) { return maskAt(x, z).forest; }
  function pavedCity(x, z) { const X = x - G.CITY.x, Z = z - G.CITY.z; if (Math.hypot(X, Z) < 1000 && maskAt(x, z).town > .1) return true; const { r, n } = G.STREETS, u = Math.floor((X + r) / (2 * r) * n), v = Math.floor((Z + r) / (2 * r) * n); return !!street && u >= 0 && v >= 0 && u < n && v < n && street[v * n + u] < 138; }
  function metroNear(x, z) { return metro?.near?.(x, z); }
  function draw(camera) {
      if (!ground) return; renderer.getDrawingBufferSize(size); if (size.x < 2 || size.y < 2) return; const now = performance.now(); _e = camera.matrixWorld.elements; camera.updateMatrixWorld(); { const e = camera.projectionMatrix.elements; Object.assign(view, { x: _e[12], y: _e[13], z: _e[14], fx: -_e[8], fy: -_e[9], fz: -_e[10], c: Math.cos(Math.min(3.1, Math.atan(Math.hypot(1 / e[0], 1 / e[5])) + .3)) }); } nearShadow(camera.position, now);
      const Z = q(), steady = T.steady && T.cloud && quality() !== 'low', ms = T.msaa >= 0 ? T.msaa : Math.min(Z.msaa, !ultra() && renderer.getPixelRatio() > 1.7 ? (steady ? 0 : 2) : steady && !ultra() ? 2 : 4); const rs = T.rs || (steady && !ultra() && renderer.getPixelRatio() > 1.3 ? .77 : 1), lw = Math.round(size.x * rs), lh = Math.round(size.y * rs); U.uRs.value = rs;   // the scene is drawn smaller; the steady pass rebuilds the full picture from several frames
      if (!colour || colour.width !== lw || colour.height !== lh || colour.samples !== ms) { colour?.depthTexture?.dispose(); colour?.dispose(); colour = new THREE.WebGLRenderTarget(lw, lh, { type: THREE.HalfFloatType, format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F', samples: ms, depthTexture: new THREE.DepthTexture(lw, lh, THREE.UnsignedIntType) }); }
      const cs = Math.min(.62, (T.cw || Z.cloud) / Math.max(size.x, size.y)), w = Math.max(2, Math.round(size.x * cs)), h = Math.max(2, Math.round(size.y * cs)); if (T.cloud && (!small || small.width !== w || small.height !== h)) { small?.dispose(); small = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }); }
      let jx = 0, jy = 0;
      if (steady) { // a different fraction of a pixel aside each frame (8 places, evenly spread; 16 when rebuilding from fewer pixels)
        sf = sf % (rs < 1 ? 16 : 8) + 1; JP.copy(camera.projectionMatrix); const e = camera.projectionMatrix.elements; jx = hal(sf, 2) * 2 / lw; jy = hal(sf, 3) * 2 / lh; e[8] += jx; e[9] += jy; }
      renderer.setRenderTarget(colour); renderer.render(scene, camera);
      if (steady) camera.projectionMatrix.copy(JP);
      const c = L.cloud.uniforms, A = L.accum.uniforms, C = L.comp.uniforms, a = renderer.shadowMap.autoUpdate, H = [Math.max(2, Math.round(size.x * (T.hist || Z.hist))), Math.max(2, Math.round(size.y * (T.hist || Z.hist)))]; renderer.shadowMap.autoUpdate = false;
      if (T.cloud && (!hist[0] || hist[0].width !== H[0] || hist[0].height !== H[1])) { hist.forEach(t => t.dispose()); hist = [0, 1].map(() => new THREE.WebGLRenderTarget(H[0], H[1], { type: THREE.HalfFloatType, depthBuffer: false })); cut = true; }
      // turning view: lean on the new picture more, so the old one doesn't smear behind it
      { const e = camera.matrixWorld.elements, dt = Math.max(.004, (now - fz.t) / 1000), w = Math.acos(Math.min(1, Math.abs(e[8] * fz.x + e[9] * fz.y + e[10] * fz.z))) / dt; turn += (Math.min(2, w) - turn) * (1 - Math.exp(-dt * 13)); fz.dt = Math.min(.05, dt); Object.assign(fz, { x: e[8], y: e[9], z: e[10], t: now }); }
      fr = (fr + 1) % 1024;
      c.uJ.value.set(hal(fr % 16 + 1, 2) / w, hal(fr % 16 + 1, 3) / h); c.uF.value = fr; c.tD.value = colour.depthTexture; c.uIP.value.copy(camera.projectionMatrixInverse); c.uCW.value.copy(camera.matrixWorld); c.uSteps.value = T.steps || Z.steps; qc.position.copy(camera.position); qc.updateMatrixWorld();
      if (T.cloud) { quad.material = L.cloud; renderer.setRenderTarget(small); renderer.render(qs, qc);
        A.tK.value = small.texture; A.tH.value = hist[0].texture; A.uPx.value.set(1 / w, 1 / h); A.uIP.value = c.uIP.value; A.uCW.value = c.uCW.value; A.uPV.value.copy(PV); A.uK.value = cut ? 1 : 1 - Math.pow(1 - (.032 + .11 * Math.min(1, turn * 1.4)), Math.max(.5, (fz.dt || .0167) * 60));   // (settles in the same time at 60 and 120 Hz)
         cut = false; quad.material = L.accum; renderer.setRenderTarget(hist[1]); renderer.render(qs, qc); hist.reverse(); PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); }
      if (steady) {
        if (!keep[0] || keep[0].width !== size.x || keep[0].height !== size.y) { keep.forEach(t => t.dispose()); keep = [0, 1].map(() => new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false })); keepCut = true; }
        const S = L.steady.uniforms;
        CV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); IV.copy(CV).invert(); if (camera.position.distanceTo(lastP) > 60) keepCut = true; lastP.copy(camera.position); S.uM.value.multiplyMatrices(QV, IV);
        if (actor) { actor.updateMatrixWorld(); S.uMa.value.copy(QV).multiply(AM).multiply(AI.copy(actor.matrixWorld).invert()).multiply(IV); AM.copy(actor.matrixWorld); aP.setFromMatrixPosition(AM); S.uAc.value.set(aP.x, aP.y, aP.z, actor.userData.steadyR || 0); } else S.uAc.value.w = 0;
        S.tC.value = colour.texture; S.tK.value = hist[0].texture; S.tH.value = keep[0].texture; S.tD.value = colour.depthTexture; S.uIP.value = c.uIP.value; S.uCW.value = c.uCW.value; S.uPx.value.set(1 / size.x, 1 / size.y); S.uLo.value.set(1 / lw, 1 / lh); S.uJit.value.set(jx, jy); S.uK.value = keepCut ? 1 : 1 - Math.pow(1 - (T.keep || .1), Math.min(1.25, Math.max(.5, (fz.dt || .0167) * 60))); keepCut = false; quad.material = L.steady; renderer.setRenderTarget(keep[1]); renderer.render(qs, qc); keep.reverse(); QV.copy(CV);
      } else keepCut = true;
      C.uDone.value = steady || !T.cloud ? 1 : 0; C.tC.value = steady ? keep[0].texture : colour.texture; if (hist[0]) C.tK.value = hist[0].texture; C.tD.value = colour.depthTexture; C.uIP.value = c.uIP.value; C.uCW.value = c.uCW.value; C.uPx.value.set(1 / size.x, 1 / size.y); C.uGl.value = 0; if (T.glow !== 0 && (ultra() || quality() === 'high')) shine(camera, C); quad.material = L.comp; renderer.setRenderTarget(null); renderer.render(qs, qc); renderer.shadowMap.autoUpdate = a;
  }
  function shine(camera, C) {
    const pass = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(qs, qc); }, k = L.glow, p = k.pick.uniforms, b = k.blur.uniforms, j = k.join.uniforms, day = U.uDay.value;
    glowSize(size.x >> 2, size.y >> 2); const [A, B, S, Q, O] = gl4;
    p.tC.value = C.tC.value; p.tK.value = C.tK.value; p.tD.value = C.tD.value; p.uDone.value = C.uDone.value; p.uPx.value.set(1 / size.x, 1 / size.y); p.uLim.value = .95 + 1.65 * day; pass(k.pick, A);
    const blur = (from, to, x, y) => { b.t.value = from.texture; b.uD.value.set(x / to.width, y / to.height); pass(k.blur, to); };
    blur(A, B, 1, 0); blur(B, A, 0, 1); blur(A, S, 1, 0); blur(S, Q, 0, 1); blur(Q, S, 1.8, 0); blur(S, Q, 0, 1.8);
    // where the sun stands in the picture (outside or behind: no rays)
    sunP.set(U.uSun.value.x, U.uSun.value.y, U.uSun.value.z, 0).applyMatrix4(camera.matrixWorldInverse); const front = sunP.z < -.05; sunP.applyMatrix4(camera.projectionMatrix); const sx = sunP.x / sunP.w, sy = sunP.y / sunP.w, seen = front && T.rays !== 0 ? Math.max(0, 1 - Math.max(0, Math.max(Math.abs(sx), Math.abs(sy)) - .9) / .8) : 0;
    j.uS.value.set(sx * .5 + .5, sy * .5 + .5, seen * smooth(-.02, .03, U.uSun.value.y) * (1 - U.uOver.value)); j.uRay.value.copy(U.uSunC.value).multiplyScalar(.13 + .27 * U.uGold.value); j.uAs.value = size.x / size.y; j.tA.value = A.texture; j.tB.value = Q.texture; pass(k.join, O);
    C.tG.value = O.texture; C.uGx.value.set(1 / O.width, 1 / O.height); C.uGl.value = 1;
  }
  function water(x, z) { return G.lakeIn(x, z) > 0 || (z < 13000 && G.riverDist(x, z) < G.riverHalf(z)) ? G.waterLevel(z) : -1e9; }
}

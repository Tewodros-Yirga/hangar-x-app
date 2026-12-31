// fleet-3d.js — the aircraft library: every record of aircraft-library-data.js as a 3D model at its real size,
// all its figures in one place, search / filter / sort, and a side-by-side line-up with a person as the ruler.
import * as THREE from 'three';
import { buildAircraft, freeModel, person } from './fleet-models.js';
import { canvas, texture } from './plane-skin.js';
import { $, mat, mesh, paint, stage, still, whenNear } from './lab3d.js';

const DATA = HX_AIRCRAFT, byId = id => DATA.find(a => a.id === id), PI = Math.PI;
const GROUPS = { all: 'All', home: 'Build at home', light: 'Light', utility: 'Work and regional', jet: 'Jets', special: 'Famous', heli: 'Helicopters' };
const ENG = { piston: 'piston', turboprop: 'turboprop', turbofan: 'turbofan', turbojet: 'turbojet', turboshaft: 'turboshaft', electric: 'electric', none: 'no engine' };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (v, d = 0) => v == null ? null : Number(v).toLocaleString('en-US', { maximumFractionDigits: d });
const kg = v => v == null ? null : v >= 10000 ? `${num(v / 1000, 1)} t` : `${num(v)} kg`;
const power = a => { const e = a.eng; if (!e.n || e.type === 'none') return 'None: it glides'; const p = e.power == null ? '' : e.unit === 'kN' ? ` · ${num(e.power, 1)} kN${e.n > 1 ? ' each' : ''}` : ` · ${num(e.power)} kW (${num(e.power * 1.341)} hp)${e.n > 1 ? ' each' : ''}`; return `${e.n} × ${ENG[e.type] || e.type}${p}`; };
// one table for the card, the comparison and the sort list
const ROWS = [
  ['seats', 'People on board', a => a.seats, v => num(v)], ['len', 'Length', a => a.len, v => `${num(v, 1)} m`], ['span', 'Wingspan', a => a.span, v => `${num(v, 1)} m`], ['height', 'Height', a => a.height, v => `${num(v, 1)} m`], ['area', 'Wing area', a => a.area, v => `${num(v, 1)} m²`],
  ['empty', 'Empty weight', a => a.empty, kg], ['mtow', 'Heaviest takeoff', a => a.mtow, kg], ['load', 'Weight on each m² of wing', a => a.area && a.mtow && a.group !== 'heli' ? a.mtow / a.area : null, v => `${num(v)} kg`],
  ['cruise', 'Cruise speed', a => a.cruise, v => `${num(v)} km/h`], ['vmax', 'Top speed', a => a.vmax, v => `${num(v)} km/h`], ['stall', 'Stall speed', a => a.stall, v => `${num(v)} km/h`], ['vne', 'Never faster than', a => a.vne, v => `${num(v)} km/h`],
  ['climb', 'Climb', a => a.climb, v => `${num(v, 1)} m/s`], ['ceil', 'Highest', a => a.ceil, v => `${num(v)} m`], ['range', 'Range', a => a.range, v => `${num(v)} km`],
];
const ROW = Object.fromEntries(ROWS.map(r => [r[0], r]));

let list = DATA, group = 'all', cur = 'c172', pack = [], view3 = null;
const people = a => a.seats === 1 ? '1 person' : `${num(a.seats)} people`;

function filter() {
  const q = $('flFind').value.trim().toLowerCase(), k = $('flSort').value;
  list = DATA.filter(a => (group === 'all' || a.group === group) && (!q || [a.name, a.variant, a.eng.name, a.eng.type, a.note, a.struct, a.year].join(' ').toLowerCase().includes(q)));
  const get = k === 'name' ? null : k === 'year' ? a => a.year : ROW[k][2];
  list = [...list].sort((a, b) => get ? (get(b) ?? -1) - (get(a) ?? -1) : a.name.localeCompare(b.name)); if (k === 'year') list.reverse();
  $('flCount').textContent = `${list.length} of ${DATA.length}`;
  $('flGrid').innerHTML = list.map(a => { const v = k === 'name' ? `${num(a.span, 1)} m ${a.group === 'heli' ? 'rotor' : 'span'} · ${people(a)}` : k === 'year' ? `First flew ${a.year ?? 'not given'}` : `${ROW[k][1]}: ${get(a) == null ? 'not given' : ROW[k][3](get(a))}`;
    return `<div class="fl-card${a.id === cur ? ' on' : ''}" data-id="${a.id}"><button type="button" class="fl-open" aria-label="Show the ${esc(a.name)} in 3D"><canvas width="2" height="2"></canvas><b>${esc(a.name)}</b><small>${esc(v)}</small></button><button type="button" class="fl-add" aria-pressed="${pack.includes(a.id)}" aria-label="Compare the ${esc(a.name)}" title="Compare">${pack.includes(a.id) ? '✓' : '+'}</button></div>`; }).join('') || '<p class="hint">Nothing found. Try another word.</p>';
  $('flGrid').querySelectorAll('.fl-card').forEach(c => thumbs?.observe(c));
}

// ---- small pictures: the same 3D models, drawn once when the card comes near the screen
const shots = new Map(); let thumbs = null, wait = [], busy = false;
function shoot(a) {
  const W = 320, H = 190, m = buildAircraft(a), b = new THREE.Box3().setFromObject(m.g), c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() / 2, T = shoot.T ||= (() => { const s = new THREE.Scene(); s.environment = view3.S.scene.environment; s.environmentIntensity = 0.95; s.add(new THREE.HemisphereLight(0xffffff, 0x3a352c, 0.5)); const l = new THREE.DirectionalLight(0xffffff, 2.2); l.position.set(30, 50, 40); s.add(l); return { s, cam: new THREE.PerspectiveCamera(24, W / H, 0.1, 900) }; })();
  const o = canvas(W, H), el = 0.24, az = 0.85, d = r * (a.group === 'heli' ? 2.9 : 2.75); T.cam.position.set(c.x + d * Math.sin(az) * Math.cos(el), c.y + d * Math.sin(el), c.z + d * Math.cos(az) * Math.cos(el)); T.cam.lookAt(c); T.s.add(m.g); paint(T.s, T.cam, o.getContext('2d'), W, H); T.s.remove(m.g); freeModel(m.g); return o;
}
function pump() {
  const c = wait.shift(); if (!c) { busy = false; return; } busy = true;
  if (c.isConnected) { const id = c.dataset.id; if (!shots.has(id)) shots.set(id, shoot(byId(id))); const s = shots.get(id), k = c.querySelector('canvas'); k.width = s.width; k.height = s.height; k.getContext('2d').drawImage(s, 0, 0); c.classList.add('in'); }
  setTimeout(pump, 12);
}

// ---- the figures
function facts() {
  const a = byId(cur), max = {}; for (const [k, , get] of ROWS) max[k] = Math.max(...DATA.map(x => get(x) || 0));
  const bar = (k, v) => `<i style="--w:${(Math.sqrt(v / max[k]) * 100).toFixed(1)}%"></i>`;
  $('flName').innerHTML = `<b>${esc(a.name)}</b> <span>${esc(a.variant && a.variant !== a.name ? a.variant : '')}</span>`;
  $('flFacts').innerHTML = `<p class="fl-note">${esc(a.note || '')}</p><dl>${[['First flight', a.year ?? null], ['Smallest crew', a.crew ?? null], ['Engine', power(a)], ['Engine name', a.eng.name || (a.eng.n ? null : '')], ['Made of', a.struct]].filter(x => x[1] !== '').map(([k, v]) => `<div><dt>${k}</dt><dd>${v == null ? '<em>not given</em>' : esc(v)}</dd></div>`).join('')}${ROWS.map(([k, n, get, f]) => { const v = get(a); return k === 'load' && v == null ? '' : `<div class="fl-r"><dt>${k === 'span' && a.group === 'heli' ? 'Rotor diameter' : k === 'area' && a.group === 'heli' ? 'Rotor disc area' : k === 'seats' && ['jet', 'utility'].includes(a.group) && a.seats > 18 ? 'Passengers' : n}</dt><dd>${v == null ? '<em>not given</em>' : f(v)}</dd>${v == null ? '' : bar(k, v)}</div>`; }).join('')}</dl>${a.flag ? `<p class="fl-flag"><b>About these figures:</b> ${esc(a.flag)}</p>` : ''}<p class="hint">Facts: <a href="${esc(a.src)}" target="_blank" rel="noopener">Wikipedia</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA</a>. For learning, never for flying.</p>`;
}
function table() {
  const A = pack.map(byId); $('flCmp').hidden = !A.length; $('flPack').textContent = A.length ? `Side by side (${A.length})` : 'Side by side'; $('flPack').disabled = A.length < 2;
  if (!A.length) return;
  $('flCmp').innerHTML = `<table class="proj-table"><thead><tr><th></th>${A.map(a => `<th>${esc(a.name)} <button type="button" class="fl-x" data-x="${a.id}" aria-label="Remove ${esc(a.name)}">×</button></th>`).join('')}</tr></thead><tbody><tr><th>Engine</th>${A.map(a => `<td>${esc(power(a))}</td>`).join('')}</tr>${ROWS.map(([, n, get, f]) => { const v = A.map(get), m = Math.max(...v.map(x => x ?? 0)); return `<tr><th>${n}</th>${v.map(x => `<td>${x == null ? '<em>not given</em>' : `${f(x)}<i class="fl-b" style="--w:${(x / m * 100).toFixed(0)}%"></i>`}</td>`).join('')}</tr>`; }).join('')}</tbody></table><p class="hint">Facts: Wikipedia, CC BY-SA. Open one aircraft for its page and for notes about its figures.</p>`;
}

function init(host) {
  const S = stage(host, [14, 6, 18], [0, 1.2, 0], { min: 3, max: 420 }), hall = new THREE.Group(); S.scene.add(hall); S.camera.far = 2000; let mods = [], mode = 'one', spinT = true;
  // hangar floor with 10 m lines, so the size can be read off
  const floor = canvas(1024, 1024), q = floor.getContext('2d'), gr = q.createRadialGradient(512, 512, 60, 512, 512, 512); gr.addColorStop(0, 'rgba(54,56,61,1)'); gr.addColorStop(0.6, 'rgba(30,32,35,.9)'); gr.addColorStop(1, 'rgba(20,21,23,0)'); q.fillStyle = gr; q.fillRect(0, 0, 1024, 1024);
  const fl = mesh(S.scene, new THREE.CircleGeometry(1, 72), new THREE.MeshStandardMaterial({ map: texture(floor, true), transparent: true, roughness: 0.55, metalness: 0.1 }), 0, -0.02, 0, -PI / 2);
  const lines = new THREE.GridHelper(200, 20, 0xf1ab15, 0x6b6f77); lines.material.transparent = true; lines.material.opacity = 0.28; S.scene.add(lines);
  const sh = canvas(128, 128), sq = sh.getContext('2d'), sg = sq.createRadialGradient(64, 64, 4, 64, 64, 64); sg.addColorStop(0, 'rgba(0,0,0,.62)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); sq.fillStyle = sg; sq.fillRect(0, 0, 128, 128); const shT = texture(sh, false);
  const shade = (p, x, z, w, l) => { const o = mesh(p, new THREE.PlaneGeometry(w, l), new THREE.MeshBasicMaterial({ map: shT, transparent: true, depthWrite: false }), x, 0.012, z, -PI / 2); o.renderOrder = 1; };
  const guy = person(); 
  const clear = () => { for (const m of mods) { freeModel(m.g); m.g.parent?.traverse(o => { if (o.geometry && o.material.map === shT) { o.geometry.dispose(); o.material.dispose(); } }); } hall.clear(); mods = []; };
  const add = (a, x, z) => { const m = buildAircraft(a), h = new THREE.Group(); h.position.set(x, 0, z); h.add(m.g); shade(h, 0, 0, a.group === 'heli' ? a.len * 0.35 : a.span * 0.95, a.group === 'heli' ? a.len * 0.8 : a.len * 0.4); shade(h, 0, 0, Math.max(1.6, a.len * 0.2), a.len * 1.02); hall.add(h); mods.push(m); return m; };
  const place = r => { fl.scale.setScalar(r * 2.6); lines.scale.setScalar(1); lines.visible = true; };
  // doors and the pilot's seat (small aircraft)
  let door = 0, doorTo = 0, inside = false, room = -1;
  const tools = () => { const m = mods[0], on = mode === 'one'; $('flFly').hidden = !on; $('flFly').href = `fly.html?fly=${cur}`; $('flDoor').hidden = !(on && m?.doors); $('flSeat').hidden = !(on && m?.seat); $('flDoor').textContent = doorTo ? 'Close' : 'Doors'; $('flPack').hidden = inside; $('flDoor').setAttribute('aria-pressed', String(!!doorTo)); const R = m?.rooms || [], nx = R[inside ? room + 1 : 0]; $('flRoom').hidden = !(on && (nx || (inside && room >= 0))); $('flRoom').textContent = nx ? nx[0] : 'Cockpit'; $('flSeat').textContent = inside ? 'Step out' : 'Sit in'; $('flSeat').setAttribute('aria-pressed', String(inside)); };
  function sit(k = -1) {   // -1 = the pilot's seat, else one of the rooms (cabin, cargo hold)
    const m = mods[0], P = k < 0 ? m?.seat : m?.rooms[k]?.[1]; if (!P) return; m.g.updateMatrixWorld(true); inside = true; room = k; for (const [, q] of m.rooms) q.lamp.visible = q === P; doorTo = 0; const E = P.eye.getWorldPosition(new THREE.Vector3()), T = P.to.getWorldPosition(new THREE.Vector3()), d = E.clone().sub(T).setLength(0.12);
    S.controls.autoRotate = false; S.controls.minDistance = 0.02; S.controls.maxDistance = 0.6; T.copy(E).sub(d); S.camera.near = 0.03; S.camera.fov = 72; S.camera.updateProjectionMatrix(); S.controls.target.copy(T); S.camera.position.copy(E); S.look(E.toArray(), T.toArray(), true); S.camera.position.copy(E); guy.visible = false; tools();
  }
  function out() { inside = false; room = -1; for (const m of mods) for (const [, q] of m.rooms) q.lamp.visible = false; S.controls.maxDistance = 420; S.camera.near = 0.1; S.camera.fov = 36; S.camera.updateProjectionMatrix(); guy.visible = true; }
  $('flDoor').onclick = () => { if (inside) { one(true); } doorTo = doorTo ? 0 : 1; if (doorTo) { const m = mods[0], a = byId(cur), r = Math.min(a.len, 15); S.controls.autoRotate = false; const p = m.seat.eye.getWorldPosition(new THREE.Vector3()); S.controls.minDistance = 0.8; S.look([p.x + r * 0.42, p.y + r * 0.13, p.z + r * 0.3], [0, p.y - 0.15, p.z]); } tools(); };
  $('flSeat').onclick = () => { if (inside) one(true); else sit(); };
  $('flRoom').onclick = () => { const n = mods[0]?.rooms.length || 0, k = inside ? room + 1 : 0; sit(k < n ? k : -1); };
  function one(now) {
    out(); door = doorTo = 0; mode = 'one'; clear(); const a = byId(cur), r = Math.hypot(a.len, a.span) / 2, g = a.group === 'heli'; add(a, 0, 0); guy.position.set(g ? a.len * 0.17 + 1 : Math.max(1.6, a.span * 0.2), 0, a.len * (g ? 0.3 : 0.44)); guy.rotation.y = 0.5; hall.add(guy); place(r);
    const d = r * 2.3, y = (a.height || a.len * 0.3) * 0.42; S.controls.minDistance = r * 0.5; S.look([d * 0.72, y + d * 0.24, d * 0.68], [0, y, 0], now);
    S.controls.autoRotate = spinT && !still; $('flPack').setAttribute('aria-pressed', 'false'); facts(); tools(); document.querySelectorAll('.fl-card').forEach(c => c.classList.toggle('on', c.dataset.id === cur));
  }
  function side() {
    out(); mode = 'side'; clear(); tools(); const A = pack.map(byId).sort((a, b) => a.span - b.span), gap = Math.max(1.5, A.at(-1).span * 0.06), W = A.reduce((t, a) => t + a.span + gap, gap); let x = -W / 2 + gap; const LL = Math.max(...A.map(a => a.len));
    guy.position.set(x - 0.6, 0, LL / 2); guy.rotation.y = 0; hall.add(guy); for (const a of A) { add(a, x + a.span / 2, LL / 2 - a.len / 2); x += a.span + gap; } place(W * 0.6);
    const d = Math.max(W * 0.86, LL * 1.7); S.controls.minDistance = W * 0.12; S.look([W * 0.12, d * 0.42, LL / 2 + d * 0.82], [0, LL * 0.04, 0]); S.controls.autoRotate = false; $('flPack').setAttribute('aria-pressed', 'true');
    $('flName').innerHTML = `<b>Side by side</b> <span>true size, person 1.75 m</span>`; $('flFacts').innerHTML = `<p class="fl-note">All at the same scale. The lines on the floor are 10 m apart.</p>${A.map(a => `<button type="button" class="btn sm" data-show="${a.id}">${esc(a.name)}</button>`).join(' ')}<p class="hint">Their figures are in the table below.</p>`;
  }
  S.controls.addEventListener('start', () => { S.controls.autoRotate = false; });
  S.run(dt => { if (door !== doorTo && mods[0]?.doors) { door += Math.sign(doorTo - door) * Math.min(Math.abs(doorTo - door), dt * (still ? 99 : 1.1)); mods[0].doors(door * door * (3 - 2 * door)); } for (const m of mods) for (const [o, ax, sp] of m.spin) o.rotation[ax] += dt * sp * 2 * PI * (still ? 0 : 0.55); });
  view3 = { S, one, side, get mode() { return mode; }, get mods() { return mods; }, sit };
  thumbs = new IntersectionObserver(e => { for (const x of e) if (x.isIntersecting) { thumbs.unobserve(x.target); wait.push(x.target); } if (!busy && wait.length) pump(); }, { rootMargin: '200px' });
  one(true); filter(); table();
  (window.__lab ||= {}).fleet = { show, view: view3, compare: ids => { pack = ids; filter(); table(); side(); } };
}
function show(id) { cur = id; view3?.one(); }

$('flGroups').innerHTML = Object.entries(GROUPS).map(([k, n]) => `<button type="button" class="eng-chip" data-g="${k}" aria-pressed="${k === 'all'}">${n} <small>${k === 'all' ? DATA.length : DATA.filter(a => a.group === k).length}</small></button>`).join('');
$('flSort').innerHTML = `<option value="name">Name</option><option value="year">Oldest first</option>${['mtow', 'span', 'len', 'seats', 'cruise', 'stall', 'climb', 'ceil', 'range'].map(k => `<option value="${k}">${ROW[k][1]}</option>`).join('')}`;
$('flGroups').onclick = e => { const b = e.target.closest('[data-g]'); if (!b) return; group = b.dataset.g; $('flGroups').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); filter(); };
$('flFind').oninput = filter; $('flSort').onchange = filter;
$('flGrid').onclick = e => {
  const c = e.target.closest('.fl-card'); if (!c || !view3) return; const id = c.dataset.id;
  if (e.target.closest('.fl-add')) { if (pack.includes(id)) pack = pack.filter(x => x !== id); else if (pack.length >= 5) { UI.toast('Five at a time is the most.'); return; } else pack.push(id); const b = c.querySelector('.fl-add'), on = pack.includes(id); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? '✓' : '+'; table(); if (view3.mode === 'side') { if (pack.length > 1) view3.side(); else view3.one(); } return; }
  show(id); $('fleet').scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
};
$('flPack').onclick = () => { if (view3.mode === 'side') view3.one(); else view3.side(); };
$('flFacts').onclick = e => { const b = e.target.closest('[data-show]'); if (b) show(b.dataset.show); };
$('flCmp').onclick = e => { const b = e.target.closest('[data-x]'); if (!b) return; pack = pack.filter(x => x !== b.dataset.x); filter(); table(); if (view3.mode === 'side') { if (pack.length > 1) view3.side(); else view3.one(); } };
const step = d => { const i = list.findIndex(a => a.id === cur); show((list[(i + d + list.length) % list.length] || DATA[0]).id); };
$('flPrev').onclick = () => step(-1); $('flNext').onclick = () => step(1);
document.addEventListener('click', e => { const b = e.target.closest?.('[data-fleet]'); if (!b) return; e.preventDefault(); const go = () => { if (!view3) return setTimeout(go, 120); const ids = b.dataset.fleet.split(','); if (ids.length > 1) { pack = ids; filter(); table(); view3.side(); } else show(ids[0]); }; window.labShow?.('fleet'); $('fleet').scrollIntoView(); go(); });
whenNear('flStage', init);

// fleet-3d.js — the aircraft library: every record of aircraft-library-data.js as a 3D model at its real size,
// all its figures in one place, search / filter / sort, and a side-by-side line-up with a person as the ruler.
import * as THREE from 'three';
import { buildAircraft, freeModel, person } from './fleet-models.js';
import { deepAbout, movesWhole } from './fleet-deep.js';
import { bodyAbout } from './fleet-body.js';
import { gearAbout } from './fleet-gear.js';
import { panelAbout } from './fleet-panel.js';
import { engineAbout, engineLine, cylinders } from './fleet-engine.js';
import { rotorAbout, rotorNote } from './fleet-rotor.js';
import { canvas, texture } from './plane-skin.js';
import { $, labels, mat, mesh, stage, still, whenNear } from './lab3d.js';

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
  ['cruise', 'Cruise speed', a => a.cruise, v => `${num(v)} km/h`], ['vmax', 'Top speed', a => a.vmax, v => `${num(v)} km/h`], ['stall', 'Stall speed', a => a.stall, v => `${num(v)} km/h`], ['vne', 'Never faster than', a => (a.vmax && a.vne < a.vmax ? null : a.vne),   // (jets give it as indicated speed: not comparable)
    v => `${num(v)} km/h`],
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
  $('flStrip').innerHTML = list.map(a => `<button type="button" class="fl-mini${a.id === cur ? ' on' : ''}" data-id="${a.id}" title="${esc(a.name)}"><i class="fl-pic" style="${pic(a)}"></i><span>${esc(a.name)}</span></button>`).join('') || '<p class="hint">Nothing found.</p>';
  $('flAll').textContent = `Browse all ${DATA.length}`;
  $('flGrid').innerHTML = list.map(a => { const v = k === 'name' ? `${num(a.span, 1)} m ${a.group === 'heli' ? 'rotor' : 'span'} · ${people(a)}` : k === 'year' ? `First flew ${a.year ?? 'not given'}` : `${ROW[k][1]}: ${get(a) == null ? 'not given' : ROW[k][3](get(a))}`;
    return `<div class="fl-card${a.id === cur ? ' on' : ''}" data-id="${a.id}"><button type="button" class="fl-open" aria-label="Show the ${esc(a.name)} in 3D"><i class="fl-pic" style="${pic(a)}"></i><b>${esc(a.name)}</b><small>${esc(v)}</small></button><button type="button" class="fl-add" aria-pressed="${pack.includes(a.id)}" aria-label="Compare the ${esc(a.name)}" title="Compare">${pack.includes(a.id) ? '✓' : '+'}</button></div>`; }).join('') || '<p class="hint">Nothing found. Try another word.</p>';
}

// ---- small pictures: one sheet with all of them (tools/make-fleet-pictures.mjs), in the order of the data file
const pic = a => { const i = DATA.indexOf(a), n = Math.ceil((DATA.length + 4) / 8) - 1; return `background-position:${(i % 8) / 7 * 100}% ${Math.floor(i / 8) / n * 100}%`; };

// ---- the figures
function facts() {
  const a = byId(cur), max = {}; for (const [k, , get] of ROWS) max[k] = Math.max(...DATA.map(x => get(x) || 0));
  const bar = (k, v) => `<i style="--w:${(Math.sqrt(v / max[k]) * 100).toFixed(1)}%"></i>`;
  const at = list.findIndex(x => x.id === cur), strip = $('flStrip');
  strip.querySelectorAll('.fl-mini').forEach(b => { const on = b.dataset.id === cur; b.classList.toggle('on', on); if (on) strip.scrollTo({ left: b.offsetLeft - strip.clientWidth / 2 + b.offsetWidth / 2, behavior: still ? 'auto' : 'smooth' }); });
  $('flName').innerHTML = `<small>${esc(GROUPS[a.group] || '')}${a.year ? ` · first flew ${a.year}` : ''}${at < 0 ? '' : ` · ${at + 1} / ${list.length}`}</small><b>${esc(a.name)}</b><span>${esc(a.note || '')}</span>`;
  // the figures that matter, as dials (square-root scale: a Cessna and an A380 share it)
  $('flDials').innerHTML = [['cruise', 'Cruise'], ['span', a.group === 'heli' ? 'Rotor' : 'Wingspan'], ['mtow', 'Takeoff weight'], ['seats', 'People'], ['range', 'Range'], ['climb', 'Climb'], ['vmax', 'Top speed'], ['ceil', 'Highest']].filter(([k]) => ROW[k][2](a) != null).slice(0, 5).map(([k, n]) => { const v = ROW[k][2](a), t = String(ROW[k][3](v)).split(' '); return `<div class="fl-dial"><svg viewBox="0 0 80 80" aria-hidden="true"><path class="t" d="M16.7 63.3A33 33 0 1 1 63.3 63.3"/><path class="v" pathLength="100" d="M16.7 63.3A33 33 0 1 1 63.3 63.3" style="--v:${Math.max(3, Math.sqrt(v / max[k]) * 100).toFixed(1)}"/></svg><b>${t[0]}</b><em>${t[1] || ''}</em><span>${n}</span></div>`; }).join('');
  $('flFacts').innerHTML = `<p class="fl-note"><b>${esc(a.name)}</b> ${esc(a.variant && a.variant !== a.name ? a.variant : '')}</p><dl>${[['First flight', a.year ?? null], ['Smallest crew', a.crew ?? null], ['Engine', power(a)], ['Engine name', a.eng.name || (a.eng.n ? null : '')], ['Made of', a.struct]].filter(x => x[1] !== '').map(([k, v]) => `<div><dt>${k}</dt><dd>${v == null ? '<em>not given</em>' : esc(v)}</dd></div>`).join('')}${ROWS.map(([k, n, get, f]) => { const v = get(a); return k === 'load' && v == null ? '' : `<div class="fl-r"><dt>${k === 'span' && a.group === 'heli' ? 'Rotor diameter' : k === 'area' && a.group === 'heli' ? 'Rotor disc area' : k === 'seats' && ['jet', 'utility'].includes(a.group) && a.seats > 18 ? 'Passengers' : n}</dt><dd>${v == null ? '<em>not given</em>' : f(v)}</dd>${v == null ? '' : bar(k, v)}</div>`; }).join('')}</dl>${a.flag ? `<p class="fl-flag"><b>About these figures:</b> ${esc(a.flag)}</p>` : ''}<p class="hint">Facts: <a href="${esc(a.src)}" target="_blank" rel="noopener">Wikipedia</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA</a>. For learning, never for flying.</p>`;
}
function table() {
  const A = pack.map(byId), bar = $('flCbar'); bar.hidden = !A.length;
  bar.innerHTML = `<span class="hint">Compare</span>${A.map(a => `<button type="button" class="eng-chip" data-x="${a.id}" aria-label="Remove ${esc(a.name)}">${esc(a.name)} ×</button>`).join('')}${A.length > 1 ? '<button type="button" class="btn sm primary" data-nums>All numbers</button>' : '<span class="hint">pick one more</span>'}`;
  $('flPack').textContent = A.length ? `Side by side (${A.length})` : 'Side by side'; $('flPack').disabled = A.length < 2; $('flPack').hidden = A.length < 2;
  if (!A.length) return;
  $('flCmp').innerHTML = `<table class="proj-table"><thead><tr><th></th>${A.map(a => `<th>${esc(a.name)} <button type="button" class="fl-x" data-x="${a.id}" aria-label="Remove ${esc(a.name)}">×</button></th>`).join('')}</tr></thead><tbody><tr><th>Engine</th>${A.map(a => `<td>${esc(power(a))}</td>`).join('')}</tr>${ROWS.map(([, n, get, f]) => { const v = A.map(get), m = Math.max(...v.map(x => x ?? 0)); return `<tr><th>${n}</th>${v.map(x => `<td>${x == null ? '<em>not given</em>' : `${f(x)}<i class="fl-b" style="--w:${(x / m * 100).toFixed(0)}%"></i>`}</td>`).join('')}</tr>`; }).join('')}</tbody></table><p class="hint">Facts: Wikipedia, CC BY-SA. Open one aircraft for its page and for notes about its figures.</p>`;
}

// what each piece does, in one or two sentences, and where on this page to see more: [words, link text, section]
const PART = {
  Body: ['Holds everything together: wings, tail, people and cargo. On most metal aircraft the thin skin itself carries the load.', 'How it is made', 'build3d'], wing: ['Lifts the aircraft. The aileron near the tip rolls it, the flap near the body helps it fly slowly. Fuel is often inside.', 'Look inside a wing', 'wing3d'],
  winglet: ['Air leaks around the wing tip and makes a swirl that drags. The winglet makes that swirl weaker, which saves fuel.', 'Why drag matters', 'physics'], 'Front wing': ['A small wing in front instead of a tail. It is built to stall first, so the nose drops before the main wing stops lifting.', 'Balance', 'physics'],
  Tailplane: ['Keeps the nose level. The elevator at its back edge moves the nose up and down.', 'Balance', 'physics'], 'Tail fin': ['Keeps the nose straight, like the feathers of an arrow. The rudder at its back edge turns the nose left and right.', 'Every part', 'parts3d'], Tail: ['Keeps the aircraft pointing where it goes and steers the nose.', 'Every part', 'parts3d'],
  Propeller: ['A turning wing: it pulls or pushes by throwing air backward. Many can change the angle of their blades, like gears in a car.', 'Try it', 'physics'], Canopy: ['Clear plastic over the seats: a wide view with little drag.', 'Every part', 'parts3d'], Windshield: ['Keeps the wind off the people in an open cockpit.', 'Every part', 'parts3d'],
  'Cockpit and seats': ['Seats, stick or yoke, pedals and the panel. Everything the pilot reaches for is here.', 'Sensors and screens', 'avionicsBus'], 'Cockpit and cabin': ['Pilots in front, people or cargo behind.', 'Sensors and screens', 'avionicsBus'], 'Landing gear': ['Carries the weight on the ground and takes the bump of each landing.', 'Try a big one', 'syslab'],
  'Main rotor': ['The turning wing of a helicopter: it lifts and it steers, by tilting.', 'How it works', 'heli3d'], 'Tail rotor': ['Pushes sideways so the body does not spin the other way. The pedals change how hard.', 'How it works', 'heli3d'], 'Rotor mast': ['The shaft from the gearbox up to the rotor. The whole helicopter hangs from it.', 'How it works', 'heli3d'], 'Fuel tank': ['Fuel sits in the pods along the sides, close to the middle, so the balance changes little as it burns.', 'Every part', 'parts3d'],
  'Upper wing': ['Two wings held by struts and wires make a light, stiff box.', 'Inside a wing', 'wing3d'], 'Lower wing': ['The engine and the pilot lie on this one. Twisting both wings with cables rolled the aircraft.', 'Inside a wing', 'wing3d'], 'Struts and wires': ['Wood takes the push, wire takes the pull.', 'Every part', 'parts3d'], 'Frame and skids': ['It landed on skids like a sled: there were no wheels.', 'Every part', 'parts3d'], Elevator: ['In front of the wings: it moves the nose up and down.', 'Balance', 'physics'], Rudder: ['Turns the nose left and right.', 'Every part', 'parts3d'], Pilot: ['Lay flat on the lower wing, to make less drag.', 'Library', 'fleet'],
};
function about(n, a) {
  if (n === 'Tailplane' && movesWhole(a.id)) return ['Keeps the nose level. On this one the whole tailplane turns to move the nose up and down: there is no separate elevator.', 'Balance', 'physics'];
  if (n !== 'Engine') return PART[n] || PART[n.split(' ').at(-1)] || PART.Body; const t = a.eng.type, N = cylinders(a.id), six = N && N !== 4 && /Lycoming|Continental|Rotax|Jabiru|Volkswagen/.test(a.eng.name || '') && !/^r44$/.test(a.id);
  const w = { piston: `Burns fuel in cylinders and turns the ${a.shape?.rotors || /^r(22|44)$/.test(a.id) ? 'rotor' : 'propeller'}${a.id === 'flyer' ? 's' : ''}.`, turboprop: 'A small jet engine whose power goes into a gearbox and the propeller.', turbofan: 'The big fan in front makes most of the push. A small hot core turns it.', turbojet: 'All the air goes through the fire. Loud and thirsty, but good at high speed.', turboshaft: 'A jet engine that gives its power to a shaft, which turns the rotor.', electric: 'Electric motors: few moving parts, but heavy batteries.' }[t] || '';
  return [`${a.eng.name && t !== 'electric' ? `${a.eng.name}. ` : ''}${w}${engineLine(a.id) ? ' ' + engineLine(a.id) : ''}${six ? ' Drawn here with four cylinders; take it apart to see all of them.' : ''}`, 'See it running', t === 'piston' ? 'engine3d' : 'jet3d'];
}

function init(host) {
  const S = stage(host, [14, 6, 18], [0, 1.2, 0], { min: 3, max: 420 }), hall = new THREE.Group(); S.scene.add(hall); S.camera.far = 2000; S.scene.environmentIntensity = 0.5; S.scene.traverse(o => { if (o.isHemisphereLight) o.intensity = 0.2; else if (o.isDirectionalLight) o.intensity *= 0.72; });   // mostly white aircraft: less light, so panel lines and roundness show
  let mods = [], mode = 'one', spinT = true;
  // hangar floor with 10 m lines, so the size can be read off
  const floor = canvas(1024, 1024), q = floor.getContext('2d'), gr = q.createRadialGradient(512, 512, 60, 512, 512, 512); gr.addColorStop(0, 'rgba(30,31,35,1)'); gr.addColorStop(0.6, 'rgba(17,18,21,.92)'); gr.addColorStop(1, 'rgba(10,11,13,0)'); q.fillStyle = gr; q.fillRect(0, 0, 1024, 1024);
  const fl = mesh(S.scene, new THREE.CircleGeometry(1, 72), new THREE.MeshStandardMaterial({ map: texture(floor, true), transparent: true, roughness: 0.8, metalness: 0, envMapIntensity: 0.35 }), 0, -0.02, 0, -PI / 2);
  const lines = new THREE.GridHelper(200, 20, 0xf1ab15, 0x6b6f77); lines.material.transparent = true; lines.material.opacity = 0.2; S.scene.add(lines);
  const sh = canvas(128, 128), sq = sh.getContext('2d'), sg = sq.createRadialGradient(64, 64, 4, 64, 64, 64); sg.addColorStop(0, 'rgba(0,0,0,.62)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); sq.fillStyle = sg; sq.fillRect(0, 0, 128, 128); const shT = texture(sh, false);
  const shade = (p, x, z, w, l) => { const o = mesh(p, new THREE.PlaneGeometry(w, l), new THREE.MeshBasicMaterial({ map: shT, transparent: true, depthWrite: false }), x, 0.012, z, -PI / 2); o.renderOrder = 1; };
  // the turntable: a lit ring with marks, the size lines, and a sheet of light that "builds" each new aircraft
  const glow = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  const ring = new THREE.Group(), marks = new THREE.Group(); S.scene.add(ring); mesh(ring, new THREE.RingGeometry(0.995, 1.003, 160), glow(0xf1ab15, 0.9), 0, 0.006, 0, -PI / 2); mesh(ring, new THREE.RingGeometry(0.93, 0.995, 160), glow(0xf1ab15, 0.07), 0, 0.005, 0, -PI / 2); ring.add(marks);
  { const n = 72, g = new THREE.PlaneGeometry(0.004, 0.03), im = new THREE.InstancedMesh(g, glow(0xf1ab15, 0.55), n), o = new THREE.Object3D(); for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, k = i % 6 ? 1 : 2; o.position.set(Math.sin(a) * (1.03 + k * 0.012), 0.006, Math.cos(a) * (1.03 + k * 0.012)); o.rotation.set(-PI / 2, 0, a); o.scale.set(k, k, 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } marks.add(im); for (const a of [0, 2.1, 4.2]) mesh(marks, new THREE.RingGeometry(1.085, 1.092, 40, 1, a, 0.9), glow(0xffffff, 0.35), 0, 0.006, 0, -PI / 2); }
  const cut = new THREE.Plane(new THREE.Vector3(0, 0, 1), 1e5), sheetT = (() => { const c = canvas(64, 128), k = c.getContext('2d'), l = k.createLinearGradient(0, 128, 0, 0); l.addColorStop(0, 'rgba(255,214,120,.95)'); l.addColorStop(0.25, 'rgba(241,171,21,.35)'); l.addColorStop(1, 'rgba(241,171,21,0)'); k.fillStyle = l; k.fillRect(0, 0, 64, 128); return texture(c, true); })();
  const sheet = mesh(S.scene, new THREE.PlaneGeometry(1, 1), Object.assign(glow(0xffffff, 0.55), { map: sheetT }), 0, 0, 0); sheet.visible = false; let grow = null;
  const dims = new THREE.Group(); S.scene.add(dims);
  const tag = (txt, h) => { const c = canvas(256, 64), k = c.getContext('2d'); k.font = '700 40px Rajdhani, sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillStyle = '#f1ab15'; k.fillText(txt, 128, 34); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture(c, true), transparent: true, depthWrite: false, toneMapped: false })); s.scale.set(h * 4, h, 1); return s; };
  function measure(a) {
    for (const o of [...dims.children]) { o.material.map?.dispose(); o.material.dispose(); o.geometry?.dispose?.(); dims.remove(o); } if (!a) return;
    const L = a.len / 2, B = a.span / 2, e = Math.max(a.len, a.span) * 0.02, r = Math.max(L, B) * 1.0, h = Math.max(0.28, Math.hypot(a.len, a.span) * 0.04), y = 0.012, X = -B - e * 2.5, Z = L + e * 2.5, P = [];
    const seg = (x1, z1, x2, z2) => P.push(x1, y, z1, x2, y, z2); seg(X, -L, X, L); seg(X - e, -L, X + e, -L); seg(X - e, L, X + e, L); if (a.group !== 'heli') { seg(-B, Z, B, Z); seg(-B, Z - e, -B, Z + e); seg(B, Z - e, B, Z + e); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); dims.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xf1ab15, transparent: true, opacity: 0.75, toneMapped: false }))); void r;
    const t1 = tag(`${num(a.len, 1)} m`, h); t1.position.set(X - h * 1.4, h * 0.6, 0); dims.add(t1); if (a.group !== 'heli') { const t2 = tag(`${num(a.span, 1)} m`, h); t2.position.set(B * 0.82, h * 0.6, Z + h * 0.5); dims.add(t2); }
  }
  const guy = person(); 
  const clear = () => { for (const m of mods) { freeModel(m.g); m.g.parent?.traverse(o => { if (o.geometry && o.material.map === shT) { o.geometry.dispose(); o.material.dispose(); } }); } hall.clear(); mods = []; };
  const add = (a, x, z) => { const m = buildAircraft(a), h = new THREE.Group(); h.position.set(x, 0, z); h.add(m.g); m.g.traverse(o => { for (const q of [].concat(o.material || [])) q.clippingPlanes = [cut]; }); shade(h, 0, 0, a.group === 'heli' ? a.len * 0.35 : a.span * 0.95, a.group === 'heli' ? a.len * 0.8 : a.len * 0.4); shade(h, 0, 0, Math.max(1.6, a.len * 0.2), a.len * 1.02); hall.add(h); mods.push(m); return m; };
  const place = r => { fl.scale.setScalar(r * 2.6); lines.scale.setScalar(1); lines.visible = true; };
  // taken apart: the pieces fly out, names with lines, tap one to read what it does
  const room0 = [146, 84], Lb = labels(host, S, $('flLegend'), 104, room0); Lb.show(false); let ap = null, apK = 0, apTo = 0, hot = '', bump = 0; const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  let dp = null, dK = 0, dTo = 1, demo = true, dT = 0; const KN = document.createElement('div'); KN.className = 'fl-knobs'; const ease = k => k * k * (3 - 2 * k);   // dp = the wing, tail part or body that is open right now
  function tell(n) {
    hot = n; bump = 1; const el = $('flPart'); el.hidden = false; if (dp) { el.innerHTML = `<b>${esc(n)}</b><p>${esc(dp.kind === 'rotor' ? rotorAbout(n, cur, dp.name) : dp.kind === 'body' ? bodyAbout(n, cur) : dp.kind === 'engine' ? engineAbout(n, cur) : dp.kind === 'gear' ? gearAbout(n, ap.gear) : dp.kind === 'panel' ? panelAbout(n, ap.who) : deepAbout(n, cur))}</p>`; if (dp.knobs) el.append(KN); return; }
    const [w, l, id] = about(n, byId(cur)); el.innerHTML = `<b>${esc(n)}</b><p>${esc(w)} <a href="#${id}">${esc(l)} ›</a></p>${ap?.opens(n) ? `<button type="button" class="btn sm primary" data-open="${esc(n)}">Take this apart</button>` : ''}`;
  }
  function openUp(n) {
    const d = ap?.deep(n); if (!d) return; dp = d; dK = 0; dTo = 1; demo = !still; dT = 0; hot = ''; bump = 0; d.name = n; Lb.set(d.tags); $('flPart').innerHTML = `<b>Inside: ${esc(n.toLowerCase())}</b><p>${d.kind === 'rotor' ? esc(rotorNote(cur, n)) + ' ' : ''}${d.names.length} parts. Tap one to see what it does. ${d.kind === 'rotor' ? 'Typical layout, not a factory drawing.' : 'Typical layout for this kind of aircraft; the real one can differ.'}</p>`; $('flPart').classList.toggle('knobbed', !!d.knobs); knobs(d);
    const solo = d.kind === 'gear' || d.kind === 'panel' || d.kind === 'engine' || d.kind === 'rotor'; d.set(1); mods[0].g.updateMatrixWorld(true); const b = d.kind === 'panel' ? d.frame(new THREE.Box3(), /Seats/) : new THREE.Box3().setFromObject(d.g), c = b.getCenter(new THREE.Vector3()), q = b.getSize(new THREE.Vector3()), v = (d.dir ? new THREE.Vector3(...d.dir) : d.kind === 'gear' ? new THREE.Vector3(0.42, 0.3, 0.86) : d.kind === 'panel' ? new THREE.Vector3(0.26, 0.3, -0.92) : d.kind === 'body' ? new THREE.Vector3(0.84, 0.3, 0.5) : d.kind === 'fin' ? new THREE.Vector3(0.86, 0.22, 0.46) : d.kind === 'tailplane' ? new THREE.Vector3(0.42, 0.6, 0.68) : new THREE.Vector3(n[0] === 'L' ? 0.3 : -0.3, 0.62, 0.72)).normalize(), far = Math.max(q.length() * (d.kind === 'fin' ? 1.5 : d.kind === 'panel' ? 1.3 : d.kind === 'body' ? 1.2 : d.pad || 1.28), d.kind === 'body' ? q.y * 1.9 : d.kind === 'engine' ? q.y * 2.15 : d.kind === 'rotor' ? q.y * (d.knobs ? 1.9 : 2.1) : 0, solo ? 0.6 : 1.5) * (host.clientWidth < 640 ? 0.74 : 1); d.set(still ? 1 : 0);
    S.controls.autoRotate = false; S.controls.minDistance = far * 0.18; v.multiplyScalar(far); const dn = d.knobs && host.clientWidth < 640 ? far * 0.17 : q.y * 0.06; S.look([c.x + v.x, c.y + v.y - (dn > q.y * 0.07 ? dn : 0), c.z + v.z], [c.x, c.y - dn, c.z]); d.look = [v.clone().normalize(), far]; tools();
  }
  // sliders that move the real thing: it shows the movement by itself until you take over
  function knobs(d) {
    if (!d.knobs) return; KN.innerHTML = d.knobs.map((k, i) => `<label><span>${esc(k.label)}</span><small>${esc(k.lo)}</small><input type="range" min="0" max="1" step="0.01" value="${k.v}" data-k="${i}" aria-label="${esc(k.label)}"><small>${esc(k.hi)}</small></label>`).join('') + '<button type="button" class="btn sm" data-shut>Put it together</button>'; $('flPart').append(KN);
  }
  KN.addEventListener('input', () => { demo = false; dp?.move?.([...KN.querySelectorAll('input')].map(o => +o.value)); });
  KN.addEventListener('click', e => { const b = e.target.closest('[data-shut]'); if (!b || !dp) return; dTo = dTo ? 0 : 1; b.textContent = dTo ? 'Put it together' : 'Pull it apart'; Lb.show(!!dTo); $('flLegend').hidden = !dTo;
    dp.set(dTo, '', 0); mods[0].g.updateMatrixWorld(true); const q = new THREE.Box3().setFromObject(dp.g), c = q.getCenter(new THREE.Vector3()), z = q.getSize(new THREE.Vector3()), ph = host.clientWidth < 640, far = dTo ? dp.look[1] : Math.max(z.length() * (ph ? 0.95 : 1.25), z.y * 1.75), v = dp.look[0].clone().multiplyScalar(far), dn = far * (ph ? 0.17 : 0.03); dp.set(ease(dK), '', 0); S.controls.minDistance = far * 0.18; S.look([c.x + v.x, c.y + v.y - dn, c.z + v.z], [c.x, c.y - dn, c.z]); });
  function closeUp(back = true) { if (!dp) return; const n = dp.name, a = byId(cur); ap.shut(); dp = null; $('flPart').classList.remove('knobbed'); Lb.show(true); $('flLegend').hidden = false; S.controls.minDistance = Math.hypot(a.len, a.span) / 4; if (back) { Lb.set(ap.tags); view(true); tell(n); bump = 0; tools(); } }
  $('flPart').addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b) openUp(b.dataset.open); });
  $('flLegend').addEventListener('click', e => { const s = e.target.closest('#flLegend > span'); if (s && apTo) tell(s.lastChild.textContent); });
  function whole() { closeUp(false); apTo = apK = 0; ap = null; hot = ''; Lb.show(false); Lb.set([]); $('flLegend').hidden = $('flPart').hidden = true; host.closest('.fl-hero').classList.remove('apart'); }
  function takeApart() {
    const m = mods[0]; if (!m) return; if (dp) return closeUp(); if (inside) one(true);
    if (apTo) { apTo = 0; Lb.show(false); $('flLegend').hidden = $('flPart').hidden = true; host.closest('.fl-hero').classList.remove('apart'); view(false); return tools(); }
    if (!ap || ap.of !== mods[0]) { ap = mods[0].takeApart(); ap.of = mods[0]; mods[0].g.traverse(o => { for (const q of [].concat(o.material || [])) q.clippingPlanes = [cut]; }); }
    apTo = 1; dims.visible = guy.visible = false; host.closest('.fl-hero').classList.add('apart'); Lb.set(ap.tags); Lb.show(true); $('flLegend').hidden = false; $('flFacts').hidden = true; $('flMore').setAttribute('aria-pressed', 'false');
    $('flPart').classList.remove('knobbed'); $('flPart').innerHTML = `<b>${ap.names.length} main parts</b><p>Tap one to see what it does.</p>`; $('flPart').hidden = false; view(true); tools();
  }
  function view(on) {   // taken apart: far enough back for all the pieces, a little lower so the tall ones stay under the name
    const a = byId(cur); if (!on) { const r = Math.hypot(a.len, a.span) / 2, y = (a.height || a.len * 0.3) * 0.42, d = r * 1.95; return S.look([d * 0.72, y + d * 0.24, d * 0.68], [0, y, 0]); }
    ap.set(1); mods[0].g.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(mods[0].g), c = b.getCenter(new THREE.Vector3()), q = b.getSize(new THREE.Vector3()), d = Math.max(Math.hypot(q.x, q.z) * 1.08, q.y * 2.6) * (host.clientWidth < 640 ? 0.6 : 1); ap.set(apK * apK * (3 - 2 * apK));
    S.look([c.x + d * 0.7, c.y + d * 0.36, c.z + d * 0.66], [c.x, c.y - q.y * 0.02, c.z]);
  }
  let down = null; host.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  host.addEventListener('pointerup', e => { if (!down || !apTo || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || !mods[0]) return; const b = host.getBoundingClientRect(); ptr.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(ptr, S.camera);
    const hit = ray.intersectObject(dp ? dp.g : mods[0].g, true).find(h => { let v = true; for (let o = h.object; o; o = o.parent) if (!o.visible) v = false; return v; }); let o = hit?.object; while (o && !o.userData.part) o = o.parent; if (o) tell(o.userData.part); });
  $('flApart').onclick = takeApart;

  // doors and the pilot's seat (small aircraft)
  let door = 0, doorTo = 0, inside = false, room = -1;
  const tools = () => { const m = mods[0], on = mode === 'one'; $('flApart').hidden = !on || inside; $('flApart').textContent = dp ? '‹ All parts' : apTo ? 'Put together' : 'Take apart'; $('flApart').setAttribute('aria-pressed', String(!!apTo)); $('flFly').hidden = !on; $('flFly').href = `fly.html?fly=${cur}`; $('flDoor').hidden = !(on && m?.doors) || !!apTo; $('flSeat').hidden = !(on && m?.seat) || !!dp; $('flDoor').textContent = doorTo ? 'Close' : 'Doors'; $('flPack').hidden = inside || pack.length < 2; $('flDoor').setAttribute('aria-pressed', String(!!doorTo)); const R = m?.rooms || [], nx = R[inside ? room + 1 : 0]; $('flRoom').hidden = !!dp || !(on && (nx || (inside && room >= 0))); $('flRoom').textContent = nx ? nx[0] : 'Cockpit'; $('flSeat').textContent = inside ? 'Step out' : 'Sit in'; $('flSeat').setAttribute('aria-pressed', String(inside)); };
  function sit(k = -1) {   // -1 = the pilot's seat, else one of the rooms (cabin, cargo hold)
    const m = mods[0], P = k < 0 ? m?.seat : m?.rooms[k]?.[1]; if (!P) return; if (apTo) { ap.set(0); whole(); guy.visible = true; } m.g.updateMatrixWorld(true); inside = true; room = k; dims.visible = ring.visible = false; grow = null; cut.constant = 1e5; sheet.visible = false; host.closest('.fl-hero').classList.add('in'); for (const [, q] of m.rooms) q.lamp.visible = q === P; doorTo = 0; const E = P.eye.getWorldPosition(new THREE.Vector3()), T = P.to.getWorldPosition(new THREE.Vector3()), d = E.clone().sub(T).setLength(0.12);
    S.controls.autoRotate = false; S.controls.minDistance = 0.02; S.controls.maxDistance = 0.6; T.copy(E).sub(d); S.camera.near = 0.03; S.camera.fov = 72; S.camera.updateProjectionMatrix(); S.controls.target.copy(T); S.camera.position.copy(E); S.look(E.toArray(), T.toArray(), true); S.camera.position.copy(E); guy.visible = false; tools();
  }
  function out() { inside = false; dims.visible = ring.visible = true; host.closest('.fl-hero').classList.remove('in'); room = -1; for (const m of mods) for (const [, q] of m.rooms) q.lamp.visible = false; S.controls.maxDistance = 420; S.camera.near = 0.1; S.camera.fov = 36; S.camera.updateProjectionMatrix(); guy.visible = true; }
  $('flDoor').onclick = () => { if (inside) { one(true); } doorTo = doorTo ? 0 : 1; if (doorTo) { const m = mods[0], a = byId(cur), r = Math.min(a.len, 15); S.controls.autoRotate = false; const p = m.seat.eye.getWorldPosition(new THREE.Vector3()); S.controls.minDistance = 0.8; S.look([p.x + r * 0.42, p.y + r * 0.13, p.z + r * 0.3], [0, p.y - 0.15, p.z]); } tools(); };
  $('flSeat').onclick = () => { if (inside) one(true); else sit(); };
  $('flRoom').onclick = () => { const n = mods[0]?.rooms.length || 0, k = inside ? room + 1 : 0; sit(k < n ? k : -1); };
  function one(now) {
    out(); whole(); guy.visible = true; door = doorTo = 0; mode = 'one'; clear(); const a = byId(cur), r = Math.hypot(a.len, a.span) / 2, g = a.group === 'heli'; add(a, 0, 0); guy.position.set(g ? a.len * 0.17 + 1 : Math.max(1.6, a.span * 0.2), 0, a.len * (g ? 0.3 : 0.44)); guy.rotation.y = 0.5; hall.add(guy); place(r); ring.scale.setScalar(Math.max(a.len, a.span) * 0.5 * 1.16 + 0.3); measure(a); $('flDials').hidden = false; $('flFly').hidden = false; if (!still) { grow = { z: a.len / 2 + 0.6, end: -a.len / 2 - a.len * 0.25, v: a.len * 1.3 / 1.15 }; cut.constant = -grow.z; sheet.scale.set((g ? a.len * 0.5 : a.span) * 1.12, (a.height || a.len * 0.35) * 1.5, 1); sheet.position.set(0, sheet.scale.y / 2, grow.z); sheet.visible = true; }
    const d = r * 1.95, y = (a.height || a.len * 0.3) * 0.42; S.controls.minDistance = r * 0.5; S.look([d * 0.72, y + d * 0.24, d * 0.68], [0, y, 0], now);
    S.controls.autoRotate = spinT && !still; $('flPack').setAttribute('aria-pressed', 'false'); facts(); tools(); document.querySelectorAll('.fl-card').forEach(c => c.classList.toggle('on', c.dataset.id === cur));
  }
  function side() {
    out(); whole(); guy.visible = true; mode = 'side'; clear(); tools(); measure(null); ring.visible = false; grow = null; cut.constant = 1e5; sheet.visible = false; $('flDials').hidden = true; $('flFacts').hidden = true; $('flMore').setAttribute('aria-pressed', 'false'); const A = pack.map(byId).sort((a, b) => a.span - b.span), gap = Math.max(1.5, A.at(-1).span * 0.06), W = A.reduce((t, a) => t + a.span + gap, gap); let x = -W / 2 + gap; const LL = Math.max(...A.map(a => a.len));
    guy.position.set(x - 0.6, 0, LL / 2); guy.rotation.y = 0; hall.add(guy); for (const a of A) { add(a, x + a.span / 2, LL / 2 - a.len / 2); x += a.span + gap; } place(W * 0.6);
    const d = Math.max(W * 0.86, LL * 1.7); S.controls.minDistance = W * 0.12; S.look([W * 0.12, d * 0.42, LL / 2 + d * 0.82], [0, LL * 0.04, 0]); S.controls.autoRotate = false; $('flPack').setAttribute('aria-pressed', 'true');
    $('flName').innerHTML = `<small>True size · lines 10 m apart · person 1.75 m</small><b>Side by side</b>`; $('flFacts').innerHTML = `<p class="fl-note">All at the same scale. The lines on the floor are 10 m apart.</p>${A.map(a => `<button type="button" class="btn sm" data-show="${a.id}">${esc(a.name)}</button>`).join(' ')}<p class="hint">Their figures are in the table below.</p>`;
  }
  S.controls.addEventListener('start', () => { S.controls.autoRotate = false; });
  S.run(dt => { marks.rotation.y += dt * (still ? 0 : 0.06); if (grow) { grow.z -= grow.v * Math.min(dt, 0.05); cut.constant = -grow.z; sheet.position.z = grow.z; sheet.material.opacity = 0.55 * Math.min(1, (grow.z - grow.end) / (grow.v * 0.25)); if (grow.z <= grow.end) { grow = null; cut.constant = 1e5; sheet.visible = false; } } if (door !== doorTo && mods[0]?.doors) { door += Math.sign(doorTo - door) * Math.min(Math.abs(doorTo - door), dt * (still ? 99 : 1.1)); mods[0].doors(door * door * (3 - 2 * door)); } if (dp) { dp.tick?.(still ? 0 : dt); if (dp.move && demo) { dT += dt; const v = dp.knobs.map(k => k.demo(dT)); dp.move(v); KN.querySelectorAll('input').forEach((o, i) => { o.value = v[i]; }); } if (dK !== dTo || bump > 0) { dK += Math.sign(dTo - dK) * Math.min(Math.abs(dTo - dK), dt * (still ? 99 : 0.8)); bump = Math.max(0, bump - dt * 1.6); dp.set(ease(dK), hot, Math.sin(bump * PI)); } } else if (ap && (apK !== apTo || bump > 0)) { apK += Math.sign(apTo - apK) * Math.min(Math.abs(apTo - apK), dt * (still ? 99 : 0.95)); bump = Math.max(0, bump - dt * 1.6); ap.set(apK * apK * (3 - 2 * apK), hot, Math.sin(bump * PI)); if (!apK && !apTo) { ap.set(0); dims.visible = guy.visible = !inside; } } if (apTo && (!dp || dTo)) { room0[0] = Math.max(146, $('flPart').offsetHeight + 34); Lb.tick(); } for (const m of mods) for (const [o, ax, sp] of m.spin) o.rotation[ax] += dt * sp * 2 * PI * (still ? 0 : 0.55); });
  view3 = { S, one, side, takeApart, tell, openUp, get deep() { return dp; }, get apart() { return ap; }, get mode() { return mode; }, get mods() { return mods; }, sit };
  filter(); one(true); table();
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
  show(id); browse?.close(); $('fleet').scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
};
$('flStrip').onclick = e => { const b = e.target.closest('[data-id]'); if (b) show(b.dataset.id); };
// all of them, in their own window
let browse = null;
$('flAll').onclick = e => {
  labPop($('flBrowse'), { title: 'Aircraft library', origin: e.currentTarget, buttons: [{ label: 'Show side by side', primary: true, onClick: m => { if (pack.length < 2) return UI.toast('Pick two or more with +'); m.close(); if (view3?.mode !== 'side') view3?.side(); } }, { label: 'Close' }] });
  const box = $('flBrowse').closest('.modal'); browse = { close: () => [...box.querySelectorAll('.modal-foot button')].pop().click() };
  requestAnimationFrame(() => $('flGrid').querySelector('.on')?.scrollIntoView({ block: 'center' }));
};
$('flMore').onclick = () => { const f = $('flFacts'); f.hidden = !f.hidden; $('flMore').setAttribute('aria-pressed', String(!f.hidden)); };
$('flHero').addEventListener('keydown', e => { if (e.target.closest('input,select')) return; if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1); else return; e.preventDefault(); });
$('flPack').onclick = () => { if (view3.mode === 'side') view3.one(); else view3.side(); };
$('flFacts').onclick = e => { const b = e.target.closest('[data-show]'); if (b) show(b.dataset.show); };
$('flCbar').onclick = $('flCmp').onclick = e => { if (e.target.closest('[data-nums]')) return labPop($('flCmpBox'), { title: 'Side by side', origin: e.target }); const b = e.target.closest('[data-x]'); if (!b) return; pack = pack.filter(x => x !== b.dataset.x); filter(); table(); if (view3.mode === 'side') { if (pack.length > 1) view3.side(); else view3.one(); } };
const step = d => { const i = list.findIndex(a => a.id === cur); show((list[(i + d + list.length) % list.length] || DATA[0]).id); };
$('flPrev').onclick = () => step(-1); $('flNext').onclick = () => step(1);
document.addEventListener('click', e => { const b = e.target.closest?.('[data-fleet]'); if (!b) return; e.preventDefault(); const go = () => { if (!view3) return setTimeout(go, 120); const ids = b.dataset.fleet.split(','); if (ids.length > 1) { pack = ids; filter(); table(); view3.side(); } else show(ids[0]); }; window.labShow?.('fleet'); $('fleet').scrollIntoView(); go(); });
whenNear('flStage', init);

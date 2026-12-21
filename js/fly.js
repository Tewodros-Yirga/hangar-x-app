// fly.js — the Sim page: fly the real Hangar-X flight-controller code (FcSim,
// WebAssembly) in a simulated world. The page is the transmitter (sticks,
// switches), the eyes (3D view, instruments, map) and the trouble-maker
// (failures, wind). Everything the quad does is decided by the flight code.
import * as THREE from 'three';
import { buildQuad } from './quad-model.js';

const $ = id => document.getElementById(id);
const S = FcSim.S;
const SET = Settings.get();
const STEP_MS = 4;                                   // one flight-controller loop (250 Hz) at a time: smooth motion on screen

// ------------------------------------------------------------ transmitter ---
const tx = { roll: 1500, pitch: 1500, thr: 1000, yaw: 1500, arm: 1000, mode: 1000, aux: 1000 };
const pads = { thrY: -1, yawX: 0, pitchY: 0, rollX: 0 };      // -1..1 (thrY: -1 = bottom)
const keys = new Set();
let gamepadActive = false;

// A gamepad takes over only when one of its sticks is clearly moved (a resting
// stick that is slightly off-centre, common on cheap pads, must not fly the quad).
// Touching the on-screen sticks or a key hands control back until it is moved again.
let gpRest = null;
function readGamepad() {
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(g => g && g.axes.length >= 4) : null;
  if (!gp) { gamepadActive = false; return null; }
  const a = gp.axes.slice(0, 4);
  if (!gamepadActive) {
    if (!gpRest) gpRest = a.slice();
    if (a.some((v, i) => Math.abs(v - gpRest[i]) > 0.35)) { gamepadActive = true; $('inputHint').textContent = `gamepad: ${gp.id.slice(0, 22)}`; }
    else return null;
  }
  const dz = v => (Math.abs(v) < 0.1 ? 0 : (v - Math.sign(v) * 0.1) / 0.9);
  return { thrY: -a[1], yawX: dz(a[0]), rollX: dz(a[2]), pitchY: -dz(a[3]) };
}
function handBack() { if (gamepadActive) { gamepadActive = false; gpRest = null; $('inputHint').textContent = 'touch · keys · gamepad'; } }

function updateSticks(dtS) {
  // Keyboard: throttle moves while W/S are held; the others spring back.
  // W/S move the throttle stick gently (bottom to hover ~2.5 s); Shift = fast
  const thrRate = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 0.9 : 0.3;
  if (keys.has('KeyW')) pads.thrY = Math.min(1, pads.thrY + dtS * thrRate);
  if (keys.has('KeyS')) pads.thrY = Math.max(-1, pads.thrY - dtS * thrRate);
  const k = (a, b) => (keys.has(a) ? -1 : 0) + (keys.has(b) ? 1 : 0);
  let yaw = pads.yawX, roll = pads.rollX, pitch = pads.pitchY, thrY = pads.thrY;
  if (keys.size) {
    yaw = k('KeyA', 'KeyD') * 0.6 || yaw;
    roll = k('ArrowLeft', 'ArrowRight') * 0.5 || roll;
    pitch = k('ArrowDown', 'ArrowUp') * 0.5 || pitch;
  }
  const g = readGamepad();
  if (g) ({ thrY, yawX: yaw, rollX: roll, pitchY: pitch } = g);
  const us = v => Math.round(1500 + 500 * Math.max(-1, Math.min(1, v)));
  tx.thr = us(thrY); tx.yaw = us(yaw); tx.roll = us(roll);
  tx.pitch = us(-pitch);                             // stick forward = nose down (as the Hangar-X transmitter sends it)
  drawPad($('padL'), yaw, thrY); drawPad($('padR'), roll, pitch);
}

function drawPad(el, x, y) {
  const dot = el.firstElementChild, r = el.clientWidth / 2 - 14;
  dot.style.transform = `translate(${x * r}px, ${-y * r}px)`;
}

function bindPad(el, onMove, onUp) {
  let id = null;
  const at = e => {
    const b = el.getBoundingClientRect(), r = b.width / 2 - 14;
    onMove(Math.max(-1, Math.min(1, (e.clientX - b.left - b.width / 2) / r)), Math.max(-1, Math.min(1, -(e.clientY - b.top - b.height / 2) / r)));
  };
  el.addEventListener('pointerdown', e => { id = e.pointerId; el.setPointerCapture(id); handBack(); at(e); e.preventDefault(); });
  el.addEventListener('pointermove', e => { if (e.pointerId === id) at(e); });
  const up = e => { if (e.pointerId !== id) return; id = null; onUp(); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}
bindPad($('padL'), (x, y) => { pads.yawX = x; pads.thrY = y; }, () => { pads.yawX = 0; });   // throttle stays
bindPad($('padR'), (x, y) => { pads.rollX = x; pads.pitchY = y; }, () => { pads.rollX = pads.pitchY = 0; });

// Keys fly the quad wherever the focus is (a slider or button you just used kept
// them before), except while typing in the console box.
const typing = t => t.matches && t.matches('input[type=text], input:not([type]), textarea');
addEventListener('keydown', e => {
  if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
  const click = sel => { document.querySelector(sel)?.click(); e.preventDefault(); };
  if (e.code === 'Space') { if (!e.repeat) setArm(tx.arm < 1500); e.preventDefault(); return; }
  if (/^Shift/.test(e.code)) { keys.add(e.code); return; }
  if (/^(Key[WASD]|Arrow)/.test(e.code)) { keys.add(e.code); handBack(); e.preventDefault(); if (e.target.blur && e.target !== document.body) e.target.blur(); return; }
  if (e.repeat) return;
  if (e.code === 'Digit1') click('[data-mode="1000"]');
  else if (e.code === 'Digit2') click('[data-mode="1500"]');
  else if (e.code === 'Digit3') click('[data-mode="2000"]');
  else if (e.code === 'KeyH') click(tx.aux === 1500 ? '[data-aux="1000"]' : '[data-aux="1500"]');
  else if (e.code === 'KeyL') click(tx.aux === 2000 ? '[data-aux="1000"]' : '[data-aux="2000"]');
  else if (e.code === 'KeyO') click('[data-aux="1000"]');
  else if (e.code === 'KeyC') click(`[data-cam="${cam === 'pilot' ? 'chase' : cam === 'chase' ? 'top' : 'pilot'}"]`);
  else if (e.code === 'KeyV') resetCamView();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

function setArm(on) {
  tx.arm = on ? 2000 : 1000;
  $('arm').textContent = `ARM switch: ${on ? 'ON' : 'OFF'}`;
  $('arm').classList.toggle('on', on);
}
$('arm').onclick = () => setArm(tx.arm < 1500);
for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => seg('mode', b);
for (const b of document.querySelectorAll('[data-aux]')) b.onclick = () => seg('aux', b);
function seg(what, b) {
  tx[what] = +b.dataset[what];
  for (const o of b.parentElement.querySelectorAll('button')) o.classList.toggle('on', o === b);
}

// ---------------------------------------------------------- the simulator ---
let satFor = '';
let prevSt = null;
let sim = null, st = null, paused = false, speed = 1, acc = 0, booting = false;
const fault = { link: 0, gps: false, baro: false, compass: false, imu: false, weak: false, dead: false };
const track = [];

async function powerUp() {
  booting = true;
  $('phase').textContent = 'Powering up…';
  const f = SET.field || { lat: 9, lon: 38.75 };
  try {
    sim = await FcSim.create({ baro: $('hwBaro').checked, gps: $('hwGps').checked, compass: $('hwMag').checked,
                               battery: $('hwBatt').checked, mpu6050: $('hw6050').checked, lat: f.lat, lon: f.lon, heading: 0, soc: 1 });
  } catch (e) {
    $('phase').textContent = 'Simulator failed';
    UI.toast(`The simulator could not start: ${e.message}`, 6000);
    booting = false; return;
  }
  Object.assign(fault, { link: 0, gps: false, baro: false, compass: false, imu: false, weak: false, dead: false });
  for (const b of document.querySelectorAll('.fly-faults button')) b.classList.remove('on');
  applyWind();
  sim.fault(FcSim.FAULT.RADIO_LOSS, +$('loss').value / 100);
  setArm(false); pads.thrY = -1;
  track.length = 0; lastConsole = ''; clearTrail(); wasArmed = false; resetAt = 0; prevSt = null;
  if (satFor !== `${f.lat},${f.lon},${$('hwSat').checked}`) { satFor = `${f.lat},${f.lon},${$('hwSat').checked}`; loadSatellite(f.lat, f.lon); }
  st = sim.state();
  booting = false;
}
$('power').onclick = () => { if (rec.on) stopRec(); powerUp(); };
$('hwSat').onchange = () => { const f = SET.field || { lat: 9, lon: 38.75 }; satFor = `${f.lat},${f.lon},${$('hwSat').checked}`; loadSatellite(f.lat, f.lon); };
$('crashReset').onclick = () => { if (rec.on) stopRec(); powerUp(); };
$('pause').onclick = () => { paused = !paused; $('pause').textContent = paused ? 'Resume' : 'Pause'; $('pause').classList.toggle('on', paused); };
$('speed').onclick = () => { speed = speed >= 4 ? 1 : speed * 2; $('speed').textContent = `${speed}×`; };

for (const b of document.querySelectorAll('[data-link]')) b.onclick = () => {
  const v = +b.dataset.link;
  fault.link = fault.link === v ? 0 : v;
  for (const o of document.querySelectorAll('[data-link]')) o.classList.toggle('on', +o.dataset.link === fault.link);
  sim?.link(fault.link);
};
for (const b of document.querySelectorAll('[data-fault]')) b.onclick = () => {
  const id = +b.dataset.fault, on = !b.classList.contains('on');
  b.classList.toggle('on', on); sim?.fault(id, on ? 1 : 0);
};
for (const b of document.querySelectorAll('[data-motor]')) b.onclick = () => {
  const on = !b.classList.contains('on'); b.classList.toggle('on', on);
  if (b.dataset.motor === 'weak') sim?.fault(FcSim.FAULT.MOTOR1 + 2, on ? 0.8 : 1);
  else sim?.fault(FcSim.FAULT.MOTOR1, on ? 0 : 1);
};
$('drain').onclick = () => sim?.fault(FcSim.FAULT.BATTERY, 0.12);
function applyWind() {
  const v = +$('wind').value, from = +$('windDir').value * Math.PI / 180, g = +$('gust').value;
  $('windV').textContent = v; $('gustV').textContent = g;
  sim?.wind(-v * Math.cos(from), -v * Math.sin(from), g);   // blowing FROM that direction
}
for (const id of ['wind', 'windDir', 'gust']) $(id).addEventListener('input', applyWind);
$('loss').addEventListener('input', () => { $('lossV').textContent = $('loss').value; sim?.fault(FcSim.FAULT.RADIO_LOSS, +$('loss').value / 100); });

// Setup menu over "USB": only the commands that answer at once (the live views
// wait for a key forever, which would freeze the page).
const SAFE = /^(h|\?|s|b|params|defaults|set \S+ -?[\d.]+)$/;
$('cmdForm').onsubmit = e => {
  e.preventDefault();
  const c = $('cmd').value.trim();
  if (!c || !sim) return;
  if (!SAFE.test(c)) { UI.toast('In the sim: h, s, params, set NAME VALUE, defaults, b. The live views and calibrations need the real board.', 5000); return; }
  if (st && st.armed) { UI.toast('The setup menu only works while disarmed.'); return; }
  sim.key(`${c}\n`); $('cmd').value = '';
};

// --------------------------------------------------------- after landing ---
// The flight controller disarmed by itself (landed, IMU, battery...) while the ARM
// switch is still on. A real transmitter's switches stay where they are (you flip
// them off); here everything goes back to a clean start after a short look at the
// result: ARM off, AUX off, throttle down, link back, every problem cleared.
let wasArmed = false, resetAt = 0;
function afterLanding() {
  if (wasArmed && !st.armed && tx.arm >= 1500 && !st.crashed) resetAt = st.t + 1.5;
  if (st.armed) resetAt = 0;
  wasArmed = !!st.armed;
  if (!resetAt || st.t < resetAt) return;
  resetAt = 0;
  resetControls();
  UI.toast(`${QuadSource.EVENTS[st.event | 0] || 'Disarmed'} · ARM switch, AUX and the problems are reset (on the real transmitter: switch ARM off yourself)`, 5000);
}
function resetControls() {
  setArm(false);
  seg('aux', document.querySelector('[data-aux="1000"]'));
  pads.thrY = -1; pads.yawX = pads.rollX = pads.pitchY = 0;
  fault.link = 0; sim.link(0);
  for (const b of document.querySelectorAll('.fly-faults button.on')) b.classList.remove('on');
  for (const id of [FcSim.FAULT.IMU, FcSim.FAULT.BARO, FcSim.FAULT.COMPASS, FcSim.FAULT.GPS]) sim.fault(id, 0);
  for (let m = 0; m < 4; m++) sim.fault(FcSim.FAULT.MOTOR1 + m, 1);
}

// ----------------------------------------------------------------- record ---
// REC saves the flight to the flight log, as the quad's telemetry would show it.
const rec = { on: false, start: 0, frames: [], last: -1 };
function record() {
  if (!rec.on || st.t - rec.last < 0.1) return;
  rec.last = st.t;
  const r1 = (x, d = 1) => Number.isFinite(x) ? +x.toFixed(d) : null;
  const gs = Math.hypot(st.vN, st.vE), cell = Number.isFinite(st.fcVolts) ? st.fcVolts / 3 : null;
  rec.frames.push([Math.round((st.t - rec.t0) * 1000), r1(st.fcPitch), r1(st.fcRoll), Math.round(st.fcHeading),
    r1(gs * 1.94384), Math.round((Number.isFinite(st.baroH) ? st.baroH : 0) * 3.28084), Math.round((Number.isFinite(st.baroVs) ? st.baroVs : 0) * 196.85),
    cell == null ? null : r1(Math.max(0, Math.min(100, (cell - 3.3) / 0.9 * 100))), st.sats, null,
    r1(st.lat, 6) ?? 0, r1(st.lon, 6) ?? 0, null, st.phase, st.event]);
}
function stopRec() {
  rec.on = false; $('rec').classList.remove('on'); $('rec').textContent = 'REC';
  if (rec.frames.length < 10) { UI.toast('Too short to save'); return; }
  const dur = Math.round((st.t - rec.t0) * 1000);
  const session = { id: rec.start, start: rec.start, end: rec.start + dur, aircraft: 'Hangar-X quad (sim)',
                    source: 'quad', fields: Sessions.FIELDS, frames: rec.frames };
  Sessions.add(session).then(() => UI.toast('Flight saved · see Settings → Flight log')).catch(e => UI.toast(`Could not save: ${e.message}`));
}
$('rec').onclick = () => {
  if (!st) return;
  if (rec.on) { stopRec(); return; }
  Object.assign(rec, { on: true, start: Date.now(), t0: st.t, frames: [], last: -1 });
  $('rec').classList.add('on'); $('rec').textContent = 'STOP';
};

// -------------------------------------------------------------- 3D scene ---
const host = $('scene');
let renderer = null;
try { renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true }); }   // no flicker between the ground, grid and pad
catch { host.textContent = 'This device can\'t show 3D (no WebGL). The instruments and map still work.'; }
const scene = new THREE.Scene();
// Sky: a big sphere, light blue at the horizon, deeper above
const skyMesh = (() => {
  const g = new THREE.SphereGeometry(900, 32, 16), col = [], top = new THREE.Color(0x3b6ea8), hor = new THREE.Color(0xa9c4dd);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = Math.max(0, p.getY(i) / 900); const c = hor.clone().lerp(top, Math.pow(k, 0.6)); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }));
  scene.add(m); return m;
})();
scene.fog = new THREE.Fog(0xa9c4dd, 120, 700);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 2000);
scene.add(new THREE.HemisphereLight(0xf3f7ff, 0x3a4a2a, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 2.0); sun.position.set(30, 60, -20); scene.add(sun); scene.add(sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: 1, far: 200 });
sun.shadow.bias = -0.0005;
const SUN_DIR = new THREE.Vector3(30, 60, -20).normalize();

// Ground (x = west, z = north, y = up; metres), a 5 m grid, the landing pad at home
const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: 0x3d5230, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05; ground.receiveShadow = true; scene.add(ground);
const grid = new THREE.GridHelper(200, 40, 0x5f7748, 0x4a6039); grid.position.y = 0.01;
grid.material.transparent = true; grid.material.opacity = 0.45; scene.add(grid);   // faint: thin far-away lines shimmer
const pad = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.1, 48), new THREE.MeshBasicMaterial({ color: 0xf1ab15, side: THREE.DoubleSide }));
pad.rotation.x = -Math.PI / 2; pad.position.y = 0.02; scene.add(pad);
const padFill = new THREE.Mesh(new THREE.CircleGeometry(0.9, 48), new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 1 }));
padFill.rotation.x = -Math.PI / 2; padFill.position.y = 0.015; padFill.receiveShadow = true; scene.add(padFill);
{ // a yellow "H" on the pad (home)
  const hm = new THREE.MeshBasicMaterial({ color: 0xf1ab15 });
  for (const [w, d, x] of [[0.12, 0.9, 0.3], [0.12, 0.9, -0.3], [0.6, 0.12, 0]]) {
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(w, d), hm); bar.rotation.x = -Math.PI / 2; bar.position.set(x, 0.025, 0); scene.add(bar);
  }
}
// Satellite ground: Esri World Imagery around the field (same source as the Live
// map; the service worker keeps the tiles for offline use). Sharp near home (zoom
// 19 / 18 near home), coarser further out (zoom 15, ~5 km). Without a connection: the plain field.
const trees = new THREE.Group();
const SAT_URL = (z, y, x) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
const lon2x = (lon, z) => (lon + 180) / 360 * 2 ** z;
const lat2y = (lat, z) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z; };
const x2lon = (x, z) => x / 2 ** z * 360 - 180;
const y2lat = (y, z) => { const n = Math.PI - 2 * Math.PI * y / 2 ** z; return Math.atan(Math.sinh(n)) * 180 / Math.PI; };
const satLayers = [];
// "Map data not yet available" tiles (where the sharpest zoom has no photo) are one
// flat grey: a photo never is. Those are left see-through (the coarser layer shows).
const probe = document.createElement('canvas'); probe.width = probe.height = 16;
function isNoData(img) {
  const c = probe.getContext('2d', { willReadFrequently: true });
  c.drawImage(img, 0, 0, 16, 16);
  const d = c.getImageData(0, 0, 16, 16).data;
  let sum = 0, sq = 0;
  for (let i = 0; i < d.length; i += 4) { const v = (d[i] + d[i + 1] + d[i + 2]) / 3; sum += v; sq += v * v; }
  const m = sum / 256; return Math.sqrt(sq / 256 - m * m) < 4;
}
async function satLayer(lat0, lon0, z, n, yLift, holes = false) {
  const cx = Math.floor(lon2x(lon0, z)), cy = Math.floor(lat2y(lat0, z)), h = Math.floor(n / 2);
  const cv = document.createElement('canvas'); cv.width = cv.height = 256 * n;
  const ctx = cv.getContext('2d');
  if (!holes) { ctx.fillStyle = '#3d5230'; ctx.fillRect(0, 0, cv.width, cv.height); }
  let ok = 0;
  await Promise.all([...Array(n * n)].map((_, i) => new Promise(res => {
    const tx_ = i % n, ty = Math.floor(i / n), img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => { if (!(holes && isNoData(img))) { ctx.drawImage(img, tx_ * 256, ty * 256); ok++; } res(); };
    img.onerror = () => res();
    img.src = SAT_URL(z, cy - h + ty, cx - h + tx_);
  })));
  if (!ok) return false;
  const k = 111320, c = Math.cos(lat0 * Math.PI / 180);
  const eW = (x2lon(cx - h, z) - lon0) * k * c, eE = (x2lon(cx + h + 1, z) - lon0) * k * c;
  const nN = (y2lat(cy - h, z) - lat0) * k, nS = (y2lat(cy + h + 1, z) - lat0) * k;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (renderer) tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(eE - eW, nN - nS), new THREE.MeshStandardMaterial({ map: tex, roughness: 1, alphaTest: holes ? 0.5 : 0, transparent: false }));
  plane.rotation.x = -Math.PI / 2; plane.receiveShadow = true;
  const g = new THREE.Group(); g.rotation.y = Math.PI;           // image right = east (world -x), top = north (+z)
  g.add(plane); g.position.set(-(eW + eE) / 2, yLift, (nN + nS) / 2);
  scene.add(g); satLayers.push(g);
  return true;
}
async function loadSatellite(lat, lon) {
  for (const g of satLayers.splice(0)) scene.remove(g);
  const on = $('hwSat').checked;
  trees.visible = true; grid.visible = true; $('satCredit').hidden = true;
  if (!on) return;
  // zoom 15 (~5 km), 18 (~1 km), and 19 (~0.7 km, ~0.3 m per pixel) around the pad
  // where there are photos that sharp (elsewhere 18 shows through)
  const far = await satLayer(lat, lon, 15, 5, -0.04), near = await satLayer(lat, lon, 18, 7, -0.02);
  const sharp = await satLayer(lat, lon, 19, 9, 0.0, true);
  if (far || near || sharp) { trees.visible = false; grid.visible = false; $('satCredit').hidden = false; }
  else UI.toast('Satellite ground needs an internet connection the first time: showing the plain field.', 4000);
}

// Posts every 10 m near home and a ring of trees further out: something to judge height and distance by
for (const [x, z] of [[10, 10], [-10, 10], [10, -10], [-10, -10], [0, 25], [25, 0], [-25, 0], [0, -25], [30, 30], [-30, 30]]) {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2, 8), new THREE.MeshStandardMaterial({ color: 0x8b93a2 }));
  post.position.set(x, 1, z); scene.add(post);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.3, 0.45), new THREE.MeshStandardMaterial({ color: 0xf1ab15 }));
  flag.position.set(x, 1.85, z + 0.22); scene.add(flag);
}
{
  scene.add(trees);
  const trunkM = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 1 }), leafM = new THREE.MeshStandardMaterial({ color: 0x2f5a2a, roughness: 1 });
  let r = 7;
  for (let i = 0; i < 70; i++) {
    r = (r * 9301 + 49297) % 233280; const a = r / 233280 * Math.PI * 2;
    r = (r * 9301 + 49297) % 233280; const d = 60 + r / 233280 * 140;
    r = (r * 9301 + 49297) % 233280; const h = 5 + r / 233280 * 6;
    const t = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, h * 0.35, 6), trunkM); trunk.position.y = h * 0.175; t.add(trunk);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(h * 0.28, h * 0.8, 8), leafM); crown.position.y = h * 0.6; t.add(crown);
    t.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); trees.add(t);
  }
}
// Clouds: soft white sprites, high up
{
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,.95)'); grad.addColorStop(0.6, 'rgba(255,255,255,.5)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const mat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), fog: false, depthWrite: false });
  let r = 11;
  const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2, d = 250 + rnd() * 450;
    for (let k = 0; k < 4; k++) {                 // each cloud = a few puffs
      const sp = new THREE.Sprite(mat), w = 60 + rnd() * 70;
      sp.scale.set(w, w * 0.45, 1);
      sp.position.set(Math.cos(a) * d + (rnd() - 0.5) * 70, 160 + rnd() * 90, Math.sin(a) * d + (rnd() - 0.5) * 70);
      scene.add(sp);
    }
  }
}

// Windsock next to the pad: points where the wind blows to, stiffer in more wind
const sock = new THREE.Group();
{
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3, 8), new THREE.MeshStandardMaterial({ color: 0xdddddd }));
  pole.position.y = 1.5; sock.add(pole);
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.08, 1.0, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0xff7a1a, side: THREE.DoubleSide }));
  cone.rotation.z = Math.PI / 2; cone.position.x = 0.5;
  const arm = new THREE.Group(); arm.position.y = 2.95; arm.add(cone); sock.add(arm); sock.userData.arm = arm;
  sock.position.set(9, 0, 12); scene.add(sock);
}
// The path flown (last ~60 s), so return-home and position hold are easy to judge
const TRAIL_N = 600;
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 3), 3));
trailGeo.setDrawRange(0, 0);
const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xf1ab15, transparent: true, opacity: 0.8 }));
trail.frustumCulled = false; scene.add(trail);
let trailN = 0, trailT = -1;
function addTrail(x, y, z) {
  const a = trailGeo.attributes.position.array;
  if (trailN === TRAIL_N) { a.copyWithin(0, 3); trailN--; }
  a[trailN * 3] = x; a[trailN * 3 + 1] = y; a[trailN * 3 + 2] = z; trailN++;
  trailGeo.setDrawRange(0, trailN); trailGeo.attributes.position.needsUpdate = true;
}
function clearTrail() { trailN = 0; trailT = -1; trailGeo.setDrawRange(0, 0); }

const model = buildQuad();
model.root.traverse(o => { if (o.userData.helper || o.isSprite) o.visible = false; });
const quad = new THREE.Group(), body = new THREE.Group();
body.add(model.root); body.scale.setScalar(0.01);           // the model is in cm
quad.add(body); scene.add(quad);
quad.rotation.order = 'YXZ';
const hubs = [];
model.root.traverse(o => { const m = /^Propeller (\d)/.exec(o.userData.partName || ''); if (m) hubs[+m[1] - 1] = o.children[0]; });
// Spinning props drawn as a see-through disc (a real prop is a blur; drawing the
// blades turning at screen rate strobes and flickers, like wagon wheels in a film).
const discs = hubs.map(h => {
  const d = new THREE.Mesh(new THREE.CircleGeometry(12.7, 40), new THREE.MeshBasicMaterial({ color: 0xcfd6e0, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
  d.rotation.x = -Math.PI / 2; d.position.copy(h.position); d.visible = false; h.parent.add(d); return d;
});
const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.32, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45 }));
shadow.rotation.x = -Math.PI / 2; shadow.visible = false; scene.add(shadow);   // (real shadows instead; kept for reference)
quad.traverse(o => { if (o.isMesh) o.castShadow = true; });
let cam = 'pilot', zoom = 1;                                 // zoom: 1 = automatic size, more = closer
let dragMode = 'orbit', draggingCam = false;                 // Top defaults to Google-Maps pan; Pilot/Chase default to 3D orbit
const camOff = { az: 0, el: 0, panX: 0, panY: 0, panZ: 0 };
let pilotLock = null;                                        // once user arranges view in Pilot, freeze perspective so flight carries it unchanged
let liveAz = Math.PI, liveDist = 6, liveYaw = 0;
const hasCamOffset = () => pilotLock !== null || Math.abs(camOff.az) > 1e-4 || Math.abs(camOff.el) > 1e-4 || Math.hypot(camOff.panX, camOff.panY, camOff.panZ) > 0.02;
function ensurePilotLock() {
  if (cam !== 'pilot' || pilotLock) return;
  const dx = -quad.position.x, dy = 1.6 - quad.position.y, dz = -6 - quad.position.z;
  const r0 = Math.max(1.5, Math.hypot(dx, dy, dz));
  pilotLock = {
    az0: Math.atan2(dx, dz),
    el0: Math.asin(Math.max(-0.98, Math.min(0.98, dy / r0))),
    r0,
    fov0: camera.fov,
    zoom0: zoom,
  };
}
function syncCamButtons() {
  const b = $('camDrag');
  if (b) { b.textContent = dragMode === 'pan' ? 'Pan' : 'Orbit'; b.classList.toggle('on', dragMode === 'pan'); }
  const r = $('camReset'); if (r) r.hidden = !hasCamOffset();
}
function resetCamView() {
  pilotLock = null;
  Object.assign(camOff, { az: 0, el: 0, panX: 0, panY: 0, panZ: 0 });
  syncCamButtons();
}
for (const b of document.querySelectorAll('[data-cam]')) b.onclick = () => {
  const next = b.dataset.cam;
  if (next === cam) { resetCamView(); return; }
  cam = next;
  dragMode = cam === 'top' ? 'pan' : 'orbit';
  resetCamView();
  for (const o of document.querySelectorAll('[data-cam]')) o.classList.toggle('on', o === b);
};
if ($('camDrag')) $('camDrag').onclick = () => { dragMode = dragMode === 'pan' ? 'orbit' : 'pan'; syncCamButtons(); };
if ($('camReset')) $('camReset').onclick = resetCamView;
syncCamButtons();
const setZoom = z => { zoom = Math.max(0.15, Math.min(6, z)); $('zoomV').textContent = `${zoom.toFixed(1)}×`; };
$('zoomIn').onclick = () => setZoom(zoom * 1.25);
$('zoomOut').onclick = () => setZoom(zoom / 1.25);
host.addEventListener('wheel', e => { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); }, { passive: false });
host.addEventListener('contextmenu', e => e.preventDefault());
host.addEventListener('dblclick', () => { if (hasCamOffset()) resetCamView(); });
{ // drag on the 3D scene: orbit (up/down + around), pan like Google Maps, and two-finger pinch/pan
  const pts = new Map(); let prevMid = null, d0 = 0, z0 = 1;
  const panBy = (dx, dy) => {
    ensurePilotLock();
    const h = Math.max(1, host.clientHeight);
    const mPerPx = 2 * Math.max(2, liveDist) * Math.tan(camera.fov * Math.PI / 360) / h;
    // Screen right & forward along ground from camera azimuth (x = west, z = north)
    const rx = Math.cos(liveAz), rz = -Math.sin(liveAz);
    const fx = -Math.sin(liveAz), fz = -Math.cos(liveAz);
    const wx = (-dx * rx + dy * fx) * mPerPx, wz = (-dx * rz + dy * fz) * mPerPx;
    if (cam === 'chase') {
      const ch = Math.cos(liveYaw), sh = Math.sin(liveYaw);
      camOff.panX += ch * wx + sh * wz;
      camOff.panZ += -sh * wx + ch * wz;
    } else {
      camOff.panX += wx;
      camOff.panZ += wz;
    }
  };
  const orbitBy = (dx, dy) => {
    ensurePilotLock();
    camOff.az -= dx * 0.006;
    const baseEl = cam === 'top' ? Math.PI / 2 - 0.003 : cam === 'chase' ? Math.atan2(0.9, 2.4) : pilotLock.el0;
    const minEl = cam === 'top' ? 0.10 - baseEl : -0.22 - baseEl;
    const maxEl = cam === 'top' ? 0 : 1.50 - baseEl;
    camOff.el = Math.max(minEl, Math.min(maxEl, camOff.el + dy * 0.006));
  };
  host.addEventListener('pointerdown', e => {
    if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
    host.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY, btn: e.button });
    if (pts.size === 1) { draggingCam = true; host.classList.add('dragging'); }
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      d0 = Math.hypot(a.x - b.x, a.y - b.y); z0 = zoom;
      prevMid = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    }
  });
  host.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 1) {
      if (e.altKey) { ensurePilotLock(); camOff.panY = Math.max(-5, Math.min(80, camOff.panY + dy * 0.08)); }
      else {
        const wantPan = (dragMode === 'pan') !== (e.shiftKey || p.btn === 2);
        if (wantPan) panBy(dx, dy); else orbitBy(dx, dy);
      }
      syncCamButtons();
    } else if (pts.size === 2) {
      ensurePilotLock();
      const [a, b] = [...pts.values()], mid = [(a.x + b.x) / 2, (a.y + b.y) / 2];
      if (d0) setZoom(z0 * Math.hypot(a.x - b.x, a.y - b.y) / d0);
      if (prevMid) { panBy(mid[0] - prevMid[0], mid[1] - prevMid[1]); syncCamButtons(); }
      prevMid = mid;
    }
  });
  const up = e => {
    pts.delete(e.pointerId);
    if (pts.size < 2) { d0 = 0; prevMid = null; }
    if (pts.size === 0) { draggingCam = false; host.classList.remove('dragging'); }
  };
  host.addEventListener('pointerup', up); host.addEventListener('pointercancel', up);
}
const resize = () => {
  if (!renderer) return;
  const w = host.clientWidth, h = host.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
};
if (renderer) {
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);
  new ResizeObserver(resize).observe(host); resize();
}
function setFov(f) { f = Math.max(2, Math.min(70, f)); if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); } }

const propAngle = [0, 0, 0, 0], SPIN_DIR = [1, -1, 1, -1];   // 1 and 3 CCW, 2 and 4 CW (seen from above)
function draw3d(dtS) {
  if (!renderer || !st) return;
  // between the previous and the latest step (see the loop): smooth motion
  const p = prevSt || st, a = paused ? 1 : Math.min(1, acc / STEP_MS), L = (u, v) => u + (v - u) * a;
  const yawP = p.yaw + ((((st.yaw - p.yaw) % 360) + 540) % 360 - 180) * a;
  const x = -L(p.east, st.east), z = L(p.north, st.north), y = Math.max(0, L(p.height, st.height));
  quad.position.set(x, y, z);
  quad.rotation.set(-L(p.pitch, st.pitch) * Math.PI / 180, -yawP * Math.PI / 180, L(p.roll, st.roll) * Math.PI / 180);
  for (let i = 0; i < 4; i++) {
    // Idle (armed, throttle down, ~1100 us) = slowly turning blades; faster = a blur
    // disc that gets denser with throttle (drawing fast blades would strobe).
    const f = Math.max(0, (st[`esc${i + 1}`] - 1040) / 960);
    if (!hubs[i]) continue;
    const blur = f > 0.12;
    if (!blur) { propAngle[i] += SPIN_DIR[i] * f * 60 * dtS; hubs[i].rotation.y = propAngle[i]; }   // idle: a calm turn
    hubs[i].children.forEach((c, k) => { if (k < 2) c.visible = !blur; });   // the two blades
    discs[i].visible = blur;
    discs[i].material.opacity = 0.08 + 0.3 * Math.min(1, f);
  }
  shadow.position.set(x, 0.02, z);
  sun.target.position.set(x, y, z); sun.position.set(x, y, z).addScaledVector(SUN_DIR, 60);   // the shadow box follows the quad
  shadow.material.opacity = Math.max(0.08, 0.45 - y * 0.02);
  shadow.scale.setScalar(1 + y * 0.03);
  if (st.armed && st.t - trailT >= 0.1) { trailT = st.t; addTrail(x, y + 0.05, z); }
  // windsock: towards where the wind blows (world x = west)
  const wn = st.windN, we = st.windE, ws = Math.hypot(wn, we), arm = sock.userData.arm;
  arm.rotation.set(0, Math.atan2(-wn, -we), -Math.max(0, 1 - ws / 6) * 1.2);   // local +x -> (east, north) of the wind (world x = west)
  const quadTarget = new THREE.Vector3(x, y + 0.1, z);
  const h = yawP * Math.PI / 180;
  liveYaw = h;
  const panWX = cam === 'chase' ? Math.cos(h) * camOff.panX - Math.sin(h) * camOff.panZ : camOff.panX;
  const panWZ = cam === 'chase' ? Math.sin(h) * camOff.panX + Math.cos(h) * camOff.panZ : camOff.panZ;
  const target = new THREE.Vector3(x + panWX, Math.max(0.1, y + 0.1 + camOff.panY), z + panWZ);
  if (cam === 'pilot') {
    if (pilotLock) {
      const az = pilotLock.az0 + camOff.az;
      const el = Math.max(-0.22, Math.min(1.50, pilotLock.el0 + camOff.el));
      const r = Math.max(1.5, Math.min(250, pilotLock.r0 * (pilotLock.zoom0 / zoom)));
      liveAz = az; liveDist = r;
      camera.position.set(target.x + r * Math.sin(az) * Math.cos(el), Math.max(0.25, target.y + r * Math.sin(el)), target.z + r * Math.cos(az) * Math.cos(el));
      setFov(pilotLock.fov0);
    } else {
      const dx = -x, dy = 1.6 - y, dz = -6 - z;             // standing 6 m behind (south of) the pad
      const r0 = Math.max(1.5, Math.hypot(dx, dy, dz));
      const az = Math.atan2(dx, dz), el = Math.max(-0.22, Math.min(1.50, Math.asin(Math.max(-0.98, Math.min(0.98, dy / r0)))));
      liveAz = az; liveDist = r0;
      camera.position.set(target.x + r0 * Math.sin(az) * Math.cos(el), Math.max(0.25, target.y + r0 * Math.sin(el)), target.z + r0 * Math.cos(az) * Math.cos(el));
      const dist = camera.position.distanceTo(target);
      const want = Math.max(6, 2 * Math.atan(0.45 * 5 / zoom / Math.max(1, dist)) * 180 / Math.PI);
      setFov(camera.fov + (want - camera.fov) * (1 - Math.exp(-dtS * 4)));
    }
  } else if (cam === 'chase') {
    const back = 2.4 / zoom, up = 0.9 / zoom;
    const r = Math.hypot(back, up), az0 = Math.atan2(Math.sin(h), -Math.cos(h)), el0 = Math.atan2(up, back);
    const az = az0 + camOff.az, el = Math.max(-0.22, Math.min(1.50, el0 + camOff.el));
    liveAz = az; liveDist = r;
    const want = new THREE.Vector3(target.x + r * Math.sin(az) * Math.cos(el), Math.max(0.25, target.y - 0.1 + r * Math.sin(el)), target.z + r * Math.cos(az) * Math.cos(el));
    if (draggingCam || hasCamOffset() || camera.position.distanceTo(want) > 8) camera.position.copy(want);
    else camera.position.lerp(want, 1 - Math.exp(-dtS * 6 * speed));
    setFov(55);
  } else {
    const r = 35 / zoom, az = Math.PI + camOff.az, el = Math.max(0.10, Math.min(Math.PI / 2 - 0.003, Math.PI / 2 - 0.003 + camOff.el));
    liveAz = az; liveDist = r;
    camera.position.set(target.x + r * Math.sin(az) * Math.cos(el), Math.max(0.4, target.y + r * Math.sin(el)), target.z + r * Math.cos(az) * Math.cos(el));
    setFov(50);
  }
  camera.up.set(0, 1, 0);
  camera.lookAt(target);
  skyMesh.position.set(camera.position.x, 0, camera.position.z);
  ground.position.set(camera.position.x, -0.05, camera.position.z);
  renderer.render(scene, camera);
  // When the quad is far or you panned away, a ring marks where the quad is.
  const m = $('marker'), dist = camera.position.distanceTo(quadTarget);
  const v = quadTarget.clone().project(camera);
  const show = (cam !== 'pilot' || hasCamOffset()) && dist > 25 && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
  m.hidden = !show;
  if (show) m.style.transform = `translate(${(v.x + 1) / 2 * host.clientWidth}px, ${(1 - v.y) / 2 * host.clientHeight}px)`;
}

// ------------------------------------------------------------ instruments ---
const MODES = ['Stabilise', 'Alt hold', 'Pos hold'];
let lastConsole = '', alertMsg = '';
function fmtTime(s) { const m = Math.floor(s / 60); return `${String(m).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`; }
const num = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '--');

// One line: what the flight controller is doing with your sticks right now.
function doingText() {
  if (!st.armed) return st.crashed ? '' : `Disarmed · throttle at the bottom, then the ARM switch${st.gpsFitted ? ' · for Return home, wait ~5 s after power-up (GPS saves home at arming)' : ''}`;
  if (st.landing) return `<b>Automatic</b> · ${QuadSource.PHASES[st.phase] || 'landing'} · your sticks are ignored${st.linkLost ? '' : ' (AUX Off or MODE gives control back)'}`;
  const need = st.modeWanted === 2 && st.mode < 2 ? 'Pos hold needs GPS fix + compass + barometer' : st.modeWanted >= 1 && st.mode === 0 ? 'Alt hold needs the barometer' : '';
  if (st.mode === 0) return `<b>Stabilise</b> · the throttle is yours (green line = hover); it levels itself but drifts with the wind${need ? ` · ${need}` : ''}`;
  if (!st.altOn) return `<b>${MODES[st.mode]}</b> · waiting: bring the throttle stick to the middle to hold the height`;
  if (st.mode === 1) return `<b>Alt hold</b> · holding the height · throttle up/down = climb/sink · drifts with the wind${need ? ` · ${need}` : ''}`;
  return st.posActive ? '<b>Pos hold</b> · holding this spot against the wind' : '<b>Pos hold</b> · you are steering · let go of the right stick to stop and hold here';
}

const shown = { p: 0, r: 0, m: [1000, 1000, 1000, 1000] };
function updateUi() {
  if (!st) return;
  // (smoothed for the eye only, like a real instrument's needle; the numbers are the FC's)
  shown.p += (st.fcPitch - shown.p) * 0.35; shown.r += (st.fcRoll - shown.r) * 0.35;
  Instruments.attitude($('flyAi').getContext('2d'), 300, shown.p, shown.r);
  $('rAlt').textContent = num(st.baroH);
  $('rVs').textContent = num(st.baroVs);
  $('rGs').textContent = num(Math.hypot(st.vN, st.vE));
  $('rHome').textContent = st.homeM >= 0 ? num(st.homeM, 0) : '--';
  $('rBatt').textContent = num(st.fcVolts, 2);
  $('rBatt').parentElement.classList.toggle('warn', !!(st.battLow || st.battCrit));
  const SHORT = ['Stab', 'Alt', 'Pos'];
  const modeTxt = st.landing ? 'Auto' : st.mode < st.modeWanted ? `${SHORT[st.mode]} (${SHORT[st.modeWanted]} n/a)` : MODES[st.mode];
  $('rMode').textContent = modeTxt;
  for (const b of document.querySelectorAll('[data-mode]')) b.classList.toggle('na', st.armed && !st.landing && +b.dataset.mode === tx.mode && st.mode < st.modeWanted);
  $('doing').innerHTML = doingText();
  const pl = $('padL'), pr = pl.clientWidth / 2 - 14, hy = (st.hoverThr - 1500) / 500;
  $('hoverTick').style.top = `${pl.clientHeight / 2 - hy * pr - 1}px`;
  for (let i = 1; i <= 4; i++) {
    shown.m[i - 1] += (st[`esc${i}`] - shown.m[i - 1]) * 0.3;
    $(`m${i}`).style.height = `${Math.max(0, Math.min(100, (shown.m[i - 1] - 1000) / 10)).toFixed(1)}%`;
  }

  // top bar: phase (as the app shows the real quad), link badge, time
  let phase = QuadSource.SHORT[st.phase] || '';
  if (st.phase === 0) phase = st.armed ? (st.altOn ? 'Alt hold' : 'Flying') : 'Disarmed';
  $('phase').textContent = st.crashed ? 'Crashed' : phase;
  const b = $('badge');
  b.textContent = !st.rxOk ? 'No PPM' : st.linkLost ? 'Link lost' : `Link ${Math.round(st.rxQuality)} %`;
  b.className = `badge ${!st.rxOk || st.linkLost ? 'lost' : 'live'}`;
  $('timer').textContent = fmtTime(st.t);

  // why (the FC's latest event), as the app would show it
  const ev = st.event | 0, autoPhase = st.phase >= 1 && st.phase <= 8;   // 9/10 = alt/pos hold: the pilot's own modes
  let msg = '';
  if (st.imuFailed) msg = 'IMU failed · motors stopped';
  else if (autoPhase) msg = (QuadSource.PHASES[st.phase] || '') + (ev ? ` · ${QuadSource.EVENTS[ev]}` : '');
  else if (ev && (QuadSource.WARN_EVENTS.has(ev) || !st.armed)) msg = QuadSource.EVENTS[ev];
  else if (st.battCrit) msg = 'Battery critical';
  else if (st.battLow) msg = 'Battery low · land soon';
  if (msg !== alertMsg) {
    alertMsg = msg;
    $('alert').textContent = msg;
    $('alert').classList.toggle('show', !!msg);
    $('alert').classList.toggle('info', !!msg && !autoPhase && !st.imuFailed && !st.battCrit && !st.battLow && ev !== 1 && ev !== 2);
  }

  // status light and buzzer (what you'd see and hear on the quad)
  const red = st.ledRed > 0, green = st.ledGreen > 0;
  $('led').className = `fly-led ${red && green ? 'yellow' : red ? 'red' : green ? 'green' : ''}`;
  $('ledText').textContent = red && green ? 'FC light: yellow' : red ? 'FC light: red' : green ? 'FC light: green' : 'FC light: off';
  $('buzz').classList.toggle('on', st.buzzer > 0);
  // the receiver's own light and link quality (its real firmware decides them)
  const rr = st.rxLedRed > 0, rg = st.rxLedGreen > 0;
  $('rxLed').className = `fly-led ${rr && rg ? 'yellow' : rr ? 'red' : rg ? 'green' : ''}`;
  $('rxText').textContent = st.rxFailsafe ? 'RX: failsafe' : `RX ${Math.round(st.rxQuality)} %`;

  // crash
  const crashed = st.crashed > 0;
  $('crash').hidden = !crashed;
  if (crashed) $('crashWhy').textContent = st.impact > 3 ? `hit the ground at ${st.impact.toFixed(1)} m/s` : 'on its side';

  // map: true position, metres from home (east, north)
  const p = [st.east, st.north];
  if (!track.length || Math.hypot(p[0] - track[track.length - 1][0], p[1] - track[track.length - 1][1]) > 0.5) { track.push(p); if (track.length > 1500) track.shift(); }
  const c = $('map'), r = c.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  if (c.width !== Math.round(r.width * dpr)) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); }
  const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  Instruments.map(ctx, r.width, r.height, { track, pos: p, heading: st.yaw, stale: false, quad: true });
  $('mapHint').textContent = st.hasHome ? 'metres from home' : st.gpsFitted ? (st.armed ? 'no home this flight (armed too soon)' : 'home is saved at arming, after 5 s of steady GPS') : 'no GPS fitted';

  // console
  const text = sim.console();
  if (text !== lastConsole) {
    lastConsole = text;
    const el = $('console'), atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 20;
    el.textContent = text.split('\n').slice(-300).join('\n');
    if (atEnd) el.scrollTop = el.scrollHeight;
  }
}

// ------------------------------------------------------------------- loop ---
let lastT = performance.now(), uiCount = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dtS = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  updateSticks(dtS);
  if (sim && !booting && !paused && !document.hidden) {
    acc += dtS * 1000 * speed;
    let steps = 0;
    sim.sticks(tx);
    // Fixed 4 ms steps; the screen is drawn BETWEEN the last two steps at exactly
    // its own time (a frame got 16 or 20 ms of flight before: a visible stutter).
    while (acc >= STEP_MS && steps < 200) {
      steps++;
      if (acc < 2 * STEP_MS) prevSt = sim.state();       // the state just before the last step
      sim.run(STEP_MS); acc -= STEP_MS;
    }
    if (steps >= 200) acc = 0;                         // too slow a device: don't pile up
    if (steps) { st = sim.state(); record(); afterLanding(); }
  }
  draw3d(dtS);
  if (++uiCount % 3 === 0) updateUi();
}

powerUp().then(() => requestAnimationFrame(frame));
window.__fly = { get sim() { return sim; }, get st() { return st; }, tx, pads, drawnY: () => quad.position.y, satLayers, camera, camOff, resetCamView, get cam() { return cam; }, get pilotLock() { return pilotLock; } };   // for testing

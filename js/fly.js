// fly.js — the Sim page: fly the real Hangar-X flight-controller code (FcSim,
// WebAssembly) in a simulated world. The page is the transmitter (sticks,
// switches), the eyes (3D view, instruments, map) and the trouble-maker
// (failures, wind). Everything the quad does is decided by the flight code.
import * as THREE from 'three';
import { buildQuad } from './quad-model.js';

const $ = id => document.getElementById(id);
const S = FcSim.S;
const SET = Settings.get();
const STEP_MS = 20;                                  // the page talks to the transmitter 50 times a second

// ------------------------------------------------------------ transmitter ---
const tx = { roll: 1500, pitch: 1500, thr: 1000, yaw: 1500, arm: 1000, mode: 1000, aux: 1000 };
const pads = { thrY: -1, yawX: 0, pitchY: 0, rollX: 0 };      // -1..1 (thrY: -1 = bottom)
const keys = new Set();
let gamepadActive = false;

function readGamepad() {
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(g => g && g.axes.length >= 4) : null;
  if (!gp) return null;
  const dz = v => (Math.abs(v) < 0.06 ? 0 : v);
  const a = gp.axes.map(dz);
  if (!gamepadActive && a.some(v => v !== 0)) { gamepadActive = true; $('inputHint').textContent = `gamepad: ${gp.id.slice(0, 24)}`; }
  return gamepadActive ? { thrY: -a[1], yawX: a[0], rollX: a[2], pitchY: -a[3] } : null;
}

function updateSticks(dtS) {
  // Keyboard: throttle moves while W/S are held; the others spring back.
  if (keys.has('KeyW')) pads.thrY = Math.min(1, pads.thrY + dtS * 0.8);
  if (keys.has('KeyS')) pads.thrY = Math.max(-1, pads.thrY - dtS * 0.8);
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
  el.addEventListener('pointerdown', e => { id = e.pointerId; el.setPointerCapture(id); gamepadActive = false; at(e); e.preventDefault(); });
  el.addEventListener('pointermove', e => { if (e.pointerId === id) at(e); });
  const up = e => { if (e.pointerId !== id) return; id = null; onUp(); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}
bindPad($('padL'), (x, y) => { pads.yawX = x; pads.thrY = y; }, () => { pads.yawX = 0; });   // throttle stays
bindPad($('padR'), (x, y) => { pads.rollX = x; pads.pitchY = y; }, () => { pads.rollX = pads.pitchY = 0; });

addEventListener('keydown', e => {
  if (e.target.closest('input, select, textarea')) return;
  if (e.code === 'Space') { setArm(tx.arm < 1500); e.preventDefault(); return; }
  if (/^(Key[WASD]|Arrow)/.test(e.code)) { keys.add(e.code); gamepadActive = false; e.preventDefault(); }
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
  setArm(false); pads.thrY = -1;
  track.length = 0; lastConsole = '';
  st = sim.state();
  booting = false;
}
$('power').onclick = () => { if (rec.on) stopRec(); powerUp(); };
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
try { renderer = new THREE.WebGLRenderer({ antialias: true }); }
catch { host.textContent = 'This device can\'t show 3D (no WebGL). The instruments and map still work.'; }
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b2231);
scene.fog = new THREE.Fog(0x1b2231, 60, 260);
const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 1000);
scene.add(new THREE.HemisphereLight(0xf3f7ff, 0x2f3a2a, 1.5));
const sun = new THREE.DirectionalLight(0xffffff, 2.0); sun.position.set(30, 60, -20); scene.add(sun);

// Ground (x = west, z = north, y = up; metres), a 5 m grid, the landing pad at home
const ground = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), new THREE.MeshStandardMaterial({ color: 0x26301f, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; scene.add(ground);
const grid = new THREE.GridHelper(400, 80, 0x4a5a3a, 0x33402b); grid.position.y = 0.01; scene.add(grid);
const pad = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.1, 48), new THREE.MeshBasicMaterial({ color: 0xf1ab15, side: THREE.DoubleSide }));
pad.rotation.x = -Math.PI / 2; pad.position.y = 0.02; scene.add(pad);
const padFill = new THREE.Mesh(new THREE.CircleGeometry(0.9, 48), new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 1 }));
padFill.rotation.x = -Math.PI / 2; padFill.position.y = 0.015; scene.add(padFill);
// a few posts so height and distance can be judged (10 m apart, 2 m tall)
for (const [x, z] of [[10, 10], [-10, 10], [10, -10], [-10, -10], [0, 25], [25, 0], [-25, 0], [0, -25], [30, 30], [-30, 30]]) {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2, 8), new THREE.MeshStandardMaterial({ color: 0x8b93a2 }));
  post.position.set(x, 1, z); scene.add(post);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.3, 0.45), new THREE.MeshStandardMaterial({ color: 0xf1ab15 }));
  flag.position.set(x, 1.85, z + 0.22); scene.add(flag);
}
const model = buildQuad();
model.root.traverse(o => { if (o.userData.helper || o.isSprite) o.visible = false; });
const quad = new THREE.Group(), body = new THREE.Group();
body.add(model.root); body.scale.setScalar(0.01);           // the model is in cm
quad.add(body); scene.add(quad);
quad.rotation.order = 'YXZ';
const hubs = [];
model.root.traverse(o => { const m = /^Propeller (\d)/.exec(o.userData.partName || ''); if (m) hubs[+m[1] - 1] = o.children[0]; });
const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.32, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45 }));
shadow.rotation.x = -Math.PI / 2; scene.add(shadow);
let cam = 'pilot';
for (const b of document.querySelectorAll('[data-cam]')) b.onclick = () => {
  cam = b.dataset.cam;
  for (const o of document.querySelectorAll('[data-cam]')) o.classList.toggle('on', o === b);
};
const resize = () => {
  if (!renderer) return;
  const w = host.clientWidth, h = host.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
};
if (renderer) {
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  new ResizeObserver(resize).observe(host); resize();
}

const spin = [0, 0, 0, 0];
const SPIN_DIR = [1, -1, 1, -1];                            // 1 and 3 CCW, 2 and 4 CW (seen from above)
function draw3d(dtS) {
  if (!renderer || !st) return;
  const x = -st.east, z = st.north, y = Math.max(0, st.height);
  quad.position.set(x, y, z);
  quad.rotation.set(-st.pitch * Math.PI / 180, -st.yaw * Math.PI / 180, st.roll * Math.PI / 180);
  for (let i = 0; i < 4; i++) {
    const us = st[`esc${i + 1}`];
    spin[i] += SPIN_DIR[i] * Math.max(0, us - 1040) / 1000 * 60 * dtS;
    if (hubs[i]) hubs[i].rotation.y = spin[i];
  }
  shadow.position.set(x, 0.02, z);
  shadow.material.opacity = Math.max(0.08, 0.45 - y * 0.02);
  shadow.scale.setScalar(1 + y * 0.03);
  const target = new THREE.Vector3(x, y + 0.1, z);
  if (cam === 'pilot') {
    camera.position.set(0, 1.7, -6);                          // standing 6 m behind (south of) the pad
    camera.fov = Math.max(18, Math.min(40, 40 - Math.hypot(st.north + 6, st.east, y) * 0.25));   // zoom a little as it flies away camera.updateProjectionMatrix();
  } else if (cam === 'chase') {
    const h = st.yaw * Math.PI / 180;
    const want = new THREE.Vector3(x + Math.sin(h) * 3.2, y + 1.4, z - Math.cos(h) * 3.2);
    if (camera.position.distanceTo(want) > 8) camera.position.copy(want);           // fell behind (fast, or 4x): jump
    else camera.position.lerp(want, 1 - Math.exp(-dtS * 6 * speed));
    if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); }
  } else {
    camera.position.set(x, y + 18, z - 0.01);
    if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); }
  }
  camera.up.set(0, 1, 0);
  if (cam === 'top') camera.up.set(0, 0, 1);
  camera.lookAt(target);
  renderer.render(scene, camera);
  // Far away it's only a few pixels: a ring shows where it is.
  const m = $('marker'), dist = camera.position.distanceTo(target);
  const v = target.clone().project(camera);
  const show = dist > 25 && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
  m.hidden = !show;
  if (show) m.style.transform = `translate(${(v.x + 1) / 2 * host.clientWidth}px, ${(1 - v.y) / 2 * host.clientHeight}px)`;
}

// ------------------------------------------------------------ instruments ---
const MODES = ['Stabilise', 'Alt hold', 'Pos hold'];
let lastConsole = '', alertMsg = '';
function fmtTime(s) { const m = Math.floor(s / 60); return `${String(m).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`; }
const num = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '--');

function updateUi() {
  if (!st) return;
  Instruments.attitude($('flyAi').getContext('2d'), 300, st.fcPitch, st.fcRoll);
  $('rAlt').textContent = num(st.baroH);
  $('rVs').textContent = num(st.baroVs);
  $('rGs').textContent = num(Math.hypot(st.vN, st.vE));
  $('rHome').textContent = st.homeM >= 0 ? num(st.homeM, 0) : '--';
  $('rBatt').textContent = num(st.fcVolts, 2);
  $('rBatt').parentElement.classList.toggle('warn', !!(st.battLow || st.battCrit));
  const SHORT = ['Stab', 'Alt', 'Pos'];
  const modeTxt = st.landing ? 'Auto' : st.mode < st.modeWanted ? `${SHORT[st.mode]} (${SHORT[st.modeWanted]} n/a)` : MODES[st.mode];
  $('rMode').textContent = modeTxt;
  for (let i = 1; i <= 4; i++) $(`m${i}`).style.height = `${Math.max(0, Math.min(100, (st[`esc${i}`] - 1000) / 10))}%`;

  // top bar: phase (as the app shows the real quad), link badge, time
  let phase = QuadSource.SHORT[st.phase] || '';
  if (st.phase === 0) phase = st.armed ? (st.altOn ? 'Alt hold' : 'Flying') : 'Disarmed';
  $('phase').textContent = st.crashed ? 'Crashed' : phase;
  const b = $('badge');
  b.textContent = !st.rxOk ? 'No PPM' : st.linkLost ? 'Link lost' : 'Link OK';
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
    while (acc >= STEP_MS && steps++ < 40) {
      sim.sticks(tx); sim.run(STEP_MS); acc -= STEP_MS;
      st = sim.state(); record();
    }
    if (steps >= 40) acc = 0;                          // too slow a device: don't pile up
  }
  draw3d(dtS);
  if (++uiCount % 3 === 0) updateUi();
}

powerUp().then(() => requestAnimationFrame(frame));
window.__fly = { get sim() { return sim; }, get st() { return st; }, tx, pads };   // for testing

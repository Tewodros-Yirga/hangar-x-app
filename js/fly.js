// fly.js — the Sim page: fly the real Hangar-X flight-controller code (FcSim,
// WebAssembly) in a simulated world. The page is the transmitter (sticks,
// switches), the eyes (3D view, instruments, map) and the trouble-maker
// (failures, wind). Everything the quad does is decided by the flight code.
import { createSimMap } from './sim-map.js';
import * as THREE from 'three';
import { buildQuad, buildCessna, buildDa40 } from './quad-model.js';
import { buildQ400 } from './q400-model.js';
import { createWorld } from './world3d.js';
import { createAtmosphere } from './atmos.js';
import { liftAt, nearest, sunPower } from './air-lift.js';
import { createValley } from './worldgen/engine.js';
import { HELIPAD, RUNWAY, pavedAt } from './worldgen/ground.js';
import { createSimAudio } from './sim-audio.js';
import { createCoach } from './coach.js';
import { createWreck } from './wreck.js';
import { createSimFx } from './sim-fx.js';
import { HANGAR } from './worldgen/atc.js';
import { BigSim } from './big-sim.js';
import * as Fleet from './fly-fleet.js';

const $ = id => document.getElementById(id);
const S = FcSim.S;
const SET = Settings.get();
const NO_SCALE = { S: 1, P: 1 }, FULL = [{ S: 8, P: 5 }, { S: 12, P: 3.2 }, { S: 12, P: 3.2 }, { S: 20, P: 5 }];   // (explained at viewScale)
const CRAFT_NAMES = ['Hangar-X F450 Quad', 'Hangar-X Cessna 172', 'Hangar-X Diamond DA-40', 'Hangar-X Dash 8 Q400'];
// What differs between the planes: approach speed (m/s) and stick position, touchdown speed, stall horn, chase camera
const PLANE = {
  1: { short: 'Cessna 172', tag: 'HX-172', app: 12, thrY: -0.6, vRef: 9, horn: 12.5, back: 1.48, up: 0.44, walk: 2.6, rot: '~9.5 m/s (18 kt)', card: ['VR   18 KT', 'VX   22 KT', 'VY   26 KT', 'VAPP 20 KT', 'VS0  14 KT'] },
  2: { short: 'DA-40', tag: 'HX-40', app: 14, thrY: -0.68, vRef: 10, horn: 11.5, back: 1.48, up: 0.44, walk: 2.6, rot: '~9.5 m/s (18 kt)', card: ['VR   18 KT', 'VX   22 KT', 'VY   26 KT', 'VAPP 20 KT', 'VS0  14 KT'] },
  3: { short: 'Q400', tag: 'HX-400', app: 13.5, thrY: -0.5, vRef: 10.5, horn: 11.5, back: 2.65, up: 0.78, walk: 3.4, rot: '~11 m/s (21 kt)', card: ['VR   21 KT', 'V2   23 KT', 'VAPP 26 KT', 'VREF 21 KT', '1 ENG 25+KT'] },
};
// The real aircraft of the library (js/fly-fleet.js): planes are 10, 11…, helicopters -10, -11…; flown by js/big-sim.js, not by our firmware
const big = () => Fleet.isBig(aircraft), bigSpec = () => (big() ? Fleet.info(aircraft).spec : null);
const twin = () => aircraft === 3 || aircraft > 0 && big() && bigSpec().n > 1;
// Which engines you failed (Faults card), and what each motor of the twin really does: 1000 = stopped
const engDead = k => !!document.querySelector(`[data-motor="${k}"].on`);
const engUs = k => (twin() && engDead(k) ? 1000 : k === 'right' ? st.escR || 1000 : st.esc3);
let aircraft = Math.abs(Math.trunc(+new URLSearchParams(location.search).get('aircraft')) || 0) % 4;
if (aircraft < 0 || !Number.isFinite(aircraft)) aircraft = 0;
function bigSetup(k) { const I = Fleet.info(k); PLANE[k] = I; CRAFT_NAMES[k] = I.rec.name; FULL[k] = I.scale; }
let bigModel = null;                                          // the 3D model of a library aircraft, with its moving parts

// ------------------------------------------------------------ transmitter ---
const tx = { roll: 1500, pitch: 1500, thr: 1000, yaw: 1500, arm: 1000, mode: 1000, aux: 1000 };
const pads = { thrY: -1, yawX: 0, pitchY: 0, rollX: 0 };
const padSm = { yawX: 0, pitchY: 0, rollX: 0 };                 // the pads, smoothed
const kbStick = { roll: 0, pitch: 0, yaw: 0 };                  // where the keyboard "thumb" has the stick      // -1..1 (thrY: -1 = bottom)
const keys = new Set();
let gamepadActive = false;

// A gamepad takes over only when one of its sticks is clearly moved (a resting
// stick that is slightly off-centre, common on cheap pads, must not fly the quad).
// Touching the on-screen sticks or a key hands control back until it is moved again.
let gpRest = null;
function readGamepad() {
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(g => g && g.axes.length >= 4) : null;
  if (!gp) { handBack(); gpRest = null; return null; }
  const a = gp.axes.slice(0, 4);
  if (!gamepadActive) {
    if (!gpRest) gpRest = a.slice();
    if (a.some((v, i) => Math.abs(v - gpRest[i]) > 0.35)) { gamepadActive = true; stopTaxi('You have control'); $('inputHint').textContent = `gamepad: ${gp.id.slice(0, 22)}`; }
    else return null;
  }
  const dz = v => (Math.abs(v) < 0.1 ? 0 : (v - Math.sign(v) * 0.1) / 0.9);
  return { thrY: -a[1], yawX: dz(a[0]), rollX: dz(a[2]), pitchY: -dz(a[3]) };
}
function handBack() { if (gamepadActive) { gamepadActive = false; gpRest = null; $('inputHint').textContent = 'touch · keys · gamepad'; } }

// ---------------- Real hardware radio over Web Serial (ESP32 TX or Nano RX) ----------------
const usbRadio = {
  connected: false, role: null, port: null, writer: null, reader: null,
  timer: 0, startTimer: 0, tlmTimer: 0, tlmBusy: false, q: 0, fs: 0, packets: 0, buf: '', lastLineAt: 0,
  // CRC-16/CCITT-FALSE matching rc_link.h::rc_crc16
  crc16(bytes) {
    let crc = 0xFFFF;
    for (let i = 0; i < bytes.length; i++) {
      crc ^= bytes[i] << 8;
      for (let b = 0; b < 8; b++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
    }
    return crc;
  },
  // Parse `HX,ch0,ch1,ch2,ch3,ch4,ch5,ch6,fs,q` from TX or RX sim-stream
  parseLine(line) {
    if (!line.startsWith('HX,')) return false;
    const parts = line.trim().split(',');
    if (parts.length < 10) return false;
    const vals = parts.slice(1, 10).map(Number);
    if (vals.some(v => !Number.isFinite(v))) return false;
    const cl = v => Math.max(1000, Math.min(2000, Math.round(v)));
    tx.roll = cl(vals[0]); tx.pitch = cl(vals[1]); tx.thr = cl(vals[2]); tx.yaw = cl(vals[3]);
    tx.arm = cl(vals[4]); tx.mode = cl(vals[5]); tx.aux = cl(vals[6]);
    usbRadio.fs = vals[7] ? 1 : 0;
    usbRadio.q = Math.max(0, Math.min(100, Math.round(vals[8])));
    usbRadio.packets++;
    usbRadio.lastLineAt = performance.now();
    return true;
  },
  // Build 34-byte telemetry frame matching rc_link.h::rc_tlm_frame(RcTelemetry) for Nano RX0 -> TX ACK
  buildTlmFrame(state) {
    const out = new Uint8Array(34);
    out[0] = 0xA5; out[1] = 0x5A; out[2] = 29;
    const dv = new DataView(out.buffer, 3, 29);
    const i16 = (v, scale) => Math.max(-32768, Math.min(32767, Math.round(v * scale)));
    const u16 = (v, scale) => Math.max(0, Math.min(65535, Math.round(v * scale)));
    const hasLat = Number.isFinite(state.lat) && Number.isFinite(state.lon);
    dv.setUint8(0, state.tlmFlags | 0);
    dv.setUint8(1, state.phase | 0);
    dv.setInt16(2, i16(state.fcRoll || 0, 10), true);
    dv.setInt16(4, i16(state.fcPitch || 0, 10), true);
    dv.setUint16(6, u16((((state.fcHeading || 0) % 360) + 360) % 360, 10), true);
    dv.setInt16(8, Number.isFinite(state.baroH) ? i16(state.baroH, 10) : 0, true);
    dv.setInt16(10, Number.isFinite(state.baroVs) ? i16(state.baroVs, 100) : 0, true);
    dv.setUint16(12, Number.isFinite(state.fcVolts) ? u16(Math.max(0, state.fcVolts), 100) : 0, true);
    dv.setInt32(14, hasLat ? Math.round(state.lat * 1e7) : 0, true);
    dv.setInt32(18, hasLat ? Math.round(state.lon * 1e7) : 0, true);
    dv.setUint8(22, Math.max(0, Math.min(255, state.sats | 0)));
    dv.setUint8(23, state.fuel >= 0 ? Math.min(100, Math.round(state.fuel)) : 255);   // battery left, %
    dv.setUint16(24, u16(Math.hypot(state.vN || 0, state.vE || 0), 100), true);
    dv.setUint16(26, state.homeM >= 0 ? Math.min(65534, Math.round(state.homeM)) : 65535, true);
    dv.setUint8(28, state.event | 0);
    const crc = usbRadio.crc16(out.subarray(3, 32));
    out[32] = crc & 0xFF; out[33] = (crc >> 8) & 0xFF;
    return out;
  },
  syncUi() {
    if ($('usbHint')) {
      $('usbHint').textContent = !('serial' in navigator) ? 'Web Serial needs Chrome / Edge'
        : usbRadio.connected ? `${usbRadio.role === 'rx' ? 'Nano RX' : 'ESP32 TX'} live · ${usbRadio.q}%${usbRadio.fs ? ' · FAILSAFE' : ''}`
        : 'disconnected';
    }
    if ($('usbDisc')) $('usbDisc').hidden = !usbRadio.connected;
    if ($('usbRx')) $('usbRx').hidden = usbRadio.connected;
    if ($('usbTx')) $('usbTx').hidden = usbRadio.connected;
    $('inputHint').textContent = usbRadio.connected ? `USB ${usbRadio.role === 'rx' ? 'Nano RX' : 'ESP32 TX'}` : 'touch · keys · gamepad';
  },
  async startStream() {
    if (!usbRadio.writer) return;
    try {
      if (usbRadio.role === 'tx') await usbRadio.writer.write(new TextEncoder().encode('r\n'));
      else await usbRadio.writer.write(new Uint8Array([0xA5, 0x5B, 0x01]));
    } catch { /* closing */ }
  },
  async connect(role) {
    if (!('serial' in navigator)) return UI.toast('Real hardware USB radio requires Chrome or Edge over HTTPS / localhost.', 4500);
    if (usbRadio.connected) await usbRadio.disconnect();
    let port;
    try { port = await navigator.serial.requestPort(); }
    catch { return; }
    if (sim?.tx) {                                   // your real radio takes over: the virtual transmitter is switched off
      $('hwRealTx').checked = false;
      await powerUp();
      UI.toast('Using your real radio: the simulated transmitter is switched off (Setup).', 4000);
    }
    try {
      await port.open({ baudRate: role === 'rx' ? 38400 : 115200 });
      usbRadio.port = port;
      usbRadio.role = role;
      usbRadio.connected = true;
      usbRadio.packets = 0;
      usbRadio.buf = '';
      usbRadio.writer = port.writable ? port.writable.getWriter() : null;
      usbRadio.syncUi();
      const dec = new TextDecoder();
      (async () => {
        try {
          usbRadio.reader = port.readable.getReader();
          while (usbRadio.connected) {
            const { value, done } = await usbRadio.reader.read();
            if (done) break;
            if (!value) continue;
            usbRadio.buf += dec.decode(value, { stream: true });
            if (usbRadio.buf.length > 4096) usbRadio.buf = usbRadio.buf.slice(-512);   // wrong baud / no newlines
            let idx;
            while ((idx = usbRadio.buf.indexOf('\n')) >= 0) {
              const line = usbRadio.buf.slice(0, idx).replace(/\r/g, '');
              usbRadio.buf = usbRadio.buf.slice(idx + 1);
              usbRadio.parseLine(line);
            }
          }
        } catch { /* unplugged or cancelled */ }
        if (usbRadio.connected) usbRadio.disconnect();
      })();
      // Send start command once USB-serial auto-reset completes, retry briefly until packets flow
      clearTimeout(usbRadio.startTimer);
      usbRadio.startTimer = setTimeout(() => { usbRadio.startTimer = 0; if (usbRadio.connected) usbRadio.startStream(); }, role === 'rx' ? 1800 : 900);
      // Retry the start command until lines flow, and again if they stop (board reset, cable hiccup)
      usbRadio.timer = setInterval(() => { if (!usbRadio.packets || usbRadio.stale()) usbRadio.startStream(); usbRadio.syncUi(); }, 1000);
      if (role === 'rx') {
        usbRadio.tlmTimer = setInterval(async () => {
          if (usbRadio.connected && usbRadio.writer && !usbRadio.tlmBusy) {
            const payload = usbRadio.tlmOverrideState(st);
            if (payload) {
              usbRadio.tlmBusy = true;
              try { await usbRadio.writer.write(usbRadio.buildTlmFrame(payload)); } catch { /* ignore */ }
              finally { usbRadio.tlmBusy = false; }
            }
          }
        }, 100);
      }
      UI.toast(`Connected to ${role === 'rx' ? 'Nano Receiver (38400)' : 'ESP32 Transmitter (115200)'}. Move your physical sticks & switches.`, 4500);
    } catch (e) {
      UI.toast(`USB radio error: ${e.message}`, 4500);
      await usbRadio.disconnect();
    }
  },
  // No line for 300 ms: the stick values are old, so treat it as a lost link
  stale() { return usbRadio.packets > 0 && performance.now() - usbRadio.lastLineAt > 300; },
  tlmPreset: 'live',
  tlmOverrideState(live) {
    const p = usbRadio.tlmPreset;
    if (p === 'live') return live || null;
    const base = { tlmFlags: 0x01 | 0x04, phase: 0, fcRoll: 0, fcPitch: 0, fcHeading: 45, baroH: 12.4, baroVs: 0.8, fcVolts: 11.8, lat: 9.001, lon: 38.751, sats: 12, vN: 5.2, vE: 1.5, homeM: 42, event: 0, fuel: 72 };
    if (p === 'armed') return { ...base, tlmFlags: 0x01 | 0x04 | 0x10, baroH: 12.4, baroVs: 1.6, fcVolts: 12.2 };
    if (p === 'low')   return { ...base, tlmFlags: 0x01 | 0x04 | 0x40, fcVolts: 10.35, fuel: 18, baroH: 8.2 };
    if (p === 'crit')  return { ...base, tlmFlags: 0x01 | 0x02 | 0x04 | 0x80, phase: 2, fcVolts: 9.65, fuel: 4, baroH: 4.5, baroVs: -0.7, event: 3 };
    if (p === 'gps')   return { ...base, tlmFlags: 0x01 | 0x04 | 0x08 | 0x10 | 0x20, sats: 12, homeM: 42, baroH: 15.0 };
    if (p === 'rth')   return { ...base, tlmFlags: 0x01 | 0x02 | 0x04 | 0x08 | 0x10 | 0x20, phase: 4, homeM: 68, baroH: 18.0, event: 1 };
    return live || null;
  },
  updateBenchUi() {
    const box = $('usbBench');
    if (!box || box.hidden) return;
    $('ubPkts').textContent = String(usbRadio.packets);
    $('ubQ').textContent = usbRadio.connected ? String(usbRadio.q) : '--';
    $('ubFs').textContent = usbRadio.fs ? 'FAILSAFE' : 'OK';
    $('ubFs').className = usbRadio.fs ? 'warn' : '';
    const chNames = ['ROLL', 'PITCH', 'THR', 'YAW', 'ARM', 'MODE', 'AUX'];
    const chVals = [tx.roll, tx.pitch, tx.thr, tx.yaw, tx.arm, tx.mode, tx.aux];
    const chWrap = $('ubChs');
    if (!chWrap.children.length) {
      chNames.forEach((n, i) => {
        const row = document.createElement('div');
        row.className = 'usb-ch';
        row.innerHTML = `<small>${n}</small><div class="usb-bar"><i id="ubc${i}"></i></div><b id="ubv${i}">1500</b>`;
        chWrap.appendChild(row);
      });
    }
    for (let i = 0; i < 7; i++) {
      const pct = Math.max(0, Math.min(100, (chVals[i] - 1000) / 10));
      const b = $(`ubc${i}`), v = $(`ubv${i}`);
      if (b) b.style.width = `${pct.toFixed(1)}%`;
      if (v) v.textContent = String(chVals[i]);
    }
  },
  async disconnect() {
    const was = usbRadio.connected;
    usbRadio.connected = false;
    clearTimeout(usbRadio.startTimer); usbRadio.startTimer = 0;
    clearInterval(usbRadio.timer); usbRadio.timer = 0;
    clearInterval(usbRadio.tlmTimer); usbRadio.tlmTimer = 0;
    usbRadio.tlmBusy = false;
    try {
      if (usbRadio.writer) {
        if (usbRadio.role === 'tx') await usbRadio.writer.write(new TextEncoder().encode('x\n'));
        else await usbRadio.writer.write(new Uint8Array([0xA5, 0x5B, 0x00]));
      }
    } catch { /* ignore */ }
    try { usbRadio.writer?.releaseLock(); } catch { /* ignore */ }
    usbRadio.writer = null;
    try { if (usbRadio.reader) { await usbRadio.reader.cancel(); usbRadio.reader.releaseLock(); } } catch { /* ignore */ }
    usbRadio.reader = null;
    try { if (usbRadio.port) await usbRadio.port.close(); } catch { /* ignore */ }
    usbRadio.port = null; usbRadio.role = null;
    usbRadio.fs = 0; usbRadio.packets = 0;
    sim?.link(fault.link);                       // the USB stream may have left the link LOST
    usbRadio.syncUi();
    if (was) UI.toast('USB radio disconnected; back to keyboard/touch sticks.');
  }
};
if ($('usbRx')) $('usbRx').onclick = () => usbRadio.connect('rx');
if ($('usbTx')) $('usbTx').onclick = () => usbRadio.connect('tx');
if ($('usbDisc')) $('usbDisc').onclick = () => usbRadio.disconnect();
if ($('usbBenchToggle')) $('usbBenchToggle').onclick = () => {
  const b = $('usbBench'); b.hidden = !b.hidden;
  $('usbBenchToggle').textContent = b.hidden ? 'Open Live TX/RX Diagnostics' : 'Hide TX/RX Diagnostics';
  usbRadio.updateBenchUi();
};
for (const b of document.querySelectorAll('[data-tlm-test]')) b.onclick = () => {
  usbRadio.tlmPreset = b.dataset.tlmTest;
  for (const o of document.querySelectorAll('[data-tlm-test]')) o.classList.toggle('on', o === b);
  UI.toast(`Telemetry test preset: ${b.textContent}`);
};
// Info modal buttons (replaces dense inline prose across Sim)
const SIM_INFO = {
  tx: {
    title: 'Transmitter & Controls',
    message: 'With “Real transmitter firmware” on (Power-up), the transmitter is the real ESP32 code from rc-link-new/src/tx, unchanged, running beside the real receiver and flight controller. Your sticks turn its pots, the buttons flip its switches, and everything you see on it (screen, lights, beeps, link %) is decided by that code.',
    sections: [
      { heading: 'Real firmware', items: ['Arming: switch on with the throttle at the bottom and AUX off. Already on at power-up = ARM BLOCKED until you switch it off.', 'BOOT: hold 2 s to calibrate the sticks (3 steps, shown on its screen). Untick “TX sticks calibrated” to try it from scratch.', 'USB serial: its status line every second; type s for a band scan (disarmed).', 'Faults: “TX throttle wire breaks” and the TX batteries slider test its own safety checks.', 'Pilot lock (tick it in Power-up): it only arms after a saved finger touched its fingerprint sensor. Serial f adds a finger, f0 removes the lock.'] },
      { heading: 'Keyboard', items: ['W / S: Throttle (hold Shift for faster)', 'A / D: Yaw (quad) or Rudder (planes)', '↑ / ↓: Pitch / Elevator · ← / →: Roll / Aileron', 'Space: ARM switch · 1/2/3: Mode · H: RTH · L: Land · O: AUX off', '] / [: Elevator trim · Backspace: Restart', 'C: Cycle camera (Pilot → Chase → Cockpit/FPV → Top) · V: Center view'] },
      { heading: 'Mouse / Touch', items: ['Drag scene to orbit around aircraft (or turn head inside Cockpit/FPV)', 'Shift-drag or right-drag to pan across the map like Google Maps', 'Scroll wheel / pinch to zoom · double-click to reset view'] },
    ],
  },
  usb: {
    title: 'TX / RX-Only Bench Test (No Aircraft Needed)',
    message: 'Test your physical ESP32 transmitter and Arduino Nano receiver right on your desk using the simulator.',
    sections: [
      { heading: 'Test BOTH TX & RX over real RF', items: ['Power your ESP32 TX (4×AA or USB) and plug the Nano RX into this computer via USB.', 'Click Connect RX (Nano) (38400 baud). Move sticks & switches: the live channel bars, RF link %, and simulated aircraft move immediately.', 'Use Push test telemetry buttons to send live 34-byte CRC-16 frames into Nano RX0 → RF ACK → ESP32 TX OLED, buzzer, RGB LED & Bluetooth phone app!'] },
      { heading: 'Test TX directly', items: ['Plug ESP32 TX directly into USB and click Connect TX (ESP32) (115200 baud).'] },
      { heading: 'Requirements', items: ['Web Serial requires Chrome or Edge over HTTPS / localhost.'] },
    ],
  },
  faults: {
    title: 'Faults & Weather Simulation',
    sections: [
      { items: ['Radio link lost: the real receiver flags it to the flight controller (quad lands / flies home; plane flies home and circles, then glides down with the motor off).', 'Radio interference % drops real RF packets across hopping channels.', 'Wind & gusts use the same 3D atmosphere model for quad and fixed-wing aerodynamics.', 'Library aircraft: “Windshear ahead” puts a microburst in front of you (headwind, sinking air, then tailwind). “Engine stops” in a helicopter: in Alt hold the flight computer glides it down on the turning rotor; in Stabilize you do it: lever down at once, then pull just above the ground.', 'Spins (Manual mode, light airplanes): stall it with full rudder. Out again: opposite rudder, stick forward.'] },
    ],
  },
  sim: {
    title: 'About the Hangar-X Simulator',
    sections: [
      { items: ['F450 Quad runs the exact ESP32 flight-controller firmware compiled to WebAssembly, fed by the real Nano PPM receiver firmware.', 'The Q400 has two motors, each on its own ESC pin: fail one under Faults and the flight controller holds the nose with the rudder.', 'With the motors idling on the ground the full-size planes brake by themselves; the RC-size models have no brakes, like the ones you build.', 'Cessna 172, DA-40 & Q400 run 6-DOF aerodynamics + tricycle landing gear, flown by the real plane flight controller (plane-new) through the same receiver and transmitter as the quad (untick Plane flight controller to fly the single-engine planes receiver-direct).', 'Physics are plausible for learning and logic testing — always bench-check real hardware carefully.'] },
    ],
  },
};
for (const b of document.querySelectorAll('[data-info]')) b.onclick = () => {
  const info = SIM_INFO[b.dataset.info];
  if (info) UI.info(info);
};
usbRadio.syncUi();

const us = v => Math.round(1500 + 500 * Math.max(-1, Math.min(1, v)));
let ctlSource = '';                                   // what is on the sticks, when it isn't you: shown next to the lights
function updateSticks(dtS) {
  if (usbRadio.connected && usbRadio.packets > 0) {
    const f = v => (v - 1500) / 500;
    ctlSource = 'USB radio'; autoTaxi.on = false; pads.thrY = f(tx.thr);   // (when the radio is unplugged the throttle stays where it was)
    drawPad($('padL'), f(tx.yaw), f(tx.thr));
    drawPad($('padR'), f(tx.roll), -f(tx.pitch));
    $('arm').textContent = `ARM switch: ${tx.arm >= 1500 ? 'ON' : 'OFF'}`;
    $('arm').classList.toggle('on', tx.arm >= 1500);
    for (const o of document.querySelectorAll('[data-mode]')) o.classList.toggle('on', Math.abs(+o.dataset.mode - tx.mode) < 200);
    for (const o of document.querySelectorAll('[data-aux]')) o.classList.toggle('on', Math.abs(+o.dataset.aux - tx.aux) < 200);
    if (!fault.link) sim?.link(usbRadio.fs || usbRadio.stale() ? FcSim.LINK.LOST : FcSim.LINK.OK);
    return;
  }
  if (cam === 'walk') {                               // walking: the keys and the right pad move you, not the aircraft
    const k2 = (a, b) => (keys.has(a) ? 1 : 0) - (keys.has(b) ? 1 : 0);
    const fwd = Math.max(-1, Math.min(1, k2('KeyW', 'KeyS') + k2('ArrowUp', 'ArrowDown') + pads.pitchY));
    const side = Math.max(-1, Math.min(1, k2('KeyD', 'KeyA') + k2('ArrowRight', 'ArrowLeft') + pads.rollX));
    const sp = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 3.2 : 1.4) * dtS;
    // forward along the view (yaw 0 = north = +z; x = west)
    const nx = walker.x + (-Math.sin(walker.yaw) * fwd - Math.cos(walker.yaw) * side) * sp;
    const nz = walker.z + (Math.cos(walker.yaw) * fwd - Math.sin(walker.yaw) * side) * sp;
    if (!world.on || !world.groundAt(nx, nz).water) { walker.x = nx; walker.z = nz; }
    tx.roll = tx.pitch = tx.yaw = 1500; ctlSource = '';
    if (autoTaxi.on) { taxiStep(dtS, true); tx.yaw = us(pads.yawX); ctlSource = 'Auto taxi'; }   // it taxis on beside you
    tx.thr = us(pads.thrY);
    drawPad($('padL'), autoTaxi.on ? pads.yawX : 0, pads.thrY); drawPad($('padR'), pads.rollX, pads.pitchY);
    return;
  }
  if (replay.on) return;                              // a recording is flying: the sticks stay where they are
  if (autoTaxi.on) taxiStep(dtS);
  // Keyboard: throttle moves while W/S are held; the others spring back.
  // W/S move the throttle stick gently (bottom to hover ~2.5 s); Shift = fast
  const thrRate = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 0.9 : 0.3;
  if (keys.has('KeyW')) pads.thrY = Math.min(1, pads.thrY + dtS * thrRate);
  if (keys.has('KeyS')) pads.thrY = Math.max(-1, pads.thrY - dtS * thrRate);
  // Keys = a thumb on the stick: holding a key pushes it gradually, letting go eases it
  // back to centre (a real stick springs back in ~0.15 s, your thumb is slower going out).
  // Planes get smaller deflections: on a real trainer you fly with small inputs.
  // Shift = full deflection.
  const k = (a, b) => (keys.has(a) ? -1 : 0) + (keys.has(b) ? 1 : 0);
  const big = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const plane = aircraft > 0;
  const lim = big ? 1 : plane ? { roll: 0.42, pitch: 0.32, yaw: 0.55 } : { roll: 0.75, pitch: 0.75, yaw: 0.7 };
  const ease = (cur, target, max) => {
    const out = target !== 0, rate = out ? (plane ? 1.6 : 2.6) : 5;   // stick travel per second
    const goal = target * (typeof max === 'number' ? max : 1);
    const d = goal - cur, step = rate * dtS;
    return Math.abs(d) <= step ? goal : cur + Math.sign(d) * step;
  };
  kbStick.roll = ease(kbStick.roll, k('ArrowLeft', 'ArrowRight'), big ? 1 : lim.roll);
  kbStick.pitch = ease(kbStick.pitch, k('ArrowDown', 'ArrowUp'), big ? 1 : lim.pitch);
  kbStick.yaw = ease(kbStick.yaw, k('KeyA', 'KeyD'), big ? 1 : lim.yaw);
  // Touch pads: the drawn stick follows your finger closely but not instantly (no step jumps).
  const f = 1 - Math.exp(-dtS * 18);
  for (const a of ['rollX', 'pitchY', 'yawX']) padSm[a] += (pads[a] - padSm[a]) * f;
  let yaw = padSm.yawX, roll = padSm.rollX, pitch = padSm.pitchY, thrY = pads.thrY;
  if (kbStick.roll) roll = kbStick.roll;
  if (kbStick.pitch) pitch = kbStick.pitch;
  if (kbStick.yaw) yaw = kbStick.yaw;
  const g = readGamepad();
  if (g) { ({ thrY, yawX: yaw, rollX: roll, pitchY: pitch } = g); pads.thrY = Math.max(-1, Math.min(1, thrY)); }   // (remembered: taking over by key or touch must not drop the throttle)
  ctlSource = g ? 'Gamepad' : autoTaxi.on ? 'Auto taxi' : '';
  tx.thr = us(thrY); tx.yaw = us(yaw); tx.roll = us(roll);
  tx.pitch = us(-(pitch + trimE));                   // stick forward = nose down (as the Hangar-X transmitter sends it); + elevator trim
  drawPad($('padL'), yaw, thrY); drawPad($('padR'), roll, pitch);
}

function drawPad(el, x, y) {
  const r = el._r ??= el.clientWidth / 2 - 14;          // (cached: reading the size each frame forced a layout)
  const t = `translate(${(x * r).toFixed(1)}px, ${(-y * r).toFixed(1)}px)`;
  if (el._t !== t) { el._t = t; el.firstElementChild.style.transform = t; }
}
addEventListener('resize', () => { for (const el of document.querySelectorAll('.fly-pad, [id^="pad"]')) el._r = undefined; });

function bindPad(el, onMove, onUp) {
  let id = null;
  const at = e => {
    const b = el.getBoundingClientRect(), r = b.width / 2 - 14;
    onMove(Math.max(-1, Math.min(1, (e.clientX - b.left - b.width / 2) / r)), Math.max(-1, Math.min(1, -(e.clientY - b.top - b.height / 2) / r)));
  };
  el.addEventListener('pointerdown', e => { id = e.pointerId; el.setPointerCapture(id); handBack(); if (cam !== 'walk') stopTaxi('You have control'); at(e); e.preventDefault(); });
  el.addEventListener('pointermove', e => { if (e.pointerId === id) at(e); });
  const up = e => { if (e.pointerId !== id) return; id = null; onUp(); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}
bindPad($('padL'), (x, y) => { pads.yawX = x; pads.thrY = y; }, () => { pads.yawX = 0; });   // throttle stays
bindPad($('padR'), (x, y) => { pads.rollX = x; pads.pitchY = y; }, () => { pads.rollX = pads.pitchY = 0; });

// Keys fly the quad wherever the focus is (a slider or button you just used kept
// them before), except while typing in the console box.
const typing = t => t.matches && t.matches('input[type=text], input:not([type]), textarea');
let trimE = 0, audioVs = 0;
// Phase 6: how the session started, the walker (Explore / Walk camera), the aircraft's
// own switches (cockpit), and the pre-flight checklist (Full flight)
let startMode = 'quick', unpowered = false;
const walker = { x: 0, z: -4, yaw: 0, pitch: -0.3 };
const inspected = new Set();
const ckSwitch = { bat: true, bcn: true, land: true, nav: true, strb: true, taxi: false, avn: true, pitot: false, fuel: true };
const ctlSeen = { r: [1500, 1500], p: [1500, 1500], y: [1500, 1500] };                                         // elevator trim (stick share, + = nose up): ] and [
addEventListener('keydown', e => {
  if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!$('startPick').hidden || document.body.classList.contains('modal-open') || e.target.closest?.('[role=dialog]')) return;   // a dialog is open: its own keys (Space on a button must not arm)
  const click = sel => { document.querySelector(sel)?.click(); e.preventDefault(); };
  if (replay.on && cam !== 'walk' && /^(Space|ArrowLeft|ArrowRight)$/.test(e.code)) {   // a replay: play/pause and 5 s steps, like any player
    if (e.code !== 'Space' || !e.repeat) click(e.code === 'Space' ? '#rpPlay' : e.code === 'ArrowLeft' ? '#rpBack' : '#rpFwd');
    e.preventDefault(); return;
  }
  if (e.code === 'Space') { if (!e.repeat) setArm(tx.arm < 1500); e.preventDefault(); return; }
  if (/^Shift/.test(e.code)) { keys.add(e.code); return; }
  if (/^(Key[WASD]|Arrow)/.test(e.code)) { keys.add(e.code); handBack(); e.preventDefault(); if (e.target.blur && e.target !== document.body) e.target.blur(); return; }
  if (e.repeat) return;
  if (e.code === 'Backspace') { e.preventDefault(); restartFrom(); }
  else if (e.code === 'Digit1') click('[data-mode="1000"]');
  else if (e.code === 'Digit2') click('[data-mode="1500"]');
  else if (e.code === 'Digit3') click('[data-mode="2000"]');
  else if (e.code === 'KeyH') click(tx.aux === 1500 ? '[data-aux="1000"]' : '[data-aux="1500"]');
  else if (e.code === 'KeyL') click(tx.aux === 2000 ? '[data-aux="1000"]' : '[data-aux="2000"]');
  else if (e.code === 'KeyO') click('[data-aux="1000"]');
  else if (e.code === 'KeyC') click(`[data-cam="${cam === 'pilot' ? 'chase' : cam === 'chase' ? 'cockpit' : cam === 'cockpit' ? 'top' : 'pilot'}"]`);
  else if (e.code === 'KeyV') resetCamView();
  else if (e.code === 'BracketRight' || e.code === 'BracketLeft') {   // elevator trim, like the trim tab on a real transmitter
    trimE = Math.max(-0.3, Math.min(0.3, Math.round((trimE + (e.code === 'BracketRight' ? 0.02 : -0.02)) * 100) / 100));
    UI.toast(`Elevator trim ${trimE > 0 ? 'nose up ' : trimE < 0 ? 'nose down ' : ''}${Math.abs(Math.round(trimE * 100))} %`, 900);
  }
  else if (e.code === 'KeyF') { const f = document.getElementById('fpsMeter'); if (f) f.hidden = !f.hidden; }
  else if (e.code === 'KeyG') setFull(!document.body.classList.contains('fly-full'));
  else if (e.code === 'Escape' && document.body.classList.contains('fly-full')) setFull(false);
  else if (e.code === 'KeyU') document.body.classList.toggle('fly-clean');   // hide the on-screen panels for a clean view
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

// Full screen: only the flight. Every panel is hidden; moving the mouse (or a tap) brings the camera
// buttons back for a moment. The tower's new messages still show, briefly. (iPhones can't give a web
// page the real full screen: there the view fills the browser window.)
let peekT = 0, atcT = 0;
const peek = () => { const c = document.body.classList; if (!c.contains('fly-full')) return; c.add('fly-peek'); clearTimeout(peekT); peekT = setTimeout(() => c.remove('fly-peek'), 2600); };
function setFull(on) {
  document.body.classList.toggle('fly-full', on); document.body.classList.remove('fly-peek', 'fly-atcnew');
  const b = $('fullBtn'); if (b) { b.textContent = on ? 'Exit full' : 'Full screen'; b.setAttribute('aria-pressed', on); b.blur(); }
  const root = document.documentElement, now = document.fullscreenElement || document.webkitFullscreenElement;
  try { if (on && !now) { const p = (root.requestFullscreen || root.webkitRequestFullscreen)?.call(root); p?.catch?.(() => {}); } else if (!on && now) { const p = (document.exitFullscreen || document.webkitExitFullscreen)?.call(document); p?.catch?.(() => {}); } } catch { /* the view still fills the window */ }
  if (on) { peek(); UI.toast(touchDev ? 'Full screen: tap HUD to hide the numbers, Exit to leave' : 'Full screen · U hides the numbers · G or Esc exits', 2600); }
}
$('fullBtn').onclick = () => setFull(!document.body.classList.contains('fly-full'));
function syncFsBar() {
  const a = $('fsArm'); if (a) { const on = tx.arm > 1500; a.textContent = on ? 'ARM: ON' : 'ARM: OFF'; a.classList.toggle('on', on); }
  for (const b of document.querySelectorAll('[data-fsmode]')) b.classList.toggle('on', Math.abs(+b.dataset.fsmode - tx.mode) < 200);
  for (const b of document.querySelectorAll('[data-fsaux]')) b.classList.toggle('on', Math.abs(+b.dataset.fsaux - tx.aux) < 200);
  const ml = aircraft > 0 ? (typeof planeFc !== 'undefined' && planeFc ? ['MAN', 'LVL', 'CRS'] : ['MAN', 'MAN', 'MAN']) : ['STB', 'ALT', 'POS'];
  document.querySelectorAll('[data-fsmode]').forEach((b, i) => { b.textContent = ml[i]; });
  document.querySelector('[data-fsaux="2000"]').textContent = aircraft > 0 ? 'Circle' : 'Land';
}
if ($('fsArm')) {
  $('fsArm').onclick = () => { setArm(tx.arm < 1500); syncFsBar(); };
  $('fsHud').onclick = () => document.body.classList.toggle('fly-clean');
  $('fsExit').onclick = () => setFull(false);
  for (const b of document.querySelectorAll('[data-fsmode]')) b.onclick = () => { document.querySelector(`[data-mode="${b.dataset.fsmode}"]`)?.click(); syncFsBar(); };
  for (const b of document.querySelectorAll('[data-fsaux]')) b.onclick = () => { document.querySelector(`[data-aux="${b.dataset.fsaux}"]`)?.click(); syncFsBar(); };
}
new ResizeObserver(() => { const h = $('fsBar').offsetHeight; if (h) document.body.style.setProperty('--fs-h', `${h}px`); }).observe($('fsBar'));   // the readouts start below the bar, however many rows it takes
for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => { if (!(document.fullscreenElement || document.webkitFullscreenElement) && document.body.classList.contains('fly-full')) setFull(false); });
addEventListener('pointermove', peek, { passive: true }); addEventListener('pointerdown', peek, { passive: true });
new MutationObserver(() => { const c = document.body.classList; if (!c.contains('fly-full')) return; c.add('fly-atcnew'); clearTimeout(atcT); atcT = setTimeout(() => c.remove('fly-atcnew'), 7000); }).observe($('atcText'), { childList: true, characterData: true, subtree: true });

function setArm(on, byTaxi = false) {
  if (on && replay.on) { UI.toast('This is a recording: exit the replay to fly'); return; }
  if (!byTaxi && autoTaxi.on) { stopTaxi(); pads.thrY = -1; }                         // the ARM switch is yours: "Taxi for me" ends and never switches it back on
  tx.arm = on ? 2000 : 1000;
  $('arm').textContent = big() ? (bigSpec().glider ? 'No engine: you glide' : `ENGINES: ${on ? 'ON' : 'OFF'}`) : `ARM switch: ${on ? 'ON' : 'OFF'}`;
  $('arm').classList.toggle('on', on);
  if (typeof syncFsBar === 'function') syncFsBar();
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
let sim = null, st = null, paused = false, speed = 1, clockT = null, booting = false;
const fault = { link: 0, gps: false, baro: false, compass: false, imu: false, weak: false, dead: false };
const track = [];


// The MODE / AUX switches mean different things on the quad and on the plane's FC.
let planeFc = false;
const SWITCH_LABELS = {
  quad: { mode: ['Stabilize', 'Alt hold', 'Pos hold'], aux: ['Off', 'Return home', 'Land now'] },
  plane: { mode: ['Manual', 'Level', 'Cruise'], aux: ['Off', 'Return home', 'Circle'] },
};
function syncSwitchLabels() {
  document.body.classList.toggle('plane-fc', planeFc);
  const L = SWITCH_LABELS[planeFc ? 'plane' : 'quad'];
  document.querySelectorAll('[data-mode]').forEach((b, i) => { b.textContent = L.mode[i]; });
  document.querySelectorAll('[data-aux]').forEach((b, i) => { b.textContent = L.aux[i]; });
}
const PLANE_MODES = ['Manual', 'Level', 'Cruise'];

// Where the aircraft powers up: the field in Settings, or a real runway threshold
// (from the OpenStreetMap runway in world/addis/index.json), lined up with it.
let startHeading = 0, onRealRunway = false, fieldElev = 0;   // field elevation (m above sea level): the air's density
async function startPlace() {
  if (big() && ($('hwPlace').value === 'field' || !$('hwWorld').checked)) { $('hwPlace').value = 'valley'; $('hwWorld').checked = true; UI.toast('A full-size aircraft needs a real runway: starting in Hangar-X Valley', 4000); }
  const f = { ...(SET.field || { lat: 9, lon: 38.75 }), heading: 0 };
  onRealRunway = false;
  const gen = $('hwPlace').value === 'valley' && $('hwWorld').checked; pickWorld(gen);
  if (gen) { onRealRunway = true; f.heading = fromHangar() ? 90 : 0; }   // out of the hangar door you look east, on the runway north
  if ($('hwPlace').value === 'haab') {
    try {
      const ix = await (await fetch('world/addis/index.json')).json();
      const rw = ix.runways.map(r => ({ ...r, len: Math.hypot(r.b[0] - r.a[0], (r.b[1] - r.a[1]) * Math.cos(r.a[0] * Math.PI / 180)) })).sort((a, b) => b.len - a.len)[0];
      if (rw) {
        const c = Math.cos(rw.a[0] * Math.PI / 180), dN = (rw.b[0] - rw.a[0]) * 111320, dE = (rw.b[1] - rw.a[1]) * 111320 * c, L = Math.hypot(dN, dE);
        const hd = Math.atan2(dE, dN) * 180 / Math.PI;           // true heading along the runway
        f.lat = rw.a[0] + dN / L * 60 / 111320; f.lon = rw.a[1] + dE / L * 60 / (111320 * c);   // 60 m in from the threshold
        f.heading = (hd + 360) % 360; onRealRunway = true;
        if (aircraft <= 0) {                                  // the quad and the helicopters: a helipad on the grass beside the runway
          const un = dN / L, ue = dE / L; f.lat += (un * 200 - ue * 75) / 111320; f.lon += (ue * 200 + un * 75) / (111320 * c);
        }
      }
    } catch { UI.toast('Bole runway data not available: starting at your field', 3500); }
  }
  startHeading = f.heading; atmos.set({ lat: f.lat, lon: f.lon });
  fieldElev = (await world.elevationAt(f.lat, f.lon)) ?? 0;
  return f;
}
let groundLoad = null, powerGen = 0, supersede = null;                                // a newer power-up wins if two overlap (fast aircraft switching)
// "On final approach": the same power-up on the runway (gyro, GPS, home saved, armed), then the aircraft is put in the
// air in front of the runway, at the height, speed and power of a normal approach. Stays on for "Land again".
let onFinal = false;
// what the screens of a library aircraft know about the outside: the runway, the land ahead, other aircraft, rising air
const pw = { t: -1e9, terr: null, close: null, traffic: [], aim: null, ground: 0, lift: 0, sound: 335 };
function panelWorld(now) {
  if (now - pw.t < 250 || !st) return pw; pw.t = now; const O = org(), q = quad.position, rel = Math.max(q.y, 0);
  pw.aim = aircraft > 0 ? { n: 0, e: 0, hdg: startHeading, up: world.on ? world.groundAt(O.x, O.z, 1e4, true).ground : 0 } : null; pw.ground = world.on ? world.groundAt(q.x, q.z, q.y, true).ground : 0; pw.lift = airUp.now || 0; pw.sound = 340 - 0.004 * Math.min(11000, rel);
  if (world.on) { const T = [], C = []; for (let i = 0; i < 25; i++) { const a = (st.yaw - 45 + i * 3.75) * Math.PI / 180; let m = -30, c = false; for (const d of [250, 600, 1200, 2200, 3800, 6500, 11000]) { const g = world.groundAt(q.x - Math.sin(a) * d, q.z + Math.cos(a) * d, 1e4, true).ground, e = Math.atan2(g - q.y, d) * 57.3; if (e > m) { m = e; c = d < 3000 && g > q.y - 30; } } T.push(m); C.push(c); } pw.terr = T; pw.close = C; } else pw.terr = null;
  pw.traffic = (world.air?.movers || []).filter(m => m.on && m.y > 12).map(m => ({ dn: m.z - q.z, de: q.x - m.x, dh: m.y - q.y }));
  return pw;
}
const finalPossible = () => aircraft > 0 && !usbRadio.connected, startsInAir = () => aircraft > 0 && !!bigSpec()?.glider;
// a library plane: 3 degrees down to the runway, trimmed; a glider without 'on final' starts 700 m up, as if just released
function putBigOnFinal(high) {
  const s = bigSpec(), h = startHeading * Math.PI / 180, w = +$('wind').value || 0, wd = (+$('windDir').value || 0) * Math.PI / 180, head = w * Math.cos(wd - h), O = org();
  if (world.on) sim.ground(world.groundAt(O.x, O.z).ground);
  Object.assign(tx, { roll: 1500, pitch: 1500, yaw: 1500, aux: 1000 }); trimE = 0;
  const lever = sim.final(s.glider ? 1500 : Math.max(1800, Math.min(4200, s.vApp * 48)), head);
  if (high) { sim.u += 620; sim.appr = 0; }
  pads.thrY = lever * 2 - 1; tx.thr = us(pads.thrY); setArm(true); st = sim.state(); flown = true; prevSt = null; clockT = null; clearTrail(); track.length = 0; coach.fresh(); if (!high) world.atc?.final?.();
  return true;
}
function putOnFinal() {
  if (big()) return putBigOnFinal(false);
  const h = startHeading * Math.PI / 180, val = inValley(), P = viewScale().P, go = ms => { const e = st.t + ms / 1000; for (let i = 0; i < ms && st.t < e; i++) { sim.sticks(tx); if (sim.tx) sim.tx.input(tx); sim.run(4); st = sim.state(); } };
  if (world.on) { const O = org(), g = world.groundAt(-st.east * P + O.x, st.north * P + O.z, st.height * P); sim.ground(g.ground / P); }
  Object.assign(tx, { roll: 1500, pitch: 1500, yaw: 1500, thr: 1000, aux: 1000 }); trimE = 0;
  go(planeFc && st.gpsFitted ? 5600 : 600);
  if (sim.tx?.lock) { go(2500); sim.tx.finger(1); go(1800); sim.tx.finger(0); go(300); }   // (pilot lock: touch the sensor)
  setArm(true);
  for (let i = 0; i < 70 && !(st.armed && (st.hasHome || !planeFc || !st.gpsFitted)); i++) go(200);   // (home is saved after ~5 s of a good, still fix)
  if (!st.armed) { setArm(false); UI.toast('It would not arm, so you start on the runway instead', 4000); return false; }
  const sigma = Math.pow(1 - 2.25577e-5 * ($('simAir').checked ? fieldElev : 0), 4.2559);
  pads.thrY = PLANE[aircraft].thrY + 0.55 * (1 - sigma); tx.thr = us(pads.thrY); go(700);   // (thin air: more power for the same glide path)
  const v = PLANE[aircraft].app / Math.sqrt(sigma), slope = 4.5 * Math.PI / 180;
  const d = 300, along = -(onRealRunway ? (val ? 110 : 60) / P : 15) - d + 45, w = +$('wind').value || 0, wd = (+$('windDir').value || 0) * Math.PI / 180;
  const head = Math.max(-6, Math.min(6, w * Math.cos(wd - h))), gs = v - head;   // (speed through the air stays right in a headwind)
  sim.place({ north: along * Math.cos(h), east: along * Math.sin(h), up: d * Math.tan(slope), vN: gs * Math.cos(h), vE: gs * Math.sin(h), vUp: -gs * Math.tan(slope), yaw: startHeading, pitch: 0 });
  go(2500);                                          // the flight controller sees that it is flying before you do
  flown = true; prevSt = null; clockT = null; clearTrail(); track.length = 0; coach.fresh(); world.atc?.final?.();
  return true;
}
async function powerUp() {
  stopReplay(); if (rec.on) stopRec(); setPaused(false); simMap.restart();   // every power-up ends a replay, a recording and a pause
  const gen = ++powerGen;
  booting = true;
  supersede?.(); const superseded = new Promise(r => { supersede = r; });
  $('bootSkip').hidden = true; $('worldMsg').hidden = true; Callouts.reset();
  $('phase').textContent = 'Powering up…';
  $('bootingWhat').textContent = `flight controller · receiver${$('hwRealTx').checked ? ' · transmitter' : ''}`;
  $('booting').hidden = false;
  if (big()) $('bootingWhat').textContent = CRAFT_NAMES[aircraft];
  const f = await startPlace();
  try {
    const made = big() ? new BigSim(Fleet.recOf(aircraft), { lat: f.lat, lon: f.lon, heading: f.heading || 0 }) : await FcSim.create({ aircraft, baro: $('hwBaro').checked, gps: $('hwGps').checked, compass: $('hwMag').checked,
                               battery: $('hwBatt').checked, mpu6050: $('hw6050').checked, lat: f.lat, lon: f.lon, heading: f.heading || 0, soc: 1,
                               realTx: $('hwRealTx').checked, txCalibrated: $('hwTxCal').checked, txOled: $('hwTxOled').checked, txLock: $('hwTxLock').checked, txTags: $('hwTxTag').checked,
                               planeFc: $('hwPlaneFc').checked || twin() });
    if (gen !== powerGen) return;                // superseded while loading
    sim = made;
  } catch (e) {
    if (gen !== powerGen) return;
    $('phase').textContent = 'Simulator failed';
    $('booting').hidden = true;
    UI.toast(`The simulator could not start: ${e.message}`, 6000);
    booting = false; return;
  }
  Object.assign(fault, { link: 0, gps: false, baro: false, compass: false, imu: false, weak: false, dead: false });
  for (const b of document.querySelectorAll('.fly-faults button')) b.classList.remove('on');
  if (big() && inValley()) sim.leash(16500);
  applyWind();
  sim.fault(FcSim.FAULT.RADIO_LOSS, +$('loss').value / 100);
  setArm(false); pads.thrY = -1; seg('aux', document.querySelector('[data-aux="1000"]'));   // (AUX left on Return home or Land refused to arm after a restart)
  planeFc = aircraft > 0 && (big() || $('hwPlaneFc').checked || twin());   // (the twin needs its flight controller: two motors, one throttle)
  syncSwitchLabels();
  if (planeFc || big()) document.querySelector('[data-mode="1500"]')?.click();   // planes start in Level: the easiest to fly
  txUi.reset();
  track.length = 0; lastConsole = ''; clearTrail(); wasArmed = false; resetAt = 0; prevSt = null; clockT = null;
  { // the physics starts only on the final ground: the world (and an airport's graded field) can raise or lower the
    // terrain under the wheels as it loads, and a mid-run step used to spring the aircraft into the air and crash it
    const k = `${f.lat},${f.lon},${$('hwSat').checked},${$('hwWorld').checked},${$('hwPlace').value === 'valley'}`;
    if (satFor !== k) { satFor = k; groundLoad = loadGround(f.lat, f.lon); }
    // wait for it, however slow (flying off before the world was there left you without a tower, and the ground
    // jumped when it came); after a while there is a way out: the practice field
    const tick = setInterval(() => { if (gen === powerGen) setT('bootingWhat', world.stage || (inValley() ? 'Preparing the valley' : 'Loading the real world')); }, 200), skip = setTimeout(() => { if (gen === powerGen) $('bootSkip').hidden = !$('hwWorld').checked; }, 12000);
    await Promise.race([groundLoad, superseded]); clearInterval(tick); clearTimeout(skip); if (gen !== powerGen) return; }   // (a second power-up waits for the same load)
  $('bootSkip').hidden = true;
  runway.rotation.y = -startHeading * Math.PI / 180; padGroup.rotation.y = runway.rotation.y;
  runway.visible = aircraft > 0 && !onRealRunway; padGroup.visible = aircraft <= 0 && !inValley(); { const k = viewScale().S > 1 ? 11 : onRealRunway ? 3 : 1; padGroup.scale.set(k, 1, k); } fieldPosts.visible = sock.visible = !onRealRunway;
  st = sim.state(); if (powerGen > 1) coach.fresh();
  wreck.clear(); crashAt = 0; crashInto = ''; autoTaxi.on = false; flown = false; syncRestart();
  { const P = (FULL[aircraft] || FULL[1]).P; hangarOrg = fromHangar() ? { x: HANGAR.x + st.east * P, z: HANGAR.z - st.north * P } : null; }
  if (world.atc) { if (aircraft > 0 && (hangarOrg || viewScale().S > 1)) world.atc.start(aircraft, !!hangarOrg, big() ? PLANE[aircraft].tag.replace('-', '') : ''); else world.atc.stop(); }
  if (onFinal && !finalPossible()) onFinal = false;
  if (onFinal) { if (putOnFinal()) { if (!planeFc) UI.toast(bigSpec()?.glider ? `On final · too high? ${touchDev ? 'left pad up' : 'W'} opens the airbrakes` : touchDev ? 'On final · left pad down over the runway, then right pad gently down to land' : 'On final · throttle down (S) over the runway, then pull ↓ gently to land', 6000); } else onFinal = false; } else if (startsInAir()) putBigOnFinal(true);   // (with the flight controller the line at the bottom already says it)
  booting = false;
  setTimeout(() => { if (!booting) $('booting').hidden = true; }, 450);   // (long enough to see it spin once)
  // on foot, and the aircraft now stands somewhere else (other aircraft, hangar or runway, other field): go there too
  if (cam === 'walk' && st) nextFrames().then(() => { if (cam === 'walk' && Math.hypot(walker.x - quad.position.x, walker.z - quad.position.z) > 60) { walker.placed = false; placeWalker(); } });
}
// The same flight again, or (planes in the valley) from the other place: hangar or runway
function restartFrom(where) {
  onFinal = where === 'final' || !where && onFinal;
  if (where === 'final') { unpowered = false; ckSwitch.bat = true; pilotLock = null; if (cam === 'walk') document.querySelector('[data-cam="chase"]')?.click(); }
  else if (where) { $('hwFrom').value = where; localStorage.setItem('hx.simFrom', where); pilotLock = null; }
  return powerUp();
}
function syncRestart() {
  for (const b of document.querySelectorAll('.restart-final')) { b.hidden = aircraft <= 0; b.onclick = () => { if (!finalPossible()) { UI.toast('Unplug the USB radio first: its throttle and ARM switch are the real ones', 4000); return; } coach.stopDrill(); restartFrom('final'); }; }
  const f = $('hwFrom'), v = f.value; f.value = 'hangar'; const can = fromHangar(); f.value = v;
  for (const b of document.querySelectorAll('.restart-other:not(.restart-final)')) { b.hidden = !can; b.textContent = v === 'hangar' ? 'From the runway' : 'From the hangar'; b.onclick = () => restartFrom(v === 'hangar' ? 'runway' : 'hangar'); }
}
$('restart').onclick = () => restartFrom();
$('bootSkip').onclick = () => { $('hwWorld').checked = false; powerUp(); };
function worldMsg(text, button, act) { $('worldMsgText').textContent = text; $('worldMsgBtn').textContent = button; $('worldMsgBtn').onclick = () => { $('worldMsg').hidden = true; act(); }; $('worldMsgOk').hidden = noPicture(); $('worldMsgOk').onclick = () => { $('worldMsg').hidden = true; }; $('worldMsg').hidden = false; }   // (Continue: fly with what there is)
$('power').onclick = () => powerUp();
$('hwSat').onchange = $('hwWorld').onchange = () => { satFor = ''; powerUp(); };
$('hwPlace').onchange = () => { localStorage.setItem('hx.simPlace', $('hwPlace').value); if ($('hwPlace').value !== 'field' && !$('hwWorld').checked) $('hwWorld').checked = true; powerUp(); };
$('crashReset').onclick = () => restartFrom();
function setPaused(on) { paused = on; $('pause').textContent = on ? 'Resume' : 'Pause'; $('pause').classList.toggle('on', on); }
$('pause').onclick = () => setPaused(!paused);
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
  else if (b.dataset.motor === 'prop') { const pl = aircraft > 0; sim?.fault(FcSim.FAULT.PROP1 + (pl ? 0 : 2), on ? 1 : 0); if (on) UI.toast(pl ? 'The propeller is out of balance. Fly 10 s with the throttle held still, land, then tap Shaking under FC messages' : 'Propeller 3 is out of balance. Hover for 10 s, land, then tap Shaking under FC messages', 6000); }
  else if (b.dataset.motor === 'burst') { sim?.burst?.(on); if (on) UI.toast('A microburst ahead: a headwind first, then a strong tailwind. Full power, nose up'); }
  else if (b.dataset.motor === 'right') sim?.fault(FcSim.FAULT.MOTOR2, on ? 0 : 1);
  else sim?.fault(FcSim.FAULT.MOTOR1, on ? 0 : 1);
};
$('drain').onclick = () => sim?.fault(FcSim.FAULT.BATTERY, 0.12);
// Rising air: worked out five times a second where the aircraft is, and eased in. Birds circle in the nearest thermal,
// as they do in real life: fly there and it carries you up.
const airUp = window.__airUp = { now: 0, want: 0, due: 0, T: null, birds: null, key: '' };
function stepLift(dtS) {
  if (!sim?.lift) return;
  const on = $('simAir').checked && $('simLift').checked && st && !replay.on;
  if ((airUp.due -= dtS) <= 0) {
    airUp.due = 0.2; airUp.want = 0; airUp.T = null;
    if (on) {
      const { P } = viewScale(), O = org(), x = -st.east * P + O.x, z = st.north * P + O.z, v = +$('wind').value, from = +$('windDir').value * Math.PI / 180;
      const look = (a, b) => (world.on ? world.groundAt(a, b, undefined, true) : { terrain: 0 }), wet = (a, b) => !!look(a, b).water, sun = sunPower(atmos.sunEl, atmos.weather), t = Date.now() / 1000;
      airUp.want = st.onGround ? 0 : liftAt({ x, z, h: Math.max(0, st.height * P - look(x, z).terrain), t, sun, windX: v * Math.sin(from), windZ: -v * Math.cos(from), height: (a, b) => look(a, b).terrain, wet });
      airUp.T = sun > 0.25 ? nearest(x, z, t, wet) : null; if (airUp.T) airUp.T.y = look(airUp.T.x, airUp.T.z).terrain;
    }
  }
  airUp.now += (airUp.want - airUp.now) * Math.min(1, dtS * 2); sim.lift(on ? airUp.now : 0);
}
function drawBirds(t) {
  const T = airUp.T; if (!T || !scene) { if (airUp.birds) airUp.birds.visible = false; return; }
  if (!airUp.birds) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.55, 0, 0, -0.5, 1.5, 0.28, -0.05, 0, 0, 0.55, -1.5, 0.28, -0.05, 0, 0, -0.5, 0, 0, -0.4, 0.22, 0, -0.95, -0.22, 0, -0.95], 3)); g.computeVertexNormals();
    airUp.birds = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: 0x3a3128, side: THREE.DoubleSide }), 7); airUp.birds.frustumCulled = false; scene.add(airUp.birds); airUp.o = new THREE.Object3D();
  }
  const B = airUp.birds, o = airUp.o; B.visible = true;
  for (let i = 0; i < 7; i++) { const R = T.R * (0.22 + 0.05 * i), a = t * 9.5 / R + i * 2.4, y = T.y + 120 + i * 17 + 25 * Math.sin(t * 0.03 + i); o.position.set(T.x + Math.cos(a) * R, y, T.z + Math.sin(a) * R); o.rotation.set(0, -a, 0.45); o.scale.setScalar(1); o.updateMatrix(); B.setMatrixAt(i, o.matrix); }
  B.instanceMatrix.needsUpdate = true;
}
function applyWind() {
  const v = +$('wind').value, from = +$('windDir').value * Math.PI / 180, g = +$('gust').value;
  $('windV').textContent = v; $('gustV').textContent = g;
  sim?.wind(-v * Math.cos(from), -v * Math.sin(from), g);   // blowing FROM that direction
  sim?.air?.($('simAir').checked, fieldElev);
}
for (const id of ['wind', 'windDir', 'gust', 'simAir']) $(id).addEventListener('input', applyWind);
$('loss').addEventListener('input', () => { $('lossV').textContent = $('loss').value; sim?.fault(FcSim.FAULT.RADIO_LOSS, +$('loss').value / 100); });

// Setup menu over "USB": only the commands that answer at once (the live views
// wait for a key forever, which would freeze the page).
const SAFE = /^(h|\?|s|b|check|spectrum|trim|trim save|params|defaults|set \S+ -?[\d.]+)$/;
$('cmdForm').onsubmit = e => {
  e.preventDefault();
  const c = $('cmd').value.trim();
  if (!c || !sim) return;
  if (!SAFE.test(c)) { UI.toast('In the sim: h, s, check, params, set NAME VALUE, defaults, b (planes also trim). The live views and calibrations need the real board.', 5000); return; }
  if (st && st.armed) { UI.toast('The setup menu only works while disarmed.'); return; }
  sim.key(`${c}\n`); $('cmd').value = '';
};
$('cmdCheck').onclick = () => { $('cmd').value = 'check'; $('cmdForm').requestSubmit(); };
// The shake spectrum as a picture: the firmware prints it, this waits for its last line.
$('cmdSpec').onclick = () => {
  if (!sim || !st) return;
  if (st.armed) { UI.toast('Land and disarm first: it is worked out after the flight.'); return; }
  if (paused) { UI.toast('Press Resume first'); return; }
  const old = sim.console().length; $('cmd').value = 'spectrum'; $('cmdForm').requestSubmit();
  let n = 0; const wait = setInterval(() => {
    const all = sim ? sim.console() : '', t = all.length >= old ? all.slice(old) : all;
    if (/No spectrum yet/.test(t)) { clearInterval(wait); UI.toast(`Nothing recorded yet: ${aircraft > 0 ? 'fly 10 s with the throttle held still' : 'hover for 10 s'}, land, then tap Shaking`, 5000); }
    else if (/\(spectrum end\)/.test(t)) { clearInterval(wait); SpectrumView.open(t); }
    else if (++n > 20) clearInterval(wait);
  }, 150);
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
  Object.assign(padSm, { yawX: 0, pitchY: 0, rollX: 0 }); Object.assign(kbStick, { roll: 0, pitch: 0, yaw: 0 });
  fault.link = 0; sim.link(0);
  for (const b of document.querySelectorAll('.fly-faults button.on')) b.classList.remove('on');
  for (const id of [FcSim.FAULT.IMU, FcSim.FAULT.BARO, FcSim.FAULT.COMPASS, FcSim.FAULT.GPS]) sim.fault(id, 0);
  for (let m = 0; m < 4; m++) { sim.fault(FcSim.FAULT.MOTOR1 + m, 1); sim.fault(FcSim.FAULT.PROP1 + m, 0); }
  if (sim.tx) sim.tx.broken = 255;                   // (its button was reset, the broken throttle wire was not: the next flight could not arm)
}

// ----------------------------------------------------------------- record ---
// REC saves the flight to the flight log, as the quad's telemetry would show it.
const rec = { on: false, start: 0, frames: [], last: -1 };
function record() {
  if (!rec.on || st.t - rec.last < 0.1) return;
  rec.last = st.t;
  const r1 = (x, d = 1) => Number.isFinite(x) ? +x.toFixed(d) : null;
  const gs = Math.hypot(st.vN, st.vE), cell = Number.isFinite(st.fcVolts) ? st.fcVolts / 3 : null;
  rec.frames.push([Math.round((st.t - rec.t0) * 1000), r1(st.fcPitch), r1(st.fcRoll), Math.round(r1(st.fcHeading) ?? 0),
    r1(gs * 1.94384), Math.round((Number.isFinite(st.baroH) ? st.baroH : 0) * 3.28084), Math.round((Number.isFinite(st.baroVs) ? st.baroVs : 0) * 196.85),
    cell == null ? null : r1(Math.max(0, Math.min(100, (cell - 3.3) / 0.9 * 100))), st.sats, null,
    r1(st.lat, 6) ?? 0, r1(st.lon, 6) ?? 0, null, st.phase, st.event]);
}
function stopRec() {
  rec.on = false; $('rec').classList.remove('on'); $('rec').textContent = 'REC';
  if (rec.frames.length < 10) { UI.toast('Too short to save'); return; }
  const dur = Math.round((st.t - rec.t0) * 1000);
  const session = { id: rec.start, start: rec.start, end: rec.start + dur, aircraft: `${CRAFT_NAMES[aircraft]} (sim)`,
                    source: aircraft > 0 ? 'plane' : 'quad', fields: Sessions.FIELDS, frames: rec.frames, sim: rec.at };
  Sessions.add(session).then(() => UI.toast('Flight saved · see Settings → Flight log')).catch(e => UI.toast(`Could not save: ${e.message}`));
}
$('rec').onclick = () => {
  if (!st) return;
  if (rec.on) { stopRec(); return; }
  { const p = wxz(); Object.assign(rec, { on: true, start: Date.now(), t0: st.t, frames: [], last: -1, at: { place: $('hwPlace').value, x: p.x, z: p.z } }); }
  $('rec').classList.add('on'); $('rec').textContent = 'STOP';
};

// -------------------------------------------------------------- 3D scene ---
const host = $('scene');
let renderer = null;
// No logarithmic depth buffer: it writes depth per pixel, which turns off the GPU's early depth test, so every
// hidden surface got fully shaded (measured: the city ran ~2x slower at phone pixel loads). Precision comes from
// an adaptive near plane instead (see renderFrame), and the cockpit is drawn in its own pass. No MSAA on touch
// screens: their dense pixels hide the edges, and it costs fill rate.
try { renderer = new THREE.WebGLRenderer({ antialias: !matchMedia('(pointer: coarse)').matches, powerPreference: 'high-performance' }); }   // no flicker between the ground, grid and pad
catch { host.textContent = 'This device can\'t show 3D (no WebGL). The instruments and map still work.'; }
const scene = new THREE.Scene();
// Sky: a big sphere, light blue at the horizon, deeper above
const skyMesh = (() => {
  const g = new THREE.SphereGeometry(900, 32, 16), col = [], top = new THREE.Color(0x2a5c9a), hor = new THREE.Color(0xc9d8e6);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = Math.max(0, p.getY(i) / 900); const c = hor.clone().lerp(top, Math.pow(k, 0.5)); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }));
  scene.add(m); return m;
})();
scene.fog = new THREE.Fog(0xc9d8e6, 140, 800);   // distant haze, the colour of the horizon
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 2000); camera.layers.enableAll();   // layer 1 = the aircraft + its cockpit (own pass in the cockpit view)
const hemi = new THREE.HemisphereLight(0xeaf2ff, 0x3a4a2a, 1.1); scene.add(hemi); hemi.layers.enableAll();
const sun = new THREE.DirectionalLight(0xfff1dc, 2.6); sun.position.set(30, 60, -20); scene.add(sun); scene.add(sun.target); sun.layers.enableAll(); sun.shadow.camera.layers.enableAll();
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 200 });
sun.shadow.bias = -0.0005;
const SUN_DIR = new THREE.Vector3(30, 60, -20).normalize();   // moved by the time of day (atmos.js)
const sunSprites = [];

// Ground (x = west, z = north, y = up; metres), a 5 m grid, the landing pad at home
// Grass: a seamless noise tile (patches, mown stripes, blades) that stays put on the ground as the camera moves
const GRASS_M = 18;
const grassTex = (() => {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'); let r = 3;
  const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  g.fillStyle = '#4b6537'; g.fillRect(0, 0, N, N);
  const wrapDraw = (x, y, rad, fn) => { for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) if (x + ox > -rad && x + ox < N + rad && y + oy > -rad && y + oy < N + rad) fn(x + ox, y + oy); };
  const tones = ['#5a7742', '#3f5730', '#62803f', '#46603a', '#6d7f49', '#536b3a'];
  for (let i = 0; i < 900; i++) {
    const x = rnd() * N, y = rnd() * N, rad = 6 + rnd() * 46, col = tones[(rnd() * tones.length) | 0];
    g.globalAlpha = 0.16 + rnd() * 0.16;
    wrapDraw(x, y, rad, (px, py) => { const gr = g.createRadialGradient(px, py, 0, px, py, rad); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(px - rad, py - rad, rad * 2, rad * 2); });
  }
  g.globalAlpha = 0.07; g.fillStyle = '#9fb36a';                       // faint mown stripes
  for (let y = 0; y < N; y += 64) g.fillRect(0, y, N, 32);
  for (let i = 0; i < 14000; i++) {                                    // blades
    const x = rnd() * N, y = rnd() * N, l = 1 + rnd() * 3;
    g.globalAlpha = 0.25 + rnd() * 0.3; g.strokeStyle = rnd() < 0.5 ? '#7a9653' : '#33472a';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 1.5, y - l); g.stroke();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(4000 / GRASS_M, 4000 / GRASS_M);
  if (renderer) t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
})();
const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: 0xffffff, map: grassTex, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05; ground.receiveShadow = true; scene.add(ground);
const grid = new THREE.GridHelper(200, 40, 0x5f7748, 0x4a6039); grid.position.y = 0.01;
grid.material.transparent = true; grid.material.opacity = 0.28; scene.add(grid);   // faint: thin far-away lines shimmer
const padGroup = new THREE.Group(); scene.add(padGroup);
const pad = new THREE.Mesh(new THREE.RingGeometry(0.98, 1.06, 64), new THREE.MeshStandardMaterial({ color: 0xd9a21a, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
pad.rotation.x = -Math.PI / 2; pad.position.y = 0.032; padGroup.add(pad);
const padFill = new THREE.Mesh(new THREE.CircleGeometry(1.1, 64), new THREE.MeshStandardMaterial({ color: 0x55585c, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
padFill.rotation.x = -Math.PI / 2; padFill.position.y = 0.018; padFill.receiveShadow = true; padGroup.add(padFill);
{ // a painted white "H" on a concrete pad, like a real helipad
  const hm = new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  for (const [w, d, x] of [[0.12, 0.9, 0.3], [0.12, 0.9, -0.3], [0.6, 0.12, 0]]) {
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(w, d), hm); bar.rotation.x = -Math.PI / 2; bar.position.set(x, 0.045, 0); padGroup.add(bar);
  }
}
// Fixed-wing asphalt runway strip (70 m x 6 m north-south, threshold at z = -15..+55)
const runway = new THREE.Group(); runway.visible = false; scene.add(runway);
{
  // asphalt: aggregate grain, patched slabs, darker rubber in the touchdown zones and the centre
  const at = document.createElement('canvas'); at.width = 256; at.height = 2048;
  { const g = at.getContext('2d'); g.fillStyle = '#3a3d42'; g.fillRect(0, 0, 256, 2048);
    for (let i = 0; i < 9000; i++) { const v = 40 + Math.random() * 40 | 0; g.fillStyle = `rgba(${v},${v + 2},${v + 5},${0.35 + Math.random() * 0.4})`; g.fillRect(Math.random() * 256, Math.random() * 2048, 1 + Math.random() * 2, 1 + Math.random() * 2); }
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '20,22,26' : '80,82,86'},${0.05 + Math.random() * 0.08})`; g.fillRect(Math.random() * 200, Math.random() * 2000, 30 + Math.random() * 80, 40 + Math.random() * 160); }
    for (const z0 of [80, 1720]) for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(12,12,14,${0.06 + Math.random() * 0.1})`; g.lineWidth = 2 + Math.random() * 5; const x = 128 + (Math.random() - 0.5) * 110, y = z0 + Math.random() * 260; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 6, y + 30 + Math.random() * 90); g.stroke(); }
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1; for (let y = 0; y < 2048; y += 171) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y + 2); g.stroke(); } }
  const asphalt = new THREE.CanvasTexture(at); asphalt.colorSpace = THREE.SRGBColorSpace; asphalt.anisotropy = 8;
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(6, 72), new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
  runway.userData.surface = strip.material;   // wet in the rain (shinier, darker)
  strip.rotation.x = -Math.PI / 2; strip.position.set(0, 0.02, 20); strip.receiveShadow = true; runway.add(strip);
  const paint = new THREE.MeshBasicMaterial({ color: 0xe6e8ee, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  for (const ex of [-2.85, 2.85]) {
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 71), paint); edge.rotation.x = -Math.PI / 2; edge.position.set(ex, 0.032, 20); runway.add(edge);
  }
  for (let z = -8; z <= 46; z += 5) {                // centreline starts after the threshold bars, as on a real runway
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 2.4), paint); dash.rotation.x = -Math.PI / 2; dash.position.set(0, 0.038, z); runway.add(dash);
  }
  for (const zt of [-15, 55]) for (let kx = -2.2; kx <= 2.21; kx += 0.88) {
    const key = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 2.2), paint); key.rotation.x = -Math.PI / 2; key.position.set(kx, 0.042, zt + (zt < 0 ? 1.5 : -1.5)); runway.add(key);
  }
  const rp = [], rc = [];
  for (let z = -15; z <= 55; z += 10) for (const ex of [-3.1, 3.1]) { rp.push(ex, 0.08, z); rc.push(1, 0.92, 0.72); }
  for (let kx = -2.4; kx <= 2.41; kx += 1.2) { rp.push(kx, 0.08, -15.5); rc.push(0.15, 1, 0.35); rp.push(kx, 0.08, 55.5); rc.push(1, 0.15, 0.1); }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3));
  rg.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3));
  const rm = new THREE.PointsMaterial({ size: 0.45, vertexColors: true, transparent: true, opacity: 0, sizeAttenuation: true, depthWrite: false });
  runway.userData.lights = rm;
  runway.add(new THREE.Points(rg, rm));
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
let satGen = 0;
function clearSatLayers() {
  for (const g of satLayers.splice(0)) { disposeTree(g); scene.remove(g); }
}
async function satLayer(lat0, lon0, z, n, yLift, holes = false, gen = satGen) {
  const cx = Math.floor(lon2x(lon0, z)), cy = Math.floor(lat2y(lat0, z)), h = Math.floor(n / 2);
  const cv = document.createElement('canvas'); cv.width = cv.height = 256 * n;
  const ctx = cv.getContext('2d');
  if (!holes) { ctx.fillStyle = '#3d5230'; ctx.fillRect(0, 0, cv.width, cv.height); }
  let ok = 0;
  await Promise.all([...Array(n * n)].map((_, i) => new Promise(res => {
    const tx_ = i % n, ty = Math.floor(i / n), img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => { if (gen === satGen && !(holes && isNoData(img))) { ctx.drawImage(img, tx_ * 256, ty * 256); ok++; } res(); };
    img.onerror = () => res();
    img.src = SAT_URL(z, cy - h + ty, cx - h + tx_);
  })));
  if (!ok || gen !== satGen) return false;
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
async function loadSatellite(lat, lon, gen = ++satGen) {
  clearSatLayers();
  const on = $('hwSat').checked;
  trees.visible = true; grid.visible = true; $('satCredit').hidden = true;
  if (!on) return;
  // zoom 15 (~5 km), 18 (~1 km), and 19 (~0.7 km, ~0.3 m per pixel) around the pad
  // where there are photos that sharp (elsewhere 18 shows through)
  const far = await satLayer(lat, lon, 15, 5, -0.04, false, gen);
  if (gen !== satGen) return;
  const near = await satLayer(lat, lon, 18, 7, -0.02, false, gen);
  if (gen !== satGen) return;
  const sharp = await satLayer(lat, lon, 19, 9, 0.0, true, gen);
  if (gen !== satGen) return;
  if (far || near || sharp) { trees.visible = false; grid.visible = false; $('satCredit').hidden = false; }
  else UI.toast('Satellite ground needs an internet connection the first time: showing the plain field.', 4000);
}

// The real 3D world (js/world3d.js): real terrain, imagery draped on it, real
// buildings. Off (or offline) = the practice field with flat satellite ground.
// Two worlds behind the same calls: the real Addis map (world3d.js) and the generated valley
// (js/worldgen/). `world` is whichever one you start in.
const earth = createWorld(THREE, { scene, renderer, quality: () => LIFE.q, ultra: () => LIFE.ultra });
let valley = null, curWorld = earth;
const inValley = () => curWorld === valley && !!valley;
const world = new Proxy({}, { get: (_, k) => { const v = curWorld[k]; return typeof v === 'function' ? v.bind(curWorld) : v; } });
function pickWorld(gen) {
  const next = gen && renderer ? (valley ||= createValley(THREE, { scene, renderer, quality: () => LIFE.q, ultra: () => LIFE.ultra, phone: touchDev, sunDir: SUN_DIR, weather: () => atmos.weather, sunEl: () => atmos.sunEl,
    onError: () => { if (inValley()) worldMsg('Part of the valley could not be built.', 'Reload the world', () => location.reload()); } })) : earth;
  if (valley && touchDev && LIFE.q === 'medium' && !LIFE.ultra) valley.tune.rs ||= PHONE_RS;
  if (next !== curWorld) { curWorld.disable(); curWorld = next; satGen++; satFor = ''; }   // (a load still running for the old place no longer counts)
}
let worldBuilding = null;                              // the footprint the aircraft is over (walls vs roofs)
const SAT_CREDIT = 'Imagery © Esri, Maxar, Earthstar Geographics';
const worldCredit = () => inValley() ? (world.stage ? `${world.stage}…` : world.credit) : matchMedia('(max-width: 700px)').matches ? '© OpenStreetMap contributors · Google Open Buildings · Terrain Tiles' : world.credit;
function applyWorldLook(on) {
  ground.visible = !on; grid.visible = trees.visible = !on && !satLayers.length;
  cloudShadows.visible = !on && LIFE.q !== 'low';
  camera.far = on ? 90000 : 2000; camera.updateProjectionMatrix();
  skyMesh.scale.setScalar(on ? 60 : 1); skyMesh.material.visible = !inValley(); for (const s of sunSprites) s.material.visible = !inValley();
  cloudMesh.visible = !inValley(); if (renderer) renderer.setPixelRatio(resNow());
  const fog = on ? { high: [2500, 32000], medium: [1800, 22000], low: [1200, 12000] }[LIFE.q] : [140, 800];
  scene.fog.near = fog[0]; scene.fog.far = fog[1];
  $('satCredit').textContent = on ? worldCredit() : SAT_CREDIT;
  if (on) $('satCredit').hidden = false;
}
async function loadGround(lat, lon) {
  const gen = ++satGen;
  if ($('hwWorld').checked) {
    clearSatLayers();
    $('satCredit').textContent = inValley() ? 'Building the valley…' : 'Loading the real world…'; $('satCredit').hidden = false;
    const ok = await world.enable(lat, lon, { flatten: !onRealRunway }).catch(e => { console.error(e); return false; });
    if (gen !== satGen) return;
    if (ok) { applyWorldLook(true); return; }
    // the practice field instead, completely (its own sky, runway and pad); satFor = '' makes the next power-up try again
    satFor = ''; world.disable(); pickWorld(false); onRealRunway = false; fieldElev = 0; applyWind();
    worldMsg('The 3D world did not load (it needs an internet connection the first time). This is the practice field.', 'Try again', () => restartFrom());
  } else world.disable();
  applyWorldLook(false);
  loadSatellite(lat, lon, satGen);
}

// Posts every 10 m near home and a ring of trees further out: something to judge height and distance by
const fieldPosts = new THREE.Group(); scene.add(fieldPosts);   // (a practice-field thing: hidden at a real airport)
for (const [x, z] of [[10, 10], [-10, 10], [10, -10], [-10, -10], [0, 25], [25, 0], [-25, 0], [0, -25], [30, 30], [-30, 30]]) {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2, 8), new THREE.MeshStandardMaterial({ color: 0x8b93a2 }));
  post.position.set(x, 1, z); fieldPosts.add(post);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.3, 0.45), new THREE.MeshStandardMaterial({ color: 0xf1ab15 }));
  flag.position.set(x, 1.85, z + 0.22); fieldPosts.add(flag);
}
{
  scene.add(trees);
  const trunkM = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 1 });
  const leafMs = [0x2f5a2a, 0x3d6a2e, 0x27492a, 0x4f7434].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, flatShading: true }));
  let r = 7;
  for (let i = 0; i < 70; i++) {
    r = (r * 9301 + 49297) % 233280; const a = r / 233280 * Math.PI * 2;
    r = (r * 9301 + 49297) % 233280; const d = 60 + r / 233280 * 140;
    r = (r * 9301 + 49297) % 233280; const h = 5 + r / 233280 * 6;
    const t = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, h * 0.35, 6), trunkM); trunk.position.y = h * 0.175; t.add(trunk);
    const leafM = leafMs[i % leafMs.length];
    if (i % 3 === 0) {                                // broadleaf: a few lumpy balls
      for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(h * (0.22 + k * 0.03), 1), leafM); b.position.set((k - 1) * h * 0.12, h * (0.52 + k * 0.1), (k % 2 - 0.5) * h * 0.1); b.castShadow = true; t.add(b); }
    } else {                                          // conifer: two stacked cones
      const crown = new THREE.Mesh(new THREE.ConeGeometry(h * 0.28, h * 0.6, 8), leafM); crown.position.y = h * 0.5; crown.castShadow = true; t.add(crown);
      const top = new THREE.Mesh(new THREE.ConeGeometry(h * 0.2, h * 0.45, 8), leafM); top.position.y = h * 0.82; top.castShadow = true; t.add(top);
    }
    t.rotation.y = i;
    t.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); trees.add(t);
  }
}
// scenery that never moves: placed once, not worked out again every frame
for (const g of [trees, fieldPosts]) g.traverse(o => { o.updateMatrix(); o.matrixAutoUpdate = false; });
scene.matrixAutoUpdate = false;
// Clouds: soft white sprites, high up (they drift with the wind; see updateLife)
const CLOUDS = []; let cloudMesh = null; const _cm = new THREE.Matrix4();
{
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,.95)'); grad.addColorStop(0.6, 'rgba(255,255,255,.5)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  // one instanced billboard mesh for every puff (it was ~100 sprites: ~100 draw calls on a phone CPU);
  // each puff keeps a light handle (sp: position, scale, visible, the shared material) for the weather code
  const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), fog: false, depthWrite: false, transparent: true });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `vec4 mvPosition = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
      mvPosition.xy += position.xy * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));   // face the camera
      gl_Position = projectionMatrix * mvPosition;`);
  };
  mat.customProgramCacheKey = () => 'hxCloudBillboard';
  cloudMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, 26 * 4); cloudMesh.frustumCulled = false; scene.add(cloudMesh);
  let r = 11;
  const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 26; i++) {
    const cl = { puffs: [], x: 0, y: 0, z: 0, w: 0 };
    const a = rnd() * Math.PI * 2, d = 250 + rnd() * 450;
    for (let k = 0; k < 4; k++) {                 // each cloud = a few puffs
      const sp = new THREE.Object3D(), w = 60 + rnd() * 70; sp.material = mat;
      sp.scale.set(w, w * 0.45, 1);
      sp.position.set(Math.cos(a) * d + (rnd() - 0.5) * 70, 160 + rnd() * 90, Math.sin(a) * d + (rnd() - 0.5) * 70);
      cl.puffs.push({ sp, x: sp.position.x, z: sp.position.z, y: sp.position.y, w }); cl.w += w / 4;
      cl.x += sp.position.x / 4; cl.y += sp.position.y / 4; cl.z += sp.position.z / 4;
    }
    CLOUDS.push(cl);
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
// The path flown (last ~60 s), so return-home and position hold are easy to judge:
// a line that fades out with age, plus breadcrumb dots every 0.1 s.
const TRAIL_N = 600;
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 3), 3));
trailGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 4), 4));
trailGeo.setDrawRange(0, 0);
const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
trail.frustumCulled = false; scene.add(trail);
const crumbs = new THREE.Points(trailGeo, new THREE.PointsMaterial({ size: 0.11, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true }));
crumbs.frustumCulled = false; crumbs.visible = false; scene.add(crumbs);   // (no dots: just the slim line)
let trailN = 0, trailT = -1;
function addTrail(x, y, z) {
  const a = trailGeo.attributes.position.array, c = trailGeo.attributes.color.array;
  if (trailN === TRAIL_N) { a.copyWithin(0, 3); trailN--; }
  a[trailN * 3] = x; a[trailN * 3 + 1] = y; a[trailN * 3 + 2] = z; trailN++;
  for (let i = 0; i < trailN; i++) {                  // newest bright yellow, oldest faded to nothing
    const k = (i + 1) / trailN;
    c[i * 4] = 1; c[i * 4 + 1] = 1; c[i * 4 + 2] = 1; c[i * 4 + 3] = k * k * 0.45;
  }
  trailGeo.setDrawRange(0, trailN);
  trailGeo.attributes.position.needsUpdate = true; trailGeo.attributes.color.needsUpdate = true;
}
let fxClear = null;   // (sim-fx.js, set further down)
function clearTrail() { fxClear?.(); trailN = 0; trailT = -1; trailGeo.setDrawRange(0, 0); }

// The saved home (where the flight controller will come back to): a glowing target
// ring with a pulse and a faint beam, only once the FC has a home.
// the next mark of your route (Sim map): a slim column of light you can see from far away, wider with distance so it never vanishes
const markLight = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: { t: { value: 0 }, a: { value: 1 }, day: { value: 1 } },
  vertexShader: 'varying float h; varying vec3 n, v; void main() { h = position.y; n = normalize(normalMatrix * vec3(normal.x, 0., normal.z)); vec4 p = modelViewMatrix * vec4(position, 1.); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
  fragmentShader: 'uniform float t, a, day; varying float h; varying vec3 n, v; void main() { float c = abs(dot(normalize(n), normalize(v))), core = smoothstep(.35, 1., c), up = pow(1. - h, 1.6), w = .75 + .25 * sin(h * 60. - t * 5.); gl_FragColor = vec4(mix(vec3(1., .62, .05), vec3(1., .9, .62), core * core * (1. - .75 * day)), a * up * (.18 + .62 * core + day * .3 * smoothstep(.1, .5, c)) * w); }' }));
markLight.visible = false; markLight.frustumCulled = false; markLight.renderOrder = 9; scene.add(markLight);
function markBeam(x, z) {
  const m = !replay.on && world.on && simMap.target; markLight.visible = !!m; if (!m) return;
  if (markLight.userData.at !== m) { markLight.userData.at = m; markLight.userData.y = world.groundAt(m.x, m.z).terrain; }
  const cd = Math.hypot(camera.position.x - m.x, camera.position.z - m.z), near = Math.hypot(x - m.x, z - m.z), r = Math.min(26, Math.max(0.6, cd * (0.0032 + 0.0018 * (1 - atmos.night))));
  markLight.position.set(m.x, markLight.userData.y, m.z); markLight.scale.set(r, 260 + Math.min(900, cd * 0.16), r);
  markLight.material.uniforms.day.value = 1 - atmos.night; markLight.material.uniforms.t.value = performance.now() / 1000; markLight.material.uniforms.a.value = Math.min(1, Math.max(0.25, near / 120));   // fades as you arrive
}
const homeRing = new THREE.Group(); homeRing.visible = false; scene.add(homeRing);
const homeGlow = (r0, r1, op) => {
  const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 64), new THREE.MeshBasicMaterial({ color: 0xf1ab15, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.04; homeRing.add(m); return m;
};
homeGlow(1.45, 1.53, 0.3);
const homePulse = homeGlow(1.5, 1.58, 0.3);
{
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.22, 14, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xf1ab15, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  beam.position.y = 7; beam.visible = false; homeRing.add(beam);
}

const quad = new THREE.Group(), body = new THREE.Group();
body.scale.setScalar(0.01);                                  // models are built in cm
quad.add(body); scene.add(quad);
quad.rotation.order = 'YXZ';
let hubs = [], discs = [], planeCtrls = { ailL: null, ailR: null, ele: null, rud: null, nose: null, prop: null, propDisc: null, propR: null, propDiscR: null };
let propPhase = 0;

// --------------------------------------------- realism: light, air and life ---
// Sky reflections on the paint and glass, a sun, nav lights and strobes, a soft
// contact shadow, prop-wash dust, drifting clouds with shadows, birds. On a slow
// device it drops to 'low' by itself (fewer pixels, smaller shadows, no extras).
// Quality: the pilot's choice (Auto / High / Medium / Low, saved on this device).
// Auto starts at High. It ignores slow moments while the world is still loading, steps down only when
// frames stay slow, climbs back when there is room again, and on a computer never goes below Medium.
const QUAL_CHOICES = ['auto', 'ultra', 'high', 'medium', 'low'];
const qualChoice = (() => { const v = localStorage.getItem('hx.simQuality'); return QUAL_CHOICES.includes(v) ? v : 'auto'; })();
const LIFE = { choice: qualChoice, q: qualChoice === 'auto' ? (matchMedia('(pointer: coarse)').matches ? 'medium' : 'high') : qualChoice === 'ultra' ? 'high' : qualChoice, ultra: qualChoice === 'ultra',   // (phones start at Medium)
  ema: 0.016, slowFor: 0, t0: performance.now(), fps: 60 };
// 3D resolution. GPU cost grows with the square of this, so phones (touch, often 3× screens) are capped
// lower: 1.75 on High is still sharp, but ~2× fewer pixels than 2.5. (Instruments/map keep full sharpness.)
const touchDev = matchMedia('(pointer: coarse)').matches;
// Auto on a full screen (far more pixels than the window): no more than the chip can fill smoothly. High and Ultra draw them all.
const PIXELS = { high: 3.5e6, medium: 2.6e6, low: 1.6e6 };
const resNow = () => { const d = qualDpr(LIFE.q), h = document.getElementById('scene'), px = h ? h.clientWidth * h.clientHeight * d * d : 0; return d * (touchDev || !px || LIFE.choice !== 'auto' ? 1 : Math.min(1, Math.sqrt(PIXELS[LIFE.q] / px))) * (inValley() ? LIFE.res || 1 : 1); };   // (the valley trims resolution in small steps, see updateLife)
const qualDpr = q => { const d = devicePixelRatio || 1; const cap = touchDev ? (inValley() ? { high: 2.2, medium: 2, low: 1.5 } : { high: 1.75, medium: 1.5, low: 1.2 }) : { high: 2, medium: 1.75, low: 1.25 }; if (LIFE.ultra) return touchDev ? Math.min(d, 2.5) : Math.min(3, Math.max(2, d * 1.2)); return Math.min(cap[q] || cap.medium, d); };   // (native crispness on High; Ultra supersamples)
const RES_MIN = touchDev ? 0.62 : 0.84;
const PHONE_RS = 0.62;   // share of the picture's width and height drawn fresh each frame on a phone; the rest comes from the frames before
const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,.85)');
  gr.addColorStop(0.45, 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const softTex = (() => {                               // shadow / dust puff: soft-edged disc
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
// Image-based light: the same sky (and a bright sun) as an environment map, so metal,
// paint and canopy glass pick up real reflections.
if (renderer) {
  const env = new THREE.Scene();
  const sg = new THREE.SphereGeometry(10, 32, 16), col = [], top = new THREE.Color(0x2a5c9a), hor = new THREE.Color(0xc9d8e6), gnd = new THREE.Color(0x3f5232);
  for (let i = 0, p = sg.attributes.position; i < p.count; i++) {
    const k = p.getY(i) / 10, c = k >= 0 ? hor.clone().lerp(top, Math.pow(k, 0.5)) : hor.clone().lerp(gnd, Math.min(1, -k * 6));
    col.push(c.r, c.g, c.b);
  }
  sg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  env.add(new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const sunBall = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff1dc).multiplyScalar(40) }));
  sunBall.position.copy(SUN_DIR).multiplyScalar(9); env.add(sunBall);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.userData.envRT = pm.fromScene(env, 0.03); scene.environment = scene.userData.envRT.texture; pm.dispose();   // (atmos.js replaces and frees it)
  scene.environmentIntensity = 0.7;
}
// The sun in the sky (rides on the sky dome, which follows the camera)
{
  const mk = (s, o, c) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, opacity: o, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, toneMapped: false })); sp.scale.setScalar(s); sp.position.copy(SUN_DIR).multiplyScalar(850); skyMesh.add(sp); return sp; };
  sunSprites.push(mk(260, 0.35, 0xffe2b0), mk(70, 1, 0xffffff));
}
// Time of day and weather (js/atmos.js): the sun where it really is, sky, light, clouds, rain, mist
const atmos = createAtmosphere(THREE, { scene, renderer, skyMesh, sun, hemi, sunDir: SUN_DIR, sunSprites, clouds: CLOUDS, glowTex });
{
  const tSel = $('simTime'), wSel = $('simWeather');
  tSel.value = localStorage.getItem('hx.simTime') || 'now'; wSel.value = localStorage.getItem('hx.simWeather') || 'few';
  const set = () => { atmos.set({ time: tSel.value, weather: wSel.value }); localStorage.setItem('hx.simTime', tSel.value); localStorage.setItem('hx.simWeather', wSel.value); };
  tSel.onchange = wSel.onchange = set; set();
  // Brightness: a plain exposure control, so an evening "Now" or an overcast sky is
  // still easy to see. Saved on this device.
  const bSel = $('simBright');
  if (bSel) {
    bSel.value = localStorage.getItem('hx.simBright') || '1.2';
    const applyBright = () => { const v = +bSel.value; if (renderer) renderer.toneMappingExposure = v; $('simBrightV').textContent = Math.round(v * 100); localStorage.setItem('hx.simBright', bSel.value); };
    bSel.addEventListener('input', applyBright); applyBright();
  }
}
// Landing light (planes) and the aircraft's own glow at night
const landLight = new THREE.SpotLight(0xfff4e0, 0, 120, 0.32, 0.5, 1.2);
landLight.position.set(0, 0.14, 0.40); landLight.target.position.set(0, -0.35, 10); quad.add(landLight, landLight.target);
// Tire smoke, skid marks, spray, wing vortices, contrails, reheat flames, helicopter downwash (sim-fx.js)
const fx = createSimFx(THREE, scene), fxTips = [new THREE.Vector3(), new THREE.Vector3()], fxDir = new THREE.Vector3(); fxClear = fx.clear;
// Cockpit windshield rain streaks overlay (drawn dynamically only while in cockpit + rain)
const rainCv = document.createElement('canvas'), rainCtx = rainCv.getContext('2d');
rainCv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;display:none';
const rainDrops = Array.from({ length: 70 }, () => ({ x: 0.08 + Math.random() * 0.84, y: 0.08 + Math.random() * 0.40, len: 0.02 + Math.random() * 0.04, sp: 0.4 + Math.random() * 0.6 }));
// Brand marks stay their true yellow (no tone mapping)
for (const grp of [homeRing]) grp.traverse(o => { if (o.material && o.material.isMeshBasicMaterial) o.material.toneMapped = false; });
trail.material.toneMapped = false; crumbs.material.toneMapped = false;

// Soft contact shadow right under the aircraft (the sun shadow does the rest)
const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: softTex, color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false }));
blob.rotation.x = -Math.PI / 2; blob.renderOrder = 1; scene.add(blob);
const blobSize = { w: 0.75, l: 0.75 };

// Nav lights / strobes (planes), arm LEDs (quad): a tiny bulb + an additive halo
const navLights = new THREE.Group(); quad.add(navLights);
function navLight(color, halo) {
  if (big()) halo *= Math.min(1, 14 / FULL[aircraft].S);
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
  const hs = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  hs.scale.setScalar(halo); if (big()) core.scale.setScalar(Math.min(1, 9 / FULL[aircraft].S)); g.add(core, hs); g.userData = { core, hs, halo }; navLights.add(g); return g;
}
const lights = { nav: [], strobes: [], beacon: null, leds: [] };
const _lv = new THREE.Vector3();
function setupLife(kind) {
  navLights.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); });
  navLights.clear(); lights.nav = []; lights.strobes = []; lights.beacon = null; lights.leds = [];
  const sp = quad.position.clone(), sr = quad.rotation.clone(), sc = quad.scale.x; quad.scale.setScalar(1);
  quad.position.set(0, 0, 0); quad.rotation.set(0, 0, 0); quad.updateMatrixWorld(true);
  const shown = o => { for (let q = o; q && q !== quad; q = q.parent) if (!q.visible || q.userData.helper) return false; return true; };
  let L = null, R = null, T = null, F = null, minZ = Infinity, maxZ = -Infinity;
  body.traverse(o => {
    if (!o.isMesh || o.isSprite || !shown(o)) return;   // (the cockpit is hidden here)
    if (kind < 0 || bigModel) for (let q = o; q; q = q.parent) if (q.userData.ctrl || bigModel?.moving.includes(q)) return;   // (not on the turning rotor, nor on the propeller's blur disc: it is far wider than it looks)
    // reflections: glass and metal pick up the sky more
    for (const m of [].concat(o.material)) if (m && m.isMeshStandardMaterial) m.envMapIntensity = m.roughness < 0.15 ? 1.8 : m.metalness > 0.6 ? 1.3 : 0.9;
    const p = o.geometry.attributes.position; if (!p) return;
    for (let i = 0; i < p.count; i++) {
      _lv.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      if (!L || _lv.x > L.x) L = _lv.clone();
      if (!R || _lv.x < R.x) R = _lv.clone();
      if (!T || _lv.y > T.y) T = _lv.clone();
      if (kind < 0 && _lv.z < -0.3 && (!F || _lv.y > F.y)) F = _lv.clone();   // a helicopter carries its beacon on the tail fin
      if (_lv.z < minZ) minZ = _lv.z; if (_lv.z > maxZ) maxZ = _lv.z;
    }
  });
  if (kind !== 0 && L && R) {
    const red = navLight(0xff2a2a, 0.22), green = navLight(0x2bff6a, 0.22);   // left wingtip red, right green (RIGHT = -x)
    red.position.copy(L).x += 0.01; green.position.copy(R).x -= 0.01;
    lights.nav.push(red, green);
    for (const p of [L, R]) { const s = navLight(0xffffff, big() ? 0.7 * Math.min(1, 4.5 / Math.min(14, FULL[aircraft].S)) : 0.7); s.position.copy(p).x += Math.sign(p.x) * 0.015; s.position.z -= 0.02; lights.strobes.push(s); }
    lights.beacon = navLight(0xff3b2a, 0.35); lights.beacon.position.copy(F || T).y += 0.01;
    blobSize.w = Math.abs(L.x - R.x) * 0.9; blobSize.l = (maxZ - minZ) * 0.9;
  } else {
    hubs.forEach(hb => {
      if (!hb) return;
      hb.getWorldPosition(_lv);
      const front = _lv.z > 0, led = navLight(front ? 0xffffff : 0xff2a2a, 0.16);
      led.position.set(_lv.x, _lv.y - 0.045, _lv.z); lights.leds.push(led);
    });
    blobSize.w = blobSize.l = L && R ? Math.abs(L.x - R.x) * 1.05 : 0.75;
  }
  quad.position.copy(sp); quad.rotation.copy(sr); quad.scale.setScalar(sc); quad.updateMatrixWorld(true);
}

// Prop-wash dust: little puffs kicked up when the rotors/prop blow on the ground
const DUST_N = 200;
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DUST_N * 3), 3));
dustGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(DUST_N * 4), 4));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.45, map: softTex, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true }));
dust.frustumCulled = false; scene.add(dust);
const dustP = Array.from({ length: DUST_N }, () => ({ age: 9, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));
let dustNext = 0, dustAcc = 0;
function spawnDust(x, y, z, vx, vy, vz, life) {
  const d = dustP[dustNext]; dustNext = (dustNext + 1) % DUST_N;
  Object.assign(d, { age: 0, life, x, y, z, vx, vy, vz });
}

// Cloud shadows sliding over the ground, and a few birds circling far off
const cloudShadows = new THREE.Group(); scene.add(cloudShadows);
const shadowMat = new THREE.MeshBasicMaterial({ map: softTex, color: 0x000000, transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false });
for (const cl of CLOUDS) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowMat); m.rotation.x = -Math.PI / 2;
  m.scale.set(cl.w * 1.3, cl.w * 0.8, 1); m.renderOrder = 1; cl.shadow = m; cloudShadows.add(m);
}
let cloudDrift = { x: 0, z: 0 };
const birds = new THREE.Group(); scene.add(birds);
{
  const bm = new THREE.MeshBasicMaterial({ color: 0x1c2026, side: THREE.DoubleSide });
  const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.08, 0.5, 0, -0.02], 3));
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Group(), l = new THREE.Mesh(wing, bm), r = new THREE.Mesh(wing, bm);
    r.scale.x = -1; b.add(l, r); b.userData = { l, r, ph: i * 0.9, rad: 26 + (i % 3) * 7, h: 38 + (i % 4) * 4 };
    birds.add(b);
  }
  birds.position.set(-70, 0, 140);
}

function setQuality(q) {
  if (touchDev && inValley()) world.tune.rs = q === 'medium' && !LIFE.ultra ? PHONE_RS : 0;
  LIFE.q = q; LIFE.slowFor = LIFE.fastFor = 0; LIFE.t0 = performance.now();
  if (!renderer) return;
  const low = q === 'low';
  renderer.setPixelRatio(resNow());
  const sm = LIFE.ultra ? 4096 : q === 'high' ? 2048 : q === 'medium' ? 1024 : 512;
  sun.shadow.mapSize.set(sm, sm);
  if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  birds.visible = !low; cloudShadows.visible = !world.on && !low; dust.visible = false;   // (no puffs behind the aircraft; no flat cloud shadows over real terrain)
  try { resize(); } catch { /* not yet set up: the first resize uses the new ratio */ }
  syncQualBtn();
}
function syncQualBtn() {
  const b = document.getElementById('qualBtn'); if (!b) return;
  const name = { high: 'High', medium: 'Med', low: 'Low' }[LIFE.q];
  b.textContent = LIFE.ultra ? 'Ultra' : LIFE.choice === 'auto' ? `Auto · ${name}` : name;
}
function chooseQuality(c) {
  LIFE.choice = c; localStorage.setItem('hx.simQuality', c);
  LIFE.wait = 0; LIFE.res = 1; LIFE.ultra = c === 'ultra'; setQuality(LIFE.ultra ? 'high' : c === 'auto' ? (touchDev ? 'medium' : 'high') : c);
}
{
  const b = document.getElementById('qualBtn');
  if (b) b.onclick = () => { chooseQuality(QUAL_CHOICES[(QUAL_CHOICES.indexOf(LIFE.choice) + 1) % QUAL_CHOICES.length]); UI.toast(`Graphics: ${b.textContent}`, 1400); };
}

const _fwd = new THREE.Vector3();
function updateLife(dtS, x, y, z, hdg) {
  const S = quad.scale.x;
  const now = performance.now(), t = now / 1000;
  // frame timing (FPS counter: F key) and Auto quality: under ~35 fps for 3 s = one tier down
  if (dtS > 0 && dtS < 0.25) {
    LIFE.ema += (dtS - LIFE.ema) * (1 - Math.exp(-dtS * 3)); LIFE.fps = 1 / LIFE.ema;
    if (dtS < 0.09 && now - LIFE.t0 > (LIFE.warm ? 5000 : touchDev ? 9000 : 20000) && LIFE.choice === 'auto') {
      LIFE.warm = true;                                 // (the first 20 s are loading, not flying)
      LIFE.slowFor = LIFE.ema > 0.029 ? LIFE.slowFor + dtS : 0;
      LIFE.fastFor = LIFE.ema < 0.019 ? (LIFE.fastFor || 0) + dtS : 0;
      if (inValley() && touchDev && LIFE.q !== 'low') {  // phones: the picture stays sharp (the screen size never changes), only how much of it is drawn fresh each frame moves
        const T = world.tune; T.rs ||= PHONE_RS; LIFE.dn = LIFE.ema > 1 / 40 ? (LIFE.dn || 0) + dtS : 0; LIFE.up = LIFE.ema < 1 / 56 ? (LIFE.up || 0) + dtS : 0;
        if (LIFE.dn > 0.9 && T.rs > 0.45) { T.rs = Math.max(0.45, T.rs * 0.9); LIFE.dn = 0; LIFE.hold = now + 12000; }
        else if (LIFE.up > 4 && T.rs < 0.85 && now > (LIFE.hold || 0)) { T.rs = Math.min(0.85, T.rs * 1.07); LIFE.up = 0; }
        if (T.rs > 0.45) LIFE.slowFor = 0;
      } else if (inValley()) {                          // keep it smooth without a visible jump: resolution moves by a few percent
        LIFE.res ||= 1; LIFE.dn = LIFE.ema > 1 / 43 ? (LIFE.dn || 0) + dtS : 0; LIFE.up = LIFE.ema < 1 / 57 ? (LIFE.up || 0) + dtS : 0;
        if (LIFE.dn > 1 && LIFE.res > RES_MIN) { LIFE.res = Math.max(RES_MIN, LIFE.res * 0.93); LIFE.dn = 0; LIFE.hold = now + 9000; renderer.setPixelRatio(resNow()); }
        else if (LIFE.up > 3 && LIFE.res < 1 && now > (LIFE.hold || 0)) { LIFE.res = Math.min(1, LIFE.res * 1.06); LIFE.up = 0; renderer.setPixelRatio(resNow()); }
        if (LIFE.res > RES_MIN) LIFE.slowFor = 0;
      }
      const top = touchDev ? 'medium' : 'high', floor = touchDev ? 'low' : 'medium';
      if (LIFE.slowFor > 6 && LIFE.q !== floor) { LIFE.wait = Math.min(240, (LIFE.wait || 12) * 2); setQuality(LIFE.q === 'high' ? 'medium' : 'low'); }
      else if (LIFE.fastFor > (LIFE.wait || 12) && LIFE.q !== top && (LIFE.res || 1) > 0.95) setQuality(LIFE.q === 'low' ? 'medium' : 'high');   // (each failed climb waits twice as long)
    }
  }
  if (fpsEl && !fpsEl.hidden && now - (fpsEl._t || 0) > 250) { fpsEl._t = now; fpsEl.textContent = `${LIFE.fps.toFixed(0)} fps · ${(LIFE.ema * 1000).toFixed(1)} ms · ${LIFE.q} · ${renderer.domElement.width}×${renderer.domElement.height}`; }
  const armed = !!(st && st.armed), plane = aircraft > 0;
  // contact shadow
  const atG = world.on ? world.groundAt(x, z) : null;
  const gy = atG ? atG.ground : 0, hy = Math.max(0, y - gy) / S;
  blob.position.set(x, gy + 0.035, z); blob.rotation.z = -hdg;
  const k = Math.max(0, 1 - hy / 4);
  blob.scale.set(blobSize.w * S * (1 + hy * 0.08), blobSize.l * S * (1 + hy * 0.08), 1); const yS = y / S; dust.material.size = 0.45 * S;
  blob.material.opacity = 0.42 * k; blob.visible = k > 0.01 && cam !== 'cockpit';
  // lights
  const pw = !unpowered && ckSwitch.bat;
  for (const n of lights.nav) { n.visible = pw && ckSwitch.nav; const dk = 0.3 + 0.7 * atmos.night; n.userData.hs.material.opacity = 0.9 * dk; n.userData.hs.scale.setScalar(n.userData.halo * (0.3 + 0.16 * atmos.night)); }   // by day a small bright dot, at night a little more glow
  const sp = t % 1.25, flash = armed && (sp < 0.05 || (sp > 0.16 && sp < 0.21));
  for (const s of lights.strobes) { s.visible = flash && pw && ckSwitch.strb; const dk = 0.22 + 0.4 * atmos.night; s.userData.hs.scale.setScalar(s.userData.halo * dk); }
  if (lights.beacon) lights.beacon.visible = pw && ckSwitch.bcn;
  if (lights.beacon) { const b = (t % 1.0) < 0.14, u = lights.beacon.userData, dk = (0.3 + 0.35 * atmos.night) * u.halo / 0.35; u.hs.material.opacity = b ? 0.9 : 0.06; u.hs.scale.setScalar((b ? 0.24 : 0.1) * dk); }   // (halo: smaller on big aircraft, like the other lights)
  for (const l of lights.leds) l.userData.hs.material.opacity = !pw ? 0 : armed ? 0.95 : ((t % 1.2) < 0.6 ? 0.8 : 0.1); for (const l of lights.leds) l.userData.hs.scale.setScalar(l.userData.halo * 0.6);
  // prop-wash dust / low-water spray
  const overWater = !!atG?.water;
  if (dust.visible && st) {
    let rate = 0;
    if (plane) {
      const thr = Math.max(0, (st.esc3 - 1040) / 960);
      if (armed && thr > 0.35 && (overWater ? yS < 0.8 : (yS < 0.4 && !onDeck(x, z)))) rate = thr * (overWater ? 110 : 70);
      if (rate) {
        _fwd.set(0, 0, 1).applyQuaternion(quad.quaternion);
        dustAcc += rate * dtS;
        while (dustAcc >= 1) { dustAcc--; const s = (3 + thr * 4) * S; spawnDust(x - _fwd.x * 0.5 * S + (Math.random() - 0.5) * 0.4, gy + 0.05, z - _fwd.z * 0.5 * S + (Math.random() - 0.5) * 0.4, -_fwd.x * s + (Math.random() - 0.5) * 1.5, (overWater ? 0.55 : 0.3) + Math.random() * 0.45, -_fwd.z * s + (Math.random() - 0.5) * 1.5, 0.9 + Math.random() * 0.6); }
      }
    } else {
      const thr = [1, 2, 3, 4].reduce((a, i) => a + Math.max(0, (st[`esc${i}`] - 1040) / 960), 0) / 4;
      if (armed && thr > 0.2 && (overWater ? yS < 2.2 : (yS < 1.6 && !onDeck(x, z)))) rate = thr * (1 - yS / (overWater ? 2.2 : 1.6)) * (overWater ? 220 : 160);
      dustAcc += rate * dtS;
      while (dustAcc >= 1) {
        dustAcc--;
        const a = Math.random() * Math.PI * 2, r = (0.2 + yS * 0.25) * S, s = (1.8 + thr * 3 + Math.random()) * S;
        spawnDust(x + Math.cos(a) * r, gy + 0.04, z + Math.sin(a) * r, Math.cos(a) * s, (overWater ? 0.45 : 0.25) + Math.random() * 0.5, Math.sin(a) * s, 0.8 + Math.random() * 0.7);
      }
    }
    if (!rate) dustAcc = 0;
    const pa = dustGeo.attributes.position.array, ca = dustGeo.attributes.color.array, dmp = Math.exp(-1.8 * dtS);
    const dr = overWater ? 0.86 : 0.74, dg = overWater ? 0.93 : 0.66, db = overWater ? 0.98 : 0.52, da = overWater ? 0.18 : (plane ? 0.08 : 0.1);
    for (let i = 0; i < DUST_N; i++) {
      const d = dustP[i];
      if (d.age < d.life) {
        d.age += dtS; d.x += d.vx * dtS; d.y += d.vy * dtS; d.z += d.vz * dtS;
        d.vx *= dmp; d.vz *= dmp; d.vy = d.vy * dmp - 0.15 * dtS;
      }
      const f = d.age < d.life ? (1 - d.age / d.life) * Math.min(1, d.age * 8) : 0;
      pa[i * 3] = d.x; pa[i * 3 + 1] = Math.max(gy + 0.02, d.y); pa[i * 3 + 2] = d.z;
      ca[i * 4] = dr; ca[i * 4 + 1] = dg; ca[i * 4 + 2] = db; ca[i * 4 + 3] = f * f * da;
    }
    dustGeo.attributes.position.needsUpdate = true; dustGeo.attributes.color.needsUpdate = true;
  }
  // clouds drift with the wind (plus a light breeze aloft) and wrap around the camera
  const wN = st ? st.windN || 0 : 0, wE = st ? st.windE || 0 : 0;
  cloudDrift.x += (-wE * 0.6 - 1.2) * dtS; cloudDrift.z += (wN * 0.6 + 0.5) * dtS;
  // in the real world the clouds are real-sized: ~1-1.6 km above the field, hundreds of metres across
  if (cloudMesh.visible || cloudShadows.visible) {
    const CS = world.on ? 7 : 1;
    const cx = camera.position.x, cz = camera.position.z, W = 1500 * CS, wrap = v => ((v % W) + W * 1.5) % W - W / 2;
    const sx = -SUN_DIR.x / SUN_DIR.y, sz = -SUN_DIR.z / SUN_DIR.y;
    let ci = 0;
    for (const cl of CLOUDS) {
      const ox = wrap(cl.x * CS + cloudDrift.x - cx) - (cl.x * CS + cloudDrift.x - cx), oz = wrap(cl.z * CS + cloudDrift.z - cz) - (cl.z * CS + cloudDrift.z - cz);
      if (cloudMesh.visible) for (const p of cl.puffs) {
        p.sp.position.set(p.x * CS + cloudDrift.x + ox, p.y * CS, p.z * CS + cloudDrift.z + oz); p.sp.scale.set(p.w * CS, p.w * 0.45 * CS, 1);
        const k = p.sp.visible ? 1 : 0; _cm.makeScale(p.sp.scale.x * k, p.sp.scale.y * k, 1).setPosition(p.sp.position); cloudMesh.setMatrixAt(ci++, _cm);
      }
      if (cl.shadow && cloudShadows.visible) cl.shadow.position.set(cl.x + cloudDrift.x + ox + sx * cl.y, 0.03, cl.z + cloudDrift.z + oz + sz * cl.y);
    }
    if (cloudMesh.visible) cloudMesh.instanceMatrix.needsUpdate = true;
  }
  // birds
  if (birds.visible) for (const b of birds.children) {
    const u = b.userData, a = t * 0.18 + u.ph;
    b.position.set(Math.cos(a) * u.rad, u.h + Math.sin(t * 0.7 + u.ph) * 1.5, Math.sin(a) * u.rad);
    b.rotation.y = -a;
    const fl = Math.sin(t * 9 + u.ph * 3) * 0.55; u.l.rotation.z = fl; u.r.rotation.z = -fl;
  }
}

// A little life in the seat: engine buzz with throttle, bumps rolling on the ground, gusts
// The pilot's head: no jitter. It leans against accelerations through a soft spring
// (about 1.5 Hz, well damped, like a neck), with a gentle rumble only while rolling
// on the ground and a slow sway in gusty air. Everything is low-frequency, so it
// never strobes against the screen's frame rate.
const head = { px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, ox: 0, oy: 0, oz: 0, ux: 0, uy: 0, uz: 0, ax: 0, ay: 0, az: 0, n1: 0, n2: 0, init: false };
const _hv = new THREE.Vector3(), _hq = new THREE.Quaternion();
const smoothNoise = (t, seed) => Math.sin(t * 1.7 + seed) * 0.5 + Math.sin(t * 2.9 + seed * 2.1) * 0.3 + Math.sin(t * 4.3 + seed * 3.7) * 0.2;
function cockpitShake(eye, y, dtS = 1 / 60) {
  if (!st || paused || dtS <= 0) return;
  dtS = Math.max(1 / 240, Math.min(0.05, dtS));
  const P = quad.position;
  if (head.init && Math.hypot(P.x - head.px, P.y - head.py, P.z - head.pz) > 5) head.init = false;   // reset / new aircraft
  if (!head.init) { Object.assign(head, { px: P.x, py: P.y, pz: P.z, vx: 0, vy: 0, vz: 0, ax: 0, ay: 0, az: 0, init: true }); }
  const vx = (P.x - head.px) / dtS, vy = (P.y - head.py) / dtS, vz = (P.z - head.pz) / dtS;
  head.px = P.x; head.py = P.y; head.pz = P.z;
  const kA = 1 - Math.exp(-dtS * 6);                     // accelerations, smoothed (frame steps are noisy)
  head.ax += (Math.max(-30, Math.min(30, (vx - head.vx) / dtS)) - head.ax) * kA;
  head.ay += (Math.max(-30, Math.min(30, (vy - head.vy) / dtS)) - head.ay) * kA;
  head.az += (Math.max(-30, Math.min(30, (vz - head.vz) / dtS)) - head.az) * kA;
  head.vx = vx; head.vy = vy; head.vz = vz;
  // acceleration in the aircraft's frame -> the head is pushed the other way
  _hq.copy(quad.quaternion).invert();
  _hv.set(head.ax, head.ay, head.az).applyQuaternion(_hq);
  const s = aircraft > 0 ? 0.00020 : 0.00012;          // metres of head travel per m/s² (model scale)
  const tx = -_hv.x * s, ty = -_hv.y * s;
  const w = 2 * Math.PI * 1.5, z = 0.85, sub = Math.max(1, Math.ceil(dtS / 0.016)), h = dtS / sub;
  for (let i = 0; i < sub; i++) for (const [o, u, t] of [['ox', 'ux', tx], ['oy', 'uy', ty]]) {
    head[u] += (w * w * (t - head[o]) - 2 * z * w * head[u]) * h;
    head[o] = Math.max(-0.005, Math.min(0.005, head[o] + head[u] * h));
  }
  const t = performance.now() / 1000;
  const gs = Math.hypot(st.vN || 0, st.vE || 0), ws = Math.hypot(st.windN || 0, st.windE || 0);
  const rumble = y < 0.3 ? 0.0005 * Math.min(1, gs / 10) : 0;   // tyres on asphalt
  const sway = y > 0.3 ? 0.0004 * Math.min(1, ws / 8) : 0;       // gusts
  // stall buffet: the airframe shudders as the wing nears the stall (planes, airborne)
  const buffet = aircraft > 0 && y > 0.5 ? 0.0006 * Math.max(0, Math.min(1, ((st.aoa || 0) - 10.5) / 4)) : 0;
  eye.x += buffet * smoothNoise(t * 9.5, 3); eye.y += buffet * smoothNoise(t * 11, 5);
  eye.x += head.ox + rumble * smoothNoise(t * 3.2, 1) + sway * smoothNoise(t * 0.6, 4);
  eye.y += head.oy + rumble * smoothNoise(t * 3.6, 2) + sway * smoothNoise(t * 0.5, 7);
  // (no fore/aft eye travel: it read as an unnatural in-and-out push toward the panel)
}
setQuality(LIFE.q);
const fpsEl = document.getElementById('fpsMeter');

// ------------------------------------------------------------ 3D cockpits ---
// Built in the model's centimetres around the pilot's eye (left seat), like the real
// aircraft: instrument panel (live gauges as a texture), glareshield, windshield
// frame, door frames and side panels, and the controls moving with your sticks.
// Cessna 172: grey panel with the six-pack + radios, two yokes, centre windshield post.
// DA-40: G1000 screens, slim bubble-canopy frame (no centre post), centre stick.
const CK_EYE = { 1: [2.5, 19.6, 18.5], 2: [2.5, 19.2, 17.0], 3: [2.6, 16.9, 62.0] };
let ck = null, ckTrims = [];                                  // (trims = seats, walls, ceiling: their own fill light is dimmed at night)
// Cockpit surfaces up close: woven cloth on the light trim, grained vinyl on the dark plastics, fine
// brush marks on metal. One small noise picture, laid on from the part's own shape: sharp when you lean in.
let ckNoise = null;
function ckGrain(m, col, o) {
  const c = new THREE.Color(col), kind = (o.m ?? 0) > 0.55 ? 2 : c.r * 0.3 + c.g * 0.6 + c.b * 0.1 > 0.2 ? 0 : 1;
  if ((o.r ?? 0.85) < 0.6 && kind < 2) return;           // knobs, bezels, switches: smooth
  if (!ckNoise) {                                        // smooth noise that repeats every 256 pixels
    const N = 256, d = new Uint8Array(N * N * 4), G = 64, r = [0, 1, 2, 3].map(() => Float32Array.from({ length: G * G }, Math.random));
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let k = 0; k < 4; k++) {
      const u = x / 4, v = y / 4, a = u | 0, b = v | 0, sm = t => t * t * (3 - 2 * t), fx = sm(u - a), fy = sm(v - b), g = (p, q) => r[k][(q % G) * G + p % G];
      d[(y * N + x) * 4 + k] = 255 * ((g(a, b) * (1 - fx) + g(a + 1, b) * fx) * (1 - fy) + (g(a, b + 1) * (1 - fx) + g(a + 1, b + 1) * fx) * fy);
    }
    ckNoise = new THREE.DataTexture(d, N, N); ckNoise.wrapS = ckNoise.wrapT = THREE.RepeatWrapping; ckNoise.magFilter = THREE.LinearFilter; ckNoise.minFilter = THREE.LinearMipmapLinearFilter; ckNoise.generateMipmaps = true; ckNoise.anisotropy = 4; ckNoise.needsUpdate = true;
  }
  m.onBeforeCompile = sh => {
    sh.uniforms.uCk = { value: ckNoise };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCk, vCkN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCk = position; vCkN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uCk; varying vec3 vCk, vCkN; float ckH = 0., ckB = .5;')
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 q = vCk, n = abs(vCkN); vec2 u = n.y > max(n.x, n.z) ? q.xz : n.x > n.z ? q.zy : q.xy; float px = max(length(dFdx(q)), length(dFdy(q)));
  ckB = textureLod(uCk, u * .045, 0.).r * .6 + textureLod(uCk, u * .11 + .3, 0.).g * .4;
  ${kind === 0 ? `float a = 1. - smoothstep(.005, .016, px); vec2 w = u * 118.; float over = step(.5, fract((floor(w.x / 3.14159) + floor(w.y / 3.14159)) * .5)); ckH = (over > .5 ? abs(sin(w.x)) : abs(sin(w.y))) * a; diffuseColor.rgb *= (.90 + .16 * ckB) * (1. + (ckH - .6 * a) * .10);`
    : kind === 1 ? `float a = 1. - smoothstep(.008, .026, px); vec2 t = vec2(textureLod(uCk, u * .6, 0.).b, textureLod(uCk, u * 1.23 + .4, 0.).a); vec2 r = 1. - abs(t * 2. - 1.); ckH = (1. - r.x * r.x * .7 - r.y * r.y * .3) * a; diffuseColor.rgb *= (.86 + .26 * ckB) * (1. + (ckH - .55 * a) * .16);`
    : `diffuseColor.rgb *= (.92 + .14 * ckB) * (1. + (texture2D(uCk, u * vec2(1.4, .1)).b - .5) * .16);`} }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (ckB - .5) * .16 - ckH * .06, .05, 1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
${kind < 2 ? `{ vec3 p = -vViewPosition, dx = dFdx(p), dy = dFdy(p); float h = ckH * ${kind ? '.0020' : '.0009'}, hx = dFdx(h), hy = dFdy(h); vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float dt = dot(dx, r1); normal = normalize(abs(dt) * normal - sign(dt) * (hx * r1 + hy * r2) * float(gl_FrontFacing ? 1 : -1)); }` : ''}`);
  };
  m.customProgramCacheKey = () => 'ckGrain' + kind;
}
function buildCockpit(kind) {
  ckTrims = [];
  const [ex, ey, ez] = CK_EYE[kind], g = new THREE.Group();
  // interior surfaces get subtle woven/leather grain + window bounce fill so no wall looks flat plastic
  const trimC = document.createElement('canvas'); trimC.width = trimC.height = 128; { const tg = trimC.getContext('2d'); tg.fillStyle = '#e8e8e8'; tg.fillRect(0, 0, 128, 128); for (let i = 0; i < 2400; i++) { const v = 216 + ((i * 37) % 30); tg.fillStyle = `rgb(${v},${v},${v})`; tg.fillRect((i * 53) & 127, (i * 97) & 127, 2, 2); } }
  const trimTex = new THREE.CanvasTexture(trimC); trimTex.wrapS = trimTex.wrapT = THREE.RepeatWrapping; trimTex.repeat.set(6, 6);
  const mat = (c, o = {}) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.85, metalness: o.m ?? 0.05, side: o.side ?? THREE.FrontSide, emissive: c, emissiveIntensity: 0.22, ...(o.tex ? { bumpMap: trimTex, bumpScale: 0.015 } : {}) }); ckGrain(m, c, o); ckTrims.push(m); return m; };
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, parent = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); parent.add(o); return o; };
  const rod = (a, b, r, m) => {                          // a cylinder from point a to point b
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), len = va.distanceTo(vb);
    const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), m);
    o.position.copy(va).add(vb).multiplyScalar(0.5);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
    g.add(o); return o;
  };
  const c172 = kind === 1, q4 = kind === 3, roofed = c172 || q4, litMats = [];
  const W = 10.6, PH = 4.2, pz = ez + 7.3, top = ey - 1.5, pcy = top - PH / 2;   // the eye sits well above the glareshield: you see over the nose   // panel set further forward: the pilot sits back from it, not pressed against it
  const panelCol = c172 ? 0x3a3d40 : 0x2b2d31, trim = c172 ? 0xc9c1b0 : 0x55585e, dark = 0x15171a;
  // the panel and its live instruments
  const canvas = document.createElement('canvas'), tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 4;
  CockpitPanel.draw(canvas, kind, { tas: 0, alt: 0, vs: 0, hdg: 0, roll: 0, pitch: 0, turn: 0, slip: 0, aoa: 0, rpm: 0, volts: 12.6, amps: 0, thr: 0, failsafe: false, track: [], east: 0, north: 0 }, { w: 1280, h: 508 });
  tex.needsUpdate = true;
  const face = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.55, roughness: 0.6 });
  add(new THREE.PlaneGeometry(W, PH), face, 0, pcy, pz, 0, Math.PI, 0);
  add(new THREE.BoxGeometry(W + 0.15, PH + 0.1, 0.55), mat(panelCol), 0, pcy - 0.15, pz + 0.34);
  // the panel in 3D: raised bezels, glass with reflections, knobs and screen frames on top of the live
  // instrument texture (canvas 1280 × 508 → panel metres; the canvas's left = the pilot's left = +x)
  {
    const CW = 1280, CH = 508, PX = (u, v) => [(0.5 - u / CW) * W, pcy + (0.5 - v / CH) * PH];
    const bezelM = mat(0x111214, { r: 0.45, m: 0.3 }), knobM = mat(0x1b1c1f, { r: 0.4, m: 0.2 }), screwM = mat(0x6d7075, { r: 0.35, m: 0.8 });
    const glassM = new THREE.MeshStandardMaterial({ color: 0x0a0c10, transparent: true, opacity: 0.14, roughness: 0.04, metalness: 0.9, envMapIntensity: 1.6, depthWrite: false });
    const gauge = (u, v, rp, knob) => {
      const [x, y] = PX(u, v), r = rp / CW * W;
      add(new THREE.TorusGeometry(r * 1.03, r * 0.075, 10, 40), bezelM, x, y, pz - 0.07);                                   // bezel rim
      add(new THREE.CylinderGeometry(r * 1.1, r * 1.12, 0.16, 40, 1, true), bezelM, x, y, pz - 0.03, Math.PI / 2, 0, 0);   // the case's lip, standing off the panel
      const gl = add(new THREE.CircleGeometry(r * 1.01, 40), glassM, x, y, pz - 0.11, 0, Math.PI, 0); gl.renderOrder = 2;  // glass (catches the sky, no z-flicker)
      for (const [dx, dy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) add(new THREE.CylinderGeometry(r * 0.05, r * 0.05, 0.06, 8), screwM, x + dx * r * 1.12, y + dy * r * 1.12, pz - 0.04, Math.PI / 2, 0, 0);
      if (knob) { add(new THREE.CylinderGeometry(r * 0.15, r * 0.17, 0.32, 18), knobM, x - r * 0.88, y - r * 0.88, pz - 0.20, Math.PI / 2, 0, 0); }
    };
    if (c172) {
      const r = 76.8, gx = 1280 * 0.29, gy = 508 * 0.29, sx = r * 2.5, sy = r * 2.3, er = r * 0.72, ex = 1280 * 0.66;
      gauge(gx - sx, gy, r); gauge(gx, gy, r, true); gauge(gx + sx, gy, r, true);                  // airspeed, attitude (+ adjust knob), altimeter (+ Kollsman knob)
      gauge(gx - sx, gy + sy, r); gauge(gx, gy + sy, r, true); gauge(gx + sx, gy + sy, r);         // turn coordinator, heading (+ bug knob), VSI
      for (let i = 0; i < 3; i++) gauge(ex + er * 2.5 * i, gy, er);                                  // RPM, volts, amps
      // live canvas-textured radio stack: COM1/NAV1 + XPDR with crisp digits and soft-buttons
      const radios = [['COM1', '118.400', '121.900', '#ffa31a', 'NAV1 112.60'], ['XPDR', '1200', 'ALT · SBY', '#5eead4', 'HDG · GPS']];
      for (let i = 0; i < 2; i++) {
        const [x, y] = PX(ex + er * 2.5, gy + sy * 0.98 + i * 74), w = 3.05, h = 0.54;
        add(new THREE.BoxGeometry(w + 0.68, h + 0.08, 0.28), mat(0x16171a, { r: 0.5 }), x - 0.22, y, pz - 0.12);
        const rc = document.createElement('canvas'); rc.width = 512; rc.height = 96; const rg = rc.getContext('2d');
        const [lbl, f1, f2, col, sub] = radios[i];
        rg.fillStyle = '#121316'; rg.fillRect(0, 0, 512, 96);
        rg.fillStyle = '#2b1b04'; rg.fillRect(108, 12, 180, 44); rg.fillRect(306, 12, 174, 44);
        rg.fillStyle = '#9ca3af'; rg.font = '700 20px monospace'; rg.fillText(lbl, 16, 40);
        rg.fillStyle = col; rg.font = '700 32px monospace'; rg.fillText(f1, 118, 44); rg.fillStyle = '#fbbf24'; rg.fillText(f2, 316, 44);
        rg.fillStyle = '#cbd5e1'; rg.font = '600 18px sans-serif'; rg.fillText(sub, 112, 80);
        for (let b = 0; b < 5; b++) { rg.fillStyle = '#2c3038'; rg.fillRect(310 + b * 34, 64, 26, 20); }
        const rt = new THREE.CanvasTexture(rc); rt.colorSpace = THREE.SRGBColorSpace;
        const rm = new THREE.MeshBasicMaterial({ map: rt, toneMapped: false }); litMats.push({ m: rm, k: 'avn' });
        const rf = add(new THREE.PlaneGeometry(w - 0.12, h - 0.08), rm, x, y, pz - 0.30, 0, Math.PI, 0);
        rf.renderOrder = 2;
        add(new THREE.CylinderGeometry(0.14, 0.16, 0.30, 16), knobM, x - 1.69, y, pz - 0.34, Math.PI / 2, 0, 0);
        add(new THREE.CylinderGeometry(0.08, 0.08, 0.42, 12), knobM, x - 1.69, y, pz - 0.41, Math.PI / 2, 0, 0);
      }
    } else if (q4) {
      // five portrait displays in slim frames, the engine display in the middle
      for (let i = 0; i < 5; i++) {
        const [cx, cy] = PX(CockpitPanel.Q4.x(i) + CockpitPanel.Q4.w / 2, CockpitPanel.Q4.y + CockpitPanel.Q4.h / 2), fw = (CockpitPanel.Q4.w + 16) / CW * W, fh = (CockpitPanel.Q4.h + 16) / CH * PH, t = 0.11;
        for (const [dx, dy, bw, bh] of [[0, fh / 2, fw + t, t], [0, -fh / 2, fw + t, t * 1.5], [fw / 2, 0, t, fh], [-fw / 2, 0, t, fh]]) add(new THREE.BoxGeometry(bw, bh, 0.24), bezelM, cx + dx, cy + dy, pz - 0.12);
        const gl = add(new THREE.PlaneGeometry(fw - 0.1, fh - 0.1), glassM, cx, cy, pz - 0.1, 0, Math.PI, 0); gl.renderOrder = 2;
        for (let k = 0; k < 6; k++) add(new THREE.BoxGeometry(0.13, 0.07, 0.09), mat(0x4a4e55, { r: 0.5 }), cx - fw / 2 + 0.25 + k * (fw - 0.5) / 5, cy - fh / 2, pz - 0.27);
      }
    } else {
      // G1000: two framed screens with non-overlapping bezels, soft keys, and dual corner knobs
      const sh = CH * 0.84, sy = CH * 0.1, pw = Math.min(CW * 0.4, sh * 1.45), px = CW * 0.08, mx = px + pw + CW * 0.04;
      for (const x0 of [px, mx]) {
        const [cx, cy] = PX(x0 + pw / 2, sy + sh / 2), fw = (pw + 40) / CW * W, fh = (sh + 24) / CH * PH, t = 0.14;
        for (const [dx, dy, bw, bh] of [[0, fh / 2, fw + t, t], [0, -fh / 2, fw + t, t * 1.6], [fw / 2, 0, t, fh - t * 1.3], [-fw / 2, 0, t, fh - t * 1.3]]) add(new THREE.BoxGeometry(bw, bh, 0.28), bezelM, cx + dx, cy + dy, pz - 0.14);
        const gl = add(new THREE.PlaneGeometry(fw - 0.2, fh - 0.2), glassM, cx, cy, pz - 0.11, 0, Math.PI, 0); gl.renderOrder = 2;
        for (let k = 0; k < 12; k++) add(new THREE.BoxGeometry(0.16, 0.08, 0.1), mat(0x2a2c30, { r: 0.5 }), cx - fw / 2 + 0.45 + k * (fw - 0.9) / 11, cy - fh / 2 - 0.02, pz - 0.31);   // soft keys
        for (const sx2 of [-1, 1]) for (const [ky, rr] of [[fh * 0.32, 0.15], [-fh * 0.3, 0.17]]) {
          add(new THREE.CylinderGeometry(rr, rr * 1.1, 0.3, 18), knobM, cx + sx2 * (fw / 2 + 0.28), cy + ky, pz - 0.22, Math.PI / 2, 0, 0);
          add(new THREE.CylinderGeometry(rr * 0.6, rr * 0.6, 0.42, 14), knobM, cx + sx2 * (fw / 2 + 0.28), cy + ky, pz - 0.29, Math.PI / 2, 0, 0);
        }
      }
    }
  }
  // glareshield: a thin padded top over the panel + twin defrost louver vents
  { const pr = [[1.7, 0.02], [0.9, 0.2], [0.1, 0.3], [-0.5, 0.29], [-0.85, 0.22], [-1.02, 0.08], [-1.0, -0.06], [-0.85, -0.14], [-0.1, -0.1]], n = 24, o = new THREE.BufferGeometry(), v = [], ix = []; for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, d = 0.75 * Math.abs(u) ** 7, k = 1 - 0.22 * Math.abs(u) ** 5; for (const [z, y] of pr) v.push(u * (W / 2 + 0.28), top + y - d * (y > 0 ? 1 : 0.8), pz + z * k); } for (let i = 0; i < n; i++) for (let j = 0; j < 8; j++) { const a0 = i * 9 + j, b0 = a0 + 9; ix.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); } o.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); o.setIndex(ix); o.computeVertexNormals(); g.add(new THREE.Mesh(o, mat(0x1c1e21, { r: 0.96, tex: true, side: THREE.DoubleSide }))); }
  for (const sx of [-2.4, 2.4]) for (let k = 0; k < 4; k++) add(new THREE.BoxGeometry(1.4, 0.05, 0.06), mat(0x3a3e44, { m: 0.65, r: 0.35 }), sx, top + 0.28, pz + 0.65 + k * 0.14);   // defrost louver grilles
  // lower panel (switches, breakers) and the centre pedestal
  add(new THREE.BoxGeometry(W, 2.6, 0.5), mat(0x2a2c2f), 0, top - PH - 1.4, pz + 0.1);
  // rocker switches with brass collar nuts & red safety guard on BAT
  const SW = ['bat', 'bcn', 'land', 'taxi', 'nav', 'strb', 'avn', 'pitot', 'fuel'], SWL = ['BAT', 'BCN', 'LAND', 'TAXI', 'NAV', 'STRB', 'AVN', 'PITOT', 'FUEL'];
  const switches = SW.map((k, i) => {
    const sx = 3.6 - i * 0.9;
    add(new THREE.BoxGeometry(0.42, 0.62, 0.08), mat(i === 0 ? 0x991b1b : 0xb89644, { m: 0.72, r: 0.34 }), sx, top - PH - 1.1, pz - 0.175);
    const o = add(new THREE.BoxGeometry(0.28, 0.5, 0.25), mat(i === 0 ? 0xd23b3b : 0xe9e9e9, { r: 0.5 }), sx, top - PH - 1.1, pz - 0.25);   // +x is pilot's left, matching canvas labels (BAT left .. FUEL right)
    o.userData.sw = k; o.rotation.x = ckSwitch[k] ? -0.35 : 0.35; return o;
  });
  { // the labels under them
    const lc = document.createElement('canvas'); lc.width = 1024; lc.height = 48; const lg = lc.getContext('2d');
    lg.fillStyle = '#2a2c2f'; lg.fillRect(0, 0, 1024, 48); lg.fillStyle = '#e8e8e8'; lg.font = '600 22px sans-serif'; lg.textAlign = 'center';
    SWL.forEach((t, i) => lg.fillText(t, (i + 0.5) / 9 * 1024 * (8.1 / W) + 1024 * (1 - 8.1 / W) / 2, 32));
    const lt = new THREE.CanvasTexture(lc); lt.colorSpace = THREE.SRGBColorSpace;
    const lm = new THREE.MeshBasicMaterial({ map: lt, toneMapped: false }); litMats.push({ m: lm, k: 'bat' });
    add(new THREE.PlaneGeometry(W, 0.47), lm, 0, top - PH - 1.62, pz - 0.21, 0, Math.PI, 0);
  }
  // magneto / ignition key switch (left lower panel), circuit breakers (right lower panel), tail placard
  add(new THREE.CylinderGeometry(0.32, 0.34, 0.04, 20), mat(0x22252a, { r: 0.5 }), 4.55, top - PH - 1.1, pz - 0.17, Math.PI / 2, 0, 0);
  add(new THREE.CylinderGeometry(0.24, 0.26, 0.16, 18), mat(0x16171a, { r: 0.4 }), 4.55, top - PH - 1.1, pz - 0.22, Math.PI / 2, 0, 0);
  add(new THREE.BoxGeometry(0.06, 0.28, 0.14), mat(0xcbd5e1, { m: 0.85, r: 0.25 }), 4.55, top - PH - 1.1, pz - 0.34, 0, 0, -0.45);
  for (let i = 0; i < 8; i++) {
    const bx = -4.6 + (i % 4) * 0.32, by = top - PH - 2.0 - Math.floor(i / 4) * 0.34;
    add(new THREE.CylinderGeometry(0.08, 0.08, 0.18, 10), mat(0xe2e8f0, { r: 0.4 }), bx, by, pz - 0.2, Math.PI / 2, 0, 0);
    add(new THREE.CylinderGeometry(0.055, 0.055, 0.26, 10), mat(0x18181b, { r: 0.5 }), bx, by, pz - 0.26, Math.PI / 2, 0, 0);
  }
  { const pc = document.createElement('canvas'); pc.width = 256; pc.height = 64; const pg = pc.getContext('2d'); pg.fillStyle = '#111214'; pg.fillRect(0, 0, 256, 64); pg.strokeStyle = '#f1ab15'; pg.lineWidth = 4; pg.strokeRect(4, 4, 248, 56); pg.fillStyle = '#f8fafc'; pg.font = '700 32px sans-serif'; pg.textAlign = 'center'; pg.fillText(PLANE[kind].tag, 128, 43); const pt = new THREE.CanvasTexture(pc); pt.colorSpace = THREE.SRGBColorSpace; const pm = new THREE.MeshBasicMaterial({ map: pt, toneMapped: false }); litMats.push({ m: pm, k: 'bat' }); add(new THREE.PlaneGeometry(1.15, 0.28), pm, 3.2, top + 0.05, pz - 0.02, 0, Math.PI, 0); }
  // quick-reference V-speed & checklist placard on far right glareshield (pilot right = -x)
  { const cc = document.createElement('canvas'); cc.width = 256; cc.height = 160; const cg = cc.getContext('2d');
    cg.fillStyle = '#f1efe8'; cg.fillRect(0, 0, 256, 160); cg.strokeStyle = '#1e293b'; cg.lineWidth = 6; cg.strokeRect(4, 4, 248, 152);
    cg.fillStyle = '#0f172a'; cg.fillRect(4, 4, 248, 30); cg.fillStyle = '#f8fafc'; cg.font = '700 18px sans-serif'; cg.textAlign = 'center'; cg.fillText(`${PLANE[kind].tag} SPEEDS`, 128, 25);
    cg.fillStyle = '#1e293b'; cg.font = '700 17px monospace'; cg.textAlign = 'left';
    PLANE[kind].card.forEach((s, i) => cg.fillText(s, 22, 58 + i * 21));
    const ct = new THREE.CanvasTexture(cc); ct.colorSpace = THREE.SRGBColorSpace; const cm2 = new THREE.MeshBasicMaterial({ map: ct, toneMapped: false }); litMats.push({ m: cm2, k: 'bat' });
    add(new THREE.PlaneGeometry(0.95, 0.6), cm2, -3.55, top + 0.42, pz - 0.34, 0.55, Math.PI, 0); }
  // centre pedestal (+x = left): throttle left, prop pitch centre (DA-40), mixture right, trim left, flap right
  add(new THREE.BoxGeometry(1.75, 3.2, 3.6), mat(0x26282c, { tex: true }), 0, top - PH - 3.0, pz - 1.9);
  { // printed quadrant label strip on top edge of pedestal
    const qc = document.createElement('canvas'); qc.width = 256; qc.height = 64; const qg = qc.getContext('2d');
    qg.fillStyle = '#181a1e'; qg.fillRect(0, 0, 256, 64); qg.fillStyle = '#e5e7eb'; qg.font = '700 20px sans-serif'; qg.textAlign = 'center';
    if (q4) { qg.fillText('POWER', 74, 40); qg.fillText('COND', 190, 40); } else { qg.fillText('THR', 54, 40); if (!c172) qg.fillText('PROP', 128, 40); qg.fillText('MIX', 202, 40); }
    const qt = new THREE.CanvasTexture(qc); qt.colorSpace = THREE.SRGBColorSpace;
    const qm = new THREE.MeshBasicMaterial({ map: qt, toneMapped: false }); litMats.push({ m: qm, k: 'bat' });
    add(new THREE.PlaneGeometry(1.45, 0.36), qm, 0, top - PH - 1.38, pz - 2.05, -Math.PI / 2, 0, Math.PI);
  }
  const thrGrp = new THREE.Group(); thrGrp.position.set(0.46, top - PH - 0.85, pz - 0.6); g.add(thrGrp);
  add(new THREE.CylinderGeometry(0.075, 0.075, 1.35, 10), mat(0xb4b7ba, { m: 0.85, r: 0.25 }), 0, 0, -0.35, Math.PI / 2, 0, 0, thrGrp);
  add(new THREE.SphereGeometry(0.24, 16, 12), mat(0x111111, { r: 0.35 }), 0, 0, -1.05, 0, 0, 0, thrGrp);
  if (q4) {      // two engines: a second power lever and a second condition lever
    add(new THREE.CylinderGeometry(0.075, 0.075, 1.35, 10), mat(0xb4b7ba, { m: 0.85, r: 0.25 }), -0.34, 0, -0.35, Math.PI / 2, 0, 0, thrGrp);
    add(new THREE.BoxGeometry(0.24, 0.4, 0.3), mat(0x111111, { r: 0.35 }), -0.34, 0, -1.05, 0, 0, 0, thrGrp);
  }
  if (!roofed) {   // DA-40 constant-speed prop lever (C172 has a fixed-pitch prop)
    add(new THREE.CylinderGeometry(0.07, 0.07, 1.15, 10), mat(0xb4b7ba, { m: 0.85, r: 0.25 }), 0, top - PH - 0.85, pz - 0.72, Math.PI / 2, 0, 0);
    add(new THREE.CylinderGeometry(0.22, 0.22, 0.28, 12), mat(0x1d4ed8, { r: 0.35 }), 0, top - PH - 0.85, pz - 1.32, Math.PI / 2, 0, 0);
  }
  const mixGrp = new THREE.Group(); mixGrp.position.set(-0.46, top - PH - 0.85, pz - 0.72); g.add(mixGrp);
  add(new THREE.CylinderGeometry(0.07, 0.07, 1.15, 10), mat(0xb4b7ba, { m: 0.85, r: 0.25 }), 0, 0, 0, Math.PI / 2, 0, 0, mixGrp);
  add(new THREE.SphereGeometry(0.21, 16, 12), mat(0xb3261e, { r: 0.35 }), 0, 0, -0.6, 0, 0, 0, mixGrp);   // red mixture knob with shaft
  if (q4) { add(new THREE.CylinderGeometry(0.07, 0.07, 1.15, 10), mat(0xb4b7ba, { m: 0.85, r: 0.25 }), 0.32, 0, 0, Math.PI / 2, 0, 0, mixGrp); add(new THREE.SphereGeometry(0.21, 16, 12), mat(0xb3261e, { r: 0.35 }), 0.32, 0, -0.6, 0, 0, 0, mixGrp); }
  const trimWheel = new THREE.Group(); trimWheel.position.set(0.78, top - PH - 2.15, pz - 1.5); g.add(trimWheel);
  add(new THREE.CylinderGeometry(0.75, 0.75, 0.22, 24), mat(0x151618, { r: 0.65 }), 0, 0, 0, 0, 0, Math.PI / 2, trimWheel);
  add(new THREE.BoxGeometry(0.26, 0.14, 0.14), mat(0xf8fafc, { r: 0.4 }), 0, 0.72, 0, 0, 0, 0, trimWheel);   // trim marker
  add(new THREE.BoxGeometry(0.08, 0.75, 0.12), mat(0x9ca3af, { m: 0.8, r: 0.3 }), -0.56, top - PH - 2.0, pz - 1.3, 0.35, 0, 0);   // flap lever
  add(new THREE.BoxGeometry(0.32, 0.14, 0.2), mat(0xf4f4f2, { r: 0.4 }), -0.56, top - PH - 1.66, pz - 1.18, 0.35, 0, 0);
  add(new THREE.CylinderGeometry(0.36, 0.4, 0.18, 16), mat(0x141518, { r: 0.5 }), 0, top - PH - 3.65, pz - 3.1);   // fuel selector
  add(new THREE.BoxGeometry(0.14, 0.14, 0.55), mat(0xdc2626, { r: 0.4 }), 0, top - PH - 3.52, pz - 3.1);
  // side panels below the windows, floor
  // one smooth skin through a row of cross-sections (each a list of points): the cabin has no flat slabs
  const loft = (rows, m) => { const nr = rows.length, nc = rows[0].length, g2 = new THREE.BufferGeometry(), ix = []; for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nc - 1; j++) { const a0 = i * nc + j, b0 = a0 + nc; ix.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); } g2.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3)); g2.setIndex(ix); g2.computeVertexNormals(); const o = new THREE.Mesh(g2, m); g.add(o); return o; };
  const tube = (p, r, m) => { const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(q => new THREE.Vector3(...q))), 28, r, 12), m); g.add(o); return o; };
  const zs = Array.from({ length: 19 }, (_, i) => ez - 5.4 + i * (pz + 0.7 - (ez - 5.4)) / 18), fwd = z => Math.max(0, Math.min(1, (z - ez - 2) / (pz - ez - 2)));
  const hwAt = z => W / 2 + 0.5 - 0.32 * fwd(z) ** 2, sillAt = z => ey - 2.35 + 0.75 * fwd(z) ** 2;
  for (const sx of [-1, 1]) {                                     // doors: textured curved skin, weatherstripping seal, map pocket, armrest, chrome handle
    const lo = [[-1.3, -9], [-0.35, -8.5], [-0.05, -7.4], [0, -6.2], [-0.02, -5.3]], ds = (m, pts) => loft(zs.map(z => pts(z).map(([dx, y]) => [sx * (hwAt(z) + dx), y, z])), m), up = z => { const q = sillAt(z); return [[-0.02, ey - 5.3], [-0.05, ey - 4.2], [-0.12, q - 0.75], [-0.14, q - 0.3], [-0.04, q - 0.07], [0.14, q], [0.4, q - 0.06], [0.52, q - 0.4], [0.54, q - 2.5]]; };
    ds(mat(c172 ? 0x57544d : 0x313338, { r: 0.92, tex: true, side: THREE.DoubleSide }), () => lo.map(([dx, y]) => [dx, ey + y])); ds(mat(c172 ? 0xa39b8c : 0x4a4d53, { r: 0.8, tex: true, side: THREE.DoubleSide }), up);
    tube(zs.slice(1, -1).map(z => [sx * (hwAt(z) + 0.02), sillAt(z) + 0.02, z]), 0.065, mat(0x16181c, { r: 0.95 }));   // rubber window weatherstripping
    const wx = sx * (hwAt(ez) - 0.02);
    add(new THREE.BoxGeometry(0.18, 1.35, 3.6), mat(c172 ? 0x3a3731 : 0x1e2024, { r: 0.88, tex: true }), wx - sx * 0.14, ey - 6.7, ez + 0.8);   // molded map pocket
    { const a = [[-0.02, -4.75], [-0.55, -4.62], [-0.78, -4.72], [-0.82, -4.95], [-0.6, -5.15], [-0.02, -5.5]], zz = Array.from({ length: 13 }, (_, i) => i / 12); loft(zz.map(t => a.map(([dx, y]) => [sx * (hwAt(ez) + dx * Math.sqrt(Math.max(0, Math.sin(Math.PI * (0.02 + 0.96 * t)))) ** 0.7), ey + y, ez - 2.6 + t * 4.6])), mat(c172 ? 0x3f3c36 : 0x202226, { r: 0.75, tex: true, side: THREE.DoubleSide })); }   // armrest
    add(new THREE.BoxGeometry(0.08, 0.42, 1.8), mat(0x272a2f, { r: 0.6 }), wx - sx * 0.04, ey - 3.45, ez + 3.15);   // handle recess bezel
    tube([[wx - sx * 0.05, ey - 3.6, ez + 2.4], [wx - sx * 0.38, ey - 3.5, ez + 2.7], [wx - sx * 0.38, ey - 3.45, ez + 3.6], [wx - sx * 0.05, ey - 3.4, ez + 3.9]], 0.09, mat(0xb4b7ba, { m: 0.85, r: 0.25 }));   // door handle
  }
  // the engine cowling ahead of the windshield: you look over it, like the real thing (lofted, white)
  {
    const S = q4 ? [[pz + 0.2, 4.9, top + 0.1], [pz + 1.8, 4.5, top - 0.35], [pz + 3.6, 3.7, top - 1.2], [pz + 5.2, 2.7, top - 2.2], [pz + 6.6, 1.5, top - 3.3], [pz + 7.2, 0.7, top - 4.0]]   // the short drooped nose of an airliner
      : [[pz + 0.2, 4.9, top + 0.45], [pz + 2.5, 4.7, top + 0.45], [pz + 5.0, 4.2, top + 0.3], [pz + 7.6, 3.5, top - 0.05], [pz + 9.2, 2.85, top - 0.55], [pz + 10.0, 2.45, top - 1.15]];
    const N = 18, pos = [], idx = [], bot = top - 7;
    S.forEach(([z, hw, ty], i) => {
      for (let j = 0; j <= N; j++) {
        const a = Math.PI * j / N, c = Math.cos(a), sn = Math.sin(a);
        const x = Math.sign(c) * Math.pow(Math.abs(c), 0.55) * hw, y = bot + (ty - bot) * Math.pow(sn, 0.35);     // a flat-topped, round-shouldered section
        pos.push(x, y, z);
        if (i && j) { const a0 = (i - 1) * (N + 1) + j - 1, a1 = a0 + 1, b0 = i * (N + 1) + j - 1, b1 = b0 + 1; idx.push(a0, b0, a1, a1, b0, b1); }
      }
    });
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setIndex(idx); cg.computeVertexNormals();
    const cowl = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: c172 ? 0xf1efe8 : 0xeceef0, roughness: 0.35, metalness: 0.05, side: THREE.DoubleSide, envMapIntensity: 0.8 }));
    g.add(cowl);
  }
  add(new THREE.BoxGeometry(W + 1.4, 0.3, 16), mat(0x1d1f22), 0, ey - 9.0, ez + 2.4);                       // floor, right up to the firewall
  for (const sx of [ex, -ex]) add(new THREE.BoxGeometry(2.6, 0.08, 3.8), mat(0x101114, { r: 0.96, tex: true }), sx, ey - 8.82, pz - 0.55);   // ribbed rubber footwell mats
  add(new THREE.BoxGeometry(W + 1.2, 6, 0.3), mat(0x202226, { r: 0.95 }), 0, ey - 7.4, pz + 1.6);             // firewall behind the pedals
  const pedals = [];
  for (const [sIdx, px] of [[0, ex + 0.9], [1, ex - 0.9], [0, -ex + 0.9], [1, -ex - 0.9]]) {
    const pg = new THREE.Group(); pg.position.set(px, ey - 7.7, pz + 0.7); g.add(pg);
    add(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 8), mat(0x6b7280, { m: 0.8, r: 0.35 }), 0, 0.9, 0.15, -0.15, 0, 0, pg);
    add(new THREE.BoxGeometry(0.75, 1.05, 0.14), mat(0x9a9da1, { m: 0.7, r: 0.4 }), 0, 0, 0, -0.45, 0, 0, pg);
    pedals.push({ g: pg, side: sIdx ? -1 : 1, z0: pz + 0.7 });
  }
  // live magnetic compass canvas texture (used on both C172 and DA-40)
  const cmpC = document.createElement('canvas'); cmpC.width = 256; cmpC.height = 64;
  const cmpTex = new THREE.CanvasTexture(cmpC); cmpTex.colorSpace = THREE.SRGBColorSpace;
  const drawCmp = hdg => {
    const g2 = cmpC.getContext('2d'); g2.fillStyle = '#0e1013'; g2.fillRect(0, 0, 256, 64);
    g2.fillStyle = '#f0e6c8'; g2.font = '700 22px monospace'; g2.textAlign = 'center';
    for (let a = 0; a < 360; a += 15) {
      const d = ((a - hdg + 540) % 360) - 180;
      if (Math.abs(d) > 66) continue;
      const x = 128 - d * 2.1;
      g2.fillRect(x - 1, 8, 2, a % 30 === 0 ? 14 : 8);
      if (a % 30 === 0) g2.fillText(a === 0 ? 'N' : a === 90 ? 'E' : a === 180 ? 'S' : a === 270 ? 'W' : String(a / 10), x, 48);
    }
    g2.strokeStyle = '#ef4444'; g2.lineWidth = 3; g2.beginPath(); g2.moveTo(128, 0); g2.lineTo(128, 64); g2.stroke();
    cmpTex.needsUpdate = true;
  };
  drawCmp(0);
  // windshield frame: A-pillars from the glareshield corners up and back to the roof
  const frame = mat(c172 ? 0xbdb7aa : 0x2a2c30, { r: 0.7 });
  if (roofed) {
    // high-wing cabin: the windshield's top edge and the roof lining are IN the forward view (no open sky overhead)
    const hy = ey + 1.25, hz = ez + 4.4;
    const lin = mat(q4 ? 0xaeb2b8 : 0xd2ccbe, { r: 0.95, side: THREE.DoubleSide }), rx = u => u * (W / 2 + 0.62), ry = u => hy - 0.38 + 0.95 * Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 5));
    loft(Array.from({ length: 13 }, (_, i) => ez - 5.6 + i * (hz - 0.05 - ez + 5.6) / 12).map((z, i, a) => Array.from({ length: 25 }, (_, j) => { const u = j / 12 - 1, f = i / 12; return [rx(u), ry(u) - 0.12 * f ** 6, z + (1 - u * u) * 0.55 * f ** 3]; })), lin);   // headliner: one gentle vault, its front edge bowed like the windshield
    tube(Array.from({ length: 13 }, (_, j) => { const u = j / 6 - 1; return [rx(u), ry(u) - 0.14, hz + (1 - u * u) * 0.55]; }), 0.17, frame);                                  // windshield header, rounded
    for (const sx of [-1, 1]) {
      tube([[sx * (W / 2 + 0.2), top - 0.35, pz + 0.35], [sx * (W / 2 + 0.36), top + 0.75, pz - 0.75], [sx * (W / 2 + 0.52), hy - 0.75, hz + 0.75], [sx * (W / 2 + 0.6), hy - 0.42, hz]], 0.16, frame);   // A-pillar, curving into the roof
      tube([[sx * (W / 2 + 0.62), hy - 0.42, hz], [sx * (W / 2 + 0.64), hy - 0.4, ez], [sx * (W / 2 + 0.62), hy - 0.42, ez - 5.4]], 0.17, frame);     // door top
      tube([[sx * (W / 2 + 0.62), hy - 0.4, ez - 1.5], [sx * (W / 2 + 0.62), ey - 0.6, ez - 1.35], [sx * (W / 2 + 0.55), ey - 2.6, ez - 1.2]], 0.2, frame);   // door post behind your shoulder
      const vent = add(new THREE.SphereGeometry(0.34, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x77746c, { r: 0.45 }), sx * 3.2, hy + 0.42, ez + 2.7, Math.PI); vent.scale.y = 0.7;   // eyeball air vents
      tube([[sx * 3.4, hy + 0.35, ez + 0.6], [sx * 3.4, hy - 0.02, ez + 0.9], [sx * 3.4, hy - 0.02, ez + 1.7], [sx * 3.4, hy + 0.35, ez + 2.0]], 0.07, mat(0x8d8a82, { r: 0.6 }));   // grab handle
      if (c172) rod([sx * 5.78, ey - 3.6, ez + 2.0], [sx * 10.6, hy + 0.9, ez + 2.2], 0.16, mat(0xf0efeb, { r: 0.36 }));   // iconic C172 wing strut outside door window
      if (c172) rod([sx * 5.66, ey - 3.75, ez + 1.99], [sx * 6.08, ey - 3.3, ez + 2.01], 0.2, mat(0x2a2c30, { r: 0.5 }));
    }
    if (q4) {                                                          // centre post of the windshield, overhead panel full of switches
      tube([[0, top + 0.15, pz + 0.75], [0, top + 1.5, pz - 0.45], [0, hy + 0.43, hz + 0.52]], 0.15, frame);
      const oh = new THREE.Group(); oh.position.set(0, hy + 0.12, ez + 1.6); oh.rotation.x = -0.12; g.add(oh);
      add(new THREE.BoxGeometry(3.6, 0.3, 4.2), mat(0x3a3d43, { r: 0.8 }), 0, 0, 0, 0, 0, 0, oh);
      const lampM = new THREE.MeshBasicMaterial({ color: 0xf1ab15, toneMapped: false }); litMats.push({ m: lampM, k: 'bat' });
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const x = (i - 2.5) * 0.56, z = (j - 2.5) * 0.64; if ((i + j) % 4 === 0) add(new THREE.BoxGeometry(0.26, 0.05, 0.16), lampM, x, -0.17, z, 0, 0, 0, oh); else add(new THREE.CylinderGeometry(0.05, 0.07, 0.24, 8), mat(0xd7dade, { m: 0.7, r: 0.3 }), x, -0.24, z, (i * 7 + j * 3) % 2 ? 0.3 : -0.3, 0, 0, oh); }
    } else { const o = add(new THREE.CapsuleGeometry(0.62, 1.3, 6, 18), mat(0xbcb6a9, { r: 0.8, tex: true }), 0, hy + 0.5, ez + 2.2, 0, 0, Math.PI / 2); o.scale.set(0.42, 1, 1); }      // overhead console
    const domeM = new THREE.MeshBasicMaterial({ color: 0xffe4b2, toneMapped: false }); litMats.push({ m: domeM, k: 'dome' });
    add(new THREE.CylinderGeometry(0.24, 0.28, 0.08, 16), domeM, 0, hy + 0.34, ez + 1.5);             // overhead cabin dome lamp
    rod([0, hy - 0.2, hz - 0.2], [0, hy - 0.5, hz - 0.4], 0.04, mat(0x222222));                        // compass bracket
    add(new THREE.BoxGeometry(0.56, 0.36, 0.36), mat(0x141414, { r: 0.5 }), 0, hy - 0.68, hz - 0.45);   // magnetic compass housing
    add(new THREE.BoxGeometry(0.62, 0.05, 0.42), mat(0x2a2c30, { r: 0.4, m: 0.5 }), 0, hy - 0.5, hz - 0.45);
    const cm = new THREE.MeshBasicMaterial({ map: cmpTex, toneMapped: false }); litMats.push({ m: cm, k: 'cmp' });
    add(new THREE.PlaneGeometry(0.46, 0.14), cm, 0, hy - 0.68, hz - 0.65, 0, Math.PI, 0).renderOrder = 2;
    { const dc = document.createElement('canvas'); dc.width = 160; dc.height = 48; const dg = dc.getContext('2d'); dg.fillStyle = '#ece8dc'; dg.fillRect(0, 0, 160, 48); dg.strokeStyle = '#222'; dg.lineWidth = 3; dg.strokeRect(2, 2, 156, 44); dg.fillStyle = '#111'; dg.font = '700 12px monospace'; dg.textAlign = 'center'; dg.fillText('N:000 E:091', 80, 19); dg.fillText('S:179 W:271', 80, 36); const dt = new THREE.CanvasTexture(dc); dt.colorSpace = THREE.SRGBColorSpace; const dm2 = new THREE.MeshBasicMaterial({ map: dt, toneMapped: false }); litMats.push({ m: dm2, k: 'cmp' }); add(new THREE.PlaneGeometry(0.48, 0.15), dm2, 0, hy - 0.96, hz - 0.63, 0, Math.PI, 0).renderOrder = 2; }
  } else {
    // DA-40: one-piece bubble canopy, slim bow ahead, eyeball vents, grab handles, and magnetic compass
    { const bow = add(new THREE.TorusGeometry(W / 2 + 0.5, 0.11, 8, 40, Math.PI), frame, 0, ey - 2.2, ez + 2.2); bow.scale.set(1, 0.92, 1); }
    for (const sx of [-1, 1]) {
      tube([[sx * (W / 2 + 0.28), top - 0.3, pz + 0.2], [sx * (W / 2 + 0.55), sillAt(ez + 2.5) + 0.12, ez + 2.4], [sx * (W / 2 + 0.6), sillAt(ez) + 0.1, ez - 1], [sx * (W / 2 + 0.55), sillAt(ez) + 0.1, ez - 5]], 0.13, frame);
      const vent = add(new THREE.SphereGeometry(0.26, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x3a3c40, { r: 0.45 }), sx * 4.7, top - 0.35, pz - 0.4, Math.PI / 2); vent.scale.y = 0.7;
      tube([[sx * 4.9, ey - 2.8, ez + 2.0], [sx * 4.6, ey - 2.6, ez + 1.5], [sx * 4.9, ey - 2.8, ez + 1.0]], 0.06, mat(0x6b7280, { r: 0.5 }));
    }
    rod([0, top + 0.3, pz - 0.3], [0, top + 0.55, pz - 0.35], 0.035, mat(0x222222));
    add(new THREE.BoxGeometry(0.56, 0.36, 0.36), mat(0x141414, { r: 0.5 }), 0, top + 0.72, pz - 0.35);
    add(new THREE.BoxGeometry(0.62, 0.05, 0.42), mat(0x2a2c30, { r: 0.4, m: 0.5 }), 0, top + 0.9, pz - 0.35);
    const cm = new THREE.MeshBasicMaterial({ map: cmpTex, toneMapped: false }); litMats.push({ m: cm, k: 'cmp' });
    add(new THREE.PlaneGeometry(0.46, 0.14), cm, 0, top + 0.72, pz - 0.55, 0, Math.PI, 0).renderOrder = 2;
    { const dc = document.createElement('canvas'); dc.width = 160; dc.height = 48; const dg = dc.getContext('2d'); dg.fillStyle = '#ece8dc'; dg.fillRect(0, 0, 160, 48); dg.strokeStyle = '#222'; dg.lineWidth = 3; dg.strokeRect(2, 2, 156, 44); dg.fillStyle = '#111'; dg.font = '700 12px monospace'; dg.textAlign = 'center'; dg.fillText('N:000 E:091', 80, 19); dg.fillText('S:179 W:271', 80, 36); const dt = new THREE.CanvasTexture(dc); dt.colorSpace = THREE.SRGBColorSpace; const dm2 = new THREE.MeshBasicMaterial({ map: dt, toneMapped: false }); litMats.push({ m: dm2, k: 'cmp' }); add(new THREE.PlaneGeometry(0.48, 0.15), dm2, 0, top + 0.44, pz - 0.53, 0, Math.PI, 0).renderOrder = 2; }
    rod([-W / 2 + 0.6, ey - 2.0, ez - 2.5], [0, ey + 3.1, ez - 2.6], 0.13, frame); rod([0, ey + 3.1, ez - 2.6], [W / 2 - 0.6, ey - 2.0, ez - 2.5], 0.13, frame);   // bow behind you
  }
  // the controls
  const ctrl = [];
  if (roofed) {
    for (const sx of [ex, -ex]) {
      const y = new THREE.Group(); y.position.set(sx, pcy - 1.3, pz - 0.5); y.scale.setScalar(0.72); g.add(y);
      const col = add(new THREE.CylinderGeometry(0.12, 0.12, 2.2, 12), mat(0x3a3c40, { m: 0.6, r: 0.4 }), 0, 0, -1.1, Math.PI / 2, 0, 0, y);   // slim dark shaft (a pale thick one read as a pole standing in the view)
      const hub = new THREE.Group(); hub.position.set(0, 0, -2.2); y.add(hub);
      const k = mat(0x1a1b1d, { r: 0.5 });
      // ram's-horn yoke: a slim cross bar dipping in the middle, two grips rising and leaning out, round caps
      add(new THREE.CylinderGeometry(0.17, 0.17, 2.3, 14), k, 0, -0.35, 0, 0, 0, Math.PI / 2, hub);
      for (const hx of [-1, 1]) {
        add(new THREE.TorusGeometry(0.35, 0.17, 10, 14, Math.PI / 2), k, hx * 1.15, 0.0, 0, 0, hx > 0 ? 0 : Math.PI, -Math.PI / 2, hub);
        add(new THREE.CylinderGeometry(0.2, 0.22, 1.25, 14), k, hx * 1.55, 0.6, 0, 0, 0, -hx * 0.22, hub);
        add(new THREE.SphereGeometry(0.21, 12, 8), k, hx * 1.69, 1.22, 0, 0, 0, 0, hub);
      }
      add(new THREE.CylinderGeometry(0.42, 0.42, 0.22, 18), mat(0x2a2b2e, { r: 0.4 }), 0, -0.35, -0.2, Math.PI / 2, 0, 0, hub);
      add(new THREE.CircleGeometry(0.3, 18), new THREE.MeshBasicMaterial({ color: 0xb08d3a }), 0, -0.35, -0.32, 0, Math.PI, 0, hub);   // the brass-look centre badge
      ctrl.push({ y, hub, z0: pz - 0.5 });
    }
  } else {
    const st = new THREE.Group(); st.position.set(ex, ey - 8.8, ez + 3.1); g.add(st);
    add(new THREE.CylinderGeometry(0.14, 0.18, 3.8, 10), mat(0x1b1c1f, { r: 0.6 }), 0, 1.9, 0, 0, 0, 0, st);
    add(new THREE.BoxGeometry(0.6, 1.3, 0.7), mat(0x0d0d0e, { r: 0.5 }), 0, 4.2, 0, 0, 0, 0, st);
    add(new THREE.BoxGeometry(0.2, 0.15, 0.2), mat(0xf1ab15, { r: 0.4 }), 0.05, 4.9, -0.15, 0, 0, 0, st);
    add(new THREE.CylinderGeometry(0.9, 1.0, 0.25, 20), mat(0x101113), 0, 0.12, 0, 0, 0, 0, st);   // boot
    ctrl.push({ stick: st });
  }
  // seats + rails/pedestals + soft ambient grounding shadows + shoulder harnesses + rear cabin bench & bulkhead
  const fabric = mat(c172 ? 0x34383f : 0x26292e, { r: 0.95 }), beltM = mat(0x18191c, { r: 0.85 }), railM = mat(0x3a3e44, { m: 0.65, r: 0.45 });
  const aoC = document.createElement('canvas'); aoC.width = aoC.height = 64; const aoG = aoC.getContext('2d'), aoGr = aoG.createRadialGradient(32, 32, 6, 32, 32, 31); aoGr.addColorStop(0, 'rgba(0,0,0,0.52)'); aoGr.addColorStop(1, 'rgba(0,0,0,0)'); aoG.fillStyle = aoGr; aoG.fillRect(0, 0, 64, 64);
  const aoM = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(aoC), transparent: true, depthWrite: false, opacity: 0.8 });
  for (const sx of [ex, -ex]) {
    add(new THREE.BoxGeometry(3.3, 0.6, 3.3), fabric, sx, ey - 7.5, ez - 2.1);                 // seat base
    add(new THREE.BoxGeometry(2.5, 1.05, 2.3), mat(0x191b1f, { r: 0.9 }), sx, ey - 8.32, ez - 2.15);   // seat pedestal
    for (const rx of [-1.05, 1.05]) add(new THREE.BoxGeometry(0.16, 0.1, 4.6), railM, sx + rx, ey - 8.81, ez - 1.9);   // floor seat rails
    add(new THREE.PlaneGeometry(4.4, 4.8), aoM, sx, ey - 8.83, ez - 2.0, -Math.PI / 2);        // under-seat grounding shadow
    add(new THREE.PlaneGeometry(3.0, 2.8), aoM, sx, ey - 8.77, pz + 0.35, -Math.PI / 2);       // pedal footwell shadow
    add(new THREE.BoxGeometry(3.3, 5.4, 0.6), fabric, sx, ey - 4.7, ez - 3.7, -0.14, 0, 0);    // seat back, slightly reclined
    add(new THREE.BoxGeometry(2.2, 1.4, 0.55), fabric, sx, ey - 1.5, ez - 4.05, -0.14, 0, 0);  // headrest
    add(new THREE.BoxGeometry(0.5, 1.6, 3.0), fabric, sx + (sx > 0 ? 1.7 : -1.7), ey - 6.6, ez - 2.1);  // armrest / side bolster
    add(new THREE.BoxGeometry(0.45, 4.9, 0.08), beltM, sx + (sx > 0 ? 0.6 : -0.6), ey - 4.5, ez - 3.35, -0.14, 0, sx > 0 ? 0.18 : -0.18);   // shoulder harness
  }
  if (!q4) {
  add(new THREE.PlaneGeometry(W + 0.2, 4.4), aoM, 0, ey - 9.03, ez - 6.4, -Math.PI / 2);       // rear bench shadow
  add(new THREE.BoxGeometry(W - 0.6, 0.65, 3.0), fabric, 0, ey - 7.4, ez - 6.6);               // rear bench cushion
  add(new THREE.BoxGeometry(W - 0.6, 4.6, 0.55), fabric, 0, ey - 4.9, ez - 8.2, -0.12, 0, 0);  // rear seat back
  }
  add(new THREE.BoxGeometry(W + 1.0, 7.6, 0.35), mat(c172 ? 0x4b4842 : 0x24272b, { r: 0.95 }), 0, ey - 5.2, ez - 8.8);   // rear bulkhead
  if (q4) { add(new THREE.BoxGeometry(W + 1.0, 10.6, 0.3), mat(0x7b8088, { r: 0.9 }), 0, ey - 3.8, ez - 6.4); add(new THREE.BoxGeometry(3.4, 9, 0.2), mat(0x9aa0a8, { r: 0.7 }), 0, ey - 4.6, ez - 6.2); add(new THREE.SphereGeometry(0.16, 12, 8), mat(0xd7dade, { m: 0.8, r: 0.25 }), -1.35, ey - 4.8, ez - 6.0); }   // flight-deck door
  add(new THREE.BoxGeometry(c172 ? 1.6 : 2.4, 2.4, 5.0), mat(0x202327, { r: 0.9 }), 0, ey - 8.0, ez - 1.0);  // centre console between the seats
  add(new THREE.BoxGeometry(W + 2.4, 0.3, 14), mat(0x17191c, { r: 0.95 }), 0, ey - 9.2, ez - 3.2);           // cabin floor
  g.visible = false; g.userData.skipWreck = true;
  return { g, tex, canvas, face, litMats, ctrl, kind, switches, thrGrp, mixGrp, trimWheel, pedals, drawCmp, lastCmp: null };
}

// A spinning propeller as the eye (and a camera) sees it: two soft blade smears on a
// faint disc, denser near the hub, with a light tip ring. The real blades stay visible
// and speed up until they would strobe, then fade into this disc, which keeps turning.
const mkPropBlur = (blades, tip) => {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), R = 128;
  const img = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const dx = x - R + 0.5, dy = y - R + 0.5, r = Math.hypot(dx, dy) / R;
    if (r > 1) continue;
    const a = Math.atan2(dy, dx), sm = Math.pow(0.5 + 0.5 * Math.cos(blades * a), 3);   // one smear per blade
    let al = (0.10 + 0.55 * sm) * (1 - Math.pow(r, 6)) * (r < 0.12 ? 0.3 : 1);
    if (r > 0.9 && r < 0.97) al += 0.22;                 // tips trace a ring
    const i = (y * 256 + x) * 4;
    const c3 = tip && r > 0.88 ? tip : [255, 255, 255];
    img.data[i] = c3[0]; img.data[i + 1] = c3[1]; img.data[i + 2] = c3[2]; img.data[i + 3] = Math.min(255, al * 255);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.shared = true; return t;
};
const propBlurTex = mkPropBlur(2), propBlurTex6 = mkPropBlur(6, [255, 190, 40]);   // (the airliner: six blades, yellow tips)
function bladeMeshes(group, skip) {                      // the blade meshes of one propeller, materials made fadeable
  const out = [];
  group.traverse(o => { if (o.isMesh && o !== skip) { for (const m of [].concat(o.material)) { m.transparent = true; } out.push(o); } });
  return out;
}
function spinProp(blades, disc, f, dtS, state, inCockpit) {
  // f = 0..1 motor output. Blades: visible, faster with power, capped below the
  // frame rate's strobe limit; fade out between 18 % and 45 %. Disc: fades in, turns.
  const cap = 0.3 * Math.PI / Math.max(1 / 240, dtS);
  state.a += Math.min(cap, f * 260) * dtS * state.dir;
  const bo = Math.max(0, Math.min(1, 1 - (f - 0.18) / 0.27));
  for (const b of blades) { b.visible = bo > 0.02; for (const m of [].concat(b.material)) m.opacity = bo; }
  const dk = Math.max(0, Math.min(1, (f - 0.08) / 0.3));
  disc.visible = dk > 0.01;
  state.d += (14 + 30 * f) * dtS * state.dir;
  disc.material.opacity = dk * (inCockpit ? 0.12 + 0.1 * f : 0.35 + 0.4 * f);
  return state.a;
}
const propState = [0, 1, 2, 3, 4, 5].map(i => ({ a: i === 4 ? Math.PI / 2 : 0, d: 0, dir: [1, -1, 1, -1, 1, -1][i] }));   // a parked plane's prop rests level, not a blade standing up in the windshield
let bladeSets = [];

function disposeTree(obj) {
  const seenGeo = new Set(), seenMat = new Set(), seenTex = new Set();
  obj.traverse(o => {
    if (o.geometry && !seenGeo.has(o.geometry)) { seenGeo.add(o.geometry); o.geometry.dispose(); }
    const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (const m of mats) {
      if (!m || seenMat.has(m)) continue;
      seenMat.add(m);
      for (const k of ['map', 'bumpMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'normalMap']) {
        const t = m[k];
        if (t && t !== propBlurTex && !t.userData?.shared && !seenTex.has(t)) { seenTex.add(t); t.dispose(); }
      }
      m.dispose();
    }
  });
}
function markAircraftLayer1() {
  quad.traverse(o => { if (o.isLight) o.layers.enableAll(); else o.layers.set(1); });
}

function loadAircraftModel(kind) {
  disposeTree(body); body.clear(); hubs = []; discs = [];
  planeCtrls = { ailL: null, ailR: null, ele: null, rud: null, nose: null, prop: null, propDisc: null, propR: null, propDiscR: null };
  bigModel = Fleet.isBig(kind) ? Fleet.build(kind, propBlurTex) : null;
  const m = bigModel || (kind === 1 ? buildCessna() : kind === 2 ? buildDa40() : kind === 3 ? buildQ400() : buildQuad());
  m.root.traverse(o => {
    if (o.userData.helper || o.isSprite) o.visible = false;
    if (o.isMesh) o.castShadow = !o.userData.disc;
    if (kind === 0) {
      const mp = /^Propeller (\d)/.exec(o.userData.partName || '');
      if (mp) hubs[+mp[1] - 1] = o.children[0];
    } else if (o.userData.ctrl) {
      planeCtrls[o.userData.ctrl] = o;
    }
  });
  body.add(m.root);
  ck = kind > 0 && !bigModel ? buildCockpit(kind) : null;
  if (ck) {
    m.root.add(ck.g);
    // The RC model carries its battery, ESC, servos and electronics in the cabin: from the
    // pilot's seat of the full-size aircraft you'd see none of that.
    ck.inside = [];
    m.root.traverse(o => { if (/^(Fuselage|Battery|Power module|ESC|\d × Micro servos|Radio|Flight controller|MPU|Barometer|GPS|Buzzer|Receiver|Motor)/.test(o.userData.partName || '')) ck.inside.push(o); });
  }
  if (kind === 0) {
    discs = hubs.map(h => {
      const d = new THREE.Mesh(new THREE.CircleGeometry(12.7, 48), new THREE.MeshBasicMaterial({ map: propBlurTex, color: 0x2a2f38, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
      d.rotation.x = -Math.PI / 2; d.position.copy(h.position); d.visible = false; h.parent.add(d); return d;
    });
  }
  bladeSets = kind === 0 ? hubs.map(h => h ? h.children.slice(0, 2).flatMap(c => bladeMeshes(c)) : [])
    : [planeCtrls.prop, planeCtrls.propR].filter(Boolean).map(p => bladeMeshes(p));
  for (const d of [planeCtrls.propDisc, planeCtrls.propDiscR]) if (d) { const m = d.material; m.map = kind === 3 ? propBlurTex6 : propBlurTex; m.color.set(kind === 3 ? 0xaab0b8 : 0x262b33); m.needsUpdate = true; }
  padGroup.visible = kind <= 0 && !inValley();     // (the valley has its own helipad)
  runway.visible = kind > 0 && !onRealRunway;
  document.body.classList.toggle('is-plane', kind > 0);
  document.body.classList.toggle('ac-c172', kind === 1);
  document.body.classList.toggle('ac-da40', kind === 2);
  document.body.classList.toggle('is-twin', twin()); { const E = bigSpec(); $('engFail').hidden = !E || twin() || !E.n; $('burstBtn').hidden = !E || E.heli; }
  document.body.classList.toggle('is-big', !!bigModel); document.body.classList.toggle('is-heli', !!bigModel && kind < 0);
  for (const b of document.querySelectorAll('[data-craftname]')) b.textContent = Fleet.nameOf(kind);
  { const u = bigModel ? ['ft', 'ft/min', 'kt'] : ['m', 'm/s', 'm/s']; ['rAlt', 'rVs', 'rGs'].forEach((id, i) => { $(id).nextElementSibling.textContent = u[i]; }); $('rBatt').previousElementSibling.textContent = bigModel ? 'FUEL' : 'BATT'; $('rBatt').nextElementSibling.firstChild.textContent = bigModel ? '% ' : 'V '; }
  $('lGs').textContent = kind > 0 ? (bigModel ? 'IAS' : 'TAS') : 'GS';
  $('lHome').textContent = kind > 0 ? 'AOA' : 'HOME';
  $('uHome').textContent = kind > 0 ? '°' : 'm';
  const labels = kind > 0 ? ['AIL', 'ELE', bigModel && PLANE[kind]?.spec?.glider ? 'BRK' : 'THR', 'RUD'] : bigModel ? ['ROL', 'PIT', 'COL', 'PED'] : ['4', '1', '3', '2'];
  ['ml4', 'ml1', 'ml3', 'ml2'].forEach((id, idx) => { $(id).textContent = labels[idx]; });
  setupLife(kind);
  if (bigModel) for (const o of bigModel.moving) o.userData.ctrl = 'big';   // (moving parts stay parts)
  mergeAircraft(m.root);
  fx.model(m.root);
  markAircraftLayer1();
}
// Draw calls: the RC models are built from ~100 small parts, each its own mesh — on a phone CPU that cost
// more per frame than the whole city. Static parts are merged per material into a few meshes; moving parts
// (props, control surfaces, the cockpit, parts the cockpit view hides) stay as they are. The originals stay
// as invisible pick proxies, so tapping a part to inspect it still works.
function mergeAircraft(root) {
  const dyn = new Set([...hubs.filter(Boolean).map(h => h.parent), ...Object.values(planeCtrls).filter(Boolean), ...(ck ? [ck.g, ...(ck.inside || [])] : [])]);
  const moving = o => { for (let q = o; q && q !== root; q = q.parent) if (dyn.has(q) || q.userData.ctrl || q.userData.helper || !q.visible) return true; return false; };
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), groups = new Map();
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.children.length || moving(o)) return;
    const m = o.material, g = o.geometry;
    if (Array.isArray(m) || m.transparent || m.alphaMap || m.alphaTest > 0 || m.transmission > 0 || o.userData.live || !g.attributes.position || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshBasicMaterial)) return;
    // untextured parts merge across colours (the colour goes into the vertices); finish is bucketed (matte/satin/metal/gloss)
    const q = v => Math.round((v ?? 0.5) * 4) / 4, plain = !m.map && !m.vertexColors && !g.attributes.color;
    const key = plain ? ['plain', m.type, q(m.roughness), q(m.metalness), m.emissive?.getHex(), m.emissiveIntensity, m.side, m.flatShading].join('|')
      : [m.type, m.color?.getHex(), m.roughness, m.metalness, m.map?.uuid, m.emissive?.getHex(), m.emissiveIntensity, m.side, m.flatShading, m.vertexColors, !!g.attributes.uv, !!g.attributes.color].join('|');
    if (!groups.has(key)) groups.set(key, { mat: m, plain, items: [] });
    groups.get(key).items.push(o);
  });
  const M = new THREE.Matrix4(), N3 = new THREE.Matrix3(), v = new THREE.Vector3();
  for (const { mat, plain, items } of groups.values()) {
    if (items.length < 2) continue;
    const hasUv = !plain && !!items[0].geometry.attributes.uv, hasCol = plain || !!items[0].geometry.attributes.color, pos = [], nor = [], uv = [], col = [];
    for (const o of items) {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
      if (!g.attributes.normal) g.computeVertexNormals();
      M.multiplyMatrices(inv, o.matrixWorld); N3.getNormalMatrix(M);
      const P = g.attributes.position, Nn = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, flip = M.determinant() < 0;   // (mirrored parts: keep their faces facing out)
      for (let t = 0; t + 2 < P.count; t += 3) for (const i of flip ? [t, t + 2, t + 1] : [t, t + 1, t + 2]) {
        v.fromBufferAttribute(P, i).applyMatrix4(M); pos.push(v.x, v.y, v.z);
        v.fromBufferAttribute(Nn, i).applyMatrix3(N3).normalize(); nor.push(v.x, v.y, v.z);
        if (hasUv) uv.push(U.getX(i), U.getY(i));
        if (plain) col.push(o.material.color.r, o.material.color.g, o.material.color.b);
        else if (hasCol) col.push(C.getX(i), C.getY(i), C.getZ(i));
      }
      if (g !== o.geometry) g.dispose();
      o.visible = false; o.userData.merged = true;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    if (hasUv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (hasCol) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    let mm = mat;
    if (plain) { mm = mat.clone(); mm.vertexColors = true; mm.color.set(0xffffff); }
    const mesh = new THREE.Mesh(geo, mm); mesh.castShadow = true; mesh.receiveShadow = items[0].receiveShadow; mesh.userData.mergedMesh = true;
    root.add(mesh);
  }
}
let pickGen = 0;
async function selectAircraft(kind) {
  const g = ++pickGen, before = aircraft; if (Fleet.isBig(kind)) { $('booting').hidden = false; $('bootingWhat').textContent = Fleet.recOf(kind).name; try { await Fleet.ready(); } catch { UI.toast('That aircraft could not be loaded: check the connection'); $('booting').hidden = true; return; } if (g !== pickGen) return; bigSetup(kind); if (unpowered) { unpowered = false; ckSwitch.bat = true; } $('preCard').hidden = true; }
  stopReplay();
  if (rec.on) stopRec();                           // (before the switch: the flight belongs to the aircraft that flew it)
  aircraft = kind; trimE = 0; onFinal = false;
  coach.stopDrill();                                 // also shows the drills of the new aircraft
  try { loadAircraftModel(kind); } catch (e) { console.error(e); UI.toast('That aircraft could not be built: back to the one before'); aircraft = before; if (Fleet.isBig(before)) bigSetup(before); loadAircraftModel(before); }   // (never wait forever on "Powering up")
  resetCamView(); if (typeof walker !== 'undefined') walker.placed = false;
  return powerUp();
}
async function moreAircraft() { const k = await Fleet.pick(aircraft); if (k == null || k === aircraft) return; await selectAircraft(k); syncFsBar(); }
for (const b of document.querySelectorAll('[data-more]')) b.onclick = moreAircraft;
{ const id = new URLSearchParams(location.search).get('fly'), k = id && Fleet.kindOf(id); if (k) { try { await Fleet.ready(); aircraft = k; bigSetup(k); } catch { UI.toast('That aircraft could not be loaded: check the connection'); } } }
loadAircraftModel(aircraft);
const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.32, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45 }));
shadow.rotation.x = -Math.PI / 2; shadow.visible = false; scene.add(shadow);   // (real shadows instead; kept for reference)
// Full size: the flight controller always flies the real RC model (its metres, its speeds). In a life-size
// world that model looked like a toy, so there it is SHOWN full size: the aircraft S times bigger, and the
// ground it covers P times further (15 m/s of model flight looks like 60 m/s = 117 kt, a real 172's cruise).
// All camera maths below stays in the model's own metres; draw3d turns the result into world metres.

const viewScale = () => big() ? FULL[aircraft] : world.on && onRealRunway && $('hwSize').value !== 'model' ? FULL[aircraft] || FULL[1] : NO_SCALE;
// where the aircraft powers up, in world metres: the quad has its own helipad beside the runway
const NO_ORG = { x: 0, z: 0 }, BIG_ORG = { x: 0, z: -50 };      // (long aircraft start nearer the end of the runway)
const org = () => replay.on && replay.org ? replay.org : aircraft <= 0 && inValley() ? HELIPAD : big() && inValley() ? BIG_ORG : hangarOrg && inValley() ? hangarOrg : NO_ORG;
// planes start parked in their hangar (Power-up: Start from), unless you ask for the runway or fly the RC-size model
let hangarOrg = null;
function fromHangar() { return !onFinal && aircraft > 0 && !big() && $('hwPlace').value === 'valley' && $('hwWorld').checked && !!renderer && inValley() && $('hwSize').value !== 'model' && $('hwFrom').value === 'hangar' && !twin(); }   // (the airliner is too big for the club hangar)
// where the pilot stands in the Pilot view: behind the aircraft, or beside the hangar door (model metres)
function pilotSpot() { if (big()) { const L = PLANE[aircraft].size, h = startHeading * Math.PI / 180, side = L * 0.95 + 10, fwd = aircraft < 0 ? L * 0.7 : L * 1.1; return { x: Math.cos(h) * side - Math.sin(h) * fwd, z: Math.sin(h) * side + Math.cos(h) * fwd }; } if (hangarOrg && !replay.on) { const { P } = viewScale(); return { x: (446 - hangarOrg.x) / P, z: (1122 - hangarOrg.z) / P }; } const d = aircraft > 0 ? -19 : -6, h = startHeading * Math.PI / 180; return { x: -Math.sin(h) * d, z: Math.cos(h) * d }; }
// after a crash: pieces, splash, sinking (js/wreck.js); the sim stands still, this shows what happens next
const wreck = createWreck(THREE, scene); let crashAt = 0, crashInto = '', lastVel = new THREE.Vector3(), testVel = null;
const onDeck = (x, z) => { if (!world.on) return Math.hypot(x, z) < 1.4; if (!inValley()) return onRealRunway && Math.hypot(x, z) < 220; return pavedAt(x, z); };   // hard, swept ground: no dust
const qSmall = new THREE.Vector3(), camSmall = new THREE.Vector3(0, 2, -6);
const camBlend = { t: 1, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 50 };   // view changes glide, never snap
let cam = 'pilot', zoom = 1;                                 // zoom: 1 = automatic size, more = closer
let dragMode = 'orbit', draggingCam = false;                 // Top defaults to Google-Maps pan; Pilot/Chase default to 3D orbit
const camOff = { az: 0, el: 0, panX: 0, panY: 0, panZ: 0 };
let pilotLock = null;                                        // once user arranges view in Pilot, freeze perspective so flight carries it unchanged
let liveAz = Math.PI, liveDist = 6, liveYaw = 0;
const hasCamOffset = () => pilotLock !== null || Math.abs(camOff.az) > 1e-4 || Math.abs(camOff.el) > 1e-4 || Math.hypot(camOff.panX, camOff.panY, camOff.panZ) > 0.02;
function ensurePilotLock() {
  if (cam !== 'pilot' || pilotLock) return;
  const spot = pilotSpot(), dx = spot.x - qSmall.x, dy = (aircraft > 0 ? 2.0 : 1.6) - qSmall.y, dz = spot.z - qSmall.z;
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
  if (b) { b.textContent = dragMode === 'pan' ? 'Drag: move' : 'Drag: look'; b.classList.toggle('on', dragMode === 'pan'); }
  const r = $('camReset'); if (r) r.hidden = !hasCamOffset();
}
function resetCamView() {
  pilotLock = null;
  Object.assign(camOff, { az: 0, el: 0, panX: 0, panY: 0, panZ: 0 });
  syncCamButtons();
}
// in the cockpit the camera buttons fold into one 'View' button, so they never cover the gauges
function camMenuOpen(open) { const b = $('camMenu'); if (!b) return; b.parentElement.classList.toggle('open', open); b.setAttribute('aria-expanded', open); b.textContent = open ? 'Close' : 'View'; }
// The right panel: the switches stay on top, the rest is in tabs (the last one you used comes back).
{
  const tabs = [...document.querySelectorAll('[data-ftab]')];
  const show = k => { const t = tabs.find(b => b.dataset.ftab === k) || tabs[0];
    for (const b of tabs) { const on = b === t; b.setAttribute('aria-selected', on); $('fp-' + b.dataset.ftab).hidden = !on; }
    try { localStorage.setItem('hx.simTab', t.dataset.ftab); } catch { /* private mode */ } };
  for (const b of tabs) b.onclick = () => show(b.dataset.ftab);      // (no arrow keys here: they fly the aircraft)
  let first = null; try { first = localStorage.getItem('hx.simTab'); } catch { /* private mode */ }
  show(first);
  // a dot on a tab: something is going on in there (a fault is active, a drill is running, wind is blowing, a real radio is connected)
  const dot = (k, on) => { const i = $('ft-' + k).querySelector('i'); if (i.hidden === !!on) i.hidden = !on; };
  setInterval(() => { dot('faults', document.querySelector('#fp-faults button.on') || +$('loss').value > 0); dot('practice', !$('drillStop').hidden); dot('weather', +$('wind').value > 0 || +$('gust').value > 0); dot('radio', !$('usbDisc').hidden); }, 400);
}
$('camMore').onclick = () => { const b = $('camMore'), on = b.parentElement.classList.toggle('more'); b.setAttribute('aria-expanded', on); b.textContent = on ? 'Less' : 'More'; };
$('camMenu').onclick = () => camMenuOpen($('camMenu').getAttribute('aria-expanded') !== 'true');
function syncCockpitOverlay() {
  const on = cam === 'cockpit';
  document.body.classList.toggle('cam-cockpit', on); camMenuOpen(false);
  if ($('cockpitHud')) $('cockpitHud').hidden = !on;
  if (camera) {
    // (the near plane is set every frame in renderFrame)
  }
}
for (const b of document.querySelectorAll('[data-cam]')) b.onclick = () => {
  const next = b.dataset.cam;
  if (next === cam) { resetCamView(); return; }
  camBlend.t = 0; camBlend.pos.copy(camera.position); camBlend.quat.copy(camera.quaternion); camBlend.fov = camera.fov;
  if (next === 'walk') placeWalker(cam === 'cockpit');
  cam = next;
  dragMode = cam === 'top' ? 'pan' : 'orbit';
  resetCamView();
  syncCockpitOverlay();
  for (const o of document.querySelectorAll('[data-cam]')) o.classList.toggle('on', o === b);
};
syncCockpitOverlay();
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
    if (cam === 'walk') { walker.yaw -= dx * 0.004; walker.pitch = Math.max(-1.3, Math.min(1.2, walker.pitch - dy * 0.004)); return; }
    if (cam === 'cockpit') {                              // turn your head: around, up and down
      camOff.az = Math.max(-2.6, Math.min(2.6, camOff.az - dx * 0.005));
      camOff.el = Math.max(-1.1, Math.min(1.15, camOff.el + dy * 0.005));
      return;
    }
    ensurePilotLock();
    camOff.az -= dx * 0.006;
    const baseEl = cam === 'top' ? Math.PI / 2 - 0.003 : cam === 'chase' ? Math.atan2(0.9, 2.4) : pilotLock.el0;
    const minEl = cam === 'top' ? 0.10 - baseEl : -0.22 - baseEl;
    const maxEl = cam === 'top' ? 0 : 1.50 - baseEl;
    camOff.el = Math.max(minEl, Math.min(maxEl, camOff.el + dy * 0.006));
  };
  let tapAt = null;
  host.addEventListener('pointerup', e => {
    if (tapAt && pts.size <= 1 && Math.hypot(e.clientX - tapAt.x, e.clientY - tapAt.y) < 6 && performance.now() - tapAt.t < 450) tapScene(e);
    tapAt = null;
  });
  host.addEventListener('pointerdown', e => {
    if (pts.size === 0) tapAt = { x: e.clientX, y: e.clientY, t: performance.now() };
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
    const p = pts.get(e.pointerId); if (!p) {
      if (e.pointerType === 'mouse' && cam === 'cockpit' && ck && ck.switches) {
        const r = host.getBoundingClientRect();
        _ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
        _ray.setFromCamera(_ndc, camera);
        host.style.cursor = _ray.intersectObjects(ck.switches, false).length ? 'pointer' : '';
      } else if (host.style.cursor) host.style.cursor = '';
      return;
    }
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
let hostW = 1, hostH = 1, glLost = false, worldDead = false;              // worldDead: the valley's shapes were on the graphics chip only, and it lost them
const noPicture = () => glLost || worldDead && inValley();
// (cached view size: reading it every frame forced layouts)
const resize = () => {
  if (!renderer) return;
  const w = host.clientWidth, h = host.clientHeight;
  if (!w || !h) return;
  hostW = w; hostH = h;
  renderer.setPixelRatio(resNow()); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
};
if (renderer) {
  renderer.setPixelRatio(resNow());
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = +(localStorage.getItem('hx.simBright') || 1.2);   // the Brightness control
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = matchMedia('(pointer: coarse)').matches ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;   // (only the aircraft casts; phones: the cheaper filter)
  renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); glLost = true; worldDead ||= !!valley;
    if (inValley()) { if (rec.on) stopRec(); worldMsg('The graphics were interrupted.', 'Reload the world', () => location.reload()); } else UI.toast('Graphics paused: recovering…'); });
  renderer.domElement.addEventListener('webglcontextrestored', () => { glLost = false; if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } world.resetRenderTargets?.(); resize(); if (!noPicture()) UI.toast('Graphics restored.'); });
  host.appendChild(renderer.domElement);
  new ResizeObserver(resize).observe(host); resize();
}
function setFov(f) { f = Math.max(2, Math.min(90, f)); if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); } }

// Pre-allocated scratch vectors & cached map metrics (avoids per-frame GC & layout reflow)
const _vQuad = new THREE.Vector3(), _vTarget = new THREE.Vector3(), _vWant = new THREE.Vector3();
const _vProj = new THREE.Vector3(), _vEye = new THREE.Vector3(), _vLook = new THREE.Vector3(), _vUp = new THREE.Vector3();
const _bq = new THREE.Quaternion();
const mapEl = $('map'), mapCtx = mapEl.getContext('2d');
let mapW = 280, mapH = 280, lastMapAt = 0, lastConsoleAt = 0, lastUiAt = 0;
new ResizeObserver(() => {
  const dpr = Math.min(3, devicePixelRatio || 1);
  mapW = Math.max(10, Math.round(mapEl.clientWidth));
  mapH = Math.max(10, Math.round(mapEl.clientHeight));
  mapEl.width = Math.round(mapW * dpr);
  mapEl.height = Math.round(mapH * dpr);
  mapCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  lastMapAt = 0;
}).observe(mapEl);

// the valley's moving map (sim-map.js); other places keep the plain rings
const far = m => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);
// How far it glides with the engine off, from the same drag figures it flies with (js/big-sim.js).
// 15 % off the best possible: nobody holds the best speed exactly, and a stopped propeller drags.
const GLIDE = { 1: [5.7, 10], 2: [6.5, 11.6], 3: [5.7, 11] };   // our models: measured in the Sim in Level with the motor off (glide ratio, m/s)
function glideOf() {
  if (aircraft <= 0) return null; if (!big()) return { ld: GLIDE[aircraft][0], v: GLIDE[aircraft][1] };
  const s = bigSpec(); return { ld: 0.85 / (2 * Math.sqrt(s.cd0 * s.k)), v: Math.sqrt(2 * s.m * 9.81 / (1.17 * s.S * Math.sqrt(s.cd0 / s.k))) };
}
const simMap = createSimMap({ canvas: mapEl, UI, data: () => (world.on ? world.chart : null), pause: on => { if (on === paused || (on && replay.on)) return false; setPaused(on); return true; },
  state: () => { const { P } = viewScale(), O = org(), to = (e, n) => [-e * P + O.x, n * P + O.z], [x, z] = to(st?.east || 0, st?.north || 0); let home = null;
    if (st?.homeLat && st.lat0 && !replay.on) home = to((st.homeLon - st.lon0) * 111320 * Math.cos(st.lat0 * Math.PI / 180), (st.homeLat - st.lat0) * 111320);
    return { x, z, P, hdg: st?.yaw || 0, wind: st && !replay.on ? [st.windE || 0, st.windN || 0] : null, kt: big(), glide: st && !replay.on && !st.onGround && !st.crashed ? glideOf() : null, h: Math.max(0, st?.height || 0), final: aircraft > 0 ? (big() ? Math.max(3000, Math.min(6500, bigSpec().vApp * 80)) : 270) : 0, track, world: to, home, traffic: (world.air?.movers || []).filter(m => m.on && m.y > 12) }; } });
$('mapIn').onclick = () => simMap.zoom(.6); $('mapOut').onclick = () => simMap.zoom(1.67); $('mapBig').onclick = mapEl.onclick = e => simMap.openBig(e.currentTarget);

// Motor output for the eye: the ESC's idle (armed, throttle down) shows as a slow turn.
const armedOut = f => (st && st.armed ? Math.max(0.04, f) : f);
// Depth precision without a logarithmic depth buffer: the near plane follows how close the nearest
// thing is (half the way to the aircraft or to the ground, never more than 8 m). In the cockpit the
// world is drawn first (near ~ the eye's height above the ground) and then the aircraft and cockpit
// (layer 1) on top with a millimetre near plane — the RC-scale panel is centimetres from your eye.
function setNear(n) { if (Math.abs(camera.near - n) > n * 0.12) { camera.near = n; camera.updateProjectionMatrix(); } }
const drawScene = () => { if (inValley() && world.on) { quad.userData.steadyR = cam === 'cockpit' || wreck.on ? 0 : (big() ? .7 : twin() ? 1.3 : aircraft > 0 ? .75 : .42) * quad.scale.x; world.follow(quad); world.render(camera); } else renderer.render(scene, camera); };
const FLOOD = new THREE.Color(0xffdcb8), floodSave = { a: new THREE.Color(), b: new THREE.Color() };
function renderFrame() {
  if (noPicture()) return;
  const p = camera.position, gy = world.on ? world.groundAt(p.x, p.z).ground : 0, hag = Math.max(0.02, p.y - gy);
  if (cam === 'cockpit' && !window.__camOverride && !wreck.on) {
    setNear(Math.max(0.15, Math.min(hag * 0.35, big() ? 5 : 3)));
    camera.layers.set(0); drawScene();
    renderer.autoClear = false; renderer.clearDepth();
    const far0 = camera.far; camera.far = 200; camera.near = big() ? 0.07 : (aircraft > 0 ? 0.003 : 0.02) * quad.scale.x; camera.updateProjectionMatrix();
    const nk = aircraft && ckSwitch.bat && !unpowered ? atmos.night : 0, h0 = hemi.intensity; if (nk > 0.02) { floodSave.a.copy(hemi.color); floodSave.b.copy(hemi.groundColor); hemi.color.lerp(FLOOD, nk); hemi.groundColor.lerp(FLOOD, nk * 0.6); hemi.intensity = Math.max(h0, 0.6 * nk); }   // dimmed warm panel lights: only for this pass, so the world outside stays dark
    camera.layers.set(1); renderer.render(scene, camera);
    if (nk > 0.02) { hemi.intensity = h0; hemi.color.copy(floodSave.a); hemi.groundColor.copy(floodSave.b); }
    camera.far = far0; camera.updateProjectionMatrix();
    renderer.autoClear = true; camera.layers.enableAll();
  } else {
    setNear(Math.max(0.22, Math.min(p.distanceTo(quad.position) * 0.4, hag * 0.5, 8)));
    drawScene();
  }
}

const chaseWant = { x: 0, y: 0, z: 0, on: false };
function draw3d(dtS) {
  if (cam !== 'chase') chaseWant.on = false;
  if (!renderer || !st) return;
  const VS = viewScale(), { S, P } = VS, O = org();
  // between the previous and the latest step (see the loop): smooth motion
  const p = prevSt || st, a = paused || !prevSt || clockT == null || st.t <= prevSt.t ? 1 : Math.max(0, Math.min(1, (clockT / 1000 - prevSt.t) / (st.t - prevSt.t))), L = (u, v) => u + (v - u) * a;
  const yawP = p.yaw + ((((st.yaw - p.yaw) % 360) + 540) % 360 - 180) * a;
  const x = -L(p.east, st.east), z = L(p.north, st.north), y = world.on ? L(p.height, st.height) : Math.max(0, L(p.height, st.height));
  // tyres and legs rest ON the surface: a compressed gear spring (or a rough step) never sinks them into it
  const gy = st.crashed || replay.on ? -Infinity : (world.on ? world.groundAt(x * P + O.x, z * P + O.z, y * P).ground / P : 0) + (inValley() ? 0.009 : 0.021) / P;
  quad.position.set(x, Math.max(y, gy), z); qSmall.copy(quad.position); camera.position.copy(camSmall);
  if (quad.scale.x !== S) { quad.scale.setScalar(S); sun.shadow.normalBias = 0.03 * S; Object.assign(sun.shadow.camera, { left: -4 * S, right: 4 * S, top: 4 * S, bottom: -4 * S, near: 1, far: 200 * Math.max(1, S / 3) }); sun.shadow.camera.updateProjectionMatrix(); landLight.distance = 120 * S; clearTrail(); }
  quad.rotation.set(-L(p.pitch, st.pitch) * Math.PI / 180, -yawP * Math.PI / 180, L(p.roll, st.roll) * Math.PI / 180);
  if (bigModel) bigModel.animate(st, paused ? 0 : dtS, cam === 'cockpit');
  else if (aircraft > 0) {
    // Animate single front propeller + blur disc and live aileron / elevator / rudder / nosewheel deflections
    const fThr = Math.max(0, (engUs('left') - 1040) / 960);
    if (planeCtrls.prop && planeCtrls.propDisc) {
      planeCtrls.prop.rotation.z = spinProp(bladeSets[0] || [], planeCtrls.propDisc, armedOut(fThr), dtS, propState[4], cam === 'cockpit');
      planeCtrls.propDisc.rotation.z = propState[4].d;
    }
    if (planeCtrls.propR) {                             // the twin's right propeller turns the other way, from its own motor
      planeCtrls.propR.rotation.z = spinProp(bladeSets[1] || [], planeCtrls.propDiscR, armedOut(Math.max(0, (engUs('right') - 1040) / 960)), dtS, propState[5], cam === 'cockpit');
      planeCtrls.propDiscR.rotation.z = propState[5].d;
    }
    const ailCmd = (st.esc1 - 1500) / 500, eleCmd = (st.esc2 - 1500) / 500, rudCmd = (st.esc4 - 1500) / 500;
    if (planeCtrls.ailL) planeCtrls.ailL.rotation.x = -ailCmd * 0.38;
    if (planeCtrls.ailR) planeCtrls.ailR.rotation.x =  ailCmd * 0.38;
    if (planeCtrls.ele)  planeCtrls.ele.rotation.x  =  eleCmd * 0.35;
    if (planeCtrls.rud)  planeCtrls.rud.rotation.y  =  rudCmd * 0.40;
    if (planeCtrls.nose) {
      if (planeCtrls.nose.userData.y0 == null) planeCtrls.nose.userData.y0 = planeCtrls.nose.position.y;
      const wantC = st.onGround ? Math.min(0.85, Math.max(0.12, -(st.vUp || 0) * 0.25 + (st.pitch < 0 ? -st.pitch * 0.04 : 0))) : 0;
      planeCtrls.nose.userData.c = (planeCtrls.nose.userData.c || 0) + (wantC - (planeCtrls.nose.userData.c || 0)) * Math.min(1, dtS * 12);
      planeCtrls.nose.position.y = planeCtrls.nose.userData.y0 + planeCtrls.nose.userData.c;
      planeCtrls.nose.rotation.y = -rudCmd * 0.35;
    }
  } else {
    for (let i = 0; i < 4; i++) {
      // Idle (armed, throttle down, ~1100 us) = slowly turning blades; faster = a blur
      // disc that gets denser with throttle (drawing fast blades would strobe).
      const f = Math.max(0, (st[`esc${i + 1}`] - 1040) / 960);
      if (!hubs[i]) continue;
      hubs[i].rotation.y = spinProp(bladeSets[i] || [], discs[i], armedOut(f), dtS, propState[i], cam === 'cockpit');
      discs[i].rotation.z = propState[i].d;
    }
  }
  shadow.position.set(x, 0.02, z);
  sun.target.position.set(x * P + O.x, y * P, z * P + O.z); sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 60 * Math.max(1, S / 3));   // the shadow box follows the quad
  shadow.material.opacity = Math.max(0.08, 0.45 - y * 0.02);
  shadow.scale.setScalar(1 + y * 0.03);
  if (st.armed && y > 0.6 && st.t - trailT >= 0.1) { trailT = st.t; addTrail(x * P + O.x, y * P + 0.05 * S, z * P + O.z); }
  markBeam(x * P + O.x, z * P + O.z);
  homeRing.visible = false;                         // home shows on the map, not as a ring on the ground
  if (homeRing.visible) {
    let hn = 0, he = 0;                               // home in the sim's metres (north/east of where it powered up)
    if (!replay.on && st.homeLat && st.lat0) { hn = (st.homeLat - st.lat0) * 111320; he = (st.homeLon - st.lon0) * 111320 * Math.cos(st.lat0 * Math.PI / 180); }
    homeRing.position.set(-he, 0, hn);
    const ph = (performance.now() % 1800) / 1800;
    homePulse.scale.setScalar(1 + ph * 1.2); homePulse.material.opacity = 0.3 * (1 - ph);
  }
  // windsock: towards where the wind blows (world x = west)
  const wn = st.windN, we = st.windE, ws = Math.hypot(wn, we), arm = sock.userData.arm;
  arm.rotation.set(0, Math.atan2(-wn, -we), -Math.max(0, 1 - ws / 6) * 1.2);   // local +x -> (east, north) of the wind (world x = west)
  { const tt = performance.now() / 1000, fl = Math.min(1, ws / 4); arm.rotation.y += Math.sin(tt * 5.3) * 0.07 * fl + Math.sin(tt * 11.7) * 0.03 * fl; arm.rotation.z += Math.sin(tt * 7.1) * 0.05 * fl; }
  _vQuad.set(x * P + O.x, y * P + 0.1 * S, z * P + O.z);
  const h = yawP * Math.PI / 180;
  liveYaw = h;
  if (ck) { const inCk = cam === 'cockpit' && !wreck.on; if (ck.g.visible !== inCk) { ck.g.visible = inCk; for (const o of ck.inside) o.visible = !inCk; } }
  if (cam === 'walk') {
    const gy = world.on ? world.groundAt(walker.x, walker.z).ground : 0;
    camera.position.set(walker.x, gy + 1.65, walker.z);
    _vLook.set(walker.x - Math.sin(walker.yaw) * Math.cos(walker.pitch), gy + 1.65 + Math.sin(walker.pitch), walker.z + Math.cos(walker.yaw) * Math.cos(walker.pitch));
    camera.up.set(0, 1, 0); camera.lookAt(_vLook); setFov(62);
  } else if (cam === 'cockpit') {
    // True onboard perspective: Cessna/DA-40 inside cockpit behind windshield, Quad nose-mounted FPV
    if (bigModel) _vEye.copy(bigModel.eye);
    else if (aircraft > 0) _vEye.set(CK_EYE[aircraft][0] / 100, CK_EYE[aircraft][1] / 100, CK_EYE[aircraft][2] / 100);   // the left seat
    else _vEye.set(0, 0.125, 0.155);
    cockpitShake(_vEye, y, dtS);
    const headAz = -camOff.az, headEl = -camOff.el - (aircraft !== 0 ? (bigModel ? bigModel.look : 0.2) : 0);   // a pilot looks a little down: panel + horizon
    _vLook.set(_vEye.x + Math.sin(headAz) * Math.cos(headEl) * 12, _vEye.y + Math.sin(headEl) * 12 - (aircraft === 0 ? 0.04 : 0.0), _vEye.z + Math.cos(headAz) * Math.cos(headEl) * 12);
    _vEye.applyQuaternion(quad.quaternion).add(quad.position);
    _vLook.applyQuaternion(quad.quaternion).add(quad.position);
    _vUp.set(0, 1, 0).applyQuaternion(quad.quaternion);
    if (aircraft > 0 && !st.onGround && !st.crashed) {
      const hrTarget = Math.max(-0.045, Math.min(0.045, ((tx.roll - 1500) / 500) * 0.035));
      head.hr = (head.hr || 0) + (hrTarget - (head.hr || 0)) * Math.min(1, dtS * 4.5);
      _hq.setFromAxisAngle(_hv.copy(_vLook).sub(_vEye).normalize(), head.hr);
      _vUp.applyQuaternion(_hq);
    }
    camera.position.copy(_vEye);
    camera.up.copy(_vUp);
    camera.lookAt(_vLook);
    const asp = camera.aspect || 1.6, baseFov = aircraft !== 0 ? Math.min(74, Math.max(60, 60 + (1.7 - asp) * 22)) : 84;
    setFov(baseFov / Math.max(0.6, Math.min(2.0, zoom)));
  } else {
    const panWX = cam === 'chase' ? Math.cos(h) * camOff.panX - Math.sin(h) * camOff.panZ : camOff.panX;
    const panWZ = cam === 'chase' ? Math.sin(h) * camOff.panX + Math.cos(h) * camOff.panZ : camOff.panZ;
    _vTarget.set(x + panWX, world.on ? y + 0.1 + camOff.panY : Math.max(0.1, y + 0.1 + camOff.panY), z + panWZ);
    const FL = world.on ? -1e6 : 0.25;
    if (cam === 'pilot') {
      if (pilotLock) {
        const az = pilotLock.az0 + camOff.az;
        const el = Math.max(-0.22, Math.min(1.50, pilotLock.el0 + camOff.el));
        const r = Math.max(1.5, Math.min(250, pilotLock.r0 * (pilotLock.zoom0 / zoom)));
        liveAz = az; liveDist = r;
        camera.position.set(_vTarget.x + r * Math.sin(az) * Math.cos(el), Math.max(FL, _vTarget.y + r * Math.sin(el)), _vTarget.z + r * Math.cos(az) * Math.cos(el));
        setFov(pilotLock.fov0);
      } else {
        const spot = pilotSpot(), dx = spot.x - x, dy = (aircraft > 0 ? 2.0 : 1.6) - y, dz = spot.z - z;
        const r0 = Math.max(1.5, Math.hypot(dx, dy, dz));
        const az = Math.atan2(dx, dz), el = Math.max(-0.22, Math.min(1.50, Math.asin(Math.max(-0.98, Math.min(0.98, dy / r0)))));
        liveAz = az; liveDist = r0;
        camera.position.set(_vTarget.x + r0 * Math.sin(az) * Math.cos(el), Math.max(FL, _vTarget.y + r0 * Math.sin(el)), _vTarget.z + r0 * Math.cos(az) * Math.cos(el));
        const dist = camera.position.distanceTo(_vTarget);
        const want = Math.max(6, 2 * Math.atan((big() ? 0.17 : twin() ? 1.1 : aircraft > 0 ? 0.62 : 0.45) * (S / P) * 5 / zoom / Math.max(1, dist)) * 180 / Math.PI);
        setFov(camera.fov + (want - camera.fov) * (1 - Math.exp(-dtS * 4)));
      }
    } else if (cam === 'chase') {
      const back = (PLANE[aircraft]?.back ?? 1.38) / zoom, up = (PLANE[aircraft]?.up ?? 0.48) / zoom;
      const r = Math.hypot(back, up), az0 = Math.atan2(Math.sin(h), -Math.cos(h)), el0 = Math.atan2(up, back);
      const az = az0 + camOff.az, el = Math.max(-0.22, Math.min(1.50, el0 + camOff.el));
      liveAz = az; liveDist = r;
      _vWant.set(_vTarget.x + r * Math.sin(az) * Math.cos(el), Math.max(FL, _vTarget.y - 0.1 + r * Math.sin(el)), _vTarget.z + r * Math.cos(az) * Math.cos(el));
      // a follower that trails by a fixed time (0.05 s) whatever the frame rate: a plain "move part of the way each
      // frame" shook the aircraft back and forth on screen whenever one frame took longer than the last
      if (big() || draggingCam || hasCamOffset() || !chaseWant.on || camera.position.distanceTo(_vWant) > 8) camera.position.copy(_vWant);
      else if (dtS > 0) {
        const TAU = 0.05, k = Math.exp(-dtS / TAU);
        for (const c of ['x', 'y', 'z']) { const v = (_vWant[c] - chaseWant[c]) / dtS, lag = v * TAU; camera.position[c] = _vWant[c] - lag + (camera.position[c] - (chaseWant[c] - lag)) * k; }
      }
      Object.assign(chaseWant, { x: _vWant.x, y: _vWant.y, z: _vWant.z, on: true });
      setFov(48);
    } else {
      const r = 35 / zoom, az = Math.PI + camOff.az, el = Math.max(0.10, Math.min(Math.PI / 2 - 0.003, Math.PI / 2 - 0.003 + camOff.el));
      liveAz = az; liveDist = r;
      camera.position.set(_vTarget.x + r * Math.sin(az) * Math.cos(el), Math.max(world.on ? -1e6 : 0.4, _vTarget.y + r * Math.sin(el)), _vTarget.z + r * Math.cos(az) * Math.cos(el));
      setFov(50);
    }
    camera.up.set(0, 1, 0);
    camera.lookAt(_vTarget);
  }
  // model metres -> world metres: around the aircraft everything grows with it; the pilot on the ground stays put
  camSmall.copy(camera.position);
  if (S !== 1 || P !== 1 || O.x || O.z) {
    const q = quad.position; if (cam === 'pilot' && !pilotLock) { camera.position.multiplyScalar(P); camera.position.x += O.x; camera.position.z += O.z; }
    else if (cam !== 'walk') { camera.position.sub(q).multiplyScalar(S).add(_vWant.copy(q).multiplyScalar(P)); camera.position.x += O.x; camera.position.z += O.z; }
    q.multiplyScalar(P); q.x += O.x; q.z += O.z;
  }
  if (world.on && cam !== 'walk' && cam !== 'cockpit') { const fl = world.groundAt(camera.position.x, camera.position.z, camera.position.y, true).ground + 0.35 * Math.sqrt(S); if (camera.position.y < fl) camera.position.y = fl; }
  if (camBlend.t < 1) {                                // glide from the old view to the new one (~0.7 s, eased)
    camBlend.t = Math.min(1, camBlend.t + dtS / 0.7);
    const e = camBlend.t < 0.5 ? 4 * camBlend.t ** 3 : 1 - (-2 * camBlend.t + 2) ** 3 / 2;
    camera.position.lerpVectors(camBlend.pos, camera.position, e);
    _bq.copy(camera.quaternion);
    camera.quaternion.slerpQuaternions(camBlend.quat, _bq, e);
    const f = camBlend.fov + (camera.fov - camBlend.fov) * e;
    if (Math.abs(f - camera.fov) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
  }
  // a crash: hand over to the wreck
  if (st.crashed && !replay.on) {
    if (!wreck.on) { if (testVel) { lastVel.copy(testVel); testVel = null; } const sp = lastVel.length(), at = world.on ? world.groundAt(quad.position.x, quad.position.z) : null, water = crashInto === 'the water' || !!at?.water && quad.position.y < at.ground + 1.5 * S; if (water) crashInto = 'the water'; crashAt = performance.now(); wreck.start({ quad, vel: lastVel, S, water, waterY: water ? world.groundAt(quad.position.x, quad.position.z).ground : 0, speed: sp, day: 1 - atmos.night, groundAt: (gx, gz, gy) => { if (!world.on) return 0; const g = world.groundAt(gx, gz); return g.building && gy < g.roof - 1 ? g.terrain : g.ground; } }); if (sound.on) sound.sim?.crash(water ? 'water' : 'solid', Math.min(1, 0.3 + sp / 40)); }
  } else { if (wreck.on) wreck.clear(); lastVel.set(-(st.vE || 0), st.vUp || 0, st.vN || 0).multiplyScalar(P); }
  if (wreck.on) { wreck.update(dtS); const w = wreck.pose; if (w) { quad.position.copy(w.op); quad.quaternion.copy(w.oq); } if (cam !== 'walk') { wreck.camera(camera); setFov(55); } }
  drawBirds(lastT / 1000);
  atmos.update(dtS, camera.position, st.windN || 0, st.windE || 0, cam === 'cockpit');
  hemi.intensity = atmos.sky * (inValley() && cam !== 'cockpit' ? 1 + (1.2 + atmos.overcast) * atmos.night : 1);   // the valley has its own moonlight: give the aircraft its share, so it isn't a black shape
  {
    const base = world.on ? { high: [2500, 32000], medium: [1800, 22000], low: [1200, 12000] }[LIFE.q] : [140, 800];
    const [fn, ff] = atmos.fogFor(base[0], base[1]); scene.fog.near = fn; scene.fog.far = ff;
    const nk = atmos.night; world.setNight(nk);
    { const m = runway.userData.surface, wet = atmos.rain; m.roughness = 0.92 - 0.6 * wet; m.color.setScalar(1 - 0.3 * wet); }
    if (runway.userData.lights) runway.userData.lights.opacity = nk;
    const lOn = aircraft > 0 && nk > 0.15 && ckSwitch.bat && !unpowered && (ckSwitch.land || ckSwitch.taxi);
    landLight.angle = ckSwitch.land ? 0.32 : 0.55;
    landLight.intensity = lOn ? (ckSwitch.land ? 60 : 28) * nk * S : 0;   // dusk/night, LAND or TAXI switch on
    // the quad has no landing light: the same lamp is the floodlight of its pad, fading as it flies away
    const atPad = aircraft <= 0 && nk > 0.05 ? Math.max(0, 1 - Math.hypot(qSmall.x, qSmall.y, qSmall.z) / (big() ? 60 : 9)) : 0;
    if (aircraft <= 0) { landLight.position.set(-1.1, 2.2, -1.7); landLight.target.position.set(0, 0, 0); landLight.angle = 0.7; landLight.intensity = 8 * S * nk * atPad; }
    else if (bigModel) { const S1 = quad.scale.x; landLight.position.set(0, 1.4 / S1, bigModel.box.max.z / S1 * 0.5 + 0.55); landLight.target.position.set(0, -0.35, 10); }
    else { landLight.position.set(0, twin() ? 0.05 : 0.14, twin() ? 0.84 : 0.40); landLight.target.position.set(0, -0.35, 10); }   // in the nose, ahead of the cockpit
    if (ck?.face) {
      const batOn = ckSwitch.bat && !unpowered, pOn = batOn && ckSwitch.avn;
      for (const m of ckTrims) m.emissiveIntensity = 0.22 - 0.16 * nk;
      ck.face.emissive.setRGB(1, 0.94 - 0.16 * nk, 0.92 - 0.4 * nk);
      ck.face.emissiveIntensity = batOn ? (pOn ? 0.36 + 0.48 * nk : 0.04) : 0;
      for (const l of ck.litMats || []) {
        const b = l.k === 'avn' ? (pOn ? 1 : 0.08) : l.k === 'cmp' ? (batOn ? 0.95 - 0.18 * nk : 0.35) : (batOn ? 0.92 - 0.12 * nk : 0.25);
        if (l.k === 'dome') l.m.color.setRGB(b, b * 0.89, b * 0.70); else l.m.color.setScalar(b);
      }
    }
    // windshield rain streaks inside cockpit
    if (!rainCv.parentElement && renderer?.domElement?.parentElement) renderer.domElement.parentElement.appendChild(rainCv);
    if (cam === 'cockpit' && atmos.rain > 0.05) {
      const rw = Math.max(1, rainCv.clientWidth), rh = Math.max(1, rainCv.clientHeight);
      if (rainCv.width !== rw || rainCv.height !== rh) { rainCv.width = rw; rainCv.height = rh; }
      rainCv.style.display = 'block';
      rainCtx.clearRect(0, 0, rw, rh);
      rainCtx.save();
      // clip streaks to the upper windshield pane so drops never draw over ceiling/header/door/glareshield/gauges
      const yfTop = aircraft === 2 ? 0.08 : 0.24, yfBot = 0.45;
      const yTop = yfTop * rh, yBot = yfBot * rh;
      rainCtx.beginPath(); rainCtx.rect(0.18 * rw, yTop, 0.72 * rw, yBot - yTop); rainCtx.clip();
      rainCtx.strokeStyle = `rgba(220,234,248,${(0.24 + 0.12 * (1 - nk)) * atmos.rain})`;
      rainCtx.lineWidth = 1.3;
      const spd = 0.25 + Math.min(2.2, (st.tas || 0) / 14);
      rainCtx.beginPath();
      for (const d of rainDrops) {
        d.y -= d.sp * spd * dtS * 0.55; d.x += (d.x - 0.5) * d.sp * spd * dtS * 0.35;
        if (d.y < yfTop - d.len * (0.4 + 0.4 * spd) || d.y > yfBot + 0.02 || d.x < 0.16 || d.x > 0.92) { d.x = 0.18 + Math.random() * 0.72; d.y = yfTop + 0.02 + Math.random() * (yfBot - yfTop - 0.02); }
        const px = d.x * rw, py = d.y * rh, ll = d.len * rh * (0.4 + 0.4 * spd), dx = (d.x - 0.5) * ll * 0.5;
        rainCtx.moveTo(px, py); rainCtx.lineTo(px - dx, py + ll);
      }
      rainCtx.stroke(); rainCtx.restore();
    } else if (rainCv.style.display !== 'none') rainCv.style.display = 'none';
    {
      const two = lights.nav.length === 2; if (two) lights.nav.forEach((n, i) => n.getWorldPosition(fxTips[i]));
      const q = quad.position, plane = aircraft > 0, span = bigModel?.heli ? bigModel.info.spec.R * 2 : two ? fxTips[0].distanceTo(fxTips[1]) : 0.45 * S, at = world.on ? world.groundAt(q.x, q.z, q.y, true) : null, gnd = at ? at.ground : 0, damp = Math.max(atmos.mist, atmos.rain) > 0.2 ? 1.3 : 1;
      fxDir.set(0, 0, 1).applyQuaternion(quad.quaternion);
      fx.update(paused ? 0 : dtS, { plane, heli: aircraft < 0 && big(), jet: !!bigModel?.info.spec.jet, x: q.x, z: q.z, ground: gnd, agl: q.y - gnd, msl: q.y + (inValley() ? 420 : 2300), span, len: bigModel ? bigModel.info.spec.len : span * 0.75, tips: two ? fxTips : [], dir: fxDir, heading: Math.atan2(-fxDir.x, fxDir.z), speed: Math.hypot(st.vN || 0, st.vE || 0) * P, wind: [-(st.windE || 0), st.windN || 0],
        down: !!st.onGround, crashed: !!st.crashed || wreck.on, paved: inValley() ? pavedAt(q.x, q.z, 0) : true, water: !!at?.water, wet: atmos.rain, day: 1 - atmos.night * 0.95, gold: atmos.gold || 0, power: aircraft < 0 && big() ? st.rotor || 0 : Math.max(0, (st.esc3 - 1040) / 960),
        load: plane ? Math.max(Math.abs(st.roll) / (big() ? 48 : 36), (st.aoa || 0) / (big() ? 13 : 9.5)) * damp : 0 }, camera, renderer.domElement.height);
    }
  }
  if (sound.on && sound.sim) {
    const d = camera.position.distanceTo(quad.position) / S;
    _vProj.copy(quad.position).project(camera);
    const vx = -(st.vE || 0), vy = st.vUp || 0, vz = st.vN || 0, E = bigSpec();
    const radial = d > 0.01 ? (vx * (quad.position.x - camera.position.x) + vy * (quad.position.y - camera.position.y) + vz * (quad.position.z - camera.position.z)) / d / S : 0;
    const out = us => Math.max(0, ((us || 1000) - 1040) / 960);
    if (!st.onGround) audioVs = Math.abs(Math.min(0, st.vUp || 0));
    sound.sim.update({
      muted: paused || unpowered || (replay.on && !replay.playing) || wreck.on,
      kind: aircraft, outs: twin() ? [out(engUs('left')), out(engUs('right'))] : aircraft > 0 ? [out(st.esc3)] : [out(st.esc1), out(st.esc2), out(st.esc3), out(st.esc4)],
      volts: st.volts, armed: !!st.armed, onGround: !!st.onGround, impact: audioVs,
      tas: aircraft > 0 ? st.tas : Math.hypot(st.vN || 0, st.vE || 0), aoa: st.aoa || 0, stallAoa: PLANE[aircraft]?.horn ?? 12.5,   // the horn sounds a few degrees before the stall
      dist: d, panX: _vProj.z < 1 ? _vProj.x : 0, radialV: radial, cockpit: cam === 'cockpit', chase: cam === 'chase',
      wind: Math.hypot(st.windN || 0, st.windE || 0), rain: atmos.rain,
      ...(E ? { engine: E.engine, vMax: E.vMax, outs: E.heli ? [st.rotor] : E.n > 1 ? [out(engUs('left')), out(engUs('right'))] : [out(st.esc3)], vs: st.vUp, gear: st.gear, flap: st.flap, rev: st.rev, reheat: ['f16', 'sr71', 'concorde'].includes(E.id) ? Math.max(0, (out(st.esc3) - 0.88) / 0.12) : 0 } : {}),
    });
  }
  if (window.__camOverride) { const o = window.__camOverride; camera.position.set(...o.pos); camera.up.set(0, 1, 0); camera.lookAt(...o.look); if (o.fov) { camera.fov = o.fov; camera.updateProjectionMatrix(); } }   // (tests / screenshots)
  skyMesh.position.set(camera.position.x, world.on ? camera.position.y : 0, camera.position.z);
  if (inValley() && valley.looks?.U?.uWind) valley.looks.U.uWind.value.set(-(st.windE || 0), st.windN || 0);
  world.update(camera.position);
  ground.position.set(camera.position.x, -0.05, camera.position.z);
  grassTex.offset.set((camera.position.x / GRASS_M) % 1, (-camera.position.z / GRASS_M) % 1);
  updateLife(dtS, x * P + O.x, y * P, z * P + O.z, h);
  trail.visible = replay.on;                          // only when you look back at a recorded flight: in the air nothing follows the aircraft
  renderFrame();
  // When the quad is far or you panned away, a ring marks where the quad is.
  const m = $('marker'), dist = camera.position.distanceTo(_vQuad);
  _vProj.copy(_vQuad).project(camera);
  const show = cam !== 'cockpit' && (cam !== 'pilot' || hasCamOffset()) && dist > 25 * S && _vProj.z < 1 && Math.abs(_vProj.x) < 1.1 && Math.abs(_vProj.y) < 1.1;
  if (m.hidden === show) m.hidden = !show;
  if (show) setS(m, 'transform', `translate(${Math.round((_vProj.x + 1) / 2 * hostW)}px, ${Math.round((1 - _vProj.y) / 2 * hostH)}px)`);
}

// ------------------------------------------------------------ instruments ---
const MODES = ['Stabilize', 'Alt hold', 'Pos hold'];
let lastConsole = '', alertMsg = '';
function fmtTime(s) { const m = Math.floor(s / 60); return `${String(m).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`; }
const num = (v, d = 1) => { if (!Number.isFinite(v)) return '--'; const s = v.toFixed(d); return +s === 0 ? (0).toFixed(d) : s; };   // (never "-0.0")

// One line: what the flight controller is doing with your sticks right now.
function bigDoing() {
  const I = PLANE[aircraft], s = I.spec, pull = touchDev ? 'right pad gently <b>down</b>' : 'pull <b>↓</b> gently', thr = touchDev ? 'left pad' : '<b>W/S</b>';
  if (st.crashed) return ''; if (st.event === 30) return '<b>Edge of the valley</b> · it turns back by itself';
  if (s.heli) {
    if (!st.armed) return st.event === 15 ? '<b>Landed</b> · engines off' : `Engines off · ${touchDev ? 'tap <b>ENGINES</b>' : '<b>Space</b>'} starts them, wait for the rotor, then ${touchDev ? 'left pad <b>up</b>' : 'lever up (<b>W</b>)'}`;
    if (st.rotor < 0.85 && st.onGround) return `<b>Rotor speeding up</b> · ${Math.round(st.rotor * 100)} %`;
    if (st.landing) return `<b>${QuadSource.PHASES[st.phase] || 'Automatic'}</b> · AUX Off gives control back`;
    if (st.vrs > 0.15) return '<b>Sinking into your own downwash!</b> · fly forward to get out of it';
    return ['<b>Stabilize</b> · lever = lift, about the middle to hover', '<b>Alt hold</b> · lever in the middle holds the height', '<b>Pos hold</b> · let everything go and it stays there'][st.mode] + ` · right stick tilts the way you want to go`;
  }
  if (!s.glider && !st.armed) return `Engines off · ${touchDev ? 'tap <b>ENGINES</b>, then left pad <b>up</b>' : '<b>Space</b> starts them, then full power (<b>W</b>)'} · ${pull} at <b>${I.rot}</b>`;
  if (st.phase === 14) return '<b>Return home</b> · AUX Off gives control back'; if (st.phase === 15) return '<b>Circling over home</b> · AUX Off gives control back';
  if (st.onGround) return st.tas > 2 ? (st.thrNow > 1500 ? `<b>Takeoff roll</b> · ${Math.round((st.ias ?? st.tas) * 1.944)} kt · ${pull} at <b>${I.rot}</b>` : '<b>Rolling out</b> · brakes on by themselves with the power off') : `Ready · full power, ${pull} at <b>${I.rot}</b>`;
  if ((st.ias ?? st.tas) < s.vs * 1.12) return `<b>Too slow!</b> · nose down${s.glider ? '' : ', power up'}`;
  if (onFinal && st.mode < 2 && st.height < 400) return st.height > 14 ? `<b>On final</b> · it follows the glide path, keep the runway in the middle · about ${Math.round(s.vApp * 1.944)} kt${s.glider ? ` · too high? open the airbrakes (${thr})` : ` with ${thr}`}` : `<b>Over the runway</b> · ${s.glider ? '' : 'power off, then '}${pull} until the wheels touch`;
  if (s.glider) return st.plates > 0.05 ? `<b>Airbrakes ${Math.round(st.plates * 100)} %</b> · coming down steeply · ${touchDev ? 'left pad <b>down</b>' : '<b>S</b>'} closes them` : `<b>Gliding</b> · circle under the birds, the air rises there · ${touchDev ? 'left pad <b>up</b>' : '<b>W</b>'} opens the airbrakes`;
  return ['<b>Manual</b> · no help: the stick sets the wing angle and the roll, as in the real one', '<b>Level</b> · stick = bank and climb, let go and it flies straight', '<b>Cruise</b> · holds height and heading, the stick changes them'][st.mode];
}
function doingText() {
  if (big() && !unpowered && !replay.on) return bigDoing();
  if (touchDev && !unpowered && !replay.on && aircraft > 0 && !st.crashed) {   // no keyboard on a phone: name the pads
    if (!st.armed && !(planeFc && st.event === 15)) return 'Left pad <b>down</b>, tap <b>ARM</b>, then left pad <b>up</b> · lift off near 18 kt';
    if (!planeFc && !st.linkLost) return st.onGround ? `<b>Takeoff roll</b> · right pad gently <b>down</b> near 18 kt` : `<b>Airborne</b> · left pad throttle and rudder, right pad climb and turn`;
  }
  if (touchDev && onFinal && planeFc && st.armed && !st.onGround && !st.crashed && (st.phase === 11 || st.phase === 12)) return st.height > 5 ? '<b>On final</b> · right pad: small moves, runway in the middle' : '<b>Over the runway</b> · left pad down, right pad gently down';
  if (unpowered && !replay.on) return `Battery <b>off</b> · ${cam === 'walk' ? `walk with ${touchDev ? 'the <b>right pad</b>' : '<b>W/S/A/D</b>'}, drag to look, tap parts to inspect` : 'choose <b>Walk</b> for a walk-around'} · plug in the battery (checklist) to power up`;
  if (replay.on) return `<b>Replay</b> · ${QuadSource.SHORT[st.phase] || (st.phase ? 'phase ' + st.phase : 'flying')} · drag the timeline, the sticks do nothing here`;
  if (aircraft > 0 && planeFc) {
    if (st.crashed) return '';
    if (!st.armed) return st.event === 15 ? '<b>Landed itself after the glide</b> · ARM switch off, then on to fly again'
      : 'Disarmed · MODE <b>Level</b> is easiest · throttle down, flip ARM (<b>Space</b>), full throttle (<b>W</b>), rotate at ' + PLANE[aircraft].rot;
    if (st.phase === 14) return `<b>Return home</b> · flying home at a safe height${st.linkLost ? ' (link lost)' : ' · AUX Off gives it back'}`;
    if (st.phase === 15) return `<b>Circling</b> · ${st.linkLost ? 'over home, waiting for the link (then a motor-off glide down)' : 'holding height · AUX Off gives it back'}`;
    if (st.phase === 16) return '<b>Link lost · gliding down</b> · motor off, gentle circles, wings level near the ground';
    if (st.imuFailed) return '<b>IMU failed</b> · flying MANUAL: the sticks move the surfaces directly';
    if (onFinal && !st.onGround && (st.phase === 11 || st.phase === 12)) return st.height > 5 ? '<b>On final</b> · keep the runway in the middle with small <b>←→</b> · <b>W/S</b> = sink slower or faster' : '<b>Over the runway</b> · throttle down (<b>S</b>), then hold <b>↓</b> gently until the wheels touch';
    if (st.mode === 0) return '<b>Manual</b> · no help: the sticks move the surfaces directly, like flying without a flight controller';
    if (st.mode === 1) return '<b>Level</b> · let go and the wings level themselves · roll stick = bank angle, pitch stick = climb angle';
    return `<b>Cruise</b> · holds height and heading with the sticks centered · pitch stick moves the height${st.modeWanted === 2 && !st.baroFitted ? ' (no barometer: works like Level)' : ''}`;
  }
  if (aircraft > 0) {
    if (st.crashed) return '';
    if (st.linkLost) return '<b>Link lost (failsafe)</b> · no flight controller: the receiver cut the motor and centered the controls';
    if (!st.armed) return 'Disarmed · throttle down, flip ARM (<b>Space</b>), push <b>W</b> to accelerate, pull <b>↓</b> gently past ' + PLANE[aircraft].rot;
    if (st.onGround) return `<b>Takeoff roll</b> · TAS ${num(st.tas)} m/s · use <b>A/D</b> rudder on the runway, gently pull <b>↓</b> near ${PLANE[aircraft].rot} to climb`;
    return `<b>Airborne (${PLANE[aircraft].short})</b> · TAS ${num(st.tas)} m/s · AOA ${num(st.aoa)}° · <b>W/S</b> throttle · <b>↑↓</b> elevator · <b>←→</b> aileron · <b>A/D</b> rudder`;
  }
  if (!st.armed) return st.crashed ? '' : touchDev ? `Left pad <b>down</b>, then tap <b>ARM</b>${st.gpsFitted && !(st.homeLat || st.sats >= 6) ? ' · Return home needs GPS first' : ''}` : `Disarmed · throttle at the bottom, then the ARM switch${st.gpsFitted ? ' · for Return home, wait ~5 s after power-up (GPS saves home at arming)' : ''}`;
  // AUX off and link fine, but it still lands: it waits for the throttle stick (handBack() in the FC)
  if (st.landing && st.phase === 8 && !st.linkLost && tx.aux < 1300 && tx.arm >= 1500 && tx.thr < 1500) return '<b>Raise the throttle to the middle to take over</b> · until then it keeps landing, and you can steer';
  if (st.landing) return `<b>Automatic</b> · ${QuadSource.PHASES[st.phase] || 'landing'} · ${(st.phase === 8 || st.phase === 2) && !st.linkLost ? 'the throttle is automatic, you can steer' : 'your sticks are ignored'}${st.linkLost ? '' : ' (AUX Off or MODE gives control back)'}`;
  const need = st.modeWanted === 2 && st.mode < 2 ? 'Pos hold needs GPS fix + compass + barometer' : st.modeWanted >= 1 && st.mode === 0 ? 'Alt hold needs the barometer' : '';
  if (st.mode === 0) return `<b>Stabilize</b> · the throttle is yours (green line = hover); it levels itself but drifts with the wind${need ? ` · ${need}` : ''}`;
  if (!st.altOn) return `<b>${MODES[st.mode]}</b> · waiting: bring the throttle stick to the middle to hold the height`;
  if (st.mode === 1) return `<b>Alt hold</b> · holding the height · throttle up/down = climb/sink · drifts with the wind${need ? ` · ${need}` : ''}`;
  return st.posActive ? '<b>Pos hold</b> · holding this spot against the wind' : '<b>Pos hold</b> · you are steering · let go of the right stick to stop and hold here';
}

const shown = { p: 0, r: 0, m: [1000, 1000, 1000, 1000] };
// DOM writes only when the value changed: every write makes the browser recompute styles and repaint,
// and on a phone that cost more per frame than the whole 3D world
// (compared with the live value, not a remembered copy: other code also writes some of these elements)
let lastSlowAt = 0, modeBtns = null;
const setT = (id, v) => { const el = $(id), s = String(v); if (el.textContent !== s) el.textContent = s; };
const setH = (id, v) => { const el = $(id); if (el.__h !== v || el.__hn !== el.childNodes.length) { el.innerHTML = v; el.__h = v; el.__hn = el.childNodes.length; } };
const setC = (id, v) => { const el = $(id); if (el.className !== v) el.className = v; };
const setS = (el, prop, v) => { if (el.style[prop] !== v) el.style[prop] = v; };
// scales of the flight display: meters for the models, knots and feet for the full-size aircraft
const HUD_RC = { speedTape: { step: 1, labelEvery: 5, range: 10 }, altTape: { step: 2, labelEvery: 10, range: 20 }, altUnit: 'm', vsUnit: 'VS m/s', vsText: v => (v > 0 ? '+' : '') + num(v / 196.85) };
const HUD_BIG = { speedTape: { step: 5, labelEvery: 10, range: 25 }, altTape: { step: 20, labelEvery: 100, range: 200 }, altUnit: 'ft', vsUnit: 'VS fpm', vsText: v => (v > 0 ? '+' : '') + Math.round(v / 10) * 10 };
function updateUi(nowMs = performance.now()) {
  if (!st) return;
  const k = Math.min(1, 1 - Math.exp(-(nowMs - lastUiAt) * 0.014));
  lastUiAt = nowMs;
  // (dt-independent exponential smoothing, like a real instrument needle)
  shown.p += (st.fcPitch - shown.p) * k; shown.r += (st.fcRoll - shown.r) * k;
  { // drawn at the screen's real pixel density (sharp on phones)
    const cv = $('flyAi'); if (nowMs - (cv.__at || 0) >= (touchDev ? 30 : 15) && !document.body.classList.contains('cam-cockpit')) { cv.__at = nowMs;
      const B = !!bigModel, v = aircraft > 0 ? (B ? st.ias ?? st.tas : st.tas) : Math.hypot(st.vN, st.vE), gt = aircraft > 0 ? (B ? 'IAS' : 'TAS') : 'GS', home = !replay.on && st.homeM > 3 && st.homeLat && st.lat0 ? { brg: Math.atan2((st.homeLon - st.lon0) * 111320 * Math.cos(st.lat0 * Math.PI / 180) - st.east, (st.homeLat - st.lat0) * 111320 - st.north) * 180 / Math.PI, text: far(st.homeM) } : null, W = simMap.target ? simMap.way() : null;
      Pfd.draw(cv, { pitch: shown.p, roll: shown.r, heading: ((st.yaw % 360) + 360) % 360, speed: v * (B ? 1.94384 : 1), alt: st.baroH * (B ? 3.28084 : 1), vs: st.baroVs * 196.85, home: W ? { brg: W.brg, text: `${W.of > 1 ? `#${W.n} ` : ''}${far(W.dist / viewScale().P)}` } : home },
        { U: B ? HUD_BIG : HUD_RC, speedUnit: `${gt} ${B ? 'kt' : 'm/s'}`, bands: [], altMin: -1000, compact: true }); }
  }
  const slow = nowMs - lastSlowAt >= 100; if (slow) lastSlowAt = nowMs;   // text, lights, banners: 10 Hz is plenty for the eye (phones: the page, not the 3D, was the cost)
  if (slow) {
  setT('rAlt', big() ? String(Math.round(st.baroH * 3.28084)) : num(st.baroH));
  { const s = $('srcTag'), t = $('trimTag'); s.hidden = !ctlSource; if (ctlSource) setT('srcTag', ctlSource); t.hidden = !trimE; if (trimE) setT('trimTag', `TRIM ${trimE > 0 ? '+' : '−'}${Math.abs(Math.round(trimE * 100))} %`); }
  if (world.on && inValley()) setT('satCredit', worldCredit());
  setT('rVs', big() ? String(Math.round(st.baroVs * 19.685) * 10) : num(st.baroVs));
  { const a = $('airTag'), v = airUp.now, show = Math.abs(v) > 0.25 && !st.onGround && !replay.on; a.hidden = !show; if (show) setT('airTag', `AIR ${v > 0 ? '▲' : '▼'} ${Math.abs(v).toFixed(1)}`); }
  setT('rGs', big() ? String(Math.round((aircraft > 0 ? st.ias ?? st.tas : Math.hypot(st.vN, st.vE)) * 1.94384)) : num(aircraft > 0 ? st.tas : Math.hypot(st.vN, st.vE)));
  setT('rHome', aircraft > 0 ? num(st.aoa) : (st.homeM >= 0 ? num(st.homeM, 0) : '--'));
  setT('rBatt', big() ? (bigSpec().glider ? '--' : String(Math.round(st.fuel))) : num(st.fcVolts, 2));
  setT('rFuel', !big() && Number.isFinite(st.fuel) && st.fuel >= 0 ? `${Math.round(st.fuel)}%` : '');
  $('rBatt').parentElement.classList.toggle('warn', !!(st.battLow || st.battCrit));
  const SHORT = ['Stab', 'Alt', 'Pos'];
  const modeTxt = replay.on ? (QuadSource.SHORT[st.phase] || 'Flying') : aircraft > 0 && planeFc ? (st.posActive ? 'Auto' : PLANE_MODES[st.mode] || '--') : aircraft > 0 ? (st.linkLost ? 'Failsafe' : st.armed ? 'Manual' : 'Ready') : (st.landing ? 'Auto' : st.mode < st.modeWanted ? `${SHORT[st.mode]} (${SHORT[st.modeWanted]} n/a)` : MODES[st.mode]);
  setT('rMode', modeTxt);
  if (typeof syncFsBar === 'function') syncFsBar();
  if (Callouts.enabled) {
    const ev = st.event | 0;
    Callouts.update({ armed: !!st.armed,
      mode: st.phase > 0 ? QuadSource.SHORT[st.phase] : aircraft > 0 && planeFc ? PLANE_MODES[st.mode] : aircraft > 0 ? null : MODES[st.mode],
      why: ((st.phase >= 1 && st.phase <= 8) || st.phase >= 14) && ev ? QuadSource.EVENTS[ev] : '',
      home: st.gpsFitted ? !!st.hasHome : null, linkPct: st.rxQuality, linkLost: !!(st.linkLost || st.rxFailsafe),
      battLow: !!st.battLow, battCrit: !!st.battCrit, volts: st.fcVolts || st.volts,
      warn: QuadSource.WARN_EVENTS.has(ev) ? QuadSource.EVENTS[ev] : '' });
  }
  for (const b of (modeBtns ||= [...document.querySelectorAll('[data-mode]')])) b.classList.toggle('na', st.armed && !st.landing && +b.dataset.mode === tx.mode && st.mode < st.modeWanted);
  setH('doing', doingText());
  { const near = cam === 'walk' && Math.hypot(walker.x - quad.position.x, walker.z - quad.position.z) < (big() ? PLANE[aircraft].size * 0.62 + 4 : viewScale().S > 1 ? 9 : 4);
    $('enterBtn').hidden = !near; if (near) $('enterBtn').textContent = aircraft !== 0 ? 'Enter the cockpit' : 'FPV camera view'; }
  updatePreflight();
  }
  if (st && !replay.on && !unpowered) {
    const dt = (nowMs - coachAt) / 1000 * speed; coachAt = nowMs;   // (flight time, not wall clock)
    const plane = aircraft > 0, sigma = Math.pow(1 - 2.25577e-5 * fieldElev, 4.2559);   // approach speed rises in thin air
    const O = org(), PP = viewScale().P, val = plane && inValley() && viewScale().S > 1;   // (the valley's runway starts at z -110 whatever hangar you came from)
    if (!paused && !booting && !noPicture()) coach.update(st, { x: val ? -st.east + O.x / PP : -st.east, z: val ? st.north + O.z / PP : st.north, dt, thr: Math.max(0, ((plane ? st.esc3 : st.thrNow) - 1040) / 960),
      heading0: val ? 0 : startHeading, thrOff: onRealRunway ? (inValley() ? 110 : 60) / viewScale().P : 15, halfWidth: onRealRunway ? (inValley() ? 14 : 22.5) / viewScale().P : 3, vRef: (PLANE[aircraft]?.vRef ?? 9) / Math.sqrt(sigma) });
  }
  if (slow) { const pl = $('padL'), pr = pl.clientWidth / 2 - 14, hy = (st.hoverThr - 1500) / 500;
  $('hoverTick').hidden = aircraft > 0;
  setS($('hoverTick'), 'top', `${Math.round(pl.clientHeight / 2 - hy * pr - 1)}px`); }
  const barDt = Math.min(.2, (nowMs - (shown.at || 0)) / 1000), barK = 1 - Math.exp(-barDt * 12); shown.at = nowMs;   // (same speed on every screen)
  if (aircraft > 0) {
    // Show live control deflections & throttle for Project-C
    const mapIds = [['m4', 'esc1'], ['m1', 'esc2'], ['m3', 'esc3'], ['m2', 'esc4']];
    mapIds.forEach(([elId, key], idx) => {
      shown.m[idx] += ((idx === 2 && bigModel && bigSpec()?.glider ? 1000 + 1000 * (st.plates || 0) : st[key]) - shown.m[idx]) * barK;   // (a glider: its airbrakes)
      setS($(elId), 'height', `${Math.round(Math.max(0, Math.min(100, (shown.m[idx] - 1000) / 10)))}%`);
    });
  } else {
    for (let i = 1; i <= 4; i++) {
      shown.m[i - 1] += (st[`esc${i}`] - shown.m[i - 1]) * barK;
      setS($(`m${i}`), 'height', `${Math.round(Math.max(0, Math.min(100, (shown.m[i - 1] - 1000) / 10)))}%`);
    }
  }

  if (slow) {
  // top bar: phase (as the app shows the real quad), link badge, time
  let phase = QuadSource.SHORT[st.phase] || '';
  if (aircraft > 0 && planeFc && !st.armed) phase = 'Disarmed';
  if (st.phase === 0 && !(aircraft > 0 && planeFc)) phase = aircraft > 0 ? (st.linkLost ? 'Failsafe' : st.armed ? (st.onGround ? 'Takeoff roll' : 'Flying') : 'Ready') : (st.armed ? (st.altOn ? 'Alt hold' : 'Flying') : 'Disarmed');
  setT('phase', st.crashed ? 'Crashed' : phase);
  setT('badge', replay.on && !st.linkLost ? 'Replay' : !st.rxOk ? 'No PPM' : st.linkLost ? 'Link lost' : `Link ${Math.round(st.rxQuality)} %`);
  setC('badge', `badge ${!st.rxOk || st.linkLost ? 'lost' : 'live'}`);
  setT('timer', fmtTime(st.t));

  // why (the FC's latest event), as the app would show it
  const ev = st.event | 0, autoPhase = (st.phase >= 1 && st.phase <= 8) || (st.phase >= 14 && st.phase <= 16);   // 9/10 = alt/pos hold: the pilot's own modes
  let msg = '';
  if (st.imuFailed) msg = 'IMU failed · motors stopped';
  else if (autoPhase) msg = (QuadSource.PHASES[st.phase] || '') + (ev ? ` · ${QuadSource.EVENTS[ev]}` : '');
  else if (ev && (QuadSource.WARN_EVENTS.has(ev) || !st.armed)) msg = QuadSource.EVENTS[ev];
  else if (st.battCrit) msg = 'Battery critical';
  else if (st.battLow) msg = big() ? 'Fuel low · land soon' : 'Battery low · land soon';
  if (msg !== alertMsg) {
    alertMsg = msg;
    setT('alert', msg);
    $('alert').classList.toggle('show', !!msg);
    $('alert').classList.toggle('info', !!msg && !autoPhase && !st.imuFailed && !st.battCrit && !st.battLow && ev !== 1 && ev !== 2);
  }

  // status light and buzzer (what you'd see and hear on the quad)
  const red = !unpowered && st.ledRed > 0, green = !unpowered && st.ledGreen > 0;   // no battery: no light
  setC('led', `fly-led ${red && green ? 'yellow' : red ? 'red' : green ? 'green' : ''}`);
  setT('ledText', red && green ? 'FC light: yellow' : red ? 'FC light: red' : green ? 'FC light: green' : unpowered ? 'FC: no battery' : 'FC light: off');
  $('buzz').classList.toggle('on', st.buzzer > 0);
  // the receiver's own light and link quality (its real firmware decides them)
  const rr = st.rxLedRed > 0, rg = st.rxLedGreen > 0;
  setC('rxLed', `fly-led ${rr && rg ? 'yellow' : rr ? 'red' : rg ? 'green' : ''}`);
  setT('rxText', st.rxFailsafe ? 'RX: failsafe' : `RX ${Math.round(st.rxQuality)} %`);

  // crash
  const crashed = st.crashed > 0;
  $('crash').hidden = !crashed || nowMs - crashAt < 2600;      // first see what happened, then read about it
  if (crashed) { const water = crashInto === 'the water'; setT('crashHead', water ? 'IN THE WATER' : 'CRASHED'); setT('crashWhy', water ? (wreck.t > 22 ? 'the aircraft has sunk' : 'the aircraft is filling up and sinking') : crashInto ? `flew into ${crashInto}` : st.impact > 3 ? `hit the ground at ${st.impact.toFixed(1)} m/s` : 'on its side'); }

  }
  // map: cached dimensions & throttled ~12 Hz to eliminate layout reflow / stutter
  const p = [st.east, st.north];
  if (!track.length || Math.hypot(p[0] - track[track.length - 1][0], p[1] - track[track.length - 1][1]) > 0.5) { track.push(p); if (track.length > 1500) track.shift(); }
  if (nowMs - lastMapAt >= 80 && mapEl.offsetParent) {   // (its tab is open)
    lastMapAt = nowMs;
    const real = simMap.draw(mapW, mapH), W = real && simMap.way(); if ($('mapBig').hidden === real) { $('mapBig').hidden = $('mapTools').hidden = !real; }
    if (!real) { const d = mapEl.width / mapW; mapCtx.setTransform(d, 0, 0, d, 0, 0); Instruments.map(mapCtx, mapW, mapH, { track, pos: p, heading: st.yaw, stale: false, quad: true }); }
    setT('mapHint', W ? `${W.of > 1 ? `mark ${W.n} of ${W.of}` : 'your mark'}: ${far(W.dist / viewScale().P)}` : big() ? 'tap for the big map' : st.hasHome ? 'meters from home' : st.gpsFitted ? (st.armed ? 'no home this flight (armed too soon)' : 'home is saved at arming, after 5 s of steady GPS') : 'no GPS fitted');
  }
  if (slow && !paused && !replay.on && simMap.target && !st.onGround) {   // the route: on to the next mark when you reach one
    const n = simMap.way().n, end = simMap.pass(big() ? 300 : aircraft > 0 ? 60 : 30);
    if (end) { const m = end === 'done' ? 'Last mark reached' : `Mark ${n} reached`; UI.toast(end === 'done' ? `${m}: the arrow points home` : `${m}, on to ${n + 1}`, 2600); Callouts.say(end === 'done' ? `${m}. Fly home` : `Next, mark ${n + 1}`); }
  }
  if (slow) usbRadio.updateBenchUi();
  txUi.update(nowMs, slow);
  if (cam === 'cockpit') cockpitUi(nowMs);

  // console: skip for fixed-wing & throttle to 4 Hz (avoids decoding WASM buffer every frame)
  if ((aircraft === 0 || planeFc) && nowMs - lastConsoleAt >= 250) {
    lastConsoleAt = nowMs;
    const text = sim.console();
    if (text !== lastConsole) {
      lastConsole = text;
      const el = $('console'), atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 20;
      el.textContent = text.split('\n').slice(-300).join('\n');
      if (atEnd) el.scrollTop = el.scrollHeight;
      setT('fcLast', text.trimEnd().split('\n').pop());   // folded away: the newest line only
    }
  }
}



// ------------------------------------------------------- cockpit view panel ---
// Planes: the type's real panel (C172 six-pack + yoke, DA-40 G1000 + stick), drawn ~30x/s.
// Quad: an FPV on-screen display (what an FPV goggle shows).
let ckAt = 0, ckHdg = null, ckTurn = 0;
function cockpitUi(nowMs) {
  if (nowMs - ckAt < 33) return;
  const dt = (nowMs - ckAt) / 1000; ckAt = nowMs;
  const hdg = ((st.yaw % 360) + 360) % 360;
  if (ckHdg != null && dt < 0.5) { let d = hdg - ckHdg; if (d > 180) d -= 360; if (d < -180) d += 360; ckTurn += (d / dt - ckTurn) * Math.min(1, dt * 4); }
  ckHdg = hdg;
  warnings(nowMs);
  if (bigModel) { if (cam === 'cockpit' || camBlend.t < 1) bigModel.panel(st, nowMs, big() && st.posActive ? 'AUTO' : ((aircraft > 0 ? PLANE_MODES : MODES)[st.mode] || '').toUpperCase(), !unpowered && ckSwitch.bat, panelWorld(nowMs)); return; }
  if (aircraft > 0) {
    const thr = Math.max(0, ((aircraft > 0 ? engUs('left') : st.esc3) - 1000) / 1000);
    const g = 9.81, v = Math.max(1, st.tas);
    const coordinated = Math.tan(st.roll * Math.PI / 180) * g / v * 180 / Math.PI;    // the turn rate this bank "should" give
    if (!ck || (cam !== 'cockpit' && camBlend.t >= 1)) return;   // nobody is looking at it
    const cw0 = ck.canvas.width;
    const { P } = viewScale(), O = org(), wx = -st.east * P + O.x, wz = st.north * P + O.z;
    const gs = Math.hypot(st.vN || 0, st.vE || 0), gy = world.on ? world.groundAt(wx, wz).terrain : 0;
    const wN = st.windN || 0, wE = st.windE || 0, windSpd = Math.hypot(wN, wE);
    const windDir = windSpd > 0.1 ? (Math.atan2(-wE, -wN) * 180 / Math.PI + 360) % 360 : 0;   // blowing FROM direction
    const rwList = inValley() ? [{ x: 0, z0: -110, z1: 1740, half: 14, name: ['36L', '18R'] }, { x: -250, z0: -110, z1: 1740, half: 22, name: ['36R', '18L'] }] : [{ x: 0, z0: -20 * P, z1: 20 * P, half: 3 * P }];
    CockpitPanel.draw(ck.canvas, aircraft, {
      tas: st.tas, gs, alt: Number.isFinite(st.baroH) ? st.baroH : st.height, agl: Math.max(0, st.height - gy / P),
      vs: Number.isFinite(st.baroVs) ? st.baroVs : st.vUp,
      hdg, roll: st.roll, pitch: st.pitch, turn: ckTurn, slip: (coordinated - ckTurn) / 12, aoa: st.aoa || 0,
      windSpd, windDir, wx, wz, pScale: P, runways: rwList,
      rpm: thr * 2700 + (st.armed && thr > 0.04 ? 600 : 0), volts: st.fcVolts || st.volts || 0, amps: st.amps || 0, thr, thrR: Math.max(0, (engUs('right') - 1000) / 1000), fuel: st.fuel, brake: st.brake,
      dead: ['left', 'right'].map(engDead),
      armed: !!st.armed, trim: trimE, fcMode: planeFc ? (st.posActive ? 'AUTO' : (PLANE_MODES[st.mode] || '').toUpperCase()) : (st.linkLost ? 'FSAFE' : st.armed ? 'MANUAL' : 'READY'),
      failsafe: !!st.linkLost, track, east: st.east, north: st.north,
    }, { w: 1280, h: 508, scale: LIFE.q === 'high' ? 2 : LIFE.q === 'medium' ? 1.5 : 1.1 });   // sharp panel: 2560 px on High (drawn only while you're in the cockpit)
    if (ck.canvas.width !== cw0) ck.tex.dispose();      // a new size needs a new texture (uploading into the old one failed, and froze the instruments)
    ck.tex.needsUpdate = true;
    // the pilot's hands: yoke turns with aileron and moves in/out with elevator; the DA-40 has a stick
    const r = (tx.roll - 1500) / 500, p = (tx.pitch - 1500) / 500;
    for (const c of ck.ctrl) {
      if (c.y) { c.hub.rotation.z = -r * 0.75; c.y.position.z = c.z0 - p * 0.9; }   // turn the yoke; pull it back to climb
      if (c.stick) { c.stick.rotation.z = -r * 0.32; c.stick.rotation.x = -p * 0.32; }
    }
    if (ck.thrGrp) ck.thrGrp.position.z = (CK_EYE[aircraft][2] + 7.3) - 0.6 + thr * 0.95;
    if (ck.mixGrp) ck.mixGrp.position.z = (CK_EYE[aircraft][2] + 7.3) - 0.72 + (st.armed ? 0.65 : 0);
    if (ck.trimWheel) ck.trimWheel.rotation.x = trimE * 6;
    if (ck.pedals) { const yw = (tx.yaw - 1500) / 500; for (const q of ck.pedals) q.g.position.z = q.z0 + q.side * yw * 0.42; }
    if (ck.drawCmp && (ck.lastCmp == null || Math.abs(((hdg - ck.lastCmp + 540) % 360) - 180) > 0.3)) { ck.lastCmp = hdg; ck.drawCmp(hdg); }
  } else {
    const fmtT = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    $('osdTl').textContent = `${num(st.fcVolts, 1)}V  ${Math.round(st.amps || 0)}A`;
    $('osdTr').textContent = `LQ ${Math.round(st.rxQuality)}%${st.linkLost ? ' FAILSAFE' : ''}`;
    $('osdBl').textContent = `${st.armed ? $('rMode').textContent.toUpperCase() : 'DISARMED'}  ${fmtT(st.t)}`;
    $('osdBr').textContent = `${num(st.baroH, 1)}m  ${num(Math.hypot(st.vN, st.vE) * 3.6, 0)}km/h  ${String(Math.round(hdg) % 360).padStart(3, '0')}°${st.homeM >= 0 ? `  ⌂${Math.round(st.homeM)}m` : ''}`;
  }
}

// ------------------------------------------------ the real transmitter's face ---
// Its screen, lights and buzzer exactly as the firmware sets them (sim/tx_sim.cpp).
const txUi = {
  lastPage: -1, lastStep: 0, lastConsole: '', at: 0,
  boot: false, packV: 5.6, broken: 255,
  oled: null, img: null, hist: [], histT: 0, flightS: 0, armT: null,   // link history and flight time, for the big view
  reset() {
    this.lastPage = -1; this.lastStep = 0; this.lastConsole = ''; this.broken = 255; this.hist = []; this.histT = 0; this.flightS = 0; this.armT = null;
    $('txBreak')?.classList.remove('on');
    if (sim?.tx) { sim.tx.packV = this.packV; sim.tx.broken = 255; }
    document.body.classList.toggle('no-realtx', !sim?.tx);
    $('txLockRow').hidden = !sim?.tx?.lock;
    $('txTagRow').hidden = !sim?.tx?.tags; $('txPhoneBtn').hidden = !sim?.tx;
    setT('txTagSt', '');
    $('txFwTag').textContent = sim?.tx ? 'REAL FIRMWARE' : 'MODEL';
    $('txConsole').textContent = '';
this.drawOled(sim?.tx ? '1 0 12 Booting...' : '1 0 12 Model TX\n0 0 30 Real firmware is off:\n0 0 42 tick it in Power-up');
  },
  // The page as the firmware drew it, pixel for pixel (js/oled-view.js); the big view too when it's open.
  drawOled(page) {
    const px = OledView.raster(page);
    for (const id of ['txOled', 'txOledBig']) { const c = $(id); if (c) OledView.paint(c, px); }
  },
  update(nowMs, slow = true) {
    const t = sim?.tx, s = t ? t.state(this.s || (this.s = {})) : null, live = !paused && !unpowered && !booting && !replay.on && !noPicture();   // (standing still: a beep must not hang)
    sound.set(live && s?.buzzer > 0, live && st?.buzzer > 0);
    if (!t) return;
    if (!slow) return;
    const T = st?.t || 0;
    if (s.ever && T - this.histT > .25) { this.histT = T; this.hist.push(s.linkState === 2 ? 0 : Math.min(100, s.link)); if (this.hist.length > 80) this.hist.shift(); }
    if (s.armed > 0) { this.armT ??= T; this.flightS = T - this.armT; } else this.armT = null;
    const n = t.oledCount();
    if (n !== this.lastPage) { this.lastPage = n; this.drawOled(t.oledRaw()); }
    const r = s.red > 0, g = s.green > 0;
    setC('txLed', `fly-led ${r && g ? 'yellow' : r ? 'red' : g ? 'green' : ''}`);
    $('txArmLed').classList.toggle('on', s.led > 0);
    $('txBuzz').classList.toggle('on', s.buzzer > 0);
    setT('txLinkV', s.ever ? `${Math.round(s.link)}%` : '--');
    setT('txRxV', s.ever ? `${Math.round(s.rxLink)}%` : '--');
    setT('txChV', `${2400 + s.channel}`);
    setT('txBattV', s.battState === 3 ? '--' : (s.battMv / 1000).toFixed(2));
    setC('txBattV', s.battState === 2 ? 'crit' : s.battState === 1 ? 'warn' : '');
    setC('txLinkV', s.linkState === 2 ? 'crit' : s.linkState === 1 ? 'warn' : '');
    setT('txModelV', `M${s.model | 0}`);
    const rb = sim.rxBindInfo ? sim.rxBindInfo() : null;
    const bindTxt = s.binding > 0 ? 'binding…' : rb?.bindMode ? 'receiver in bind mode' : rb && rb.boundId && rb.boundId !== (s.linkId | 0) ? `receiver bound to M${rb.boundId & 7}: ignores this model` : rb?.boundId ? 'receiver bound ✓' : '';
    setT('txBindSt', bindTxt);
    setC('txBindSt', `tx-bind-st${/ignores|bind mode/.test(bindTxt) ? ' warn' : /✓/.test(bindTxt) ? ' ok' : ''}`);
    if (t.lock) {
      const L = s.lock | 0;
      setT('txLockSt', L === 2 ? (s.blocked ? 'locked: touch, then ARM off and on' : 'locked: touch the sensor') : L > 2 ? 'adding a finger…' : L === 1 ? (s.fingers ? 'unlocked ✓' : 'no finger saved: no lock') : 'sensor starting…');
      setC('txLockSt', `tx-bind-st${L === 2 ? ' warn' : L === 1 && s.fingers ? ' ok' : ''}`);
    }
    $('txFace').classList.toggle('armed', s.armed > 0);
    $('txFace').classList.toggle('alarm', s.linkState === 2 || s.stickFault > 0 || s.battState === 2);
    Anim.set($('txRadio'), s.linkState === 2 || (!s.ever && s.calStep) ? 'radio-lost' : 'radio-link');
    if (s.calStep !== this.lastStep) {
      const STEPS = ['', 'Calibration 1/3 · sticks centered, throttle at the bottom, then press BOOT',
        'Calibration 2/3 · move every stick to all its corners, then press BOOT',
        'Calibration 3/3 · throttle/yaw stick top-right, the other stick pulled back to the right, then press BOOT'];
      if (s.calStep) UI.toast(STEPS[s.calStep], 6000);
      else if (this.lastStep) {
        const c = t.console(), ok = c.lastIndexOf('Calibration saved') > c.lastIndexOf('REJECTED');
        UI.toast(ok ? 'Calibration saved: the sticks are mapped' : 'Calibration rejected: see its USB serial for why', 4500, ok ? { icon: 'check' } : {});
      }
      this.lastStep = s.calStep;
    }
    if (!$('txSerial').hidden && nowMs - this.at > 250) {
      this.at = nowMs;
      const text = t.console();
      if (text !== this.lastConsole) {
        this.lastConsole = text;
        const el = $('txConsole'), atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 20;
        el.textContent = text.split('\n').slice(-200).join('\n');
        if (atEnd) el.scrollTop = el.scrollHeight;
      }
    }
  },
};
// Buzzers: a quiet square wave while the pin is high (only after you turn the sound on).
const sound = {
  ctx: null, on: false, tx: null, fc: null,
  toggle() {
    this.on = !this.on;
    if (this.on && !this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      const mk = hz => { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = 'square'; o.frequency.value = hz; g.gain.value = 0; o.connect(g).connect(this.ctx.destination); o.start(); return g; };
      this.tx = mk(2700); this.fc = mk(2050);
      this.sim = createSimAudio(this.ctx);        // motors, props, air, weather, touchdowns, stall horn (js/sim-audio.js)
    }
    if (this.ctx) (this.on ? this.ctx.resume() : this.ctx.suspend());
    for (const b of [$('txSound'), $('simSoundBtn')]) {
      if (!b) continue;
      b.textContent = this.on ? 'Sound on' : 'Sound off';
      b.setAttribute('aria-pressed', String(this.on)); b.classList.toggle('on', this.on);
    }
  },
  set(txOn, fcOn) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.tx.gain.setTargetAtTime(txOn ? 0.035 : 0, t, 0.004);
    this.fc.gain.setTargetAtTime(fcOn ? 0.03 : 0, t, 0.004);
  },
};
document.addEventListener('visibilitychange', () => { if (sound.on && sound.ctx) document.hidden ? sound.ctx.suspend() : sound.ctx.resume(); });   // no motor noise from a hidden tab
$('txSound').onclick = () => sound.toggle();
if ($('simSoundBtn')) $('simSoundBtn').onclick = () => sound.toggle();
{
  // Spoken callouts (js/callouts.js), remembered on this device
  const vb = $('simVoice');
  const setVoice = on => {
    Callouts.enabled = on; Callouts.reset();
    vb.textContent = on ? 'Voice on' : 'Voice off'; vb.setAttribute('aria-pressed', String(on)); vb.classList.toggle('on', on);
    try { localStorage.setItem('hx.simVoice', on ? '1' : '0'); } catch {}
  };
  if (!Callouts.supported) vb.hidden = true;
  vb.onclick = () => { setVoice(!Callouts.enabled); if (Callouts.enabled) Callouts.say('Voice callouts on'); };
  try { if (localStorage.getItem('hx.simVoice') === '1') setVoice(true); } catch {}
}
{
  const b = $('txBoot');
  const down = e => { if (sim?.tx) { sim.tx.boot = true; b.classList.add('on'); } e.preventDefault(); };
  const up = () => { if (sim?.tx) sim.tx.boot = false; b.classList.remove('on'); };
  b.addEventListener('pointerdown', down);
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, up);
}
// Tapping the screen = a short press of BOOT: the next page. ⤢ = the same screen, big.
const oledTap = () => { if (!sim?.tx || paused) return; sim.tx.boot = true; setTimeout(() => { if (sim?.tx) sim.tx.boot = false; }, 170); };
$('txScreen').onclick = oledTap;
// Everything the color display shows (js/tx-hd.js). Headline and message are the firmware's own words, read from the page it drew.
function txHdData() {
  const t = sim?.tx, s = t ? t.state({}) : {}, z = st || {}, L = t ? t.oledRaw().split('\n') : [], word = o => (L.find(l => l.startsWith(o)) || '').split(' ').slice(3).join(' ');
  let title = word('1 0 12') || 'No transmitter program', msg = (L.find(l => /^7 -?\d+ 62 /.test(l)) || '').split(' ').slice(3).join(' '), lines = null;
  if (/^(Link|Flight|Sticks|Timers|Model|Last flight)$/.test(title)) title = s.armed > 0 ? 'ARMED' : 'Disarmed';
  else if (/^(CALIB|BINDING|ADD F|LEARN|PHONE|RX FW|Booting)/.test(title)) lines = L.filter(l => /^[089] /.test(l) && !/^. \d+ 11 /.test(l)).map(l => l.split(' ').slice(3).join(' '));
  if (!t) lines = ['Tick “Real transmitter firmware”', 'in Power-up, then power up again'];
  if (paused) msg = 'paused';
  return { title, msg, lines, doing: big() ? '' : $('rMode').textContent, armed: s.armed > 0, ever: s.ever > 0, link: s.link || 0, rxLink: s.rxLink || 0, linkState: s.linkState | 0, ch: s.channel || 0, txV: s.battState === 3 ? 0 : (s.battMv || 0) / 1000, battState: s.battState | 0,
    fuel: Number.isFinite(z.fuel) && z.fuel >= 0 ? z.fuel : null, volts: z.fcVolts || 0, tlm: Number.isFinite(z.baroH), alt: Math.abs(z.baroH || 0) < .05 ? 0 : z.baroH, vs: Number.isFinite(z.baroVs) ? z.baroVs : z.vUp || 0, roll: z.roll || 0, pitch: z.pitch || 0, hdg: z.yaw || 0,
    spd: aircraft > 0 ? Math.max(0, z.tas || Math.hypot(z.vN || 0, z.vE || 0)) : Math.hypot(z.vN || 0, z.vE || 0), sats: z.sats | 0, home: z.homeM ?? -1, plane: aircraft > 0, sticks: tx, model: s.model | 0, bind: $('txBindSt').textContent, hist: txUi.hist, flightS: txUi.flightS, onS: z.t || 0 };
}
$('txBig').onclick = e => UI.modal({ title: 'Transmitter screen', origin: e.currentTarget, side: 'center', buttons: [{ label: 'Close', onClick: a => a.close() }],
  build({ body }) {
    body.closest('.modal').classList.add('oled-modal');
    body.innerHTML = '<div class="hd-pick seg" role="group" aria-label="How to show it"><button type="button" class="seg-btn" data-hd="1">Color display</button><button type="button" class="seg-btn" data-hd="0">Real screen</button></div><div id="txHdBox" class="hd-box"></div><div id="txDotBox"><button type="button" class="tx-screen big" aria-label="Transmitter screen: tap for the next page"><canvas id="txOledBig" width="1024" height="512"></canvas></button><p class="hint">Exactly what your real 0.96" screen shows: one color, 128 × 64 dots. Tap it for the next page.</p></div>';
    body.querySelector('.tx-screen').onclick = oledTap;
    let hd = null;
    const show = on => {
      body.querySelectorAll('[data-hd]').forEach(b => { const q = b.dataset.hd === '1' === on; b.classList.toggle('on', q); b.setAttribute('aria-pressed', String(q)); });
      $('txHdBox').hidden = !on; $('txDotBox').hidden = on; hd?.stop(); hd = null;
      if (on) hd = TxHd.mount($('txHdBox'), { get: txHdData, act: { arm: v => { if ((tx.arm > 1500) !== !!v) $('arm').click(); }, mode: v => document.querySelector(`[data-mode="${v}"]`)?.click(), aux: v => document.querySelector(`[data-aux="${v}"]`)?.click(), model: d => txModelStep(d),
        stick: (side, x, y) => { handBack(); if (autoTaxi.on) stopTaxi('You have control'); if (side === 'L') { pads.yawX = x; pads.thrY = y; } else { pads.rollX = x; pads.pitchY = y; } }, release: side => { if (side === 'L') pads.yawX = 0; else pads.rollX = pads.pitchY = 0; } } });
      else if (sim?.tx) txUi.drawOled(sim.tx.oledRaw());
      try { localStorage.setItem('hx.txScreen', on ? 'color' : 'dots'); } catch {}
    };
    body.querySelector('.hd-pick').onclick = x => { const b = x.target.closest('[data-hd]'); if (b) show(b.dataset.hd === '1'); };
    let dots = false; try { dots = localStorage.getItem('hx.txScreen') === 'dots'; } catch {}
    show(!dots);
  } });
// Model number and binding (rc-link-new protocol 7): the same serial commands the real transmitter takes
const txModelStep = d => {
  if (!sim?.tx) return;
  const s = sim.tx.state({});
  if (s.armed > 0) { UI.toast('Disarm first: changing the model pauses the link'); return; }
  const m = (((s.model | 0) + d) % 8 + 8) % 8;
  sim.tx.key(`m${m}\n`);
  setTimeout(() => {                                // the transmitter refuses while the aircraft is still armed (it pauses the link)
    if (!sim?.tx) return;
    if ((sim.tx.state({}).model | 0) === m) UI.toast(`Model ${m}: a receiver bound to another model now ignores this transmitter. Bind it to use this model.`, 4500);
    else UI.toast('Not changed: the aircraft is still armed (landing?). Wait until it has disarmed.', 4000);
  }, 400);
};
$('txModelDown').onclick = () => txModelStep(-1);
$('txModelUp').onclick = () => txModelStep(1);
$('txBind').onclick = () => {
  if (!sim?.tx) { UI.toast('Binding needs the real transmitter firmware: tick it under Setup'); return; }
  if (sim.tx.state({}).armed > 0) { UI.toast('Disarm first: binding pauses the link'); return; }
  sim.rxRebind();                                    // receiver powered up with A5 to GND = bind mode
  sim.tx.key('b\n');                                // transmitter: send its link ID (serial b / page 6, hold BOOT 5 s)
  UI.toast('Receiver restarted with A5 to GND (bind mode) · transmitter binding… On real boards: remove the A5 wire afterwards.', 5000);
};
for (const [id, n] of [['txFinger1', 1], ['txFinger2', 2]]) $(id).onclick = () => {
  const t = sim?.tx; if (!t) return;
  t.finger(n); $(id).classList.add('on');            // a touch lasts 1.2 s
  clearTimeout(t.fingerOff); t.fingerOff = setTimeout(() => { t.finger(0); for (const b of ['txFinger1', 'txFinger2']) $(b).classList.remove('on'); }, 1200);
};
// Aircraft tags: a touch lasts 0.8 s. The transmitter answers on its screen and serial; the row repeats it.
const TAG_IDS = { txTag1: 0xA1B2C3D4, txTag2: 0x04FF0011 };
for (const id in TAG_IDS) $(id).onclick = () => {
  const t = sim?.tx; if (!t) return;
  const from = t.console().length;
  t.tag(TAG_IDS[id]); $(id).classList.add('on');
  clearTimeout(t.tagOff); t.tagOff = setTimeout(() => {
    t.tag(0); for (const b in TAG_IDS) $(b).classList.remove('on');
    if (t !== sim?.tx) return;
    const said = t.console().slice(Math.max(0, Math.min(from, t.console().length - 400))), s = t.state({});
    setT('txTagSt', s.armed > 0 ? 'armed: tags are ignored' : /Unknown tag(?![\s\S]*(Tag:|tag -> ))/.test(said) ? 'unknown: press Learn, then this tag' : /tag -> model/.test(said) ? `tied to M${s.model | 0} ✓` : /Tag:/.test(said) ? `M${s.model | 0} selected ✓` : '');
  }, 800);
};
$('txTagLearn').onclick = () => { if (!sim?.tx) return; sim.tx.key('t\n'); setT('txTagSt', `now touch the tag for M${sim.tx.state({}).model | 0}`); };
// The app's Bluetooth settings screen, talking to the real firmware in the Sim
$('txPhoneBtn').onclick = () => {
  const t = sim?.tx; if (!t) return;
  let timer = 0, n = t.phonePages().n;
  TxSettings.open({
    name: 'Sim',
    async start(onPage, onLost) {
      timer = setInterval(() => {
        if (sim?.tx !== t) { clearInterval(timer); onLost('The Sim was restarted.'); return; }
        const p = t.phonePages(); if (p.n === n) return;
        n = p.n; onPage(p.p2); onPage(p.p3);
      }, 80);
    },
    async send(bytes) { t.phone(bytes); },
    stop() { clearInterval(timer); if (sim?.tx === t) t.phoneGone(); },
    hint() {
      const c = t.oledPage().map(l => /^\d{3} \d{3}$/.exec(l.text)).find(Boolean) || /Code: (\d{6})(?![\s\S]*Code: )/.exec(t.console());
      return `The transmitter's screen now shows a 6-digit code${c ? ` (in the Sim: ${c[1] || c[0]})` : ''}. On the real one only somebody who sees the screen can connect. Type it here:`;
    },
    beforeBind() { sim.rxRebind(); },
  });
};
$('txSerialBtn').onclick = () => {
  const box = $('txSerial'); box.hidden = !box.hidden;
  $('txSerialBtn').classList.toggle('on', !box.hidden);
  txUi.lastConsole = '';
};
$('txCmdForm').onsubmit = e => {
  e.preventDefault();
  const v = $('txCmd').value.trim();
  if (!v || !sim?.tx) return;
  sim.tx.key(`${v}\n`); $('txCmd').value = '';
};
$('txPack').oninput = () => {
  txUi.packV = +$('txPack').value;
  $('txPackV').textContent = txUi.packV.toFixed(1);
  if (sim?.tx) sim.tx.packV = txUi.packV;
};
$('txBreak').onclick = () => {
  if (!sim?.tx) return;
  const on = !$('txBreak').classList.contains('on');
  $('txBreak').classList.toggle('on', on);
  sim.tx.broken = on ? 2 : 255;                      // 2 = the throttle pot
};

// ----------------------------------------------------------------- replay ---
// A recorded flight (the flight controller's blackbox CSV, or any flight in the log)
// drives the 3D aircraft, the instruments, motor bars, map and the WHY line instead
// of the simulator: scrub, pause, slow down to see exactly what happened.
const replay = { on: false, rows: [], t: 0, dur: 0, playing: true, speed: 1, i: 0, plane: false, cells: 3 };
const RP_SPEEDS = [0.25, 0.5, 1, 2, 4];
function replayRows(session) {
  const rows = Sessions.rows(session);
  const home = rows.find(r => r.lat && r.lon && (r.sats == null || r.sats >= 5 || r.acc != null));
  const kLon = home ? 111320 * Math.cos(home.lat * Math.PI / 180) : 0;
  const cells = Settings.get().cells || 3;
  return rows.map(r => {
    const fix = home && r.lat && r.lon;
    const volts = r.volts ?? (r.battery != null ? cells * (3.3 + 0.9 * r.battery / 100) : null);
    return { t: r.t / 1000, roll: r.roll || 0, pitch: r.pitch || 0, yaw: r.heading || 0,
      north: fix ? (r.lat - home.lat) * 111320 : null, east: fix ? (r.lon - home.lon) * kLon : null,
      height: Math.max(0, (r.altitude || 0) / 3.28084), vs: (r.vs || 0) / 196.85, gs: (r.airspeed || 0) / 1.94384,
      volts, pct: r.battery, m: r.m1 != null ? [r.m1, r.m2, r.m3, r.m4] : null, thr: r.thr ?? null,
      phase: r.phase ?? 0, event: r.event ?? 0, lat: r.lat, lon: r.lon };
  });
}
function fmtClock(s) { s = Math.max(0, s); return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; }
async function startReplay(session) {
  const rows = replayRows(session);
  if (rows.length < 2) { UI.toast('That flight is too short to replay'); return; }
  if (rec.on) stopRec();
  const plane = session.source === 'plane' || /plane|cessna|da-?40|q-?400/i.test(session.aircraft || '');
  const want = !plane ? 0 : /q-?400/i.test(session.aircraft || '') ? 3 : /da-?40/i.test(session.aircraft || '') ? 2 : aircraft > 0 ? aircraft : 1;
  const bk = Fleet.kindByName(session.aircraft || ''); if (bk) { await Fleet.ready(); bigSetup(bk); }
  if ((bk || want) !== aircraft) {                           // the right 3D model (the simulator idles underneath)
    aircraft = bk || want; trimE = 0; coach.stopDrill(); loadAircraftModel(aircraft); resetCamView(); await powerUp();
  }
  // keep missing positions where they were (a quad blackbox has no GPS: it replays on the spot)
  let n = 0, e = 0;
  for (const r of rows) { if (r.north == null) { r.north = n; r.east = e; } else { n = r.north; e = r.east; } }
  Object.assign(replay, { on: true, rows, t: 0, dur: rows[rows.length - 1].t, playing: true, i: 0, plane, session,
    // it starts where it was recorded; a real flight, or one from another place, on the runway (never inside the hangar)
    org: session.sim && session.sim.place === $('hwPlace').value && world.on ? { x: session.sim.x, z: session.sim.z } : plane ? NO_ORG : null });
  track.length = 0; clearTrail();
  $('rpName').textContent = `${session.aircraft || 'Flight'} · ${new Date(session.start).toLocaleString()}`;
  // WHY marks on the timeline: every change of reason code
  const marks = $('rpMarks'); marks.textContent = '';
  let last = 0;
  for (const r of rows) {
    if (r.event && r.event !== last) {
      const m = document.createElement('i');
      m.style.left = `${(r.t / Math.max(0.001, replay.dur) * 100).toFixed(2)}%`;
      m.title = `${fmtClock(r.t)} · ${QuadSource.EVENTS[r.event] || 'event ' + r.event}`;
      m.classList.toggle('warn', QuadSource.WARN_EVENTS.has(r.event) || r.event <= 9);
      marks.appendChild(m);
    }
    last = r.event;
  }
  document.body.classList.add('replaying');
  $('replayBar').hidden = false;
  rpButtons();
  UI.toast('Replaying the recorded flight · the simulator is paused', 2500);
}
function stopReplay() {
  if (!replay.on) return;
  replay.on = false;
  document.body.classList.remove('replaying');
  $('replayBar').hidden = true;
  track.length = 0; clearTrail();
  if (sim) { st = sim.state(st || {}); prevSt = null; }
}
function rpButtons() {
  $('rpPlay').textContent = replay.playing ? 'Pause' : 'Play';
  $('rpSpeed').textContent = `${replay.speed}×`;
}
function replayStep(dtS) {
  const R = replay.rows;
  if (replay.playing) { replay.t += dtS * replay.speed; if (replay.t >= replay.dur) { replay.t = replay.dur; replay.playing = false; rpButtons(); } }
  let i = Math.min(replay.i, R.length - 2);
  while (i > 0 && R[i].t > replay.t) i--;
  while (i < R.length - 2 && R[i + 1].t <= replay.t) i++;
  replay.i = i;
  const A = R[i], B = R[i + 1], span = B.t - A.t, a = span > 0 ? Math.max(0, Math.min(1, (replay.t - A.t) / span)) : 0;
  const L = (u, v) => u + (v - u) * a, ang = (u, v) => (u + ((((v - u) % 360) + 540) % 360 - 180) * a + 360) % 360;
  const s = st || {};
  const yaw = ang(A.yaw, B.yaw), gs = L(A.gs, B.gs);
  const thr = A.thr ?? 1000, m = A.m || [thr, thr, thr, thr];
  Object.assign(s, {
    t: replay.t, roll: L(A.roll, B.roll), pitch: L(A.pitch, B.pitch), yaw, north: L(A.north, B.north), east: L(A.east, B.east),
    height: L(A.height, B.height), vN: gs * Math.cos(yaw * Math.PI / 180), vE: gs * Math.sin(yaw * Math.PI / 180), vUp: L(A.vs, B.vs),
    esc1: m[0], esc2: m[1], esc3: m[2], esc4: m[3], armed: 1, landing: (A.phase >= 1 && A.phase <= 8) || (A.phase >= 14 && A.phase <= 16) ? 1 : 0,
    phase: A.phase, event: A.event, fcRoll: L(A.roll, B.roll), fcPitch: L(A.pitch, B.pitch), fcHeading: yaw,
    baroH: L(A.height, B.height), baroVs: L(A.vs, B.vs), volts: A.volts || 0, fcVolts: A.volts || 0,
    battLow: A.pct != null && A.pct < 25 ? 1 : 0, battCrit: A.pct != null && A.pct < 10 ? 1 : 0,
    tas: gs, homeM: Math.hypot(A.north, A.east), hasHome: A.lat ? 1 : 0, crashed: 0, onGround: A.height < 0.15 ? 1 : 0, fuel: A.pct ?? NaN, aoa: NaN,
    linkLost: A.event === 1 ? 1 : 0, rxFailsafe: 0, imuFailed: A.phase === 7 ? 1 : 0, windN: 0, windE: 0,
  });
  if (A.lat) { s.lat = A.lat; s.lon = A.lon; }
  st = s; prevSt = null; clockT = null;
  // the timeline
  if (!replay.seeking) $('rpSeek').value = String(Math.round(replay.t / Math.max(0.001, replay.dur) * 1000));
  $('rpTime').textContent = `${fmtClock(replay.t)} / ${fmtClock(replay.dur)}`;
  let why = '';
  for (let k = i; k >= 0; k--) if (R[k].event) { why = QuadSource.EVENTS[R[k].event] || ''; break; }
  $('rpWhy').textContent = why ? `WHY: ${why}` : '';
  $('rpWhy').classList.toggle('warn', !!why && (QuadSource.WARN_EVENTS.has(A.event) || (A.event > 0 && A.event <= 9)));
}
$('rpPlay').onclick = () => { if (replay.t >= replay.dur) { replay.t = 0; track.length = 0; clearTrail(); } replay.playing = !replay.playing; rpButtons(); };
$('rpSpeed').onclick = () => { replay.speed = RP_SPEEDS[(RP_SPEEDS.indexOf(replay.speed) + 1) % RP_SPEEDS.length]; rpButtons(); };
$('rpBack').onclick = () => { replay.t = Math.max(0, replay.t - 5); track.length = 0; clearTrail(); };
$('rpFwd').onclick = () => { replay.t = Math.min(replay.dur, replay.t + 5); };
$('rpClose').onclick = stopReplay;
$('rpSeek').oninput = () => { replay.seeking = true; replay.t = +$('rpSeek').value / 1000 * replay.dur; track.length = 0; clearTrail(); };
$('rpSeek').onchange = () => { replay.seeking = false; };
$('replayBtn').onclick = async e => {
  let list = [];
  try { list = (await Sessions.heads()).filter(x => x.n > 10); } catch {}
  const pick = await UI.modal({
    title: 'Replay a flight', origin: e.currentTarget,
    message: 'Watch a recorded flight in 3D with its real attitude, motors, battery and the reasons (WHY) for every automatic action.',
    build(api) {
      const file = document.createElement('label');
      file.className = 'btn primary rp-file';
      file.innerHTML = 'Open a flight-recorder file (.csv)<input type="file" accept=".csv,text/csv,text/plain" hidden>';
      file.querySelector('input').onchange = async ev => {
        const f = ev.target.files[0]; if (!f) return;
        try { api.close(Sessions.fromBlackbox(await f.text(), Settings.get().cells || 3)); }
        catch (err) { api.setError(`Can't read that file: ${err.message}`); }
      };
      api.body.appendChild(file);
      const hint = document.createElement('p'); hint.className = 'rp-hint';
      hint.textContent = 'The file comes from the flight controller: Settings → Bench (USB) → Blackbox → CSV (or type b in its USB menu). Or pick a saved flight:';
      api.body.appendChild(hint);
      const ul = document.createElement('div'); ul.className = 'rp-list';
      if (!list.length) ul.innerHTML = '<p class="rp-hint">No saved flights yet. Record one with REC, or import a blackbox in Settings → Bench.</p>';
      for (const x of list.slice(0, 40)) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'rp-item';
        const dur = Math.round((x.end - x.start) / 1000);
        b.innerHTML = `<b></b><span>${new Date(x.start).toLocaleString()} · ${fmtClock(dur)}</span>`;
        b.querySelector('b').textContent = x.aircraft || x.source || 'Flight';
        b.onclick = () => api.close(x);
        ul.appendChild(b);
      }
      api.body.appendChild(ul);
    },
    buttons: [{ label: 'Cancel', onClick: api => api.close(null) }],
  });
  const whole = pick && !pick.frames ? await Sessions.get(pick.id).catch(() => null) : pick;     // the list only holds short notes
  if (whole) startReplay(whole); else if (pick) UI.toast('That flight is not on this device');
};

// --------------------------------------------- start choice, walk-around ---
function placeWalker(fromCockpit) {
  const VS = viewScale();
  // stand beside the aircraft (left side, a couple of metres away), looking at it
  const d = (PLANE[aircraft]?.walk ?? 2.2) * (VS.S > 1 ? VS.S * 0.42 : 1), hd = (st ? st.yaw : startHeading) * Math.PI / 180;
  const ax = quad.position.x, az = quad.position.z;
  const sx = Math.cos(hd), sz = -Math.sin(hd);                   // the aircraft's left (x = west)
  if (fromCockpit || Math.hypot(walker.x - ax, walker.z - az) > 25 * (VS.S > 1 ? 3 : 1) || !walker.placed) {
    walker.x = ax + sx * d - (-Math.sin(hd)) * 0.6; walker.z = az + sz * d - Math.cos(hd) * 0.6; walker.placed = true;
  }
  walker.yaw = Math.atan2(-(ax - walker.x), az - walker.z); walker.pitch = Math.atan2(quad.position.y - (world.on ? world.groundAt(walker.x, walker.z).ground : 0) + 0.1 * VS.S - 1.65, Math.hypot(ax - walker.x, az - walker.z));   // at the aircraft, whatever its size
}
const _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2(); _ray.layers.enableAll();
function tapScene(e) {
  const r = host.getBoundingClientRect();
  _ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  _ray.setFromCamera(_ndc, camera);
  if (cam === 'cockpit' && ck && ck.switches) {                  // a switch in the cockpit
    const hit = _ray.intersectObjects(ck.switches, false)[0];
    if (hit) { flipSwitch(hit.object.userData.sw); return; }
  }
  if (cam === 'cockpit') return;
  const hit = _ray.intersectObject(body, true).find(h => !h.object.userData.mergedMesh && (h.object.visible || h.object.userData.merged) && !h.object.userData.helper);   // (merged parts: their invisible originals)
  if (!hit) return;
  let o = hit.object; while (o && !o.userData.partName && o !== body) o = o.parent;
  const name = o?.userData?.partName; if (!name) return;
  inspected.add(name);
  UI.toast(`Inspected: ${name}`, 1800);
  sound.sim?.click();
}
const SWITCH_NOTE = { bat: ['Battery connected', 'Battery disconnected: everything off'], bcn: ['Beacon on', 'Beacon off'], land: ['Landing light on (at night)', 'Landing light off'],
  taxi: ['Taxi light on (at night)', 'Taxi light off'], nav: ['Nav lights on', 'Nav lights off'], strb: ['Strobes on', 'Strobes off'], avn: ['Avionics backlight on', 'Avionics backlight off'] };
function flipSwitch(k) {
  ckSwitch[k] = !ckSwitch[k];
  const o = ck?.switches?.find(x => x.userData.sw === k); if (o) o.rotation.x = ckSwitch[k] ? -0.35 : 0.35;
  sound.sim?.click();
  if (k === 'bat') { if (ckSwitch.bat) plugBattery(); else { unpowered = true; setArm(false); } }
  const n = SWITCH_NOTE[k]; UI.toast(n ? n[ckSwitch[k] ? 0 : 1] : `${k.toUpperCase()} ${ckSwitch[k] ? 'on' : 'off'} (no effect on this model)`, 1600);
}
async function plugBattery() {
  ckSwitch.bat = true; const o = ck?.switches?.find(x => x.userData.sw === 'bat'); if (o) o.rotation.x = -0.35;
  unpowered = false;
  await powerUp();                                                 // a fresh boot: keep it still while the gyro calibrates
}
$('batBtn').onclick = () => { if (unpowered) plugBattery(); };
let started = false;
const nextFrames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
async function setStart(mode) {
  const again = started && st && (st.armed || st.crashed || !st.onGround && st.height > 0.3 || Math.hypot(st.east, st.north) > 1 || replay.on);
  started = true;
  startMode = mode; $('startPick').hidden = true;
  preMan.clear(); for (const it of PRE) it.done = false;
  inspected.clear(); Object.assign(ctlSeen, { r: [1500, 1500], p: [1500, 1500], y: [1500, 1500] }); preDone = false;
  $('preCard').hidden = mode !== 'full';
  if (mode === 'full') { unpowered = true; ckSwitch.bat = false; setArm(false); pads.thrY = -1; }
  else { if (unpowered && !again) plugBattery(); unpowered = false; ckSwitch.bat = true; }
  const o = ck?.switches?.find(x => x.userData.sw === 'bat'); if (o) o.rotation.x = ckSwitch.bat ? -0.35 : 0.35;
  if (again) { coach.stopDrill(); onFinal = false; await restartFrom(); await nextFrames(); walker.placed = false; }   // from the start, not from wherever you were
  const want = mode === 'quick' ? 'chase' : 'walk';
  if (cam !== want) document.querySelector(`[data-cam="${want}"]`)?.click(); else if (again && want === 'walk') placeWalker();
  localStorage.setItem('hx.simStart', mode);
}
for (const b of document.querySelectorAll('[data-start]')) b.onclick = () => setStart(b.dataset.start);
$('startAgain').onclick = () => { $('startPick').hidden = false; document.querySelector(`[data-start="${startMode}"]`)?.focus(); };
$('startPick').addEventListener('keydown', e => { if (e.key === 'Escape') started ? $('startPick').hidden = true : setStart('quick'); });
$('startPick').onclick = e => { if (started && e.target === $('startPick')) $('startPick').hidden = true; };   // changed your mind: carry on
$('enterBtn').onclick = () => document.querySelector('[data-cam="cockpit"]')?.click();
// Pre-flight checklist (Full flight): each item ticks itself when it's done; tap to tick by hand
let preDone = false;
const PRE = [
  { id: 'tx', t: 'Transmitter on: throttle all the way down, ARM switch off', ok: () => tx.thr < 1080 && tx.arm < 1500 },
  { id: 'walk', t: 'Walk-around: propeller, control surfaces, battery strap (tap 3 parts)', ok: () => inspected.size >= 3 },
  { id: 'bat', t: 'Plug in the flight battery (stay still while the gyro calibrates)', ok: () => !unpowered && !booting && !!sim },
  { id: 'ready', t: 'Status light green; GPS has a fix (if fitted)', ok: () => !unpowered && st && st.ledGreen && !st.ledRed && (!st.gpsFitted || st.sats >= 6) },
  { id: 'ctl', t: () => aircraft > 0 ? 'Control check: move every stick both ways and watch the surfaces' : 'Control check: roll, pitch and yaw both ways (motors stay off)', ok: () => ['r', 'p', 'y'].every(k => ctlSeen[k][0] < 1300 && ctlSeen[k][1] > 1700) },
  { id: 'arm', t: 'Area clear: arm and take off', ok: () => st && st.armed && !st.onGround },
];
const preMan = new Set();
function updatePreflight() {
  if ($('preCard').hidden) return;
  if (!unpowered && !(st && st.armed)) for (const [k, v] of [['r', tx.roll], ['p', tx.pitch], ['y', tx.yaw]]) { ctlSeen[k][0] = Math.min(ctlSeen[k][0], v); ctlSeen[k][1] = Math.max(ctlSeen[k][1], v); }
  const ul = $('preList'); let first = -1;
  PRE.forEach((it, i) => {
    it.done = it.done || preMan.has(it.id) || it.ok();
    let li = ul.children[i];
    if (!li) { li = document.createElement('li'); li.onclick = () => { preMan.has(it.id) ? preMan.delete(it.id) : preMan.add(it.id); it.done = preMan.has(it.id) || it.ok(); }; ul.appendChild(li); }
    const text = typeof it.t === 'function' ? it.t() : it.t; if (li.textContent !== text) li.textContent = text;
    li.classList.toggle('done', !!it.done);
    if (!it.done && first < 0) first = i;
    li.classList.toggle('now', i === first);
  });
  $('batBtn').hidden = !unpowered;
  if (first < 0 && !preDone) { preDone = true; UI.toast('Pre-flight checklist complete: have a good flight', 2500); }
}

// ------------------------------------------- landing report + practice ---
const coach = createCoach({
  $, toast: (m, ms) => UI.toast(m, ms), aircraft: () => aircraft, heading0: () => hangarOrg ? 0 : startHeading,
  power: final => { onFinal = !!final && finalPossible(); if (onFinal) { unpowered = false; ckSwitch.bat = true; if (cam === 'walk') document.querySelector('[data-cam="chase"]')?.click(); } return powerUp(); }, onFinal: () => onFinal, final: () => restartFrom('final'),
  setWind(v, fromDeg, gust) {
    $('wind').value = v; $('windDir').value = String((Math.round(((fromDeg % 360) + 360) % 360 / 45) * 45) % 360); $('gust').value = gust; applyWind();
  },
  cutLink(on) {
    fault.link = on ? 1 : 0;
    for (const o of document.querySelectorAll('[data-link]')) o.classList.toggle('on', +o.dataset.link === fault.link);
    sim?.link(fault.link);
  },
  engine(side) { for (const k of ['left', 'right']) { const b = document.querySelector(`[data-motor="${k}"]`); if (b.classList.contains('on') !== (k === side)) b.click(); } },
  modeStab() { document.querySelector('[data-mode="1000"]')?.click(); },
});
coach.render();
$('drillStop').onclick = () => coach.stopDrill();
let coachAt = performance.now();

// ------------------------------------------------- tower and taxi help ---
const wxz = () => { const { P } = viewScale(), O = org(); return { x: -st.east * P + O.x, z: st.north * P + O.z, y: st.height * P, v: Math.hypot(st.vN || 0, st.vE || 0) * P, vs: (st.vUp || 0) * P, onGround: !!st.onGround, armed: !!st.armed }; };
let atcN = -1;
function atcStep(dt) {
  const A = world.atc, el = $('atc'); if (!A || !A.on || st.crashed) { if (!el.hidden) el.hidden = true; if (st.crashed && A?.on) A.stop(); return; }
  A.update(wxz(), dt); if (el.hidden === !!A.show) el.hidden = !A.show;
  if (A.n !== atcN) { atcN = A.n; setT('atcFrom', A.from); setT('atcText', A.text); if (Callouts.enabled) Callouts.say(A.text); }
  const can = !autoTaxi.on && (A.st === 'taxi' || A.st === 'home') && !unpowered && !usbRadio.connected; if ($('atcTaxi').hidden === can) $('atcTaxi').hidden = !can;
}
// "Taxi for me": works the same sticks you would, along the green lights, and waits when the tower says wait
const autoTaxi = { on: false, i: 1, t: 0, thr: 0, R: null, home: false };
function stopTaxi(msg) { if (!autoTaxi.on) return; autoTaxi.on = false; pads.yawX = 0; if (msg) UI.toast(msg, 1500); }
$('atcTaxi').onclick = () => {
  const A = world.atc; if (!A?.on || !st || A.st !== 'taxi' && A.st !== 'home') return;   // (only with a clearance)
  // out to the runway, or home to the hangar; join the route at its nearest leg
  const home = A.st === 'home', p = wxz(), R = home ? (Math.abs(p.x) < 28 ? [[0, p.z], ...A.homeRoute] : A.homeRoute) : A.route;
  let i = 1, best = 1e9;
  if (!home || Math.abs(p.x) >= 28) for (let k = 1; k < R.length; k++) { const [a, b] = [R[k - 1], R[k]], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.z - a[1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(a[0] + dx * t - p.x, a[1] + dz * t - p.z); if (d < best) { best = d; i = k; } }
  handBack(); Object.assign(autoTaxi, { on: true, i, t: 0, thr: 0, done: false, R, home }); UI.toast('Taxiing for you: touch any stick to take over', 3000);
};
function taxiStep(dt, walking) {
  const A = world.atc, a = autoTaxi, off = m => { a.on = false; pads.thrY = -1; pads.yawX = 0; if (m) UI.toast(m, 5000); };
  if (!A?.on || !st || st.crashed || usbRadio.connected) return off();
  if (!walking && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].some(k => keys.has(k))) { stopTaxi('You have control'); return; }
  a.t += dt;
  if (a.done && a.home) { pads.thrY = -1; pads.yawX = 0; if (a.t > 1) { setArm(false, true); off('Parked. Arm again for the next flight.'); } return; }
  if (a.done) { pads.thrY = -1; pads.yawX = 0; if (a.t > .4 && a.t < 1.4 && tx.arm > 1500) setArm(false, true); if (a.t > 1.6) { setArm(true, true); a.done = false; off('Lined up, home saved here. Full throttle (W), then pull ↓ gently'); } return; }
  if (!st.armed) { pads.thrY = -1; pads.yawX = 0; if (a.t > .5 && tx.arm < 1500) setArm(true, true); return; }
  const p = wxz(), R = a.R, hold = a.home ? -1 : A.hold; let q = R[a.i], b = R[a.i - 1], l = Math.hypot(q[0] - b[0], q[1] - b[1]) || 1, ux = (q[0] - b[0]) / l, uz = (q[1] - b[1]) / l, along = (p.x - b[0]) * ux + (p.z - b[1]) * uz, left = l - along;
  if (left < (a.i === R.length - 1 ? 2 : 9) && !(a.i === hold && !A.cleared)) { if (a.i === R.length - 1) { a.t = 0; a.done = true; pads.thrY = -1; return; } a.i++; return; }
  const s = Math.min(l + 6, along + 13), tx2 = b[0] + ux * s, tz2 = b[1] + uz * s, want = Math.atan2(-(tx2 - p.x), tz2 - p.z), e0 = want - st.yaw * Math.PI / 180, e = Math.atan2(Math.sin(e0), Math.cos(e0));
  pads.yawX = Math.max(-1, Math.min(1, e * 2.2));
  let v = Math.min(15, 4.5 + Math.max(0, left - 16) * .2) * (Math.abs(e) > .35 ? .6 : 1);
  if (a.home && a.i === 1 && Math.abs(p.x) < 28 && left > 40 && Math.abs(e) < .35) v = Math.max(v, Math.min(27, Math.sqrt(20 + 1.3 * (left - 40))));   // the long way down the runway to the exit: no need to crawl
  if (a.i === hold && !A.cleared) v = Math.min(v, Math.max(0, left - 8) * .12); if (a.i === R.length - 1) v = Math.min(v, .6 + left * .1);
  const er = v - p.v; a.thr = Math.max(-.2, Math.min(.35, a.thr + er * dt * .03)); pads.thrY = p.v > v + 2.5 || v < .3 ? -1 : Math.max(-1, Math.min(-.1, -.72 + a.thr + er * .05));
}

// ------------------------------------------------------------------- loop ---
let lastT = performance.now(), uiCount = 0, flown = false;
// Wheel brakes: on the full-size planes they come on by themselves with the motors idling on the ground (as if your
// toes were on the pedals); throttle up lets them go. The RC-size model has none, like the real one you build.
let braking = 0;
function brakes(dtS) {
  const want = aircraft > 0 && viewScale().S > 1 && (big() || !sim?.big) && st && st.onGround && !autoTaxi.on && Math.max(st.esc3 || 0, twin() ? st.escR || 0 : 0) < 1080 ? 1 : 0;
  braking += Math.max(-dtS * 5, Math.min(dtS * 1.2, want - braking)); sim.brake(braking); sim.wet?.(atmos.rain);
}
// what a real cockpit says out loud (js/flight-warnings.js): with the sound or the voice switched on
const warn = { of: null, W: null, at: 0 };
function warnings(now) {
  const E = bigSpec(); if (!E || now - warn.at < 60 || !st || replay.on || paused || wreck.on) return; warn.at = now;
  if (warn.of !== aircraft) { warn.of = aircraft; warn.W = FlightWarnings.create({ heli: E.heli, jet: E.jet, big: !E.heli && !E.fighter && E.m > 4000 && E.n > 0, airbus: /^a3/.test(E.id) }); }
  const g = world.on ? pw.ground : 0; if (cam !== 'cockpit') panelWorld(now);
  const w = warn.W.feed({ agl: Math.max(0, st.height - g) * 3.28084, vs: st.vUp * 196.85, roll: st.roll, shear: st.shear, aoa: st.aoa, stall: (E.alpha || 15) - 2, rotor: st.rotor, lever: ((st.esc3 || 1000) - 1040) / 960, ground: st.onGround, crashed: st.crashed }, now / 1000); if (!w) return;
  if (w[1] && w[0].length > 10) UI.toast(w[0].split(',')[0].toUpperCase());
  if ((sound.on || Callouts.enabled) && 'speechSynthesis' in window) { if (w[1]) speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(w[0]); u.rate = 1.25; u.pitch = 0.8; speechSynthesis.speak(u); }
}
function frame(now) {
  requestAnimationFrame(frame);
  const dtS = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  updateSticks(dtS);
  if (replay.on && !booting) { if (!document.hidden) replayStep(dtS); }
  else if (sim && !booting && !paused && !document.hidden && !unpowered && !noPicture()) {
    let steps = 0;
    if (st?.crashed) sim.crash();                    // a wreck stays down: with the throttle up it bounced and flew on, and the readouts climbed
    sim.sticks(tx); brakes(dtS); stepLift(dtS);
    if (sim.tx) sim.tx.input(tx);                    // the real transmitter reads the same sticks on its ADC/pins
    if (world.on && st) {                            // real ground under the aircraft: terrain or a roof; walls and hillsides = a crash
      const { P } = viewScale(), O = org(), g = world.groundAt(-st.east * P + O.x, st.north * P + O.z, st.height * P);
      if (P !== 1) { g.ground /= P; g.terrain /= P; if (g.roof != null) g.roof /= P; }
      // solid things you can see — the tower, jet bridges, parked airliners, the fence, trees — are hit like the real thing
      // (from the first arming on, whatever the ARM switch says now: a glide with the motor cut hits things too)
      flown ||= !!st.armed; const moving = !st.onGround || Math.hypot(st.vN || 0, st.vE || 0) > 0.6;
      if (!st.crashed && flown && g.obstacle && moving) { crashInto = g.obstacle.name; sim.crash(); }
      if (!st.crashed && flown && moving) {
        const wall = g.building && g.building !== worldBuilding && st.height < g.roof - 0.4;
        const hill = !g.building && !st.onGround && g.ground - st.height > 0.8;
        if (wall || hill) { crashInto = wall ? 'a building' : 'the hillside'; sim.crash(); }
      }
      // inside a footprint below its roof (after hitting a wall): the street, not the roof
      const inside = g.building && (st.crashed || g.building !== worldBuilding) && st.height < g.roof - 0.4;
      if (!inside) worldBuilding = g.building;
      sim.ground(inside ? g.terrain : g.ground);
    }                    // the real transmitter reads the same sticks on its ADC/pins
    // One flight-controller loop at a time until the aircraft's own clock reaches this frame's time (clockT). Counting
    // calls instead ran up to 1.5x too fast, and unevenly: a call often fits two loops.
    if (!st) st = sim.state({});
    if (clockT == null || Math.abs(clockT - st.t * 1000) > 400) clockT = st.t * 1000;
    clockT += dtS * 1000 * speed;
    while (st.t * 1000 < clockT && steps < 200) { steps++; sim.run(1); const o = prevSt || {}; prevSt = st; st = sim.state(o); }
    if (steps >= 200) clockT = null;
    if (steps) { record(); afterLanding(); atcStep(dtS); }
    { const d = world.on && world.danger; if (d && d.low && st && !st.onGround && d.people + d.cars > 0 && now - (LIFE.lowAt || -1e9) > 9000) { LIFE.lowAt = now; UI.toast('Too low over people! Climb and turn away.', 3200); if (Callouts.enabled) Callouts.say('Too low. People below. Climb.'); } }
  }
  draw3d(dtS);
  if (++uiCount % 2 === 0) updateUi(now);
}

{ const p = localStorage.getItem('hx.simPlace'); if (p && [...$('hwPlace').options].some(o => o.value === p)) $('hwPlace').value = p; }
{ const z = $('hwFrom'); z.value = localStorage.getItem('hx.simFrom') || 'hangar'; z.onchange = () => { onFinal = false; localStorage.setItem('hx.simFrom', z.value); pilotLock = null; powerUp(); }; }
{ const z = $('hwSize'); z.value = localStorage.getItem('hx.simSize') || 'full'; z.onchange = () => { localStorage.setItem('hx.simSize', z.value); pilotLock = null; powerUp(); }; }
powerUp().then(async () => {
  if (!new URLSearchParams(location.search).get('replay')) { $('startPick').hidden = false; document.querySelector(`[data-start="${localStorage.getItem('hx.simStart') || 'quick'}"]`)?.focus(); }
  requestAnimationFrame(frame);
  const rid = new URLSearchParams(location.search).get('replay');   // from a flight's page: "Replay in 3D"
  if (rid) {
    try { const s = await Sessions.get(rid); if (s) startReplay(s); else UI.toast('That flight is not on this device'); }
    catch { UI.toast('Could not open that flight'); }
  }
});
window.__fly = { simMap, wreck, fx, autoTaxi, wxz, restartFrom, get ctlSource() { return ctlSource; }, get trim() { return trimE; }, set trim(v) { trimE = v; }, get valley() { return valley; }, sound, rec, get started() { return started; }, get org() { return org(); }, setOrg(o) { hangarOrg = o; }, setCrash(n, v) { crashInto = n; testVel = v ? new THREE.Vector3(...v) : null; sim.crash(); }, get scene() { return scene; }, get renderer() { return renderer; }, get camera() { return camera; }, get quadPos() { return quad.position; }, get sim() { return sim; }, get st() { return st; }, get aircraft() { return aircraft; }, selectAircraft, usbRadio, tx, pads, drawnY: () => quad.position.y, satLayers, camera, camOff, resetCamView, get cam() { return cam; }, get pilotLock() { return pilotLock; }, startReplay, replay, world, atmos, get ck() { return ck; }, get big() { return bigModel; }, Fleet, ckSwitch, coach };   // for testing

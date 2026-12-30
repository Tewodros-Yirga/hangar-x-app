// cockpit-panel.js — the instrument panel you see in the Sim's Cockpit view.
//   Cessna 172: the classic "six-pack" of round gauges (airspeed, attitude, altimeter /
//               turn coordinator, heading, vertical speed) + engine/battery gauges.
//   DA-40:      a G1000-style glass cockpit: PFD (attitude, speed and altitude tapes,
//               heading arc) and MFD (track map, engine strip).
// Values are the model's (an RC-scale plane), shown in the units the real panels use
// (knots, feet, ft/min). Pure drawing: CockpitPanel.draw(canvas, kind, data).
const CockpitPanel = (() => {
  const Y = '#f1ab15', W = '#f4f6fa', MUTE = '#8a909c', RED = '#ff5050', GRN = '#38d27a', MONO = 'ui-monospace,Menlo,Consolas,monospace';
  const rad = d => d * Math.PI / 180;
  let aiCanvas = null;
  const ai = (size, pitch, roll) => {
    if (!aiCanvas) aiCanvas = document.createElement('canvas');
    if (aiCanvas.width !== size) { aiCanvas.width = size; aiCanvas.height = size; }
    Instruments.attitude(aiCanvas.getContext('2d'), size, pitch, roll);
    return aiCanvas;
  };

  // A round "steam" gauge: dial, scale arc from a0 to a1 (degrees, 0 = up), needle.
  function dial(ctx, x, y, r, o) {
    const { min, max, a0 = -135, a1 = 135, major, minor, label, unit, value, bands = [], fmt = v => v, ticks = true, needle = true } = o;
    ctx.save(); ctx.translate(x, y);
    // bezel outer shadow + recessed rim + 4 corner mounting screws
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.arc(0, r * 0.05, r * 1.16, 0, Math.PI * 2); ctx.fill();
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.fillStyle = '#4f535b'; ctx.beginPath(); ctx.arc(sx * r * 0.9, sy * r * 0.9, r * 0.065, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#181a1e'; ctx.lineWidth = Math.max(1, r * 0.018);
      ctx.beginPath(); ctx.moveTo(sx * r * 0.9 - r * 0.038, sy * r * 0.9 - r * 0.02); ctx.lineTo(sx * r * 0.9 + r * 0.038, sy * r * 0.9 + r * 0.02); ctx.stroke();
    }
    const g = ctx.createRadialGradient(0, -r * 0.3, r * 0.1, 0, 0, r * 1.08);
    g.addColorStop(0, '#2e3138'); g.addColorStop(1, '#0b0c0f');
    ctx.fillStyle = '#06070a'; ctx.beginPath(); ctx.arc(0, 0, r * 1.1, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3f434c'; ctx.lineWidth = r * 0.06; ctx.stroke();
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    const ang = v => rad(a0 + (Math.min(max, Math.max(min, v)) - min) / (max - min) * (a1 - a0) - 90);
    for (const b of bands) {                                       // coloured arcs (e.g. airspeed ranges)
      ctx.strokeStyle = b.c; ctx.lineWidth = r * 0.07;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.84, ang(b.from), ang(b.to)); ctx.stroke();
    }
    ctx.strokeStyle = W; ctx.fillStyle = W; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `600 ${Math.max(7, r * 0.17)}px ${MONO}`;
    if (ticks) for (let v = min; v <= max + 1e-9; v += minor) {
      const a = ang(v), isMaj = Math.abs((v - min) / major - Math.round((v - min) / major)) < 1e-6;
      const r0 = r * (isMaj ? 0.74 : 0.8), r1 = r * 0.9;
      ctx.lineWidth = isMaj ? r * 0.035 : r * 0.02;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); ctx.stroke();
      if (isMaj) ctx.fillText(fmt(v), Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56);
    }
    ctx.fillStyle = MUTE; ctx.font = `600 ${Math.max(6, r * 0.11)}px ${MONO}`;
    if (label) ctx.fillText(label, 0, -r * 0.2);
    if (unit) ctx.fillText(unit, 0, r * 0.22);
    if (needle) {
      const a = ang(value);
      ctx.save(); ctx.rotate(a);
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.moveTo(r * 0.82, r * 0.03); ctx.lineTo(-r * 0.22, -r * 0.02); ctx.lineTo(-r * 0.22, r * 0.07); ctx.closePath(); ctx.fill();
      ctx.fillStyle = W; ctx.beginPath(); ctx.moveTo(r * 0.82, 0); ctx.lineTo(-r * 0.12, -r * 0.045); ctx.lineTo(-r * 0.22, -r * 0.025); ctx.lineTo(-r * 0.22, r * 0.025); ctx.lineTo(-r * 0.12, r * 0.045); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#1a1c21'; ctx.beginPath(); ctx.arc(0, 0, r * 0.1, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#565a64'; ctx.lineWidth = r * 0.022; ctx.stroke();
    }
    glass(ctx, r);
    ctx.restore();
  }
  function glass(ctx, r) {                                          // a faint reflection + curved streak on the cover glass
    const gl = ctx.createLinearGradient(-r, -r, r * 0.4, r * 0.2);
    gl.addColorStop(0, 'rgba(255,255,255,.11)'); gl.addColorStop(0.5, 'rgba(255,255,255,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2); ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,.075)'; ctx.lineWidth = Math.max(1.5, r * 0.14);
    ctx.beginPath(); ctx.moveTo(-r * 0.85, r * 0.15); ctx.lineTo(r * 0.15, -r * 0.85); ctx.stroke();
    ctx.restore();
  }
  // Altimeter: two hands (hundreds and thousands of feet) on a 0-9 dial
  function altimeter(ctx, x, y, r, ft) {
    dial(ctx, x, y, r, { min: 0, max: 1000, a0: 0, a1: 360 - 36, major: 100, minor: 20, value: ((ft % 1000) + 1000) % 1000, label: 'ALT', unit: 'FEET', fmt: v => v / 100 });
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = '#090a0d'; ctx.strokeStyle = '#525660'; ctx.lineWidth = 1;
    ctx.fillRect(r * 0.28, -r * 0.1, r * 0.44, r * 0.2); ctx.strokeRect(r * 0.28, -r * 0.1, r * 0.44, r * 0.2);
    ctx.fillStyle = W; ctx.font = `600 ${Math.max(5, r * 0.11)}px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('29.92', r * 0.5, 0);
    ctx.rotate(rad((ft / 10000) * 360 - 90));
    ctx.fillStyle = Y; ctx.beginPath(); ctx.moveTo(r * 0.5, 0); ctx.lineTo(-r * 0.08, -r * 0.07); ctx.lineTo(-r * 0.08, r * 0.07); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = W; ctx.font = `600 ${Math.max(8, r * 0.17)}px ${MONO}`; ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(ft)}`, x, y + r * 0.45);
  }
  // Turn coordinator: little plane banks with the turn rate; the ball shows slip/skid
  function turnCoord(ctx, x, y, r, turnDps, slip) {
    dial(ctx, x, y, r, { min: 0, max: 1, a0: 0, a1: 0, major: 2, minor: 2, value: 0, label: 'TURN', unit: '2 MIN', ticks: false, needle: false });
    ctx.save(); ctx.translate(x, y);
    ctx.strokeStyle = W; ctx.lineWidth = r * 0.04;
    for (const a of [-20, 20]) { ctx.save(); ctx.rotate(rad(a)); ctx.beginPath(); ctx.moveTo(-r * 0.9, 0); ctx.lineTo(-r * 0.72, 0); ctx.moveTo(r * 0.72, 0); ctx.lineTo(r * 0.9, 0); ctx.stroke(); ctx.restore(); }
    ctx.fillStyle = MUTE; ctx.font = `700 ${Math.max(6, r * 0.13)}px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('L', -r * 0.62, r * 0.25); ctx.fillText('R', r * 0.62, r * 0.25);
    ctx.save(); ctx.rotate(rad(Math.max(-30, Math.min(30, turnDps / 3 * 20))));   // standard rate (3 deg/s) = on the mark
    ctx.fillStyle = W; ctx.fillRect(-r * 0.62, -r * 0.03, r * 1.24, r * 0.06);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.1, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(-r * 0.015, -r * 0.26, r * 0.03, r * 0.2);
    ctx.restore();
    // inclinometer tube + ball
    ctx.fillStyle = '#1c1e23'; ctx.strokeStyle = '#555'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(0, r * 0.5, r * 0.42, r * 0.12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(Math.max(-1, Math.min(1, slip)) * r * 0.3, r * 0.5, r * 0.09, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = W; ctx.beginPath(); ctx.moveTo(-r * 0.11, r * 0.38); ctx.lineTo(-r * 0.11, r * 0.62); ctx.moveTo(r * 0.11, r * 0.38); ctx.lineTo(r * 0.11, r * 0.62); ctx.stroke();
    glass(ctx, r); ctx.restore();
  }
  // Heading indicator: a rotating compass card under a fixed lubber line
  function heading(ctx, x, y, r, hdg) {
    dial(ctx, x, y, r, { min: 0, max: 1, a0: 0, a1: 0, major: 2, minor: 2, value: 0, ticks: false, needle: false });
    ctx.save(); ctx.translate(x, y); ctx.rotate(rad(-hdg));
    ctx.strokeStyle = W; ctx.fillStyle = W; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let d = 0; d < 360; d += 5) {
      const big = d % 30 === 0;
      ctx.lineWidth = big ? r * 0.03 : r * 0.015;
      ctx.save(); ctx.rotate(rad(d));
      ctx.beginPath(); ctx.moveTo(0, -r * 0.9); ctx.lineTo(0, -r * (d % 10 === 0 ? 0.76 : 0.82)); ctx.stroke();
      if (big) { ctx.font = `700 ${Math.max(8, r * 0.17)}px ${MONO}`; ctx.fillStyle = d % 90 === 0 ? Y : W; ctx.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d] || String(d / 10), 0, -r * 0.62); }
      ctx.restore();
    }
    ctx.restore();
    ctx.save(); ctx.translate(x, y);
    ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = Math.max(1, r * 0.018); ctx.beginPath(); ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = Y; ctx.strokeStyle = '#111216'; ctx.lineWidth = Math.max(1, r * 0.02);
    ctx.beginPath(); ctx.moveTo(0, -r * 0.88); ctx.lineTo(-r * 0.075, -r * 1.03); ctx.lineTo(r * 0.075, -r * 1.03); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = r * 0.055;
    ctx.beginPath(); ctx.moveTo(0, -r * 0.28); ctx.lineTo(0, r * 0.32); ctx.moveTo(-r * 0.25, -r * 0.03); ctx.lineTo(r * 0.25, -r * 0.03); ctx.moveTo(-r * 0.1, r * 0.27); ctx.lineTo(r * 0.1, r * 0.27); ctx.stroke();
    ctx.strokeStyle = Y; ctx.lineWidth = r * 0.035;                 // the little plane in the middle
    ctx.beginPath(); ctx.moveTo(0, -r * 0.3); ctx.lineTo(0, r * 0.3); ctx.moveTo(-r * 0.25, -r * 0.05); ctx.lineTo(r * 0.25, -r * 0.05); ctx.moveTo(-r * 0.1, r * 0.25); ctx.lineTo(r * 0.1, r * 0.25); ctx.stroke();
    ctx.strokeStyle = W; ctx.lineWidth = Math.max(1, r * 0.022);
    ctx.beginPath(); ctx.moveTo(0, -r * 0.34); ctx.lineTo(0, -r * 0.72); ctx.stroke();
    glass(ctx, r); ctx.restore();
  }

  // ---------------------------------------------------------------- C172 ---
  function c172(ctx, w, h, d) {
    panelBg(ctx, w, h, '#24262b', '#15161a');
    const r = Math.min(h * 0.185, w * 0.06), gx = w * 0.29, gy = h * 0.29, sx = r * 2.5, sy = r * 2.3;
    const kt = d.tas * 1.944, ft = d.alt * 3.281, fpm = d.vs * 196.85;
    dial(ctx, gx - sx, gy, r, { min: 0, max: 60, a0: -150, a1: 150, major: 10, minor: 2, value: kt, label: 'AIRSPEED', unit: 'KNOTS',
      bands: [{ from: 14, to: 40, c: GRN }, { from: 40, to: 52, c: Y }, { from: 52, to: 60, c: RED }, { from: 12, to: 32, c: '#e8e8e8' }] });
    ctx.save(); ctx.beginPath(); ctx.arc(gx, gy, r, 0, Math.PI * 2); ctx.clip();
    const s = Math.round(r * 2.05); ctx.drawImage(ai(s, d.pitch, d.roll), gx - s / 2, gy - s / 2);
    ctx.restore(); ctx.save(); ctx.translate(gx, gy); ctx.strokeStyle = '#3a3d45'; ctx.lineWidth = r * 0.06; ctx.beginPath(); ctx.arc(0, 0, r * 1.03, 0, Math.PI * 2); ctx.stroke(); glass(ctx, r); ctx.restore();
    altimeter(ctx, gx + sx, gy, r, ft);
    turnCoord(ctx, gx - sx, gy + sy, r, d.turn, d.slip);
    heading(ctx, gx, gy + sy, r, d.hdg);
    dial(ctx, gx + sx, gy + sy, r, { min: -2000, max: 2000, a0: -255, a1: 75, major: 500, minor: 100, value: fpm, label: 'VERT SPEED', unit: 'FT/MIN', fmt: v => Math.abs(v / 100) });
    ctx.strokeStyle = Y; ctx.lineWidth = Math.max(1.5, r * 0.04); ctx.beginPath(); ctx.moveTo(gx + sx - r * 0.91, gy + sy); ctx.lineTo(gx + sx - r * 0.71, gy + sy); ctx.stroke();
    ctx.fillStyle = MUTE; ctx.font = `600 ${Math.max(6, r * 0.095)}px ${MONO}`; ctx.textAlign = 'left'; ctx.fillText('▲UP', gx + sx - r * 0.43, gy + sy - r * 0.065); ctx.fillText('▼DN', gx + sx - r * 0.43, gy + sy + r * 0.095);
    // engine and electrics (right side of the panel)
    const er = r * 0.72, ex = w * 0.66;
    dial(ctx, ex, gy, er, { min: 0, max: 35, a0: -130, a1: 130, major: 5, minor: 1, value: d.rpm / 100, label: 'RPM', unit: 'x100', bands: [{ from: 21, to: 27, c: GRN }, { from: 27, to: 35, c: RED }] });
    dial(ctx, ex + er * 2.5, gy, er, { min: 9, max: 13, a0: -120, a1: 120, major: 1, minor: 0.25, value: d.volts, label: 'VOLTS', unit: 'BATT', bands: [{ from: 9, to: 9.9, c: RED }, { from: 9.9, to: 10.5, c: Y }, { from: 10.5, to: 12.6, c: GRN }] });
    dial(ctx, ex + er * 5, gy, er, { min: 0, max: 20, a0: -120, a1: 120, major: 5, minor: 1, value: d.amps, label: 'AMPS', unit: 'MOTOR' });
    // annunciators (single row above radio stack so 3D COM1/XPDR never overlaps)
    lamp(ctx, ex - er * 0.7, gy + sy * 0.72, 'STALL', d.aoa > 11);
    lamp(ctx, ex + er * 1.35, gy + sy * 0.72, 'LOW VOLT', d.volts > 0 && d.volts < 10.5);
    lamp(ctx, ex + er * 3.45, gy + sy * 0.72, 'LINK', d.failsafe);
    lamp(ctx, ex + er * 5.2, gy + sy * 0.72, 'ARMED', !!d.armed, GRN);
  }
  function lamp(ctx, x, y, text, on, onCol) {
    ctx.save(); ctx.font = `700 ${Math.max(8, 10)}px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(text).width + 14, col = onCol || (text === 'STALL' || text === 'LINK' ? RED : Y);
    if (on) { ctx.fillStyle = col === GRN ? 'rgba(56,210,122,.28)' : col === RED ? 'rgba(255,80,80,.28)' : 'rgba(241,171,21,.28)'; ctx.beginPath(); ctx.roundRect(x - tw / 2 - 4, y - 13, tw + 8, 26, 6); ctx.fill(); }
    ctx.fillStyle = on ? col : '#18191e';
    ctx.strokeStyle = on ? '#0f1014' : '#353841'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x - tw / 2, y - 9, tw, 18, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = on ? '#000' : '#525660'; ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }
  let flat = false;                                   // drawing a 3D panel texture: fill the whole rectangle
  function panelBg(ctx, w, h, a, b) {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, a); g.addColorStop(1, b);
    ctx.fillStyle = g;
    if (flat) {
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(0,0,0,.38)'; ctx.lineWidth = 2;
      for (const fx of [0.5, 0.8]) { ctx.beginPath(); ctx.moveTo(w * fx, 0); ctx.lineTo(w * fx, h); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.lineWidth = 1;
      for (const fx of [0.5, 0.8]) { ctx.beginPath(); ctx.moveTo(w * fx + 2, 0); ctx.lineTo(w * fx + 2, h); ctx.stroke(); }
      for (let i = 0; i < 26; i++) { const sx = (i % 13 + 0.5) / 13 * w, sy = i < 13 ? 7 : h - 7; ctx.fillStyle = '#0e0f12'; ctx.beginPath(); ctx.arc(sx, sy, 2.8, 0, 7); ctx.fill(); ctx.fillStyle = '#4e525c'; ctx.beginPath(); ctx.arc(sx - 0.5, sy - 0.5, 2.0, 0, 7); ctx.fill(); }
      return;
    }
    ctx.beginPath(); ctx.moveTo(0, h * 0.06); ctx.quadraticCurveTo(w / 2, -h * 0.05, w, h * 0.06); ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 1;    // panel seams
    for (const fx of [0.5, 0.8]) { ctx.beginPath(); ctx.moveTo(w * fx, h * 0.1); ctx.lineTo(w * fx, h); ctx.stroke(); }
  }

  // ---------------------------------------------------------------- DA-40 ---
  function da40(ctx, w, h, d) {
    panelBg(ctx, w, h, '#2a2c30', '#17181b');
    const sh = h * 0.84, sy = h * 0.1, pw = Math.min(w * 0.4, sh * 1.45), px = w * 0.08, mx = px + pw + w * 0.04;
    screen(ctx, px, sy, pw, sh);
    pfd(ctx, px + 8, sy + 8, pw - 16, sh - 16, d);
    lcdSheen(ctx, px + 8, sy + 8, pw - 16, sh - 16);
    screen(ctx, mx, sy, pw, sh);
    mfd(ctx, mx + 8, sy + 8, pw - 16, sh - 16, d);
    lcdSheen(ctx, mx + 8, sy + 8, pw - 16, sh - 16);
  }
  // ----------------------------------------------------------- Dash 8 Q400 ---
  // Five portrait displays: flight display, map, engines, map, flight display (captain left, first officer right).
  const Q4 = { w: 206, h: 318, y: 92, x: i => 58 + i * 240 };
  function q400(ctx, w, h, d) {
    panelBg(ctx, w, h, '#4a4e55', '#2b2e33');
    const K = 0.62, vw = Q4.w / K, vh = Q4.h / K;                    // the displays are drawn at a comfortable size, then shrunk
    for (let i = 0; i < 5; i++) {
      ctx.save(); ctx.translate(Q4.x(i), Q4.y); ctx.scale(K, K);
      ctx.fillStyle = '#000'; ctx.fillRect(-8, -8, vw + 16, vh + 16);
      if (i === 0 || i === 4) pfd(ctx, 0, 0, vw, vh, d, [[21, 45, GRN], [45, 55, Y], [55, 99, RED]]); else if (i === 2) engines(ctx, 0, 0, vw, vh, d); else mfd(ctx, 0, 0, vw, vh, d);
      lcdSheen(ctx, 0, 0, vw, vh); ctx.restore();
    }
    // annunciators above the displays
    const lamps = [['L ENG', d.armed && d.dead?.[0], RED], ['MASTER', d.failsafe, RED], ['BATT', d.volts > 0 && d.volts < 10.5, Y], [d.armed ? 'ARMED' : 'SAFE', true, d.armed ? GRN : MUTE], ['BRAKE', d.brake > 0.3, Y], ['STALL', d.aoa > 11, RED], ['R ENG', d.armed && d.dead?.[1], RED]];
    ctx.font = `700 13px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    lamps.forEach(([t, on, c], i) => { const x = 274 + i * 106; ctx.fillStyle = on ? c : '#15171b'; ctx.fillRect(x, 56, 94, 22); ctx.strokeStyle = '#0b0c0e'; ctx.lineWidth = 2; ctx.strokeRect(x, 56, 94, 22); ctx.fillStyle = on ? '#0b0c0e' : '#4b505a'; ctx.fillText(t, x + 47, 68); });
    ctx.fillStyle = '#aeb4bd'; ctx.font = `600 12px ${MONO}`; ['CAPT', 'NAV', 'ENGINES', 'NAV', 'F/O'].forEach((t, i) => ctx.fillText(t, Q4.x(i) + Q4.w / 2, Q4.y + Q4.h + 24));
  }
  function engines(ctx, x, y, w, h, d) {
    ctx.fillStyle = '#050a0f'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(x, y, w, 18); ctx.fillStyle = Y; ctx.font = `600 11px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('ENGINES', x + w / 2, y + 10);
    const dial = (cx, cy, r, k, txt, red) => {
      ctx.lineWidth = 7; ctx.strokeStyle = '#222831'; ctx.beginPath(); ctx.arc(cx, cy, r, rad(140), rad(400)); ctx.stroke();
      ctx.strokeStyle = k > red ? RED : GRN; ctx.beginPath(); ctx.arc(cx, cy, r, rad(140), rad(140 + 260 * Math.max(0.002, Math.min(1, k)))); ctx.stroke();
      const a = rad(140 + 260 * Math.max(0, Math.min(1, k))); ctx.strokeStyle = W; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r * 0.35, cy + Math.sin(a) * r * 0.35); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.stroke();
      ctx.fillStyle = W; ctx.font = `700 17px ${MONO}`; ctx.fillText(txt, cx, cy + r * 0.62);
    };
    const R = d.thrR ?? d.thr, rpm = t => (t > 0.04 ? 600 + t * 9000 : 0), r = w * 0.17;
    [[0.27, d.thr], [0.73, R]].forEach(([u, t]) => { dial(x + w * u, y + 82, r, t, `${Math.round(t * 100)}`, 1.1); dial(x + w * u, y + 205, r, rpm(t) / 10000, String(Math.round(rpm(t) / 50) * 50), 1.1); });
    ctx.fillStyle = MUTE; ctx.font = `600 12px ${MONO}`; ctx.fillText('PWR %', x + w / 2, y + 60); ctx.fillText('PROP', x + w / 2, y + 186); ctx.fillText('L', x + w * 0.27, y + 34); ctx.fillText('R', x + w * 0.73, y + 34);
    const row = (yy, l, v, c = W) => { ctx.textAlign = 'left'; ctx.fillStyle = MUTE; ctx.font = `600 14px ${MONO}`; ctx.fillText(l, x + 18, yy); ctx.textAlign = 'right'; ctx.fillStyle = c; ctx.font = `700 17px ${MONO}`; ctx.fillText(v, x + w - 18, yy); };
    row(y + 300, 'VOLTS', d.volts ? d.volts.toFixed(1) : '--', d.volts > 0 && d.volts < 10.5 ? Y : GRN); row(y + 328, 'AMPS', (d.amps || 0).toFixed(1)); row(y + 356, 'BATT %', Number.isFinite(d.fuel) && d.fuel >= 0 ? String(Math.round(d.fuel)) : '--', d.fuel < 20 ? RED : GRN);
    ctx.strokeStyle = '#2b323c'; ctx.lineWidth = 1; ctx.strokeRect(x + 10, y + 280, w - 20, 92);
    const st = (yy, t, c) => { ctx.textAlign = 'center'; ctx.fillStyle = c; ctx.font = `700 15px ${MONO}`; ctx.fillText(t, x + w / 2, yy); };
    st(y + 400, d.armed ? 'ARMED' : 'SAFE', d.armed ? GRN : MUTE); if (d.fcMode) st(y + 426, d.fcMode, d.failsafe ? RED : '#67e8f9');
    st(y + 456, 'GEAR  ▼ ▼ ▼', GRN); if (d.brake > 0.3) st(y + 484, 'BRAKES', Y);
  }
  function lcdSheen(ctx, x, y, w, h) {
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    const g = ctx.createLinearGradient(x, y, x + w * 0.65, y + h * 0.55);
    g.addColorStop(0, 'rgba(255,255,255,.06)'); g.addColorStop(0.55, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 3; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.restore();
  }
  function screen(ctx, x, y, w, h) {                               // the G1000 bezel with its knobs
    ctx.fillStyle = '#0b0c0e'; ctx.strokeStyle = '#3c3f46'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x - 10, y - 6, w + 20, h + 12, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#000'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#2a2c31';
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(x - 5, y + h * (0.12 + i * 0.15), 3, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(x + w + 5, y + h * (0.12 + i * 0.15), 3, 0, Math.PI * 2); ctx.fill(); }
  }
  function pfd(ctx, x, y, w, h, d, bands = [[14, 40, GRN], [40, 52, Y], [52, 99, RED]]) {
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    // full-screen horizon
    const cx = x + w / 2, cy = y + h * 0.44, ppd = h / 50;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rad(-d.roll)); ctx.translate(0, d.pitch * ppd);
    ctx.fillStyle = '#2f7fd8'; ctx.fillRect(-w * 2, -h * 3, w * 4, h * 3);
    ctx.fillStyle = '#8a5a2b'; ctx.fillRect(-w * 2, 0, w * 4, h * 3);
    ctx.strokeStyle = W; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-w * 2, 0); ctx.lineTo(w * 2, 0); ctx.stroke();
    ctx.lineWidth = 1; ctx.fillStyle = W; ctx.font = `600 9px ${MONO}`; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (let p = -30; p <= 30; p += 5) { if (!p) continue; const yy = -p * ppd, ww = p % 10 ? w * 0.06 : w * 0.13;
      ctx.beginPath(); ctx.moveTo(-ww, yy); ctx.lineTo(ww, yy); ctx.stroke(); if (!(p % 10)) ctx.fillText(String(Math.abs(p)), -ww - 3, yy); }
    ctx.restore();
    // roll pointer arc + fixed white index + rolling triangle + slip/skid bar
    const rr = Math.min(w * 0.27, h * 0.36);
    ctx.save(); ctx.translate(cx, cy);
    ctx.strokeStyle = W; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, 0, rr, rad(-150), rad(-30)); ctx.stroke();
    for (const a of [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60]) {
      const len = Math.abs(a) % 30 === 0 ? 8 : Math.abs(a) === 45 ? 6 : 4;
      const ra = rad(a - 90);
      ctx.beginPath(); ctx.moveTo(Math.cos(ra) * rr, Math.sin(ra) * rr); ctx.lineTo(Math.cos(ra) * (rr + len), Math.sin(ra) * (rr + len)); ctx.stroke();
    }
    ctx.fillStyle = W; ctx.beginPath(); ctx.moveTo(0, -rr - 2); ctx.lineTo(-4, -rr - 9); ctx.lineTo(4, -rr - 9); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.rotate(rad(-d.roll));
    ctx.fillStyle = Y; ctx.beginPath(); ctx.moveTo(0, -rr + 1); ctx.lineTo(-4.5, -rr + 8); ctx.lineTo(4.5, -rr + 8); ctx.closePath(); ctx.fill();
    const slipOff = Math.max(-1, Math.min(1, d.slip || 0)) * 12;
    ctx.fillStyle = W; ctx.fillRect(slipOff - 5.5, -rr + 10, 11, 3);
    ctx.restore();
    ctx.restore();
    // aircraft symbol
    ctx.strokeStyle = '#000'; ctx.fillStyle = Y; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - w * 0.12, cy + h * 0.06); ctx.lineTo(cx - w * 0.05, cy + h * 0.06); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + w * 0.12, cy + h * 0.06); ctx.lineTo(cx + w * 0.05, cy + h * 0.06); ctx.closePath(); ctx.fill(); ctx.stroke();
    // speed and altitude tapes (+ GS and AGL boxes below)
    const gsKt = Math.round((d.gs ?? d.tas) * 1.944), aglFt = Math.round((d.agl ?? d.alt) * 3.281);
    tapeBox(ctx, x + 6, cy, w * 0.15, h * 0.56, d.tas * 1.944, 5, 'KT', bands);
    ctx.fillStyle = 'rgba(0,0,0,.78)'; ctx.fillRect(x + 6, cy + h * 0.28 + 14, w * 0.15, 13);
    ctx.fillStyle = '#67e8f9'; ctx.font = `700 8px ${MONO}`; ctx.textAlign = 'center'; ctx.fillText(`GS ${gsKt}`, x + 6 + w * 0.075, cy + h * 0.28 + 20.5);
    tapeBox(ctx, x + w - 9 - w * 0.17, cy, w * 0.17, h * 0.56, d.alt * 3.281, 20, 'FT');
    ctx.fillStyle = 'rgba(0,0,0,.78)'; ctx.fillRect(x + w - 9 - w * 0.17, cy + h * 0.28 + 14, w * 0.17, 13);
    ctx.fillStyle = aglFt < 500 ? Y : GRN; ctx.font = `700 8px ${MONO}`; ctx.textAlign = 'center'; ctx.fillText(`AGL ${Math.max(0, aglFt)}`, x + w - 9 - w * 0.085, cy + h * 0.28 + 20.5);
    // vertical speed on the right edge + numeric bug flag
    const fpm = d.vs * 196.85;
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(x + w - 6, cy - h * 0.22, 6, h * 0.44);
    const vsy = Math.max(-1, Math.min(1, fpm / 1500)) * h * 0.22;
    ctx.fillStyle = W; ctx.fillRect(x + w - 7, cy - vsy - 1.5, 7, 3);
    if (Math.abs(fpm) >= 100) {
      const ftxt = `VS ${fpm > 0 ? '+' : ''}${Math.round(fpm / 50) * 50}`, vx = x + w - 58, vy = y + 18;
      ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.strokeStyle = fpm < -800 ? Y : W; ctx.lineWidth = 1;
      ctx.fillRect(vx, vy, 50, 14); ctx.strokeRect(vx, vy, 50, 14);
      ctx.fillStyle = fpm < -800 ? Y : W; ctx.font = `700 7.5px ${MONO}`; ctx.textAlign = 'center'; ctx.fillText(ftxt, vx + 25, vy + 7);
    }
    // wind vector box (relative to nose heading) at top-left next to speed tape
    if (Number.isFinite(d.windSpd)) {
      const wx = x + w * 0.19, wy = y + 18, wkt = Math.round(d.windSpd * 1.944);
      ctx.fillStyle = 'rgba(0,0,0,.68)'; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1;
      ctx.fillRect(wx, wy, 48, 22); ctx.strokeRect(wx, wy, 48, 22);
      ctx.fillStyle = '#67e8f9'; ctx.font = `700 8px ${MONO}`; ctx.textAlign = 'left'; ctx.fillText(`${wkt}KT`, wx + 4, wy + 7);
      if (wkt >= 1) {
        ctx.save(); ctx.translate(wx + 37, wy + 11); ctx.rotate(rad((d.windDir || 0) - d.hdg));
        ctx.strokeStyle = '#67e8f9'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(0, 6); ctx.moveTo(-3, 2); ctx.lineTo(0, 6); ctx.lineTo(3, 2); ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = MUTE; ctx.font = `600 7px ${MONO}`; ctx.fillText(`${String(((Math.round(d.windDir || 0) % 360) + 360) % 360).padStart(3, '0')}°`, wx + 4, wy + 17);
    }
    // heading arc (HSI top) at the bottom
    const hr = h * 0.26, hy = y + h + hr * 0.45;
    ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.beginPath(); ctx.arc(cx, hy, hr, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(cx, hy); ctx.rotate(rad(-d.hdg)); ctx.strokeStyle = W; ctx.fillStyle = W; ctx.font = `600 9px ${MONO}`; ctx.textAlign = 'center';
    for (let a = 0; a < 360; a += 10) { ctx.save(); ctx.rotate(rad(a)); ctx.beginPath(); ctx.moveTo(0, -hr); ctx.lineTo(0, -hr + (a % 30 ? 5 : 9)); ctx.stroke();
      if (!(a % 30)) ctx.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[a] || String(a / 10), 0, -hr + 18); ctx.restore(); }
    ctx.restore();
    ctx.fillStyle = '#000'; ctx.strokeStyle = W; ctx.font = `700 11px ${MONO}`; ctx.textAlign = 'center';
    ctx.fillRect(cx - 22, hy - hr - 16, 44, 15); ctx.strokeRect(cx - 22, hy - hr - 16, 44, 15);
    ctx.fillStyle = W; ctx.fillText(`${String(((Math.round(d.hdg) % 360) + 360) % 360).padStart(3, '0')}°`, cx, hy - hr - 8);
    ctx.beginPath(); ctx.moveTo(cx, hy - hr + 6); ctx.lineTo(cx - 4.5, hy - hr - 1); ctx.lineTo(cx + 4.5, hy - hr - 1); ctx.closePath(); ctx.fill();
    // top strip
    ctx.fillStyle = 'rgba(0,0,0,.75)'; ctx.fillRect(x, y, w, 14);
    ctx.font = `600 9px ${MONO}`; ctx.textAlign = 'left'; ctx.fillStyle = Y; ctx.fillText('PFD', x + 4, y + 7);
    ctx.fillStyle = W; ctx.textAlign = 'right'; ctx.fillText(`TAS ${Math.round((d.tas || 0) * 1.944)}KT  AOA ${Math.round(d.aoa || 0) || 0}°`, x + w - 4, y + 7);
    if (d.aoa > 11) { ctx.fillStyle = RED; ctx.font = `700 12px ${MONO}`; ctx.textAlign = 'center'; ctx.fillText('STALL', cx, cy - h * 0.25); }
    ctx.restore();
  }
  function tapeBox(ctx, x, cy, w, h, v, step, unit, bands = []) {
    ctx.save(); ctx.beginPath(); ctx.rect(x, cy - h / 2, w, h); ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(x, cy - h / 2, w, h);
    const ppu = h / (step * 8);
    for (const [a, b, c] of bands) { ctx.fillStyle = c; const y0 = cy - (b - v) * ppu, y1 = cy - (a - v) * ppu; ctx.fillRect(x + w - 4, y0, 4, y1 - y0); }
    ctx.strokeStyle = W; ctx.fillStyle = W; ctx.font = `600 9px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const base = Math.floor(v / step) * step;
    for (let k = base - step * 5; k <= base + step * 5; k += step) {
      const yy = cy - (k - v) * ppu;
      ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + 5, yy); ctx.stroke();
      if (k >= 0) ctx.fillText(String(Math.round(k)), x + w / 2 + 2, yy);
    }
    ctx.restore();
    ctx.fillStyle = '#000'; ctx.strokeStyle = W; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.rect(x, cy - 9, w, 18); ctx.fill(); ctx.stroke();
    ctx.fillStyle = W; ctx.font = `700 11px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(Math.round(v)), x + w / 2, cy + 0.5);
    ctx.fillStyle = MUTE; ctx.font = `600 8px ${MONO}`; ctx.fillText(unit, x + w / 2, cy + h / 2 + 8);
  }
  function mfd(ctx, x, y, w, h, d) {
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.fillStyle = '#050a0f'; ctx.fillRect(x, y, w, h);
    const ew = w * 0.24;
    // engine strip (left)
    ctx.fillStyle = '#0d1116'; ctx.fillRect(x, y, ew, h);
    ctx.font = `700 9px ${MONO}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const bar = (yy, label, v, max, txt, col = GRN) => {
      ctx.fillStyle = MUTE; ctx.fillText(label, x + 5, yy);
      ctx.fillStyle = '#222831'; ctx.fillRect(x + 5, yy + 8, ew - 10, 6);
      ctx.fillStyle = col; ctx.fillRect(x + 5, yy + 8, (ew - 10) * Math.max(0, Math.min(1, v / max)), 6);
      ctx.fillStyle = W; ctx.textAlign = 'right'; ctx.fillText(txt, x + ew - 5, yy); ctx.textAlign = 'left';
    };
    bar(y + 30, 'RPM', d.rpm, 3000, String(Math.round(d.rpm / 10) * 10), d.rpm > 2700 ? RED : GRN);
    bar(y + 58, 'VOLTS', d.volts - 9, 3.6, d.volts ? d.volts.toFixed(1) : '--', d.volts > 0 && d.volts < 9.9 ? RED : d.volts > 0 && d.volts < 10.5 ? Y : d.volts > 0 ? GRN : MUTE);
    bar(y + 86, 'AMPS', d.amps || 0, 20, (d.amps || 0).toFixed(1));
    bar(y + 114, 'THR', d.thr, 1, `${Math.round(d.thr * 100)}%`);
    ctx.fillStyle = d.armed ? 'rgba(56,210,122,.20)' : '#1a1f28'; ctx.fillRect(x + 5, y + 140, ew - 10, 18);
    ctx.strokeStyle = d.armed ? GRN : '#3b4250'; ctx.lineWidth = 1; ctx.strokeRect(x + 5, y + 140, ew - 10, 18);
    ctx.fillStyle = d.armed ? GRN : MUTE; ctx.textAlign = 'center'; ctx.fillText(d.armed ? 'ARMED' : 'SAFE', x + ew / 2, y + 149.5);
    if (d.fcMode) { ctx.fillStyle = d.failsafe ? RED : '#67e8f9'; ctx.fillText(d.fcMode, x + ew / 2, y + 172); }
    if (Number.isFinite(d.trim)) {
      const tx = x + ew / 2, ty = y + 196, tw = ew - 16;
      ctx.fillStyle = MUTE; ctx.textAlign = 'center'; ctx.fillText('TRIM', tx, ty);
      ctx.fillStyle = '#222831'; ctx.fillRect(tx - tw / 2, ty + 7, tw, 5);
      ctx.fillStyle = '#cbd5e1'; ctx.fillRect(tx - 0.5, ty + 5, 1, 9);
      const tPos = tx + Math.max(-1, Math.min(1, d.trim / 0.3)) * (tw / 2 - 2);
      ctx.fillStyle = Y; ctx.fillRect(tPos - 2, ty + 4, 4, 11);
    }
    ctx.textAlign = 'left';
    // map (right): north-up moving map with adaptive range, runways, track, heading vector & compass rose
    const mx = x + ew + (w - ew) / 2, my = y + h * 0.49, R = Math.min(w - ew, h - 22) * 0.40;
    const gsMps = d.gs ?? d.tas;
    const range = d.range || (d.alt > 220 || gsMps > 38 ? 2400 : d.alt > 100 || gsMps > 22 ? 1200 : d.alt > 40 ? 600 : 300);
    const scale = R / range;
    ctx.strokeStyle = 'rgba(56,210,122,.28)'; ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(mx, my, R * 0.5, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(mx, my, R, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(56,210,122,.8)'; ctx.font = `700 8px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('N', mx, my - R - 7); ctx.fillText('S', mx, my + R + 7); ctx.fillText('E', mx + R + 8, my); ctx.fillText('W', mx - R - 8, my);
    // clip moving map features cleanly to the outer ring
    ctx.save(); ctx.beginPath(); ctx.arc(mx, my, R, 0, Math.PI * 2); ctx.clip();
    if (Array.isArray(d.runways) && Number.isFinite(d.wx) && Number.isFinite(d.wz)) {
      for (const rw of d.runways) {
        // world x is West, so East screen offset = (d.wx - rw.x) * scale
        const rx = mx + (d.wx - rw.x) * scale, ry0 = my - (rw.z1 - d.wz) * scale, ry1 = my - (rw.z0 - d.wz) * scale;
        const rwW = Math.max(3, (rw.half || 14) * 2 * scale);
        ctx.fillStyle = '#475569'; ctx.fillRect(rx - rwW / 2, ry0, rwW, ry1 - ry0);
        ctx.strokeStyle = 'rgba(248,250,252,.75)'; ctx.lineWidth = 0.8; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(rx, ry0); ctx.lineTo(rx, ry1); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    const tr = d.track || [], pS = d.pScale || 1;
    ctx.strokeStyle = Y; ctx.lineWidth = 1.5; ctx.beginPath();
    let started = false;
    for (let i = 0; i < tr.length; i++) {
      const [e, n] = tr[i];
      if (!Number.isFinite(e) || !Number.isFinite(n)) continue;
      const px = mx + (e - d.east) * pS * scale, py = my - (n - d.north) * pS * scale;
      if (started) ctx.lineTo(px, py); else { ctx.moveTo(px, py); started = true; }
    }
    ctx.stroke();
    // cyan heading trend line ahead of aircraft nose
    ctx.save(); ctx.translate(mx, my); ctx.rotate(rad(d.hdg));
    ctx.strokeStyle = 'rgba(103,232,249,.65)'; ctx.lineWidth = 1.1; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, -R * 0.85); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = W; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 6); ctx.lineTo(0, 3); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.restore();
    // bottom strip on map
    ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.fillRect(x + ew, y + h - 14, w - ew, 14);
    ctx.font = `600 8px ${MONO}`; ctx.fillStyle = '#cbd5e1'; ctx.textAlign = 'left';
    ctx.fillText(`GS ${Math.round(gsMps * 1.944)}KT  HDG ${String(((Math.round(d.hdg) % 360) + 360) % 360).padStart(3, '0')}°`, x + ew + 6, y + h - 7);
    ctx.fillStyle = 'rgba(0,0,0,.75)'; ctx.fillRect(x, y, w, 14);
    ctx.font = `600 9px ${MONO}`; ctx.textAlign = 'left'; ctx.fillStyle = Y; ctx.fillText('MFD · MAP', x + 4, y + 7);
    ctx.fillStyle = W; ctx.textAlign = 'right'; ctx.fillText(range >= 1000 ? `${(range / 1000).toFixed(1)} km` : `${range} m`, x + w - 4, y + 7);
    ctx.restore();
  }

  // canvas: an on-screen canvas (sized by CSS), or an off-screen one with size {w, h}
  // (the 3D cockpit's panel texture: drawn edge to edge).
  function draw(canvas, kind, d, size) {
    const dpr = size ? (size.scale || 1) : Math.min(3, window.devicePixelRatio || 1), cw = size ? size.w : canvas.clientWidth, ch = size ? size.h : canvas.clientHeight;
    if (!cw || !ch) return;
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    flat = !!size;
    const fin = v => Number.isFinite(v) ? v : 0;
    const safe = { ...d, tas: fin(d.tas), alt: fin(d.alt), vs: fin(d.vs), pitch: fin(d.pitch), roll: fin(d.roll), hdg: fin(d.hdg), rpm: fin(d.rpm), volts: fin(d.volts), amps: fin(d.amps), thr: fin(d.thr), aoa: fin(d.aoa), turn: fin(d.turn), slip: fin(d.slip), east: fin(d.east), north: fin(d.north) };
    if (kind === 3) q400(ctx, cw, ch, safe); else if (kind === 2) da40(ctx, cw, ch, safe); else c172(ctx, cw, ch, safe);
  }
  return { draw, Q4 };
})();

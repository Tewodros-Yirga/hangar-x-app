// pfd.js — one glass flight display, G1000 style: sky and ground fill the whole panel, with the speed and height tapes,
// climb scale and compass rose on top. Pure drawing: Pfd.draw(canvas, values, options) fills a canvas, Pfd.paint(...) a part of
// one. Used by Live, the replay, the Sim's display and the glass cockpits of the DA-40 and Q400.
//   values  { pitch, roll, heading, speed, alt, vs (ft/min), home: { brg, text } | null }   speed and alt in shown units
//   options { U (Settings.units), speedUnit, bands, altMin, noAtt, compact (small display) }
const Pfd = (() => {
  const Y = '#f1ab15', W = '#fff', D = Math.PI / 180, F = "Rajdhani, system-ui, sans-serif";
  const mem = new WeakMap(), ok = (v, d = 0) => (Number.isFinite(v) ? v : d), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function draw(cv, v, o) {
    const r = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2.5), w = r.width, h = r.height; if (w < 60 || h < 60) return;
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr); if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); paint(g, w, h, v, o, cv);
  }

  // the same picture inside any drawing: (0, 0) to (w, h) of g. key = something that stays the same from frame to frame (it remembers the speed trend)
  function paint(g, w, h, v, o, cv) {
    g.lineJoin = 'round'; g.lineCap = 'butt'; g.textBaseline = 'middle';
    const S = o.compact ? clamp(Math.min(w / 440, h / 300), 0.5, 1) : clamp(Math.min(w / 600, h / 540), 0.5, 1.5), cx = w / 2, cy = h * 0.43, font = (px, b = 600) => { g.font = `${b} ${Math.max(11, px * S)}px ${F}`; };
    const pitch = ok(v.pitch), roll = ok(v.roll), hdgOk = Number.isFinite(v.heading), hdg = hdgOk ? ((v.heading % 360) + 360) % 360 : 0;
    const line = (x1, y1, x2, y2) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
    if (o.noAtt) { const b = g.createLinearGradient(0, 0, 0, h); b.addColorStop(0, '#1b1e26'); b.addColorStop(1, '#0c0d11'); g.fillStyle = b; g.fillRect(0, 0, w, h); }
    else world(g, w, h, cx, cy, S, pitch, roll, hdg, hdgOk, font, line, !!o.compact);
    tapes(g, cv, w, h, cx, cy, S, v, o, font, line);
    if (!o.noAtt) rose(g, w, h, cx, S, hdg, hdgOk, v.home, font, line);
  }

  function world(g, w, h, cx, cy, S, pitch, roll, hdg, hdgOk, font, line, small) {
    const ppd = h / 58, big = Math.hypot(w, h) * 1.3;
    g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.translate(cx, cy); g.rotate(-roll * D);
    // near straight up or down some of both stays in sight
    const y0 = clamp(pitch * ppd, -h * 0.62 - Math.abs(Math.sin(roll * D)) * w * 0.4, h * 0.75 + Math.abs(Math.sin(roll * D)) * w * 0.4);
    const sky = g.createLinearGradient(0, y0 - h * 0.95, 0, y0); sky.addColorStop(0, '#0a3d8f'); sky.addColorStop(0.62, '#2a78cf'); sky.addColorStop(1, '#8dbfe8');
    g.fillStyle = sky; g.fillRect(-big, y0 - big * 2, big * 2, big * 2);
    const gr = g.createLinearGradient(0, y0, 0, y0 + h * 0.8); gr.addColorStop(0, '#96693a'); gr.addColorStop(0.16, '#7a4f26'); gr.addColorStop(1, '#3a230f'); g.fillStyle = gr; g.fillRect(-big, y0, big * 2, big * 2);
    // the ground has depth: lines that meet at the horizon and turn with the heading
    g.strokeStyle = 'rgba(255,226,180,.13)'; g.lineWidth = 1;
    for (let d = -75 + ((15 - hdg % 15) % 15); d <= 75; d += 15) line(d * ppd * 0.9, y0, d * ppd * 9, y0 + h * 1.4);
    for (let k = 1; k < 9; k++) { const y = y0 + h * 0.9 / k ** 1.45; line(-big, y, big, y); }
    g.strokeStyle = W; g.lineWidth = Math.max(1.5, 2 * S); line(-big, y0, big, y0);
    // compass points stand on the horizon
    if (hdgOk) { font(15, 700); g.textAlign = 'center'; for (let a = 0; a < 360; a += 30) { let d = ((a - hdg + 540) % 360) - 180; if (Math.abs(d) > 40) continue; const x = d * ppd * 0.9, n = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[a]; g.lineWidth = 1.5; line(x, y0, x, y0 - 6 * S); if (n && Math.abs(x) > 74 * S) { g.fillStyle = W; g.fillText(n, x, y0 - 15 * S); } } }
    // pitch ladder
    g.save(); g.beginPath(); g.rect(-130 * S, -h * 0.27, 260 * S, h * 0.5); g.clip(); g.translate(0, y0 - pitch * ppd); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 3; g.fillStyle = W; font(16);
    for (let p = -90; p <= 90; p += 2.5) { if (!p || Math.abs(p - pitch) > 24) continue; const y = (pitch - p) * ppd, L = (p % 10 === 0 ? 58 : p % 5 === 0 ? 30 : 13) * S * (small ? 0.6 : 1); if (small && p % 5) continue; g.lineWidth = Math.max(1.2, 1.8 * S); line(-L, y, L, y);
      if (p % 10 === 0) { const t = String(Math.abs(p)); g.textAlign = 'right'; g.fillText(t, -L - 7 * S, y); g.textAlign = 'left'; g.fillText(t, L + 7 * S, y); } }
    g.restore();
    // bank pointer (turns with the sky)
    const R = Math.min(h * 0.335, w * 0.27), T = 9 * S; g.fillStyle = W; g.beginPath(); g.moveTo(0, -R + 2); g.lineTo(-T, -R + 2 + T * 1.5); g.lineTo(T, -R + 2 + T * 1.5); g.fill();
    g.rotate(roll * D);
    g.strokeStyle = W; g.lineWidth = Math.max(1.5, 2 * S); g.beginPath(); g.arc(0, 0, R, -150 * D, -30 * D); g.stroke();
    for (const a of [10, 20, 30, 45, 60]) for (const q of [-1, 1]) { const s = Math.sin(a * q * D), c = -Math.cos(a * D), L = (a % 30 ? 8 : 15) * S; line(s * R, c * R, s * (R + L), c * (R + L)); }
    g.fillStyle = Y; g.beginPath(); g.moveTo(0, -R - 1); g.lineTo(-T, -R - 1 - T * 1.5); g.lineTo(T, -R - 1 - T * 1.5); g.fill();
    // the airplane: the yellow wedge of a glass cockpit
    const k = S, wedge = (q, dark) => { g.beginPath(); g.moveTo(0, 0); g.lineTo(q * 92 * k, 34 * k); g.lineTo(q * (dark ? 48 : 62) * k, 34 * k); g.closePath(); };
    g.lineWidth = 1.5; g.strokeStyle = '#000';
    for (const q of [-1, 1]) { g.fillStyle = Y; wedge(q); g.fill(); g.stroke(); g.fillStyle = '#a87200'; g.beginPath(); g.moveTo(0, 0); g.lineTo(q * 62 * k, 34 * k); g.lineTo(q * 44 * k, 34 * k); g.closePath(); g.fill(); g.stroke();
      if (small) continue;   // (no room beside the tapes)
      g.fillStyle = Y; g.beginPath(); g.moveTo(q * 108 * k, 0); g.lineTo(q * 116 * k, -5 * k); g.lineTo(q * 146 * k, -5 * k); g.lineTo(q * 146 * k, 5 * k); g.lineTo(q * 116 * k, 5 * k); g.closePath(); g.fill(); g.stroke(); }
    g.restore();
  }

  // numbers that roll like the drums of a real altimeter
  function drum(g, x, y, val, size, bh, unit) {
    const neg = val <= -0.64; let a = Math.abs(val), n = Math.max(1, String(Math.floor(a)).length), cw = size * 0.55; g.textAlign = 'center';
    let carry = clamp((a % 1 - 0.36) / 0.28, 0, 1); carry *= carry * (3 - 2 * carry);   // a wheel stands still most of the time, so it can be read, and turns quickly in between
    for (let i = 0; i < n; i++) {
      const p = 10 ** i, digit = Math.floor(a / p) % 10, X = x - cw * (i + 0.5); g.save(); g.beginPath(); g.rect(X - cw / 2, y - bh / 2, cw, bh); g.clip();
      const next = i === n - 1 && digit === 9 && n < 5 ? '1' : String((digit + 1) % 10); g.fillText(String(digit), X, y + carry * size * 0.95); if (carry > 0.001) g.fillText(next, X, y + (carry - 1) * size * 0.95); g.restore();
      if (digit !== 9) carry = 0;
    }
    if (neg) g.fillText('-', x - cw * (n + 0.4), y);
    return cw * n;
  }

  function tapes(g, cv, w, h, cx, cy, S, v, o, font, line) {
    const U = o.U, th = Math.min(h * 0.68, 440 * S), top = cy - th / 2, m = mem.get(cv) || {}; mem.set(cv, m);
    const spd = Math.max(0, ok(v.speed)), alt = ok(v.alt), now = performance.now() / 1000;
    if (m.t && now - m.t < 0.5) { const dt = Math.max(1e-3, now - m.t); m.a = ok(m.a) + ((spd - m.s) / dt - ok(m.a)) * (1 - Math.exp(-dt / 0.9)); } else m.a = 0; m.t = now; m.s = spd;
    const tape = (x, tw, val, T, left, min) => {
      const ppu = th / 2 / T.range, edge = left ? x + tw : x, q = left ? -1 : 1;
      g.save(); g.beginPath(); g.roundRect(x, top, tw, th, left ? [10 * S, 0, 0, 10 * S] : [0, 0, 0, 0]); g.clip(); g.fillStyle = 'rgba(8,10,16,.5)'; g.fillRect(x, top, tw, th);
      if (left) for (const b of o.bands || []) { const y1 = Math.max(top, cy - (b.to - val) * ppu), y2 = Math.min(top + th, cy - (b.from - val) * ppu), bw = 7 * S; if (y2 <= y1) continue; if (b.style === 'barber') { for (let y = y1, i = 0; y < y2; y += 8, i++) { g.fillStyle = i % 2 ? '#fff' : '#d32f2f'; g.fillRect(edge - bw, y, bw, Math.min(8, y2 - y)); } } else { g.fillStyle = b.style === 'caution' ? '#d32f2f' : '#35b558'; g.fillRect(edge - bw, y1, bw, y2 - y1); } }
      g.strokeStyle = W; g.fillStyle = W; g.textAlign = left ? 'right' : 'left'; font(19);
      for (let t = Math.ceil((val - T.range) / T.step) * T.step; t <= val + T.range; t += T.step) { if (t < min - 1e-6) continue; const y = cy - (t - val) * ppu, major = Math.round(t) % T.labelEvery === 0; g.lineWidth = Math.max(1.2, 1.8 * S); line(edge, y, edge + q * (major ? 15 : 9) * S, y); if (major) { g.globalAlpha = clamp((Math.min(y - top, top + th - y) - 7 * S) / (6 * S), 0, 1); g.fillText(String(Math.round(t)), edge + q * 21 * S, y); g.globalAlpha = 1; } }   // (a number that would be cut off by the edge fades out)
      g.restore();
      // the readout with its pointer
      const bh = 40 * S, tip = 9 * S, bx = left ? x : x + tip; g.beginPath();
      if (left) { g.moveTo(x, cy - bh / 2); g.lineTo(edge - tip, cy - bh / 2); g.lineTo(edge - tip, cy - tip); g.lineTo(edge, cy); g.lineTo(edge - tip, cy + tip); g.lineTo(edge - tip, cy + bh / 2); g.lineTo(x, cy + bh / 2); }
      else { g.moveTo(x + tw, cy - bh / 2); g.lineTo(x + tip, cy - bh / 2); g.lineTo(x + tip, cy - tip); g.lineTo(x, cy); g.lineTo(x + tip, cy + tip); g.lineTo(x + tip, cy + bh / 2); g.lineTo(x + tw, cy + bh / 2); }
      g.closePath(); g.fillStyle = '#050608'; g.fill(); g.strokeStyle = Y; g.lineWidth = Math.max(1.3, 1.8 * S); g.stroke();
      const digits = String(Math.floor(Math.abs(val))).length + (val < 0 ? 1 : 0), room = tw - tip - 12 * S, px = Math.min(30 * S, room / (digits * 0.56)); g.fillStyle = W; g.font = `700 ${px}px ${F}`;
      drum(g, left ? edge - tip - 6 * S : x + tw - 7 * S, cy + 1, val, px, bh - 4, S);
    };
    const e = 10 * S, q = o.compact ? 0.8 : 1, sw = Math.max(54 * q, 80 * S), vw = Math.max(24 * q, 34 * S), aw = Math.max(58 * q, 90 * S), ax = w - e - vw - aw;
    tape(e, sw, spd, U.speedTape, true, 0);
    const lead = clamp(m.a * 6, -U.speedTape.range, U.speedTape.range) * th / 2 / U.speedTape.range;      // where the speed will be in 6 seconds
    if (Math.abs(lead) > 5) { g.strokeStyle = Y; g.lineWidth = 3 * S; line(e + sw + 4 * S, cy, e + sw + 4 * S, clamp(cy - lead, top, top + th)); }
    tape(ax, aw, alt, U.altTape, false, o.altMin ?? 0);
    // climb and descent
    const vx = ax + aw, full = 1000, half = th * 0.4, vs = v.vs, Yv = f => cy - clamp(f / full, -1, 1) * half; g.fillStyle = 'rgba(8,10,16,.62)'; g.beginPath(); g.roundRect(vx, cy - half - 14 * S, vw, half * 2 + 28 * S, [0, 10 * S, 10 * S, 0]); g.fill(); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.5;
    for (const f of [-1000, -500, 0, 500, 1000]) line(vx, Yv(f), vx + (f % 1000 ? 6 : 10) * S, Yv(f));
    if (Number.isFinite(vs)) { const y = Yv(vs); g.fillStyle = Y; g.fillRect(vx, Math.min(y, cy), 4 * S, Math.abs(y - cy)); g.beginPath(); g.moveTo(vx + 4 * S, y); g.lineTo(vx + 15 * S, y - 8 * S); g.lineTo(vx + vw, y - 8 * S); g.lineTo(vx + vw, y + 8 * S); g.lineTo(vx + 15 * S, y + 8 * S); g.fill(); }
    // units above, climb rate in numbers below
    font(15); const lab = (t, x, y, c = '#e9ebef') => { g.textAlign = 'center'; const tw = g.measureText(t).width + 14 * S; g.fillStyle = 'rgba(8,10,16,.62)'; g.beginPath(); g.roundRect(x - tw / 2, y - 11 * S, tw, 22 * S, 6 * S); g.fill(); g.fillStyle = c; g.fillText(t, x, y + 0.5); };
    lab(o.speedUnit, e + sw / 2, top - 15 * S); lab(U.altUnit, ax + aw / 2, top - 15 * S); const vt = Number.isFinite(vs) ? `${U.vsText(vs)} ${U.vsUnit.replace(/^VS\s*/i, '')}` : 'no climb rate'; lab(vt, Math.min(ax + (aw + vw) / 2, w - e - g.measureText(vt).width / 2 - 7 * S), top + th + 16 * S);
  }

  function rose(g, w, h, cx, S, hdg, hdgOk, home, font, line) {
    const R = Math.min(w * 0.255, h * 0.27, 170 * S), cy = h + R * 0.12; g.save(); g.translate(cx, cy);
    g.fillStyle = 'rgba(8,10,16,.6)'; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.stroke(); g.strokeStyle = W; g.fillStyle = W; g.textAlign = 'center';
    for (let a = 0; a < 360; a += 5) { let d = ((a - hdg + 540) % 360) - 180; if (Math.abs(d) > 95) continue; g.save(); g.rotate(d * D); g.lineWidth = Math.max(1, 1.6 * S); line(0, -R, 0, -R + (a % 10 ? 6 : 11) * S); if (a % 30 === 0) { const n = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[a]; font(n ? 20 : 16, n ? 700 : 600); g.fillStyle = n ? Y : W; g.fillText(n || String(a / 10), 0, -R + 24 * S); } g.restore(); }
    g.fillStyle = W; g.beginPath(); g.moveTo(0, -R * 0.62); g.lineTo(R * 0.09, -R * 0.36); g.lineTo(R * 0.3, -R * 0.27); g.lineTo(R * 0.3, -R * 0.21); g.lineTo(R * 0.05, -R * 0.24); g.lineTo(0, -R * 0.2); g.lineTo(-R * 0.05, -R * 0.24); g.lineTo(-R * 0.3, -R * 0.21); g.lineTo(-R * 0.3, -R * 0.27); g.lineTo(-R * 0.09, -R * 0.36); g.closePath(); g.fill();
    const bw = 62 * S, bh = 26 * S, by = -R - bh - 5 * S; g.fillStyle = '#050608'; g.strokeStyle = Y; g.lineWidth = Math.max(1.3, 1.8 * S); g.beginPath(); g.moveTo(-bw / 2, by); g.lineTo(bw / 2, by); g.lineTo(bw / 2, by + bh); g.lineTo(6 * S, by + bh); g.lineTo(0, by + bh + 7 * S); g.lineTo(-6 * S, by + bh); g.lineTo(-bw / 2, by + bh); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = W; font(20, 700); g.fillText(hdgOk ? `${String(Math.round(hdg) % 360).padStart(3, '0')}°` : '---', 0, by + bh / 2 + 1); g.restore();
    // the way to go: an arrow on the ring; near straight ahead it stands inside the ring, where the heading number can't hide it
    if (home && hdgOk && Number.isFinite(home.brg)) { const d = ((home.brg - hdg + 540) % 360) - 180, front = Math.abs(d) < 32, r = front ? R * 0.99 : R + 13 * S; g.save(); g.translate(cx, cy); g.rotate(clamp(d, -80, 80) * D); g.fillStyle = Y; g.strokeStyle = '#000'; g.lineWidth = Math.max(1, 1.4 * S); g.beginPath();
      if (front) { g.moveTo(0, -r); g.lineTo(10 * S, -r + 15 * S); g.lineTo(3.4 * S, -r + 15 * S); g.lineTo(3.4 * S, -R * 0.64); g.lineTo(-3.4 * S, -R * 0.64); g.lineTo(-3.4 * S, -r + 15 * S); g.lineTo(-10 * S, -r + 15 * S); }
      else { g.moveTo(0, -R + 2); g.lineTo(-9 * S, -r); g.lineTo(9 * S, -r); }
      g.closePath(); g.stroke(); g.fill(); g.restore(); }
    if (home?.text) { font(16); g.textAlign = 'left'; const x = cx + R + 10 * S, y = h - 20 * S; g.fillStyle = Y; g.beginPath(); g.moveTo(x + 6 * S, y + 6 * S); g.lineTo(x, y - 6 * S); g.lineTo(x + 12 * S, y - 6 * S); g.fill(); g.fillStyle = W; g.shadowColor = '#000'; g.shadowBlur = 5; g.fillText(home.text, x + 18 * S, y); g.shadowBlur = 0; }
  }
  return { draw, paint };
})();

// Instruments: pure drawing functions. They take numbers and draw; they don't
// know where the data comes from (sim, phone, ESP32), so they can be reused.
const Instruments = (() => {
  const SKY = '#1f6fbf', GROUND = '#7a4b22', WHITE = '#fff', YELLOW = '#f1ab15';
  const MONO = 'ui-monospace,Menlo,Consolas,monospace';
  const rad = d => d * Math.PI / 180;

  // Same instrument as attitude-indicator/index.html
  function attitude(ctx, size, pitch, roll) {
    if (!(size > 0)) return;
    pitch = Number.isFinite(pitch) ? pitch : 0; roll = Number.isFinite(roll) ? roll : 0;
    const c = size / 2, R = size * 0.46, ppd = R / 25;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.translate(c, c);

    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.clip();
    ctx.rotate(rad(-roll));
    ctx.translate(0, pitch * ppd);
    const big = size * 3;
    ctx.fillStyle = SKY; ctx.fillRect(-big, -big, big * 2, big);
    ctx.fillStyle = GROUND; ctx.fillRect(-big, 0, big * 2, big);
    ctx.strokeStyle = WHITE; ctx.lineWidth = size * 0.005;
    ctx.beginPath(); ctx.moveTo(-big, 0); ctx.lineTo(big, 0); ctx.stroke();
    ctx.font = `600 ${size * 0.03}px ${MONO}`;
    ctx.fillStyle = WHITE; ctx.textBaseline = 'middle';
    for (let p = -90; p <= 90; p += 2.5) {
      if (p === 0 || Math.abs(p - pitch) > 20) continue;
      const y = -p * ppd;
      const w = p % 10 === 0 ? R * 0.42 : p % 5 === 0 ? R * 0.22 : R * 0.1;
      ctx.lineWidth = size * (p % 10 === 0 ? 0.004 : 0.003);
      ctx.beginPath(); ctx.moveTo(-w / 2, y); ctx.lineTo(w / 2, y); ctx.stroke();
      if (p % 10 === 0) {
        const t = String(Math.abs(p));
        ctx.textAlign = 'right'; ctx.fillText(t, -w / 2 - size * 0.012, y);
        ctx.textAlign = 'left'; ctx.fillText(t, w / 2 + size * 0.012, y);
      }
    }
    ctx.restore();

    const rIn = R * 0.86;
    ctx.strokeStyle = WHITE; ctx.lineWidth = size * 0.005;
    ctx.beginPath(); ctx.arc(0, 0, rIn, rad(-150), rad(-30)); ctx.stroke();
    for (const a of [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60]) {
      const len = Math.abs(a) === 30 || Math.abs(a) === 60 ? R * 0.1 : R * 0.055;
      const s = Math.sin(rad(a)), k = -Math.cos(rad(a));
      ctx.lineWidth = size * (Math.abs(a) === 45 ? 0.004 : 0.005);
      ctx.beginPath(); ctx.moveTo(s * rIn, k * rIn); ctx.lineTo(s * (rIn + len), k * (rIn + len)); ctx.stroke();
    }
    const tz = R * 0.06;
    ctx.beginPath(); ctx.moveTo(0, -rIn); ctx.lineTo(-tz, -rIn - tz * 1.4); ctx.lineTo(tz, -rIn - tz * 1.4); ctx.closePath();
    ctx.lineWidth = size * 0.004; ctx.stroke();

    ctx.save();
    ctx.rotate(rad(-roll));
    ctx.fillStyle = WHITE;
    ctx.beginPath(); ctx.moveTo(0, -rIn); ctx.lineTo(-tz, -rIn + tz * 1.4); ctx.lineTo(tz, -rIn + tz * 1.4); ctx.closePath(); ctx.fill();
    ctx.restore();

    const sw = R * 0.32, gap = R * 0.12, th = size * 0.016;
    ctx.lineJoin = 'round';
    const symbol = () => {
      ctx.beginPath(); ctx.moveTo(-gap - sw, 0); ctx.lineTo(-gap, 0); ctx.lineTo(-gap, th * 1.8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(gap + sw, 0); ctx.lineTo(gap, 0); ctx.lineTo(gap, th * 1.8); ctx.stroke();
      ctx.beginPath(); ctx.rect(-th / 2, -th / 2, th, th); ctx.stroke();
    };
    ctx.strokeStyle = '#000'; ctx.lineWidth = th + size * 0.008; symbol();
    ctx.strokeStyle = YELLOW; ctx.lineWidth = th; symbol();

    ctx.strokeStyle = '#000'; ctx.lineWidth = size * 0.03;
    ctx.beginPath(); ctx.arc(0, 0, R + size * 0.015, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#333'; ctx.lineWidth = size * 0.006;
    ctx.beginPath(); ctx.arc(0, 0, R + size * 0.03, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  // Vertical tape (G1000 style): airspeed on the left, altitude on the right.
  // opts: { step, labelEvery, range, min, side: 'left'|'right', unit, digits }
  function tape(ctx, w, h, value, opts) {
    const { step, labelEvery, range, min = -Infinity, side, unit } = opts;
    if (!(w > 0) || !(h > 0) || !(range > 0) || !(step > 0)) return;
    value = Number.isFinite(value) ? value : 0;
    const ppu = h / (range * 2);       // pixels per unit
    const mid = h / 2;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(20,20,20,0.92)'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#333'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, w - 2, h - 2);

    const fs = Math.max(12, w * 0.2);
    ctx.font = `600 ${fs}px ${MONO}`; ctx.fillStyle = WHITE; ctx.strokeStyle = WHITE;
    ctx.textBaseline = 'middle';
    const tickX = side === 'left' ? w : 0, dir = side === 'left' ? -1 : 1;
    // Colour bands (e.g. stall / normal / never-exceed on the speed tape)
    for (const b of opts.bands || []) {
      const y1 = mid - (b.to - value) * ppu, y2 = mid - (b.from - value) * ppu;
      const top = Math.max(0, y1), bot = Math.min(h, y2);
      if (bot <= top) continue;
      const bw = 6, bx = side === 'left' ? w - bw - 1 : 1;
      if (b.style === 'barber') {
        ctx.save(); ctx.beginPath(); ctx.rect(bx, top, bw, bot - top); ctx.clip();
        for (let y = Math.floor(y1 / 8) * 8; y < bot; y += 8) {
          ctx.fillStyle = (Math.floor(y / 8) % 2) ? YELLOW : '#000'; ctx.fillRect(bx, y, bw, 8);
        }
        ctx.restore();
      } else {
        ctx.fillStyle = b.style === 'caution' ? YELLOW : 'rgba(255,255,255,0.8)';
        ctx.fillRect(bx, top, b.style === 'normal' ? 3 : bw, bot - top);
      }
    }
    const first = Math.floor((value - range) / step) * step;
    for (let v = first; v <= value + range; v += step) {
      if (v < min) continue;
      const y = mid - (v - value) * ppu;
      const major = v % labelEvery === 0;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(tickX, y); ctx.lineTo(tickX + dir * (major ? w * 0.22 : w * 0.12), y); ctx.stroke();
      if (major && y > fs * 2.2) {                   // keep clear of the unit strip
        ctx.textAlign = side === 'left' ? 'right' : 'left';
        ctx.fillText(String(v), tickX + dir * w * 0.28, y);
      }
    }
    // Current value box with pointer
    const bh = fs * 1.9, bw = w * 0.86;
    const bx = side === 'left' ? w * 0.04 : w - bw - w * 0.04;
    ctx.fillStyle = '#000'; ctx.strokeStyle = YELLOW; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(bx, mid - bh / 2, bw, bh);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = WHITE; ctx.font = `700 ${fs * 1.25}px ${MONO}`; ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(value)), bx + bw / 2, mid + 1);
    // Unit label in its own strip at the top
    const uh = fs * 1.4;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, uh + 2);
    ctx.font = `600 ${fs * 0.8}px ${MONO}`; ctx.fillStyle = YELLOW;
    ctx.fillText(unit, w / 2, 2 + uh / 2);
  }

  // Horizontal heading tape: readout box on top, ticks along the bottom
  function heading(ctx, w, h, hdg) {
    if (!(w > 0) || !(h > 0)) return;
    hdg = Number.isFinite(hdg) ? hdg : 0;
    const range = 60, ppd = w / (range * 2), mid = w / 2;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(20,20,20,0.92)'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#333'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, w - 2, h - 2);
    const fs = Math.max(11, h * 0.24);
    ctx.font = `600 ${fs}px ${MONO}`; ctx.strokeStyle = WHITE;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
    const first = Math.floor((hdg - range) / 5) * 5;
    for (let d = first; d <= hdg + range; d += 5) {
      const x = mid + (d - hdg) * ppd, n = ((d % 360) + 360) % 360;
      const major = n % 10 === 0;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x, h - (major ? h * 0.24 : h * 0.13)); ctx.stroke();
      if (n % 30 === 0) {
        ctx.fillStyle = names[n] ? YELLOW : WHITE;
        ctx.fillText(names[n] || String(n / 10), x, h * 0.6);
      }
    }
    // Readout box at the top with a pointer down to the ticks
    const bw = fs * 3.6, bh = h * 0.4;
    ctx.fillStyle = '#000'; ctx.strokeStyle = YELLOW; ctx.lineWidth = 2;
    ctx.fillRect(mid - bw / 2, 2, bw, bh); ctx.strokeRect(mid - bw / 2, 2, bw, bh);
    ctx.fillStyle = YELLOW;
    ctx.beginPath(); ctx.moveTo(mid, h * 0.74); ctx.lineTo(mid - 6, 2 + bh); ctx.lineTo(mid + 6, 2 + bh); ctx.closePath(); ctx.fill();
    ctx.fillStyle = WHITE; ctx.font = `700 ${fs * 1.05}px ${MONO}`;
    ctx.fillText(String(Math.round(((hdg % 360) + 360) % 360) % 360).padStart(3, '0') + '°', mid, 2 + bh / 2);
  }

  // Moving map, north up, centered on home. Works offline: draws its own picture.
  // opts: { track: [[east_m, north_m], ...], pos: [e, n] | null, heading, stale }
  function map(ctx, w, h, { track, pos, heading: hdg, stale, quad = false }) {
    if (w < 40 || h < 40) return;                     // hidden or not laid out yet
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0a0a0a'; ctx.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2;

    // Auto-zoom: fit the furthest point (track or aircraft), in "nice" steps
    let far = 50;
    for (const p of track) if (Number.isFinite(p[0]) && Number.isFinite(p[1])) far = Math.max(far, Math.abs(p[0]), Math.abs(p[1]));
    const posOk = pos && Number.isFinite(pos[0]) && Number.isFinite(pos[1]);
    if (posOk) far = Math.max(far, Math.abs(pos[0]), Math.abs(pos[1]));
    const nice = [50, 100, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 5000];
    const span = nice.find(n => n >= far * 1.15) || far * 1.2;
    const ppm = (Math.min(w, h) / 2 - 8) / span;          // pixels per metre
    const X = e => cx + e * ppm, Y = n => cy - n * ppm;

    // Range rings
    const ring = span / 2;
    ctx.strokeStyle = '#262626'; ctx.lineWidth = 1;
    for (const r of [ring, span]) { ctx.beginPath(); ctx.arc(cx, cy, r * ppm, 0, Math.PI * 2); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(cx, 4); ctx.lineTo(cx, h - 4); ctx.moveTo(4, cy); ctx.lineTo(w - 4, cy); ctx.stroke();
    ctx.fillStyle = '#666'; ctx.font = `600 10px ${MONO}`; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText(ring >= 1000 ? `${ring / 1000} km` : `${ring} m`, cx + ring * ppm * 0.71 + 3, cy - ring * ppm * 0.71);

    // North marker
    ctx.fillStyle = YELLOW; ctx.font = `700 12px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText('N', w - 14, 6);
    ctx.beginPath(); ctx.moveTo(w - 14, 22); ctx.lineTo(w - 18, 30); ctx.lineTo(w - 10, 30); ctx.closePath(); ctx.fill();

    // At home: a runway strip (north-south, 40 m x 6 m) for a plane, a round
    // landing pad (4 m) for a quad; then the home marker
    ctx.fillStyle = '#3a3a3a';
    if (quad) { ctx.beginPath(); ctx.arc(cx, cy, Math.max(9, 2 * ppm), 0, Math.PI * 2); ctx.fill(); }
    else ctx.fillRect(X(-3), Y(40), Math.max(3, 6 * ppm), Math.max(6, 40 * ppm));
    ctx.strokeStyle = WHITE; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = WHITE; ctx.font = `700 9px ${MONO}`; ctx.textBaseline = 'middle';
    ctx.fillText('H', cx, cy + 0.5);

    // Flight path: older points fade out
    if (track.length > 1) {
      ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (let i = 1; i < track.length; i++) {
        const a = track[i - 1], b = track[i];
        if (!Number.isFinite(a[0]) || !Number.isFinite(a[1]) || !Number.isFinite(b[0]) || !Number.isFinite(b[1])) continue;
        ctx.strokeStyle = `rgba(241,171,21,${(0.15 + 0.85 * i / track.length).toFixed(2)})`;
        ctx.beginPath(); ctx.moveTo(X(a[0]), Y(a[1])); ctx.lineTo(X(b[0]), Y(b[1])); ctx.stroke();
      }
    }

    // Aircraft: arrow pointing along the heading
    if (posOk) {
      ctx.save();
      ctx.translate(X(pos[0]), Y(pos[1])); ctx.rotate(rad(Number.isFinite(hdg) ? hdg : 0));
      ctx.fillStyle = stale ? '#777' : WHITE; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8); ctx.closePath();
      ctx.stroke(); ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = '#777'; ctx.font = `600 12px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('Waiting for GPS fix…', cx, cy + 26);
    }
  }

  return { attitude, tape, heading, map };
})();

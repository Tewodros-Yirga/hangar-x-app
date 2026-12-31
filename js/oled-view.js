// oled-view.js — draws the transmitter's 128x64 screen, pixel for pixel, from what its
// firmware drew ("0|1 x y text", "2|3 x y w h" frame/box, "4 x y x2 y2" line, "5 x y r 0" circle, "6 x y w h" dark box, "7 x y text" dark text;
// see sim/tx_sim.cpp). Used by the Sim (live) and by every 3D model with a screen, which plays
// anim/tx-oled.json: pages recorded from the real firmware by tools/make-oled-film.mjs.
(() => {
  const W = 128, H = 64;
  function raster(page) {
    const px = new Uint8Array(W * H), F = window.OLED_FONT;
    const dot = (x, y, v = 1) => { if (x >= 0 && x < W && y >= 0 && y < H) px[y * W + x] = v; };
    for (const l of String(page).split('\n')) {
      const m = /^([0-7]) (-?\d+) (-?\d+) ?(.*)$/.exec(l); if (!m) continue;
      const op = +m[1], x = +m[2], y = +m[3];
      if (op < 2 || op === 7) {
        const font = F && (op === 1 ? F.big : F.small), ink = op === 7 ? 0 : 1; let at = x;
        for (const ch of m[4].replace(/…/g, '...')) {
          const g = font && (font[ch] || font['?']); if (!g) { at += op === 1 ? 7 : 6; continue; }
          const [w, h, gx, gy, adv, rows] = g, top = y - h - gy;
          rows.split('.').forEach((hex, r) => { const v = parseInt(hex, 16); if (v) for (let k = 0; k < w; k++) if (v & (1 << (w - 1 - k))) dot(at + gx + k, top + r, ink); });
          at += adv;
        }
        continue;
      }
      const [a, b] = m[4].split(' ').map(Number);
      if (op === 6) { for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) if (i >= 0 && i < W && j >= 0 && j < H) px[j * W + i] = 0; }   // dark box
      else if (op === 2 || op === 3) { for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) if (op === 3 || j === y || j === y + b - 1 || i === x || i === x + a - 1) dot(i, j); }
      else if (op === 4) {                                   // Bresenham
        let i = x, j = y, dx = Math.abs(a - x), dy = -Math.abs(b - y), sx = x < a ? 1 : -1, sy = y < b ? 1 : -1, e = dx + dy;
        for (;;) { dot(i, j); if (i === a && j === b) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; i += sx; } if (e2 <= dx) { e += dx; j += sy; } }
      } else {
        let f = 1 - a, dx = 1, dy = -2 * a, i = 0, j = a;
        const put = () => { for (const [p, q] of [[i, j], [j, i]]) { dot(x + p, y + q); dot(x - p, y + q); dot(x + p, y - q); dot(x - p, y - q); } };
        put(); while (i < j) { if (f >= 0) { j--; dy += 2; f += dy; } i++; dx += 2; f += dx; put(); }
      }
    }
    return px;
  }
  // Glowing square pixels with the thin dark gaps of a real panel; the top 16 rows are yellow
  // like the two-color screens. The canvas may be any size.
  function paint(canvas, px, { glow = true } = {}) {
    const c = canvas.getContext('2d'), k = canvas.width / W, gap = k >= 3 ? Math.max(0.5, k * 0.14) : 0;
    c.shadowBlur = 0; c.fillStyle = '#030408'; c.fillRect(0, 0, canvas.width, canvas.height);
    for (const [a, b, col] of [[0, 16, '#ffbe2e'], [16, H, '#bfeaff']]) {
      const path = new Path2D();
      for (let y = a; y < b; y++) for (let x = 0; x < W; x++) if (px[y * W + x]) path.rect(x * k, y * k, k - gap, k - gap);
      c.fillStyle = col; if (glow) { c.shadowColor = col; c.shadowBlur = k * 1.6; }
      c.fill(path); c.shadowBlur = 0;
    }
  }

  // ---- the recorded pages, for screens on 3D models ----
  const film = {
    data: null, page: 0, t0: 0, auto: true, wait: null,
    load() { return this.wait ||= fetch('anim/tx-oled.json').then(r => r.json()).then(d => { this.data = d; this.t0 = performance.now(); }).catch(() => { this.wait = null; }); },
    next() { if (this.data) { this.page = (this.page + 1) % this.data.pages.length; this.t0 = performance.now(); this.auto = false; } return this.name(); },
    name() { return this.data?.pages[this.page].name || ''; },
    // the picture for this moment (a string); each page plays ~8 s, then the next one, until someone taps
    now() {
      if (!this.data) return null;
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      let s = (performance.now() - this.t0) / 1000;
      if (this.auto && !still && s > 8) { this.page = (this.page + 1) % this.data.pages.length; this.t0 = performance.now(); s = 0; }
      const p = this.data.pages[this.page], f = p.frames, i = still ? 0 : Math.floor(s * this.data.fps);
      return f[i % f.length];
    },
  };
  // One canvas for all screens of a page. tick() repaints it only when the picture changed.
  let canvas = null, last = null;
  const live = { get canvas() { if (!canvas) { canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 384; paint(canvas, new Uint8Array(W * H)); film.load(); } return canvas; },
    tick() { const s = film.now(); if (!s || s === last) return false; last = s; paint(this.canvas, raster(s)); return true; } };
  window.OledView = { raster, paint, film, live, W, H };
})();

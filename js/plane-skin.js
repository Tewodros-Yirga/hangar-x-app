// plane-skin.js — the painted skin of the Cessna 172 and the DA-40: windows, doors, panel lines, rivets, stripes and
// registration, drawn once per type on a canvas and laid over the body from the side (and over the wing from above).
// A second small canvas says what is glass (smooth, mirrors the sky) and what is paint. Units: cm, as in quad-model.js.
import * as THREE from 'three';

const Z0 = -44, Z1 = 40, Y0 = 5, Y1 = 24;        // the piece of side view on the body canvas
const WX = 58, WZ0 = -8, WZ1 = 17;               // the piece of plan view on the wing canvas
const YEL = '#f1ab15', INK = '#1a1c20', WHITE = '#f3f4f6';

// Lay the canvas over a mesh. Each triangle belongs to one side, so writing reads the right way round on both.
export function project(geo, pick) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, uv = new Float32Array(P.count * 2);
  if (g !== geo) geo.dispose();
  for (let t = 0; t + 2 < P.count; t += 3) {
    const ax = P.getX(t), ay = P.getY(t), az = P.getZ(t), bx = P.getX(t + 1) - ax, by = P.getY(t + 1) - ay, bz = P.getZ(t + 1) - az, cx = P.getX(t + 2) - ax, cy = P.getY(t + 2) - ay, cz = P.getZ(t + 2) - az;
    const f = pick(ax + (bx + cx) / 3, bz * cx - bx * cz);
    for (let i = t; i < t + 3; i++) { const [u, v] = f(P.getX(i), P.getY(i), P.getZ(i)); uv[i * 2] = u; uv[i * 2 + 1] = v; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
const sideV = y => (y - Y0) / (Y1 - Y0) / 2, planV = z => (z - WZ0) / (WZ1 - WZ0) / 2;
const LEFT = (x, y, z) => [(Z1 - z) / (Z1 - Z0), 0.5 + sideV(y)], RIGHT = (x, y, z) => [(z - Z0) / (Z1 - Z0), sideV(y)];
const TOP = (x, y, z) => [(WX - x) / (2 * WX), 0.5 + planV(z)], UNDER = (x, y, z) => [(x + WX) / (2 * WX), planV(z)];
export const bodySkin = geo => project(geo, x => (x > 0 ? LEFT : RIGHT));
export const wingSkin = geo => project(geo, (x, ny) => (ny > 0 ? TOP : UNDER));

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function texture(c, srgb) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.userData.shared = true; return t; }

// Smooth closed outline through [z, y] points; a point with a third value is a sharp corner.
export function outline(g, X, Y, pts) {
  const n = pts.length, at = i => pts[(i + n) % n], mid = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const p = at(i), k = p[2] === 0 ? 0 : 0.16, a = mid(p, at(i - 1), k), b = mid(p, at(i + 1), k);
    g[i ? 'lineTo' : 'moveTo'](X(a[0]), Y(a[1])); g.quadraticCurveTo(X(p[0]), Y(p[1]), X(b[0]), Y(b[1]));
  }
  g.closePath();
}
function curve(g, X, Y, pts) { g.beginPath(); g.moveTo(X(pts[0][0]), Y(pts[0][1])); for (let i = 1; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1], e = i === pts.length - 2; g.quadraticCurveTo(X(p[0]), Y(p[1]), X(e ? q[0] : (p[0] + q[0]) / 2), Y(e ? q[1] : (p[1] + q[1]) / 2)); } }

const TYPES = {
  cessna: {
    reg: 'HX172', regAt: [-19.5, 15.1], regH: 2.5, name: 'SKYHAWK', nameAt: [27.5, 16.2],
    glass: [
      [[22.8, 24, 0], [22.8, 17.75, 0], [18.7, 17.55], [15.3, 21.0], [14.9, 24, 0]],            // windshield
      [[17.4, 17.3], [6.6, 17.3], [6.6, 20.35], [14.5, 20.35]],                                   // door window
      [[5.2, 17.4], [-2.4, 17.7], [-1.6, 20.3], [5.2, 20.35]],                                    // rear side window
      [[-4.3, 24, 0], [-3.9, 20.6], [-5.0, 18.2], [-10.8, 18.1], [-11.6, 24, 0]],                 // rear window, wraps over the back
    ],
    door: [[18.6, 16.9], [15.0, 20.9], [5.9, 20.9], [5.9, 12.0], [7.4, 9.9], [15.6, 9.9], [17.4, 12.2]], handle: [7.6, 15.9],
    bag: [[-3.6, 16.6], [-8.2, 16.6], [-8.2, 13.0], [-3.6, 13.0]],
    cowl: [24.2, 35.0], split: 14.6, rings: [-13, -19, -25, -31, -36.5],
    sweep: [[[36.4, 13.3], [24, 12.9], [6, 12.6], [-10, 14.1], [-26, 16.0], [-41, 17.2]], [[36.4, 12.2], [24, 11.0], [6, 10.6], [-10, 12.6], [-26, 15.0], [-41, 16.7]]],
  },
  da40: {
    reg: 'HX40', regAt: [-22.5, 15.4], regH: 2.0, name: 'DIAMOND STAR', nameAt: [28.4, 15.7],
    glass: [
      [[24.6, 24, 0], [24.6, 17.9, 0], [20.5, 17.1], [8.0, 16.7], [8.0, 24, 0]],                  // one-piece front canopy
      [[6.0, 24, 0], [6.0, 16.75], [0.5, 17.0], [-3.4, 17.9], [-3.9, 24, 0]],                     // rear door window
    ],
    door: [[7.0, 16.0], [-4.4, 16.4], [-5.2, 18.0], [-4.6, 23.5, 0], [7.0, 23.5, 0]], handle: [1.2, 16.1],
    bag: null, cowl: [25.4, 36.0], split: 14.4, rings: [-13.5],
    sweep: [[[37.2, 13.8], [24, 13.6], [6, 13.7], [-10, 14.9], [-26, 15.5], [-41, 15.8]], [[37.2, 12.7], [24, 11.9], [6, 11.8], [-10, 13.7], [-26, 14.9], [-41, 15.4]]],
  },
};

function paintBody(kind) {
  const T = TYPES[kind], W = 3072, H = 1392, c = canvas(W, H), g = c.getContext('2d'), F = 3, f = canvas(W / F, H / F), q = f.getContext('2d');
  const bC = canvas(W / 2, H / 2), bg = bC.getContext('2d'); bg.fillStyle = '#808080'; bg.fillRect(0, 0, bC.width, bC.height);
  g.fillStyle = WHITE; g.fillRect(0, 0, W, H); q.fillStyle = 'rgb(0,66,14)'; q.fillRect(0, 0, f.width, f.height);
  for (const left of [true, false]) {
    const s = W / (Z1 - Z0), X = z => (left ? Z1 - z : z - Z0) * s, sy = H / 2 / (Y1 - Y0), Y = y => (left ? 0 : H / 2) + (Y1 - y) * sy;
    g.save(); g.beginPath(); g.rect(0, left ? 0 : H / 2, W, H / 2); g.clip();
    bg.save(); bg.scale(0.5, 0.5); bg.beginPath(); bg.rect(0, left ? 0 : H / 2, W, H / 2); bg.clip();
    // subtle aluminum sheet-to-sheet tone variation on the riveted Cessna
    if (kind === 'cessna') {
      const seams = [35, 24.2, ...T.rings, -42];
      for (let i = 0; i < seams.length - 1; i++) {
        const x0 = Math.min(X(seams[i]), X(seams[i + 1])), w = Math.abs(X(seams[i]) - X(seams[i + 1]));
        g.fillStyle = i % 2 ? 'rgba(205,212,222,.055)' : 'rgba(255,255,255,.04)';
        g.fillRect(x0, left ? 0 : H / 2, w, H / 2);
      }
    }
    // belly: soft gray plus light runway dust/wheel-spray weathering
    let gr = g.createLinearGradient(0, Y(12.2), 0, Y(6.5)); gr.addColorStop(0, 'rgba(150,156,166,0)'); gr.addColorStop(0.65, 'rgba(138,144,154,.45)'); gr.addColorStop(1, 'rgba(92,84,72,.38)'); g.fillStyle = gr; g.fillRect(0, Y(12.2), W, Y(Y0) - Y(12.2));
    // subtle belly oil & dust speckling (stronger near the bottom & aft of the nose gear)
    q.save(); q.scale(1 / F, 1 / F); q.beginPath(); q.rect(0, left ? 0 : H / 2, W, H / 2); q.clip();
    for (let i = 0; i < 65; i++) {
      const rz = -38 + ((i * 19.7 + (left ? 7 : 13)) % 68), ry = 6.2 + ((i * 7.3) % 4.6), rr = 8 + (i % 7) * 5;
      const dg = g.createRadialGradient(X(rz), Y(ry), 0, X(rz), Y(ry), rr);
      dg.addColorStop(0, `rgba(74,64,52,${0.045 + (1 - (ry - 6) / 5) * 0.055})`); dg.addColorStop(1, 'rgba(74,64,52,0)');
      g.fillStyle = dg; g.fillRect(X(rz) - rr, Y(ry) - rr, rr * 2, rr * 2);
    }
    q.fillStyle = 'rgba(0,115,6,.22)'; q.fillRect(0, Y(9.2), W, Y(Y0) - Y(9.2));
    q.restore();
    // the sweep along the side: yellow, with a fine black line under it
    const [a, b] = T.sweep, band = (p, r, col) => { g.fillStyle = col; curve(g, X, Y, p); const back = [...r].reverse(); g.lineTo(X(back[0][0]), Y(back[0][1])); for (let i = 1; i < back.length - 1; i++) { const e = i === back.length - 2, u = back[i], v = back[i + 1]; g.quadraticCurveTo(X(u[0]), Y(u[1]), X(e ? v[0] : (u[0] + v[0]) / 2), Y(e ? v[1] : (u[1] + v[1]) / 2)); } g.closePath(); g.fill(); };
    const sh = (p, d) => p.map(([z, y], i) => [z, y - d * (1 - i / p.length * .7)]);
    band(a, b, YEL); band(sh(b, .25), sh(b, .75), INK);
    // engine cowling: panel edge, split line, fasteners, louvres, cooling exit
    const line = (al = .34, w = 2.2) => { g.strokeStyle = `rgba(38,44,54,${al})`; g.lineWidth = w; }, seg = (z0, y0, z1, y1) => { g.beginPath(); g.moveTo(X(z0), Y(y0)); g.lineTo(X(z1), Y(y1)); g.stroke(); bg.strokeStyle = '#383838'; bg.lineWidth = 3.2; bg.beginPath(); bg.moveTo(X(z0), Y(y0)); bg.lineTo(X(z1), Y(y1)); bg.stroke(); };
    line(.5, 2.6); seg(T.cowl[0], 24, T.cowl[0], 5); line(.4); seg(T.cowl[1], T.split, T.cowl[0], T.split);
    g.fillStyle = 'rgba(40,46,56,.5)'; bg.fillStyle = '#c8c8c8'; for (let z = T.cowl[0] + 1; z < T.cowl[1]; z += 1.5) { g.beginPath(); g.arc(X(z), Y(T.split + .32), 2.4, 0, 7); g.fill(); bg.beginPath(); bg.arc(X(z), Y(T.split + .32), 3, 0, 7); bg.fill(); }
    g.fillStyle = 'rgba(20,22,27,.82)'; bg.fillStyle = '#181818'; for (let i = 0; i < 4; i++) { const lx = Math.min(X(28.8 - i * .8), X(28.4 - i * .8)); g.fillRect(lx, Y(11.4), .4 * s, 1.1 * sy); bg.fillRect(lx, Y(11.4), .4 * s, 1.1 * sy); }
    // exhaust soot & faint oil streak trail aft of cowling exit (matte in the finish map)
    {
      const x0 = X(28.8), x1 = X(4.0), eg = g.createLinearGradient(x0, 0, x1, 0);
      eg.addColorStop(0, 'rgba(26,21,17,.36)'); eg.addColorStop(0.28, 'rgba(42,35,28,.22)'); eg.addColorStop(1, 'rgba(42,35,28,0)');
      g.fillStyle = eg; g.fillRect(Math.min(x0, x1), Y(10.8), Math.abs(x1 - x0), 2.1 * sy);
      // thinner dark streak right from the louver exit
      const s0 = X(28.2), s1 = X(14.0), sg = g.createLinearGradient(s0, 0, s1, 0);
      sg.addColorStop(0, 'rgba(18,14,10,.30)'); sg.addColorStop(1, 'rgba(18,14,10,0)');
      g.fillStyle = sg; g.fillRect(Math.min(s0, s1), Y(10.1), Math.abs(s1 - s0), 0.7 * sy);
      q.save(); q.scale(1 / F, 1 / F); q.beginPath(); q.rect(0, left ? 0 : H / 2, W, H / 2); q.clip();
      q.fillStyle = 'rgba(0,155,4,.42)'; q.fillRect(Math.min(x0, x1), Y(10.8), Math.abs(x1 - x0), 2.1 * sy);
      q.restore();
    }
    // skin joints and rivets on the metal Cessna; the composite DA-40 is smooth
    for (const z of T.rings) { line(.26, 1.8); seg(z, 24, z, 5); if (kind === 'cessna') { g.fillStyle = 'rgba(50,56,66,.26)'; bg.fillStyle = '#b4b4b4'; for (let y = 6; y < 23; y += .42) for (const o of [-.28, .28]) { g.beginPath(); g.arc(X(z + o), Y(y), 1.5, 0, 7); g.fill(); bg.beginPath(); bg.arc(X(z + o), Y(y), 2.2, 0, 7); bg.fill(); } } }
    if (kind === 'cessna') { g.fillStyle = 'rgba(50,56,66,.22)'; bg.fillStyle = '#b0b0b0'; for (let z = -40; z < 23; z += .5) for (const y of [16.75, 9.2]) { g.beginPath(); g.arc(X(z), Y(y), 1.4, 0, 7); g.fill(); bg.beginPath(); bg.arc(X(z), Y(y), 2, 0, 7); bg.fill(); } }
    // doors
    for (const d of [T.door, T.bag]) if (d) { line(.55, 3); outline(g, X, Y, d); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.3; g.save(); g.translate(1.8, 1.8); outline(g, X, Y, d); g.stroke(); g.restore(); bg.strokeStyle = '#242424'; bg.lineWidth = 4; outline(bg, X, Y, d); bg.stroke(); }
    g.fillStyle = '#8b929d'; g.fillRect(X(T.handle[0]) - 20, Y(T.handle[1]) - 5, 40, 10); g.fillStyle = '#3b4048'; g.fillRect(X(T.handle[0]) - 20, Y(T.handle[1]) + 5, 40, 3);
    if (T.bag) { g.fillStyle = '#8b929d'; g.fillRect(X(-7.3) - 13, Y(14.6) - 4, 26, 8); g.fillStyle = '#3b4048'; g.fillRect(X(-7.3) - 13, Y(14.6) + 4, 26, 2.5); bg.fillStyle = '#d4d4d4'; bg.fillRect(X(-7.3) - 13, Y(14.6) - 4, 26, 8); }
    { const ox = Math.min(X(32.8), X(30.6)); g.strokeStyle = 'rgba(38,44,54,.45)'; g.lineWidth = 2.0; g.strokeRect(ox, Y(18.2), Math.abs(X(30.6) - X(32.8)), 1.5 * sy); bg.strokeStyle = '#303030'; bg.lineWidth = 3; bg.strokeRect(ox, Y(18.2), Math.abs(X(30.6) - X(32.8)), 1.5 * sy); g.fillStyle = '#475569'; g.beginPath(); g.arc(X(31.1), Y(17.45), 3.5, 0, 7); g.fill(); }
    // static pressure port with subtle red caution ring
    { const sx = X(21.8), sy2 = Y(14.3); g.strokeStyle = 'rgba(185,28,28,.75)'; g.lineWidth = 2.4; g.beginPath(); g.arc(sx, sy2, 11, 0, 7); g.stroke(); g.fillStyle = '#181a1f'; g.beginPath(); g.arc(sx, sy2, 3.2, 0, 7); g.fill(); }
    // windows: rubber seal, then glass that is lighter low down; the finish canvas makes it mirror the sky
    for (const w of T.glass) {
      outline(g, X, Y, w); g.lineWidth = 11; g.lineJoin = 'round'; g.strokeStyle = '#23272e'; g.stroke();
      bg.lineWidth = 12; bg.lineJoin = 'round'; bg.strokeStyle = '#d0d0d0'; outline(bg, X, Y, w); bg.stroke(); bg.fillStyle = '#606060'; bg.fill();
      gr = g.createLinearGradient(0, Y(21), 0, Y(17)); gr.addColorStop(0, '#46586b'); gr.addColorStop(1, '#7d92a6'); g.fillStyle = gr; g.fill();
      q.save(); q.scale(1 / F, 1 / F); q.beginPath(); q.rect(0, left ? 0 : H / 2, W, H / 2); q.clip(); outline(q, X, Y, w); q.fillStyle = 'rgb(0,14,205)'; q.fill(); q.restore();
      // the seat backs and headrests show through as soft shapes + diagonal sky reflection glint
      g.save(); outline(g, X, Y, w); g.clip(); g.fillStyle = 'rgba(16,20,26,.42)'; for (const z of kind === 'cessna' ? [8.2, -1.0] : [10.6, 1.2]) { g.beginPath(); g.ellipse(X(z), Y(17.2), 1.05 * s, 1.5 * sy, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(X(z), Y(19.0), .6 * s, .55 * sy, 0, 0, 7); g.fill(); }
      const gg = g.createLinearGradient(0, Y(21.5), 0, Y(16.5)); gg.addColorStop(0, 'rgba(255,255,255,.16)'); gg.addColorStop(0.45, 'rgba(255,255,255,.04)'); gg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gg; g.fillRect(0, Y(24), W, H / 2); g.restore();
    }
    // writing
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK; g.font = `700 ${T.regH * sy}px Rajdhani, "Arial Narrow", sans-serif`; g.fillText(T.reg, X(T.regAt[0]), Y(T.regAt[1]) );
    g.font = `italic 600 ${.95 * sy}px Rajdhani, sans-serif`; g.fillText(T.name, X(T.nameAt[0]), Y(T.nameAt[1]));
    g.font = `600 ${.34 * sy}px sans-serif`; g.fillStyle = 'rgba(30,34,42,.8)'; g.fillText('OPEN', X(T.handle[0]), Y(T.handle[1] - .55)); g.restore(); bg.restore();
  }
  return { map: texture(c, true), fin: texture(f, false), bump: texture(bC, false) };
}

function paintWing(kind) {
  const W = 3072, H = 1324, c = canvas(W, H), g = c.getContext('2d'), bC = canvas(W / 2, H / 2), bg = bC.getContext('2d'), F = 3, f = canvas(W / F, H / F), q = f.getContext('2d'), s = W / (2 * WX), sz = H / 2 / (WZ1 - WZ0), C = kind === 'cessna', LE = C ? 15.2 : 14.2;
  g.fillStyle = WHITE; g.fillRect(0, 0, W, H); bg.fillStyle = '#808080'; bg.fillRect(0, 0, bC.width, bC.height); q.fillStyle = 'rgb(0,64,12)'; q.fillRect(0, 0, f.width, f.height);
  for (const top of [true, false]) {
    const X = x => (top ? WX - x : x + WX) * s, Y = z => (top ? 0 : H / 2) + (WZ1 - z) * sz, chord = x => C ? (Math.abs(x) < 25.5 ? 17.5 : 17.5 - (Math.abs(x) - 25.5) / 26 * 5.3) : 16.4 - Math.abs(x) / 51.5 * 8, le = x => LE - (C ? Math.max(0, Math.abs(x) - 25.5) / 26 * .6 : Math.abs(x) / 51.5 * 1.4), ln = (x0, z0, x1, z1, a = .3, w = 2) => { g.strokeStyle = `rgba(38,44,54,${a})`; g.lineWidth = w; g.beginPath(); g.moveTo(X(x0), Y(z0)); g.lineTo(X(x1), Y(z1)); g.stroke(); bg.strokeStyle = '#363636'; bg.lineWidth = w * 1.5; bg.beginPath(); bg.moveTo(X(x0), Y(z0)); bg.lineTo(X(x1), Y(z1)); bg.stroke(); };
    g.save(); g.beginPath(); g.rect(0, top ? 0 : H / 2, W, H / 2); g.clip(); if (!top) { g.fillStyle = '#dfe2e7'; g.fillRect(0, H / 2, W, H / 2); }
    bg.save(); bg.scale(0.5, 0.5); bg.beginPath(); bg.rect(0, top ? 0 : H / 2, W, H / 2); bg.clip();
    q.save(); q.scale(1 / F, 1 / F); q.beginPath(); q.rect(0, top ? 0 : H / 2, W, H / 2); q.clip();
    for (const sx of [-1, 1]) {
      const at = (x, k) => [sx * x, le(x) - chord(x) * k], span = (k, x0, x1, a, w) => { let p = at(x0, k); for (let x = x0 + 3; x <= x1 + .01; x += 3) { const n = at(Math.min(x, x1), k); ln(...p, ...n, a, w); p = n; } };
      // subtle aluminum sheet panel tinting on Cessna wings
      if (C) {
        const bays = [6.5, 13, 19.5, 26, 32, 38.5, 45, 51];
        for (let i = 0; i < bays.length - 1; i++) {
          const p0 = at(bays[i], 0.02), p1 = at(bays[i + 1], 0.99);
          g.fillStyle = i % 2 ? 'rgba(198,205,216,.07)' : 'rgba(255,255,255,.04)';
          g.fillRect(Math.min(X(p0[0]), X(p1[0])), Math.min(Y(p0[1]), Y(p1[1])), Math.abs(X(p1[0]) - X(p0[0])), Math.abs(Y(p1[1]) - Y(p0[1])));
        }
      }
      // leading-edge wear / bug-free satin band + faint trailing-edge grime behind hinge line
      {
        const pL = at(6, 0.72), pR = at(50, 1.0);
        const tg = g.createLinearGradient(0, Y(pL[1]), 0, Y(pR[1]));
        tg.addColorStop(0, 'rgba(55,50,42,0)'); tg.addColorStop(1, top ? 'rgba(55,50,42,.08)' : 'rgba(48,44,38,.18)');
        g.fillStyle = tg; g.fillRect(Math.min(X(pL[0]), X(pR[0])), Math.min(Y(pL[1]), Y(pR[1])), Math.abs(X(pR[0]) - X(pL[0])), Math.abs(Y(pR[1]) - Y(pL[1])));
        q.fillStyle = 'rgba(0,128,4,.28)'; q.fillRect(Math.min(X(pL[0]), X(pR[0])), Math.min(Y(pL[1]), Y(pR[1])), Math.abs(X(pR[0]) - X(pL[0])), Math.abs(Y(pR[1]) - Y(pL[1])));
      }
      span(.76, 6, 51, .58, 3.2); span(.30, 3, 51, .22, 1.8); if (C) { span(.10, 3, 51, .18, 1.6); g.fillStyle = 'rgba(50,56,66,.26)'; bg.fillStyle = '#bcbcbc'; for (let x = 4; x < 51; x += .5) for (const k of [.10, .30, .62]) { const p = at(x, k); g.beginPath(); g.arc(X(p[0]), Y(p[1]), 1.45, 0, 7); g.fill(); bg.beginPath(); bg.arc(X(p[0]), Y(p[1]), 2.2, 0, 7); bg.fill(); } }
      for (const x of C ? [6.5, 13, 19.5, 26, 32, 38.5, 45, 51] : [7, 25, 51]) { const p = at(x, .02), n = at(x, .99); ln(...p, ...n, .22, 1.7); }
      ln(...at(25.2, .76), ...at(25.2, 1), .62, 3.2);
      if (top) {
        const p = at(C ? 12 : 17, .24); g.fillStyle = '#c9ced6'; g.strokeStyle = 'rgba(30,34,42,.7)'; g.lineWidth = 2.5; g.beginPath(); g.ellipse(X(p[0]), Y(p[1]), .62 * s, .62 * sz, 0, 0, 7); g.fill(); g.stroke();
        g.fillStyle = '#b91c1c'; g.font = `700 ${1.1 * sz}px sans-serif`; g.textAlign = 'center'; g.fillText('FUEL 100LL', X(p[0]), Y(p[1] - 1.5));
        const ns = at(8.2, .68); g.strokeStyle = 'rgba(185,28,28,.75)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(X(ns[0] - 2), Y(ns[1])); g.lineTo(X(ns[0] + 2), Y(ns[1])); g.stroke(); g.fillText('NO STEP', X(ns[0]), Y(ns[1] - 1.2));
        if (!C) {
          g.fillStyle = 'rgba(28,31,37,.9)'; const a = at(5.6, .42); g.fillRect(Math.min(X(sx * 5.4), X(sx * 8.6)), Y(a[1]), 3.2 * s, 8.6 * sz);
          q.fillStyle = 'rgb(0,218,0)'; q.fillRect(Math.min(X(sx * 5.4), X(sx * 8.6)), Y(a[1]), 3.2 * s, 8.6 * sz);
        }
      } else {
        for (const ix of [12, 22, 32, 42]) {
          const p = at(ix, .45); g.strokeStyle = 'rgba(42,48,58,.42)'; g.lineWidth = 2; g.beginPath(); g.ellipse(X(p[0]), Y(p[1]), .75 * s, .55 * sz, 0, 0, 7); g.stroke();
          bg.strokeStyle = '#383838'; bg.lineWidth = 2.5; bg.beginPath(); bg.ellipse(X(p[0]), Y(p[1]), .75 * s, .55 * sz, 0, 0, 7); bg.stroke();
        }
        // faint flap-track grease streaks on the underside
        for (const fx of C ? [13, 25] : [11, 24]) {
          const p = at(fx, .66), p2 = at(fx, .96);
          const og = g.createLinearGradient(0, Y(p[1]), 0, Y(p2[1]));
          og.addColorStop(0, 'rgba(38,34,28,.18)'); og.addColorStop(1, 'rgba(38,34,28,0)');
          g.fillStyle = og; g.fillRect(X(p[0]) - 0.55 * s, Math.min(Y(p[1]), Y(p2[1])), 1.1 * s, Math.abs(Y(p2[1]) - Y(p[1])));
        }
        if (sx > 0) { const p = at(C ? 22.0 : 17.5, C ? .26 : .28); g.fillStyle = '#525866'; g.fillRect(X(p[0]) - 10, Y(p[1]) - 6, 20, 12); g.strokeStyle = 'rgba(185,28,28,.75)'; g.lineWidth = 2; g.strokeRect(X(p[0]) - 12, Y(p[1]) - 8, 24, 16); bg.strokeStyle = '#383838'; bg.lineWidth = 2.5; bg.strokeRect(X(p[0]) - 10, Y(p[1]) - 6, 20, 12); }
      }
      // yellow band before the tip
      g.fillStyle = YEL; const l = at(47.2, 0), r = at(50, 0); g.beginPath(); g.moveTo(X(l[0]), Y(l[1] + 2)); g.lineTo(X(r[0]), Y(r[1] + 2)); g.lineTo(X(r[0]), Y(r[1] - 20)); g.lineTo(X(l[0]), Y(l[1] - 20)); g.closePath(); g.fill();
    }
    g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${6.6 * sz}px Rajdhani, "Arial Narrow", sans-serif`; g.fillText(TYPES[kind].reg, X(top ? -34 : 34), Y(LE - 7.2)); g.restore(); bg.restore(); q.restore();
  }
  return { map: texture(c, true), bump: texture(bC, false), fin: texture(f, false) };
}
const cache = {};
export function planeSkin(kind) { return cache[kind] ||= { body: paintBody(kind), wing: paintWing(kind) }; }

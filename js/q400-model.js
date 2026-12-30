// q400-model.js — the Dash 8 Q400 of Project-Q400: a 1:20 foam-board twin (span 142 cm, length 164 cm) with
// the outline of the real aircraft: long round fuselage, high wing, two deep nacelles that carry the main
// gear, six-blade propellers, swept fin with a T-tail. Same rules as js/quad-model.js: cm, nose +z, up +y,
// right wing -x, the balance point near z = 10; outside skins are tagged `shell` for X-ray.
// Sizes: real aircraft 28.4 m x 32.8 m, fuselage 2.7 m, propellers 4.11 m (published figures); the wing chord
// is wider than true scale (0.21 m2) so the model can fly slowly enough, and the propellers are 10-inch ones.
import * as THREE from 'three';
import { newModel, add, mat, piece, slab, roundedRect, mountPart, decal, textSprite, nacaAirfoil, loftRings, densifyStations, fuseRing, ogiveSpinnerGeo, buildPropBladeGeo, wingHalfGeo, horizTailGeo, vertFinGeo, COL } from './quad-model.js';
import { project, canvas, texture, outline } from './plane-skin.js';

const D2R = Math.PI / 180, YEL = '#f1ab15', INK = '#17191d', WHITE = '#f4f5f7';
export const Q400 = {
  span: 142, length: 164, engineX: 22, axisY: 18.4, propZ: 27.4, propR: 12.7, wingY: 19.4, zLE: 14.7,
  rootC: 17.5, tipC: 9, straight: 26, dihedral: 2.5, tailY: 41.2,
  chord(s) { return s <= this.straight ? this.rootC : this.rootC + (this.tipC - this.rootC) * (s - this.straight) / (71 - this.straight); },
  le(s) { return this.zLE - 0.3 * (this.rootC - this.chord(s)); },                        // the 30 % line runs straight
  y(s) { return this.wingY + Math.max(0, s - this.straight) * Math.tan(this.dihedral * D2R); },
};

// ---------------------------------------------------------------- the skin ---
const Z0 = -86, Z1 = 82, Y0 = 4, Y1 = 24;
let skinCache = null, wingCache = null;
function bodyTextures() {
  if (skinCache) return skinCache;
  const W = 4096, H = 976, c = canvas(W, H), g = c.getContext('2d'), F = 2, f = canvas(W / F, H / F), q = f.getContext('2d');
  const bC = canvas(W / 2, H / 2), bg = bC.getContext('2d'); bg.fillStyle = '#808080'; bg.fillRect(0, 0, bC.width, bC.height);
  g.fillStyle = WHITE; g.fillRect(0, 0, W, H); q.fillStyle = 'rgb(0,66,14)'; q.fillRect(0, 0, f.width, f.height);
  for (const left of [true, false]) {
    const s = W / (Z1 - Z0), X = z => (left ? Z1 - z : z - Z0) * s, sy = H / 2 / (Y1 - Y0), Y = y => (left ? 0 : H / 2) + (Y1 - y) * sy;
    g.save(); g.beginPath(); g.rect(0, left ? 0 : H / 2, W, H / 2); g.clip();
    bg.save(); bg.scale(0.5, 0.5); bg.beginPath(); bg.rect(0, left ? 0 : H / 2, W, H / 2); bg.clip();
    const poly = (pts, col) => { g.fillStyle = col; g.beginPath(); pts.forEach(([z, y], i) => g[i ? 'lineTo' : 'moveTo'](X(z), Y(y))); g.closePath(); g.fill(); };
    const line = (z0, y0, z1, y1, a = .34, w = 2.0) => {
      g.strokeStyle = `rgba(38,44,54,${a})`; g.lineWidth = w; g.beginPath(); g.moveTo(X(z0), Y(y0)); g.lineTo(X(z1), Y(y1)); g.stroke();
      bg.strokeStyle = '#343434'; bg.lineWidth = w * 1.6; bg.beginPath(); bg.moveTo(X(z0), Y(y0)); bg.lineTo(X(z1), Y(y1)); bg.stroke();
    };
    // subtle aluminum sheet-to-sheet tone variation along the pressurized barrel
    const frames = [70, 60, 48, 36, 24, 12, 0, -12, -24, -36, -48];
    for (let i = 0; i < frames.length - 1; i++) {
      const x0 = Math.min(X(frames[i]), X(frames[i + 1])), w = Math.abs(X(frames[i]) - X(frames[i + 1]));
      g.fillStyle = i % 2 ? 'rgba(202,208,218,.06)' : 'rgba(255,255,255,.045)'; g.fillRect(x0, left ? 0 : H / 2, w, H / 2);
    }
    // belly gray, plus light runway spray/exhaust weathering toward the gear & aft fuselage
    poly([[82, 8.6], [-34, 8.6], [-60, 12], [-86, 15], [-86, 4], [82, 4]], '#c9ced6');
    {
      const gg = g.createLinearGradient(0, Y(9.2), 0, Y(4.2));
      gg.addColorStop(0, 'rgba(72,64,54,0)'); gg.addColorStop(1, 'rgba(62,56,48,.34)');
      g.fillStyle = gg; g.fillRect(0, Y(9.2), W, Y(4) - Y(9.2));
      q.save(); q.scale(1 / F, 1 / F); q.beginPath(); q.rect(0, left ? 0 : H / 2, W, H / 2); q.clip();
      q.fillStyle = 'rgba(0,122,4,.26)'; q.fillRect(0, Y(8.9), W, Y(4) - Y(8.9));
      // faint turboprop exhaust soot drift under the wing/nacelle region
      const sx0 = X(6), sx1 = X(-42), sg = g.createLinearGradient(sx0, 0, sx1, 0);
      sg.addColorStop(0, 'rgba(28,24,20,.22)'); sg.addColorStop(1, 'rgba(28,24,20,0)');
      g.fillStyle = sg; g.fillRect(Math.min(sx0, sx1), Y(11.6), Math.abs(sx1 - sx0), 2.4 * sy);
      q.fillStyle = 'rgba(0,152,2,.32)'; q.fillRect(Math.min(sx0, sx1), Y(11.6), Math.abs(sx1 - sx0), 2.4 * sy);
      q.restore();
    }
    const sweep = (d, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(X(-22 + d), Y(4)); g.bezierCurveTo(X(-36 + d), Y(8), X(-46 + d), Y(15), X(-52 + d), Y(24)); g.lineTo(X(-86), Y(24)); g.lineTo(X(-86), Y(4)); g.closePath(); g.fill(); };
    sweep(3.4, YEL); sweep(0, INK);
    // cheat line along the windows' lower edge
    poly([[74, 11.5], [-30, 11.5], [-30, 11.1], [74, 11.1]], YEL);
    // skin joints & double-row rivet lines
    for (const z of frames) {
      line(z, 24, z, 4, .24, 1.9);
      g.fillStyle = 'rgba(42,48,58,.24)'; bg.fillStyle = '#bababa';
      for (let y = 5.5; y < 22.5; y += 0.65) for (const o of [-0.36, 0.36]) {
        g.beginPath(); g.arc(X(z + o), Y(y), 1.4, 0, 7); g.fill();
        bg.beginPath(); bg.arc(X(z + o), Y(y), 2.0, 0, 7); bg.fill();
      }
    }
    line(68, 9.2, -30, 9.2, .18); line(68, 16.4, -40, 16.4, .18);
    g.fillStyle = 'rgba(42,48,58,.22)'; bg.fillStyle = '#b4b4b4';
    for (let z = -38; z < 66; z += 0.9) for (const y of [9.5, 16.1]) {
      g.beginPath(); g.arc(X(z), Y(y), 1.3, 0, 7); g.fill();
      bg.beginPath(); bg.arc(X(z), Y(y), 1.8, 0, 7); bg.fill();
    }
    // cabin windows: small, rounded, closely spaced, with frame relief on bump
    const glass = (draw, a = '#2d3a48', b = '#5b7186', y0 = 14.6, y1 = 12.6) => {
      const gr = g.createLinearGradient(0, Y(y0), 0, Y(y1)); gr.addColorStop(0, a); gr.addColorStop(1, b); draw(g); g.fillStyle = gr; g.fill(); g.lineWidth = 3; g.strokeStyle = '#8f98a4'; g.stroke();
      bg.lineWidth = 5; bg.strokeStyle = '#d4d4d4'; draw(bg); bg.stroke(); bg.fillStyle = '#585858'; bg.fill();
      q.save(); q.scale(1 / F, 1 / F); q.beginPath(); q.rect(0, left ? 0 : H / 2, W, H / 2); q.clip(); draw(q); q.fillStyle = 'rgb(0,12,212)'; q.fill(); q.restore();
    };
    for (let z = 55; z > -36; z -= 3.7) glass(k => { k.beginPath(); k.roundRect(X(z) - .62 * s, Y(14.35), 1.24 * s, 1.75 * sy, .5 * s); });
    // doors: passenger door front left, service door front right, baggage aft
    const door = (z, w, y0, y1) => {
      g.strokeStyle = 'rgba(30,36,46,.72)'; g.lineWidth = 3.2; g.beginPath(); g.roundRect(X(z) - w / 2 * s, Y(y1), w * s, (y1 - y0) * sy, .6 * s); g.stroke();
      bg.strokeStyle = '#242424'; bg.lineWidth = 4.5; bg.beginPath(); bg.roundRect(X(z) - w / 2 * s, Y(y1), w * s, (y1 - y0) * sy, .6 * s); bg.stroke();
      g.fillStyle = '#8b929d'; g.fillRect(X(z) - .5 * s, Y((y0 + y1) / 2 - .6), 1 * s, .22 * sy);
    };
    door(60.5, 4.2, 7.6, 16.4); door(-30.5, 4.4, 8.6, 16.2);
    // flight deck: two front panes that meet at the centre post, one side pane
    for (const p of [
      [[75.4, 13.2, 0], [73.9, 24, 0], [68.9, 24, 0], [68.7, 16.4], [70.6, 13.9]],
      [[70.1, 13.8], [68.2, 16.5], [65.2, 16.5], [65.4, 14.0]],
    ]) glass(k => outline(k, X, Y, p), '#1d2732', '#4e6377', 17, 13.4);
    g.fillStyle = 'rgba(20,22,27,.42)'; g.fillRect(Math.min(X(77.2), X(76.9)), Y(24), .3 * s, 20 * sy);            // radome joint
    bg.fillStyle = '#282828'; bg.fillRect(Math.min(X(77.2), X(76.9)), Y(24), .45 * s, 20 * sy);
    // static port caution circle
    { const px = X(63.4), py = Y(10.8); g.strokeStyle = 'rgba(185,28,28,.72)'; g.lineWidth = 2.4; g.beginPath(); g.arc(px, py, 9, 0, 7); g.stroke(); g.fillStyle = '#181a1f'; g.beginPath(); g.arc(px, py, 2.8, 0, 7); g.fill(); }
    // writing
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK; g.font = `800 ${2.5 * sy}px Rajdhani, "Arial Narrow", sans-serif`; g.fillText('HANGAR-X', X(44), Y(17.0));
    g.font = `700 ${1.7 * sy}px Rajdhani, sans-serif`; g.fillStyle = '#ffffff'; g.fillText('HX400', X(-57.5), Y(16.2));
    g.fillStyle = INK; g.font = `600 ${1.1 * sy}px Rajdhani, sans-serif`; g.fillText('DASH 8 · Q400', X(45), Y(9.7));
    g.restore(); bg.restore();
  }
  return (skinCache = { map: texture(c, true), fin: texture(f, false), bump: texture(bC, false) });
}
const WX = 73, WZ0 = -8, WZ1 = 18;
function wingTextures() {
  if (wingCache) return wingCache;
  const W = 2048, H = 960, c = canvas(W, H), g = c.getContext('2d'), bC = canvas(W / 2, H / 2), bg = bC.getContext('2d'), f = canvas(W / 2, H / 2), q = f.getContext('2d');
  const s = W / (2 * WX), sz = H / 2 / (WZ1 - WZ0);
  g.fillStyle = '#f1f2f5'; g.fillRect(0, 0, W, H); bg.fillStyle = '#808080'; bg.fillRect(0, 0, bC.width, bC.height); q.fillStyle = 'rgb(0,70,12)'; q.fillRect(0, 0, f.width, f.height);
  for (const top of [true, false]) {
    const X = x => (top ? WX - x : x + WX) * s, Y = z => (top ? 0 : H / 2) + (WZ1 - z) * sz;
    const at = (sx, sp, k) => [sx * sp, Q400.le(sp) - Q400.chord(sp) * k];
    const ln = (p0, p1, a = .28, w = 2) => {
      g.strokeStyle = `rgba(38,44,54,${a})`; g.lineWidth = w; g.beginPath(); g.moveTo(X(p0[0]), Y(p0[1])); g.lineTo(X(p1[0]), Y(p1[1])); g.stroke();
      bg.strokeStyle = '#363636'; bg.lineWidth = w * 1.4; bg.beginPath(); bg.moveTo(X(p0[0]), Y(p0[1])); bg.lineTo(X(p1[0]), Y(p1[1])); bg.stroke();
    };
    g.save(); g.beginPath(); g.rect(0, top ? 0 : H / 2, W, H / 2); g.clip();
    bg.save(); bg.scale(0.5, 0.5); bg.beginPath(); bg.rect(0, top ? 0 : H / 2, W, H / 2); bg.clip();
    q.save(); q.scale(0.5, 0.5); q.beginPath(); q.rect(0, top ? 0 : H / 2, W, H / 2); q.clip();
    if (!top) { g.fillStyle = '#dde1e7'; g.fillRect(0, H / 2, W, H / 2); }
    for (const sx of [-1, 1]) {
      // aluminum skin bays & trailing-edge dirt/oil wash
      const ribs = [8, 18, 26, 36, 46, 56, 66, 70];
      for (let i = 0; i < ribs.length - 1; i++) {
        const p0 = at(sx, ribs[i], 0.04), p1 = at(sx, ribs[i + 1], 0.98);
        g.fillStyle = i % 2 ? 'rgba(202,208,218,.07)' : 'rgba(255,255,255,.03)';
        g.fillRect(Math.min(X(p0[0]), X(p1[0])), Math.min(Y(p0[1]), Y(p1[1])), Math.abs(X(p1[0]) - X(p0[0])), Math.abs(Y(p1[1]) - Y(p0[1])));
        ln(at(sx, ribs[i], 0.03), at(sx, ribs[i], 0.99), .22, 1.5);
      }
      for (const k of [0.14, 0.34, 0.74]) { let p = at(sx, 8, k); for (let sp = 14; sp <= 70; sp += 6) { const n = at(sx, sp, k); ln(p, n, k > 0.7 ? .52 : .22, k > 0.7 ? 2.6 : 1.6); p = n; } }
      // rivets along spar lines
      g.fillStyle = 'rgba(42,48,58,.24)'; bg.fillStyle = '#bababa';
      for (let sp = 10; sp < 69; sp += 1.0) for (const k of [0.14, 0.34, 0.62]) {
        const p = at(sx, sp, k); g.beginPath(); g.arc(X(p[0]), Y(p[1]), 1.2, 0, 7); g.fill(); bg.beginPath(); bg.arc(X(p[0]), Y(p[1]), 1.7, 0, 7); bg.fill();
      }
      // flap-track grease streaks on the underside + turboprop soot behind nacelle
      if (!top) for (const sp of [22, 30, 38, 53]) {
        const p0 = at(sx, sp, 0.56), p1 = at(sx, sp, 0.98), w = sp === 22 ? 2.6 * s : 0.9 * s;
        const og = g.createLinearGradient(0, Y(p0[1]), 0, Y(p1[1]));
        og.addColorStop(0, sp === 22 ? 'rgba(32,26,20,.30)' : 'rgba(38,34,28,.22)'); og.addColorStop(1, 'rgba(32,26,20,0)');
        g.fillStyle = og; g.fillRect(X(p0[0]) - w, Math.min(Y(p0[1]), Y(p1[1])), w * 2, Math.abs(Y(p1[1]) - Y(p0[1])));
        q.fillStyle = 'rgba(0,152,2,.32)'; q.fillRect(X(p0[0]) - w, Math.min(Y(p0[1]), Y(p1[1])), w * 2, Math.abs(Y(p1[1]) - Y(p0[1])));
      } else {
        const fc = at(sx, 36, 0.24); g.fillStyle = '#c9ced6'; g.strokeStyle = 'rgba(30,34,42,.7)'; g.lineWidth = 2; g.beginPath(); g.ellipse(X(fc[0]), Y(fc[1]), .65 * s, .65 * sz, 0, 0, 7); g.fill(); g.stroke();
        g.fillStyle = '#b91c1c'; g.font = `700 ${1.1 * sz}px sans-serif`; g.textAlign = 'center'; g.fillText('JET-A', X(fc[0]), Y(fc[1] - 1.5));
        const ns = at(sx, 32, 0.68); g.strokeStyle = 'rgba(185,28,28,.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(ns[0] - 2.4), Y(ns[1])); g.lineTo(X(ns[0] + 2.4), Y(ns[1])); g.stroke(); g.fillText('NO STEP', X(ns[0]), Y(ns[1] - 1.3));
      }
      // yellow tip stripe band
      g.fillStyle = YEL; const t0 = at(sx, 66.8, 0.01), t1 = at(sx, 69.2, 0.99);
      g.fillRect(Math.min(X(t0[0]), X(t1[0])), Math.min(Y(t0[1]), Y(t1[1])), Math.abs(X(t1[0]) - X(t0[0])), Math.abs(Y(t1[1]) - Y(t0[1])));
    }
    if (!top) { g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${5.2 * sz}px Rajdhani, "Arial Narrow", sans-serif`; g.fillText('HX400', X(44), Y(Q400.le(44) - 6.8)); }
    g.restore(); bg.restore(); q.restore();
  }
  return (wingCache = { map: texture(c, true), bump: texture(bC, false), fin: texture(f, false) });
}
const sv = y => (y - Y0) / (Y1 - Y0) / 2, wv = z => (z - WZ0) / (WZ1 - WZ0) / 2;
const skinUV = geo => project(geo, x => (x > 0 ? (X, y, z) => [(Z1 - z) / (Z1 - Z0), .5 + sv(y)] : (X, y, z) => [(z - Z0) / (Z1 - Z0), sv(y)]));
const qWingUV = geo => project(geo, (x, ny) => (ny > 0 ? (X, y, z) => [(WX - X) / (2 * WX), .5 + wv(z)] : (X, y, z) => [(X + WX) / (2 * WX), wv(z)]));

// --------------------------------------------------------------- the model ---
export function buildQ400(opts = {}) {
  const M = newModel(), shell = !!opts.xray, Q = Q400;
  const see = shell ? { transparent: true, opacity: 0.22, depthWrite: false } : {};
  const coat = shell ? {} : { clearcoat: 0.68, clearcoatRoughness: 0.18, envMapIntensity: 1.05 };
  const sm = (color, r = 0.34, m = 0.06) => new THREE.MeshPhysicalMaterial({ color, roughness: r, metalness: m, ...coat, ...see });
  const tag = o => { o.userData.shell = true; if (shell) o.renderOrder = 2; return o; };
  const rod = (p, a, b, r, m, r2 = r) => { const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), o = add(p, new THREE.CylinderGeometry(r2, r, va.distanceTo(vb), 12), m); o.position.copy(va).add(vb).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.sub(va).normalize()); return o; };
  const piv = (p, ctrl, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); g.userData.ctrl = ctrl; p.add(g); return g; };
  const dark = () => mat(0x14171c, { r: 0.75 }), chrome = () => mat(0xc9ced6, { r: 0.2, m: 0.95 }), rubber = () => mat(COL.rubber, { r: 0.85 });
  const afWing = nacaAirfoil(0.13, 0.03, 0.4, 18), afTail = nacaAirfoil(0.10, 0, 0.35, 14);
  const { engineX: EX, axisY: AY, propZ: PZ } = Q;

  // ---- fuselage: round tube, drooped nose, tail swept up ----
  const fuse = M.part('Fuselage (foam-board tube, 13.5 cm)', 190), tex = bodyTextures(), wtex = wingTextures();
  const bodyM = new THREE.MeshPhysicalMaterial({ map: tex.map, roughnessMap: tex.fin, metalnessMap: tex.fin, bumpMap: tex.bump, bumpScale: 0.11, roughness: 1, metalness: 1, ...coat, ...see });
  const hull = [
    [80.0, 10.6, 0.35, 0.30, 0.35], [79.2, 10.7, 1.80, 1.45, 1.70], [77.0, 10.9, 3.35, 2.70, 3.20], [74.0, 11.2, 4.70, 4.10, 4.60],
    [71.0, 11.6, 5.60, 5.35, 5.50], [67.5, 12.0, 6.30, 6.45, 6.20], [63.0, 12.25, 6.68, 6.72, 6.65], [57.0, 12.3, 6.75, 6.75, 6.75],
    [40.0, 12.3, 6.75, 6.75, 6.75], [20.0, 12.3, 6.75, 6.75, 6.75], [0.0, 12.3, 6.75, 6.75, 6.75], [-20.0, 12.3, 6.75, 6.75, 6.75],
    [-32.0, 12.7, 6.55, 6.40, 6.35], [-45.0, 13.8, 5.70, 5.35, 5.25], [-58.0, 15.4, 4.35, 4.05, 3.95], [-70.0, 17.0, 2.85, 2.85, 2.65], [-79.0, 18.2, 1.45, 1.85, 1.55], [-84.0, 18.8, 0.40, 0.90, 0.70],
  ];
  tag(add(fuse, skinUV(loftRings(densifyStations(hull, 4).map(r => fuseRing(r, 44)))), bodyM));
  add(fuse, new THREE.BoxGeometry(0.28, 3.6, 0.3), mat(0xe9ebef, { r: 0.4 }), 0, 15.05, 72.55, -0.98, 0, 0);                              // windshield centre post
  tag(add(fuse, loftRings([[20, 1.2, .3], [17.6, 5.2, 1.9], [12, 6.7, 2.55], [2, 6.7, 2.5], [-6, 5.4, 1.7], [-12, 1.4, .3]].map(([z, w, h]) => fuseRing([z, 18.0, w, h, 1.2], 32))), sm(0xf4f5f7)));   // fairing over the wing
  tag(add(fuse, loftRings([[26, 1.4, .3], [21, 5.4, 1.3], [8, 6.2, 1.7], [-10, 6.0, 1.6], [-20, 1.6, .3]].map(([z, w, h]) => fuseRing([z, 6.9, w, .8, h], 32))), sm(0xd5d9df)));   // belly fairing
  rod(fuse, [0, 18.8, 44], [0, 20.6, 42.9], 0.22, mat(COL.white), 0.1); rod(fuse, [0, 5.7, 30], [0, 4.4, 29.2], 0.2, mat(COL.white), 0.1);   // aerials
  add(fuse, new THREE.SphereGeometry(0.4, 14, 10), mat(0xef4444, { r: 0.25, extra: { emissive: 0x7f1d1d } }), 0, 19.05, 28);

  // ---- wing ----
  const wing = M.part('Main wing (142 cm, 0.21 m², spar through the fuselage)', 150);
  const wingM = new THREE.MeshPhysicalMaterial({ map: wtex.map, roughnessMap: wtex.fin, metalnessMap: wtex.fin, bumpMap: wtex.bump, bumpScale: 0.085, roughness: 1, metalness: 1, ...coat, ...see });
  const st = s => [s, Q.y(s), Q.le(s), Q.chord(s), 0, afWing];
  const stations = [0, 13, 26, 41, 56, 69].map(st).concat([[70.4, Q.y(70.4) + .05, Q.le(70) - .9, Q.chord(70) * .84, 0, afWing], [71, Q.y(71) + .1, Q.le(71) - 2.4, Q.chord(71) * .5, 0, afWing]]);
  for (const sx of [-1, 1]) {
    tag(add(wing, qWingUV(wingHalfGeo(stations, sx, true)), wingM));
    add(wing, wingHalfGeo([[0, .02, 0, 0, 0, afWing]].map(() => [27.5, Q.y(27.5) + .03, Q.le(27.5) + .06, 1.5, 0, afTail]).concat([[68.5, Q.y(68.5) + .03, Q.le(68.5) + .05, 1.0, 0, afTail]]), sx, true), mat(0x23262c, { r: 0.7 }));   // de-icing boot
    // flaps (fixed, drawn), aileron (moves)
    for (const [a, b] of [[8.2, 18.2], [26.0, 45.5]]) add(wing, wingHalfGeo([a, b].map(s => [s, Q.y(s) + .02, Q.le(s) - Q.chord(s) * .755, Q.chord(s) * .255, 0, afTail]), sx, true), mat(0xdfe2e8, { r: 0.42 }));
    const s0 = 47, s1 = 68.2, zh = Q.le(57.6) - Q.chord(57.6) * .745, yh = Q.y(57.6), ail = piv(wing, sx > 0 ? 'ailL' : 'ailR', sx * 57.6, yh, zh);
    add(ail, wingHalfGeo([s0, s1].map(s => [s, Q.y(s) + .03, Q.le(s) - Q.chord(s) * .745, Q.chord(s) * .27, 0, afTail]), sx, true), mat(COL.yellow, { r: 0.36 }), -sx * 57.6, -yh, -zh);
    for (const s of [30, 38, 53]) add(wing, new THREE.CapsuleGeometry(0.42, 4.4, 4, 10), mat(0xe2e5ea, { r: 0.4 }), sx * s, Q.y(s) - .38, Q.le(s) - Q.chord(s) * .82, Math.PI / 2, 0, 0);   // flap track fairings
    add(wing, new THREE.SphereGeometry(0.36, 10, 8), mat(sx > 0 ? 0xef4444 : 0x22c55e, { extra: { emissive: sx > 0 ? 0x991b1b : 0x15803d } }), sx * 70.6, Q.y(70.6) + .1, Q.le(70.6) - 1.4);
  }
  const spar = M.part('Wing spar (tube through both halves)', 45);
  { const sz = Q.zLE - Q.rootC * .3, sy = s => Q.y(s) + .35, sc = mat(0x1c1f24, { r: 0.35, m: 0.3 }); rod(spar, [-26, sy(0), sz], [26, sy(0), sz], 0.5, sc); for (const k of [-1, 1]) rod(spar, [k * 26, sy(26), sz], [k * 50, sy(50), sz], 0.4, sc); }

  // ---- engines: nacelle under the wing, motor, propeller, the main leg in its back half ----
  for (const sx of [1, -1]) {
    const L = sx > 0, side = L ? 'left' : 'right', X = sx * EX;
    const nac = M.part(`Nacelle, ${side} (plywood firewall, foam sides)`, 22);
    const ring = ([z, y, w, t, b, e = 2.3]) => fuseRing([z, y, w, t, b, e, e], 32).map(([x, yy, zz]) => [x + X, yy, zz]);
    tag(add(nac, loftRings(densifyStations([[26.2, AY, 2.05, 1.9, 2.1, 2], [25.2, AY, 2.75, 2.35, 3.0, 2.2], [22, AY, 3.1, 2.6, 3.9, 2.4], [15, AY, 3.2, 2.5, 4.2, 2.5], [6, AY - .1, 3.15, 2.1, 4.1, 2.5], [-3, AY - .2, 2.85, 1.7, 3.7, 2.4], [-11, AY + .1, 2.2, 1.3, 2.6, 2.2], [-18, AY + .6, .9, .7, .9, 2]], 4).map(ring)), sm(0xf1f2f5)));
    tag(add(nac, loftRings([[21.8, .08], [17, .1], [10, .1], [4, .06]].map(([z, d]) => ring([z, AY - 2.3, 3.24 + d, .32, .32, 3.5]))), mat(COL.yellow, { r: 0.35, extra: see })));      // livery stripe
    add(nac, new THREE.SphereGeometry(1, 18, 12), dark(), X, AY - 2.5, 25.05).scale.set(1.35, .62, .5);                                                                          // chin intake
    rod(nac, [X + sx * 3.0, AY - .2, 4], [X + sx * 3.7, AY + .1, 1.2], 0.62, mat(0x6f6257, { r: 0.45, m: 0.8 }));                                                                   // exhaust
    const fw = M.part(`Firewall, ${side} (3 mm plywood)`, 8);
    piece(add(fw, new THREE.BoxGeometry(4.6, 4.6, 0.3), mat(0xc8a26a, { r: 0.8 }), X, AY - .3, 21.2), 'Firewall: motor screws on here');
    const mot = M.part(`Motor, ${side} (A2212 1000 KV)`, 56);
    piece(add(mot, new THREE.CylinderGeometry(1.4, 1.4, 1.1, 30), mat(0x8a5a2a, { r: 0.5, m: 0.6 }), X, AY, 22.4, Math.PI / 2, 0, 0), 'Windings');
    piece(add(mot, new THREE.CylinderGeometry(1.42, 1.42, 1.6, 34), mat(COL.metal, { r: 0.25, m: 0.9 }), X, AY, 23.6, Math.PI / 2, 0, 0), 'Motor bell');
    piece(add(mot, new THREE.CylinderGeometry(0.25, 0.25, 3.6, 12), mat(COL.metal, { r: 0.2, m: 1 }), X, AY, 25.6, Math.PI / 2, 0, 0), 'Shaft with prop adapter');
    const esc = M.part(`ESC 30 A, ${side} (${L ? 'GPIO 27' : 'GPIO 19'}, red wire out)`, 25);
    piece(add(esc, new THREE.BoxGeometry(2.5, 0.9, 4.6), mat(0x2b5fc0, { r: 0.35 }), X, AY - 2.4, 15.5), 'ESC: battery side to the back, motor side to the front');
    for (const k of [-1, 0, 1]) add(esc, new THREE.CylinderGeometry(0.13, 0.13, 4, 8), dark(), X + k * .55, AY - 1.8, 19.6, Math.PI / 2 - .3, 0, 0);
    // propeller: six curved blades like the real one (fly with a 2-blade 10x4.5)
    const pr = M.part(`Propeller, ${side} (${L ? 'clockwise' : 'counter-clockwise'} from behind)`, 14);
    add(pr, ogiveSpinnerGeo(1.95, 4.2), mat(0xe8eaee, { r: 0.2, m: 0.35 }), X, AY, 26.3);
    const hub = new THREE.Group(); hub.position.set(X, AY, PZ); hub.userData.ctrl = L ? 'prop' : 'propR'; pr.add(hub);
    const bl = buildPropBladeGeo(Q.propR, 1.75, 44, 18, 0.10, 0.90), tip = buildPropBladeGeo(Q.propR, 1.75, 44, 18, 0.89, 1.0);
    if (!L) for (const gg of [bl, tip]) { gg.scale(-1, 1, 1); const ix = gg.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } gg.computeVertexNormals(); }
    for (let k = 0; k < 6; k++) { const b = add(hub, bl, mat(0x23272e, { r: 0.35, m: 0.2 }), 0, 0, 0, 0, 0, k * Math.PI / 3); add(b, tip, mat(COL.yellow, { r: 0.3 }), 0, 0, 0); }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(Q.propR, 56), new THREE.MeshBasicMaterial({ color: 0xcfd6e0, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
    disc.position.set(X, AY, PZ); disc.visible = false; disc.userData.ctrl = L ? 'propDisc' : 'propDiscR'; pr.add(disc);
    const lab = textSprite(L ? '▲ inner blades go down' : 'inner blades go down ▲', { fg: YEL, w: 420, font: 'bold 38px Rajdhani, sans-serif' }); lab.position.set(X, AY + 16.5, PZ); lab.scale.set(17, 3.4, 1); lab.userData.helper = true; M.root.add(lab);
    // main leg: long, out of the nacelle's back half, two wheels
    const leg = M.part(`Main gear, ${side} (3 mm wire + 2 wheels)`, 30);
    rod(leg, [X, AY - 3.2, 3.2], [X, 3.0, 4.6], 0.42, chrome()); rod(leg, [X, AY - 3.4, -4.6], [X, 7.4, 4.0], 0.26, mat(COL.white, { r: 0.35 })); rod(leg, [X, AY - 4, 3.3], [X, 9.6, 3.9], 0.62, mat(COL.white, { r: 0.35 }));
    rod(leg, [X - 1.7, 2.45, 4.7], [X + 1.7, 2.45, 4.7], 0.3, chrome());
    for (const k of [-1, 1]) { add(leg, new THREE.TorusGeometry(1.7, 0.75, 14, 28), rubber(), X + k * 1.55, 2.45, 4.7, 0, Math.PI / 2, 0); add(leg, new THREE.CylinderGeometry(1.15, 1.15, 0.9, 20), chrome(), X + k * 1.55, 2.45, 4.7, 0, 0, Math.PI / 2); }
    for (const k of [-1, 1]) { const d = add(leg, slab(roundedRect(3.4, 10.5, .5), 0.16), mat(0xe9ebef, { r: 0.4 }), X + k * 3.0, AY - 5.6, -1.2); d.rotation.set(0, 0, k * -1.35); }   // gear doors, open
  }

  // ---- nose gear (steers with the rudder) ----
  const ng = M.part('Nose gear (steers with the rudder)', 24), nz = 65.5, np = piv(ng, 'nose', 0, 5.8, nz);
  rod(np, [0, .8, 0], [0, -3.9, .5], 0.4, chrome()); rod(np, [0, .9, 0], [0, -1.6, .2], 0.6, mat(COL.white, { r: 0.35 }));
  for (const k of [-1, 1]) { add(np, new THREE.TorusGeometry(1.15, 0.5, 12, 24), rubber(), k * .95, -4.15, .55, 0, Math.PI / 2, 0); add(np, new THREE.CylinderGeometry(0.75, 0.75, 0.6, 16), chrome(), k * .95, -4.15, .55, 0, 0, Math.PI / 2); }
  for (const k of [-1, 1]) add(ng, new THREE.BoxGeometry(0.16, 2.4, 6), mat(0xe9ebef, { r: 0.4 }), k * 2.1, 4.9, nz - .5, 0, 0, k * .22);
  add(ng, new THREE.SphereGeometry(0.42, 12, 8), mat(0xfff7dd, { r: 0.1, extra: { emissive: 0x554a20 } }), 0, 3.6, nz + .9);

  // ---- tail: swept fin with a long root, T-tail on top ----
  const tail = M.part('T-tail (fin, rudder, stabilizer, elevator)', 55), TY = Q.tailY, blackM = () => sm(0x1a1c20, 0.32);
  tag(add(tail, vertFinGeo([[17.6, -38, -74], [19.8, -50.5, -76.2], [22.5, -57.2, -77], [40.6, -69.8, -80.2]], afTail), blackM()));
  tag(add(tail, vertFinGeo([[27, -60.1, -78.3], [31, -62.9, -78.7]], nacaAirfoil(0.112, 0, .35, 14)), mat(COL.yellow, { r: 0.32, extra: see })));
  const rud = piv(tail, 'rud', 0, 30, -77);
  tag(add(rud, vertFinGeo([[21.4, -76.4, -82.2], [40.2, -79.8, -84]], afTail), sm(0x26292f, 0.4), 0, -30, 77));
  tag(add(tail, loftRings(densifyStations([[-66.5, .2], [-69, 1.15], [-74, 1.35], [-80, 1.1], [-86.5, .15]], 3).reverse().map(([z, r]) => fuseRing([z, TY, r, r * .95, r * .95], 20)), { flip: true }), sm(0xf4f5f7)));   // bullet
  tag(add(tail, horizTailGeo(46, 8.4, 5.6, 2.0, -71.2, TY, afTail), sm(0xf1f2f5)));
  const ele = piv(tail, 'ele', 0, TY, -78.2);
  for (const sx of [-1, 1]) add(ele, horizTailGeo(20.5, 3.2, 2.5, .3, -78.0, TY, afTail), mat(COL.yellow, { r: 0.36 }), sx * 12, -TY, 78.2);

  // ---- inside: battery forward, power, flight controller at the balance point ----
  const BZ = 26;   // battery middle, 54 cm from the nose: the whole plane then balances at 27 %
  const bat = M.part('Battery 3S 3300 mAh (slides to set the balance)', 280);
  add(bat, slab(roundedRect(4.4, 13.5, 0.5), 2.9, 0.15), mat(COL.yellow, { r: 0.45 }), 0, 8.4, BZ);
  const bl = decal('3S 3300', 4, 2.8, { fg: '#16171b', font: 'bold 110px Rajdhani, sans-serif' }); bl.position.set(0, 11.42, BZ); bat.add(bl);
  const pw = M.part('Power module 5.3 V / 3 A (feeds the electronics and servos)', 20);
  piece(add(pw, new THREE.BoxGeometry(2.4, 0.9, 3.4), mat(COL.pcbBlue, { r: 0.4 }), 0, 8.6, -9), 'Power module');
  piece(add(pw, new THREE.BoxGeometry(1.6, 0.9, 1.6), mat(COL.yellow, { r: 0.5 }), 0, 12.2, 18), 'XT60');
  const yh = M.part('Battery wires to both ESCs (Y-cable)', 30);
  for (const sx of [-1, 1]) for (const k of [0, 1]) { const cv = new THREE.CatmullRomCurve3([[k * .5 - .25, 12.2, 16.2], [sx * 2.5 + k * .4, 14.5, 13], [sx * 6, 18.4, 9 + k * .6], [sx * 16, 19.1, 9 + k * .6], [sx * EX, AY - 1.6, 11.8 + k * .5]].map(p => new THREE.Vector3(...p))); add(yh, new THREE.TubeGeometry(cv, 40, 0.17, 7), mat(k ? COL.black : COL.red, { r: 0.6 })); }
  for (const k of [0, 1]) add(pw, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[k * .5 - .25, 12.4, 16.2], [3.6 + k * .3, 13.4, 10], [3.6 + k * .3, 12.6, -2], [k * .5 - .25, 9, -7.4]].map(p => new THREE.Vector3(...p))), 30, 0.12, 7), mat(k ? COL.black : COL.red, { r: 0.6 }));
  const srv = M.part('5 × Micro servos 9 g (2 aileron, elevator, rudder, nose wheel)', 45), blue = () => mat(0x2563eb, { r: 0.45 });
  for (const sx of [-1, 1]) piece(add(srv, new THREE.BoxGeometry(2.3, 0.9, 2.2), blue(), sx * 57, Q.y(57) + .12, Q.le(57) - 4.6), 'Aileron servo (GPIO 25, both on a Y-cable)');
  piece(add(srv, new THREE.BoxGeometry(1.1, 2.3, 2.2), blue(), 1.3, 16.9, -57), 'Elevator servo, in the tail cone: a pushrod runs up inside the fin (GPIO 26)');
  piece(add(srv, new THREE.BoxGeometry(1.2, 2.2, 2.3), blue(), -1.3, 16.9, -57), 'Rudder servo (GPIO 23)');
  piece(add(srv, new THREE.BoxGeometry(1.2, 2.2, 2.3), blue(), 1.9, 8.2, 61.5), 'Nose wheel servo (GPIO 23 too, on a Y-cable)');
  rod(srv, [0.9, 18, -58.5], [0, 40.4, -75.6], 0.09, chrome());   // elevator pushrod inside the fin
  if (opts.boards) {
    const B = opts.boards;
    mountPart(M, 'Flight controller board (ESP32, IMU, barometer, buzzer, light)', 55, B.fc, 0, 8.0, 10);
    mountPart(M, 'Receiver board (Arduino Nano)', 30, B.rx, 0, 8.0, 0.5);
    mountPart(M, 'Radio (nRF24 PA+LNA + adapter)', 22, B.radio, 0, 8.0, -14);
  } else {
    const fc = M.part('Flight controller: ESP32 on perfboard (plane-new fc, twin = 1)', 18);
    piece(add(fc, new THREE.BoxGeometry(6.2, 0.16, 8), mat(0x3d5a3a, { r: 0.6 }), 0, 9.0, 10), 'Perfboard'); piece(add(fc, new THREE.BoxGeometry(2.8, 0.3, 5.2), mat(COL.pcbBlack, { r: 0.5 }), 0, 9.4, 10), 'ESP32 DevKit board');
    piece(add(fc, new THREE.BoxGeometry(1.6, 0.12, 2.1), mat(COL.pcbBlue, { r: 0.4 }), 2.2, 9.2, 12), 'IMU');
    const rx = M.part('Receiver (same as every aircraft): Arduino Nano + nRF24', 12);
    piece(add(rx, new THREE.BoxGeometry(1.8, 0.2, 4.4), mat(0x2675bd, { r: 0.4 }), -1.2, 9.0, 1), 'Arduino Nano board'); piece(add(rx, new THREE.BoxGeometry(1.6, 0.2, 3), mat(0x28593d, { r: 0.45 }), 1.2, 9.0, 1), 'nRF24L01+ radio');
  }
  const gps = M.part('GPS NEO-6M (under the top skin, sees the sky)', 12);
  gps.userData.explode = { dir: [0, 1, 0], mul: 1.2 };
  piece(add(gps, new THREE.BoxGeometry(2.6, 0.5, 2.6), mat(0x1b1d22, { r: 0.6 }), 0, 17.4, -7), 'GPS module'); piece(add(gps, new THREE.BoxGeometry(1.8, 0.25, 1.8), mat(0xc8a24a, { r: 0.35, m: 0.6 }), 0, 17.8, -7), 'Ceramic antenna');

  for (const [t, x, y, z, col] of [['AIL (GPIO 25)', -56, 28, -2, YEL], ['AIL (GPIO 25)', 56, 28, -2, YEL], ['ELE (26)', 0, TY + 4.2, -76, YEL], ['RUD (23)', 0, 31, -90, YEL],
    ['LEFT ESC (27)', EX, 8.5, 30, '#ffffff'], ['RIGHT ESC (19)', -EX, 8.5, 30, '#ffffff'], ['BALANCE 27 %', 0, 32, 10, '#ffffff']]) {
    const sp = textSprite(t, { fg: col, w: 340, font: 'bold 42px Rajdhani, sans-serif' }); sp.position.set(x, y, z); sp.scale.set(17, 5.1, 1); sp.userData.helper = true; M.root.add(sp);
  }
  return M;
}

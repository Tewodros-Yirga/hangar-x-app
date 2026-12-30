// airliners-3d.js — Sculpted 3D Dash 8 Q400, A350/787-class widebody jet, and interactive cutaway turbine
// for the Aircraft Lab (project-engine.html). Reuses quad-model.js lofting & airfoil helpers so every wing,
// fuselage, nacelle, fin, spinner, and propeller blade is true 3D airfoil geometry with painted skins.
import * as THREE from 'three';
import { nacaAirfoil, loftRings, densifyStations, fuseRing, ogiveSpinnerGeo, buildPropBladeGeo, wingHalfGeo, horizTailGeo, vertFinGeo } from './quad-model.js';
import { project, canvas, texture, outline } from './plane-skin.js';
import { $, ALU, D2R, DARK, FUEL, STEEL, V, YEL, mat, mesh, press, rod, slide, stage, toggle, whenNear, wire } from './lab3d.js';

const mCoat = (color, r = 0.28, m = 0.08, x = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: r, metalness: m, clearcoat: 0.7, clearcoatRoughness: 0.16, ...x });
const mMetal = (color = ALU, r = 0.24, m = 0.88, x = {}) => mat(color, { r, m, x });
const mTire = () => mat(0x1e2128, { r: 0.88, m: 0.02 });
const mFuel = () => mat(FUEL, { r: 0.25, m: 0.1, x: { transparent: true, opacity: 0.82 } });
const mGlass = () => new THREE.MeshPhysicalMaterial({ color: 0x263a4f, roughness: 0.06, metalness: 0.2, clearcoat: 1, transparent: true, opacity: 0.88 });
const mWingBox = () => mat(0xdca93d, { r: 0.42, m: 0.55 });
const mHot = () => mat(0xc2541c, { r: 0.35, m: 0.78 });
const mFlame = () => mat(0xff9224, { r: 0.25, m: 0.1, x: { emissive: 0xff5a00, emissiveIntensity: 1.5, transparent: true, opacity: 0.92 } });

const piv = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
const addMesh = (g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
const wheelPair = (g, x, y, z, r, tube, gap) => {
  for (const s of [-1, 1]) {
    addMesh(g, new THREE.TorusGeometry(r, tube, 12, 24), mTire(), x + s * gap, y, z, 0, Math.PI / 2, 0);
    addMesh(g, new THREE.CylinderGeometry(r * 0.68, r * 0.68, tube * 1.4, 18), mMetal(0xd4d9e0, 0.22, 0.92), x + s * gap, y, z, 0, 0, Math.PI / 2);
  }
  rod(g, V(x - gap - 0.1, y, z), V(x + gap + 0.1, y, z), tube * 0.42, mMetal(STEEL, 0.25, 0.9));
};

// Procedural livery skins (side-projected onto lofted fuselages for crisp windows, doors, rivets & seams)
function airlinerSkin(kind) {
  const isJet = kind === 'jet';
  const Z0 = isJet ? -58 : -64, Z1 = isJet ? 60 : 62, Y0 = 6, Y1 = 26;
  const W = 2048, H = 768, c = canvas(W, H), g = c.getContext('2d');
  const f = canvas(W / 2, H / 2), q = f.getContext('2d');
  const bC = canvas(W / 2, H / 2), bg = bC.getContext('2d');
  g.fillStyle = '#f3f5f8'; g.fillRect(0, 0, W, H);
  q.fillStyle = 'rgb(0,68,14)'; q.fillRect(0, 0, f.width, f.height);
  bg.fillStyle = '#808080'; bg.fillRect(0, 0, bC.width, bC.height);

  for (const left of [true, false]) {
    const s = W / (Z1 - Z0), X = z => (left ? Z1 - z : z - Z0) * s, sy = H / 2 / (Y1 - Y0), Y = y => (left ? 0 : H / 2) + (Y1 - y) * sy;
    g.save(); g.beginPath(); g.rect(0, left ? 0 : H / 2, W, H / 2); g.clip();
    q.save(); q.scale(0.5, 0.5); q.beginPath(); q.rect(0, left ? 0 : H / 2, W, H / 2); q.clip();
    bg.save(); bg.scale(0.5, 0.5); bg.beginPath(); bg.rect(0, left ? 0 : H / 2, W, H / 2); bg.clip();

    // Belly tint & livery sweep
    g.fillStyle = isJet ? '#d7dce3' : '#cfd4dc';
    g.fillRect(0, Y(isJet ? 12.2 : 11.4), W, Y(Y0) - Y(isJet ? 12.2 : 11.4));
    // Gold/navy cheatline along window line
    g.fillStyle = isJet ? '#0f172a' : '#181b21';
    g.beginPath(); g.moveTo(X(-16), Y(6)); g.bezierCurveTo(X(-26), Y(10), X(-34), Y(16), X(-40), Y(26));
    g.lineTo(X(Z0), Y(26)); g.lineTo(X(Z0), Y(6)); g.closePath(); g.fill();
    g.fillStyle = '#f1ab15';
    g.beginPath(); g.moveTo(X(-13.5), Y(6)); g.bezierCurveTo(X(-23.5), Y(10), X(-31.5), Y(16), X(-37.5), Y(26));
    g.lineTo(X(-40.5), Y(26)); g.bezierCurveTo(X(-34.5), Y(16), X(-26.5), Y(10), X(-16.5), Y(6)); g.closePath(); g.fill();
    g.fillRect(Math.min(X(50), X(-24)), Y(isJet ? 15.0 : 14.2), Math.abs(X(50) - X(-24)), 0.45 * sy);

    // Panel joints & rivets
    for (let z = Z0 + 10; z < Z1 - 8; z += 11) {
      g.strokeStyle = 'rgba(38,44,54,.22)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(X(z), Y(26)); g.lineTo(X(z), Y(6)); g.stroke();
      bg.strokeStyle = '#383838'; bg.lineWidth = 2.6; bg.beginPath(); bg.moveTo(X(z), Y(26)); bg.lineTo(X(z), Y(6)); bg.stroke();
      if (!isJet) {
        g.fillStyle = 'rgba(42,48,58,.24)'; bg.fillStyle = '#b8b8b8';
        for (let y = 7.5; y < 24.5; y += 1.0) { g.beginPath(); g.arc(X(z + 0.4), Y(y), 1.1, 0, 7); g.fill(); bg.beginPath(); bg.arc(X(z + 0.4), Y(y), 1.8, 0, 7); bg.fill(); }
      }
    }

    // Passenger windows
    const glassDraw = (draw, a = '#1e2c3a', b = '#58728c') => {
      const gr = g.createLinearGradient(0, Y(19), 0, Y(15)); gr.addColorStop(0, a); gr.addColorStop(1, b);
      draw(g); g.fillStyle = gr; g.fill(); g.lineWidth = 2; g.strokeStyle = '#7b8491'; g.stroke();
      bg.lineWidth = 3; bg.strokeStyle = '#d4d4d4'; draw(bg); bg.stroke(); bg.fillStyle = '#5a5a5a'; bg.fill();
      draw(q); q.fillStyle = 'rgb(0,12,215)'; q.fill();
    };
    const wz0 = isJet ? 40 : 41, wz1 = isJet ? -28 : -24, step = isJet ? 2.6 : 3.2;
    const wy = isJet ? 17.6 : 16.9, wh = isJet ? 1.85 : 1.55, ww = isJet ? 1.1 : 1.05;
    for (let z = wz0; z > wz1; z -= step) {
      if (isJet && (Math.abs(z - 16) < 2.2 || Math.abs(z + 10) < 2.2)) continue; // doors
      glassDraw(k => { k.beginPath(); k.roundRect(X(z) - ww / 2 * s, Y(wy), ww * s, wh * sy, 0.45 * s); });
    }

    // Cabin doors
    const doors = isJet ? [43.5, 16, -10, -31] : [45, -24];
    for (const dz of doors) {
      g.strokeStyle = 'rgba(30,36,46,.65)'; g.lineWidth = 2.4;
      g.beginPath(); g.roundRect(X(dz) - 1.6 * s, Y(18.6), 3.2 * s, 6.2 * sy, 0.5 * s); g.stroke();
      bg.strokeStyle = '#242424'; bg.lineWidth = 3.2;
      bg.beginPath(); bg.roundRect(X(dz) - 1.6 * s, Y(18.6), 3.2 * s, 6.2 * sy, 0.5 * s); bg.stroke();
    }

    // Flight deck windows (A350/787 signature wraparound dark raccoon mask vs Q400 angular panes)
    if (isJet) {
      glassDraw(k => outline(k, X, Y, [[53.8, 15.8, 0], [52.0, 22.8, 0], [46.5, 22.8, 0], [44.8, 16.2]]), '#0b1018', '#2a3e54');
      g.strokeStyle = '#090c12'; g.lineWidth = 10; outline(g, X, Y, [[53.8, 15.8, 0], [52.0, 22.8, 0], [46.5, 22.8, 0], [44.8, 16.2]]); g.stroke();
    } else {
      for (const p of [
        [[56.8, 15.6, 0], [55.2, 23.8, 0], [51.0, 23.8, 0], [50.6, 18.2], [52.2, 16.0]],
        [[51.8, 16.0], [50.2, 18.3], [47.4, 18.3], [47.6, 16.1]],
      ]) glassDraw(k => outline(k, X, Y, p), '#182430', '#486078');
    }

    // Radome seam + branding
    g.strokeStyle = 'rgba(20,24,30,.45)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(X(isJet ? 55.2 : 57.5), Y(26)); g.lineTo(X(isJet ? 55.2 : 57.5), Y(6)); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = isJet ? '#0f172a' : '#181b21';
    g.font = `800 ${2.1 * sy}px Rajdhani, "Arial Narrow", sans-serif`;
    g.fillText(isJet ? 'HANGAR-X · WIDEBODY' : 'HANGAR-X', X(isJet ? 28 : 30), Y(isJet ? 20.6 : 19.6));
    g.fillStyle = '#ffffff'; g.font = `700 ${1.55 * sy}px Rajdhani, sans-serif`;
    g.fillText(isJet ? 'HX350' : 'HX400', X(isJet ? -42 : -44), Y(18.5));
    g.restore(); q.restore(); bg.restore();
  }
  const skinUV = geo => project(geo, x => (x > 0
    ? (_, y, z) => [(Z1 - z) / (Z1 - Z0), 0.5 + (y - Y0) / (Y1 - Y0) / 2]
    : (_, y, z) => [(z - Z0) / (Z1 - Z0), (y - Y0) / (Y1 - Y0) / 2]));
  return { map: texture(c, true), fin: texture(f, false), bump: texture(bC, false), uv: skinUV };
}

// ------------------------------------------------------- 1) Dash 8 Q400 ---
export function buildQ400() {
  const mk = () => new THREE.Group();
  const body = mk(), wing = mk(), bones = mk(), tank = mk(), engine = mk(), prop = mk(), fire = mk(), cabin = mk(), lines = mk(), tail = mk(), gear = mk();
  const skin = airlinerSkin('q400');
  const bodyM = new THREE.MeshPhysicalMaterial({ map: skin.map, roughnessMap: skin.fin, metalnessMap: skin.fin, bumpMap: skin.bump, bumpScale: 0.1, roughness: 1, metalness: 1, clearcoat: 0.68, clearcoatRoughness: 0.16 });
  const afWing = nacaAirfoil(0.13, 0.03, 0.4, 18), afTail = nacaAirfoil(0.10, 0, 0.35, 14);
  const Y0 = 15.0, WY = 20.2, EX = 18.0, AY = 19.0, PZ = 21.8, TY = 39.2;
  const chord = s => s <= 21 ? 15.2 : 15.2 - (s - 21) / 37 * 7.2;
  const le = s => 12.2 - 0.3 * (15.2 - chord(s));
  const yAt = s => WY + Math.max(0, s - 21) * Math.tan(2.5 * D2R);

  // Lofted pressurized fuselage barrel + fairings
  const hull = [
    [60.0, 12.8, 0.4, 0.35, 0.4], [58.8, 13.0, 2.2, 1.8, 2.1], [56.2, 13.4, 3.8, 3.4, 3.6], [52.8, 14.0, 5.1, 4.9, 4.9],
    [48.5, 14.7, 5.9, 5.8, 5.7], [42.0, Y0, 6.2, 6.2, 6.1], [20.0, Y0, 6.2, 6.2, 6.1], [0.0, Y0, 6.2, 6.2, 6.1],
    [-20.0, Y0, 6.2, 6.2, 6.1], [-28.0, 15.4, 5.9, 5.7, 5.6], [-39.0, 16.5, 5.0, 4.8, 4.6], [-49.0, 17.8, 3.6, 3.5, 3.3],
    [-57.5, 19.0, 2.1, 2.2, 1.9], [-62.5, 19.6, 0.6, 1.1, 0.9],
  ];
  addMesh(body, skin.uv(loftRings(densifyStations(hull, 4).map(r => fuseRing(r, 40)))), bodyM);
  addMesh(body, loftRings([[18, 1.0, 0.3], [14, 5.0, 1.8], [8, 6.2, 2.2], [-2, 6.2, 2.1], [-9, 4.8, 1.5], [-14, 1.2, 0.3]].map(([z, w, h]) => fuseRing([z, 19.8, w, h, 1.1], 28))), mCoat(0xf3f5f8));
  addMesh(body, loftRings([[22, 1.2, 0.3], [16, 4.8, 1.1], [6, 5.6, 1.4], [-8, 5.4, 1.3], [-18, 1.4, 0.3]].map(([z, w, h]) => fuseRing([z, 9.6, w, 0.7, h], 28))), mCoat(0xd3d8df));
  addMesh(body, new THREE.BoxGeometry(0.28, 3.2, 0.3), mCoat(0xe8ebf0), 0, 17.6, 54.0, -0.92, 0, 0); // windshield center post
  rod(body, V(0, 21.2, 30), V(0, 23.0, 29), 0.22, mCoat(0xf3f5f8), 0.1);
  addMesh(body, new THREE.SphereGeometry(0.45, 12, 10), mat(0xef4444, { x: { emissive: 0xaa1111, emissiveIntensity: 0.9 } }), 0, 21.4, 16);

  // High straight cambered airfoil wings + de-icing boots + flap tracks + moving controls
  const st = s => [s, yAt(s), le(s), chord(s), 0, afWing];
  const stations = [0, 11, 21, 34, 46, 56.5].map(st).concat([[58, yAt(58) + 0.08, le(56.5) - 1.4, chord(56.5) * 0.65, 0, afWing]]);
  const ailL = piv(wing, 48, yAt(48), le(48) - chord(48) * 0.74), ailR = piv(wing, -48, yAt(48), le(48) - chord(48) * 0.74);
  const flapL = piv(wing, 26, yAt(26), le(26) - chord(26) * 0.76), flapR = piv(wing, -26, yAt(26), le(26) - chord(26) * 0.76);
  for (const sx of [-1, 1]) {
    addMesh(wing, wingHalfGeo(stations, sx, true), mCoat(0xf0f2f6, 0.3));
    addMesh(wing, wingHalfGeo([[22.5, yAt(22.5) + 0.02, le(22.5) + 0.06, 1.3, 0, afTail], [55.5, yAt(55.5) + 0.02, le(55.5) + 0.05, 0.9, 0, afTail]], sx, true), mat(0x23262d, { r: 0.7 })); // de-ice boot
    for (const s of [25, 32, 42]) addMesh(wing, new THREE.CapsuleGeometry(0.38, 3.8, 4, 10), mCoat(0xe2e5ea), sx * s, yAt(s) - 0.36, le(s) - chord(s) * 0.84, Math.PI / 2);
    const fl = sx > 0 ? flapL : flapR, al = sx > 0 ? ailL : ailR;
    addMesh(fl, wingHalfGeo([[21.5, yAt(21.5) + 0.02, le(21.5) - chord(21.5) * 0.76, chord(21.5) * 0.25, 0, afTail], [38.5, yAt(38.5) + 0.02, le(38.5) - chord(38.5) * 0.76, chord(38.5) * 0.25, 0, afTail]], sx, true), mCoat(0xdfe3ea), -sx * 26, -yAt(26), -(le(26) - chord(26) * 0.76));
    addMesh(al, wingHalfGeo([[39.5, yAt(39.5) + 0.02, le(39.5) - chord(39.5) * 0.74, chord(39.5) * 0.27, 0, afTail], [56, yAt(56) + 0.02, le(56) - chord(56) * 0.74, chord(56) * 0.27, 0, afTail]], sx, true), mCoat(YEL, 0.32), -sx * 48, -yAt(48), -(le(48) - chord(48) * 0.74));
    addMesh(wing, new THREE.SphereGeometry(0.42, 10, 8), mat(sx > 0 ? 0xef4444 : 0x22c55e, { x: { emissive: sx > 0 ? 0x991b1b : 0x15803d, emissiveIntensity: 0.9 } }), sx * 57.6, yAt(57.6) + 0.1, le(56.5) - 1.5);
  }

  // Internal spars, ribs & wing fuel tanks
  const spM = mat(0xc4c9d1, { m: 0.72, r: 0.35 });
  for (const k of [0.24, 0.66]) rod(bones, V(-54, yAt(54) + 0.2, le(54) - chord(54) * k), V(54, yAt(54) + 0.2, le(54) - chord(54) * k), 0.42, spM);
  for (const sx of [-1, 1]) for (let s = 8; s <= 52; s += 7.5) {
    addMesh(bones, new THREE.BoxGeometry(0.32, 1.35, chord(s) * 0.65), spM, sx * s, yAt(s) + 0.05, le(s) - chord(s) * 0.45);
  }
  for (const sx of [-1, 1]) addMesh(tank, new THREE.BoxGeometry(20, 1.0, 5.0), mFuel(), sx * 30, yAt(30) + 0.05, le(30) - 5.2);

  // Sculpted PW150A turboprop nacelles, firewalls, ogive spinners & twisted 6-blade props!
  const props = [];
  for (const sx of [-1, 1]) {
    const X = sx * EX;
    const ring = ([z, y, w, t, b, e = 2.3]) => fuseRing([z, y, w, t, b, e, e], 28).map(([xx, yy, zz]) => [xx + X, yy, zz]);
    addMesh(engine, loftRings(densifyStations([[20.8, AY, 1.9, 1.8, 1.9, 2], [19.4, AY, 2.7, 2.3, 2.8, 2.2], [15.5, AY, 3.0, 2.5, 3.7, 2.4], [8.5, AY, 3.05, 2.4, 3.9, 2.5], [1, AY - 0.1, 2.85, 2.0, 3.7, 2.4], [-8, AY - 0.1, 2.4, 1.5, 3.0, 2.2], [-15, AY + 0.4, 1.4, 0.9, 1.4, 2.1], [-19, AY + 0.7, 0.6, 0.5, 0.6, 2]], 4).map(ring)), mCoat(0xf0f2f6));
    addMesh(engine, loftRings([[16.5, 0.08], [10, 0.1], [2, 0.08]].map(([z, d]) => ring([z, AY - 2.2, 3.12 + d, 0.3, 0.3, 3.2]))), mCoat(YEL, 0.32));
    addMesh(engine, new THREE.SphereGeometry(1, 16, 12), mat(DARK, { r: 0.75 }), X, AY - 2.3, 19.6).scale.set(1.2, 0.58, 0.45);
    rod(engine, V(X + sx * 2.7, AY - 0.1, 1.5), V(X + sx * 3.4, AY + 0.2, -1.5), 0.58, mMetal(0x6b5f55, 0.45, 0.85));
    addMesh(fire, new THREE.CylinderGeometry(2.7, 2.7, 0.45, 24), mMetal(0x9ca3af, 0.28, 0.92), X, AY, 15.2, Math.PI / 2);

    const pGrp = piv(prop, X, AY, PZ);
    addMesh(pGrp, ogiveSpinnerGeo(1.9, 4.1), mCoat(0xe8ebef, 0.18, 0.32), 0, 0, -1.2);
    const bl = buildPropBladeGeo(11.6, 1.65, 42, 16, 0.1, 0.9), tip = buildPropBladeGeo(11.6, 1.65, 42, 16, 0.89, 1.0);
    if (sx < 0) for (const gg of [bl, tip]) { gg.scale(-1, 1, 1); const ix = gg.index.array; for (let i = 0; i < ix.length; i += 3) { const tmp = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = tmp; } gg.computeVertexNormals(); }
    for (let k = 0; k < 6; k++) {
      const b = addMesh(pGrp, bl, mat(0x20242c, { r: 0.34, m: 0.25 }), 0, 0, 0, 0, 0, k * Math.PI / 3);
      addMesh(b, tip, mat(YEL, { r: 0.3 }));
    }
    props.push(pGrp);
  }

  // Tall swept airfoil T-tail + acorn bullet fairing
  addMesh(tail, vertFinGeo([[18.5, -28, -55], [21.5, -39, -57.5], [25.0, -45, -58.5], [TY, -53, -61.5]], afTail), mCoat(0x181b21));
  addMesh(tail, vertFinGeo([[29, -47, -59.5], [32.5, -49.5, -60]], nacaAirfoil(0.11, 0, 0.35, 14)), mCoat(YEL, 0.32));
  const rud = piv(tail, 0, 29, -58.5);
  addMesh(rud, vertFinGeo([[21.5, -57.5, -62.5], [TY, -60.5, -64]], afTail), mCoat(0x26292f), 0, -29, 58.5);
  addMesh(tail, loftRings(densifyStations([[-48, 0.25], [-52, 1.1], [-57, 1.25], [-62, 0.9], [-66, 0.15]], 3).reverse().map(([z, r]) => fuseRing([z, TY, r, r, r], 18)), { flip: true }), mCoat(0xf3f5f8));
  addMesh(tail, horizTailGeo(38, 7.6, 4.8, 1.8, -53.5, TY, afTail), mCoat(0xf0f2f6));
  const ele = piv(tail, 0, TY, -59.5);
  for (const sx of [-1, 1]) addMesh(ele, horizTailGeo(17, 2.8, 2.1, 0.3, -59.5, TY, afTail), mCoat(YEL, 0.32), sx * 10, -TY, 59.5);

  // Twin nose gear (steering pivot) & long nacelle main gear
  const nose = piv(gear, 0, 9.6, 47.0);
  rod(nose, V(0, 0, 0), V(0, -6.8, 0.5), 0.42, mMetal(0xd4d9e0, 0.2, 0.92));
  wheelPair(nose, 0, -7.4, 0.6, 1.15, 0.48, 0.95);
  for (const sx of [-1, 1]) {
    const X = sx * EX;
    rod(gear, V(X, AY - 2.6, 5.2), V(X, 2.8, 6.2), 0.46, mMetal(0xd4d9e0, 0.2, 0.92));
    rod(gear, V(X, AY - 2.8, -2.5), V(X, 7.5, 5.6), 0.28, mCoat(0xe8ebef));
    wheelPair(gear, X, 2.6, 6.3, 1.75, 0.72, 1.45);
    for (const k of [-1, 1]) { const d = addMesh(gear, new THREE.BoxGeometry(0.18, 9.2, 2.6), mCoat(0xe8ebef), X + k * 2.8, AY - 5.2, 0.5); d.rotation.z = k * -1.3; }
  }

  // Cabin floor, 2+2 sculpted passenger seats, cockpit glareshield & hydraulic/control lines
  addMesh(cabin, new THREE.BoxGeometry(9.2, 0.38, 66), mat(0x2a2f38, { r: 0.8 }), 0, 12.2, 11);
  const sM = mat(0x2563eb, { r: 0.65 }), hM = mat(0xe2e8f0, { r: 0.5 });
  for (let z = -18; z <= 36; z += 4.5) for (const sx of [-3.4, -1.9, 1.9, 3.4]) {
    addMesh(cabin, new THREE.BoxGeometry(1.15, 0.65, 1.15), sM, sx, 13.0, z);
    addMesh(cabin, new THREE.BoxGeometry(1.15, 2.2, 0.35), sM, sx, 14.3, z - 0.45);
    addMesh(cabin, new THREE.BoxGeometry(0.9, 0.5, 0.38), hM, sx, 15.65, z - 0.48);
  }
  addMesh(cabin, new THREE.BoxGeometry(7.2, 2.2, 2.2), mat(DARK, { r: 0.5 }), 0, 14.5, 45.2);
  for (const sx of [-1, 1]) {
    wire(lines, [V(sx * 1.1, 12.7, 45), V(sx * 1.1, 12.7, 10), V(sx * 1.1, 18.2, -52), V(0, 38.2, -58)], 0.16, mat(sx > 0 ? 0xf59e0b : 0x38bdf8, { m: 0.5 }));
    wire(lines, [V(sx * 1.1, 12.7, 10), V(sx * 40, yAt(40) + 0.35, le(40) - 5.2)], 0.14, mat(0x4ade80, { m: 0.5 }));
  }

  const model = new THREE.Group();
  const G = { body, wing, bones, tank, engine, prop, fire, cabin, lines, tail, gear };
  for (const g of Object.values(G)) model.add(g);
  return {
    model, G, eng: { update() {} },
    ctrl: { ailL, ailR, ele, rud, nose, flaps: [flapL, flapR], props },
    up: { body: 14, wing: 28, bones: 18, tank: 23, gear: -13 },
    dir: { body: [0, 0, 0], wing: [0, 18, 0], bones: [0, 6, 0], tank: [0, 11, 0], engine: [0, 0, 18], prop: [0, 0, 32], fire: [0, 0, 10], cabin: [0, -2, 0], lines: [0, -9, 0], tail: [0, 0, -22], gear: [0, -14, 0] },
    cam: [88, 48, 108], maxExplodeCam: [122, 62, 148], target: [0, 18, -2],
    label: 'Dash 8 Q400 · 78 seats · 32.8 m long · 28.4 m span · 2 × PW150A turboprops (shown scaled)',
  };
}

// -------------------------------------------- 2) A350 / 787 Widebody Jet ---
export function buildJet() {
  const mk = () => new THREE.Group();
  const body = mk(), wing = mk(), bones = mk(), tank = mk(), engine = mk(), prop = mk(), fire = mk(), cabin = mk(), lines = mk(), tail = mk(), gear = mk();
  const skin = airlinerSkin('jet');
  const bodyM = new THREE.MeshPhysicalMaterial({ map: skin.map, roughnessMap: skin.fin, metalnessMap: skin.fin, bumpMap: skin.bump, bumpScale: 0.08, roughness: 1, metalness: 1, clearcoat: 0.72, clearcoatRoughness: 0.14 });
  const afWing = nacaAirfoil(0.11, 0.025, 0.42, 18), afTail = nacaAirfoil(0.09, 0, 0.35, 14);
  const Y0 = 15.6;

  // Lofted carbon-composite fuselage + belly wing-box fairing + APU exhaust cone
  const hull = [
    [58.5, 14.0, 0.4, 0.35, 0.4], [57.2, 14.2, 2.3, 1.9, 2.1], [54.4, 14.6, 4.3, 3.8, 3.9], [50.4, 15.1, 6.0, 5.6, 5.4],
    [45.0, Y0, 6.9, 6.7, 6.4], [38.0, Y0, 7.1, 7.0, 6.8], [0.0, Y0, 7.1, 7.0, 6.8], [-22.0, Y0, 7.0, 6.8, 6.6],
    [-34.0, 16.0, 6.1, 5.9, 5.5], [-46.0, 17.2, 4.3, 4.2, 3.8], [-55.0, 18.2, 2.2, 2.4, 2.0], [-59.5, 18.7, 0.85, 0.95, 0.85],
  ];
  addMesh(body, skin.uv(loftRings(densifyStations(hull, 4).map(r => fuseRing(r, 44)))), bodyM);
  addMesh(body, loftRings([[24, 1.2, 0.4], [18, 6.5, 2.2], [8, 7.5, 2.8], [-6, 7.3, 2.7], [-16, 5.6, 2.0], [-23, 1.2, 0.4]].map(([z, w, h]) => fuseRing([z, 9.6, w, 0.8, h], 32))), mCoat(0xd8dde5));
  addMesh(body, new THREE.CylinderGeometry(0.6, 0.9, 2.8, 16), mMetal(0x525866, 0.35, 0.9), 0, 18.7, -60.0, Math.PI / 2); // APU exhaust

  // Swept supercritical airfoil wings + curved blended winglets + flap-track canoes
  const wStations = [
    [0, 10.6, 20.0, 21.0, 0, afWing],
    [16, 11.7, 13.0, 15.8, 0, afWing],
    [34, 13.4, 4.0, 11.2, 0, afWing],
    [52, 15.4, -5.2, 6.6, 0, afWing],
    [55, 16.5, -7.2, 5.2, 28, afWing],
    [57.2, 19.0, -9.2, 4.0, 62, afWing],
    [58.4, 23.0, -11.0, 2.8, 82, afWing],
  ];
  const ailL = piv(wing, 44, 14.5, -7.2), ailR = piv(wing, -44, 14.5, -7.2);
  const flapL = piv(wing, 22, 12.4, 0.5), flapR = piv(wing, -22, 12.4, 0.5);
  for (const sx of [-1, 1]) {
    addMesh(wing, wingHalfGeo(wStations, sx, true), mCoat(0xedf0f5, 0.28));
    addMesh(wing, wingHalfGeo(wStations.slice(3), sx, false), mCoat(0x0f172a, 0.26)); // dark blended winglet
    for (const s of [14, 24, 34, 43]) {
      const zc = 13.0 - (s - 16) * 0.5;
      addMesh(wing, new THREE.CapsuleGeometry(0.45, 4.8, 4, 10), mCoat(0xdce0e7), sx * s, 10.5 + s * 0.085, zc - 6.8, Math.PI / 2);
    }
    const fl = sx > 0 ? flapL : flapR, al = sx > 0 ? ailL : ailR;
    addMesh(fl, wingHalfGeo([[11, 11.3, 4.5, 4.0, 0, afTail], [32, 13.1, -3.5, 3.0, 0, afTail]], sx, true), mCoat(0xdfe3ea), -sx * 22, -12.4, -0.5);
    addMesh(al, wingHalfGeo([[36, 13.5, -4.6, 2.6, 0, afTail], [50, 15.1, -9.8, 1.9, 0, afTail]], sx, true), mCoat(YEL, 0.32), -sx * 44, -14.5, 7.2);
    addMesh(wing, new THREE.SphereGeometry(0.42, 10, 8), mat(sx > 0 ? 0xef4444 : 0x22c55e, { x: { emissive: sx > 0 ? 0x991b1b : 0x15803d, emissiveIntensity: 0.9 } }), sx * 58.3, 22.8, -11.0);
  }

  // Composite wing box, ribs & wing + center fuel tanks (tucked cleanly inside the airfoil!)
  const spM = mat(0x9ca3af, { m: 0.7, r: 0.38 });
  for (const sx of [-1, 1]) {
    rod(bones, V(0, 10.9, 12.5), V(sx * 48, 15.1, -6.5), 0.38, spM);
    rod(bones, V(0, 10.9, 7.2), V(sx * 48, 15.1, -9.8), 0.32, spM);
    for (const s of [12, 22, 32, 42]) addMesh(bones, new THREE.BoxGeometry(0.28, 0.72, 5.2), spM, sx * s, 10.8 + s * 0.088, 11.2 - s * 0.42);
    const tk = addMesh(tank, new THREE.BoxGeometry(21, 0.58, 3.6), mFuel(), sx * 22, 10.85 + 22 * 0.085, 11.2 - 22 * 0.42);
    tk.rotation.y = sx * 0.38; tk.rotation.z = sx * 0.085;
  }
  addMesh(tank, new THREE.BoxGeometry(9.6, 1.4, 9.5), mFuel(), 0, 10.4, 7.5);

  // Under-wing sculpted high-bypass turbofans (contoured Lathe cowling, pylons, chevrons, 18 twisted fan blades!)
  const props = [];
  const cowlingPts = [
    new THREE.Vector2(5.1, 6.2), new THREE.Vector2(5.9, 5.8), new THREE.Vector2(6.5, 4.4),
    new THREE.Vector2(6.65, 1.0), new THREE.Vector2(6.2, -3.5), new THREE.Vector2(5.3, -6.2),
    new THREE.Vector2(4.75, -6.2), new THREE.Vector2(5.3, 1.0), new THREE.Vector2(5.1, 5.5), new THREE.Vector2(5.1, 6.2),
  ];
  const cowlGeo = new THREE.LatheGeometry(cowlingPts, 36); cowlGeo.rotateX(Math.PI / 2);
  for (const sx of [-1, 1]) {
    const X = sx * 21.0, Y = 7.4, Z = 13.8;
    addMesh(engine, cowlGeo, mCoat(0xf0f2f6, 0.24), X, Y, Z);
    addMesh(engine, new THREE.TorusGeometry(5.55, 0.5, 14, 36), mMetal(0xd4d9e0, 0.16, 0.94), X, Y, Z + 5.75); // polished inlet lip
    addMesh(engine, new THREE.CylinderGeometry(3.4, 2.2, 4.6, 26), mMetal(0x475569, 0.32, 0.9), X, Y, Z - 7.8, Math.PI / 2); // hot core exhaust
    addMesh(engine, new THREE.ConeGeometry(1.8, 3.6, 22), mMetal(0x334155, 0.38, 0.85), X, Y, Z - 11.4, -Math.PI / 2); // tailcone plug
    addMesh(engine, new THREE.BoxGeometry(1.5, 5.2, 11.5), mCoat(0xd8dde5), X, Y + 5.2, Z - 4.0); // pylon
    addMesh(fire, new THREE.BoxGeometry(2.6, 0.55, 11.5), mMetal(0x9ca3af, 0.26, 0.92), X, Y + 6.4, Z - 4.0);

    const fan = piv(prop, X, Y, Z + 4.2);
    addMesh(fan, new THREE.ConeGeometry(1.65, 3.4, 22), mat(0x111827, { r: 0.26, m: 0.4 }), 0, 0, 1.5, Math.PI / 2);
    for (let k = 0; k < 18; k++) {
      const b = addMesh(fan, new THREE.BoxGeometry(0.14, 3.9, 1.25), mMetal(0x1f2937, 0.26, 0.82), 0, 0, 0);
      b.rotation.set(0.32, 0, k * Math.PI * 2 / 18); b.position.set(Math.sin(-k * Math.PI * 2 / 18) * 3.1, Math.cos(k * Math.PI * 2 / 18) * 3.1, 0);
    }
    props.push(fan);
  }

  // Swept airfoil vertical fin + horizontal stabilizers
  addMesh(tail, vertFinGeo([[18.5, -29, -51], [23.0, -37, -53], [32.0, -45, -55], [40.5, -51, -56.5]], afTail), mCoat(0x0f172a));
  addMesh(tail, vertFinGeo([[29, -42, -54], [33.5, -45.5, -55]], nacaAirfoil(0.1, 0, 0.35, 14)), mCoat(YEL, 0.3));
  const rud = piv(tail, 0, 29, -53);
  addMesh(rud, vertFinGeo([[21.5, -51, -56], [39.5, -56, -59.5]], afTail), mCoat(0x1e293b), 0, -29, 53);
  addMesh(tail, horizTailGeo(40, 10.5, 4.8, 7.5, -45, 18.2, afTail), mCoat(0xedf0f5));
  const ele = piv(tail, 0, 18.2, -53.5);
  for (const sx of [-1, 1]) addMesh(ele, horizTailGeo(17, 2.8, 1.8, 2.5, -52.5, 18.2, afTail), mCoat(YEL, 0.32), sx * 10, -18.2, 53.5);

  // Dual nose gear (steering pivot) + 4-wheel main bogie trucks
  const nose = piv(gear, 0, 9.6, 46);
  rod(nose, V(0, 0, 0), V(0, -6.8, 0.5), 0.45, mMetal(0xd4d9e0, 0.2, 0.92));
  wheelPair(nose, 0, -7.4, 0.5, 1.15, 0.48, 0.95);
  for (const sx of [-1, 1]) {
    rod(gear, V(sx * 9.5, 9.6, 0.8), V(sx * 9.5, 3.0, 0.8), 0.56, mMetal(0xd4d9e0, 0.2, 0.92));
    for (const dz of [-1.9, 1.9]) wheelPair(gear, sx * 9.5, 2.6, 0.8 + dz, 1.45, 0.56, 1.25);
  }

  // Twin-aisle cabin floor + 2-3-2 seats + cockpit glass deck + fly-by-wire fiber lines
  addMesh(cabin, new THREE.BoxGeometry(11.6, 0.42, 72), mat(0x2a2f38, { r: 0.8 }), 0, 12.6, 7);
  const sM = mat(0x0284c7, { r: 0.6 }), hM = mat(0xe2e8f0, { r: 0.5 });
  for (let z = -22; z <= 34; z += 4.6) for (const sx of [-4.6, -3.5, -1.3, 0, 1.3, 3.5, 4.6]) {
    addMesh(cabin, new THREE.BoxGeometry(0.88, 0.62, 1.05), sM, sx, 13.3, z);
    addMesh(cabin, new THREE.BoxGeometry(0.88, 2.0, 0.3), sM, sx, 14.5, z - 0.42);
    addMesh(cabin, new THREE.BoxGeometry(0.7, 0.42, 0.32), hM, sx, 15.7, z - 0.45);
  }
  addMesh(cabin, new THREE.BoxGeometry(7.6, 2.4, 2.4), mat(DARK, { r: 0.5 }), 0, 14.8, 44.8);
  for (const sx of [-1, 1]) {
    wire(lines, [V(sx * 1.4, 13.0, 44), V(sx * 1.4, 13.0, 8), V(sx * 44, 14.55, -7.2)], 0.14, mat(0x4ade80, { m: 0.5 }));
    wire(lines, [V(sx * 1.4, 13.0, 8), V(sx * 1.4, 16.5, -48), V(0, 32, -53)], 0.14, mat(0x38bdf8, { m: 0.5 }));
  }

  const model = new THREE.Group();
  const G = { body, wing, bones, tank, engine, prop, fire, cabin, lines, tail, gear };
  for (const g of Object.values(G)) model.add(g);
  return {
    model, G, eng: { update() {} },
    ctrl: { ailL, ailR, ele, rud, nose, flaps: [flapL, flapR], props },
    up: { body: 17, wing: -14, bones: -22, tank: -18, gear: -15 },
    dir: { body: [0, 10, 0], wing: [0, -10, 0], bones: [0, -20, 0], tank: [0, -15, 0], engine: [0, -12, 18], prop: [0, -12, 30], fire: [0, -6, 12], cabin: [0, 2, 0], lines: [0, -6, 0], tail: [0, 4, -22], gear: [0, -22, 0] },
    cam: [98, 46, 114], maxExplodeCam: [132, 60, 154], target: [0, 15, -2],
    label: 'A350 / 787-class Jet · 250–350 seats · ~65 m long · 2 × high-bypass turbofans (shown scaled)',
  };
}

// ------------------------------------ 3) Cutaway Turbine Engine Viewer ---
function initTurbine(host) {
  const S = stage(host, [12.0, 4.4, 11.4], [0.2, 0, 0], { min: 4.5, max: 28, wide: 1.7 });
  S.renderer.localClippingEnabled = true;
  const clip = [new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)];
  let mode = 'fan', playing = true, solid = false, thr = 0.55, exp = 0;

  const root = new THREE.Group(); S.scene.add(root);
  const cx = () => (solid ? {} : { clippingPlanes: clip, side: THREE.DoubleSide });
  const mN1 = mat(0x22a6f2, { m: 0.72, r: 0.22 });
  const mN2 = mat(YEL, { m: 0.78, r: 0.24 });
  const mBl = mat(ALU, { m: 0.85, r: 0.26 });
  const mFanBl = mat(0x1f4b7a, { m: 0.72, r: 0.2 });
  const mHotB = mat(0xc8581f, { m: 0.75, r: 0.3 });
  const shellMats = [];
  const mkShellMat = (col, r = 0.28, m = 0.14) => {
    const sm = new THREE.MeshPhysicalMaterial({ color: col, roughness: r, metalness: m, clearcoat: 0.65, side: THREE.DoubleSide, clippingPlanes: clip });
    shellMats.push(sm); return sm;
  };
  const mCowl = mkShellMat(0xeef1f5, 0.26, 0.12);
  const mCore = mkShellMat(0x525866, 0.34, 0.82);

  // Thick contoured turbofan bypass nacelle + inner core duct (aligned along +X)
  const fanCowl = new THREE.Group(); root.add(fanCowl);
  const bypassPts = [
    new THREE.Vector2(2.35, 3.8), new THREE.Vector2(2.72, 3.55), new THREE.Vector2(2.88, 2.2),
    new THREE.Vector2(2.8, -0.8), new THREE.Vector2(2.42, -2.5), new THREE.Vector2(2.15, -2.5),
    new THREE.Vector2(2.48, -0.8), new THREE.Vector2(2.5, 2.4), new THREE.Vector2(2.35, 3.8),
  ];
  const cowlG = new THREE.LatheGeometry(bypassPts, 42); cowlG.rotateZ(-Math.PI / 2);
  mesh(fanCowl, cowlG, mCowl);
  // Splitter core fairing dividing cold bypass from hot core
  const corePts = [
    new THREE.Vector2(1.42, 2.25), new THREE.Vector2(1.58, 1.8), new THREE.Vector2(1.48, -1.6),
    new THREE.Vector2(1.22, -3.5), new THREE.Vector2(1.0, -3.5), new THREE.Vector2(1.28, -1.6),
    new THREE.Vector2(1.36, 1.8), new THREE.Vector2(1.42, 2.25),
  ];
  const coreG = new THREE.LatheGeometry(corePts, 36); coreG.rotateZ(-Math.PI / 2);
  mesh(fanCowl, coreG, mCore);
  // Central exhaust tailcone plug
  const plug = mesh(fanCowl, new THREE.ConeGeometry(0.68, 1.8, 24), mMetal(0x334155, 0.36, 0.85), -4.1, 0, 0, 0, 0, Math.PI / 2);

  // Concentric stepped N1 (cyan inner) & N2 (gold outer) shafts
  const n1Grp = new THREE.Group(), n2Grp = new THREE.Group(); root.add(n1Grp); root.add(n2Grp);
  mesh(n1Grp, new THREE.CylinderGeometry(0.18, 0.18, 7.6, 20), mN1, 0.0, 0, 0, 0, 0, Math.PI / 2);
  mesh(n2Grp, new THREE.CylinderGeometry(0.32, 0.32, 3.4, 20), mN2, -0.3, 0, 0, 0, 0, Math.PI / 2);

  const stageGroups = [];
  const mkWheel = (parent, x, r, n, len, chord, twist, m, dir = 1) => {
    const g = new THREE.Group(); g.position.x = x; parent.add(g);
    mesh(g, new THREE.CylinderGeometry(r * 0.42, r * 0.42, 0.24, 22), m, 0, 0, 0, 0, 0, Math.PI / 2);
    for (let i = 0; i < n; i++) {
      const a = i * Math.PI * 2 / n;
      const b = mesh(g, new THREE.BoxGeometry(chord, len, 0.055), m, 0, Math.cos(a) * (r * 0.42 + len * 0.46), Math.sin(a) * (r * 0.42 + len * 0.46));
      b.rotation.set(a, twist * dir, 0);
    }
    return g;
  };

  // Front Bypass Fan (Turbofan mode)
  const fanG = new THREE.Group(); fanG.position.x = 3.0; n1Grp.add(fanG);
  mesh(fanG, new THREE.ConeGeometry(0.68, 1.35, 22), mMetal(0x111827, 0.24, 0.45), 0.72, 0, 0, 0, 0, -Math.PI / 2);
  mkWheel(fanG, 0, 2.38, 18, 1.65, 0.56, 0.46, mFanBl, 1);
  stageGroups.push({ g: fanG, x0: 3.0, dx: 2.3 });

  // Turboprop front reduction gearbox + 6-blade real twisted prop (Turboprop mode)
  const tpG = new THREE.Group(); tpG.position.x = 3.0; tpG.visible = false; n1Grp.add(tpG);
  mesh(tpG, new THREE.CylinderGeometry(0.65, 1.05, 1.3, 24), mMetal(0x475569, 0.34, 0.8), 0.0, 0, 0, 0, 0, Math.PI / 2);
  const spn = ogiveSpinnerGeo(0.65, 1.35); spn.rotateY(Math.PI / 2);
  mesh(tpG, spn, mCoat(0xeef1f5, 0.18, 0.35), 0.7, 0, 0);
  const pBl = buildPropBladeGeo(3.65, 0.52, 42, 16, 0.1, 0.9), pTip = buildPropBladeGeo(3.65, 0.52, 42, 16, 0.89, 1.0);
  pBl.rotateY(Math.PI / 2); pTip.rotateY(Math.PI / 2);
  for (let i = 0; i < 6; i++) {
    const b = mesh(tpG, pBl, mat(0x20242c, { r: 0.34, m: 0.25 }), 1.1, 0, 0, i * Math.PI / 3, 0, 0);
    mesh(b, pTip, mat(YEL, { r: 0.3 }));
  }
  stageGroups.push({ g: tpG, x0: 3.0, dx: 2.3 });

  // 5-stage axial compressor (N2 high-pressure spool)
  for (let i = 0; i < 5; i++) {
    const x = 1.6 - i * 0.44, r = 1.28 - i * 0.08;
    const w = mkWheel(n2Grp, x, r, 20, r * 0.56, 0.18, 0.38, mBl, 1);
    stageGroups.push({ g: w, x0: x, dx: 0.85 - i * 0.18 });
  }

  // Annular double-wall combustor with glowing flame ring
  const comb = new THREE.Group(); comb.position.x = -0.82; root.add(comb);
  const flameM = mFlame();
  mesh(comb, new THREE.TorusGeometry(0.95, 0.26, 16, 36), flameM, 0, 0, 0, 0, Math.PI / 2, 0);
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI * 2 / 10;
    mesh(comb, new THREE.CylinderGeometry(0.05, 0.05, 0.32, 8), mMetal(STEEL, 0.3, 0.9), 0.32, Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0, 0, Math.PI / 2);
  }
  stageGroups.push({ g: comb, x0: -0.82, dx: -0.3 });

  // 1 HP Turbine (N2) + 2 LP Turbines (N1)
  const hpt = mkWheel(n2Grp, -1.65, 1.15, 22, 0.68, 0.2, -0.42, mN2, -1);
  stageGroups.push({ g: hpt, x0: -1.65, dx: -1.1 });
  for (let i = 0; i < 2; i++) {
    const x = -2.25 - i * 0.55, r = 1.26 + i * 0.14;
    const lt = mkWheel(n1Grp, x, r, 24, r * 0.6, 0.22, -0.44, mHotB, -1);
    stageGroups.push({ g: lt, x0: x, dx: -1.65 - i * 0.55 });
  }

  // Flowing bypass cold-air (cyan) & hot core exhaust (orange) particles
  const dots = [];
  for (let i = 0; i < 24; i++) {
    const isCold = i < 14;
    const d = mesh(root, new THREE.SphereGeometry(isCold ? 0.08 : 0.095, 8, 8),
      mat(isCold ? 0x38bdf8 : 0xff781f, { x: { emissive: isCold ? 0x0284c7 : 0xff4500, emissiveIntensity: 0.95 } }));
    dots.push({ d, isCold, u: (i / (isCold ? 14 : 10)), a: i * 1.15 });
  }

  const updateMode = () => {
    const isFan = mode === 'fan';
    fanG.visible = isFan; fanCowl.visible = isFan; plug.visible = isFan; tpG.visible = !isFan;
    $('jtCap').textContent = isFan
      ? 'High-bypass turbofan (A350 / 787): ~85–90% of thrust comes from the huge fan pushing cold air around the hot core!'
      : 'Turboprop (Dash 8 Q400): exact same jet core (Suck → Squeeze → Bang → Blow), driving a gearbox and sculpted 6-blade prop!';
  };
  document.querySelectorAll('[data-jtmode]').forEach(b => b.onclick = () => {
    mode = b.dataset.jtmode; press('[data-jtmode]', b); updateMode();
  });
  toggle($('jtSolid'), on => {
    solid = on;
    for (const sm of shellMats) { sm.clippingPlanes = on ? [] : clip; sm.needsUpdate = true; }
    $('jtSolid').textContent = on ? 'Cut open' : 'Close it up';
  });
  $('jtPlay').onclick = e => { playing = !playing; e.currentTarget.textContent = playing ? 'Pause' : 'Play'; };
  slide('jtThr', v => { thr = v / 100; $('jtThrV').textContent = `${v}%`; });
  slide('jtExp', v => { exp = v / 100; $('jtExpV').textContent = `${v}%`; });
  updateMode();

  S.run(dt => {
    for (const s of stageGroups) s.g.position.x = s.x0 + s.dx * exp;
    flameM.emissiveIntensity = 0.65 + thr * 1.5;
    if (playing) {
      const w1 = 2.6 + thr * 6.5, w2 = w1 * 1.7;
      n1Grp.rotation.x += dt * w1; n2Grp.rotation.x += dt * w2;
      for (const p of dots) {
        p.d.visible = mode === 'fan' || !p.isCold;
        p.u = (p.u + dt * (0.45 + thr * 0.95)) % 1;
        p.d.position.x = p.isCold ? 3.4 - p.u * 7.2 : -1.1 - p.u * 4.2;
        const rr = p.isCold ? 1.98 : 0.72 + p.u * 0.35;
        p.d.position.y = Math.cos(p.a) * rr; p.d.position.z = Math.sin(p.a) * rr;
      }
    }
    void cx;
  });
}

whenNear('ac3dJet', initTurbine);

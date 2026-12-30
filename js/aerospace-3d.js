// aerospace-3d.js — Sculpted 3D Helicopter, Orbital Rocket, and Satellite in Orbit for the Aircraft Lab.
// Reuses quad-model.js lofting & airfoil helpers + procedural canvas textures (gold MLI foil, solar cell
// grid, Earth ocean/clouds limb) so every vehicle looks solid, detailed, and unmistakably real.
import * as THREE from 'three';
import { nacaAirfoil, loftRings, densifyStations, fuseRing, vertFinGeo, horizTailGeo } from './quad-model.js';
import { canvas, texture, project, outline } from './plane-skin.js';
import { $, ALU, D2R, DARK, STEEL, V, YEL, mat, mesh, press, rod, slide, stage, toggle, whenNear } from './lab3d.js';

// -------------------------------------------------- Procedural textures ---
function mliTexture() {
  const c = canvas(256, 256), g = c.getContext('2d'), bc = canvas(256, 256), bg = bc.getContext('2d');
  g.fillStyle = '#d4a11b'; g.fillRect(0, 0, 256, 256);
  bg.fillStyle = '#808080'; bg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 180; i++) {
    const x = (i * 57.3) % 256, y = (i * 91.7) % 256, r = 10 + (i % 14);
    const gg = g.createLinearGradient(x - r, y - r, x + r, y + r);
    gg.addColorStop(0, 'rgba(255,220,105,.38)'); gg.addColorStop(0.5, 'rgba(170,115,10,.32)'); gg.addColorStop(1, 'rgba(255,230,130,.28)');
    g.fillStyle = gg; g.beginPath(); g.moveTo(x - r, y); g.lineTo(x, y - r * 0.7); g.lineTo(x + r, y + r * 0.2); g.lineTo(x - r * 0.2, y + r * 0.8); g.closePath(); g.fill();
    bg.fillStyle = i % 2 ? '#c8c8c8' : '#3a3a3a'; bg.beginPath(); bg.moveTo(x - r * 0.7, y); bg.lineTo(x, y - r * 0.5); bg.lineTo(x + r * 0.7, y + r * 0.2); bg.closePath(); bg.fill();
  }
  return { map: texture(c, true), bump: texture(bc, false) };
}

function solarTexture() {
  const c = canvas(256, 256), g = c.getContext('2d');
  g.fillStyle = '#0f2557'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 64) {
      g.fillStyle = ((x + y) / 32) % 2 ? '#16377a' : '#122f68';
      g.fillRect(x + 2, y + 2, 60, 28);
      g.strokeStyle = 'rgba(147,197,253,0.42)'; g.lineWidth = 1;
      for (let k = 8; k < 60; k += 8) { g.beginPath(); g.moveTo(x + k, y + 2); g.lineTo(x + k, y + 30); g.stroke(); }
    }
  }
  g.strokeStyle = '#cbd5e1'; g.lineWidth = 2;
  for (let y = 0; y <= 256; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  for (let x = 0; x <= 256; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
  return texture(c, true);
}

function earthTexture() {
  const c = canvas(512, 256), g = c.getContext('2d');
  const og = g.createLinearGradient(0, 0, 0, 256);
  og.addColorStop(0, '#1e3a8a'); og.addColorStop(0.5, '#0b3c7a'); og.addColorStop(1, '#102a5c');
  g.fillStyle = og; g.fillRect(0, 0, 512, 256);
  // Subtle land patches
  g.fillStyle = '#2d6a4f';
  for (const [x, y, rx, ry] of [[140, 110, 55, 28], [260, 125, 72, 34], [380, 95, 48, 22], [90, 148, 40, 18]]) {
    g.beginPath(); g.ellipse(x, y, rx, ry, 0.25, 0, 7); g.fill();
  }
  g.fillStyle = '#b08968';
  g.beginPath(); g.ellipse(268, 108, 36, 14, 0.1, 0, 7); g.fill();
  // Soft swirling cloud bands
  for (let i = 0; i < 65; i++) {
    const x = (i * 73.1) % 512, y = 25 + (i * 39.7) % 205, rx = 18 + (i % 6) * 9, ry = 4 + (i % 4) * 3;
    const cg = g.createRadialGradient(x, y, 0, x, y, rx);
    cg.addColorStop(0, 'rgba(248,250,252,0.52)'); cg.addColorStop(1, 'rgba(248,250,252,0)');
    g.fillStyle = cg; g.beginPath(); g.ellipse(x, y, rx, ry, -0.15, 0, 7); g.fill();
  }
  return texture(c, true);
}

function heliSkin() {
  const Z0 = -2.2, Z1 = 2.9, Y0 = -0.6, Y1 = 1.4;
  const W = 1024, H = 512, c = canvas(W, H), g = c.getContext('2d'), f = canvas(W / 2, H / 2), q = f.getContext('2d');
  g.fillStyle = '#f3f5f8'; g.fillRect(0, 0, W, H);
  q.fillStyle = 'rgb(0,66,14)'; q.fillRect(0, 0, f.width, f.height);
  for (const left of [true, false]) {
    const s = W / (Z1 - Z0), X = z => (left ? Z1 - z : z - Z0) * s, sy = H / 2 / (Y1 - Y0), Y = y => (left ? 0 : H / 2) + (Y1 - y) * sy;
    g.save(); g.beginPath(); g.rect(0, left ? 0 : H / 2, W, H / 2); g.clip();
    q.save(); q.scale(0.5, 0.5); q.beginPath(); q.rect(0, left ? 0 : H / 2, W, H / 2); q.clip();
    // Dark slate belly + signature Hangar-X yellow cheatline
    g.fillStyle = '#1f2937'; g.fillRect(0, Y(-0.18), W, Y(Y0) - Y(-0.18));
    g.fillStyle = '#f1ab15'; g.fillRect(0, Y(0.14), W, 0.14 * sy);
    // Sliding cabin door outline + handle
    g.strokeStyle = 'rgba(30,36,46,.72)'; g.lineWidth = 3;
    g.beginPath(); g.roundRect(X(0.45) - 0.58 * s, Y(0.95), 1.16 * s, 1.1 * sy, 0.12 * s); g.stroke();
    g.fillStyle = '#64748b'; g.fillRect(X(-0.02) - 10, Y(0.26) - 4, 20, 8);
    // Wraparound cockpit glass + front/rear rounded side cabin windows
    const glass = pts => {
      const gr = g.createLinearGradient(0, Y(1.05), 0, Y(0.18)); gr.addColorStop(0, '#121f2d'); gr.addColorStop(1, '#3d5a73');
      outline(g, X, Y, pts); g.fillStyle = gr; g.fill(); g.lineWidth = 5; g.strokeStyle = '#1e242e'; g.stroke();
      outline(q, X, Y, pts); q.fillStyle = 'rgb(0,12,218)'; q.fill();
    };
    glass([[2.25, 0.25, 0], [1.95, 0.85], [1.1, 1.12, 0], [0.95, 0.22]]);
    glass([[0.82, 0.26], [0.85, 0.86], [-0.08, 0.88], [-0.1, 0.28]]);
    glass([[-0.22, 0.28], [-0.22, 0.85], [-0.95, 0.82], [-1.0, 0.3]]);
    // Panel seam & branding
    g.strokeStyle = 'rgba(38,44,54,.3)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(X(1.1), Y(1.4)); g.lineTo(X(1.1), Y(-0.6)); g.stroke();
    g.fillStyle = '#f8fafc'; g.font = `700 ${0.2 * sy}px Rajdhani, sans-serif`; g.textAlign = 'center';
    g.fillText('HX-H1', X(-1.35), Y(-0.35));
    g.restore(); q.restore();
  }
  const uv = geo => project(geo, x => (x > 0
    ? (_, y, z) => [(Z1 - z) / (Z1 - Z0), 0.5 + (y - Y0) / (Y1 - Y0) / 2]
    : (_, y, z) => [(z - Z0) / (Z1 - Z0), (y - Y0) / (Y1 - Y0) / 2]));
  return { map: texture(c, true), fin: texture(f, false), uv };
}

// ------------------------------------------------------------ 1) Helicopter ---
function buildHeli() {
  const root = new THREE.Group();
  const shells = [], explodeItems = [];
  const tag = o => { o.userData.shell = true; o.userData.baseOp = o.material.opacity ?? 1; o.userData.baseTr = !!o.material.transparent; shells.push(o); return o; };
  const exp = (o, dir, mul = 1) => { explodeItems.push({ o, p0: o.position.clone(), dir: V(...dir), mul }); return o; };

  const hSkin = heliSkin();
  const hullM = new THREE.MeshPhysicalMaterial({ map: hSkin.map, roughnessMap: hSkin.fin, metalnessMap: hSkin.fin, roughness: 1, metalness: 1, clearcoat: 0.72, clearcoatRoughness: 0.14 });
  const whiteM = new THREE.MeshPhysicalMaterial({ color: 0xf1f3f6, roughness: 0.26, metalness: 0.08, clearcoat: 0.72, clearcoatRoughness: 0.14 });
  const darkM = mat(DARK, { r: 0.5, m: 0.3 });
  const slateM = mat(0x1f2937, { r: 0.42, m: 0.45 });
  const blueM = mat(0x2563eb, { r: 0.55, m: 0.1 });
  const accentM = new THREE.MeshPhysicalMaterial({ color: YEL, roughness: 0.28, metalness: 0.12, clearcoat: 0.6 });
  const metalM = mat(ALU, { r: 0.22, m: 0.9 });
  const steelM = mat(STEEL, { r: 0.26, m: 0.88 });
  const goldM = mat(0xdca83b, { r: 0.3, m: 0.82 });
  const hotM = mat(0xca5a1e, { r: 0.38, m: 0.72 });
  const afBlade = nacaAirfoil(0.11, 0, 0.35, 14);

  // Sculpted lofted fuselage pod with painted side-projected skin (zero clipping windows/seams!)
  const body = new THREE.Group(); root.add(body);
  const fuseRows = [
    [2.75, -0.05, 0.22, 0.18, 0.2, 2.0, 2.0],
    [2.45, -0.02, 0.62, 0.42, 0.38, 2.2, 2.1],
    [1.95, 0.08, 0.92, 0.72, 0.55, 2.4, 2.2],
    [1.25, 0.24, 1.08, 0.98, 0.72, 2.6, 2.4],
    [0.45, 0.28, 1.14, 1.06, 0.78, 2.8, 2.5],
    [-0.55, 0.28, 1.10, 1.02, 0.76, 2.6, 2.4],
    [-1.45, 0.34, 0.82, 0.86, 0.64, 2.3, 2.2],
    [-2.05, 0.55, 0.52, 0.62, 0.46, 2.1, 2.1],
  ];
  const hull = mesh(body, hSkin.uv(loftRings(densifyStations(fuseRows, 4).map(r => fuseRing(r, 40)))), hullM); tag(hull);
  // Nose FLIR/camera turret + wire strike cutters
  mesh(body, new THREE.SphereGeometry(0.24, 16, 12), slateM, 0, -0.45, 2.15);
  mesh(body, new THREE.CircleGeometry(0.11, 14), new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.05, metalness: 0.8, clearcoat: 1 }), 0, -0.45, 2.38);
  mesh(body, new THREE.BoxGeometry(0.04, 0.36, 0.28), slateM, 0, 1.05, 1.65, 0.35);

  // Sculpted interior: twin pilot seats, rear bench, glass glareshield + PFDs, sticks & collective
  const interior = new THREE.Group(); root.add(interior);
  mesh(interior, new THREE.BoxGeometry(1.75, 0.14, 2.4), mat(0x2a2f38, { r: 0.8 }), 0, -0.25, 0.25);
  for (const [sx, sz] of [[-0.45, 0.82], [0.45, 0.82], [-0.52, -0.25], [0.52, -0.25], [0, -0.25]]) {
    const w = sz > 0 ? 0.44 : 0.4;
    mesh(interior, new THREE.BoxGeometry(w, 0.11, 0.42), blueM, sx, -0.05, sz);
    mesh(interior, new THREE.BoxGeometry(w, 0.56, 0.1), blueM, sx, 0.26, sz - 0.19);
    mesh(interior, new THREE.BoxGeometry(w * 0.72, 0.18, 0.12), mat(0xe2e8f0, { r: 0.5 }), sx, 0.62, sz - 0.2);
  }
  mesh(interior, new THREE.BoxGeometry(1.48, 0.38, 0.42), darkM, 0, 0.12, 1.52);
  for (const sx of [-0.36, 0.36]) mesh(interior, new THREE.PlaneGeometry(0.32, 0.2), mat(0x0ea5e9, { x: { emissive: 0x0284c7, emissiveIntensity: 0.6 } }), sx, 0.16, 1.3, 0, Math.PI);
  rod(interior, V(-0.45, -0.15, 1.15), V(-0.45, 0.38, 1.1), 0.032, darkM);
  rod(interior, V(-0.78, -0.12, 0.75), V(-0.78, 0.12, 1.25), 0.03, accentM);

  // Twin-turboshaft engine deck + sculpted cowling + internal gearbox
  const engineGrp = new THREE.Group(); root.add(engineGrp); exp(engineGrp, [0, 1.25, -0.35]);
  const cowlRows = [
    [1.15, 1.32, 0.28, 0.2, 0.2], [0.85, 1.34, 0.66, 0.42, 0.32], [0.0, 1.36, 0.74, 0.48, 0.38],
    [-1.05, 1.36, 0.68, 0.42, 0.34], [-1.75, 1.32, 0.42, 0.26, 0.2],
  ];
  tag(mesh(engineGrp, loftRings(densifyStations(cowlRows, 3).map(r => fuseRing(r, 24))), whiteM));
  for (const sx of [-0.3, 0.3]) {
    mesh(engineGrp, new THREE.CylinderGeometry(0.2, 0.2, 1.35, 18), hotM, sx, 1.38, -0.58, Math.PI / 2); // twin turboshaft cores
    mesh(engineGrp, new THREE.CylinderGeometry(0.14, 0.2, 0.42, 16), steelM, sx * 1.35, 1.44, -1.45, Math.PI / 2 - 0.18, sx * 0.4); // upturned exhausts
    mesh(engineGrp, new THREE.CylinderGeometry(0.16, 0.18, 0.22, 14), darkM, sx * 1.2, 1.42, 0.88, Math.PI / 2); // air intakes
  }
  mesh(engineGrp, new THREE.CylinderGeometry(0.48, 0.58, 0.56, 22), goldM, 0, 1.28, 0.25); // main bevel gearbox
  mesh(engineGrp, new THREE.TorusGeometry(0.42, 0.065, 10, 22), steelM, 0, 1.05, 0.25, Math.PI / 2);

  // Tapered elliptical tail boom + swept airfoil fin + Fenestron-style shroud & anti-torque rotor!
  const boomGrp = new THREE.Group(); root.add(boomGrp); exp(boomGrp, [0, 0, -1.6]);
  const boomRows = [
    [-1.7, 0.58, 0.48, 0.52, 0.42], [-3.2, 0.65, 0.34, 0.36, 0.32],
    [-4.9, 0.72, 0.24, 0.27, 0.24], [-6.35, 0.78, 0.18, 0.24, 0.2],
  ];
  tag(mesh(boomGrp, loftRings(densifyStations(boomRows, 3).map(r => fuseRing(r, 24))), whiteM));
  rod(boomGrp, V(0, 1.24, -0.9), V(0, 0.82, -6.2), 0.055, goldM); // tail drive shaft
  // Swept airfoil vertical fin + horizontal stabilizers with endplates
  const fin = mesh(boomGrp, vertFinGeo([[0.65, -5.8, -6.85], [1.95, -6.25, -7.15]], afBlade), accentM);
  void fin;
  mesh(boomGrp, horizTailGeo(2.3, 0.52, 0.36, 0.15, -5.3, 0.72, afBlade), whiteM);
  for (const sx of [-1, 1]) mesh(boomGrp, new THREE.BoxGeometry(0.05, 0.56, 0.38), accentM, sx * 1.15, 0.74, -5.58);
  // Anti-torque tail rotor + red beacon
  const tailShroud = new THREE.Group(); tailShroud.position.set(0.24, 1.48, -6.68); boomGrp.add(tailShroud);
  mesh(tailShroud, new THREE.TorusGeometry(0.62, 0.08, 12, 26), whiteM, 0, 0, 0, 0, Math.PI / 2);
  const tailRotor = new THREE.Group(); tailShroud.add(tailRotor);
  for (let i = 0; i < 4; i++) {
    const bp = new THREE.Group(); bp.rotation.x = i * Math.PI / 2; tailRotor.add(bp);
    mesh(bp, new THREE.BoxGeometry(0.03, 0.54, 0.09), darkM, 0, 0.28, 0);
    mesh(bp, new THREE.BoxGeometry(0.034, 0.1, 0.092), accentM, 0, 0.5, 0);
  }
  mesh(tailRotor, new THREE.SphereGeometry(0.095, 12, 10), metalM);
  mesh(boomGrp, new THREE.SphereGeometry(0.11, 10, 8), mat(0xef4444, { x: { emissive: 0xcc1111, emissiveIntensity: 1.0 } }), 0, 2.02, -6.72);

  // Curved tubular landing skids + cross-tubes + wear shoes
  const skids = new THREE.Group(); root.add(skids); exp(skids, [0, -1.05, 0]);
  for (const sx of [-1.12, 1.12]) {
    mesh(skids, new THREE.CylinderGeometry(0.068, 0.068, 3.85, 14), darkM, sx, -1.08, 0.25, Math.PI / 2);
    rod(skids, V(sx, -1.08, 2.15), V(sx, -0.76, 2.58), 0.064, darkM);
    mesh(skids, new THREE.BoxGeometry(0.24, 0.035, 1.6), steelM, sx, -1.0, 0.35); // step rail
    for (const sz of [1.18, -0.72]) rod(skids, V(sx, -1.05, sz), V(sx * 0.58, -0.22, sz), 0.058, steelM);
  }

  // Articulated rotor mast + machined SWASHPLATE + 3 hydraulic servos + 4 airfoil blades!
  const rotorAsm = new THREE.Group(); rotorAsm.position.set(0, 1.56, 0.25); root.add(rotorAsm); exp(rotorAsm, [0, 1.55, 0]);
  rod(rotorAsm, V(0, 0, 0), V(0, 1.48, 0), 0.11, steelM);
  const swashPivot = new THREE.Group(); swashPivot.position.set(0, 0.62, 0); rotorAsm.add(swashPivot);
  mesh(swashPivot, new THREE.TorusGeometry(0.46, 0.065, 14, 28), mat(0x38bdf8, { m: 0.72, r: 0.22 }), 0, -0.065, 0, Math.PI / 2);
  const upperSwash = new THREE.Group(); swashPivot.add(upperSwash);
  mesh(upperSwash, new THREE.TorusGeometry(0.46, 0.06, 14, 28), goldM, 0, 0.065, 0, Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3;
    rod(rotorAsm, V(Math.cos(a) * 0.45, 0.02, Math.sin(a) * 0.45), V(Math.cos(a) * 0.45, 0.56, Math.sin(a) * 0.45), 0.036, metalM);
  }

  // Spinning rotor hub + 4 pitch-animated tapered airfoil blades
  const hubTilt = new THREE.Group(); hubTilt.position.set(0, 1.42, 0); rotorAsm.add(hubTilt);
  const hubSpin = new THREE.Group(); hubTilt.add(hubSpin);
  mesh(hubSpin, new THREE.CylinderGeometry(0.32, 0.4, 0.22, 18), steelM);
  mesh(hubSpin, new THREE.SphereGeometry(0.24, 16, 12), darkM, 0, 0.14, 0).scale.set(1, 0.55, 1);
  const mainBlades = [];
  const bladeGeo = new THREE.BoxGeometry(4.2, 0.075, 0.36);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group(); arm.rotation.y = i * Math.PI / 2; hubSpin.add(arm);
    const grip = new THREE.Group(); grip.position.set(0.32, 0, 0); arm.add(grip);
    mesh(grip, new THREE.CylinderGeometry(0.085, 0.11, 0.46, 12), metalM, 0.2, 0, 0, 0, 0, Math.PI / 2);
    mesh(grip, bladeGeo, darkM, 2.35, 0, 0);
    mesh(grip, new THREE.BoxGeometry(0.46, 0.08, 0.365), accentM, 4.22, 0, 0);
    mainBlades.push(grip);
    rod(upperSwash, V(Math.cos(i * Math.PI / 2) * 0.46, 0.09, Math.sin(i * Math.PI / 2) * 0.46),
      V(Math.cos(i * Math.PI / 2) * 0.46, 0.8, Math.sin(i * Math.PI / 2) * 0.46), 0.025, metalM);
  }
  const disc = mesh(hubTilt, new THREE.RingGeometry(0.75, 4.68, 56), new THREE.MeshBasicMaterial({ color: 0xc8d8ea, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }), 0, 0.02, 0, -Math.PI / 2);

  return { root, shells, explodeItems, swashPivot, upperSwash, hubTilt, hubSpin, mainBlades, tailRotor, disc };
}

function initHeli(host) {
  const S = stage(host, [9.6, 4.1, 8.9], [0, 0.55, -1.2], { min: 4, max: 22, wide: 1.7 });
  const H = buildHeli(); S.scene.add(H.root);
  let playing = true, exp = 0, coll = 0.35, cycP = 0, cycR = 0, ped = 0, phase = 0;

  const cap = $('hlCap');
  const setCap = () => {
    if (!cap) return;
    const parts = [`Collective ${Math.round(coll * 100)}% → blades pitch together (${(2 + coll * 12).toFixed(0)}°)`];
    if (Math.abs(cycP) > 0.08 || Math.abs(cycR) > 0.08) parts.push('swashplate tilted → disk tilts to steer');
    parts.push(Math.abs(ped) > 0.08 ? `tail rotor ${ped > 0 ? 'pushes left' : 'pushes right'}` : 'tail rotor fights main-rotor torque');
    cap.textContent = parts.join(' · ') + '.';
  };
  toggle($('hlXray'), on => {
    for (const o of H.shells) {
      o.material = o.material.clone();
      o.material.transparent = on || o.userData.baseTr;
      o.material.opacity = on ? 0.19 : o.userData.baseOp;
      o.material.depthWrite = !on && !o.userData.baseTr;
    }
  });
  $('hlPlay').onclick = e => { playing = !playing; e.currentTarget.textContent = playing ? 'Pause' : 'Play'; };
  slide('hlExp', v => { exp = v / 100; $('hlExpV').textContent = `${v}%`; });
  slide('hlColl', v => { coll = v / 100; $('hlCollV').textContent = `${v}%`; setCap(); });
  slide('hlPitch', v => { cycP = v / 100; setCap(); });
  slide('hlRoll', v => { cycR = v / 100; setCap(); });
  slide('hlPed', v => { ped = v / 100; setCap(); });
  $('hlReset').onclick = () => { for (const id of ['hlPitch', 'hlRoll', 'hlPed']) $(id).value = 0; cycP = cycR = ped = 0; setCap(); };
  setCap();

  S.run(dt => {
    for (const it of H.explodeItems) it.o.position.copy(it.p0).addScaledVector(it.dir, exp * it.mul);
    const omega = 5.5 + coll * 6.5;
    if (playing) {
      phase += dt * omega;
      H.hubSpin.rotation.y = phase; H.upperSwash.rotation.y = phase;
      H.tailRotor.rotation.x += dt * (omega * 3.8 + ped * 6);
    }
    H.swashPivot.position.y = 0.52 + coll * 0.24;
    H.swashPivot.rotation.set(cycP * 0.28, 0, -cycR * 0.28);
    H.hubTilt.rotation.set(cycP * 0.16, 0, -cycR * 0.16);
    const basePitch = (2 + coll * 12) * D2R;
    H.mainBlades.forEach((b, i) => {
      const az = phase + i * Math.PI / 2;
      b.rotation.x = basePitch + (cycP * Math.cos(az) + cycR * Math.sin(az)) * 0.14;
    });
    H.disc.material.opacity = playing ? 0.08 + coll * 0.08 : 0.02;
  });
}

// ------------------------------------------------ 2) Rocket & Satellite ---
function buildRocket() {
  const root = new THREE.Group();
  const whiteM = new THREE.MeshPhysicalMaterial({ color: 0xf1f3f6, roughness: 0.26, metalness: 0.08, clearcoat: 0.72, clearcoatRoughness: 0.14 });
  const darkM = mat(0x1f242c, { r: 0.42, m: 0.5 });
  const steelM = mat(STEEL, { r: 0.26, m: 0.88 });
  const nozzleM = mat(0x4b515d, { r: 0.34, m: 0.88, x: { side: THREE.DoubleSide } });
  const loxM = mat(0x38bdf8, { r: 0.22, m: 0.25, x: { transparent: true, opacity: 0.78 } });
  const rp1M = mat(0xf59e0b, { r: 0.25, m: 0.25, x: { transparent: true, opacity: 0.78 } });
  const goldT = mliTexture();
  const goldM = new THREE.MeshPhysicalMaterial({ map: goldT.map, bumpMap: goldT.bump, bumpScale: 0.06, roughness: 0.3, metalness: 0.88, clearcoat: 0.4 });
  const plumeM = new THREE.MeshBasicMaterial({ color: 0xffa838, transparent: true, opacity: 0.78, depthWrite: false });
  const corePlumeM = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.92, depthWrite: false });
  const shells = [];

  // Contoured parabolic De Laval rocket bell nozzle
  const bellPts = (rThroat, rExit, h) => [
    new THREE.Vector2(rThroat, 0), new THREE.Vector2(rThroat * 1.45, -h * 0.25),
    new THREE.Vector2(rExit * 0.78, -h * 0.62), new THREE.Vector2(rExit, -h),
  ];

  // Stage 1 booster (y: -4.2 to +2.0)
  const s1 = new THREE.Group(); root.add(s1);
  shells.push(mesh(s1, new THREE.CylinderGeometry(0.7, 0.7, 5.5, 36), whiteM, 0, -1.0, 0));
  // Weld rings & raceway cable tunnel down side
  for (const ry of [-2.8, -1.2, 0.4, 1.5]) mesh(s1, new THREE.TorusGeometry(0.706, 0.018, 8, 36), steelM, 0, ry, 0, Math.PI / 2);
  mesh(s1, new THREE.BoxGeometry(0.11, 5.2, 0.12), darkM, 0.72, -1.0, 0);
  mesh(s1, new THREE.CylinderGeometry(0.72, 0.75, 0.62, 32), darkM, 0, -3.98, 0); // octaweb thrust skirt
  mesh(s1, new THREE.CylinderGeometry(0.71, 0.71, 0.88, 32), darkM, 0, 2.08, 0); // interstage
  // Cryogenic LOX & RP-1 tanks + downcomer pipe (visible in X-ray)
  mesh(s1, new THREE.CapsuleGeometry(0.56, 1.85, 8, 22), loxM, 0, -0.05, 0);
  mesh(s1, new THREE.CapsuleGeometry(0.56, 1.35, 8, 22), rp1M, 0, -2.55, 0);
  rod(s1, V(0, 0.9, 0.2), V(0, -3.7, 0.2), 0.05, steelM);
  // 4 waffle-grid titanium fins
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, fg = new THREE.Group();
    fg.position.set(Math.cos(a) * 0.88, 1.38, Math.sin(a) * 0.88); fg.rotation.y = -a;
    mesh(fg, new THREE.BoxGeometry(0.38, 0.04, 0.38), steelM, 0, 0.22, 0);
    mesh(fg, new THREE.BoxGeometry(0.38, 0.04, 0.38), steelM, 0, -0.22, 0);
    for (const dx of [-0.16, -0.05, 0.05, 0.16]) mesh(fg, new THREE.BoxGeometry(0.025, 0.44, 0.38), steelM, dx, 0, 0);
    for (const dz of [-0.14, 0, 0.14]) mesh(fg, new THREE.BoxGeometry(0.38, 0.44, 0.025), steelM, 0, 0, dz);
    s1.add(fg);
  }
  // 4 contoured carbon landing legs + upper pivot hinges
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, lg = new THREE.Group();
    lg.position.set(Math.cos(a) * 0.78, -3.1, Math.sin(a) * 0.78); lg.rotation.y = -a; lg.rotation.z = -0.07;
    mesh(lg, new THREE.BoxGeometry(0.14, 1.85, 0.46), darkM);
    mesh(lg, new THREE.CylinderGeometry(0.08, 0.08, 0.26, 10), steelM, -0.08, 0.9, 0, Math.PI / 2);
    s1.add(lg);
  }
  // 7 Gimbaled parabolic De Laval bells + layered Mach-diamond plume
  const gimbal1 = new THREE.Group(); gimbal1.position.set(0, -4.28, 0); s1.add(gimbal1);
  const bellG1 = new THREE.LatheGeometry(bellPts(0.065, 0.2, 0.56), 20);
  const bellPos = [[0, 0]]; for (let i = 0; i < 6; i++) bellPos.push([Math.cos(i * Math.PI / 3) * 0.42, Math.sin(i * Math.PI / 3) * 0.42]);
  for (const [bx, bz] of bellPos) mesh(gimbal1, bellG1, nozzleM, bx, 0, bz);
  const plume1 = new THREE.Group(); plume1.position.set(0, -0.56, 0); gimbal1.add(plume1);
  mesh(plume1, new THREE.ConeGeometry(0.64, 3.1, 22), plumeM, 0, -1.55, 0, Math.PI);
  mesh(plume1, new THREE.ConeGeometry(0.32, 1.9, 16), corePlumeM, 0, -0.95, 0, Math.PI);

  // Stage 2 + large flared vacuum bell nozzle
  const s2 = new THREE.Group(); root.add(s2);
  shells.push(mesh(s2, new THREE.CylinderGeometry(0.7, 0.7, 2.0, 36), whiteM, 0, 3.48, 0));
  mesh(s2, new THREE.CapsuleGeometry(0.55, 0.55, 8, 20), loxM, 0, 3.74, 0);
  mesh(s2, new THREE.CapsuleGeometry(0.55, 0.3, 8, 20), rp1M, 0, 2.9, 0);
  mesh(s2, new THREE.LatheGeometry(bellPts(0.11, 0.48, 1.05), 26), nozzleM, 0, 2.52, 0);
  const plume2 = mesh(s2, new THREE.ConeGeometry(0.48, 1.9, 18), new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.62, depthWrite: false }), 0, 0.52, 0, Math.PI);

  // Smooth Von Kármán ogive payload fairing halves + tucked gold satellite
  const fairingL = new THREE.Group(), fairingR = new THREE.Group();
  root.add(fairingL); root.add(fairingR);
  const fPts = [
    new THREE.Vector2(0.7, 4.02), new THREE.Vector2(0.92, 4.55), new THREE.Vector2(0.92, 5.95),
    new THREE.Vector2(0.78, 6.7), new THREE.Vector2(0.48, 7.35), new THREE.Vector2(0.02, 7.82),
  ];
  const fGeoL = new THREE.LatheGeometry(fPts, 28, Math.PI, Math.PI);
  const fGeoR = new THREE.LatheGeometry(fPts, 28, 0, Math.PI);
  shells.push(mesh(fairingL, fGeoL, whiteM), mesh(fairingR, fGeoR, whiteM));

  const payload = new THREE.Group(); payload.position.set(0, 5.35, 0); root.add(payload);
  mesh(payload, new THREE.CylinderGeometry(0.42, 0.42, 0.92, 8), goldM);
  mesh(payload, new THREE.CylinderGeometry(0.32, 0.32, 0.14, 16), steelM, 0, 0.54, 0);
  mesh(payload, new THREE.BoxGeometry(0.08, 0.72, 0.46), mat(0x1d4ed8, { r: 0.2, m: 0.7 }), 0.46, 0, 0);
  mesh(payload, new THREE.BoxGeometry(0.08, 0.72, 0.46), mat(0x1d4ed8, { r: 0.2, m: 0.7 }), -0.46, 0, 0);

  return { root, shells, s1, s2, fairingL, fairingR, payload, gimbal1, plume1, plume2 };
}

function buildSatellite() {
  const root = new THREE.Group();
  const mli = mliTexture(), solT = solarTexture(), earthT = earthTexture();
  const goldM = new THREE.MeshPhysicalMaterial({ map: mli.map, bumpMap: mli.bump, bumpScale: 0.08, roughness: 0.28, metalness: 0.9, clearcoat: 0.35 });
  const busShell = mesh(root, new THREE.CylinderGeometry(1.18, 1.18, 1.95, 8), goldM);
  const shells = [busShell];

  // Radiator panel strips + structural corner posts
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    mesh(root, new THREE.BoxGeometry(0.08, 2.0, 0.08), mat(ALU, { m: 0.88, r: 0.25 }), Math.cos(a) * 1.12, 0, Math.sin(a) * 1.12);
  }
  // Internal electronics, COPV propellant tank & 3 machined reaction wheels!
  mesh(root, new THREE.SphereGeometry(0.44, 22, 16), mat(0xcbd5e1, { r: 0.28, m: 0.82 }), 0, -0.35, 0);
  mesh(root, new THREE.BoxGeometry(0.82, 0.24, 0.72), mat(0x15803d, { r: 0.38 }), 0, 0.46, 0.14);
  const wheels = [];
  for (const [rx, ry, rz, col, px, py, pz] of [
    [0, 0, 0, 0x38bdf8, 0.46, 0.12, 0.32],
    [Math.PI / 2, 0, 0, 0xf59e0b, -0.4, 0.12, 0.32],
    [0, 0, Math.PI / 2, 0xe2e8f0, 0, 0.12, -0.48],
  ]) {
    const w = mesh(root, new THREE.TorusGeometry(0.22, 0.06, 12, 24), mat(col, { r: 0.22, m: 0.82 }), px, py, pz, rx, ry, rz);
    wheels.push(w);
  }

  // Solar array wings with realistic grid cell texture, yokes & hinges
  const arrays = new THREE.Group(); root.add(arrays);
  const panelM = new THREE.MeshPhysicalMaterial({ map: solT, roughness: 0.16, metalness: 0.55, clearcoat: 0.95 });
  const frameM = mat(ALU, { r: 0.26, m: 0.88 });
  for (const sx of [-1, 1]) {
    rod(arrays, V(sx * 1.08, 0, 0), V(sx * 1.65, 0.18, 0), 0.045, frameM);
    rod(arrays, V(sx * 1.08, 0, 0), V(sx * 1.65, -0.18, 0), 0.045, frameM);
    for (let i = 0; i < 3; i++) {
      const px = sx * (2.15 + i * 1.32);
      mesh(arrays, new THREE.BoxGeometry(1.22, 0.045, 1.92), panelM, px, 0, 0);
      mesh(arrays, new THREE.BoxGeometry(1.26, 0.03, 1.96), frameM, px, -0.02, 0);
      if (i < 2) mesh(arrays, new THREE.CylinderGeometry(0.05, 0.05, 0.28, 10), mat(DARK), sx * (2.81 + i * 1.32), 0, 0, Math.PI / 2);
    }
  }

  // True parabolic high-gain dish antenna with tripod feed horn + pulsing RF beam
  const dish = new THREE.Group(); dish.position.set(0, 1.08, 0.35); dish.rotation.x = -0.32; root.add(dish);
  const dPts = [new THREE.Vector2(0, 0), new THREE.Vector2(0.32, 0.05), new THREE.Vector2(0.62, 0.2), new THREE.Vector2(0.88, 0.42)];
  mesh(dish, new THREE.LatheGeometry(dPts, 32), mat(0xe5e7eb, { r: 0.28, m: 0.42, x: { side: THREE.DoubleSide } }));
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3;
    rod(dish, V(Math.cos(a) * 0.72, 0.28, Math.sin(a) * 0.72), V(0, 0.85, 0), 0.02, frameM);
  }
  mesh(dish, new THREE.SphereGeometry(0.085, 12, 10), mat(0xf59e0b), 0, 0.85, 0);
  const rings = [];
  for (let i = 0; i < 3; i++) {
    const r = mesh(dish, new THREE.RingGeometry(0.25, 0.31, 28), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }), 0, 1.3 + i * 0.55, 0, -Math.PI / 2);
    rings.push(r);
  }

  // Baffled optical camera (nadir), dual star trackers, S-band omni & gridded ion thruster
  mesh(root, new THREE.CylinderGeometry(0.3, 0.38, 0.72, 22), mat(DARK, { r: 0.35, m: 0.5 }), 0, -1.28, 0.25);
  mesh(root, new THREE.CircleGeometry(0.26, 22), new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.04, metalness: 0.9, clearcoat: 1 }), 0, -1.65, 0.25, Math.PI / 2);
  for (const sx of [-0.68, 0.68]) mesh(root, new THREE.CylinderGeometry(0.09, 0.16, 0.34, 14), mat(STEEL), sx, 0.82, -0.58, -0.5, 0, -sx * 0.55);
  const ionGlow = mesh(root, new THREE.ConeGeometry(0.22, 1.4, 18), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.6, depthWrite: false }), 0, -0.1, -1.85, -Math.PI / 2);
  mesh(root, new THREE.CylinderGeometry(0.14, 0.21, 0.26, 18), frameM, 0, -0.1, -1.16, Math.PI / 2);

  // Textured Earth ocean/cloud limb + glowing atmospheric halo + subtle starfield
  mesh(root, new THREE.SphereGeometry(18, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.15), mat(0xffffff, { r: 0.8, m: 0.05, x: { map: earthT } }), 0, -21.2, 0);
  mesh(root, new THREE.SphereGeometry(18.22, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.145), new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }), 0, -21.2, 0);
  const sPts = new Float32Array(240 * 3);
  for (let i = 0; i < 240; i++) {
    sPts[i * 3] = Math.sin(i * 12.7) * 18;
    sPts[i * 3 + 1] = 2 + Math.cos(i * 9.3) * 8;
    sPts[i * 3 + 2] = -10 - (i % 12) * 1.1;
  }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(sPts, 3));
  root.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.09, transparent: true, opacity: 0.7 })));

  return { root, shells, wheels, arrays, rings, ionGlow };
}

function initSpace(host) {
  const S = stage(host, [18.5, 2.8, 19.5], [0, 0.3, 0], { min: 6, max: 38, wide: 1.65 });
  const R = buildRocket(), SAT = buildSatellite();
  S.scene.add(R.root); S.scene.add(SAT.root); SAT.root.visible = false;

  let mode = 'rocket', playing = true, thr = 0.7, sep = 0, gim = 0, sun = 15, t = 0;
  const applyMode = () => {
    R.root.visible = mode === 'rocket';
    SAT.root.visible = mode === 'sat';
    $('spRocketCtrls').hidden = mode !== 'rocket';
    $('spSatCtrls').hidden = mode !== 'sat';
    if (mode === 'rocket') {
      S.look([18.5, 2.8, 19.5], [0, 0.3, 0]);
      $('spCap').textContent = '2-stage orbital rocket: blue LOX oxidizer + amber fuel feed 7 gimbaled De Laval engines. Drag "Stage separation" to stage and open the ogive fairing!';
    } else {
      S.look([9.5, 3.8, 10.2], [0, 0.0, 0]);
      $('spCap').textContent = 'Satellite in orbit: gold MLI thermal blanket, grid solar arrays track the sun, spinning reaction wheels aim the camera & dish, and the ion thruster nudges orbit.';
    }
  };
  document.querySelectorAll('[data-spmode]').forEach(b => b.onclick = () => { mode = b.dataset.spmode; press('[data-spmode]', b); applyMode(); });
  toggle($('spXray'), on => {
    for (const o of [...R.shells, ...SAT.shells]) {
      o.material = o.material.clone();
      o.material.transparent = on; o.material.opacity = on ? 0.18 : 1; o.material.depthWrite = !on;
    }
  });
  $('spPlay').onclick = e => { playing = !playing; e.currentTarget.textContent = playing ? 'Pause' : 'Play'; };
  slide('spThr', v => { thr = v / 100; $('spThrV').textContent = `${v}%`; });
  slide('spSep', v => { sep = v / 100; $('spSepV').textContent = `${v}%`; });
  slide('spGim', v => { gim = v / 100; $('spGimV').textContent = `${(gim * 8).toFixed(1)}°`; });
  slide('spSun', v => { sun = v; $('spSunV').textContent = `${v}°`; });
  applyMode();

  S.run(dt => {
    if (playing) t += dt;
    if (mode === 'rocket') {
      R.s1.position.y = -sep * 1.1;
      R.s2.position.y = sep * 0.55;
      R.payload.position.y = 5.35 + sep * 1.05;
      R.fairingL.position.set(-sep * 1.65, sep * 0.75, 0); R.fairingL.rotation.z = sep * 0.32;
      R.fairingR.position.set(sep * 1.65, sep * 0.75, 0); R.fairingR.rotation.z = -sep * 0.32;
      R.gimbal1.rotation.z = gim * 0.18;
      const flicker = 0.92 + Math.sin(t * 42) * 0.08;
      R.plume1.scale.set(0.4 + thr * 0.7, thr > 0.04 ? (0.35 + thr * 0.9) * flicker : 0.001, 0.4 + thr * 0.7);
      R.plume1.visible = thr > 0.04 && sep < 0.85;
      R.plume2.scale.set(0.7, (0.4 + thr * 0.8) * flicker, 0.7);
      R.plume2.visible = thr > 0.04 && sep > 0.25;
      if (playing && sep > 0.4) R.payload.rotation.y += dt * 0.6;
    } else {
      SAT.arrays.rotation.x = sun * D2R;
      if (playing) {
        SAT.wheels.forEach((w, i) => w.rotation[i === 2 ? 'x' : i === 1 ? 'z' : 'y'] += dt * (4 + i * 2.2));
        SAT.rings.forEach((r, i) => {
          const p = (t * 0.85 + i * 0.33) % 1;
          r.position.y = 0.85 + p * 2.1;
          r.scale.setScalar(0.55 + p * 2.3);
          r.material.opacity = (1 - p) * 0.55;
        });
        SAT.ionGlow.scale.setScalar(0.9 + Math.sin(t * 18) * 0.12);
        SAT.root.rotation.y = Math.sin(t * 0.3) * 0.12;
      }
    }
  });
}

whenNear('ac3dHeli', initHeli);
whenNear('ac3dSpace', initSpace);

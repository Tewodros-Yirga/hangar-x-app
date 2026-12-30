// aerospace-3d.js — Beyond fixed-wing airplanes in the Aircraft Lab (project-engine.html):
//   1) Helicopter: main rotor, tilting swashplate, collective/cyclic pitch, tail rotor anti-torque, turboshaft + gearbox
//   2) Rockets & Satellites: 2-stage orbital rocket (tanks, gimbaled bells, staging, fairing) + orbiting satellite
//      (gold MLI bus, solar arrays, reaction wheels, star tracker, parabolic dish, ion thruster)
// Uses lab3d.js studio lighting, lazy WebGL loading, and bundled vendor/three only.
import * as THREE from 'three';
import { $, ALU, D2R, DARK, STEEL, V, YEL, mat, mesh, press, rod, slide, stage, toggle, whenNear } from './lab3d.js';

// ------------------------------------------------------------ 1) Helicopter ---
function buildHeli() {
  const root = new THREE.Group();
  const shells = [], explodeItems = [];
  const tag = (o, dir, mul = 1) => { o.userData.shell = true; shells.push(o); if (dir) explodeItems.push({ o, p0: o.position.clone(), dir: V(...dir), mul }); return o; };
  const exp = (o, dir, mul = 1) => { explodeItems.push({ o, p0: o.position.clone(), dir: V(...dir), mul }); return o; };

  const whiteM = new THREE.MeshPhysicalMaterial({ color: 0xf1f3f6, roughness: 0.28, metalness: 0.08, clearcoat: 0.65, clearcoatRoughness: 0.16 });
  const darkM = mat(DARK, { r: 0.55, m: 0.25 });
  const blueM = mat(0x2d6cb5, { r: 0.35, m: 0.35 });
  const accentM = mat(YEL, { r: 0.35, m: 0.15 });
  const glassM = new THREE.MeshPhysicalMaterial({ color: 0x3b5873, roughness: 0.08, metalness: 0.12, transparent: true, opacity: 0.55, clearcoat: 1, side: THREE.DoubleSide });
  const metalM = mat(ALU, { r: 0.25, m: 0.85 });
  const steelM = mat(STEEL, { r: 0.3, m: 0.85 });
  const goldM = mat(0xdca83b, { r: 0.32, m: 0.78 });
  const orangeM = mat(0xe87b35, { r: 0.4, m: 0.5 });

  // Fuselage pod + tapered tail boom
  const body = new THREE.Group(); root.add(body);
  const hull = mesh(body, new THREE.SphereGeometry(1, 32, 24), whiteM, 0, 0.35, 0.35);
  hull.scale.set(1.22, 1.02, 2.35); tag(hull);
  // Livery stripe
  const stripe = mesh(body, new THREE.CylinderGeometry(1.23, 1.23, 0.18, 28, 1, true), accentM, 0, 0.05, 0.15, Math.PI / 2);
  stripe.scale.set(1, 0.9, 1); tag(stripe);
  // Nose curved canopy glass
  const canopy = mesh(body, new THREE.SphereGeometry(1, 28, 18, Math.PI * 0.16, Math.PI * 0.68, Math.PI * 0.22, Math.PI * 0.34), glassM, 0, 0.38, 0.42);
  canopy.scale.set(1.22, 1.02, 2.34); canopy.rotation.y = 0; tag(canopy);
  // Pilot & passenger seats + panel inside
  const interior = new THREE.Group(); root.add(interior);
  for (const sx of [-0.46, 0.46]) {
    mesh(interior, new THREE.BoxGeometry(0.42, 0.12, 0.42), blueM, sx, 0.0, 0.95);
    mesh(interior, new THREE.BoxGeometry(0.42, 0.55, 0.1), blueM, sx, 0.32, 0.76);
    mesh(interior, new THREE.BoxGeometry(0.42, 0.12, 0.42), blueM, sx, 0.0, -0.05);
    mesh(interior, new THREE.BoxGeometry(0.42, 0.52, 0.1), blueM, sx, 0.30, -0.24);
  }
  mesh(interior, new THREE.BoxGeometry(1.5, 0.42, 0.35), darkM, 0, 0.18, 1.55);
  // Cyclic stick & collective lever
  rod(interior, V(-0.46, -0.05, 1.18), V(-0.46, 0.48, 1.12), 0.035, darkM);
  rod(interior, V(-0.82, 0.0, 0.88), V(-0.82, 0.18, 1.28), 0.03, accentM);

  // Turboshaft engine deck + main transmission gearbox
  const engineGrp = new THREE.Group(); root.add(engineGrp); exp(engineGrp, [0, 1.4, -0.3]);
  const cowling = mesh(engineGrp, new THREE.BoxGeometry(1.35, 0.72, 2.2), whiteM, 0, 1.48, -0.25);
  tag(cowling);
  mesh(engineGrp, new THREE.CylinderGeometry(0.28, 0.28, 1.45, 20), orangeM, 0, 1.48, -0.75, Math.PI / 2); // Turboshaft core
  mesh(engineGrp, new THREE.CylinderGeometry(0.18, 0.24, 0.45, 16), steelM, 0.36, 1.5, -1.55, Math.PI / 2); // Exhaust stub
  mesh(engineGrp, new THREE.CylinderGeometry(0.18, 0.24, 0.45, 16), steelM, -0.36, 1.5, -1.55, Math.PI / 2);
  // Main gearbox drum (visible in X-ray)
  const gbox = mesh(engineGrp, new THREE.CylinderGeometry(0.55, 0.65, 0.58, 20), goldM, 0, 1.4, 0.35);
  mesh(engineGrp, new THREE.TorusGeometry(0.45, 0.08, 10, 20), steelM, 0, 1.22, 0.35, Math.PI / 2);
  void gbox;

  // Tail boom + stabilizers + tail rotor drive shaft
  const boomGrp = new THREE.Group(); root.add(boomGrp); exp(boomGrp, [0, 0, -1.9]);
  const boom = mesh(boomGrp, new THREE.CylinderGeometry(0.22, 0.58, 4.9, 20), whiteM, 0, 0.62, -4.1, Math.PI / 2 - 0.06);
  tag(boom);
  // Tail drive shaft (visible in X-ray)
  rod(boomGrp, V(0, 1.32, -0.9), V(0, 0.78, -6.4), 0.065, goldM);
  // Vertical fin + small horizontal stabilizer
  const fin = mesh(boomGrp, new THREE.BoxGeometry(0.12, 1.75, 0.85), accentM, 0, 1.15, -6.35);
  fin.rotation.x = -0.25;
  mesh(boomGrp, new THREE.BoxGeometry(1.9, 0.08, 0.48), whiteM, 0, 0.68, -5.65);
  // Tail gearbox + spinning anti-torque rotor
  mesh(boomGrp, new THREE.CylinderGeometry(0.16, 0.16, 0.35, 14), steelM, 0.18, 1.42, -6.55, 0, 0, Math.PI / 2);
  const tailRotor = new THREE.Group(); tailRotor.position.set(0.4, 1.42, -6.55); boomGrp.add(tailRotor);
  const tailBlades = [];
  for (let i = 0; i < 4; i++) {
    const bp = new THREE.Group(); bp.rotation.x = i * Math.PI / 2; tailRotor.add(bp);
    const b = mesh(bp, new THREE.BoxGeometry(0.03, 0.95, 0.12), darkM, 0, 0.48, 0);
    mesh(bp, new THREE.BoxGeometry(0.035, 0.14, 0.12), accentM, 0, 0.88, 0);
    tailBlades.push(b);
  }
  mesh(tailRotor, new THREE.SphereGeometry(0.12, 12, 10), metalM);

  // Landing skids
  const skids = new THREE.Group(); root.add(skids); exp(skids, [0, -1.2, 0]);
  for (const sx of [-1.15, 1.15]) {
    mesh(skids, new THREE.CylinderGeometry(0.07, 0.07, 4.1, 12), darkM, sx, -1.18, 0.2, Math.PI / 2);
    // Upturned toe tips
    rod(skids, V(sx, -1.18, 2.25), V(sx, -0.82, 2.65), 0.065, darkM);
    for (const sz of [1.15, -0.85]) rod(skids, V(sx, -1.15, sz), V(sx * 0.62, -0.25, sz), 0.06, steelM);
  }

  // Main rotor mast + SWASHPLATE assembly (stationary + rotating tilting rings + pitch links!)
  const rotorAsm = new THREE.Group(); rotorAsm.position.set(0, 1.65, 0.35); root.add(rotorAsm); exp(rotorAsm, [0, 1.7, 0]);
  rod(rotorAsm, V(0, 0, 0), V(0, 1.45, 0), 0.11, steelM);
  const swashPivot = new THREE.Group(); swashPivot.position.set(0, 0.62, 0); rotorAsm.add(swashPivot);
  mesh(swashPivot, new THREE.TorusGeometry(0.46, 0.06, 12, 28), new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.7, roughness: 0.25 }), 0, -0.06, 0, Math.PI / 2); // lower stationary plate
  const upperSwash = new THREE.Group(); swashPivot.add(upperSwash);
  mesh(upperSwash, new THREE.TorusGeometry(0.46, 0.055, 12, 28), goldM, 0, 0.06, 0, Math.PI / 2); // upper rotating plate
  // Servo pushrods below swashplate
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3;
    rod(rotorAsm, V(Math.cos(a) * 0.45, 0.05, Math.sin(a) * 0.45), V(Math.cos(a) * 0.45, 0.56, Math.sin(a) * 0.45), 0.03, metalM);
  }

  // Spinning main rotor hub + 4 pitch-animated blades
  const hubTilt = new THREE.Group(); hubTilt.position.set(0, 1.38, 0); rotorAsm.add(hubTilt);
  const hubSpin = new THREE.Group(); hubTilt.add(hubSpin);
  mesh(hubSpin, new THREE.CylinderGeometry(0.32, 0.38, 0.22, 16), steelM);
  mesh(hubSpin, new THREE.CylinderGeometry(0.18, 0.28, 0.16, 14), darkM, 0, 0.18, 0);
  const mainBlades = [];
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group(); arm.rotation.y = i * Math.PI / 2; hubSpin.add(arm);
    // Blade grip + blade that twists around X (pitch angle!)
    const grip = new THREE.Group(); grip.position.set(0.32, 0, 0); arm.add(grip);
    mesh(grip, new THREE.BoxGeometry(0.45, 0.11, 0.18), metalM, 0.2, 0, 0);
    mesh(grip, new THREE.BoxGeometry(4.2, 0.065, 0.34), darkM, 2.35, 0, 0);
    mesh(grip, new THREE.BoxGeometry(0.48, 0.072, 0.345), accentM, 4.25, 0, 0);
    mainBlades.push(grip);
    // Pitch link rod visual connecting swashplate to blade horn
    rod(upperSwash, V(Math.cos(i * Math.PI / 2) * 0.46, 0.08, Math.sin(i * Math.PI / 2) * 0.46),
      V(Math.cos(i * Math.PI / 2) * 0.46, 0.78, Math.sin(i * Math.PI / 2) * 0.46), 0.025, metalM);
  }
  // Subtle translucent rotor disc indicator at high RPM
  const disc = mesh(hubTilt, new THREE.RingGeometry(0.7, 4.65, 48), new THREE.MeshBasicMaterial({ color: 0xc8d8ea, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }), 0, 0.02, 0, -Math.PI / 2);

  return { root, shells, explodeItems, swashPivot, upperSwash, hubTilt, hubSpin, mainBlades, tailRotor, tailBlades, disc };
}

function initHeli(host) {
  const S = stage(host, [9.2, 4.4, 8.8], [0, 0.6, -1.0], { min: 4, max: 22, wide: 1.7 });
  const H = buildHeli(); S.scene.add(H.root);
  let playing = true, xray = false, exp = 0, coll = 0.35, cycP = 0, cycR = 0, ped = 0, phase = 0;

  const cap = $('hlCap');
  const setCap = () => {
    if (!cap) return;
    const parts = [];
    parts.push(`Collective ${Math.round(coll * 100)}% → blades pitch together (${(2 + coll * 12).toFixed(0)}°)`);
    if (Math.abs(cycP) > 0.08 || Math.abs(cycR) > 0.08) parts.push(`swashplate tilted → disk tilts to steer`);
    if (Math.abs(ped) > 0.08) parts.push(`tail rotor ${ped > 0 ? 'pushes left' : 'pushes right'}`);
    else parts.push(`tail rotor fights main-rotor torque`);
    cap.textContent = parts.join(' · ') + '.';
  };
  toggle($('hlXray'), on => {
    xray = on;
    for (const o of H.shells) {
      o.material = o.material.clone();
      o.material.transparent = on || o.material.opacity < 1;
      o.material.opacity = on ? 0.2 : (o.geometry.type === 'SphereGeometry' && o.material.clearcoat === 1 ? 0.55 : 1);
      o.material.depthWrite = !on;
    }
  });
  $('hlPlay').onclick = e => { playing = !playing; e.currentTarget.textContent = playing ? 'Pause' : 'Play'; };
  slide('hlExp', v => { exp = v / 100; $('hlExpV').textContent = `${v}%`; });
  slide('hlColl', v => { coll = v / 100; $('hlCollV').textContent = `${v}%`; setCap(); });
  slide('hlPitch', v => { cycP = v / 100; setCap(); });
  slide('hlRoll', v => { cycR = v / 100; setCap(); });
  slide('hlPed', v => { ped = v / 100; setCap(); });
  $('hlReset').onclick = () => {
    for (const id of ['hlPitch', 'hlRoll', 'hlPed']) $(id).value = 0;
    cycP = cycR = ped = 0; setCap();
  };
  setCap();

  S.run(dt => {
    for (const it of H.explodeItems) it.o.position.copy(it.p0).addScaledVector(it.dir, exp * it.mul);
    const omega = 5.5 + coll * 6.5;
    if (playing) {
      phase += dt * omega;
      H.hubSpin.rotation.y = phase;
      H.upperSwash.rotation.y = phase;
      H.tailRotor.rotation.x += dt * (omega * 3.8 + ped * 6);
    }
    // Collective lifts swashplate and pitches every blade equally; cyclic tilts swashplate & rotor disc
    H.swashPivot.position.y = 0.52 + coll * 0.24;
    H.swashPivot.rotation.set(cycP * 0.28, 0, -cycR * 0.28);
    H.hubTilt.rotation.set(cycP * 0.16, 0, -cycR * 0.16);
    const basePitch = (2 + coll * 12) * D2R;
    H.mainBlades.forEach((b, i) => {
      const az = phase + i * Math.PI / 2;
      b.rotation.x = basePitch + (cycP * Math.cos(az) + cycR * Math.sin(az)) * 0.14;
    });
    H.disc.material.opacity = playing ? 0.08 + coll * 0.08 : 0.02;
    void xray;
  });
}

// ------------------------------------------------ 2) Rocket & Satellite ---
function buildRocket() {
  const root = new THREE.Group();
  const whiteM = new THREE.MeshPhysicalMaterial({ color: 0xf1f3f6, roughness: 0.28, metalness: 0.08, clearcoat: 0.65, clearcoatRoughness: 0.15 });
  const darkM = mat(0x22262e, { r: 0.45, m: 0.5 });
  const steelM = mat(STEEL, { r: 0.28, m: 0.85 });
  const nozzleM = mat(0x4b515d, { r: 0.38, m: 0.85 });
  const loxM = mat(0x38bdf8, { r: 0.25, m: 0.2, x: { transparent: true, opacity: 0.72 } });
  const rp1M = mat(0xf59e0b, { r: 0.28, m: 0.2, x: { transparent: true, opacity: 0.72 } });
  const goldM = mat(0xeab308, { r: 0.28, m: 0.82 });
  const plumeM = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.78, depthWrite: false });
  const corePlumeM = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.9, depthWrite: false });
  const shells = [];

  // Stage 1 booster (y: -4.2 to +1.8)
  const s1 = new THREE.Group(); root.add(s1);
  const s1Skin = mesh(s1, new THREE.CylinderGeometry(0.68, 0.68, 5.4, 32), whiteM, 0, -1.0, 0); shells.push(s1Skin);
  // Black octaweb skirt + interstage ring
  mesh(s1, new THREE.CylinderGeometry(0.7, 0.72, 0.55, 28), darkM, 0, -3.95, 0);
  mesh(s1, new THREE.CylinderGeometry(0.69, 0.69, 0.85, 28), darkM, 0, 2.05, 0);
  // Internal LOX & RP-1 tanks (visible in X-ray!)
  mesh(s1, new THREE.CapsuleGeometry(0.56, 1.9, 8, 20), loxM, 0, -0.05, 0);
  mesh(s1, new THREE.CapsuleGeometry(0.56, 1.4, 8, 20), rp1M, 0, -2.55, 0);
  // 4 Titanium grid fins near top of booster
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    const gf = mesh(s1, new THREE.BoxGeometry(0.38, 0.48, 0.08), steelM, Math.cos(a) * 0.84, 1.38, Math.sin(a) * 0.84);
    gf.rotation.y = -a;
  }
  // 4 Folded carbon landing legs
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    const lg = mesh(s1, new THREE.BoxGeometry(0.36, 1.75, 0.14), darkM, Math.cos(a) * 0.74, -3.2, Math.sin(a) * 0.74);
    lg.rotation.y = -a; lg.rotation.z = -0.06;
  }
  // Gimbaled cluster of 7 rocket bells + glowing exhaust plumes
  const gimbal1 = new THREE.Group(); gimbal1.position.set(0, -4.22, 0); s1.add(gimbal1);
  const bellGeo = new THREE.CylinderGeometry(0.08, 0.2, 0.48, 16, 1, true);
  const bellPos = [[0, 0]]; for (let i = 0; i < 6; i++) bellPos.push([Math.cos(i * Math.PI / 3) * 0.4, Math.sin(i * Math.PI / 3) * 0.4]);
  for (const [bx, bz] of bellPos) mesh(gimbal1, bellGeo, nozzleM, bx, -0.22, bz);
  const plume1 = new THREE.Group(); plume1.position.set(0, -0.45, 0); gimbal1.add(plume1);
  mesh(plume1, new THREE.ConeGeometry(0.62, 3.0, 20), plumeM, 0, -1.5, 0, Math.PI);
  mesh(plume1, new THREE.ConeGeometry(0.32, 1.9, 16), corePlumeM, 0, -0.95, 0, Math.PI);

  // Stage 2 (sits above interstage, separates smoothly!)
  const s2 = new THREE.Group(); root.add(s2);
  const s2Skin = mesh(s2, new THREE.CylinderGeometry(0.68, 0.68, 2.0, 32), whiteM, 0, 3.45, 0); shells.push(s2Skin);
  mesh(s2, new THREE.CapsuleGeometry(0.54, 0.6, 8, 18), loxM, 0, 3.72, 0);
  mesh(s2, new THREE.CapsuleGeometry(0.54, 0.35, 8, 18), rp1M, 0, 2.86, 0);
  // Vacuum bell nozzle inside interstage
  mesh(s2, new THREE.CylinderGeometry(0.11, 0.44, 0.85, 22, 1, true), nozzleM, 0, 2.05, 0);
  const plume2 = mesh(s2, new THREE.ConeGeometry(0.45, 1.9, 18), new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.6, depthWrite: false }), 0, 0.72, 0, Math.PI);

  // Payload fairing halves + tucked-in mini satellite!
  const fairingL = new THREE.Group(), fairingR = new THREE.Group();
  root.add(fairingL); root.add(fairingR);
  const fShape = (side) => {
    const g = new THREE.Group();
    const cyl = mesh(g, new THREE.CylinderGeometry(0.86, 0.86, 1.55, 24, 1, false, side < 0 ? Math.PI : 0, Math.PI), whiteM, 0, 5.2, 0);
    const nose = mesh(g, new THREE.SphereGeometry(0.86, 24, 16, side < 0 ? Math.PI : 0, Math.PI, 0, Math.PI / 2), whiteM, 0, 5.97, 0);
    nose.scale.set(1, 1.65, 1);
    const cone = mesh(g, new THREE.CylinderGeometry(0.86, 0.68, 0.48, 24, 1, false, side < 0 ? Math.PI : 0, Math.PI), whiteM, 0, 4.2, 0);
    shells.push(cyl, nose, cone);
    return g;
  };
  fairingL.add(fShape(-1)); fairingR.add(fShape(1));
  const payload = new THREE.Group(); payload.position.set(0, 5.15, 0); root.add(payload);
  mesh(payload, new THREE.BoxGeometry(0.75, 0.95, 0.75), goldM);
  mesh(payload, new THREE.CylinderGeometry(0.32, 0.32, 0.14, 16), steelM, 0, 0.56, 0);
  mesh(payload, new THREE.BoxGeometry(0.1, 0.75, 0.42), mat(0x1d4ed8, { r: 0.25, m: 0.6 }), 0.46, 0, 0);
  mesh(payload, new THREE.BoxGeometry(0.1, 0.75, 0.42), mat(0x1d4ed8, { r: 0.25, m: 0.6 }), -0.46, 0, 0);

  return { root, shells, s1, s2, fairingL, fairingR, payload, gimbal1, plume1, plume2 };
}

function buildSatellite() {
  const root = new THREE.Group();
  const goldM = new THREE.MeshPhysicalMaterial({ color: 0xeab308, roughness: 0.3, metalness: 0.88, clearcoat: 0.4 });
  const busShell = mesh(root, new THREE.CylinderGeometry(1.15, 1.15, 1.9, 8), goldM);
  const shells = [busShell];

  // Internal electronics, battery, propellant tank, and 3 orthogonal reaction wheels!
  mesh(root, new THREE.SphereGeometry(0.42, 18, 14), mat(0xcbd5e1, { r: 0.25, m: 0.85 }), 0, -0.35, 0); // Hydrazine/Xenon tank
  mesh(root, new THREE.BoxGeometry(0.75, 0.25, 0.65), mat(0x22c55e, { r: 0.4 }), 0, 0.45, 0.15); // Flight computer + battery
  const wheels = [];
  for (const [rx, ry, rz, col, px, py, pz] of [
    [0, 0, 0, 0x38bdf8, 0.42, 0.12, 0.3],
    [Math.PI / 2, 0, 0, 0xf59e0b, -0.35, 0.12, 0.3],
    [0, 0, Math.PI / 2, 0xe2e8f0, 0, 0.12, -0.45],
  ]) {
    const w = mesh(root, new THREE.TorusGeometry(0.2, 0.055, 10, 20), mat(col, { r: 0.25, m: 0.75 }), px, py, pz, rx, ry, rz);
    wheels.push(w);
  }

  // Two large rotating solar array wings
  const arrays = new THREE.Group(); root.add(arrays);
  const panelM = new THREE.MeshPhysicalMaterial({ color: 0x1e3a8a, roughness: 0.18, metalness: 0.65, clearcoat: 0.9 });
  const frameM = mat(ALU, { r: 0.3, m: 0.85 });
  for (const sx of [-1, 1]) {
    rod(arrays, V(sx * 1.05, 0, 0), V(sx * 4.9, 0, 0), 0.05, frameM);
    for (let i = 0; i < 3; i++) {
      const px = sx * (1.85 + i * 1.25);
      mesh(arrays, new THREE.BoxGeometry(1.12, 0.05, 1.85), panelM, px, 0, 0);
      mesh(arrays, new THREE.BoxGeometry(1.16, 0.03, 1.89), frameM, px, -0.02, 0);
    }
  }

  // High-gain parabolic dish antenna + pulsing radio beam rings
  const dish = new THREE.Group(); dish.position.set(0, 1.05, 0.35); dish.rotation.x = -0.35; root.add(dish);
  mesh(dish, new THREE.SphereGeometry(0.85, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.38), mat(0xe5e7eb, { r: 0.3, m: 0.45, x: { side: THREE.DoubleSide } }), 0, 0.7, 0, Math.PI);
  rod(dish, V(0, 0.0, 0), V(0, 0.62, 0), 0.03, frameM);
  mesh(dish, new THREE.SphereGeometry(0.08, 10, 8), mat(0xf59e0b), 0, 0.65, 0);
  const rings = [];
  for (let i = 0; i < 3; i++) {
    const r = mesh(dish, new THREE.RingGeometry(0.25, 0.31, 24), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }), 0, 1.2 + i * 0.55, 0, -Math.PI / 2);
    rings.push(r);
  }

  // Earth-observation optical camera (nadir) + star tracker + ion thruster
  mesh(root, new THREE.CylinderGeometry(0.32, 0.38, 0.7, 20), mat(DARK, { r: 0.35, m: 0.5 }), 0, -1.25, 0.25);
  mesh(root, new THREE.CircleGeometry(0.28, 20), new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.05, metalness: 0.85, clearcoat: 1 }), 0, -1.61, 0.25, Math.PI / 2);
  mesh(root, new THREE.CylinderGeometry(0.1, 0.16, 0.32, 14), mat(STEEL), -0.68, 0.85, -0.55, -0.5, 0, 0.4); // Star tracker
  const ionGlow = mesh(root, new THREE.ConeGeometry(0.22, 1.35, 16), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55, depthWrite: false }), 0, -0.1, -1.8, -Math.PI / 2);
  mesh(root, new THREE.CylinderGeometry(0.14, 0.2, 0.25, 16), frameM, 0, -0.1, -1.12, Math.PI / 2);

  // Subtle curved Earth horizon disc below for orbit context
  const earth = mesh(root, new THREE.SphereGeometry(18, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.14), mat(0x1e40af, { r: 0.75, m: 0.05 }), 0, -21.2, 0);
  const atmo = mesh(root, new THREE.SphereGeometry(18.18, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.13), new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }), 0, -21.2, 0);
  void atmo;

  return { root, shells, wheels, arrays, rings, ionGlow, earth };
}

function initSpace(host) {
  const S = stage(host, [18.5, 2.8, 19.5], [0, 0.3, 0], { min: 6, max: 38, wide: 1.65 });
  const R = buildRocket(), SAT = buildSatellite();
  S.scene.add(R.root); S.scene.add(SAT.root); SAT.root.visible = false;

  let mode = 'rocket', playing = true, xray = false, thr = 0.7, sep = 0, gim = 0, sun = 0.2, t = 0;
  const applyMode = () => {
    R.root.visible = mode === 'rocket';
    SAT.root.visible = mode === 'sat';
    $('spRocketCtrls').hidden = mode !== 'rocket';
    $('spSatCtrls').hidden = mode !== 'sat';
    if (mode === 'rocket') {
      S.look([18.5, 2.8, 19.5], [0, 0.3, 0]);
      $('spCap').textContent = '2-stage orbital rocket: blue LOX oxidizer + amber fuel feed 7 gimbaled engines. Drag "Stage separation" to stage and open the fairing!';
    } else {
      S.look([9.5, 3.8, 10.0], [0, 0.0, 0]);
      $('spCap').textContent = 'Satellite in orbit: solar arrays track the sun, spinning reaction wheels aim the camera & dish without fuel, and the ion thruster nudges orbit.';
    }
  };
  document.querySelectorAll('[data-spmode]').forEach(b => b.onclick = () => {
    mode = b.dataset.spmode; press('[data-spmode]', b); applyMode();
  });
  toggle($('spXray'), on => {
    xray = on;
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
      R.payload.position.y = 5.15 + sep * 1.05;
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
          const p = ((t * 0.85 + i * 0.33) % 1);
          r.position.y = 0.75 + p * 2.1;
          r.scale.setScalar(0.55 + p * 2.3);
          r.material.opacity = (1 - p) * 0.55;
        });
        SAT.ionGlow.scale.setScalar(0.9 + Math.sin(t * 18) * 0.12);
        SAT.root.rotation.y = Math.sin(t * 0.3) * 0.12;
      }
    }
    void xray;
  });
}

whenNear('ac3dHeli', initHeli);
whenNear('ac3dSpace', initSpace);

// aircraft-3d.js — Three real-time interactive Three.js 3D viewers for project-engine.html:
//   1) Full-Aircraft 3D Exploder & Cutaway (1-2 seat, 4-seat high-wing, 5-seat twin / mini-Q400)
//   2) Live Spinning 3D Horizontally-Opposed 4-Cylinder Aero Engine (Lycoming / Rotax style)
//   3) Interactive 3D Wing Structural Box (spar, ribs, D-box, fuel tank, live aileron & flap)
// Uses local bundled vendor/three — 100% offline-capable.
import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';

const $ = id => document.getElementById(id);

function makeScene(container, camPos, target = [0, 0, 0]) {
  const w = Math.max(260, container.clientWidth || 640);
  const h = Math.max(220, container.clientHeight || 420);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070a10);
  scene.fog = new THREE.FogExp2(0x070a10, 0.018);

  const camera = new THREE.PerspectiveCamera(42, w / h, 0.05, 180);
  camera.position.set(...camPos);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'default' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.target.set(...target);
  controls.update();

  // Crisp studio lighting
  scene.add(new THREE.HemisphereLight(0xaed6ff, 0x26201a, 0.95));
  const key = new THREE.DirectionalLight(0xfff4df, 1.8); key.position.set(12, 16, 10); scene.add(key);
  const rim = new THREE.DirectionalLight(0x38bdf8, 0.85); rim.position.set(-12, 6, -12); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xf1ab15, 0.45); fill.position.set(0, -6, 8); scene.add(fill);

  // Subtle floor grid
  const grid = new THREE.GridHelper(28, 28, 0x263147, 0x131926);
  grid.position.y = -2.2;
  scene.add(grid);

  const ro = new ResizeObserver(() => {
    const nw = Math.max(200, container.clientWidth);
    const nh = Math.max(200, container.clientHeight);
    camera.aspect = nw / nh;
    camera.updateProjectionMatrix();
    renderer.setSize(nw, nh);
  });
  ro.observe(container);

  let visible = true;
  const io = new IntersectionObserver(entries => { visible = entries[0]?.isIntersecting ?? true; }, { threshold: 0.05 });
  io.observe(container);

  return { scene, camera, renderer, controls, isVisible: () => visible && !document.hidden };
}

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness: opts.m ?? 0.45,
    roughness: opts.r ?? 0.42,
    transparent: !!opts.t,
    opacity: opts.o ?? 1,
    emissive: opts.e ?? 0x000000,
    emissiveIntensity: opts.ei ?? 0,
    side: opts.double ? THREE.DoubleSide : THREE.FrontSide,
    depthWrite: opts.dw ?? !opts.t,
  });
}

function tagPart(obj, info) {
  obj.traverse(c => { if (c.isMesh) c.userData.info = info; });
  return obj;
}

// Airfoil shape helper (NACA-style cambered)
function airfoilShape(chord, thick) {
  const s = new THREE.Shape();
  const pts = [];
  const N = 22;
  for (let i = 0; i <= N; i++) {
    const t = i / N, x = (t - 0.3) * chord;
    const yt = 5 * thick * chord * (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t * t * t - 0.1015 * t * t * t * t);
    const yc = t < 0.4 ? 0.025 * chord * (2 * 0.4 * t - t * t) / 0.16 : 0.025 * chord * (1 - 2 * 0.4 + 2 * 0.4 * t - t * t) / 0.36;
    pts.push([x, yc + yt]);
  }
  for (let i = N; i >= 0; i--) {
    const t = i / N, x = (t - 0.3) * chord;
    const yt = 5 * thick * chord * (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t * t * t - 0.1015 * t * t * t * t);
    const yc = t < 0.4 ? 0.025 * chord * (2 * 0.4 * t - t * t) / 0.16 : 0.025 * chord * (1 - 2 * 0.4 + 2 * 0.4 * t - t * t) / 0.36;
    pts.push([x, yc - yt]);
  }
  s.moveTo(pts[0][0], pts[0][1]);
  pts.slice(1).forEach(([x, y]) => s.lineTo(x, y));
  s.closePath();
  return s;
}

// =========================================================================
// 1) HERO FULL-AIRCRAFT 3D EXPLODER & CUTAWAY
// =========================================================================
function initPlane3D() {
  const host = $('ac3dPlane');
  if (!host) return;
  const ctx = makeScene(host, [9.5, 4.2, 9.5], [0, 0.2, 0]);
  let mode = 'c4', explode = 0, xray = false, autoOrbit = true, throttle = 0.4;
  let rollIn = 0, pitchIn = 0, yawIn = 0, flapIn = 0;
  let root = new THREE.Group();
  ctx.scene.add(root);
  const refs = {};
  const skinMats = [];

  const PART_INFO = {
    fuse: { n: 'Fuselage & Cabin', w: '16–20%', d: 'Semi-monocoque riveted aluminum or 4130 welded truss connecting wing, tail, gear & engine.', lim: '+3.8g / −1.52g' },
    wing: { n: 'Wing & Spar Box', w: '14–18%', d: 'Generates 100% of lift. Front I-beam spar carries bending lift; ribs shape airfoil; D-box stops twist.', lim: '+5.7g ultimate' },
    fuel: { n: 'Wing Fuel Tanks', w: '10–18% wet', d: 'Internal aluminum/bladder bays right near CG, keeping flammable fuel away from the cabin.', lim: 'Vented + sump drains' },
    engine: { n: 'Engine & Mount', w: '20–28%', d: '4-cyl boxer engine (or 2× wing engines on twin) on rubber-isolated 4130 truss behind stainless firewall.', lim: 'Dual magnetos' },
    firewall: { n: 'Stainless Firewall', w: '<1%', d: '0.4–0.5 mm 304/321 stainless steel barrier shielding passengers from engine fire.', lim: '1,100 °C / 15 min' },
    prop: { n: 'Propeller & Spinner', w: '2–3%', d: 'Rotating airfoil converting shaft horsepower into forward thrust (pulls 5–15 metric tons outward!).', lim: 'Certified only!' },
    cabin: { n: 'Seats, Yokes & Panel', w: '6–9%', d: 'Dual yokes, rudder pedals, 4-point harnesses bolted to primary frame, glass PFD + backup gauges.', lim: 'Active CO detector' },
    tail: { n: 'Empennage (Tail)', w: '3–5%', d: 'Horizontal stabilizer + elevator (pitch) and vertical fin + rudder (yaw). Statically mass-balanced!', lim: 'Zero flutter!' },
    controls: { n: '7×19 Control Cables', w: '2–3%', d: 'Mechanical stainless wire ropes, pulleys & safety-wired turnbuckles — zero computers required.', lim: 'Free & correct check' },
    gear: { n: 'Landing Gear & Brakes', w: '7–10%', d: 'Spring-steel/oleo struts absorb hard landings; nosewheel steers with rudder; hydraulic disc brakes.', lim: 'Min 23 cm prop clear' },
  };

  function buildPlane(cls) {
    ctx.scene.remove(root);
    root = new THREE.Group();
    ctx.scene.add(root);
    skinMats.length = 0;
    Object.keys(refs).forEach(k => delete refs[k]);

    const isTwin = cls === 'c5', isSmall = cls === 'c2';
    const span = isTwin ? 12.0 : isSmall ? 8.8 : 10.6;
    const fuseL = isTwin ? 8.2 : isSmall ? 6.2 : 7.0;
    const fuseW = isTwin ? 1.5 : isSmall ? 1.15 : 1.32;
    const fuseH = isTwin ? 1.45 : isSmall ? 1.1 : 1.28;
    const mSkin = mat(0xd3d8e0, { m: 0.55, r: 0.35, t: xray, o: xray ? 0.22 : 1, dw: !xray });
    const mAccent = mat(0xf1ab15, { m: 0.4, r: 0.4 });
    const mGlass = mat(0x38bdf8, { m: 0.1, r: 0.1, t: true, o: 0.34, dw: false });
    const mSteel = mat(0x64748b, { m: 0.8, r: 0.3 });
    const mSpar = mat(0xf1ab15, { m: 0.65, r: 0.32 });
    const mRib = mat(0x7dd3fc, { m: 0.55, r: 0.4 });
    const mFuel = mat(0xf59e0b, { m: 0.3, r: 0.45, t: true, o: 0.85, e: 0x78350f, ei: 0.35 });
    const mDark = mat(0x1f2937, { m: 0.25, r: 0.72 });
    skinMats.push(mSkin);

    // Explodable groups map: { g, base: [x,y,z], dir: [x,y,z] }
    const exp = [];
    const addE = (g, dir) => { exp.push({ g, base: g.position.clone(), dir: new THREE.Vector3(...dir) }); root.add(g); return g; };

    // 1. Fuselage shell
    const fuseG = addE(new THREE.Group(), [0, 0, 0]);
    const mainBox = new THREE.Mesh(new THREE.BoxGeometry(fuseW, fuseH, fuseL * 0.48), mSkin);
    mainBox.position.set(0, 0.25, 0.35);
    const tailCone = new THREE.Mesh(new THREE.CylinderGeometry(0.18, fuseW * 0.52, fuseL * 0.56, 12), mSkin);
    tailCone.rotation.x = Math.PI / 2; tailCone.scale.set(0.82, 1, 1.05); tailCone.position.set(0, 0.28, -fuseL * 0.46);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(fuseW + 0.03, 0.14, fuseL * 0.48), mAccent);
    stripe.position.set(0, 0.1, 0.35);
    const wind = new THREE.Mesh(new THREE.BoxGeometry(fuseW * 0.94, 0.58, 0.85), mGlass);
    wind.position.set(0, 0.7, 1.5); wind.rotation.x = -0.52;
    fuseG.add(mainBox, tailCone, stripe, wind);
    tagPart(fuseG, PART_INFO.fuse);

    // 2. Cabin interior: seats, panel, yokes
    const cabG = addE(new THREE.Group(), [0, -0.75, 0]);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(fuseW * 0.88, 0.08, fuseL * 0.42), mDark);
    floor.position.set(0, -0.22, 0.3); cabG.add(floor);
    const seatPos = isSmall ? [[-0.26, 0.25], [0.26, 0.25]] : isTwin ? [[-0.32, 0.95], [0.32, 0.95], [-0.32, 0.05], [0.32, 0.05], [0, -0.82]] : [[-0.3, 0.85], [0.3, 0.85], [-0.3, -0.15], [0.3, -0.15]];
    seatPos.forEach(([sx, sz]) => {
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.42), mat(0x10b981, { m: 0.1, r: 0.8 }));
      cushion.position.set(sx, -0.08, sz);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.56, 0.09), mat(0x059669, { m: 0.1, r: 0.8 }));
      back.position.set(sx, 0.22, sz - 0.18); back.rotation.x = -0.15;
      cabG.add(cushion, back);
    });
    const panel = new THREE.Mesh(new THREE.BoxGeometry(fuseW * 0.86, 0.42, 0.14), mat(0x111827, { m: 0.3, r: 0.5 }));
    panel.position.set(0, 0.36, 1.48);
    const pfd = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.03), mat(0x38bdf8, { e: 0x0ea5e9, ei: 0.9 }));
    pfd.position.set(-0.26, 0.38, 1.56);
    cabG.add(panel, pfd);
    tagPart(cabG, PART_INFO.cabin);

    // 3. Stainless Firewall
    const fwG = addE(new THREE.Group(), [0, 0, 1.0]);
    const fw = new THREE.Mesh(new THREE.BoxGeometry(fuseW * 0.96, fuseH * 0.9, 0.06), mat(0xe2e8f0, { m: 0.92, r: 0.22 }));
    fw.position.set(0, 0.24, fuseL * 0.27);
    fwG.add(fw);
    tagPart(fwG, PART_INFO.firewall);

    // 4. Control cables (green lines running inside tailcone)
    const ctrlG = addE(new THREE.Group(), [0, -0.25, -0.4]);
    [-0.18, 0.18].forEach(cx => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(cx, 0.1, 1.35), new THREE.Vector3(cx * 0.6, 0.25, -fuseL * 0.72),
      ]);
      ctrlG.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x34d399 })));
    });
    tagPart(ctrlG, PART_INFO.controls);

    // 5. Wing assembly (skin lifts up, internals revealed!)
    const wy = isTwin ? 1.05 : 1.02;
    const chord = isTwin ? 1.55 : isSmall ? 1.35 : 1.48;
    const wSkinG = addE(new THREE.Group(), [0, 2.35, 0]);
    const wGeo = new THREE.ExtrudeGeometry(airfoilShape(chord, 0.13), { depth: span, bevelEnabled: false });
    wGeo.translate(0, 0, -span / 2);
    wGeo.rotateY(Math.PI / 2);
    const wSkinMesh = new THREE.Mesh(wGeo, mSkin);
    wSkinMesh.position.set(0, wy, 0.35);
    wSkinG.add(wSkinMesh);
    // Nav lights
    const redTip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), mat(0xf43f5e, { e: 0xf43f5e, ei: 1.6 }));
    redTip.position.set(span / 2 + 0.04, wy, 0.35);
    const grnTip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), mat(0x22c55e, { e: 0x22c55e, ei: 1.6 }));
    grnTip.position.set(-span / 2 - 0.04, wy, 0.35);
    wSkinG.add(redTip, grnTip);
    tagPart(wSkinG, PART_INFO.wing);

    // Internal wing spars & ribs
    const wIntG = addE(new THREE.Group(), [0, 1.15, 0]);
    const sparF = new THREE.Mesh(new THREE.BoxGeometry(span * 0.96, 0.16, 0.08), mSpar);
    sparF.position.set(0, wy, 0.56);
    const sparR = new THREE.Mesh(new THREE.BoxGeometry(span * 0.96, 0.11, 0.06), mSteel);
    sparR.position.set(0, wy - 0.02, 0.0);
    wIntG.add(sparF, sparR);
    for (let x = -span * 0.44; x <= span * 0.44 + 0.01; x += span * 0.11) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.11, chord * 0.72), mRib);
      rib.position.set(x, wy, 0.34);
      wIntG.add(rib);
    }
    if (!isTwin) {
      [-1, 1].forEach(s => {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.15, 8), mSteel);
        strut.position.set(s * 1.45, 0.32, 0.45);
        strut.rotation.z = s * 0.82;
        wIntG.add(strut);
      });
    }
    tagPart(wIntG, PART_INFO.wing);

    // Internal fuel tanks
    const fuelG = addE(new THREE.Group(), [0, 1.75, 0.5]);
    [-1.4, 1.4].forEach(fx => {
      const tk = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.13, 0.45), mFuel);
      tk.position.set(fx, wy, 0.35);
      fuelG.add(tk);
    });
    tagPart(fuelG, PART_INFO.fuel);

    // Moving ailerons & flaps
    const aL = new THREE.Group(); aL.position.set(span * 0.35, wy - 0.02, -0.4);
    const aLM = new THREE.Mesh(new THREE.BoxGeometry(span * 0.22, 0.06, 0.3), mat(0x38bdf8, { m: 0.4, r: 0.35 })); aLM.position.z = -0.15; aL.add(aLM);
    const aR = new THREE.Group(); aR.position.set(-span * 0.35, wy - 0.02, -0.4);
    const aRM = new THREE.Mesh(new THREE.BoxGeometry(span * 0.22, 0.06, 0.3), mat(0x38bdf8, { m: 0.4, r: 0.35 })); aRM.position.z = -0.15; aR.add(aRM);
    const fL = new THREE.Group(); fL.position.set(span * 0.15, wy - 0.03, -0.4);
    const fLM = new THREE.Mesh(new THREE.BoxGeometry(span * 0.16, 0.06, 0.32), mat(0xf1ab15, { m: 0.4, r: 0.35 })); fLM.position.z = -0.16; fL.add(fLM);
    const fR = new THREE.Group(); fR.position.set(-span * 0.15, wy - 0.03, -0.4);
    const fRM = new THREE.Mesh(new THREE.BoxGeometry(span * 0.16, 0.06, 0.32), mat(0xf1ab15, { m: 0.4, r: 0.35 })); fRM.position.z = -0.16; fR.add(fRM);
    wIntG.add(aL, aR, fL, fR);
    refs.aL = aL; refs.aR = aR; refs.fL = fL; refs.fR = fR;

    // 6. Tail / Empennage
    const tailG = addE(new THREE.Group(), [0, 0.5, -2.0]);
    const tz = -fuseL * 0.72;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, isTwin ? 2.1 : 1.55, 1.05), mSkin);
    fin.position.set(0, isTwin ? 1.35 : 1.1, tz);
    const rudPivot = new THREE.Group(); rudPivot.position.set(0, isTwin ? 1.35 : 1.1, tz - 0.52);
    const rud = new THREE.Mesh(new THREE.BoxGeometry(0.09, isTwin ? 2.0 : 1.48, 0.46), mat(0xa78bfa, { m: 0.4, r: 0.4 }));
    rud.position.z = -0.23; rudPivot.add(rud);
    const hy = isTwin ? 2.28 : 0.48;
    const hStab = new THREE.Mesh(new THREE.BoxGeometry(isTwin ? 3.5 : 3.2, 0.09, 0.72), mSkin);
    hStab.position.set(0, hy, tz - 0.1);
    const elPivot = new THREE.Group(); elPivot.position.set(0, hy, tz - 0.46);
    const elev = new THREE.Mesh(new THREE.BoxGeometry(isTwin ? 3.4 : 3.1, 0.07, 0.34), mat(0xa78bfa, { m: 0.4, r: 0.4 }));
    elev.position.z = -0.17; elPivot.add(elev);
    const bcn = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), mat(0xf43f5e, { e: 0xf43f5e, ei: 1.5 }));
    bcn.position.set(0, (isTwin ? 2.45 : 1.92), tz);
    tailG.add(fin, rudPivot, hStab, elPivot, bcn);
    refs.rud = rudPivot; refs.elev = elPivot; refs.bcn = bcn;
    tagPart(tailG, PART_INFO.tail);

    // 7. Engine(s) & Spinning Propeller(s)
    refs.props = [];
    const makeProp = (x, y, z, blades = 2, r = 1.05) => {
      const pg = new THREE.Group(); pg.position.set(x, y, z);
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.44, 14), mat(0xf43f5e, { m: 0.65, r: 0.25 }));
      sp.rotation.x = Math.PI / 2; sp.position.z = 0.2; pg.add(sp);
      for (let i = 0; i < blades; i++) {
        const bg = new THREE.Group(); bg.rotation.z = (i * 2 * Math.PI) / blades;
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, r, 0.03), mat(0xe5e7eb, { m: 0.5, r: 0.3 }));
        b.position.y = r / 2; bg.add(b);
        pg.add(bg);
      }
      return pg;
    };
    const engG = addE(new THREE.Group(), [0, 0, isTwin ? 1.1 : 2.15]);
    if (isTwin) {
      [-2.1, 2.1].forEach(nx => {
        const nac = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 1.9, 12), mat(0x9f1239, { m: 0.5, r: 0.4 }));
        nac.rotation.x = Math.PI / 2; nac.position.set(nx, wy - 0.14, 0.55); engG.add(nac);
        const p = makeProp(nx, wy - 0.14, 1.56, 4, 0.96); engG.add(p); refs.props.push(p);
      });
    } else {
      const blk = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.48, 0.72), mat(0x94a3b8, { m: 0.78, r: 0.3 }));
      blk.position.set(0, 0.22, fuseL * 0.34); engG.add(blk);
      [-0.45, 0.45].forEach(cx => {
        [-0.18, 0.18].forEach(cz => {
          const cy = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.24, 10), mat(0xf43f5e, { m: 0.6, r: 0.38 }));
          cy.rotation.z = Math.PI / 2; cy.position.set(cx, 0.24, fuseL * 0.34 + cz); engG.add(cy);
        });
      });
      const p = makeProp(0, 0.24, fuseL * 0.42, 2, 1.0); engG.add(p); refs.props.push(p);
    }
    tagPart(engG, PART_INFO.engine);

    // 8. Landing Gear
    const gearG = addE(new THREE.Group(), [0, -1.6, 0]);
    const mkWheel = (x, y, z, r) => {
      const wg = new THREE.Group(); wg.position.set(x, y, z);
      const t = new THREE.Mesh(new THREE.TorusGeometry(r * 0.7, r * 0.3, 10, 20), mDark);
      t.rotation.y = Math.PI / 2; wg.add(t);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.4, r * 0.4, r * 0.45, 10), mSteel);
      hub.rotation.z = Math.PI / 2; wg.add(hub);
      return wg;
    };
    const mgy = -1.2;
    [-1.25, 1.25].forEach(gx => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.15, 0.22), mat(0xfb923c, { m: 0.55, r: 0.35 }));
      leg.position.set(gx * 0.75, -0.78, 0.15); leg.rotation.z = gx > 0 ? 0.58 : -0.58;
      gearG.add(leg, mkWheel(gx, mgy, 0.15, 0.28));
    });
    const nosePivot = new THREE.Group(); nosePivot.position.set(0, -0.45, fuseL * 0.32);
    const nLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.85, 8), mat(0xfb923c, { m: 0.65, r: 0.3 }));
    nLeg.position.y = -0.35;
    nosePivot.add(nLeg, mkWheel(0, -0.76, 0, 0.22));
    gearG.add(nosePivot); refs.nose = nosePivot;
    tagPart(gearG, PART_INFO.gear);

    refs.exp = exp;
    applyExplode();
  }

  function applyExplode() {
    if (!refs.exp) return;
    refs.exp.forEach(item => {
      item.g.position.copy(item.base).addScaledVector(item.dir, explode);
    });
  }

  // Click raycast inspector
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const card = $('ac3dPlaneInfo');
  ctx.renderer.domElement.addEventListener('pointerdown', e => {
    const r = ctx.renderer.domElement.getBoundingClientRect();
    ptr.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    ptr.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    ray.setFromCamera(ptr, ctx.camera);
    const hit = ray.intersectObjects(root.children, true).find(h => h.object.userData.info);
    if (hit && card) {
      const i = hit.object.userData.info;
      card.innerHTML = `<span class="eng-tag y">${i.w} weight</span> <b>${i.n}</b> — ${i.d} <span class="eng-mono" style="color:#7dd3fc">[${i.lim}]</span>`;
      autoOrbit = false; $('p3dOrbit').setAttribute('aria-pressed', 'false');
    }
  });

  // UI hooks
  document.querySelectorAll('[data-p3d]').forEach(b => b.onclick = () => {
    mode = b.dataset.p3d;
    document.querySelectorAll('[data-p3d]').forEach(x => x.setAttribute('aria-pressed', x === b));
    buildPlane(mode);
  });
  $('p3dExplode').oninput = e => { explode = +e.target.value / 100; $('p3dExplodeV').textContent = `${e.target.value}%`; applyExplode(); };
  $('p3dXray').onclick = () => {
    xray = !xray; $('p3dXray').setAttribute('aria-pressed', String(xray));
    skinMats.forEach(m => { m.transparent = xray; m.opacity = xray ? 0.22 : 1; m.depthWrite = !xray; m.needsUpdate = true; });
  };
  $('p3dOrbit').onclick = () => { autoOrbit = !autoOrbit; $('p3dOrbit').setAttribute('aria-pressed', String(autoOrbit)); };
  $('p3dThr').oninput = e => { throttle = +e.target.value / 100; $('p3dThrV').textContent = `${e.target.value}%`; };
  $('p3dRoll').oninput = e => { rollIn = +e.target.value / 100; };
  $('p3dPitch').oninput = e => { pitchIn = +e.target.value / 100; };
  $('p3dYaw').oninput = e => { yawIn = +e.target.value / 100; };
  $('p3dFlap').oninput = e => { flapIn = +e.target.value * Math.PI / 180; };

  const VIEWS = {
    hero: [[9.5, 4.2, 9.5], [0, 0.2, 0]],
    engine: [[2.8, 0.9, 5.2], [0, 0.2, 2.2]],
    cockpit: [[1.6, 1.35, 1.3], [0, 0.35, 1.1]],
    wing: [[5.2, 3.8, 2.8], [1.6, 1.1, 0.3]],
    tail: [[4.5, 2.2, -7.2], [0, 1.0, -4.5]],
    gear: [[3.6, -0.6, 3.2], [0, -0.9, 0.8]],
    top: [[0.1, 14.5, 0.1], [0, 0, 0]],
  };
  document.querySelectorAll('[data-p3dcam]').forEach(b => b.onclick = () => {
    autoOrbit = false; $('p3dOrbit').setAttribute('aria-pressed', 'false');
    const [p, t] = VIEWS[b.dataset.p3dcam];
    ctx.camera.position.set(...p); ctx.controls.target.set(...t); ctx.controls.update();
  });

  buildPlane(mode);
  let t0 = performance.now(), ang = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (!ctx.isVisible()) return;
    const dt = Math.min(0.05, (now - t0) / 1000); t0 = now;
    ang += dt;
    if (autoOrbit) {
      const r = ctx.camera.position.length() > 2 ? 11.2 : 11.2;
      const a = ang * 0.16;
      ctx.camera.position.x = Math.sin(a) * r * 0.86;
      ctx.camera.position.z = Math.cos(a) * r * 0.86;
      ctx.camera.position.y = 3.8 + Math.sin(a * 0.7) * 0.6;
      ctx.controls.target.set(0, 0.2, 0);
    }
    if (refs.props) refs.props.forEach(p => { p.rotation.z += dt * (2 + throttle * 28); });
    if (refs.aL) { refs.aL.rotation.x = -rollIn * 0.42; refs.aR.rotation.x = rollIn * 0.42; }
    if (refs.fL) { refs.fL.rotation.x = flapIn; refs.fR.rotation.x = flapIn; }
    if (refs.elev) refs.elev.rotation.x = -pitchIn * 0.45;
    if (refs.rud) refs.rud.rotation.y = yawIn * 0.45;
    if (refs.nose) refs.nose.rotation.y = yawIn * 0.42;
    if (refs.bcn) refs.bcn.material.emissiveIntensity = Math.sin(ang * 5) > 0.7 ? 2.8 : 0.2;
    ctx.controls.update();
    ctx.renderer.render(ctx.scene, ctx.camera);
  }
  requestAnimationFrame(frame);
}

// =========================================================================
// 2) LIVE 3D HORIZONTALLY-OPPOSED 4-CYLINDER AERO ENGINE
// =========================================================================
function initEngine3D() {
  const host = $('ac3dEngine');
  if (!host) return;
  const ctx = makeScene(host, [4.6, 2.8, 5.2], [0, 0, 0]);
  ctx.scene.children.filter(c => c.isGridHelper).forEach(g => g.position.y = -1.65);

  let playing = true, rpmFactor = 0.35, explode = 0, viewMode = 'cut';
  const mCase = mat(0x94a3b8, { m: 0.72, r: 0.35, t: true, o: 0.28, dw: false });
  const mCyl = mat(0x475569, { m: 0.8, r: 0.32, t: true, o: 0.42, dw: false });
  const mAl = mat(0xe2e8f0, { m: 0.85, r: 0.25 });
  const mSteel = mat(0x64748b, { m: 0.9, r: 0.2 });
  const mGold = mat(0xf1ab15, { m: 0.7, r: 0.3 });
  const mRed = mat(0xf43f5e, { m: 0.5, r: 0.35 });

  // Crankcase housing
  const caseMesh = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 2.6), mCase);
  ctx.scene.add(caseMesh);
  // Oil sump underneath
  const sump = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.42, 2.1), mat(0x334155, { m: 0.7, r: 0.4 }));
  sump.position.y = -0.68; ctx.scene.add(sump);
  // Dual rear magnetos
  [-0.42, 0.42].forEach(mx => {
    const mag = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.45, 12), mRed);
    mag.rotation.x = Math.PI / 2; mag.position.set(mx, 0.16, -1.52); ctx.scene.add(mag);
  });
  // Crankshaft + Prop flange
  const crank = new THREE.Group(); ctx.scene.add(crank);
  const mainShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.0, 14), mSteel);
  mainShaft.rotation.x = Math.PI / 2; crank.add(mainShaft);
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 16), mGold);
  flange.rotation.x = Math.PI / 2; flange.position.z = 1.56; crank.add(flange);
  // Crank gear → Camshaft gear (2:1!)
  const crankGear = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 12), mGold);
  crankGear.rotation.x = Math.PI / 2; crankGear.position.z = 1.1; crank.add(crankGear);
  const cam = new THREE.Group(); cam.position.y = -0.34; ctx.scene.add(cam);
  const camShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 10), mSteel);
  camShaft.rotation.x = Math.PI / 2; cam.add(camShaft);
  const camGear = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.1, 18), mSteel);
  camGear.rotation.x = Math.PI / 2; camGear.position.z = 1.1; cam.add(camGear);

  // 4 opposing cylinders (side s = +1 / -1, zPos, phaseDeg)
  const CR = 0.28, ROD = 0.82;
  const specs = [
    { s: 1, z: 0.72, ph: 0 },     // Cyl 1
    { s: -1, z: 0.48, ph: Math.PI }, // Cyl 2
    { s: 1, z: -0.48, ph: Math.PI }, // Cyl 3
    { s: -1, z: -0.72, ph: 0 },   // Cyl 4
  ];
  const cyls = specs.map((sp, idx) => {
    const cg = new THREE.Group(); cg.position.set(0, 0, sp.z); ctx.scene.add(cg);
    const barr = new THREE.Group(); cg.add(barr);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.05, 16, 1, true), mCyl);
    sleeve.rotation.z = Math.PI / 2; sleeve.position.x = sp.s * 1.25; barr.add(sleeve);
    for (let f = 0; f < 6; f++) {
      const fin = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.024, 6, 18), mAl);
      fin.rotation.y = Math.PI / 2; fin.position.x = sp.s * (0.85 + f * 0.14); barr.add(fin);
    }
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.82, 0.82), mAl);
    head.position.x = sp.s * 1.88; barr.add(head);
    const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.85, 8), mat(0xfb923c, { m: 0.6, r: 0.38 }));
    exh.position.set(sp.s * 1.68, -0.52, 0); barr.add(exh);
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), mat(0xfde047, { e: 0xfacc15, ei: 0, t: true, o: 0 }));
    spark.position.x = sp.s * 1.6; barr.add(spark);

    // Piston & Rod
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.36, 16), mAl);
    piston.rotation.z = Math.PI / 2; cg.add(piston);
    const rod = new THREE.Mesh(new THREE.BoxGeometry(ROD, 0.1, 0.12), mGold);
    cg.add(rod);
    // Crank throw lobe
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.2, 10), mGold);
    pin.rotation.x = Math.PI / 2;
    pin.position.set(Math.sin(sp.ph) * CR, Math.cos(sp.ph) * CR, sp.z);
    crank.add(pin);

    return { sp, barr, piston, rod, spark, fireAngle: (idx * Math.PI) };
  });

  function setViewMode(m) {
    viewMode = m;
    if (m === 'cut') { mCase.transparent = true; mCase.opacity = 0.24; mCase.depthWrite = false; mCyl.transparent = true; mCyl.opacity = 0.38; mCyl.depthWrite = false; }
    else if (m === 'xray') { mCase.transparent = true; mCase.opacity = 0.12; mCase.depthWrite = false; mCyl.transparent = true; mCyl.opacity = 0.16; mCyl.depthWrite = false; }
    else { mCase.transparent = false; mCase.opacity = 1; mCase.depthWrite = true; mCyl.transparent = false; mCyl.opacity = 1; mCyl.depthWrite = true; }
    mCase.needsUpdate = true; mCyl.needsUpdate = true;
  }

  $('e3dPlay').onclick = () => { playing = !playing; $('e3dPlay').textContent = playing ? 'Pause' : 'Play'; };
  $('e3dRpm').oninput = e => { rpmFactor = +e.target.value / 100; $('e3dRpmV').textContent = `${Math.round(60 + rpmFactor * 2640)} RPM`; };
  $('e3dExplode').oninput = e => { explode = +e.target.value / 100; $('e3dExplodeV').textContent = `${e.target.value}%`; };
  document.querySelectorAll('[data-e3dmode]').forEach(b => b.onclick = () => {
    document.querySelectorAll('[data-e3dmode]').forEach(x => x.setAttribute('aria-pressed', x === b));
    setViewMode(b.dataset.e3dmode);
  });

  let theta = 0, t0 = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    if (!ctx.isVisible()) return;
    const dt = Math.min(0.05, (now - t0) / 1000); t0 = now;
    if (playing) theta += dt * (1.2 + rpmFactor * 16);
    crank.rotation.z = -theta;
    cam.rotation.z = theta * 0.5; // EXACT 2:1 cam ratio!

    cyls.forEach((c, i) => {
      const a = theta + c.sp.ph;
      const pinX = Math.sin(a) * CR, pinY = Math.cos(a) * CR;
      const dx = Math.sqrt(Math.max(0.04, ROD * ROD - pinY * pinY));
      const wristX = c.sp.s * (Math.abs(pinX) + 0.05) + c.sp.s * dx;
      // More exact boxer kinematics:
      const px = c.sp.s * Math.sin(a) * CR;
      const exactX = c.sp.s * (CR * Math.cos(a) + Math.sqrt(Math.max(0.05, ROD * ROD - (CR * Math.sin(a)) ** 2)));
      c.piston.position.set(exactX + c.sp.s * 0.25, 0, 0);
      c.barr.position.x = c.sp.s * explode * 1.15;
      // Rod connects crankpin (CR*cos(a)*s, CR*sin(a)) → wrist (exactX)
      const cpx = c.sp.s * CR * Math.cos(a), cpy = -CR * Math.sin(a);
      c.rod.position.set((cpx + exactX) / 2, cpy / 2, 0);
      c.rod.rotation.z = Math.atan2(-cpy, exactX - cpx);
      // Sequential 4-stroke flash
      const cyc = ((theta + i * Math.PI) % (4 * Math.PI) + 4 * Math.PI) % (4 * Math.PI);
      const fire = cyc < 0.48 ? (1 - cyc / 0.48) : 0;
      c.spark.material.opacity = fire;
      c.spark.material.emissiveIntensity = fire * 3.2;
      void wristX; void px;
    });
    ctx.controls.update();
    ctx.renderer.render(ctx.scene, ctx.camera);
  }
  requestAnimationFrame(frame);
}

// =========================================================================
// 3) INTERACTIVE 3D WING STRUCTURAL BOX
// =========================================================================
function initWing3D() {
  const host = $('ac3dWing');
  if (!host) return;
  const ctx = makeScene(host, [5.6, 3.0, 5.8], [0, 0, 0]);
  ctx.scene.children.filter(c => c.isGridHelper).forEach(g => g.position.y = -1.8);

  const mSkin = mat(0xd8dee9, { m: 0.55, r: 0.34, t: true, o: 0.85, dw: true });
  const mSpar = mat(0xf1ab15, { m: 0.72, r: 0.28 });
  const mRib = mat(0x7dd3fc, { m: 0.55, r: 0.38 });
  const mFuel = mat(0xf59e0b, { m: 0.25, r: 0.4, t: true, o: 0.85, e: 0x78350f, ei: 0.4 });
  const mRear = mat(0x64748b, { m: 0.75, r: 0.35 });
  const L = 6.2;

  const topSkin = new THREE.Mesh(new THREE.BoxGeometry(L, 0.06, 1.85), mSkin);
  const botSkin = new THREE.Mesh(new THREE.BoxGeometry(L, 0.06, 1.85), mSkin);
  const dbox = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, L, 16, 1, false, 0, Math.PI), mSkin);
  dbox.rotation.z = Math.PI / 2; dbox.rotation.x = Math.PI / 2; dbox.position.z = 0.88;

  const fSpar = new THREE.Group();
  fSpar.add(new THREE.Mesh(new THREE.BoxGeometry(L, 0.42, 0.06), mSpar));
  const capT = new THREE.Mesh(new THREE.BoxGeometry(L, 0.05, 0.2), mSpar); capT.position.y = 0.21;
  const capB = new THREE.Mesh(new THREE.BoxGeometry(L, 0.05, 0.2), mSpar); capB.position.y = -0.21;
  fSpar.add(capT, capB); fSpar.position.z = 0.52;

  const rSpar = new THREE.Mesh(new THREE.BoxGeometry(L, 0.28, 0.07), mRear); rSpar.position.z = -0.58;
  const ribs = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const x = -L / 2 + 0.3 + i * ((L - 0.6) / 7);
    const rg = new THREE.Mesh(new THREE.ExtrudeGeometry(airfoilShape(2.1, 0.16), { depth: 0.05, bevelEnabled: false }), mRib);
    rg.rotation.y = Math.PI / 2; rg.position.set(x, 0, 0.2); ribs.add(rg);
  }
  const tank = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.3, 0.82), mFuel); tank.position.set(-1.35, 0, 0.02);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), mat(0x94a3b8, { m: 0.4, r: 0.4 }));
  tip.scale.set(0.65, 0.55, 2.8); tip.position.set(L / 2 + 0.18, 0, 0);
  const nav = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), mat(0x22c55e, { e: 0x22c55e, ei: 1.8 }));
  nav.position.set(L / 2 + 0.38, 0.02, 0.4); tip.add(nav);

  const ailPivot = new THREE.Group(); ailPivot.position.set(1.55, -0.02, -0.78);
  const ail = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.1, 0.52), mat(0x38bdf8, { m: 0.45, r: 0.35 }));
  ail.position.z = -0.26; ailPivot.add(ail);

  const flpPivot = new THREE.Group(); flpPivot.position.set(-1.55, -0.04, -0.78);
  const flp = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.1, 0.56), mat(0xf1ab15, { m: 0.45, r: 0.35 }));
  flp.position.z = -0.28; flpPivot.add(flp);

  const push = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 8), mat(0x34d399, { m: 0.7, r: 0.3 }));
  push.rotation.x = Math.PI / 2; push.position.set(1.1, 0, -0.15);

  ctx.scene.add(topSkin, botSkin, dbox, fSpar, rSpar, ribs, tank, tip, ailPivot, flpPivot, push);

  let exp = 0.55, xray = false;
  function apply() {
    topSkin.position.y = 0.25 + exp * 1.35;
    botSkin.position.y = -0.25 - exp * 1.25;
    dbox.position.z = 0.88 + exp * 1.15;
    fSpar.position.z = 0.52 + exp * 0.45;
    rSpar.position.z = -0.58 - exp * 0.42;
    tank.position.y = exp * 0.68;
    tip.position.x = L / 2 + 0.18 + exp * 0.85;
    ailPivot.position.z = -0.78 - exp * 0.95;
    flpPivot.position.z = -0.78 - exp * 0.95;
  }
  $('w3dExplode').oninput = e => { exp = +e.target.value / 100; $('w3dExplodeV').textContent = `${e.target.value}%`; apply(); };
  $('w3dAil').oninput = e => { ailPivot.rotation.x = -(+e.target.value) * Math.PI / 180; push.position.z = -0.15 + (+e.target.value) * 0.008; };
  $('w3dFlap').oninput = e => { flpPivot.rotation.x = (+e.target.value) * Math.PI / 180; };
  $('w3dXray').onclick = () => {
    xray = !xray; $('w3dXray').setAttribute('aria-pressed', String(xray));
    mSkin.opacity = xray ? 0.18 : 0.85; mSkin.depthWrite = !xray; mSkin.needsUpdate = true;
  };
  apply();
  function frame() {
    requestAnimationFrame(frame);
    if (!ctx.isVisible()) return;
    ctx.controls.update();
    ctx.renderer.render(ctx.scene, ctx.camera);
  }
  requestAnimationFrame(frame);
}

initPlane3D();
initEngine3D();
initWing3D();

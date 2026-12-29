// Design model: an aircraft is a list of PARTS. Each part has a type, size
// parameters, a position, a rotation, a colour and an optional mirror copy.
// Templates (Cessna, DA-40, quad, hex, flying wing, glider, blank) are just
// starting part lists: anything can be added, changed or removed.
// Units: 1 scene unit = 1 cm. Axes: x = right, y = up, z = forward (nose).
import * as THREE from 'three';

// ---------- Part catalogue ----------
// Each param: [key, label, unit, min, max, step]; 'choice' params have options.
export const PART_TYPES = {
  fuselage:  { label: 'Fuselage',  params: [['length', 'Length', 'cm', 10, 250, 1], ['width', 'Width', 'cm', 2, 40, 0.5], ['height', 'Height', 'cm', 2, 40, 0.5]],
               choice: { key: 'shape', label: 'Shape', options: [['cabin', 'Cabin'], ['teardrop', 'Teardrop'], ['pod', 'Pod'], ['boom', 'Boom']] } },
  wing:      { label: 'Wing / stabilizer', params: [['span', 'Span', 'cm', 5, 400, 1], ['rootChord', 'Root chord', 'cm', 2, 80, 0.5], ['taper', 'Taper (tip/root)', '', 0.2, 1, 0.05],
               ['dihedral', 'Dihedral', '°', -10, 20, 0.5], ['sweep', 'Sweep', '°', -10, 50, 1], ['thickness', 'Thickness', '%', 4, 20, 1], ['camber', 'Camber', '%', 0, 6, 0.5]] },
  fin:       { label: 'Fin', params: [['rootChord', 'Root chord', 'cm', 2, 60, 0.5], ['tipChord', 'Tip chord', 'cm', 0.5, 60, 0.5], ['height', 'Height', 'cm', 2, 80, 0.5],
               ['sweep', 'Sweep back', 'cm', -20, 60, 0.5], ['thick', 'Thickness', 'cm', 0.2, 5, 0.1]] },
  propeller: { label: 'Propeller', params: [['diameter', 'Diameter', 'in', 2, 24, 0.5], ['blades', 'Blades', '', 2, 5, 1]],
               choice: { key: 'spin', label: 'Spin', options: [['cw', 'Clockwise'], ['ccw', 'Counter-clockwise']] } },
  spinner:   { label: 'Spinner / nose cone', params: [['diameter', 'Diameter', 'cm', 1, 20, 0.5], ['length', 'Length', 'cm', 1, 25, 0.5]] },
  motor:     { label: 'Motor', params: [['diameter', 'Diameter', 'mm', 10, 80, 1], ['length', 'Length', 'mm', 8, 80, 1]] },
  box:       { label: 'Box (plate, arm, battery…)', params: [['width', 'Width', 'cm', 0.1, 200, 0.1], ['height', 'Height', 'cm', 0.1, 200, 0.1], ['depth', 'Depth', 'cm', 0.1, 200, 0.1]] },
  tube:      { label: 'Tube / boom', params: [['diameter', 'Diameter', 'cm', 0.2, 40, 0.1], ['length', 'Length', 'cm', 1, 300, 0.5]] },
  ellipsoid: { label: 'Ellipsoid (fairing, pod)', params: [['width', 'Width', 'cm', 0.5, 100, 0.5], ['height', 'Height', 'cm', 0.5, 100, 0.5], ['depth', 'Length', 'cm', 0.5, 150, 0.5]] },
  canopy:    { label: 'Canopy', params: [['width', 'Width', 'cm', 1, 60, 0.5], ['height', 'Height', 'cm', 0.5, 40, 0.5], ['length', 'Length', 'cm', 1, 80, 0.5]] },
  wheel:     { label: 'Wheel', params: [['diameter', 'Diameter', 'cm', 1, 30, 0.5], ['width', 'Width', 'cm', 0.3, 10, 0.1]] },
  strut:     { label: 'Strut / leg', params: [['length', 'Length', 'cm', 1, 150, 0.5], ['diameter', 'Diameter', 'cm', 0.1, 6, 0.1]] },
};
export const COLORS = { white: 0xf2f2f0, yellow: 0xf1ab15, black: 0x323947, metal: 0xadb2be, glass: 0x3a5d82, red: 0xe04848, blue: 0x387be0, green: 0x34b468 };

// ---------- Materials ----------
const mats = {};
function material(color, wire) {
  const k = color + (wire ? ':w' : '');
  if (!mats[k]) {
    const opts = { color: COLORS[color] ?? COLORS.white, roughness: 0.5, metalness: 0.08, wireframe: !!wire };
    if (color === 'metal') Object.assign(opts, { roughness: 0.3, metalness: 0.75 });
    if (color === 'glass') Object.assign(opts, { roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.85 });
    mats[k] = new THREE.MeshStandardMaterial(opts);
  }
  return mats[k];
}
const DISC = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false });

// ---------- Geometry helpers ----------
function loft(sections) {
  const n = sections[0].length, pos = [], idx = [];
  for (const s of sections) for (const p of s) pos.push(p.x, p.y, p.z);
  for (let i = 0; i < sections.length - 1; i++) for (let j = 0; j < n; j++) {
    const a = i * n + j, b = i * n + (j + 1) % n, c = (i + 1) * n + j, d = (i + 1) * n + (j + 1) % n;
    idx.push(a, c, b, b, c, d);
  }
  const cap = (s, flip) => {
    const ring = sections[s], ctr = new THREE.Vector3();
    ring.forEach(p => ctr.add(p)); ctr.divideScalar(n);
    const ci = pos.length / 3; pos.push(ctr.x, ctr.y, ctr.z);
    for (let j = 0; j < n; j++) { const a = s * n + j, b = s * n + (j + 1) % n; flip ? idx.push(ci, b, a) : idx.push(ci, a, b); }
  };
  cap(0, false); cap(sections.length - 1, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// NACA 4-digit airfoil loop (default 2412, the Cessna 172's airfoil)
function airfoil(t = 0.12, m = 0.02, p = 0.4, n = 18) {
  const xs = []; for (let i = 0; i <= n; i++) xs.push(0.5 * (1 - Math.cos(Math.PI * i / n)));
  const at = x => {
    const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4);
    const yc = m === 0 ? 0 : x < p ? m / (p * p) * (2 * p * x - x * x) : m / ((1 - p) ** 2) * ((1 - 2 * p) + 2 * p * x - x * x);
    return [yc + yt, yc - yt];
  };
  return xs.slice().reverse().map(x => [x, at(x)[0]]).concat(xs.slice(1, -1).map(x => [x, at(x)[1]]));
}

const FUSE_PROFILES = {
  cabin: [ { t: 0, w: .44, h: .44, y: -.04 }, { t: .06, w: .78, h: .68, y: -.03 }, { t: .17, w: .92, h: .72, y: -.04 },
           { t: .26, w: 1, h: .98, y: .02 }, { t: .46, w: 1, h: .98, y: .03 }, { t: .58, w: .78, h: .72, y: .12 },
           { t: .78, w: .44, h: .48, y: .22 }, { t: 1, w: .14, h: .28, y: .27 } ],
  teardrop: [ { t: 0, w: .38, h: .38, y: -.05 }, { t: .09, w: .80, h: .70, y: -.04 }, { t: .26, w: 1, h: .94, y: -.02 },
              { t: .44, w: .94, h: .88, y: 0 }, { t: .60, w: .46, h: .50, y: .09 }, { t: .80, w: .26, h: .32, y: .15 },
              { t: 1, w: .12, h: .24, y: .18 } ],
  pod: [ { t: 0, w: .35, h: .35, y: 0 }, { t: .12, w: .85, h: .85, y: 0 }, { t: .35, w: 1, h: 1, y: 0 }, { t: .6, w: .8, h: .8, y: 0 }, { t: .85, w: .45, h: .45, y: 0 }, { t: 1, w: .25, h: .25, y: 0 } ],
  boom: [ { t: 0, w: .9, h: .9, y: 0 }, { t: .05, w: 1, h: 1, y: 0 }, { t: .95, w: 1, h: 1, y: 0 }, { t: 1, w: .9, h: .9, y: 0 } ],
};
function densifyFuse(pr, subdiv = 3) {
  const keys = ['t', 'w', 'h', 'y'], out = [];
  const cat = (p0, p1, p2, p3, t) => { const t2 = t * t, t3 = t2 * t; return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3); };
  for (let i = 0; i < pr.length - 1; i++) {
    const a = pr[Math.max(0, i - 1)], b = pr[i], c = pr[i + 1], d = pr[Math.min(pr.length - 1, i + 2)];
    for (let k = 0; k < subdiv; k++) {
      const f = k / subdiv, row = {};
      for (const q of keys) row[q] = cat(a[q], b[q], c[q], d[q], f);
      out.push(row);
    }
  }
  out.push(pr[pr.length - 1]);
  return out;
}
export function fuseSample(shape, t) {
  const pr = FUSE_PROFILES[shape] || FUSE_PROFILES.cabin;
  for (let i = 0; i < pr.length - 1; i++) {
    const a = pr[i], b = pr[i + 1];
    if (t >= a.t && t <= b.t) { const k = (t - a.t) / (b.t - a.t || 1), mix = q => a[q] + (b[q] - a[q]) * k; return { w: mix('w'), h: mix('h'), y: mix('y') }; }
  }
  return pr[pr.length - 1];
}

// ---------- Build one part (local geometry, before position/rotation) ----------
function partObject(part, wire) {
  const p = part.p, mat = material(part.color, wire), g = new THREE.Group();
  const add = (geo, m = mat) => { const mesh = new THREE.Mesh(geo, m); mesh.castShadow = mesh.receiveShadow = m !== DISC; if (m === DISC) mesh.userData.noPick = true; g.add(mesh); return mesh; };
  switch (part.type) {
    case 'fuselage': {
      const pr = densifyFuse(FUSE_PROFILES[p.shape] || FUSE_PROFILES.cabin, p.shape === 'boom' ? 1 : 3);
      const n = 28, e = p.shape === 'boom' ? 2 : p.shape === 'cabin' ? 2.3 : 2.05;
      add(loft(pr.map(s => {
        const z = p.length / 2 - s.t * p.length, ring = [];
        for (let i = 0; i < n; i++) {
          const a = 2 * Math.PI * i / n, c = Math.cos(a), sn = Math.sin(a);
          ring.push(new THREE.Vector3((p.width * s.w / 2) * Math.sign(c) * Math.abs(c) ** (2 / e),
            s.y * p.height + (p.height * s.h / 2) * Math.sign(sn) * Math.abs(sn) ** (2 / e), z));
        }
        return ring;
      })));
      break;
    }
    case 'wing': {
      const span = Math.max(0.01, p.span), rootChord = Math.max(0.01, p.rootChord);
      const af = airfoil(p.thickness / 100, p.camber / 100), half = span / 2, st = 9, secs = [];
      for (let i = 0; i < st; i++) {
        const x = -half + span * i / (st - 1), f = Math.abs(x) / half;
        const c = rootChord * (1 - (1 - p.taper) * f);
        const y0 = Math.abs(x) * Math.tan(p.dihedral * Math.PI / 180);
        const zq = -Math.abs(x) * Math.tan(p.sweep * Math.PI / 180);           // quarter-chord sweeps back
        secs.push(af.map(([xc, yc]) => new THREE.Vector3(x, y0 + yc * c, zq + (0.25 - xc) * c)));
      }
      add(loft(secs.reverse()));                            // right-to-left keeps faces pointing outward
      break;
    }
    case 'fin': {
      const s = new THREE.Shape();
      s.moveTo(0, 0); s.lineTo(p.rootChord, 0); s.lineTo(p.sweep + p.tipChord, p.height); s.lineTo(p.sweep, p.height); s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: p.thick, bevelEnabled: false });
      geo.rotateY(Math.PI / 2); geo.translate(-p.thick / 2, 0, 0);
      add(geo);
      break;
    }
    case 'propeller': {
      const r = p.diameter * 2.54 / 2, cw = Math.max(0.85, r * 0.17), spin = new THREE.Group();
      const s = new THREE.Shape();
      s.moveTo(-cw * 0.2, 0.4); s.bezierCurveTo(-cw * 0.68, r * 0.32, -cw * 0.56, r * 0.78, -cw * 0.16, r * 0.98);
      s.quadraticCurveTo(0, r * 1.02, cw * 0.16, r * 0.97);
      s.bezierCurveTo(cw * 0.46, r * 0.72, cw * 0.52, r * 0.30, cw * 0.2, 0.4); s.closePath();
      const bladeGeo = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 14 });
      bladeGeo.translate(0, 0, -0.08);
      const n = Math.max(2, Math.round(p.blades || 2));
      for (let i = 0; i < n; i++) {
        const b = new THREE.Mesh(bladeGeo, mat);
        b.castShadow = true; b.rotation.y = 0.28;
        const arm = new THREE.Group(); arm.add(b);
        arm.rotation.z = 2 * Math.PI * i / n; spin.add(arm);
      }
      { const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 48), DISC); disc.userData.noPick = true; spin.add(disc); }   // see-through: not clickable
      g.add(spin); g.userData.spin = spin; g.userData.dir = p.spin === 'ccw' ? 1 : -1;
      break;
    }
    case 'spinner': {
      const pts = [];
      for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector2(Math.max(0.001, (p.diameter / 2) * Math.pow(1 - t, 0.58)), (t - 0.5) * p.length)); }
      const geo = new THREE.LatheGeometry(pts, 28); geo.rotateX(Math.PI / 2); add(geo); break;
    }
    case 'motor': {
      const r = p.diameter / 20, h = p.length / 10;
      add(new THREE.CylinderGeometry(r, r, h, 24));
      const cap = new THREE.CylinderGeometry(r * 0.6, r * 0.6, h * 0.15, 16); cap.translate(0, h * 0.55, 0); add(cap, material('yellow', wire));
      break;
    }
    case 'box': add(new THREE.BoxGeometry(p.width, p.height, p.depth)); break;
    case 'tube': { const geo = new THREE.CylinderGeometry(p.diameter / 2, p.diameter / 2, p.length, 20); geo.rotateX(Math.PI / 2); add(geo); break; }
    case 'ellipsoid': { const m = add(new THREE.SphereGeometry(0.5, 28, 18)); m.scale.set(p.width, p.height, p.depth); break; }
    case 'canopy': { const m = add(new THREE.SphereGeometry(0.5, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2)); m.scale.set(p.width, p.height * 2, p.length); break; }
    case 'wheel': {
      const r = p.diameter / 2, geo = new THREE.CylinderGeometry(r, r, p.width, 24); geo.rotateZ(Math.PI / 2); add(geo);
      const hub = new THREE.CylinderGeometry(r * 0.45, r * 0.45, p.width * 1.05, 14); hub.rotateZ(Math.PI / 2); add(hub, material('metal', wire));
      break;
    }
    case 'strut': add(new THREE.CylinderGeometry(p.diameter / 2, p.diameter / 2, p.length, 12)); break;
  }
  return g;
}

const D2R = Math.PI / 180;
function place(obj, pos, rot) { obj.position.set(pos[0], pos[1], pos[2]); obj.rotation.set(rot[0] * D2R, rot[1] * D2R, rot[2] * D2R); }

// Build the whole design. Returns { root, objects: Map(partId -> [main, mirror?]), stats }
export function buildDesign(design, { wire = false } = {}) {
  const root = new THREE.Group(), objects = new Map();
  for (const part of design.parts) {
    const list = [];
    const main = partObject(part, wire); place(main, part.pos, part.rot);
    main.userData.partId = part.id; root.add(main); list.push(main);
    if (part.mirror) {                                     // reflection across the centre plane (x -> -x)
      const m = partObject(part, wire);
      place(m, [-part.pos[0], part.pos[1], part.pos[2]], [part.rot[0], -part.rot[1], -part.rot[2]]);
      if (part.type === 'propeller') m.userData.dir *= -1;  // a mirrored prop spins the other way
      m.userData.partId = part.id; m.userData.mirror = true; root.add(m); list.push(m);
    }
    objects.set(part.id, list);
  }
  const bal = balance(design, objects);
  return { root, objects, balance: bal, stats: stats(design, root, bal) };
}

// ---------- Weight & balance ----------
// Each part's weight acts at the centre of its shape (and its mirror copy's).
// Planes: CG as % of the main wing's mean aerodynamic chord (MAC).
// Multirotors: CG offset from the centre of the propellers.
// Main wing: the one marked 'main', else (imported / custom designs) the largest
// wing that isn't the stabilizer. Used by both stats() and balance().
function mainWing(design) {
  return design.parts.find(p => p.role === 'main' && p.type === 'wing')
    || design.parts.filter(p => p.type === 'wing' && p.role !== 'stab').sort((a, b) => b.p.span * b.p.rootChord - a.p.span * a.p.rootChord)[0];
}

export function balance(design, objects) {
  let M = 0, thrust = 0; const c = new THREE.Vector3(), tmp = new THREE.Vector3(), box = new THREE.Box3();
  for (const part of design.parts) {
    const m = Math.max(0, +part.mass || 0), objs = objects.get(part.id) || [];
    for (const o of objs) {
      if (m) { box.setFromObject(o); if (!box.isEmpty()) { box.getCenter(tmp); c.addScaledVector(tmp, m); M += m; } }
      if (part.type === 'motor' && +part.thrust) thrust += +part.thrust;
    }
  }
  const out = { mass: M, thrust, cg: M ? c.divideScalar(M) : null };
  const wing = mainWing(design);
  if (wing && out.cg) {
    const w = wing.p, lam = w.taper, half = w.span / 2;
    const mac = ((2 / 3) * w.rootChord * (1 + lam + lam * lam) / (1 + lam || 1)) || 1;
    const yMac = (w.span / 6) * (1 + 2 * lam) / (1 + lam || 1);               // spanwise station of the MAC
    const zLE = wing.pos[2] - yMac * Math.tan(w.sweep * D2R) + 0.25 * mac;  // MAC leading edge (z forward)
    const area = (w.span * w.rootChord * (1 + lam) / 2) || 1;
    const tailed = design.parts.some(p => p.role === 'stab') || design.parts.some(p => p.type === 'fin' && !p.mirror);
    out.wing = { mac, zLE, area, half, y: wing.pos[1], pct: (zLE - out.cg.z) / mac * 100,
      range: tailed ? [25, 33] : null, loading: M / (area / 100) };
    if (out.wing.range && (out.wing.pct < out.wing.range[0] || out.wing.pct > out.wing.range[1])) {
      const bat = design.parts.find(p => /batter/i.test(p.name) && +p.mass > 0);
      if (bat) {
        const zT = zLE - 0.29 * mac, k = bat.mirror ? 2 : 1;
        out.fix = { part: bat.id, name: bat.name, dz: (zT - out.cg.z) * M / (bat.mass * k) };
      }
    }
  }
  const props = [];
  for (const p of design.parts.filter(q => q.type === 'propeller')) { props.push([p.pos[0], p.pos[2]]); if (p.mirror) props.push([-p.pos[0], p.pos[2]]); }
  if (!out.wing && props.length >= 3 && out.cg) {
    const cx = props.reduce((a, q) => a + q[0], 0) / props.length, cz = props.reduce((a, q) => a + q[1], 0) / props.length;
    out.multi = { offset: Math.hypot(out.cg.x - cx, out.cg.z - cz), dx: out.cg.x - cx, dz: out.cg.z - cz };
  }
  return out;
}

// Free temporary geometries created for measurement/balancing (materials are shared).
function disposeRoot(root) { root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }

// Move the battery so a plane's CG sits at about 29% MAC (inside its fuselage if possible)
export function autoBalance(design) {
  const tmp = buildDesign(design);
  const b = balance(design, tmp.objects);
  disposeRoot(tmp.root);
  if (!b.fix) return null;
  const bat = design.parts.find(p => p.id === b.fix.part);
  bat.pos[2] = +(bat.pos[2] + b.fix.dz).toFixed(1);
  return b.fix;
}

// ---------- Numbers (geometry only; no guessed performance) ----------
function stats(design, root, bal = {}) {
  const box = new THREE.Box3().setFromObject(root), size = box.isEmpty() ? new THREE.Vector3() : box.getSize(new THREE.Vector3());
  const out = [
    { label: 'Width', value: `${size.x.toFixed(0)} cm` }, { label: 'Length', value: `${size.z.toFixed(0)} cm` },
    { label: 'Height', value: `${size.y.toFixed(0)} cm` }, { label: 'Parts', value: String(design.parts.reduce((n, p) => n + (p.mirror ? 2 : 1), 0)) },
  ];
  const wing = mainWing(design);
  if (wing) {
    const w = wing.p, lam = w.taper, area = w.span * w.rootChord * (1 + lam) / 2;
    const mac = (2 / 3) * w.rootChord * (1 + lam + lam * lam) / (1 + lam || 1);
    if (area > 0 && mac > 0) {
      out.push({ label: 'Wing area', value: `${(area / 100).toFixed(1)} dm²` }, { label: 'Aspect ratio', value: (w.span * w.span / area).toFixed(1) },
               { label: 'Mean chord', value: `${mac.toFixed(1)} cm` });
      const stab = design.parts.find(p => p.role === 'stab' && p.type === 'wing');
      if (stab) {
        const s = stab.p, sh = s.span * s.rootChord * (1 + s.taper) / 2, lh = Math.abs(wing.pos[2] - stab.pos[2]);
        out.push({ label: 'Tail volume (Vh)', value: (sh * lh / (area * mac)).toFixed(2), hint: 'Rule of thumb for trainers: about 0.4–0.6' });
      }
    }
  }
  // Propeller clearance: closest pair of propellers (works for any multirotor)
  const props = [];
  for (const p of design.parts.filter(q => q.type === 'propeller')) {
    const r = p.p.diameter * 2.54 / 2;
    props.push({ c: new THREE.Vector3(...p.pos), r });
    if (p.mirror) props.push({ c: new THREE.Vector3(-p.pos[0], p.pos[1], p.pos[2]), r });
  }
  if (props.length >= 2) {
    let gap = Infinity;
    for (let i = 0; i < props.length; i++) for (let j = i + 1; j < props.length; j++) gap = Math.min(gap, props[i].c.distanceTo(props[j].c) - props[i].r - props[j].r);
    out.push({ label: 'Closest prop gap', value: `${gap.toFixed(1)} cm`, warn: gap < 1,
               hint: gap < 0 ? 'Propellers overlap: smaller props or move motors apart' : gap < 1 ? 'Very tight: props may touch' : '' });
  }
  // Propeller clearance to everything else (frame, mast, battery, antenna…).
  // Each propeller is a thin disc; the distance from every point of the other
  // parts' shapes (corners, and where their edges cross the disc's plane) to that
  // disc is measured. Motors, spinners and other propellers are left out.
  const pc = propClearance(design, root);
  if (pc) out.push({ label: 'Prop clearance', value: pc.gap <= 0 ? 'touching' : `${pc.gap.toFixed(1)} cm`, warn: pc.gap < 1,
    hint: pc.gap <= 0 ? `${pc.prop} hits ${pc.part}: move one of them.` : pc.gap < 1 ? `${pc.prop} is very close to ${pc.part}: blades flex, keep 1 cm or more.` : `Closest: ${pc.prop} to ${pc.part}.` });
  out.push({ section: 'Weight & balance' });
  if (!bal.mass) { out.push({ label: 'Total weight', value: '—', hint: 'Select a part and enter its weight (g) to see the balance.' }); return out; }
  out.push({ label: 'Total weight', value: bal.mass >= 1000 ? `${(bal.mass / 1000).toFixed(2)} kg` : `${Math.round(bal.mass)} g` });
  if (bal.wing) {
    const w = bal.wing, [lo, hi] = w.range || [];
    out.push({ label: 'Wing loading', value: `${w.loading.toFixed(0)} g/dm²` });
    out.push({ label: 'CG position', value: `${w.pct.toFixed(0)}% MAC`, warn: w.range && (w.pct < lo || w.pct > hi),
      hint: !w.range ? 'Tailless design: use the CG your airfoil or plan recommends.'
        : w.pct > hi ? `Tail-heavy: dangerous. Aim for ${lo}–${hi}% (a common rule of thumb for trainers).`
        : w.pct < lo ? `Nose-heavy: flies, but sluggish. Aim for ${lo}–${hi}%.` : `Inside ${lo}–${hi}%, the usual range for trainers.` });
    out.push({ label: 'CG from wing leading edge', value: `${(w.zLE - bal.cg.z).toFixed(1)} cm`, hint: 'Measured back from the leading edge at the mean chord.' });
    if (bal.fix) out.push({ label: `Move ${bal.fix.name}`, value: `${bal.fix.dz > 0 ? 'forward' : 'back'} ${Math.abs(bal.fix.dz).toFixed(1)} cm`, warn: true, fix: true });
  }
  if (bal.multi) out.push({ label: 'CG off center', value: `${bal.multi.offset.toFixed(1)} cm`, warn: bal.multi.offset > 1,
    hint: bal.multi.offset > 1 ? 'Shift the battery or electronics toward the middle of the motors.' : 'Well centered between the motors.' });
  if (bal.multi) {
    // Wheelbase: the longest motor-to-motor distance (the size frames are sold by: F450 = 450 mm)
    const motors = []; root.updateMatrixWorld(true);
    for (const o of root.children) { const p = design.parts.find(q => q.id === o.userData.partId); if (p && p.type === 'motor') motors.push(o.getWorldPosition(new THREE.Vector3())); }
    let wb = 0; for (let i = 0; i < motors.length; i++) for (let j = i + 1; j < motors.length; j++) wb = Math.max(wb, motors[i].distanceTo(motors[j]));
    if (wb) out.push({ label: 'Wheelbase', value: `${Math.round(wb * 10)} mm`, hint: 'Motor to motor across the frame (how frames are sized).' });
  }
  if (bal.multi && bal.thrust) {
    const pct = bal.mass / bal.thrust * 100;
    out.push({ label: 'Hover needs', value: `~${Math.round(pct)} % of full thrust`, warn: pct > 60,
      hint: pct > 60 ? 'Little left for control and wind: lighter build or stronger motors.' : 'Leaves room for control and wind. Throttle position is not linear with thrust.' });
  }
  if (bal.thrust) out.push({ label: 'Thrust / weight', value: (bal.thrust / bal.mass).toFixed(2), warn: bal.thrust / bal.mass < (bal.multi ? 2 : 0.6),
    hint: bal.multi ? 'Multirotors want about 2 or more.' : 'Trainers fly fine from about 0.6–0.8; aerobatics want 1+.' });
  // Rough hover endurance for a multirotor. No motor data here, so a typical
  // efficiency: about 7 g of thrust per watt at hover for 2212-size motors with
  // 10" props (check your motor's datasheet table), and 80 % of the pack used.
  if (bal.multi && bal.mass > 0) {
    const bat = design.parts.find(p => /batter|lipo/i.test(p.name));
    const mAh = (bat && +(bat.name.match(/(\d{3,5})\s*mAh/i) || [])[1]) || (typeof Settings !== 'undefined' ? +Settings.get().capacityMah : 0);
    const cells = Math.max(1, (bat && +(bat.name.match(/(\d)\s*S\b/) || [])[1]) || (typeof Settings !== 'undefined' ? +Settings.get().cells : 3) || 3);
    const watts = bal.mass / 7, amps = watts / (cells * 3.7);
    if (mAh && amps > 0) {
      const min = 0.8 * mAh / 1000 / amps * 60;
      out.push({ label: 'Hover estimate', value: `~${Math.round(min)} min`, warn: min < 6,
        hint: `Rough: ~${Math.round(watts)} W, ~${amps.toFixed(1)} A from ${cells}S ${mAh} mAh (typical 7 g/W, 80 % of the pack). Real flying uses more than hovering.` });
    }
  }
  if (design.parts.some(p => p.estimate)) out.push({ note: 'Weights marked “typical” are rough estimates: weigh your parts and type the real values.' });
  return out;
}

function propClearance(design, root) {
  root.updateMatrixWorld(true);
  const byId = new Map(design.parts.map(p => [p.id, p])), props = [], others = [], spinners = [];
  for (const o of root.children) {
    const p = byId.get(o.userData.partId); if (!p) continue;
    if (p.type === 'propeller') props.push({ o, r: p.p.diameter * 2.54 / 2, name: p.name });
    else if (p.type === 'spinner') spinners.push({ c: o.getWorldPosition(new THREE.Vector3()), r: p.p.diameter / 2 });
    else if (p.type !== 'motor') others.push({ o, name: p.name });
  }
  if (!props.length || !others.length) return null;
  let best = null;
  const v = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Matrix4();
  for (const pr of props) {
    const inv = pr.o.matrixWorld.clone().invert(), r = pr.r, at = pr.o.getWorldPosition(new THREE.Vector3());
    // The hub (or the spinner covering it) sits on the shaft: only the blades,
    // from the hub's edge out to the tip, need room.
    const sp = spinners.find(q => q.c.distanceTo(at) < 4), rh = Math.min(r * 0.5, sp ? sp.r : 1.2);
    // distance from a point (in the propeller's own frame: disc in x/y, axis z) to the blades' ring
    const dist = q => { const d = Math.hypot(q.x, q.y); return d < rh ? Math.hypot(rh - d, q.z) : d <= r ? Math.abs(q.z) : Math.hypot(d - r, q.z); };
    for (const ot of others) {
      let g = Infinity;
      ot.o.traverse(mesh => {
        if (!mesh.isMesh || mesh.userData.noPick || !mesh.geometry) return;
        const pos = mesh.geometry.attributes.position, idx = mesh.geometry.index; if (!pos) return;
        m.multiplyMatrices(inv, mesh.matrixWorld);
        const pts = new Array(pos.count);
        for (let i = 0; i < pos.count; i++) { pts[i] = v.fromBufferAttribute(pos, i).applyMatrix4(m).clone(); g = Math.min(g, dist(pts[i])); }
        const tri = idx ? idx.count : pos.count;
        for (let t = 0; t < tri; t += 3) {
          const ids = idx ? [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)] : [t, t + 1, t + 2];
          for (let e = 0; e < 3; e++) {
            const p1 = pts[ids[e]], p2 = pts[ids[(e + 1) % 3]];
            if ((p1.z > 0) !== (p2.z > 0)) { const k = p1.z / (p1.z - p2.z); c.copy(p1).lerp(p2, k); g = Math.min(g, dist(c)); }   // edge crosses the disc's plane
          }
        }
      });
      if (g < Infinity && (!best || g < best.gap)) best = { gap: g, prop: pr.name, part: ot.name };
    }
  }
  if (best) best.gap = Math.max(0, best.gap - 0.15);    // blades have some thickness
  return best;
}

// ---------- Templates ----------
let seq = 0;
const uid = () => `p${Date.now().toString(36)}${(seq++).toString(36)}`;
const part = (type, name, color, pos, rot, p, extra = {}) => ({ id: uid(), type, name, color, pos, rot, mirror: false, p, ...extra });
// Typical weight (g): a rough estimate, flagged so the app can remind you to weigh the real part
const g = (p, mass) => Object.assign(p, { mass, estimate: true });
const WING = (span, root, taper, dihedral, extra = {}) => ({ span, rootChord: root, taper, dihedral, sweep: 0, thickness: 12, camber: 2, ...extra });

// Rotation (degrees) that points a vertical strut from a to b
function strutBetween(name, color, a, b, dia) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), dir = B.clone().sub(A);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  const e = new THREE.Euler().setFromQuaternion(q);
  const mid = A.add(B).multiplyScalar(0.5);
  return part('strut', name, color, [mid.x, mid.y, mid.z], [e.x / D2R, e.y / D2R, e.z / D2R], { length: dir.length(), diameter: dia });
}

function planeTemplate(kind) {
  const isC = kind === 'cessna', shape = isC ? 'cabin' : 'teardrop';
  const L = isC ? 78 : 77, W = isC ? 10 : 9.8, H = isC ? 12.6 : 10.6;
  const zAt = t => L / 2 - t * L, S = t => fuseSample(shape, t);
  const parts = [part('fuselage', 'Fuselage', 'white', [0, 0, 0], [0, 0, 0], { length: L, width: W, height: H, shape })];
  const wingT = isC ? 0.34 : 0.36, ws = S(wingT), chord = isC ? 17 : 15.8, span = isC ? 106 : 112, dih = isC ? 2 : 5, taper = isC ? 0.78 : 0.54;
  const wingY = isC ? ws.y * H + ws.h * H * 0.48 : ws.y * H - ws.h * H * 0.25, wingZ = zAt(wingT);
  parts.push(part('wing', 'Main wing', 'white', [0, wingY, wingZ], [0, 0, 0], WING(span, chord, taper, dih, { sweep: isC ? 0 : 2 }), { role: 'main' }));
  const tipC = chord * taper, tipY = wingY + (span / 2) * Math.tan(dih * D2R), tipZ = wingZ - (span / 2) * Math.tan((isC ? 0 : 2) * D2R);
  if (isC) {
    parts.push(part('ellipsoid', 'Wingtip', 'yellow', [span / 2 + 0.6, tipY + tipC * 0.01, tipZ - tipC * 0.24], [0, 0, 0], { width: 2.2, height: tipC * 0.11, depth: tipC * 1.0 }, { mirror: true }));
    const a = [W * ws.w * 0.45, ws.y * H - ws.h * H * 0.3, wingZ - chord * 0.1], xs = span * 0.28;
    parts.push({ ...strutBetween('Wing strut', 'white', a, [xs, wingY + xs * Math.tan(dih * D2R) - chord * 0.02, wingZ - chord * 0.1], Math.max(0.6, W * 0.06)), mirror: true });
    // Windshield tucked cleanly in front of the high wing + coaxial side/Omni-Vision window shell
    const ws1 = S(0.24);
    parts.push(part('canopy', 'Windshield', 'glass', [0, ws1.y * H + ws1.h * H * 0.14, zAt(0.25)], [0, 0, 0], { width: W * 0.88, height: H * 0.38, length: L * 0.19 }));
    const cs = S(0.39);
    parts.push(part('ellipsoid', 'Cabin windows', 'glass', [0, cs.y * H + H * 0.18, zAt(0.39)], [0, 0, 0], { width: W * 1.01, height: H * 0.25, depth: L * 0.24 }));
  } else {
    parts.push(part('fin', 'Winglet', 'yellow', [span / 2 - 0.1, tipY - 0.1, tipZ + tipC * 0.22], [0, 0, -14], { rootChord: tipC * 0.92, tipChord: tipC * 0.38, height: 5.8, sweep: tipC * 0.62, thick: 0.42 }, { mirror: true }));
    const sc = S(0.31);
    parts.push(part('canopy', 'Canopy', 'glass', [0, sc.y * H + sc.h * H * 0.30, zAt(0.32)], [0, 0, 0], { width: W * 0.90, height: H * 0.56, length: L * 0.42 }));
  }
  const stT = isC ? 0.46 : 0.30, sW = S(stT);
  parts.push(part('ellipsoid', 'Stripe', 'yellow', [W * sW.w / 2 - 0.08, sW.y * H - H * 0.05, zAt(stT)], [0, isC ? -4 : -2, 0], { width: 0.35, height: H * 0.075, depth: L * (isC ? 0.42 : 0.24) }, { mirror: true }));
  // Tail
  const ts = S(0.9), hChord = isC ? 9.5 : 8.5, vH = isC ? 13.5 : 15, finRoot = hChord * 1.35, finBaseY = ts.y * H + ts.h * H * 0.26, finLeZ = zAt(0.97) + finRoot * 0.85;
  parts.push(part('fin', 'Fin', 'yellow', [0, finBaseY, finLeZ], [0, 0, 0], { rootChord: finRoot, tipChord: finRoot * 0.55, height: vH, sweep: finRoot * (isC ? 0.58 : 0.42), thick: Math.max(0.5, W * 0.06) }));
  if (isC) {
    parts.push(part('fin', 'Dorsal fin', 'white', [0, finBaseY + 0.9, finLeZ + 8.5], [0, 0, 0], { rootChord: 9.0, tipChord: 1.5, height: 3.6, sweep: 7.8, thick: Math.max(0.45, W * 0.055) }));
  } else {
    parts.push(part('ellipsoid', 'Tail bullet', 'yellow', [0, finBaseY + vH + 0.1, finLeZ - finRoot * 0.35 - hChord * 0.5], [0, 0, 0], { width: 1.6, height: 1.6, depth: 7.5 }));
  }
  const stabPos = isC ? [0, ts.y * H, zAt(0.95) + hChord * 0.35] : [0, finBaseY + vH - hChord * 0.04, finLeZ - finRoot * 0.35 - hChord * 0.5];
  parts.push(part('wing', 'Horizontal stabilizer', 'white', stabPos, [0, 0, 0], WING(isC ? 35 : 32, hChord, 0.65, 0, { sweep: 5, thickness: 8, camber: 0 }), { role: 'stab' }));
  // Nose (prop sits > 1.2 cm ahead of nose tip so blade flex clearance check is clean)
  const n = S(0);
  parts.push(part('spinner', 'Spinner', 'yellow', [0, n.y * H, L / 2 + 2.6], [0, 0, 0], { diameter: W * n.w * 0.85, length: 3.6 }));
  parts.push(part('propeller', 'Propeller', 'black', [0, n.y * H, L / 2 + 1.4], [0, 0, 0], { diameter: 9, blades: 2, spin: 'cw' }));
  // Landing gear
  const bottom = t => { const s = S(t); return s.y * H - s.h * H / 2; }, wr = Math.max(1.2, H * 0.19), ww = wr * 0.7, gy = bottom(0.38) - H * 0.55;
  const foot = [Math.max(W * 0.95, span * 0.11), gy + wr, zAt(0.42)];
  parts.push({ ...strutBetween('Main gear leg', isC ? 'metal' : 'white', [W * 0.3, bottom(0.38) + 0.3, zAt(0.4)], foot, Math.max(0.55, W * 0.06)), mirror: true });
  parts.push(part('wheel', 'Main wheel', 'black', foot, [0, 0, 0], { diameter: wr * 2, width: ww }, { mirror: true }));
  if (!isC) parts.push(part('ellipsoid', 'Wheel fairing', 'white', [foot[0], foot[1] + wr * 0.38, foot[2]], [0, 0, 0], { width: ww * 1.9, height: wr * 2.0, depth: wr * 4.4 }, { mirror: true }));
  const nf = [0, gy + wr * 0.85, zAt(0.08)];
  parts.push(strutBetween('Nose gear leg', 'metal', [0, bottom(0.09) + 0.3, zAt(0.10)], nf, Math.max(0.5, W * 0.055)));
  parts.push(part('wheel', 'Nose wheel', 'black', nf, [0, 0, 0], { diameter: wr * 1.65, width: ww * 0.9 }));
  if (!isC) parts.push(part('ellipsoid', 'Nose wheel fairing', 'white', [0, nf[1] + wr * 0.32, nf[2]], [0, 0, 0], { width: ww * 1.6, height: wr * 1.7, depth: wr * 3.6 }));
  // Electronics inside (typical weights for a ~1 m foam trainer: replace with your scale readings)
  const inside = t => { const q = S(t); return q.y * H; };
  parts.push(g(part('motor', 'Motor 2814', 'black', [0, n.y * H, L / 2 - 2], [90, 0, 0], { diameter: 35, length: 30 }), 70));
  parts.push(g(part('box', 'Battery 3S 2200', 'yellow', [0, inside(0.2), zAt(0.2)], [0, 0, 0], { width: 3.4, height: 2.4, depth: 10.5 }), 180));
  parts.push(g(part('box', 'ESC 30A', 'blue', [0, inside(0.1) - H * 0.2, zAt(0.1)], [0, 0, 0], { width: 2.5, height: 1, depth: 5 }), 30));
  parts.push(g(part('box', 'Receiver', 'green', [0, inside(0.36), zAt(0.36)], [0, 0, 0], { width: 2.4, height: 1.2, depth: 4 }), 10));
  parts.push(g(part('box', 'Elevator/rudder servo', 'blue', [W * 0.18, inside(0.44), zAt(0.44)], [0, 0, 0], { width: 1.1, height: 2.0, depth: 2.1 }, { mirror: true }), 9));
  parts.push(g(part('box', 'Aileron servo', 'blue', [span * 0.22, wingY + 0.15, wingZ - chord * 0.15], [0, 0, 0], { width: 2.0, height: 0.7, depth: 1.5 }, { mirror: true }), 9));
  const W8 = { Fuselage: 120, 'Main wing': 160, Wingtip: 2, Winglet: 4, 'Wing strut': 4, Fin: 12, 'Dorsal fin': 3, 'Tail bullet': 2, 'Horizontal stabilizer': 25, Spinner: 5, Propeller: 10,
    'Main gear leg': 8, 'Main wheel': 6, 'Wheel fairing': 4, 'Nose wheel fairing': 3, 'Nose gear leg': 8, 'Nose wheel': 5, Windshield: 3, 'Cabin windows': 3, Canopy: 6, Stripe: 1 };
  for (const q of parts) if (W8[q.name] != null) g(q, W8[q.name]);
  return parts;
}

function multirotorTemplate(arms) {
  const D = arms === 6 ? 55 : 45, armLen = D / 2, body = 11, y0 = 7, prop = arms === 6 ? 10 : 10;
  const parts = [
    part('box', 'Bottom plate', 'black', [0, y0, 0], [0, 0, 0], { width: body, height: 0.3, depth: body * 1.25 }),
    part('box', 'Top plate', 'black', [0, y0 + body * 0.32, 0], [0, 0, 0], { width: body * 0.9, height: 0.3, depth: body * 1.1 }),
    part('box', 'Flight controller', 'white', [0, y0 + body * 0.1, 0], [0, 0, 0], { width: body * 0.36, height: body * 0.08, depth: body * 0.36 }),
    part('box', 'Battery', 'yellow', [0, y0 + body * 0.32 + 1.6, 0], [0, 0, 0], { width: body * 0.42, height: body * 0.26, depth: body * 0.95 }),
  ];
  // Arms come in mirrored pairs (right side defined, left mirrored)
  const angles = arms === 6 ? [30, 90, 150] : [45, 135];
  angles.forEach((deg, i) => {
    const a = deg * D2R, dx = Math.sin(a), dz = Math.cos(a), front = dz > 0.1;
    parts.push(part('box', `Arm ${i + 1}`, front ? 'yellow' : 'white', [dx * armLen / 2, y0 + 0.6, dz * armLen / 2], [0, deg, 0], { width: 2.2, height: 1.2, depth: armLen }, { mirror: true }));
    parts.push(part('motor', `Motor ${i + 1}`, 'black', [dx * armLen, y0 + 2.4, dz * armLen], [0, 0, 0], { diameter: 28, length: 24 }, { mirror: true }));
    parts.push(part('propeller', `Propeller ${i + 1}`, 'black', [dx * armLen, y0 + 4.2, dz * armLen], [-90, 0, 0], { diameter: prop, blades: 2, spin: i % 2 ? 'cw' : 'ccw' }, { mirror: true }));
  });
  for (const z of [1, -1]) {
    parts.push(strutBetween(`Leg ${z > 0 ? 'front' : 'rear'}`, 'black', [body * 0.4, y0, z * body * 0.5], [body * 0.55, 0.4, z * body * 0.6], 0.8));
    parts[parts.length - 1].mirror = true;
  }
  // ESCs on the arms, then typical weights (an F450 frame is about 280 g; replace with your scale readings)
  angles.forEach((deg, i) => {
    const a = deg * D2R;
    parts.push(g(part('box', `ESC ${i + 1}`, 'blue', [Math.sin(a) * armLen * 0.55, y0 - 0.7, Math.cos(a) * armLen * 0.55], [0, deg, 0], { width: 2.2, height: 0.8, depth: 4.5 }, { mirror: true }), 25));
  });
  const W8 = { 'Bottom plate': 55, 'Top plate': 45, 'Flight controller': 20, Battery: 180 };
  for (const q of parts) {
    if (W8[q.name] != null) g(q, W8[q.name]);
    else if (/^Arm /.test(q.name)) g(q, arms === 6 ? 30 : 45);
    else if (/^Motor /.test(q.name)) g(q, 55);
    else if (/^Propeller /.test(q.name)) g(q, 10);
    else if (/^Leg /.test(q.name)) g(q, 8);
  }
  return parts;
}

function flyingWingTemplate() {
  return [
    part('wing', 'Wing', 'white', [0, 3, 0], [0, 0, 0], WING(110, 30, 0.45, 1, { sweep: 25, thickness: 11, camber: 0 }), { role: 'main' }),
    part('ellipsoid', 'Center pod', 'white', [0, 3.5, 2], [0, 0, 0], { width: 9, height: 6, depth: 34 }),
    part('canopy', 'Camera dome', 'glass', [0, 5.6, 10], [0, 0, 0], { width: 5, height: 2.5, length: 9 }),
    part('fin', 'Winglet', 'yellow', [55, 9.5, -17], [0, 0, 0], { rootChord: 10, tipChord: 6, height: 10, sweep: 4, thick: 0.4 }, { mirror: true }),
    part('motor', 'Motor', 'black', [0, 3.5, -24], [90, 0, 0], { diameter: 28, length: 26 }),   // on a short mount behind the root trailing edge, so the prop clears the swept wing
    part('propeller', 'Pusher prop', 'black', [0, 3.5, -26.5], [0, 0, 0], { diameter: 8, blades: 2, spin: 'ccw' }),
    part('box', 'Battery 3S 1300', 'yellow', [0, 3.8, -2], [0, 0, 0], { width: 3.4, height: 2.2, depth: 7.5 }),
    part('box', 'ESC 20A', 'blue', [0, 3.6, -9], [0, 0, 0], { width: 2.2, height: 0.9, depth: 4 }),
    part('box', 'Receiver', 'green', [0, 3.8, -2], [0, 0, 0], { width: 2.4, height: 1.2, depth: 4 }),
    part('box', 'Elevon servo', 'blue', [18, 3.6, -14], [0, 0, 0], { width: 2.3, height: 1.2, depth: 2.2 }, { mirror: true }),
  ].map(q => g(q, { Wing: 150, 'Center pod': 40, 'Camera dome': 5, Winglet: 6, Motor: 60, 'Pusher prop': 8, 'Battery 3S 1300': 120, 'ESC 20A': 20, Receiver: 10, 'Elevon servo': 9 }[q.name] ?? 0));
}

function gliderTemplate() {
  return [
    part('fuselage', 'Pod', 'white', [0, 6, 12], [0, 0, 0], { length: 40, width: 6.5, height: 8, shape: 'pod' }),
    part('tube', 'Tail boom', 'white', [0, 7, -34], [0, 0, 0], { diameter: 1.8, length: 56 }),
    part('canopy', 'Canopy', 'glass', [0, 9, 20], [0, 0, 0], { width: 5.5, height: 3, length: 16 }),
    part('wing', 'Main wing', 'white', [0, 10.5, 8], [0, 0, 0], WING(200, 16, 0.55, 4, { thickness: 10, camber: 3 }), { role: 'main' }),
    part('wing', 'Horizontal stabilizer', 'white', [0, 7.4, -58], [0, 0, 0], WING(40, 8, 0.7, 0, { thickness: 8, camber: 0 }), { role: 'stab' }),
    part('fin', 'Fin', 'yellow', [0, 7.4, -52], [0, 0, 0], { rootChord: 10, tipChord: 6, height: 14, sweep: 5, thick: 0.5 }),
    part('spinner', 'Spinner', 'yellow', [0, 6, 34.5], [0, 0, 0], { diameter: 3.5, length: 3 }),
    part('propeller', 'Folding prop', 'black', [0, 6, 33.5], [0, 0, 0], { diameter: 10, blades: 2, spin: 'cw' }),
    part('motor', 'Motor', 'black', [0, 6, 30.5], [90, 0, 0], { diameter: 28, length: 26 }),
    part('box', 'Battery 3S 1300', 'yellow', [0, 6, 18], [0, 0, 0], { width: 3, height: 2.2, depth: 7.5 }),
    part('box', 'ESC 20A', 'blue', [0, 5, 24], [0, 0, 0], { width: 2.2, height: 0.9, depth: 4 }),
    part('box', 'Receiver', 'green', [0, 6, 8], [0, 0, 0], { width: 2.4, height: 1.2, depth: 4 }),
    part('box', 'Tail servo', 'blue', [1.4, 6, 2], [0, 0, 0], { width: 1.2, height: 2.2, depth: 2.3 }, { mirror: true }),
  ].map(q => g(q, { Pod: 60, 'Tail boom': 25, Canopy: 5, 'Main wing': 220, 'Horizontal stabilizer': 15, Fin: 8, Spinner: 4, 'Folding prop': 10,
    Motor: 50, 'Battery 3S 1300': 120, 'ESC 20A': 20, Receiver: 10, 'Tail servo': 9 }[q.name] ?? 0));
}

// ---------- Hangar-X example project (quadcopter-new + rc-link-new) ----------

// F450 quad with the ESP32 flight controller and its sensors (see quadcopter-new/WIRING.md).
// Weights are typical values: weigh your parts.
function hxQuadTemplate() {
  const y0 = 7, top = y0 + 11 * 0.32;                       // bottom plate / top plate height (as multirotorTemplate)
  // Start from the F450 template, then replace its mirrored arm/motor/prop/ESC pairs
  // with four individual ones in the YMFC numbering used everywhere else (firmware,
  // schematic, setup-menu motor test): 1 front-right CCW, 2 rear-right CW,
  // 3 rear-left CCW, 4 front-left CW. Axes: nose = +z, up = +y, so RIGHT = -x.
  const parts = multirotorTemplate(4).filter(p => p.name !== 'Flight controller' && !/^(Arm|Motor|Propeller|ESC) /.test(p.name));
  const bat = parts.find(p => p.name === 'Battery');
  bat.name = 'Battery 3S 3300 mAh'; g(bat, 270);
  const armLen = 45 / 2;
  const MOTORS = [[1, 'front-right', -45, 'ccw'], [2, 'rear-right', -135, 'cw'], [3, 'rear-left', 135, 'ccw'], [4, 'front-left', 45, 'cw']];
  for (const [n, where, deg, spin] of MOTORS) {
    const a = deg * D2R, dx = Math.sin(a), dz = Math.cos(a), front = dz > 0;
    parts.push(
      g(part('box', `Arm ${n} (${where})`, front ? 'yellow' : 'white', [dx * armLen / 2, y0 + 0.6, dz * armLen / 2], [0, deg, 0], { width: 2.2, height: 1.2, depth: armLen }), 45),
      // Typical max thrust for a ~1000 KV motor with a 10x4.5 prop on 3S: a rough figure,
      // replace it with your motor's datasheet value (it drives thrust/weight).
      Object.assign(g(part('motor', `Motor ${n} (${where}, ${spin.toUpperCase()})`, 'black', [dx * armLen, y0 + 2.4, dz * armLen], [0, 0, 0], { diameter: 28, length: 24 }), 55), { thrust: 800 }),
      g(part('propeller', `Propeller ${n} (${spin.toUpperCase()})`, 'black', [dx * armLen, y0 + 4.2, dz * armLen], [-90, 0, 0], { diameter: 10, blades: 2, spin }), 10),
      g(part('box', `ESC ${n}`, 'blue', [dx * armLen * 0.55, y0 - 0.7, dz * armLen * 0.55], [0, deg, 0], { width: 2.2, height: 0.8, depth: 4.5 }), 25),
    );
  }
  parts.push(
    g(part('box', 'ESP32 flight controller', 'black', [0, y0 + 0.6, -0.6], [0, 0, 0], { width: 2.8, height: 0.4, depth: 5.5 }), 10),
    g(part('box', 'MPU-6050 (center, on foam)', 'blue', [0, y0 + 1.15, 1.7], [0, 0, 0], { width: 1.6, height: 0.3, depth: 2.1 }), 3),
    g(part('box', 'Barometer BMP280 (under foam)', 'white', [2.3, y0 + 1.1, -2.4], [0, 0, 0], { width: 1.3, height: 0.7, depth: 1.3 }), 2),
    g(part('box', 'Receiver (Nano + nRF24)', 'green', [-2.5, y0 + 1.2, -2.2], [0, 0, 0], { width: 1.9, height: 0.9, depth: 4.5 }), 12),
    g(part('strut', 'nRF24 antenna', 'black', [-3.6, top + 3.2, -4.2], [0, 0, 0], { length: 6, diameter: 0.6 }), 3),
    g(part('box', 'Power module (5V + battery sense)', 'red', [0, y0 - 0.55, -4.2], [0, 0, 0], { width: 2.3, height: 0.8, depth: 3 }), 15),
    g(part('strut', 'GPS mast', 'metal', [0, top + 5, -5.6], [0, 0, 0], { length: 10, diameter: 0.8 }), 8),
    g(part('tube', 'GPS + compass (M8N)', 'black', [0, top + 10.6, -5.6], [90, 0, 0], { diameter: 5, length: 1.2 }), 22),
    g(part('tube', 'Buzzer', 'black', [2.3, y0 + 1.2, 2.6], [90, 0, 0], { diameter: 1.2, length: 0.9 }), 2),
    g(part('box', 'OLED 0.96" I²C (optional)', 'blue', [0, top + 0.35, 4.3], [0, 0, 0], { width: 2.5, height: 0.35, depth: 2.3 }), 3),
    g(part('tube', 'Status light (RGB)', 'green', [3.6, top + 0.45, 1.1], [90, 0, 0], { diameter: 0.6, length: 0.7 }), 1),
  );
  return parts;
}

// The DIY transmitter (see rc-link-new/WIRING.md): ESP32 + nRF24 + two sticks in a case.
function hxTxTemplate() {
  const y = 3;                                               // top of the case
  return [
    g(part('box', 'Case (old toy transmitter)', 'black', [0, 1.5, 0], [0, 0, 0], { width: 18, height: 3, depth: 11 }), 70),
    g(part('ellipsoid', 'Grip', 'black', [6.5, 0.2, 1], [0, 0, 0], { width: 4.5, height: 3, depth: 8 }, { mirror: true }), 10),
    g(part('tube', 'Stick base', 'metal', [4.5, y + 0.2, 0.8], [90, 0, 0], { diameter: 3.4, length: 0.4 }, { mirror: true }), 12),
    part('strut', 'Stick', 'metal', [4.5, y + 2, 0.8], [0, 0, 0], { length: 3.4, diameter: 0.5 }, { mirror: true }),
    part('ellipsoid', 'Stick knob', 'yellow', [4.5, y + 3.8, 0.8], [0, 0, 0], { width: 1.2, height: 0.9, depth: 1.2 }, { mirror: true }),
    part('strut', 'Arm switch', 'red', [-6.8, y + 0.7, -4], [0, 0, 0], { length: 1.4, diameter: 0.35 }),
    part('strut', 'Mode switch (3-pos)', 'white', [6.8, y + 0.7, -4], [0, 0, 0], { length: 1.4, diameter: 0.35 }),
    part('strut', 'Aux switch (3-pos)', 'yellow', [5.2, y + 0.7, -4], [0, 0, 0], { length: 1.4, diameter: 0.35 }),
    g(part('strut', 'nRF24 antenna (PA+LNA)', 'black', [7.5, y + 5, -5], [0, 0, 0], { length: 10, diameter: 0.9 }), 8),
    g(part('box', 'ESP32 + nRF24 + adapter (inside)', 'blue', [0, 1.4, -2.5], [0, 0, 0], { width: 5.5, height: 0.8, depth: 2.8 }), 24),
    g(part('box', '4×AA batteries (inside, 4.8–6 V)', 'yellow', [0, 0.9, 2.4], [0, 0, 0], { width: 5.8, height: 1.5, depth: 5.2 }), 95),
    g(part('tube', 'Buzzer', 'black', [0, y + 0.3, -3.8], [90, 0, 0], { diameter: 1.2, length: 0.5 }), 2),
    g(part('box', 'OLED 0.96" I²C (optional)', 'blue', [0, y + 0.2, 0.2], [0, 0, 0], { width: 2.9, height: 0.3, depth: 2.2 }), 3),
    g(part('box', 'Power switch', 'yellow', [0, y + 0.2, 2.7], [0, 0, 0], { width: 1.6, height: 0.35, depth: 0.6 }), 2),
    g(part('tube', 'Status light (RGB)', 'green', [1.6, y + 0.25, 2.7], [90, 0, 0], { diameter: 0.5, length: 0.6 }), 1),
  ];
}

// Hangar-X Cessna 172 (see Project-C): foam-board trainer with 2814 motor, 30A ESC BEC, Nano rx, 4x 9g servos.
function hxCessnaTemplate(kind = 'cessna') {
  const parts = planeTemplate(kind);
  const mot = parts.find(p => /^Motor/.test(p.name)); if (mot) mot.thrust = 900;
  const rx = parts.find(p => p.name === 'Receiver'); if (rx) { rx.name = 'Receiver (Nano rx + nRF24)'; g(rx, 12); }
  const esc = parts.find(p => /^ESC/.test(p.name)); if (esc) { esc.name = 'ESC 30A (5V BEC -> Nano & servos)'; g(esc, 28); }
  return parts;
}

export const TEMPLATES = {
  cessna: { label: 'Cessna 172 style', build: () => planeTemplate('cessna') },
  da40:   { label: 'DA-40 style', build: () => planeTemplate('da40') },
  quad:   { label: 'Quadcopter (X)', build: () => multirotorTemplate(4) },
  hex:    { label: 'Hexacopter', build: () => multirotorTemplate(6) },
  flyingwing: { label: 'Flying wing', build: () => flyingWingTemplate() },
  glider: { label: 'Glider', build: () => gliderTemplate() },
  hxquad: { label: 'Hangar-X quad (ESP32 FC, GPS, baro)', build: () => hxQuadTemplate() },
  hxc172: { label: 'Hangar-X Cessna 172 (Nano rx, 2814 motor, 4 servos)', build: () => hxCessnaTemplate('cessna') },
  hxda40: { label: 'Hangar-X DA-40 (low-wing, Nano rx, 4 servos)', build: () => hxCessnaTemplate('da40') },
  hxtx:   { label: 'Hangar-X RC transmitter', build: () => hxTxTemplate() },
  blank:  { label: 'Blank', build: () => [] },
};

// New design from a template, sitting on the ground (lowest point at y = 0)
export function newDesign(name, template) {
  const d = { id: `d${Date.now().toString(36)}`, name, template, created: Date.now(), parts: TEMPLATES[template].build() };
  if (d.parts.length) {
    const tmp = buildDesign(d).root;
    const box = new THREE.Box3().setFromObject(tmp);
    disposeRoot(tmp);
    if (Number.isFinite(box.min.y)) for (const p of d.parts) p.pos[1] = +(p.pos[1] - box.min.y).toFixed(2);
  }
  for (const p of d.parts) { p.pos = p.pos.map(v => +(+v).toFixed(2)); p.rot = p.rot.map(v => +(+v).toFixed(1)); }
  autoBalance(d);                                     // planes start with the battery placed for a sensible CG
  return d;
}

// Default parameters for a part added by hand
export function newPart(type) {
  const defaults = {
    fuselage: { length: 60, width: 9, height: 11, shape: 'cabin' }, wing: WING(80, 15, 0.8, 2),
    fin: { rootChord: 12, tipChord: 7, height: 12, sweep: 5, thick: 0.5 }, propeller: { diameter: 9, blades: 2, spin: 'cw' },
    spinner: { diameter: 4, length: 4 }, motor: { diameter: 28, length: 26 }, box: { width: 5, height: 3, depth: 8 },
    tube: { diameter: 1.5, length: 40 }, ellipsoid: { width: 6, height: 6, depth: 10 }, canopy: { width: 7, height: 3.5, length: 18 },
    wheel: { diameter: 5, width: 1.8 }, strut: { length: 10, diameter: 0.6 },
  };
  const color = { propeller: 'black', motor: 'black', wheel: 'black', canopy: 'glass', strut: 'metal' }[type] || 'white';
  const rot = type === 'propeller' ? [0, 0, 0] : [0, 0, 0];
  return { id: uid(), type, name: PART_TYPES[type].label.split(' (')[0].split(' / ')[0], color, pos: [0, 10, 0], rot, mirror: false, p: { ...defaults[type] } };
}

export const uidPart = uid;

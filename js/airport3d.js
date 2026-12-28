// airport3d.js — the Sim's airport, built around the real runways and the real terminal:
// a graded airfield (smooth runways, flat apron), taxiways from the map data, an apron with
// gates, jet bridges and nose-in airliners, an ATC tower and a turning surveillance radar,
// a perimeter fence, PAPI glide-slope lights that really show red/white for your approach
// angle, approach lights and floodlights at night. Everything solid is also an obstacle:
// fly or taxi into it and you crash, like the real thing.
//
// Coordinates are the world's local metres (x = west, z = north, y = up, field = 0). The
// airport works in its own frame: u along the main runway, n across it (terminal side +).

// Our airports: the real facility positions (lat, lon). Bole (HAAB): Terminal 2 and the
// hangar / cargo complex from OpenStreetMap, the tower on the apron edge west of the terminal.
const AIRPORTS = {
  HAAB: {
    terminal: [8.98175, 38.79268],
    tower: [8.97990, 38.78860],
    radar: [8.97660, 38.80960],
    facilities: [[8.97784, 38.77998], [8.97894, 38.77971], [8.97952, 38.78137], [8.97953, 38.78553], [8.97954, 38.78316],
      [8.98170, 38.79232], [8.98180, 38.79304], [8.98210, 38.78447], [8.98243, 38.78603]],
  },
};
const ETH = [0x078930, 0xfcdd09, 0xda121a];          // our airline's tail colours

export function createAirport(THREE, { toXZ, elevation, group, maxAniso = 4, dotTex }) {
  const A = { ok: false, solids: [], fenceSeg: [], meshes: [], papi: null, papiUnits: [], radarArm: null };

  // ---------------------------------------------------------------- geometry helpers ---
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
  const mtx = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz)).clone();
  function merge(parts) {                              // [{ geo, m, c }] -> one geometry with vertex colours
    const pos = [], nor = [], col = [], seen = new Set();
    for (const { geo, m, c } of parts) {
      seen.add(geo);
      const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(m); if (!g.attributes.normal) g.computeVertexNormals();
      const P = g.attributes.position, N = g.attributes.normal, C = new THREE.Color(c);
      for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); col.push(C.r, C.g, C.b); }
      g.dispose();
    }
    for (const geo of seen) if (geo !== BOX) geo.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeBoundingSphere(); return g;
  }
  const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = r => new THREE.CylinderGeometry(r[0], r[1], 1, r[2] || 14);

  // an airliner (A320-ish, ~38 m long, 34 m span), nose toward local +z, on its gear
  function airliner(parts, M, white = 0xf2f3f5, lp, lc) {
    const add = (geo, m, c) => parts.push({ geo, m: M.clone().multiply(m), c });
    add(CYL([1.95, 1.95, 16]), mtx(0, 2.9, -0.5, Math.PI / 2, 0, 0, 1, 28, 1), white);                 // fuselage
    add(new THREE.SphereGeometry(1.95, 16, 10), mtx(0, 2.9, 13.5, 0, 0, 0, 1, 0.97, 1.9), white);       // nose
    add(new THREE.ConeGeometry(1.95, 8, 16), mtx(0, 3.25, -18.5, -Math.PI / 2, 0, 0), white);            // tail cone
    add(new THREE.BoxGeometry(1.4, 0.5, 0.8), mtx(0, 3.6, 15.4, 0, 0, 0), 0x1a2330);                     // cockpit windows
    for (const sd of [-1, 1]) {
      const wm = mtx(sd * 8.9, 2.15, -1.2, 0, sd * 0.42, sd * 0.05);
      add(BOX, wm.clone().multiply(mtx(0, 0, 0, 0, 0, 0, 16.5, 0.45, 5.8)), white);                      // swept wings
      add(BOX, wm.clone().multiply(mtx(sd * 8.15, 1.15, -0.35, -0.28, 0, sd * 0.14, 0.22, 2.4, 1.45)), 0x078930); // winglets
      add(CYL([1.1, 0.95, 16]), mtx(sd * 5.7, 1.3, 1.8, Math.PI / 2, 0, 0, 1, 3.8, 1), 0xd7dadf);         // engines
      add(CYL([0.92, 0.92, 14]), mtx(sd * 5.7, 1.3, 3.66, Math.PI / 2, 0, 0, 1, 0.12, 1), 0x16191e);      // fan intake
      add(CYL([0.72, 0.55, 12]), mtx(sd * 5.7, 1.3, -0.35, Math.PI / 2, 0, 0, 1, 0.6, 1), 0x464a50);      // exhaust nozzle
      add(BOX, mtx(sd * 3.0, 4.0, -17.2, 0, sd * 0.38, 0, 6.2, 0.28, 2.8), white);                       // tailplane
      add(BOX, mtx(sd * 2.6, 0.9, -1.0, 0, 0, 0, 0.35, 1.2, 0.35), 0x55585e);                            // main gear
      add(CYL([0.55, 0.55, 10]), mtx(sd * 2.6, 0.55, -1.0, 0, 0, Math.PI / 2, 1, 0.9, 1), 0x1b1c1f);
      if (lp && lc) { _p.set(sd * 8.3, 2.35, -0.6).applyMatrix4(wm).applyMatrix4(M); lp.push(_p.x, _p.y, _p.z); lc.push(...(sd > 0 ? [1, 0.1, 0.06] : [0.12, 1, 0.25])); }
    }
    add(BOX, mtx(0, 0.95, 11.0, 0, 0, 0, 0.3, 1.2, 0.3), 0x55585e);                                       // nose gear
    add(CYL([0.42, 0.42, 10]), mtx(0, 0.45, 11.0, 0, 0, Math.PI / 2, 1, 0.5, 1), 0x1b1c1f);
    ETH.forEach((c, i) => add(BOX, mtx(0, 5.3 + i * 2.05, -15.2 - i * 0.95, -0.45, 0, 0, 0.42, 2.1, 5.4), c));   // tail fin, airline colours
    add(BOX, mtx(0, 2.6, -1, 0, 0, 0, 3.96, 0.35, 30), 0x078930);                                          // cheat line
    if (lp && lc) {
      _p.set(0, 3.8, -22.2).applyMatrix4(M); lp.push(_p.x, _p.y, _p.z); lc.push(0.95, 0.95, 0.95);
      _p.set(0, 4.95, 1.5).applyMatrix4(M); lp.push(_p.x, _p.y, _p.z); lc.push(1, 0.1, 0.06);
    }
  }

  // a canvas texture helper
  function canvasTex(w, h, draw, repeat = true) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t;
  }
  const taxiTex = canvasTex(128, 256, (g) => {
    g.fillStyle = '#45474b'; g.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 1500; i++) { const v = 50 + Math.random() * 28 | 0; g.fillStyle = `rgba(${v},${v},${v + 3},.4)`; g.fillRect(Math.random() * 128, Math.random() * 256, 1, 1); }
    g.fillStyle = 'rgba(244,196,48,.95)'; g.fillRect(62, 0, 4, 256);                                        // yellow centre line
    g.fillRect(4, 0, 3, 256); g.fillRect(121, 0, 3, 256);                                                   // edge lines
  });
  const taxiMat = new THREE.MeshLambertMaterial({ map: taxiTex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const fenceTex = canvasTex(64, 64, (g) => {
    g.clearRect(0, 0, 64, 64); g.strokeStyle = 'rgba(190,196,200,1)'; g.lineWidth = 2;
    for (let i = -64; i < 128; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke(); g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); }
  });
  const fenceMat = new THREE.MeshLambertMaterial({ map: fenceTex, alphaTest: 0.45, transparent: false, side: THREE.DoubleSide });
  const solidMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const cabMat = new THREE.MeshStandardMaterial({ color: 0x2f5a5c, roughness: 0.08, metalness: 0.5, emissive: 0x9fe0cf, emissiveIntensity: 0, envMapIntensity: 1.5 });
  const lightMat = new THREE.PointsMaterial({ size: 5, sizeAttenuation: false, map: dotTex, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const papiMat = new THREE.PointsMaterial({ size: 7, sizeAttenuation: false, map: dotTex, vertexColors: true, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  lightMat.visible = false;                         // (night only)

  // --------------------------------------------------------------------- the frame ---
  let F = null;                                        // { ax, az, ux, uz, nx, nz, ... }
  const U = (x, z) => (x - F.ax) * F.ux + (z - F.az) * F.uz;
  const N = (x, z) => (x - F.ax) * F.nx + (z - F.az) * F.nz;
  const XZ = (u, n) => [F.ax + F.ux * u + F.nx * n, F.az + F.uz * u + F.nz * n];
  const yawU = () => Math.atan2(F.ux, F.uz);           // a local +z object turned to face +u
  const yawN = () => Math.atan2(F.nx, F.nz);           // ... to face +n (toward the terminal side)

  const api = {
    get ok() { return A.ok; }, get fence() { return F && F.fence; }, get frame() { return F; },
    // set up from the world's runways (local metres); returns false if no airport here
    // `still()` says whether this world load is still the current one: a stale load never commits
    async setup(runways, still = () => true) {
      A.ok = false; F = null;
      const big = runways.filter(r => r.L > 1500).sort((a, b) => b.L - a.L);
      if (!big.length || Math.hypot(big[0].ax, big[0].az) > 30000) return false;
      const def = AIRPORTS.HAAB, R0 = big[0];
      const Fl = F = { ax: R0.ax, az: R0.az, ux: R0.ux, uz: R0.uz, nx: -R0.uz, nz: R0.ux };   // (built synchronously, committed at the end)
      const [tx, tz] = toXZ(...def.terminal); if (N(tx, tz) < 0) { F.nx = -F.nx; F.nz = -F.nz; }   // terminal side = +n
      if (Math.hypot(U(tx, tz) - R0.L / 2, N(tx, tz)) > 6000) { F = null; return false; }            // this isn't that airport
      F.rw = big.map(r => ({ a: [U(r.ax, r.az), N(r.ax, r.az)], b: [U(r.bx, r.bz), N(r.bx, r.bz)], half: r.half, L: r.L, r }));
      F.term = [U(tx, tz), N(tx, tz)];
      const [wx, wz] = toXZ(...def.tower), [rx, rz] = toXZ(...def.radar);
      F.tower = [U(wx, wz), N(wx, wz)]; F.radar = [U(rx, rz), N(rx, rz)];
      F.fac = def.facilities.map(ll => { const [x, z] = toXZ(...ll); return [U(x, z), N(x, z)]; });
      const us = [...F.rw.flatMap(r => [r.a[0], r.b[0]]), ...F.fac.map(f => f[0])], ns = F.rw.flatMap(r => [r.a[1], r.b[1]]);
      F.rwN = Math.max(...ns);                           // the terminal-side runway's centre line
      F.front = F.term[1] - 78;                          // the terminal's apron face (it is ~150 m deep)
      const southN = Math.min(...ns, F.radar[1], ...F.fac.map(f => f[1]));
      // airside fence: around the runways, the south-side radar/fire station, and along the back of the
      // terminal (the landside city — roads, hotels — stays outside it, as at a real airport)
      F.fence = { u0: Math.min(...us) - 280, u1: Math.max(...us) + 280, n0: southN - 130, n1: F.front + 160 };
      const north = F.fac.filter(f => f[1] > F.rwN + 200);
      F.apron = { u0: Math.min(...north.map(f => f[0])) - 130, u1: F.term[0] + 250, n0: F.rwN + 235, n1: F.front };
      // grade the airfield: a plane fitted to the real terrain along the runways (heights relative to the field)
      const samples = [];                                // (positions fixed now: another load may change the frame while we wait)
      for (const r of Fl.rw) for (let k = 0; k <= 12; k++) { const u = r.a[0] + (r.b[0] - r.a[0]) * k / 12, n = r.a[1] + (r.b[1] - r.a[1]) * k / 12; samples.push([u, n, ...XZ(u, n)]); }
      const pts = [];
      for (const [u, n, x, z] of samples) { const e = await elevation(x, z); if (!still()) return false; if (e != null) pts.push([u, n, e]); }
      if (pts.length < 6) return false;
      // least squares h = a + b u + c n
      let S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], T = [0, 0, 0];
      for (const [u, n, h] of pts) { const v = [1, u, n]; for (let i = 0; i < 3; i++) { T[i] += v[i] * h; for (let j = 0; j < 3; j++) S[i][j] += v[i] * v[j]; } }
      const det = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
      const D = det(S), col = (i) => S.map((row, r) => row.map((v, c) => c === i ? T[r] : v));
      if (Math.abs(D) < 1e-6) return false;
      Fl.plane = [det(col(0)) / D, det(col(1)) / D, det(col(2)) / D];
      if (!still()) return false;
      F = Fl; A.ok = true; return true;
    },
    // the graded surface and how much of it applies here (1 inside the fence, fading to 0 by 300 m out)
    plane(x, z) { const u = U(x, z), n = N(x, z); return F.plane[0] + F.plane[1] * u + F.plane[2] * n; },
    shift(dh) { if (F) F.plane[0] += dh; },             // the world re-zeroed its heights (field = the runway under you)
    weight(x, z) {
      if (!A.ok) return 0;
      const u = U(x, z), n = N(x, z), f = F.fence;
      const du = Math.max(f.u0 - u, 0, u - f.u1), dn = Math.max(f.n0 - n, 0, n - f.n1), d = Math.hypot(du, dn);
      if (d <= 0) return 1; if (d >= 300) return 0; const t = d / 300; return 1 - t * t * (3 - 2 * t);
    },
    inside(x, z, margin = 0) { if (!A.ok) return false; const u = U(x, z), n = N(x, z), f = F.fence; return u > f.u0 - margin && u < f.u1 + margin && n > f.n0 - margin && n < f.n1 + margin; },
    nearTerminal(x, z) { return A.ok && Math.hypot(U(x, z) - F.term[0], N(x, z) - F.term[1]) < 240; },
    // paint the airfield into a ground tile: grass inside the fence (mown stripes), the apron (concrete, joints, gate lines)
    paint(g, PX, mpp) {
      if (!A.ok) return;
      const f = F.fence, a = F.apron, poly = (u0, u1, n0, n1) => { g.beginPath(); [[u0, n0], [u1, n0], [u1, n1], [u0, n1]].forEach(([u, n], i) => { const [cx, cy] = PX(...XZ(u, n)); i ? g.lineTo(cx, cy) : g.moveTo(cx, cy); }); g.closePath(); };
      poly(f.u0, f.u1, f.n0, f.n1); g.fillStyle = '#6f7f45'; g.fill();
      g.save(); poly(f.u0, f.u1, f.n0, f.n1); g.clip();
      g.lineWidth = Math.max(1, 22 / mpp); g.strokeStyle = 'rgba(255,255,220,.05)';               // mown stripes along the runways
      for (let n = f.n0; n < f.n1; n += 44) { g.beginPath(); const [x0, y0] = PX(...XZ(f.u0, n)), [x1, y1] = PX(...XZ(f.u1, n)); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
      g.restore();
      poly(a.u0, a.u1, a.n0, a.n1); g.fillStyle = '#9c9890'; g.fill();
      g.save(); poly(a.u0, a.u1, a.n0, a.n1); g.clip(); g.strokeStyle = 'rgba(60,58,54,.18)'; g.lineWidth = Math.max(0.6, 0.25 / mpp);
      if (mpp < 3) for (let u = a.u0; u < a.u1; u += 7.5) { const [x0, y0] = PX(...XZ(u, a.n0)), [x1, y1] = PX(...XZ(u, a.n1)); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
      if (mpp < 3) for (let n = a.n0; n < a.n1; n += 7.5) { const [x0, y0] = PX(...XZ(a.u0, n)), [x1, y1] = PX(...XZ(a.u1, n)); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
      g.strokeStyle = 'rgba(244,196,48,.9)'; g.lineWidth = Math.max(0.8, 0.5 / mpp);              // gate lead-in lines + taxi lane
      for (const gu of api.gates()) { const [x0, y0] = PX(...XZ(gu, a.n0 + 30)), [x1, y1] = PX(...XZ(gu, F.front - 6)); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); const [s0, t0] = PX(...XZ(gu - 2.6, F.front - 34)), [s1, t1] = PX(...XZ(gu + 2.6, F.front - 34)); g.beginPath(); g.moveTo(s0, t0); g.lineTo(s1, t1); g.stroke(); }
      if (mpp < 2.2 && g.setLineDash) { g.strokeStyle = 'rgba(220,56,44,.75)'; g.lineWidth = Math.max(0.7, 0.35 / mpp); g.setLineDash([4 / mpp, 3 / mpp]); for (const gu of api.gates()) { const c = [[gu - 20, F.front - 66], [gu + 20, F.front - 66], [gu + 20, F.front - 20], [gu - 20, F.front - 20]]; g.beginPath(); c.forEach(([u, n], i) => { const [px, py] = PX(...XZ(u, n)); i ? g.lineTo(px, py) : g.moveTo(px, py); }); g.closePath(); g.stroke(); } g.setLineDash([]); g.strokeStyle = 'rgba(244,196,48,.9)'; g.lineWidth = Math.max(0.8, 0.5 / mpp); }
      { const [x0, y0] = PX(...XZ(a.u0, a.n0 + 30)), [x1, y1] = PX(...XZ(a.u1, a.n0 + 30)); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
      g.restore();
    },
    gates() { const out = []; for (let k = -3; k <= 3; k++) out.push(F.term[0] + k * 46); return out; },
    // the structures: one merged mesh for everything solid, plus the tower cab glass, the fence, lights
    build() {
      if (!A.ok) return;
      const y0 = (u, n) => api.plane(...XZ(u, n));
      const parts = [], solids = A.solids = [], lp = [], lc = [];
      const place = (u, n, ry = 0) => mtx(...(() => { const [x, z] = XZ(u, n); return [x, y0(u, n), z]; })(), 0, ry);
      // ATC tower: control building, tapered concrete shaft, overhanging cab with slanted glass & mullions, roof, mast
      { const [u, n] = F.tower, M = place(u, n, yawU());
        const add = (geo, m, c) => parts.push({ geo, m: M.clone().multiply(m), c });
        add(BOX, mtx(0, 4, 0, 0, 0, 0, 22, 8, 16), 0xd9d6cf);
        add(CYL([3.3, 4.4, 16]), mtx(0, 8 + 19, 0, 0, 0, 0, 1, 38, 1), 0xe4e1da);
        add(CYL([7.2, 4.6, 16]), mtx(0, 46.2, 0, 0, 0, 0, 1, 2.4, 1), 0xcfccc5);
        add(CYL([8.6, 8.6, 16]), mtx(0, 52.2, 0, 0, 0, 0, 1, 0.9, 1), 0x8d8f93);
        add(CYL([0.22, 0.22, 6]), mtx(0, 57, 0, 0, 0, 0, 1, 8, 1), 0x9a9da2);
        add(new THREE.TorusGeometry(7.15, 0.1, 6, 24), mtx(0, 48.1, 0, Math.PI / 2, 0, 0), 0x55585e);      // observation catwalk rail
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2;
          add(BOX, mtx(Math.sin(a) * 7.65, 49.9, Math.cos(a) * 7.65, 0.264, a, 0, 0.18, 5.0, 0.18), 0x50545a);  // slanted cab mullions
          add(BOX, mtx(Math.sin(a) * 7.15, 47.75, Math.cos(a) * 7.15, 0, 0, 0, 0.14, 0.7, 0.14), 0x55585e);     // rail stanchions
        }
        const cab = new THREE.Mesh(new THREE.CylinderGeometry(8.3, 7.0, 4.8, 16, 1, true), cabMat);   // glass, wider at the top like a real cab
        const [x, z] = XZ(u, n); cab.position.set(x, y0(u, n) + 49.9, z); group.add(cab); A.meshes.push(cab);
        solids.push({ kind: 'cyl', x, z, r: 9, top: y0(u, n) + 61, name: 'the control tower' });
        solids.push({ kind: 'box', u, n, hu: 11, hn: 8, top: y0(u, n) + 8, name: 'the control tower' });
        A.towerTop = [x, y0(u, n) + 61.2, z];
      }
      // surveillance radar on a lattice mast (the antenna turns: see update)
      { const [u, n] = F.radar, [x, z] = XZ(u, n), y = y0(u, n);
        parts.push({ geo: CYL([0.5, 1.6, 6]), m: mtx(x, y + 11, z, 0, 0, 0, 1, 22, 1), c: 0xc9c9c4 });
        parts.push({ geo: CYL([0.65, 0.85, 10]), m: mtx(x, y + 22.15, z, 0, 0, 0, 1, 0.7, 1), c: 0x4b4f56 }); // rotor hub pedestal
        const arm = new THREE.Mesh(new THREE.BoxGeometry(7.5, 2.2, 0.5), new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.5 }));
        arm.position.set(x, y + 23.4, z); group.add(arm); A.meshes.push(arm); A.radarArm = arm;
        solids.push({ kind: 'cyl', x, z, r: 4.5, top: y + 25, name: 'the radar mast' });
      }
      // gates: a jet bridge from the terminal face and an airliner parked nose-in at each
      const gates = api.gates();
      gates.forEach((gu, i) => {
        if (i % 3 === 1 && gates.length > 4 && i > 2) return;                 // an empty stand or two looks real
        const nb = F.front, len = 24, bu = gu - 6;
        parts.push({ geo: BOX, m: place(bu, nb - len / 2, yawN()).multiply(mtx(0, 5.2, 0, 0, 0, 0, 3.4, 3.2, len)), c: 0xb9bdc2 });   // tunnel
        parts.push({ geo: CYL([2.6, 2.6, 12]), m: place(bu, nb - len, 0).multiply(mtx(0, 5.2, 0, 0, 0, 0, 1, 3.6, 1)), c: 0xa9adb3 });  // rotunda
        parts.push({ geo: BOX, m: place(bu, nb - len - 2.4, yawN()).multiply(mtx(0, 5.2, 0, 0, 0, 0, 2.6, 3.0, 1.1)), c: 0x26292e });   // docking bellows
        parts.push({ geo: BOX, m: place(bu, nb - len + 3, yawN()).multiply(mtx(0, 1.8, 0, 0, 0, 0, 0.6, 3.6, 0.6)), c: 0x50545a });     // leg
        parts.push({ geo: BOX, m: place(bu, nb - len + 3, yawN()).multiply(mtx(0, 0.38, 0, 0, 0, 0, 1.6, 0.32, 0.5)), c: 0x3b3f45 });   // bogie axle
        for (const sd of [-0.85, 0.85]) parts.push({ geo: CYL([0.38, 0.38, 10]), m: place(bu, nb - len + 3, yawN()).multiply(mtx(sd, 0.38, 0, 0, 0, Math.PI / 2, 1, 0.36, 1)), c: 0x1b1c1f });
        solids.push({ kind: 'box', u: bu, n: nb - len / 2, hu: 2.2, hn: len / 2 + 2.6, top: y0(bu, nb) + 7, name: 'a jet bridge' });
        const pn = nb - len - 21;                                          // plane centre: nose just short of the rotunda
        airliner(parts, place(gu, pn, yawN()), 0xf2f3f5, lp, lc);
        solids.push({ kind: 'box', u: gu, n: pn, hu: 17, hn: 20, top: y0(gu, pn) + 11, low: 5, name: 'a parked airliner' });
      });
      // remote stands on the west apron
      for (let k = 0; k < 3; k++) {
        const gu = F.apron.u0 + 90 + k * 62, pn = F.apron.n0 + 95;
        airliner(parts, place(gu, pn, yawN() + Math.PI), 0xf2f3f5, lp, lc);
        solids.push({ kind: 'box', u: gu, n: pn, hu: 17, hn: 20, top: y0(gu, pn) + 11, low: 5, name: 'a parked airliner' });
      }
      // apron floodlight masts
      const flood = [];
      for (let k = 0; k < 6; k++) {
        const u = F.apron.u0 + (F.apron.u1 - F.apron.u0) * (k + 0.5) / 6, n = F.apron.n0 + 12, [x, z] = XZ(u, n), y = y0(u, n);
        parts.push({ geo: CYL([0.25, 0.4, 6]), m: mtx(x, y + 12.5, z, 0, 0, 0, 1, 25, 1), c: 0x8d9095 });
        parts.push({ geo: BOX, m: mtx(x, y + 25.2, z, 0, yawN(), 0, 3.2, 0.8, 0.6), c: 0x55585e });
        parts.push({ geo: BOX, m: mtx(x, y + 25.2, z, 0, yawN(), 0).multiply(mtx(0, 0, 0.34, 0, 0, 0, 3.0, 0.6, 0.08)), c: 0xfff3d1 });
        flood.push(x, y + 25, z);
        solids.push({ kind: 'cyl', x, z, r: 1.6, top: y + 26, name: 'a floodlight mast' });
      }
      // windsock mast on the grass beside the main runway threshold (+lit mast top)
      if (F.rw.length) {
        const r0 = F.rw[0], wu = r0.a[0] + 220, wn = r0.a[1] + r0.half + 34, [wx, wz] = XZ(wu, wn), wy = y0(wu, wn);
        parts.push({ geo: CYL([0.65, 0.85, 10]), m: mtx(wx, wy + 0.15, wz, 0, 0, 0, 1, 0.3, 1), c: 0xd9d6cf });
        parts.push({ geo: CYL([0.08, 0.11, 8]), m: mtx(wx, wy + 4.0, wz, 0, 0, 0, 1, 8.0, 1), c: 0xf2f3f5 });
        for (let k = 0; k < 5; k++) parts.push({ geo: CYL([0.36 - k * 0.045, 0.40 - k * 0.045, 10]), m: mtx(wx, wy + 7.5 - k * 0.08, wz, 0, yawU(), Math.PI / 2).multiply(mtx(0, 0.32 + k * 0.62, 0, 0, 0, 0, 1, 0.62, 1)), c: k % 2 ? 0xf2f3f5 : 0xf97316 });
        lp.push(wx, wy + 8.3, wz); lc.push(1, 0.25, 0.12);
        solids.push({ kind: 'cyl', x: wx, z: wz, r: 1.0, top: wy + 8.4, name: 'the windsock mast' });
      }
      // PAPI unit concrete pads & dark yellow-trimmed housings (matches A.papiUnits below)
      const leftSign = (F.nx * F.uz - F.nz * F.ux) >= 0 ? 1 : -1;
      for (const r of F.rw) for (const [p, q] of [[r.a, r.b], [r.b, r.a]]) {
        const du = q[0] - p[0], dn = q[1] - p[1], L = Math.hypot(du, dn) || 1, tu = du / L, tn = dn / L, su = -tn * leftSign, sn = tu * leftSign, ry = Math.atan2(F.ux * tu + F.nx * tn, F.uz * tu + F.nz * tn);
        for (let k = 0; k < 4; k++) {
          const u = p[0] + tu * 300 + su * (r.half + 15 + k * 9), n = p[1] + tn * 300 + sn * (r.half + 15 + k * 9), [x, z] = XZ(u, n), wy = y0(u, n);
          const pm = mtx(x, wy, z, 0, ry, 0);
          parts.push({ geo: BOX, m: pm.clone().multiply(mtx(0, 0.08, 0, 0, 0, 0, 1.15, 0.16, 0.9)), c: 0x8b8d90 });
          parts.push({ geo: BOX, m: pm.clone().multiply(mtx(0, 0.46, 0, 0, 0, 0, 0.9, 0.62, 0.62)), c: 0x1f2226 });
          parts.push({ geo: BOX, m: pm.clone().multiply(mtx(0, 0.62, -0.32, 0, 0, 0, 0.78, 0.24, 0.08)), c: 0xf1ab15 });
        }
      }
      const mesh = new THREE.Mesh(merge(parts), solidMat); group.add(mesh); A.meshes.push(mesh);
      // the perimeter fence: chain-link panels on posts, 2.4 m
      { const f = F.fence, c = [[f.u0, f.n0], [f.u1, f.n0], [f.u1, f.n1], [f.u0, f.n1], [f.u0, f.n0]], pos = [], uv = [], idx = [], postParts = [];
        let along = 0;
        for (let s = 0; s < 4; s++) {
          const [ua, na] = c[s], [ub, nb] = c[s + 1], L = Math.hypot(ub - ua, nb - na), steps = Math.ceil(L / 20);
          A.fenceSeg.push([...XZ(ua, na), ...XZ(ub, nb)]);
          for (let k = 0; k <= steps; k++) {
            const u = ua + (ub - ua) * k / steps, n = na + (nb - na) * k / steps, [x, z] = XZ(u, n), y = y0(u, n), base = pos.length / 3, d = along + L * k / steps;
            pos.push(x, y, z, x, y + 2.4, z); uv.push(d / 2.2, 0, d / 2.2, 1);
            if (k) idx.push(base - 2, base - 1, base, base, base - 1, base + 1);
          }
          for (let d = 0; d < L; d += 10) { const u = ua + (ub - ua) * d / L, n = na + (nb - na) * d / L, [x, z] = XZ(u, n); postParts.push({ geo: BOX, m: mtx(x, y0(u, n) + 1.35, z, 0, 0, 0, 0.12, 2.7, 0.12), c: 0x7d8288 }); }
          along += L;
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
        const fm = new THREE.Mesh(g, fenceMat); group.add(fm); A.meshes.push(fm);
        const pm = new THREE.Mesh(merge(postParts), solidMat); group.add(pm); A.meshes.push(pm);
      }
      // lights: PAPI (4 units left of each threshold), approach light bars, floodlights, tower beacon
      A.papiUnits = [];
      for (const r of F.rw) for (const [p, q] of [[r.a, r.b], [r.b, r.a]]) {
        const du = q[0] - p[0], dn = q[1] - p[1], L = Math.hypot(du, dn) || 1, tu = du / L, tn = dn / L, su = -tn * leftSign, sn = tu * leftSign;   // along the landing direction, left side
        for (let k = 0; k < 4; k++) {                    // 300 m in, 15 m outside the edge, 9 m apart; ICAO angles 3.5 / 3.17 / 2.83 / 2.5° (inner = red first)
          const u = p[0] + tu * 300 + su * (r.half + 15 + k * 9), n = p[1] + tn * 300 + sn * (r.half + 15 + k * 9), [x, z] = XZ(u, n);
          A.papiUnits.push({ x, y: y0(u, n) + 0.8, z, deg: [3.5, 3.1667, 2.8333, 2.5][k] });
        }
        for (let d = 30; d <= 420; d += 30) for (let w = -12; w <= 12; w += 4) {   // approach light bars before the threshold
          const u = p[0] - tu * d + su * w, n = p[1] - tn * d + sn * w, [x, z] = XZ(u, n); lp.push(x, y0(u, n) + 1.2, z); lc.push(1, 0.96, 0.85);
        }
      }
      for (let i = 0; i < flood.length; i += 3) { lp.push(flood[i], flood[i + 1], flood[i + 2]); lc.push(1, 0.92, 0.78); }
      if (A.towerTop) { lp.push(...A.towerTop); lc.push(1, 0.12, 0.08); }
      { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3)); const p = new THREE.Points(g, lightMat); p.frustumCulled = false; p.renderOrder = 2; group.add(p); A.meshes.push(p); }
      { const n = A.papiUnits.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
        A.papiUnits.forEach((p, i) => pos.set([p.x, p.y, p.z], i * 3));
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        A.papi = new THREE.Points(g, papiMat); A.papi.frustumCulled = false; A.papi.renderOrder = 3; group.add(A.papi); A.meshes.push(A.papi); }
      for (const m of A.meshes) if (m !== A.radarArm) { m.matrixAutoUpdate = false; m.updateMatrix(); }   // static: matrices once, not per frame
    },
    // taxiways (OSM centre lines, local metres): asphalt ribbons on the graded field with yellow lines
    buildTaxiways(lines) {
      if (!A.ok || !lines.length) return;
      const pos = [], uv = [], idx = [], w = 11.5;
      // a taxiway stops at the runway edge (its markings never run across a runway): split it there
      const onRunway = (x, z) => { const u = U(x, z), n = N(x, z); return F.rw.some(r => { const du = r.b[0] - r.a[0], dn = r.b[1] - r.a[1], L2 = du * du + dn * dn || 1, t = ((u - r.a[0]) * du + (n - r.a[1]) * dn) / L2; return t > -0.02 && t < 1.02 && Math.abs((u - r.a[0]) * (-dn) + (n - r.a[1]) * du) / Math.sqrt(L2) < r.half - 0.6; }); };   // (pavement tucks just under the runway edge)
      const runs = [];
      for (const raw of lines) {
        if (!raw || raw.length < 2) continue;
        let run = [];
        const dense = [raw[0]];
        for (let k = 1; k < raw.length; k++) { const [x0, z0] = raw[k - 1], [x1, z1] = raw[k], L = Math.hypot(x1 - x0, z1 - z0), st = Math.max(1, Math.ceil(L / 6)); for (let q = 1; q <= st; q++) dense.push([x0 + (x1 - x0) * q / st, z0 + (z1 - z0) * q / st]); }
        for (const p of dense) { if (onRunway(...p)) { if (run.length > 1) runs.push(run); run = []; } else run.push(p); }
        if (run.length > 1) runs.push(run);
      }
      for (const pts of runs) {
        const base = pos.length / 3; let along = 0;
        for (let k = 0; k < pts.length; k++) {
          const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)]; let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
          if (k) along += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
          const nx = -dz, nz = dx, [x, z] = pts[k], wt = api.weight(x, z), yb = wt > 0 ? api.plane(x, z) : 0;
          pos.push(x + nx * w, yb + 0.004, z + nz * w, x - nx * w, yb + 0.004, z - nz * w); uv.push(0, along / 24, 1, along / 24);   // just below the runway deck (+0.012)
          if (k) { const i = base + k * 2; idx.push(i - 2, i, i - 1, i, i + 1, i - 1); }   // facing up
        }
      }
      if (!idx.length) return;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, taxiMat); m.receiveShadow = true; m.renderOrder = 1; m.matrixAutoUpdate = false; m.updateMatrix(); group.add(m); A.meshes.push(m);
    },
    // what you would hit at x, z (null if nothing): fly or taxi into it below its top and it's a crash
    obstacleAt(x, z, y) {
      if (!A.ok || !api.inside(x, z, 40)) return null;
      const u = U(x, z), n = N(x, z);
      for (const s of A.solids) {
        if (s.kind === 'cyl' ? Math.hypot(x - s.x, z - s.z) < s.r : Math.abs(u - s.u) < s.hu && Math.abs(n - s.n) < s.hn) if (y < s.top) return s;
      }
      for (const [x0, z0, x1, z1] of A.fenceSeg) {      // the fence: 2.4 m high, a thin line
        const dx = x1 - x0, dz = z1 - z0, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / L2));
        if (Math.hypot(x - (x0 + dx * t), z - (z0 + dz * t)) < 0.8 && y < api.plane(x, z) + 2.4) return { name: 'the airport fence' };
      }
      return null;
    },
    // every frame: the PAPI colours for this eye (white above its angle, red below), the radar turning
    update(eye, t) {
      if (!A.ok) return;
      if (A.radarArm) A.radarArm.rotation.y = t * 1.26;                      // 12 rpm
      if (A.papi) {
        const col = A.papi.geometry.attributes.color;
        A.papiUnits.forEach((p, i) => {
          const d = Math.hypot(eye.x - p.x, eye.z - p.z), ang = Math.atan2(eye.y - p.y, Math.max(1, d)) * 180 / Math.PI;
          if (ang > p.deg) col.setXYZ(i, 1, 0.97, 0.9); else col.setXYZ(i, 1, 0.08, 0.06);
        });
        col.needsUpdate = true;
      }
    },
    setNight(k) { lightMat.visible = k > 0.01; lightMat.opacity = Math.min(1, k * 1.3); cabMat.emissiveIntensity = k * 0.9; papiMat.size = 5 + k * 3; },
    dispose() {
      for (const m of A.meshes) { group.remove(m); m.geometry?.dispose(); if (m === A.radarArm) m.material?.dispose(); }
      A.meshes = []; A.solids = []; A.fenceSeg = []; A.papi = null; A.papiUnits = []; A.radarArm = null; A.ok = false; F = null;
    },
  };
  return api;
}

// Sim effects around the aircraft: tire smoke, spray, helicopter downwash, skid marks, wing vortices,
// contrails and afterburner flames. Everything is drawn in world metres; nothing here changes the flight.
// Rule: in ordinary flight nothing trails behind an aircraft. Each effect needs its real cause.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createSimFx(THREE, scene) {
  const group = new THREE.Group(); scene.add(group);
  const lit = { value: new THREE.Color(1, 1, 1) }, V = () => new THREE.Vector3(), a = V(), b = V(), side = V(), eye = V();

  // --- soft puffs (one draw call) ---
  const N = 180, P = Array.from({ length: N }, () => ({ age: 9, life: 1 })); let next = 0, alive = 0;
  const pg = new THREE.BufferGeometry(), pPos = new Float32Array(N * 3), pDat = new Float32Array(N * 3);
  pg.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pg.setAttribute('dat', new THREE.BufferAttribute(pDat, 3));   // dat: diameter (m), opacity, brightness
  const puffs = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { lit, uH: { value: 800 } },
    vertexShader: 'attribute vec3 dat; varying vec2 vD; uniform float uH; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; float d=max(-p.z,.05), s=dat.x*projectionMatrix[1][1]*uH*.5/d; gl_PointSize=dat.y>0.?min(s,420.):0.; vD=vec2(dat.y*smoothstep(.3,1.6,d),dat.z); }',
    fragmentShader: 'varying vec2 vD; uniform vec3 lit; void main(){ float r=length(gl_PointCoord-.5)*2.; float k=max(0.,1.-r*r); gl_FragColor=vec4(lit*vD.y*(1.08-.22*gl_PointCoord.y),k*k*vD.x); if(gl_FragColor.a<.002) discard; #include <tonemapping_fragment>\n#include <colorspace_fragment>\n }'.replace('; #include', ';\n#include') }));
  puffs.frustumCulled = false; puffs.visible = false; puffs.renderOrder = 12; group.add(puffs);
  function puff(x, y, z, vx, vy, vz, size, grow, alpha, life, shade = 1) { Object.assign(P[next], { x, y, z, vx, vy, vz, size, grow, alpha, life, shade, age: 0, floor: y }); next = (next + 1) % N; alive = 1; }
  function stepPuffs(dt, wx, wz) {
    if (!alive) return; let n = 0; const dmp = Math.exp(-2.2 * dt);
    for (let i = 0; i < N; i++) {
      const p = P[i]; if (p.age >= p.life) { pDat[i * 3 + 1] = 0; continue; }
      n++; p.age += dt; p.vx = wx + (p.vx - wx) * dmp; p.vz = wz + (p.vz - wz) * dmp; p.vy *= dmp; p.x += p.vx * dt; p.y = Math.max(p.floor, p.y + p.vy * dt); p.z += p.vz * dt; p.size += p.grow * dt; p.grow *= Math.exp(-1.1 * dt);
      const k = p.age / p.life; pPos.set([p.x, p.y, p.z], i * 3); pDat.set([p.size, k < 1 ? p.alpha * Math.min(1, p.age * 14) * (1 - k) * (1 - k) : 0, p.shade], i * 3);
    }
    alive = n; puffs.visible = n > 0; pg.attributes.position.needsUpdate = pg.attributes.dat.needsUpdate = true;
  }

  // --- ribbons: a strip through points that were left in the air (turned to the eye) or on the ground (flat) ---
  function ribbon(n, { flat = false, color = null, depth = false } = {}) {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 6), al = new Float32Array(n * 4), ix = [];
    for (let i = 0; i < n - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('al', new THREE.BufferAttribute(al, 2)); g.setIndex(ix);
    for (let i = 0; i < n; i++) { al[i * 4 + 1] = -1; al[i * 4 + 3] = 1; }
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: depth, side: THREE.DoubleSide, polygonOffset: flat, polygonOffsetFactor: -6, polygonOffsetUnits: -40, uniforms: { lit: color ? { value: new THREE.Color(color) } : lit },
      vertexShader: `attribute vec2 al; varying vec2 vA; void main(){ vA=al; vec4 p=modelViewMatrix*vec4(position,1.); ${flat ? 'p.xyz*=1.-.007*smoothstep(1.,60.,-p.z)-.0006;' : ''} gl_Position=projectionMatrix*p; }`,
      fragmentShader: `varying vec2 vA; uniform vec3 lit; void main(){ float e=1.-vA.y*vA.y; float o=vA.x*${flat ? 'smoothstep(0.,.9,e)*(.82+.18*sin(vA.y*17.))' : 'e*e'}; if(o<${depth ? '.05' : '.004'}) discard; gl_FragColor=vec4(lit,o);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }` }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = flat ? 3 : 11; group.add(m);
    const pts = []; let t = 0;
    return {
      m, pts, clear() { pts.length = 0; m.visible = false; },
      add(p, step, on) { const q = pts[0]; if (q && p.distanceTo(q.p) < step) return; if (!on && (!q || !q.on)) return; const o = pts.length >= n - 1 ? pts.pop() : { p: V() }; o.p.copy(p); o.t = t; o.on = on; pts.unshift(o); },
      // head: where the strip begins now (null = it has ended); width(age) in metres, alpha(age)
      draw(dt, head, width, alpha, life, cam) {
        t += dt; while (pts.length && t - pts.at(-1).t > life) pts.pop(); if (pts.length < 2) { m.visible = false; return; }
        const L = head ? [{ p: head, t, on: true }, ...pts] : pts, k = Math.min(n, L.length);
        for (let i = 0; i < k; i++) {
          const q = L[i], u = L[Math.max(0, i - 1)].p, v = L[Math.min(k - 1, i + 1)].p, age = t - q.t, w = width(age) / 2; a.subVectors(u, v); if (flat) side.set(-a.z, 0, a.x); else side.crossVectors(a, b.subVectors(q.p, cam)); const l = side.length() || 1; side.multiplyScalar(w / l);
          pos.set([q.p.x - side.x, q.p.y - side.y, q.p.z - side.z, q.p.x + side.x, q.p.y + side.y, q.p.z + side.z], i * 6); al[i * 4] = al[i * 4 + 2] = (flat ? Math.min(1, i / 8) : i === k - 1 ? 0 : 1) * (q.on ? alpha(age) : 0);
        }
        g.setDrawRange(0, (k - 1) * 6); g.attributes.position.needsUpdate = g.attributes.al.needsUpdate = true; m.visible = true;
      },
    };
  }
  const vortex = [ribbon(40), ribbon(40)], trail = [ribbon(120, { depth: true }), ribbon(120, { depth: true })];
  const marks = Array.from({ length: 8 }, () => Object.assign(ribbon(26, { flat: true, color: 0x010101 }), { rest: true })); let mk = 0, own = null, skid = 0, wasDown = true, vx = 0, tr = 0, washAcc = 0, sprayAcc = 0, smokeAcc = 0, first = true;

  // --- afterburner: a bright core with shock diamonds inside a soft flame ---
  const flameGeo = new THREE.CylinderGeometry(1, 0.16, 1, 28, 18, true); flameGeo.rotateX(Math.PI / 2); flameGeo.translate(0, 0, -0.5);   // 0 at the nozzle, -1 at the tip
  const flameMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 }, uT: { value: 0 } },
    vertexShader: 'varying vec3 vN,vE; varying float vZ; void main(){ vZ=-position.z; vN=normalize(normalMatrix*normal); vec4 p=modelViewMatrix*vec4(position,1.); vE=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
    fragmentShader: `varying vec3 vN,vE; varying float vZ; uniform float uK,uT; void main(){ float f=abs(dot(normalize(vN),normalize(vE))), z=clamp(vZ,0.,1.); float w=1.+.05*sin(uT*61.)+.04*sin(uT*97.+z*20.);
      float dia=pow(.5+.5*cos((z*5.2-.12)*6.2832),7.)*(1.-smoothstep(.15,.85,z)); float body=pow(f,1.6)*(1.-z)*(1.-z), core=pow(f,7.)*dia;
      vec3 c=mix(vec3(.42,.34,1.),vec3(1.,.42,.12),smoothstep(.05,.7,z))*body*.42+vec3(1.,.70,.42)*core*.95; gl_FragColor=vec4(c*uK*w,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }` });
  let flames = [], burn = 0;

  function clear() { for (const p of P) p.age = p.life; pDat.fill(0); alive = 0; puffs.visible = false; for (const r of [...vortex, ...trail, ...marks]) r.clear(); own = null; skid = vx = tr = 0; wasDown = true; first = true; }
  return {
    clear, group, get counts() { return { puffs: alive, vortex: vortex[0].pts.length, trail: trail[0].pts.length, marks: marks.filter(r => r.m.visible).length, burn }; },
    // a new model: find its reheat nozzles (Object3D with userData.burner = radius)
    model(root) { clear(); burn = 0; for (const f of flames) f.parent?.remove(f); flames = []; root.traverse(o => { if (o.userData.burner) flames.push(o); }); flames = flames.map(o => { const r = o.userData.burner, f = new THREE.Mesh(flameGeo, flameMat); f.scale.set(r * 0.92, r * 0.92, r * 11); f.userData.sharedGeo = f.userData.noPick = true; f.castShadow = false; f.visible = false; f.renderOrder = 13; o.add(f); return f; }); },
    // s: what the aircraft is doing, in world metres and seconds (see fly.js)
    update(dt, s, camera, pxH) {
      if (dt <= 0) return; dt = Math.min(dt, 0.1); camera.getWorldPosition(eye); puffs.material.uniforms.uH.value = pxH; { const d = s.day, g = s.gold; lit.value.setRGB(0.03 + d * 0.86, 0.034 + d * (0.86 - 0.16 * g), 0.045 + d * (0.88 - 0.36 * g)); }
      const { tips, speed, wind } = s, half = s.span * 0.107, sx = Math.cos(s.heading), sz = Math.sin(s.heading), fx = -Math.sin(s.heading), fz = Math.cos(s.heading), R = () => Math.random() - 0.5, sc = clamp(s.span / 11, 0.08, 4);
      if (first) { wasDown = s.down; first = false; }
      // touchdown: the wheels are standing still and have to spin up; rubber smokes and stays on the runway
      if (s.plane && s.down && !wasDown && speed > 9 && !s.crashed && s.paved) { skid = 0.42; smokeAcc = 0; { own = [marks[mk], marks[mk + 1]]; mk = (mk + 2) % marks.length; own.forEach(r => r.clear()); } }
      wasDown = s.down;
      if (skid > 0) {
        skid -= dt; smokeAcc += dt * 46; const n = Math.floor(smokeAcc), wetK = s.wet > 0.4; smokeAcc -= n;
        for (const k of [-1, 1]) {
          const x = s.x + sx * half * k, z = s.z + sz * half * k; if (own && s.down) own[k < 0 ? 0 : 1].add(a.set(x, s.ground, z), speed * 0.022, true);
          if (s.down) for (let i = 0; i < n; i++) puff(x + R() * 0.3 * sc, s.ground + 0.12 * sc, z + R() * 0.3 * sc, fx * speed * 0.22 + R() * 2 * sc, (0.5 + Math.random()) * sc, fz * speed * 0.22 + R() * 2 * sc, 0.35 * sc, 1.9 * sc, wetK ? 0.12 : 0.15, 0.9 + Math.random() * 0.9, wetK ? 1.05 : 0.92);
        }
      } else own = null;
      for (const r of marks) if (r.pts.length) r.draw(own?.includes(r) ? dt : 0, null, () => 0.02 * s.span, age => 0.62 * Math.min(1, age * 20 + 0.3), 1e9, eye);
      // rolling fast through standing water
      if (s.plane && s.down && s.wet > 0.4 && s.paved && speed > 14 && !s.crashed) { sprayAcc += dt * 60; while (sprayAcc >= 1) { sprayAcc--; const k = Math.random() < 0.5 ? -1 : 1; puff(s.x + sx * half * k - fx * sc * 0.5, s.ground + 0.1 * sc, s.z + sz * half * k - fz * sc * 0.5, fx * speed * 0.35 + sx * k * 2 * sc + R() * sc, (0.8 + Math.random() * 1.4) * sc, fz * speed * 0.35 + sz * k * 2 * sc + R() * sc, 0.5 * sc, 3 * sc, clamp(speed / 160, 0.06, 0.2), 0.7 + Math.random() * 0.5, 1.08); } }
      // a helicopter close to the ground blows the surface outward: spray over water, a little dust over grass
      if (s.heli && s.power > 0.25 && !s.crashed) { const D = s.span, h = clamp(1 - s.agl / (D * 0.9), 0, 1) * s.power, amount = s.water ? 1 : s.paved ? (s.wet > 0.4 ? 0.6 : 0) : 0.45; washAcc += dt * 90 * h * amount; while (washAcc >= 1) { washAcc--; const q = Math.random() * 6.283, r = D * (0.42 + 0.2 * Math.random()), v = 6 + 7 * Math.random(); puff(s.x + Math.cos(q) * r, s.ground + 0.15, s.z + Math.sin(q) * r, Math.cos(q) * v, 0.5 + Math.random() * 1.2, Math.sin(q) * v, D * 0.1, D * 0.28, s.water || s.paved ? 0.13 : 0.07, 1.2 + Math.random(), s.water || s.paved ? 1.05 : 0.62); } }
      stepPuffs(dt, wind[0], wind[1]);
      // wing vortices: pulling hard, or a little earlier in damp air
      vx += ((s.plane && !s.down && !s.crashed && s.load > 1 ? clamp((s.load - 1) * 2.2, 0, 1) : 0) - vx) * Math.min(1, dt * 4);
      if (tips.length === 2) vortex.forEach((r, i) => { r.add(tips[i], Math.max(0.05, speed * 0.02), vx > 0.03); r.draw(dt, vx > 0.03 ? tips[i] : null, q => s.span * (0.006 + 0.02 * q), q => 0.4 * vx * Math.max(0, 1 - q / 0.75) * Math.min(1, q * 25 + 0.25), 0.75, eye); });
      // contrails: only where the air really is cold enough (about -40 degrees, 8 km and higher), and only behind burning fuel
      tr = s.jet && !s.crashed && s.msl > 7900 && s.power > 0.12 ? Math.min(1, tr + dt * 0.7) : Math.max(0, tr - dt * 1.5);
      if (tips.length === 2) trail.forEach((r, i) => { const h = b.copy(tips[i]).lerp(a.copy(tips[1 - i]), 0.34), c = h.clone().addScaledVector(s.dir, -s.len * 0.9); r.add(c, Math.max(20, speed * 0.28), tr > 0.05); r.draw(dt, tr > 0.05 ? c : null, q => s.span * (0.05 + 0.028 * q), q => 0.85 * Math.min(1, q * 2.5) * Math.max(0, 1 - q / 30), 30, eye); });
      // reheat
      burn += ((s.power > 0.93 && !s.crashed ? 1 : 0) - burn) * Math.min(1, dt * 5); flameMat.uniforms.uK.value = burn * (1.25 - 0.45 * (1 - s.day)); flameMat.uniforms.uT.value = (flameMat.uniforms.uT.value + dt) % 100; for (const f of flames) f.visible = burn > 0.03;
    },
  };
}

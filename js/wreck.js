// wreck.js — what happens to the aircraft after a crash. On water: a splash, it floats for a moment, fills, tips
// nose-down and sinks. On anything solid: the airframe breaks where it is bolted together, the pieces tumble,
// bounce and come to rest, with dust, glass and, after a hard hit, a small fire. (World metres.)
export function createWreck(THREE, scene) {
  const MAX = 700, P = Array.from({ length: MAX }, () => ({ life: 0 })), pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 4), sz = new Float32Array(MAX), geo = new THREE.BufferGeometry();
  for (const [n, a, k] of [['position', pos, 3], ['aC', col, 4], ['aS', sz, 1]]) geo.setAttribute(n, new THREE.BufferAttribute(a, k).setUsage(THREE.DynamicDrawUsage));
  const U = { uL: { value: 1 } };
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'attribute vec4 aC; attribute float aS; varying vec4 vC; void main(){ vC=aC; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(aS*projectionMatrix[1][1]*900./max(.5,-m.z),900.); }',
    fragmentShader: 'varying vec4 vC; uniform float uL; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=1.-smoothstep(0.,1.,r); a*=a*1.5; if(vC.a<0.) gl_FragColor=vec4(vC.rgb*a*-vC.a,0.); else gl_FragColor=vec4(vC.rgb*uL*vC.a*a,vC.a*a); }' }));
  pts.frustumCulled = false; pts.renderOrder = 22; pts.visible = false; scene.add(pts);
  const foam = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: 0 }, uT: { value: 0 }, uL: U.uL }, vertexShader: 'varying vec3 vP; void main(){ vP=position; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*vec4(m.xyz*.996,1.); }', fragmentShader: 'varying vec3 vP; uniform float uA,uT,uL; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } float n2(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y); } void main(){ float r=length(vP.xz); vec2 q=vP.xz*(4.+uT*.10); q+=vec2(n2(q*.7+uT*.05),n2(q*.7+9.))*1.6; float n=n2(q)*.5+n2(q*2.3+3.)*.3+n2(q*5.1+7.)*.2; float e=(1.-smoothstep(.35,1.,r))*smoothstep(.42+r*.14,.66+r*.14,n); gl_FragColor=vec4(vec3(.84*uL),e*uA); }' })); foam.visible = false; foam.renderOrder = 7; scene.add(foam);
  const scorch = new THREE.Mesh(new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uA: { value: 0 } }, vertexShader: 'varying vec2 vU; void main(){ vU=uv*2.-1.; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*vec4(m.xyz*.996,1.); }', fragmentShader: 'varying vec2 vU; uniform float uA; void main(){ float r=length(vU); if(r>1.) discard; float a=exp(-r*r*3.4)*uA; gl_FragColor=vec4(vec3(.04,.035,.03),a); }' })); scorch.visible = false; scorch.renderOrder = 6; scene.add(scorch);
  const fireGlow = new THREE.PointLight(0xff7b28, 0, 55, 1.8); fireGlow.visible = false; scene.add(fireGlow);
  let W = null, head = 0, hadPts = false; const R = Math.random, v3 = () => new THREE.Vector3(), tq = new THREE.Quaternion(), te = new THREE.Euler(), tv = v3(), m4 = new THREE.Matrix4();
  // one particle: kind 0 = mist/smoke (grows), 1 = drop/shard (falls), 2 = flame (glows)
  function emit(k, x, y, z, vx, vy, vz, life, size, c, a) { const p = P[head = (head + 1) % MAX]; Object.assign(p, { k, x, y, z, vx, vy, vz, life, t: 0, size, c, a }); pts.visible = true; }
  function clear() { if (!W) return; for (const d of W.debris) { scene.remove(d.o); } for (const p of P) p.life = 0; hadPts = false; pts.visible = foam.visible = scorch.visible = fireGlow.visible = false; foam.material.uniforms.uA.value = 0; scorch.material.uniforms.uA.value = 0; fireGlow.intensity = 0; W.quad.visible = true; W = null; }
  // the airframe as its bolted-together parts: every mesh goes to the nearest named part above it
  function breakUp(quad, vel, S, speed) {
    quad.updateMatrixWorld(true); const parts = new Map(), out = [];
    quad.traverse(o => { if (!o.isMesh || o.userData.mergedMesh || !o.geometry) return; let p = o, name = null, live = true; for (let q = o; q && q !== quad; q = q.parent) { if (q.userData.skipWreck) live = false; if (q.userData.partName && !name) { name = q.userData.partName; p = q; } } if (!live || o.material?.opacity < .3 || !o.geometry.attributes.position || (o.userData.noWreck)) return; const key = p === o && !name ? 'body' : p.uuid; if (!parts.has(key)) parts.set(key, []); parts.get(key).push(o); });
    for (const list of parts.values()) {
      const box = new THREE.Box3(); for (const o of list) { o.geometry.boundingBox || o.geometry.computeBoundingBox(); box.union(tb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); } if (box.isEmpty()) continue;
      const c = box.getCenter(v3()), g = new THREE.Group(), sizeV = box.getSize(v3()); g.position.copy(c);
      for (const o of list) { const m = new THREE.Mesh(o.geometry, o.userData.wreckMat || o.material); m.matrixAutoUpdate = false; m.matrix.copy(m4.makeTranslation(-c.x, -c.y, -c.z)).multiply(o.matrixWorld); m.castShadow = true; g.add(m); }
      const r = Math.max(.05 * S / 10, Math.min(sizeV.x, sizeV.y, sizeV.z) * .42), big = sizeV.length(), k = .16 + R() * .3; scene.add(g);
      out.push({ o: g, v: vel.clone().multiplyScalar(k).add(tv.set((R() - .5) * speed * .3, Math.abs(vel.y) * .25 + R() * speed * .16 + 1, (R() - .5) * speed * .3)), w: v3().set(R() - .5, R() - .5, R() - .5).multiplyScalar(Math.min(9, speed * 1.4 / Math.max(1, big))), r, rest: 0 });
    }
    return out;
  }
  const tb = new THREE.Box3();
  function start({ quad, vel, S, water, waterY, groundAt, speed, day }) {
    clear(); const p = quad.getWorldPosition(v3()); U.uL.value = .12 + .88 * day;
    W = { t: 0, dt: 0, quad, S, water, waterY, groundAt, debris: [], p, q: quad.quaternion.clone(), vel: vel.clone(), speed, az: Math.atan2(vel.x, vel.z) + 2.5, fire: 0, sunk: false };
    const e = Math.min(1, speed / 45), s = S / 10;
    if (water) {
      W.p.y = waterY; const n = 130 + 170 * e; for (let i = 0; i < n; i++) { const a = R() * 6.283, u = (1 + R() * 5) * s * (.5 + e), up = (3 + R() * 13) * (.35 + e) * Math.sqrt(s); emit(R() < .45 ? 0 : 1, p.x + Math.cos(a) * s * 2 * R(), waterY + .1, p.z + Math.sin(a) * s * 2 * R(), Math.cos(a) * u + vel.x * .16, up, Math.sin(a) * u + vel.z * .16, 1.1 + R() * 1.5, (.12 + R() * .35) * s * 1.5, [.88, .93, .96], .75); }
      for (let i = 0; i < 40; i++) { const a = R() * 6.283, u = R() * 1.4 * s; emit(1, p.x + Math.cos(a) * u, waterY + .2, p.z + Math.sin(a) * u, Math.cos(a) * u, (9 + R() * 11) * (.5 + e), Math.sin(a) * u, 1.2 + R() * .8, (.18 + R() * .26) * s, [.92, .96, .99], .8); }
      W.slide = Math.min(16, Math.hypot(vel.x, vel.z) * .3);
    } else {
      const hard = speed > (S > 5 ? 16 : 5); W.hard = hard;
      if (hard) { W.debris = breakUp(quad, vel, S, speed); if (W.debris.length > 1) quad.visible = false; else { for (const d of W.debris) scene.remove(d.o); W.debris = []; } }
      const n = 40 + 110 * e; for (let i = 0; i < n; i++) { const a = R() * 6.283, u = R() * 7 * s; emit(0, p.x, p.y + .2 * s, p.z, Math.cos(a) * u + vel.x * .1, R() * 4 * s, Math.sin(a) * u + vel.z * .1, 1.6 + R() * 2.4, (.5 + R() * 1.1) * s, [.44, .40, .34], .32); }
      if (hard) {
        for (let i = 0; i < 90; i++) { const a = R() * 6.283, u = (2 + R() * 10) * Math.sqrt(s); emit(1, p.x, p.y + .4 * s, p.z, Math.cos(a) * u + vel.x * .22, (1 + R() * 9) * Math.sqrt(s), Math.sin(a) * u + vel.z * .22, 2 + R() * 2, (.03 + R() * .09) * s, R() < .5 ? [.72, .82, .86] : [.2, .2, .21], .9); }
        for (let i = 0; i < 45; i++) { const a = R() * 6.283, u = (4 + R() * 14) * Math.sqrt(s); emit(2, p.x, p.y + .3 * s, p.z, Math.cos(a) * u + vel.x * .25, (2 + R() * 10) * Math.sqrt(s), Math.sin(a) * u + vel.z * .25, .25 + R() * .35, (.14 + R() * .16) * s, [1.6, .75 + R() * .4, .15], -.9); }
        W.fire = S > 5 && speed > 26 ? 26 : 0;
      }
    }
  }
  function update(dt) {
    if (!W) return; W.t += dt; const { S, t, p } = W, s = S / 10; foam.material.uniforms.uT.value = t;
    if (W.water) {
      const sink = Math.max(0, t - 7), float = Math.min(1, t / 1.2), nose = .10 * float + .85 * smooth(4, 19, t), dep = .065 * S * float + .05 * S * smooth(1, 8, t) + sink ** 1.6 * .055 * s;
      W.slide *= Math.exp(-dt * .9); const h = Math.hypot(W.vel.x, W.vel.z) || 1; p.x += W.vel.x / h * W.slide * dt; p.z += W.vel.z / h * W.slide * dt;
      const e = te.setFromQuaternion(W.q, 'YXZ'), k = 1 - Math.exp(-t * 1.4), bob = Math.exp(-t * .16); e.x += (nose - e.x) * k; e.z += ((.12 * smooth(3, 14, t)) - e.z) * k; e.x += Math.sin(t * 1.7) * .035 * bob; e.z += Math.sin(t * 1.25 + 1) * .05 * bob; W.oq = (W.oq || new THREE.Quaternion()).setFromEuler(e); W.op = (W.op || v3()).set(p.x, W.waterY - dep + Math.sin(t * 1.5) * .02 * S * bob, p.z);
      foam.visible = true; foam.position.set(p.x, W.waterY + .07, p.z); const r = (2 + 6.5 * (1 - Math.exp(-t * .5)) + t * .1) * s; foam.scale.set(r, 1, r); foam.material.uniforms.uA.value = .85 * Math.min(1, t * 2) * (1 - smooth(20, 34, t));
      if (t < 30 && R() < dt * (t > 9 ? 26 : 9)) { const a = R() * 6.283, u = R() * 2.6 * s; emit(1, p.x + Math.cos(a) * u, W.waterY + .03, p.z + Math.sin(a) * u, 0, .5 + R() * .8, 0, .35 + R() * .5, (.07 + R() * .16) * s, [.9, .95, .97], .8); }
      if (t > 34) W.sunk = true;
    } else {
      for (const d of W.debris) { if (d.rest > .6) continue; d.v.y -= 9.8 * dt; d.o.position.addScaledVector(d.v, dt); const w = d.w.length(); if (w > .001) { tq.setFromAxisAngle(tv.copy(d.w).divideScalar(w), w * dt); d.o.quaternion.premultiply(tq); } const g = W.groundAt(d.o.position.x, d.o.position.z, d.o.position.y);
        if (d.o.position.y < g + d.r) { d.o.position.y = g + d.r; const hit = -d.v.y; if (hit > 0) d.v.y = hit > .8 ? hit * .28 : 0; const f = Math.exp(-dt * 5); d.v.x *= hit > .8 ? .72 : f; d.v.z *= hit > .8 ? .72 : f; d.w.multiplyScalar(hit > .8 ? .55 : f); if (hit > 3) for (let i = 0; i < 4; i++) emit(0, d.o.position.x, g + .1, d.o.position.z, (R() - .5) * 2, R(), (R() - .5) * 2, 1 + R(), .5 * s, [.46, .42, .36], .22); d.rest = d.v.lengthSq() < .05 && w < .4 ? d.rest + dt : 0; } }
      const c = W.debris[0]?.o.position || p; if (W.debris.length) W.c = (W.c || p.clone()).lerp(c, 1 - Math.exp(-dt * 3));
      if (W.fire > 0) { W.fire -= dt; const k = Math.min(1, W.fire / 8), q = W.c || p; fireGlow.visible = true; fireGlow.position.set(q.x, q.y + 1.4 * s, q.z); fireGlow.intensity = (28 + Math.sin(t * 23) * 8 + Math.cos(t * 37) * 5) * k * s; if (R() < dt * 34 * k) emit(2, q.x + (R() - .5) * s, q.y + .1, q.z + (R() - .5) * s, (R() - .5) * .6, 1.4 + R() * 1.8, (R() - .5) * .6, .5 + R() * .5, (.6 + R() * .8) * s, R() < .5 ? [1.5, .55, .1] : [1.5, .85, .25], -.5); if (R() < dt * 16 * k) emit(2, q.x + (R() - .5) * s, q.y + .2, q.z + (R() - .5) * s, (R() - .5) * 3.5, 3 + R() * 5, (R() - .5) * 3.5, .6 + R() * .5, .11 * s, [1.8, .95, .3], -.9); } else { fireGlow.visible = false; fireGlow.intensity = 0; }
      if (W.hard) { const q = W.c || p, gy = W.groundAt(q.x, q.z, q.y); scorch.visible = true; scorch.position.set(q.x, gy + .05, q.z); scorch.scale.setScalar((1.6 + 2.1 * Math.min(1, t / 4)) * s); scorch.material.uniforms.uA.value = .62 * Math.min(1, t / 2.2); }
      if (W.hard && t < 52 && R() < dt * (t < 30 ? 13 : 5)) { const q = W.c || p; emit(0, q.x + (R() - .5) * s, q.y + .6 * s, q.z + (R() - .5) * s, .9 + R() * .5, 1.7 + R() * 1.3, (R() - .5) * .5, 4 + R() * 3, (.8 + R() * .9) * s, W.fire > 0 ? [.13, .13, .14] : [.5, .5, .51], t < 30 ? .24 : .14); }
    }
    let n = 0; P.forEach((q, i) => { if (q.life > 0) { q.t += dt; q.life -= dt; const f = Math.max(0, q.life) / (Math.max(0, q.life) + q.t || 1); if (q.k === 1) q.vy -= 9.8 * dt; else { const d = Math.exp(-dt * (q.k ? .6 : 1.1)); q.vx *= d; q.vz *= d; q.vy *= q.k ? 1 : Math.exp(-dt * .5); } q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (W.water && q.y < W.waterY - .1) q.life = 0; pos[i * 3] = q.x; pos[i * 3 + 1] = q.y; pos[i * 3 + 2] = q.z; col[i * 4] = q.c[0]; col[i * 4 + 1] = q.c[1]; col[i * 4 + 2] = q.c[2]; col[i * 4 + 3] = q.a * Math.max(0, Math.min(1, f * 1.8, q.t * 14)); sz[i] = q.size * (q.k === 0 ? 1 + (1 - f) * 2.6 : q.k === 2 ? .5 + f * .6 : 1); n++; } else { sz[i] = 0; col[i * 4 + 3] = 0; pos[i * 3 + 1] = -1e4; } });
    if (n > 0 || hadPts) { for (const a of Object.values(geo.attributes)) a.needsUpdate = true; hadPts = n > 0; } pts.visible = n > 0;
  }
  // a slow walk round the scene, a little above it
  function camera(cam) { if (!W) return; const { t, S, p } = W, c = W.water ? p : W.c || p, r = S * (W.water ? 2.1 : 2.5) + t * .05 * S * .1, a = W.az + t * .07, g = W.water ? W.waterY : W.groundAt(c.x + Math.sin(a) * r, c.z + Math.cos(a) * r, c.y + 3); const y = Math.max(g + .16 * S, (W.water ? W.waterY : c.y) + S * .55); tv.set(c.x + Math.sin(a) * r, y, c.z + Math.cos(a) * r); if (!W.cp) W.cp = cam.position.clone(); W.cp.lerp(tv, 1 - Math.exp(-W.dt * 2.2)); cam.position.copy(W.cp); cam.up.set(0, 1, 0); W.cl = (W.cl || v3().copy(c)).lerp(tv.set(c.x, (W.water ? W.waterY : c.y) + .04 * S, c.z), .1); cam.lookAt(W.cl); }
  const smooth = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  return { start, clear, update: dt => { if (W) W.dt = dt; update(dt); }, camera, get on() { return !!W; }, get water() { return W?.water; }, get t() { return W ? W.t : 0; }, get pose() { return W && W.water && W.op ? W : null; }, get debris() { return W ? W.debris.length : 0; } };
}

// fountains.js — water that really leaps: every drop flies its own arc (in the shader), jets rise and fall in turn,
// lit from below at night. In front of the terminal, in the city parks, and one giant jet on the lake.
import { LAKE } from './ground.js';
export function createFountains(THREE, L, ground, map, plaza) {
  const group = new THREE.Group(), list = [], parks = [];
  // rings: [jets, radius, height, lean (metres it travels), drops per jet, group for the rhythm]
  const make = (rings, spread) => {
    const A = [], B = []; let maxR = 2, maxH = 2;
    for (const [n, R, h, lean, k, g] of rings) {
      maxR = Math.max(maxR, R + Math.abs(lean) + spread * h + 2); maxH = Math.max(maxH, h + 2);
      for (let i = 0; i < n; i++) { const a = i / n * 6.28318; for (let q = 0; q < k; q++) { A.push(Math.cos(a) * R, Math.sin(a) * R, Math.cos(a) * lean + (Math.random() - .5) * spread * h, Math.sin(a) * lean + (Math.random() - .5) * spread * h); B.push(Math.random(), h * (.9 + Math.random() * .14), g + i / n, Math.random()); } }
    }
    const G = new THREE.BufferGeometry();
    G.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(A.length / 4 * 3), 3));
    G.setAttribute('a1', new THREE.Float32BufferAttribute(A, 4));
    G.setAttribute('b1', new THREE.Float32BufferAttribute(B, 4));
    G.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, maxH * .55, 0), Math.hypot(maxR, maxH * .65));
    return G;
  };
  const mat = (size, dance, fall) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...L.U, uS: { value: size }, uDn: { value: dance }, uFl: { value: fall } },
    vertexShader: 'attribute vec4 a1,b1; uniform float uTime,uS,uDn; varying float vA,vK,vH; varying float vD; void main(){ float h=b1.y*(1.-uDn*.5*(1.+sin(uTime*.8+b1.z*6.2832*.5+floor(b1.z)*1.7))*.75); float T=2.*sqrt(2.*h/9.81), t=fract(uTime/T+b1.x); vec3 p=vec3(a1.x+a1.z*t,4.*h*t*(1.-t),a1.y+a1.w*t); vec4 w=modelMatrix*vec4(p,1.), m=viewMatrix*w; vD=-m.z; gl_Position=projectionMatrix*m; float px=uS*(.55+.9*t+.5*b1.w)*900./vD; px*=1.7; gl_PointSize=clamp(px,1.5,26.); vA=min(1.,px/3.)*(1.-.55*smoothstep(10.,26.,px))*(1.-smoothstep(.86,1.,t))*smoothstep(0.,.03,t); vK=floor(b1.z); vH=p.y/h; }',
    fragmentShader: 'uniform float uDay,uNight; uniform vec3 uSunC; varying float vA,vK,vH,vD; void main(){ vec2 q=(gl_PointCoord-.5)*2.; float r=length(q*vec2(2.1,1.)); float a=exp(-r*r*3.2)*smoothstep(1.,.7,length(q))*vA*.34; vec3 n=mix(vec3(1.,.66,.22),vec3(.35,.8,1.),step(.5,fract(vK*.5))); vec3 c=vec3(.93,.96,1.)*(uDay*.95+.02)+n*uNight*(1.1-.7*vH); gl_FragColor=vec4(c,a*exp(-vD/16000.)); }' });
  const put = (G, M, x, y, z, far) => { const p = new THREE.Points(G, M); p.position.set(x, y, z); p.frustumCulled = true; p.renderOrder = 19; p.updateMatrix(); p.matrixAutoUpdate = false; group.add(p); list.push({ p, x, z, far }); return p; };
  put(make([[1, 0, 26, 0, 1400, 0], [8, 1.5, 19, 1.6, 220, 0], [18, 5.2, 12.5, -3.4, 120, 1], [40, 12, 7.6, 6.2, 75, 2]], .032), mat(.28, .85, 0), plaza.x, .55, plaza.z, 1600);
  // Park fountains use two distance LODs and frustum culling so 111 parks never flood GPU fill rate.
  const pgHi = make([[1, 0, 11.2, 0, 420, 0], [8, 1.4, 7.4, 1.2, 75, 1], [24, 2.2, 5.2, 3.8, 32, 2]], .045), pmHi = mat(.21, .48, 0);
  const pgLo = make([[1, 0, 11.2, 0, 140, 0], [8, 1.4, 7.4, 1.2, 24, 1], [16, 2.2, 5.2, 3.8, 12, 2]], .045), pmLo = mat(.28, .48, 0);
  for (const [x, z] of map.parks) { const y = ground.heightAt(x, z) + 1.1, p = new THREE.Points(pgLo, pmLo); p.position.set(x, y, z); p.frustumCulled = true; p.renderOrder = 19; p.updateMatrix(); p.matrixAutoUpdate = false; p.visible = false; group.add(p); parks.push({ p, x, z, hi: false }); }
  if (map.wheel) { const wx = map.wheel[0] + 42, wz = map.wheel[1] + 28; put(make([[1, 0, 32, 0, 1200, 0], [10, 2, 21, 2.4, 180, 0], [28, 8.5, 12, 5.5, 85, 1]], .04), mat(.30, .8, 0), wx, ground.heightAt(wx, wz) + .6, wz, 2200); }
  put(make([[1, 0, 185, 34, 1600, 0], [4, 1.8, 155, 28, 360, 0]], .055), mat(2.0, 0, 0), -420, LAKE.level, LAKE.z1 - 900, 14000);
  const poolMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: L.U, vertexShader: 'varying vec2 vU; void main(){ vU=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 vU; uniform float uNight,uTime; void main(){ float r=length(vU); if(r>1.) discard; float a=exp(-r*r*2.4)*(.65+.35*sin(r*16.-uTime*4.2))*uNight*.45; vec3 c=mix(vec3(.25,.75,1.),vec3(1.,.65,.22),.5+.5*sin(uTime*.7)); gl_FragColor=vec4(c*a,1.); }' });
  const pools = [[plaza.x, .69, plaza.z, 19.5], [-420, LAKE.level + .18, LAKE.z1 - 900, 28], ...map.parks.map(([x, z]) => [x, ground.heightAt(x, z) + .96, z, 6.4])];
  if (map.wheel) pools.push([map.wheel[0] + 42, ground.heightAt(map.wheel[0] + 42, map.wheel[1] + 28) + .68, map.wheel[1] + 28, 11.5]);
  const poolGlow = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), poolMat, pools.length);
  const pm4 = new THREE.Matrix4(); pools.forEach(([x, y, z, r], i) => { pm4.makeScale(r, 1, r).setPosition(x, y, z); poolGlow.setMatrixAt(i, pm4); });
  poolGlow.instanceMatrix.needsUpdate = true; poolGlow.frustumCulled = false; poolGlow.renderOrder = 18; group.add(poolGlow);
  const DIST = { ultra: [650, 1400], high: [420, 1000], medium: [280, 700], low: [0, 420] };
  return { group, update(cam, q = 'high') {
    for (const f of list) f.p.visible = Math.abs(f.x - cam.x) < f.far && Math.abs(f.z - cam.z) < f.far;
    const [dHi, dFar] = DIST[q] || DIST.high;
    for (const f of parks) {
      const dx = Math.abs(f.x - cam.x), dz = Math.abs(f.z - cam.z), vis = dx < dFar && dz < dFar;
      f.p.visible = vis;
      if (vis) { const hi = dx < dHi && dz < dHi && (dx * dx + dz * dz) < dHi * dHi; if (hi !== f.hi) { f.hi = hi; f.p.geometry = hi ? pgHi : pgLo; f.p.material = hi ? pmHi : pmLo; } }
    }
    poolGlow.visible = L.U.uNight.value > 0.04;
  } };
}

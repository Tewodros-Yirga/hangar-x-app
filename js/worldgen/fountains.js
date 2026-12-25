// fountains.js — water that really leaps: every drop flies its own arc (in the shader), jets rise and fall in turn,
// lit from below at night. In front of the terminal, in the city parks, and one giant jet on the lake.
import { LAKE } from './ground.js';
export function createFountains(THREE, L, ground, map, plaza) {
  const group = new THREE.Group(), list = [];
  // rings: [jets, radius, height, lean (metres it travels), drops per jet, group for the rhythm]
  const make = (rings, spread) => { const A = [], B = []; for (const [n, R, h, lean, k, g] of rings) for (let i = 0; i < n; i++) { const a = i / n * 6.28318; for (let q = 0; q < k; q++) { A.push(Math.cos(a) * R, Math.sin(a) * R, Math.cos(a) * lean + (Math.random() - .5) * spread * h, Math.sin(a) * lean + (Math.random() - .5) * spread * h); B.push(Math.random(), h * (.9 + Math.random() * .14), g + i / n, Math.random()); } } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(A.length / 4 * 3), 3)); G.setAttribute('a1', new THREE.Float32BufferAttribute(A, 4)); G.setAttribute('b1', new THREE.Float32BufferAttribute(B, 4)); return G; };
  const mat = (size, dance, fall) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...L.U, uS: { value: size }, uDn: { value: dance }, uFl: { value: fall } },
    vertexShader: 'attribute vec4 a1,b1; uniform float uTime,uS,uDn; varying float vA,vK,vH; varying float vD; void main(){ float h=b1.y*(1.-uDn*.5*(1.+sin(uTime*.8+b1.z*6.2832*.5+floor(b1.z)*1.7))*.75); float T=2.*sqrt(2.*h/9.81), t=fract(uTime/T+b1.x); vec3 p=vec3(a1.x+a1.z*t,4.*h*t*(1.-t),a1.y+a1.w*t); vec4 w=modelMatrix*vec4(p,1.), m=viewMatrix*w; vD=-m.z; gl_Position=projectionMatrix*m; float px=uS*(.55+.9*t+.5*b1.w)*900./vD; gl_PointSize=clamp(px,1.,60.); vA=min(1.,px/1.6)*(1.-smoothstep(.86,1.,t))*smoothstep(0.,.03,t); vK=floor(b1.z); vH=p.y/h; }',
    fragmentShader: 'uniform float uDay,uNight; uniform vec3 uSunC; varying float vA,vK,vH,vD; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.15,r)*vA*.42; vec3 n=mix(vec3(1.,.66,.22),vec3(.35,.8,1.),step(.5,fract(vK*.5))); vec3 c=vec3(.93,.96,1.)*(uDay*.95+.02)+n*uNight*(1.1-.7*vH); gl_FragColor=vec4(c,a*exp(-vD/16000.)); }' });
  const put = (G, M, x, y, z, far) => { const p = new THREE.Points(G, M); p.position.set(x, y, z); p.frustumCulled = false; p.renderOrder = 19; p.updateMatrix(); p.matrixAutoUpdate = false; group.add(p); list.push({ p, x, z, far }); };
  put(make([[1, 0, 19, 0, 2600, 0], [6, 1, 14, 1.2, 420, 0], [16, 5, 9.5, -3.2, 230, 1], [36, 11.5, 6, 5.6, 170, 2]], .03), mat(.2, .8, 0), plaza.x, .55, plaza.z, 1500);
  const pg = make([[1, 0, 6.4, 0, 700, 0], [16, 1.6, 3.6, 2.6, 110, 1]], .05), pm = mat(.12, .35, 0); for (const [x, z] of map.parks) put(pg, pm, x, ground.heightAt(x, z) + .9, z, 700);
  put(make([[1, 0, 135, 26, 2600, 0], [3, 1.2, 118, 22, 700, 0]], .05), mat(1.5, 0, 0), -420, LAKE.level, LAKE.z1 - 900, 14000);
  return { group, update(cam) { for (const f of list) f.p.visible = Math.abs(f.x - cam.x) < f.far && Math.abs(f.z - cam.z) < f.far; } };
}

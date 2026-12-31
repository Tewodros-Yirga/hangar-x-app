// looks.js — how everything in the generated world is lit and coloured. One shared set of light rules
// (sun through haze, mountain shadows, cloud shadows, near shadows, sky-coloured distance) is patched
// into three.js's own materials, so ground, trees, houses, roads and water always agree.
import { signs } from './signs.js';
export function createLooks(THREE) {
  const dummy = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })();
  const dummyD = new THREE.DepthTexture(1, 1); dummyD.compareFunction = THREE.LessEqualCompare; dummyD.needsUpdate = true;
  const v3 = (...a) => new THREE.Vector3(...a);
  const U = { uRs: { value: 1 }, uSun: { value: v3(0, 1, 0) }, uDay: { value: 1 }, uGold: { value: 0 }, uOver: { value: 0 }, uHaze: { value: 1 }, uTime: { value: 0 }, uWind: { value: new THREE.Vector2(3, 1) }, uCov: { value: .45 }, uNight: { value: 0 }, uWet: { value: 0 },
    uShade: { value: dummy }, uWx: { value: dummy }, uOff: { value: new THREE.Vector2() }, uLS: { value: dummyD }, uLM: { value: new THREE.Matrix4() }, uLon: { value: 0 }, uLSSz: { value: 2048 }, uA: { value: dummy }, uB: { value: dummy }, uSt: { value: dummy }, uCy: { value: 0 }, uSg: { value: signs(THREE) }, uG: { value: null }, uSunC: { value: v3(1, 1, 1) }, uCan: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } };
  const HALF = 20480;
  const ATMO = /* glsl */`
    uniform vec3 uSun, uSunC; uniform float uDay, uGold, uOver, uHaze, uTime, uNight, uCov; uniform sampler2D uWx; uniform vec2 uOff;
    float cloudCover(vec2 p){ vec2 q=(p+uOff)/26000.; vec4 a=texture2D(uWx,q); float n=a.r*.72+a.g*.28; return smoothstep(1.-uCov-.13,1.-uCov+.22,n); }
    vec3 skyCol(vec3 d, float disc){
      float h=max(d.y,0.), mu=max(dot(d,uSun),0.);
      vec3 zen=mix(vec3(.004,.007,.018),vec3(.035,.125,.40),uDay), hor=mix(vec3(.012,.018,.035),vec3(.40,.57,.78),uDay);
      if(uGold>.001){   // (only around sunset and sunrise: this runs for nearly every pixel)
      float toward=pow(max(0.,dot(normalize(d.xz+1e-5),normalize(uSun.xz+1e-5))*.5+.5),2.);
      hor=mix(hor,mix(vec3(.48,.34,.48),vec3(1.08,.56,.23),toward),uGold*.88);
      // Belt of Venus: delicate rose-violet anti-solar glow just above the opposite horizon at dusk/dawn
      float anti=pow(max(0.,1.-toward),2.2)*exp(-abs(h-.09)*14.)*uGold*(1.-uOver*.85);
      hor=mix(hor,hor+vec3(.24,.10,.22)*anti,1.);
      zen=mix(zen,vec3(.09,.16,.36),uGold*.6);
      }
      vec3 c=mix(hor,zen,1.-exp(-h*mix(3.4,2.4,uGold)));
      float m6=mu*mu*mu; m6*=m6; float m48=m6*m6; m48*=m48; m48*=m48; c+=uSunC*(m6*.07+m48*.22+(disc>0.&&mu>.97?pow(mu,700.)*1.2*disc:0.))*(uDay+uGold*.6)*(1.-uOver*.9); if(uGold>.001) c+=vec3(1.,.36,.07)*((m6*.16+m48*.34)*exp(-h*2.6)*uGold*(1.-uOver*.85));
      if(uNight>.05){
        vec3 mn=normalize(vec3(-uSun.x,max(-uSun.y,.35),-uSun.z)); float mm=max(dot(d,mn),0.);
        c+=vec3(.78,.86,1.)*(pow(mm,24.)*.06+pow(mm,900.)*1.1*disc)*uNight*(1.-uOver*.9);
        if(disc>.5&&d.y>.04){ vec2 sp=floor(d.xz/(d.y+.25)*260.); float sr=fract(sin(dot(sp,vec2(127.1,311.7)))*43758.5453); if(sr>.9965){ float tw=.78+.22*sin(uTime*(2.1+fract(sr*91.)*3.5)+sr*628.); c+=vec3(.92,.95,1.)*(sr-.9965)*245.*tw*uNight*(1.-uOver)*smoothstep(.04,.22,d.y); } }
      }
      float g=dot(c,vec3(.3,.55,.15)); return mix(c,vec3(g)*vec3(.92,.97,1.04)*.85,uOver*.85)+vec3(.030,.022,.015)*(uNight*uOver*exp(-h*2.2));
    }
    vec3 aerial(vec3 c, vec3 p){
      vec3 r=p-cameraPosition; float L=length(r); vec3 d=r/max(L,.001); float H=1300., ya=cameraPosition.y+80., yb=p.y+80., dy=yb-ya;
      float k=abs(dy)<4.? exp(-max(ya,0.)/H) : (exp(-max(ya,-60.)/H)-exp(-max(yb,-60.)/H))*H/dy;
      float od=L*k*uHaze/30000.; vec3 T=exp(-od*vec3(.72,1.,1.42)); vec3 s=skyCol(normalize(vec3(d.x,max(d.y,.015),d.z)),0.);
      return c*T+s*(1.-T);
    }`;
  // wet tar and stone: a thin film everywhere, standing water in the hollows, dimpled by the drops
  const WET = /* glsl */`
    vec3 wetSky(vec3 p, float film){ float D=distance(p,cameraPosition); vec3 V=(p-cameraPosition)/max(D,.01); float pud=smoothstep(.40,.66,texture2D(uWx,p.xz/90.).a*.45+texture2D(uWx,p.zx/420.).r*.55); film*=.85+.3*texture2D(uWx,p.xz/9.).a;
      float near=1.-smoothstep(12.,60.,D); vec2 e=vec2(0.); if(near>0.) e=(vec2(texture2D(uWx,p.xz/.83+fract(uTime*vec2(.9,.37))).a,texture2D(uWx,p.zx/.71-fract(uTime*vec2(.53,.8))).a)-.5)*.10*near;
      vec3 R=reflect(V,normalize(vec3(e.x,1.,e.y))); float F=.03+.80*pow(max(0.,1.-max(-V.y,0.)),4.5); return skyCol(vec3(R.x,max(R.y,.02),R.z),0.)*F*mix(film,1.,pud); }`;
  const SUN = /* glsl */`
    uniform sampler2D uShade; uniform highp sampler2DShadow uLS; uniform mat4 uLM; uniform float uLon, uLSSz; vec3 gNO=vec3(0.);   // gNO = how far to step off the surface before asking 'is this in shadow?' (else it shades itself in stripes)
    float sunAt(vec3 p){
      vec2 q=(p.xz+${HALF}.)/${HALF * 2}.; float s=(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.)?texture2D(uShade,q).r:1.;
      vec2 cp=p.xz+uSun.xz/max(uSun.y,.12)*(1500.-p.y); s*=1.-cloudCover(cp)*.72*(1.-uOver);
      if(uLon>.5){ vec4 l=uLM*vec4(p+gNO,1.); vec3 c=l.xyz/l.w*.5+.5; float e=max(abs(c.x-.5),abs(c.y-.5)); if(e<.495&&c.z<1.){ vec2 o=vec2(.7/uLSSz); float z=c.z-.00022; float t=0.;
        t+=texture(uLS,vec3(c.xy+o*vec2(-1.,-.4),z)); t+=texture(uLS,vec3(c.xy+o*vec2(.4,-1.),z)); t+=texture(uLS,vec3(c.xy+o*vec2(1.,.4),z)); t+=texture(uLS,vec3(c.xy+o*vec2(-.4,1.),z)); s*=mix(t*.25,1.,smoothstep(.42,.495,e)); } }
      return s;
    }`;
  // patch a stock material: opts.vert (before projection: may change `transformed`), opts.col (after colour), opts.rough, opts.emit
  function patch(m, key, { vPars = '', vNorm = '', vBody = '', fPars = '', fCol = '', fNorm = '', fRough = '', fEmit = '', uni = {}, pull = 0 } = {}) {
    m.fog = false; m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U, uni);
      const light = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= gSun;');
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform float uTime; uniform vec2 uWind;\n' + vPars)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + vNorm).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vBody)
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;' + (pull ? `gl_Position=projectionMatrix*vec4(mvPosition.xyz*(1.-${pull}*smoothstep(12.,160.,-mvPosition.z)),1.);` : ''));
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRs;\n#define fwidth(x) (fwidth(x)*uRs)\nvarying vec3 vWP; float gSun=1., gCan=0.; uniform float uWet,uCan,uCy; uniform sampler2D uSt; float stD(vec2 p){ return texture2D(uSt,(p-vec2(1150.,4450.))/4400.+.5).r*24.; }\n' + ATMO + WET + SUN + fPars)
        .replace('#include <color_fragment>', '#include <color_fragment>\n{ vec3 gn=cross(dFdx(vWP),dFdy(vWP)); gn/=max(length(gn),1e-12); if(dot(gn,cameraPosition-vWP)<0.) gn=-gn; float gc=dot(gn,uSun); gNO=gn*sqrt(max(0.,1.-gc*gc))*min(1.9,2590./uLSSz); }\n' + fCol).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + fNorm)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + fRough).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + fEmit)
        .replace('#include <lights_fragment_begin>', `gSun=sunAt(vWP); if(uCan>.01){ // under the trees: sun spots through the leaves, and eyes used to the shade
          gCan=uCan*(1.-smoothstep(50.,170.,distance(vWP,cameraPosition))); vec2 sp=vWP.xz+uSun.xz/max(uSun.y,.2)*(12.-vWP.y)+sin(uTime*vec2(.5,.37))*.12; float k=texture2D(uWx,sp/29.).a*.6+texture2D(uWx,sp.yx/11.+.4).a*.4; gSun=max(gSun,gCan*(.10+.75*smoothstep(.54,.68,k))*uDay*(1.-uOver)); }
        ` + light)
        // (last part, at night: aircraft, tugs and people on the apron stand in the same mast light as the pavement, airfield.js pave())
        // (cg: streets in the shade of buildings get light bounced off sunlit walls and paving)
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directDiffuse*=1.35; reflectedLight.indirectDiffuse*=mix(vec3(.84,.90,1.02),vec3(1.5,1.25,1.2),uGold)+uNight*vec3(.22,.24,.30)+uOver*.75; reflectedLight.indirectDiffuse*=1.+gCan*vec3(1.5,1.75,1.2); { float dn=max(0.,.5-.5*inverseTransformDirection(normal,viewMatrix).y); reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.27,.25,.205)*(dn*sqrt(dn)*uDay*(1.-.6*uOver)); } float cg=1.-smoothstep(3100.,3950.,distance(vWP.xz,vec2(1150.,4450.))); if(cg>0.) reflectedLight.indirectDiffuse*=1.+vec3(1.5,1.38,1.2)*(cg*uDay*(1.-gSun)*exp(-max(0.,vWP.y-uCy)/45.)*(1.-uOver*.7)); if(uNight>.05){ float cd=distance(vWP.xz,vec2(1150.,4450.)); float sd=cd<2200.?stD(vWP.xz):8.; reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.67,.36)*uNight*cg*(.12+.55*exp(-sd*sd/170.))*exp(-max(0.,vWP.y-uCy-4.)/13.); if(vWP.y>.06&&vWP.y<30.&&vWP.x>225.&&vWP.x<540.&&vWP.z>320.&&vWP.z<1345.){ float az=abs(mod(vWP.z-335.,90.)-45.), a1=vWP.x-465., a2=vWP.x-405.; reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.84,.6)*uNight*(.10+.55*exp(-(a1*a1+az*az)/1800.)+.33*exp(-(a2*a2+az*az)/2800.))*exp(-max(0.,vWP.y-12.)/8.); } }')
        .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb=aerial(gl_FragColor.rgb,vWP);\n#include <tonemapping_fragment>');
    }; m.customProgramCacheKey = () => 'hxgen-' + key; return m;
  }
  // --- ground ---
  const terrain = patch(new THREE.MeshLambertMaterial({ color: 0xffffff }), 'terrain', {
    vPars: 'attribute float wet; varying float vWet; varying vec3 vNW;', vNorm: 'vNW=objectNormal;', vBody: 'vWet=wet;',
    fPars: /* glsl */`varying float vWet; varying vec3 vNW; uniform sampler2D uA,uB; uniform mediump sampler2DArray uG; vec3 gN; float gRel;
      uniform vec2 uWind;
      float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float ih(ivec2 p){ uint h=uint(p.x)*374761393u+uint(p.y)*668265263u; h=(h^(h>>13))*1274126177u; return float((h^(h>>16))&1023u)/1024.; }
      vec4 mat4s(float l, vec2 uv, vec2 gx, vec2 gy, float d){ if(d>3400.) return vec4(.5); float k=smoothstep(60.,500.,d); vec4 a=d<900.?textureGrad(uG,vec3(uv,l),gx,gy):vec4(.5), b=textureGrad(uG,vec3(uv.yx*.137+.31,l),gx.yx*.137,gy.yx*.137); vec4 c=mix(a,b,.35+.45*k); if(d<70.){ vec4 f=textureGrad(uG,vec3(uv*5.3,l),gx*5.3,gy*5.3); c+=(f-.5)*.75*(1.-smoothstep(25.,70.,d)); } return mix(c,vec4(.5),smoothstep(2200.,3400.,d)); }`,
    fCol: /* glsl */`{
      vec2 xz=vWP.xz; float D=distance(vWP,cameraPosition); vec2 q=(xz+${HALF}.)/${HALF * 2}.; float inn=step(abs(xz.x),20400.)*step(abs(xz.y),20400.);
      vec4 A=texture2D(uA,q), B=texture2D(uB,q); vec3 tn; tn.xz=(A.xy*255.-128.)/127.; tn.y=sqrt(max(.05,1.-dot(tn.xz,tn.xz)));
      gN=normalize(mix(normalize(vNW),tn,inn*smoothstep(700.,1700.,D))); float sl=1.-gN.y, y=vWP.y;
      vec4 w1=texture2D(uWx,xz/2300.), w2=texture2D(uWx,xz/390.+.3), w3=texture2D(uWx,xz/71.); float n=w1.r*.5+w2.g*.3+w3.a*.2;
      float forest=A.z*inn, moist=mix(.35,A.w,inn), town=B.x*inn, farm=B.y*inn;
      vec2 X=dFdx(xz)*uRs, Y=dFdy(xz)*uRs; float yx=dFdx(y), yy=dFdy(y); vec4 g=mat4s(0.,xz/5.3,X/5.3,Y/5.3,D), rk=vec4(.5), gr=vec4(.5), ff=vec4(.5); bool sx=abs(gN.x)>abs(gN.z);
      if(sl>.13||y>900.) rk=mat4s(1.,(sx?vec2(xz.y,y*1.6):vec2(xz.x,y*1.6))/17.,(sx?vec2(X.y,yx*1.6):vec2(X.x,yx*1.6))/17.,(sx?vec2(Y.y,yy*1.6):vec2(Y.x,yy*1.6))/17.,D); if(town>.03||vWet<4.||sl>.05||y>800.) gr=mat4s(2.,xz/6.1,X/6.1,Y/6.1,D); if(forest>.1&&D<2300.) ff=mat4s(3.,xz/7.7,X/7.7,Y/7.7,D);
      float dry=clamp(.15+(n-.5)*2.6+smoothstep(250.,1300.,y)*.55-moist*.7+sl*.5,0.,1.);
      vec3 grass=mix(vec3(.125,.190,.050),vec3(.30,.265,.110),dry*(1.-.6*step(abs(xz.x-60.),500.)*step(abs(xz.y-850.),1240.)))*(g.rgb*1.5+.3); grass*=.78+.5*w2.a; { float md=smoothstep(.56,.72,w1.g+w2.b*.18)*(1.-farm)*(1.-smoothstep(300.,1500.,D))*step(500.,abs(xz.x-60.)+step(1240.,abs(xz.y-850.))*500.); if(md>.01){ float fd=texture2D(uWx,xz/3.7).a*texture2D(uWx,xz.yx/1.3+.2).a; vec3 fc=w2.r<.45?vec3(.75,.55,.06):w2.r<.55?vec3(.62,.60,.62):vec3(.42,.16,.50); grass=mix(grass,fc,md*mix(smoothstep(.30,.42,fd)*.85,.22,smoothstep(30.,220.,D))); } }
      // the airfield: short striped grass beside the runways, longer meadow grass between them, bare earth at the edges
      if(abs(xz.x-70.)<470.&&abs(xz.y-840.)<1220.){ float a0=abs(xz.x), a1=abs(xz.x+250.), a2=abs(xz.x-170.), in1=step(-150.,xz.y)*step(xz.y,1780.), e=mix(200.,min(min(a0-17.5,a1-14.),a2-11.5),in1), cut=1.-smoothstep(30.,31.5,e+(w3.a-.5)*1.5);
        float band=step(.5,fract(xz.x/15.)), along=step(.5,fract(xz.y/120.)); vec3 sh=vec3(.135,.205,.055)*(g.rgb*1.3+.4)*mix(.90,1.14,band)*mix(.97,1.04,along)*(.88+.25*w2.a), lg=mix(vec3(.155,.200,.062),vec3(.235,.235,.090),smoothstep(.36,.74,w2.g*.6+w3.b*.4))*(g.rgb*1.6+.2)*(.70+.6*w3.a);
        float bl=smoothstep(.55,.70,w2.b*.6+w1.a*.4); if(D<900.){ float fd=texture2D(uWx,xz/3.1).a*texture2D(uWx,xz.yx/1.2+.2).a; lg=mix(lg,w2.r<.5?vec3(.72,.56,.08):vec3(.66,.64,.62),bl*smoothstep(.33,.44,fd)*.6*(1.-smoothstep(150.,900.,D))); }
        grass=mix(lg,sh,cut); grass=mix(grass,vec3(.20,.165,.105)*(g.rgb+.5),smoothstep(1.6,.1,e+w3.r*1.4)*.65*step(-3.,e)); }
      // farmland: patchwork fields, each with its own crop and direction of the rows
      if(farm>.02){ vec2 f=mat2(.955,-.296,.296,.955)*xz; float row=floor(f.y/118.); f.x+=ih(ivec2(row,3))*170.; vec2 S=vec2(150.+90.*ih(ivec2(row,9)),118.); vec2 id=vec2(floor(f.x/S.x),row), e=abs(fract(f/S)-.5)*S; float r=ih(ivec2(id)), r2=ih(ivec2(id)+ivec2(57,91)), ed=min(S.x*.5-e.x,S.y*.5-e.y)+(w3.a-.5)*3.;
        vec3 cr=r<.34?mix(vec3(.082,.135,.032),vec3(.12,.17,.05),r2):r<.62?mix(vec3(.15,.175,.06),vec3(.20,.20,.075),r2):r<.8?mix(vec3(.30,.245,.115),vec3(.36,.30,.15),r2):mix(vec3(.17,.12,.075),vec3(.225,.165,.105),r2);
        vec2 dir=r2<.5?f:f.yx; float ln=sin(dir.x*1.9), tr=1.-smoothstep(.25,.7,abs(fract(dir.x/19.)-.5)*19.); cr*=(.94+.12*ln*(1.-smoothstep(60.,300.,D)))*(.62+.5*w3.a+.32*w2.r)*(g.rgb*.8+.6); cr=mix(cr,cr*.72,tr*.6*(1.-smoothstep(300.,1200.,D))); cr=mix(cr,grass,.22+.3*smoothstep(.55,.8,w2.g));
        if(D<170.){ float fx=fwidth(dir.x), kn=(1.-smoothstep(.10,.34,fx))*(1.-smoothstep(90.,170.,D)); if(kn>.01){ float cl=texture2D(uWx,f/2.1).a, cs=texture2D(uWx,f.yx/.63).a, u=dir.x/.8+(cl-.5)*.35, rw=abs(fract(u)-.5)*2.; vec3 soil=vec3(.150,.105,.066)*(.55+.9*cs)*(.7+.6*cl);
          vec3 nr=r<.62?mix(soil,cr*(.65+1.15*cs)*vec3(1.05,1.2,.95),smoothstep(.30,.58,rw+(cs-.5)*.7)):r<.8?cr*(.60+.85*cs)*(.86+.28*smoothstep(.2,.8,rw)):soil*1.25*(.62+.62*smoothstep(.1,.9,rw+(cl-.5)*.4)); cr=mix(cr,nr,kn*.85); } }
        cr=mix(vec3(.055,.078,.026)*(.6+.8*w3.a),cr,smoothstep(1.5,4.5,ed+smoothstep(.45,.65,w2.a)*6.)); grass=mix(grass,cr,smoothstep(.12,.5,farm)); }
      vec3 fl=mix(vec3(.050,.066,.022),vec3(.12,.085,.045),w3.r*.6)*(ff.rgb*1.6+.2); fl=mix(fl,vec3(.052,.098,.022)*(ff.rgb*1.3+.4),.8*smoothstep(.44,.60,w3.g*.6+w2.a*.4)); fl*=.72+.6*texture2D(uWx,xz/9.3).a;
      // from far away the forest is a canopy: crowns, gaps, shade (near, the real trees stand here)
      float cr1=.5, cr2=.5; if(forest>.1&&D>350.){ cr1=texture2D(uWx,xz/61.).a; cr2=texture2D(uWx,xz.yx/143.).a; } vec3 canopy=mix(vec3(.028,.058,.015),vec3(.102,.158,.040),smoothstep(.3,.75,cr1*.6+cr2*.4))*(.72+.6*w2.r); canopy=mix(canopy,canopy*vec3(.92,.98,.95),smoothstep(150.,600.,y));
      vec3 c=mix(grass,mix(fl,canopy,smoothstep(500.,2300.,D)),smoothstep(.36,.60,forest+(w3.a-.5)*.42+(w2.a-.5)*.55+(texture2D(uWx,xz/23.).a-.5)*.22*(1.-smoothstep(2500.,7000.,D))));
      // rock where it is too steep for soil, scree and bare ground up high
      vec3 rock=mix(vec3(.24,.205,.165),vec3(.34,.315,.285),w2.r)*(rk.rgb*1.7-.05); rock=mix(rock,rock*vec3(.82,.86,.95),smoothstep(800.,1700.,y)); rock*=mix(vec3(1.),vec3(1.24,.96,.78),uGold*smoothstep(650.,1450.,y)*smoothstep(.15,.4,sl));
      float kr=smoothstep(.30,.44,sl+(rk.a-.5)*.22+(w2.a-.5)*.16+B.z*.07*inn); vec3 scree=vec3(.27,.235,.19)*(gr.rgb*1.4+.3); float alp=smoothstep(1050.,1600.,y+(n-.5)*600.);
      c=mix(c,scree,max(alp*.85,smoothstep(.17,.30,sl+(w2.r-.5)*.2)*.35*(1.-forest))); c=mix(c,rock,kr);
      // town: paving, yards, lawns
      vec3 lawn=mix(vec3(.118,.190,.048),vec3(.165,.215,.068),smoothstep(.3,.7,w2.g))*(g.rgb*1.35+.38)*(.84+.32*w2.a), earth=vec3(.235,.195,.135)*(gr.rgb*.8+.6); c=mix(c,mix(lawn,earth,.55*smoothstep(.62,.80,w3.r*.75+w3.a*.35)),smoothstep(.04,.3,town));
      // downtown: granite slabs laid in rows, a dark band every 14.4 m, and square lawns with a stone kerb
      float pvK=0., pvR=0.; if(town>.001&&distance(xz,vec2(1150.,4450.))<2180.){ float core=(1.-smoothstep(760.,1000.,distance(xz,vec2(1150.,4450.))+(w2.a-.5)*160.))*smoothstep(.02,.12,town), sd=stD(xz), pv=(1.-smoothstep(12.6,12.6+max(.12,fwidth(sd)),sd))*step(.001,town)*(1.-smoothstep(2080.,2180.,distance(xz,vec2(1150.,4450.))));
        if(max(core,pv)>.01){ vec2 q=mat2(.9916,-.1296,.1296,.9916)*xz; float fw=max(fwidth(q.x),fwidth(q.y)), w=max(fw,.004);
          bool walk=pv>core*.5; vec2 sz=walk?vec2(.9,.6):vec2(1.2,.8), qb=q; qb.x+=mod(floor(q.y/sz.y),2.)*sz.x*.5; vec2 id=floor(qb/sz), e=(.5-abs(fract(qb/sz)-.5))*sz; float m=min(e.x,e.y);
          vec2 bq=(.5-abs(fract(q/14.4)-.5))*14.4; float bd=(1.-smoothstep(.3,.3+w,min(bq.x,bq.y)))*(1.-pv);
          float jn=(1.-smoothstep(.007,.007+w*1.2,m))*min(1.,.02/w)*(1.-bd), h1=ih(ivec2(id)), h2=ih(ivec2(id)+ivec2(71,13)), nf=1.-smoothstep(.25,.9,fw*2.);
          vec3 st=mix(vec3(.300,.288,.262),vec3(.262,.262,.262),step(.62,h2))*mix(1.,.82+.34*h1,nf); if(walk) st=mix(vec3(.272,.262,.240),vec3(.295,.276,.240),step(.7,h2))*mix(1.,.85+.28*h1,nf); st=mix(st,vec3(.125,.127,.132),bd);
          float gt=1.-smoothstep(.006,.022,fw); if(gt>.01){ float a1=ih(ivec2(floor(q*90.))), a2=ih(ivec2(floor(q*37.))+ivec2(5,9)); st*=1.+gt*((a1-.5)*.42+(a2-.5)*.26-.16*step(.93,a2)); }   // the grain of the stone
          st*=(1.-.55*jn)*(.90+.16*w3.a)*(.93+.12*w2.r);   // joints, wear
          float ln=0., kb=0.; if(!walk){ vec2 li=floor(q/43.2), lp=abs(fract(q/43.2)-.5)*43.2; float r=ih(ivec2(li)+ivec2(19,4)); vec2 hs=vec2(7.+7.*ih(ivec2(li)),7.+7.*ih(ivec2(li)+ivec2(3,8))); vec2 dq=lp-hs+3.; float rr=length(max(dq,0.))+min(max(dq.x,dq.y),0.)-3.; if(r<.62&&sd>14.){ ln=1.-smoothstep(-.32-w,-.32,rr); kb=(1.-smoothstep(0.,w,rr))*(1.-ln); } }
          st=mix(st,vec3(.40,.385,.35)*(.92+.12*w3.a),kb); vec3 lawn=vec3(.105,.175,.045)*(g.rgb*1.5+.3)*(.80+.4*w2.a)*mix(.93,1.07,step(.5,fract(q.x/2.4))); st=mix(st,lawn,ln);
          pvK=max(core,pv); c=mix(c,st,pvK); pvR=((1.-jn)*.012+(h1-.5)*.006)*(1.-ln)*nf+kb*.10; pvK*=1.-ln; } }
      float snow=smoothstep(1560.,1800.,y+(w2.r-.5)*420.+(w3.a-.5)*120.)*smoothstep(.62,.38,sl); c=mix(c,vec3(.80,.85,.93)*(.9+.12*g.r),snow);
      // shore: damp sand and pebbles, dark under water
      float sh=1.-smoothstep(.4,2.6,vWet+(w3.a-.5)*1.6); float sea=smoothstep(-6900.,-7300.,xz.y)*step(xz.y,-6900.); sh=max(sh,sea*(1.-smoothstep(3.3,4.6,vWet+(w3.a-.5)*1.4))*(1.-smoothstep(.06,.16,sl))); vec3 sand=mix(mix(vec3(.33,.28,.19),vec3(.22,.2,.165),w3.r),mix(vec3(.66,.55,.38),vec3(.56,.46,.31),w3.r),sea)*(gr.rgb*mix(1.1,.5,sea)+mix(.45,.72,sea)); c=mix(c,sand*mix(.5,1.,smoothstep(-.1,.7,vWet)),sh);
      if(D<150.&&kr<.9){ float d1=texture2D(uWx,xz/1.7).a-.5, d2=texture2D(uWx,xz.yx/.49).a-.5; c*=1.+(d1*.55+d2*.75*(1.-smoothstep(20.,80.,D)))*(1.-smoothstep(60.,150.,D))*(1.-kr)*(1.-.9*pvK); }
      // grass: grain in three sizes, one for each distance (so it is never a blurry carpet), and close by
      // standing tufts: three layers of blades, looked at along the view, light at the tips and dark at the roots
      float gw=(1.-smoothstep(.0,.25,kr))*(1.-smoothstep(.3,.6,forest))*(1.-pvK)*(1.-snow)*(1.-sh)*(1.-.75*farm)*smoothstep(.0,.03,c.g-c.r*.93);
      if(gw>.02&&D<2600.){ float mx=max(length(X),length(Y)); c*=1.+gw*((texture2D(uWx,xz/2.1).a-.5)*1.1*(1.-smoothstep(50.,160.,D))+(texture2D(uWx,xz.yx/8.7+.3).a-.5)*1.3*smoothstep(12.,70.,D)*(1.-smoothstep(300.,900.,D))+(texture2D(uWx,xz/37.+.6).g-.5)*.8*smoothstep(90.,300.,D)*(1.-smoothstep(1300.,2600.,D)));
        float nw=gw*(1.-smoothstep(.022,.085,mx)); if(nw>.02){ vec3 V=(vWP-cameraPosition)/D; vec2 st=-V.xz/max(-V.y,.10); float H=.075+.09*w3.a, hit=0., lt=.62; vec3 tc=vec3(.92,1.,.85); vec2 wp=(texture2D(uWx,xz/2.3).rg-.5)*.34+(texture2D(uWx,xz.yx/.61).gb-.5)*.09;
          for(int i=2;i>=0;i--){ float h=(float(i)+.6)*.33; float ra=float(i)*1.9+.55, rc=cos(ra), rs=sin(ra); vec2 p=mat2(rc,-rs,rs,rc)*(xz+wp+st*h*H+uWind*.012*h*h*sin(uTime*1.7+xz.x*.6+xz.y*.4))/vec2(.040,.055); ivec2 id=ivec2(floor(p)); float r=ih(id), r2=ih(id+ivec2(37,91)); vec2 e=fract(p)-.5-(vec2(r,fract(r*7.3+r2))-.5)*.62; float al=r*6.28; e=vec2(e.x*cos(al)+e.y*sin(al),(e.y*cos(al)-e.x*sin(al))*1.7); if(r2*1.2>h&&length(e)<.56*(1.12-h)){ hit=1.; lt=.68+.68*h+.16*(r-.5); tc=mix(vec3(.82,1.06,.72),vec3(1.16,1.08,.80),r*r2*1.7); break; } }
          c*=mix(vec3(1.),lt*tc*1.2,nw); } }
      c*=1.-uWet*.35; float cv=cr1*.6+cr2*.4; gRel=mix(mix(g.a*.10,rk.a*1.5,kr),cv*9.*smoothstep(400.,1500.,D),forest*(1.-kr)*smoothstep(400.,900.,D)); gRel=mix(gRel,pvR,step(.5,pvK)); diffuseColor.rgb=c; }`,
    fNorm: /* glsl */`{ vec3 p=vWP-cameraPosition, dx=dFdx(p), dy=dFdy(p); float hx=dFdx(gRel), hy=dFdy(gRel); vec3 r1=cross(dy,gN), r2=cross(gN,dx); float dt=dot(dx,r1); vec3 gd=sign(dt)*(hx*r1+hy*r2); float k=length(gd); gd*=min(1.,abs(dt)*1.1/max(k,1e-9)); normal=normalize((viewMatrix*vec4(normalize(max(abs(dt),1e-9)*gN-gd),0.)).xyz); }` });
  // --- trees: instanced; every tree its own size, turn, tint, and sway ---
  const tree = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), 'tree', {
    vPars: 'attribute vec4 iA; attribute vec4 iB; varying float vT,vSp; varying vec3 vL,vON;',
    vNorm: 'float cR=cos(iB.x), sR=sin(iB.x); mat3 rY=mat3(cR,0.,-sR,0.,1.,0.,sR,0.,cR); vON=objectNormal; objectNormal=rY*objectNormal;',
    vBody: 'float hh=transformed.y; float sw=(sin(uTime*1.3+iB.x*7.+iA.x*.05)*.5+sin(uTime*2.9+iB.z*20.)*.2+.35)*.0011*hh*hh; vL=transformed; transformed=rY*(transformed*vec3(1.,.86+.3*iB.y,1.))*iA.w; transformed.xz+=uWind*sw*.35; transformed+=iA.xyz; vT=iB.z; vSp=iB.w;',
    fPars: 'varying float vT,vSp; varying vec3 vL,vON; vec3 gLf=vec3(0.); vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }',
    fCol: `{ vec3 an=abs(vON); vec2 lu=an.y>max(an.x,an.z)?vL.xz:an.x>an.z?vL.zy:vL.xy; float l=texture2D(uWx,lu/38.+vT).a, l2=texture2D(uWx,lu.yx/13.+vT*3.).a; float leaf=step(.001,vColor.g-vColor.r); float D=distance(vWP,cameraPosition), rim=abs(dot(normalize(vNormal),normalize(vViewPosition))); float nz=l*.5+l2*.5; if(D<220.) nz+=(texture2D(uWx,lu/4.7+vT*5.).a-.5)*.42*(1.-smoothstep(120.,220.,D)); float cut=mix(.60-rim*.62,.0,smoothstep(220.,260.,D)); if(leaf>.5&&D<260.&&nz<cut) discard; float lv=.42+smoothstep(.30,.70,nz)*1.25;
      if(leaf>.5&&D<65.){ float nr=1.-smoothstep(22.,65.,D), hit=0., lt=.34; for(int k=0;k<3;k++){ float t0=float(k)*1.1+.4, c0=cos(t0), s0=sin(t0); vec2 p=mat2(c0,-s0,s0,c0)*lu*(k==0?4.9:k==1?5.7:4.2)*(vSp<.5?1.35:1.); p+=(texture2D(uWx,lu/5.+float(k)*.3).rg-.5)*2.6+vT*19.; vec2 id=floor(p), h=h22(id+float(k)*31.); vec2 e=fract(p)-.5; float a=h.x*6.283, ca=cos(a), sa=sin(a); e=mat2(ca,-sa,sa,ca)*e; float w=(vSp<.5?.085:.21)*(1.-pow(abs(e.x)*2.05,2.)); if(abs(e.x)<.485&&abs(e.y)<w){ hit=1.; lt=(.72+.62*h.y)*(1.-.22*float(k))*(.86+.35*smoothstep(-w,w,e.y)); gLf=vec3(h-.5,h.y-h.x)*1.1*nr; break; } }
        if(hit<.5&&rim<.58&&nr>.55) discard; lv=mix(lv,lt*mix(1.,lv,.45),nr); }
      diffuseColor.rgb*=mix(1.,lv*mix(.74,1.22,vT),leaf); if(leaf<.5&&D<120.){ float an2=atan(vL.z,vL.x)*1.9, bk=texture2D(uWx,vec2(an2*.11,vL.y*.018)+vT*3.).a, bf=texture2D(uWx,vec2(an2*.43,vL.y*.09)+vT).a; diffuseColor.rgb*=mix(1.,.45+1.5*bk*(.45+1.1*bf),1.-smoothstep(60.,120.,D)); } float tk=fract(vT*13.7+texture2D(uWx,vWP.xz/1700.).g*1.6), tb=texture2D(uWx,vWP.xz/640.).r; vec3 hu=tk<.30?vec3(1.42,1.20,.78):tk<.52?vec3(.80,.97,1.12):tk<.62?vec3(1.85,1.34,.62):tk<.80?vec3(1.12,1.16,.86):vec3(1.); diffuseColor.rgb*=mix(vec3(1.),hu*(.92+.62*tb),leaf); }`,
    fNorm: 'normal=normalize(normalize(vNormal)+(viewMatrix*vec4(gLf+vec3(0.,.5,0.),0.)).xyz);   // (leaves are lit the same from both sides)' });
  tree.side = THREE.DoubleSide;
  // far trees: same light and sway, no cut-out edges (a shader that can drop pixels stops the chip hiding covered ones early)
  const treeFar = tree.clone(); treeFar.onBeforeCompile = (f => sh => { f(sh); sh.vertexShader = sh.vertexShader.replace('attribute vec4 iA;', 'attribute float sp; attribute vec4 iA;').replace('transformed+=iA.xyz;', 'transformed*=1.-step(.5,abs(sp-iB.w)); transformed+=iA.xyz;'); sh.fragmentShader = sh.fragmentShader.replace(/if\(leaf>\.5&&D<260\.[^;]*discard;/, '').replace(/if\(leaf>\.5&&D<65\.\)[\s\S]*?lv=mix\(lv,lt[^}]*\}/, ''); })(tree.onBeforeCompile); treeFar.customProgramCacheKey = () => 'hxgen-treefar';
  // the same tree without holes, for cells a little farther off: lets the chip skip everything behind it
  const treeMid = tree.clone(); treeMid.onBeforeCompile = (f => sh => { f(sh); sh.fragmentShader = sh.fragmentShader.replace(/if\(leaf>\.5&&D<260\.[^;]*discard;/, '').replace(/if\(leaf>\.5&&D<65\.\)[\s\S]*?lv=mix\(lv,lt[^}]*\}/, ''); })(tree.onBeforeCompile); treeMid.customProgramCacheKey = () => 'hxgen-treemid';
  // --- buildings: windows are real recesses (the ray is followed into the wall), glass reflects the sky ---
  const bld = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), 'bld', {
    vPars: 'attribute vec4 fac; varying vec4 vF; varying vec3 vNW;', vNorm: 'vNW=objectNormal;', vBody: 'vF=fac;',
    fPars: /* glsl */`varying vec4 vF; varying vec3 vNW; float gGl=0., gLit=0.; vec2 gRip=vec2(0.); vec3 gRef=vec3(0.), gRoom=vec3(1.); float hh(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      // what stands across the street, seen in the glass: two rows of buildings, near and far, that slide past as you move
      // (no loop here: written as a loop with early exits, the graphics chip took ten times as long)
      vec4 row(float ds, float wd, float base, float rise, float sd, float ut, float rt, float rn, float ry, float face, float D){ float t=ds/rn, u=(ut+rt*t)/wd, h=vWP.y+ry*t-uCy, id=floor(u), e=u-id, a=hh(vec2(id,sd)), b=hh(vec2(id+7.,sd*1.3)), top=base+rise*a*a, bl=.5+(D+t)*.0016;
          float w=(1.-smoothstep(top-bl,top+bl,h))*smoothstep(.05,.05+bl/wd,e)*(1.-smoothstep(.95-bl/wd,.95,e)); vec3 c=b<.3?vec3(.62,.58,.50):b<.55?vec3(.20,.30,.38):b<.8?vec3(.50,.51,.52):vec3(.46,.28,.20); float fd=1.-smoothstep(.45,1.5,bl); vec2 wq=vec2(e*wd/3.4,h/3.6), wf=abs(fract(wq)-.5), wa=vec2(.05+bl*.22); vec2 wm=1.-smoothstep(vec2(.31)-wa,vec2(.31)+wa,wf); float wn=wm.x*wm.y, lit=wn*step(.66,hh(floor(wq)+id));
          c*=mix(.70,1.-.50*wn,fd)*(vec3(.40,.44,.52)*uDay+.75*face+.012); c+=vec3(1.,.72,.42)*uNight*.26*mix(.12,lit,fd); float gd=step(h,0.); c=mix(c,vec3(.20,.205,.215)*(uDay*.9+.03),gd); w=max(w,gd)*step(t,1100.); return vec4(mix(c,vec3(.50,.60,.74)*(uDay+.02),smoothstep(150.,1400.,t)*.75),w); }
      vec4 across(vec3 N, vec3 R, float D){ float cm=1.-smoothstep(1700.,2300.,distance(vWP.xz,vec2(1150.,4450.))), hl=length(N.xz); if(cm<.01||hl<.5) return vec4(0.); vec3 T=vec3(-N.z,0.,N.x)/hl; float rn=max(dot(R,N),.04), ut=dot(vWP,T), rt=dot(R,T), face=max(dot(-N,uSun),0.)*(1.-uOver)*uDay, sd=floor(dot(vWP,N)/70.);
        vec4 a=row(64.,34.,16.,105.,sd+17.,ut,rt,rn,R.y,face,D), b=vec4(0.); if(a.a<.99) b=row(230.,52.,40.,190.,sd,ut,rt,rn,R.y,face,D); float wb=b.a*(1.-a.a); return vec4(a.rgb*a.a+b.rgb*wb,a.a+wb)*cm; }
      // one office floor behind a curtain wall: ceiling with rows of lights, carpet, columns, partitions, a back wall
      vec3 office(vec2 p, vec3 N, float r, float pw){ vec3 V=normalize(vWP-cameraPosition), cT=cross(vec3(0.,1.,0.),N), T=normalize(length(cT)>1e-4?cT:vec3(1.,0.,0.)); vec2 dv=vec2(dot(V,T),V.y)/max(-dot(V,N),.10); vec2 B=vec2(6.2,3.7), id=floor(p/B), f=p-id*B; float h=hh(id+vF.w*3.), h2=hh(id*1.9+vF.w), tz=4.5+4.5*h, ty=dv.y>0.?(3.45-f.y)/max(dv.y,1e-3):(.28-f.y)/min(dv.y,-1e-3), wl=h2>.55?1.:0., tx=wl>.5?(dv.x>0.?(B.x-f.x)/max(dv.x,1e-3):-f.x/min(dv.x,-1e-3)):1e3, t=max(min(min(ty,tx),tz),0.); vec2 q=f+dv*t;
        vec3 c=mix(vec3(.36,.35,.33),vec3(.25,.30,.34),step(.5,h2)); if(t==ty&&dv.y>0.){ c=vec3(.42); float st=step(.32,abs(fract(t/1.7)-.5))*step(.16,abs(fract(q.x/3.1)-.5)); c=mix(c,vec3(2.2,2.1,1.9),st*step(.25,h)); } else if(t==ty) c=vec3(.13,.135,.15)*(.8+.4*h2); else if(t==tx) c*=.75; else c*=1.-.45*step(abs(fract(q.x/2.1+h)-.5),.2)*step(q.y,2.3);
        float td=2.1+h; vec2 k=f+dv*td; if(td<t&&k.y<1.05+.25*step(.5,hh(vec2(floor(k.x/1.6),h)))&&hh(vec2(floor(k.x/1.6),h2))>.3){ c=vec3(.16,.15,.14)*(.7+.6*h2); t=td; }
        k=f+dv*1.1; if(abs(k.x-B.x*.5)<.24&&1.1<t){ c=vec3(.40,.39,.37); t=1.1; } c*=exp(-t*.13); if(r>.80&&f.y>3.4-2.6*fract(r*37.)) c=vec3(.50,.49,.45)*mix(1.,.84+.24*step(.4,fract(f.y*9.)),1.-smoothstep(.01,.05,pw)); return c; }
      // inside a shop (kd: 0 bakery, 1 clothes, 2 flowers and books, 3 grocer, 4 electronics, 5 home and gifts): a room with full shelves, and the display just behind the glass
      uniform sampler2D uSg; float BX(vec2 p,vec2 a,vec2 b){ vec2 w=fwidth(vF.xy)*.7+.004, m=smoothstep(a-w,a+w,p)*(1.-smoothstep(b-w,b+w,p)); return m.x*m.y; }
      vec3 ware(float kd,float r,float s){ return kd<.5?mix(vec3(.50,.27,.09),vec3(.62,.44,.22),r):kd<1.5?(r<.35?vec3(.05,.07,.13):r<.6?vec3(.55,.50,.42):r<.8?vec3(.36,.07,.06):vec3(.12,.20,.16)):kd<2.5?(r<.3?vec3(.60,.10,.18):r<.55?vec3(.68,.50,.06):r<.8?vec3(.55,.30,.50):vec3(.70,.66,.62)):kd<3.5?(r<.3?vec3(.55,.07,.03):r<.6?vec3(.62,.33,.03):r<.85?vec3(.16,.34,.05):vec3(.60,.52,.10)):kd<4.5?mix(vec3(.03),vec3(.45,.47,.50),step(.6,r)):mix(vec3(.10,.28,.32),vec3(.60,.52,.40),s); }
      vec3 shop(vec2 p,vec3 N,float kd,float h,float id){ vec3 V=normalize(vWP-cameraPosition), T=normalize(cross(vec3(0.,1.,0.),N)+vec3(1e-5,0.,0.)); vec2 dv=vec2(dot(V,T),V.y)/max(-dot(V,N),.10); dv+=(1.-step(vec2(.002),abs(dv)))*.004;
        float ty=dv.y>0.?(3.02-p.y)/dv.y:(.10-p.y)/dv.y, tx=dv.x>0.?(4.62-p.x)/dv.x:(.08-p.x)/dv.x, tz=4.6, t=max(min(min(ty,tx),tz),0.), fd=1.-smoothstep(.02,.09,fwidth(p.x)+fwidth(p.y)); vec2 q=p+dv*t; vec3 wl=h<.5?vec3(.40,.33,.24):vec3(.36,.37,.36), c;
        if(t==ty){ if(dv.y>0.){ c=wl*1.15; c=mix(c,vec3(1.7,1.45,1.05),step(length(vec2(fract(q.x/1.15)-.5,fract(t/1.15)-.5)),.14)); } else c=(h<.6?vec3(.20,.12,.065):vec3(.24,.23,.21))*(.8+.2*step(.5,fract(q.x*2.5))); }
        else { vec2 s=vec2(t==tx?t:q.x,q.y)/vec2(.30,.46), k=floor(s), f=s-k; float r=hh(k+id*7.), r2=hh(k*1.7+id), top=.35+.5*r2; c=wl*.5; if(k.y<5.){ c=mix(c,ware(kd,r,r2)*.75,step(.10,f.x)*step(f.x,.90)*step(.10,f.y)*step(f.y,top)); c=mix(c,vec3(.24,.15,.08),step(f.y,.09)); } if(t==tx) c*=.8; }
        c*=mix(1.,exp(-t*.13),.9); float tc=2.7; vec2 k=p+dv*tc; if(tc<t&&k.y<1.08&&k.x>.9&&k.x<3.0){ c=mix(vec3(.28,.17,.09),vec3(.42,.40,.37),step(1.02,k.y)); t=tc; }   // the counter
        float td=.62; k=p+dv*td; if(td<t&&k.x>.30&&k.x<3.22){ // the display
          float px=.006+fwidth(p.x); if(k.y<.80) c=mix(vec3(.46,.42,.35),vec3(.30,.10+.2*h,.12),.35)*(.75+.25*step(.78,k.y));
          else if(kd>.5&&kd<1.5){ float i=floor((k.x-.30)/.97), r=hh(vec2(i,id+2.)), r2=hh(vec2(i+5.,id)); vec2 u=vec2((fract((k.x-.30)/.97)-.5)*.97,k.y-.80); float dress=step(.45,r2), w=u.y>1.30?.075:u.y>.86?mix(.115,.20,smoothstep(.86,1.22,u.y))*(1.-.5*smoothstep(1.22,1.30,u.y)):dress>.5?mix(.27,.12,u.y/.86):.13;
            float b=1.-smoothstep(w-px,w+px,abs(u.x)); b*=step(u.y,1.36)*(dress>.5?step(.30,u.y):1.); if(dress>.5) b=max(b,(1.-smoothstep(.02,.02+px,abs(u.x)))*step(u.y,.31)); else if(u.y<.72) b*=smoothstep(.012,.012+px,abs(u.x)); float hd=1.-smoothstep(1.-px*9.,1.+px*9.,length((u-vec2(0.,1.47))/vec2(.085,.115)));
            vec3 g=ware(1.,r,r2)*1.25; if(dress<.5&&u.y<.80) g=ware(1.,fract(r*3.7),r)*.7; if(u.y>1.30) g=vec3(.55,.52,.48); c=mix(c,g*(.75+.25*cos(u.x*9.)),b); c=mix(c,vec3(.55,.52,.48),hd); }
          else if(kd>1.5&&kd<2.5){ vec2 s=(k-vec2(0.,.80))/vec2(.42,.62), i=floor(s), u=(s-i-.5)*vec2(.42,.62); if(i.y<2.){ float r=hh(i+id*3.), pot=step(abs(u.x),.075+.10*(u.y+.31))*step(u.y,-.10); float lf=length((u-vec2(0.,.06))*vec2(1.,.95)); vec2 fl=fract(u*13.+r*7.)-.5; float on=step(lf,.185+.02*sin(atan(u.y,u.x)*9.+r*9.)); c=mix(c,mix(vec3(.07,.17,.04),ware(2.,r,0.)*1.15,step(length(fl),.36)*step(.02,u.y+.06)),on); c=mix(c,vec3(.34,.19,.11),pot); if(u.y<-.285) c=vec3(.40,.37,.32); } }
          else { vec2 z=kd<.5?vec2(.34,.40):kd<3.5?vec2(.26,.36):vec2(.52,.55), s=(k-vec2(0.,.80))/z, i=floor(s), u=(s-i-.5)*z; if(i.y<3.){ float r=hh(i+id*5.), r2=hh(i*2.3+id), b; vec3 g=ware(kd,r,r2)*1.2; float gy=u.y+z.y*.5-.03;
              if(kd<.5){ b=1.-smoothstep(.9,1.+px*8.,length(vec2(u.x/.13,(gy-.01)/(.10+.09*r)))); g*=.8+.35*step(.5,fract((u.x+gy*.6)*14.)); }                                      // loaves and cakes
              else if(kd<3.5){ vec2 e=fract(vec2(u.x*9.+.5*floor(gy*10.),gy*10.))-.5; b=step(gy,.27-abs(u.x)*.6); g*=.55+.75*(1.-smoothstep(.2,.5,length(e))); }                // piles of fruit
              else if(kd<4.5){ b=step(abs(u.x),.20)*step(.03,gy)*step(gy,.32); g=mix(vec3(.015),mix(vec3(.05,.30,.62),vec3(.55,.24,.10),step(.5,r))*(.6+1.6*gy),step(abs(u.x),.18)*step(.05,gy)*step(gy,.30)); }   // screens
              else { float w=r<.5?.07+.06*sin(gy*13.+r*8.):.13; b=step(abs(u.x),w)*step(gy,.20+.18*r2); if(r>=.5) g*=.8+.3*step(.5,fract(u.y*18.)); }                                // vases and boxes
              c=mix(c,g,b*step(0.,gy)); if(gy<0.) c=vec3(.42,.36,.28); } }
          c*=1.15; }
        return c*.78; }
      // window grid: cell size, opening (min/max), recess depth
      void win(inout vec3 dc, vec2 cell, vec4 o, float dep, vec3 glass, float litP){ vec3 V=normalize(vWP-cameraPosition), N=normalize(vNW), crT=cross(vec3(0.,1.,0.),N), T=normalize(length(crT)>1e-4?crT:vec3(1.,0.,0.)); vec3 v=vec3(dot(V,T),V.y,max(-dot(V,N),.08)); vec2 p=vF.xy; if(p.y<0.) return; vec2 id=floor(p/cell), f=p-id*cell; vec2 fw=fwidth(p)*.7; vec2 a=o.xy*cell,b=o.zw*cell;
        vec2 m=smoothstep(a-fw,a+fw,f)*(1.-smoothstep(b-fw,b+fw,f)); float in0=m.x*m.y; vec2 g=f+v.xy/v.z*dep; vec2 k=smoothstep(a-fw,a+fw,g)*(1.-smoothstep(b-fw,b+fw,g)); float in1=in0*k.x*k.y; float far=smoothstep(.16,.8,max(fw.x,fw.y)); in1=mix(in1,in0,far);
        float fr=(1.-smoothstep(.04,.09+max(fw.x,fw.y),min(min(g.x-a.x,b.x-g.x),min(g.y-a.y,min(b.y-g.y,abs(g.x-(a.x+b.x)*.5)+.02)))))*(1.-.55*smoothstep(.04,.14,max(fw.x,fw.y))); vec3 wall=dc; vec3 reveal=wall*.5; float h1=hh(id+vF.w), h2=hh(id*1.7+vF.w), h3=hh(id*2.3+vF.w*3.); vec3 room=glass*(.5+.5*h1)+vec3(.030,.027,.022);
        float pw=max(fw.x,fw.y), fd=1.-smoothstep(.008,.03,pw); if(far<.98){ vec2 dv=v.xy/v.z; dv+=(1.-step(vec2(.004),abs(dv)))*.008; vec2 tt=(step(vec2(0.),dv)*cell-g)/dv; float tz=3.6+2.*h2, t=min(min(tt.x,tt.y),tz); vec2 q=g+dv*t; vec3 wc=mix(mix(vec3(.30,.26,.20),vec3(.20,.24,.27),step(.5,h1)),vec3(.32,.31,.29),step(.72,h3));
          vec3 rc=wc*(t<tz-.01?(t==tt.y?(dv.y>0.?1.25:.38):.78):1.); if(t>tz-.01){ rc*=mix(1.,.42,step(q.y,.45+.75*h2)*step(abs(q.x/cell.x-.5),.18+.25*h3)); if(h2>.55) rc=mix(rc,vec3(.30,.15,.08)*(.5+h1),step(abs(q.x/cell.x-.3-.4*h1),.10)*step(abs(q.y/cell.y-.62),.12)); }
          rc*=.62*exp(-t*.26); vec2 oa=(g-a)/(b-a); if(h2<.46){ float cw=.10+.22*h3, cd=min(oa.x,1.-oa.x); rc=mix(rc,mix(vec3(.52,.49,.43),mix(vec3(.38,.16,.12),vec3(.20,.28,.34),h1),step(.62,h3))*(.62+.22*sin(g.x*46.)*fd)*.62,step(cd,cw)); } else if(h2<.66) rc=mix(rc,vec3(.46,.45,.42)*mix(.93,.8+.2*step(.35,fract(g.y*11.)),fd),step(1.-.75*h3,oa.y)); gRoom=mix(rc*5.2,vec3(.62),far); room=mix(rc,room,far); } else gRoom=vec3(.62); gRoom*=.30+1.15*h3*h3+.25*h1;
        
        vec3 c=mix(wall,reveal,in0); c=mix(c,mix(room,vec3(.62),fr*(1.-far)*.8),in1); dc=c; gGl=in1*(1.-fr*.8*(1.-far)); gLit=gGl*step(1.-litP,hh(id*3.1+vF.w*9.)); }`,
    fCol: /* glsl */`{ float t=vF.z+.01; vec3 wp=vWP; float n=texture2D(uWx,vec2(vF.x+vF.w*50.,vF.y)/23.).r, n2=texture2D(uWx,vF.xy/3.1).a; vec3 base=diffuseColor.rgb; vec3 gN=normalize(vNW); if(t<1.&&base.r<.035&&base.b>.022&&base.b<.07&&base.b>base.r*1.6){ gGl=.95;
        if(vF.w<-2.5){ // car windows: seats, headrests and the light through the other side (-3 front and back, -4 / -5 the sides)
          vec2 u=vF.xy; float px=fwidth(u.x)+fwidth(u.y)+.004, m; vec3 c;
          #define RB(cx,cy,hx,hy,r) (1.-smoothstep(-px,px,length(max(abs(u-vec2(cx,cy))-vec2(hx,hy)+r,0.))-r))
          if(vF.w<-3.5){ if(vF.w<-4.5) u.x=1.-u.x; c=mix(vec3(.12,.125,.12),vec3(.30,.33,.36),u.y)*step(.0,u.y); m=max(RB(.66,.50,.075,.15,.06),RB(.70,.10,.14,.30,.08)); m=max(m,smoothstep(.93-px,.93+px,u.x)); m=max(m,1.-smoothstep(.07-px,.07+px,u.y)); }
          else { c=mix(vec3(.030),vec3(.055),u.y); c=mix(c,vec3(.26,.29,.31),RB(.5,.56,.33,.17,.05)); m=max(RB(.27,.46,.075,.13,.06),RB(.73,.46,.075,.13,.06)); m=max(m,max(RB(.27,.16,.14,.24,.08),RB(.73,.16,.14,.24,.08))); m=max(m,max(1.-smoothstep(.13-px,.13+px,u.y),RB(.5,.90,.07,.035,.02))); }
          diffuseColor.rgb=mix(c,vec3(.014,.014,.015),m*.92); } }
      if(t<8.9){ diffuseColor.rgb*=.86+.22*n+.1*(n2-.5); diffuseColor.rgb*=mix(.72,1.,smoothstep(0.,2.4,vF.y+3.)); }
      if(t>1.&&t<2.){ vec2 sc=vec2(3.3,3.05), sf=fract(vF.xy/sc); if(fract(vF.w*5.3)<.45){ float sd=min(abs(sf.x-.235),abs(sf.x-.765)); float sm=(1.-smoothstep(.045,.055,sd))*step(.28,sf.y)*step(sf.y,.82); vec3 sh=fract(vF.w*9.1)<.33?vec3(.05,.12,.09):fract(vF.w*9.1)<.66?vec3(.07,.12,.2):vec3(.22,.08,.05); float lv=.75+.35*step(.5,fract(vF.y*14.)); diffuseColor.rgb=mix(diffuseColor.rgb,sh*mix(1.,lv,1.-smoothstep(.01,.05,fwidth(vF.y))),sm); }
        win(diffuseColor.rgb,vec2(3.3,3.05),vec4(.30,.30,.70,.80),.16,vec3(.05,.065,.08),.34); }
      else if(t>2.&&t<3.){ // flats: brick, large panels, painted strips between the windows, or plaster with a line at every floor
        vec2 q=mod(vF.xy,3.2); float hs=fract(vF.w*7.31+floor(vF.w*64.)*.37), aa=1.-smoothstep(.02,.10,fwidth(vF.x)), a2=1.-smoothstep(.05,.3,fwidth(vF.x)); vec3 b=diffuseColor.rgb;
        if(hs<.30){ vec2 k=vF.xy/vec2(.26,.085); k.x+=mod(floor(k.y),2.)*.5; vec2 e=min(fract(k),1.-fract(k)); b=mix(b,mix(vec3(.30,.13,.08),b,.35),.75); b*=mix(1.,mix(1.35,.84+.30*hh(floor(k)),step(.045,e.x)*step(.12,e.y)),aa); b=mix(b,vec3(.60,.57,.51),step(q.y,.22)*a2); }
        else if(hs<.55){ vec2 k=vF.xy/vec2(1.6,1.6), e=min(fract(k),1.-fract(k))*1.6; b*=.92+.13*hh(floor(k)+vF.w); b*=mix(1.,.55,(1.-step(.012,min(e.x,e.y)))*aa); }
        else if(hs<.80){ float st=step(.62,q.x)*step(q.x,2.58); vec3 sc=fract(vF.w*9.1)<.3?vec3(.20,.12,.07):fract(vF.w*9.1)<.6?vec3(.10,.13,.15):vec3(.34,.19,.10); sc*=mix(1.,.82+.25*step(.12,fract(vF.x*7.)),aa); b=mix(b,sc,st); }
        else { b*=1.-.22*step(q.y,.10)*a2; b=mix(b,vec3(.66,.64,.59),step(.10,q.y)*step(q.y,.28)*a2); float su=step(.55,q.x)*step(q.x,2.65)*step(.62,q.y)*step(q.y,2.80); b=mix(b,vec3(.68,.66,.62),su); }
        diffuseColor.rgb=b; win(diffuseColor.rgb,vec2(3.2,3.2),vec4(.22,.24,.78,.82),.22,vec3(.045,.06,.08),.42); }
      else if(t>3.&&t<4.) win(diffuseColor.rgb,vec2(4.2,3.5),vec4(.05,.27,.95,.86),.25,vec3(.04,.075,.10),.5);
      else if(t>4.&&t<5.){ vec2 c=vec2(1.55,3.7), id=floor(vF.xy/c), f=fract(vF.xy/c), fw=fwidth(vF.xy/c)*.7; float mu=max(1.-smoothstep(.03,.03+fw.x+.01,min(f.x,1.-f.x)),1.-smoothstep(.055,.055+fw.y+.01,f.y)); float r=hh(id+vF.w); vec3 gl=base*(.16+.2*r+.2*n); if(f.y<.24) gl*=.62; diffuseColor.rgb=mix(gl,vec3(.42,.45,.48),mu*.75); gGl=1.-mu; vec2 of=floor(vF.xy/vec2(6.2,3.7)); gLit=gGl*step(.62,hh(of+vF.w*7.)); gRoom=vec3((.22+.75*pow(hh(of*1.3+vF.w),2.))*(.70+.45*r)*mix(.72,1.15,smoothstep(.3,.95,f.y))); float pw=max(fwidth(vF.x),fwidth(vF.y)), ins=(1.-smoothstep(.05,.20,pw))*gGl; if(ins>.01){ vec3 rc=office(vF.xy,gN,r,pw); diffuseColor.rgb=mix(diffuseColor.rgb,rc*(base*.9+.16)*1.05*(f.y<.24?.45:1.),ins*.9); gRoom=mix(gRoom,gRoom*(.25+rc*2.6),ins); } }
      else if(t>12.&&t<13.){ // a row of shops, 4.7 m each: window with a display, a door, a sign with the name
        float cw=4.7, id=floor(vF.x/cw), h=hh(vec2(id,vF.w*31.)), kd=mod(id*(hh(vec2(vF.w,3.))<.5?1.:5.)+floor(hh(vec2(vF.w*17.,1.))*6.),6.), fr; vec2 p=vec2(vF.x-id*cw,vF.y), fw=fwidth(vF.xy)*.7+.004; float pw=max(fw.x,fw.y);
        vec3 sc=h<.17?vec3(.36,.04,.035):h<.34?vec3(.03,.14,.09):h<.51?vec3(.04,.075,.19):h<.68?vec3(.50,.29,.03):h<.85?vec3(.045,.045,.05):vec3(.55,.52,.45);
        float wi=BX(p,vec2(.38,.55),vec2(3.12,2.95)), dr=BX(p,vec2(3.42,.12),vec2(4.32,2.42)), tr=BX(p,vec2(3.42,2.52),vec2(4.32,2.95)), fm=BX(p,vec2(.26,.10),vec2(4.44,3.06)), gl=max(wi,max(dr,tr));
        vec3 jo=h>.85?vec3(.05,.10,.12):mix(sc,vec3(.03),.35); diffuseColor.rgb=mix(diffuseColor.rgb,jo,fm); { float pn=BX(p,vec2(.55,.20),vec2(2.95,.45)); diffuseColor.rgb*=1.+.35*pn*fm; }   // painted wooden front with a panel under the window
        vec3 rm=shop(p,gN,kd,h,id); float far=smoothstep(.10,.5,pw); rm=mix(rm,vec3(.17,.14,.10)*(.7+.6*h),far);
        { float st=BX(p,vec2(3.20,-1.6),vec2(4.54,.12)); vec3 gr=vec3(.33,.32,.30)*(.9+.2*n2); if(p.y<.10) diffuseColor.rgb=mix(gr,gr*(p.y>-1.6?mix(1.25,.62,fract(p.y/.17)):1.),st*(1.-far)); }   // stone foot, steps up to the door
        float hd=BX(p,vec2(3.54,.95),vec2(3.59,1.45)); diffuseColor.rgb=mix(mix(diffuseColor.rgb,rm,gl),vec3(.55,.42,.16),hd*(1.-far)); gGl=gl*.62*(1.-hd); gLit=gl*step(.10,h); gRoom=rm*2.5;
        float sg=BX(p,vec2(.30,3.14),vec2(4.40,3.80)); if(sg>.001){ float nm=kd*4.+floor(h*3.99); vec2 u=vec2((p.x-.36)/3.98,(p.y-3.14)/.66), c=vec2(mod(nm,2.),11.-floor(nm*.5)); float tx=textureGrad(uSg,(c+clamp(u,.01,.99))*vec2(.5,1./12.),dFdx(vF.xy)*vec2(-.1256,.1263),dFdy(vF.xy)*vec2(-.1256,.1263)).r;
          vec3 ink=h>.85?vec3(.05,.10,.12):h>.51&&h<.68?vec3(.03):vec3(.80,.74,.60); diffuseColor.rgb=mix(diffuseColor.rgb,mix(sc,ink,tx),sg); gLit=max(gLit,sg); gRoom=mix(gRoom,h>.51&&h<.68||h>.85?mix(sc*.75,ink*.3,tx):mix(sc*.5,ink,tx),sg); } }
      else if(t>13.&&t<14.) win(diffuseColor.rgb,vec2(7.2,3.6),vec4(.0,.30,1.,.88),.3,vec3(.035,.065,.085),.5);
      else if(t>14.&&t<15.) win(diffuseColor.rgb,vec2(1.7,3.6),vec4(.24,.10,.76,1.),.5,vec3(.035,.06,.08),.5);
      else if(t>15.&&t<16.){ // a town house: brick or stone, framed windows with sills, shutters, a course at every floor
        vec2 q=mod(vF.xy,3.2); float hs=fract(vF.w*7.31), aa=1.-smoothstep(.02,.10,fwidth(vF.x)); vec3 tr=mix(vec3(.62,.57,.48),vec3(.72,.70,.66),step(.5,hs)); vec3 b=diffuseColor.rgb;
        if(hs<.42){ vec2 k=vF.xy/vec2(.26,.085); k.x+=mod(floor(k.y),2.)*.5; vec2 e=min(fract(k),1.-fract(k)); b*=mix(1.,mix(1.28,.86+.26*hh(floor(k)),step(.045,e.x)*step(.12,e.y)),aa); } else { vec2 k=vF.xy/vec2(1.07,.533); k.x+=mod(floor(k.y),2.)*.5; vec2 e=min(fract(k),1.-fract(k)); b*=mix(1.,mix(.72,.93+.12*hh(floor(k)),step(.018,e.x)*step(.035,e.y)),aa); }
        float cs=step(q.y,.20); b=mix(b,tr*(.75+.35*smoothstep(0.,.2,q.y)),cs); float su=step(.52,q.x)*step(q.x,2.68)*step(.60,q.y)*step(q.y,2.86); b=mix(b,tr*(q.y<.75?1.12:q.y>2.68?.98:.9),su);
        if(fract(vF.w*5.3)<.5){ float d=abs(q.x-1.6), sh=step(1.06,d)*step(d,1.52)*step(.78,q.y)*step(q.y,2.62); vec3 sc=fract(vF.w*9.1)<.33?vec3(.05,.12,.09):fract(vF.w*9.1)<.66?vec3(.07,.12,.2):vec3(.22,.08,.05); b=mix(b,sc*mix(1.,.7+.45*step(.4,fract(q.y*11.)),aa),sh); }
        diffuseColor.rgb=b; win(diffuseColor.rgb,vec2(3.2,3.2),vec4(.22,.24,.78,.82),.26,vec3(.05,.062,.08),.42); }
      else if(t>5.&&t<6.){ vec2 q=vF.xy/vec2(.34,.42); float rw=floor(q.y); float w=abs(fract(q.x+mod(rw,2.)*.5)-.5)*2.; float a=1.-smoothstep(.25,1.1,fwidth(q.x)); diffuseColor.rgb=base*(.72+.5*n)*(1.+(hh(vec2(floor(q.x),rw))-.5)*.35*a)*mix(1.,.55+.6*(1.-w*w)*(.55+.45*fract(q.y)),a); }
      else if(t>6.&&t<7.) { vec2 q=vF.xy; float m=texture2D(uWx,vWP.xz/37.).g, px=max(fwidth(q.x),fwidth(q.y)), k=fract(vF.w*13.7), a1=1.-smoothstep(.02,.14,px), a2=1.-smoothstep(.06,.5,px); vec3 b=base*(.90+.18*m);
        if(vF.w<-1.5){ // fountain water: ripples over small turquoise tiles, light dancing on the bottom
            vec2 r1=texture2D(uWx,vWP.xz/6.1+uTime*vec2(.016,.012)).rg-.5, r2=texture2D(uWx,vWP.zx/3.3-uTime*vec2(.024,.019)).gb-.5; gRip=(r1+r2)*.22*(1.-smoothstep(.10,.6,px)); vec2 tq=vWP.xz+gRip*1.4, te=.5-abs(fract(tq/.3)-.5); float ca=1.-abs(texture2D(uWx,tq/6.3+uTime*.011).g+texture2D(uWx,tq.yx/4.7-uTime*.013).b-1.)*4.5;
            b=mix(vec3(.030,.190,.235),vec3(.060,.285,.330),mix(.5,hh(floor(tq/.3)),a2))*(1.-.35*a1*(1.-smoothstep(.03,.07,min(te.x,te.y)))); b*=.85+.55*max(0.,ca)*max(0.,ca); b+=.05*smoothstep(.60,.75,texture2D(uWx,vWP.xz/2.1+uTime*vec2(.03,-.02)).a); gGl=.9; }
          else if(vF.w<-.5){ vec2 kq=vWP.xz/vec2(1.2,.8); kq.x+=mod(floor(kq.y),2.)*.5; vec2 e=(.5-abs(fract(kq)-.5))*vec2(1.2,.8); b*=(.93+.12*hh(floor(kq)))*(1.-.3*a1*(1.-smoothstep(.008,.02+px,min(e.x,e.y)))); }   // park paths: stone slabs
        else if(base.g<base.r*1.3){ b*=k<.36?vec3(1.02,.97,.88):k<.70?vec3(1.28,1.28,1.26):vec3(.60,.61,.64);
          vec2 dc=vec2(11.,9.), dq=fract(q/dc)-.5, dp=dq*dc+(vec2(hh(floor(q/dc)+k),hh(floor(q/dc)+k+3.))-.5)*4.; float dr=length(dp), dirt=texture2D(uWx,q/19.+k).a, fine=texture2D(uWx,q/.41).a-.5;
          b*=1.-(.05+.10*dirt)*exp(-dr*dr/7.); b*=1.+(dirt-.5)*.07;
          if(k<.36){ b*=1.+fine*.62*a1;
            vec2 wk=abs(fract(q/vec2(17.,23.)+k)-.5)*vec2(17.,23.); float wa=min(wk.x,wk.y), pv=1.-smoothstep(.60,.60+max(px,.02),wa); vec2 pe=.5-abs(fract(q/.6)-.5); float jt=1.-smoothstep(.012,.03+px,min(pe.x,pe.y)*.6);
            b=mix(b,vec3(.40,.39,.37)*(.92+.14*hh(floor(q/.6)))*(1.-.4*jt*a1),pv); }
          else { b*=1.+fine*.14*a1; float col=floor(q.x/1.5), ex=.75-abs(fract(q.x/1.5)-.5)*1.5, ey=5.-abs(fract(q.y/10.+hh(vec2(col,k)))-.5)*10., e=min(ex,ey), ln=max(.03,px);
            b*=1.+(hh(vec2(col,floor(q.y/10.+hh(vec2(col,k)))))-.5)*.06*a2; b*=1.-.26*a2*(1.-smoothstep(ln*.6,ln*1.6,e))*min(1.,.05/ln); }
          b=mix(b,vec3(.03),(1.-smoothstep(.16,.16+max(px,.02),dr))*a2); } diffuseColor.rgb=b; }
      else if(t>7.&&t<8.) { float a=1.-smoothstep(.04,.13,fwidth(vF.x)); diffuseColor.rgb=base*(.9+.10*sin(vF.x*18.)*a)*(.85+.25*n); }
      else if(t>10.&&t<11.) { vec2 f=fract(vF.xy/vec2(1.1,1.7)); float a=step(.04,f.x)*step(.03,f.y); vec2 b=fract(vF.xy/vec2(24.,16.)); if(gN.y>.2&&(vF.x<30.||b.x<.9)){ diffuseColor.rgb=mix(vec3(.3),vec3(.012,.022,.055),a); gGl=a*.7; } } }`,
    fEmit: /* glsl */`{ float wk=vF.z>11.5&&vF.z<12.5?.45+.5*step(.82,hh(vec2(floor(vF.x/4.7),vF.w))):hh(floor(vF.xy/(vF.z<1.5?vec2(3.3,3.05):vF.z<2.5||vF.z>14.5&&vF.z<15.5?vec2(3.2):vF.z>13.5&&vF.z<14.5?vec2(1.7,3.6):vec2(4.2,3.5)))+vF.w), flr=hh(vec2(floor(vF.y/3.5),vF.w*17.)); vec3 warm=wk<.42?vec3(1.,.54,.20):wk<.76?vec3(1.,.74,.44):vec3(.76,.90,1.); float litBoost=vF.z>3.8&&vF.z<4.8?(.65+.55*flr):1.; totalEmissiveRadiance+=warm*gRoom*gLit*uNight*1.28*litBoost; if(vF.z>10.5&&vF.z<11.5) totalEmissiveRadiance+=vColor.rgb*(.35+2.6*uNight+uOver*.5); if(vF.z>15.5){ float k=floor(vF.z-15.5), dr=step(2.5,k), lm=k-dr*3., ph=fract(uTime/64.+floor(vF.w*8.)/8.+dr*.5); float on=lm<.5?step(.47,ph):lm<1.5?step(.42,ph)*step(ph,.47):step(ph,.42); diffuseColor.rgb*=.12+.88*on; totalEmissiveRadiance+=vColor.rgb*on*(1.2+1.6*uNight); }
      if(vF.z>8.5&&vF.z<9.5) totalEmissiveRadiance+=vColor.rgb*6.*(.15+uNight)*step(.5,fract(uTime*.6));
      if(gGl>.0){ vec3 V=normalize(vWP-cameraPosition), N=normalize(vNW); float D=distance(vWP,cameraPosition), cw=step(3.5,vF.z)*step(vF.z,4.5); vec3 N0=N; { vec2 pi=floor(vF.xy/(cw>.5?vec2(1.55,3.7):vec2(3.3,3.2))); vec3 wv=(texture2D(uWx,vF.xy/420.+vF.w).rgb-.5)*.012*(1.-smoothstep(500.,1500.,D)); N=normalize(N+(vec3(hh(pi+1.),hh(pi+2.),hh(pi+3.))-.5)*.006+wv); if(vF.w<-1.5) N=normalize(N0+vec3(gRip.x,0.,gRip.y)); } vec3 R=reflect(V,N); float F=mix(.20,.30,cw)+.7*pow(max(0.,1.-max(-dot(V,N),0.)),5.); vec4 ac=across(N0,R,D); vec3 s=vec3(0.); if(ac.a<.97){ s=R.y>0.02?skyCol(R,.6):mix(skyCol(vec3(R.x,.03,R.z),0.),vec3(.150,.155,.145)*uDay,smoothstep(.02,-.16,R.y)); float cl=R.y>.03&&distance(vWP,cameraPosition)<2500.?cloudCover(vWP.xz+R.xz/R.y*1500.)*.5*smoothstep(.03,.2,R.y):0.; s=mix(s,vec3(.85,.87,.9)*(uDay*.8+.02),cl); } s=s*(1.-ac.a)+ac.rgb; if(vF.z<.5&&vF.w<-2.5){ s=mix(s,vec3(dot(s,vec3(.36,.38,.26))),.72); F*=.72; } totalEmissiveRadiance+=s*F*gGl*.9; diffuseColor.rgb*=1.-gGl*.22; vec3 Hv=normalize(uSun-V); float gt=max(dot(N,Hv),0.); if(gt>.975) totalEmissiveRadiance+=uSunC*pow(gt,420.)*5.*gGl*uDay*(1.-uOver)*sunAt(vWP); } }` });
  // --- roads: lanes are drawn from metres, so paint stays sharp at any distance ---
  const road = patch(new THREE.MeshLambertMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }), 'road', { pull: .003,
    vPars: 'attribute vec3 rd; varying vec3 vR;', vBody: 'vR=rd;', fPars: 'varying vec3 vR; float ln(float x,float c,float w){ float f=fwidth(x)*.8+.001; return (1.-smoothstep(w*.5,w*.5+f,abs(x-c)))*min(1.,w/f); }',
    fCol: /* glsl */`{ float u=vR.x, s=vR.y, k=vR.z, D=distance(vWP,cameraPosition); float n=texture2D(uWx,vWP.xz/43.).r, n2=texture2D(uWx,vWP.xz/2.3).a; vec3 a=mix(vec3(.075,.077,.081),vec3(.120,.119,.115),n)*(.8+.4*n2); a*=1.+(texture2D(uWx,vWP.xz/1.9).a-.5)*.9*(1.-smoothstep(40.,130.,D))+(texture2D(uWx,vWP.zx/8.3+.3).a-.5)*1.*smoothstep(8.,60.,D)*(1.-smoothstep(260.,700.,D)); float p=0., A=abs(u); vec3 pc=vec3(.72,.72,.69); float d1=step(fract(s/12.),.33);
      float city=1.-smoothstep(1300.,1500.,distance(vWP.xz,vec2(1150.,4450.)));
      if(k>11.5){ a*=.95; }                                          // the middle of a junction: plain asphalt
      else if(k>10.5){ p=step(.5,fract(u/1.1))*step(.12,s)*step(s,.88)*(.8+.3*n2); }   // zebra crossing
      else if(k>8.5&&city>.5){ a=vec3(.36,.35,.32)*(.75+.4*n2); float jy=abs(fract(s/1.2)-.5)*1.2; a*=1.-.35*(1.-smoothstep(0.,.03+fwidth(s),.6-jy))*(1.-smoothstep(30.,90.,D)); }
      else if(k>8.5){ a=vec3(.20,.19,.15)*(.7+.6*n2); a=mix(a,vec3(.09,.13,.04),smoothstep(.5,1.5,A)); }
      else if(k<.5){ p=max(ln(A,1.75,.2),ln(A,11.6,.22)); p=max(p,max(ln(A,5.,.16),ln(A,8.3,.16))*d1); float wear=(ln(A,3.4,2.2)+ln(A,6.6,2.2)+ln(A,9.9,2.2))*.18; a*=1.-wear*.6; if(A<1.3) a=mix(vec3(.32,.31,.29),vec3(.10,.15,.045),smoothstep(.95,.8,A)); }
      else if(k<1.5){ p=max(max(ln(A,.18,.13),ln(A,7.95,.15)),ln(A,4.6,.14)*d1); }
      else if(k<2.5){ p=max(ln(u,0.,.14)*d1,ln(A,4.45,.12)); }
      else if(k>4.5) p=ln(A,3.2,.14); else if(k<3.5) p=max(ln(u,0.,.13)*d1,ln(A,3.7,.13)); else p=ln(u,0.,.1)*step(fract(s/8.),.3)*.5;
      if(k>.5&&k<4.5&&k!=3.){ float w=k<1.5?9.5:k<2.5?6.:4.25; if(k<2.5||k>3.5) { float pk=step(3.5,k)*1.08; if(pk>0.) p=max(p,ln(A,2.36,.09)*step(fract(s/1.6),.5)*.8); float sw=smoothstep(w-1.3+pk,w-1.27+pk,A), jt=1.-smoothstep(.0,.025+fwidth(s),abs(fract(s/1.2)-.5)*-1.2+.6), kb=1.-smoothstep(w-1.12+pk,w-1.09+pk,A); a=mix(a,mix(vec3(.30,.29,.265)*(.72+.45*n2)*(1.-.35*jt*(1.-smoothstep(30.,90.,D))),vec3(.42,.41,.385),kb),sw*(k<2.5?1.:.9)); a*=1.-.35*smoothstep(w-1.6+pk,w-1.3+pk,A)*(1.-sw); } }
      diffuseColor.rgb=mix(a,pc,p*.86)*(1.-uWet*.4); }`,
    fEmit: 'if(uNight>.05&&(vR.z<2.5||vR.z>3.5)){ float sp=vR.z<2.5?40.:32.; float s=abs(fract(vR.y/sp)-.5)*sp; float k=vR.z>3.5?.65*(1.-smoothstep(2200.,3900.,distance(vWP.xz,vec2(1150.,4450.)))):1.6; totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.62,.3)*uNight*k*exp(-s*s/90.); } if(uWet>.02&&vR.z<8.5) totalEmissiveRadiance+=wetSky(vWP,.4)*uWet*.8;' });
  // --- water: sky and hills reflected in moving ripples, green-blue depth, wet edge ---
  const water = new THREE.ShaderMaterial({ transparent: true, depthWrite: true, uniforms: U,
    vertexShader: 'attribute vec3 wd; varying vec3 vWP; varying vec3 vD; void main(){ vWP=(modelMatrix*vec4(position,1.)).xyz; vD=wd; gl_Position=projectionMatrix*viewMatrix*vec4(vWP,1.); }',
    fragmentShader: `#include <common>\nvarying vec3 vWP; varying vec3 vD; uniform vec2 uWind; uniform sampler2D uB;\n${ATMO}${SUN}
      void main(){ float D=distance(vWP,cameraPosition); vec3 V=normalize(vWP-cameraPosition); vec2 p=vWP.xz; float riv=step(vD.z,-.5); vec2 fl=riv>.5?vec2(0.,-1.)*uTime*2.8:uWind*uTime*.18; vec2 e=vec2(.35,0.);
        #define HT(q) (texture2D(uWx,(q-fl)/mix(23.,17.,riv)).a*.52+texture2D(uWx,(q.yx+fl*.75)/mix(9.3,7.1,riv)).a*.31+texture2D(uWx,(q-fl*1.75)/2.9).a*.17*(1.-smoothstep(45.,280.,D)))
        float h0=HT(p), hx=HT(p+e.xy), hz=HT(p+e.yx); float k=mix(mix(1.,.28,smoothstep(150.,2500.,D)),1.25,riv); vec3 N=normalize(vec3((h0-hx)*k*.85,1.,(h0-hz)*k*.85));
        float sea=riv>.5?0.:smoothstep(-6550.,-7500.,p.y);
        { vec2 w1=vec2(.35,.94)/61., w2=vec2(-.48,.88)/37., w3=vec2(.78,.62)/23.; float a=(texture2D(uWx,p/900.).r-.5)*9.; vec2 sl=w1*61.*cos(dot(p,w1)*6.283+uTime*.95+a)*.052+w2*37.*cos(dot(p,w2)*6.283+uTime*1.25-a*1.4)*.040+w3*23.*cos(dot(p,w3)*6.283+uTime*1.6+a*2.)*.028; N=normalize(N+vec3(sl.x,0.,sl.y)*sea*(1.-smoothstep(500.,2600.,D))*smoothstep(.4,5.,vD.x)); }
        vec3 R=reflect(V,N); R.y=abs(R.y)+.004; float F=.025+.975*pow(max(0.,1.-max(dot(-V,N),0.)),5.); vec3 s=skyCol(R,0.);
        float hill=0.; float rxl=max(length(R.xz),1e-4); vec2 rd=R.xz/rxl; for(int i=1;i<7;i++){ float t=float(i*i)*110.; vec2 q=(p+rd*t+${HALF}.)/${HALF * 2}.; float g=texture2D(uB,q).a*2805.-60.; hill=max(hill,smoothstep(-30.,60.,g-(vWP.y+t*R.y/rxl))*exp(-t/9000.)); } vec3 hc=mix(vec3(.045,.075,.03)*(uDay+.02),s,.18); s=mix(s,hc,hill*.85);
        float cl=R.y>.05?cloudCover(p+R.xz/R.y*1500.)*smoothstep(.05,.25,R.y)*(1.-hill):0.; s=mix(s,vec3(.8,.84,.9)*(uDay*.75+.01),cl*.6);
        float sun=sunAt(vWP), dep=max(vD.x,0.);
        // sun caustics shimmer gently on shallow lake/sea sandbars and clear river gravel beds
        float caust=pow(max(0.,texture2D(uWx,(p-fl*.45)/5.8).a*texture2D(uWx,(p.yx+fl*.32)/4.2).a*1.7),2.2)*smoothstep(4.5,.25,dep)*(1.-smoothstep(180.,600.,D));
        vec3 body=mix(mix(vec3(.14,.22,.14),vec3(.012,.065,.095),1.-exp(-dep*.30)),mix(vec3(.16,.49,.44),vec3(.008,.095,.155),1.-exp(-dep*.20)),smoothstep(-4200.,-6800.,p.y))*(uDay*.95+.02)*(.48+.52*sun);
        body+=vec3(.22,.34,.30)*caust*sun*uDay*(1.-uOver);
        vec3 c=mix(body,s,F);
        vec3 Hh=normalize(uSun-V); float spFar=smoothstep(1800.,7000.,D); float sp=pow(max(dot(N,Hh),0.),800.)*mix(8.,3.2,spFar)+pow(max(dot(N,Hh),0.),100.)*mix(.32,.44,spFar); c+=uSunC*sp*sun*uDay*(1.-uOver);
        if(uNight>.05){ vec3 mn=normalize(vec3(-uSun.x,max(-uSun.y,.35),-uSun.z)); vec3 Hm=normalize(mn-V); c+=vec3(.65,.78,1.)*(pow(max(dot(N,Hm),0.),550.)*mix(2.6,1.2,spFar)+pow(max(dot(N,Hm),0.),75.)*mix(.11,.16,spFar))*uNight*(1.-uOver); }
        // rushing river streaky rapids + shoreline froth
        float rFoam=riv*smoothstep(.50,.76,texture2D(uWx,(p-fl*1.15)*vec2(.14,.035)).a+.38*(1.-smoothstep(.0,.95,dep)))*(1.-smoothstep(.3,1.8,dep));
        float foam=max(rFoam*.85,smoothstep(.60,.78,texture2D(uWx,(p-fl*.5)/6.).a+.35*(1.-smoothstep(.0,.45,dep)))*(1.-smoothstep(.1,.75,dep)));
        c=mix(c,vec3(.78,.84,.88)*(uDay*.95+.02),foam*.62);
        // surf: crests that roll in and break on the sand, and the thin sheet of foam that runs up it
        float sf=0.; if(sea>.02&&D<5200.&&dep<4.){ float wob=texture2D(uWx,p/170.).g*1.6+texture2D(uWx,p/47.).a*.35, lace=texture2D(uWx,(p+N.xz*3.)/7.).a*.6+texture2D(uWx,p.yx/2.3).a*.4, s1=fract(dep*.52+uTime*.085+wob), cr=smoothstep(0.,.05,s1)*(1.-smoothstep(.05,.42,s1)); sf=cr*smoothstep(3.4,1.2,dep)*smoothstep(.30,.62,lace+cr*.35)*.95; float edge=.10+.34*(.5+.5*sin(uTime*.53+wob*6.)); sf=max(sf,(1.-smoothstep(edge*.5,edge+.28,dep))*smoothstep(.34,.60,lace+.12)); sf*=sea*(1.-smoothstep(3000.,5200.,D)); c=mix(c,vec3(.88,.92,.95)*(uDay*.95+.02)*(.55+.45*sun),sf); }
        { float wc=smoothstep(.79,.9,texture2D(uWx,(p-uWind*uTime*.6)/64.).a*.6+texture2D(uWx,(p-uWind*uTime*.9)/17.).a*.45)*smoothstep(6.,14.,dep)*sea*(1.-smoothstep(900.,3200.,D)); c=mix(c,vec3(.82)*(uDay+.02),wc*.52); }
        float a=smoothstep(-.02,.5,vD.x)*mix(mix(.74,.44,sea),1.,1.-exp(-dep*mix(.88,.40,sea))); a=max(max(a,F*step(.0,vD.x)),max(sf,rFoam*.6)*step(-.02,vD.x)); gl_FragColor=vec4(aerial(c,vWP),a); }` });
  const sky = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: U, vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position.z=gl_Position.w*.99999; }',
    fragmentShader: `#include <common>\nvarying vec3 vP;\n${ATMO} void main(){ vec3 d=normalize(vP); vec3 c=skyCol(vec3(d.x,max(d.y,.0),d.z),1.); if(d.y>.02){ vec2 q=d.xz/(d.y+.12); vec2 w=q+(texture2D(uWx,q*.05).rg-.5)*2.2; float f=texture2D(uWx,w*vec2(.024,.055)+uTime*.00004).r*.5+texture2D(uWx,w*vec2(.075,.17)).r*.3+texture2D(uWx,w*vec2(.12,.22)).a*.1+.05; float pt=texture2D(uWx,q*.011+.37).g; float ci=smoothstep(.42,.92,f)*smoothstep(.40,.70,pt)*smoothstep(.04,.4,d.y)*(1.-uOver)*.30*smoothstep(.0,.25,uDay+uGold); c=mix(c,mix(vec3(.9,.93,1.)*(uDay+.01),vec3(1.25,.72,.45),uGold*.8),ci); } gl_FragColor=vec4(c,1.); }` });
  // --- clouds: marched through at reduced size, then laid over the finished picture (so peaks poke through) ---
  const L0 = { value: new THREE.Vector2() };
  const cloud = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...U, uN: { value: null }, tD: { value: null }, uIP: { value: new THREE.Matrix4() }, uCW: { value: new THREE.Matrix4() }, uSteps: { value: 44 }, uJ: L0, uF: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `precision highp sampler3D;\n#include <common>\nvarying vec2 vU; uniform sampler3D uN; uniform highp sampler2D tD; uniform mat4 uIP,uCW; uniform float uSteps,uF; uniform vec2 uJ;
${ATMO}
      const float B0=1330., B1=3100.;
      // (the noise volume is smoothed when it is made, see cloudNoise: its grid must not show as stripes)
      float sN(vec3 q){ return texture(uN,q).r; }
      float sG(vec3 q){ return texture(uN,q).g; }
      float dens(vec3 p, int fine){ float h=(p.y-B0)/(B1-B0); if(h<0.||h>1.) return 0.; float c=cloudCover(p.xz); if(c<.02) return 0.; float top=.16+.62*c*c+.12*c; float pr=smoothstep(0.,.035,h)*(1.-smoothstep(top*.5,top,h)); vec3 q=(p+vec3(uOff.x,0.,uOff.y))*vec3(1.,1.45,1.); vec3 q0=q; q.y=1.45*(B0+max(h-.09,0.)*(B1-B0));   // straight-sided near the bottom: the base is cut flat, as real ones are
        vec3 qr=vec3(dot(q,vec3(.80,.36,.48)),dot(q,vec3(-.60,.48,.64)),dot(q,vec3(0.,-.80,.60))); float n=sN(qr/4600.)*.70+sN(qr.zxy/1700.+.4)*.30; float d=n*.98+c*.62-.90+.13*(1.-smoothstep(0.,.32,h))-(1.-pr)*.75; if(d<=0.) return 0.;
        if(fine>0){ q=q0; vec3 r=vec3(dot(q,vec3(.60,.48,.64)),dot(q,vec3(-.80,.36,.48)),dot(q,vec3(0.,-.80,.60))), r2=vec3(dot(q,vec3(.36,-.80,.48)),dot(q,vec3(.48,.60,.64)),dot(q,vec3(-.80,0.,.60))); float ed=1.-min(1.,d*1.1), wisp=1.-smoothstep(0.,.22,h); d-=min(1.-sG(r/870.+vec3(0.,uTime*.001,0.)),.62)*.40*ed; if(fine>1){ d-=min(1.-sG(r2/410.),.6)*.20*ed; float e3=min(1.-texture(uN,r.yzx/171.).g,.6); d-=mix(e3,.6-e3,wisp*.7)*.11*ed; } else d-=.10*ed; } return clamp(d*7.5,0.,1.); }
      void main(){ float z=texture2D(tD,vU).r; vec2 ju=vU+uJ; vec4 e=uIP*vec4(ju*2.-1.,.5,1.); vec3 d=normalize((uCW*vec4(normalize(e.xyz),0.)).xyz); vec4 w=uIP*vec4(vU*2.-1.,z*2.-1.,1.); float lim=z>=1.?1e6:length(w.xyz/(abs(w.w)<1e-6?1e-6:w.w));
        vec3 o=cameraPosition; float dy=abs(d.y)<1e-4?1e-4:d.y, a=(B0-o.y)/dy, b=(B1-o.y)/dy, t0=min(a,b), t1=max(a,b); if(abs(d.y)<1e-4){ t0=(o.y>B0&&o.y<B1)?0.:1e6; t1=4e4; } t0=max(t0,0.); if(lim<t0){ bool sky=false; vec2 pp=vec2(uIP[1][1]/uIP[0][0],1.)*.028; for(int i=0;i<12;i++){ float an=float(i)*2.39996; if(texture2D(tD,clamp(vU+vec2(cos(an),sin(an))*pp*(i<5?.25:1.),0.,1.)).r>=1.){ sky=true; break; } } if(!sky){ gl_FragColor=vec4(0.,0.,0.,1.); return; } lim=1e6; }   /* well inside a building or a hill: no cloud can show here */ t1=min(min(t1,42000.),lim); if(t1<=t0){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
        uvec3 hs=uvec3(uvec2(gl_FragCoord.xy),7u); hs=hs*1664525u+1013904223u; hs.x+=hs.y*hs.z; hs.y+=hs.z*hs.x; hs.z+=hs.x*hs.y; hs^=hs>>16u; hs.x+=hs.y*hs.z; float jit=fract(float(hs.x&0xffffu)/65536.+mod(uF,1024.)*.6180340); float st=max(mix(20.,55.,min(1.,t0/1600.)),t0*.016)*46./uSteps; float t=t0+st*2.*jit; int inC=0; float fresh=0., s12=0., s3=0.; float T=1., tm=0., wm=0.; vec3 S=vec3(0.); float mu=dot(d,uSun), m0=max(mu,0.); float ph=.62+.55*pow(m0,3.)+mix(.25,.12,uGold)*pow(m0,10.)+mix(1.6,.95,uGold)*pow(m0,24.);
        vec3 amb=mix(vec3(.012,.016,.028),vec3(.42,.52,.68),uDay)*mix(1.,.62,uOver)+vec3(.20,.10,.07)*uGold; vec3 sc=uSunC*(uDay+.35*uGold)*(1.-uOver*.75)*1.02;
        for(int i=0;i<130;i++){ if(t>=t1||T<.05) break; vec3 p=o+d*t; st=max(mix(20.,55.,min(1.,t/1600.)),t*.016)*46./uSteps; float q=dens(p,2); if(fresh>0.){ st*=.07*exp2((8.-fresh)*.48); fresh-=1.; } if(q>.005&&inC==0){ float a1=max(t-st*2.,t0), b1=t; for(int k=0;k<6;k++){ float m=(a1+b1)*.5; if(dens(o+d*m,2)>.005) b1=m; else a1=m; } t=b1; inC=8; fresh=8.; continue; } if(q>.005){ inC=4; float s=0.; if(T>.1){ s+=dens(p+uSun*50.,1)*75.; s+=dens(p+uSun*140.,0)*105.; s3=dens(p+uSun*340.,0)*260.; s12=s; } else s=s12; s+=s3; /* deep inside: the light found nearer the surface will do */ float tr=exp(-s*.026)*.62+exp(-s*.0062)*.25+exp(-s*.0014)*.17; float h=clamp((p.y-B0)/(B1-B0),0.,1.); vec3 c=sc*1.12*tr*ph*(1.-.45*exp(-(q*3.+h*1.5+.35)*1.6))*1.02+amb*(.44+.70*smoothstep(0.,.42,h))*(1.-.22*q); float dt=exp(-q*st*.0125); S+=T*(1.-dt)*c; tm+=T*(1.-dt)*t; wm+=T*(1.-dt); T*=dt; t+=st*(.55+.9*fract(jit*7.13+float(i)*.754877)); } else if(inC>0){ inC--; t+=st; } else t+=st*2.; }
        if(wm>0.){ float td=tm/wm; float f=exp(-td*uHaze/30000.); vec3 far=skyCol(normalize(vec3(d.x,max(d.y,.02),d.z)),0.); S=mix(far*(1.-T),S,f); }
        gl_FragColor=vec4(S,T); }` });
  const accum = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tK: { value: null }, tH: { value: null }, uJ: L0, uPx: { value: new THREE.Vector2() }, uIP: { value: null }, uCW: { value: null }, uPV: { value: new THREE.Matrix4() }, uK: { value: .08 } }, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `varying vec2 vU; uniform sampler2D tK,tH; uniform vec2 uJ,uPx; uniform mat4 uIP,uCW,uPV; uniform float uK; void main(){ vec2 c=vU-uJ; vec4 a=texture2D(tK,c), m=vec4(0.), s=vec4(0.), g=vec4(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ if(x==0&&y==0) continue; vec4 k=texture2D(tK,c+uPx*vec2(x,y)); m+=k; s+=k*k; g+=k*(x==0||y==0?2.:1.); }
      g=(g+a*4.)/16.; m=(m+a)/9.; s=sqrt(max((s+a*a)/9.-m*m,0.))*6.+.2; a=g;
      vec4 e=uIP*vec4(vU*2.-1.,.5,1.); vec3 d=normalize((uCW*vec4(normalize(e.xyz),0.)).xyz); float t=clamp(abs((1900.-cameraPosition.y)/(abs(d.y)+.02)),600.,30000.); vec4 q=uPV*vec4(cameraPosition+d*t,1.); vec2 p=q.xy/max(q.w,1e-6)*.5+.5; bool ok=q.w>0.&&p.x>0.&&p.y>0.&&p.x<1.&&p.y<1.; vec4 h=texture2D(tH,p), dl=(h-m)/s; float mx=max(max(abs(dl.x),abs(dl.y)),max(abs(dl.z),abs(dl.w))); if(mx>1.) h=m+(h-m)/mx; /* (a tighter limit left dark specks on the cloud edges) */ gl_FragColor=ok?mix(h,a,uK):g; }` });
  const comp = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tG: { value: null }, uGl: { value: 0 }, uGx: { value: new THREE.Vector2() }, tC: { value: null }, tK: { value: null }, tD: { value: null }, uPx: { value: new THREE.Vector2() }, uIP: { value: null }, uCW: { value: null }, uSh: { value: .42 }, uDone: { value: 0 } }, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `varying vec2 vU; uniform sampler2D tC,tK; uniform highp sampler2D tD; uniform vec2 uPx; uniform mat4 uIP,uCW; uniform float uSh,uDone,uGl; uniform sampler2D tG; uniform vec2 uGx;
      void main(){ vec3 c=min(texture2D(tC,vU).rgb,vec3(30.)); vec4 k=uDone>.5?vec4(0.,0.,0.,1.):texture2D(tK,vU); float z=uDone>.5?1.:texture2D(tD,vU).r;
      if(z<1.){ vec4 e=uIP*vec4(vU*2.-1.,z*2.-1.,1.); vec3 v=e.xyz/(abs(e.w)<1e-6?1e-6:e.w); float l=length(v); vec3 d=(uCW*vec4(v/max(l,1e-4),0.)).xyz; float o=cameraPosition.y, dy=abs(d.y)<1e-4?1e-4:d.y, a=(1330.-o)/dy, b=(3100.-o)/dy, t0=(o>1330.&&o<3100.)?0.:(max(a,b)<0.?1e9:min(a,b)); if(l<t0) k=vec4(0.,0.,0.,1.); }
      // light sharpening: lifts fine detail, held back at strong edges so nothing rings
      vec3 n=min(texture2D(tC,vU+vec2(0.,uPx.y)).rgb,vec3(30.)), s=min(texture2D(tC,vU-vec2(0.,uPx.y)).rgb,vec3(30.)), w=min(texture2D(tC,vU-vec2(uPx.x,0.)).rgb,vec3(30.)), r=min(texture2D(tC,vU+vec2(uPx.x,0.)).rgb,vec3(30.)); vec3 lo=min(c,min(min(n,s),min(w,r))), hi=max(c,max(max(n,s),max(w,r))); vec3 sh=c+(c*4.-n-s-w-r)*uSh*.45; c=clamp(sh,lo*.86,hi*1.12);
      vec3 q=min(c,vec3(30.))*k.a+k.rgb; if(uGl>0.) q+=(texture2D(tG,vU+uGx*vec2(.5,.5)).rgb+texture2D(tG,vU+uGx*vec2(-.5,.5)).rgb+texture2D(tG,vU+uGx*vec2(.5,-.5)).rgb+texture2D(tG,vU-uGx*.5).rgb)*.25*uGl; float y=dot(q,vec3(.25,.6,.15)); q=mix(vec3(y),q,1.12); q=q*mix(.82,1.,smoothstep(0.,.22,y)); gl_FragColor=vec4(max(q,0.),1.); #include <tonemapping_fragment>\n#include <colorspace_fragment>\n }` });
  comp.fragmentShader = comp.fragmentShader.replace('; #include', ';\n#include');
  // glow: only what is far brighter than white paper (lamps, strobes, flames, the low sun) spreads a little light,
  // and with the sun in view its light fans out between clouds, hills and towers. Small pictures: about a millisecond.
  const GV = 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }', gm = (uni, f) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: uni, vertexShader: GV, fragmentShader: 'varying vec2 vU; ' + f });
  const glow = {
    pick: gm({ tC: { value: null }, tK: { value: null }, tD: { value: null }, uPx: { value: new THREE.Vector2() }, uLim: { value: 2 }, uDone: { value: 1 } }, `uniform sampler2D tC,tK; uniform highp sampler2D tD; uniform vec2 uPx; uniform float uLim,uDone; vec3 g(vec2 o){ vec3 c=min(texture2D(tC,vU+o*uPx).rgb,vec3(12.)); float m=max(c.r,max(c.g,c.b)); return c*smoothstep(uLim,uLim*1.8,m)/(1.+m*.12); }
      void main(){ vec4 k=texture2D(tK,vU); vec3 c=(g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.)))*.25; gl_FragColor=vec4(c*(uDone>.5?1.:k.a),step(1.,texture2D(tD,vU).r)*k.a); }`),
    blur: gm({ t: { value: null }, uD: { value: new THREE.Vector2() } }, `uniform sampler2D t; uniform vec2 uD; void main(){ gl_FragColor=texture2D(t,vU)*.227+(texture2D(t,vU+uD*1.385)+texture2D(t,vU-uD*1.385))*.316+(texture2D(t,vU+uD*3.231)+texture2D(t,vU-uD*3.231))*.0703; }`),
    // two sizes of glow together + the sun's rays (a = open sky, followed toward the sun)
    join: gm({ tA: { value: null }, tB: { value: null }, uS: { value: new THREE.Vector3() }, uRay: { value: v3(0, 0, 0) }, uAs: { value: 1 } }, `uniform sampler2D tA,tB; uniform vec3 uS,uRay; uniform float uAs; void main(){ vec3 c=texture2D(tA,vU).rgb*.55+texture2D(tB,vU).rgb*.7; if(uS.z>0.){ vec2 d=(uS.xy-vU)/26.; float s=0., w=1., W=0., j=fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23)))*43758.5); for(int i=0;i<24;i++){ vec2 q=vU+d*(float(i)+j); vec2 o=(q-uS.xy)*vec2(uAs,1.); s+=(q.x<0.||q.y<0.||q.x>1.||q.y>1.?.35:texture2D(tA,q).a)*exp(-dot(o,o)*9.)*w; W+=w; w*=.985; } vec2 o=(vU-uS.xy)*vec2(uAs,1.); c+=uRay*(s/W)*exp(-dot(o,o)*2.4)*uS.z; } gl_FragColor=vec4(c,1.); }`),
  };
  // steady picture: the scene (with its clouds) is drawn a fraction of a pixel aside every frame and averaged with
  // the frames before, followed to where each point was. Thin lines, leaves and far windows stop sparkling.
  const FULL = 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }';
  const steady = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tC: { value: null }, tK: { value: null }, tH: { value: null }, tD: { value: null }, uPx: { value: new THREE.Vector2() }, uJit: { value: new THREE.Vector2() }, uIP: { value: null }, uCW: { value: null }, uM: { value: new THREE.Matrix4() }, uMa: { value: new THREE.Matrix4() }, uAc: { value: new THREE.Vector4() }, uK: { value: 1 }, uLo: { value: new THREE.Vector2() } }, vertexShader: FULL,
    fragmentShader: `varying vec2 vU; uniform sampler2D tC,tK,tH; uniform highp sampler2D tD; uniform vec2 uPx,uJit; uniform highp mat4 uIP,uCW,uM,uMa; uniform vec4 uAc; uniform float uK; uniform vec2 uLo;   // uLo = size of a drawn pixel; larger than uPx when the scene is drawn smaller and rebuilt here
      vec3 en(vec3 c){ c/=1.+max(c.r,max(c.g,c.b)); return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25))); }
      vec3 de(vec3 y){ float t=y.x-y.z; vec3 c=max(vec3(t+y.y,y.x+y.z,t-y.y),0.); return c/max(1.-max(c.r,max(c.g,c.b)),.02); }
      void main(){ vec3 raw=vec3(0.), m1=vec3(0.), m2=vec3(0.), c0=vec3(0.), lo=vec3(9.), hi=vec3(-9.); float z=1., wt=0., wx=0.; vec2 at=vU; bool up=uLo.x>uPx.x*1.01; vec2 ct=up?(floor((vU-uJit*.5)/uLo)+.5)*uLo:vU; vec3 cs=vec3(0.);
        // clouds go over what lies behind them (one look along this pixel's line of sight serves its neighbours too)
        vec4 k=texture2D(tK,vU), re=uIP*vec4(vU*2.-1.,1.,1.); vec3 rv=re.xyz/max(-re.z,1e-6), rd=(uCW*vec4(rv,0.)).xyz; float y0=cameraPosition.y, rdy=abs(rd.y)<1e-4?1e-4:rd.y, ta=(1330.-y0)/rdy, tb=(3100.-y0)/rdy, t0=(y0>1330.&&y0<3100.)?0.:(max(ta,tb)<0.?1e9:min(ta,tb)); bool cd=k.a<.998;
        for(int i=0;i<9;i++){ vec2 u=ct+(i==0?vec2(0.):i==1?vec2(-1.,0.):i==2?vec2(1.,0.):i==3?vec2(0.,-1.):i==4?vec2(0.,1.):i==5?vec2(-1.,-1.):i==6?vec2(1.,-1.):i==7?vec2(-1.,1.):vec2(1.))*uLo; float d=i==0||i>4||cd?texture2D(tD,u).r:1.; vec3 c=min(texture2D(tC,u).rgb,vec3(30.)); if(cd&&(d>=1.||1./max(abs(uIP[2][3]*(d*2.-1.)+uIP[3][3]),1e-6)>t0)) c=max(c*k.a+k.rgb,0.); if(i==0) raw=c; c=en(c); m1+=c; m2+=c*c; lo=min(lo,c); hi=max(hi,c); if(i==0) c0=c; if(up){ vec2 o=(u+uJit*.5-vU)/uPx; float g=exp(-1.6*dot(o,o)); cs+=c*g; wt+=g; wx=max(wx,g); } if(d<z){ z=d; at=u; } }
        float K=uK; if(up){ c0=cs/max(wt,1e-4); raw=de(c0); K=min(uK*(.2+.8*wx),1.); at=vU-uJit*.5+(at-ct); }
        highp vec4 cl=vec4(at*2.-1.+uJit,z*2.-1.,1.); vec4 e=uIP*cl; vec3 wp=(uCW*vec4(e.xyz/(abs(e.w)<1e-6?1e-6:e.w),1.)).xyz; highp vec4 q=(distance(wp,uAc.xyz)<uAc.w?uMa:uM)*cl; vec2 mv=(at+uJit*.5)-(q.xy/max(q.w,1e-6)*.5+.5), h=vU-mv;
        if(uK>=1.||h.x<0.||h.y<0.||h.x>1.||h.y>1.||q.w<=0.){ gl_FragColor=vec4(raw,1.); return; }
        // the old picture, read with a sharp (Catmull-Rom) filter so moving through it doesn't blur
        vec2 sz=1./uPx, sp=h*sz, t1=floor(sp-.5)+.5, f=sp-t1, w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f), w12=w1+w2, p0=(t1-1.)*uPx, p3=(t1+2.)*uPx, p12=(t1+w2/w12)*uPx;
        vec4 H=vec4(texture2D(tH,vec2(p12.x,p0.y)).rgb,1.)*w12.x*w0.y+vec4(texture2D(tH,vec2(p0.x,p12.y)).rgb,1.)*w0.x*w12.y+vec4(texture2D(tH,p12).rgb,1.)*w12.x*w12.y+vec4(texture2D(tH,vec2(p3.x,p12.y)).rgb,1.)*w3.x*w12.y+vec4(texture2D(tH,vec2(p12.x,p3.y)).rgb,1.)*w12.x*w3.y;
        vec3 o=en(max(H.rgb/H.w,0.)), mu=m1/9., sd=sqrt(max(m2/9.-mu*mu,0.)); float v=length(mv*sz); vec3 g=sd*mix(up?2.1:1.6,1.1,smoothstep(0.,6.,v)), a=max(lo,mu-g), b=min(hi,mu+g);
        vec3 ce=(a+b)*.5, ex=(b-a)*.5+1e-5, dl=o-ce, un=abs(dl/ex); float mx=max(un.x,max(un.y,un.z)); if(mx>1.) o=ce+dl/mx;
        gl_FragColor=vec4(de(mix(o,c0,K)),1.); }` });
  // paint and dark glass that mirror the sky: cars, boats, trains (glass is told by its colour)
  const shine = '{ float D=distance(vWP,cameraPosition); if(D<400.){ vec3 V=normalize(vWP-cameraPosition), N=inverseTransformDirection(normalize(normal),viewMatrix), R=reflect(V,N); float gl=step(vColor.r,.035)*step(.022,vColor.b)*step(vColor.b,.07)*step(vColor.r*1.6,vColor.b), F=mix(.035,.16,gl)+.75*pow(max(0.,1.-max(-dot(V,N),0.)),5.)*mix(.55,1.,gl); vec3 s=R.y>0.?skyCol(R,.5):vec3(.05,.055,.05)*uDay; s=mix(s,vec3(dot(s,vec3(.36,.38,.26))),.5*gl); totalEmissiveRadiance+=s*F*(1.-smoothstep(250.,400.,D))*step(.03,max(vColor.r,vColor.b)); } }';
  return { U, shine, dummyD, patch, terrain, tree, treeMid, treeFar, bld, road, water, sky, cloud, accum, comp, steady, glow, ATMO, SUN };
}

// atmos.js — the Sim's sky, sun and weather. The sun is where it really is for the
// date, time and place (a standard solar-position formula); the sky colours, the
// sunlight, the haze and the reflections follow it, from dawn to night. Weather:
// clear, a few clouds, overcast, rain, mist. Night: stars, and the world's lights
// (windows, the city, runway edges, the aircraft's own lights) come on.
//
// Sky blue and earth brown are used here on purpose: they are the instrument and
// world colours, not interface colours.

// --- solar position (NOAA-style approximation, ~0.5° — plenty for lighting) ---
export function sunPosition(date, lat, lon) {
  const rad = Math.PI / 180, d = (date.getTime() / 86400000) + 2440587.5 - 2451545.0;
  const g = (357.529 + 0.98560028 * d) * rad, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * rad, e = (23.439 - 0.00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.max(-1, Math.min(1, Math.sin(e) * Math.sin(L))));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  const H = (gmst * 15 + lon) * rad - ra, la = lat * rad;
  const el = Math.asin(Math.max(-1, Math.min(1, Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H))));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(H));
  return { el: el / rad, az: ((az / rad) + 360) % 360 };   // degrees; azimuth from north, clockwise
}
// Presets as local SOLAR time on today's date (so they look right anywhere)
export const TIMES = { now: null, dawn: 6.2, morning: 8.5, noon: 12.2, afternoon: 15.3, golden: 17.6, dusk: 18.45, night: 21.5 };
export const WEATHER = ['clear', 'few', 'overcast', 'rain', 'mist'];

const lerpC = (THREE, a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t)));
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createAtmosphere(THREE, { scene, renderer, skyMesh, sun, hemi, sunDir, sunSprites, clouds, glowTex }) {
  const A = { gold: 0, time: 'now', weather: 'few', lat: 9, lon: 38.75, el: 45, az: 120, night: 0, day: 1, overcast: 0, rain: 0, mist: 0, lastKey: '', envT: 0, horizon: new THREE.Color(0xc9d8e6) };

  // stars: a few thousand points on the sky dome, shown at night
  const stars = (() => {
    const n = 2200, p = new Float32Array(n * 3), c = new Float32Array(n * 3);
    let r = 5;
    const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) {
      const u = rnd(), v = rnd() * 0.98 + 0.02, th = u * Math.PI * 2, ph = Math.acos(1 - v);   // upper hemisphere
      p.set([Math.sin(ph) * Math.cos(th) * 880, Math.cos(ph) * 880, Math.sin(ph) * Math.sin(th) * 880], i * 3);
      const b = 0.35 + rnd() ** 3 * 0.9; c.set([b, b, b * (0.9 + rnd() * 0.2)], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const m = new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false });
    const s = new THREE.Points(g, m); s.frustumCulled = false; skyMesh.add(s); return s;
  })();
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xdfe6f2, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false }));
  moon.scale.setScalar(36); skyMesh.add(moon);

  // rain: streaks in a box around the camera, falling with the wind
  const RAIN_N = 3200, RAIN_W = 120, RAIN_H = 56, rainPos = new Float32Array(RAIN_N * 6);
  const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0xb8c2ce, transparent: true, opacity: 0.45, depthWrite: false });
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false; rain.visible = false; scene.add(rain);
  const drops = Array.from({ length: RAIN_N }, () => [Math.random() * RAIN_W - RAIN_W / 2, Math.random() * RAIN_H - 16, Math.random() * RAIN_W - RAIN_W / 2]);

  // sky gradient, recoloured when the sun or the weather changes (a horizon glow towards the sun at twilight)
  const skyCol = skyMesh.geometry.attributes.color, skyPos = skyMesh.geometry.attributes.position;
  function paintSky(top, hor, glow, glowK) {
    const R = skyMesh.geometry.parameters.radius, c = new THREE.Color(), t = new THREE.Color(top), h = new THREE.Color(hor), gl = new THREE.Color(glow), antiC = new THREE.Color(0xc988a8);
    const sx = sunDir.x, sz = sunDir.z, sl = Math.hypot(sx, sz) || 1;
    for (let i = 0; i < skyPos.count; i++) {
      const y = skyPos.getY(i) / R, k = Math.max(0, y), x = skyPos.getX(i) / R, z = skyPos.getZ(i) / R, hl = Math.hypot(x, z) || 1;
      const toward = Math.max(0, (x * sx + z * sz) / (hl * sl));   // 1 = under the sun
      const anti = Math.pow(Math.max(0, 1 - toward), 2) * Math.exp(-Math.abs(k - 0.08) * 14);
      c.copy(h).lerp(gl, glowK * toward ** 3 * (1 - k) ** 2).lerp(antiC, glowK * 0.25 * anti).lerp(t, Math.pow(k, 0.5));
      skyCol.setXYZ(i, c.r, c.g, c.b);
    }
    skyCol.needsUpdate = true;
  }
  // reflections (paint, glass, metal) from the same sky, rebuilt only when it changes
  function rebuildEnv(top, hor, gnd, sunC, sunI) {
    if (!renderer || renderer.getContext?.()?.isContextLost?.()) return;
    const env = new THREE.Scene(), sg = new THREE.SphereGeometry(10, 32, 16), col = [];
    const T = new THREE.Color(top), H = new THREE.Color(hor), G = new THREE.Color(gnd);
    for (let i = 0, p = sg.attributes.position; i < p.count; i++) {
      const k = p.getY(i) / 10, c = k >= 0 ? H.clone().lerp(T, Math.pow(k, 0.5)) : H.clone().lerp(G, Math.min(1, -k * 6));
      col.push(c.r, c.g, c.b);
    }
    sg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const sMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
    env.add(new THREE.Mesh(sg, sMat));
    let sunG = null, sunM = null, pm = null;
    try {
      if (sunI > 0.01) { sunG = new THREE.SphereGeometry(0.5, 16, 8); sunM = new THREE.MeshBasicMaterial({ color: new THREE.Color(sunC).multiplyScalar(40 * sunI) }); const b = new THREE.Mesh(sunG, sunM); b.position.copy(sunDir).multiplyScalar(9); env.add(b); }
      pm = new THREE.PMREMGenerator(renderer);
      // free the whole old render target: disposing only its texture kept ~6 MB on the graphics chip each time (once a minute with "Now")
      const old = scene.userData.envRT, rt = pm.fromScene(env, 0.03);
      scene.userData.envRT = rt; scene.environment = rt.texture; old?.dispose();
    } finally {
      pm?.dispose(); sg.dispose(); sMat.dispose(); sunG?.dispose(); sunM?.dispose();
    }
  }

  function apply() {
    // where the sun is
    let date = new Date();
    const hPreset = A.time !== 'now' ? TIMES[A.time] : null;
    if (hPreset != null) {
      const utcH = hPreset - A.lon / 15;   // local solar time -> UTC
      date = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) + utcH * 3600000);
    }
    const p = sunPosition(date, A.lat, A.lon); A.el = p.el; A.az = p.az;
    const el = p.el * Math.PI / 180, az = p.az * Math.PI / 180;
    // the light comes from at least just above the horizon (a sun under the ground would light from below)
    const elL = Math.max(el, 4 * Math.PI / 180);
    sunDir.set(-Math.sin(az) * Math.cos(elL), Math.sin(elL), Math.cos(az) * Math.cos(elL)).normalize();
    const e = p.el, oc = { clear: 0, few: 0.1, overcast: 0.85, rain: 1, mist: 0.55 }[A.weather] ?? 0.1;
    A.overcast = oc; A.rain = A.weather === 'rain' ? 1 : 0; A.mist = A.weather === 'mist' ? 1 : A.weather === 'rain' ? 0.45 : 0;
    A.day = sm(-6, 8, e); A.night = 1 - sm(-9, 0, e);   // lamps come on at sunset, full night at -9 degrees
    const golden = sm(-4, 2, e) * (1 - sm(8, 22, e)); A.gold = golden;   // sunrise / sunset light
    // colours (day -> golden -> dusk -> night), then greyed by cloud
    let top = lerpC(THREE, 0x0a1430, 0x2a5c9a, A.day), hor = lerpC(THREE, 0x101a30, 0xc9d8e6, A.day);
    hor.lerp(new THREE.Color(0xf0a36a), golden * 0.75); top.lerp(new THREE.Color(0x3d5a8a), golden * 0.4);
    if (A.night > 0.5) { top = lerpC(THREE, top, 0x02040a, (A.night - 0.5) * 2); hor = lerpC(THREE, hor, 0x0a1120, (A.night - 0.5) * 2); }
    const grey = lerpC(THREE, 0x161a20, 0x9aa3ad, A.day);
    top.lerp(grey, oc * 0.85); hor.lerp(grey.clone().multiplyScalar(1.08), oc * 0.8);
    paintSky(top, hor, 0xff8a4a, golden * (1 - oc));
    A.horizon.copy(hor);
    if (scene.fog) scene.fog.color.copy(hor);
    // sunlight and skylight
    const sunC = lerpC(THREE, 0xff7a36, 0xfff1dc, sm(2, 25, e));
    sun.color.copy(sunC); sun.intensity = 2.6 * sm(-2, 6, e) * (1 - oc * 0.78);
    sun.castShadow = sun.intensity > 0.25;
    hemi.color.copy(lerpC(THREE, 0x808a9e, 0xeaf2ff, A.day)); hemi.groundColor.copy(lerpC(THREE, 0x0a0d10, 0x3a4a2a, A.day));
    // moonlight takes over as daylight goes (1 - day, so there is no gap between them), plus the
    // glow of the sky after sunset: dusk used to be darker than midnight
    const dark = 1 - A.day, dusk = sm(-12, -3, e) * dark;
    A.sky = hemi.intensity = (0.55 + 0.5 * dusk) * dark * (1 - oc * 0.4) + 1.0 * A.day * (1 - oc * 0.25) + oc * 0.15 * A.day;
    scene.environmentIntensity = 0.32 + 0.38 * A.day;
    // sun disc + glow, moon, stars
    for (const s of sunSprites) { s.position.copy(sunDir).multiplyScalar(850); s.visible = e > -1.5 && oc < 0.7; s.material.color.copy(sunC); }
    const mEl = Math.max(0.18, Math.min(0.85, -el * 0.9 + 0.12));
    moon.position.set(-sunDir.x, 0, -sunDir.z).normalize().multiplyScalar(820 * Math.cos(mEl)); moon.position.y = 820 * Math.sin(mEl);
    moon.material.opacity = A.night * (1 - oc) * 0.9;
    stars.material.opacity = A.night * (1 - oc);
    // clouds: how many, how grey
    clouds.forEach((cl, i) => {
      const show = A.weather === 'clear' ? false : A.weather === 'few' ? i % 3 === 0 : true;
      const tint = lerpC(THREE, 0x3a3f48, 0xffffff, A.day * (1 - oc * 0.45)).lerp(new THREE.Color(0xffb27a), golden * 0.5 * (1 - oc));
      for (const p of cl.puffs) { p.sp.visible = show; p.sp.material.color.copy(tint); p.sp.material.opacity = oc > 0.5 ? 0.95 : 0.85; }
    });
    rain.visible = A.rain > 0;
    rebuildEnv(top, hor, lerpC(THREE, 0x0a0c0a, 0x3f5232, A.day), sunC, sun.intensity / 2.6);
  }

  const api = {
    get gold() { return A.gold; }, get night() { return A.night; }, get day() { return A.day; }, get mist() { return A.mist; }, get rain() { return A.rain; },
    get sky() { return A.sky; }, get overcast() { return A.overcast; }, get sunEl() { return A.el; }, get time() { return A.time; }, get weather() { return A.weather; },
    set(o) { Object.assign(A, o); },                   // (update() re-lights when any of it changed)
    // fog distances (the world module decides the base; weather shortens them)
    fogFor(near, far) { const k = 1 - A.mist * 0.85 - A.rain * 0.3; return [near * Math.max(0.08, k), far * Math.max(0.05, k * (1 - A.overcast * 0.25))]; },
    update(dtS, cam, windN = 0, windE = 0, inside = false) {
      // "Now" follows the clock: re-light once a minute
      const key = `${A.time}|${A.weather}|${A.lat.toFixed(2)}|${A.lon.toFixed(2)}|${A.time === 'now' ? Math.floor(Date.now() / 60000) : ''}`;
      if (key !== A.lastKey) { A.lastKey = key; apply(); }
      if (A.night > 0.05 && A.overcast < 0.9) stars.material.opacity = A.night * (1 - A.overcast) * (0.9 + 0.1 * Math.sin(performance.now() * 0.0018));
      if (rain.visible) {
        const day = 1 - api.night; rainMat.color.setRGB(0.28 + 0.46 * day, 0.32 + 0.46 * day, 0.40 + 0.42 * day); rainMat.opacity = 0.28 + 0.24 * day;
        const fall = 11, vx = -windE, vz = windN, hw = RAIN_W / 2, dt = Math.min(0.25, Math.max(0, dtS || 0));          // world x = west
        for (let i = 0; i < RAIN_N; i++) {
          const d = drops[i];
          d[1] -= fall * dt; d[0] += vx * dt; d[2] += vz * dt;
          if (d[0] < -hw) d[0] += RAIN_W; else if (d[0] > hw) d[0] -= RAIN_W;
          if (d[2] < -hw) d[2] += RAIN_W; else if (d[2] > hw) d[2] -= RAIN_W;
          if (d[1] < -16) { d[1] += RAIN_H; d[0] = Math.random() * RAIN_W - hw; d[2] = Math.random() * RAIN_W - hw; }
          const o = i * 6;
          if (inside && Math.hypot(d[0], d[2]) < 5.5) { rainPos[o] = rainPos[o + 3] = 0; rainPos[o + 1] = rainPos[o + 4] = -1e4; rainPos[o + 2] = rainPos[o + 5] = 0; continue; }
          const x = cam.x + d[0], y = cam.y + d[1], z = cam.z + d[2], k = 0.065;
          rainPos[o] = x; rainPos[o + 1] = y; rainPos[o + 2] = z; rainPos[o + 3] = x - vx * k; rainPos[o + 4] = y + fall * k * 1.6; rainPos[o + 5] = z - vz * k;
        }
        rainGeo.attributes.position.needsUpdate = true;
      }
    },
  };
  return api;
}

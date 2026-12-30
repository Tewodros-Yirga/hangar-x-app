// project-engine.js — the Aircraft Lab page: how a full-size light airplane works.
// System diagrams, handbook calculators (Cessna 172S), 2D trainers and the library drawers.
// The 3D views are in aircraft-3d.js; the texts are in project-engine-data.js.
(() => {
  const D = HX_ENGINE_DATA;
  const $ = id => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = (tag, attrs = {}, text = '') => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text) n.textContent = text;
    return n;
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function airAt(altM, tempC) {
    const h = clamp(Number(altM) || 0, 0, 10000);
    const isaT = 15 - 0.0065 * h;
    const T_C = tempC == null ? isaT : Number(tempC);
    const T = T_C + 273.15;
    const p = 101325 * Math.pow(1 - 2.25577e-5 * h, 5.25588);
    const rho = p / (287.058 * T);
    const daM = (1 - Math.pow(rho / 1.225, 1 / 4.25588)) / 2.25577e-5;
    return { isaT, T_C, T, p, rho, daM };
  }

  $('printBtn')?.addEventListener('click', () => window.print());

  // ---------- Lightbox ----------
  const lb = $('engLightbox'), lbImg = $('engLbImg'), lbTitle = $('engLbTitle'), lbCap = $('engLbCap');
  let lbFrom = null;
  const closeLb = () => { if (lb.hidden) return; lb.hidden = true; lbFrom?.focus?.({ preventScroll: true }); };
  $('engLbClose').onclick = closeLb;
  lb.addEventListener('click', e => { if (e.target === lb) closeLb(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !lb.hidden) { closeLb(); e.stopImmediatePropagation(); } });

  // ---------- Gallery ----------
  $('engGallery').innerHTML = D.GALLERY.map(g => `
    <figure class="eng-fig" data-gal="${g.id}" tabindex="0" role="button" aria-label="Zoom ${esc(g.title)}">
      <img src="${esc(g.file)}" alt="${esc(g.title)}" loading="lazy">
      <figcaption><b>${esc(g.title)}</b><span>${esc(g.caption)}</span></figcaption>
    </figure>`).join('');
  document.querySelectorAll('.eng-fig').forEach(fig => {
    const open = () => {
      const g = D.GALLERY.find(x => x.id === fig.dataset.gal);
      if (!g) return;
      lbImg.src = g.file; lbImg.alt = g.title; lbTitle.textContent = g.title; lbCap.textContent = g.caption;
      lbFrom = fig; lb.hidden = false; $('engLbClose').focus();
    };
    fig.onclick = open;
    fig.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
  });

  // ---------- Roadmap Ticks ----------
  const KEY = 'hangarx.project.engine';
  let ticks = {};
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (p && typeof p === 'object' && !Array.isArray(p)) ticks = p;
  } catch { ticks = {}; }
  const saveTicks = () => { try { localStorage.setItem(KEY, JSON.stringify(ticks)); } catch {} };

  function renderSummary() {
    const done = D.ROADMAP.filter(([id]) => ticks[id]).length;
    const tot = D.ROADMAP.length;
    const pct = tot ? Math.round(100 * done / tot) : 0;
    $('engKpis').innerHTML = [
      ['Parts explained', `${D.PARTS.length}`, 'in 9 systems'],
      ['Learning path', `${done} / ${tot}`, 'saved on this device'],
    ].map(([l, v, s]) => `<div class="kpi"><span class="kpi-label">${l}</span><span class="kpi-value">${v}</span><span class="kpi-sub">${s}</span></div>`).join('');
    $('engProgress').innerHTML = `<div class="proj-bar"><span>Progress</span><div class="kpi-meter" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div><b>${pct} %</b></div>`;
    $('engRoadCount').textContent = `${done} / ${tot}`;
  }
  function renderRoadmap() {
    $('engRoad').innerHTML = D.ROAD.map(([t, why, L, href, link], i) => `<li class="road-step"><b class="road-n">${i + 1}</b><h4>${t}</h4><p>${why}</p>${L.map(([id, text]) => `<label><input type="checkbox" data-road="${id}"${ticks[id] ? ' checked' : ''}><span>${esc(text)}</span></label>`).join('')}<a class="btn sm" href="${href}">${link}</a></li>`).join('');
    $('engRoad').querySelectorAll('input[data-road]').forEach(cb => cb.onchange = () => {
      ticks[cb.dataset.road] = cb.checked; saveTicks(); renderSummary();
    });
    renderSummary();
  }
  $('engRoadClear').onclick = () => { ticks = {}; saveTicks(); renderRoadmap(); };

  // ---------- 1–5 Seat Class Table ----------
  $('engClassesTable').innerHTML = `<thead><tr><th>Class</th><th>Empty / Max Wt</th><th>Power</th><th>Wing Area</th><th>Stall / Cruise</th><th>Range</th><th>Build Time</th><th>Reality Note</th></tr></thead><tbody>${
    D.CLASSES.map(c => `<tr><td><b>${esc(c.name)}</b><br><small style="color:#9a9a9d">${esc(c.ex)}</small></td><td class="eng-mono">${c.empty} / ${c.mtow} kg</td><td class="eng-mono">${c.powerHp} hp</td><td class="eng-mono">${c.wingArea} m²</td><td class="eng-mono">${c.stallKmh} / ${c.cruiseKmh} km/h</td><td class="eng-mono">${c.rangeKm} km</td><td>${esc(c.hours)}</td><td>${esc(c.note)}</td></tr>`).join('')
  }</tbody>`;

  // ---------- Safety & Principles ----------
  $('engSafety').innerHTML = D.SAFETY.map(([t, d]) => `<div class="eng-safety-item"><b>${esc(t)}</b><span>${esc(d)}</span></div>`).join('');
  $('engPrinciples').innerHTML = D.FIRST_PRINCIPLES.map(c => `
    <article class="eng-concept">
      <div class="eng-concept-head"><h4>${esc(c.title)}</h4><span class="eng-tag b">${esc(c.tag)}</span></div>
      <div class="eng-formula">${esc(c.formula)}</div>
      <p>${esc(c.body)}</p>
      <div class="eng-ex">${esc(c.example)}</div>
    </article>`).join('');

  // ---------- Interactive Flight Controls Simulator ----------
  function drawControls() {
    const roll = Number($('engRoll').value);     // -100..+100 (right positive)
    const pitch = Number($('engPitch').value);   // -100..+100 (pull nose up positive)
    const yaw = Number($('engYaw').value);       // -100..+100 (right pedal positive)
    const flap = Number($('engFlap').value);     // 0..40
    $('engRollV').textContent = `${Math.round(roll * 0.22)}°`;
    $('engPitchV').textContent = `${Math.round(pitch * 0.25)}°`;
    $('engYawV').textContent = `${Math.round(yaw * 0.25)}°`;
    $('engFlapV').textContent = `${flap}°`;

    const svg = $('engCtrlSvg'); svg.innerHTML = '';
    // Outline planform
    svg.appendChild(el('path', { d: 'M210,36 L250,36 L254,195 L240,262 L220,262 L206,195 Z', fill: '#28282a', stroke: '#727275', 'stroke-width': 2 })); // fuselage
    svg.appendChild(el('rect', { x: 26, y: 108, width: 408, height: 58, rx: 12, fill: '#232325', stroke: '#c7c7ca', 'stroke-width': 2 })); // wing
    svg.appendChild(el('rect', { x: 150, y: 238, width: 160, height: 28, rx: 6, fill: '#252527', stroke: '#c7c7ca', 'stroke-width': 1.8 })); // h-stab
    // Cables running inside fuselage
    svg.appendChild(el('path', { d: 'M222,74 L222,250 M238,74 L238,250 M230,136 L68,158 M230,136 L392,158', fill: 'none', stroke: '#34d399', 'stroke-width': 1.8, 'stroke-dasharray': '5 3', opacity: 0.75 }));
    // Flaps (inboard)
    const fCol = flap > 0 ? '#f1ab15' : '#535356';
    svg.appendChild(el('rect', { x: 124, y: 158, width: 82, height: 10 + flap * 0.3, rx: 2, fill: fCol, stroke: '#000' }));
    svg.appendChild(el('rect', { x: 254, y: 158, width: 82, height: 10 + flap * 0.3, rx: 2, fill: fCol, stroke: '#000' }));
    // Ailerons (roll < 0 = bank LEFT => LEFT aileron UP (blue), RIGHT aileron DOWN (amber))
    const laCol = roll < -10 ? '#c7c7ca' : roll > 10 ? '#d9961a' : '#535356';
    const raCol = roll > 10 ? '#c7c7ca' : roll < -10 ? '#d9961a' : '#535356';
    const laDy = roll * 0.08, raDy = -roll * 0.08;
    svg.appendChild(el('rect', { x: 34, y: 158 + laDy, width: 84, height: 12, rx: 2, fill: laCol, stroke: '#fff', 'stroke-width': 0.8 }));
    svg.appendChild(el('rect', { x: 342, y: 158 + raDy, width: 84, height: 12, rx: 2, fill: raCol, stroke: '#fff', 'stroke-width': 0.8 }));
    // Elevator
    const elCol = pitch > 10 ? '#c7c7ca' : pitch < -10 ? '#d9961a' : '#535356';
    svg.appendChild(el('rect', { x: 154, y: 260 + pitch * 0.08, width: 152, height: 11, rx: 2, fill: elCol, stroke: '#fff', 'stroke-width': 0.8 }));
    // Rudder (swings L/R)
    const rAng = yaw * 0.25;
    const rud = el('line', { x1: 230, y1: 242, x2: 230, y2: 286, stroke: Math.abs(yaw) > 10 ? '#f1ab15' : '#a1a1a4', 'stroke-width': 7, 'stroke-linecap': 'round', transform: `rotate(${-rAng} 230 242)` });
    svg.appendChild(rud);
    // Nosewheel (steers with rudder)
    svg.appendChild(el('line', { x1: 230, y1: 30, x2: 230, y2: 52, stroke: '#d9961a', 'stroke-width': 6, 'stroke-linecap': 'round', transform: `rotate(${rAng * 0.8} 230 41)` }));
    // Labels
    svg.appendChild(el('text', { x: 76, y: 186, fill: '#e1e1e4', 'font-size': 10, 'text-anchor': 'middle' }, roll < -10 ? 'L AIL UP' : roll > 10 ? 'L AIL DN' : 'L AIL'));
    svg.appendChild(el('text', { x: 384, y: 186, fill: '#e1e1e4', 'font-size': 10, 'text-anchor': 'middle' }, roll > 10 ? 'R AIL UP' : roll < -10 ? 'R AIL DN' : 'R AIL'));
    svg.appendChild(el('text', { x: 230, y: 294, fill: '#f1ab15', 'font-size': 10, 'text-anchor': 'middle' }, 'RUDDER'));

    const acts = [];
    if (roll < -10) acts.push('Banking LEFT (left aileron UP lowers lift on left wing)');
    else if (roll > 10) acts.push('Banking RIGHT (right aileron UP lowers lift on right wing)');
    if (pitch > 10) acts.push('Nose UP (elevator UP pushes tail down)');
    else if (pitch < -10) acts.push('Nose DOWN (elevator DOWN lifts tail)');
    if (yaw > 10) acts.push('Yaw RIGHT (right pedal pulls rudder right)');
    else if (yaw < -10) acts.push('Yaw LEFT (left pedal pulls rudder left)');
    if (flap > 0) acts.push(`Flaps ${flap}° (more lift & drag for approach)`);
    $('engCtrlReadout').innerHTML = acts.length ? `<b>Aircraft response:</b> ${acts.join(' · ')}` : '<b>Neutral / Wings level:</b> move any slider to test cable & surface rigging.';
  }
  ['engRoll', 'engPitch', 'engYaw', 'engFlap'].forEach(id => $(id).addEventListener('input', drawControls));
  $('engCtrlReset').onclick = () => { $('engRoll').value = 0; $('engPitch').value = 0; $('engYaw').value = 0; $('engFlap').value = 0; drawControls(); };
  drawControls();

  // ---------- Animated Piston Cutaway ----------
  const pSvg = $('engPistonSvg');
  let pCycle = '4t', pAngle = 0, pPlaying = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const CX = 180, CY = 250, CR = 38, ROD = 94, PW = 86, PH = 34, CT = 88;
  pSvg.appendChild(el('rect', { x: 118, y: 186, width: 124, height: 120, rx: 52, fill: '#19191b', stroke: '#545457', 'stroke-width': 3 }));
  pSvg.appendChild(el('rect', { x: 132, y: CT, width: 96, height: 122, fill: '#0e0e10', stroke: '#5f5f62', 'stroke-width': 4 }));
  for (let i = 0; i < 6; i++) {
    pSvg.appendChild(el('rect', { x: 110, y: CT + 6 + i * 16, width: 22, height: 5, rx: 2, fill: '#444447' }));
    pSvg.appendChild(el('rect', { x: 228, y: CT + 6 + i * 16, width: 22, height: 5, rx: 2, fill: '#444447' }));
  }
  pSvg.appendChild(el('path', { d: 'M110,88 L110,66 Q180,50 250,66 L250,88 Z', fill: '#313134', stroke: '#79797c', 'stroke-width': 2 }));
  const pInP = el('path', { d: 'M46,66 L142,66 L154,88 L132,88 L124,78 L46,78 Z', fill: '#232325', stroke: '#c7c7ca', 'stroke-width': 1.5 });
  const pExP = el('path', { d: 'M314,66 L218,66 L206,88 L228,88 L236,78 L314,78 Z', fill: '#2c1914', stroke: '#d9961a', 'stroke-width': 1.5 });
  const p2E = el('rect', { x: 224, y: 152, width: 42, height: 18, rx: 3, fill: '#2c1914', stroke: '#d9961a', 'stroke-width': 1.5 });
  const p2T = el('path', { d: 'M122,226 C100,205 100,175 135,168 L135,180 C114,185 114,205 134,224 Z', fill: '#232325', stroke: '#c7c7ca', 'stroke-width': 1.5 });
  const pGas = el('rect', { x: 136, y: CT + 2, width: 88, height: 40, fill: '#c7c7ca', opacity: 0.4 });
  const pInV = el('g'); pInV.appendChild(el('rect', { x: 147, y: 50, width: 4, height: 40, fill: '#a1a1a4' })); pInV.appendChild(el('rect', { x: 138, y: 88, width: 22, height: 4, rx: 1, fill: '#c7c7ca' }));
  const pExV = el('g'); pExV.appendChild(el('rect', { x: 209, y: 50, width: 4, height: 40, fill: '#a1a1a4' })); pExV.appendChild(el('rect', { x: 200, y: 88, width: 22, height: 4, rx: 1, fill: '#f3c662' }));
  const pPlug = el('g'); pPlug.appendChild(el('rect', { x: 175, y: 36, width: 10, height: 34, rx: 2, fill: '#e7e7ea', stroke: '#717174' }));
  const pSpark = el('circle', { cx: 180, cy: 90, r: 10, fill: '#fde047', opacity: 0 });
  const pCrankG = el('g');
  pCrankG.appendChild(el('circle', { cx: 0, cy: 0, r: 46, fill: '#28282a', stroke: '#67676a', 'stroke-width': 2 }));
  pCrankG.appendChild(el('path', { d: 'M-30,10 A34,34 0 1,0 30,10 Z', fill: '#535356' }));
  pCrankG.appendChild(el('circle', { cx: 0, cy: -CR, r: 8, fill: '#f1ab15', stroke: '#000', 'stroke-width': 1.5 }));
  pCrankG.appendChild(el('circle', { cx: 0, cy: 0, r: 7, fill: '#d3d3d6', stroke: '#000', 'stroke-width': 1.5 }));
  const pRod = el('line', { stroke: '#d4d4d7', 'stroke-width': 11, 'stroke-linecap': 'round' });
  const pPiston = el('g');
  pPiston.appendChild(el('rect', { x: -PW / 2, y: 0, width: PW, height: PH, rx: 3, fill: '#d3d3d6', stroke: '#535356', 'stroke-width': 2 }));
  pPiston.appendChild(el('line', { x1: -PW / 2, y1: 6, x2: PW / 2, y2: 6, stroke: '#28282a', 'stroke-width': 2.5 }));
  pPiston.appendChild(el('circle', { cx: 0, cy: 20, r: 6, fill: '#f1ab15', stroke: '#111', 'stroke-width': 1.5 }));
  [pInP, pExP, p2E, p2T, pGas, pInV, pExV, pPlug, pSpark, pCrankG, pRod, pPiston].forEach(n => pSvg.appendChild(n));

  function updatePiston() {
    const a4 = ((pAngle % 720) + 720) % 720;
    const th = (a4 % 360) * Math.PI / 180;
    const px = CX + CR * Math.sin(th), py = CY - CR * Math.cos(th);
    const wy = py - Math.sqrt(Math.max(1, ROD * ROD - (px - CX) ** 2));
    const cy = wy - 20;
    pCrankG.setAttribute('transform', `translate(${CX},${CY}) rotate(${a4 % 360})`);
    pRod.setAttribute('x1', px); pRod.setAttribute('y1', py); pRod.setAttribute('x2', CX); pRod.setAttribute('y2', wy);
    pPiston.setAttribute('transform', `translate(${CX},${cy})`);
    pGas.setAttribute('height', Math.max(4, cy - CT - 2));
    const is4 = pCycle === '4t';
    pInP.style.display = pExP.style.display = pInV.style.display = pExV.style.display = is4 ? '' : 'none';
    p2E.style.display = p2T.style.display = is4 ? 'none' : '';
    let phase = '', desc = '', col = '#c7c7ca', op = 0.35, sp = 0;
    if (is4) {
      if (a4 < 180) { phase = '1 · Intake'; col = '#c7c7ca'; desc = 'Intake valve opens; fresh air + fuel pulled in as piston descends.'; pInV.setAttribute('transform', `translate(0,${Math.sin(a4 * Math.PI / 180) * 11})`); pExV.setAttribute('transform', 'translate(0,0)'); }
      else if (a4 < 360) { phase = '2 · Compression'; col = '#facc15'; op = 0.65; if (a4 > 342) sp = 1; desc = 'Both valves shut; mixture squeezed hard — dual spark plugs fire just before TDC!'; pInV.setAttribute('transform', 'translate(0,0)'); pExV.setAttribute('transform', 'translate(0,0)'); }
      else if (a4 < 540) { phase = '3 · Power!'; col = '#f97316'; op = 0.85; if (a4 < 380) sp = 0.8; desc = 'Expanding gas drives the piston & propeller shaft — the ONLY stroke making power.'; }
      else { phase = '4 · Exhaust'; col = '#a1a1a4'; desc = 'Exhaust valve opens; piston shoves spent gases out to the headers.'; pExV.setAttribute('transform', `translate(0,${Math.sin((a4 - 540) * Math.PI / 180) * 11})`); }
    } else {
      const a2 = a4 % 360;
      if (a2 < 120) { phase = pCycle === 'diesel' ? '1 · Power (Jet-A / Diesel)' : '1 · Power'; col = '#f97316'; op = 0.8; desc = 'Expanding flame pushes piston down while compressing fresh air beneath.'; }
      else if (a2 < 240) { phase = '2 · Scavenge / Transfer'; col = '#c7c7ca'; desc = 'Exhaust & transfer ports open, flushing smoke out with fresh air.'; }
      else { phase = '3 · Compression'; col = '#facc15'; op = 0.65; if (a2 > 344) sp = 1; desc = pCycle === 'diesel' ? 'High compression ignites Jet-A fuel cleanly — zero spark plugs needed!' : 'Squeezing fresh charge above while drawing new mix below.'; }
    }
    pGas.setAttribute('fill', col); pGas.setAttribute('opacity', op); pSpark.setAttribute('opacity', sp);
    $('engPPhase').textContent = phase; $('engPAngle').textContent = `${Math.round(is4 ? a4 : a4 % 360)}°`; $('engPDesc').textContent = desc; $('engPAngleSlider').value = Math.round(a4);
  }
  document.querySelectorAll('[data-pcycle]').forEach(b => b.onclick = () => { pCycle = b.dataset.pcycle; document.querySelectorAll('[data-pcycle]').forEach(x => x.setAttribute('aria-pressed', x === b)); updatePiston(); });
  $('engPPlay').onclick = () => { pPlaying = !pPlaying; $('engPPlay').textContent = pPlaying ? 'Pause' : 'Play'; };
  document.querySelectorAll('[data-pstep]').forEach(b => b.onclick = () => { pPlaying = false; $('engPPlay').textContent = 'Play'; const s = +b.dataset.pstep; pAngle = pCycle === '4t' ? s * 180 + 45 : [180, 300, 25, 155][s]; updatePiston(); });
  $('engPAngleSlider').oninput = e => { pPlaying = false; $('engPPlay').textContent = 'Play'; pAngle = +e.target.value; updatePiston(); };

  // ---------- Wing Lift & Stall Diagram ----------
  function drawWing() {
    const aoa = Number($('engAoa').value), flap = Number($('engWFlap').value);
    $('engAoaV').textContent = `${aoa}°`; $('engWFlapV').textContent = `${flap}°`; $('engAoaBadge').textContent = `α = ${aoa}°`;
    const stallAoa = 16 - flap * 0.05;
    const stalled = aoa > stallAoa;
    const cl = stalled ? 0.85 : Math.max(0.05, 0.25 + aoa * 0.088 + flap * 0.022);
    const s = $('engWingSvg'); s.innerHTML = '';
    // Airflow streamlines
    for (let i = 0; i < 6; i++) {
      const y = 62 + i * 28;
      s.appendChild(el('path', { d: `M15,${y} Q200,${y - (stalled && i < 3 ? 28 : cl * 18)} 405,${y + (stalled ? 10 : -2)}`, fill: 'none', stroke: stalled && i < 3 ? '#fb7185' : '#c7c7ca', 'stroke-width': 1.5, opacity: 0.55, 'stroke-dasharray': stalled && i < 3 ? '6 5' : '' }));
    }
    // Airfoil + hinged flap
    const g = el('g', { transform: `translate(205,140) rotate(${aoa})` });
    g.appendChild(el('path', { d: 'M-92,0 C-74,-28 24,-22 72,0 C24,10 -65,14 -92,0 Z', fill: stalled ? '#7f1d1d' : '#f1ab15', stroke: '#fff', 'stroke-width': 1.5 }));
    g.appendChild(el('path', { d: 'M70,0 L108,0 L106,7 L68,5 Z', fill: '#c7c7ca', stroke: '#fff', 'stroke-width': 1, transform: `rotate(${flap} 70 0)` }));
    s.appendChild(g);
    // Lift & Drag vectors
    const lLen = clamp(cl * 52, 10, 100);
    s.appendChild(el('line', { x1: 205, y1: 140, x2: 205, y2: 140 - lLen, stroke: stalled ? '#fda4af' : '#34d399', 'stroke-width': 4 }));
    s.appendChild(el('text', { x: 214, y: 140 - lLen + 10, fill: stalled ? '#fda4af' : '#6ee7b7', 'font-size': 12, 'font-weight': 700 }, `LIFT`));
    const dLen = clamp(16 + (stalled ? 80 : cl * cl * 18 + flap * 0.8), 16, 110);
    s.appendChild(el('line', { x1: 205, y1: 140, x2: 205 + dLen, y2: 140, stroke: '#d9961a', 'stroke-width': 3.5 }));
    s.appendChild(el('text', { x: 205 + dLen - 4, y: 158, fill: '#f3c662', 'font-size': 11, 'text-anchor': 'end' }, 'DRAG'));

    const st = $('engWingState');
    if (stalled) { st.className = 'eng-note-box'; st.innerHTML = `<b>Stalled.</b> Past about ${stallAoa.toFixed(0)}° the air no longer follows the top of the wing. Lower the nose first: that brings the lift back.`; }
    else { st.className = 'eng-done-box'; st.innerHTML = `<b>Flying.</b> Lift coefficient about ${cl.toFixed(2)}. Flaps give more lift at the same angle, so the airplane can land slower.`; }
  }
  $('engAoa').oninput = drawWing; $('engWFlap').oninput = drawWing; drawWing();

  // Energy bars
  const maxE = Math.max(...D.ENERGY_SOURCES.map(x => x.raw * x.eff));
  $('engEnergyBars').innerHTML = D.ENERGY_SOURCES.map(x => {
    const v = x.raw * x.eff;
    return `<div class="eng-bar-row"><div class="eng-bar-top"><b>${esc(x.name)}</b><span class="eng-mono">${v.toFixed(2)} MJ/kg (${Math.round(x.eff * 100)}% eff.)</span></div><div class="eng-bar-track"><div class="eng-bar-fill" style="width:${Math.max(2, (v / maxE) * 100)}%;background:${x.color}"></div></div></div>`;
  }).join('');

  // Safe badge helper
  const safeBadge = (s, n = '✕ Never', b = '⚠ Ground only', g = '✓ Used') => s === 'good'
    ? `<span class="eng-safe good">${g}</span>`
    : s === 'bench' ? `<span class="eng-safe bench">${b}</span>` : `<span class="eng-safe never">${n}</span>`;

  // Powerplants table
  $('engPowerTable').innerHTML = `<thead><tr><th>Engine Family</th><th>Power</th><th>Fuel</th><th>Eff.</th><th>In Addis</th><th>Viability</th><th>Notes</th></tr></thead><tbody>${
    D.POWERPLANTS.map(p => `<tr><td><b>${esc(p.name)}</b></td><td class="eng-mono">${esc(p.hp)}</td><td>${esc(p.fuel)}</td><td class="eng-mono">${esc(p.eff)}</td><td>${esc(p.alt)}</td><td>${safeBadge(p.safe, '✕ Extreme', '⚠ Advanced', '✓ Proven')}</td><td>${esc(p.note)}</td></tr>`).join('')
  }</tbody>`;

  // Animation tick
  let lastT = performance.now();
  const loop = now => {
    const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    if (!document.hidden && pPlaying && pSvg.getBoundingClientRect().height) { pAngle = (pAngle + 80 * dt) % 720; updatePiston(); }
    requestAnimationFrame(loop);
  };
  $('engPPlay').textContent = pPlaying ? 'Pause' : 'Play'; updatePiston(); requestAnimationFrame(loop);

  // ---------- Part-by-Part Encyclopedia ----------
  let partFam = 'all', partQ = '';
  const FAM = { fuselage: 'Fuselage', wing: 'Wing', tail: 'Tail', controls: 'Controls', gear: 'Gear', engine: 'Engine', fuel: 'Fuel', elec: 'Avionics', safety: 'Safety' };
  D.FAM = FAM;   // parts-view.js shows the same names
  const FTAG = { fuselage: 'y', wing: 'b', tail: 'p', controls: 'g', gear: 'o', engine: 'r', fuel: 'y', elec: 'b', safety: 'g' };
  $('engPartBar').innerHTML = `
    <div class="seg" role="group" aria-label="Filter system">
      <button class="seg-btn" type="button" data-pfam="all" aria-pressed="true">All (${D.PARTS.length})</button>
      ${Object.entries(FAM).map(([k, l]) => `<button class="seg-btn" type="button" data-pfam="${k}" aria-pressed="false">${l}</button>`).join('')}
    </div>
    <input class="eng-search" id="engPartSearch" type="search" placeholder="Search any part, e.g. spar, firewall, magneto…">
    <span class="spacer"></span>
    <button class="btn sm" type="button" id="engPartsToggle">Expand all</button>`;

  function renderParts(autoOpen = false) {
    const q = partQ.trim().toLowerCase();
    const list = D.PARTS.filter(p => (partFam === 'all' || p.fam === partFam) && (!q || (p.name + ' ' + p.role + ' ' + p.sub + ' ' + p.fail + ' ' + p.fly).toLowerCase().includes(q)));
    $('engPartCount').textContent = `${list.length} / ${D.PARTS.length}`;
    $('engPartsGrid').innerHTML = list.map((p, i) => `
      <details class="eng-part"${(autoOpen && i < 2) || (q && i < 3) ? ' open' : ''}>
        <summary><span class="eng-tag ${FTAG[p.fam]}">${FAM[p.fam]}</span><span>${esc(p.name)}</span></summary>
        <div class="eng-part-body">
          <dl class="eng-kv"><dt>Job</dt><dd>${esc(p.role)}</dd><dt>Loads</dt><dd>${esc(p.stress)}</dd><dt>Limits</dt><dd class="eng-mono" style="font-size:11.6px">${esc(p.tol)}</dd></dl>
          <dl class="eng-kv warn"><dt>Breaks first</dt><dd>${esc(p.fail)}</dd></dl>
          <dl class="eng-kv"><dt>Real build</dt><dd>${esc(p.sub)}</dd></dl>
          <dl class="eng-kv fly"><dt>Flight rule</dt><dd>${esc(p.fly)}</dd></dl>
        </div>
      </details>`).join('') || '<p class="hint">No parts match that filter.</p>';
  }
  $('engPartBar').querySelectorAll('[data-pfam]').forEach(b => b.onclick = () => {
    partFam = b.dataset.pfam;
    $('engPartBar').querySelectorAll('[data-pfam]').forEach(x => x.setAttribute('aria-pressed', x === b));
    renderParts();
  });
  $('engPartSearch').oninput = e => { partQ = e.target.value; renderParts(); };
  $('engPartsToggle').onclick = () => {
    const boxes = [...document.querySelectorAll('.eng-part')]; const any = boxes.some(d => d.open);
    boxes.forEach(d => d.open = !any); $('engPartsToggle').textContent = any ? 'Expand all' : 'Collapse all';
  };
  renderParts();

  // ---------- 6-Stage Build Guide ----------
  let activeStage = 's1';
  $('engStageTabs').innerHTML = `<div class="seg" role="group" aria-label="Build stage">${D.STAGES.map((s, i) =>
    `<button class="seg-btn" type="button" data-stage="${s.id}" aria-pressed="${s.id === activeStage}">${i + 1} · ${esc(s.badge.split(' · ')[1])}</button>`).join('')}</div>`;
  function renderStage() {
    const s = D.STAGES.find(x => x.id === activeStage) || D.STAGES[0];
    $('engStageView').innerHTML = `
      <div class="eng-stage-panel">
        <div class="eng-stage-head">
          <div><div class="eng-hero-badges" style="margin:0 0 4px"><span class="eng-tag y">${esc(s.badge)}</span><span class="eng-tag b">${esc(s.level)}</span></div><h4>${esc(s.title)}</h4><p>${esc(s.goal)}</p></div>
          <span class="eng-tag g">${esc(s.canFly)}</span>
        </div>
        <div><h4 class="proj-h4" style="margin-bottom:6px">Materials &amp; tools needed</h4><ul class="eng-mat-list">${s.materials.map(m => `<li>${esc(m)}</li>`).join('')}</ul></div>
        <ol class="eng-steps">${s.steps.map(([t, d]) => `<li class="eng-step"><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join('')}</ol>
        <div class="eng-done-box"><b>Done when:</b> ${esc(s.done)}</div>
        <div class="eng-note-box"><b>Critical note:</b> ${esc(s.note)}</div>
      </div>`;
  }
  $('engStageTabs').querySelectorAll('[data-stage]').forEach(b => b.onclick = () => {
    activeStage = b.dataset.stage;
    $('engStageTabs').querySelectorAll('[data-stage]').forEach(x => x.setAttribute('aria-pressed', x === b));
    renderStage();
  });
  renderStage();

  // ---------- Substitution Matrix ----------
  let subCat = 'all', subSafe = 'all';
  $('engSubBar').innerHTML = `
    <div class="seg" role="group" aria-label="Subsystem">${[['all', 'All'], ['airframe', 'Airframe'], ['controls', 'Controls & Gear'], ['engine', 'Engine & Fuel'], ['elec', 'Avionics'], ['safety', 'Safety']].map(([k, l]) => `<button class="seg-btn" type="button" data-scat="${k}" aria-pressed="${k === 'all'}">${l}</button>`).join('')}</div>
    <div class="seg" role="group" aria-label="Verdict">${[['all', 'Any'], ['good', '✓ Used'], ['bench', '⚠ Ground only'], ['never', '✕ Never']].map(([k, l]) => `<button class="seg-btn" type="button" data-ssafe="${k}" aria-pressed="${k === 'all'}">${l}</button>`).join('')}</div>`;
  function renderSubs() {
    const list = D.SUBS.filter(r => (subCat === 'all' || r.cat === subCat) && (subSafe === 'all' || r.safe === subSafe));
    $('engSubCount').textContent = `${list.length} / ${D.SUBS.length}`;
    $('engSubTable').innerHTML = `<thead><tr><th>Part</th><th>Material / Option</th><th>Source</th><th>Verdict</th><th>Why</th></tr></thead><tbody>${
      list.map(r => `<tr><td><b>${esc(r.part)}</b></td><td>${esc(r.sub)}</td><td>${esc(r.src)}</td><td>${safeBadge(r.safe)}</td><td>${esc(r.why)}</td></tr>`).join('')
    }</tbody>`;
  }
  $('engSubBar').querySelectorAll('[data-scat]').forEach(b => b.onclick = () => { subCat = b.dataset.scat; $('engSubBar').querySelectorAll('[data-scat]').forEach(x => x.setAttribute('aria-pressed', x === b)); renderSubs(); });
  $('engSubBar').querySelectorAll('[data-ssafe]').forEach(b => b.onclick = () => { subSafe = b.dataset.ssafe; $('engSubBar').querySelectorAll('[data-ssafe]').forEach(x => x.setAttribute('aria-pressed', x === b)); renderSubs(); });
  renderSubs();

  // ---------- Calculators: Cessna 172S handbook (sections 2, 5 and 6, edition of 1998) ----------
  const out = (l, v, c = '') => `<div class="eng-out ${c}"><small>${l}</small><b>${v}</b></div>`;
  const LB = 0.45359237, FT = 0.3048, IN = 0.0254, num = id => Math.max(0, +$(id).value || 0);
  const C172 = {
    empty: [1642, 62.6],                                       // sample airplane: pounds, moment / 1000
    arm: { front: 37, rear: 73, bag: 95, fuel: 48 },           // inches behind the firewall
    max: 2550, aft: 47.3,
    fwd: lb => lb <= 1950 ? 35 : 35 + 6 * (lb - 1950) / 600,
    // rows: 0 to 8,000 ft; columns 0, 10, 20, 30, 40 °C
    roll: [[860, 925, 995, 1070, 1150], [940, 1010, 1090, 1170, 1260], [1025, 1110, 1195, 1285, 1380], [1125, 1215, 1310, 1410, 1515], [1235, 1335, 1440, 1550, 1660], [1355, 1465, 1585, 1705, 1825], [1495, 1615, 1745, 1875, 2010], [1645, 1785, 1920, 2065, 2215], [1820, 1970, 2120, 2280, 2450]],
    clear: [[1465, 1575, 1690, 1810, 1945], [1600, 1720, 1850, 1990, 2135], [1755, 1890, 2035, 2190, 2355], [1925, 2080, 2240, 2420, 2605], [2120, 2295, 2480, 2685, 2880], [2345, 2545, 2755, 2975, 3205], [2605, 2830, 3075, 3320, 3585], [2910, 3170, 3440, 3730, 4045], [3265, 3575, 3880, 4225, 4615]],
    climb: [[785, 710, 645], [695, 625, 560], [620, 555, 495], [515, 450, 390], [405, 345, 285]],   // every 2,000 ft; 0, 20, 40 °C
  };
  const table = (T, y, x) => {                                 // between the four nearest values
    const i = clamp(Math.floor(y), 0, T.length - 2), j = clamp(Math.floor(x), 0, T[0].length - 2), v = clamp(y - i, 0, 1), u = clamp(x - j, 0, 1);
    return (T[i][j] * (1 - u) + T[i][j + 1] * u) * (1 - v) + (T[i + 1][j] * (1 - u) + T[i + 1][j + 1] * u) * v;
  };
  const perf = (m, c) => { const k = m / FT / 1000, t = clamp(c, 0, 40); return { roll: table(C172.roll, k, t / 10) * FT, clear: table(C172.clear, k, t / 10) * FT, climb: table(C172.climb, k / 2, t / 20) }; };

  function balance(front, rear, bag, fuelL) {                  // kg and liters in, pounds and inches out
    const A = C172.arm, items = [C172.empty, ...[[front / LB, A.front], [rear / LB, A.rear], [bag / LB, A.bag]].map(([w, a]) => [w, w * a / 1000])];
    const sum = (list) => list.reduce(([w, m], [b, n]) => [w + b, m + n], [0, 0]), fuel = fuelL / 3.785412 * 6;
    const point = ([w, m]) => ({ lb: w, cg: m * 1000 / w }), dry = point(sum(items)), full = point(sum([...items, [fuel, fuel * A.fuel / 1000]]));
    const ok = p => p.cg >= C172.fwd(p.lb) && p.cg <= C172.aft;
    return { dry, full, okW: full.lb <= C172.max + 0.5, okFull: ok(full), okDry: ok(dry) };
  }
  function calcWb() {
    const bag = num('wbBag'), b = balance(num('wbFront'), num('wbRear'), bag, Math.min(200, num('wbFuel'))), good = b.okW && b.okFull && b.okDry && bag <= 54.5;
    const why = !b.okW ? `Too heavy by ${Math.round((b.full.lb - C172.max) * LB)} kg` : bag > 54.5 ? 'Too much baggage' : !b.okFull || !b.okDry ? ((b.okFull ? b.dry : b.full).cg > C172.aft ? 'Too tail-heavy' : 'Too nose-heavy') : 'Inside the limits';
    $('wbOut').innerHTML = [out('Result', why, good ? 'good' : 'warn'), out('Takeoff weight', `${Math.round(b.full.lb * LB)} / ${Math.round(C172.max * LB)} kg`, b.okW ? '' : 'warn'),
      out('Balance point', `${(b.full.cg * IN).toFixed(2)} m`, b.okFull ? '' : 'warn'), out('With empty tanks', `${(b.dry.cg * IN).toFixed(2)} m`, b.okDry ? '' : 'warn')].join('');
    const s = $('wbSvg'); s.innerHTML = '';
    const X = cg => 44 + (cg - 33) / 17 * 262, Y = lb => 134 - (lb - 1500) / 1250 * 118, P = (cg, lb) => `${X(clamp(cg, 33, 50)).toFixed(1)},${Y(clamp(lb, 1500, 2750)).toFixed(1)}`;
    s.appendChild(el('polygon', { points: [P(35, 1500), P(35, 1950), P(41, 2550), P(47.3, 2550), P(47.3, 1500)].join(' '), fill: 'rgba(241,171,21,.12)', stroke: '#f1ab15', 'stroke-width': 2 }));
    s.appendChild(el('text', { x: X(43), y: Y(1720), fill: '#f1ab15', 'font-size': 10, 'text-anchor': 'middle' }, 'ALLOWED'));
    const [ax, ay] = P(b.dry.cg, b.dry.lb).split(','), [bx, by] = P(b.full.cg, b.full.lb).split(',');
    s.appendChild(el('line', { x1: ax, y1: ay, x2: bx, y2: by, stroke: '#fff', 'stroke-width': 1.5, 'stroke-dasharray': '3 3' }));
    s.appendChild(el('circle', { cx: ax, cy: ay, r: 4, fill: '#111', stroke: b.okDry ? '#fff' : '#fb7185', 'stroke-width': 2 }));
    s.appendChild(el('circle', { cx: bx, cy: by, r: 6, fill: good ? '#fff' : '#fb7185', stroke: '#000', 'stroke-width': 1.5 }));
    for (const [x, t, a] of [[44, '← nose-heavy', 'start'], [306, 'tail-heavy →', 'end']]) s.appendChild(el('text', { x, y: 152, fill: '#adadb0', 'font-size': 10, 'text-anchor': a }, t));
    for (const kg of [800, 1000, 1157]) s.appendChild(el('text', { x: 38, y: Y(kg / LB) + 3, fill: '#adadb0', 'font-size': 9, 'text-anchor': 'end' }, `${kg} kg`));
    s.appendChild(el('text', { x: 175, y: 166, fill: '#adadb0', 'font-size': 9, 'text-anchor': 'middle' }, 'filled dot: takeoff · ring: tanks empty'));
  }
  ['wbFront', 'wbRear', 'wbBag', 'wbFuel'].forEach(id => $(id).addEventListener('input', calcWb));

  function calcDa() {
    const alt = clamp(num('daAlt'), 0, 2438), temp = clamp(num('daTemp'), 0, 40), p = perf(alt, temp), sea = perf(0, 20), { rho, daM } = airAt(alt, temp), x = p.roll / sea.roll;
    $('daOut').innerHTML = [
      out('Roll until it lifts off', `${Math.round(p.roll)} m`, x > 1.5 ? 'warn' : ''), out('Compared with sea level, 20 °C', `${x.toFixed(1)} ×`, x > 1.5 ? 'warn' : ''),
      out('To clear a 15 m obstacle', `${Math.round(p.clear)} m`), out('Climb', `${Math.round(p.climb / 10) * 10} ft/min (${Math.round(p.climb / sea.climb * 100)} %)`, p.climb < 450 ? 'warn' : ''),
      out('The air feels like', `${(Math.round(daM / 10) * 10).toLocaleString('en-US')} m high`), out('Air density', `${Math.round(rho / 1.225 * 100)} % of sea level`),
    ].join('');
    document.querySelectorAll('[data-da]').forEach(b => { const [a, t] = b.dataset.da.split(','); b.classList.toggle('primary', +a === alt && +t === temp); });
  }
  ['daAlt', 'daTemp'].forEach(id => $(id).addEventListener('input', calcDa));
  document.querySelectorAll('[data-da]').forEach(b => { b.onclick = () => { [$('daAlt').value, $('daTemp').value] = b.dataset.da.split(','); calcDa(); }; });

  function calcWl() {
    const m = clamp(num('wlMass'), 500, 1157), bank = clamp(num('wlBank'), 0, 75), n = 1 / Math.cos(bank * Math.PI / 180), v = 53 * Math.sqrt(m / 1156.7) * Math.sqrt(n), over = n > 3.8;
    $('wlBankV').textContent = `${bank}°`;
    $('wlOut').innerHTML = [out('Load', `${n.toFixed(2)} g`, over ? 'warn' : ''), out('The wings hold up', `${Math.round(m * n).toLocaleString('en-US')} kg`),
      out('Stalls at (flaps up)', `${Math.round(v)} kt · ${Math.round(v * 1.852)} km/h`, n >= 2 ? 'warn' : ''), out('Limit of this airplane', over ? '3.8 g: too much' : '3.8 g', over ? 'warn' : '')].join('');
  }
  ['wlMass', 'wlBank'].forEach(id => $(id).addEventListener('input', calcWl));
  window.__labCalc = { balance, perf };

  // ---------- Clearances & Troubleshooting ----------
  $('engClearTable').innerHTML = `<thead><tr><th>Standard / Limit</th><th>Target Value</th><th>Why It Matters</th></tr></thead><tbody>${
    D.CLEARANCES.map(([a, b, c]) => `<tr><td><b>${esc(a)}</b></td><td class="eng-mono" style="color:var(--y)">${esc(b)}</td><td>${esc(c)}</td></tr>`).join('')
  }</tbody>`;

  let trCat = 'all';
  $('engTroubleBar').innerHTML = `<div class="seg" role="group" aria-label="Filter emergencies">${[['all', 'All'], ['structure', 'Structure'], ['controls', 'Controls'], ['engine', 'Engine'], ['elec', 'Electrical'], ['safety', 'Safety']].map(([k, l]) => `<button class="seg-btn" type="button" data-tcat="${k}" aria-pressed="${k === 'all'}">${l}</button>`).join('')}</div>`;
  function renderTrouble() {
    const list = D.TROUBLE.filter(r => trCat === 'all' || r.cat === trCat);
    $('engTroubleCount').textContent = `${list.length}`;
    $('engTroubleTable').innerHTML = `<thead><tr><th>Symptom / Warning</th><th>Likely Cause</th><th>Action / Fix</th></tr></thead><tbody>${
      list.map(r => `<tr><td><b>${esc(r.sym)}</b></td><td>${esc(r.cause)}</td><td>${esc(r.fix)}</td></tr>`).join('')
    }</tbody>`;
  }
  $('engTroubleBar').querySelectorAll('[data-tcat]').forEach(b => b.onclick = () => { trCat = b.dataset.tcat; $('engTroubleBar').querySelectorAll('[data-tcat]').forEach(x => x.setAttribute('aria-pressed', x === b)); renderTrouble(); });

  // ---------- Animated System Flow Simulators (Fuel, Electrical, Pitot-Static) ----------
  let fuelSel = 'both', boostOn = true;
  function drawFuel() {
    const s = $('engFuelSvg'); if (!s) return; s.innerHTML = '';
    const lOn = (fuelSel === 'both' || fuelSel === 'left');
    const rOn = (fuelSel === 'both' || fuelSel === 'right');
    const engOn = (lOn || rOn);
    // Wing tanks
    s.appendChild(el('rect', { x: 24, y: 18, width: 112, height: 34, rx: 6, fill: lOn ? '#713f12' : '#28282a', stroke: '#f1ab15', 'stroke-width': 2 }));
    s.appendChild(el('text', { x: 80, y: 39, fill: '#fff', 'font-size': 11, 'font-weight': 700, 'text-anchor': 'middle' }, 'LEFT TANK'));
    s.appendChild(el('rect', { x: 224, y: 18, width: 112, height: 34, rx: 6, fill: rOn ? '#713f12' : '#28282a', stroke: '#f1ab15', 'stroke-width': 2 }));
    s.appendChild(el('text', { x: 280, y: 39, fill: '#fff', 'font-size': 11, 'font-weight': 700, 'text-anchor': 'middle' }, 'RIGHT TANK'));
    // Pipes
    s.appendChild(el('path', { d: 'M80,52 L80,98 L162,98', fill: 'none', stroke: '#f1ab15', 'stroke-width': 4, class: lOn ? (boostOn ? 'eng-flow' : 'eng-flow slow') : 'eng-flow off' }));
    s.appendChild(el('path', { d: 'M280,52 L280,98 L198,98', fill: 'none', stroke: '#f1ab15', 'stroke-width': 4, class: rOn ? (boostOn ? 'eng-flow' : 'eng-flow slow') : 'eng-flow off' }));
    s.appendChild(el('path', { d: 'M180,114 L180,169 L274,169', fill: 'none', stroke: engOn ? '#f1ab15' : '#727275', 'stroke-width': 4, class: engOn ? (boostOn ? 'eng-flow' : 'eng-flow slow') : 'eng-flow off' }));
    // Selector valve
    s.appendChild(el('circle', { cx: 180, cy: 98, r: 18, fill: '#171719', stroke: engOn ? '#34d399' : '#f43f5e', 'stroke-width': 2.5 }));
    s.appendChild(el('text', { x: 180, y: 102, fill: '#fff', 'font-size': 9.5, 'font-weight': 700, 'text-anchor': 'middle' }, fuelSel.toUpperCase()));
    // Gascolator & Pump
    s.appendChild(el('rect', { x: 143, y: 126, width: 74, height: 22, rx: 5, fill: '#232325', stroke: '#c7c7ca', 'stroke-width': 1.5 }));
    s.appendChild(el('text', { x: 180, y: 140.5, fill: '#c7c7ca', 'font-size': 9.5, 'text-anchor': 'middle' }, 'FILTER BOWL'));
    s.appendChild(el('rect', { x: 196, y: 156, width: 60, height: 26, rx: 4, fill: boostOn && engOn ? '#065f46' : '#28282a', stroke: '#34d399', 'stroke-width': 1.5 }));
    s.appendChild(el('text', { x: 226, y: 172, fill: '#fff', 'font-size': 9, 'text-anchor': 'middle' }, boostOn ? 'PUMP ON' : 'PUMP OFF'));
    // Engine block
    s.appendChild(el('rect', { x: 274, y: 152, width: 68, height: 44, rx: 6, fill: engOn ? '#4a370c' : '#18181a', stroke: engOn ? '#fb7185' : '#535356', 'stroke-width': 2 }));
    s.appendChild(el('text', { x: 308, y: 178, fill: '#fff', 'font-size': 10.5, 'font-weight': 700, 'text-anchor': 'middle' }, engOn ? 'RUNNING' : 'STARVED'));
    $('engFuelMsg').innerHTML = !engOn ? '<b class="bad">The engine stops.</b> With the selector OFF no fuel reaches it.' : `<b>Fuel comes from ${fuelSel === 'both' ? 'both tanks' : `the ${fuelSel} tank`}.</b> ${boostOn ? 'The electric pump helps at start-up and as a backup.' : 'On this high-wing airplane fuel also runs down by its own weight. A low-wing airplane needs its pumps.'}`;
  }
  document.querySelectorAll('[data-fuel]').forEach(b => b.onclick = () => { fuelSel = b.dataset.fuel; document.querySelectorAll('[data-fuel]').forEach(x => x.setAttribute('aria-pressed', x === b)); drawFuel(); });
  $('engBoost')?.addEventListener('click', () => { boostOn = !boostOn; $('engBoost').setAttribute('aria-pressed', String(boostOn)); $('engBoost').textContent = boostOn ? 'Pump ON' : 'Pump OFF'; drawFuel(); });

  let batOn = true, altOk = true, avOn = true;
  function drawElec() {
    const s = $('engElecSvg'); if (!s) return; s.innerHTML = '';
    const busLive = batOn;
    const charging = batOn && altOk;
    s.appendChild(el('rect', { x: 24, y: 26, width: 88, height: 42, rx: 6, fill: batOn ? '#3b3b3e' : '#28282a', stroke: '#c7c7ca', 'stroke-width': 2 }));
    s.appendChild(el('text', { x: 68, y: 50, fill: '#fff', 'font-size': 10.5, 'font-weight': 700, 'text-anchor': 'middle' }, 'BATTERY'));
    s.appendChild(el('rect', { x: 248, y: 26, width: 88, height: 42, rx: 6, fill: charging ? '#065f46' : '#3f1d2e', stroke: charging ? '#34d399' : '#f43f5e', 'stroke-width': 2 }));
    s.appendChild(el('text', { x: 292, y: 50, fill: '#fff', 'font-size': 10.5, 'font-weight': 700, 'text-anchor': 'middle' }, altOk ? 'ALTERNATOR' : 'FAILED'));
    // Feed lines to Main Bus
    s.appendChild(el('path', { d: 'M68,68 L68,112 L180,112', fill: 'none', stroke: '#c7c7ca', 'stroke-width': 4, class: busLive ? 'eng-flow' : 'eng-flow off' }));
    s.appendChild(el('path', { d: 'M292,68 L292,112 L180,112', fill: 'none', stroke: charging ? '#34d399' : '#f43f5e', 'stroke-width': 4, class: charging ? 'eng-flow' : 'eng-flow off' }));
    // Main bus bar
    s.appendChild(el('rect', { x: 40, y: 106, width: 280, height: 14, rx: 4, fill: busLive ? '#f1ab15' : '#3f3f42' }));
    s.appendChild(el('text', { x: 180, y: 117, fill: '#000', 'font-size': 9.5, 'font-weight': 700, 'text-anchor': 'middle' }, busLive ? (altOk ? 'MAIN BUS · CHARGING' : 'MAIN BUS · BATTERY ONLY') : 'NO POWER'));
    // Loads
    const loads = [['LIGHTS', 68, busLive], ['FLAPS/PUMP', 180, busLive], ['AVIONICS', 292, busLive && avOn]];
    loads.forEach(([nm, lx, live]) => {
      s.appendChild(el('line', { x1: lx, y1: 120, x2: lx, y2: 158, stroke: live ? '#c7c7ca' : '#535356', 'stroke-width': 3, class: live ? 'eng-flow slow' : 'eng-flow off' }));
      s.appendChild(el('rect', { x: lx - 42, y: 158, width: 84, height: 36, rx: 6, fill: live ? '#28282a' : '#18181a', stroke: live ? '#c7c7ca' : '#535356', 'stroke-width': 1.8 }));
      s.appendChild(el('text', { x: lx, y: 180, fill: live ? '#fff' : '#727275', 'font-size': 10, 'font-weight': 700, 'text-anchor': 'middle' }, nm));
    });
    $('engElecMsg').innerHTML = !batOn ? '<b class="bad">Master off: no electricity.</b> The engine keeps running, because its magnetos make their own sparks.' : !altOk ? '<b class="warn">Only the battery is left.</b> Switch off what you do not need and land soon.' : '<b>Normal.</b> The alternator feeds everything and charges the battery.';
  }
  $('engBatSw')?.addEventListener('click', () => { batOn = !batOn; $('engBatSw').setAttribute('aria-pressed', String(batOn)); $('engBatSw').textContent = batOn ? 'Master ON' : 'Master OFF'; drawElec(); });
  $('engAltSw')?.addEventListener('click', () => { altOk = !altOk; $('engAltSw').setAttribute('aria-pressed', String(altOk)); $('engAltSw').textContent = altOk ? 'Alternator OK' : 'Alternator failed'; drawElec(); });
  $('engAvSw')?.addEventListener('click', () => { avOn = !avOn; $('engAvSw').setAttribute('aria-pressed', String(avOn)); $('engAvSw').textContent = avOn ? 'Avionics ON' : 'Avionics OFF'; drawElec(); });

  let pitBlk = false, statBlk = false, altStat = false;
  function drawPitot() {
    const s = $('engPitotSvg'); if (!s) return; s.innerHTML = '';
    const statOk = !statBlk || altStat;
    s.appendChild(el('rect', { x: 20, y: 34, width: 88, height: 34, rx: 5, fill: pitBlk ? '#7f1d1d' : '#232325', stroke: pitBlk ? '#f43f5e' : '#c7c7ca', 'stroke-width': 2 }));
    s.appendChild(el('text', { x: 64, y: 55, fill: '#fff', 'font-size': 10, 'font-weight': 700, 'text-anchor': 'middle' }, pitBlk ? 'PITOT BLOCKED' : 'PITOT RAM AIR'));
    s.appendChild(el('rect', { x: 20, y: 126, width: 88, height: 34, rx: 5, fill: !statOk ? '#7f1d1d' : '#065f46', stroke: !statOk ? '#f43f5e' : '#34d399', 'stroke-width': 2 }));
    s.appendChild(el('text', { x: 64, y: 147, fill: '#fff', 'font-size': 10, 'font-weight': 700, 'text-anchor': 'middle' }, altStat ? 'CABIN AIR' : statBlk ? 'STATIC BLOCKED' : 'STATIC PORT'));
    // Tubes (pitot ram air → ASI front; static → altimeter, VSI & ASI back)
    s.appendChild(el('path', { d: 'M108,51 L226,51', fill: 'none', stroke: pitBlk ? '#f43f5e' : '#c7c7ca', 'stroke-width': 4, class: pitBlk ? 'eng-flow off' : 'eng-flow' }));
    s.appendChild(el('path', { d: 'M108,143 L178,143 M178,143 L178,63 L226,63 M178,143 L226,118 M178,143 L226,178', fill: 'none', stroke: !statOk ? '#f43f5e' : '#34d399', 'stroke-width': 3.5, class: !statOk ? 'eng-flow off' : 'eng-flow slow' }));
    // Gauges
    const gData = [
      ['AIRSPEED', pitBlk ? 'WRONG' : !statOk ? 'WRONG' : '110 kt', 51, !pitBlk && statOk],
      ['ALTIMETER', !statOk ? 'FROZEN' : altStat ? 'SMALL ERROR' : '8,500 ft', 118, statOk],
      ['VSI (CLIMB)', !statOk ? 'ZERO' : '500 ft/min', 178, statOk],
    ];
    gData.forEach(([nm, val, gy, ok]) => {
      s.appendChild(el('rect', { x: 226, y: gy - 20, width: 112, height: 40, rx: 7, fill: ok ? '#151517' : '#3f1d2e', stroke: ok ? '#c7c7ca' : '#f43f5e', 'stroke-width': 2 }));
      s.appendChild(el('text', { x: 282, y: gy - 4, fill: '#a1a1a4', 'font-size': 8.5, 'text-anchor': 'middle' }, nm));
      s.appendChild(el('text', { x: 282, y: gy + 11, fill: ok ? '#6ee7b7' : '#fda4af', 'font-size': 10.5, 'font-weight': 700, 'text-anchor': 'middle' }, val));
    });
    $('engPitotMsg').innerHTML = !statOk ? '<b class="bad">Static port blocked.</b> The altimeter freezes and climb rate reads zero. Open the alternate static source.' : pitBlk ? '<b class="warn">Pitot tube blocked.</b> The speed is wrong: it rises as you climb, even if you are slowing down.' : '<b>Normal.</b> These three work from air pressure alone, without electricity.';
  }
  $('engPitBlk')?.addEventListener('click', () => { pitBlk = !pitBlk; $('engPitBlk').setAttribute('aria-pressed', String(pitBlk)); drawPitot(); });
  $('engStatBlk')?.addEventListener('click', () => { statBlk = !statBlk; $('engStatBlk').setAttribute('aria-pressed', String(statBlk)); drawPitot(); });
  $('engAltStat')?.addEventListener('click', () => { altStat = !altStat; $('engAltStat').setAttribute('aria-pressed', String(altStat)); drawPitot(); });

  // ---------- Curated Video Study Cards ----------
  // [YouTube id, title, channel]. Nothing is loaded from YouTube until a video is tapped.
  const VIDEOS = {
    'Whole builds': [['TmeHkt6moa8', "Van's RV-8A, full build in time-lapse", 'MacedonRV8or'], ['qfUikuSd694', 'Building your own airplane in three minutes', 'random geek'], ['QSLk0IX1Hd4', 'From garage to sky: RV-7A', 'All Things That Fly'], ['olghgsJ2kGY', 'Building my new airplane: the fuselage', 'Jonas Marcinko'], ['QqgxhWH3pqA', "Mike's RV-7, first flight", 'Mike Hillger']],
    'Hand skills': [['1hB3rIECtxM', 'Installing solid aircraft rivets', 'Riveteer'], ['dXNYpE4I6Zo', 'Working with solid rivets', 'HomebuiltHELP'], ['YfNlxuQfCuk', 'Welding workshop', 'EAA'], ['tQ4Om7JnLEQ', 'Making control cable ends', 'Bryce Builds It All'], ['LHvKKgGwxyY', 'Safety wire on a turnbuckle', 'Bryce Builds It All'], ['JJax6pqlEoI', 'Building composites without a mold, part 1', 'Fibre Glast']],
    Engine: [['I4pVFfpmgbs', 'How an aircraft engine works', 'Before Takeoff'], ['t63PfAKzJiI', 'O-360 engine cut open and moving', 'Blaircraft'], ['3lA_ZrKoWZ0', 'Inside the cylinder and piston', 'FLY8MA'], ['sSRI0BLckGg', 'How magnetos work', 'Bryce Builds It All'], ['QcxLottMghg', 'How a constant-speed propeller works', 'FlightInsight'], ['uitfdIkmWio', 'Propeller and governor in 3D', 'AvNerd VR']],
    'Wing and air': [['hNOyRTWL8rE', 'Smoke flow over a wing', 'NASA Video'], ['IIHFkp1aAOI', 'Wind tunnel smoke over a wing', 'OkraJoe'], ['y6DwIIDGMDM', 'Cessna 172 wing assembly', 'Select Aviation College'], ['wCRTfakMrtg', 'Wing test to the ultimate load', 'SAM Aircraft'], ['BBeTSSfe_3Q', 'Testing a piece of wing spar', 'Bob Kuykendall']],
  };
  const vHost = $('engVideos'), vTabs = $('engVidTabs'), cats = Object.keys(VIDEOS);
  const vShow = c => {
    vTabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vcat === c)));
    vHost.innerHTML = VIDEOS[c].map(([id, t, by], i) => `<article class="vid"><button type="button" class="vid-pic v${i % 3}" data-vid="${id}" aria-label="Play: ${esc(t)}"><span aria-hidden="true">▶</span></button><b>${esc(t)}</b><small>${esc(by)} · <a href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener">YouTube ↗</a></small></article>`).join('');
  };
  vTabs.innerHTML = cats.map(c => `<button type="button" class="seg-btn" data-vcat="${c}">${c}</button>`).join('');
  vTabs.onclick = e => { const b = e.target.closest('[data-vcat]'); if (b) vShow(b.dataset.vcat); };
  vHost.onclick = e => {
    const b = e.target.closest('[data-vid]'); if (!b) return;
    if (!navigator.onLine) { UI.toast('Videos need the internet.'); return; }
    const f = document.createElement('iframe'); f.className = 'vid-pic'; f.src = `https://www.youtube-nocookie.com/embed/${b.dataset.vid}?autoplay=1&rel=0`; f.title = b.getAttribute('aria-label').slice(6); f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin'; b.replaceWith(f);
  };
  vShow(cats[0]);

  // ---------- Library: the long parts of the page open as side panels ----------
  const LIB = [
    ['principles', '∑', 'Six rules of flight', 'Lift, load, balance, altitude'], ['interactive', '◐', 'Controls, engine cycle, stall', 'Move them and watch'],
    ['anatomy', '◈', 'All parts as text', 'Search 43 parts'], ['gallery', '▣', 'Drawings', 'Four illustrations'],
    ['classes', '✈', 'Airplanes and engines', 'One seat to twin'], ['build', '▸', 'How one is made', 'Six stages, overview'],
    ['subs', '⇄', 'Right and wrong materials', 'And why'], ['clearances', '⌖', 'Limits and checks', 'Typical figures'],
    ['trouble', '⚡', 'When something goes wrong', 'Signs and first actions'],
  ];
  const stash = $('engStash'), hub = $('library');
  hub.innerHTML = LIB.map(([id, ico, t, d]) => `<button type="button" class="hub-card" data-open-drawer="${id}"><span class="hub-ico" aria-hidden="true">${ico}</span><span class="hub-txt"><b>${t}</b><small>${d}</small></span></button>`).join('');
  const back = document.createElement('div'); back.className = 'proj-drawer-back dir-left'; back.hidden = true;
  back.innerHTML = '<aside class="proj-drawer" role="dialog" aria-modal="true" aria-labelledby="pdTitle"><div class="pd-head"><div class="pd-title-wrap"><span class="pd-led" aria-hidden="true"></span><b id="pdTitle"></b></div><button type="button" class="btn sm" id="pdClose">Close ✕</button></div><div class="pd-body" id="pdBody"></div></aside>';
  document.body.appendChild(back);
  const pdBody = $('pdBody'); let openId = null, from = null;
  const openDrawer = (id, by) => {
    const e = LIB.find(x => x[0] === id), sec = $(id); if (!e || !sec) return;
    while (pdBody.firstChild) stash.appendChild(pdBody.firstChild);
    openId = id; from = by || document.activeElement; $('pdTitle').textContent = e[2];
    back.classList.remove('dir-left', 'dir-right', 'dir-center'); back.classList.add('dir-' + (UI.sideFor && by ? UI.sideFor(by) : 'right'));
    pdBody.appendChild(sec); pdBody.scrollTop = 0; back.hidden = false; void back.offsetWidth; back.classList.add('open'); document.body.classList.add('modal-open'); $('pdClose').focus({ preventScroll: true });
  };
  const closeDrawer = () => {
    if (!openId) return; openId = null; back.classList.remove('open'); from?.focus?.({ preventScroll: true });
    setTimeout(() => { if (openId) return; back.hidden = true; while (pdBody.firstChild) stash.appendChild(pdBody.firstChild); if (!document.querySelector('.modal-backdrop')) document.body.classList.remove('modal-open'); }, 240);
  };
  $('pdClose').onclick = closeDrawer;
  back.addEventListener('pointerdown', e => { if (e.target === back) closeDrawer(); });
  document.addEventListener('keydown', e => {
    if (!openId || !lb.hidden) return;
    if (e.key === 'Escape') closeDrawer();
    else if (e.key === 'Tab') { const f = [...back.querySelectorAll('button, a[href], input, select, summary, [tabindex="0"]')].filter(x => x.offsetParent), a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  });
  document.addEventListener('click', e => {
    const d = e.target.closest('[data-open-drawer]');
    if (d) openDrawer(d.dataset.openDrawer, d);
  });
  const byHash = () => { const id = location.hash.slice(1); if (LIB.some(x => x[0] === id)) openDrawer(id); };
  addEventListener('hashchange', byHash);
  // printing: everything on paper, not only what is on the page
  addEventListener('beforeprint', () => { stash.hidden = false; }); addEventListener('afterprint', () => { stash.hidden = true; });

  drawFuel(); drawElec(); drawPitot(); calcWb(); calcDa(); calcWl(); renderTrouble(); renderRoadmap(); byHash();
})();

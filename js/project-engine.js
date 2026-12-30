// project-engine.js — Interactive full-scale aircraft lab (1–5 seats):
// Cutaway gallery lightbox, clickable aircraft blueprint explorer, flight controls rig,
// animated piston cylinder cutaway, wing lift/stall diagram, 41-part encyclopedia,
// 6-stage build guide, substitution matrix, W&B CG envelope, Addis altitude calculator,
// wing load factor calculator, and local roadmap ticks.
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
  const closeLb = () => { lb.hidden = true; };
  $('engLbClose').onclick = closeLb;
  lb.addEventListener('click', e => { if (e.target === lb) closeLb(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeLb(); });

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
      lb.hidden = false;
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
      ['Parts covered', `${D.PARTS.length}`, '9 full-aircraft systems'],
      ['Cutaway images', `${D.GALLERY.length}`, 'tap any to zoom'],
      ['Build stages', `${D.STAGES.length}`, 'design → flight test'],
      ['Roadmap ticked', `${done} / ${tot}`, 'saved on this device'],
    ].map(([l, v, s]) => `<div class="kpi"><span class="kpi-label">${l}</span><span class="kpi-value">${v}</span><span class="kpi-sub">${s}</span></div>`).join('');
    $('engProgress').innerHTML = `<div class="proj-bar"><span>Progress</span><div class="kpi-meter" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div><b>${pct} %</b></div>`;
    $('engRoadCount').textContent = `${done} / ${tot}`;
  }
  function renderRoadmap() {
    $('engRoad').innerHTML = D.ROADMAP.map(([id, text]) =>
      `<li><label><input type="checkbox" data-road="${id}"${ticks[id] ? ' checked' : ''}><span>${esc(text)}</span></label></li>`
    ).join('');
    $('engRoad').querySelectorAll('input[data-road]').forEach(cb => cb.onchange = () => {
      ticks[cb.dataset.road] = cb.checked; saveTicks(); renderSummary();
    });
    renderSummary();
  }
  $('engRoadClear').onclick = () => { ticks = {}; saveTicks(); renderRoadmap(); };

  // ---------- Interactive Whole-Aircraft Blueprint Explorer ----------
  let bpMode = 'c4', selZone = 'fuselage';
  const Z_TO_FAM = { fuselage: 'fuselage', wing: 'wing', empennage: 'tail', controls: 'controls', gear: 'gear', engine: 'engine', fuel: 'fuel', electrical: 'elec', safety: 'safety' };

  function drawBlueprint() {
    const svg = $('engBpSvg'); svg.innerHTML = '';
    const isTwin = bpMode === 'c5', isSmall = bpMode === 'c2';
    // Reference grid
    for (let x = 40; x < 740; x += 60) svg.appendChild(el('line', { x1: x, y1: 18, x2: x, y2: 320, stroke: '#1b2230', 'stroke-width': 1 }));
    for (let y = 40; y < 320; y += 50) svg.appendChild(el('line', { x1: 20, y1: y, x2: 740, y2: y, stroke: '#1b2230', 'stroke-width': 1 }));

    const addZone = (id, node) => {
      const g = el('g', { class: `eng-zone${selZone === id ? ' sel' : ''}${selZone && selZone !== id ? ' dim' : ''}`, 'data-zone': id });
      g.appendChild(node);
      g.onclick = () => { selZone = id; drawBlueprint(); renderZoneCard(); };
      svg.appendChild(g);
      return g;
    };

    // Fuselage
    const fusePath = isTwin
      ? 'M110,165 Q135,120 220,118 L430,122 L630,148 L645,168 L450,192 L185,195 Q118,195 110,165 Z'
      : isSmall
        ? 'M140,175 Q170,138 245,135 L390,142 L615,168 L615,180 L385,204 L210,204 Q145,202 140,175 Z'
        : 'M125,172 Q155,126 238,122 L420,126 L628,154 L632,172 L435,200 L205,204 Q130,200 125,172 Z';
    addZone('fuselage', el('path', { d: fusePath, fill: '#2c3647', stroke: '#f1ab15', 'stroke-width': 2.2 }));

    // Tail / Empennage
    const tailG = el('g', { class: `eng-zone${selZone === 'empennage' ? ' sel' : ''}${selZone !== 'empennage' ? ' dim' : ''}`, 'data-zone': 'empennage' });
    tailG.appendChild(el('path', { d: isTwin ? 'M590,148 L642,46 L685,46 L648,162 Z' : 'M585,154 L645,66 L685,68 L642,168 Z', fill: '#3a3454', stroke: '#a78bfa', 'stroke-width': 2 }));
    tailG.appendChild(el('rect', { x: isTwin ? 628 : 610, y: isTwin ? 56 : 148, width: 62, height: 14, rx: 4, fill: '#4c3f73', stroke: '#a78bfa', 'stroke-width': 1.5 }));
    tailG.onclick = () => { selZone = 'empennage'; drawBlueprint(); renderZoneCard(); };
    svg.appendChild(tailG);

    // Wing + Strut + Fuel Bay
    const wingG = el('g', { class: `eng-zone${selZone === 'wing' ? ' sel' : ''}${selZone !== 'wing' ? ' dim' : ''}`, 'data-zone': 'wing' });
    const wy = isTwin ? 122 : 124;
    wingG.appendChild(el('rect', { x: 245, y: wy - 14, width: isTwin ? 185 : 155, height: 22, rx: 10, fill: '#183b56', stroke: '#38bdf8', 'stroke-width': 2 }));
    if (!isTwin) wingG.appendChild(el('line', { x1: 270, y1: 198, x2: 332, y2: wy + 8, stroke: '#38bdf8', 'stroke-width': 4 }));
    wingG.onclick = () => { selZone = 'wing'; drawBlueprint(); renderZoneCard(); };
    svg.appendChild(wingG);

    // Fuel tank highlight inside wing
    const fuelG = el('g', { class: `eng-zone${selZone === 'fuel' ? ' sel' : ''}${selZone !== 'fuel' ? ' dim' : ''}`, 'data-zone': 'fuel' });
    fuelG.appendChild(el('rect', { x: 285, y: wy - 10, width: 82, height: 14, rx: 4, fill: '#713f12', stroke: '#eab308', 'stroke-width': 1.8 }));
    fuelG.appendChild(el('path', { d: `M285,${wy + 4} L215,148 L215,168`, fill: 'none', stroke: '#eab308', 'stroke-width': 2, 'stroke-dasharray': '4 3' }));
    fuelG.onclick = () => { selZone = 'fuel'; drawBlueprint(); renderZoneCard(); };
    svg.appendChild(fuelG);

    // Engine & Prop (single nose engine for 1-4 seats; twin wing-mounted engines for 5-seat Q400-mini!)
    const engG = el('g', { class: `eng-zone${selZone === 'engine' ? ' sel' : ''}${selZone !== 'engine' ? ' dim' : ''}`, 'data-zone': 'engine' });
    if (isTwin) {
      engG.appendChild(el('rect', { x: 256, y: 112, width: 92, height: 32, rx: 8, fill: '#4c1d28', stroke: '#f43f5e', 'stroke-width': 2 }));
      engG.appendChild(el('rect', { x: 244, y: 84, width: 6, height: 86, rx: 3, fill: '#e5e7eb' })); // wing prop
      engG.appendChild(el('path', { d: 'M256,119 L238,128 L256,137 Z', fill: '#f43f5e' })); // spinner
      engG.appendChild(el('line', { x1: 318, y1: 110, x2: 318, y2: 146, stroke: '#fda4af', 'stroke-width': 3 })); // nacelle firewall
      engG.appendChild(el('text', { x: 302, y: 105, fill: '#fda4af', 'font-size': 9.5, 'text-anchor': 'middle' }, '2× WING ENGINES'));
    } else {
      engG.appendChild(el('rect', { x: 122, y: 146, width: 68, height: 42, rx: 6, fill: '#4c1d28', stroke: '#f43f5e', 'stroke-width': 2 }));
      engG.appendChild(el('rect', { x: 108, y: 112, width: 6, height: 112, rx: 3, fill: '#e5e7eb' })); // prop
      engG.appendChild(el('path', { d: 'M122,158 L104,168 L122,178 Z', fill: '#f43f5e' })); // spinner
      engG.appendChild(el('line', { x1: 192, y1: 138, x2: 192, y2: 196, stroke: '#fda4af', 'stroke-width': 3.5 })); // firewall
    }
    engG.onclick = () => { selZone = 'engine'; drawBlueprint(); renderZoneCard(); };
    svg.appendChild(engG);

    // Safety / Seats / Cabin
    const safG = el('g', { class: `eng-zone${selZone === 'safety' ? ' sel' : ''}${selZone !== 'safety' ? ' dim' : ''}`, 'data-zone': 'safety' });
    const seats = isSmall ? [242] : isTwin ? [242, 298, 354] : [242, 305];
    seats.forEach(sx => {
      safG.appendChild(el('path', { d: `M${sx},185 L${sx + 10},152 L${sx + 16},152 L${sx + 8},182 L${sx + 32},182 L${sx + 32},190 L${sx},190 Z`, fill: '#065f46', stroke: '#10b981', 'stroke-width': 1.5 }));
    });
    safG.onclick = () => { selZone = 'safety'; drawBlueprint(); renderZoneCard(); };
    svg.appendChild(safG);

    // Electrical / Panel
    const elG = el('g', { class: `eng-zone${selZone === 'electrical' ? ' sel' : ''}${selZone !== 'electrical' ? ' dim' : ''}`, 'data-zone': 'electrical' });
    elG.appendChild(el('rect', { x: 202, y: 146, width: 22, height: 34, rx: 3, fill: '#083344', stroke: '#22d3ee', 'stroke-width': 2 }));
    elG.appendChild(el('rect', { x: 356, y: 162, width: 26, height: 18, rx: 2, fill: '#083344', stroke: '#22d3ee', 'stroke-width': 1.5 })); // battery aft
    elG.appendChild(el('circle', { cx: 650, cy: 52, r: 4, fill: '#f43f5e' })); // beacon
    elG.onclick = () => { selZone = 'electrical'; drawBlueprint(); renderZoneCard(); };
    svg.appendChild(elG);

    // Flight Controls Cables
    const ctrlG = el('g', { class: `eng-zone${selZone === 'controls' ? ' sel' : ''}${selZone !== 'controls' ? ' dim' : ''}`, 'data-zone': 'controls' });
    ctrlG.appendChild(el('path', { d: 'M222,166 L222,190 L608,168 L645,152', fill: 'none', stroke: '#34d399', 'stroke-width': 2.5, 'stroke-dasharray': '7 4' }));
    ctrlG.appendChild(el('circle', { cx: 222, cy: 190, r: 5, fill: '#34d399' }));
    ctrlG.appendChild(el('circle', { cx: 608, cy: 168, r: 5, fill: '#34d399' }));
    ctrlG.onclick = () => { selZone = 'controls'; drawBlueprint(); renderZoneCard(); };
    svg.appendChild(ctrlG);

    // Landing Gear
    const gearG = el('g', { class: `eng-zone${selZone === 'gear' ? ' sel' : ''}${selZone !== 'gear' ? ' dim' : ''}`, 'data-zone': 'gear' });
    gearG.appendChild(el('line', { x1: 160, y1: 190, x2: 152, y2: 262, stroke: '#fb923c', 'stroke-width': 5 }));
    gearG.appendChild(el('circle', { cx: 152, cy: 268, r: 16, fill: '#111827', stroke: '#fb923c', 'stroke-width': 3.5 }));
    gearG.appendChild(el('line', { x1: 318, y1: 198, x2: 334, y2: 262, stroke: '#fb923c', 'stroke-width': 6 }));
    gearG.appendChild(el('circle', { cx: 336, cy: 268, r: 21, fill: '#111827', stroke: '#fb923c', 'stroke-width': 4 }));
    gearG.onclick = () => { selZone = 'gear'; drawBlueprint(); renderZoneCard(); };
    svg.appendChild(gearG);

    // Ground datum line + caption
    svg.appendChild(el('line', { x1: 30, y1: 290, x2: 730, y2: 290, stroke: '#334155', 'stroke-width': 1.5 }));
    svg.appendChild(el('text', { x: 36, y: 312, fill: '#94a3b8', 'font-size': 12, 'font-family': 'ui-monospace, monospace' },
      isTwin ? '5-SEAT LIGHT TWIN / MINI-Q400 CONCEPT  ·  Click any colored system' : isSmall ? '1–2 SEAT TRAINER / ULTRALIGHT  ·  Click any colored system' : '4-SEAT HIGH-WING (C172 / BUSH CLASS)  ·  Click any colored system'));
  }

  function renderZoneCard() {
    const z = D.ZONES.find(x => x.id === selZone) || D.ZONES[0];
    $('engBpCard').innerHTML = `
      <span class="eng-tag y" style="align-self:flex-start">${esc(z.share)} of aircraft weight</span>
      <h4>${esc(z.name)}</h4>
      <p style="margin:0;color:#dbe2f0;font-size:13px;line-height:1.5">${esc(z.role)}</p>
      <div class="eng-formula" style="font-size:11.8px"><b>Connects to:</b> ${esc(z.links)}</div>
      <p style="margin:0;color:#7dd3fc;font-size:12.5px;line-height:1.45"><b>Key engineering rule:</b> ${esc(z.key)}</p>
      <button class="btn sm primary" type="button" id="engJumpParts" style="align-self:flex-start">View all ${esc(z.name)} parts ↓</button>`;
    $('engJumpParts').onclick = () => {
      partFam = Z_TO_FAM[z.id] || 'all';
      document.querySelectorAll('[data-pfam]').forEach(x => x.setAttribute('aria-pressed', x.dataset.pfam === partFam));
      renderParts(true);
      $('anatomy').scrollIntoView({ behavior: 'smooth' });
    };
    $('engBpPills').innerHTML = D.ZONES.map(x => `<button type="button" class="eng-bp-pill${x.id === selZone ? ' on' : ''}" data-zp="${x.id}">${esc(x.name)}</button>`).join('');
    $('engBpPills').querySelectorAll('[data-zp]').forEach(b => b.onclick = () => { selZone = b.dataset.zp; drawBlueprint(); renderZoneCard(); });
  }
  document.querySelectorAll('[data-bp]').forEach(b => b.onclick = () => {
    bpMode = b.dataset.bp;
    document.querySelectorAll('[data-bp]').forEach(x => x.setAttribute('aria-pressed', x === b));
    drawBlueprint();
  });

  // ---------- 1–5 Seat Class Table ----------
  $('engClassesTable').innerHTML = `<thead><tr><th>Class</th><th>Empty / Max Wt</th><th>Power</th><th>Wing Area</th><th>Stall / Cruise</th><th>Range</th><th>Build Time</th><th>Reality Note</th></tr></thead><tbody>${
    D.CLASSES.map(c => `<tr><td><b>${esc(c.name)}</b><br><small style="color:#8f9bb3">${esc(c.ex)}</small></td><td class="eng-mono">${c.empty} / ${c.mtow} kg</td><td class="eng-mono">${c.powerHp} hp</td><td class="eng-mono">${c.wingArea} m²</td><td class="eng-mono">${c.stallKmh} / ${c.cruiseKmh} km/h</td><td class="eng-mono">${c.rangeKm} km</td><td>${esc(c.hours)}</td><td>${esc(c.note)}</td></tr>`).join('')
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
    svg.appendChild(el('path', { d: 'M210,36 L250,36 L254,195 L240,262 L220,262 L206,195 Z', fill: '#1f2937', stroke: '#64748b', 'stroke-width': 2 })); // fuselage
    svg.appendChild(el('rect', { x: 26, y: 108, width: 408, height: 58, rx: 12, fill: '#172536', stroke: '#38bdf8', 'stroke-width': 2 })); // wing
    svg.appendChild(el('rect', { x: 150, y: 238, width: 160, height: 28, rx: 6, fill: '#27203d', stroke: '#a78bfa', 'stroke-width': 1.8 })); // h-stab
    // Cables running inside fuselage
    svg.appendChild(el('path', { d: 'M222,74 L222,250 M238,74 L238,250 M230,136 L68,158 M230,136 L392,158', fill: 'none', stroke: '#34d399', 'stroke-width': 1.8, 'stroke-dasharray': '5 3', opacity: 0.75 }));
    // Flaps (inboard)
    const fCol = flap > 0 ? '#f1ab15' : '#475569';
    svg.appendChild(el('rect', { x: 124, y: 158, width: 82, height: 10 + flap * 0.3, rx: 2, fill: fCol, stroke: '#000' }));
    svg.appendChild(el('rect', { x: 254, y: 158, width: 82, height: 10 + flap * 0.3, rx: 2, fill: fCol, stroke: '#000' }));
    // Ailerons (roll < 0 = bank LEFT => LEFT aileron UP (blue), RIGHT aileron DOWN (amber))
    const laCol = roll < -10 ? '#38bdf8' : roll > 10 ? '#fb923c' : '#475569';
    const raCol = roll > 10 ? '#38bdf8' : roll < -10 ? '#fb923c' : '#475569';
    const laDy = roll * 0.08, raDy = -roll * 0.08;
    svg.appendChild(el('rect', { x: 34, y: 158 + laDy, width: 84, height: 12, rx: 2, fill: laCol, stroke: '#fff', 'stroke-width': 0.8 }));
    svg.appendChild(el('rect', { x: 342, y: 158 + raDy, width: 84, height: 12, rx: 2, fill: raCol, stroke: '#fff', 'stroke-width': 0.8 }));
    // Elevator
    const elCol = pitch > 10 ? '#38bdf8' : pitch < -10 ? '#fb923c' : '#475569';
    svg.appendChild(el('rect', { x: 154, y: 260 + pitch * 0.08, width: 152, height: 11, rx: 2, fill: elCol, stroke: '#fff', 'stroke-width': 0.8 }));
    // Rudder (swings L/R)
    const rAng = yaw * 0.25;
    const rud = el('line', { x1: 230, y1: 242, x2: 230, y2: 286, stroke: Math.abs(yaw) > 10 ? '#f1ab15' : '#94a3b8', 'stroke-width': 7, 'stroke-linecap': 'round', transform: `rotate(${-rAng} 230 242)` });
    svg.appendChild(rud);
    // Nosewheel (steers with rudder)
    svg.appendChild(el('line', { x1: 230, y1: 30, x2: 230, y2: 52, stroke: '#fb923c', 'stroke-width': 6, 'stroke-linecap': 'round', transform: `rotate(${rAng * 0.8} 230 41)` }));
    // Labels
    svg.appendChild(el('text', { x: 76, y: 186, fill: '#dbe2f0', 'font-size': 10, 'text-anchor': 'middle' }, roll < -10 ? 'L AIL UP' : roll > 10 ? 'L AIL DN' : 'L AIL'));
    svg.appendChild(el('text', { x: 384, y: 186, fill: '#dbe2f0', 'font-size': 10, 'text-anchor': 'middle' }, roll > 10 ? 'R AIL UP' : roll < -10 ? 'R AIL DN' : 'R AIL'));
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
  let pCycle = '4t', pAngle = 0, pPlaying = true;
  const CX = 180, CY = 250, CR = 38, ROD = 94, PW = 86, PH = 34, CT = 88;
  pSvg.appendChild(el('rect', { x: 118, y: 186, width: 124, height: 120, rx: 52, fill: '#151923', stroke: '#4a556a', 'stroke-width': 3 }));
  pSvg.appendChild(el('rect', { x: 132, y: CT, width: 96, height: 122, fill: '#0b0e15', stroke: '#556075', 'stroke-width': 4 }));
  for (let i = 0; i < 6; i++) {
    pSvg.appendChild(el('rect', { x: 110, y: CT + 6 + i * 16, width: 22, height: 5, rx: 2, fill: '#3c4558' }));
    pSvg.appendChild(el('rect', { x: 228, y: CT + 6 + i * 16, width: 22, height: 5, rx: 2, fill: '#3c4558' }));
  }
  pSvg.appendChild(el('path', { d: 'M110,88 L110,66 Q180,50 250,66 L250,88 Z', fill: '#2a3242', stroke: '#6c7a96', 'stroke-width': 2 }));
  const pInP = el('path', { d: 'M46,66 L142,66 L154,88 L132,88 L124,78 L46,78 Z', fill: '#14263b', stroke: '#38bdf8', 'stroke-width': 1.5 });
  const pExP = el('path', { d: 'M314,66 L218,66 L206,88 L228,88 L236,78 L314,78 Z', fill: '#2c1914', stroke: '#fb923c', 'stroke-width': 1.5 });
  const p2E = el('rect', { x: 224, y: 152, width: 42, height: 18, rx: 3, fill: '#2c1914', stroke: '#fb923c', 'stroke-width': 1.5 });
  const p2T = el('path', { d: 'M122,226 C100,205 100,175 135,168 L135,180 C114,185 114,205 134,224 Z', fill: '#14263b', stroke: '#38bdf8', 'stroke-width': 1.5 });
  const pGas = el('rect', { x: 136, y: CT + 2, width: 88, height: 40, fill: '#38bdf8', opacity: 0.4 });
  const pInV = el('g'); pInV.appendChild(el('rect', { x: 147, y: 50, width: 4, height: 40, fill: '#94a3b8' })); pInV.appendChild(el('rect', { x: 138, y: 88, width: 22, height: 4, rx: 1, fill: '#7dd3fc' }));
  const pExV = el('g'); pExV.appendChild(el('rect', { x: 209, y: 50, width: 4, height: 40, fill: '#94a3b8' })); pExV.appendChild(el('rect', { x: 200, y: 88, width: 22, height: 4, rx: 1, fill: '#fdba74' }));
  const pPlug = el('g'); pPlug.appendChild(el('rect', { x: 175, y: 36, width: 10, height: 34, rx: 2, fill: '#e5e7eb', stroke: '#6b7280' }));
  const pSpark = el('circle', { cx: 180, cy: 90, r: 10, fill: '#fde047', opacity: 0 });
  const pCrankG = el('g');
  pCrankG.appendChild(el('circle', { cx: 0, cy: 0, r: 46, fill: '#222836', stroke: '#5c6880', 'stroke-width': 2 }));
  pCrankG.appendChild(el('path', { d: 'M-30,10 A34,34 0 1,0 30,10 Z', fill: '#475569' }));
  pCrankG.appendChild(el('circle', { cx: 0, cy: -CR, r: 8, fill: '#f1ab15', stroke: '#000', 'stroke-width': 1.5 }));
  pCrankG.appendChild(el('circle', { cx: 0, cy: 0, r: 7, fill: '#cbd5e1', stroke: '#000', 'stroke-width': 1.5 }));
  const pRod = el('line', { stroke: '#d1d5db', 'stroke-width': 11, 'stroke-linecap': 'round' });
  const pPiston = el('g');
  pPiston.appendChild(el('rect', { x: -PW / 2, y: 0, width: PW, height: PH, rx: 3, fill: '#cbd5e1', stroke: '#475569', 'stroke-width': 2 }));
  pPiston.appendChild(el('line', { x1: -PW / 2, y1: 6, x2: PW / 2, y2: 6, stroke: '#1f2937', 'stroke-width': 2.5 }));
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
    let phase = '', desc = '', col = '#38bdf8', op = 0.35, sp = 0;
    if (is4) {
      if (a4 < 180) { phase = '1 · Intake'; col = '#38bdf8'; desc = 'Intake valve opens; fresh air + fuel pulled in as piston descends.'; pInV.setAttribute('transform', `translate(0,${Math.sin(a4 * Math.PI / 180) * 11})`); pExV.setAttribute('transform', 'translate(0,0)'); }
      else if (a4 < 360) { phase = '2 · Compression'; col = '#facc15'; op = 0.65; if (a4 > 342) sp = 1; desc = 'Both valves shut; mixture squeezed hard — dual spark plugs fire just before TDC!'; pInV.setAttribute('transform', 'translate(0,0)'); pExV.setAttribute('transform', 'translate(0,0)'); }
      else if (a4 < 540) { phase = '3 · Power!'; col = '#f97316'; op = 0.85; if (a4 < 380) sp = 0.8; desc = 'Expanding gas drives the piston & propeller shaft — the ONLY stroke making power.'; }
      else { phase = '4 · Exhaust'; col = '#94a3b8'; desc = 'Exhaust valve opens; piston shoves spent gases out to the headers.'; pExV.setAttribute('transform', `translate(0,${Math.sin((a4 - 540) * Math.PI / 180) * 11})`); }
    } else {
      const a2 = a4 % 360;
      if (a2 < 120) { phase = pCycle === 'diesel' ? '1 · Power (Jet-A / Diesel)' : '1 · Power'; col = '#f97316'; op = 0.8; desc = 'Expanding flame pushes piston down while compressing fresh air beneath.'; }
      else if (a2 < 240) { phase = '2 · Scavenge / Transfer'; col = '#38bdf8'; desc = 'Exhaust & transfer ports open, flushing smoke out with fresh air.'; }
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
      s.appendChild(el('path', { d: `M15,${y} Q200,${y - (stalled && i < 3 ? 28 : cl * 18)} 405,${y + (stalled ? 10 : -2)}`, fill: 'none', stroke: stalled && i < 3 ? '#fb7185' : '#38bdf8', 'stroke-width': 1.5, opacity: 0.55, 'stroke-dasharray': stalled && i < 3 ? '6 5' : '' }));
    }
    // Airfoil + hinged flap
    const g = el('g', { transform: `translate(205,140) rotate(${-aoa})` });
    g.appendChild(el('path', { d: 'M-92,0 C-74,-28 24,-22 72,0 C24,10 -65,14 -92,0 Z', fill: stalled ? '#7f1d1d' : '#f1ab15', stroke: '#fff', 'stroke-width': 1.5 }));
    g.appendChild(el('path', { d: 'M70,0 L108,0 L106,7 L68,5 Z', fill: '#38bdf8', stroke: '#fff', 'stroke-width': 1, transform: `rotate(${flap} 70 0)` }));
    s.appendChild(g);
    // Lift & Drag vectors
    const lLen = clamp(cl * 52, 10, 100);
    s.appendChild(el('line', { x1: 205, y1: 140, x2: 205, y2: 140 - lLen, stroke: stalled ? '#fda4af' : '#34d399', 'stroke-width': 4 }));
    s.appendChild(el('text', { x: 214, y: 140 - lLen + 10, fill: stalled ? '#fda4af' : '#6ee7b7', 'font-size': 12, 'font-weight': 700 }, `LIFT (C_L ≈ ${cl.toFixed(2)})`));
    const dLen = clamp(16 + (stalled ? 80 : cl * cl * 18 + flap * 0.8), 16, 110);
    s.appendChild(el('line', { x1: 205, y1: 140, x2: 205 + dLen, y2: 140, stroke: '#fb923c', 'stroke-width': 3.5 }));
    s.appendChild(el('text', { x: 205 + dLen - 4, y: 158, fill: '#fdba74', 'font-size': 11, 'text-anchor': 'end' }, 'DRAG'));

    const st = $('engWingState');
    if (stalled) { st.className = 'eng-note-box'; st.innerHTML = `<b>STALL!</b> Angle (${aoa}°) passed the wing limit (~${stallAoa.toFixed(1)}°). Airflow separates on top — push nose DOWN immediately to recover lift!`; }
    else { st.className = 'eng-done-box'; st.innerHTML = `<b>Clean attached airflow.</b> C_L ≈ ${cl.toFixed(2)}. Flaps lower your landing speed, letting you stop on shorter runways.`; }
  }
  $('engAoa').oninput = drawWing; $('engWFlap').oninput = drawWing; drawWing();

  // Energy bars
  const maxE = Math.max(...D.ENERGY_SOURCES.map(x => x.raw * x.eff));
  $('engEnergyBars').innerHTML = D.ENERGY_SOURCES.map(x => {
    const v = x.raw * x.eff;
    return `<div class="eng-bar-row"><div class="eng-bar-top"><b>${esc(x.name)}</b><span class="eng-mono">${v.toFixed(2)} MJ/kg (${Math.round(x.eff * 100)}% eff.)</span></div><div class="eng-bar-track"><div class="eng-bar-fill" style="width:${Math.max(2, (v / maxE) * 100)}%;background:${x.color}"></div></div></div>`;
  }).join('');

  // Safe badge helper
  const safeBadge = (s, n = '✕ Never', b = '⚠ Ground / Skill', g = '✓ Real Std') => s === 'good'
    ? `<span class="eng-safe good">${g}</span>`
    : s === 'bench' ? `<span class="eng-safe bench">${b}</span>` : `<span class="eng-safe never">${n}</span>`;

  // Powerplants table
  $('engPowerTable').innerHTML = `<thead><tr><th>Engine Family</th><th>Power</th><th>Fuel</th><th>Eff.</th><th>Addis (2,350 m)</th><th>Viability</th><th>Notes</th></tr></thead><tbody>${
    D.POWERPLANTS.map(p => `<tr><td><b>${esc(p.name)}</b></td><td class="eng-mono">${esc(p.hp)}</td><td>${esc(p.fuel)}</td><td class="eng-mono">${esc(p.eff)}</td><td>${esc(p.alt)}</td><td>${safeBadge(p.safe, '✕ Extreme', '⚠ Advanced', '✓ Proven')}</td><td>${esc(p.note)}</td></tr>`).join('')
  }</tbody>`;

  // Animation tick
  let lastT = performance.now();
  const loop = now => {
    const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    if (!document.hidden && pPlaying) { pAngle = (pAngle + 80 * dt) % 720; updatePiston(); }
    requestAnimationFrame(loop);
  };
  updatePiston(); requestAnimationFrame(loop);

  // ---------- Part-by-Part Encyclopedia ----------
  let partFam = 'all', partQ = '';
  const FAM = { fuselage: 'Fuselage', wing: 'Wing', tail: 'Tail', controls: 'Controls', gear: 'Gear', engine: 'Engine', fuel: 'Fuel', elec: 'Avionics', safety: 'Safety' };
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
    <div class="seg" role="group" aria-label="Verdict">${[['all', 'Any'], ['good', '✓ Real Std'], ['bench', '⚠ Ground / Skill'], ['never', '✕ Never']].map(([k, l]) => `<button class="seg-btn" type="button" data-ssafe="${k}" aria-pressed="${k === 'all'}">${l}</button>`).join('')}</div>`;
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

  // ---------- Calculators ----------
  const out = (l, v, c = '') => `<div class="eng-out ${c}"><small>${l}</small><b>${v}</b></div>`;

  // 1) Weight & Balance + CG Envelope
  function syncWbPreset() {
    const c = D.CLASSES.find(x => x.id === $('wbPreset').value) || D.CLASSES[2];
    $('wbPilot').value = 80;
    $('wbPax').value = c.seats === 1 ? 0 : c.seats === 2 ? 75 : c.seats === 4 ? 150 : 225;
    $('wbBag').value = c.seats === 1 ? 5 : c.seats === 2 ? 15 : c.seats === 4 ? 25 : 45;
    $('wbFuel').value = Math.round(c.fuelL * 0.75);
    calcWb();
  }
  function calcWb() {
    const c = D.CLASSES.find(x => x.id === $('wbPreset').value) || D.CLASSES[2];
    const pil = Math.max(0, +$('wbPilot').value || 0), pax = Math.max(0, +$('wbPax').value || 0), bag = Math.max(0, +$('wbBag').value || 0);
    const fuelKg = Math.max(0, (+$('wbFuel').value || 0) * 0.72);
    const zfw = c.empty + pil + pax + bag;
    const zfMom = c.empty * c.emptyArm + pil * c.pilotArm + pax * c.paxArm + bag * c.bagArm;
    const zfCg = zfMom / zfw;
    const tow = zfw + fuelKg;
    const toCg = (zfMom + fuelKg * c.fuelArm) / tow;
    const okW = tow <= c.mtow, okCg = toCg >= c.cgMin && toCg <= c.cgMax, okZf = zfCg >= c.cgMin && zfCg <= c.cgMax;

    $('wbOut').innerHTML = [
      out('Takeoff Weight', `${Math.round(tow)} / ${c.mtow} kg`, okW ? 'good' : 'warn'),
      out('Takeoff CG arm', `${toCg.toFixed(2)} m`, okCg ? 'good' : 'warn'),
      out('Zero-Fuel CG', `${zfCg.toFixed(2)} m`, okZf ? '' : 'warn'),
      out('Status', okW && okCg && okZf ? 'SAFE ENVELOPE' : 'OUT OF LIMITS!', okW && okCg && okZf ? 'good' : 'warn'),
    ].join('');

    // Plot CG Envelope SVG
    const s = $('wbSvg'); s.innerHTML = '';
    const padL = 42, padR = 16, padT = 16, padB = 26, W = 320, H = 150;
    const xMin = c.cgMin - 0.16, xMax = c.cgMax + 0.16;
    const yMin = c.empty * 0.9, yMax = c.mtow * 1.15;
    const tx = x => padL + ((x - xMin) / (xMax - xMin)) * (W - padL - padR);
    const ty = y => H - padB - ((y - yMin) / (yMax - yMin)) * (H - padT - padB);
    s.appendChild(el('rect', { x: tx(c.cgMin), y: ty(c.mtow), width: tx(c.cgMax) - tx(c.cgMin), height: ty(c.empty) - ty(c.mtow), fill: 'rgba(52,211,153,.14)', stroke: '#34d399', 'stroke-width': 2 }));
    s.appendChild(el('text', { x: tx(c.cgMin) + 6, y: ty(c.empty) - 6, fill: '#6ee7b7', 'font-size': 9.5 }, 'SAFE ENVELOPE'));
    // Zero-fuel → Takeoff line
    s.appendChild(el('line', { x1: tx(zfCg), y1: ty(zfw), x2: tx(toCg), y2: ty(tow), stroke: '#94a3b8', 'stroke-width': 1.5, 'stroke-dasharray': '3 3' }));
    s.appendChild(el('circle', { cx: tx(zfCg), cy: ty(zfw), r: 4.5, fill: '#38bdf8' }));
    s.appendChild(el('circle', { cx: tx(toCg), cy: ty(tow), r: 6, fill: okW && okCg ? '#f1ab15' : '#fb7185', stroke: '#000', 'stroke-width': 1.5 }));
    s.appendChild(el('text', { x: tx(xMin), y: H - 8, fill: '#8c98b0', 'font-size': 9 }, `${c.cgMin.toFixed(2)}m FWD`));
    s.appendChild(el('text', { x: tx(xMax), y: H - 8, fill: '#8c98b0', 'font-size': 9, 'text-anchor': 'end' }, `AFT ${c.cgMax.toFixed(2)}m`));
    s.appendChild(el('text', { x: 6, y: ty(c.mtow) + 4, fill: '#8c98b0', 'font-size': 9 }, `${c.mtow}`));
    s.appendChild(el('text', { x: 6, y: ty(c.empty) + 4, fill: '#8c98b0', 'font-size': 9 }, `${c.empty}`));
  }
  $('wbPreset').onchange = syncWbPreset;
  ['wbPilot', 'wbPax', 'wbBag', 'wbFuel'].forEach(id => $(id).addEventListener('input', calcWb));

  // 2) Addis Ababa Density Altitude & Takeoff Penalty
  function calcDa() {
    const alt = clamp(+$('daAlt').value || 0, 0, 4500), temp = clamp(+$('daTemp').value || 15, -20, 50);
    const hp0 = clamp(+$('daHp').value || 180, 20, 600), roll0 = clamp(+$('daRoll').value || 295, 50, 1500), vs0 = clamp(+$('daVs').value || 89, 35, 200);
    const turbo = $('daTurbo').value === 'turbo';
    const { rho, daM } = airAt(alt, temp);
    const sigma = rho / 1.225;
    const pRatio = turbo ? Math.min(1, sigma * 1.25) : Math.max(0.4, (sigma - 0.12) / 0.88);
    const vsTas = vs0 / Math.sqrt(sigma);
    const rollEst = roll0 / Math.pow(sigma * pRatio, 0.92);
    $('daOut').innerHTML = [
      out('Density Altitude', `${Math.round(daM).toLocaleString('en-US')} m`, daM > 2800 ? 'warn' : ''),
      out('Air density <span class="eng-sym">ρ</span>', `${rho.toFixed(3)} kg/m³ (${Math.round(sigma * 100)}%)`),
      out('Available Power', `${Math.round(hp0 * pRatio)} hp (${Math.round(pRatio * 100)}%)`, pRatio < 0.8 ? 'warn' : 'good'),
      out('True Stall Speed', `${Math.round(vsTas)} km/h (+${Math.round((vsTas / vs0 - 1) * 100)}%)`),
      out('Est. Takeoff Roll', `${Math.round(rollEst)} m (${(rollEst / roll0).toFixed(2)}× SL)`, rollEst / roll0 > 1.35 ? 'warn' : 'good'),
      out('ISA Temp Here', `${airAt(alt).isaT.toFixed(1)} °C`),
    ].join('');
  }
  ['daAlt', 'daTemp', 'daHp', 'daTurbo', 'daRoll', 'daVs'].forEach(id => $(id).addEventListener('input', calcDa));

  // 3) Wing Load Factor & Spar Proof Load
  function calcWl() {
    const m = clamp(+$('wlMass').value || 1157, 100, 4000), s = clamp(+$('wlArea').value || 16.2, 4, 40);
    const bank = clamp(+$('wlBank').value || 0, 0, 80), vs = clamp(+$('wlVs').value || 89, 35, 200);
    const n = 1 / Math.cos(bank * Math.PI / 180);
    const wl = m / s;
    const vsTurn = vs * Math.sqrt(n);
    const ultKg = m * 5.7;
    $('wlOut').innerHTML = [
      out('Wing Loading', `${wl.toFixed(1)} kg/m²`),
      out(`Load @ ${bank}° bank`, `${n.toFixed(2)} g (${Math.round(m * n)} kg)`, n >= 2 ? 'warn' : 'good'),
      out('Stall in Turn', `${Math.round(vsTurn)} km/h`, n >= 2 ? 'warn' : ''),
      out('Ultimate Spar (+5.7g)', `${(ultKg / 1000).toFixed(2)} metric tons`),
    ].join('');
  }
  ['wlMass', 'wlArea', 'wlBank', 'wlVs'].forEach(id => $(id).addEventListener('input', calcWl));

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
    s.appendChild(el('rect', { x: 24, y: 18, width: 112, height: 34, rx: 6, fill: lOn ? '#713f12' : '#1e293b', stroke: '#f1ab15', 'stroke-width': 2 }));
    s.appendChild(el('text', { x: 80, y: 39, fill: '#fff', 'font-size': 11, 'font-weight': 700, 'text-anchor': 'middle' }, 'LEFT TANK'));
    s.appendChild(el('rect', { x: 224, y: 18, width: 112, height: 34, rx: 6, fill: rOn ? '#713f12' : '#1e293b', stroke: '#f1ab15', 'stroke-width': 2 }));
    s.appendChild(el('text', { x: 280, y: 39, fill: '#fff', 'font-size': 11, 'font-weight': 700, 'text-anchor': 'middle' }, 'RIGHT TANK'));
    // Pipes
    s.appendChild(el('path', { d: 'M80,52 L80,98 L162,98', fill: 'none', stroke: '#f1ab15', 'stroke-width': 4, class: lOn ? (boostOn ? 'eng-flow' : 'eng-flow slow') : 'eng-flow off' }));
    s.appendChild(el('path', { d: 'M280,52 L280,98 L198,98', fill: 'none', stroke: '#f1ab15', 'stroke-width': 4, class: rOn ? (boostOn ? 'eng-flow' : 'eng-flow slow') : 'eng-flow off' }));
    s.appendChild(el('path', { d: 'M180,114 L180,174 L274,174', fill: 'none', stroke: engOn ? '#f1ab15' : '#64748b', 'stroke-width': 4, class: engOn ? (boostOn ? 'eng-flow' : 'eng-flow slow') : 'eng-flow off' }));
    // Selector valve
    s.appendChild(el('circle', { cx: 180, cy: 98, r: 18, fill: '#0f172a', stroke: engOn ? '#34d399' : '#f43f5e', 'stroke-width': 2.5 }));
    s.appendChild(el('text', { x: 180, y: 102, fill: '#fff', 'font-size': 9.5, 'font-weight': 700, 'text-anchor': 'middle' }, fuelSel.toUpperCase()));
    // Gascolator & Pump
    s.appendChild(el('rect', { x: 96, y: 152, width: 66, height: 32, rx: 5, fill: '#172536', stroke: '#38bdf8', 'stroke-width': 1.5 }));
    s.appendChild(el('text', { x: 129, y: 172, fill: '#7dd3fc', 'font-size': 9.5, 'text-anchor': 'middle' }, 'GASCOLATOR'));
    s.appendChild(el('line', { x1: 162, y1: 168, x2: 180, y2: 168, stroke: '#38bdf8', 'stroke-width': 2 }));
    s.appendChild(el('rect', { x: 196, y: 156, width: 60, height: 26, rx: 4, fill: boostOn && engOn ? '#065f46' : '#1e293b', stroke: '#34d399', 'stroke-width': 1.5 }));
    s.appendChild(el('text', { x: 226, y: 172, fill: '#fff', 'font-size': 9, 'text-anchor': 'middle' }, boostOn ? 'PUMP ON' : 'GRAVITY'));
    // Engine block
    s.appendChild(el('rect', { x: 274, y: 152, width: 68, height: 44, rx: 6, fill: engOn ? '#4c1d28' : '#111827', stroke: engOn ? '#fb7185' : '#475569', 'stroke-width': 2 }));
    s.appendChild(el('text', { x: 308, y: 178, fill: '#fff', 'font-size': 10.5, 'font-weight': 700, 'text-anchor': 'middle' }, engOn ? 'RUNNING' : 'STARVED'));
    $('engFuelMsg').innerHTML = !engOn ? '<b style="color:#fda4af">Engine starved!</b> Selector is OFF — fuel flow stops immediately.' : `<b>Feeding from ${fuelSel.toUpperCase()}</b> · ${boostOn ? 'Boost pump pressurized (vapor-lock protection!).' : 'Gravity/mechanical pump only (ok high-wing; risky low-wing).'}`;
  }
  document.querySelectorAll('[data-fuel]').forEach(b => b.onclick = () => { fuelSel = b.dataset.fuel; document.querySelectorAll('[data-fuel]').forEach(x => x.setAttribute('aria-pressed', x === b)); drawFuel(); });
  $('engBoost')?.addEventListener('click', () => { boostOn = !boostOn; $('engBoost').setAttribute('aria-pressed', String(boostOn)); $('engBoost').textContent = boostOn ? 'Pump ON' : 'Pump OFF'; drawFuel(); });

  let batOn = true, altOk = true, avOn = true;
  function drawElec() {
    const s = $('engElecSvg'); if (!s) return; s.innerHTML = '';
    const busLive = batOn;
    const charging = batOn && altOk;
    s.appendChild(el('rect', { x: 24, y: 26, width: 88, height: 42, rx: 6, fill: batOn ? '#0c4a6e' : '#1e293b', stroke: '#38bdf8', 'stroke-width': 2 }));
    s.appendChild(el('text', { x: 68, y: 50, fill: '#fff', 'font-size': 10.5, 'font-weight': 700, 'text-anchor': 'middle' }, 'BATTERY'));
    s.appendChild(el('rect', { x: 248, y: 26, width: 88, height: 42, rx: 6, fill: charging ? '#065f46' : '#3f1d2e', stroke: charging ? '#34d399' : '#f43f5e', 'stroke-width': 2 }));
    s.appendChild(el('text', { x: 292, y: 50, fill: '#fff', 'font-size': 10.5, 'font-weight': 700, 'text-anchor': 'middle' }, altOk ? 'ALTERNATOR' : 'ALT FAIL!'));
    // Feed lines to Main Bus
    s.appendChild(el('path', { d: 'M68,68 L68,112 L180,112', fill: 'none', stroke: '#38bdf8', 'stroke-width': 4, class: busLive ? 'eng-flow' : 'eng-flow off' }));
    s.appendChild(el('path', { d: 'M292,68 L292,112 L180,112', fill: 'none', stroke: charging ? '#34d399' : '#f43f5e', 'stroke-width': 4, class: charging ? 'eng-flow' : 'eng-flow off' }));
    // Main bus bar
    s.appendChild(el('rect', { x: 40, y: 106, width: 280, height: 14, rx: 4, fill: busLive ? '#f1ab15' : '#334155' }));
    s.appendChild(el('text', { x: 180, y: 117, fill: '#000', 'font-size': 9.5, 'font-weight': 700, 'text-anchor': 'middle' }, busLive ? (altOk ? 'MAIN BUS · 14.2V CHARGING' : 'MAIN BUS · 12.1V DRAINING!') : 'BUS DEAD'));
    // Loads
    const loads = [['LIGHTS', 68, busLive], ['FLAPS/PUMP', 180, busLive], ['AVIONICS', 292, busLive && avOn]];
    loads.forEach(([nm, lx, live]) => {
      s.appendChild(el('line', { x1: lx, y1: 120, x2: lx, y2: 158, stroke: live ? '#22d3ee' : '#475569', 'stroke-width': 3, class: live ? 'eng-flow slow' : 'eng-flow off' }));
      s.appendChild(el('rect', { x: lx - 42, y: 158, width: 84, height: 36, rx: 6, fill: live ? '#083344' : '#111827', stroke: live ? '#22d3ee' : '#475569', 'stroke-width': 1.8 }));
      s.appendChild(el('text', { x: lx, y: 180, fill: live ? '#fff' : '#64748b', 'font-size': 10, 'font-weight': 700, 'text-anchor': 'middle' }, nm));
    });
    $('engElecMsg').innerHTML = !batOn ? '<b style="color:#fda4af">Master OFF.</b> Note: engine magnetos STILL keep the propeller running!' : !altOk ? '<b style="color:#fde68a">Alternator failed!</b> Running on battery (~30–60 min). Switch off extra loads &amp; land.' : '<b>Normal charging (14.2 V).</b> Pullable circuit breakers protect every Tefzel wire.';
  }
  $('engBatSw')?.addEventListener('click', () => { batOn = !batOn; $('engBatSw').setAttribute('aria-pressed', String(batOn)); $('engBatSw').textContent = batOn ? 'Master ON' : 'Master OFF'; drawElec(); });
  $('engAltSw')?.addEventListener('click', () => { altOk = !altOk; $('engAltSw').setAttribute('aria-pressed', String(altOk)); $('engAltSw').textContent = altOk ? 'Alternator OK' : 'ALT FAILED'; drawElec(); });
  $('engAvSw')?.addEventListener('click', () => { avOn = !avOn; $('engAvSw').setAttribute('aria-pressed', String(avOn)); $('engAvSw').textContent = avOn ? 'Avionics ON' : 'Avionics OFF'; drawElec(); });

  let pitBlk = false, statBlk = false, altStat = false;
  function drawPitot() {
    const s = $('engPitotSvg'); if (!s) return; s.innerHTML = '';
    const statOk = !statBlk || altStat;
    s.appendChild(el('rect', { x: 20, y: 34, width: 88, height: 34, rx: 5, fill: pitBlk ? '#7f1d1d' : '#172536', stroke: pitBlk ? '#f43f5e' : '#38bdf8', 'stroke-width': 2 }));
    s.appendChild(el('text', { x: 64, y: 55, fill: '#fff', 'font-size': 10, 'font-weight': 700, 'text-anchor': 'middle' }, pitBlk ? 'PITOT BLOCKED' : 'PITOT RAM AIR'));
    s.appendChild(el('rect', { x: 20, y: 126, width: 88, height: 34, rx: 5, fill: !statOk ? '#7f1d1d' : '#065f46', stroke: !statOk ? '#f43f5e' : '#34d399', 'stroke-width': 2 }));
    s.appendChild(el('text', { x: 64, y: 147, fill: '#fff', 'font-size': 10, 'font-weight': 700, 'text-anchor': 'middle' }, altStat ? 'CABIN ALT STAT' : statBlk ? 'STATIC BLOCKED' : 'STATIC PORT'));
    // Tubes (pitot ram air → ASI front; static → altimeter, VSI & ASI back)
    s.appendChild(el('path', { d: 'M108,51 L226,51', fill: 'none', stroke: pitBlk ? '#f43f5e' : '#38bdf8', 'stroke-width': 4, class: pitBlk ? 'eng-flow off' : 'eng-flow' }));
    s.appendChild(el('path', { d: 'M108,143 L178,143 M178,143 L178,63 L226,63 M178,143 L226,118 M178,143 L226,178', fill: 'none', stroke: !statOk ? '#f43f5e' : '#34d399', 'stroke-width': 3.5, class: !statOk ? 'eng-flow off' : 'eng-flow slow' }));
    // Gauges
    const gData = [
      ['AIRSPEED', pitBlk ? 'LIES! ↑climb' : !statOk ? 'ERR' : '110 kt OK', 51, !pitBlk && statOk],
      ['ALTIMETER', !statOk ? 'FROZEN!' : altStat ? '±SLIGHT ERR' : '8,500 ft OK', 118, statOk],
      ['VSI (CLIMB)', !statOk ? 'ZERO!' : '500 fpm OK', 178, statOk],
    ];
    gData.forEach(([nm, val, gy, ok]) => {
      s.appendChild(el('rect', { x: 226, y: gy - 20, width: 112, height: 40, rx: 7, fill: ok ? '#0e1622' : '#3f1d2e', stroke: ok ? '#38bdf8' : '#f43f5e', 'stroke-width': 2 }));
      s.appendChild(el('text', { x: 282, y: gy - 4, fill: '#94a3b8', 'font-size': 8.5, 'text-anchor': 'middle' }, nm));
      s.appendChild(el('text', { x: 282, y: gy + 11, fill: ok ? '#6ee7b7' : '#fda4af', 'font-size': 10.5, 'font-weight': 700, 'text-anchor': 'middle' }, val));
    });
    $('engPitotMsg').innerHTML = !statOk ? '<b style="color:#fda4af">Static blocked!</b> Altimeter freezes &amp; VSI sticks at 0 — pull <b>Alt Static</b> (opens cabin air)!' : pitBlk ? '<b style="color:#fde68a">Pitot iced/wasp-blocked!</b> Airspeed acts like an altimeter (reads fake HIGH when climbing!).' : '<b>All 3 instruments live</b> — zero electricity required!';
  }
  $('engPitBlk')?.addEventListener('click', () => { pitBlk = !pitBlk; $('engPitBlk').setAttribute('aria-pressed', String(pitBlk)); drawPitot(); });
  $('engStatBlk')?.addEventListener('click', () => { statBlk = !statBlk; $('engStatBlk').setAttribute('aria-pressed', String(statBlk)); drawPitot(); });
  $('engAltStat')?.addEventListener('click', () => { altStat = !altStat; $('engAltStat').setAttribute('aria-pressed', String(altStat)); drawPitot(); });

  // ---------- Curated Video Study Cards ----------
  const VIDEOS = [
    { cat: '3D Cutaway', t: 'How a Cessna 172 Works (Full 3D Cutaway)', sub: 'Joyplanes — full internal look at engine, fuel injection, structure & flight controls.', q: 'How a Cessna 172 Works 3D cutaway Joyplanes' },
    { cat: 'Aero Engine', t: 'Lycoming O-360 Moving Cutaway & Animation', sub: 'Real moving cutaway at Oshkosh + 4-stroke horizontally opposed animation.', q: 'Lycoming O-360 moving cutaway animation' },
    { cat: 'Avionics', t: 'Pitot-Static System & Blockages', sub: 'FlightInsight — ram air, static ports, altimeter, airspeed & icing failures.', q: 'FlightInsight pitot static system errors blockage' },
    { cat: 'Wing Structure', t: 'Aluminum Wing Spars, Ribs & Solid Riveting', sub: 'See how Van\'s RV / Zenair CH 750 builders rivet 6061-T6 & 2024-T3 wings.', q: 'Zenair CH 750 Vans RV wing spar ribs solid riveting build' },
    { cat: 'Controls', t: 'Flight Controls, Cables & Turnbuckles Rigging', sub: 'Real stainless 7×19 cables, pulleys, bellcranks & safety wiring explained.', q: 'aircraft flight control cables pulleys turnbuckle safety wire rigging' },
    { cat: 'Balance', t: 'Weight & Balance + CG Envelope Explained', sub: 'Visual walkthrough of forward/aft CG limits, arm × weight, and stall/spin risk.', q: 'aircraft weight and balance CG envelope explained visual' },
  ];
  const vHost = $('engVideos');
  if (vHost) vHost.innerHTML = VIDEOS.map(v => `
    <a class="eng-vid" href="https://www.youtube.com/results?search_query=${encodeURIComponent(v.q)}" target="_blank" rel="noopener">
      <div class="eng-vid-top"><span class="eng-tag b">${esc(v.cat)}</span><span class="eng-play" aria-hidden="true">▶</span></div>
      <b>${esc(v.t)}</b>
      <span>${esc(v.sub)}</span>
      <small>Open on YouTube ↗</small>
    </a>`).join('');

  // Initial render
  drawFuel(); drawElec(); drawPitot(); drawBlueprint(); renderZoneCard(); syncWbPreset(); calcDa(); calcWl(); renderTrouble(); renderRoadmap();
})();

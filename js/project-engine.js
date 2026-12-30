// project-engine.js — Interactive animations, physics calculators, encyclopedia filters,
// substitution matrix, and local roadmap checklist for project-engine.html.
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

  // ISA atmosphere helper (Addis Ababa ≈ 2,350 m)
  function airAt(altM) {
    const h = clamp(Number(altM) || 0, 0, 10000);
    const T = 288.15 - 0.0065 * h;
    const p = 101325 * Math.pow(1 - 2.25577e-5 * h, 5.25588);
    const rho = p / (287.058 * T);
    const a = Math.sqrt(1.4 * 287.058 * T);
    return { T, p, rho, a };
  }

  // ---------- Info modal ----------
  const modal = $('engModal'), mTitle = $('engModalTitle'), mBody = $('engModalBody');
  const closeModal = () => { if (modal) modal.hidden = true; };
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-info-title]');
    if (!btn) return;
    mTitle.textContent = btn.dataset.infoTitle;
    mBody.textContent = btn.dataset.infoBody || '';
    modal.hidden = false;
  });
  $('engModalClose')?.addEventListener('click', closeModal);
  modal?.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
  $('printBtn')?.addEventListener('click', () => window.print());

  // ---------- Roadmap ticks (localStorage) ----------
  const KEY = 'hangarx.project.engine';
  let ticks = {};
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (p && typeof p === 'object' && !Array.isArray(p)) ticks = p;
  } catch { ticks = {}; }
  const saveTicks = () => { try { localStorage.setItem(KEY, JSON.stringify(ticks)); } catch {} };

  function renderSummary() {
    const done = D.ROADMAP.filter(([id]) => ticks[id]).length;
    const total = D.ROADMAP.length;
    const pct = total ? Math.round(100 * done / total) : 0;
    const partCount = D.PARTS.length;
    const subCount = D.SUBS.length;
    $('engKpis').innerHTML = [
      ['Parts explained', `${partCount}`, 'piston · BLDC · propeller'],
      ['Build stages', `${D.STAGES.length}`, 'desk demo → real IC'],
      ['Substitutions', `${subCount}`, 'good · bench only · never'],
      ['Roadmap ticked', `${done} / ${total}`, 'saved on this device'],
    ].map(([l, v, s]) => `<div class="kpi"><span class="kpi-label">${l}</span><span class="kpi-value">${v}</span><span class="kpi-sub">${s}</span></div>`).join('');
    $('engProgress').innerHTML = `<div class="proj-bar"><span>Progress</span><div class="kpi-meter" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div><b>${pct} %</b></div>`;
    $('engRoadCount').textContent = `${done} / ${total}`;
  }

  function renderRoadmap() {
    $('engRoad').innerHTML = D.ROADMAP.map(([id, text]) =>
      `<li><label><input type="checkbox" data-road="${id}"${ticks[id] ? ' checked' : ''}><span>${esc(text)}</span></label></li>`
    ).join('');
    $('engRoad').querySelectorAll('input[data-road]').forEach(cb => cb.onchange = () => {
      ticks[cb.dataset.road] = cb.checked;
      saveTicks(); renderSummary();
    });
    renderSummary();
  }
  $('engRoadClear')?.addEventListener('click', () => {
    ticks = {}; saveTicks(); renderRoadmap();
  });

  // ---------- Safety & First principles ----------
  $('engSafety').innerHTML = D.SAFETY.map(([t, d]) =>
    `<div class="eng-safety-item"><b>${esc(t)}</b><span>${esc(d)}</span></div>`
  ).join('');

  $('engPrinciples').innerHTML = D.FIRST_PRINCIPLES.map(c => `
    <article class="eng-concept">
      <div class="eng-concept-head"><h4>${esc(c.title)}</h4><span class="eng-tag b">${esc(c.tag)}</span></div>
      <div class="eng-formula">${esc(c.formula)}</div>
      <p>${esc(c.body)}</p>
      <div class="eng-ex">${esc(c.example)}</div>
    </article>`).join('');

  // Energy bars
  let energyMode = 'eff';
  function renderEnergy() {
    const items = D.ENERGY_SOURCES.map(e => ({ ...e, val: energyMode === 'eff' ? e.raw * e.eff : e.raw }))
      .sort((a, b) => b.val - a.val);
    const maxV = Math.max(...items.map(i => i.val));
    $('engEnergyBars').innerHTML = items.map(i => `
      <div class="eng-bar-row">
        <div class="eng-bar-top"><b>${esc(i.name)}</b><span class="eng-mono">${i.val.toFixed(2)} MJ/kg${energyMode === 'eff' ? ` (${Math.round(i.eff * 100)}% eff.)` : ''}</span></div>
        <div class="eng-bar-track"><div class="eng-bar-fill" style="width:${Math.max(1.5, (i.val / maxV) * 100)}%;background:${i.color}"></div></div>
        <div class="eng-bar-note">${esc(i.note)}</div>
      </div>`).join('');
  }
  document.querySelectorAll('[data-eng-energy]').forEach(b => b.onclick = () => {
    energyMode = b.dataset.engEnergy;
    document.querySelectorAll('[data-eng-energy]').forEach(x => x.setAttribute('aria-pressed', x === b));
    renderEnergy();
  });
  renderEnergy();

  // ---------- Engine Comparison Table ----------
  const safeBadge = (s, neverLbl = '✕ Theory only', benchLbl = '⚠ Bench / Skill', goodLbl = '✓ Safe / Good') => s === 'good'
    ? `<span class="eng-safe good">${goodLbl}</span>`
    : s === 'bench'
      ? `<span class="eng-safe bench">${benchLbl}</span>`
      : `<span class="eng-safe never">${neverLbl}</span>`;
  $('engCompareTable').innerHTML = `<thead><tr><th>Engine type</th><th>Flies?</th><th>Power / weight</th><th>Efficiency</th><th>Difficulty</th><th>DIY safety</th><th>Notes</th></tr></thead><tbody>${
    D.ENGINE_COMPARE.map(r => `<tr>
      <td><b>${esc(r.name)}</b><br><small style="color:#8f9bb3">${esc(r.fuel)}</small></td>
      <td>${esc(r.fly)}</td><td class="eng-mono">${esc(r.wkg)}</td><td class="eng-mono">${esc(r.eff)}</td>
      <td>${esc(r.diff)}</td><td>${safeBadge(r.safe)}</td><td>${esc(r.summary)}</td>
    </tr>`).join('')
  }</tbody>`;

  // ---------- Interactive Piston Cutaway (4T / 2T / Model Diesel) ----------
  const pSvg = $('engPistonSvg');
  let pCycle = '4t', pAngle = 0, pPlaying = true, pSpeed = 85;
  const CX = 180, CY = 250, CR = 38, ROD = 94, PISTON_W = 86, PISTON_H = 34, CYL_TOP = 88;
  // Build SVG skeleton once
  pSvg.appendChild(el('rect', { x: 118, y: 186, width: 124, height: 120, rx: 52, fill: '#151923', stroke: '#4a556a', 'stroke-width': 3 })); // crankcase
  pSvg.appendChild(el('rect', { x: 132, y: CYL_TOP, width: 96, height: 122, fill: '#0b0e15', stroke: '#556075', 'stroke-width': 4 })); // cyl outer
  // Cooling fins
  for (let i = 0; i < 6; i++) {
    const fy = CYL_TOP + 6 + i * 16;
    pSvg.appendChild(el('rect', { x: 110, y: fy, width: 22, height: 5, rx: 2, fill: '#3c4558' }));
    pSvg.appendChild(el('rect', { x: 228, y: fy, width: 22, height: 5, rx: 2, fill: '#3c4558' }));
  }
  // Cylinder head cap
  pSvg.appendChild(el('path', { d: 'M110,88 L110,66 Q180,50 250,66 L250,88 Z', fill: '#2a3242', stroke: '#6c7a96', 'stroke-width': 2 }));
  // Intake & exhaust ports/passages
  const pInPort = el('path', { d: 'M46,66 L142,66 L154,88 L132,88 L124,78 L46,78 Z', fill: '#14263b', stroke: '#38bdf8', 'stroke-width': 1.5 });
  const pExPort = el('path', { d: 'M314,66 L218,66 L206,88 L228,88 L236,78 L314,78 Z', fill: '#2c1914', stroke: '#fb923c', 'stroke-width': 1.5 });
  pSvg.appendChild(pInPort); pSvg.appendChild(pExPort);
  // 2-stroke side ports (shown only in 2T/diesel mode)
  const p2tEx = el('rect', { x: 224, y: 152, width: 42, height: 18, rx: 3, fill: '#2c1914', stroke: '#fb923c', 'stroke-width': 1.5 });
  const p2tTr = el('path', { d: 'M122,226 C100,205 100,175 135,168 L135,180 C114,185 114,205 134,224 Z', fill: '#14263b', stroke: '#38bdf8', 'stroke-width': 1.5 });
  pSvg.appendChild(p2tEx); pSvg.appendChild(p2tTr);
  // Gas fill inside combustion chamber
  const pGas = el('rect', { x: 136, y: CYL_TOP + 2, width: 88, height: 40, fill: '#38bdf8', opacity: 0.4 });
  pSvg.appendChild(pGas);
  // Crankcase gas tint (2T)
  const pCrankGas = el('circle', { cx: CX, cy: CY, r: 52, fill: '#38bdf8', opacity: 0 });
  pSvg.appendChild(pCrankGas);
  // Valves (4T only)
  const pInValve = el('g'); pInValve.appendChild(el('rect', { x: 147, y: 50, width: 4, height: 40, fill: '#94a3b8' })); pInValve.appendChild(el('rect', { x: 138, y: 88, width: 22, height: 4, rx: 1, fill: '#7dd3fc' }));
  const pExValve = el('g'); pExValve.appendChild(el('rect', { x: 209, y: 50, width: 4, height: 40, fill: '#94a3b8' })); pExValve.appendChild(el('rect', { x: 200, y: 88, width: 22, height: 4, rx: 1, fill: '#fdba74' }));
  pSvg.appendChild(pInValve); pSvg.appendChild(pExValve);
  // Spark plug / contra-piston
  const pPlug = el('g');
  pPlug.appendChild(el('rect', { x: 175, y: 36, width: 10, height: 34, rx: 2, fill: '#e5e7eb', stroke: '#6b7280' }));
  pPlug.appendChild(el('rect', { x: 178, y: 70, width: 4, height: 14, fill: '#94a3b8' }));
  pSvg.appendChild(pPlug);
  const pSpark = el('circle', { cx: 180, cy: 90, r: 10, fill: '#fde047', opacity: 0 });
  pSvg.appendChild(pSpark);
  const pContra = el('rect', { x: 137, y: 88, width: 86, height: 10, rx: 2, fill: '#f1ab15', opacity: 0 });
  pSvg.appendChild(pContra);
  // Crank counterweight + disc
  const pCrankG = el('g');
  pCrankG.appendChild(el('circle', { cx: 0, cy: 0, r: 46, fill: '#222836', stroke: '#5c6880', 'stroke-width': 2 }));
  pCrankG.appendChild(el('path', { d: 'M-30,10 A34,34 0 1,0 30,10 Z', fill: '#475569' }));
  pCrankG.appendChild(el('circle', { cx: 0, cy: -CR, r: 8, fill: '#f1ab15', stroke: '#000', 'stroke-width': 1.5 }));
  pCrankG.appendChild(el('circle', { cx: 0, cy: 0, r: 7, fill: '#cbd5e1', stroke: '#000', 'stroke-width': 1.5 }));
  pSvg.appendChild(pCrankG);
  // Connecting rod
  const pRod = el('line', { stroke: '#d1d5db', 'stroke-width': 11, 'stroke-linecap': 'round' });
  const pRodIn = el('line', { stroke: '#64748b', 'stroke-width': 4, 'stroke-linecap': 'round' });
  pSvg.appendChild(pRod); pSvg.appendChild(pRodIn);
  // Piston
  const pPiston = el('g');
  pPiston.appendChild(el('rect', { x: -PISTON_W / 2, y: 0, width: PISTON_W, height: PISTON_H, rx: 3, fill: '#cbd5e1', stroke: '#475569', 'stroke-width': 2 }));
  pPiston.appendChild(el('line', { x1: -PISTON_W / 2, y1: 6, x2: PISTON_W / 2, y2: 6, stroke: '#1f2937', 'stroke-width': 2.5 }));
  pPiston.appendChild(el('line', { x1: -PISTON_W / 2, y1: 12, x2: PISTON_W / 2, y2: 12, stroke: '#1f2937', 'stroke-width': 2.5 }));
  pPiston.appendChild(el('circle', { cx: 0, cy: 20, r: 6, fill: '#f1ab15', stroke: '#111', 'stroke-width': 1.5 }));
  pSvg.appendChild(pPiston);
  // Labels
  const pLblIn = el('text', { x: 46, y: 58, fill: '#7dd3fc', 'font-size': 11, 'font-weight': 700 }, 'INTAKE');
  const pLblEx = el('text', { x: 266, y: 58, fill: '#fdba74', 'font-size': 11, 'font-weight': 700 }, 'EXHAUST');
  const pLblTr = el('text', { x: 34, y: 185, fill: '#7dd3fc', 'font-size': 10, 'font-weight': 700 }, 'TRANSFER');
  const pLbl2E = el('text', { x: 274, y: 165, fill: '#fdba74', 'font-size': 10, 'font-weight': 700 }, 'EXHAUST');
  pSvg.appendChild(pLblIn); pSvg.appendChild(pLblEx); pSvg.appendChild(pLblTr); pSvg.appendChild(pLbl2E);

  function updatePiston() {
    const a4 = ((pAngle % 720) + 720) % 720;
    const th = (a4 % 360) * Math.PI / 180;
    // Crankpin coords (0 deg = TDC straight up)
    const pinX = CX + CR * Math.sin(th);
    const pinY = CY - CR * Math.cos(th);
    const dy = Math.sqrt(Math.max(1, ROD * ROD - (pinX - CX) * (pinX - CX)));
    const wPinY = pinY - dy;
    const crownY = wPinY - 20;

    pCrankG.setAttribute('transform', `translate(${CX},${CY}) rotate(${a4 % 360})`);
    pRod.setAttribute('x1', pinX); pRod.setAttribute('y1', pinY); pRod.setAttribute('x2', CX); pRod.setAttribute('y2', wPinY);
    pRodIn.setAttribute('x1', pinX); pRodIn.setAttribute('y1', pinY); pRodIn.setAttribute('x2', CX); pRodIn.setAttribute('y2', wPinY);
    pPiston.setAttribute('transform', `translate(${CX},${crownY})`);

    const gasTop = pCycle === 'diesel' ? 98 : CYL_TOP + 2;
    pGas.setAttribute('y', gasTop);
    pGas.setAttribute('height', Math.max(4, crownY - gasTop));

    const is4 = pCycle === '4t';
    pInPort.style.display = is4 ? '' : 'none'; pExPort.style.display = is4 ? '' : 'none';
    pInValve.style.display = is4 ? '' : 'none'; pExValve.style.display = is4 ? '' : 'none';
    pLblIn.style.display = is4 ? '' : 'none'; pLblEx.style.display = is4 ? '' : 'none';
    p2tEx.style.display = is4 ? 'none' : ''; p2tTr.style.display = is4 ? 'none' : '';
    pLblTr.style.display = is4 ? 'none' : ''; pLbl2E.style.display = is4 ? 'none' : '';
    pPlug.style.display = pCycle === 'diesel' ? 'none' : '';
    pContra.setAttribute('opacity', pCycle === 'diesel' ? 0.95 : 0);

    let phase = '', desc = '', gCol = '#38bdf8', gOp = 0.25, spOp = 0, inV = 0, exV = 0, cOp = 0;
    if (is4) {
      if (a4 < 180) {
        phase = '1 · Intake'; gCol = '#38bdf8'; gOp = 0.42; inV = Math.sin(a4 * Math.PI / 180) * 11;
        desc = 'Intake valve opens. Piston moves DOWN, pulling fresh air + fuel vapor into the cylinder.';
      } else if (a4 < 360) {
        phase = '2 · Compression'; gCol = '#facc15'; gOp = 0.28 + ((a4 - 180) / 180) * 0.52;
        if (a4 > 342) spOp = 1;
        desc = 'Both valves closed. Piston squeezes the mixture up into a tiny dome — right before TDC the spark fires!';
      } else if (a4 < 540) {
        phase = '3 · Power (Ignition!)'; gCol = '#f97316'; gOp = 0.9 - ((a4 - 360) / 180) * 0.45;
        if (a4 < 382) spOp = 1 - (a4 - 360) / 22;
        desc = 'Burning gas skyrockets in pressure and shoves the piston DOWN — this is the ONLY stroke that makes torque.';
      } else {
        phase = '4 · Exhaust'; gCol = '#94a3b8'; gOp = 0.35; exV = Math.sin((a4 - 540) * Math.PI / 180) * 11;
        desc = 'Exhaust valve opens. Piston pushes spent smoke out so the next 4-stroke cycle starts clean.';
      }
      pInValve.setAttribute('transform', `translate(0,${inV})`);
      pExValve.setAttribute('transform', `translate(0,${exV})`);
    } else {
      const a2 = a4 % 360;
      if (a2 < 115) {
        phase = pCycle === 'diesel' ? '1 · Power (Auto-ignited!)' : '1 · Power';
        gCol = '#f97316'; gOp = 0.85 - (a2 / 115) * 0.3; cOp = 0.38;
        if (pCycle === '2t' && a2 < 20) spOp = 1 - a2 / 20;
        desc = 'Hot expanding gas pushes piston down. At the same time, the bottom of the piston compresses fresh mixture inside the airtight crankcase!';
      } else if (a2 < 245) {
        phase = '2 · Exhaust & Transfer'; gCol = '#38bdf8'; gOp = 0.45; cOp = 0.12;
        desc = 'Piston uncovers exhaust slot first, then transfer slot: pressurized fresh mix rushes UP from the crankcase and kicks old smoke out.';
      } else {
        phase = pCycle === 'diesel' ? '3 · High-Compression Ignition' : '3 · Compression';
        gCol = '#facc15'; gOp = 0.3 + ((a2 - 245) / 115) * 0.6; cOp = 0.25;
        if (pCycle === '2t' && a2 > 342) spOp = 1;
        if (pCycle === 'diesel' && a2 > 348) { gCol = '#ff6b35'; spOp = 0.85; }
        desc = pCycle === 'diesel'
          ? 'Both slots covered. Squeeze ratio ~16–20:1 heats kerosene/ether until it self-ignites near the brass contra-piston — NO spark plug!'
          : 'Piston covers both slots and squeezes fresh charge up into the head while sucking new charge into the crankcase below.';
      }
    }
    pGas.setAttribute('fill', gCol); pGas.setAttribute('opacity', gOp.toFixed(2));
    pSpark.setAttribute('opacity', spOp.toFixed(2));
    pCrankGas.setAttribute('opacity', cOp.toFixed(2));
    $('engPPhase').textContent = phase;
    $('engPAngle').textContent = `${Math.round(is4 ? a4 : a4 % 360)}° · ${Math.abs((a4 % 360) - 180) < 12 ? 'BDC' : (a4 % 360 < 12 || a4 % 360 > 348 ? 'TDC' : 'mid')}`;
    $('engPDesc').textContent = desc;
    $('engPAngleSlider').value = Math.round(a4);
  }
  document.querySelectorAll('[data-pcycle]').forEach(b => b.onclick = () => {
    pCycle = b.dataset.pcycle;
    document.querySelectorAll('[data-pcycle]').forEach(x => x.setAttribute('aria-pressed', x === b));
    updatePiston();
  });
  $('engPPlay').onclick = () => { pPlaying = !pPlaying; $('engPPlay').textContent = pPlaying ? 'Pause' : 'Play'; };
  document.querySelectorAll('[data-pstep]').forEach(b => b.onclick = () => {
    pPlaying = false; $('engPPlay').textContent = 'Play';
    const st = Number(b.dataset.pstep);
    pAngle = pCycle === '4t' ? st * 180 + 45 : (st === 0 ? 180 : st === 1 ? 300 : st === 2 ? 25 : 155);
    updatePiston();
  });
  $('engPAngleSlider').oninput = e => { pPlaying = false; $('engPPlay').textContent = 'Play'; pAngle = Number(e.target.value); updatePiston(); };
  $('engPSpeed').oninput = e => { pSpeed = Number(e.target.value); $('engPSpeedVal').textContent = `${pSpeed}°/s`; };

  // ---------- Interactive BLDC 12N14P Outrunner Cutaway ----------
  const mSvg = $('engMotorSvg');
  let mAngle = 0, mPlaying = true, mSpeed = 45, mDir = 1, mStep = 0;
  const MC = 180;
  const PHASE_MAP = ['A', 'a', 'b', 'B', 'C', 'c', 'a', 'A', 'B', 'b', 'c', 'C'];
  const PCOL = { A: '#f1ab15', B: '#34d399', C: '#38bdf8' };
  // 6-step commutation: [active+, active-, label, note]
  const COMM = [
    ['A', 'B', 'Step 1 · U+ V−', 'Phase U pushes N, Phase V pulls S. Magnets chase the field clockwise by 1 electrical step!'],
    ['A', 'C', 'Step 2 · U+ W−', 'Current shifts from V to W. Notice Phase V is unpowered right now — the ESC listens to V for back-EMF timing!'],
    ['B', 'C', 'Step 3 · V+ W−', 'Phase V energizes +, U goes silent (ESC reads back-EMF on U).'],
    ['B', 'A', 'Step 4 · V+ U−', 'Magnetic field rotates further smoothly — zero brushes, zero friction sparks.'],
    ['C', 'A', 'Step 5 · W+ U−', 'W drives + while U flips negative, pulling the next magnet pair around.'],
    ['C', 'B', 'Step 6 · W+ V−', 'Completes 1 electrical revolution. For 14 magnets (7 pole pairs), it takes 7 electrical cycles for 1 full mechanical turn!'],
  ];
  // Outer rotating bell + 14 N/S magnets
  const mBell = el('g');
  mBell.appendChild(el('circle', { cx: 0, cy: 0, r: 146, fill: 'none', stroke: '#64748b', 'stroke-width': 12 })); // mild steel flux ring
  mBell.appendChild(el('circle', { cx: 0, cy: 0, r: 138, fill: '#0b0e16', opacity: 0.9 }));
  for (let i = 0; i < 14; i++) {
    const a0 = (i * 360 / 14 + 2.5) * Math.PI / 180;
    const a1 = ((i + 1) * 360 / 14 - 2.5) * Math.PI / 180;
    const rO = 136, rI = 118;
    const isN = i % 2 === 0;
    const d = `M${rO * Math.cos(a0)},${rO * Math.sin(a0)} A${rO},${rO} 0 0,1 ${rO * Math.cos(a1)},${rO * Math.sin(a1)} L${rI * Math.cos(a1)},${rI * Math.sin(a1)} A${rI},${rI} 0 0,0 ${rI * Math.cos(a0)},${rI * Math.sin(a0)} Z`;
    mBell.appendChild(el('path', { d, fill: isN ? '#e11d48' : '#2563eb', stroke: '#111827', 'stroke-width': 1 }));
    const am = (a0 + a1) / 2;
    mBell.appendChild(el('text', {
      x: 127 * Math.cos(am), y: 127 * Math.sin(am) + 3.5, fill: '#fff',
      'font-size': 9.5, 'font-weight': 700, 'text-anchor': 'middle'
    }, isN ? 'N' : 'S'));
  }
  const mBellWrap = el('g', { transform: `translate(${MC},${MC})` });
  mBellWrap.appendChild(mBell);
  mSvg.appendChild(mBellWrap);
  // Stator (fixed 12 teeth)
  const mStator = el('g', { transform: `translate(${MC},${MC})` });
  mStator.appendChild(el('circle', { cx: 0, cy: 0, r: 50, fill: '#334155', stroke: '#64748b', 'stroke-width': 2 }));
  const toothEls = [];
  for (let i = 0; i < 12; i++) {
    const ang = i * 30;
    const g = el('g', { transform: `rotate(${ang})` });
    g.appendChild(el('rect', { x: 46, y: -7.5, width: 52, height: 15, rx: 2, fill: '#475569', stroke: '#1f2937' }));
    g.appendChild(el('rect', { x: 96, y: -12, width: 10, height: 24, rx: 3, fill: '#64748b', stroke: '#94a3b8', 'stroke-width': 1 }));
    const coil = el('rect', { x: 56, y: -12.5, width: 34, height: 25, rx: 4, fill: '#1e293b', stroke: '#334155', 'stroke-width': 2 });
    const ph = PHASE_MAP[i];
    const lbl = el('text', { x: 73, y: 4, fill: '#fff', 'font-size': 11, 'font-weight': 700, 'text-anchor': 'middle', transform: `rotate(${-ang} 73 0)` }, ph);
    g.appendChild(coil); g.appendChild(lbl);
    mStator.appendChild(g);
    toothEls.push({ coil, lbl, ph, base: ph.toUpperCase(), dir: ph === ph.toUpperCase() ? 1 : -1 });
  }
  mStator.appendChild(el('circle', { cx: 0, cy: 0, r: 22, fill: '#1f2937', stroke: '#94a3b8', 'stroke-width': 2 }));
  mStator.appendChild(el('circle', { cx: 0, cy: 0, r: 10, fill: '#cbd5e1' })); // shaft
  mSvg.appendChild(mStator);

  function updateMotor() {
    const [pos, neg, label, note] = COMM[mStep];
    mBell.setAttribute('transform', `rotate(${mAngle.toFixed(1)})`);
    toothEls.forEach(t => {
      let col = '#1e293b', op = 0.7, str = '#334155';
      if (t.base === pos) { col = PCOL[t.base]; op = 1; str = '#fff'; }
      else if (t.base === neg) { col = PCOL[t.base]; op = 0.48; str = '#fca5a5'; }
      t.coil.setAttribute('fill', col);
      t.coil.setAttribute('opacity', op);
      t.coil.setAttribute('stroke', str);
      t.lbl.setAttribute('fill', t.base === pos ? '#000' : '#fff');
    });
    $('engMPhase').textContent = label;
    $('engMAngle').textContent = `${Math.round(((mAngle % 360) + 360) % 360)}° mech`;
    $('engMDesc').textContent = note;
    $('engMStep').textContent = `Next step (${mStep + 1}/6)`;
  }
  $('engMPlay').onclick = () => { mPlaying = !mPlaying; $('engMPlay').textContent = mPlaying ? 'Pause' : 'Play'; };
  $('engMStep').onclick = () => {
    mPlaying = false; $('engMPlay').textContent = 'Play';
    mStep = (mStep + 1) % 6;
    mAngle += mDir * (360 / 42);
    updateMotor();
  };
  $('engMDir').onclick = () => { mDir *= -1; $('engMDir').textContent = `Dir: ${mDir > 0 ? 'CW' : 'CCW'}`; };
  $('engMSpeed').oninput = e => { mSpeed = Number(e.target.value); $('engMSpeedVal').textContent = `${mSpeed}°/s`; };

  // ---------- Propeller Airfoil Diagram ----------
  function updatePropDiagram() {
    const pitch = Number($('engPropPitch').value);
    const vFwd = Number($('engPropV').value);
    const vRot = 24; // representative section speed at ~70% radius (m/s)
    const windAng = Math.atan2(vFwd, vRot) * 180 / Math.PI;
    const aoa = pitch - windAng;
    $('engPropPitchVal').textContent = `${pitch}°`;
    $('engPropVVal').textContent = `${vFwd} m/s`;
    $('engPropReadout').textContent = `α = ${aoa.toFixed(1)}°`;
    const st = $('engPropState');
    if (aoa > 16) { st.className = 'eng-note-box'; st.innerHTML = `<b>Stalling!</b> Angle of attack (${aoa.toFixed(1)}°) is too steep — airflow separates, drag spikes, thrust drops. Lower blade angle or speed up forward.`; }
    else if (aoa < 1) { st.className = 'eng-note-box'; st.innerHTML = `<b>Zero / Negative thrust (windmilling).</b> Forward speed outruns the blade pitch — add more pitch or RPM!`; }
    else { st.className = 'eng-done-box'; st.innerHTML = `<b>Healthy flying bite!</b> Lift tilts forward as clean thrust (α = ${aoa.toFixed(1)}° sits inside the sweet spot of 3–13°).`; }

    const s = $('engPropSvg');
    s.innerHTML = '';
    const ox = 200, oy = 110;
    // Reference rotation plane
    s.appendChild(el('line', { x1: 60, y1: oy, x2: 380, y2: oy, stroke: '#334155', 'stroke-dasharray': '5 4' }));
    s.appendChild(el('text', { x: 382, y: oy + 4, fill: '#64748b', 'font-size': 10 }, 'Rotation plane'));
    // Relative wind arrow
    const waRad = windAng * Math.PI / 180;
    const wx = ox - 115 * Math.cos(waRad), wy = oy - 75 * Math.sin(waRad);
    s.appendChild(el('line', { x1: wx, y1: wy, x2: ox, y2: oy, stroke: '#38bdf8', 'stroke-width': 2.5 }));
    s.appendChild(el('text', { x: Math.max(8, wx - 10), y: wy - 6, fill: '#7dd3fc', 'font-size': 11, 'font-weight': 700 }, `Wind (${windAng.toFixed(0)}°)`));
    // Airfoil chord rotated by pitch
    const blade = el('g', { transform: `translate(${ox},${oy}) rotate(${pitch})` });
    blade.appendChild(el('path', { d: 'M-52,0 C-40,-14 15,-11 54,0 C20,4 -30,7 -52,0 Z', fill: aoa > 16 ? '#991b1b' : '#f1ab15', stroke: '#fff', 'stroke-width': 1.2 }));
    s.appendChild(blade);
    // Forward thrust vector arrow
    const thrustLen = clamp(aoa * 5.2, -20, 68);
    s.appendChild(el('line', { x1: ox, y1: oy, x2: ox, y2: oy - thrustLen, stroke: aoa > 16 ? '#fda4af' : '#34d399', 'stroke-width': 3.5 }));
    s.appendChild(el('text', { x: ox + 8, y: oy - Math.max(20, thrustLen), fill: aoa > 16 ? '#fda4af' : '#6ee7b7', 'font-size': 11, 'font-weight': 700 }, 'THRUST (Lift)'));
    // Torque drag arrow
    s.appendChild(el('line', { x1: ox, y1: oy, x2: ox + 55, y2: oy, stroke: '#fb923c', 'stroke-width': 2.5 }));
    s.appendChild(el('text', { x: ox + 10, y: oy + 16, fill: '#fdba74', 'font-size': 10.5 }, 'Drag (needs torque)'));
  }
  $('engPropPitch').oninput = updatePropDiagram;
  $('engPropV').oninput = updatePropDiagram;
  updatePropDiagram();

  // Animation loop (paused gracefully when tab hidden)
  let lastT = performance.now();
  function tick(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (!document.hidden) {
      if (pPlaying) { pAngle = (pAngle + pSpeed * dt) % 720; updatePiston(); }
      if (mPlaying) {
        mAngle += mDir * mSpeed * dt;
        const newStep = Math.floor((((mAngle % (360 / 7)) + 360 / 7) % (360 / 7)) / (360 / 42)) % 6;
        if (newStep !== mStep) mStep = mDir > 0 ? newStep : (5 - newStep);
        updateMotor();
      }
    }
    requestAnimationFrame(tick);
  }
  updatePiston(); updateMotor();
  requestAnimationFrame(tick);

  // ---------- Part-by-Part Encyclopedia ----------
  let partFam = 'all', partQ = '';
  const FAM_LBL = { piston: 'Piston IC', bldc: 'Electric BLDC', prop: 'Propeller' };
  $('engPartBar').innerHTML = `
    <div class="seg" role="group" aria-label="Filter part family">
      <button class="seg-btn" type="button" data-pfam="all" aria-pressed="true">All (${D.PARTS.length})</button>
      <button class="seg-btn" type="button" data-pfam="piston" aria-pressed="false">Piston (${D.PARTS.filter(p => p.fam === 'piston').length})</button>
      <button class="seg-btn" type="button" data-pfam="bldc" aria-pressed="false">Electric (${D.PARTS.filter(p => p.fam === 'bldc').length})</button>
      <button class="seg-btn" type="button" data-pfam="prop" aria-pressed="false">Propeller (${D.PARTS.filter(p => p.fam === 'prop').length})</button>
    </div>
    <input class="eng-search" id="engPartSearch" type="search" placeholder="Search parts, e.g. rings, magnet…">
    <span class="spacer"></span>
    <button class="btn sm" type="button" id="engPartsToggle">Expand all</button>`;

  function renderParts() {
    const q = partQ.trim().toLowerCase();
    const list = D.PARTS.filter(p => (partFam === 'all' || p.fam === partFam) &&
      (!q || (p.name + ' ' + p.role + ' ' + p.sub + ' ' + p.fail).toLowerCase().includes(q)));
    $('engPartCount').textContent = `${list.length} / ${D.PARTS.length}`;
    $('engPartsGrid').innerHTML = list.map((p, idx) => `
      <details class="eng-part"${idx < 2 && q ? ' open' : ''}>
        <summary><span class="eng-tag ${p.fam === 'piston' ? 'y' : p.fam === 'bldc' ? 'b' : 'g'}">${FAM_LBL[p.fam]}</span><span>${esc(p.name)}</span></summary>
        <div class="eng-part-body">
          <dl class="eng-kv">
            <dt>Job</dt><dd>${esc(p.role)}</dd>
            <dt>Stress</dt><dd>${esc(p.stress)}</dd>
            <dt>Tolerance</dt><dd class="eng-mono" style="font-size:11.8px">${esc(p.tol)}</dd>
          </dl>
          <dl class="eng-kv warn"><dt>Breaks first</dt><dd>${esc(p.fail)}</dd></dl>
          <dl class="eng-kv"><dt>Substitute</dt><dd>${esc(p.sub)}</dd></dl>
          <dl class="eng-kv fly"><dt>For flight</dt><dd>${esc(p.fly)}</dd></dl>
        </div>
      </details>`).join('') || '<p class="hint">No part matches that search.</p>';
  }
  $('engPartBar').querySelectorAll('[data-pfam]').forEach(b => b.onclick = () => {
    partFam = b.dataset.pfam;
    $('engPartBar').querySelectorAll('[data-pfam]').forEach(x => x.setAttribute('aria-pressed', x === b));
    renderParts();
  });
  $('engPartSearch').oninput = e => { partQ = e.target.value; renderParts(); };
  $('engPartsToggle').onclick = () => {
    const boxes = [...document.querySelectorAll('.eng-part')];
    const anyOpen = boxes.some(d => d.open);
    boxes.forEach(d => d.open = !anyOpen);
    $('engPartsToggle').textContent = anyOpen ? 'Expand all' : 'Collapse all';
  };
  renderParts();

  // ---------- Step-by-Step Build Stages ----------
  let activeStage = 's1';
  $('engStageTabs').innerHTML = `<div class="seg" role="group" aria-label="Build stage">${
    D.STAGES.map(s => `<button class="seg-btn" type="button" data-stage="${s.id}" aria-pressed="${s.id === activeStage}">${esc(s.badge.split(' · ')[0])}: ${esc(s.id === 's1' ? 'Desk DC' : s.id === 's2' ? 'Flyable BLDC' : s.id === 's3' ? 'Piston Trainer' : 'Real IC')}</button>`).join('')
  }</div>`;
  function renderStage() {
    const s = D.STAGES.find(x => x.id === activeStage) || D.STAGES[0];
    $('engStageView').innerHTML = `
      <div class="eng-stage-panel">
        <div class="eng-stage-head">
          <div>
            <div class="eng-hero-badges" style="margin:0 0 4px">
              <span class="eng-tag y">${esc(s.badge)}</span>
              <span class="eng-tag ${s.id === 's4' ? 'r' : 'g'}">${esc(s.level)}</span>
            </div>
            <h4>${esc(s.title)}</h4>
            <p>${esc(s.goal)}</p>
          </div>
          <span class="eng-tag b">${esc(s.canFly)}</span>
        </div>
        <div><h4 class="proj-h4" style="margin-bottom:6px">What you need</h4><ul class="eng-mat-list">${s.materials.map(m => `<li>${esc(m)}</li>`).join('')}</ul></div>
        <ol class="eng-steps">${s.steps.map(([t, d]) => `<li class="eng-step"><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join('')}</ol>
        <div class="eng-done-box"><b>Done when:</b> ${esc(s.done)}</div>
        <div class="eng-note-box"><b>Watch out:</b> ${esc(s.note)}</div>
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
    <div class="seg" role="group" aria-label="Subsystem">
      ${[['all', 'All'], ['piston', 'Piston'], ['bldc', 'Electric'], ['prop', 'Propeller'], ['tools', 'Tools']].map(([k, l]) =>
        `<button class="seg-btn" type="button" data-scat="${k}" aria-pressed="${k === 'all'}">${l}</button>`).join('')}
    </div>
    <div class="seg" role="group" aria-label="Safety">
      ${[['all', 'Any safety'], ['good', '✓ Good'], ['bench', '⚠ Bench only'], ['never', '✕ Never']].map(([k, l]) =>
        `<button class="seg-btn" type="button" data-ssafe="${k}" aria-pressed="${k === 'all'}">${l}</button>`).join('')}
    </div>`;
  function renderSubs() {
    const list = D.SUBS.filter(r => (subCat === 'all' || r.cat === subCat) && (subSafe === 'all' || r.safe === subSafe));
    $('engSubCount').textContent = `${list.length} / ${D.SUBS.length}`;
    $('engSubTable').innerHTML = `<thead><tr><th>Part</th><th>Substitute / Scrap Idea</th><th>Where to find it</th><th>Verdict</th><th>Why</th></tr></thead><tbody>${
      list.map(r => `<tr><td><b>${esc(r.part)}</b></td><td>${esc(r.sub)}</td><td>${esc(r.src)}</td><td>${safeBadge(r.safe, '✕ Never', '⚠ Bench only', '✓ Good')}</td><td>${esc(r.why)}</td></tr>`).join('')
    }</tbody>`;
  }
  $('engSubBar').querySelectorAll('[data-scat]').forEach(b => b.onclick = () => {
    subCat = b.dataset.scat;
    $('engSubBar').querySelectorAll('[data-scat]').forEach(x => x.setAttribute('aria-pressed', x === b));
    renderSubs();
  });
  $('engSubBar').querySelectorAll('[data-ssafe]').forEach(b => b.onclick = () => {
    subSafe = b.dataset.ssafe;
    $('engSubBar').querySelectorAll('[data-ssafe]').forEach(x => x.setAttribute('aria-pressed', x === b));
    renderSubs();
  });
  renderSubs();

  // ---------- Calculators ----------
  const outCard = (lbl, val, cls = '') => `<div class="eng-out ${cls}"><small>${lbl}</small><b>${val}</b></div>`;

  function calcPiston() {
    const bore = clamp(Number($('cpBore').value) || 18, 5, 120);
    const stroke = clamp(Number($('cpStroke').value) || 16, 5, 120);
    const cyl = clamp(Math.round(Number($('cpCyl').value) || 1), 1, 8);
    const rpm = clamp(Number($('cpRpm').value) || 10000, 500, 25000);
    const cyc = $('cpCycle').value;
    const clr = clamp(Number($('cpClear').value) || 0.55, 0.05, 50);
    const alt = clamp(Number($('cpAlt').value) || 0, 0, 5000);
    const ve = clamp(Number($('cpVe').value) || 65, 30, 110);
    const { rho } = airAt(alt);
    const vs1 = (Math.PI / 4) * (bore / 10) ** 2 * (stroke / 10); // cc
    const vTot = vs1 * cyl;
    const cr = (vs1 + clr) / clr;
    const mps = 2 * (stroke / 1000) * (rpm / 60);
    const bmep = (cyc === '2t' ? 5.0e5 : 6.5e5) * (ve / 80) * (rho / 1.225);
    const pW = bmep * (vTot * 1e-6) * (rpm / 60) / (cyc === '2t' ? 1 : 2);
    const tau = pW / (2 * Math.PI * rpm / 60);
    $('cpOut').innerHTML = [
      outCard('Displacement', `${vTot.toFixed(2)} cc`),
      outCard('Compression ratio', `${cr.toFixed(1)} : 1`, cr > 13 && cyc === '2t' ? 'warn' : ''),
      outCard('Air density <span class="eng-sym">ρ</span>', `${rho.toFixed(3)} kg/m³ (${Math.round(100 * rho / 1.225)}%)`),
      outCard('Mean piston speed', `${mps.toFixed(1)} m/s`, mps > 16 ? 'warn' : 'good'),
      outCard('Est. shaft power', `${Math.round(pW)} W (${(pW / 745.7).toFixed(2)} hp)`),
      outCard('Est. torque', `${tau.toFixed(2)} N·m`),
    ].join('');
  }
  ['cpBore', 'cpStroke', 'cpCyl', 'cpRpm', 'cpCycle', 'cpClear', 'cpAlt', 'cpVe'].forEach(id => $(id).addEventListener('input', calcPiston));
  calcPiston();

  function calcMotor() {
    const dia = clamp(Number($('cmDia').value) || 22, 10, 80);
    const h = clamp(Number($('cmH').value) || 12, 4, 40);
    const turns = clamp(Math.round(Number($('cmTurns').value) || 12), 3, 60);
    const term = $('cmTerm').value;
    const cells = Number($('cmCells').value) || 3;
    const poles = Number($('cmPoles').value) || 14;
    const wyeKv = (3650000 / (dia * h * turns)) * Math.sqrt(14 / poles);
    const kv = term === 'delta' ? wyeKv * Math.sqrt(3) : wyeKv;
    const v = cells * 3.7;
    const rpm = kv * v;
    const seq = poles === 14
      ? '12N14P dLRK: A a b B C c a A B b c C (lowercase = reverse wind)'
      : poles === 12
        ? '9N12P dLRK: A B C A B C A B C'
        : '12N10P dLRK: A a b B C c a A B b c C (same pattern, spins opposite way)';
    $('cmOut').innerHTML = [
      outCard('Estimated Kv', `~${Math.round(kv)} RPM/V`, 'good'),
      outCard(`Unloaded @ ${cells}S`, `~${Math.round(rpm).toLocaleString('en-US')} RPM`),
      outCard('Loaded (~78%)', `~${Math.round(rpm * 0.78).toLocaleString('en-US')} RPM`),
      outCard('Termination', term === 'wye' ? 'Wye (higher torque)' : 'Delta (1.73× faster)'),
    ].join('');
    $('cmSeq').textContent = seq;
  }
  ['cmDia', 'cmH', 'cmTurns', 'cmTerm', 'cmCells', 'cmPoles'].forEach(id => $(id).addEventListener('input', calcMotor));
  calcMotor();

  function calcProp() {
    const D_in = clamp(Number($('prDia').value) || 10, 3, 40);
    const P_in = clamp(Number($('prPitch').value) || 4.5, 2, 24);
    const rpm = clamp(Number($('prRpm').value) || 8500, 1000, 30000);
    const alt = clamp(Number($('prAlt').value) || 0, 0, 5000);
    const eff = clamp(Number($('prEff').value) || 65, 40, 85) / 100;
    const mass = clamp(Number($('prMass').value) || 1200, 100, 15000);
    const { rho, a } = airAt(alt);
    const Dm = D_in * 0.0254, Pm = P_in * 0.0254;
    const area = Math.PI * Dm * Dm / 4;
    const vPitch = (rpm / 60) * Pm;
    const thrustN = rho * area * (vPitch * vPitch) * Math.pow(D_in / (3.29546 * P_in), 1.5);
    const thrustG = thrustN / 9.80665 * 1000;
    const vi = Math.sqrt(Math.max(0.01, thrustN / (2 * rho * area)));
    const pShaft = (thrustN * vi) / eff;
    const vTip = Math.PI * Dm * (rpm / 60);
    const mach = vTip / a;
    const twr = thrustG / mass;
    $('prOut').innerHTML = [
      outCard('Static thrust', `${Math.round(thrustG)} g (${thrustN.toFixed(1)} N)`, twr >= 0.8 ? 'good' : ''),
      outCard('Thrust : Weight', `${twr.toFixed(2)} : 1`, twr >= 0.55 ? 'good' : 'warn'),
      outCard('Est. shaft power', `${Math.round(pShaft)} W`),
      outCard('Tip speed', `${Math.round(vTip)} m/s (M ${mach.toFixed(2)})`, mach > 0.68 ? 'warn' : 'good'),
      outCard('Pitch speed', `${vPitch.toFixed(1)} m/s (${Math.round(vPitch * 3.6)} km/h)`),
      outCard('Air density <span class="eng-sym">ρ</span>', `${rho.toFixed(3)} kg/m³ (${Math.round(100 * rho / 1.225)}%)`),
    ].join('');
  }
  ['prDia', 'prPitch', 'prRpm', 'prAlt', 'prEff', 'prMass'].forEach(id => $(id).addEventListener('input', calcProp));
  calcProp();

  // ---------- Clearances ----------
  $('engClearTable').innerHTML = `<thead><tr><th>Fit / Clearance</th><th>Typical target</th><th>Why it matters</th></tr></thead><tbody>${
    D.CLEARANCES.map(([a, b, c]) => `<tr><td><b>${esc(a)}</b></td><td class="eng-mono" style="color:var(--y)">${esc(b)}</td><td>${esc(c)}</td></tr>`).join('')
  }</tbody>`;

  // ---------- Troubleshooting ----------
  let trCat = 'all';
  $('engTroubleBar').innerHTML = `<div class="seg" role="group" aria-label="Troubleshooting filter">${
    [['all', 'All'], ['piston', 'Piston IC'], ['bldc', 'Electric BLDC'], ['prop', 'Propeller']].map(([k, l]) =>
      `<button class="seg-btn" type="button" data-tcat="${k}" aria-pressed="${k === 'all'}">${l}</button>`).join('')
  }</div>`;
  function renderTrouble() {
    const list = D.TROUBLE.filter(r => trCat === 'all' || r.cat === trCat);
    $('engTroubleCount').textContent = `${list.length}`;
    $('engTroubleTable').innerHTML = `<thead><tr><th>Symptom</th><th>Likely cause</th><th>Fix / check</th></tr></thead><tbody>${
      list.map(r => `<tr><td><b>${esc(r.sym)}</b></td><td>${esc(r.cause)}</td><td>${esc(r.fix)}</td></tr>`).join('')
    }</tbody>`;
  }
  $('engTroubleBar').querySelectorAll('[data-tcat]').forEach(b => b.onclick = () => {
    trCat = b.dataset.tcat;
    $('engTroubleBar').querySelectorAll('[data-tcat]').forEach(x => x.setAttribute('aria-pressed', x === b));
    renderTrouble();
  });
  renderTrouble();

  // Initial roadmap
  renderRoadmap();
})();

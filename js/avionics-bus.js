// avionics-bus.js — Interactive Software ↔ Hardware Connection Map for the Aircraft Lab.
// Shows how sensors, data buses, flight computers, cockpit screens, wing/tail actuators, and engines
// talk to each other inside a Cessna 172 (G1000), Dash 8 Q400, and A350/787 (Fly-by-Wire),
// with clickable node details and live fault-injection rerouting.
(() => {
  const host = document.getElementById('avionicsBusSvg');
  if (!host) return;
  const NS = 'http://www.w3.org/2000/svg';
  const $ = id => document.getElementById(id);
  const el = (tag, attrs = {}, text = '') => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text) n.textContent = text;
    return n;
  };

  const ARCH = {
    c172: {
      name: 'Cessna 172 (G1000 Glass)',
      sub: 'Flight controls stay pure steel cables (no computer required!). Screens get sensor data over digital serial/ARINC buses.',
      busLabel: 'CAN / ARINC 429 DIGITAL BUS',
      busProto: '100 kbps – 1 Mbps twisted shielded pair',
      nodes: {
        adc:   { title: 'Pitot & Air Data (ADC)', sub: 'Speed · Alt · OAT', x: 18, y: 24, w: 148, h: 52, kind: 'sensor',
                 info: 'Hardware: pitot tube + static port + MEMS pressure sensors. Software: converts raw ΔP into calibrated airspeed (IAS/TAS), pressure altitude, and vertical speed at ~20 Hz.' },
        ahrs:  { title: 'AHRS + Magnetometer', sub: 'Pitch · Roll · Heading', x: 18, y: 94, w: 148, h: 52, kind: 'sensor',
                 info: 'Hardware: solid-state gyros, accelerometers & wingtip fluxgate compass. Software: Kalman filter fuses rates & gravity so the artificial horizon stays level.' },
        gps:   { title: 'GPS + Engine Probes', sub: 'Position · RPM · CHT/EGT', x: 18, y: 164, w: 148, h: 52, kind: 'sensor',
                 info: 'Hardware: roof WAAS GPS antenna + thermocouples on all 4 cylinders + fuel flow turbine. Software: sends 5 Hz position & engine health over RS-232/CAN.' },
        fcc1:  { title: 'GIA 63W #1 (Nav/Com)', sub: 'Primary Avionics', x: 246, y: 38, w: 166, h: 60, kind: 'cpu',
                 info: 'Hardware: integrated avionics box behind the panel. Software: runs radio tuning, GPS flight plan math, and feeds the PFD screen over Ethernet.' },
        fcc2:  { title: 'GIA 63W #2 (Backup)', sub: 'Secondary Avionics', x: 246, y: 132, w: 166, h: 60, kind: 'cpu',
                 info: 'Hardware: identical second box on its own breaker. Software: mirrors navigation so if #1 fails, the pilot keeps radios, GPS, and attitude.' },
        disp:  { title: 'Cockpit Screens (PFD / MFD)', sub: 'Artificial Horizon · Map · Eng', x: 486, y: 24, w: 184, h: 64, kind: 'screen',
                 info: 'Hardware: two high-brightness LCD glass panels + bezel knobs. Software: draws attitude tape, airspeed, altitude, traffic, weather, and engine gauges.' },
        wing:  { title: 'Wing & Tail Surfaces', sub: 'Steel Cables & Pulleys', x: 486, y: 112, w: 184, h: 54, kind: 'act',
                 info: 'Hardware: direct steel cables & pushrods from yoke and pedals to ailerons, elevator, and rudder. Software: NONE needed (only electric flaps & optional autopilot servos!).' },
        eng:   { title: 'Piston Engine (Lycoming)', sub: 'Dual Magnetos · Throttle Cable', x: 486, y: 182, w: 184, h: 48, kind: 'act',
                 info: 'Hardware: mechanical push-pull throttle & mixture cables + two engine-driven magnetos. Software: independent of the aircraft battery — keeps running even in a blackout!' },
      },
      links: [
        { from: 'adc', to: 'fcc1', bus: 'A', col: '#38bdf8' },
        { from: 'ahrs', to: 'fcc1', bus: 'A', col: '#38bdf8' },
        { from: 'ahrs', to: 'fcc2', bus: 'B', col: '#38bdf8' },
        { from: 'gps', to: 'fcc2', bus: 'B', col: '#38bdf8' },
        { from: 'fcc1', to: 'disp', bus: 'A', col: '#f1ab15' },
        { from: 'fcc2', to: 'disp', bus: 'B', col: '#f1ab15' },
        { from: 'disp', to: 'wing', bus: 'M', col: '#94a3b8', dash: '5 4', mech: true },
        { from: 'fcc2', to: 'eng', bus: 'M', col: '#94a3b8', dash: '5 4', mech: true },
      ],
    },
    q400: {
      name: 'Dash 8 Q400 (Dual-Bus Regional)',
      sub: 'Digital ARINC 429 feeds dual flight-deck displays + FADEC engines. Hydraulics power heavy rudder/spoilers; cables stay as backup.',
      busLabel: 'DUAL ARINC 429 + CAN BUSES',
      busProto: '100 kbps broadcast words · hardware parity check',
      nodes: {
        adc:   { title: 'Dual Air Data (ADC 1/2)', sub: 'Pitot · Static · AoA Vanes', x: 18, y: 24, w: 148, h: 52, kind: 'sensor',
                 info: 'Hardware: heated pitot tubes, dual static ports, and nose AoA vanes. Software: computes Mach, TAS, stall margin, and cabin pressurization references.' },
        ahrs:  { title: 'Dual AHRS + IRS', sub: 'Attitude · Rate · Heading', x: 18, y: 94, w: 148, h: 52, kind: 'sensor',
                 info: 'Hardware: two independent inertial units in the avionics bay. Software: cross-compares both — flags a yellow miscompare on the screen if they disagree.' },
        gps:   { title: 'FMS / GPS / TCAS', sub: 'Route · Terrain · Traffic', x: 18, y: 164, w: 148, h: 52, kind: 'sensor',
                 info: 'Hardware: dual GPS + radar altimeter + TCAS antennas. Software: calculates optimal cruise altitude, fuel remaining, and collision avoidance alerts.' },
        fcc1:  { title: 'Flight Control Comp #1', sub: 'AFCS · Autopilot · Warnings', x: 246, y: 38, w: 166, h: 60, kind: 'cpu',
                 info: 'Hardware: rack-mounted avionics computer under the cabin floor. Software: drives autopilot servos, flight-director cues, and yaw damper at ~50 Hz.' },
        fcc2:  { title: 'Flight Control Comp #2', sub: 'Redundant Standby CPU', x: 246, y: 132, w: 166, h: 60, kind: 'cpu',
                 info: 'Hardware: electrically isolated backup computer. Software: hot-standby ready to take over autopilot, warnings, and display routing instantly.' },
        disp:  { title: '5 Glass Screens (EFIS)', sub: 'PFD · MFD · Engine Display', x: 486, y: 24, w: 184, h: 64, kind: 'screen',
                 info: 'Hardware: five interchangeable LCD displays (Captain, FO, Center). Software: lets pilots swap engine/nav pages onto any surviving screen.' },
        wing:  { title: 'Wing & T-Tail Actuators', sub: 'Hydraulics + Dual Cables', x: 486, y: 112, w: 184, h: 54, kind: 'act',
                 info: 'Hardware: 3,000 psi hydraulic actuators power roll spoilers, flaps, and rudder; steel cables keep ailerons/elevator connected directly.' },
        eng:   { title: '2 × PW150A FADEC', sub: 'Full-Authority Engine ECU', x: 486, y: 182, w: 184, h: 48, kind: 'act',
                 info: 'Hardware: dual-channel digital computer bolted near each turboprop. Software: meters Jet-A fuel, prevents over-temp/over-torque, and optimizes prop RPM.' },
      },
      links: [
        { from: 'adc', to: 'fcc1', bus: 'A', col: '#38bdf8' },
        { from: 'adc', to: 'fcc2', bus: 'B', col: '#38bdf8' },
        { from: 'ahrs', to: 'fcc1', bus: 'A', col: '#38bdf8' },
        { from: 'ahrs', to: 'fcc2', bus: 'B', col: '#38bdf8' },
        { from: 'gps', to: 'fcc2', bus: 'B', col: '#38bdf8' },
        { from: 'fcc1', to: 'disp', bus: 'A', col: '#f1ab15' },
        { from: 'fcc2', to: 'disp', bus: 'B', col: '#f1ab15' },
        { from: 'fcc1', to: 'wing', bus: 'A', col: '#4ade80' },
        { from: 'fcc2', to: 'eng', bus: 'B', col: '#4ade80' },
      ],
    },
    jet: {
      name: 'A350 / 787 (Fly-by-Wire Widebody)',
      sub: 'No mechanical cables to the wings! Pilot sticks send pure digital commands over AFDX Ethernet/fiber to triple-redundant computers.',
      busLabel: 'AFDX ETHERNET + OPTICAL FIBER',
      busProto: '100 Mbps deterministic dual-redundant network',
      nodes: {
        adc:   { title: '3 × Smart Air Data (ADIRU)', sub: '3× Pitot · Static · AoA', x: 18, y: 24, w: 148, h: 52, kind: 'sensor',
                 info: 'Hardware: three completely separate probe sets & computers. Software: 2-of-3 voting automatically rejects a frozen or damaged pitot sensor.' },
        ahrs:  { title: '3 × Ring-Laser Gyro IRS', sub: 'Sub-milliradian Attitude', x: 18, y: 94, w: 148, h: 52, kind: 'sensor',
                 info: 'Hardware: optical laser gyros with zero moving parts + accelerometers. Software: navigates oceans even without GPS using inertial dead-reckoning.' },
        gps:   { title: 'FMS · Radar · SatCom', sub: '4D Path · Weather · Link', x: 18, y: 164, w: 148, h: 52, kind: 'sensor',
                 info: 'Hardware: multi-constellation GNSS, X-band weather radar, satellite data link. Software: flies full auto-route & transmits live engine telemetry to ground.' },
        fcc1:  { title: 'Primary Flight Comp (1/2)', sub: 'Control Laws · Protections', x: 246, y: 38, w: 166, h: 60, kind: 'cpu',
                 info: 'Hardware: dissimilar processors (different chips & code teams prevent one bug killing all!). Software: prevents stalls, overspeed, and excess bank at 200+ Hz.' },
        fcc2:  { title: 'Secondary / Backup (3)', sub: 'Dissimilar Direct Law CPU', x: 246, y: 132, w: 166, h: 60, kind: 'cpu',
                 info: 'Hardware: powered by independent battery & emergency ram-air turbine (RAT). Software: keeps the jet flyable even if both primary racks fail.' },
        disp:  { title: 'Large Glass Deck (EICAS)', sub: 'PFD · ND · System Synoptics', x: 486, y: 24, w: 184, h: 64, kind: 'screen',
                 info: 'Hardware: huge panoramic LCD screens + dual cursor devices. Software: renders live fuel/hydraulic/electrical schematics & prioritized checklist alerts.' },
        wing:  { title: 'Electro-Hydrostatic Actuators', sub: 'Local Motor + Hydraulic Ram', x: 486, y: 112, w: 184, h: 54, kind: 'act',
                 info: 'Hardware: self-contained electric-hydraulic servos right inside the carbon wings & tail. Software: obeys FBW surface commands (roll, flaps, trim, load relief).' },
        eng:   { title: 'Dual Turbofan FADECs', sub: 'Auto-Thrust · Health Monitor', x: 486, y: 182, w: 184, h: 48, kind: 'act',
                 info: 'Hardware: self-powered dual digital engine controllers + dozens of pressure/temp/vibration probes. Software: auto-matches thrust & warns before parts wear out.' },
      },
      links: [
        { from: 'adc', to: 'fcc1', bus: 'A', col: '#38bdf8' },
        { from: 'adc', to: 'fcc2', bus: 'B', col: '#38bdf8' },
        { from: 'ahrs', to: 'fcc1', bus: 'A', col: '#38bdf8' },
        { from: 'ahrs', to: 'fcc2', bus: 'B', col: '#38bdf8' },
        { from: 'gps', to: 'fcc1', bus: 'A', col: '#38bdf8' },
        { from: 'fcc1', to: 'disp', bus: 'A', col: '#f1ab15' },
        { from: 'fcc2', to: 'disp', bus: 'B', col: '#f1ab15' },
        { from: 'fcc1', to: 'wing', bus: 'A', col: '#4ade80' },
        { from: 'fcc2', to: 'wing', bus: 'B', col: '#4ade80' },
        { from: 'fcc1', to: 'eng', bus: 'A', col: '#4ade80' },
        { from: 'fcc2', to: 'eng', bus: 'B', col: '#4ade80' },
      ],
    },
  };

  let cur = 'jet', sel = 'fcc1';
  const faults = { fcc1: false, busA: false, adc: false };
  const dots = [];
  let animId = 0, t0 = performance.now();

  const centerOf = (n, side) => side === 'r' ? [n.x + n.w, n.y + n.h / 2] : [n.x, n.y + n.h / 2];
  const nodeDown = id => (id === 'fcc1' && faults.fcc1) || (id === 'adc' && faults.adc);
  const linkDown = l => nodeDown(l.from) || nodeDown(l.to) || (l.bus === 'A' && faults.busA);

  function render() {
    const A = ARCH[cur];
    host.innerHTML = ''; dots.length = 0;

    // Subtle bus zone backdrops
    host.append(el('rect', { x: 10, y: 12, width: 164, height: 220, rx: 10, fill: 'rgba(56,189,248,0.05)', stroke: 'rgba(56,189,248,0.22)' }));
    host.append(el('text', { x: 92, y: 244, 'text-anchor': 'middle', fill: '#7dd3fc', 'font-size': 10, 'font-weight': 700, 'letter-spacing': 1 }, '1 · SENSORS'));
    host.append(el('rect', { x: 234, y: 12, width: 190, height: 220, rx: 10, fill: 'rgba(241,171,21,0.05)', stroke: 'rgba(241,171,21,0.22)' }));
    host.append(el('text', { x: 329, y: 244, 'text-anchor': 'middle', fill: '#fcd34d', 'font-size': 10, 'font-weight': 700, 'letter-spacing': 1 }, '2 · COMPUTERS'));
    host.append(el('rect', { x: 476, y: 12, width: 204, height: 220, rx: 10, fill: 'rgba(74,222,128,0.05)', stroke: 'rgba(74,222,128,0.22)' }));
    host.append(el('text', { x: 578, y: 244, 'text-anchor': 'middle', fill: '#86efac', 'font-size': 10, 'font-weight': 700, 'letter-spacing': 1 }, '3 · SCREENS & ACTUATORS'));

    // Draw data wires + animated flow dots
    for (const l of A.links) {
      const a = A.nodes[l.from], b = A.nodes[l.to];
      const [x1, y1] = centerOf(a, 'r'), [x2, y2] = centerOf(b, 'l');
      const down = linkDown(l);
      const mx = (x1 + x2) / 2;
      const d = `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
      const p = el('path', {
        d, fill: 'none', stroke: down ? '#ef4444' : l.col,
        'stroke-width': down ? 1.8 : 2.3, 'stroke-opacity': down ? 0.35 : 0.72,
        'stroke-dasharray': down ? '4 4' : (l.dash || ''),
      });
      host.append(p);
      if (!down && !l.mech) {
        const dot = el('circle', { r: 3.4, fill: l.col });
        host.append(dot);
        dots.push({ dot, path: p, speed: l.bus === 'A' ? 0.48 : 0.36, offset: Math.random() });
      }
    }

    // Draw nodes
    const colMap = { sensor: '#38bdf8', cpu: '#f1ab15', screen: '#e2e8f0', act: '#4ade80' };
    for (const [id, n] of Object.entries(A.nodes)) {
      const down = nodeDown(id), isSel = sel === id, stroke = down ? '#ef4444' : (isSel ? '#fff' : colMap[n.kind]);
      const g = el('g', { style: 'cursor:pointer', role: 'button', tabindex: '0', 'aria-label': n.title });
      g.append(el('rect', {
        x: n.x, y: n.y, width: n.w, height: n.h, rx: 8,
        fill: down ? 'rgba(127,29,29,0.5)' : (isSel ? 'rgba(30,41,59,0.98)' : 'rgba(15,23,42,0.92)'),
        stroke, 'stroke-width': isSel ? 2.4 : 1.4,
      }));
      g.append(el('text', { x: n.x + 10, y: n.y + 21, fill: down ? '#fca5a5' : '#f8fafc', 'font-size': 11.2, 'font-weight': 700 }, n.title));
      g.append(el('text', { x: n.x + 10, y: n.y + 37, fill: down ? '#f87171' : '#94a3b8', 'font-size': 9.4 }, down ? 'OFFLINE (FAULT)' : n.sub));
      g.onclick = () => { sel = id; render(); };
      g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sel = id; render(); } };
      host.append(g);
    }

    // Status message & selected node detail
    const busNote = [];
    if (faults.fcc1) busNote.push('FCC #1 failed → Backup CPU #2 takes over!');
    if (faults.busA) busNote.push('Bus A cut → Signals rerouted onto Bus B!');
    if (faults.adc) busNote.push(cur === 'c172' ? 'Pitot ADC failed → Use standby airspeed / altimeter!' : 'ADC #1 failed → Backup air-data channel takes over!');
    $('avBusProto').textContent = `${A.busLabel} · ${A.busProto}`;
    const node = A.nodes[sel] || A.nodes.fcc1;
    $('avBusInfo').innerHTML = `<b>${node.title}</b> — ${node.info}${busNote.length ? `<br><span style="color:#fcd34d"><b>Active fault:</b> ${busNote.join(' ')}</span>` : ''}`;
  }

  function tick(now) {
    if (!document.hidden && dots.length) {
      const dt = (now - t0) / 1000;
      for (const d of dots) {
        const len = d.path.getTotalLength(), t = (dt * d.speed + d.offset) % 1;
        const pt = d.path.getPointAtLength(t * len);
        d.dot.setAttribute('cx', pt.x.toFixed(1));
        d.dot.setAttribute('cy', pt.y.toFixed(1));
      }
    }
    animId = requestAnimationFrame(tick);
  }

  document.querySelectorAll('[data-avarch]').forEach(b => b.onclick = () => {
    cur = b.dataset.avarch;
    document.querySelectorAll('[data-avarch]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    render();
  });
  const bindFault = (id, key) => {
    const btn = $(id); if (!btn) return;
    btn.onclick = () => { faults[key] = !faults[key]; btn.setAttribute('aria-pressed', String(faults[key])); render(); };
  };
  bindFault('avFaultFcc', 'fcc1');
  bindFault('avFaultBus', 'busA');
  bindFault('avFaultAdc', 'adc');
  $('avFaultReset')?.addEventListener('click', () => {
    faults.fcc1 = faults.busA = faults.adc = false;
    for (const id of ['avFaultFcc', 'avFaultBus', 'avFaultAdc']) $(id)?.setAttribute('aria-pressed', 'false');
    render();
  });

  render();
  if (!animId) animId = requestAnimationFrame(tick);
})();

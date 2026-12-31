// avionics-bus.js — Interactive Software ↔ Hardware Connection Map for the Aircraft Lab.
// Shows how sensors, data buses, flight computers, cockpit screens, wing/tail actuators, and engines
// talk to each other inside a Cessna 172 (G1000), Dash 8 Q400, and a typical fly-by-wire airliner,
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
      sub: 'The controls are steel cables. Only the screens need computers.',
      busLabel: 'ARINC 429, serial wires and Ethernet',
      busProto: 'each box uses the plug that suits it',
      nodes: {
        adc:   { title: 'Pitot & Air Data (ADC)', sub: 'Speed · Alt · OAT', x: 16, y: 24, w: 190, h: 52, kind: 'sensor',
                 info: 'Hardware: pitot tube + static port + MEMS pressure sensors. Software: converts raw ΔP into calibrated airspeed (IAS/TAS), pressure altitude, and climb rate many times a second.' },
        ahrs:  { title: 'AHRS + Magnetometer', sub: 'Pitch · Roll · Heading', x: 16, y: 94, w: 190, h: 52, kind: 'sensor',
                 info: 'Hardware: gyros and accelerometers on a chip, and a magnetic sensor out in the wing. Software: mixes turning rates with gravity, so the horizon stays level (the same idea as in our quad).' },
        gps:   { title: 'GPS + Engine Probes', sub: 'Position · RPM · CHT/EGT', x: 16, y: 164, w: 190, h: 52, kind: 'sensor',
                 info: 'Hardware: roof WAAS GPS antenna on the roof, temperature probes on the cylinders, a fuel-flow meter. Software: sends position and engine health to the screens.' },
        fcc1:  { title: 'Avionics box 1 (radio, GPS)', sub: 'Garmin calls it GIA 63W', x: 284, y: 38, w: 190, h: 60, kind: 'cpu',
                 info: 'Hardware: integrated avionics box behind the panel. Software: runs radio tuning, GPS flight plan math, and feeds the PFD screen over Ethernet.' },
        fcc2:  { title: 'Avionics box 2 (radio, GPS)', sub: 'A second one, same job', x: 284, y: 132, w: 190, h: 60, kind: 'cpu',
                 info: 'Hardware: identical second box on its own breaker. Software: mirrors navigation so if #1 fails, the pilot keeps radios, GPS, and attitude.' },
        disp:  { title: 'Cockpit Screens (PFD / MFD)', sub: 'Artificial Horizon · Map · Eng', x: 548, y: 24, w: 212, h: 64, kind: 'screen',
                 info: 'Hardware: two high-brightness LCD glass panels + bezel knobs. Software: draws attitude tape, airspeed, altitude, traffic, weather, and engine gauges.' },
        wing:  { title: 'Wing & Tail Surfaces', sub: 'Steel Cables & Pulleys', x: 548, y: 112, w: 212, h: 54, kind: 'act',
                 info: 'Hardware: direct steel cables & pushrods from yoke and pedals to ailerons, elevator, and rudder. Software: none needed.' },
        eng:   { title: 'Piston Engine (Lycoming)', sub: 'Dual Magnetos · Throttle Cable', x: 548, y: 182, w: 212, h: 48, kind: 'act',
                 info: 'Hardware: mechanical push-pull throttle & mixture cables + two engine-driven magnetos. Software: none. The magnetos make their own spark, so the engine keeps running with the battery dead.' },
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
      name: 'Dash 8 Q400',
      sub: 'Everything important is there twice.',
      busLabel: 'ARINC 429',
      busProto: 'one box talks, many listen · up to 100,000 bits a second',
      nodes: {
        adc:   { title: 'Dual Air Data (ADC 1/2)', sub: 'Pitot · Static · AoA Vanes', x: 16, y: 24, w: 190, h: 52, kind: 'sensor',
                 info: 'Hardware: heated pitot tubes, dual static ports, and nose AoA vanes. Software: computes Mach, TAS, stall margin, and cabin pressurization references.' },
        ahrs:  { title: 'Two attitude units (AHRS)', sub: 'Attitude · Rate · Heading', x: 16, y: 94, w: 190, h: 52, kind: 'sensor',
                 info: 'Hardware: two separate motion units. Software: compares them and warns the pilots when they disagree.' },
        gps:   { title: 'FMS / GPS / TCAS', sub: 'Route · Terrain · Traffic', x: 16, y: 164, w: 190, h: 52, kind: 'sensor',
                 info: 'Hardware: GPS receivers, radar altimeter, traffic antennas. Software: follows the route, watches the ground and warns of other traffic.' },
        fcc1:  { title: 'Flight guidance computer 1', sub: 'AFCS · Autopilot · Warnings', x: 284, y: 38, w: 190, h: 60, kind: 'cpu',
                 info: 'Hardware: one of two flight guidance computers. Software: autopilot, guidance on the screens, yaw damper.' },
        fcc2:  { title: 'Flight guidance computer 2', sub: 'Takes over if 1 fails', x: 284, y: 132, w: 190, h: 60, kind: 'cpu',
                 info: 'Hardware: the second flight guidance computer. Software: does the same job and takes over when the first one fails.' },
        disp:  { title: '5 Glass Screens (EFIS)', sub: 'PFD · MFD · Engine Display', x: 548, y: 24, w: 212, h: 64, kind: 'screen',
                 info: 'Hardware: five equal screens side by side. Software: lets pilots swap engine/nav pages onto any surviving screen.' },
        wing:  { title: 'Wing and T-tail', sub: 'Oil pressure, and cables', x: 548, y: 112, w: 212, h: 54, kind: 'act',
                 info: 'Hardware: oil pressure moves the rudder, elevators, spoilers and flaps; the ailerons still hang on cables.' },
        eng:   { title: '2 × PW150A FADEC', sub: 'Full-Authority Engine ECU', x: 548, y: 182, w: 212, h: 48, kind: 'act',
                 info: 'Hardware: an engine computer with two channels on each engine. Software: meters the fuel and keeps the engine inside its limits.' },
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
      name: 'Fly-by-wire airliner',
      sub: 'The pilot asks, computers check, and electric signals move the wings.',
      busLabel: 'Aircraft Ethernet (AFDX, ARINC 664)',
      busProto: 'every message goes twice, over two separate networks',
      nodes: {
        adc:   { title: 'Air data, three times', sub: 'Pitot · static · angle of attack', x: 16, y: 24, w: 190, h: 52, kind: 'sensor',
                 info: 'Hardware: several separate sets of probes. Software: they vote, so one frozen probe is thrown out.' },
        ahrs:  { title: 'Laser gyros, three times', sub: 'Attitude and position', x: 16, y: 94, w: 190, h: 52, kind: 'sensor',
                 info: 'Hardware: light running both ways around a ring measures the turning; nothing spins. Software: adds up every movement, so it knows the position even without GPS.' },
        gps:   { title: 'Route, radar, satellite link', sub: 'FMS · weather · data', x: 16, y: 164, w: 190, h: 52, kind: 'sensor',
                 info: 'Hardware: GPS, weather radar in the nose, satellite antenna. Software: flies the route and reports engine health to the ground.' },
        fcc1:  { title: 'Main flight computers', sub: 'Control rules · protections', x: 284, y: 38, w: 190, h: 60, kind: 'cpu',
                 info: 'Hardware: several computers, often with different chips and programs, so one bug cannot stop them all. Software: turns the stick into surface movement. Airbus and Boeing use different rules here: Airbus sets hard limits, Boeing lets the pilot push through them.' },
        fcc2:  { title: 'Backup flight computers', sub: 'Simpler rules, separate power', x: 284, y: 132, w: 190, h: 60, kind: 'cpu',
                 info: 'Hardware: fed from separate power; if everything else is lost, a small wind turbine drops out of the body. Software: simpler rules that keep the airplane flyable.' },
        disp:  { title: 'Cockpit screens', sub: 'Flight · map · engines · systems', x: 548, y: 24, w: 212, h: 64, kind: 'screen',
                 info: 'Hardware: large screens that can swap pages. Software: shows warnings in order of importance. Boeing calls this EICAS, Airbus calls it ECAM.' },
        wing:  { title: 'Wing and tail actuators', sub: 'Oil pressure or electric motors', x: 548, y: 112, w: 212, h: 54, kind: 'act',
                 info: 'Hardware: strong cylinders inside the wing and tail. Some are fed by oil lines, some carry their own electric pump. Software: they only obey the flight computers.' },
        eng:   { title: 'Engine computers (FADEC)', sub: 'Thrust · health', x: 548, y: 182, w: 212, h: 48, kind: 'act',
                 info: 'Hardware: a two-channel computer on each engine that makes its own electricity. Software: sets the fuel, protects the engine and warns before parts wear out.' },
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
    host.append(el('rect', { x: 8, y: 12, width: 206, height: 220, rx: 10, fill: 'rgba(56,189,248,0.05)', stroke: 'rgba(56,189,248,0.22)' }));
    host.append(el('text', { x: 111, y: 244, 'text-anchor': 'middle', fill: '#7dd3fc', 'font-size': 10, 'font-weight': 700, 'letter-spacing': 1 }, '1 · SENSORS'));
    host.append(el('rect', { x: 276, y: 12, width: 206, height: 220, rx: 10, fill: 'rgba(241,171,21,0.05)', stroke: 'rgba(241,171,21,0.22)' }));
    host.append(el('text', { x: 379, y: 244, 'text-anchor': 'middle', fill: '#fcd34d', 'font-size': 10, 'font-weight': 700, 'letter-spacing': 1 }, '2 · COMPUTERS'));
    host.append(el('rect', { x: 540, y: 12, width: 228, height: 220, rx: 10, fill: 'rgba(74,222,128,0.05)', stroke: 'rgba(74,222,128,0.22)' }));
    host.append(el('text', { x: 654, y: 244, 'text-anchor': 'middle', fill: '#86efac', 'font-size': 10, 'font-weight': 700, 'letter-spacing': 1 }, '3 · SCREENS & ACTUATORS'));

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
    if (faults.fcc1) busNote.push('Computer 1 is out: computer 2 takes over.');
    if (faults.busA) busNote.push('Network A is cut: everything goes over network B.');
    if (faults.adc) busNote.push(cur === 'c172' ? 'Air data is out: fly with the standby speed and height dials.' : 'One air data set is out: the others are used.');
    $('avBusProto').textContent = `${A.sub} Wires: ${A.busLabel}, ${A.busProto}.`;
    const node = A.nodes[sel] || A.nodes.fcc1;
    $('avBusInfo').innerHTML = `<b>${node.title}</b> ${node.info.replace(/(Hardware|Software): /g, '<i>$1:</i> ')}${busNote.length ? `<br><span style="color:#fcd34d"><b>Active fault:</b> ${busNote.join(' ')}</span>` : ''}`;
  }

  function tick(now) {
    if (!document.hidden && dots.length && host.getClientRects().length) {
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

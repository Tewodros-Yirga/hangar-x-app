// coach.js — the Sim's landing report and practice drills.
//
// Landing report: every touchdown is measured the way an instructor at the field
// would judge it: how fast it was sinking, how fast it was going, wings level,
// lined up (crab), how far from the centre line (planes) or the pad (quad), and
// whether it bounced. A score out of 100 and a grade; your best is kept.
// Drills: short, real RC skills with one clear goal each; best scores are saved
// on this device (localStorage hx.drills, landings in hx.landings).
//
// The page passes a context: { $, toast, aircraft(), heading0(), setWind(v, fromDeg, gust),
//   setTime(id), cutLink(on), engine('left' | 'right' | null = both run), power(), select(kind), modeStab() }.

const STORE_L = 'hx.landings', STORE_D = 'hx.drills';
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full */ } };
const r1 = v => (Number.isFinite(v) ? Math.round(v * 10) / 10 : 0).toFixed(1);

export const DRILLS = [
  { id: 'smooth', craft: 'any', name: 'A smooth landing', final: true, goal: 'Land with a score of 80 or more.',
    setup: c => { c.setWind(0, 270, 0); }, pass: rep => rep.score >= 80 },
  { id: 'xwind', craft: 'plane', name: 'Crosswind landing', final: true, goal: '4 m/s straight across the runway, light gusts. Crab on the approach, straighten up just before touchdown. Score 70+.',
    setup: c => { c.setWind(4, (c.heading0() + 90) % 360, 1); }, pass: rep => rep.score >= 70 },
  { id: 'deadstick', craft: 'plane', name: 'Engine-out landing', goal: 'Climb to 40 m, close the throttle and keep it closed: glide back and land on the runway. Score 60+, no power below 40 m.',
    setup: c => { c.setWind(1.5, c.heading0(), 0); }, pass: (rep, d) => rep.score >= 60 && d.armedHigh && !d.powerAfter },
  { id: 'oneeng', craft: 'twin', name: 'One engine out', final: true, goal: 'You start on final. A few seconds later one motor stops (left or right). Add power for the other one, hold the runway with roll and rudder, and land. Score 60+.',
    setup: c => { c.setWind(0, 270, 0); }, pass: rep => rep.score >= 60 },
  { id: 'hover', craft: 'quad', name: 'Hover box', goal: 'Stabilize mode, 3 m/s wind: hold within 1 m of the pad center at 2-4 m height for 20 s.',
    setup: c => { c.setWind(3, 270, 0.5); c.modeStab(); }, pass: () => false },
  { id: 'rth', craft: 'quad', name: 'Link-loss check', goal: 'Fly out about 40 m, then the radio link is cut. Hands off: it must come home and land within 5 m of home, no crash.',
    setup: c => { c.setWind(2, 270, 0.5); }, pass: rep => rep.homeDist != null && rep.homeDist <= 5 && !rep.crashed },
  { id: 'rth', craft: 'plane', name: 'Link-loss check', goal: 'Climb above 15 m and fly 100 m from home, then the radio link is cut. Hands off: it flies home, circles for a minute and glides down. It must land within 200 m of home, no crash.',
    setup: c => { c.setWind(2, 270, 0.5); }, pass: rep => rep.homeDist != null && rep.homeDist <= 200 && !rep.crashed },
];

const newRun = () => ({ armedHigh: false, powerAfter: false, cut: false, start: null });

export function createCoach(ctx) {
  const { $ } = ctx;
  const S = { air: false, last: null, td: null, bounces: 0, landings: load(STORE_L, []), best: load(STORE_D, {}),
    drill: null, d: {}, hoverT: 0, reportTimer: 0 };

  // ----------------------------------------------------------- the report ---
  function grade(sc) { return sc >= 90 ? 'A' : sc >= 80 ? 'B' : sc >= 65 ? 'C' : sc >= 50 ? 'D' : 'F'; }
  function score(r, plane) {
    let s = 100;
    s -= Math.max(0, r.sink - (plane ? 0.8 : 0.6)) * 22;
    s -= Math.max(0, Math.abs(r.bank) - 4) * 2.2;
    if (plane) {
      s -= Math.max(0, Math.abs(r.crab) - 5) * 1.6;
      s -= Math.max(0, Math.abs(r.offLine) - (r.halfWidth * 0.35)) / Math.max(0.5, r.halfWidth) * 18;
      s -= Math.max(0, r.speed - r.vRef * 1.35) * 4;          // too fast: floats, eats runway
      if (r.along < -2) s -= 25;                                // touched down before the runway
    } else {
      s -= Math.max(0, r.padDist - 0.5) * 12;
      s -= Math.max(0, r.speed - 0.6) * 15;                    // sliding sideways
    }
    s -= r.bounces * 15;
    if (r.crashed) s = 0;
    return Number.isFinite(s) ? Math.max(0, Math.min(100, Math.round(s))) : 0;
  }
  function showReport(r) {
    const el = $('landReport'); if (!el) return;
    const plane = r.plane;
    let best = r.score;
    for (const x of S.landings) if (x && x.plane === plane && Number.isFinite(x.score) && x.score > best) best = x.score;
    const row = (k, v, bad) => `<div${bad ? ' class="bad"' : ''}><span>${k}</span><b>${v}</b></div>`;
    el.innerHTML = `<div class="lr-head"><b class="lr-grade g-${r.grade}">${r.grade}</b><div><strong>${r.crashed ? 'Crashed' : 'Landing report'}</strong><span>Score ${r.score} / 100 · best ${best}</span></div><button type="button" class="lr-x" aria-label="Close">×</button></div>
      <div class="lr-rows">
        ${row('Sink rate', `${r1(r.sink)} m/s`, r.sink > (plane ? 1.3 : 1))}
        ${row(plane ? 'Speed' : 'Drift', `${r1(r.speed)} m/s`, plane ? r.speed > r.vRef * 1.35 : r.speed > 0.8)}
        ${row('Bank', `${r1(Math.abs(r.bank))}°`, Math.abs(r.bank) > 6)}
        ${plane ? row('Crab', `${r1(Math.abs(r.crab))}°`, Math.abs(r.crab) > 8) : ''}
        ${plane ? row('Off center line', `${r1(Math.abs(r.offLine))} m`, Math.abs(r.offLine) > r.halfWidth * 0.5) : row('From the pad center', `${r1(r.padDist)} m`, r.padDist > 1)}
        ${plane ? row('Past threshold', `${r1(r.along)} m`, r.along < 0) : ''}
        ${row('Bounces', `${r.bounces}`, r.bounces > 0)}
      </div>${r.tip ? `<p class="lr-tip">${r.tip}</p>` : ''}${r.drillMsg ? `<p class="lr-drill">${r.drillMsg}</p>` : ''}${ctx.onFinal?.() ? '<button type="button" class="lr-again">Land again</button>' : ''}`;
    el.hidden = false; el.classList.remove('lr-in'); void el.offsetWidth; el.classList.add('lr-in');
    el.querySelector('.lr-x').onclick = () => { el.hidden = true; };
    const again = el.querySelector('.lr-again'); if (again) again.onclick = () => { el.hidden = true; ctx.final(); };
    clearTimeout(S.reportTimer); S.reportTimer = setTimeout(() => { el.hidden = true; }, 16000);
  }
  function tipFor(r) {
    if (r.crashed) return r.plane ? 'Keep the wings level and the nose a touch up; arrive slower and lower.' : 'Ease the throttle down slowly in the last meter: a gentle sink, not a drop.';
    if (r.bounces) return r.plane ? 'Bounced: you touched down too fast. Hold it just off the ground and let the speed bleed off (flare).' : 'Bounced: too much sink at the end. Slow the descent just above the pad.';
    if (r.sink > (r.plane ? 1.3 : 1)) return 'Firm: flatten the descent in the last couple of meters.';
    if (r.plane && r.speed > r.vRef * 1.35) return r.vRef > 10.5 ? 'Fast at high elevation: thin air floats longer — trim slower on final and close throttle earlier.' : 'Too fast on touchdown: bleed speed off on final before flaring.';
    if (r.plane && Math.abs(r.crab) > 8) return 'Crabbed at touchdown: straighten the nose with rudder just before the wheels touch.';
    if (r.plane && Math.abs(r.offLine) > r.halfWidth * 0.5) return 'Off the center line: line up earlier on final and make small corrections.';
    if (Math.abs(r.bank) > 6) return 'A wing low at touchdown: level the wings before the flare.';
    return r.score >= 90 ? 'Very nice. Greaser.' : '';
  }

  // ---------------------------------------------------------- the drills ----
  function renderDrills() {
    const ul = $('drillList'); if (!ul) return;
    const kind = ctx.aircraft(), plane = kind > 0;
    ul.innerHTML = '';
    for (const d of DRILLS) {
      if (d.craft === 'plane' && !plane || d.craft === 'quad' && plane || d.craft === 'twin' && kind !== 3 || Math.abs(kind) >= 10 && !['smooth', 'xwind', 'hover'].includes(d.id)) continue;
      const li = document.createElement('li'), b = S.best[`${d.id}.${kind}`];
      li.innerHTML = `<button type="button" class="${S.drill?.id === d.id ? 'on' : ''}"><b></b><span></span><em>${b != null ? `best ${b}` : 'not tried'}</em></button>`;
      li.querySelector('b').textContent = d.name; li.querySelector('span').textContent = d.goal;
      li.querySelector('button').onclick = () => start(d);
      ul.appendChild(li);
    }
    const st = $('drillNow'); if (st) st.textContent = S.drill ? `Now: ${S.drill.name}` : '';
    const stop = $('drillStop'); if (stop) stop.hidden = !S.drill;
  }
  async function start(d) {
    if (S.drill?.id === 'rth' && d.id !== 'rth') ctx.cutLink(false);
    if (S.drill?.id === 'oneeng') ctx.engine(null);
    S.drill = d; S.d = newRun(); S.hoverT = 0;
    d.setup(ctx);                                    // (first: the final approach is flown for the wind that will be there)
    await ctx.power(!!d.final && ctx.aircraft() > 0);
    ctx.toast(`${d.name}: ${d.goal}`, 6000);
    renderDrills();
  }
  function finish(passed, text) {
    const d = S.drill; if (!d) return '';
    if (d.id === 'rth') ctx.cutLink(false);
    if (d.id === 'oneeng') ctx.engine(null);
    if (passed) ctx.toast(`✓ ${d.name}: done`, 4000);
    S.drill = null; renderDrills();
    return `${d.name}: ${passed ? 'passed ✓' : 'not yet'}${text ? ` · ${text}` : ''}`;
  }

  return {
    render: renderDrills,
    fresh() { S.air = false; S.last = S.td = null; S.bounces = 0; S.d = newRun(); S.hoverT = 0; const el = $('landReport'); if (el) el.hidden = true; },       // powered up again: not a landing
    stopDrill() { if (S.drill?.id === 'oneeng') ctx.engine(null); S.drill = null; ctx.cutLink(false); renderDrills(); },
    // every UI tick: st = sim state, extra = { x, z (world m), thr (0..1), vRef, halfWidth, heading0 }
    update(st, ex) {
      if (!st) return;
      const plane = ctx.aircraft() > 0, air = !st.onGround && st.height > 0.15;
      const px = Number.isFinite(ex?.x) ? ex.x : 0, pz = Number.isFinite(ex?.z) ? ex.z : 0;
      // planes: metres from the home the flight controller saved (without GPS: from where it was armed)
      if (st.armed && !S.d.start) S.d.start = [st.east, st.north];
      const homeDist = () => !plane ? Math.hypot(px, pz) : st.homeM >= 0 ? st.homeM : S.d.start ? Math.hypot(st.east - S.d.start[0], st.north - S.d.start[1]) : 0;
      // drills that watch the flight
      if (S.drill) {
        const d = S.drill, k = `${d.id}.${ctx.aircraft()}`;
        if (d.id === 'deadstick') { if (st.height > 40) S.d.armedHigh = true; if (S.d.armedHigh && st.height < 40 && ex.thr > 0.08) S.d.powerAfter = true; }
        if (d.id === 'rth') {
          if (!S.d.cut && st.armed && air && homeDist() > (plane ? 100 : 40) && (!plane || st.height > 15)) { S.d.cut = true; ctx.cutLink(true); ctx.toast('Radio link cut: hands off', 3000); }
        }
        if (d.id === 'oneeng' && !S.d.cut && st.armed && air) {
          S.d.air = (S.d.air || 0) + Math.max(0, ex.dt || 0);
          if (S.d.air > 3) { S.d.cut = true; const side = Math.random() < 0.5 ? 'left' : 'right'; ctx.engine(side); ctx.toast(`The ${side} motor stopped`, 3500); }
        }
        if (d.id === 'hover') {
          const inBox = Math.hypot(px, pz) <= 1 && st.height >= 2 && st.height <= 4 && st.armed;
          const dt = Math.max(0, ex.dt || 0);
          S.hoverT = inBox ? S.hoverT + dt : Math.max(0, S.hoverT - dt * 2);
          const el = $('drillNow'); if (el) el.textContent = `Hover box: ${S.hoverT.toFixed(1)} / 20 s in the box`;
          if (S.hoverT >= 20) {
            const sc = 100; S.best[k] = Math.max(S.best[k] ?? 0, sc); save(STORE_D, S.best);
            finish(true); ctx.toast('✓ Hover box: 20 s inside. Well held.', 4000);
          }
        }
      }
      // touchdown detection (armed, or a glide after the motor was cut)
      if (air) {
        S.up = (S.air ? S.up || 0 : 0) + Math.max(0, ex?.dt || 0);          // seconds in the air since the wheels last touched
        if (S.td && S.up > 3) S.td = null;                                // flew away again (a go-around, or a wheel brushed the runway at takeoff): that was not the landing
        S.air = true; S.last = { st: { ...st }, x: ex.x, z: ex.z }; if (S.td && performance.now() - S.td.t < 3000 && st.height > 0.3) S.td.bounce = true; return; }
      if (S.td) {                                   // rolling out: count bounces, then report
        if (S.td.bounce) { S.td.bounces++; S.td.bounce = false; }
        const still = plane ? (st.tas ?? 0) < 1.5 : true;
        if ((still && performance.now() - S.td.t > 1500) || performance.now() - S.td.t > 6000 || st.crashed) {
          const r = S.td.r; r.bounces = S.td.bounces; r.crashed = !!st.crashed;
          if (S.drill?.id === 'rth') r.homeDist = homeDist();
          r.score = score(r, plane); r.grade = grade(r.score); r.tip = tipFor(r);
          if (S.drill && S.drill.id !== 'hover') {
            const k = `${S.drill.id}.${ctx.aircraft()}`, ok = S.drill.pass(r, S.d);
            if (ok) { S.best[k] = Math.max(S.best[k] ?? 0, r.score); save(STORE_D, S.best); }
            r.drillMsg = finish(ok, S.drill.id === 'deadstick' && S.d.powerAfter ? 'power was used below 40 m' : '');
          }
          S.landings.push({ t: Date.now(), plane, craft: ctx.aircraft(), score: r.score, sink: r.sink, bounces: r.bounces }); S.landings = S.landings.slice(-50); save(STORE_L, S.landings);
          showReport(r); S.td = null; S.air = false; S.last = null;
        }
        return;
      }
      if (S.air && S.last && plane && !st.crashed && (S.up || 0) < 2) { S.air = false; S.last = null; return; }   // a hop during the takeoff roll
      if (S.air && S.last) {                        // just touched down: measure from the last airborne moment
        S.air = false;
        const a = S.last.st, hd = (ex.heading0 || 0) * Math.PI / 180;
        const vN = a.vN || 0, vE = a.vE || 0, track = Math.atan2(vE, vN) * 180 / Math.PI, gs = Math.hypot(vN, vE);
        // runway frame: along the start heading through the start point (x = west, z = north)
        const fx = -Math.sin(hd), fz = Math.cos(hd), along = px * fx + pz * fz, off = -px * fz + pz * fx;
        const r = { plane, sink: Math.max(0, -(a.vUp || 0)), speed: plane ? (a.tas ?? gs) : gs, bank: a.roll || 0,
          crab: gs > 2 ? (((((a.yaw || 0) - track) % 360) + 540) % 360 - 180) : 0, offLine: off, along: along + (ex.thrOff ?? 15), padDist: Math.hypot(px, pz),
          halfWidth: ex.halfWidth || 3, vRef: ex.vRef || 9 };
        S.td = { t: performance.now(), r, bounces: 0, bounce: false };
      }
    },
    get drill() { return S.drill; },
  };
}

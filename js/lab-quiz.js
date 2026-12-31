// lab-quiz.js — "Test yourself": one question at a time, the reason after every answer, a link to the experiment that shows it.
// localStorage hangarx.quiz = { right: { index: 1 } }. A question answered wrong comes back later. [question, [answers: the first is right], why, link]
(() => {
  const Q = [
    ['What holds an airplane up?', ['The wing turns air downward', 'Air on top must hurry to meet the air below', 'The propeller pulls it up'], 'The wing pushes air down, the air pushes the wing up. The two streams do not meet again at the back edge.', '#tunnel3d'],
    ['A wing stalls when…', ['its angle to the air is too big', 'the engine stops', 'the airplane is too slow, always at the same speed'], 'It is the angle. A heavy airplane or a steep turn stalls at a higher speed.', '#tunnel3d'],
    ['You turn level with 60° of bank. The wings carry…', ['twice the weight', 'the same weight', 'half more'], '1 ÷ cos 60° = 2. You feel twice as heavy.', '#lab'],
    ['The weight sits too far back. What happens?', ['The nose runs away after every push', 'It only flies slower', 'It cannot take off'], 'Behind the neutral point nothing brings the nose back.', 'ph:balance'],
    ['At a field in Addis (2,334 m) the takeoff run is…', ['much longer', 'the same', 'shorter, thin air means less drag'], 'Less air for the wing, the propeller and the engine, all three.', '#lab'],
    ['Very slow flight needs…', ['more power than a little faster flight', 'the least power', 'no power'], 'The wing hangs at a big angle and drags. Pilots call it the back side of the power curve.', 'ph:power'],
    ['Below the maneuvering speed, one hard pull…', ['stalls the wing before it can break', 'always breaks it', 'does nothing'], 'The wing lets go first. That protects the structure.', 'ph:limits'],
    ['The same airplane, but lighter: its maneuvering speed is…', ['lower', 'higher', 'the same'], 'A light airplane stalls later, so the same speed can load it more.', 'ph:limits'],
    ['More compression in a piston engine gives…', ['more work from the same fuel', 'less heat, no other change', 'only more noise'], 'Until the fuel explodes too early. Then it breaks the engine.', 'ph:otto'],
    ['In a jet engine, the turbine spends about half its work on…', ['driving the compressor', 'the lights', 'heating the fuel'], 'Often more than half. Only the rest is left for thrust.', 'ph:jet'],
    ['Why do airplane engines have two spark plugs per cylinder?', ['One system can fail, and it burns better', 'To start in the cold', 'One is for landing'], 'Two separate magnetos, two plugs: the engine runs on either.', '#engine3d'],
    ['A fine-pitch propeller is best for…', ['takeoff and climb', 'fast cruise', 'gliding'], 'It lets the engine turn fast while the airplane is slow, like first gear.', 'ph:prop'],
    ['The speed of sound gets lower when the air is…', ['colder', 'thinner', 'wetter'], 'Only temperature counts. At 11 km it is about 1,060 km/h, at sea level about 1,225.', 'ph:sound'],
    ['A jet flies faster than sound over you. You hear the boom…', ['after it has passed', 'before it comes', 'only when it breaks the barrier'], 'The cone trails behind, all along the way.', 'ph:sound'],
    ['Why do rockets have stages?', ['To drop empty tanks', 'To steer', 'To look for the best engine'], 'Dead weight costs speed. Drop it.', 'ph:rocket'],
    ['A satellite wants to catch one ahead in the same orbit. First it…', ['brakes a little', 'speeds up', 'turns left'], 'Braking drops it lower, where one turn takes less time.', 'ph:orbit'],
    ['What keeps a satellite up?', ['It falls around Earth', 'There is no gravity there', 'Its engine runs all the time'], 'At 400 km gravity is still about nine tenths of ours.', 'ph:orbit'],
    ['A helicopter’s engine stops. The rotor…', ['keeps turning from the air below', 'stops at once', 'turns backward'], 'Autorotation: the pilot lowers the collective and glides.', '#heli3d'],
    ['The static port is blocked. Which instrument freezes?', ['The altimeter', 'The compass', 'The oil gauge'], 'It has no fresh outside pressure to read.', '#systems'],
    ['The battery and alternator fail in a Cessna 172. The engine…', ['keeps running', 'stops', 'runs on half'], 'The magnetos make their own electricity.', '#systems'],
    ['In a PID controller, D is…', ['the brake', 'the memory', 'the gas pedal'], 'It works against fast change, so it stops the swing.', 'ph:pid'],
    ['The quad leans a little into the wind forever. Which part fixes that?', ['I', 'P', 'D'], 'I adds up a small steady error until it is gone.', 'ph:pid'],
    ['You raise P and the quad starts to shake fast. You…', ['lower P', 'raise P more', 'add weight'], 'The motors chase their own delay. Find the edge, then back off.', 'ph:pid'],
    ['Why do airliners have two or three hydraulic systems?', ['One can leak empty and you still steer', 'To move everything faster', 'Each pilot has one'], 'Everything you need to fly is fed twice.', 'ph:hyd'],
    ['Nobody can open the cabin door at cruise height because…', ['the air inside presses it shut with tons', 'it is locked by a key', 'the handle is frozen'], 'About half a bar on 1.5 m²: some eight tons.', 'ph:cabin'],
    ['The hydraulic oil is gone. How do the wheels come down?', ['Release the locks and let them fall', 'They cannot', 'The pilot pumps for an hour'], 'Weight and wind do it, and a brace locks them.', 'ph:gear'],
    ['The main danger of ice on a wing is…', ['its rough shape spoils the air flow', 'its weight', 'the cold metal'], 'Less than a millimeter, as rough as sandpaper, can take about a third of the lift.', 'ph:ice'],
    ['Three sensors, one goes wild. The best answer is…', ['the middle value', 'the average', 'the highest value'], 'A wild value pulls the average, but not the middle.', 'ph:vote'],
    ['The landing beam diamond is above the middle. You…', ['are too low: fly up toward it', 'are too high: go down', 'are too fast'], 'The diamond is the road. Always fly toward it.', 'ph:ils'],
    ['The radio beacon needle is in the middle and shows TO. Then…', ['following your course brings you to the beacon', 'you are over the beacon', 'the beacon is behind you'], 'You are on the line, and it leads to the beacon.', 'ph:vor'],
    ['The traffic box says CLIMB, the controller says descend. The crew…', ['climbs', 'descends', 'waits for a second call'], 'The two boxes have agreed with each other: the other aircraft is being told to descend.', 'ph:tcas'],
    ['An engine burns. What comes before the extinguisher?', ['Shut its fuel and air with the fire handle', 'Open a window', 'More power'], 'With fuel and air still flowing, the fire comes back.', 'ph:fire'],
    ['Why do ailerons carry small lead weights in front?', ['So they cannot start to flutter', 'To make the airplane heavier', 'To hold them level when parked'], 'Weight behind the hinge feeds the shaking. Weight in front stops it.', 'ph:flutter'],
    ['An engine quits at takeoff, low height. The usual teaching is…', ['land about straight ahead', 'turn back at once', 'pull the nose up'], 'A tight turn back, low and slow, is a classic stall accident. Every airplane and field needs its own plan with an instructor.', '#safety'],
  ];
  const KEY = 'hangarx.quiz'; let right = {}; try { right = JSON.parse(localStorage.getItem(KEY))?.right || {}; } catch {}
  const box = document.getElementById('quizBox'); if (!box) return; let i = -1, line = [], streak = 0;
  const mix = a => { for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; }, count = () => Q.filter((_, k) => right[k]).length;
  const refill = () => { line = mix(Q.map((_, k) => k).filter(k => !right[k])); };
  function next() {
    if (!line.length) refill(); if (!line.length) { box.innerHTML = `<div class="qz-end"><b>${Q.length} of ${Q.length}</b><p>All right. You know why it flies.</p><button type="button" class="btn" data-qz="again">Start again</button></div>`; window.labProgress?.(); return; }
    i = line.shift(); const [q, a] = Q[i]; box.innerHTML = `<div class="qz-bar"><i style="width:${count() / Q.length * 100}%"></i></div><small class="qz-n">${count()} of ${Q.length} right${streak > 2 ? ` · ${streak} in a row` : ''}</small><h4>${q}</h4><div class="qz-a">${mix(a.map((t, k) => [t, k])).map(([t, k]) => `<button type="button" data-a="${k}">${t}</button>`).join('')}</div><div class="qz-why" aria-live="polite"></div>`;
  }
  box.addEventListener('click', e => {
    const z = e.target.closest('[data-qz]'); if (z) { if (z.dataset.qz === 'again') { right = {}; localStorage.removeItem(KEY); streak = 0; } return next(); }
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const okk = b.dataset.a === '0', [, , why, go] = Q[i];
    box.querySelectorAll('[data-a]').forEach(x => { x.disabled = true; if (x.dataset.a === '0') { x.classList.add('ok'); x.innerHTML = '✓ ' + x.innerHTML; } else if (x === b) { x.classList.add('no'); x.innerHTML = '✕ ' + x.innerHTML; } });
    if (okk) { right[i] = 1; streak++; } else { streak = 0; line.splice(Math.min(3, line.length), 0, i); } try { localStorage.setItem(KEY, JSON.stringify({ right })); } catch {}
    box.querySelector('.qz-bar i').style.width = count() / Q.length * 100 + '%';
    box.querySelector('.qz-why').innerHTML = `<p><b>${okk ? 'Right.' : 'Not quite.'}</b> ${why}</p><div class="qz-go"><button type="button" class="btn primary" data-qz="next">Next</button><a class="btn" href="${go.startsWith('ph:') ? window.__sys?.ids.includes(go.slice(3)) ? '#syslab' : window.__nav?.ids.includes(go.slice(3)) ? '#navlab' : '#physics' : go}" ${go.startsWith('ph:') ? `data-ph-open="${go.slice(3)}"` : ''}>Show me</a></div>`; box.querySelector('[data-qz]').focus({ preventScroll: true }); window.labProgress?.();
  });
  window.LabQuiz = { Q, count };
  next();
  // one line on the first page: how far you are
  window.labProgress = () => { const p = document.getElementById('labDone'); if (!p) return; const x = [window.__phys, window.__sys, window.__nav].filter(Boolean), d = x.reduce((n, q) => n + q.ids.filter(k => q.done()[k]).length, 0), rows = [['Experiments', d, x.reduce((n, q) => n + q.ids.length, 0) || 20, '#physics'], ['Questions', count(), Q.length, '#quiz'], ['Videos', window.LabVideos?.count() || 0, window.LabVideos?.V.length || 0, '#videos']]; p.innerHTML = rows.map(([n, a, b, h]) => `<a href="${h}" style="--p:${b ? a / b * 100 : 0}"><i aria-hidden="true"></i><span><b>${a} / ${b}</b>${n}</span></a>`).join(''); };
  window.labProgress();
})();

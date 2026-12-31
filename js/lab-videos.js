// lab-videos.js — the video shelf of the Aircraft Lab: search, topics, levels, "seen" ticks (localStorage hangarx.seen).
// [YouTube id, title, channel, topic, level, what to think about, link on this page]. Ids and titles come from real search results; never guess one.
// channel '' = not checked. Nothing is loaded from YouTube until a video is tapped.
(() => {
  const V = [
    ['TmeHkt6moa8', "Van's RV-8A, full build in time-lapse", 'MacedonRV8or', 'Builds', 1, 'The order: tail first, then wings, then body.', '#build3d'],
    ['qfUikuSd694', 'Building your own airplane in three minutes', 'random geek', 'Builds', 1, 'How much of the work is metal skin and rivets.', '#build3d'],
    ['QSLk0IX1Hd4', 'From garage to sky: RV-7A', 'All Things That Fly', 'Builds', 1, 'The size of the workshop.', '#roadmap'],
    ['olghgsJ2kGY', 'Building my new airplane: the fuselage', 'Jonas Marcinko', 'Builds', 2, 'How the frames keep the shape before the skin goes on.', '#build3d'],
    ['QqgxhWH3pqA', "Mike's RV-7, first flight", 'Mike Hillger', 'Builds', 1, 'A first flight is short, high over the field and near the runway.', '#safety'],
    ['1hB3rIECtxM', 'Installing solid aircraft rivets', 'Riveteer', 'Hand skills', 2, 'The bar behind the metal does the forming.', '#workshop3d'],
    ['dXNYpE4I6Zo', 'Working with solid rivets', 'HomebuiltHELP', 'Hand skills', 2, 'What a good and a bad rivet head look like.', '#workshop3d'],
    ['YfNlxuQfCuk', 'Welding workshop', 'EAA', 'Hand skills', 2, 'The puddle, not the flame.', '#workshop3d'],
    ['tQ4Om7JnLEQ', 'Making control cable ends', 'Bryce Builds It All', 'Hand skills', 2, 'The gauge that checks every sleeve.', '#workshop3d'],
    ['LHvKKgGwxyY', 'Safety wire on a turnbuckle', 'Bryce Builds It All', 'Hand skills', 2, 'The wire always pulls toward tight.', '#workshop3d'],
    ['JJax6pqlEoI', 'Building composites without a mold, part 1', 'Fibre Glast', 'Hand skills', 2, 'How little resin is enough.', '#workshop3d'],
    ['I4pVFfpmgbs', 'How an aircraft engine works', 'Before Takeoff', 'Piston engines', 1, 'Four strokes, two turns.', '#engine3d'],
    ['t63PfAKzJiI', 'O-360 engine cut open and moving', 'Blaircraft', 'Piston engines', 1, 'Pistons facing each other cancel their shaking.', '#engine3d'],
    ['3lA_ZrKoWZ0', 'Inside the cylinder and piston', 'FLY8MA', 'Piston engines', 2, 'Two spark plugs in every cylinder.', '#engine3d'],
    ['sSRI0BLckGg', 'How magnetos work', 'Bryce Builds It All', 'Piston engines', 3, 'The spark needs no battery.', '#engine3d'],
    ['QcxLottMghg', 'How a constant-speed propeller works', 'FlightInsight', 'Propellers', 2, 'Oil pressure turns the blades.', 'ph:prop'],
    ['uitfdIkmWio', 'Propeller and governor in 3D', 'AvNerd VR', 'Propellers', 3, 'The flyweights: the brain of the governor.', 'ph:prop'],
    ['3gfGdKs9xGM', 'How jet engines work (turbofan animation)', '', 'Jet engines', 1, 'Most of the air never enters the core.', '#jet3d'],
    ['uUU9qxy2TKA', 'How a Jet Engine Works', '', 'Jet engines', 1, 'Which part drives which shaft.', '#jet3d'],
    ['V4MuuLSfEhA', 'How a Jet Engine Works, complete 2D cutaway', '', 'Jet engines', 2, 'Where pressure is highest: before the fire.', 'ph:jet'],
    ['rCfcSdBVz2I', 'How a Jet Engine Works Inside: Turbofan Explained', '', 'Jet engines', 2, 'Two shafts, one inside the other.', '#jet3d'],
    ['hNOyRTWL8rE', 'Smoke flow over a wing', 'NASA Video', 'Air and wings', 1, 'The smoke bends down behind the wing: that is lift.', '#tunnel3d'],
    ['IIHFkp1aAOI', 'Wind tunnel smoke over a wing', 'OkraJoe', 'Air and wings', 1, 'The moment the flow lets go.', '#tunnel3d'],
    ['BfyrJlQzZlo', 'Fundamentals of Lift 1: How Lift is Generated', '', 'Air and wings', 2, 'Pressure on top and below, together.', '#tunnel3d'],
    ['nBehIqH7XL4', 'How Airplane Wings REALLY Produce Lift', '', 'Air and wings', 2, 'Why "the upper path is longer" is wrong.', '#tunnel3d'],
    ['y6DwIIDGMDM', 'Cessna 172 wing assembly', 'Select Aviation College', 'Structure', 2, 'Few bolts, but the right ones.', '#wing3d'],
    ['wCRTfakMrtg', 'Wing test to the ultimate load', 'SAM Aircraft', 'Structure', 2, 'How far a wing bends before it breaks.', 'ph:limits'],
    ['BBeTSSfe_3Q', 'Testing a piece of wing spar', 'Bob Kuykendall', 'Structure', 3, 'Test a piece before trusting the whole.', 'ph:limits'],
    ['iTFZNrTYp3k', 'Aircraft Flutter', '', 'Structure', 3, 'Air can shake a tail to pieces: why top speed is a hard limit.', 'ph:limits'],
    ['1lAZvwWnoBg', 'Flutter Tests of the Full Span Lockheed Electra', '', 'Structure', 3, 'A model that shows what killed the real one.', 'ph:limits'],
    ['PN1BV11hVzI', 'How Helicopters Fly / How the Swashplate Works', '', 'Helicopters', 1, 'One plate still, one turning.', '#heli3d'],
    ['xairCL9m9ec', 'Helicopter Swashplate Control', '', 'Helicopters', 2, 'Raise it = up. Tilt it = go.', '#heli3d'],
    ['gi3N68xllME', 'How autorotation works', '', 'Helicopters', 2, 'Falling air keeps the rotor turning.', '#heli3d'],
    ['YMfUP8lx0FU', 'GASPS Schlieren Imaging of Supersonic Shockwaves', '', 'Speed of sound', 2, 'Every edge makes its own shock.', 'ph:sound'],
    ['frDB1QUc06o', "A Sonic Boom Isn't the Sound of Breaking the Sound Barrier", '', 'Speed of sound', 1, 'The boom follows the airplane all the way.', 'ph:sound'],
    ['69K4NJ5Fypw', 'Sonic Booms and the Lockheed Martin X-59', '', 'Speed of sound', 2, 'A long nose spreads the shocks.', 'ph:sound'],
    ['hJUsfnJfeAk', 'How Rockets Reach Orbit', '', 'Rockets and orbits', 1, 'Sideways speed matters more than height.', 'ph:orbit'],
    ['w0CJ4saWatg', "Why Rockets Don't Fly Straight Up", '', 'Rockets and orbits', 1, 'The slow lean after launch.', 'ph:orbit'],
    ['M4dAmjXRZ_M', 'How Does Multi-Stage Rocket Separation Work?', '', 'Rockets and orbits', 2, 'A second without any push.', 'ph:rocket'],
    ['6lY15RJDiyU', 'How to Get to Orbit: Spaceflight 101', '', 'Rockets and orbits', 2, 'Where the losses come from.', 'ph:rocket'],
    ['P23PA_sZlYE', "Understanding an Airplane's Pressurization System", '', 'Systems', 2, 'One valve at the back sets the cabin height.', 'ph:cabin'],
    ['M1UddxRAjbc', 'Aircraft Systems: Hydraulic System', '', 'Systems', 2, 'Small pump, big force.', 'ph:hyd'],
    ['3TtEwXgN-5c', 'Introduction to Airbus: FBW Principle (Control Laws)', '', 'Systems', 3, 'What the computers refuse to do.', 'ph:vote'],
    ['jeA18yKYxjA', 'How Fly-By-Wire Changed Aviation Forever', '', 'Systems', 2, 'No cable between stick and wing.', '#avionicsBus'],
    ['uritzp2u7MM', 'ILS Approach in Garmin G1000', '', 'Flying', 3, 'Two diamonds: left-right and up-down.', '#avionicsBus'],
    ['OpI0QhLhl3k', 'How to Use Vor in G1000', '', 'Flying', 3, 'You choose the line, the needle shows the side.', '#avionicsBus'],
    ['FmUVVAo7oyk', 'A320 Takeoff Tutorial (Thrust, Rudder, Rotation)', '', 'Flying', 2, 'The spoken speeds: 80, V1, rotate.', '#lab'],
    ['uI6PE3uuEQA', 'Cockpit Takeoff and Landing: Boeing 737', '', 'Flying', 1, 'Eyes move outside, then in, then outside.', '#lab'],
    ['Y3SOpZntVxU', '15kts Crosswind Landing in a C172', '', 'Flying', 2, 'The upwind wheel touches first.', '#lab'],
    ['oZ_Rhy1X6PA', 'Accident Case Study: Fair Weather Flier', '', 'Learning from accidents', 2, 'The moment when turning back was still easy.', '#safety'],
    ['QdbR3Jba7A4', 'Accident Case Study: Risk Stacking', '', 'Learning from accidents', 2, 'Small risks that add up.', '#safety'],
    ['8PBUVMCbmFQ', 'Accident Case Study: Into Thin Air', '', 'Learning from accidents', 2, 'High ground and a weak climb: think of Addis.', 'ph:power'],
    ['A6wJt9xCshI', "Accident Case Study: Everyone's Problem", '', 'Learning from accidents', 2, 'Who could have said something.', '#safety'],
    ['p5PbSkj4Ll0', 'Flying and Building a DIY RC Airplane From Scratch', '', 'Models and drones', 1, 'What to buy first.', ''],
    ['JBKC5i8MHIk', 'Flite Test: FT 3D scratch build', 'Flite Test', 'Models and drones', 2, 'Folding foam board into a wing.', ''],
    ['uFLyalsQ4cQ', 'How to Build a FPV Twin Engine Cargo Plane', '', 'Models and drones', 2, 'Two motors on a foam wing, like the Q400.', ''],
    ['4MfNThxyB_A', 'PID Tuning Part 1: PID Theory', '', 'Models and drones', 2, 'P and D belong together.', 'ph:pid'],
    ['1yxHcDXaGao', 'YMFC-AL Flight Test', '', 'Models and drones', 2, 'The design our quad started from.', 'ph:pid'],
  ];
  const host = document.getElementById('engVideos'), tabs = document.getElementById('engVidTabs'); if (!host) return;
  const KEY = 'hangarx.seen', LV = ['', 'Start here', 'Deeper', 'Expert'], esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  let seen = {}; try { seen = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const topics = [...new Set(V.map(v => v[3]))]; let topic = 'All', level = 0, q = '', all = false;
  const bar = document.createElement('div'); bar.className = 'vid-bar'; bar.innerHTML = `<input type="search" id="vidQ" placeholder="Search ${V.length} videos" aria-label="Search videos"><div class="seg" role="group" aria-label="Level">${['All', ...LV.slice(1)].map((n, i) => `<button type="button" class="seg-btn" data-lv="${i}">${n}</button>`).join('')}</div><span id="vidN" aria-live="polite"></span>`; host.before(bar);
  tabs.classList.add('vid-tabs'); tabs.innerHTML = ['All', ...topics].map(t => `<button type="button" class="seg-btn" data-vcat="${t}">${t}</button>`).join('');
  function draw() {
    tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vcat === topic))); bar.querySelectorAll('[data-lv]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.lv === level)));
    const w = q.toLowerCase().split(/\s+/).filter(Boolean), hit = V.filter(v => (topic === 'All' || v[3] === topic) && (!level || v[4] === level) && w.every(x => (v[1] + v[2] + v[3] + v[5]).toLowerCase().includes(x))), n = V.filter(v => seen[v[0]]).length, cut = all || topic !== 'All' || q ? hit : hit.slice(0, 9);
    document.getElementById('vidN').textContent = `${hit.length === V.length ? '' : hit.length + ' found · '}${n} of ${V.length} watched`;
    host.innerHTML = cut.map(([id, t, by, c, l, look, go], i) => `<article class="vid${seen[id] ? ' seen' : ''}"><button type="button" class="vid-pic v${i % 3}" data-vid="${id}" aria-label="Play: ${esc(t)}"><span aria-hidden="true">▶</span><em>${esc(c)}</em></button><b>${esc(t)}</b><p>Think about: ${esc(look)}</p><small>${LV[l]}${by ? ' · ' + esc(by) : ''} · <a href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener">YouTube ↗</a>${go ? ` · ${go.startsWith('ph:') ? `<a href="${window.__sys?.ids.includes(go.slice(3)) ? '#syslab' : '#physics'}" data-ph-open="${go.slice(3)}">Try it</a>` : `<a href="${go}">In 3D</a>`}` : ''}</small><button type="button" class="vid-ok" data-ok="${id}" aria-pressed="${!!seen[id]}" aria-label="Watched: ${esc(t)}">✓</button></article>`).join('') + (cut.length < hit.length ? `<button type="button" class="btn vid-more">Show all ${hit.length}</button>` : '') || '<p class="hint">Nothing found. Try another word.</p>';
    window.labProgress?.();
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(seen)); } catch {} };
  tabs.onclick = e => { const b = e.target.closest('[data-vcat]'); if (b) { topic = b.dataset.vcat; draw(); } };
  bar.onclick = e => { const b = e.target.closest('[data-lv]'); if (b) { level = +b.dataset.lv; draw(); } };
  document.getElementById('vidQ').oninput = e => { q = e.target.value; draw(); };
  host.onclick = e => {
    if (e.target.closest('.vid-more')) { all = true; return draw(); }
    const k = e.target.closest('[data-ok]'); if (k) { const id = k.dataset.ok; if (seen[id]) delete seen[id]; else seen[id] = 1; save(); k.setAttribute('aria-pressed', String(!!seen[id])); k.closest('.vid').classList.toggle('seen', !!seen[id]); document.getElementById('vidN').textContent = `${V.filter(v => seen[v[0]]).length} of ${V.length} watched`; window.labProgress?.(); return; }
    const b = e.target.closest('[data-vid]'); if (!b) return; if (!navigator.onLine) { UI.toast('Videos need the internet.'); return; }
    const f = document.createElement('iframe'); f.className = 'vid-pic'; f.src = `https://www.youtube-nocookie.com/embed/${b.dataset.vid}?autoplay=1&rel=0`; f.title = b.getAttribute('aria-label').slice(6); f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin'; b.replaceWith(f);
  };
  window.LabVideos = { V, topics, count: () => V.filter(v => seen[v[0]]).length };
  draw();
})();

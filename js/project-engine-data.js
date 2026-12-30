// project-engine-data.js — Full-Scale Light Aircraft Lab (1 to 5 seats: Ultralight,
// 2-seat Trainer, Cessna 172 / DA-40 4-seat Cruiser, and 5-seat Light Twin / Mini-Q400 concept).
// Covers EVERY major system and part, how it all fits together, step-by-step homebuilt
// engineering roadmap, realistic material substitutions, weight & balance presets,
// powerplants (piston + electric + turboprop), clearances, emergencies, and safety/certification.
// Educational & aspiration reference only — does not alter any firmware or RC parts list.
const HX_ENGINE_DATA = (() => {
  const GALLERY = [
    { id: 'cutaway', file: 'img/aircraft/aircraft-cutaway.jpg', title: 'Full Aircraft Cutaway (4-Seat High-Wing)', caption: 'Engine & firewall up front, cabin + dual controls in the middle, wing spars & fuel overhead, control cables running aft to the tail, tricycle gear underneath.' },
    { id: 'wing', file: 'img/aircraft/aircraft-wing.jpg', title: 'Exploded Wing Structure', caption: 'Front main I-beam spar carries bending lift loads; rear spar carries torsion & holds aileron/flap hinges; stamped ribs shape the airfoil; riveted D-box skin resists twisting.' },
    { id: 'cockpit', file: 'img/aircraft/aircraft-cockpit.jpg', title: 'Cockpit & Flight Systems', caption: 'Dual yokes, rudder pedals, engine levers, fuel selector, circuit breakers, six-pack / glass PFD, trim wheel, vents, and 4-point harnesses.' },
    { id: 'engine', file: 'img/aircraft/aircraft-engine.jpg', title: 'Horizontally-Opposed 4-Cylinder Aero Engine', caption: 'Air-cooled boxer layout (Lycoming / Rotax style): pistons, crank, camshaft, pushrods, dual independent magnetos, oil cooler, exhaust, starter, alternator & prop flange.' },
  ];

  // Aircraft classes (1 to 5 seats)
  const CLASSES = [
    {
      id: 'c1', name: '1-Seat Ultralight', seats: 1, ex: 'Legal Eagle / Kolb / Part 103 style',
      empty: 135, mtow: 265, powerHp: 40, wingArea: 11.2, span: 9.2, stallKmh: 52, cruiseKmh: 105, rangeKm: 280,
      fuelL: 22, fuelArm: 2.1, pilotArm: 2.0, paxArm: 2.0, bagArm: 2.5, emptyArm: 2.05, cgMin: 1.85, cgMax: 2.28,
      hours: '600–1,000 hrs', cost: 'Lowest real entry', note: 'Slow, forgiving, open or simple enclosed cockpit. Simplest way to truly learn airframe building before moving up to passengers.',
    },
    {
      id: 'c2', name: '2-Seat Trainer / LSA', seats: 2, ex: 'Zenair CH 750 / Van\'s RV-12 / DA-20 class',
      empty: 390, mtow: 650, powerHp: 100, wingArea: 12.1, span: 9.1, stallKmh: 76, cruiseKmh: 195, rangeKm: 750,
      fuelL: 75, fuelArm: 2.35, pilotArm: 2.15, paxArm: 2.15, bagArm: 2.9, emptyArm: 2.18, cgMin: 2.00, cgMax: 2.42,
      hours: '1,200–1,800 hrs', cost: 'Moderate (sheet Al / wood)', note: 'Sweet spot for first real passenger-carrying homebuilt: Rotax 912 (100 hp, mogas), aluminum blind-rivet or kit-built structure, great climb even in Addis.',
    },
    {
      id: 'c4', name: '4-Seat Cruiser', seats: 4, ex: 'Cessna 172 / Diamond DA-40 / RV-10 class',
      empty: 760, mtow: 1157, powerHp: 180, wingArea: 16.2, span: 11.0, stallKmh: 89, cruiseKmh: 230, rangeKm: 1100,
      fuelL: 200, fuelArm: 2.42, pilotArm: 2.15, paxArm: 3.15, bagArm: 3.85, emptyArm: 2.32, cgMin: 2.18, cgMax: 2.66,
      hours: '2,000–3,000 hrs', cost: 'High (engine + avionics)', note: 'Classic family cross-country plane. Requires strong wing carry-through spar, +3.8g/−1.52g load factor, dual ignition, and careful CG control with 4 adults + baggage.',
    },
    {
      id: 'c5', name: '5-Seat Light Twin (Mini-Q400)', seats: 5, ex: 'Baron / Seneca / mini turboprop concept',
      empty: 1380, mtow: 2150, powerHp: 440, wingArea: 19.5, span: 12.2, stallKmh: 118, cruiseKmh: 330, rangeKm: 1500,
      fuelL: 380, fuelArm: 2.60, pilotArm: 2.20, paxArm: 3.30, bagArm: 4.30, emptyArm: 2.52, cgMin: 2.38, cgMax: 2.86,
      hours: '3,500+ hrs', cost: 'Very high (2× engines/systems)', note: 'Two engines double fuel, maintenance, hydraulic/electrical complexity, AND add dangerous asymmetric thrust if one engine dies on takeoff (Vmc!). Always master single-engine first.',
    },
  ];

  // Whole-aircraft clickable zones (mapped to SVG explorer!)
  const ZONES = [
    { id: 'fuselage', name: 'Fuselage & Cabin', share: '16–20%', color: '#f1ab15', role: 'Central backbone connecting wing, tail, landing gear, seats, and engine firewall.', links: 'Carries wing spar box up top/bottom, bolted steel engine mount forward, tail fin aft, landing gear beneath.', key: 'Semi-monocoque riveted Al OR 4130 welded tube + fabric.' },
    { id: 'wing', name: 'Wing & Fuel Tanks', share: '14–18%', color: '#38bdf8', role: 'Generates 100% of lift, holds internal fuel near the center of gravity, and mounts ailerons & flaps.', links: 'Bolts straight into the fuselage carry-through spar box with precision AN bolts (and struts on high-wing designs).', key: 'Front main spar = bending (+3.8g/−1.52g); D-box skin = twist; ribs = airfoil.' },
    { id: 'empennage', name: 'Tail (Empennage)', share: '3–5%', color: '#a78bfa', role: 'Horizontal stabilizer + elevator keep pitch stable; vertical fin + rudder keep yaw straight.', links: 'Mounted at the end of the tailcone; long moment arm means small tail forces control the whole aircraft.', key: 'Always balance elevator/rudder mass statically to stop deadly flutter!' },
    { id: 'controls', name: 'Flight Controls', share: '2–3%', color: '#34d399', role: 'Mechanical links turning pilot hands/feet into exact surface angles (zero computer required!).', links: 'Yoke/stick & pedals → stainless 7×19 cables, pulleys, turnbuckles & pushrods → bellcranks → hinges.', key: 'Two independent paths checked before EVERY flight: free, correct, and full travel.' },
    { id: 'gear', name: 'Landing Gear & Brakes', share: '7–10%', color: '#fb923c', role: 'Absorbs hard touchdown energy (vertical sink up to ~3 m/s!), steers on ground, and stops the aircraft.', links: 'Bolts to reinforced main bulkhead/spar box; nose gear links to rudder pedals for steering.', key: 'Spring steel, fiberglass leaf, or oleo-pneumatic shock struts + hydraulic disc brakes.' },
    { id: 'engine', name: 'Engine & Propeller', share: '20–28%', color: '#f43f5e', role: 'Converts fuel (or battery) into thrust, generates cabin heat, and turns the alternator for electricity.', links: 'Hangs on rubber-isolated 4130 mount ahead of stainless firewall; prop bolts to crankshaft flange.', key: 'Dual independent ignition (2 spark plugs per cylinder) so one fault never stops the engine!' },
    { id: 'fuel', name: 'Fuel System', share: '10–18% (wet)', color: '#eab308', role: 'Stores, filters, drains water, selects tanks, and feeds clean steady fuel to the engine at every attitude.', links: 'Wing tanks → shutoff/selector valve → gascolator water bowl → mechanical + electric boost pump → carb/injector.', key: 'Gravity-feed on high-wing planes; low-wing planes MUST have redundant fuel pumps!' },
    { id: 'electrical', name: 'Electrical & Avionics', share: '4–7%', color: '#22d3ee', role: 'Powers starter, radios, transponder, lights, instruments, and warning systems reliably.', links: 'Battery + engine alternator → master/avionics relays → circuit-breaker bus → shielded wiring.', key: 'Essential instruments (airspeed, altimeter, compass) work even if the ENTIRE battery dies!' },
    { id: 'safety', name: 'Occupant Safety', share: '4–6%', color: '#10b981', role: 'Keeps people alive in a crash or emergency landing: seats, harnesses, doors, ELT, and optional parachute.', links: '4-point harnesses bolt straight into primary airframe structure (never thin seat sheet metal!).', key: 'Energy-absorbing seats, dual escape latches, fire extinguisher, CO detector, 406 MHz ELT.' },
  ];

  // First-principles physics for FULL-SCALE passenger aircraft
  const FIRST_PRINCIPLES = [
    {
      id: 'four-forces', title: '1 · The Four Forces', tag: 'Flight', formula: 'L = W (level)  ·  T = D (constant speed)',
      body: 'Every airplane balances four forces: Lift (up, from wings), Weight (down, gravity), Thrust (forward, from engine/prop), and Drag (backward, air friction + induced lift drag). To climb, you need excess POWER (more thrust power than drag power). To turn, you tilt Lift sideways.',
      example: 'A 1,157 kg Cessna 172 weighs 11,346 N. In steady cruise, its wings generate ~11,346 N of lift while thrust/drag are only ~1,100 N (~10:1 lift-to-drag ratio!).',
    },
    {
      id: 'lift', title: '2 · Wing Lift & Stall', tag: 'Aerodynamics', formula: 'L = ½ × ρ × V² × S × C_L',
      body: 'Lift grows with air density (ρ), airspeed squared (V²), wing area (S), and lift coefficient (C_L, set by airfoil shape, flaps, and angle of attack). Push angle of attack past ~15–18° and airflow separates: the wing STALLS instantly — regardless of airspeed!',
      example: 'Adding 30° flaps boosts C_L max from ~1.5 to ~2.1, dropping landing speed from ~105 km/h to ~89 km/h so you need less runway.',
    },
    {
      id: 'load', title: '3 · Structural Load Factors (g-loads)', tag: 'Structures', formula: 'Normal: +3.8g / −1.52g  ·  Ultimate: × 1.5',
      body: 'In a steep 60° banked turn, the wings carry TWICE the plane\'s weight (2.0g). Hitting severe turbulence adds sudden extra load. Real 1–5 seat passenger airplanes are engineered for +3.8g limit load (zero permanent bending) and +5.7g ultimate load (1.5× safety factor, zero breaking!).',
      example: 'A 1,150 kg 4-seat airplane wing spar must survive 1,150 × 5.7 = 6,555 kg (6.5 metric tons!) of upward pull without snapping.',
    },
    {
      id: 'stability', title: '4 · Stability & Center of Gravity (CG)', tag: 'Balance', formula: 'CG ALWAYS ahead of Center of Pressure',
      body: 'If you put too much baggage or heavy passengers in the back, CG moves behind the safe aft limit — the nose pitches up uncontrollably and the plane enters an unrecoverable flat spin! If CG is too far forward, the elevator runs out of pull during landing flare.',
      example: 'Always calculate Weight & Balance BEFORE every single flight (use the live CG envelope calculator below).',
    },
    {
      id: 'flutter', title: '5 · Flutter & Control Rigidity', tag: 'Danger', formula: 'Resonance + flexible surface = structural loss',
      body: 'At high speed, an unbalanced aileron, elevator, or rudder can start vibrating violently with airflow — gaining energy every cycle until it rips the tail off in under 1 second! Real aircraft solve this with stiff structures, zero sloppy hinges, and lead counterweights ahead of the hinge line.',
      example: 'Never paint a thick extra coat on an elevator or rudder without re-checking its static mass balance!',
    },
    {
      id: 'altitude', title: '6 · Addis Ababa High-Altitude Flight (~2,350 m)', tag: 'Local air', formula: 'ρ ≈ 0.97 kg/m³ (79% of sea level)',
      body: 'At Bole / Addis (~2,350 m, rising to 3,200+ m density altitude on hot afternoons!), thinner air hits EVERY system at once: (1) naturally aspirated piston engines lose ~21–28% power, (2) propellers grab less air, (3) wings need ~12–16% higher TRUE airspeed for lift, so takeoff ground roll jumps ~40–60% longer and climb rate drops almost in HALF!',
      example: 'A C172 that climbs 700 ft/min at sea level on a cool morning may only manage 300–400 ft/min on a warm Addis afternoon! Turbocharged or oversized engines make a massive difference in highland countries.',
    },
  ];

  // Full-scale powerplant comparison (1–5 seats)
  const POWERPLANTS = [
    { name: 'Lycoming / Continental (O-235, O-320, O-360)', hp: '110–200 hp', fuel: 'Avgas 100LL', eff: '25–30%', wkg: '1.1–1.5 hp/kg', alt: 'Loses ~25% at 2,350 m (NA)', cost: 'High (proven std)', safe: 'good', note: 'Direct-drive, air-cooled boxer, dual magnetos, ultra-reliable 2,000 hr TBO. Gold standard for C172/RV-class planes.' },
    { name: 'Rotax 912 / 915 / 916 iS', hp: '100–160 hp', fuel: 'Car petrol (Mogas)', eff: '30–35%', wkg: '1.5–2.0 hp/kg', alt: '915/916 turbo = full power in Addis!', safe: 'good', cost: 'High (best modern)', note: 'Light, gearbox-reduced, liquid-cooled heads, fuel-injected, dual ignition. Best engine ever made for 2-seat & light 4-seat homebuilts.' },
    { name: 'Aero-Diesel (Austro AE300 / CD-155)', hp: '135–170 hp', fuel: 'Jet-A / Diesel', eff: '36–42%', wkg: '0.9–1.2 hp/kg', alt: 'Turbocharged = awesome in Addis!', safe: 'good', cost: 'Very high', note: 'Powers the real Diamond DA-40 NG. Uses Jet-A (available everywhere globally!), single-lever FADEC, tiny fuel burn.' },
    { name: 'Auto-Engine Conversion (Subaru / Honda / VW)', hp: '60–180 hp', fuel: 'Car petrol', eff: '26–32%', wkg: '0.8–1.2 hp/kg', alt: 'Turbo helps; watch cooling!', safe: 'bench', cost: 'Low–Medium', note: 'Real experimental builders adapt car engines using a PSRU (gearbox) + dual ECUs/alternators. Tricky cooling, vibration & weight penalties — high engineering skill!' },
    { name: 'Electric Motor + Li-ion Battery (1–2 Seat)', hp: '40–100 kW', fuel: 'Electricity', eff: '82–88%', wkg: '3–5 kW/kg (motor only!)', alt: 'Zero power loss at altitude!', safe: 'good', cost: 'High batteries', note: 'Like the Pipistrel Velis Electro! Incredible climb & simplicity in Addis — ONLY limitation is ~45–60 min endurance due to battery weight (0.20–0.25 kWh/kg).' },
    { name: 'Small Turboprop (Mini-Q400 dream)', hp: '250–600 shp', fuel: 'Jet-A / Kerosene', eff: '18–24%', wkg: '3.0–5.0 hp/kg', alt: 'Loves high & fast!', safe: 'never', cost: 'Extreme ($250k+)', note: 'Jet core spins 40,000–60,000 RPM driving a huge reduction gearbox. Impossible as a home scrap build; uncertified tiny turbines are high-risk.' },
  ];

  // Energy density comparison
  const ENERGY_SOURCES = [
    { name: 'Jet-A / Diesel', raw: 43.0, eff: 0.38, color: '#fb923c', note: 'Modern aero-diesel burns ~30–40% less fuel per km than older petrol pistons.' },
    { name: 'Avgas / Car Petrol (Gasoline)', raw: 44.0, eff: 0.28, color: '#f1ab15', note: 'Piston aircraft convert ~25–32% into shaft work; huge flight range.' },
    { name: 'Hydrogen (liquid / 700 bar)', raw: 120.0, eff: 0.48, color: '#38bdf8', note: 'Future aviation research; heavy pressurized tanks & leak risk today.' },
    { name: 'Aviation Li-ion / LiFePO4 Pack', raw: 0.72, eff: 0.85, color: '#34d399', note: '85% motor efficiency makes short 45–60 min trainers awesome, but still ~16× heavier than fuel for long trips.' },
    { name: 'Dry Wood / Coal (Steam)', raw: 15.0, eff: 0.08, color: '#a47148', note: 'Heavy boiler kills payload; stationary history only.' },
  ];

  // Complete whole-aircraft part-by-part encyclopedia (~46 parts across ALL 9 subsystems!)
  // fam: fuselage | wing | tail | controls | gear | engine | fuel | elec | safety
  const PARTS = [
    // --- 1. FUSELAGE & AIRFRAME ---
    { fam: 'fuselage', name: 'Primary Frame (4130 Truss vs Semi-Monocoque)', role: 'Forms the cabin shell and carries bending, twisting, landing, and engine loads from nose to tail.', stress: '+3.8g/−1.52g flight loads + hard landing torsion + prop twist.', tol: 'Straight & aligned within 1–2 mm across 5–7 m length.', fail: 'Corrosion inside hidden tubes, cracked weld heat-affected zones, loose rivets.', sub: '4130 chromoly steel tube welded truss + fabric (Piper Cub / bush) OR riveted 6061-T6 / 2024-T3 aluminum semi-monocoque (C172 / RV) OR birch ply + Sitka spruce + fiberglass.', fly: 'Certified/traceable 4130, 6061-T6/2024-T3, or aircraft Sitka spruce.' },
    { fam: 'fuselage', name: 'Longerons & Stringers', role: 'Lengthwise beams running nose to tail that resist bending up/down and side-to-side.', stress: 'High tension on top during negative g, compression on bottom during flare/climb.', tol: 'Continuous splice plates across joints; zero sharp bends without radius.', fail: 'Buckled thin skin/stringer after tail-strike or hard landing.', sub: 'Bent L-angle / Z-channel 6061-T6 aluminum extrusions or laminated Sitka spruce strips.', fly: 'Continuous aviation alloy angles or clear straight-grain spruce.' },
    { fam: 'fuselage', name: 'Bulkheads & Formers', role: 'Cross-section rings giving the fuselage its shape and transferring concentrated loads (gear, wing, tail, seats) into the skin.', stress: 'Very high local shear and bending around wing & gear mounts.', tol: 'Flat/square to centerline within 0.5°.', fail: 'Fatigue cracks at sharp cutout corners (always drill stop-holes & round corners!).', sub: 'Hydraulically/hammer-formed 6061-T6 sheet with flanged edges & lightening holes, or birch ply/epoxy rings.', fly: 'Flanged aircraft Al or aircraft plywood (GL-1 / Finnish birch).' },
    { fam: 'fuselage', name: 'Wing Carry-Through Spar Box', role: 'The single strongest beam in the fuselage — joins the left & right wings so they carry the entire airplane without folding upward!', stress: 'Takes full 5.7× ultimate weight bending moment across the cabin roof or floor.', tol: 'Precision reamed AN bolt holes (0.00–0.05 mm clearance, zero slop!).', fail: 'Worn oval bolt hole = wing knock/failure; corrosion hidden under cabin floor.', sub: 'Machined 2024-T3 / 7075-T6 box beam or welded 4130 gusseted steel bridge.', fly: 'Strictly engineered primary alloy + inspected AN6–AN8 steel bolts.' },
    { fam: 'fuselage', name: 'Stainless Steel Firewall', role: 'Fireproof wall separating the hot engine bay from the human cabin. Buys 5–15 precious minutes in an engine fire!', stress: 'Withstands direct 1,100 °C flame for 15 min without burning through.', tol: 'All cable/wire pass-throughs sealed with steel grommets & fire-stop caulk (never plastic!).', fail: 'Unsealed hole or aluminum panel that melts in 30 s letting toxic smoke & flames into the cabin.', sub: '0.015–0.020" (0.4–0.5 mm) 304/321 stainless steel OR titanium sheet.', fly: 'Stainless steel or titanium ONLY — never aluminum, wood, or fiberglass!' },
    { fam: 'fuselage', name: 'Skin Panels & Aviation Rivets', role: 'Thin outer sheet carrying aerodynamic airloads AND huge torsional/shear twisting stiffness.', stress: 'Shear ripples, cabin pressure noise, vibration fatigue.', tol: 'Solid AN470/AN426 rivets (buck-formed) or structural aviation blind rivets (Cherry/LP4); edge distance ≥ 2× rivet diameter.', fail: 'Hardware-store hollow pop rivets loosening from vibration ("smoking rivets" with black dust rings).', sub: '0.020–0.032" (0.5–0.8 mm) 2024-T3 Alclad or 6061-T6 sheet, OR Dacron/Oratex aircraft fabric over truss.', fly: 'Alclad 2024-T3 / 6061-T6 with solid or structural aviation rivets.' },
    { fam: 'fuselage', name: 'Windshield & Windows', role: 'Aerodynamic visibility enclosure resisting 250+ km/h wind pressure and minor bird strikes.', stress: 'Wind suction upward/outward, UV cracking, scratch haze.', tol: 'Mounted with rubber/slotted expansion holes so thermal expansion doesn\'t crack it.', fail: 'Drilling tight holes causes spider-web cracks; cheap plastic yellows or shatters like glass.', sub: '3–6 mm optical-grade cast acrylic (Plexiglas) or polycarbonate (Lexan — tougher against birds, scratches easier).', fly: 'Cast acrylic or UV-coated polycarbonate; never window glass!' },
    { fam: 'fuselage', name: 'Cabin Doors, Hinges & Dual Latches', role: 'Safe entry and guaranteed stay-shut closure in flight + instant exit after an emergency landing.', stress: 'Low-pressure suction tries to pop doors open in flight; jammed door traps occupants in crash.', tol: 'Two independent locking points (e.g., pin + secondary latch) + positive door-ajar warning.', fail: 'Door opens in flight → loud roar, distraction, airflow disturbance (stay calm & land!).', sub: 'CNC/fabricated Al frame + piano hinges + automotive-style dual-stage cam latches + emergency pin release.', fly: 'Dual-latch locking mechanism + sturdy exterior/interior handles.' },

    // --- 2. WING & AERODYNAMICS ---
    { fam: 'wing', name: 'Main Front Spar (I-Beam / Box)', role: 'The backbone of each wing — supports almost ALL upward bending lift forces.', stress: 'Top cap in huge compression (buckling risk), bottom cap in huge tension (fatigue crack risk), web in vertical shear.', tol: 'Zero nicks/scratches on bottom flange; exact bolt torque & reamed attach holes.', fail: 'Overload bend in severe turbulence/pull-up, hidden stress corrosion, or wing-root fatigue crack.', sub: 'Built-up 2024-T3 / 6061-T6 aluminum I-beam (extruded caps + riveted web), Sitka spruce laminated box spar, or carbon-fiber spar cap.', fly: 'Strictly calculated primary structure — never guess thickness!' },
    { fam: 'wing', name: 'Rear Spar & Drag/Anti-Drag Bracing', role: 'Prevents the wing from twisting or sweeping backward under drag and carries aileron/flap hinge brackets.', stress: 'Torsion, aft drag load, control surface hinge loads.', tol: 'Straight parallel alignment so flaps/ailerons never bind when wing flexes under 3.8g!', fail: 'Binding aileron/flap hinge under load, twisted wing causing constant rolling trim.', sub: 'Lighter C-channel aluminum spar + diagonal drag cables/struts.', fly: 'Aviation Al C-channel or spruce spar.' },
    { fam: 'wing', name: 'Wing Ribs & Airfoil Profile', role: 'Hold the exact curved airfoil cross-section (e.g., NACA 2412 / 4412) and pass skin air pressure into the spars.', stress: 'Air suction pulls upper skin UP strongly — ribs transfer that straight to the spar!', tol: 'Profile accurate within 1–2 mm across chord; flanged lightening holes prevent oil-canning.', fail: 'Buckled flange, crushed rib from walking on wing (only step on marked WALK areas!).', sub: 'Stamped/hydro-formed 6061-T6 aluminum ribs, laser-cut birch ply ribs, or hot-wire foam + fiberglass skin.', fly: 'Flanged Al, aircraft ply, or vacuum-bagged composite ribs.' },
    { fam: 'wing', name: 'Leading-Edge D-Box Skin', role: 'Curved front sheet wrapping from top spar cap around the nose to bottom spar cap — forms a closed stiff tube against twisting!', stress: 'Highest air pressure/suction + hail/bug/bird impact.', tol: 'Smooth rivet flushness & clean curve (turbulence here kills lift & increases stall speed!).', fail: 'Dented leading edge drops climb rate & triggers early asymmetric stall.', sub: 'Rolled 0.025–0.032" 2024-T3 Al sheet or molded fiberglass/carbon shell.', fly: 'Precision rolled Alclad or composite D-box.' },
    { fam: 'wing', name: 'Wing Struts (High-Wing Designs)', role: 'Diagonal brace from lower fuselage to mid-wing — cuts wing-root bending load by ~70%, letting the wing spar be dramatically lighter!', stress: 'Massive TENSION in positive g flight; COMPRESSION in negative g or sitting parked in gusts.', tol: 'Aerodynamic teardrop cross-section + jury struts to stop mid-span buckling.', fail: 'Hidden internal rust inside steel strut tube (check with drain holes & oil fogging!).', sub: 'Streamlined 4130 steel or 6061-T6 extruded aluminum airfoil strut.', fly: 'Extruded aero strut tube + rated AN fork bolts.' },
    { fam: 'wing', name: 'Ailerons (Roll Control)', role: 'Outer trailing-edge hinged surfaces moving opposite each other (left up / right down = bank left).', stress: 'Airload + flutter resonance risk + differential adverse yaw.', tol: 'Static mass-balanced on hinge line + differential throw (more UP than DOWN reduces adverse yaw!).', fail: 'Flutter rip-off if loose/unbalanced, jammed hinge bolt, wrong cable rigging (bank reversed!).', sub: 'Riveted Al skin over mini-ribs + sealed gaps + lead nose balance strip.', fly: 'Mass-balanced, zero-slop riveted/composite surface.' },
    { fam: 'wing', name: 'Flaps (High-Lift Landing Devices)', role: 'Inboard hinged surfaces extending down (10°–40°) to increase lift & steepen approach without gaining speed.', stress: 'Huge downward air pressure if extended above max flap speed (V_FE)!', tol: 'Both sides MUST extend symmetrically — asymmetric flap causes violent uncontrolled roll!', fail: 'Asymmetric flap jam (broken pushrod/cable), structural bend from deploying too fast.', sub: 'Plain, slotted, or Fowler flaps driven by single torque-tube + electric actuator or manual Johnson-bar lever.', fly: 'Mechanically linked torque-tube (guarantees equal L/R!).' },
    { fam: 'wing', name: 'Wingtips, Navigation Lights & Pitot Tube', role: 'Caps wing ends to reduce wingtip vortex drag, carries Red (left) / Green (right) nav lights + strobes, and mounts pitot speed probe out in clean air.', stress: 'Vibration, rain/ice, bug blockage inside pitot.', tol: 'Pitot tube must sit parallel to airflow & outside prop blast disturbance; use pitot cover parked!', fail: 'Mud-dauber wasp nests inside pitot tube = ZERO airspeed reading in flight (happens constantly in real life!).', sub: 'Molded fiberglass tips + heated/unheated aluminum pitot mast.', fly: 'Clean fiberglass tip + drainable pitot probe.' },

    // --- 3. EMPENNAGE (TAIL) ---
    { fam: 'tail', name: 'Horizontal Stabilizer & Elevator', role: 'Fixed wing at the rear pushing slightly DOWN to balance the aircraft; hinged elevator tilts nose up/down.', stress: 'Balancing downforce + turbulent prop wash + flutter.', tol: 'Exact incidence angle (often −1° to −3° relative to wing); elevator mass-balanced!', fail: 'Elevator flutter, broken hinge, loose trim tab vibration.', sub: 'Built-up 6061-T6 / 2024-T3 mini-wing structure or composite foam/fiberglass.', fly: 'Mass-balanced primary structure.' },
    { fam: 'tail', name: 'Trim Tab (Pitch Relief)', role: 'Tiny hinged tab on the trailing edge of the elevator — holds the nose at desired speed so the pilot doesn\'t arm-wrestle the yoke for hours!', stress: 'High-speed airflow buzz if linkage has any play.', tol: 'Zero slop in pushrod/jackscrew; moves OPPOSITE to elevator!', fail: 'Runaway electric trim (must have disconnect switch/breaker right next to hand!).', sub: 'Manual bowden cable or jackscrew trim wheel + small sheet-Al tab.', fly: 'Zero-slop manual wheel or clutched electric servo.' },
    { fam: 'tail', name: 'Vertical Fin & Rudder', role: 'Prevents sideways weathercock wobble and counters adverse yaw/propeller torque (critical in a climb & on multi-engine failure!).', stress: 'Side gust loads, P-factor push at high power/low speed.', tol: 'Mass-balanced rudder; tall/wide enough to stop spins & maintain control in engine-out (twin!).', fail: 'Tail strike dragging rudder bottom; insufficient rudder authority on twin engine-out.', sub: 'Riveted Al spars/ribs + fabric or Al skin.', fly: 'Engineered vertical tail area + balanced rudder.' },

    // --- 4. FLIGHT CONTROLS ---
    { fam: 'controls', name: 'Control Yoke / Center Stick & Pedals', role: 'Pilot interface translating hand/foot pressure into pitch, roll, and yaw (+ toe brakes at top of pedals!).', stress: 'Pilot panic pull up to 100+ kgf on stick/yoke without bending!', tol: 'Smooth bearings, dual linked controls for instructor/co-pilot, full knee/panel clearance.', fail: 'Seat slides back on takeoff → pilot hangs on yoke accidentally pitching nose straight up!', sub: 'Welded 4130 control column/torque tube + machined aluminum handle/pedals.', fly: 'Heavy-duty tested steel/Al assembly.' },
    { fam: 'controls', name: '7×19 Stainless Cables, Pulleys & Turnbuckles', role: 'Transmit pulling forces reliably from cockpit all the way to the tail and wings.', stress: 'Repeated flexing over pulleys + constant pre-tension (changes with hot/cold temps!).', tol: '7×19 flexible aircraft cable (1/8" typical), Nicopress swages checked with go/no-go gauge, turnbuckles safety-wired!', fail: 'Frayed cable strands ("meat hooks") hidden inside pulley fairleads; missing safety wire unthreads turnbuckle mid-flight!', sub: 'Strictly aviation 7×19 stainless/galvanized wire rope + phenolic/Al pulleys + AN turnbuckles.', fly: 'Aviation cable + safety-wired turnbuckles (never hardware-store clothesline!).' },
    { fam: 'controls', name: 'Push-Pull Tubes, Bellcranks & Rod Ends', role: 'Stiff aluminum tubes converting cable pulls into precise flap/aileron/elevator hinge angles.', stress: 'Buckling under push force; bolt shear at rod ends.', tol: 'Hardened aircraft Heim/rod-end bearings; check jam nuts & witness paint!', fail: 'Loose rod-end slop invites flutter; un-torqued bolt backing out.', sub: '6061-T6/2024-T3 seamless tubes + rivetted forks + certified rod ends.', fly: 'Rated aircraft pushrods + self-locking AN nuts.' },
    { fam: 'controls', name: 'Mechanical Travel Stops', role: 'Hard metal limit blocks stopping control surfaces at max safe angle BEFORE cables stretch or hinges jam.', stress: 'Full pilot shove load.', tol: 'Stops hit at the surface horn/bellcrank BEFORE yoke hits the panel or knees!', fail: 'Over-centering a bellcrank locks controls solid in a steep dive!', sub: 'Bolted steel/Al bumper blocks.', fly: 'Mandatory positive metal stops on every axis.' },

    // --- 5. LANDING GEAR & BRAKES ---
    { fam: 'gear', name: 'Main Landing Gear Struts', role: 'Absorb touchdown shock, widen wheel track so plane doesn\'t tip over in crosswinds, and support full MTOW on bumpy grass/gravel.', stress: 'Up to 2.5–3.5× aircraft weight impact during hard landing!', tol: 'Slight toe-in (0°–0.5°), symmetric height left/right.', fail: 'Weak welded socket cracks; bouncy gear induces porpoising kangaroo landings.', sub: 'Tapered 6150 spring steel legs (Cessna style), molded E-glass composite legs (DA-40/RV), OR bungee-cord steel truss (bush planes).', fly: 'Heat-treated spring steel, composite blade, or oleo strut.' },
    { fam: 'gear', name: 'Nose Gear & Shimmy Damper', role: 'Carries ~15–20% of weight, turns with rudder pedals for easy taxiing, and prevents violent front-wheel wobble ("shimmy").', stress: 'Heavy prop weight + pothole bangs + braking nose-dive load.', tol: 'Caster trail positive (wheel trails behind pivot axis so it self-centers!).', fail: 'Propeller strike if nose tire collapses or strut bottoms hard; shimmy cracks engine mount.', sub: '4130 welded fork + oleo/rubber-puck damper + friction/hydraulic shimmy damper.', fly: 'Sturdy fork with proper ground clearance for prop (min 9" / 23 cm!).' },
    { fam: 'gear', name: 'Wheels, Aircraft Tires & Tubes', role: 'Rolling contact with runway — sized big enough for rough unpaved strips!', stress: 'Instant spin-up from 0 to 100 km/h at touchdown + high heat from hard braking.', tol: 'Aviation 4–6 ply tubeless/tubed tires (never over-inflated); keep valve stems indexed with red slip mark.', fail: 'Low pressure spins tire on rim shearing valve stem flat instantly on landing!', sub: 'Matco / Cleveland / Grove aluminum split-rim wheels + aviation tires (bigger bush tires for gravel/grass).', fly: 'Rated aircraft wheels & tires (never lawnmower/wheelbarrow tires!).' },
    { fam: 'gear', name: 'Hydraulic Disc Brakes & Master Cylinders', role: 'Differential left/right braking (stops plane + tight ground turns in crosswinds!) + parking brake valve.', stress: 'Braking heat spikes > 300 °C on long hot-day stops (Addis high-speed landings!).', tol: 'Braided stainless hoses near hot discs; aviation red hydraulic fluid (MIL-PRF-5606).', fail: 'Air bubbles (spongy pedal), vapor boil, fluid leak from cracked rubber line.', sub: 'Toe-brake master cylinders on rudder pedals + aluminum calipers + stainless discs.', fly: 'Dual independent L/R hydraulic discs.' },

    // --- 6. ENGINE, PROPELLER & MOUNT (FULL-SCALE AERO!) ---
    { fam: 'engine', name: 'Crankcase, Cylinders & Cooling Fins', role: 'Pressure vessel and heat-shedding housing for 4–6 horizontally-opposed pistons (low profile = better view over the nose!).', stress: 'Peak combustion pressure 50–80 bar; head temp 180–230 °C.', tol: 'Baffle seals force ALL ram air BETWEEN fins — never bypassing around engine!', fail: 'Shock-cooling crack (chopping throttle cold in fast descent) or blocked cowl duct overheating rear cylinders.', sub: 'Proven certified/rebuilt aero engine (Lycoming/Continental/Rotax) or carefully engineered auto conversion.', fly: 'Proven aircraft engine — don\'t invent an unverified engine to fly passengers!' },
    { fam: 'engine', name: 'Pistons, Rings, Rods, Crank & Cam', role: 'Converts expanding combustion pressure into smooth rotation; 4-stroke camshaft runs at ½ crank speed opening intake/exhaust valves.', stress: 'Millions of fatigue cycles; continuous 75% power cruise (far harder than a car engine!).', tol: 'Clearances measured to 0.005–0.05 mm; zero metal shavings in oil filter!', fail: 'Detonation (low-octane fuel/too lean), stuck valve, spun bearing from low oil.', sub: 'Forged aviation alloys matched as an engineered kit (see animated cutaway above!).', fly: 'Certified/proven matched rotating assembly.' },
    { fam: 'engine', name: 'Dual Independent Ignition (2× Magnetos / Dual ECU)', role: 'Two SEPARATE spark systems firing two spark plugs per cylinder — so even if the battery dies completely OR one magneto breaks, the engine keeps running smoothly!', stress: '15–25 kV spark pulses; hot oil/vibration.', tol: 'Timed accurately (~20–25° BTDC); check RPM drop (< 150 rpm) on EVERY run-up before takeoff!', fail: 'Dead mag found in run-up (DO NOT FLY!), bad shielded lead, fouled plug.', sub: 'Dual self-powered Bendix/Slick magnetos OR dual independent solid-state electronic ignitions on separate batteries.', fly: 'Mandatory 2× independent ignition sources!' },
    { fam: 'engine', name: 'Induction, Carburetor Heat & Fuel Injection', role: 'Filters dusty air, mixes fuel at ~14.7:1 (adjusted via cockpit Mixture lever as Addis altitude rises!), and prevents deadly carburetor ice.', stress: 'Carb venturi drops air temp by 15–25 °C — ice can choke a carb even on a warm humid 20 °C day!', tol: 'Alternate/heated air duct draws warm exhaust-shroud air straight into carb when needed.', fail: 'Carb ice silently robs RPM in cruise/descent; forgetting to LEAN mixture at 2,350 m+ floods plugs & loses power!', sub: 'Fuel injection (nearly immune to ice!) or float carb + reliable cable-actuated carb heat flap.', fly: 'Fuel injection or carb + positive carb heat.' },
    { fam: 'engine', name: 'Oil System & Oil Cooler', role: 'Lubricates moving metal AND carries away ~30% of engine heat through a radiator-style oil cooler.', stress: 'Pressure 30–80 psi; temp 80–115 °C.', tol: 'Inspect oil filter pleats every 25–50 hrs for shiny metallic flakes (early warning of bearing failure!).', fail: 'Cracked oil cooler hose dumps entire sump in 90 s → seized engine mid-air!', sub: 'Engine-driven gear pump + vernatherm bypass valve + fire-sleeved Aeroquip hoses.', fly: 'Redundant clamps + fire-sleeved pressure lines.' },
    { fam: 'engine', name: 'Engine Mount & Dynafocal Rubber Isolators', role: 'Welded tubular steel cradle hanging the shaking engine off the firewall without shaking the fuselage apart.', stress: 'Full engine weight × 3.8g + prop gyroscopic torque + vibration.', tol: '4130 TIG-welded truss + rubber isolator biscuits matching engine CG.', fail: 'Hidden weld crack behind mounting ring; sagging rubber lets spinner scrape cowling.', sub: 'TIG-welded 4130 chromoly tube mount + aircraft rubber isolators.', fly: 'Certified/professionally inspected TIG 4130 mount.' },
    { fam: 'engine', name: 'Exhaust Headers & Cabin Heat Muff', role: 'Carries 750 °C exhaust safely under the belly; outer metal shroud wraps one pipe to warm fresh outside air for cabin heat & defrost.', stress: 'Extreme heat expansion + vibration cracking.', tol: 'Slip joints allow heat growth; inspect INSIDE heat muff every year for pinholes!', fail: 'Cracked exhaust pipe leaks invisible Carbon Monoxide (CO) straight into cabin heat — deadly sleepiness in flight!', sub: '321 stainless steel mandrel-bent headers + CO detector stuck right on panel.', fly: '321 stainless exhaust + active digital CO detector.' },
    { fam: 'engine', name: 'Propeller & Spinner (Fixed vs Constant-Speed)', role: 'Converts 100–250 hp into forward thrust. Fixed-pitch = simple, lighter. Constant-speed = hydraulic governor shifts blade angle in flight like a car transmission (awesome for Addis climb + fast cruise!).', stress: 'CENTRIFUGAL PULL of 5–15 metric TONS trying to yank each blade straight off the hub!', tol: 'Balanced & tracked within 1.5 mm; inspect nicks immediately (stress risers crack blades!).', fail: 'Hidden crack grows from stone nick → blade departs → engine rips off mount in 0.5 s!', sub: 'Certified Sensenich/McCauley/MT wood-composite or forged aluminum propeller.', fly: 'Never run an uncertified DIY prop on a passenger airplane!' },
    { fam: 'engine', name: 'Cowling & Air Baffles', role: 'Streamlined nose shell smoothing drag AND trapping pressurized high-pressure ram air over top of cylinders, forcing it down through fins.', stress: 'Prop wash vibration + heat.', tol: 'Exit opening area ~1.3–1.8× inlet area so air flows cleanly without stagnation.', fail: 'Loose cowling latch opens over windshield; missing silicone baffle strips overheat rear cylinder #3/#4.', sub: 'Hand-laid fiberglass/epoxy shells + Camloc/Dzus quick-release metal fasteners.', fly: 'Composite cowling + tight silicone-sealed baffles.' },

    // --- 7. FUEL SYSTEM ---
    { fam: 'fuel', name: 'Wing Fuel Tanks (Integral / Bladder / Welded Al)', role: 'Store 22–380 L of fuel safely inside wings — keeping heavy weight right at CG and AWAY from cabin passengers in a crash.', stress: 'Sloshing surge loads, wing flex, vapor pressure expansion.', tol: 'Vented caps (blocked vent sucks tank flat & starves engine!), sumps at absolute lowest point.', fail: 'Water condensation in fuel sinks to bottom → engine quits 2 min after takeoff!', sub: 'Welded 5052 aluminum tank, sealed riveted "wet wing" tank, or tough rubber bladder.', fly: 'Pressure-tested aviation tanks + low-point drain valves.' },
    { fam: 'fuel', name: 'Fuel Selector, Gascolator & Pumps', role: 'Selects Left / Right / Both / Off, traps water/grit in a drainable bowl before firewall, and pumps pressurized fuel.', stress: 'Fuel vapor lock in hot Addis heat; suction air leaks.', tol: 'Fire-sleeved aviation rubber/PTFE hoses (standard car rubber swells & flakes!).', fail: 'Switching selector to EMPTY tank or vapor lock at high altitude/heat.', sub: 'Detented mechanical selector + aluminum gascolator + engine pump + backup electric boost pump.', fly: 'Redundant pumps (low-wing) + metal-braided fire-sleeved hoses.' },

    // --- 8. ELECTRICAL & AVIONICS ---
    { fam: 'elec', name: 'Battery, Alternator & Bus Bars', role: '12 V (or 28 V) starting & avionics power with voltage regulator, master relay, and circuit breakers protecting every wire.', stress: 'Short-circuit fire risk; starter surge 150–300 A.', tol: 'Aviation Tefzel wire (ETFE — won\'t drip burning plastic!), sized for voltage drop & amp rating.', fail: 'Alternator dies silently (watch ammeter!) leaving only 30–60 min of battery; cheap PVC wire burns toxic smoke!', sub: 'AGM/LiFePO4 aircraft battery + alternator/regulator + thermal pull-out circuit breakers.', fly: 'Tefzel aviation wire + pullable breakers + shunt ammeter.' },
    { fam: 'elec', name: 'Pitot-Static Flight Instruments', role: 'Give Airspeed (pitot − static), Altitude (static), and Vertical Speed (leak-controlled static) with ZERO electricity required!', stress: 'Condensation traps, wasp blockage, cabin pressure errors.', tol: 'Static port flush on fuselage side (often dual L/R); leak-test whole system annually.', fail: 'Blocked pitot = wrong airspeed; blocked static = frozen altimeter (pull alternate static valve!).', sub: 'Steam gauges (classic six-pack) and/or modern solid-state EFIS glass display with backup battery.', fly: 'Accurate pitot-static + independent backup.' },
    { fam: 'elec', name: 'Radios, Transponder/ADS-B, Compass & ELT', role: 'Keep you talking to ATC (VHF 118–137 MHz), visible on radar (ADS-B), oriented magnetically if GPS fails, and rescued automatically after a crash (406 MHz ELT).', stress: 'Ignition RF noise, antenna placement.', tol: 'Magnetometer/compass swung on a compass rose away from steel/alternator currents.', fail: 'Alternator whine on headset; un-registered 406 MHz ELT delays rescue.', sub: 'Certified VHF com, Mode-S/ADS-B out transponder, liquid magnetic compass, 406 MHz GPS ELT.', fly: 'Standard aviation avionics.' },

    // --- 9. COCKPIT & OCCUPANT SAFETY ---
    { fam: 'safety', name: 'Seats, Rails & 4-Point Harnesses', role: 'Hold pilot & passengers securely through heavy turbulence and absorb vertical crash energy (10–20g survival!).', stress: 'Crash deceleration pulls hundreds of kg per person forward!', tol: 'Positive dual-locking seat rails + shoulder straps bolted to primary carry-through frame.', fail: 'Seat slides back during takeoff rotation; lap-belt-only lets head slam panel in minor crash!', sub: 'Welded steel/Al frame seats + aviation 4/5-point inertia-reel harnesses.', fly: '4-point minimum + tested locking seat rails.' },
    { fam: 'safety', name: 'Fire Extinguisher, CO Detector & Parachute', role: 'Last-resort lifesavers: Halon/Halotron extinguisher (leaves electronics alive & non-blinding), active CO alarm, and optional whole-airframe ballistic parachute (BRS/CAPS).', stress: 'Emergency seconds count — mount extinguisher within seated reach!', tol: 'Inspect gauge/charge monthly; CO alarm reads ppm live (alarm > 35–50 ppm).', fail: 'Unsecured extinguisher turns into a skull-cracking missile in turbulence!', sub: 'Rated aviation bracket + Halotron bottle + digital CO meter + optional BRS rocket chute (popular on Cirrus/ultralights).', fly: 'Always fly with CO detector + reachable extinguisher.' },
  ];

  // 6-Stage Realistic Homebuilt Path (1–5 seat real airplane!)
  const STAGES = [
    {
      id: 's1', badge: 'Stage 1 · Design & Mission', level: 'Paper, math & honesty',
      title: 'Pick the Mission, Rules & Aerodynamic Sizing',
      goal: 'Every successful airplane starts as a crystal-clear mission table — NOT cutting metal on day one. Decide seat count, runway length, Addis Ababa altitude (~2,350 m), and which legal path applies.',
      canFly: 'Start with a proven 1–2 seat experimental plan/kit before ever dreaming of a 5-seat twin!',
      materials: [
        'Mission sheet: Seats (1–5), Payload (kg), Range (km), Min runway (m), Surface (asphalt/grass/gravel)',
        'Local rules check: Ethiopian Civil Aviation Authority (ECAA) / experimental homebuilt rules BEFORE buying materials',
        'Weight spreadsheet (every single bolt, seat, wire, paint coat adds up!)',
        'Proven baseline references: Legal Eagle (1-seat), Zenair CH 750 / RV-12 (2-seat), RV-10 / C172 (4-seat)',
      ],
      steps: [
        ['1. Lock Addis Ababa density altitude sizing', 'Design for 2,350 m field elevation (and ~3,000 m hot-day density altitude!), NOT sea level. Add ~15–25% more engine power (or turbocharging!) and generous wing area so climb rate stays safely above 500–700 ft/min.'],
        ['2. Set V-n load factors & margins', 'Normal passenger category = +3.8g / −1.52g limit load, × 1.5 ultimate safety factor (+5.7g / −2.28g). Write down stall speed V_s0 (keep ≤ 85–100 km/h for safe forced landings!) and max dive speed V_ne.'],
        ['3. Select airfoil & wing loading', 'Proven trainer/cruiser airfoils: NACA 2412 (C172!), NACA 4412 (STOL/bush), or GA(W)-1. Keep wing loading around 30–55 kg/m² (ultralight/2-seat) or 65–80 kg/m² (4-seat cruiser).'],
        ['4. Verify stability & tail volumes', 'Horizontal tail volume V_h ≈ 0.45–0.70, vertical tail volume V_v ≈ 0.04–0.06. Confirm CG range stays cleanly forward of wing neutral point with ALL passenger/fuel combinations!'],
      ],
      done: 'A complete frozen weight budget, CG envelope, airfoil choice, structural load table, and legal build path.',
      note: 'Reality check: a real 4-seat scratch airplane takes ~2,000–3,000 shop hours and tens of thousands of dollars in engine/avionics alone. Kits or proven plans save years and lives!',
    },
    {
      id: 's2', badge: 'Stage 2 · Tools & Materials', level: 'Build skills before parts',
      title: 'Workshop, Aviation Materials & Fastener Mastery',
      goal: 'Learn the exact difference between house-hardware building and aircraft building — and build ONE small test wing-rib/spar coupon first!',
      canFly: 'Practice coupon passes load & rivet inspection before touching the real wing.',
      materials: [
        'Traceable metals: 6061-T6 / 2024-T3 Alclad sheet, 4130 Chromoly steel tubing, stainless 304/321 (firewall/exhaust)',
        'Hardware: AN bolts, castle nuts/cotter pins, nylon locknuts (AN365), solid AN470/426 rivets or structural blind rivets',
        'Tools: rivet gun + bucking bar (or pneumatic squeezer), Cleco fasteners & pliers, deburring tool, torque wrench, calipers, TIG welder (if steel truss)',
        'Anti-corrosion primer (epoxy/zinc-free wash primer) for every overlapping aluminum joint',
      ],
      steps: [
        ['1. Master hole quality & edge distance', 'Every rivet or bolt hole is match-drilled, deburred BOTH sides (micro-burrs start fatigue cracks!), and placed ≥ 2× diameter away from sheet edges.'],
        ['2. Practice solid riveting & priming', 'Rivet two scrap 6061-T6 strips with 20 rivets. Shop head width ≈ 1.5× shank diameter, height ≈ 0.5× shank. Drill out bad ones cleanly without enlarging the hole!'],
        ['3. If welding 4130 steel truss', 'Only TIG weld (or certified oxy-acetylene) with ER70S-2 filler — NEVER stick-weld or flux-core MIG! Stress-relieve critical clusters, oil-fog inside sealed tubes against rust.'],
        ['4. Build a static-test practice rib', 'Confirm flanges stay crisp with zero cracks along bend lines (respect minimum bend radius = 2–4× thickness for 6061-T6/2024-T3!).'],
      ],
      done: 'Your practice riveted or welded coupon looks textbook-clean and passes pull/inspect checks.',
      note: 'NEVER use hardware-store zinc bolts, regular blind pop rivets, mild construction angle iron, or un-inspected welds on primary structure.',
    },
    {
      id: 's3', badge: 'Stage 3 · Airframe Structure', level: 'Tail → Wings → Fuselage',
      title: 'Build the Empennage, Wings & Fuselage on a Jig',
      goal: 'Most builders start with the TAIL (small, cheap, teaches every skill!), then the WINGS, then the FUSELAGE — verifying laser-straight alignment at every step.',
      canFly: 'Core skeleton ready for rigging, controls & static load test.',
      materials: [
        'Flat torsion-free wooden/steel assembly table (laser/string leveled within 1 mm!)',
        'Spar caps, webs, stamped ribs, D-box skins, hinge brackets, Clecos, rivet gear',
        'Water level / digital inclinometer (0.1° accuracy) for incidence & dihedral',
      ],
      steps: [
        ['1. Empennage first', 'Build horizontal stabilizer, elevator, trim tab, vertical fin, and rudder on the flat bench. Balance elevator & rudder statically RIGHT NOW (before painting, and re-check after!).'],
        ['2. Wings & fuel bays', 'Assemble front main spar & rear spar in jigs. Fit ribs square, install fuel tank bays (pressure-test with soapy water at 1–2 psi!), rivet nose D-box skin cleanly with zero twist (washout: usually 0–2° tip nose-down so wing root stalls before tip!).'],
        ['3. Fuselage & firewall', 'Assemble frame/bulkheads inside straight alignment jig. Bolt wing carry-through spar box dead-square to centerline. Install 304/321 stainless firewall with fire-rated pass-throughs.'],
        ['4. Wing mating & rigging check', 'Hang both wings, measure tip-to-tail diagonals (must match within 3 mm!), verify equal dihedral left/right and exact incidence angle relative to horizontal stabilizer.'],
      ],
      done: 'Straight airframe passing diagonal string checks and documented static sandbag load test (+3.8g proof if scratch design!).',
      note: 'Never skip the sandbag test on a scratch-designed wing: pile calibrated sandbags upside-down across the wing span to verify zero buckling or permanent set.',
    },
    {
      id: 's4', badge: 'Stage 4 · Controls, Gear & Fuel', level: 'Mechanical backbone',
      title: 'Install Landing Gear, Flight Controls & Fuel System',
      goal: 'Connect human hands/feet to the sky and get clean, leak-free fuel from the wing tanks to the firewall — zero electricity needed.',
      canFly: 'Complete rolling glider airframe ready for engine mount.',
      materials: [
        '7×19 stainless aviation cables, Nicopress sleeves + swage tool, pulleys, turnbuckles + 0.032" safety wire',
        'Landing gear struts, aviation split-rim wheels, aircraft tires, hydraulic disc brakes + MIL-PRF-5606 fluid',
        'Fuel selector valve, gascolator, aluminum hard lines (flared 37° AN fittings!), fire-sleeved flexible hoses',
      ],
      steps: [
        ['1. Landing gear & brakes', 'Bolt struts to reinforced bulkhead, align toe-in (0°–0.5°), bleed hydraulic toe brakes, test taxi/rolling clearance and minimum 23 cm (9") prop-to-ground clearance with nose strut compressed!'],
        ['2. Rig flight controls & safety-wire', 'Run cables cleanly through pulleys with zero rubbing against metal bulkheads. Tension with tensiometer, set mechanical hard stops BEFORE full yoke hit, safety-wire every turnbuckle, and verify exact surface throws in degrees!'],
        ['3. Free & correct test (twice!)', 'Yoke LEFT → left aileron UP, right DOWN. Yoke BACK → elevator UP. Left pedal → rudder LEFT. Have a SECOND person verify every single axis independently!'],
        ['4. Fuel leak & worst-case flow test', 'Leak-test every fitting. Run electric pump at max steep climb angle (15–20° nose up!) and measure flow: must deliver ≥ 125–150% of max full-throttle engine burn rate continuously!'],
      ],
      done: 'Zero brake leaks, zero fuel weeping, safety-wired turnbuckles, verified 150% climb fuel flow, and spotless L/R/U/D control checks.',
      note: 'A single un-safety-wired turnbuckle or kinked fuel line can stop a flight. Use torque-seal witness paint on every finished nut.',
    },
    {
      id: 's5', badge: 'Stage 5 · Engine & Avionics', level: 'Firewall forward + panel',
      title: 'Mount Engine, Dual Ignition, Electrical & Instruments',
      goal: 'Complete firewall-forward powerplant, redundant ignition, cooling baffles, clean Tefzel wiring, and reliable pitot-static instruments.',
      canFly: 'Complete aircraft ready for final weighing & ground runs.',
      materials: [
        'Proven powerplant (Rotax / Lycoming / aero-diesel / tested conversion) + matched certified propeller',
        '4130 TIG engine mount + rubber isolators + stainless exhaust + cabin heat muff',
        'Tefzel aircraft wire, pullable circuit breakers, battery, alternator, pitot-static tubing, VHF radio, transponder, 406 MHz ELT, CO detector',
      ],
      steps: [
        ['1. Hang engine & plumb firewall-forward', 'Install fire-sleeved oil & fuel hoses routed away from hot exhaust. Seal EVERY firewall penetration with steel plates/grommets & fire-stop sealant. Build tight aluminum + silicone baffles forcing ram air straight between cooling fins.'],
        ['2. Dual ignition & propeller torque', 'Wire two completely independent ignition paths. Bolt certified propeller with calibrated torque wrench & safety-wire bolts (every bolt tied in pairs!). Verify tracking within 1.5 mm.'],
        ['3. Electrical bus & load analysis', 'Add up all amps on cruise & night loads (must stay < 80% alternator rating!). Keep emergency radio/EFIS switchable on backup battery. Use pullable circuit breakers & ground bus bar.'],
        ['4. Pitot-static leak test', 'Verify airspeed, altimeter, and VSI hold steady under gentle test pressure/suction with zero leak rate! Check compass swings accurately away from high currents.'],
      ],
      done: 'Complete electrical checklist, safety-wired prop, sealed firewall, CO meter powered, and leak-free pitot-static lines.',
      note: 'On real aircraft, firewall-forward installation causes more forced landings than wing breaks — obsess over hoses, clamps, baffles, and wire chafing!',
    },
    {
      id: 's6', badge: 'Stage 6 · Weigh, Test & Certify', level: 'Legal & flight test',
      title: 'Weight & Balance, Taxi Tests, Inspection & First Flight',
      goal: 'Prove the real aircraft on scales, inspect every single bolt with fresh eyes, satisfy aviation authority inspection, and fly Phase I test flights safely over unpopulated land.',
      canFly: 'READY for legal flight testing (only after authority sign-off & trained test pilot!).',
      materials: [
        '3 calibrated digital aircraft scales (nose + left main + right main) + level + tape measure',
        'Complete build logbook (photos, material certs, rivet/weld logs, load test records)',
        'Fire extinguisher, headset, test cards, parachute/rescue plan, open runway',
      ],
      steps: [
        ['1. Actual Weight & Balance on 3 scales', 'Level the aircraft accurately (datum horizontal), weigh empty with unusable fuel + full oil, compute exact empty weight & empty CG arm. Plot empty, solo, 2-up, 4/5-up, full fuel, and zero-fuel points on your CG envelope chart!'],
        ['2. Engine run-ups & cooling checks', 'Tether tail securely outdoors with extinguisher ready. Check oil pressure within 30 s, smooth idle, dual mag RPM drop (< 150 rpm), full-power static RPM, zero leaks, cylinder head temps healthy even on a warm Addis afternoon!'],
        ['3. Progressive taxi tests (zero surprises!)', 'Low speed (brakes & steering) → medium speed (rudder alive) → high speed (briefly lighten nosewheel, pull throttle idle, stop straight). Fix ANY pull, shimmy, or hot spot BEFORE leaving the ground!'],
        ['4. Official inspection & Phase I flight test', 'Have an experienced aviation inspector / engineer sign off your aircraft under local civil aviation rules (e.g., ECAA / experimental permit). First flight: experienced test pilot, calm morning air, long runway, climb straight over open area, test stalls/cooling/trim high up!'],
      ],
      done: 'Completed 25–40 hour Phase I test-flight cards, fixed all squawks, updated Pilot Operating Handbook (POH) with real Addis climb numbers.',
      note: 'NEVER carry passengers during test flights! Passengers board ONLY after every Phase I test card is completed and cleared.',
    },
  ];

  // Full-scale substitution matrix (honest, life-critical aviation reality!)
  // cat: airframe | controls | engine | elec | safety
  // safe: 'good' (Real Homebuilt Std) | 'bench' (Ground / Trainer / Model only) | 'never' (Forbidden on real plane!)
  const SUBS = [
    { cat: 'airframe', part: 'Primary wing spar / frame', sub: '6061-T6 / 2024-T3 Alclad or 4130 Chromoly steel or Sitka spruce', src: 'Aircraft metals supplier (e.g. Spruce / certified mill)', safe: 'good', why: 'Known exact strength, fatigue behavior & crack inspection properties.' },
    { cat: 'airframe', part: 'Primary wing spar / frame', sub: 'Hardware-store mild steel / plumbing pipe / construction wood', src: 'Local hardware market', safe: 'never', why: 'Unknown alloy, heavy, low yield strength, snaps or bends unpredictably in turbulence!' },
    { cat: 'airframe', part: 'Rivets (skin & structure)', sub: 'Solid AN470/AN426 rivets or structural aviation blind rivets (Cherry/LP4)', src: 'Aviation hardware', safe: 'good', why: 'Full shear/tension rating & vibration immunity for decades.' },
    { cat: 'airframe', part: 'Rivets (skin & structure)', sub: 'Regular hardware hollow aluminum pop rivets', src: 'Window/door shop', safe: 'never', why: 'Center mandrel falls out; vibration shears hollow shell fast ("smoking rivets" → loose skin!).' },
    { cat: 'airframe', part: 'Structural bolts', sub: 'AN / NAS certified aircraft bolts + self-locking nuts', src: 'Aviation hardware', safe: 'good', why: 'Exact shank diameter (no threads in shear!) and traceable tensile rating.' },
    { cat: 'airframe', part: 'Structural bolts', sub: 'Zinc-plated Grade 2/4.8 hardware bolts', src: 'Hardware store', safe: 'never', why: 'Brittle shear failure, undersized shanks elongate holes, threads slice aluminum.' },
    { cat: 'airframe', part: 'Stainless firewall', sub: '0.4–0.5 mm 304/321 stainless steel or titanium', src: 'Sheet-metal shop', safe: 'good', why: 'Survives 1,100 °C direct engine fire for 15 minutes protecting cabin.' },
    { cat: 'airframe', part: 'Stainless firewall', sub: 'Aluminum sheet, fiberglass, or plywood', src: 'Building supply', safe: 'never', why: 'Aluminum melts in ~30 s; wood/fiberglass burns and floods cockpit with toxic smoke!' },
    { cat: 'airframe', part: 'Wing/tail covering', sub: 'Dacron/Oratex aircraft fabric + UV dope over truss', src: 'Aviation supplier', safe: 'good', why: 'Feather-light, strong, repairable, proven for 100+ years on Cub/STOL planes.' },
    { cat: 'airframe', part: 'Mockup / ergonomic check', sub: 'Cardboard, plywood, foam, PVC frame on garage floor', src: 'Local carpentry / stationery', safe: 'bench', why: 'AWESOME for testing seat comfort, panel visibility & stick reach BEFORE buying costly metals!' },
    { cat: 'controls', part: 'Control cables', sub: '7×19 stainless/galvanized aviation wire rope + swages', src: 'Aviation supplier', safe: 'good', why: 'Engineered bend-fatigue life running over tight pulleys.' },
    { cat: 'controls', part: 'Control cables', sub: 'Hardware clothesline / bicycle brake cable', src: 'Bike / hardware shop', safe: 'never', why: 'High stretch, unknown fatigue life, abrupt snap loses elevator/rudder instantly!' },
    { cat: 'controls', part: 'Landing gear tires', sub: '4–6 ply aviation tires & tubes (or oversized bush tires)', src: 'Aviation supplier', safe: 'good', why: 'Rated for 100+ km/h instant touchdown spin-up & shock load.' },
    { cat: 'controls', part: 'Landing gear tires', sub: 'Wheelbarrow / scooter / lawnmower tires', src: 'Hardware market', safe: 'never', why: 'Explodes instantly on touchdown spin-up or heavy crosswind side load!' },
    { cat: 'controls', part: 'Windshield', sub: 'Optical cast acrylic (Plexiglas) or UV polycarbonate (Lexan)', src: 'Plastics distributor', safe: 'good', why: 'Lightweight, bird-resistant (polycarbonate), doesn\'t shatter into daggers.' },
    { cat: 'controls', part: 'Windshield', sub: 'Regular house window glass or thin brittle plastic', src: 'Glass shop', safe: 'never', why: 'Heavy and explodes into lethal shards in a minor impact/bird strike!' },
    { cat: 'engine', part: 'Powerplant (1–4 seats)', sub: 'Rotax 912/915/916, Lycoming O-320/O-360, or Aero-Diesel', src: 'Engine overhaul / dealer', safe: 'good', why: 'Proven 1,500–2,000 hr aviation reliability + dual ignition.' },
    { cat: 'engine', part: 'Powerplant (budget 1–2 seat)', sub: 'Engineered auto conversion (Subaru/Honda/VW) + PSRU gearbox', src: 'Experienced experimental builders', safe: 'bench', why: 'Can fly legally in experimental category, BUT adds weight, cooling & gearbox fatigue risk — extensive testing required!' },
    { cat: 'engine', part: 'Powerplant (scrap / unproven)', sub: 'Unmodified car/motorcycle engine bolted straight to prop', src: 'Scrap yard', safe: 'never', why: 'Direct prop load snaps car crankshaft bearings fast + zero dual ignition redundancy.' },
    { cat: 'engine', part: 'Fuel hoses (engine bay)', sub: 'Fire-sleeved PTFE/aviation rubber hoses + AN fittings', src: 'Aviation supplier', safe: 'good', why: 'Handles hot engine heat, fuel additives & direct fire exposure.' },
    { cat: 'engine', part: 'Fuel hoses (engine bay)', sub: 'Clear vinyl / aquarium / cheap radiator rubber hose', src: 'Hardware shop', safe: 'never', why: 'Turns brittle/softens in petrol, bursts over hot exhaust → instant engine fire!' },
    { cat: 'engine', part: 'Propeller (full-scale)', sub: 'Certified forged Al / composite / laminated hardwood prop', src: 'Aviation prop maker', safe: 'good', why: 'Handles 5–15 metric tons centrifugal pull without shedding blades.' },
    { cat: 'engine', part: 'Propeller (full-scale)', sub: 'DIY carved construction timber or backyard-welded blades', src: 'Home shop', safe: 'never', why: 'Shed blade instantly tears engine out of airplane & breaks wing/cabin!' },
    { cat: 'elec', part: 'Aircraft wiring', sub: 'Tefzel (ETFE) MIL-spec aviation wire + pullable breakers', src: 'Aviation electronics', safe: 'good', why: 'Won\'t melt/burn/drip toxic smoke in a cockpit electrical fault.' },
    { cat: 'elec', part: 'Aircraft wiring', sub: 'House electrical PVC wire or automotive speaker wire', src: 'Hardware shop', safe: 'never', why: 'Chafes easily and pours blinding toxic black smoke inside a closed cabin!' },
    { cat: 'elec', part: 'Instruments (VFR trainer)', sub: 'Certified steam gauges OR modern experimental EFIS + backup', src: 'Avionics supplier', safe: 'good', why: 'Accurate pressure altitude & airspeed calibrated to pitot-static system.' },
    { cat: 'elec', part: 'Static balance check (small models)', sub: 'ESP32/Arduino telemetry prototype + Hangar-X app!', src: 'Your existing Hangar-X bench', safe: 'bench', why: 'Great for ground logging, temperature trends & learning — keep PRIMARY flight instruments independent & certified!' },
    { cat: 'safety', part: 'Seat harnesses', sub: 'Aviation 4/5-point harness bolted to primary structure', src: 'Aviation supplier', safe: 'good', why: 'Protects head/chest in rough forced landings.' },
    { cat: 'safety', part: 'Cabin fire extinguisher', sub: 'Halotron / clean-agent extinguisher + active CO detector', src: 'Aviation / safety shop', safe: 'good', why: 'Fights electrical/fuel fire without blinding pilot or poisoning cabin.' },
    { cat: 'safety', part: 'Static/ground trainer', sub: 'Wind-tunnel scale model or Hangar-X Sim aircraft!', src: 'Your Hangar-X Sim', safe: 'bench', why: 'Zero-risk way to test airfoil, CG, Addis density altitude & engine-out handling!' },
  ];

  // Key engineering & inspection numbers
  const CLEARANCES = [
    ['Wing normal load factor (1–5 seat passenger)', '+3.8g / −1.52g (ult +5.7g)', 'Never fly lighter/weaker than this without certified design analysis.'],
    ['Edge distance for aviation rivets / bolts', '≥ 2.0× diameter', 'Closer than 2D lets sheet tear out under shear load.'],
    ['Rivet shop-head width / height', '1.5× D wide / 0.5× D tall', 'Under-bucked = loose; over-bucked = cracked/flattened weak head.'],
    ['Wing diagonal alignment (L vs R tip to tail)', 'Within 3 mm', 'Crooked wing forces constant rudder/aileron drag in cruise.'],
    ['Minimum propeller-to-ground clearance (nose gear)', '≥ 23 cm (9 in) compressed', 'Stops stone chips & catastrophic nose-gear collapse prop strikes.'],
    ['Fuel system climb flow margin (15–20° nose up)', '≥ 125–150% max burn', 'Guarantees engine never starves on steep obstacle-clearance climb.'],
    ['Dual magneto RPM drop on run-up', '≤ 150 rpm (≤ 50 diff)', 'Higher drop = fouled plug, bad lead, or wrong timing — stay on ground!'],
    ['Oil filter inspection interval', 'Every 25–50 flight hrs', 'Cut filter open to catch tiny bearing flakes BEFORE engine failure.'],
    ['Control surface static mass balance', 'Balanced at 0°–10°', 'Prevents explosive high-speed flutter on aileron, elevator & rudder.'],
    ['Addis Ababa (2,350 m) hot-day takeoff roll', '+40% to +65% longer', 'Thin highland air hurts engine power, prop bite AND wing lift simultaneously!'],
    ['Cabin CO detector alarm threshold', '35–50 ppm (instant action)', 'Cracked exhaust leaks deadly odorless CO via cabin heater.'],
  ];

  // Troubleshooting & flight-safety failure modes
  const TROUBLE = [
    { cat: 'structure', sym: 'Black rings around skin rivets ("smoking rivets")', cause: 'Loose rivet rubbing slightly inside enlarged hole every flight cycle.', fix: 'Drill out immediately, inspect hole for cracks (stop-drill if found), replace with next-size oversize structural rivet.' },
    { cat: 'structure', sym: 'Sudden buzzing/vibration in yoke at high cruise speed', cause: 'Early control-surface flutter, loose hinge bolt, worn trim linkage, or unbalanced prop.', fix: 'Reduce speed IMMEDIATELY (pulls energy out of flutter!), land cleanly, inspect every hinge, rod end, mass balance & prop!' },
    { cat: 'controls', sym: 'Plane wants to pitch straight UP relentlessly after takeoff', cause: 'CG behind aft limit (too much rear baggage/pax), runaway nose-up trim, or sliding pilot seat.', fix: 'Keep nose down / airspeed above stall, disconnect electric trim breaker, check seat latch. Prevented by pre-flight W&B!' },
    { cat: 'engine', sym: 'Gradual silent RPM loss during cruise on mild humid day', cause: 'Carburetor ice forming inside cold venturi throat!', fix: 'Pull CARB HEAT full ON immediately (runs rough briefly while melting ice, then RPM jumps back up).' },
    { cat: 'engine', sym: 'Rough running & weak climb at Addis Ababa (2,350 m+)', cause: 'Over-rich fuel mixture at high altitude (less oxygen per liter of air!).', fix: 'Slowly LEAN mixture lever until peak RPM/smoothness, check density altitude performance chart before takeoff!' },
    { cat: 'engine', sym: 'Cylinder head temp climbing rapidly in climb', cause: 'Too lean, torn silicone cooling baffle, too steep slow climb, or closed cowl flap.', fix: 'Lower nose to gain cooling airspeed, richen mixture slightly, land & inspect cowling baffles.' },
    { cat: 'engine', sym: 'Engine sputters / quits right after switching tanks', cause: 'Empty tank, blocked tank vent, water in gascolator, or vapor lock.', fix: 'Switch back to previous tank, turn electric boost pump ON, pitch for best glide speed (V_g) immediately, check mixture & mags!' },
    { cat: 'elec', sym: 'Ammeter shows negative discharge / dimming screens', cause: 'Alternator belt snapped or regulator died — running on battery only.', fix: 'Turn off non-essential radios/lights immediately, land at nearest field before battery runs flat (engine magnetos keep running!).' },
    { cat: 'safety', sym: 'Headache, nausea, drowsiness, or CO alarm beeping', cause: 'Exhaust pipe crack leaking Carbon Monoxide into cabin heat duct!', fix: 'Turn cabin HEAT OFF instantly, open fresh air vents / window wide, descend & land ASAP — never ignore CO!' },
  ];

  // Unmissable real-aviation safety & legal rules
  const SAFETY = [
    ['Human lives & certification', 'Never fly people inside an uncertified scrap-metal build. Experimental/homebuilt aircraft MUST follow local civil aviation rules (e.g., ECAA in Ethiopia), traceable materials, inspection, and a solo test-flight phase.'],
    ['Never fake primary structure', 'Wing spars, carry-through box, bolts, cables, engine mount, stainless firewall, and propeller face multi-ton loads. One bad shortcut breaks the whole aircraft mid-air.'],
    ['Redundancy keeps you alive', 'Dual independent magnetos/ignitions, dual fuel pumps (low-wing), dual door latches, backup pitot-static gauges, and a trained plan for engine-out forced landing (best glide V_g!).'],
    ['Addis Ababa altitude trap', '2,350 m elevation (3,000+ m on hot afternoons!) cuts NA engine power ~25% and stretches takeoff roll ~40–65%. Always verify climb rate with margin over obstacles!'],
    ['Twin-engine danger (5-seat Q400 dream)', 'If one engine quits on a twin right after takeoff, the live engine tries to flip the plane sideways (V_mc!). Never build/fly a twin before mastering single-engine flying & multi-engine training.'],
    ['Carbon monoxide & fuel fire', 'CO from a cracked exhaust kills silently via cabin heat. Always use a 304/321 stainless firewall, fire-sleeved fuel/oil hoses, an active CO detector, and a clean-agent fire extinguisher within arm\'s reach.'],
  ];

  // Tickable aspiration roadmap (saved in localStorage)
  const ROADMAP = [
    ['a1', 'Explore every zone on the full-aircraft blueprint & view all 4 cutaway images'],
    ['a2', 'Understand the 4 forces, +3.8g/−1.52g load factor, flutter & CG envelope'],
    ['a3', 'Learn how Addis Ababa altitude (2,350 m) affects engine, prop & wing takeoff roll'],
    ['a4', 'Walk through the interactive Wing Lift, Flight Controls & Piston/Electric cutaways'],
    ['a5', 'Check Weight & Balance for 1-seat, 2-seat, 4-seat & 5-seat presets in the calculator'],
    ['a6', 'Practice building a riveted aluminum coupon or TIG-welding practice joint'],
    ['a7', 'Build a non-flying wood/foam cockpit mockup to feel real ergonomics & visibility'],
    ['a8', 'Visit a local hangar/maintenance shop or flight school to see real aircraft internals'],
    ['a9', 'Research ECAA rules & proven 1–2 seat experimental plans/kits (e.g. CH 750 / RV-12)'],
    ['a10', 'Complete real ground/flight training before ever flying a passenger-carrying homebuilt'],
  ];

  return { GALLERY, CLASSES, ZONES, FIRST_PRINCIPLES, POWERPLANTS, ENERGY_SOURCES, PARTS, STAGES, SUBS, CLEARANCES, TROUBLE, SAFETY, ROADMAP };
})();

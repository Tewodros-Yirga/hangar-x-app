// project-engine-data.js — Knowledge, physics, part-by-part anatomy, step-by-step builds,
// scrap substitution matrix, clearances, troubleshooting, and future roadmap for
// building your own aircraft engine (electric BLDC from wire & magnets, safe piston trainers,
// and future internal-combustion engines). Pure educational reference — does not alter any BOM.
const HX_ENGINE_DATA = (() => {
  const FIRST_PRINCIPLES = [
    {
      id: 'thrust',
      title: '1 · Thrust (Newton\'s 3rd Law)',
      tag: 'Core physics',
      formula: 'F = ṁ × (v_exit − v_flight)',
      body: 'Every aircraft engine does one job: grab a mass of air (ṁ, in kg/s) and throw it backward faster than the airplane is moving forward. The reaction force pushes the airplane forward. A small propeller spinning very fast moves a little air with a big speed jump (noisy, less efficient). A big propeller spinning slower moves lots of air with a small speed jump (quiet, high thrust per watt).',
      example: 'Moving 1 kg of air per second faster by 10 m/s produces 10 N (~1.02 kgf) of thrust — enough to hover a 1 kg plane.',
    },
    {
      id: 'energy',
      title: '2 · The Energy Chain',
      tag: 'Conversion',
      formula: 'Stored → Mechanical → Air momentum',
      body: 'An engine never creates energy — it converts stored energy into rotating shaft torque, and the propeller converts shaft torque into thrust. Every stage wastes some energy as heat, sound, or drag. Gasoline holds ~44 MJ/kg, a LiPo battery holds only ~0.58 MJ/kg (~75× less!), yet an electric motor turns ~80–88% of electricity into shaft power while a tiny model piston engine turns only ~10–20% of fuel heat into shaft power.',
      example: 'Effective energy reaching the prop: gasoline ≈ 6.6 MJ/kg (at 15%) vs LiPo ≈ 0.49 MJ/kg (at 85%) — fuel still wins by ~13× for long endurance, which is why real airliners burn fuel.',
    },
    {
      id: 'torque-power',
      title: '3 · Torque, RPM & Power',
      tag: 'Math',
      formula: 'P (W) = τ (N·m) × 2π × RPM ÷ 60',
      body: 'Torque (τ) is twisting force — like pushing a wrench handle. RPM is how fast the shaft spins. Power (P) is the product of both: how quickly you can do work. A piston engine makes strong pulses of torque every revolution or two; an electric motor makes smooth torque all the way around. That is why a 100 W electric motor needs far less heavy metal than a 100 W piston engine.',
      example: 'At 6,000 RPM, just 0.50 N·m of torque produces 314 W (~0.42 hp) — enough to climb a 1.5 kg model steeply.',
    },
    {
      id: 'pressure',
      title: '4 · How Pistons Make Force',
      tag: 'Thermodynamics',
      formula: 'P × V = m × R × T  ·  F = P × A',
      body: 'Gas heated inside a closed space wants to expand, raising pressure (P). Pushing that pressure against a piston crown of area A produces force F = P × A. The key secret is compression BEFORE burning: squeezing the air-fuel mixture into 1/8 to 1/10 of its volume multiplies the peak pressure and thermal efficiency (Otto cycle: η = 1 − 1/r^(γ−1)). Without compression, burning fuel mostly just makes warm exhaust.',
      example: 'A 16 mm piston has area 2.0 cm². At 30 bar (3 MPa) peak combustion pressure, it pushes the connecting rod with 600 N (~61 kgf!) for a few milliseconds.',
    },
    {
      id: 'em',
      title: '5 · How Wire & Magnets Make Force',
      tag: 'Electromagnetism',
      formula: 'F = B × I × L',
      body: 'Push electric current (I) through a copper wire of length (L) sitting inside a magnetic field (B), and the wire feels a sideways force (Lorentz force). Wrap 20–40 turns around an iron tooth to multiply L, stack 12 teeth in a circle, surround them with strong alternating permanent magnets, and flip the current between 3 groups of coils (U, V, W) in sequence: the magnetic field chases itself around in a circle, pulling the rotor smoothly with zero contact and zero combustion.',
      example: 'Doubling the turns per tooth cuts the motor\'s RPM per volt (Kv) in half and doubles torque per amp — trading top speed for propeller size.',
    },
    {
      id: 'altitude',
      title: '6 · Addis Ababa Altitude Reality (~2,350 m)',
      tag: 'Local air',
      formula: 'ρ ≈ 0.96 kg/m³ (78% of sea level)',
      body: 'Air gets thinner as you climb. At sea level (15 °C), density ρ ≈ 1.225 kg/m³. At Addis Ababa / Bole elevation (~2,350 m), pressure drops to ~76 kPa and density ρ ≈ 0.94–0.98 kg/m³ (~76–80% of sea level). That changes EVERYTHING: a naturally aspirated piston engine sucks in ~22% less oxygen per stroke so it loses ~22–26% of its power, a propeller makes less thrust at the same RPM (so you spin faster or use slightly bigger pitch/diameter), and wings need ~13% higher airspeed to generate the same lift!',
      example: 'A motor/prop combo that draws 20 A at sea level draws ~15–16 A at the same RPM in Addis — electric motors keep their efficiency, though you still need higher RPM to match thrust.',
    },
  ];

  const ENERGY_SOURCES = [
    { name: 'Gasoline (Petrol)', raw: 44.0, eff: 0.18, color: '#f1ab15', note: 'Small 2-stroke ≈ 12–18% eff. (big car 4T ≈ 30–38%). Huge range, loud, hot, flammable.' },
    { name: 'Diesel / Kerosene (Jet-A)', raw: 43.0, eff: 0.25, color: '#fb923c', note: 'Small model diesel ≈ 18–25% eff. High compression, safer flash point than petrol.' },
    { name: 'Methanol (Glow fuel)', raw: 20.0, eff: 0.16, color: '#f472b6', note: 'Runs cooler & tolerates rich mixtures; used with 15–20% oil in model glow engines.' },
    { name: 'Hydrogen (gas, unpressurized)', raw: 120.0, eff: 0.45, color: '#38bdf8', note: 'Highest energy per kg, but huge tank volume & extreme storage/leak hazard — not for beginners.' },
    { name: 'Dry Wood (steam boiler)', raw: 15.0, eff: 0.05, color: '#a47148', note: 'Boiler + heavy water tank kill power-to-weight. Great stationary learning project, terrible aircraft engine.' },
    { name: 'LiPo Battery (3S–6S)', raw: 0.58, eff: 0.85, color: '#34d399', note: 'Low energy per kg, BUT 85% motor efficiency, zero warmup, instant torque, quiet, reversible, safe indoors.' },
    { name: 'NiMH / AA Cells', raw: 0.25, eff: 0.82, color: '#94a3b8', note: 'Safe for desk motor demos (Stage 1); far too heavy for good RC flight.' },
  ];

  const ENGINE_COMPARE = [
    { name: 'Brushless Electric (BLDC)', fly: 'Best', wkg: '1,500–4,000 W/kg', eff: '78–88%', diff: 'Easy–Med', safe: 'good', fuel: 'LiPo battery', summary: 'Hand-windable from scrap stator + copper wire + magnets. Instant start, quiet, zero fire risk, best first "built my own engine" flight.' },
    { name: '2-Stroke Glow / Petrol', fly: 'Good', wkg: '800–1,800 W/kg', eff: '12–18%', diff: 'Hard', safe: 'bench', fuel: 'Petrol/oil or methanol', summary: 'Fewer moving parts (no valves/camshaft). High power for its weight, great future rebuild/machining goal. Loud & vibrates hard.' },
    { name: '4-Stroke Piston', fly: 'Good', wkg: '500–1,100 W/kg', eff: '20–32%', diff: 'Very hard', safe: 'bench', fuel: 'Petrol', summary: 'Quieter, stronger torque, cleaner exhaust, better fuel economy — but needs valves, springs, camshaft, 2:1 gears, and precise timing.' },
    { name: 'Model Diesel (Compression)', fly: 'Good', wkg: '700–1,300 W/kg', eff: '18–25%', diff: 'Hard', safe: 'bench', fuel: 'Kerosene + ether + oil', summary: 'No spark plug or battery needed! Uses a movable contra-piston to tune compression. High torque for large props, tricky ether fuel.' },
    { name: 'Stirling / Atmospheric (Desk)', fly: 'No', wkg: '1–10 W/kg', eff: '3–10%', diff: 'Easy', safe: 'good', fuel: 'Tea candle / hot water', summary: 'External heat, zero explosion. Best safe scratch build using tin cans & wire to master crank geometry, sealing, and flywheels.' },
    { name: 'Valveless Pulsejet', fly: 'Poor / Loud', wkg: '500–1,500 W/kg', eff: '3–6%', diff: 'Med–Hard', safe: 'never', fuel: 'Propane / petrol', summary: 'Resonant acoustic tube with no moving parts, BUT glowing red metal, 120–140+ dB deafening noise, and severe burn/fire/burst risk. Theory only.' },
    { name: 'Micro Turbojet (Jet)', fly: 'Fast models', wkg: '2,000–5,000 W/kg', eff: '8–15%', diff: 'Extreme', safe: 'never', fuel: 'Kerosene / Jet-A', summary: 'Spins 100,000–180,000 RPM at 700–900 °C. Needs CNC balanced Inconel wheels & ceramic bearings. A DIY scrap wheel shatters like a grenade.' },
  ];

  // Part-by-part encyclopedia
  // family: 'piston' | 'bldc' | 'prop'
  const PARTS = [
    // --- PISTON (17 parts) ---
    { fam: 'piston', id: 'cyl', name: 'Cylinder (Liner / Sleeve)', role: 'Pressure vessel and smooth track that guides the piston up and down while sealing hot gas.', stress: 'Up to 30–60 bar peak pressure, 180–260 °C wall temp, continuous sliding friction.', tol: 'Round & straight within 0.005–0.015 mm; cross-hatch hone traps a thin film of oil.', fail: 'Scoring/scratching (lean mix or dust), oval wear, overheating warp, blown wall if too thin.', sub: 'Steel hydraulic/DOM tubing honed smooth, salvaged chainsaw/moped cylinder barrel, cast-iron sleeve, or brass syringe (air/Stirling demo ONLY).', fly: 'Machined steel/iron/plated Al only. Never thin tin/PVC/copper pipe for combustion.' },
    { fam: 'piston', id: 'piston', name: 'Piston & Crown', role: 'Movable plug inside the cylinder that takes the gas force and pushes it down through the rod.', stress: '250–350 °C crown heat, huge flip-flop acceleration (hundreds of g\'s at TDC/BDC).', tol: '0.02–0.06 mm radial clearance (cast iron/Al expands when hot — too tight seizes!).', fail: 'Seizure from heat expansion, melted crown hole (detonation/lean mix), skirt slap.', sub: 'Lathe-turned 6061/2024 aluminum (real IC) or cast iron (ABC/lapped model). For Stage 3 cold/Stirling trainer: stacked washers + rubber O-ring or steel wool/graphite.', fly: 'Solid machined Al or cast iron.' },
    { fam: 'piston', id: 'rings', name: 'Piston Rings (Compression & Oil)', role: 'Springy split rings that ride in piston grooves to seal combustion gas (top) and scrape excess oil back down (bottom, 4-stroke).', stress: 'Gas pressure forces the ring outward against the cylinder wall; razor-thin oil film.', tol: 'End gap 0.10–0.25 mm when fitted in bore (so ends do not butt together when hot and crack the bore).', fail: 'Stuck ring (carbon buildup), broken ring catching a 2-stroke port, blow-by into crankcase.', sub: 'Cast-iron rings machined/split from stock, or salvaged small-engine rings. Tiny model glow/diesel engines skip rings completely using a lapped tapered bore (ABC) — zero rings needed!', fly: 'Real cast-iron rings or lapped ABC taper.' },
    { fam: 'piston', id: 'pin', name: 'Wrist (Gudgeon) Pin & Circlips', role: 'Hardened hollow steel axle joining the piston to the small end of the connecting rod.', stress: 'High shear & bending load with every power stroke while pivoting back and forth.', tol: 'Tight thumb-push fit in piston bosses (0.005–0.015 mm) with bronze bushing or needle bearing in rod.', fail: 'Circlip pops out and carves a deep trench straight up the cylinder wall.', sub: 'Hardened drill rod / silver steel, salvaged needle-bearing roller, or broken HSS drill shank (smooth end). Copper/bronze bushing pads at the ends (teflon/brass buttons) can replace circlips.', fly: 'Hardened steel pin (drill rod).' },
    { fam: 'piston', id: 'conrod', name: 'Connecting Rod (Conrod)', role: 'Turns the piston\'s straight up-down motion into turning motion at the crankpin.', stress: 'Alternates between massive compression (power stroke) and tension (exhaust/intake TDC).', tol: 'Big-end and small-end bores must be strictly parallel within 0.02 mm; typical rod/stroke ratio 1.6–2.0.', fail: 'Knocking big-end bearing, buckling (bending under over-rev or hydraulic lock with fuel), snapping.', sub: 'Machined 7075/6061 aluminum bar with phosphor-bronze bushings at both ends (real model IC). For Stage 3 cold/Stirling trainer: flattened aluminum strip, brass strap, or stiff wire.', fly: 'Machined 7075/6061 Al or forged steel.' },
    { fam: 'piston', id: 'crank', name: 'Crankshaft, Counterweight & Bearings', role: 'The backbone shaft that turns rod pushes into smooth output torque and holds the propeller.', stress: 'High twisting torque + bending load + prop thrust/pull forward.', tol: 'Runout < 0.02 mm; crank throw = Stroke ÷ 2. Counterweight balances ~50–65% of reciprocating mass.', fail: 'Bent shaft after a prop strike, loose keyway, spun bearing race.', sub: 'Machined steel rod + pressed/brazed steel crankpin (real IC). Stage 3 trainer: bent bicycle spoke / stiff coat-hanger wire with soldered/glued crank disk.', fly: 'Machined steel shaft + ball bearings.' },
    { fam: 'piston', id: 'case', name: 'Crankcase (Sump / Transfer Case)', role: 'Holds the main bearings, keeps the crank rigid under the cylinder, holds oil (4T) or pumps fresh air-fuel upward (2T).', stress: 'Moderate pressure (2T primary compression ≈ 0.4–0.8 bar), constant vibration & oil splash.', tol: 'Cylinder mount face perpendicular to crank axis; in 2T engines, crankcase must be completely airtight (lip seals!).', fail: 'Crank seal air leak (2T runs wildly lean & overheats!), cracked mounting ear, loose bearing pocket.', sub: 'Bolted aluminum plates/block, salvaged chainsaw crankcase. Stage 3 trainer: wood, thick acrylic, soldered tin-can base.', fly: 'Machined/cast aluminum with sealed bearings.' },
    { fam: 'piston', id: 'head', name: 'Cylinder Head & Combustion Chamber', role: 'Caps the top of the cylinder, forms the squish dome, holds the spark/glow plug (and valves in 4T).', stress: 'Highest steady heat in the entire engine (250–350 °C+); peak firing pressure.', tol: 'Flat mating face (< 0.02 mm warp); chamber volume sets Compression Ratio: CR = (V_swept + V_clear) / V_clear.', fail: 'Stripped plug threads, warped sealing face, blown gasket, pre-ignition hotspot.', sub: 'Machined aluminum bar stock with fin grooves cut on a lathe, bolted down with 4–6 Grade 8.8+ steel bolts.', fly: 'Machined thick Al/steel with high-tensile bolts.' },
    { fam: 'piston', id: 'gasket', name: 'Head Gasket & Squish Band', role: 'Seals the joint between cylinder top and head; squish band pushes trapped mixture toward the plug for fast burning.', stress: 'Combustion flame edge, thermal expansion cycles.', tol: '0.05–0.3 mm annealed copper sheet (or lap metal-to-metal on tiny engines); squish gap ≈ 0.25–0.5 mm.', fail: 'Blown gasket (hissing compression leak, oil spray, instant power loss).', sub: 'Cut from thin copper sheet (softened by heating red & dunking in water!) or aluminum soda-can sheet for low-pressure tests. Never silicone/rubber near flame!', fly: 'Annealed copper shim or precision lapped seat.' },
    { fam: 'piston', id: 'valves', name: 'Valves, Springs & Camshaft (4T) / Ports & Reed (2T)', role: 'Controls when fresh air-fuel enters and hot exhaust leaves. 4T uses spinning cam lobes & poppet valves (1/2 crank speed). 2T uses cylinder wall slots uncovered by the piston itself (plus optional reed/rotary valve).', stress: 'Exhaust valve glows 500–700 °C; valve springs cycle 50–100× per second.', tol: '4T valve lash 0.05–0.15 mm cold so thermal growth never holds a valve open. 2T port timing measured in crank degrees (exhaust ~140–170°).', fail: 'Valve float (too weak spring), burnt exhaust valve, dropped keeper (piston smashes valve!).', sub: 'For a first DIY IC engine, choose 2-STROKE! Cutting 3 slots in a cylinder wall is 10× easier than machining valve seats, springs, and a 2:1 camshaft.', fly: '2T piston/reed ports (simplest) or real steel poppet valves.' },
    { fam: 'piston', id: 'timing', name: 'Timing Drive (2:1 Gears / Belt)', role: '4-stroke only: connects crankshaft to camshaft so the cam turns once for every two crank revolutions.', stress: 'Valve spring opening impulses, shock loads.', tol: 'Exact 2:1 tooth ratio (e.g., 16T crank → 32T cam), zero slop > 1–2°.', fail: 'Skipped tooth causes piston-to-valve crash or zero compression.', sub: 'Matched small steel spur gears, salvaged printer toothed belt/pulleys (only if rated for oil/heat), or 2T engine (needs zero timing drive!).', fly: 'Hardened steel gears (not plastic!).' },
    { fam: 'piston', id: 'ignition', name: 'Ignition (Spark Plug / Glow Plug / CDI)', role: 'Lights the compressed air-fuel mixture at just the right instant (~10–30° BEFORE TDC) so peak pressure hits right AFTER TDC.', stress: '10,000–25,000 V pulse; intense heat & vibration.', tol: 'Spark gap 0.5–0.7 mm. Too early = knocking/kicking backward. Too late = weak & super hot exhaust.', fail: 'Fouled wet plug, cracked ceramic insulator, weak coil spark, RF noise killing RC receiver!', sub: 'Model glow plug (1.5 V AA igniter to start, stays hot catalytically) OR salvaged chainsaw/moped magneto coil + Hall sensor (A3144) + ESP32/CDI module + resistor spark plug (R-type kills radio interference!).', fly: 'Shielded R-type spark + CDI or glow plug. Keep high-voltage wire far from nRF24/FC!' },
    { fam: 'piston', id: 'carb', name: 'Carburetor (Venturi Fuel Mixer)', role: 'Narrow throat speeds up incoming air (Bernoulli drop in pressure), sucking fuel from a tiny jet and atomizing it into a fine mist.', stress: 'Sensitive to air leaks, fuel height, vibration foam, and Addis Ababa thin air.', tol: 'Ideal gasoline air:fuel ratio by mass is ~14.7:1 (model engines run richer: ~12–13:1 for cooling!).', fail: 'Too lean = scorching hot & instant seizure. Too rich = sputtering black smoke & fouled plug. Dirt clogs 0.3 mm jet.', sub: 'Salvaged weed-whacker/chainsaw diaphragm carburetor (works upside down!) or simple needle-valve spray bar inside a machined aluminum tube.', fly: 'Diaphragm carb (no flooding in banks/climbs).' },
    { fam: 'piston', id: 'lube', name: 'Lubrication System', role: 'Keeps a slippery microscopic oil film between moving metal parts so steel does not weld itself to aluminum.', stress: 'Thin film faces shear, soot, and 200 °C heat.', tol: '2-stroke: mix 25:1 to 40:1 2T oil right into fuel. 4-stroke: oil sump with splash dipper or tiny gear pump.', fail: 'Forgetting oil in a 2T mix destroys a piston + bore in 60 seconds.', sub: 'Dedicated 2-stroke synthetic/mineral oil (or castor oil for glow/diesel). Never plain vegetable oil or motor grease.', fly: 'Proper 2T premix or 4T sump oil.' },
    { fam: 'piston', id: 'cool', name: 'Air Cooling Fins & Baffle', role: 'Carries waste heat (roughly 40–60% of the fuel\'s energy!) away into the propeller slipstream.', stress: 'Cylinder head temp must stay ~120–200 °C (Al weakens sharply above 250 °C).', tol: 'Fins 1–2 mm thick, 5–12 mm deep, spaced 2–4 mm apart; tight cowling duct directs air BETWEEN fins, not around.', fail: 'Cowling air escapes around engine → overheat, power sag, seized piston mid-flight.', sub: 'Lathe-cut fin grooves on head & barrel + curved sheet-aluminum baffle ducts inside the cowling.', fly: 'Deep fins + directed cooling exit 2–3× bigger than inlet.' },
    { fam: 'piston', id: 'exhaust', name: 'Exhaust Muffler / Tuned Pipe', role: 'Guides burning exhaust safely away, lowers deafening noise, and (on 2-strokes) uses a cone reflection wave to shove escaping fresh charge BACK into the cylinder.', stress: '600–800 °C gas pulses, violent vibration cracking thin brackets.', tol: '2T tuned-pipe length determines peak RPM band. Muffler volume ≈ 8–12× engine displacement.', fail: 'Cracked exhaust flange, scorching foam/wires nearby, choking backpressure.', sub: 'Brazed/welded steel tube + baffled steel tin (real IC, brazed NOT soft-soldered — tin/lead solder melts at 183–227 °C!).', fly: 'Welded/brazed steel or thick Al, bolted with lockwire.' },
    { fam: 'piston', id: 'flywheel', name: 'Flywheel & Prop Hub', role: 'Stores spinning energy (I = ½mr²) to carry the piston smoothly across the compression, exhaust, and intake strokes.', stress: 'Huge centrifugal pull at high RPM — cast flaws or unbalanced lumps burst violently!', tol: 'On an aircraft engine, the PROPELLER itself acts as the flywheel! Hub must grip shaft tightly without slip.', fail: 'Cracked/unbalanced flywheel exploding, sheared prop key, loose spinner.', sub: 'Thick machined steel/Al disk (Stage 3 trainer: heavy CD stack, thick washers, or metal lid). Always balance statically before spinning!', fly: 'Machined balanced Al/steel prop hub + lock nut.' },

    // --- BLDC ELECTRIC MOTOR (9 parts) ---
    { fam: 'bldc', id: 'stator', name: 'Stator Core (Laminated Iron Stack)', role: 'Holds the copper coils and guides magnetic flux straight across to the magnets.', stress: 'Alternating magnetic fields switch 500–2,000+ times per second, trying to heat the iron with eddy currents.', tol: 'Made of thin (0.2–0.35 mm) insulated silicon-steel sheets stacked together — NEVER a solid iron chunk!', fail: 'Solid iron gets blazing hot and kills efficiency; sharp burrs slice through wire enamel causing shorts.', sub: 'Salvaged dead A2212/drone motor stator, old HDD spindle motor (3.5" hard drive!), CD/DVD tray motor, brushless PC fan, or laser-printer motor. Best scrap find in the world!', fly: 'Salvaged laminated stator (0.2–0.35 mm sheets).' },
    { fam: 'bldc', id: 'insul', name: 'Slot Insulation (Paper / Kapton / Epoxy)', role: 'Prevents the razor-sharp edges of the iron stator sheets from scratching through the wire\'s thin enamel paint.', stress: 'Tight wire pulling pressure + heat up to 120 °C.', tol: 'Full wrap around every tooth corner with zero bare iron visible near copper.', fail: 'ONE microscopic scratch = phase-to-frame short → ESC blows smoke instantly!', sub: 'Thin Kapton tape, Nomex/fish paper, green stator end-caps from the dead motor, or thin epoxy/nail-polish coat + kraft/baking paper edges.', fly: 'Kapton/epoxy/fish paper — always test continuity!' },
    { fam: 'bldc', id: 'wire', name: 'Enameled Copper Magnet Wire', role: 'Carries the 3-phase current around each tooth to create strong electromagnets.', stress: 'Resistive heating (I²R) under high amps; enamel rated 130–200 °C.', tol: '0.20–0.65 mm diameter depending on motor size (thicker = more amps, fewer turns = higher Kv). Single thick wire or multi-strand parallel.', fail: 'Shorted turns (burnt enamel = instant hot motor & dead ESC), loose floppy coils rubbing the magnets.', sub: 'Unwind from dead phone chargers, relay coils, small mains transformers, speaker coils, CRT/TV deflection yokes, old power tools, or dead BLDC motors! (Check enamel isn\'t cracked/baked dark brown.)', fly: 'Fresh or clean salvaged enameled copper wire.' },
    { fam: 'bldc', id: 'winding', name: '3-Phase Winding Scheme (Wye / Delta)', role: 'Groups the stator teeth into 3 synchronized electrical phases (U, V, W) 120° apart so the magnetic field rotates cleanly.', stress: 'Imbalanced turn counts cause uneven heating and vibration.', tol: 'Classic 12N14P dLRK pattern: AabBCcaABbcC (lowercase = reverse wind direction!). Exact same turn count on every tooth.', fail: 'One tooth wound backwards cancels its neighbor — motor twitches, draws huge amps, barely spins.', sub: 'Wye (Star, Y): join 3 tail ends together — higher torque, lower Kv (~0.577× Delta). Delta (Δ): connect in a triangle — higher Kv (1.732× Wye), faster RPM.', fly: '12N14P dLRK Wye (simplest, easy to solder).' },
    { fam: 'bldc', id: 'magnets', name: 'Permanent Magnets (Alternating N/S)', role: 'Lined inside the spinning outer bell to be pushed & pulled by the stator\'s rotating magnetic field.', stress: 'Strong centrifugal force + magnetic pull; heat > 80–120 °C permanently weakens cheap grades.', tol: 'Even count matching the stator (e.g., 14 magnets on 12 teeth = 12N14P). Strict N-S-N-S alternating spacing with even gaps.', fail: 'Glue fails and a magnet slams into the stator, stripping the coils. Wrong polarity (N-N next to each other) destroys torque.', sub: 'Flat or arc Neodymium (N35–N52) magnets from dead drone motors, HDD voice-coil/spindle, laptop speakers, old CD/DVD drives, or salvaged magnetic latches. CA/superglue + thin high-temp epoxy.', fly: 'Curved N42–N52H arc magnets epoxied evenly.' },
    { fam: 'bldc', id: 'bell', name: 'Rotor Bell (Flux Return Ring)', role: 'Holds the magnets in a precise circle AND gives the magnetic field a closed steel loop behind them (without steel, magnets lose half their pull!).', stress: 'High-speed centrifugal load + imbalance vibration.', tol: 'Mild steel (magnetic!) ring wall ~1.5–2.5 mm thick; air gap between magnets and stator teeth = 0.25–0.5 mm.', fail: 'Aluminum/plastic bell wastes magnetic flux → weak torque! Out-of-round bell shakes the whole airframe.', sub: 'Salvaged motor steel bell, thin-walled seamless steel pipe/tube cut square, or steel bearing-cup welded/bolted to an aluminum cap.', fly: 'Mild steel outer ring + balanced front cap.' },
    { fam: 'bldc', id: 'shaft', name: 'Shaft, Bearings & C-Clip', role: 'Keeps the spinning bell perfectly centered around the fixed stator with almost zero friction.', stress: 'Propeller thrust pulling forward + side loads from prop imbalance.', tol: 'Typical 3.0–5.0 mm hardened steel shaft; deep-groove miniature ball bearings (e.g., 683/693/MR105/625).', fail: 'Bent shaft shakes FC gyro crazy; dry/gritty bearing screams and overheats.', sub: 'Salvaged DVD/printer steel guide rods (super straight & hardened!), bicycle spoke (Stage 1 only), and miniature ball bearings from HDDs, fidget spinners (larger), skate wheels, or dead motors.', fly: 'Hardened printer/HDD rod + real ball bearings.' },
    { fam: 'bldc', id: 'esc', name: 'ESC (Electronic Speed Controller)', role: 'Replaces physical brushes! Reads tiny voltage pulses (back-EMF) from the unpowered 3rd phase to know exact rotor angle and switches U/V/W at thousands of Hz.', stress: 'High current spikes (20–60 A), heat in MOSFETs.', tol: 'Must match battery cells (2S–6S) and peak current with 30% headroom.', fail: 'Stalling a DIY motor burns MOSFETs fast — always test first with a current-limited supply or small prop!', sub: 'Use a standard RC brushless ESC (you already have 30 A ESCs for Project-Q/C/Q400!). Building an ESC from scratch is a separate Arduino/STM32 + 6-MOSFET project.', fly: 'Commercial/tested 30 A ESC with calibration.' },
    { fam: 'bldc', id: 'balance', name: 'Static & Dynamic Balancing', role: 'Eliminates vibration so the bearings survive and the flight controller\'s MPU-6050 gyro stays clean.', stress: 'Centrifugal shake grows with RPM² (2× faster = 4× more shake!).', tol: 'Motor bell + prop balanced until neither side falls downward on a razor/bearing balancer.', fail: 'Shaking loosens screws, breaks glue, and confuses Level/PosHold stabilization.', sub: 'Small strip of electrical tape or tiny dab of epoxy on the light side of the bell, checked with the phone accelerometer or Hangar-X Bench vibration test.', fly: 'Always balance bell + prop before flight!' },

    // --- PROPELLER (6 parts) ---
    { fam: 'prop', id: 'airfoil', name: 'Blade Airfoil (Rotating Wing)', role: 'Each slice of a propeller blade is literally a miniature airplane wing spinning in a circle. Its lift points FORWARD — that lift IS thrust.', stress: 'Centrifugal pull (tens to hundreds of kg!) + forward bending toward the nose.', tol: 'Smooth leading edge, sharp trailing edge; thick root near hub tapering thin at tip.', fail: 'Blunt/chipped edge ruins efficiency and adds noise; cracks spread from root outward.', sub: 'Carved straight-grain hard wood (birch/beech/ash/cedar), laminated thin plywood, or commercial APC/nylon prop (safest for flying!).', fly: 'Commercial nylon/GF prop first; carved hardwood only after balancing & careful spin tests.' },
    { fam: 'prop', id: 'twist', name: 'Blade Twist (Washout)', role: 'Tips spin MUCH faster than the hub (v = ωr). To give every inch of blade the same effective angle of attack, the blade is pitched steep near the hub and flat near the tip.', stress: 'Torsional twisting load under high RPM.', tol: 'Constant geometric pitch P = 2π·r·tan(β) across the radius.', fail: 'Untwisted flat paddle stalls near the hub and makes weak, draggy thrust.', sub: 'Carve twist carefully using cross-section templates every 2 cm from hub to tip.', fly: 'Always carve/build with real geometric twist.' },
    { fam: 'prop', id: 'dp', name: 'Diameter × Pitch (e.g., 10×4.5)', role: 'First number = tip-to-tip diameter (in inches). Second number = theoretical distance screwed forward in one full revolution.', stress: 'Power needed scales sharply: P ∝ D⁵ × RPM³! Just 1" bigger diameter can overload a motor or ESC.', tol: 'Big diameter + low pitch = strong slow thrust (quads, trainers, Addis thin air). Smaller + high pitch = high cruise speed.', fail: 'Over-propping burns motor/ESC or overheats piston engine.', sub: 'Use the static thrust calculator below before carving or fitting any prop.', fly: 'Match prop to motor Kv / engine displacement.' },
    { fam: 'prop', id: 'tip', name: 'Tip Speed & Mach Limit', role: 'If blade tips approach the speed of sound (~335 m/s at Addis ~15 °C), shockwaves shatter efficiency and sound like a chainsaw.', stress: 'Keep model prop tips below ~180–230 m/s (~Mach 0.55–0.68).', tol: 'Tip speed v = π × D (m) × RPM ÷ 60.', fail: 'Screaming noise, wasted watts, sudden blade tip flutter.', sub: 'Slow a big prop down (lower Kv or lower RPM) instead of spinning a tiny prop insanely fast.', fly: 'Stay under 230 m/s tip speed.' },
    { fam: 'prop', id: 'hub', name: 'Hub & Adapter', role: 'Clamps the blades tightly to the shaft and keeps the bore dead-center.', stress: 'All thrust + torque + centrifugal load meet at the hub hole.', tol: 'Tight concentric bore; hole drill perpendicular to blade face.', fail: 'Wobbly hole = instant lethal vibration; weak wood splits along the grain.', sub: 'Cross-grained hardwood laminations + aluminum faceplate washers on both sides. Never drill loose oversized holes!', fly: 'Machined collet/prop adapter + balanced hub.' },
    { fam: 'prop', id: 'pbal', name: 'Tracking & Balance', role: 'Both blades must follow the exact same circle (tracking) and weigh the exact same distance from the hub (balance).', stress: 'A 0.5 g tip error at 10,000 RPM pulls with ~7 N of shaking force every revolution!', tol: 'Horizontal on a knife-edge balancer; tip tracking within 1 mm.', fail: 'Severe buzz, wrecked bearings, blurred video, gyro drift.', sub: 'Lightly sand the heavy blade\'s back or apply thin clear tape/varnish to the light blade.', fly: 'Zero shortcuts — check every single prop.' },
  ];

  // Step-by-step build escalation ladder (4 stages)
  const STAGES = [
    {
      id: 's1',
      badge: 'Stage 1 · 20 min',
      level: 'Zero risk · Desk demo',
      title: 'Simple Wire & Magnet DC Motor',
      goal: 'Make a shaft spin purely from a battery, bare copper wire, and a magnet — proves Lorentz force (F = BIL) in your own hands.',
      canFly: 'No — teaches electricity → motion, commutation, friction & balance.',
      materials: [
        '1 × AA or AAA battery (1.5 V — never a LiPo for this!)',
        '~60 cm enameled copper wire (0.3–0.6 mm from a dead charger/relay/speaker)',
        '1 × small neodymium magnet (from old earbuds/HDD/latch)',
        '2 × metal paper clips or safety pins (cradle + electrical brush)',
        'Tape, wood/cardboard base, knife/sandpaper (to scrape enamel)',
      ],
      steps: [
        ['1. Wind the rotor coil', 'Wrap the enameled wire neatly 8–12 times around an AA battery or fat marker to form a ~2 cm ring. Leave ~4 cm straight tails sticking out EXACTLY opposite each other (180° apart) — these two tails are your axle. Wrap each tail twice around the ring so it cannot unwind.'],
        ['2. The secret: Half-scrape commutator', 'On Tail A: scrape/sand ALL enamel completely off around the full 360° so shiny bright copper shows everywhere. On Tail B: lay the coil flat and scrape enamel off ONLY the TOP half (180°), leaving the insulating coating on the bottom half! Why? Without that half-scrape, the coil just flips once and stops dead. That half-coated axle acts as a mechanical switch (commutator), turning current OFF for half of every turn so momentum coasts it around!'],
        ['3. Build the cradle bearings', 'Tape the two paper clips upright to the ends of the AA battery (or onto a wood block wired to the battery terminals). Make sure both loops are the exact same height and cleanly centered.'],
        ['4. Add the magnet & balance', 'Set the neodymium magnet flat on the battery directly underneath where the coil spins (~3–5 mm clearance so the coil barely misses it). Drop the coil axles into the paper-clip loops.'],
        ['5. Spin & troubleshoot', 'Give the coil a gentle flick. It should kick itself up to speed! Doesn\'t spin? 1) Check enamel really is scraped off shiny copper on the exact half. 2) Check tails are truly straight & opposite so it doesn\'t wobble. 3) Try gently bending the magnet slightly closer/farther or flipping it over.'],
      ],
      done: 'The coil accelerates smoothly on its own for 30+ seconds after one flick.',
      note: 'Don\'t leave it shorted if stalled — the AA cell and wire get warm after a minute.',
    },
    {
      id: 's2',
      badge: 'Stage 2 · Weekend',
      level: 'Low risk · ACTUALLY FLIES!',
      title: 'Hand-Wound BLDC Outrunner Motor',
      goal: 'Turn a dead drone/A2212/HDD/printer motor stator and salvaged copper wire into a real 3-phase brushless aircraft motor that plugs right into your 30 A ESC.',
      canFly: 'YES — a cleanly rewound 2212 stator flies Project-Q, Cessna 172, or Q400!',
      materials: [
        '1 × 12-tooth laminated stator + steel magnet bell (dead A2212, HDD spindle, or printer motor)',
        'Enameled copper wire: ~0.25–0.45\u00a0mm (~5–10\u00a0m, clean salvage from small transformer/relay or dead motor)',
        'Slot insulation: thin Kapton tape, baking/fish paper, or nail polish/epoxy',
        '3-pin male header or 3 bullet plugs + heat-shrink + zip tie',
        'Multimeter (continuity beep mode) + 30 A ESC + battery + servo tester/FC',
      ],
      steps: [
        ['1. Disassemble & inspect', 'Pop the C-clip off the shaft behind the rear bearing. Slide the steel bell carefully away from the stator (keep fingers clear of magnet pinch!). Check all magnets are glued firmly N-S-N-S (alternate north/south around the ring using a test magnet). Check the stator shaft spins smoothly in its bearings.'],
        ['2. Strip old wire & count turns', 'Before cutting, count how many turns were on ONE tooth and note whether the old motor was Wye (3 ends twisted together) or Delta (pairs twisted). Cut and remove the dead wire carefully WITHOUT bending the thin iron laminations!'],
        ['3. Re-insulate EVERY slot', 'Clean any charred debris. Slip the plastic end-caps back on if intact, or line every sharp tooth corner with narrow Kapton tape or thin paper + thin coat of clear epoxy/varnish. Let dry completely. Test: multimeter probe on iron core vs iron core = beep; make sure no sharp metal pokes into the slot!'],
        ['4. Wind 12N14P dLRK pattern', 'Write down the exact pattern: A  a  b  B  C  c  a  A  B  b  c  C (lowercase = opposite wind direction!). Label teeth 1–12 with a marker. Start Phase A wire (leave 5 cm lead out): wind Tooth 1 clockwise N turns (say 12 turns, tight and neat, never crossing over edges), cross tightly behind to Tooth 2 and wind N turns counter-clockwise (a), jump across neatly to Tooth 7 counter-clockwise (a), then Tooth 8 clockwise (A). Repeat exact same turn count for Phase B (teeth 3→4→9→10: b-B-B-b) and Phase C (teeth 5→6→11→12: C-c-c-C).'],
        ['5. Terminate Wye (Star) — easiest', 'You now have 3 start leads (A_s, B_s, C_s) and 3 end leads (A_e, B_e, C_e). Scrape enamel completely off the last 1 cm of all 6 ends (sandpaper or careful flame + wipe). Twist A_e + B_e + C_e tightly together, solder thoroughly, and cover with heat-shrink! Tuck it neatly against the stator base. The 3 start leads (A_s, B_s, C_s) become your 3 ESC wires.'],
        ['6. Mandatory electrical checks BEFORE power!', 'Check 1 (No iron short!): Multimeter beep between ANY phase lead and the bare iron stator/shaft → must be SILENT (∞ Ω). If it beeps, a sharp edge sliced enamel — fix before plugging in! Check 2 (Balanced phases): Measure resistance A–B, B–C, C–A → all three must match within ~5–10%! Check 3: Turn bell by hand → spins silky smooth with slight magnetic cogging and zero scraping sound.'],
        ['7. First spin test (PROPS OFF!)', 'Glue the wire tails neatly with a tiny drop of epoxy so they can\'t touch the spinning bell. Reassemble bell + C-clip. Connect to your 30 A ESC (use a weak 2S or 100 Ω resistor/current limit if you have one, otherwise pulse throttle barely to 10%). It should chime cleanly and spin smoothly! Reversing two ESC wires reverses direction. Check temperature after 15 s idle — should be cool.'],
      ],
      done: 'Zero short to iron, equal resistance on all 3 phases, clean start on the ESC, cool running, and ready for a small prop thrust test (measured on a kitchen scale!).',
      note: 'Want higher RPM/Kv? Wind fewer turns per tooth (or terminate Delta instead of Wye). Want more torque for a bigger prop at Addis altitude? Wind slightly more turns per tooth.',
    },
    {
      id: 's3',
      badge: 'Stage 3 · 1–2 Weekends',
      level: 'Zero explosion · Real piston motion',
      title: 'Tin-Can Stirling / Air-Powered Piston Trainer',
      goal: 'Build a real moving piston, connecting rod, crankshaft, cylinder, and flywheel from scrap cans, wire, and a syringe/balloon — NO combustion, NO shrapnel risk.',
      canFly: 'No — teaches exact piston mechanics: TDC/BDC, crank throw, sealing vs friction, 90° phasing, and flywheel momentum.',
      materials: [
        '1 × clean steel food/soup can (pressure/displacer cylinder — steel handles candle heat much better than soda cans!)',
        '1 × brass/glass syringe OR thin steel tube + smooth piston (power cylinder)',
        '1 × heavy steel wire / bicycle spoke (crankshaft + push rods)',
        '2 × small steel washers/bearings or drilled wood blocks (main bearings)',
        '1 × weighted disk (2–3 old CDs glued together, steel lid, or stack of large washers = flywheel)',
        'Steel wool (loose displacer piston inside hot can) + silicone/balloon diaphragm + tea candle',
      ],
      steps: [
        ['1. Understand the two pistons', 'A simple Gamma Stirling uses: (a) a LOOSE steel-wool "displacer" inside a tall tin can that merely shoves air back and forth between the hot bottom (candle) and cool top (fins/damp cloth), and (b) a TIGHT "power piston" (small syringe or taut balloon on a tin cap) pushed out when air heats and sucked in when air cools.'],
        ['2. Bend the 90° crankshaft', 'Using pliers on stiff wire/spoke, bend two crank throws positioned 90° apart around the shaft axis! Throw radius r = 5–8 mm (stroke = 2r = 10–16 mm). The power piston MUST lag 90° behind the displacer — that phase offset turns pulsing heat pressure into continuous spinning torque.'],
        ['3. Build airtight, ultra-low-friction seals', 'This is the #1 lesson of ALL piston engines! Where the displacer push-rod exits the hot can, use a snugly drilled brass tube or ballpoint-pen brass tip filled with a whisper of graphite (pencil lead) — tight enough not to hiss, loose enough to drop under its own weight. No rubber balloons near the flame!'],
        ['4. Mount cylinder, bearings & flywheel', 'Frame everything rigidly on a wood board so the crank axis sits perfectly square to the cylinders. Attach your weighted CD/metal flywheel firmly on the end of the shaft so it doesn\'t wobble. Check: spin the flywheel by hand — it should coast at least 2–4 free revolutions! If it stops immediately, find and eliminate the rub/friction first.'],
        ['5. Heat, flick & learn', 'Light a small tea candle under the bottom of the steel can (keep a cool wet cloth or metal fins near the top for max ΔT). Wait 30–60 s, then give the flywheel a gentle flick toward the right direction. It chugs smoothly on its own! Measure how heat difference (hot − cold) speeds it up.'],
      ],
      done: 'Free-spins smoothly without binding and self-runs continuously over a tea candle.',
      note: 'BONUS variant: feed a plastic syringe piston from a bicycle hand-pump + tiny flapping rubber valve = instant single-cylinder compressed-air engine running cleanly at 200–800 RPM with real exhaust "putt-putt" sound!',
    },
    {
      id: 's4',
      badge: 'Stage 4 · Future Shop Goal',
      level: 'High heat & pressure · Real tools needed',
      title: 'Real Internal Combustion (IC) Piston Engine',
      goal: 'Progress honestly from understanding real tolerances → rebuilding a scrap 2-stroke → machining a 2.5–5 cc bar-stock model aircraft engine.',
      canFly: 'YES (Step 4B/4C) — ONLY with proper machined steel/aluminum, balanced hub, and real ignition!',
      materials: [
        'Step 4A (BEST first real IC experience): A dead weed-whacker, chainsaw, or small generator 2-stroke engine (cheap scrap!)',
        'Basic hand tools: calipers (0.02 mm), feeler gauges, socket set, torque wrench, honing tool, multimeter',
        'Step 4B (Future scratch build): Access to a metal mini-lathe + drill press/mill + taps/dies',
        'Bar stock: 6061/7075 aluminum (case, head, piston), cast iron or leaded steel (liner/ring), drill rod (crank & wrist pin), phosphor bronze (bushings)',
      ],
      steps: [
        ['1. Step 4A — Full teardown & rebuild FIRST', 'Take apart a scrap 2-stroke engine completely. Label every bolt in egg cartons. Measure with calipers: bore diameter, piston skirt diameter, ring end-gap inside the bore, crank bearing play, and port heights. Notice HOW smooth the honed bore is, how tiny 0.03 mm feels, and how airtight the crank seals are. Clean everything, re-ring/reseal if needed, mix proper 2T oil + petrol, and get it roaring! You learn more in one Saturday rebuilding a real engine than in a year of guessing.'],
        ['2. Step 4B — Choose the simplest scratch design', 'When you get lathe access, DO NOT start with a 4-stroke twin! Start with a single-cylinder 2-stroke bar-stock model engine (2.5–5 cc, like a classic "Webster" bar-stock IC or simple piston-ported glow/diesel). A 2-stroke needs no camshaft, no valve seats, no springs, and no timing gears.'],
        ['3. Machine cylinder & piston together (fit is king!)', 'Bore and hone/lap the steel or cast-iron cylinder liner first using brass laps + fine valve-grinding compound until glassy straight. Then turn the piston to fit that exact bore: slightly tapered/snug at top dead center for an ABC/lapped model engine, OR 0.03–0.05 mm clearance with a split cast-iron ring.'],
        ['4. Crank, rod & airtight case', 'Turn the crankcase from solid aluminum bar stock so the bearing seats and cylinder mount flange are machined in the same setup (guaranteed perpendicular!). Machine a 7075 Al conrod with bronze bushings. Press/braze the hardened drill-rod crankpin straight at throw = Stroke ÷ 2. Check free rotation with zero tight spots.'],
        ['5. Head, cooling fins, ignition & carb', 'Cut cooling fins on the head and bolt down with 4+ steel bolts over an annealed copper gasket. Use a simple glow plug (1.5 V starter) OR a salvaged magneto/CDI + A3144 Hall sensor + resistor spark plug. Start with a proven salvaged diaphragm carb so you test your engine mechanics separately from carb tuning!'],
        ['6. Safe test-stand break-in (never in a plane first!)', 'Clamp the engine rock-solid to a heavy wooden bench stand OUTDOORS with a fire extinguisher, hearing protection, safety glasses, and a prop barrier line (never stand in line with the prop disc!). First run rich (extra fuel + oil) for 5–10 minutes in short bursts, checking cylinder temperature and bolts for vibration loosening.'],
      ],
      done: 'Starts cleanly, idles reliably, throttles up smoothly on the test stand without overheating, and passes a 5-minute full-power run before ever bolting to an airframe.',
      note: 'NEVER build a combustion chamber from PVC, soda cans, thin brass tube, epoxy, 3D-printed plastic, or soft-soldered joints. Combustion peaks hit 30–60 bar and > 1,500 °C — brittle parts become shrapnel.',
    },
  ];

  // Comprehensive substitution matrix
  // cat: 'piston' | 'bldc' | 'prop' | 'tools'
  // safe: 'good' | 'bench' | 'never'
  const SUBS = [
    { cat: 'piston', part: 'Cylinder liner', sub: 'Salvaged chainsaw / moped / small-generator barrel', src: 'Repair shops / scrap yard', safe: 'good', why: 'Already precision-honed & hardened/plated steel or iron, ready for heat and rings.' },
    { cat: 'piston', part: 'Cylinder liner', sub: 'Thick hydraulic / seamless steel tube (honed)', src: 'Machine / hydraulic shops', safe: 'good', why: 'Strong enough for real combustion once bored & honed round within 0.01 mm.' },
    { cat: 'piston', part: 'Cylinder liner', sub: 'Glass/brass syringe or steel soup can', src: 'Kitchen / pharmacy', safe: 'bench', why: 'ONLY for Stage 3 Stirling or compressed-air trainers. Zero combustion!' },
    { cat: 'piston', part: 'Cylinder liner', sub: 'PVC pipe, soda can, thin copper plumbing, or 3D-print', src: 'Hardware / trash', safe: 'never', why: 'Melts, splits, or shatters into high-speed shrapnel under 30–60 bar flame pressure.' },
    { cat: 'piston', part: 'Piston', sub: 'Turned 6061/2024 Al bar stock or salvaged small-engine piston', src: 'Metal shop / scrap engine', safe: 'good', why: 'Handles heat, conducts heat out to rings/walls, low reciprocating mass.' },
    { cat: 'piston', part: 'Piston', sub: 'Graphite rod or stacked washers + rubber O-ring', src: 'Old battery carbon (cold!) / hardware', safe: 'bench', why: 'Great low-friction piston for cold compressed-air/Stirling trainers; rubber burns instantly in IC.' },
    { cat: 'piston', part: 'Piston rings', sub: 'Lapped tapered bore (ABC) — zero rings needed', src: 'Machined brass lap + polish paste', safe: 'good', why: 'Real model airplane engines (< 10 cc) often skip rings completely and seal by exact fit.' },
    { cat: 'piston', part: 'Wrist pin', sub: 'Smooth shank of HSS drill bit or hardened roller pin', src: 'Broken drill bits / old bearings', safe: 'good', why: 'Already ground dead-round and hardened steel!' },
    { cat: 'piston', part: 'Connecting rod', sub: 'Flattened aluminum bar or brass strap', src: 'Hardware scrap', safe: 'bench', why: 'Fine for low-RPM Stirling/air trainers; real IC needs 6061/7075 machined rod + bronze bushings.' },
    { cat: 'piston', part: 'Head gasket', sub: 'Annealed (heat + quench) thin copper sheet', src: 'Scrap plumbing flashing / transformer foil', safe: 'good', why: 'Soft copper crushes into surface micro-scratches and handles extreme flame heat.' },
    { cat: 'piston', part: 'Head gasket', sub: 'Silicone RTV / rubber / cardboard', src: 'Plumbing / stationery', safe: 'never', why: 'Blows straight out at combustion pressure & melts/burns instantly.' },
    { cat: 'piston', part: 'Ignition spark', sub: 'Chainsaw magneto OR A3144 Hall sensor + CDI + R-type plug', src: 'Scrap yard / electronics shop', safe: 'good', why: 'Reliable hot spark; resistor plug protects your ESP32/nRF24 from RF wipeouts.' },
    { cat: 'piston', part: 'Fuel system', sub: 'Salvaged weed-whacker diaphragm carburetor', src: 'Garden tool repair shop', safe: 'good', why: 'Pumps fuel in any orientation (inverted, climbing, banking) with zero tank height sensitivity.' },
    { cat: 'piston', part: '2-stroke oil', sub: 'Cooking oil, WD-40, or thick grease', src: 'Kitchen / home', safe: 'never', why: 'Burns into hard carbon varnish and seizes piston inside bore within minutes.' },
    { cat: 'piston', part: 'Exhaust joint', sub: 'Soft tin/lead electronics solder', src: 'Soldering bench', safe: 'never', why: 'Melts at 183–227 °C while exhaust runs 600–800 °C — must be welded, brazed, or bolted!' },
    { cat: 'bldc', part: 'Stator core', sub: 'Dead A2212/drone motor, 3.5" HDD spindle, laser printer, PC fan', src: 'E-waste / PC repair shop', safe: 'good', why: 'Already stamped from thin insulated silicon steel! Solid iron fails completely from eddy currents.' },
    { cat: 'bldc', part: 'Magnet wire', sub: 'Unwound from dead relays, speakers, chargers, small transformers', src: 'E-waste / electronics trash', safe: 'good', why: 'Exact same enameled copper wire — just inspect enamel isn\'t cracked or burnt dark.' },
    { cat: 'bldc', part: 'Slot insulation', sub: 'Kapton tape, thin baking/fish paper + thin clear epoxy', src: 'Kitchen / hardware / electronics', safe: 'good', why: 'Blocks sharp iron corners from slicing wire enamel.' },
    { cat: 'bldc', part: 'Magnets', sub: 'Salvaged neodymium magnets from dead motors, HDDs, CD drives', src: 'PC / audio scrap', safe: 'good', why: 'Strong N35–N52 pull; epoxy securely so centrifugal force cannot fling them.' },
    { cat: 'bldc', part: 'Magnets', sub: 'Weak fridge / ceramic ferrite magnets', src: 'Kitchen / cheap toys', safe: 'bench', why: 'Runs weakly for Stage 1 desk demos, far too weak & heavy for flight.' },
    { cat: 'bldc', part: 'Rotor bell', sub: 'Mild steel motor bell or cut seamless steel tube', src: 'Dead motor / metal scrap', safe: 'good', why: 'Steel returns the magnetic flux behind the magnets; non-magnetic Al/plastic kills half the torque!' },
    { cat: 'bldc', part: 'Motor shaft', sub: 'Hardened steel guide rod from dead printer / DVD drive', src: 'E-waste / print shops', safe: 'good', why: 'Ground laser-straight and super hard — better than ordinary hardware mild-steel rod.' },
    { cat: 'bldc', part: 'Bearings', sub: 'Miniature ball bearings from HDDs, dead fans, printers, skate wheels', src: 'PC / sport scrap', safe: 'good', why: 'Clean out old grease with alcohol/solvent and relubricate lightly with sewing-machine oil.' },
    { cat: 'bldc', part: 'Simple glue for magnets', sub: 'Hot glue gun sticks', src: 'Craft bench', safe: 'never', why: 'Softens at just 60–80 °C inside a warm motor and lets magnets smash straight into the spinning coils!' },
    { cat: 'prop', part: 'Propeller blades', sub: 'Commercial nylon/glass-fiber prop (best) or carved birch/beech', src: 'Hobby shop / carpenter', safe: 'good', why: 'Safe under centrifugal pull once balanced; wood needs grain straight tip-to-tip.' },
    { cat: 'prop', part: 'Propeller blades', sub: '3D-printed PLA / glued brittle plastic / thin sheet metal', src: 'Home printer / scrap', safe: 'never', why: 'Layer lines snap violently at 8,000+ RPM; sheet metal blades behave like flying knives!' },
    { cat: 'tools', part: 'Bearing/prop balancer', sub: 'Two razor blades on two level drinking glasses + shaft', src: 'Home', safe: 'good', why: 'Ultra-low rolling friction; catches < 0.1 g tip imbalance easily.' },
    { cat: 'tools', part: 'Thrust test stand', sub: 'Kitchen digital scale + L-bracket hinge / upside-down motor mount', src: 'Kitchen', safe: 'good', why: 'Reads real static thrust directly in grams with zero math guesswork! (Secure firmly, props guarded.)' },
    { cat: 'tools', part: 'Continuity / turn short check', sub: 'Your multimeter (Ω & beep) + LED + resistor + 1.5 V cell', src: 'Bench', safe: 'good', why: 'Mandatory before connecting any rewound BLDC to an ESC or LiPo battery.' },
  ];

  const CLEARANCES = [
    ['Piston to cylinder wall (Al in iron, 15–30 mm bore)', '0.025–0.055 mm', 'Allows hot piston growth without seizing; too big = loud slap & blow-by.'],
    ['Piston ring end gap (inside bore)', '0.10–0.25 mm', 'Prevents ring ends from butting together when hot and cracking the liner.'],
    ['Wrist pin to piston boss', '0.005–0.015 mm', 'Snug thumb-push fit at room temperature.'],
    ['Connecting rod big-end side play', '0.10–0.30 mm', 'Oil escape path so rod never binds laterally.'],
    ['4-stroke valve lash (cold)', '0.05–0.15 mm', 'Lets stem expand under 600 °C exhaust heat without holding valve open.'],
    ['Head squish gap (piston crown to head at TDC)', '0.25–0.50 mm', 'Fast swirling burn without crown kissing head at high RPM.'],
    ['Spark plug electrode gap', '0.50–0.70 mm', 'Reliable jump under compression pressure.'],
    ['Crankshaft runout (at prop hub)', '< 0.020 mm', 'Above 0.05 mm causes violent shaking & gyro noise.'],
    ['BLDC stator-to-magnet air gap', '0.25–0.50 mm', 'Tight = strong magnetic pull; below 0.15 mm risks rubbing if bell warms/flexes.'],
    ['BLDC phase resistance balance (A–B vs B–C vs C–A)', 'Within 5–10%', 'Proves equal turn count & no shorted internal turn.'],
    ['Propeller static tip balance', '< 0.1 g (stays flat)', '0.5 g error shakes bearings hard at 10,000 RPM.'],
  ];

  const TROUBLE = [
    { cat: 'piston', sym: 'Turns over with zero resistance (feels mushy)', cause: 'No compression: leaky gasket, stuck/missing ring, loose spark plug, valve held open, or worn bore.', fix: 'Put 2 drops of oil in bore: if compression jumps up temporarily, the ring/wall seal leaks. Check head bolts & copper gasket.' },
    { cat: 'piston', sym: 'Won\'t turn over / feels locked solid', cause: 'Seized piston (lean/overheated), rusted bore, bent rod, or liquid fuel lock (hydro-lock).', fix: 'Pull spark/glow plug first and turn slowly. NEVER force with pliers! If fuel squirts out, clear bore. If scraped tight, inspect cylinder wall.' },
    { cat: 'piston', sym: 'Kicks backward sharply during starting', cause: 'Ignition timing far too advanced (spark fires way before TDC).', fix: 'Retard timing toward ~10–15° BTDC for starting; verify Hall magnet angle on crank.' },
    { cat: 'piston', sym: 'Runs fine 10 s, then suddenly sags & dies hot', cause: 'Air leak in carb/crankcase OR too lean needle OR blocked cooling airflow.', fix: 'Spray soapy water around cold intake/crank seals; enrich high-speed needle; duct air right through the cooling fins.' },
    { cat: 'bldc', sym: 'Only twitches back and forth ("cogging")', cause: 'One phase open/broken wire, wrong winding order (one coil reversed!), or cold solder joint.', fix: 'Check resistance A–B, B–C, C–A with multimeter; check every tooth follows AabBCcaABbcC exact arrow direction.' },
    { cat: 'bldc', sym: 'Gets scorching hot in seconds & pulls huge amps', cause: 'Shorted turns inside a coil OR wire touching bare stator iron OR wrong magnet polarity (N-N).', fix: 'Immediate disconnect! Beep-test every phase against iron shaft. Re-check N-S-N-S magnet order with a spare magnet.' },
    { cat: 'bldc', sym: 'Spins smoothly, but weak thrust for its amps', cause: 'Too few or wrong Kv turns for that prop, wide magnet air gap, or non-steel bell housing.', fix: 'Check magnet ring is mild steel, check gap is ≤ 0.5 mm, test smaller/larger prop using the calculator below.' },
    { cat: 'bldc', sym: 'Screaming buzz / plane gyro goes crazy', cause: 'Bent shaft, loose/unbalanced magnet, chipped prop, or grit in bearing.', fix: 'Spin with prop off first. Replace bent shaft, balance bell & prop separately before re-fitting.' },
    { cat: 'prop', sym: 'Loud scream, low thrust, battery/fuel drained fast', cause: 'Tips nearing Mach 0.7+, blunt leading edge, or blade pitched too high (stalled!).', fix: 'Use larger diameter & lower pitch / lower RPM. Sharpen & balance airfoil smoothly.' },
  ];

  const SAFETY = [
    ['Pressure & shrapnel', 'Never light fuel inside PVC, soda cans, thin plumbing tubes, glass, epoxy, or 3D prints. Combustion reaches 30–60 bar and > 1,500 °C.'],
    ['Propeller & flywheel line', 'A spinning prop slices fingers to bone and throws broken tips like bullets. Never stand in the spinning plane — always work from BEHIND the prop.'],
    ['Eye & hearing protection', 'Wear safety glasses for ALL spin/grinding/spring work. Even small 2-stroke engines hit 95–115 dB — wear ear protection.'],
    ['Fire & carbon monoxide (CO)', 'Run IC engines ONLY outdoors (CO is invisible and deadly), clear of dry grass/fuel cans, with a dry-powder/CO₂ extinguisher within arm\'s reach.'],
    ['LiPo & magnet wire shorts', 'Stage 1 uses a single AA cell only. Rewound BLDC motors MUST pass the multimeter iron-short test before touching any ESC or LiPo battery.'],
    ['Radio interference (HV spark)', 'Unsuppressed spark plugs spray broad RF noise that can blank out nRF24 / GPS / ESP32 flight controllers. Always use resistor (R-type) plugs and range-test with the engine running!'],
  ];

  const ROADMAP = [
    ['r1', 'Learn: Thrust, torque, power & Addis air density (~0.96 kg/m³)'],
    ['r2', 'Learn: Complete a full click-through of 4-stroke, 2-stroke & Diesel cycles'],
    ['r3', 'Learn: Understand every major part of a piston engine & BLDC motor'],
    ['r4', 'Stage 1 Build: Spin a simple wire + AA battery + magnet motor on your desk'],
    ['r5', 'Salvage Hunt: Find 1 dead HDD / printer / drone motor + magnet wire + calipers'],
    ['r6', 'Stage 2 Build: Rewind a 12N14P BLDC motor, pass short/Ω tests & spin on 30 A ESC'],
    ['r7', 'Stage 2 Test: Measure real static thrust (g) & amps on a kitchen-scale stand'],
    ['r8', 'Stage 3 Build: Build a cold air or tin-can Stirling piston trainer (zero fire)'],
    ['r9', 'Stage 4A: Disassemble, measure, understand & rebuild a scrap 2-stroke engine'],
    ['r10', 'Stage 4B (Future): Machine a 2.5–5 cc bar-stock single-cylinder IC engine on a lathe'],
  ];

  return { FIRST_PRINCIPLES, ENERGY_SOURCES, ENGINE_COMPARE, PARTS, STAGES, SUBS, CLEARANCES, TROUBLE, SAFETY, ROADMAP };
})();

// Service worker: keeps a copy of the app on the device so it opens offline.
//   App files, published app: the saved copy first, so pages open at once even on
//              a slow line. A new VERSION is fetched in the background and used from
//              the next page on.
//   App files, laptop server (localhost or a home address): network first, so
//              changes show up straight away; the saved copy when it is off.
//   Other files (the Addis world): saved as they are used, refreshed in the background.
//   Map tiles: saved as you view them, served from the copy when offline.
// When you add or rename an app file, add it to ASSETS and bump VERSION.
const VERSION = 'hx-v355';
const SHELL = `hangarx-shell-${VERSION}`;
const TILES = 'hangarx-tiles-v1';
const MAX_TILES = 1500;                 // roughly 20-40 MB of map pictures
const NET_TIMEOUT_MS = 3000;            // don't hang on a flaky field connection

const ASSETS = [
  './', 'home.html', 'index.html', 'fly.html', 'log.html', 'session.html', 'settings.html', 'design.html', 'schematic.html', 'sketch.html', 'plan.html', 'project.html', 'project-q.html', 'project-c.html', 'manifest.webmanifest',
  'css/app.css',
  'js/app.js', 'js/db.js', 'js/flight-review.js', 'js/packs.js', 'js/flight-progress.js', 'js/flight-view.js', 'js/lora-range.js', 'js/q400-balance.js', 'js/flight-log.js', 'js/instruments.js', 'js/pfd.js', 'js/sim-map.js', 'js/city-map.js', 'js/cockpit-panel.js', 'js/oled-font.js', 'js/oled-view.js', 'js/tx-hd.js', 'anim/tx-oled.json', 'js/callouts.js', 'js/build-steps.js', 'js/map-view.js', 'js/phone-source.js', 'js/quad-source.js', 'js/find-me.js', 'js/range-test.js',
  'js/pwa.js', 'js/session.js', 'js/sessions.js', 'js/settings-page.js', 'js/bench.js', 'js/spectrum-view.js', 'js/parts-tester.js', 'js/avr-upload.js', 'js/uploader.js', 'js/first-power.js', 'vendor/esptool/esptool.js', 'js/settings.js',
  'js/sim-source.js', 'js/stability.js', 'js/ui.js', 'js/fx.js', 'js/workspace.js', 'js/home.js', 'js/home-3d.js', 'js/anim.js', 'js/design.js', 'js/design-model.js', 'js/schematic.js', 'js/schematic-parts.js', 'js/sketch.js', 'js/plan.js', 'js/project.js', 'js/shop-prices.js', 'js/parts-master.js', 'js/project-data.js', 'js/project-parts-art.js', 'js/project-buy.js', 'js/project-3d.js', 'js/q400-model.js', 'js/solder-guide.js', 'js/assembly.js', 'css/solder.css', 'js/quad-model.js', 'js/plane-skin.js', 'js/twin-3d.js', 'js/fc-sim.js', 'js/tx-settings.js', 'js/fly.js', 'js/world3d.js', 'js/worldgen/engine.js', 'js/worldgen/looks.js', 'js/worldgen/gen-worker.js', 'js/worldgen/ground.js', 'js/worldgen/noise.js', 'js/worldgen/mesh.js', 'js/worldgen/architecture.js', 'js/worldgen/trees.js', 'js/worldgen/airfield.js', 'js/worldgen/traffic.js', 'js/worldgen/life.js', 'js/worldgen/grass.js', 'js/worldgen/undergrowth.js', 'js/worldgen/rail.js', 'js/worldgen/people.js', 'js/worldgen/signals.js', 'js/worldgen/flights.js', 'js/worldgen/landside.js', 'js/worldgen/fountains.js', 'js/worldgen/wonders.js', 'js/worldgen/coast.js', 'js/worldgen/ships.js', 'js/worldgen/cars.js', 'js/worldgen/signs.js', 'js/worldgen/atc.js', 'js/wreck.js', 'js/worldgen/falls.js', 'js/worldgen/apron.js', 'js/worldgen/airtraffic.js', 'js/worldgen/metro.js', 'world/valley/height.bin', 'world/valley/calm.bin', 'world/valley/flow.bin', 'world/valley/map.json', 'js/airport3d.js', 'js/atmos.js', 'js/sim-audio.js', 'js/sim-fx.js', 'js/avionics.js', 'js/flight-warnings.js', 'js/route-plan.js', 'js/coach.js', 'sim/hangarx-fc.wasm', 'sim/hangarx-tx.wasm', 'sim/hangarx-plane.wasm',
  'project-q/schematic-flight-controller.svg', 'project-q/schematic-transmitter.svg', 'project-q/schematic-receiver.svg',
  'project-c/schematic-flight-controller.svg', 'project-c/schematic-transmitter.svg', 'project-c/schematic-receiver.svg', 'project-c/schematic-no-fc-servos.svg', 'project-c/schematic-receiver-pwm.svg',
  'project-lora.html', 'js/project-lora-data.js', 'js/lora-model.js', 'js/lora-solder.js', 'js/airframe-guide.js', 'js/airframe-trainers.js', 'js/trainer-plans.js', 'js/lora-types.js', 'js/lora-antenna.js', 'js/lora-log.js', 'js/lora-desk.js',
  'project-lora/schematic-transmitter.svg', 'project-lora/schematic-receiver.svg',
  'project-q400.html', 'js/project-q400-data.js', 'project-q400/schematic-flight-controller.svg', 'project-q400/schematic-transmitter.svg', 'project-q400/schematic-receiver.svg',
  'project-engine.html', 'css/engine.css', 'js/project-engine-data.js', 'js/project-engine.js', 'js/lab-pop.js', 'js/aero-math.js', 'js/physics-lab.js', 'js/systems-lab.js', 'js/radio-lab.js', 'js/lab-videos.js', 'js/lab-quiz.js', 'js/aircraft-3d.js', 'js/airliners-3d.js', 'js/turbine-3d.js', 'js/heli-3d.js', 'js/space-3d.js', 'js/aircraft-library-data.js', 'js/fleet-models.js', 'js/fleet-deep.js', 'js/fleet-body.js', 'js/fleet-gear.js', 'js/fleet-panel.js', 'js/fleet-paint.js', 'js/fleet-engine.js', 'js/fleet-rotor.js', 'js/blades.js', 'js/fleet-cabin.js', 'js/big-sim.js', 'js/fly-fleet.js', 'img/fleet.webp', 'img/p3d/hxtx.webp', 'img/p3d/hxquad.webp', 'img/p3d/hxc172.webp', 'img/p3d/hxda40.webp', 'img/p3d/hxq400.webp', 'img/p3d/hxlorasend.webp', 'img/p3d/hxloralisten.webp', 'img/p3d/hxlorae32.webp', 'js/air-lift.js', 'js/fleet-3d.js', 'js/lab-chapters.js', 'js/avionics-bus.js', 'js/lab3d.js', 'js/build-3d.js', 'js/engine-build-3d.js', 'js/engine-jobs-3d.js', 'js/parts-3d.js', 'js/parts-view.js', 'js/workshop-3d.js',
  'img/aircraft/aircraft-cutaway.jpg', 'img/aircraft/aircraft-wing.jpg', 'img/aircraft/aircraft-cockpit.jpg', 'img/aircraft/aircraft-engine.jpg',
  'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css',
  'vendor/leaflet/images/layers.png', 'vendor/leaflet/images/layers-2x.png',
  'vendor/leaflet/images/marker-icon.png', 'vendor/leaflet/images/marker-icon-2x.png', 'vendor/leaflet/images/marker-shadow.png',
  'vendor/three/three.module.min.js', 'vendor/three/OrbitControls.js', 'vendor/three/TransformControls.js',
  'vendor/three/STLExporter.js', 'vendor/three/GLTFExporter.js',
  'vendor/lottie/lottie_light.min.js',
  'anim/prop-loader.json', 'anim/radio-link.json', 'anim/radio-lost.json', 'anim/takeoff.json', 'anim/circuit.json', 'anim/hud-check.json', 'anim/pilot-quad.json', 'anim/pilot-c172.json', 'anim/pilot-da40.json',
  'vendor/fonts/Rajdhani-SemiBold.ttf', 'vendor/fonts/Rajdhani-Bold.ttf',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png',
];
const TILE_HOSTS = ['server.arcgisonline.com', 'tile.openstreetmap.org', 's3.amazonaws.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('hangarx-shell-') && key !== SHELL) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

const timeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

const LOCAL = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/.test(self.location.hostname);
const EXTRA = 'hangarx-extra-v1';         // files that are not part of ASSETS: kept from one version to the next
const BASE = new URL('./', self.location).href, LIST = new Set(ASSETS.map(u => new URL(u, BASE).href));
const fresh = new Set();                  // extra files already refreshed since this worker started

async function savedFirst(req, e) {
  const plain = req.url.split(/[?#]/)[0];
  if (LIST.has(plain)) {
    const shell = await caches.open(SHELL), hit = await shell.match(plain);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok && res.status === 200) e.waitUntil(shell.put(plain, res.clone()));
    return res;
  }
  const extra = await caches.open(EXTRA), hit = await extra.match(plain);
  const load = async () => {
    const res = await fetch(req);
    if (res.status === 200) { fresh.add(plain); await extra.put(plain, res.clone()); }
    return res;
  };
  if (!hit) return load();
  if (!fresh.has(plain)) e.waitUntil(load().catch(() => {}));
  return hit;
}

async function appFile(req, e) {
  if (!LOCAL) {
    try { return await savedFirst(req, e); } catch { /* no line: the offline way below */ }
  }
  const cache = await caches.open(SHELL);
  try {
    const res = await timeout(fetch(req), NET_TIMEOUT_MS);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    const hit = await cache.match(req, { ignoreSearch: true });   // session.html?id=... -> session.html
    if (hit) return hit;
    if (req.mode === 'navigate') return cache.match('index.html');
    return new Response('Offline', { status: 503, statusText: 'Offline' });
  }
}

let trimming = false;
async function trimTiles(cache) {
  if (trimming) return; trimming = true;
  try {
    const keys = await cache.keys();
    for (let i = 0; i < keys.length - MAX_TILES; i++) await cache.delete(keys[i]);   // oldest first
  } finally { trimming = false; }
}

const FIELD = 'hangarx-field-v1';         // tiles kept on purpose ("Keep this area offline"): never trimmed
async function tile(req) {
  const kept = await (await caches.open(FIELD)).match(req);
  if (kept) return kept;
  const cache = await caches.open(TILES);
  const hit = await cache.match(req);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    // Only keep proper CORS responses: opaque ones count as ~7 MB each against storage
    if (res.ok && res.type === 'cors') { cache.put(req, res.clone()); trimTiles(cache); }
    return res;
  } catch {
    return new Response('', { status: 504, statusText: 'Offline tile' });
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) e.respondWith(appFile(req, e));
  else if (TILE_HOSTS.includes(url.hostname)) e.respondWith(tile(req));
});

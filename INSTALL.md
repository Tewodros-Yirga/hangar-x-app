# Hangar-X: install and run guide

How to run the Hangar-X tools on a laptop and an Android phone, install the companion app, and keep your flight data safe.

## What's in the Hangar-X project

This guide lives in `companion-app/`. The project's other folders are at `~/Codes/Hangar-x/`:

| Folder | What it is | How to open |
|---|---|---|
| `companion-app/` | The main app: live dashboard, flight log, playback with stability score, settings. Installable and works offline. | Through a local server (below) |
| `attitude-indicator/` | Standalone attitude indicator, driven by keyboard, demo or phone tilt | Double-click `index.html`, or via the server for phone tilt |
| `pid-sim/` | PID roll simulator for learning P, I and D | Double-click `index.html` |
| `quadcopter-old/` | Old YMFC-AL flight controller code (reference only) | Arduino IDE |

## What you need

- **Laptop:** Python 3 (built into macOS) and Chrome.
- **Phone:** Android with Chrome.
- **Both on the same WiFi.** Home WiFi or a phone hotspot works best. Office networks often block devices from talking to each other.

## 0. Easiest: install from the web

The app is published at **https://tewodros-yirga.github.io/hangar-x-app/**

1. Open that address in Chrome on your phone (or laptop).
2. Open **Settings → Setup → App** and tap **Install app** (or ⋮ → **Add to Home screen**).

That's all: no laptop server and no Chrome flag. It's real HTTPS, so phone sensors, GPS, installing and offline mode all work directly. After the first visit it works offline.

> Flights recorded in the web version are separate from ones recorded through the laptop server (different address). Use **Settings → Backup and storage → Back up everything / Restore…** to move them (choose *Flights only* to keep the designs you have there).

The steps below are for running your own copy from the laptop, for example while developing.

## 1. Run the app on the laptop

```
cd ~/Codes/Hangar-x/companion-app
python3 -m http.server 8000 --bind 0.0.0.0
```

Open **http://localhost:8000** in Chrome. Press **Ctrl+C** in the terminal to stop the server.

- `8000` is the port: the "door number" the app is served on.
- `--bind 0.0.0.0` lets your phone connect too. Leave it out (`python3 -m http.server 8000`) if you only use the laptop.
- The server only shares the `companion-app` folder.

## 2. Open it on the phone (one-time setup)

Phones only allow sensors, GPS, installing and offline mode on **secure** pages. Our server is plain `http`, so we tell Chrome to trust this one address.

1. On the laptop, find its address: `ipconfig getifaddr en0` (for example `192.168.1.20`).
2. On the phone, open Chrome, go to `chrome://flags`, and search for **Insecure origins treated as secure**.
3. Set it to **Enabled**, type `http://<laptop-ip>:8000`, and tap **Relaunch**.
4. Open `http://<laptop-ip>:8000` on the phone.

If the laptop's IP changes (for example on a different WiFi), update the flag with the new address.

## 3. Install it as an app

On the phone, with the page open:

- Tap **Install app** in **Settings → Setup → App**, or
- In Chrome's **⋮ menu**, tap **Add to Home screen**.

After that, Hangar-X opens **full screen from your home screen** and **works offline**, even with the laptop off. You only need the laptop server again to get a newer version of the app.

> Because we use the Chrome flag and not real HTTPS, Android may add it as a simple shortcut instead of a full app. It still works offline either way.

## 4. Using the app

| Screen | What it does |
|---|---|
| **Home** (tap the logo) | Your four builds in 3D, the next build step, what is left to buy, the last flight, and how far you are in the Aircraft Lab. The app opens here; Settings → Display → **Start page** changes that to Live. |
| **Live** | Instruments (attitude, speed, altitude, heading), battery, GPS map, signal. **REC** records a flight. |
| **Sim** | Switch between **F450 Quad** (real ESP32 FC + Nano `rx_ppm`), **Cessna 172**, and **DA-40** (real plane flight controller, or the Nano driving the servos directly, + runway tricycle gear + 6-DOF aerodynamics). Fly with on-screen sticks, gamepad, keyboard, or your real hardware **Transmitter (ESP32, 115200) / Receiver (Nano over nRF24, 38400)** via **Real radio (USB test)** in Chrome (which also loops simulated telemetry back over RF to your TX OLED & phone). Includes drag-to-orbit/pan camera, satellite imagery ground, faults/wind/interference toggles, and **REC** flight logging. |
| Live → **Data source** | **Simulator** (a fake RC plane flying circuits), **This phone** (real gyro, accelerometer and GPS) or **Aircraft (Bluetooth)** (the real Hangar-X quad or plane, through the DIY transmitter). |
| **Design → 3D model** | Build any aircraft from parts (templates: Cessna, DA-40, quad, hex, flying wing, glider, blank). Tap a part to edit it; Move/Rotate handles; mirror left/right; undo. **Download** as PNG, STL (3D printing, mm), GLB (3D model) or a design file. |
| **Design → 3D → weight & balance** | Give each part its weight (templates start with rough typical weights, marked “typical”). Numbers shows total weight, wing loading, CG as % of the mean chord (with the usual 25–33% trainer range drawn on the wing) and a one-tap “move the battery” fix; multirotors show CG offset from the motors; motor thrust from the datasheet gives thrust/weight. |
| **Design → Budget** | Shopping lists in Birr: templates for the plane, quadcopter, handheld and the Hangar-X quad + DIY radio with Vector 4 Engineering's prices, stock and shop links (the page shows the date they were read; ask at the counter), status (to buy / bought / have it / maybe), priority, monthly budget and a month-by-month buying order. Import a schematic's parts list; download a CSV. |
| **Design → Project-Q & Project-C** | Two complete Hangar-X build manuals side by side: **Project-Q** (`project-q.html`: F450 quadcopter + ESP32 FC + DIY radio) and **Project-C** (`project-c.html`: Cessna 172 foam-board plane + the same transmitter and receiver + ESP32 plane flight controller + 30 A ESC BEC + DIY radio). System diagrams, visual parts & buying checklists, build steps, wiring tables, exported schematics, interactive 3D models (including Cessna/DA-40 X-ray), settings and troubleshooting. Buttons open the editable 3D models, schematics and budget plans. |
| **Design → Schematic** | Wiring diagrams like a printed schematic: searchable library of parts with real pin names: boards (Arduino UNO/Nano/Mega/Pro Mini, ESP32, ESP32-CAM, ESP8266, Pico, STM32), sensors (GY-521/MPU-6050, MPU-9250, GY-87, GY-271, BMP280/180, HC-SR04, INA219, ACS712, GPS), displays, Bluetooth/WiFi/radio modules (HC-05/06, ESP-01, nRF24L01, HC-12), joystick and inputs, RC receivers and flight controllers, LiPo 1S–6S and other batteries, power converters, motors, ESCs and drivers, passives, connectors, plus a custom block, wires drawn pin-to-pin with automatic routing, color-coded types and high/low current, text, lines, boxes, notes, legend and title block. Templates include the YMFC-AL quadcopter. Pin layouts follow common boards: check your exact board. **Download** PDF (print → Save as PDF), PNG, SVG, parts list (CSV) or a schematic file. |
| **Design → Sketch** | A drawing board in millimeters (A4, A3, A2, A1 or Letter): pencil, line, arrow, rectangle, ellipse, polyline, text, dimensions, eraser, NACA 4-digit wing ribs, motor/FC drill templates, and full-size 1:1 **Project-C cutting plans** (`Cut plans…`: Cessna 172 & DA-40 fuselage, wing, ribs, winglets, wheel pants, firewall & servo pockets). **Download** PDF at true size, **PDF on A4 / Letter sheets (tiled)** with alignment marks for home printers, DXF (laser/CNC), PNG, SVG or a sketch file. |
| **Settings → Setup** | Aircraft profile, battery, V-speeds, limits, units, map, scoring, simulator field, app install. Tap a row to change it; changes save straight away. |
| **Settings → Flight log** | All recorded flights. **Open** replays one with its stability score. **+ Sample flight** adds a demo flight. |

**Phone as the aircraft:** in Live, tap **This phone**, allow location, hold the phone upright in landscape, and tap **Set as level**. GPS needs a clear view of the sky.

**Automatic recording:** with the real aircraft connected, Live records from arming until 5 seconds after disarming. Under 10 seconds armed is not kept. Off: Settings → Setup → Automatic recording.

**Big numbers** (Live, button beside the compass): only battery, height, home, signal and time, large enough for bright sun, with the buttons at the bottom. **Sunlight** turns the screen white. Close it with Close or the phone's Back button.

**Battery packs:** write a letter on each pack, then tap **Which pack?** (Live, Battery card) before flying. Flights remember it.

**Flight review** (top of every replay): plain findings and suggestions from the recording: shaking, vibration, a weak motor, battery drop, link. It sees most in a flight read from the aircraft's flight recorder (Settings → Bench → Blackbox). They are suggestions, not measurements by an expert: change one thing at a time.

**Progress** (Settings → Flight log): the same numbers over many flights, and how each battery pack is doing.

**Transmitter settings** (Settings → Transmitter): name, stick range, softness and flight timer for each aircraft.

**Range test** (Live, under the signal): stand beside the aircraft, press Start, walk away. You get the link for every distance, from the phone's GPS. Until the first arming the nRF24 radios run at low power, so the real range is longer.

**The LoRa tracker** (older aircraft programs in `lora-link`, not the LoRa project): the ground unit shows up as **HangarX-TRK** in the same place (**Aircraft (Bluetooth)**). You get the map, height, battery and signal; it sends no attitude.

**Find my aircraft** (Live, under the map): distance and an arrow to the last place a real aircraft was seen, over the transmitter or the tracker. The position is kept in this browser, also after the signal is gone. Needs location allowed; the arrow follows your phone's compass.

**The real aircraft:** switch on the DIY transmitter (it shows up over Bluetooth as **HangarX-TX**), then in Live tap **Aircraft (Bluetooth)** and pick it. The data travels flight controller → receiver → radio → transmitter → Bluetooth, so it only arrives while the radio link is up.
- Works in **Chrome on Android, Windows, Mac and Linux** (Web Bluetooth). Not on iPhone/Safari or Firefox.
- Speed is GPS ground speed (GS), height comes from the quad's barometer, home distance is the quad's own (set when it was armed). Battery % is a rough estimate from the voltage.
- If it shows "No telemetry", the link is up but the flight controller → receiver wire isn't delivering (see `rc-link-new/CHECKLIST.md`).
- Out of range or transmitter off: "Signal lost"; the app keeps trying to reconnect.

## 5. Where your data is saved

- **Flights** are saved in the **browser's database (IndexedDB) on each device**, not in this project folder.
- **Every device has its own flights.** The phone's flights are not on the laptop.
- **Every address counts as a separate app.** `http://192.168.1.20:8000` and `http://localhost:8000` have different flights.
- **Clearing Chrome's site data deletes them.** The app asks Chrome to protect the data, and Settings → Backup and storage shows whether it agreed.

**Back up regularly:** **Settings → Backup and storage → Back up everything** puts flights, settings, 3D designs, schematics, sketches, budgets, build ticks and Sim landings in one `.hangarx` file. **Restore…** on another device loads it: *Everything* replaces that device's settings, designs etc. and adds the flights; *Flights only* just adds the flights. Flights already there are skipped. Older `.json` flight exports can be restored too.

> Exported files contain your real GPS positions. Keep them private and don't commit them to git.

## 6. Updating the app (for development)

- When online, the app always loads the newest files from the server, so changes show up on reload.
- **If you add, rename or delete an app file:** add it to the `ASSETS` list in `companion-app/sw.js` and bump `VERSION` (for example `hx-v2` to `hx-v3`). Otherwise the offline copy may be missing that file.

## 7. Troubleshooting

| Problem | Likely cause | Fix |
|---|---|---|
| Phone can't load the page | Different WiFi, or the network blocks devices | Use home WiFi or a phone hotspot |
| "Needs a secure page", or no sensors or GPS | Chrome flag not set, or set for an old IP | Redo step 2 with the current IP |
| No **Install app** button | Not a secure page, or already installed | Check the flag; try **⋮ → Add to Home screen** |
| Flights missing | Different device or address, or site data cleared | Open the same address you recorded on; import a backup |
| GPS says "Waiting for fix" | Indoors | Go outside or near a window |
| Horizon tilted when held level | Not zeroed | Tap **Set as level** |
| Map is blank | No internet, and that area wasn't viewed before | Map pictures you've viewed online are kept for offline use |

## 8. Security notes

- Stop the server (**Ctrl+C**) when you're done. Don't leave it running on shared networks.
- Turn the Chrome flag back to **Default** if you stop using the app over the network.
- Map pictures come from Esri (satellite) and OpenStreetMap (street). They can see which area you're viewing.

## 9. Publishing updates (developer)

The public site is a copy of `companion-app/`, published from the private Hangar-X repository with `tools/publish-app.sh`. See `tools/PUBLISHING.md` there.

The published app opens from the copy saved on the device, so it is fast even on a slow line. A new version is fetched in the background; a short message says when it is saved, and the next page you open uses it. On a laptop server (localhost or a home address) files always come from the server first.

## First power-up guide
**Settings → Bench (USB) → First power-up**: takes new boards from "uploaded" to "ready for the arm test", one step at a time (stick calibration, directions, switches, binding, sensors, mounting, level, lost link). The boards answer over USB, so a step is ticked only when it really works. It never spins a motor. Your progress is saved in this browser.

## Uploading firmware from the app
Chrome or Edge on a computer: **Settings → Bench (USB) → Upload firmware**. No VS Code needed, and the Arduino Nano works from a Mac too.

1. Get the files (`.hxfw`, one per device): GitHub → Hangar-x → Actions → newest "Firmware build" → Artifacts → `hangarx-firmware`, then unzip. Or build them: `node tools/make-firmware.mjs` (not the Nano's on a Mac) and open the app from `http://localhost:8000`.
2. Choose the file, do what the list says (props off, battery out), tick it, press Upload, and pick the USB port.
3. If the board already runs another Hangar-X program, the app asks before it replaces it.
4. Wait for "Done. The … started the new program": the board itself reported in. Saved settings stay.

Bench also shows which program and version a connected board runs (or type `version`).

Keep these files to yourself: they contain GPL-licensed library code, which may only be handed on together with the source.

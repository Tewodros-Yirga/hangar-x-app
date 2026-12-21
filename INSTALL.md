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
2. Tap **Install app** (or ⋮ → **Add to Home screen**).

That's all: no laptop server and no Chrome flag. It's real HTTPS, so phone sensors, GPS, installing and offline mode all work directly. After the first visit it works offline.

> Flights recorded in the web version are separate from ones recorded through the laptop server (different address). Use **Settings → Flight data → Export / Import** to move them.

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
| **Live** | Instruments (attitude, speed, altitude, heading), battery, GPS map, signal. **REC** records a flight. |
| **Sim** | Fly the **real Hangar-X flight-controller code** (the same code that goes on the ESP32, compiled for the browser), fed by the **real receiver firmware** (hopping radio, failsafe, PPM), in a simulated world. The RX light and % next to the FC light are the receiver's own; **Radio interference** loses that share of radio tries. On-screen sticks, a gamepad, or the keyboard: left stick W/S throttle + A/D yaw, right stick arrows; Space = ARM, 1/2/3 = MODE, H = Return home, L = Land now, O = AUX off, C = camera, V = center view. ARM switch, MODE and AUX switches. The ground is satellite imagery of your simulator field (Settings → simulator field; needs internet the first time, then works offline), with real shadows. **Make something go wrong**: radio link lost, receiver wire off, GPS/barometer/compass/IMU failure, a weak or dead motor, an almost empty battery, wind and gusts. Camera: Pilot, Chase, Top — drag on the view to look around (up/down and around) or pan across the map like Google Maps (**Orbit / Pan** toggle, Shift/right-drag, or two-finger drag; **Center** snaps back to follow the quad); zoom with + / −, mouse wheel or pinch. A line at the bottom says what the flight controller is doing with your sticks; the green line on the throttle stick is the hover throttle; the yellow trail shows the path flown. It starts in calm air; add wind and gusts to see the modes differ (Stabilise and Alt hold drift with the wind, Pos hold holds the spot). The FC console shows its USB messages; `s`, `params`, `set NAME VALUE`, `defaults`, `b` work as on the board. **REC** saves the flight to the flight log. The physics are plausible, not measured: good for learning what the flight controller does, not for tuning gains. |
| Live → **Data source** | **Simulator** (a fake RC plane flying circuits), **This phone** (real gyro, accelerometer and GPS) or **Quad (Bluetooth)** (the real Hangar-X quad, through the DIY transmitter). |
| **Design → 3D model** | Build any aircraft from parts (templates: Cessna, DA-40, quad, hex, flying wing, glider, blank). Tap a part to edit it; Move/Rotate handles; mirror left/right; undo. **Download** as PNG, STL (3D printing, mm), GLB (3D model) or a design file. |
| **Design → 3D → weight & balance** | Give each part its weight (templates start with rough typical weights, marked “typical”). Numbers shows total weight, wing loading, CG as % of the mean chord (with the usual 25–33% trainer range drawn on the wing) and a one-tap “move the battery” fix; multirotors show CG offset from the motors; motor thrust from the datasheet gives thrust/weight. |
| **Design → Budget** | Shopping lists in Birr: templates for the plane, quadcopter, handheld and the Hangar-X quad + DIY radio with prices seen earlier at Vector 4 Engineering (check current prices; unknown ones left blank), status (to buy / bought / have it / maybe), priority, monthly budget and a month-by-month buying order. Import a schematic's parts list; download a CSV. |
| **Design → Project-Q & Project-C** | Two complete Hangar-X build manuals side by side: **Project-Q** (`project-q.html`: F450 quadcopter + ESP32 FC + DIY radio) and **Project-C** (`project-c.html`: Cessna 172 foam-board plane + Nano `rx` PWM receiver + 30 A ESC BEC + DIY radio). System diagrams, visual parts & buying checklists, build steps, wiring tables, exported schematics (nRF24 + LoRa), interactive 3D models (including Cessna/DA-40 X-ray), settings and troubleshooting. Buttons open the editable 3D models, schematics and budget plans. |
| **Design → Schematic** | Wiring diagrams like a printed schematic: searchable library of 89 parts with real pin names: boards (Arduino UNO/Nano/Mega/Pro Mini, ESP32, ESP32-CAM, ESP8266, Pico, STM32), sensors (GY-521/MPU-6050, MPU-9250, GY-87, GY-271, BMP280/180, HC-SR04, INA219, ACS712, GPS), displays, Bluetooth/WiFi/radio modules (HC-05/06, ESP-01, nRF24L01, HC-12, LoRa), joystick and inputs, RC receivers and flight controllers, LiPo 1S–6S and other batteries, power converters, motors, ESCs and drivers, passives, connectors, plus a custom block, wires drawn pin-to-pin with automatic routing, colour-coded types and high/low current, text, lines, boxes, notes, legend and title block. Templates include the YMFC-AL quadcopter. Pin layouts follow common boards: check your exact board. **Download** PDF (print → Save as PDF), PNG, SVG, parts list (CSV) or a schematic file. |
| **Design → Sketch** | A drawing board in millimetres (A4, A3 or Letter): pencil, line, arrow, rectangle, ellipse, polyline, text, dimensions (show the measured length), eraser, airfoil rib generator (NACA 4-digit) and pictures to trace over. Colours, line widths and styles, fill, move/resize, box-select, copy/paste, undo, 1/5/10 mm snap, Shift for straight angles. **Download** PDF at true size (print at 100% / Actual size), PNG (200 dpi), SVG (true mm) or a sketch file. |
| **Settings → Setup** | Aircraft profile, battery, V-speeds, limits, units, map, scoring, simulator field, app install. Tap a row to change it; changes save straight away. |
| **Settings → Flight log** | All recorded flights. **Open** replays one with its stability score. **+ Sample flight** adds a demo flight. |

**Phone as the aircraft:** in Live, tap **This phone**, allow location, hold the phone upright in landscape, and tap **Set as level**. GPS needs a clear view of the sky.

**The real quad:** switch on the DIY transmitter (it shows up over Bluetooth as **HangarX-TX**), then in Live tap **Quad (Bluetooth)** and pick it. The data travels flight controller → receiver → radio → transmitter → Bluetooth, so it only arrives while the radio link is up.
- Works in **Chrome on Android, Windows, Mac and Linux** (Web Bluetooth). Not on iPhone/Safari or Firefox.
- Speed is GPS ground speed (GS), height comes from the quad's barometer, home distance is the quad's own (set when it was armed). Battery % is a rough estimate from the voltage.
- If it shows "No telemetry", the link is up but the flight controller → receiver wire isn't delivering (see `rc-link-new/CHECKLIST.md`).
- Out of range or transmitter off: "Signal lost"; the app keeps trying to reconnect.

## 5. Where your data is saved

- **Flights** are saved in the **browser's database (IndexedDB) on each device**, not in this project folder.
- **Every device has its own flights.** The phone's flights are not on the laptop.
- **Every address counts as a separate app.** `http://192.168.1.20:8000` and `http://localhost:8000` have different flights.
- **Clearing Chrome's site data deletes them.** The app asks Chrome to protect the data, and Settings → Flight data shows whether it agreed.

**Back up regularly:** use **Settings → Flight data → Export** to download a `.json` file. Use **Import** on another device to load it. Flights already there are skipped.

**Back up everything** (flights, settings, 3D designs, schematics, sketches, budgets, build-manual ticks): **Settings → Full backup → Back up everything** gives one `.hangarx` file; **Restore…** on another device loads it (it replaces that device's designs etc. and adds the flights).

## 5b. Bench: the boards over USB

**Settings → Bench (USB)** talks to the flight controller or the transmitter through their USB cable (Chrome or Edge on a computer, Chrome on Android with a USB-OTG cable): one-tap setup commands, the quad's tunable settings as a table (read, change, save), and the **blackbox**: download the last flight as CSV, or open it in the flight log for the replay and stability score. The boards answer only while disarmed.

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

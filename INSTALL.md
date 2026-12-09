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
| Live → **Data source** | **Simulator** (a fake RC plane flying circuits) or **This phone** (real gyro, accelerometer and GPS). |
| **Settings → Setup** | Aircraft profile, battery, V-speeds, limits, units, map, scoring, simulator field, app install. Tap a row to change it; changes save straight away. |
| **Settings → Flight log** | All recorded flights. **Open** replays one with its stability score. **+ Sample flight** adds a demo flight. |

**Phone as the aircraft:** in Live, tap **This phone**, allow location, hold the phone upright in landscape, and tap **Set as level**. GPS needs a clear view of the sky.

## 5. Where your data is saved

- **Flights** are saved in the **browser's database (IndexedDB) on each device**, not in this project folder.
- **Every device has its own flights.** The phone's flights are not on the laptop.
- **Every address counts as a separate app.** `http://192.168.1.20:8000` and `http://localhost:8000` have different flights.
- **Clearing Chrome's site data deletes them.** The app asks Chrome to protect the data, and Settings → Flight data shows whether it agreed.

**Back up regularly:** use **Settings → Flight data → Export** to download a `.json` file. Use **Import** on another device to load it. Flights already there are skipped.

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

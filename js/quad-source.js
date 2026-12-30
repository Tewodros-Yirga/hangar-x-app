// quad-source.js — live data from the Hangar-X quad or plane, through the DIY transmitter,
// over Bluetooth (Web Bluetooth: Chrome on Android, Windows, Mac, Linux).
// The path: flight controller -> receiver (wire) -> radio reply -> transmitter -> Bluetooth.
// Same API as SimSource / PhoneSource: start(onFrame) and stop().
//
// Page layout: rc-link-new/src/tx/ble_telemetry.h (kept in step with QuadSource.decode).
// The LoRa tracker's ground unit (HangarX-TRK) speaks the same service with pages 5 and 6
// (lora-link/include/trk_pages.h): position, height, battery; no attitude.

class QuadSource {
  static SERVICE = '6e7a0001-4858-4b1d-9a3c-2f1e8d5c0a01';
  static TLM = '6e7a0002-4858-4b1d-9a3c-2f1e8d5c0a01';
  static NAME = 'HangarX-TX';
  static TRACKER = 'HangarX-TRK';
  static TRK_LOST_N = 5;                    // so many messages missed in a row = lost (lostMs() in lora_link.h)

  // fc_flags bits (rc_link.h RC_TLM_*)
  static F = { ARMED: 1, AUTO: 2, BARO: 4, GPS_FIX: 8, COMPASS: 16, HOME: 32, BATT_LOW: 64, BATT_CRIT: 128 };
  static T = { SOURCE: 1, FIX: 2, ARMED: 4, BATT_LOW: 8, BATT_CRIT: 16, SAVED: 64 };   // LL_TRK_*
  static PHASES = ['Flying', 'Auto-landing · link lost', 'Landing · battery critical', 'Return home · climbing',
                   'Return home · flying home', 'Return home · settling over home', 'Return home · landing', 'IMU FAILED · motors stopped',
                   'Landing · Land now (AUX)', 'Altitude hold', 'Position hold',
                   // plane flight controller (11-16)
                   'Manual', 'Level (self-levelling)', 'Cruise (height + heading hold)', 'Return home · flying home',
                   'Circling', 'Link lost · motor off, circling glide down'];
  // Short versions for the top bar (the long ones go in the alert banner)
  // Why (RcEvent in rc_link.h, same order). Shown with the alert.
  static EVENTS = ['', 'Link lost', 'No signal from the receiver · check its wire / power', 'Battery critical',
                   'IMU failed', 'GPS lost on the way home · landing here', 'Compass or barometer failed · landing here',
                   'Not getting closer to home (headwind?) · landing here', 'Couldn\'t climb · landing here',
                   'Return home not possible · landing here', 'Barometer lost · altitude hold off, take the throttle',
                   'GPS lost · position hold off', 'The chosen mode needs a sensor that isn\'t working', 'Tipped over · motors stopped',
                   'No touchdown seen in time · motors stopped', 'Landed', 'Moved during gyro calibration · restart it still',
                   'Compass lost', 'Arm switch off in flight · landing (throttle down + switch off = stop)',
                   'Going the wrong way home (compass?) · landing here',
                   'Won\'t arm · throttle not at the bottom', 'Won\'t arm · AUX not in the middle',
                   'Won\'t arm · not upright, or IMU mounting not measured (setup o)', 'Won\'t arm · battery critical',
                   'Won\'t arm · IMU failed', 'Won\'t arm · arm switch was already on: off, then on',
                   'Flight controller restarted in the air (brownout? check the BEC) · carrying on', 'GPS too slow for position hold / return home',
                   'Position hold ran away (compass?) · altitude hold for this flight', 'Barometer frozen · treated as failed this flight',
                   'Fence reached · coming back', 'Battery landing cancelled · it starts again if still critical'];
  // Events that are warnings while flying (others only explain an automatic phase).
  static WARN_EVENTS = new Set([10, 11, 12, 16, 17, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31]);   // + gyro moved, won't-arm reasons, review-fix events
  static SHORT = ['Flying', 'Auto-land', 'Battery land', 'RTH · climb', 'RTH · fly home', 'RTH · hover', 'RTH · land', 'IMU FAILED', 'Land now', 'Alt hold', 'Pos hold',
                  'Manual', 'Level', 'Cruise', 'RTH', 'Circling', 'FS glide'];

  static EVENT_SHOW_MS = 10000;             // how long a warning stays in the banner after it happened (in flight)

  static supported() { return typeof navigator !== 'undefined' && !!navigator.bluetooth; }

  constructor({ cells = 3 } = {}) {
    this.cells = cells;
    this.st = { p1: null };                 // latest page 1 (GPS), plane or quad, when the event changed
    this.stopped = true;
    this.device = null;
  }

  // Must be called from a tap (the browser shows its device chooser).
  async start(onFrame) {
    if (!QuadSource.supported()) throw new Error('this browser has no Web Bluetooth (use Chrome on Android, Windows, Mac or Linux)');
    this.onFrame = onFrame;
    this.stopped = false;
    this.device = await navigator.bluetooth.requestDevice({ filters: [{ name: QuadSource.NAME }, { name: QuadSource.TRACKER }], optionalServices: [QuadSource.SERVICE] });
    this.onGone = () => this.reconnect();
    this.device.addEventListener('gattserverdisconnected', this.onGone);
    await this.connect();
  }

  async connect() {
    this.unlisten();
    this.st.p1 = this.st.p6 = null;         // GPS from before the gap is not news
    const server = await this.device.gatt.connect();
    if (this.stopped) { server.disconnect(); return; }     // stopped while connecting
    const svc = await server.getPrimaryService(QuadSource.SERVICE);
    if (this.stopped) return;
    this.chr = await svc.getCharacteristic(QuadSource.TLM);
    if (this.stopped) return;
    this.onValue = e => {
      const f = QuadSource.decode(e.target.value, this.st, this.cells);
      if (f && !this.stopped) this.onFrame(f);
    };
    this.chr.addEventListener('characteristicvaluechanged', this.onValue);
    await this.chr.startNotifications();
  }

  // Out of range or transmitter switched off: no frames arrive (the dashboard shows
  // "Signal lost"); keep trying to reconnect every 2 s until stopped.
  async reconnect() {
    if (this.reconnecting || this.stopped) return;
    this.reconnecting = true;
    try {
      this.unlisten();
      while (!this.stopped) {
        await new Promise(r => setTimeout(r, 2000));
        if (this.stopped) return;
        try { await this.connect(); return; } catch { /* try again */ }
      }
    } finally { this.reconnecting = false; }
  }

  unlisten() {
    if (this.chr && this.onValue) this.chr.removeEventListener('characteristicvaluechanged', this.onValue);
    this.onValue = null;
  }

  stop() {
    this.stopped = true;
    this.unlisten();
    if (this.device) {
      if (this.onGone) this.device.removeEventListener('gattserverdisconnected', this.onGone);
      this.onGone = null;
      if (this.device.gatt?.connected) this.device.gatt.disconnect();
    }
  }

  // Decodes one Bluetooth page (a DataView). Page 1 (GPS) is stored; page 0 returns a
  // dashboard frame. Units out: degrees, kt, ft, ft/min, % and V, like the other sources.
  static decode(dv, st, cells = 3) {
    if (!dv || dv.byteLength < 1) return null;
    const page = dv.getUint8(0);
    if (page === 1 && dv.byteLength >= 16) {
      st.p1 = { lat: dv.getInt32(1, true) / 1e7, lon: dv.getInt32(5, true) / 1e7, sats: dv.getUint8(9),
                fuel: dv.getUint8(10) === 255 ? null : dv.getUint8(10), gs: dv.getUint16(11, true) / 100,   // fuel gauge % (protocol 6; was HDOP)
                home: dv.getUint16(13, true) === 65535 ? null : dv.getUint16(13, true),
                ageS: dv.getUint8(15) === 255 ? null : dv.getUint8(15) / 10,
                event: dv.byteLength >= 17 ? dv.getUint8(16) : 0 };
      return null;
    }
    if (page === 6 && dv.byteLength >= 7) {
      const home = dv.getUint16(3, true);
      st.p6 = { gs: dv.getUint16(1, true) / 100, home: home === 65535 ? null : home, event: dv.getUint8(5), problem: dv.getUint8(6) };
      if (dv.byteLength >= 14) st.p6.link = { every: dv.getUint8(7) || 1, heard: dv.getUint16(8, true), missed: dv.getUint16(10, true), gapS: dv.getUint16(12, true) };
      return null;
    }
    if (page === 5 && dv.byteLength >= 20) return QuadSource.decodeTracker(dv, st.p6 || {}, cells);
    if (page !== 0 || dv.byteLength < 20) return null;
    const F = QuadSource.F;
    const ackFlags = dv.getUint8(3), fc = dv.getUint8(4), phase = dv.getUint8(5);
    const txLink = dv.getUint8(2);                            // transmitter's acknowledged rate, %
    // No radio link: the transmitter keeps repeating the last reply it got, so nothing in it is news.
    const radioLost = txLink === 0;
    const fresh = !!(ackFlags & 2) && !radioLost              // RC_ACK_TLM, and not older than a second
                  && (!st.p1 || (st.p1.ageS != null && st.p1.ageS < 1));
    const battV = dv.getUint16(16, true) / 100, txV = dv.getUint16(18, true) / 100;
    const g = st.p1 || {};
    const cellCount = Math.max(1, cells || 3);
    const perCell = battV > 0 ? battV / cellCount : null;
    if (fresh && phase !== 0 && phase !== 7) st.plane = phase >= 11 && phase <= 16;   // the plane's flight controller has its own phases
    const plane = !!st.plane, armed = !!(fc & F.ARMED), ev = g.event || 0;
    if (ev !== st.ev) { st.ev = ev; st.evAt = Date.now(); }
    const evNew = Date.now() - st.evAt < QuadSource.EVENT_SHOW_MS;
    const evText = plane && ev === 9 ? 'Return home not possible · you have control' : QuadSource.EVENTS[ev];
    const evWarn = QuadSource.WARN_EVENTS.has(ev) || (plane && ev === 9);
    let phaseText = radioLost ? 'No link' : !fresh ? 'No telemetry' : (QuadSource.SHORT[phase] || `Phase ${phase}`);
    if (fresh && phase === 0) phaseText = armed ? 'Flying' : 'Disarmed';
    return {
      t: Date.now(),
      roll: dv.getInt16(6, true) / 10,
      pitch: dv.getInt16(8, true) / 10,
      heading: (fc & F.COMPASS) || plane ? dv.getUint16(10, true) / 10 : 0,   // (the plane steers by its GPS course: no compass)
      airspeed: (g.gs || 0) * 1.94384,                         // m/s -> kt (GPS ground speed)
      speedType: 'GS',
      altitude: (fc & F.BARO) ? dv.getInt16(12, true) / 10 * 3.28084 : 0,
      vs: (fc & F.BARO) ? dv.getInt16(14, true) / 100 * 196.85 : 0,   // m/s -> ft/min
      // the flight controller's fuel gauge (sag-compensated) when it sends one, else a rough guess from the volts
      battery: g.fuel != null && battV > 0 ? g.fuel : perCell == null ? null : Math.max(0, Math.min(100, (perCell - 3.3) / 0.9 * 100)),
      fuel: g.fuel != null && battV > 0 ? g.fuel : null,
      voltage: battV > 0 ? battV : null,
      sats: g.sats ?? 0,
      acc: null,
      rssi: null,
      linkq: radioLost ? 0 : dv.getUint8(1),                                // receiver's packet rate, %
      txLink, radioLost, plane,
      txVolts: txV > 0 ? txV : null,
      lat: (fc & F.GPS_FIX) ? g.lat || 0 : 0,
      lon: (fc & F.GPS_FIX) ? g.lon || 0 : 0,
      homeM: (fc & F.HOME) ? g.home ?? null : null,           // the flight controller's own home distance
      fcFlags: fc,
      armed: fresh && armed,
      fresh,
      phase: phaseText,
      event: fresh ? (evText ?? '') : '',
      phaseCode: fresh ? phase : null, eventCode: fresh ? (g.event || 0) : null,   // raw codes, for the recording
      // alert: act on it now, most serious first. notice: good to know, shown when nothing else is.
      alert: (ackFlags & 0x80) ? 'Receiver firmware doesn\'t match the transmitter · reflash both with the same version'   // HX_BLE_VER_MISMATCH
           : radioLost ? 'No radio link to the aircraft · values are the last ones received'
           : !fresh ? 'No telemetry from the aircraft · check the FC → receiver wire'
           : phase === 7 ? 'IMU failed · motors stopped'
           : phase === 16 && ev && ev !== 1 && evText ? evText.split(' · ')[0] + ' · motor off, circling glide down'
           : phase >= 14 && phase <= 16 ? QuadSource.PHASES[phase]   // plane: automatic flight
           : phase > 0 && phase < 9 ? QuadSource.PHASES[phase] + (evText && !QuadSource.PHASES[phase].toLowerCase().includes(evText.toLowerCase()) ? ' · ' + evText : '')
           : (fc & F.BATT_CRIT) ? (plane ? 'Battery critical · land now' : 'Battery critical · landing soon')
           : armed && evWarn && evNew ? evText
           : null,
      notice: (ackFlags & 0x08) ? 'Receiver restarted: brownout · check its 5 V supply (470 µF capacitor, BEC)'   // RC_ACK_RX_BROWNOUT
            : (ackFlags & 0x10) ? 'Receiver restarted: it froze (watchdog) · tell us if this repeats'           // RC_ACK_RX_WATCHDOG
            : (ackFlags & 0x20) ? 'Receiver restarted'                                                          // RC_ACK_RX_RESTART
            : !fresh || armed || !evText ? null
            : evWarn ? evText : 'Last: ' + evText,
      rxFailsafe: !!(ackFlags & 1),
      versionMismatch: !!(ackFlags & 0x80),
      rxRestarted: !!(ackFlags & 0x38),
    };
  }

  // LoRa tracker: LL_TRK_* flags in lora-link/include/lora_link.h.
  static decodeTracker(dv, g, cells) {
    const fl = dv.getUint8(2), since = dv.getUint16(16, true), ever = since !== 65535;
    const every = g.link?.every || 1, saved = !!(fl & QuadSource.T.SAVED);     // saved = from before the ground unit restarted, age unknown
    const lost = !ever || since > QuadSource.TRK_LOST_N * every, source = !!(fl & QuadSource.T.SOURCE), fix = !!(fl & QuadSource.T.FIX);
    const lat = dv.getInt32(4, true) / 1e7, lon = dv.getInt32(8, true) / 1e7, battV = dv.getUint16(14, true) / 100;
    const fixAge = dv.getUint8(18), phase = dv.getUint8(19), armed = !!(fl & QuadSource.T.ARMED), fresh = !lost;
    const known = (ever || saved) && !!(lat || lon);
    const perCell = battV > 0 ? battV / Math.max(1, cells || 3) : null;
    return {
      t: Date.now(), tracker: true, roll: null, pitch: null, heading: null, vs: null,      // not in the message: never shown
      airspeed: source ? (g.gs || 0) * 1.94384 : null, speedType: 'GS', altitude: source ? dv.getInt16(12, true) / 10 * 3.28084 : null,
      battery: perCell == null ? null : Math.max(0, Math.min(100, (perCell - 3.3) / 0.9 * 100)), fuel: null, voltage: battV > 0 ? battV : null,
      sats: dv.getUint8(3), acc: null, rssi: null, linkq: lost ? 0 : dv.getUint8(1), radioLost: lost, fresh, armed: armed && fresh,
      lat: fix && fresh ? lat : 0, lon: fix && fresh ? lon : 0, homeM: g.home ?? null,
      trk: g.link || null,
      last: !known ? null : saved ? { lat, lon, noAge: true } : { lat, lon, ageS: since + fixAge, atLeast: fixAge === 255 },    // where it was last seen, also without signal
      phase: lost ? 'No signal' : !source ? 'No flight data' : armed ? (QuadSource.SHORT[phase] || 'Flying') : 'Disarmed',
      phaseCode: fresh && source ? phase : null, eventCode: null, event: '',
      alert: g.problem === 1 ? 'Tracker not set up · type mhz and id on its USB port'
           : g.problem === 2 ? 'Tracker: the LoRa module has a problem · see its screen'
           : lost && g.problem === 3 ? 'Another tracker is heard, not yours · type show on both boards: the id must be the same'
           : lost && g.problem === 4 ? 'Tracker programs don\'t match · upload both boards again'
           : !ever ? null
           : lost ? 'No signal from the tracker · last heard ' + (since < 120 ? `${since} s` : `${Math.round(since / 60)} min`) + ' ago'
           : (fl & QuadSource.T.BATT_CRIT) ? 'Battery critical · land now' : null,
      notice: !ever ? 'Waiting for the tracker in the aircraft' : !lost && !source ? 'Tracker has no data from the flight controller or GPS'
            : !lost && (fl & QuadSource.T.BATT_LOW) ? 'Flight battery low · land soon'
            : !lost && !fix ? 'Aircraft has no GPS fix · the position is an old one' : null,
    };
  }
}

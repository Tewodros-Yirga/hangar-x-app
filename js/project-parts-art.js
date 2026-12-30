// project-parts-art.js — per-part "real hardware look" and "schematic symbol + pinout"
// artwork for Design → Project (#parts), so every component is unmistakable on the bench
// and in the wiring sheets. Plain SVG snippets inside viewBox="0 0 120 84".
const HX_PART_ART = (() => {
  // ---------------- Helpers for realistic hardware artwork ----------------
  const hdr = (x, y, n, dx = 4.2, dy = 0, r = 1.3) => Array.from({ length: n }, (_, i) =>
    `<circle cx="${(x + i * dx).toFixed(1)}" cy="${(y + i * dy).toFixed(1)}" r="${r}" fill="#e2b94e" stroke="#221a08" stroke-width="0.5"/>`).join('');

  function axialResReal(x, y, b1, b2, b3, lbl, b4 = '#d4af37') {
    return `<g transform="translate(${x} ${y})">
      <line x1="2" y1="12" x2="22" y2="12" stroke="#c0c6d0" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="68" y1="12" x2="88" y2="12" stroke="#c0c6d0" stroke-width="2.2" stroke-linecap="round"/>
      <rect x="20" y="5" width="50" height="14" rx="5" fill="#d8b98a" stroke="#6c5230" stroke-width="0.8"/>
      <rect x="26" y="5" width="5" height="14" fill="${b1}"/><rect x="35" y="5" width="5" height="14" fill="${b2}"/>
      <rect x="44" y="5" width="5" height="14" fill="${b3}"/><rect x="57" y="5" width="4" height="14" fill="${b4}"/>
      <text x="45" y="29" text-anchor="middle" fill="#ffd27a" font-size="8.5" font-weight="700" font-family="ui-monospace,monospace">${lbl}</text>
    </g>`;
  }

  function esp32Real() {
    return `<rect x="20" y="14" width="80" height="56" rx="3" fill="#17191f" stroke="#4da3ff" stroke-width="1.2"/>
      ${hdr(25, 18.5, 15, 4.9, 0, 1.4)}${hdr(25, 65.5, 15, 4.9, 0, 1.4)}
      <rect x="27" y="25" width="36" height="34" rx="2" fill="#a8b0bc" stroke="#626976" stroke-width="0.8"/>
      <text x="45" y="40" text-anchor="middle" fill="#232830" font-size="6.5" font-weight="700">ESP32</text>
      <text x="45" y="48" text-anchor="middle" fill="#3a414d" font-size="5.5">WROOM</text>
      <path d="M12 31 h12 v6 h-8 v6 h8 v6 h-12" fill="none" stroke="#e2b94e" stroke-width="1.4"/>
      <rect x="86" y="33" width="17" height="18" rx="1.5" fill="#c4cad4" stroke="#636973" stroke-width="0.8"/>
      <rect x="74" y="24" width="7" height="5" rx="1" fill="#d7dce3"/><rect x="74" y="55" width="7" height="5" rx="1" fill="#d7dce3"/>
      <circle cx="80" cy="42" r="2.2" fill="#ef4444"/><text x="77" y="34" fill="#9fb2cc" font-size="5">EN</text><text x="74" y="53" fill="#9fb2cc" font-size="5">BOOT</text>`;
  }

  function oledReal(txt1, txt2) {
    return `<rect x="22" y="10" width="76" height="64" rx="4" fill="#174c96" stroke="#38bdf8" stroke-width="1.2"/>
      <circle cx="28" cy="16" r="2.2" fill="#101218" stroke="#e2b94e" stroke-width="1"/><circle cx="92" cy="16" r="2.2" fill="#101218" stroke="#e2b94e" stroke-width="1"/>
      <circle cx="28" cy="68" r="2.2" fill="#101218" stroke="#e2b94e" stroke-width="1"/><circle cx="92" cy="68" r="2.2" fill="#101218" stroke="#e2b94e" stroke-width="1"/>
      ${hdr(46, 15, 4, 9, 0, 2)}
      <text x="60" y="22" text-anchor="middle" fill="#cfe4ff" font-size="4.8" font-family="ui-monospace,monospace">GND VCC SCL SDA</text>
      <rect x="27" y="25" width="66" height="38" rx="2" fill="#070a0f" stroke="#2c3a4f" stroke-width="0.8"/>
      <rect x="30" y="28" width="60" height="32" rx="1" fill="#071522"/>
      <text x="60" y="42" text-anchor="middle" fill="#7ee6ff" font-size="8" font-weight="700" font-family="ui-monospace,monospace">${txt1}</text>
      <text x="60" y="54" text-anchor="middle" fill="#fde68a" font-size="6.8" font-family="ui-monospace,monospace">${txt2}</text>`;
  }

  function buzzReal(lbl = '+') {
    return `<circle cx="60" cy="42" r="24" fill="#181b22" stroke="#64748b" stroke-width="1.5"/>
      <circle cx="60" cy="42" r="19" fill="#111318" stroke="#2d3340" stroke-width="1"/>
      <circle cx="60" cy="42" r="5" fill="#07080b" stroke="#4b5563" stroke-width="0.8"/>
      <text x="41" y="29" fill="#f8fafc" font-size="10" font-weight="700">${lbl}</text>
      <line x1="52" y1="66" x2="52" y2="79" stroke="#e53935" stroke-width="2.2"/>
      <line x1="68" y1="66" x2="68" y2="79" stroke="#cbd5e1" stroke-width="2.2"/>`;
  }

  function rgbLedReal() {
    return `<g transform="translate(8 0)">
      <path d="M22 50 v-18 a14 14 0 0 1 28 0 v18 z" fill="#ffffff22" stroke="#d8dee9" stroke-width="1.2"/>
      <rect x="19" y="49" width="34" height="5" rx="1.5" fill="#ffffff30" stroke="#cbd5e1" stroke-width="1"/>
      <circle cx="36" cy="34" r="5.5" fill="#34d399" opacity="0.85"/><circle cx="32" cy="36" r="4.5" fill="#ef4444" opacity="0.7"/>
      <line x1="26" y1="54" x2="26" y2="74" stroke="#ef4444" stroke-width="1.8"/>
      <line x1="33" y1="54" x2="33" y2="79" stroke="#cbd5e1" stroke-width="2"/>
      <line x1="40" y1="54" x2="40" y2="73" stroke="#22c55e" stroke-width="1.8"/>
      <line x1="47" y1="54" x2="47" y2="70" stroke="#60a5fa" stroke-width="1.5"/>
      <text x="23" y="82" fill="#fca5a5" font-size="6">R</text><text x="31" y="83" fill="#e2e8f0" font-size="5.5">-</text><text x="39" y="82" fill="#86efac" font-size="6">G</text>
    </g>
    ${axialResReal(50, 26, '#f97316', '#f97316', '#92400e', '2× 330 Ω')}`;
  }

  const elcoReal = v => `<line x1="48" y1="54" x2="48" y2="76" stroke="#cbd5e1" stroke-width="2.2"/><line x1="72" y1="54" x2="72" y2="76" stroke="#cbd5e1" stroke-width="2.2"/>
      <rect x="38" y="14" width="44" height="42" rx="6" fill="#0f172a" stroke="#60a5fa" stroke-width="1.3"/>
      <rect x="66" y="14" width="10" height="42" fill="#cbd5e1"/><text x="71" y="40" text-anchor="middle" fill="#0f172a" font-size="11" font-weight="700">−</text>
      <text x="52" y="38" text-anchor="middle" fill="#e2e8f0" font-size="8.5" font-weight="700">${v}</text>`;

  // EBYTE E32 LoRa module: 7 pins on the left, gold antenna plug on the right
  function e32Real() {
    return `<rect x="14" y="22" width="76" height="42" rx="2.5" fill="#17468f" stroke="#5b8ad6" stroke-width="1"/>
      ${hdr(19, 26.5, 7, 0, 5.5, 1.5)}${['M0', 'M1', 'RXD', 'TXD', 'AUX', 'VCC', 'GND'].map((n, i) => `<text x="23" y="${28.2 + i * 5.5}" fill="#fff" font-size="4.3" font-family="ui-monospace,monospace">${n}</text>`).join('')}
      <rect x="36" y="26" width="48" height="34" rx="1.5" fill="#c3c8cf" stroke="#747b86" stroke-width="0.8"/>
      <text x="60" y="41" text-anchor="middle" fill="#23272e" font-size="6.6" font-weight="700">E32-900T20D</text><text x="60" y="50" text-anchor="middle" fill="#3a414d" font-size="5">862–930 MHz</text>
      <rect x="88" y="36" width="6" height="14" fill="#d4ad52" stroke="#6c5220" stroke-width="0.7"/><rect x="94" y="38" width="15" height="10" fill="#d4ad52" stroke="#6c5220" stroke-width="0.7"/>
      ${[97, 100, 103, 106].map(x => `<line x1="${x}" y1="38" x2="${x}" y2="48" stroke="#8a6a28" stroke-width="0.8"/>`).join('')}`;
  }
  function smaAntReal() {
    return `<rect x="12" y="34" width="13" height="16" fill="#d4ad52" stroke="#6c5220" stroke-width="0.8"/><line x1="16" y1="34" x2="16" y2="50" stroke="#8a6a28"/><line x1="21" y1="34" x2="21" y2="50" stroke="#8a6a28"/>
      <rect x="25" y="35" width="13" height="14" rx="2" fill="#23252b" stroke="#64748b" stroke-width="0.8"/><path d="M38 36 L106 38.5 a3.5 3.5 0 0 1 0 7 L38 48 z" fill="#1b1d22" stroke="#64748b" stroke-width="0.8"/>
      <line x1="7" y1="42" x2="12" y2="42" stroke="#e2b94e" stroke-width="2"/><text x="64" y="26" text-anchor="middle" fill="#ffd27a" font-size="7.5" font-weight="700">868 / 915 MHz</text><text x="60" y="64" text-anchor="middle" fill="#9fb0c8" font-size="6.6">SMA male: pin in the middle</text>`;
  }
  const e32Sch = () => schBox('#0f281f', '#34d399', '#6ee7b7', 'E32 LoRa', ['M0 M1', 'RXD', 'TXD'], ['AUX', 'VCC 5V', 'GND'], 'AIR / RX / GROUND');
  const antSch = () => `<path d="M60 66 V30 M60 42 L44 20 M60 42 L76 20 M44 20 H76" fill="none" stroke="#f1ab15" stroke-width="2.2" stroke-linecap="round"/><text x="60" y="78" text-anchor="middle" fill="#9fb0c8" font-size="7.5">SMA MALE → E32</text>`;

  const REAL = {
    frame: () => `<path d="M28 18 L92 66" stroke="#f1ab15" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M92 18 L28 66" stroke="#f1ab15" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M28 66 L60 42 L92 66" fill="none" stroke="#6b7280" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M28 18 L60 42 L92 18" fill="none" stroke="#f1ab15" stroke-width="5.5" stroke-linecap="round"/>
      <rect x="44" y="28" width="32" height="28" rx="5" fill="#1c4a35" stroke="#e2b94e" stroke-width="1.4"/>
      <circle cx="28" cy="18" r="5" fill="#1e222b" stroke="#f1ab15" stroke-width="1.4"/><circle cx="92" cy="18" r="5" fill="#1e222b" stroke="#f1ab15" stroke-width="1.4"/>
      <circle cx="28" cy="66" r="5" fill="#1e222b" stroke="#9ca3af" stroke-width="1.4"/><circle cx="92" cy="66" r="5" fill="#1e222b" stroke="#9ca3af" stroke-width="1.4"/>`,

    motors: () => `<rect x="57" y="5" width="6" height="14" rx="1.5" fill="#d1d5db" stroke="#64748b" stroke-width="0.8"/>
      <polygon points="54,19 66,19 72,24 48,24" fill="#9ca3af"/>
      <rect x="38" y="24" width="44" height="20" rx="3" fill="#252932" stroke="#94a3b8" stroke-width="1.2"/>
      <rect x="42" y="34" width="36" height="10" fill="#b45309"/><path d="M46 34v10M52 34v10M58 34v10M64 34v10M70 34v10M76 34v10" stroke="#f59e0b" stroke-width="1.8"/>
      <rect x="36" y="45" width="48" height="8" rx="2" fill="#111318" stroke="#475569" stroke-width="1"/>
      <path d="M48 53 C46 66 36 72 32 76" fill="none" stroke="#f1ab15" stroke-width="2.2"/><path d="M60 53 V78" fill="none" stroke="#ef4444" stroke-width="2.2"/><path d="M72 53 C74 66 84 72 88 76" fill="none" stroke="#cbd5e1" stroke-width="2.2"/>
      <circle cx="32" cy="76" r="2.4" fill="#e2b94e"/><circle cx="60" cy="78" r="2.4" fill="#e2b94e"/><circle cx="88" cy="76" r="2.4" fill="#e2b94e"/>`,

    escs: () => `<line x1="6" y1="32" x2="28" y2="32" stroke="#ef4444" stroke-width="3.5"/><line x1="6" y1="50" x2="28" y2="50" stroke="#94a3b8" stroke-width="3.5"/>
      <rect x="28" y="22" width="60" height="40" rx="4" fill="#1e40af" stroke="#60a5fa" stroke-width="1.4"/>
      <text x="58" y="46" text-anchor="middle" fill="#fde047" font-size="13" font-weight="700" font-family="Rajdhani,sans-serif">30A ESC</text>
      <path d="M88 28 H110 M88 38 H110 M88 48 H110" stroke="#f1ab15" stroke-width="2.5"/>
      <path d="M88 57 H106 M88 60 H106 M88 63 H106" stroke="#fb923c" stroke-width="1.4"/>
      <rect x="106" y="55" width="9" height="10" rx="1" fill="#18181b" stroke="#9ca3af" stroke-width="0.8"/>`,

    props: () => `<path d="M12 22 C28 10 48 22 60 27 C72 32 92 44 108 32 C94 20 72 28 60 27 C48 26 28 34 12 22 Z" fill="#f1ab15" stroke="#fff3c4" stroke-width="0.8"/>
      <circle cx="60" cy="27" r="4.5" fill="#1e222a" stroke="#e2e8f0" stroke-width="1"/>
      <path d="M12 60 C28 72 48 60 60 55 C72 50 92 38 108 50 C94 62 72 54 60 55 C48 56 28 48 12 60 Z" fill="#475569" stroke="#cbd5e1" stroke-width="0.8"/>
      <circle cx="60" cy="55" r="4.5" fill="#1e222a" stroke="#e2e8f0" stroke-width="1"/>
      <text x="16" y="15" fill="#fde047" font-size="7.5" font-weight="700">CW</text><text x="16" y="77" fill="#cbd5e1" font-size="7.5" font-weight="700">CCW</text>`,

    lipo3s: () => `<rect x="16" y="18" width="66" height="48" rx="5" fill="#eab308" stroke="#fef08a" stroke-width="1.2"/>
      <rect x="16" y="34" width="66" height="16" fill="#18181b"/>
      <text x="49" y="45" text-anchor="middle" fill="#fde047" font-size="9" font-weight="700">3S 11.1V</text>
      <path d="M82 28 C94 28 96 24 102 24" stroke="#ef4444" stroke-width="3.2" fill="none"/>
      <path d="M82 36 C94 36 96 32 102 32" stroke="#cbd5e1" stroke-width="3.2" fill="none"/>
      <rect x="100" y="21" width="14" height="14" rx="2" fill="#facc15" stroke="#854d0e" stroke-width="1"/>
      <path d="M82 54 H100" stroke="#9ca3af" stroke-width="1.5" stroke-dasharray="2 1"/>
      <rect x="100" y="48" width="11" height="12" rx="1" fill="#f8fafc" stroke="#64748b" stroke-width="0.8"/>`,

    xt60: () => `<rect x="14" y="24" width="38" height="36" rx="4" fill="#eab308" stroke="#fef08a" stroke-width="1"/>
      <circle cx="42" cy="34" r="4" fill="#d97706" stroke="#18181b" stroke-width="1"/><circle cx="42" cy="50" r="4" fill="#d97706" stroke="#18181b" stroke-width="1"/>
      <rect x="66" y="24" width="38" height="36" rx="4" fill="#eab308" stroke="#fef08a" stroke-width="1"/>
      <rect x="57" y="31" width="11" height="6" rx="1.5" fill="#f59e0b"/><rect x="57" y="47" width="11" height="6" rx="1.5" fill="#f59e0b"/>
      <text x="33" y="45" text-anchor="middle" fill="#18181b" font-size="8" font-weight="700">+</text><text x="85" y="45" text-anchor="middle" fill="#18181b" font-size="8" font-weight="700">XT60</text>`,

    pm: () => `<line x1="6" y1="32" x2="26" y2="32" stroke="#ef4444" stroke-width="3.5"/><line x1="6" y1="44" x2="26" y2="44" stroke="#94a3b8" stroke-width="3.5"/>
      <rect x="26" y="20" width="54" height="36" rx="4" fill="#1e222b" stroke="#f87171" stroke-width="1.4"/>
      <text x="53" y="36" text-anchor="middle" fill="#fca5a5" font-size="7.5" font-weight="700">POWER MOD</text>
      <text x="53" y="47" text-anchor="middle" fill="#cbd5e1" font-size="6.5">5V + SENSE</text>
      <line x1="80" y1="30" x2="104" y2="30" stroke="#ef4444" stroke-width="3.5"/><line x1="80" y1="42" x2="104" y2="42" stroke="#94a3b8" stroke-width="3.5"/>
      <path d="M53 56 V69 H104" fill="none" stroke="#e86bd0" stroke-width="2"/>`,

    charger: () => `<rect x="18" y="16" width="84" height="52" rx="6" fill="#1e293b" stroke="#60a5fa" stroke-width="1.4"/>
      <rect x="26" y="24" width="38" height="18" rx="2" fill="#0f172a" stroke="#334155"/><text x="45" y="36" text-anchor="middle" fill="#38bdf8" font-size="8" font-family="ui-monospace,monospace">12.6V B3</text>
      <circle cx="78" cy="30" r="3" fill="#22c55e"/><circle cx="88" cy="30" r="3" fill="#ef4444"/>
      <rect x="30" y="50" width="22" height="10" rx="1" fill="#f8fafc"/><rect x="64" y="50" width="26" height="10" rx="1" fill="#f8fafc"/>
      <text x="41" y="58" text-anchor="middle" fill="#111" font-size="6.5" font-weight="700">2S</text><text x="77" y="58" text-anchor="middle" fill="#111" font-size="6.5" font-weight="700">3S BAL</text>`,

    lipobag: () => `<rect x="22" y="16" width="76" height="54" rx="4" fill="#94a3b8" stroke="#e2e8f0" stroke-width="1.2"/>
      <path d="M22 28 L60 40 L98 28" fill="#64748b" stroke="#cbd5e1" stroke-width="1"/>
      <rect x="44" y="45" width="32" height="14" rx="2" fill="#facc15" stroke="#713f12"/><text x="60" y="55" text-anchor="middle" fill="#111" font-size="7" font-weight="700">SAFE BAG</text>`,

    'fc-esp': esp32Real,
    'tx-esp': esp32Real,

    mpu: () => `<rect x="24" y="16" width="72" height="52" rx="3" fill="#1e4fa3" stroke="#93c5fd" stroke-width="1.2"/>
      ${hdr(31, 22, 8, 8.2, 0, 1.5)}
      <rect x="52" y="34" width="16" height="16" rx="1.5" fill="#111318" stroke="#64748b" stroke-width="0.8"/>
      <circle cx="34" cy="48" r="2.2" fill="#22c55e"/>
      <path d="M84 56 V36 M81 40 L84 36 L87 40 M74 56 H92 M88 53 L92 56 L88 59" stroke="#f8fafc" stroke-width="1.3" fill="none"/>
      <text x="84" y="33" text-anchor="middle" fill="#fff" font-size="6" font-weight="700">X</text><text x="95" y="58" fill="#fff" font-size="6" font-weight="700">Y</text>
      <text x="60" y="61" text-anchor="middle" fill="#dbeafe" font-size="6.5" font-weight="700">GY-521 MPU-6050</text>`,

    'r-ppm': () => `${axialResReal(15, 8, '#78350f', '#111', '#dc2626', 'R1: 1 kΩ')}${axialResReal(15, 43, '#dc2626', '#111', '#dc2626', 'R2: 2 kΩ = 2 × 1k')}`,

    perf: () => `<rect x="14" y="16" width="54" height="52" rx="2" fill="#1f5132" stroke="#6ee7b7" stroke-width="1.2"/>
      ${hdr(20, 22, 7, 7, 0, 1)}${hdr(20, 30, 7, 7, 0, 1)}${hdr(20, 38, 7, 7, 0, 1)}${hdr(20, 46, 7, 7, 0, 1)}${hdr(20, 54, 7, 7, 0, 1)}
      <rect x="76" y="16" width="12" height="52" rx="1" fill="#111318" stroke="#64748b"/>
      <path d="M94 20 V64 M100 20 V64 M106 20 V64" stroke="#f59e0b" stroke-width="2.2"/>`,

    foam: () => `<polygon points="20,44 60,24 100,38 60,58" fill="#64748b" stroke="#cbd5e1" stroke-width="1"/>
      <polygon points="20,52 60,32 100,46 60,66" fill="#475569" stroke="#94a3b8" stroke-width="1"/>
      <polygon points="20,44 20,52 60,66 60,58" fill="#334155"/><polygon points="60,58 60,66 100,46 100,38" fill="#475569"/>`,

    baro: () => `<rect x="30" y="18" width="60" height="48" rx="3" fill="#5b21b6" stroke="#c4b5fd" stroke-width="1.3"/>
      ${hdr(38, 24, 6, 8.8, 0, 1.4)}
      <rect x="52" y="36" width="16" height="14" rx="1.5" fill="#cbd5e1" stroke="#475569" stroke-width="0.8"/><circle cx="60" cy="43" r="1.5" fill="#0f172a"/>
      <text x="60" y="60" text-anchor="middle" fill="#ede9fe" font-size="6.5" font-weight="700">GY-BMP280</text>`,

    'baro-foam': () => `<rect x="30" y="20" width="60" height="44" rx="6" fill="#374151" stroke="#9ca3af" stroke-width="1.2" stroke-dasharray="3 2"/>
      <circle cx="44" cy="34" r="2" fill="#1f2937"/><circle cx="58" cy="30" r="2.2" fill="#1f2937"/><circle cx="74" cy="38" r="1.8" fill="#1f2937"/>
      <circle cx="50" cy="48" r="2.2" fill="#1f2937"/><circle cx="68" cy="52" r="2.4" fill="#1f2937"/><circle cx="40" cy="54" r="1.6" fill="#1f2937"/>`,

    gps: () => `<ellipse cx="60" cy="24" rx="30" ry="12" fill="#1e222b" stroke="#a78bfa" stroke-width="1.4"/>
      <ellipse cx="60" cy="21" rx="22" ry="7" fill="#2d3340"/><text x="60" y="24" text-anchor="middle" fill="#fde047" font-size="6.5" font-weight="700">▲ GPS M8N</text>
      <rect x="57" y="34" width="6" height="32" fill="#94a3b8" stroke="#475569" stroke-width="0.8"/>
      <rect x="44" y="66" width="32" height="8" rx="2" fill="#18181b" stroke="#64748b"/>`,

    'r-batt': () => `${axialResReal(15, 8, '#f97316', '#f97316', '#f97316', 'R3: 33 kΩ')}${axialResReal(15, 43, '#78350f', '#111', '#f97316', 'R4: 10 kΩ')}`,

    'r-batt-cap': () => `<line x1="50" y1="48" x2="50" y2="74" stroke="#cbd5e1" stroke-width="2"/><line x1="70" y1="48" x2="70" y2="74" stroke="#cbd5e1" stroke-width="2"/>
      <circle cx="60" cy="34" r="19" fill="#d97706" stroke="#fde68a" stroke-width="1.2"/>
      <text x="60" y="37" text-anchor="middle" fill="#18181b" font-size="11" font-weight="700" font-family="ui-monospace,monospace">104</text>
      <text x="60" y="68" text-anchor="middle" fill="#fde68a" font-size="7.5" font-family="ui-monospace,monospace">100 nF</text>`,

    'tx-cap-batt': () => REAL['r-batt-cap'](),
    'r-esc-pd': () => `${axialResReal(15, 16, '#78350f', '#111', '#f97316', '10 kΩ ×4 (pull-downs)')}`,
    'fc-buzz': () => buzzReal('+'),
    'rx-alarm': () => buzzReal('+'),
    'tx-buzz': () => buzzReal('+'),
    'fc-led': rgbLedReal,
    'rx-led': rgbLedReal,
    'tx-led': rgbLedReal,
    'fc-oled': () => oledReal('READY 12.4V', 'RX ok  baro ok'),
    'tx-finger': () => `<rect x="24" y="14" width="72" height="56" rx="6" fill="#1b1d22" stroke="#4b5058"/><rect x="40" y="22" width="40" height="40" rx="5" fill="#0c1a2b" stroke="#6b7280"/>
      <g fill="none" stroke="#f1ab15" stroke-width="1.8" stroke-linecap="round"><path d="M60 40v7"/><path d="M55 49v-8a5 5 0 0 1 10 0v6"/><path d="M50 46v-5a10 10 0 0 1 20 0v7"/><path d="M47 36a15 15 0 0 1 26 0"/><path d="M61 55c3-1 4-3 4-5"/></g>
      <path d="M96 30h14M96 37h14M96 44h14M96 51h14" stroke="#d6d9de" stroke-width="2.4" stroke-linecap="round"/>`,
    'tx-tag': () => `<rect x="14" y="16" width="70" height="52" rx="3" fill="#1c4fae" stroke="#4d86ea"/>
      <g fill="none" stroke="#c9a85a" stroke-width="1.5"><rect x="38" y="21" width="41" height="42" rx="2"/><rect x="42" y="25" width="33" height="34" rx="2"/><rect x="46" y="29" width="25" height="26" rx="2"/></g>
      <rect x="25" y="37" width="9" height="9" fill="#0d0f13"/><g fill="#f1ab15">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<circle cx="19" cy="${21 + i * 6}" r="1.7"/>`).join('')}</g>
      <circle cx="101" cy="42" r="12" fill="#2f6fde"/><circle cx="101" cy="42" r="6" fill="#15346b"/><circle cx="101" cy="26" r="4" fill="none" stroke="#d6d9de" stroke-width="2"/>`,
    'tx-oled': () => oledReal('ARMED  TX 99%', 'quad 12.4V  8s'),

    nano: () => `<rect x="16" y="20" width="88" height="44" rx="3" fill="#154c94" stroke="#60a5fa" stroke-width="1.3"/>
      ${hdr(23, 24.5, 15, 5.2, 0, 1.3)}${hdr(23, 59.5, 15, 5.2, 0, 1.3)}
      <polygon points="56,31 67,42 56,53 45,42" fill="#111318" stroke="#64748b" stroke-width="0.8"/>
      <rect x="86" y="33" width="20" height="18" rx="1.5" fill="#cbd5e1" stroke="#64748b" stroke-width="0.8"/>
      <rect x="33" y="38" width="7" height="8" rx="1" fill="#e2e8f0"/><circle cx="76" cy="36" r="1.8" fill="#22c55e"/><circle cx="76" cy="48" r="1.8" fill="#ef4444"/>`,

    'rx-nrf': () => `<rect x="20" y="18" width="80" height="48" rx="3" fill="#113c2b" stroke="#34d399" stroke-width="1.3"/>
      <path d="M26 26 h12 v6 h-8 v8 h8 v6 h-12" fill="none" stroke="#e2b94e" stroke-width="1.5"/>
      <rect x="48" y="32" width="16" height="16" rx="1.5" fill="#111318" stroke="#64748b"/>
      <rect x="78" y="28" width="14" height="28" fill="#18181b" stroke="#e2b94e" stroke-width="0.8"/>${hdr(82, 33, 4, 0, 6, 1.3)}${hdr(88, 33, 4, 0, 6, 1.3)}`,

    'tx-nrf': () => `<rect x="16" y="24" width="52" height="38" rx="3" fill="#113c2b" stroke="#34d399" stroke-width="1.3"/>
      <rect x="28" y="31" width="24" height="24" rx="2" fill="#cbd5e1" stroke="#64748b"/>
      <rect x="68" y="38" width="11" height="10" fill="#eab308" stroke="#713f12" stroke-width="0.8"/>
      <rect x="79" y="14" width="8" height="40" rx="3" fill="#18181b" stroke="#94a3b8" stroke-width="1"/>`,

    'rx-adp': () => `<rect x="14" y="14" width="92" height="56" rx="3" fill="#181a20" stroke="#94a3b8" stroke-width="1.3"/>
      <rect x="80" y="24" width="20" height="36" rx="1.5" fill="#090a0d" stroke="#64748b"/>${hdr(85.5, 29, 4, 0, 8.6, 1.8)}${hdr(94.5, 29, 4, 0, 8.6, 1.8)}
      ${hdr(70, 21, 6, 0, 7.6, 1.8)}<g fill="#cbd5e1" font-size="5" text-anchor="end">${['CE', 'CSN', 'SCK', 'MO', 'MI', 'IRQ'].map((t, i) => `<text x="66" y="${23 + i * 7.6}">${t}</text>`).join('')}</g>
      <rect x="20" y="28" width="26" height="14" fill="#111" stroke="#64748b"/><text x="33" y="37" text-anchor="middle" fill="#cbd5e1" font-size="5">3.3 V REG</text>
      ${hdr(24, 61, 2, 12, 0, 2)}<text x="30" y="53" text-anchor="middle" fill="#ffd27a" font-size="5">VCC  GND</text>`,

    'tx-adp': () => `${REAL['rx-adp']()}`,
    'tx-cap': () => `${REAL['rx-cap']()}`,

    'rx-cap': () => elcoReal('100µF'),

    shifter: () => `<rect x="30" y="18" width="60" height="48" rx="3" fill="#1e4fa3" stroke="#60a5fa" stroke-width="1.2"/>
      ${hdr(38, 23, 6, 8.8, 0, 1.3)}${hdr(38, 61, 6, 8.8, 0, 1.3)}
      <rect x="44" y="36" width="8" height="10" fill="#111"/><rect x="68" y="36" width="8" height="10" fill="#111"/>
      <text x="60" y="45" text-anchor="middle" fill="#dbeafe" font-size="6" font-weight="700">3.3↔5V</text>`,

    sticks: () => `<rect x="28" y="24" width="56" height="44" rx="4" fill="#153c28" stroke="#34d399" stroke-width="1.2"/>
      <circle cx="56" cy="46" r="17" fill="#111318" stroke="#9ca3af" stroke-width="1.2"/><circle cx="56" cy="46" r="10" fill="#272b36" stroke="#f1ab15" stroke-width="1.2"/>
      <rect x="19" y="34" width="9" height="22" rx="1.5" fill="#2563eb"/><rect x="44" y="15" width="22" height="9" rx="1.5" fill="#2563eb"/>
      ${hdr(89, 28, 5, 0, 8.5, 1.6)}`,

    switches: () => `<rect x="38" y="8" width="44" height="50" rx="4" fill="#18181b" stroke="#94a3b8" stroke-width="1.3"/><rect x="44" y="13" width="32" height="40" rx="2" fill="#dc2626" stroke="#fca5a5" stroke-width=".8"/><path d="M44 33 H76" stroke="#7f1d1d"/><circle cx="60" cy="23" r="4" fill="none" stroke="#fff" stroke-width="1.6"/><path d="M60 39 V48" stroke="#fff" stroke-width="1.8"/><path d="M50 58 V74 M70 58 V74" stroke="#cbd5e1" stroke-width="3"/><text x="60" y="82" text-anchor="middle" fill="#ffd27a" font-size="6.5">KCD11 · 2 pins</text>`,

    switches3: () => `<rect x="36" y="32" width="48" height="24" rx="2" fill="#155e75" stroke="#38bdf8" stroke-width="1.2"/>
      <rect x="51" y="20" width="18" height="12" fill="#94a3b8" stroke="#475569"/><path d="M60 20 V4" stroke="#e2e8f0" stroke-width="4" stroke-linecap="round"/>
      ${hdr(44, 62, 3, 16, 0, 2.6)}<g opacity=".35">${hdr(44, 70, 3, 16, 0, 2.6)}</g><text x="60" y="82" text-anchor="middle" fill="#ffd27a" font-size="6.5">use one row of 3</text>`,

    'pwr-sw': () => REAL.switches(),

    'tx-aa': () => `<rect x="20" y="16" width="76" height="54" rx="4" fill="#181c26" stroke="#94a3b8" stroke-width="1.3"/>
      ${[25, 42, 59, 76].map(x => `<rect x="${x}" y="22" width="13" height="42" rx="2" fill="#d97706" stroke="#fde047" stroke-width="0.9"/><rect x="${x}" y="22" width="13" height="11" rx="1.5" fill="#1e293b"/><rect x="${x + 4}" y="19" width="5" height="3" fill="#e2e8f0"/>`).join('')}
      <path d="M96 34 H110" stroke="#ef4444" stroke-width="2"/><path d="M96 46 H110" stroke="#94a3b8" stroke-width="2"/>
      <text x="58" y="79" text-anchor="middle" fill="#fde047" font-size="7" font-weight="700">4 × AA (4.8–6V)</text>`,

    lipo1s: () => `<rect x="26" y="14" width="58" height="58" rx="4" fill="#cbd5e1" stroke="#f8fafc" stroke-width="1.2"/>
      <rect x="26" y="14" width="58" height="12" rx="2" fill="#d97706" opacity="0.85"/>
      <text x="55" y="46" text-anchor="middle" fill="#0f172a" font-size="8.5" font-weight="700">1S 3.7V</text>
      <text x="55" y="57" text-anchor="middle" fill="#334155" font-size="7" font-weight="700">1200 mAh</text>
      <path d="M84 22 H102" stroke="#ef4444" stroke-width="2"/><path d="M84 28 H102" stroke="#1e293b" stroke-width="2"/>
      <rect x="100" y="18" width="9" height="14" rx="1" fill="#f8fafc" stroke="#64748b"/>`,

    tp4056: () => `<rect x="22" y="20" width="76" height="44" rx="3" fill="#154c94" stroke="#60a5fa" stroke-width="1.3"/>
      <rect x="16" y="31" width="14" height="22" rx="1.5" fill="#cbd5e1" stroke="#64748b"/>
      <rect x="44" y="34" width="12" height="14" rx="1" fill="#111"/><rect x="64" y="34" width="10" height="14" rx="1" fill="#111"/>
      <circle cx="88" cy="28" r="2.2" fill="#ef4444"/><circle cx="88" cy="56" r="2.2" fill="#38bdf8"/>
      <text x="58" y="60" text-anchor="middle" fill="#dbeafe" font-size="6.5" font-weight="700">TP4056 PROTECT</text>`,

    ldo: () => `<rect x="42" y="12" width="36" height="16" rx="2" fill="#cbd5e1" stroke="#64748b"/><circle cx="60" cy="19" r="4" fill="#0f172a"/>
      <rect x="40" y="28" width="40" height="26" rx="2" fill="#111318" stroke="#f87171" stroke-width="1.2"/>
      <text x="60" y="44" text-anchor="middle" fill="#fca5a5" font-size="8" font-weight="700">3.3V LDO</text>
      <line x1="48" y1="54" x2="48" y2="75" stroke="#cbd5e1" stroke-width="2.4"/><line x1="60" y1="54" x2="60" y2="75" stroke="#cbd5e1" stroke-width="2.4"/><line x1="72" y1="54" x2="72" y2="75" stroke="#cbd5e1" stroke-width="2.4"/>`,

    'r-tx': () => `${axialResReal(10, 4, '#78350f', '#111', '#eab308', '220k + 100k')}
      <circle cx="60" cy="61" r="11" fill="#d97706" stroke="#fde68a" stroke-width="1"/><text x="60" y="64" text-anchor="middle" fill="#111" font-size="7.5" font-weight="700">104</text>`,

    case: () => `<rect x="18" y="14" width="84" height="56" rx="10" fill="#272b35" stroke="#94a3b8" stroke-width="1.4"/>
      <circle cx="42" cy="44" r="12" fill="#14171f" stroke="#475569"/><circle cx="78" cy="44" r="12" fill="#14171f" stroke="#475569"/>
      <rect x="52" y="22" width="16" height="9" rx="1.5" fill="#0ea5e9" opacity="0.6"/>`,

    iron: () => `<line x1="16" y1="68" x2="54" y2="38" stroke="#f59e0b" stroke-width="8" stroke-linecap="round"/>
      <line x1="54" y1="38" x2="88" y2="12" stroke="#cbd5e1" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="92" cy="54" r="14" fill="none" stroke="#94a3b8" stroke-width="3"/><circle cx="92" cy="54" r="7" fill="#1e293b"/>`,

    meter: () => `<rect x="34" y="10" width="52" height="64" rx="6" fill="#eab308" stroke="#fef08a" stroke-width="1.2"/>
      <rect x="41" y="16" width="38" height="16" rx="2" fill="#cbd5e1"/><text x="60" y="27" text-anchor="middle" fill="#0f172a" font-size="8.5" font-weight="700" font-family="ui-monospace,monospace">12.60</text>
      <circle cx="60" cy="48" r="11" fill="#1e293b" stroke="#475569"/><line x1="60" y1="48" x2="67" y2="41" stroke="#f8fafc" stroke-width="2"/>`,

    shrink: () => `<rect x="18" y="20" width="54" height="10" rx="3" fill="#ef4444"/><rect x="18" y="36" width="54" height="10" rx="3" fill="#111318" stroke="#64748b"/>
      <rect x="18" y="52" width="54" height="10" rx="3" fill="#eab308"/><rect x="86" y="16" width="6" height="52" rx="3" fill="#e2e8f0"/><rect x="96" y="16" width="6" height="52" rx="3" fill="#22c55e"/>`,

    usb: () => `<rect x="16" y="28" width="24" height="18" rx="2" fill="#cbd5e1" stroke="#64748b"/><rect x="40" y="31" width="12" height="12" fill="#334155"/>
      <path d="M52 37 C72 37 64 56 84 56" fill="none" stroke="#e2e8f0" stroke-width="4" stroke-linecap="round"/>
      <rect x="84" y="48" width="18" height="16" rx="2" fill="#334155"/><rect x="102" y="51" width="8" height="10" rx="1" fill="#cbd5e1"/>`,

    pc: () => `<rect x="22" y="16" width="76" height="44" rx="3" fill="#0f172a" stroke="#60a5fa" stroke-width="1.3"/>
      <text x="60" y="34" text-anchor="middle" fill="#38bdf8" font-size="7.5" font-family="ui-monospace,monospace">pio run -e rx_ppm</text>
      <text x="60" y="46" text-anchor="middle" fill="#4ade80" font-size="7">[SUCCESS]</text>
      <polygon points="14,62 106,62 112,70 8,70" fill="#64748b"/>`,
    'pc-rx': () => `<rect x="22" y="16" width="76" height="44" rx="3" fill="#0f172a" stroke="#60a5fa" stroke-width="1.3"/>
      <text x="60" y="34" text-anchor="middle" fill="#38bdf8" font-size="7.5" font-family="ui-monospace,monospace">pio run -e rx_ppm</text>
      <text x="60" y="46" text-anchor="middle" fill="#4ade80" font-size="7">[SUCCESS] PPM</text>
      <polygon points="14,62 106,62 112,70 8,70" fill="#64748b"/>`,
    foamboard: () => `<path d="M16 42 L60 22 L104 42 L60 54 Z" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.2"/>
      <rect x="44" y="40" width="32" height="24" rx="2" fill="#cbd5e1" stroke="#475569"/>
      <line x1="28" y1="38" x2="45" y2="54" stroke="#64748b" stroke-width="2"/><line x1="92" y1="38" x2="75" y2="54" stroke="#64748b" stroke-width="2"/>
      <line x1="18" y1="42" x2="102" y2="42" stroke="#f1ab15" stroke-width="2.2"/>`,
    motor2814: () => `<rect x="34" y="24" width="42" height="36" rx="4" fill="#1e2430" stroke="#94a3b8" stroke-width="1.2"/>
      <rect x="44" y="24" width="14" height="36" fill="#b45309"/><path d="M44 30h14M44 36h14M44 42h14M44 48h14" stroke="#f59e0b" stroke-width="1.6"/>
      <rect x="76" y="37" width="18" height="10" rx="2" fill="#d1d5db"/><polygon points="26,22 34,26 34,58 26,62" fill="#64748b"/>
      <path d="M30 56 C22 66 16 70 12 72" stroke="#f1ab15" stroke-width="2.2" fill="none"/><path d="M30 60 C22 72 16 74 12 76" stroke="#ef4444" stroke-width="2.2" fill="none"/>`,
    'esc-bec': () => `<line x1="6" y1="32" x2="28" y2="32" stroke="#ef4444" stroke-width="3.5"/><line x1="6" y1="50" x2="28" y2="50" stroke="#94a3b8" stroke-width="3.5"/>
      <rect x="28" y="20" width="60" height="42" rx="4" fill="#1e40af" stroke="#60a5fa" stroke-width="1.4"/>
      <text x="58" y="38" text-anchor="middle" fill="#fde047" font-size="11" font-weight="700" font-family="Rajdhani,sans-serif">30A + BEC</text>
      <text x="58" y="51" text-anchor="middle" fill="#86efac" font-size="7.5" font-weight="700">5V OUT ON</text>
      <path d="M88 28 H110 M88 38 H110 M88 48 H110" stroke="#f1ab15" stroke-width="2.5"/>
      <path d="M88 57 H108" stroke="#ef4444" stroke-width="2"/><path d="M88 60 H108" stroke="#f1ab15" stroke-width="1.5"/>`,
    'prop-plane': () => `<polygon points="56,14 78,36 78,48 56,70" fill="#eab308" stroke="#fef08a" stroke-width="1"/>
      <path d="M52 10 C42 26 42 58 52 74 C60 58 60 26 52 10 Z" fill="#334155" stroke="#cbd5e1" stroke-width="1"/>
      <circle cx="52" cy="42" r="5" fill="#d1d5db"/><text x="26" y="45" fill="#fde047" font-size="8" font-weight="700">9×6</text>`,
    servos: () => `<rect x="34" y="22" width="44" height="38" rx="3" fill="#2563eb" stroke="#93c5fd" stroke-width="1.3"/>
      <rect x="26" y="34" width="60" height="6" rx="1" fill="#1d4ed8"/>
      <rect x="58" y="12" width="14" height="10" rx="2" fill="#e2e8f0"/><rect x="64" y="6" width="6" height="14" rx="2" fill="#f8fafc" stroke="#94a3b8"/>
      <path d="M36 60 V76 M44 60 V76 M52 60 V76" stroke="#f59e0b" stroke-width="2.2"/><text x="64" y="75" fill="#fde047" font-size="8" font-weight="700">×4 9g</text>`,
    'aileron-y': () => `<path d="M16 42 H54 L86 24 M54 42 L86 60" fill="none" stroke="#f59e0b" stroke-width="3" stroke-linecap="round"/>
      <rect x="10" y="36" width="10" height="12" rx="1" fill="#181b22" stroke="#cbd5e1"/><rect x="86" y="18" width="10" height="12" rx="1" fill="#181b22" stroke="#cbd5e1"/><rect x="86" y="54" width="10" height="12" rx="1" fill="#181b22" stroke="#cbd5e1"/>
      <text x="54" y="74" text-anchor="middle" fill="#7dd3fc" font-size="7.5" font-weight="700">Y-LEAD GPIO 25</text>`,
    pushrods: () => `<polygon points="18,62 42,62 34,34 26,34" fill="#f8fafc" stroke="#64748b"/>
      <circle cx="30" cy="40" r="2" fill="#0f172a"/><line x1="30" y1="40" x2="104" y2="28" stroke="#cbd5e1" stroke-width="2.2"/>
      <path d="M98 20 L106 28 L98 36" fill="none" stroke="#f1ab15" stroke-width="2"/>`,
    'gear-tri': () => `<path d="M22 36 H54 L76 62 M54 36 L34 62" fill="none" stroke="#cbd5e1" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="34" cy="64" r="10" fill="#18181b" stroke="#94a3b8" stroke-width="2"/><circle cx="78" cy="64" r="10" fill="#18181b" stroke="#94a3b8" stroke-width="2"/>
      <path d="M88 30 V58" stroke="#cbd5e1" stroke-width="2.5"/><circle cx="88" cy="63" r="8" fill="#18181b" stroke="#f1ab15" stroke-width="1.8"/>`,
    lipo2200: () => `<rect x="16" y="18" width="66" height="48" rx="5" fill="#eab308" stroke="#fef08a" stroke-width="1.2"/>
      <rect x="16" y="34" width="66" height="16" fill="#18181b"/>
      <text x="49" y="45" text-anchor="middle" fill="#fde047" font-size="8.5" font-weight="700">3S 2200</text>
      <path d="M82 28 H102" stroke="#ef4444" stroke-width="3"/><path d="M82 52 H102" stroke="#1e293b" stroke-width="3"/>
      <rect x="100" y="23" width="9" height="34" rx="2" fill="#f59e0b"/>`,
    'rx-c2': () => elcoReal('470µF'),
    'rx-d1': () => `<line x1="16" y1="42" x2="40" y2="42" stroke="#cbd5e1" stroke-width="2.4"/><rect x="40" y="31" width="40" height="22" rx="3" fill="#181b22" stroke="#94a3b8" stroke-width="1.2"/><rect x="43" y="32" width="7" height="20" fill="#cbd5e1"/><line x1="80" y1="42" x2="104" y2="42" stroke="#cbd5e1" stroke-width="2.4"/><text x="60" y="72" text-anchor="middle" fill="#7dd3fc" font-size="7.5" font-weight="700">SCHOTTKY D1</text>`,
    'tx-pd': () => `${axialResReal(15, 16, '#78350f', '#111', '#eab308', '100 kΩ ×4 (pull-downs)')}`,
    'tx-npn': () => `<g transform="translate(-28 0)"><path d="M42 44 V24 a18 14 0 0 1 36 0 V44 Z" fill="#181b22" stroke="#94a3b8" stroke-width="1.2"/><path d="M50 44 V68 M60 44 V68 M70 44 V68" stroke="#cbd5e1" stroke-width="2.2"/><text x="60" y="36" text-anchor="middle" fill="#fde047" font-size="7.5" font-weight="700">S8050</text><text x="50" y="78" text-anchor="middle" fill="#ffd27a" font-size="8">E</text><text x="60" y="78" text-anchor="middle" fill="#ffd27a" font-size="8">B</text><text x="70" y="78" text-anchor="middle" fill="#ffd27a" font-size="8">C</text></g><g transform="translate(50 22) scale(.74)">${axialResReal(0, 0, '#78350f', '#111', '#dc2626', '1 kΩ')}</g>`,
    'pfc-esp': () => REAL['fc-esp'](),
    'pfc-imu': () => REAL.mpu(),
    'pfc-res': () => REAL['r-ppm'](),
    'pfc-baro': () => REAL.baro(),
    'pfc-gps': () => REAL.gps(),
    // small parts that used to be missing
    'tx-ends': () => axialResReal(15, 22, '#eab308', '#8b3fc6', '#78350f', '470 Ω ×4 (GND ends)'),
    'tx-ends1k': () => axialResReal(15, 22, '#78350f', '#111', '#dc2626', '1 kΩ ×4 (3.3 V ends)'),
    'tx-cells': () => REAL['tx-aa'](),
    'rx-npn': () => REAL['tx-npn'](), 'fc-npn': () => REAL['tx-npn'](), 'pfc-npn': () => REAL['tx-npn'](),
    'pfc-led': rgbLedReal, 'pfc-batt': () => REAL['r-batt'](), 'pfc-battcap': () => REAL['r-batt-cap'](),
    'c-bec': () => REAL.pm(), 'c-servocap': () => elcoReal('470µF'),
    'hdr-male': () => `<rect x="10" y="36" width="100" height="10" rx="1" fill="#18181b" stroke="#64748b"/>${Array.from({ length: 12 }, (_, i) => `<path d="M${15 + i * 8.2} 16 V36 M${15 + i * 8.2} 46 V60" stroke="#e2b94e" stroke-width="2"/>`).join('')}<text x="60" y="76" text-anchor="middle" fill="#ffd27a" font-size="8">MALE · 2.54 mm</text>`,
    'hdr-female': () => `<rect x="10" y="20" width="100" height="28" rx="1.5" fill="#18181b" stroke="#64748b"/>${Array.from({ length: 12 }, (_, i) => `<rect x="${12.4 + i * 8.2}" y="24" width="5" height="5" fill="#050506" stroke="#e2b94e" stroke-width=".7"/><path d="M${15 + i * 8.2} 48 V60" stroke="#cbd5e1" stroke-width="1.8"/>`).join('')}<text x="60" y="76" text-anchor="middle" fill="#ffd27a" font-size="8">FEMALE · 2 × 15 pins</text>`,
    jumpers: () => `${['#ef4444', '#f1ab15', '#22c55e', '#e2e8f0'].map((c, i) => `<path d="M22 ${20 + i * 14} C50 ${10 + i * 14} 70 ${34 + i * 12} 98 ${20 + i * 14}" fill="none" stroke="${c}" stroke-width="2.6"/><rect x="8" y="${17 + i * 14}" width="15" height="6" rx="1" fill="#18181b" stroke="#64748b"/><rect x="97" y="${17 + i * 14}" width="15" height="6" rx="1" fill="#18181b" stroke="#64748b"/>`).join('')}`,
    breadboard: () => `<rect x="8" y="16" width="104" height="52" rx="3" fill="#e5e7eb" stroke="#94a3b8"/><path d="M12 21 H108" stroke="#ef4444"/><path d="M12 63 H108" stroke="#2563eb"/><rect x="10" y="40" width="100" height="4" fill="#cbd5e1"/>${[26, 31, 36, 48, 53, 58].map(y => Array.from({ length: 20 }, (_, i) => `<rect x="${13 + i * 4.9}" y="${y - 1}" width="1.8" height="1.8" fill="#374151"/>`).join('')).join('')}`,
    'rx-bind': () => `<rect x="42" y="18" width="36" height="30" rx="3" fill="#18181b" stroke="#94a3b8"/><path d="M53 48 V70 M67 48 V70" stroke="#e2b94e" stroke-width="3"/><text x="60" y="36" text-anchor="middle" fill="#ffd27a" font-size="8" font-weight="700">BIND</text>`,
    compass: () => `<rect x="30" y="16" width="60" height="52" rx="3" fill="#1e4fa3" stroke="#93c5fd" stroke-width="1.3"/>${hdr(38, 23, 5, 11, 0, 1.6)}<rect x="52" y="36" width="16" height="16" fill="#111318"/><text x="60" y="62" text-anchor="middle" fill="#dbeafe" font-size="6.5" font-weight="700">HMC5883L</text>`,
    exp: () => `<rect x="12" y="10" width="96" height="64" rx="3" fill="#17191f" stroke="#94a3b8"/><rect x="34" y="22" width="52" height="40" rx="2" fill="#0b0c0f" stroke="#64748b"/>${hdr(18, 16, 15, 6, 0, 1.3)}${hdr(18, 68, 15, 6, 0, 1.3)}<text x="60" y="45" text-anchor="middle" fill="#ffd27a" font-size="7.5" font-weight="700">30-PIN SOCKET</text>`,
    solder: () => `<circle cx="60" cy="42" r="28" fill="#94a3b8" stroke="#e2e8f0"/><circle cx="60" cy="42" r="20" fill="none" stroke="#cbd5e1" stroke-width="6" stroke-dasharray="2 1.4"/><circle cx="60" cy="42" r="8" fill="#18181b"/>`,
    flux: () => `<rect x="34" y="26" width="52" height="36" rx="6" fill="#c2410c" stroke="#fdba74"/><rect x="31" y="20" width="58" height="11" rx="4" fill="#94a3b8"/><text x="60" y="51" text-anchor="middle" fill="#fff" font-size="10" font-weight="700">FLUX</text>`,
    glue: () => `<path d="M22 24 H78 L98 32 L78 40 H54 L46 70 H30 L36 40 H22 Z" fill="#f1ab15" stroke="#fde68a"/><rect x="98" y="29" width="10" height="6" fill="#94a3b8"/><rect x="6" y="28" width="18" height="8" fill="#e2e8f0"/>`,
    'pfc-buzz': () => REAL['fc-buzz'](),
    // LoRa link
    'la-e32': e32Real, 'lg-e32': e32Real, 'lt-e32': e32Real, 'la-ant': smaAntReal, 'lg-ant': smaAntReal,
    'la-esp': esp32Real, 'lg-esp': esp32Real, 'lr-unit': e32Real, 'la-cap': () => elcoReal('100µF'), 'lg-cap': () => elcoReal('100µF'), 'la-tap': () => axialResReal(15, 28, '#7a4a21', '#111', '#c0392b', '1 kΩ'),
    'la-led': rgbLedReal, 'lg-led': rgbLedReal, 'lg-oled': () => oledReal('312 m  NE', 'age 1s  98%'), 'lg-buzz': () => buzzReal(), 'lr-buzz': () => buzzReal(), 'lg-npn': () => REAL['tx-npn'](), 'lr-npn': () => REAL['tx-npn'](), 'lt-tx': () => REAL.case(),
    // Q400 twin
    'q4-motors': () => REAL.motors(), 'q4-escs': () => REAL.escs(), 'q4-props': () => REAL.props(), 'q4-servos': () => REAL.servos(),
    'q4-ply': () => `<rect x="12" y="12" width="96" height="60" rx="2" fill="#c8a26a" stroke="#e7cfa3"/><path d="M12 26 C40 20 70 34 108 24 M12 44 C44 38 76 52 108 42 M12 60 C40 54 80 66 108 58" fill="none" stroke="#a37f49"/><rect x="24" y="24" width="30" height="30" fill="none" stroke="#17191d" stroke-dasharray="3 2"/><circle cx="39" cy="39" r="4" fill="none" stroke="#17191d"/><rect x="66" y="24" width="30" height="30" fill="none" stroke="#17191d" stroke-dasharray="3 2"/><circle cx="81" cy="39" r="4" fill="none" stroke="#17191d"/>`,
    'q4-spar': () => `<path d="M12 24 H108" stroke="#2b2f36" stroke-width="9" stroke-linecap="round"/><path d="M12 22 H108" stroke="#64748b" stroke-width="1.5"/><path d="M12 46 H66 M54 64 H108" stroke="#2b2f36" stroke-width="6.5" stroke-linecap="round"/><circle cx="108" cy="24" r="3" fill="#0b0c0f" stroke="#94a3b8"/>`,
    'q4-harness': () => `<rect x="10" y="32" width="18" height="20" rx="2" fill="#f1ab15" stroke="#fde68a"/><path d="M28 38 H58 L98 20 M58 38 L98 56" fill="none" stroke="#ef4444" stroke-width="4"/><path d="M28 46 H54 L94 28 M54 46 L94 64" fill="none" stroke="#0b0c0f" stroke-width="4"/>`,
    'q4-ylead': () => `<path d="M16 42 H54 L86 24 M54 42 L86 60" fill="none" stroke="#f59e0b" stroke-width="3" stroke-linecap="round"/><rect x="8" y="36" width="12" height="12" rx="1" fill="#181b22" stroke="#cbd5e1"/><rect x="86" y="18" width="12" height="12" rx="1" fill="#181b22" stroke="#cbd5e1"/><rect x="86" y="54" width="12" height="12" rx="1" fill="#181b22" stroke="#cbd5e1"/>`,
  };

  // ---------------- Schematic symbol + pinout helpers ----------------
  function schBox(bg, stroke, titleFill, title, lPins = [], rPins = [], foot = '') {
    const rows = Math.max(lPins.length, rPins.length, 1);
    const y0 = 26, step = rows > 4 ? 9.5 : 12;
    const h = Math.max(42, y0 + rows * step + (foot ? 6 : 2));
    const sy = h > 68 ? 68 / h : 1;
    const lp = lPins.map((p, i) => {
      const y = y0 + i * step;
      return `<line x1="8" y1="${y}" x2="22" y2="${y}" stroke="#cfd5e3" stroke-width="1.4"/><text x="25" y="${y + 2.5}" fill="#b9c3d4" font-size="7.2" font-family="ui-monospace,monospace">${p}</text>`;
    }).join('');
    const rp = rPins.map((p, i) => {
      const y = y0 + i * step;
      return `<line x1="98" y1="${y}" x2="112" y2="${y}" stroke="#cfd5e3" stroke-width="1.4"/><text x="95" y="${y + 2.5}" text-anchor="end" fill="#b9c3d4" font-size="7.2" font-family="ui-monospace,monospace">${p}</text>`;
    }).join('');
    return `<g transform="translate(0 ${((84 - h * sy) / 2).toFixed(1)}) scale(1 ${sy.toFixed(2)})">
      <rect x="22" y="4" width="76" height="${h}" rx="4" fill="${bg}" stroke="${stroke}" stroke-width="1.6"/>
      <text x="60" y="17" text-anchor="middle" fill="${titleFill}" font-size="8.2" font-weight="700" font-family="Rajdhani,sans-serif">${title}</text>
      ${lp}${rp}${foot ? `<text x="60" y="${h}" text-anchor="middle" fill="${stroke}" font-size="6.8">${foot}</text>` : ''}
    </g>`;
  }

  // Buzzer driver: pin -> 1k -> base, emitter to GND, collector to the buzzer's minus leg
  const npnSch = pin => schBox('#231e14', '#fbbf24', '#fde68a', 'NPN DRIVER', [`${pin}→1k→B`, 'E → GND'], ['C → BUZ −'], 'S8050 / 2N2222');

  function schRes(label, sub) {
    return `<line x1="14" y1="36" x2="34" y2="36" stroke="#fbbf24" stroke-width="1.8"/>
      <polyline points="34,36 39,26 47,46 55,26 63,46 71,26 79,46 84,36" fill="none" stroke="#fbbf24" stroke-width="1.8" stroke-linejoin="round"/>
      <line x1="84" y1="36" x2="106" y2="36" stroke="#fbbf24" stroke-width="1.8"/>
      <text x="60" y="18" text-anchor="middle" fill="#fde68a" font-size="10" font-weight="700" font-family="ui-monospace,monospace">${label}</text>
      <text x="60" y="64" text-anchor="middle" fill="#9fb0c8" font-size="7.5" font-family="ui-monospace,monospace">${sub}</text>`;
  }

  function schCap(label, polar, sub) {
    return `<line x1="16" y1="36" x2="54" y2="36" stroke="#fbbf24" stroke-width="1.8"/>
      <line x1="54" y1="22" x2="54" y2="50" stroke="#fbbf24" stroke-width="2.2"/>
      ${polar ? '<path d="M68 22 Q60 36 68 50" fill="none" stroke="#fbbf24" stroke-width="2.2"/><text x="44" y="25" fill="#fca5a5" font-size="10" font-weight="700">+</text>'
              : '<line x1="64" y1="22" x2="64" y2="50" stroke="#fbbf24" stroke-width="2.2"/>'}
      <line x1="${polar ? 64 : 64}" y1="36" x2="104" y2="36" stroke="#fbbf24" stroke-width="1.8"/>
      <text x="60" y="16" text-anchor="middle" fill="#fde68a" font-size="10" font-weight="700" font-family="ui-monospace,monospace">${label}</text>
      <text x="60" y="66" text-anchor="middle" fill="#9fb0c8" font-size="7.5" font-family="ui-monospace,monospace">${sub}</text>`;
  }

  const SCH = {
    frame: () => schBox('#261f10', '#f1ab15', '#ffd27a', 'PDB / FRAME', ['BAT+', 'BAT-'], ['1+..4+', '1-..4-'], 'F450 BOTTOM'),
    motors: () => `<circle cx="60" cy="40" r="22" fill="#261f10" stroke="#f1ab15" stroke-width="1.8"/>
      <text x="60" y="43" text-anchor="middle" fill="#ffd27a" font-size="11" font-weight="700">M1..4</text>
      <line x1="16" y1="28" x2="39" y2="28" stroke="#9ca3b4" stroke-width="2"/><line x1="16" y1="40" x2="38" y2="40" stroke="#9ca3b4" stroke-width="2"/><line x1="16" y1="52" x2="39" y2="52" stroke="#9ca3b4" stroke-width="2"/>
      <text x="14" y="26" fill="#cfd5e3" font-size="7">A</text><text x="14" y="38" fill="#cfd5e3" font-size="7">B</text><text x="14" y="50" fill="#cfd5e3" font-size="7">C</text>
      <text x="60" y="74" text-anchor="middle" fill="#ffd27a" font-size="7.5">1/3 CCW · 2/4 CW</text>`,
    escs: () => schBox('#261f10', '#f1ab15', '#ffd27a', 'ESC 30A', ['SIG', '5V (nc)', 'GND'], ['A', 'B', 'C'], 'GPIO 25/26/27/23'),
    props: () => `<circle cx="60" cy="40" r="22" fill="none" stroke="#f1ab15" stroke-width="1.5" stroke-dasharray="4 2"/>
      <path d="M40 34 A21 21 0 0 1 80 34" fill="none" stroke="#f1ab15" stroke-width="2"/><polygon points="80,34 74,30 76,38" fill="#f1ab15"/>
      <text x="60" y="45" text-anchor="middle" fill="#ffd27a" font-size="8.5" font-weight="700">10×4.5</text><text x="60" y="74" text-anchor="middle" fill="#9fb0c8" font-size="7.5">CW / CCW pairs</text>`,
    lipo3s: () => `<line x1="14" y1="40" x2="48" y2="40" stroke="#ef4444" stroke-width="2"/>
      <line x1="48" y1="22" x2="48" y2="58" stroke="#f87171" stroke-width="2.4"/><line x1="56" y1="30" x2="56" y2="50" stroke="#f87171" stroke-width="3.6"/>
      <line x1="64" y1="22" x2="64" y2="58" stroke="#f87171" stroke-width="2.4"/><line x1="72" y1="30" x2="72" y2="50" stroke="#cfd5e3" stroke-width="3.6"/>
      <line x1="72" y1="40" x2="106" y2="40" stroke="#cfd5e3" stroke-width="2"/>
      <text x="41" y="25" fill="#fca5a5" font-size="9">+</text><text x="79" y="25" fill="#cbd5e1" font-size="10">−</text>
      <text x="60" y="74" text-anchor="middle" fill="#fca5a5" font-size="8">3S 11.1V (12.6V)</text>`,
    xt60: () => schBox('#2b1714', '#f87171', '#fca5a5', 'XT60', ['+ IN', '− IN'], ['+ OUT', '− OUT']),
    pm: () => schBox('#2b1714', '#f87171', '#fca5a5', 'POWER MOD', ['BAT+', 'BAT−'], ['OUT+/−', '5V', 'GND']),
    charger: () => schBox('#2b1714', '#f87171', '#fca5a5', 'BALANCE CHG', ['AC/DC'], ['2S BAL', '3S BAL'], 'IMAX B3 / B6'),
    lipobag: () => schBox('#1e222b', '#94a3b8', '#e2e8f0', 'SAFETY BAG', ['3S'], ['CHARGE'], 'STORAGE + CHARGE'),
    'fc-esp': () => schBox('#12223a', '#4da3ff', '#84c5ff', 'ESP32 FC', ['34 PPM', '35 VBAT', '25..27', '13 BUZ'], ['23 ESC4', '21/22 I2C', '18/19 MAG', '4 TLM']),
    mpu: () => schBox('#1d1736', '#a78bfa', '#c7b8ff', 'MPU-6050', ['VCC 3V3', 'GND', 'AD0 GND'], ['SDA 21', 'SCL 22'], '0x68 / 0x69'),
    'r-ppm': () => schRes('1k + 2k', 'D2 → 1k → 34 ← 2k → GND'),
    perf: () => schBox('#0f281f', '#34d399', '#6ee7b7', 'PERFBOARD', ['HEADERS'], ['BUSES'], 'ALL GND TIED'),
    foam: () => schBox('#1e222b', '#94a3b8', '#e2e8f0', 'FOAM MOUNT', ['GYRO'], ['FRAME'], 'ISOLATES SHAKE'),
    baro: () => schBox('#1d1736', '#a78bfa', '#c7b8ff', 'BMP280', ['VCC 3V3', 'GND'], ['SDA 21', 'SCL 22'], '0x76 / 0x77'),
    'baro-foam': () => schBox('#1d1736', '#a78bfa', '#c7b8ff', 'OPEN FOAM', ['PRESSURE'], ['WIND/SUN'], 'OVER BARO IC'),
    gps: () => schBox('#1d1736', '#a78bfa', '#c7b8ff', 'GPS + MAG', ['VCC 5V', 'GND'], ['TX→16', 'RX←17', '18/19 I2C']),
    'r-batt': () => schRes('33k + 10k', 'BAT+ → 33k → 35 ← 10k → GND'),
    'r-batt-cap': () => schCap('100 nF', false, 'GPIO 35 ↔ GND'),
    'tx-cap-batt': () => schCap('100 nF', false, 'TX GPIO 35 ↔ GND'),
    'r-esc-pd': () => schRes('10 kΩ ×4', 'ESC SIG → GND'),
    'fc-buzz': () => schBox('#231e14', '#fbbf24', '#fde68a', 'BUZZER', ['+ 5 V'], ['− Q1 C'], 'GPIO13 VIA NPN'),
    'rx-alarm': () => schBox('#231e14', '#fbbf24', '#fde68a', 'ALARM BUZ', ['+ 5 V'], ['− Q1 C'], 'A2 VIA NPN'),
    'tx-buzz': () => schBox('#231e14', '#fbbf24', '#fde68a', 'BUZZER', ['+ 3.3 V'], ['− Q1 C'], 'GPIO27 VIA NPN'),
    'fc-led': () => schBox('#231e14', '#fbbf24', '#fde68a', 'RGB LED', ['R 330Ω→32', 'G 330Ω→33'], ['GND'], 'COMMON CATHODE'),
    'rx-led': () => schBox('#231e14', '#fbbf24', '#fde68a', 'RGB LED', ['R 330Ω→A4', 'G 330Ω→A3'], ['GND'], 'COMMON CATHODE'),
    'tx-led': () => schBox('#231e14', '#fbbf24', '#fde68a', 'RGB LED', ['R 330Ω→21', 'G 330Ω→22'], ['GND'], 'COMMON CATHODE'),
    'fc-oled': () => schBox('#0f2530', '#38bdf8', '#7dd3fc', 'OLED I²C', ['VCC 3V3', 'GND'], ['SDA 18', 'SCL 19'], 'DISARMED ONLY'),
    'tx-finger': () => schBox('#231e14', '#f1ab15', '#fde68a', 'FINGERPRINT', ['3V3', 'GND'], ['TX → 34', 'RX ← 2'], 'READ ITS LABEL FIRST'),
    'tx-tag': () => schBox('#141c2e', '#4d86ea', '#cfe0ff', 'RC522', ['3.3V + RST', 'GND'], ['SDA → 12', 'SPI 18 23 19'], '3.3 V ONLY'),
    'tx-oled': () => schBox('#0f2530', '#38bdf8', '#7dd3fc', 'OLED I²C', ['VCC 3V3', 'GND'], ['SDA 14', 'SCL 15'], 'SSD1306 / SH1106'),
    nano: () => schBox('#12223a', '#4da3ff', '#84c5ff', 'NANO RX', ['D2 PPM', 'RX0 TLM', 'A2..A4'], ['D7 CE', 'D8 CSN', 'D11..13']),
    'rx-nrf': () => schBox('#0f281f', '#34d399', '#6ee7b7', 'nRF24L01+', ['3.3V ADP', 'GND'], ['CE D7', 'CSN D8', 'SPI D11-13']),
    'tx-nrf': () => schBox('#0f281f', '#34d399', '#6ee7b7', 'PA+LNA', ['3.3V + CAP', 'GND'], ['CE 4', 'CSN 5', 'SPI 18/19/23']),
    'rx-adp': () => schBox('#2b1714', '#f87171', '#fca5a5', 'nRF ADAPTER', ['VIN 5V', 'GND'], ['VOUT 3.3V'], 'ONBOARD AMS1117'),
    'tx-adp': () => schBox('#2b1714', '#f87171', '#fca5a5', 'nRF ADP 3.3V', ['VIN 4.8-6V', 'GND'], ['VOUT 3.3V', 'nRF VCC']),
    'tx-cap': () => schCap('100 µF', true, 'ACROSS nRF VCC/GND'),
    'rx-cap': () => schCap('100 µF', true, 'ACROSS nRF VCC/GND'),
    shifter: () => schBox('#162432', '#38bdf8', '#7dd3fc', 'LVL SHIFT', ['LV 3.3V', 'FC GPIO4'], ['HV 5V', 'RX0']),
    'tx-esp': () => schBox('#12223a', '#4da3ff', '#84c5ff', 'ESP32 TX', ['36/39/33/32', '25/26/13', '16/17 AUX', '35 VBAT'], ['4/5 nRF', '18/19/23', '14/15 OLED', '21/22 LED']),
    sticks: () => schBox('#13252a', '#60a5fa', '#93c5fd', '2× STICKS', ['3.3V', 'GND'], ['36/39 R/P', '33/32 T/Y']),
    switches: () => `<line x1="16" y1="42" x2="40" y2="42" stroke="#60a5fa" stroke-width="2"/><line x1="40" y1="42" x2="76" y2="24" stroke="#60a5fa" stroke-width="2"/>
      <line x1="78" y1="42" x2="104" y2="42" stroke="#60a5fa" stroke-width="2"/><circle cx="40" cy="42" r="3" fill="#0e1015" stroke="#60a5fa" stroke-width="1.5"/>
      <circle cx="78" cy="42" r="3" fill="#0e1015" stroke="#60a5fa" stroke-width="1.5"/>
      <text x="60" y="16" text-anchor="middle" fill="#93c5fd" font-size="8.5" font-weight="700">ARM SW1</text><text x="60" y="66" text-anchor="middle" fill="#9fb0c8" font-size="7.5">GPIO 25 ↔ GND</text>`,
    switches3: () => `<line x1="14" y1="42" x2="42" y2="42" stroke="#60a5fa" stroke-width="2"/><line x1="42" y1="42" x2="74" y2="26" stroke="#60a5fa" stroke-width="2"/>
      <circle cx="42" cy="42" r="3" fill="#0e1015" stroke="#60a5fa" stroke-width="1.5"/>
      <circle cx="78" cy="24" r="3" fill="#0e1015" stroke="#60a5fa" stroke-width="1.5"/><circle cx="78" cy="60" r="3" fill="#0e1015" stroke="#60a5fa" stroke-width="1.5"/>
      <line x1="78" y1="24" x2="106" y2="24" stroke="#60a5fa" stroke-width="1.6"/><line x1="78" y1="60" x2="106" y2="60" stroke="#60a5fa" stroke-width="1.6"/>
      <text x="24" y="34" fill="#9fb0c8" font-size="6.8">GND</text><text x="90" y="19" fill="#93c5fd" font-size="6.8">26/16</text><text x="90" y="55" fill="#93c5fd" font-size="6.8">13/17</text>`,
    'pwr-sw': () => schBox('#2b1714', '#f87171', '#fca5a5', 'PWR SW4', ['4×AA +'], ['TO VIN + ADP'], 'BEFORE DIVIDER'),
    'tx-aa': () => `<line x1="12" y1="40" x2="40" y2="40" stroke="#ef4444" stroke-width="2"/>
      <line x1="40" y1="22" x2="40" y2="58" stroke="#f87171" stroke-width="2.4"/><line x1="50" y1="30" x2="50" y2="50" stroke="#cfd5e3" stroke-width="3.6"/>
      <line x1="58" y1="22" x2="58" y2="58" stroke="#f87171" stroke-width="2.4"/><line x1="68" y1="30" x2="68" y2="50" stroke="#cfd5e3" stroke-width="3.6"/>
      <line x1="68" y1="40" x2="108" y2="40" stroke="#cfd5e3" stroke-width="2"/>
      <text x="28" y="25" fill="#fca5a5" font-size="9">+</text><text x="76" y="25" fill="#cbd5e1" font-size="10">−</text>
      <text x="60" y="74" text-anchor="middle" fill="#fca5a5" font-size="8">4 × AA (4.8–6 V)</text>`,
    lipo1s: () => `<line x1="16" y1="40" x2="54" y2="40" stroke="#ef4444" stroke-width="2"/>
      <line x1="54" y1="22" x2="54" y2="58" stroke="#f87171" stroke-width="2.4"/><line x1="66" y1="30" x2="66" y2="50" stroke="#cfd5e3" stroke-width="3.6"/>
      <line x1="66" y1="40" x2="104" y2="40" stroke="#cfd5e3" stroke-width="2"/>
      <text x="45" y="25" fill="#fca5a5" font-size="9">+</text><text x="72" y="25" fill="#cbd5e1" font-size="10">−</text>
      <text x="60" y="74" text-anchor="middle" fill="#fca5a5" font-size="8">1S 3.7V (4.2V)</text>`,
    tp4056: () => schBox('#2b1714', '#f87171', '#fca5a5', 'TP4056', ['B+ / B−', 'USB 5V'], ['OUT+', 'OUT−']),
    ldo: () => schBox('#2b1714', '#f87171', '#fca5a5', '3.3V LDO', ['IN+', 'IN−'], ['OUT 3.3V', 'GND'], '≥500mA &lt;0.3V'),
    'r-tx': () => schRes('220k + 100k', '+ → 220k → 35 ← 100k → GND'),
    case: () => schBox('#13252a', '#60a5fa', '#93c5fd', 'TX CASE', ['GIMBALS'], ['SWITCHES'], 'TOY CASE'),
    iron: () => schBox('#1e222b', '#94a3b8', '#e2e8f0', 'SOLDERING', ['18AWG'], ['HEADERS'], 'CHECK SHORTS'),
    meter: () => schBox('#1e222b', '#94a3b8', '#e2e8f0', 'MULTIMETER', ['VOLTS'], ['OHMS'], 'CHECK 3.3V / 5V'),
    shrink: () => schBox('#1e222b', '#94a3b8', '#e2e8f0', 'INSULATION', ['ESC BEC'], ['JOINTS'], 'TAPE / SHRINK'),
    usb: () => schBox('#1e222b', '#94a3b8', '#e2e8f0', 'USB DATA', ['115200'], ['SERIAL'], 'NOT CHARGE-ONLY'),
    pc: () => schBox('#12223a', '#4da3ff', '#84c5ff', 'WINDOWS PC', ['PIO'], ['RX0 UNPLUG'], 'AVR UPLOAD'),
    'pc-rx': () => schBox('#12223a', '#4da3ff', '#84c5ff', 'WINDOWS PC', ['PIO -e rx_ppm'], ['NO TX WIRE'], 'PLANE PPM'),
    foamboard: () => schBox('#1e222b', '#94a3b8', '#e2e8f0', 'CESSNA BODY', ['HIGH WING'], ['TRICYCLE GEAR'], 'CG ~29% MAC'),
    motor2814: () => schBox('#261f10', '#f1ab15', '#ffd27a', 'MOTOR 2814', ['A', 'B', 'C'], ['PROP', 'FIREWALL'], '1400 KV'),
    'esc-bec': () => schBox('#2b1714', '#f87171', '#fca5a5', 'ESC 30A BEC', ['GPIO 27 SIG', '5V -> FC/RX', 'GND'], ['BAT+/−', 'A B C'], 'KEEP RED +5V'),
    'prop-plane': () => schBox('#261f10', '#f1ab15', '#ffd27a', '9×6 PROP', ['CW/CCW CHECK'], ['SPINNER'], 'BALANCE FIRST'),
    servos: () => schBox('#12223a', '#4da3ff', '#84c5ff', '4 × 9g SERVO', ['GPIO 25 AIL', 'GPIO 26 ELE', 'GPIO 23 RUD'], ['+ 5V BEC', '− GND']),
    'aileron-y': () => schBox('#13252a', '#60a5fa', '#93c5fd', 'Y-HARNESS', ['GPIO 25'], ['AIL L', 'AIL R']),
    pushrods: () => schBox('#1e222b', '#94a3b8', '#e2e8f0', 'LINKAGES', ['SERVO ARM'], ['CTRL HORN'], 'ZERO PLAY'),
    'gear-tri': () => schBox('#1e222b', '#94a3b8', '#e2e8f0', 'LANDING GEAR', ['MAIN LEGS'], ['NOSE STEER'], 'WITH GPIO 23'),
    lipo2200: () => schBox('#2b1714', '#f87171', '#fca5a5', '3S 2200 mAh', ['XT60 +'], ['XT60 −'], 'AT 29% MAC'),
    'rx-c2': () => schCap('470 µF', true, 'NANO 5V / GND'),
    'rx-d1': () => schBox('#162432', '#38bdf8', '#7dd3fc', 'SCHOTTKY D1', ['A → D0 RX0'], ['K → FC 4'], 'BAT43 / 1N5819'),
    'tx-pd': () => schRes('100 kΩ ×4', '36/39/33/32 → GND'),
    'tx-npn': () => npnSch('GPIO27'),
    'pfc-esp': () => SCH['fc-esp'](),
    'pfc-imu': () => SCH.mpu(),
    'pfc-res': () => SCH['r-ppm'](),
    'pfc-baro': () => SCH.baro(),
    'pfc-gps': () => SCH.gps(),
    'tx-ends': () => schRes('470 Ω ×4', 'POT PIN 1 → GND'),
    'tx-ends1k': () => schRes('1 kΩ ×4', 'POT PIN 3 → 3V3'),
    'tx-cells': () => SCH['tx-aa'](),
    'rx-npn': () => npnSch('A2'), 'fc-npn': () => npnSch('GPIO13'), 'pfc-npn': () => npnSch('GPIO13'),
    'pfc-led': () => SCH['fc-led'](), 'pfc-batt': () => SCH['r-batt'](), 'pfc-battcap': () => SCH['r-batt-cap'](),
    'c-bec': () => schBox('#2b1714', '#f87171', '#fca5a5', '5 V / 3 A', ['3S +', '3S −'], ['SERVO +', 'GND'], 'ESC RED WIRE OUT'),
    'c-servocap': () => schCap('470 µF', true, 'SERVO 5V / GND'),
    'hdr-male': () => schBox('#1e222b', '#94a3b8', '#e2e8f0', 'MALE HEADER', ['J1..J8'], ['CABLES'], 'ON THE BOARD'),
    'hdr-female': () => schBox('#1e222b', '#94a3b8', '#e2e8f0', 'FEMALE HEADER', ['ESP32 2×15'], ['NANO 2×15'], 'SENSORS 8 + 6'),
    jumpers: () => schBox('#1e222b', '#94a3b8', '#e2e8f0', 'JUMPERS', ['F–F CABLE'], ['F–M TEST'], 'M–M: BREADBOARD'),
    breadboard: () => schBox('#1e222b', '#94a3b8', '#e2e8f0', 'BREADBOARD', ['TX TEST'], ['RX TEST'], 'NO SOLDERING'),
    'rx-bind': () => schBox('#162432', '#38bdf8', '#7dd3fc', 'BIND', ['A5'], ['GND'], 'ONCE, THEN OUT'),
    compass: () => schBox('#1d1736', '#a78bfa', '#c7b8ff', 'HMC5883L', ['VCC 3V3', 'GND'], ['SDA 18', 'SCL 19'], 'ON THE MAST'),
    exp: () => schBox('#12223a', '#4da3ff', '#84c5ff', 'ESP32 CARRIER', ['30 PINS'], ['S / V / G'], 'BENCH'),
    solder: () => schBox('#1e222b', '#94a3b8', '#e2e8f0', 'SOLDER', ['TIN'], ['JOINT'], ''),
    flux: () => schBox('#1e222b', '#94a3b8', '#e2e8f0', 'FLUX', ['PAD'], ['WIRE'], 'BEFORE SOLDER'),
    glue: () => schBox('#1e222b', '#94a3b8', '#e2e8f0', 'HOT GLUE', ['STICK WIRES'], ['RADIO'], 'STRAIN RELIEF'),
    'pfc-buzz': () => SCH['fc-buzz'](),
    // LoRa link
    'la-e32': e32Sch, 'lg-e32': e32Sch, 'lt-e32': e32Sch, 'la-ant': antSch, 'lg-ant': antSch,
    'la-esp': () => schBox('#12223a', '#4da3ff', '#84c5ff', 'ESP32 AIR', ['34 TAP', '21/22 LED', 'VIN 5V'], ['4/5 M0 M1', '18 AUX', '19/23 UART']), 'lg-esp': () => schBox('#12223a', '#4da3ff', '#84c5ff', 'ESP32 GROUND', ['14/15 OLED', '21/22 LED', '27 BUZ'], ['4/5 M0 M1', '18 AUX', '19/23 UART']),
    'lr-unit': () => schBox('#12223a', '#4da3ff', '#84c5ff', 'ESP32 + E32', ['VIN 5V', 'GND'], ['25 PPM →'], 'FC GPIO 34, NO 2k'), 'la-cap': () => schCap('100 µF', true, 'E32 VCC / GND'), 'lg-cap': () => schCap('100 µF', true, 'E32 VCC / GND'), 'la-tap': () => schRes('1 kΩ', 'FC GPIO 4 → GPIO 34'),
    'la-led': () => SCH['tx-led'](), 'lg-led': () => SCH['tx-led'](), 'lg-oled': () => SCH['tx-oled'](), 'lg-buzz': () => schBox('#231e14', '#fbbf24', '#fde68a', 'BUZZER', ['+ 5 V'], ['− Q1 C'], 'GPIO27 VIA NPN'), 'lr-buzz': () => SCH['lg-buzz'](), 'lg-npn': () => npnSch('GPIO27'), 'lr-npn': () => npnSch('GPIO27'), 'lt-tx': () => SCH['tx-esp'](),
    'q4-motors': () => schBox('#261f10', '#f1ab15', '#ffd27a', '2 × A2212', ['A', 'B', 'C'], ['LEFT CW', 'RIGHT CCW'], 'SEEN FROM BEHIND'),
    'q4-escs': () => schBox('#2b1714', '#f87171', '#fca5a5', '2 × ESC 30A', ['27 LEFT', '19 RIGHT', 'GND'], ['BAT+/−', 'A B C'], 'RED +5V OUT'),
    'q4-props': () => schBox('#261f10', '#f1ab15', '#ffd27a', '10×4.5', ['LEFT: CW'], ['RIGHT: CCW'], 'BALANCE FIRST'),
    'q4-servos': () => schBox('#12223a', '#4da3ff', '#84c5ff', '5 × 9g SERVO', ['25 AIL ×2', '26 ELE', '23 RUD', '23 NOSE'], ['+ 5.3V', '− GND']),
    'q4-ply': () => schBox('#1e222b', '#94a3b8', '#e2e8f0', '3 MM PLYWOOD', ['FIREWALLS', 'RIBS'], ['GEAR', 'SEATS'], 'SEE CUT PLANS'),
    'q4-spar': () => schBox('#1e222b', '#94a3b8', '#e2e8f0', 'WING SPARS', ['52 CM ×1'], ['31 CM ×2'], '10 MM + 8 MM'),
    'q4-harness': () => schBox('#2b1714', '#f87171', '#fca5a5', 'Y-HARNESS', ['XT60'], ['LEFT ESC', 'RIGHT ESC', '5V MODULE'], '12–16 AWG'),
    'q4-ylead': () => schBox('#13252a', '#60a5fa', '#93c5fd', 'SERVO Y', ['GPIO 23'], ['RUDDER', 'NOSE WHEEL'], '+ AILERONS (25)'),
  };

  function svgWrap(inner) {
    return `<svg viewBox="0 0 120 84" aria-hidden="true">${inner}</svg>`;
  }

  return {
    real: id => svgWrap(REAL[id] ? REAL[id]() : ''),
    sch:  id => svgWrap(SCH[id]  ? SCH[id]()  : ''),
  };
})();

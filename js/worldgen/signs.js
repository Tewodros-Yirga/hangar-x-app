// The names over the shops: 24 made-up ones in a picture of 2 columns by 12 rows, four for each kind of shop
// (the order must match `kd` in looks.js: bakery, clothes, flowers and books, grocer, electronics, home and gifts).
const NAMES = ['Golden Crust', 'Corner Bakery', 'Café Meridian', 'Morning Loaf', 'Atelier Nine', 'Thread & Co.', 'Linden Wear', 'The Tailor', 'Rose & Fern', 'Garden Lane', 'Petal House', 'Wild Poppy',
  'Fresh Market', 'Green Basket', 'Orchard Foods', 'Daily Harvest', 'Volt Electric', 'Pixel Works', 'Circuit Lab', 'Bright Screens', 'Hearth & Home', 'Clay Studio', 'The Gift Room', 'Oak & Linen'];
const FONTS = ['700 58px Georgia, serif', '600 54px "Helvetica Neue", Arial, sans-serif', 'italic 600 58px Georgia, serif', '800 50px "Trebuchet MS", Arial, sans-serif'];
export function signs(THREE) {
  const c = document.createElement('canvas'), H = 1024 / 12; c.width = c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  NAMES.forEach((n, i) => { g.font = FONTS[i % 4]; g.fillText(i % 4 === 3 ? n.toUpperCase() : n, (i % 2 + .5) * 512, ((i >> 1) + .53) * H, 440); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

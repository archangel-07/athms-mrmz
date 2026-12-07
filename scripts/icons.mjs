// Social preview (abstract dots, no photos), the 32 px favicon and the touch icon (the lily in public/favicon.svg).  node scripts/icons.mjs
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';

const W = 1200, H = 630;
let dots = '';
for (let y = 15; y < H; y += 22) for (let x = 15; x < W; x += 22) {
  const dx = (x - W * 0.5) / W, dy = (y - H * 0.55) / H;
  const d = Math.hypot(dx * 1.1, dy * 1.6);
  const ring = 0.5 + 0.5 * Math.cos(d * 38);
  const r = Math.max(0.6, (1 - d * 1.5) * 8 * (0.35 + 0.65 * ring));
  const t = Math.min(1, d * 2.2);
  const col = t < 0.35 ? '#690017' : t < 0.6 ? '#A379C9' : '#BC96E6';
  dots += `<circle cx="${x}" cy="${y}" r="${r.toFixed(2)}" fill="${col}"/>`;
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#FBF3EE"/>${dots}</svg>`;
await sharp(Buffer.from(svg)).png({ compressionLevel: 9, palette: true }).toFile('public/og.png');
await sharp(await readFile('public/favicon.svg'), { density: 600 }).resize(32, 32).png().toFile('public/favicon-32.png');
await sharp(await readFile('public/favicon.svg'), { density: 600 }).resize(180, 180).flatten({ background: '#FBF3EE' }).png().toFile('public/apple-touch-icon.png');
console.log('ok');

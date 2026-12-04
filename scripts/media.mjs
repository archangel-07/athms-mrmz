// Media pipeline. Run locally, never in CI:
//   PASSCODE=... node scripts/media.mjs
// Reads originals from private/raw (gitignored), writes encrypted WebP / MP4
// blobs with random names to public/m, and the key -> file manifest to
// src/content/media.json. The passcode only ever lives in the environment.
import { readFile, writeFile, mkdir, rm, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { webcrypto as crypto, randomBytes } from 'node:crypto';
import sharp from 'sharp';

const RAW = 'private/raw';
const OUT = 'public/m';
const MAP = 'scripts/media-map.json'; // original name -> random name (not shipped)
const KDF = 'src/content/kdf.json'; // salt + iterations + verifier (shipped, no secret)

const pass = process.env.PASSCODE;
if (!pass) { console.error('Set PASSCODE in the environment.'); process.exit(1); }

// ---- key derivation (must match src/lib/crypto.js) ----
let kdf;
if (existsSync(KDF)) kdf = JSON.parse(await readFile(KDF, 'utf8'));
else kdf = { salt: randomBytes(16).toString('hex'), iterations: 150000 };
const enc = new TextEncoder();
const baseKey = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
const bits = new Uint8Array(await crypto.subtle.deriveBits(
  { name: 'PBKDF2', hash: 'SHA-256', salt: Buffer.from(kdf.salt, 'hex'), iterations: kdf.iterations }, baseKey, 512));
const verifier = Buffer.from(bits.slice(0, 32)).toString('hex');
if (kdf.verifier && kdf.verifier !== verifier) {
  console.error('PASSCODE does not match the existing verifier. Aborting.'); process.exit(1);
}
kdf.verifier = verifier;
await writeFile(KDF, JSON.stringify(kdf, null, 2) + '\n');
const aesKey = await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt']);

async function encryptTo(buf, name) {
  const iv = randomBytes(12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, buf));
  const out = Buffer.concat([iv, Buffer.from(ct)]);
  await writeFile(`${OUT}/${name}.bin`, out);
  return out.length;
}

// ---- stable random names ----
let map = existsSync(MAP) ? JSON.parse(await readFile(MAP, 'utf8')) : {};
const rname = (orig) => (map[orig] ??= randomBytes(9).toString('base64url').replace(/[-_]/g, 'x'));

// ---- what we ship ----
// key: semantic id used by the site. src: original file. crop: [x0,y0,x1,y1] in the 2000px source.
const photos = [
  { key: 'fangs_hall', src: '1000035690.jpg' },
  { key: 'fangs_zoo', src: '1000035779.jpg' },
  { key: 'ask_board', src: '1000037749.jpg' },
  { key: 'val_rose', src: '1000042361.jpg' },
  { key: 'val_plush', src: '1000042289.jpg' },
  { key: 'tulips', src: '1000040288.jpg' },
  { key: 'mirror_ring', src: '1000054775.jpg' },
  { key: 'smirk', src: '1000048214.jpg', noResize: true },
  { key: 'summer_hill', src: '1000050448.jpg' },
  { key: 'summer_matcha', src: '1000050565.jpg' },
  { key: 'summer_houston', src: '1000052940.jpg' },
  { key: 'booth_tray', src: '1000052943.jpg' },
];
const strips = {
  ican: [24, 797, 220, 1335],
  pink: [612, 256, 784, 760],
  chii: [794, 250, 962, 760],
  photoism: [972, 250, 1136, 756],
  bwcheck: [1141, 251, 1306, 756],
  boots: [230, 782, 410, 1335],
  owl: [1152, 782, 1334, 1318],
  sepia: [1646, 592, 1792, 1308],
};
const videos = [
  { key: 'vid_owl', src: '1000052091.mp4', scale: 'scale=480:480' },
  { key: 'vid_strip', src: '1000052599.mp4', scale: 'scale=-2:720' },
];

await mkdir(OUT, { recursive: true });
for (const f of await readdir(OUT)) await rm(`${OUT}/${f}`);

const manifest = {};
const webp = (img, q = 80) => img.rotate().webp({ quality: q, effort: 5 }).toBuffer({ resolveWithObject: true });

async function under(img, maxBytes) {
  for (let q = 82; q >= 50; q -= 6) {
    const r = await webp(img.clone(), q);
    if (r.data.length <= maxBytes) return r;
  }
  return webp(img.clone(), 46);
}

for (const p of photos) {
  const src = `${RAW}/${p.src}`;
  const entry = {};
  const sizes = p.noResize ? [['full', null]] : [['full', 1600], ['card', 1000]];
  for (const [label, edge] of sizes) {
    let img = sharp(src); // sharp drops EXIF/ICC metadata by default
    if (edge) img = img.resize(edge, edge, { fit: 'inside', withoutEnlargement: true });
    const r = await under(img, 245_000);
    const name = rname(`${p.src}@${label}`);
    const bytes = await encryptTo(r.data, name);
    entry[label] = { f: name, w: r.info.width, h: r.info.height, b: bytes };
  }
  if (!entry.card) entry.card = entry.full;
  manifest[p.key] = { type: 'image/webp', ...entry };
}

for (const [k, box] of Object.entries(strips)) {
  const [x0, y0, x1, y1] = box;
  const img = sharp(`${RAW}/1000057895.jpg`).extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 });
  const r = await webp(img, 84);
  const name = rname(`1000057895#${k}`);
  const bytes = await encryptTo(r.data, name);
  const e = { f: name, w: r.info.width, h: r.info.height, b: bytes };
  manifest[`strip_${k}`] = { type: 'image/webp', full: e, card: e };
}

for (const v of videos) {
  const tmp = `private/${v.key}.mp4`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${RAW}/${v.src}`, '-an', '-vf', v.scale,
    '-c:v', 'libx264', '-profile:v', 'main', '-pix_fmt', 'yuv420p', '-crf', '27', '-preset', 'slow',
    '-movflags', '+faststart', '-map_metadata', '-1', tmp]);
  const buf = await readFile(tmp);
  const probe = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=width,height', '-of', 'csv=p=0', tmp]).toString().trim().split(',').map(Number);
  const name = rname(v.src);
  const bytes = await encryptTo(buf, name);
  manifest[v.key] = { type: 'video/mp4', full: { f: name, w: probe[0], h: probe[1], b: bytes } };
}

await writeFile(MAP, JSON.stringify(map, null, 2) + '\n');
await writeFile('src/content/media.json', JSON.stringify(manifest, null, 1) + '\n');
for (const [k, v] of Object.entries(manifest)) {
  console.log(k.padEnd(16), Object.entries(v).filter(([l]) => l !== 'type').map(([l, e]) => `${l} ${e.w}x${e.h} ${(e.b / 1024).toFixed(0)}KB`).join('  '));
}

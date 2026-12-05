// Songs: private/songs/* (gitignored, never committed) -> AAC 96 kbps, tags and
// cover art stripped -> AES-GCM encrypted public/m/<random>.bin, plus
// src/content/songs.json (title, artist, file, duration) as the source of truth.
//   PASSCODE="..." node scripts/songs.mjs
import { readFile, writeFile, readdir, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { randomBytes, webcrypto as crypto } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SRC = 'private/songs', OUT = 'public/m', KDF = 'src/content/kdf.json', MAP = 'scripts/media-map.json', JSON_OUT = 'src/content/songs.json';
const pass = process.env.PASSCODE;
if (!pass) { console.error('Set PASSCODE in the environment.'); process.exit(1); }

// The list, in Angelo's order, names exactly as he wrote them.
const LIST = [
  ['Like A Tattoo', 'Sade'], ['Mrs Magic (Strings Version)', 'Strawberry Guy'], ['How To Pretend', 'Lucy Bedroque'],
  ['Run Your Mouth', 'The Marias'], ['favorite apple', 'the two lips'], ['NAN CHUN', 'SE SO NEON'], ['Today', '2hollis'],
  ['Tomorrow', 'BTS'], ['Autumn Leaves', 'BTS'], ['Merry Go Round', 'BTS'], ['Butterfly', 'BTS'], ['Rainy Days', 'V'],
  ['Winter Bear', 'V'], ['Cage girl', 'Jane Remover'], ['LOVE AGAIN', 'Daniel Caesar'], ['Hold Me Down', 'Daniel Caesar'],
  ['Best Friend', 'Laufey'], ['Something has to change', 'Venturing'],
];

// ---- key (must match src/lib/crypto.js and scripts/media.mjs) ----
const kdf = JSON.parse(await readFile(KDF, 'utf8'));
const enc = new TextEncoder();
const baseKey = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: Buffer.from(kdf.salt, 'hex'), iterations: kdf.iterations }, baseKey, 512));
if (Buffer.from(bits.slice(0, 32)).toString('hex') !== kdf.verifier) { console.error('Passcode does not match the site key. Nothing written.'); process.exit(1); }
const aesKey = await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt']);

const map = existsSync(MAP) ? JSON.parse(await readFile(MAP, 'utf8')) : {};
const norm = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');
const files = (await readdir(SRC)).filter((f) => /\.(mp3|m4a|aac|wav|flac|ogg|opus)$/i.test(f));
await mkdir(OUT, { recursive: true });

const out = [], missing = [];
for (const [title, artist] of LIST) {
  const t = norm(title), a = norm(artist);
  const hits = files.filter((f) => norm(f).includes(t) && norm(f).includes(a));
  const file = hits.sort((x, y) => x.length - y.length)[0];
  if (!file) { missing.push(`${title}, ${artist}`); continue; }
  const tmp = join(tmpdir(), `song-${randomBytes(4).toString('hex')}.m4a`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(SRC, file), '-vn', '-map_metadata', '-1', '-c:a', 'aac', '-b:a', '96k', '-ac', '2', '-ar', '44100', '-movflags', '+faststart', tmp]);
  const buf = await readFile(tmp); await rm(tmp);
  const dur = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', join(SRC, file)]).toString().trim();
  const name = (map[`song:${title}`] ??= randomBytes(9).toString('base64url').replace(/[-_]/g, 'x'));
  const iv = randomBytes(12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, buf));
  await writeFile(`${OUT}/${name}.bin`, Buffer.concat([iv, Buffer.from(ct)]));
  out.push({ title, artist, f: name, dur: Math.round(dur * 10) / 10, type: 'audio/mp4' });
  console.log(`${(buf.length / 1e6).toFixed(2)} MB  ${title}, ${artist}  <- ${file}`);
}
await writeFile(MAP, JSON.stringify(map, null, 2) + '\n');
await writeFile(JSON_OUT, JSON.stringify(out, null, 1) + '\n');
console.log(`${out.length} songs.`, missing.length ? `Missing: ${missing.join('; ')}` : 'None missing.');

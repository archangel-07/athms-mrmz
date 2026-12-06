// Sound effects from real recordings. Drop files in private/sfx-raw/ (gitignored)
// and run   node scripts/sfx.mjs
//
// Each slot below names its takes: a file (matched by the start of its name, so
// the downloaded names work as they are), where to cut, and light cleanup. A
// folder private/sfx-raw/<slot>/ overrides the table: every file in it becomes
// a take. Every take is trimmed of silence, loudness-matched (RMS target, peak
// capped at -3 dB), faded at the edges and packed into two sprites:
//   public/a/sfx.{webm,mp3}    short effects, loaded at the gate
//   public/a/rooms.{webm,mp3}  seamless room-tone loops, loaded at the hub
// with offsets in src/audio/sprite.json. Takes of one slot are named slot,
// slot.1, slot.2; the player picks one at random and nudges rate and volume.
// A slot whose files are missing falls back to a layered synth with a little
// room on it, and is listed as "weak".
import { writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { SR, S, room, add, biquad, TAU } from './sfx-synth.mjs';

const RAW = 'private/sfx-raw';
const AUDIO = /\.(wav|mp3|ogg|flac|m4a|aif|aiff|opus|webm)$/i;

// t(file prefix, start s, length s, options)
//   hp/lp: high/low-pass Hz, dn: denoise, fo: fade-out s, db: extra gain
const t = (f, s = 0, d = 99, o = {}) => ({ f, s, d, ...o });
const synth = (name, o = {}) => ({ synth: name, ...o });

const F = {
  tap: 'vadim_makes_sound-soft-app-button-tap', sw: 'freesound_community-light-switch', lego1: 'freesound_community-lego-piece-pressed',
  lego: 'freesound_community-lego-bricks-hitting', cup: 'freesound_community-plastic-cup-falling', shelf: 'SHELVE Open Close Soft',
  oven: 'freesound_community-oven-opening', steam: 'dragon-studio-steam-hissing', timer: 'freesound_community-oven-timer-complete',
  box: 'roneyfriday-music-box', scrab: 'freesound_community-scrabble', pillow: 'freesound_community-pillow-hit-impact',
  cloth: 'freesound_community-thump-cloth', fairy: 'humordome-fairy-sparkle', drip: 'freesound_community-water-drip-echo',
  curtain: 'freesound_community-opening-shower-curtain', clock: 'CLOCKTick_InsJ_Clock-12_Ticking_Multi_LOOP', tick1: 'CLOCKTick_InsJ_Clock-07',
  wind: 'freesound_community-windchime1', pour: 'freesound_community-slowly-pouring-water', ice: 'freesound_community-tinkling-ice',
  keys: 'yzaak-keyboard-sound-satisfying', flash: 'malarbrush-camera-flash', magic: 'liecio-magic-sparkle', page: 'freesound_community-book-page-turn',
  handle: 'SBvfe1_Door Handle', wood: 'wooden floor 1 loop', tile: 'freesound_community-barefoot-steps-on-tile',
  fridge: 'mixkit-refrigerator-hum', city: 'antonld-quiet-room-ambience-with-traffic',
  sweep: 'mixkit-magic-astral-sweep-effect', whoosh: 'mixkit-magic-sparkle-whoosh', glitter: 'mixkit-magic-glitter-or-particles',
};

// Effects. A slot is a list of takes; a take with `mix` is several layers
// summed (at: offset s, db: layer gain).
const SLOTS = {
  tap: [t(F.tap, 0, 0.35, { db: -2 })],
  click: [t(F.sw, 0, 0.6)],
  plastic: [t(F.lego1, 0.5, 0.45, { db: -2 })], // fangs: small plastic click
  fangdrop: [t(F.cup, 0, 1.5)], // fangs: plastic toy dropping on wood
  drawer: [t(F.shelf, 0, 1.45, { fo: 0.3 })], // nightstand
  oven: [t(F.oven, 0, 3.3, { fo: 0.6 })], // door hinge
  sizzle: [t(F.steam, 0, 1.1, { fo: 0.35 })], // steam
  ding: [t(F.timer, 1.2, 1.45, { fo: 0.5 })], // last tick + the timer ding
  tile: [t(F.scrab, 1.64, 0.24), t(F.scrab, 3.13, 0.24), t(F.scrab, 4.56, 0.24), t(F.scrab, 8.17, 0.24)],
  thump: [t(F.pillow, 1.46, 0.5), t(F.pillow, 6.01, 0.5), t(F.pillow, 9.41, 0.5), t(F.cloth, 0.8, 0.9)],
  fanfare: [t(F.fairy, 0, 1.9, { fo: 0.8 })], // the rose drops in
  drip: [t(F.drip, 1.02, 0.75, { fo: 0.4 }), t(F.drip, 2.14, 0.75, { fo: 0.4 }), t(F.drip, 4.41, 0.75, { fo: 0.4 })],
  curtain: [t(F.curtain, 0, 1.4, { fo: 0.3 })],
  tick: [t(F.clock, 0, 1.85, { fo: 0.15 })], // tick-tock while the hands sweep
  tick1: [t(F.tick1, 0, 0.6)],
  pad: [synth('pad')],
  hum: [{ mix: [t(F.sw, 0, 0.6), { ...synth('hum'), at: 0.06, db: -9 }] }], // ring light: switch, then a soft electric hum
  chime: [t(F.wind, 0, 3.6, { fo: 1.6 })],
  pour: [t(F.pour, 0.55, 3.7, { fo: 0.9 })],
  ice: [t(F.ice, 4.45, 1.6, { fo: 0.5 }), t(F.ice, 13.4, 1.6, { fo: 0.5 })],
  pop: [t(F.lego, 0.19, 0.32), t(F.lego, 5.01, 0.32), t(F.lego, 7.99, 0.32)], // tulips: Lego brick clicks
  keys: [t(F.keys, 0.05, 2.2, { fo: 0.5 })],
  shutter: [t(F.flash, 0.1, 1.3, { fo: 0.4 })],
  pluck: [{ mix: [synth('pluck'), { ...t(F.magic, 0, 1.1, { fo: 0.5 }), at: 0.03, db: -13 }] }], // lemon: soft pluck + a tiny magic chime
  sparkle: [t(F.magic, 0, 1.7, { fo: 0.8, db: -2 })],
  // gold sparkle, three variants; the visual peak lines up with each one's loudest
  // moment (src/walk/sparkle.js PEAK: 0.37, 0.41 and 0.87 s into the take)
  sparkle_sweep: [t(F.sweep, 0.05, 2.3, { fo: 0.7, db: -3 })],
  sparkle_whoosh: [t(F.whoosh, 0.03, 1.6, { fo: 0.45, db: -3 })],
  sparkle_glitter: [t(F.glitter, 0.9, 3.0, { fo: 0.9, db: -3 })],
  burst: [{ mix: [t(F.wind, 0, 4.5, { fo: 2 }), { ...t(F.magic, 2.1, 1.8, { fo: 0.8 }), at: 0.05, db: -5 }] }], // sparkle + reset
  complete: [{ mix: [t(F.fairy, 0, 1.9, { fo: 0.8 }), { ...synth('complete'), at: 0.12, db: -8 }] }],
  page: [t(F.page, 2.34, 0.75, { fo: 0.25 }), t(F.page, 4.07, 0.75, { fo: 0.25 }), t(F.page, 7.98, 0.8, { fo: 0.25 })],
  handle: [t(F.handle, 0, 0.95, { fo: 0.15 })],
  step_wood: [t(F.wood, 0, 0.42, { fo: 0.15 }), t(F.wood, 0.51, 0.42, { fo: 0.15 }), t(F.wood, 1.02, 0.42, { fo: 0.15 }), t(F.wood, 1.52, 0.42, { fo: 0.15 })],
  step_tile: [0.9, 1.6, 2.41, 4.87, 8.45].map((s) => t(F.tile, s, 0.26, { hp: 120, dn: true, fo: 0.12 })),
  unlock: [synth('unlock')],
  locked: [synth('locked')],
  whoosh: [synth('whoosh')],
  yes: [t(F.box, 0, 2.4, { fo: 1.1 })], // brownie reveal and the letterboard "yes": a few music-box notes
};
const BY_DESIGN = new Set(['pad', 'unlock', 'locked', 'whoosh']);

// Room tones: looped seamlessly (the tail is cross-faded into the head).
const ROOMS = {
  room_kitchen: t(F.fridge, 6, 13), // fridge hum
  room_bed: t(F.city, 20, 13, { lp: 700, db: -4 }), // quiet room, traffic far away through the wall
  room_bath: t(F.drip, 10, 13, { lp: 6000 }), // drips in a small tiled room
  room_city: t(F.city, 40, 13, { lp: 2200 }), // the city outside, muffled by the glass
};

// ---------------------------------------------------------------------------
const files = existsSync(RAW) ? (await readdir(RAW)).filter((f) => AUDIO.test(f)) : [];
const find = (prefix) => files.filter((f) => f.startsWith(prefix)).sort((a, b) => a.length - b.length)[0];
const cache = new Map();
function decode(path, o = {}) {
  const af = [o.hp && `highpass=f=${o.hp}`, o.lp && `lowpass=f=${o.lp}`, o.dn && 'afftdn=nr=18:nf=-60'].filter(Boolean).join(',');
  const key = path + '|' + af;
  if (!cache.has(key)) {
    const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', path, ...(af ? ['-af', af] : []), '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
    cache.set(key, new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)));
  }
  return cache.get(key);
}
const db2 = (d) => 10 ** (d / 20);
const peak = (b) => { let m = 0; for (const v of b) m = Math.max(m, Math.abs(v)); return m; };

function trim(b, rel = -45) { // drop leading and trailing silence (5 ms windows)
  const W = Math.round(0.005 * SR), th = peak(b) * db2(rel);
  const loud = (i) => { let m = 0; for (let k = i; k < Math.min(b.length, i + W); k++) m = Math.max(m, Math.abs(b[k])); return m > th; };
  let s = 0; while (s < b.length && !loud(s)) s += W;
  let e = b.length; while (e > s && !loud(e - W)) e -= W;
  return b.slice(Math.max(0, s - W), Math.min(b.length, e + W));
}
function fade(b, fi = 0.002, fo = 0.03) {
  const ni = Math.round(fi * SR), no = Math.min(Math.round(fo * SR), Math.floor(b.length * 0.6));
  for (let i = 0; i < ni && i < b.length; i++) b[i] *= i / ni;
  for (let i = 0; i < no; i++) b[b.length - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / no);
  return b;
}
function loudness(b, target = -20, cap = -3) { // RMS over the active part, peak capped
  const pk = peak(b); if (!pk) return b;
  let s = 0, n = 0; const th = pk * db2(-30);
  for (const v of b) if (Math.abs(v) > th) { s += v * v; n++; }
  const rms = Math.sqrt(s / Math.max(1, n));
  const g = Math.min(db2(target) / rms, db2(cap) / pk);
  for (let i = 0; i < b.length; i++) b[i] *= g;
  return b;
}

function takeFrom(slot, tk) {
  if (tk.synth) { const b = S[tk.synth]; if (!b) throw new Error(`no synth ${tk.synth}`); return { b: Float32Array.from(b), weak: false, synth: true }; }
  if (tk.mix) {
    const parts = tk.mix.map((l) => ({ l, r: takeFrom(slot, l) }));
    const len = Math.max(...parts.map(({ l, r }) => Math.round((l.at || 0) * SR) + r.b.length));
    const out = new Float32Array(len);
    for (const { l, r } of parts) { const o = Math.round((l.at || 0) * SR), g = db2(l.db || 0); for (let i = 0; i < r.b.length; i++) out[o + i] += r.b[i] * g; }
    return { b: out, weak: parts.some((p) => p.r.weak), synth: parts.every((p) => p.r.synth), srcs: parts.flatMap((p) => p.r.srcs || []) };
  }
  const file = find(tk.f);
  if (!file) return null;
  const all = decode(join(RAW, file), tk);
  let b = all.slice(Math.round(tk.s * SR), Math.min(all.length, Math.round((tk.s + tk.d) * SR)));
  b = trim(b);
  fade(b, 0.002, tk.fo ?? Math.min(0.06, b.length / SR * 0.3));
  loudness(b, -20);
  if (tk.db) for (let i = 0; i < b.length; i++) b[i] *= db2(tk.db);
  return { b, weak: false, srcs: [file] };
}

function fallback(slot) { // layered synth with a room on it
  const base = S[slot] || S[slot.replace(/_.*/, '')] || S.tap;
  const b = room(Float32Array.from(base), 0.25, 0.5);
  if (slot.startsWith('step')) { const lp = biquad('lp', slot === 'step_tile' ? 3000 : 900); add(b, 0, (tt) => lp(Math.random() * 2 - 1) * Math.exp(-tt * 60) * 0.6, 0.12); }
  return { b: loudness(trim(b), -22), weak: true };
}

const report = { real: [], weak: [], synth: [] }, used = new Set();
const fx = {};
for (const [slot, takes] of Object.entries(SLOTS)) {
  const dir = join(RAW, slot);
  let list;
  if (existsSync(dir) && statSync(dir).isDirectory()) {
    const fs = (await readdir(dir)).filter((f) => AUDIO.test(f)).sort();
    list = fs.slice(0, 4).map((f) => { const b = loudness(fade(trim(decode(join(dir, f))), 0.002, 0.06), -20); return { b, srcs: [`${slot}/${f}`] }; });
  }
  if (!list?.length) list = takes.map((tk) => takeFrom(slot, tk)).filter(Boolean);
  if (!list.length || list.some((r) => r.weak)) { list = [fallback(slot)]; report.weak.push(slot); }
  else if (BY_DESIGN.has(slot) || list.every((r) => r.synth)) report.synth.push(slot);
  else report.real.push(slot);
  list.forEach((r) => (r.srcs || []).forEach((s) => used.add(s)));
  fx[slot] = list.map((r) => r.b);
}

// room tones: seamless loops
const LOOPX = 1.5; // cross-fade seconds
const rooms = {};
for (const [slot, tk] of Object.entries(ROOMS)) {
  const file = find(tk.f);
  if (!file) { report.weak.push(slot); continue; }
  used.add(file);
  const all = decode(join(RAW, file), tk);
  const L = Math.round((tk.d - LOOPX) * SR), X = Math.round(LOOPX * SR), s0 = Math.round(tk.s * SR);
  const seg = all.slice(s0, s0 + L + X);
  const out = new Float32Array(L);
  for (let j = 0; j < L; j++) {
    out[j] = seg[X + j];
    if (j >= L - X) { const k = (j - (L - X)) / X; out[j] = seg[X + j] * Math.cos(k * Math.PI / 2) + seg[j - (L - X)] * Math.sin(k * Math.PI / 2); }
  }
  loudness(out, -26, -6);
  if (tk.db) for (let i = 0; i < out.length; i++) out[i] *= db2(tk.db);
  rooms[slot] = out;
  report.real.push(slot);
}

// ---- pack ----
function pack(entries, loop) {
  const GAP = 0.2, PAD = 0.3; // loops get a copy of their own tail and head around them
  const parts = []; let pos = 0; const sprite = {};
  for (const [name, b] of entries) {
    if (loop) {
      const p = Math.round(PAD * SR);
      parts.push([Math.round(pos * SR), b.slice(b.length - p)]); pos += PAD;
      sprite[name] = [Math.round(pos * 1000), Math.round(b.length / SR * 1000), true];
      parts.push([Math.round(pos * SR), b]); pos += b.length / SR;
      parts.push([Math.round(pos * SR), b.slice(0, p)]); pos += PAD + GAP;
    } else {
      sprite[name] = [Math.round(pos * 1000), Math.round(b.length / SR * 1000)];
      parts.push([Math.round(pos * SR), b]); pos += b.length / SR + GAP;
    }
  }
  const out = new Float32Array(Math.ceil(pos * SR) + 1);
  for (const [o, b] of parts) out.set(b, o);
  return { out, sprite, secs: pos };
}
function wav(out) {
  const w = Buffer.alloc(44 + out.length * 2);
  w.write('RIFF', 0); w.writeUInt32LE(36 + out.length * 2, 4); w.write('WAVEfmt ', 8);
  w.writeUInt32LE(16, 16); w.writeUInt16LE(1, 20); w.writeUInt16LE(1, 22); w.writeUInt32LE(SR, 24);
  w.writeUInt32LE(SR * 2, 28); w.writeUInt16LE(2, 32); w.writeUInt16LE(16, 34); w.write('data', 36); w.writeUInt32LE(out.length * 2, 40);
  for (let i = 0; i < out.length; i++) w.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(out[i] * 32767))), 44 + i * 2);
  return w;
}

const fxEntries = Object.entries(fx).flatMap(([slot, list]) => list.map((b, i) => [i ? `${slot}.${i}` : slot, b]));
const A = pack(fxEntries, false), B = pack(Object.entries(rooms), true);
await mkdir('public/a', { recursive: true });
for (const [name, P, kb] of [['sfx', A, ['32k', '48k']], ['rooms', B, ['24k', '40k']]]) {
  await writeFile(`private/${name}.wav`, wav(P.out));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `private/${name}.wav`, '-c:a', 'libopus', '-ac', '1', '-b:a', kb[0], `public/a/${name}.webm`]);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `private/${name}.wav`, '-c:a', 'libmp3lame', '-ac', '1', '-b:a', kb[1], `public/a/${name}.mp3`]);
}
await writeFile('src/audio/sprite.json', JSON.stringify({ sfx: A.sprite, rooms: B.sprite }) + '\n');
await writeFile('private/sfx-used.json', JSON.stringify([...used].sort(), null, 1) + '\n');

const kb = (f) => (statSync(f).size / 1024).toFixed(0) + ' KB';
console.log(`effects: ${fxEntries.length} takes in ${Object.keys(fx).length} slots, ${A.secs.toFixed(1)} s (${kb('public/a/sfx.webm')} webm, ${kb('public/a/sfx.mp3')} mp3)`);
console.log(`rooms:   ${Object.keys(rooms).length} loops, ${B.secs.toFixed(1)} s (${kb('public/a/rooms.webm')} webm, ${kb('public/a/rooms.mp3')} mp3)`);
console.log(`real recordings: ${report.real.join(', ')}`);
console.log(`synth by design: ${report.synth.join(', ') || 'none'}`);
console.log(report.weak.length ? `WEAK (no recording, synth fallback): ${report.weak.join(', ')}` : 'weak: none');
const unused = files.filter((f) => ![...used].includes(f));
if (unused.length) console.log(`unused raw files: ${unused.join(', ')}`);

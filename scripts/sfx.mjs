// Synthesizes every sound effect from scratch (no samples, nothing to license)
// and packs them into one sprite: public/a/sfx.webm + public/a/sfx.mp3,
// with offsets in src/audio/sprite.json.   node scripts/sfx.mjs
import { writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

const SR = 44100;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const noise = () => rnd() * 2 - 1;
const buf = (sec) => new Float32Array(Math.ceil(sec * SR));
const TAU = Math.PI * 2;

function biquad(type, f, q = 0.707) {
  let b0, b1, b2, a1, a2, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const set = (freq) => {
    const w = TAU * Math.min(freq, SR * 0.45) / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q);
    let n0, n1, n2; const d0 = 1 + al;
    if (type === 'lp') { n0 = (1 - c) / 2; n1 = 1 - c; n2 = n0; }
    else if (type === 'hp') { n0 = (1 + c) / 2; n1 = -(1 + c); n2 = n0; }
    else { n0 = al; n1 = 0; n2 = -al; } // band
    b0 = n0 / d0; b1 = n1 / d0; b2 = n2 / d0; a1 = (-2 * c) / d0; a2 = (1 - al) / d0;
  };
  set(f);
  const run = (x) => { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
  run.set = set;
  return run;
}
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));
function add(out, start, fn, dur) {
  const s0 = Math.floor(start * SR), n = Math.floor(dur * SR);
  for (let i = 0; i < n && s0 + i < out.length; i++) out[s0 + i] += fn(i / SR, i);
}
function bell(out, start, f, dur = 1.2, amp = 0.3, bright = 1) {
  const parts = [[1, 1], [2.76, 0.4 * bright], [5.4, 0.18 * bright], [8.93, 0.08 * bright]];
  add(out, start, (t) => parts.reduce((s, [m, a]) => s + a * Math.sin(TAU * f * m * t) * Math.exp(-t * (1.5 + m) / dur), 0) * amp * Math.min(1, t / 0.003), dur * 1.4);
}
function tone(out, start, f, dur, amp, wave = 'sine', a = 0.005) {
  add(out, start, (t) => {
    const ph = (f * t) % 1;
    const w = wave === 'tri' ? 1 - 4 * Math.abs(ph - 0.5) : Math.sin(TAU * ph);
    return w * amp * env(t, a, dur / 3);
  }, dur);
}
const normalize = (b, peak = 0.8) => { let m = 0; for (const v of b) m = Math.max(m, Math.abs(v)); if (m) for (let i = 0; i < b.length; i++) b[i] *= peak / m; return b; };
const fadeEdges = (b, ms = 6) => { const n = Math.floor(ms / 1000 * SR); for (let i = 0; i < n; i++) { b[i] *= i / n; b[b.length - 1 - i] *= i / n; } return b; };

const S = {};

S.tap = (() => { const b = buf(0.12); tone(b, 0, 1046, 0.1, 0.4); add(b, 0, (t) => noise() * 0.2 * Math.exp(-t * 400), 0.02); return normalize(b, 0.5); })();
S.unlock = (() => { const b = buf(1.4); bell(b, 0, 659, 1, 0.3, 0.6); bell(b, 0.14, 988, 1.1, 0.3, 0.6); return normalize(b, 0.6); })();
S.complete = (() => { const b = buf(1.8); [1047, 1319, 1568].forEach((f, i) => bell(b, i * 0.11, f, 1.1, 0.25, 0.5)); return normalize(b, 0.55); })();
S.sparkle = (() => { const b = buf(1.5); for (let i = 0; i < 16; i++) bell(b, rnd() * 0.7, 2400 + rnd() * 3200, 0.35, 0.08 + rnd() * 0.05, 0.2); return normalize(b, 0.45); })();
S.click = (() => { const b = buf(0.18); const f = biquad('band', 3200, 3); add(b, 0, (t) => f(noise()) * Math.exp(-t * 600), 0.03); tone(b, 0.002, 1400, 0.05, 0.3); return normalize(b, 0.5); })();
S.ding = (() => { const b = buf(2.4); bell(b, 0, 1568, 2, 0.35, 0.8); return normalize(b, 0.55); })();
S.sizzle = (() => {
  const b = buf(1.8); const f = biquad('hp', 3000, 0.7);
  add(b, 0, (t) => f(noise()) * 0.25 * Math.min(1, t / 0.2) * Math.min(1, (1.8 - t) / 0.5), 1.8);
  for (let i = 0; i < 40; i++) { const st = rnd() * 1.6; add(b, st, (t) => noise() * Math.exp(-t * 900) * 0.6, 0.01); }
  return normalize(b, 0.35);
})();
S.tile = (() => { const b = buf(0.12); const f = biquad('band', 2300, 4); add(b, 0, (t) => f(noise()) * Math.exp(-t * 300), 0.05); tone(b, 0, 320, 0.05, 0.35); return normalize(b, 0.45); })();
S.yes = (() => { const b = buf(1.4); bell(b, 0, 784, 0.9, 0.3, 0.5); bell(b, 0.16, 1047, 1.2, 0.35, 0.5); return normalize(b, 0.55); })();
S.thump = (() => { const b = buf(0.4); const f = biquad('lp', 400); add(b, 0, (t) => Math.sin(TAU * (90 - 40 * t) * t) * Math.exp(-t * 14) * 0.8 + f(noise()) * Math.exp(-t * 40) * 0.5, 0.4); return normalize(b, 0.6); })();
S.fanfare = (() => { const b = buf(1.3); [523, 659, 784, 1047].forEach((f, i) => tone(b, i * 0.09, f, i === 3 ? 0.9 : 0.25, 0.25, 'tri')); bell(b, 0.27, 2093, 0.6, 0.05, 0.3); return normalize(b, 0.5); })();
S.drip = (() => {
  const b = buf(1.6);
  const drop = (st, a) => add(b, st, (t) => Math.sin(TAU * (500 * t + 9000 * t * t)) * Math.exp(-t * 45) * a, 0.12);
  drop(0, 0.7); drop(0.55, 0.45);
  // cheap tiled-bathroom echo
  const d = Math.floor(0.11 * SR); for (let i = d; i < b.length; i++) b[i] += b[i - d] * 0.35;
  return normalize(b, 0.5);
})();
S.tick = (() => {
  // wall clock: a bright escapement "tick" and a lower "tock", with a little wooden case resonance
  const b = buf(1.25);
  const hit = (st, f, a) => {
    const bp = biquad('band', f, 6), body = biquad('band', f * 0.32, 9);
    add(b, st, (t) => { const n = noise() * Math.exp(-t * 900); return (bp(n) * 1.0 + body(n) * 1.6) * a + Math.sin(TAU * f * 0.5 * t) * Math.exp(-t * 260) * a * 0.15; }, 0.08);
  };
  for (let k = 0, t = 0.02; t < 1.1; k++, t += 0.25 + (rnd() - 0.5) * 0.012) hit(t, k % 2 ? 2300 : 3100, k % 2 ? 0.8 : 1);
  const d = Math.floor(0.017 * SR); for (let i = d; i < b.length; i++) b[i] += b[i - d] * 0.22; // small case echo
  return normalize(b, 0.5);
})();
S.pad = (() => {
  const b = buf(3.4);
  [196, 246.9, 293.7, 370].forEach((f, i) => add(b, 0, (t) => (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * f * 1.003 * t)) * 0.2 * Math.min(1, t / 1.2) * Math.min(1, (3.4 - t) / 1.4) * (1 + 0.2 * Math.sin(TAU * (0.3 + i * 0.1) * t)), 3.4));
  return normalize(b, 0.35);
})();
S.hum = (() => { const b = buf(1.4); add(b, 0, (t) => (Math.sin(TAU * 120 * t) * 0.5 + Math.sin(TAU * 240 * t) * 0.25 + Math.sin(TAU * 360 * t) * 0.1) * Math.min(1, t / 0.3) * Math.min(1, (1.4 - t) / 0.5), 1.4); return normalize(b, 0.25); })();
S.chime = (() => { const b = buf(3); bell(b, 0, 1760, 2.4, 0.4, 0.35); bell(b, 0.004, 2637, 1.8, 0.1, 0.2); return normalize(b, 0.55); })();
S.pour = (() => {
  const b = buf(1.8); const f = biquad('band', 500, 8);
  add(b, 0, (t) => { f.set(380 + 500 * t + 120 * Math.sin(TAU * 11 * t)); return f(noise()) * Math.min(1, t / 0.1) * Math.min(1, (1.8 - t) / 0.4); }, 1.8);
  return normalize(b, 0.45);
})();
S.ice = (() => { const b = buf(1); for (let i = 0; i < 14; i++) bell(b, rnd() * 0.75, 1800 + rnd() * 2600, 0.08, 0.2 + rnd() * 0.2, 0.6); return normalize(b, 0.45); })();
S.pop = (() => { const b = buf(0.16); add(b, 0, (t) => Math.sin(TAU * (520 - 1800 * t) * t) * Math.exp(-t * 40), 0.14); add(b, 0, (t) => noise() * Math.exp(-t * 500) * 0.3, 0.02); return normalize(b, 0.5); })();
S.keys = (() => {
  const b = buf(1.3); const lp = biquad('lp', 1800);
  let t0 = 0; while (t0 < 1.15) { const a = 0.5 + rnd() * 0.5; add(b, t0, (t) => lp(noise()) * Math.exp(-t * 200) * a + Math.sin(TAU * 190 * t) * Math.exp(-t * 90) * a * 0.6, 0.06); t0 += 0.07 + rnd() * 0.09; }
  return normalize(b, 0.45);
})();
S.shutter = (() => { const b = buf(0.4); const f = biquad('band', 2600, 2); add(b, 0, (t) => f(noise()) * Math.exp(-t * 250), 0.04); add(b, 0.13, (t) => f(noise()) * Math.exp(-t * 180), 0.05); add(b, 0.02, (t) => Math.sin(TAU * 900 * t) * 0.08, 0.1); return normalize(b, 0.5); })();
S.pluck = (() => {
  // soft plucked string (Karplus-Strong), for finding a lemon
  const b = buf(1.0); const f = 784, n = Math.round(SR / f); const ring = new Float32Array(n).map(() => noise() * 0.5);
  let k = 0; add(b, 0, (t) => { const i = k % n, j = (k + 1) % n; const v = ring[i]; ring[i] = (ring[i] + ring[j]) * 0.4985; k++; return v * Math.min(1, t / 0.002); }, 1.0);
  return normalize(b, 0.4);
})();
S.whoosh = (() => { const b = buf(2.2); const f = biquad('band', 300, 1.2); add(b, 0, (t) => { f.set(200 + 1600 * Math.sin(Math.PI * t / 2.2)); return f(noise()) * Math.sin(Math.PI * t / 2.2) ** 2; }, 2.2); return normalize(b, 0.3); })();
S.burst = (() => { const b = buf(1.8); const f = biquad('lp', 1200); add(b, 0, (t) => f(noise()) * Math.exp(-t * 6), 0.8); for (let i = 0; i < 18; i++) bell(b, 0.05 + rnd() * 0.8, 2000 + rnd() * 3500, 0.4, 0.07, 0.2); return normalize(b, 0.5); })();
S.locked = (() => { const b = buf(0.5); bell(b, 0, 880, 0.25, 0.25, 0.3); bell(b, 0.09, 740, 0.3, 0.2, 0.3); return normalize(b, 0.35); })();

// ---- pack ----
const gap = 0.25;
let total = 0; for (const k in S) total += S[k].length / SR + gap;
const out = new Float32Array(Math.ceil(total * SR));
const sprite = {}; let pos = 0;
for (const [k, v] of Object.entries(S)) {
  fadeEdges(v);
  out.set(v, Math.floor(pos * SR));
  sprite[k] = [Math.round(pos * 1000), Math.round((v.length / SR) * 1000)];
  pos += v.length / SR + gap;
}
const wav = Buffer.alloc(44 + out.length * 2);
wav.write('RIFF', 0); wav.writeUInt32LE(36 + out.length * 2, 4); wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(SR, 24);
wav.writeUInt32LE(SR * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(out.length * 2, 40);
for (let i = 0; i < out.length; i++) wav.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(out[i] * 32767))), 44 + i * 2);

await mkdir('public/a', { recursive: true });
await mkdir('private', { recursive: true });
await writeFile('private/sfx.wav', wav);
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', 'private/sfx.wav', '-c:a', 'libopus', '-ac', '1', '-b:a', '28k', 'public/a/sfx.webm']);
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', 'private/sfx.wav', '-c:a', 'libmp3lame', '-ac', '1', '-b:a', '40k', 'public/a/sfx.mp3']);
await writeFile('src/audio/sprite.json', JSON.stringify(sprite) + '\n');
console.log(Object.keys(S).length, 'sounds,', total.toFixed(1), 's');

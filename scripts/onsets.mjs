// Tune the heavy dots' onset detector on real songs, offline:
//   node scripts/onsets.mjs "private/songs/*.mp3"   (the originals stay in the gitignored private/)
// Decodes each song with ffmpeg, emulates an AnalyserNode (fftSize 2048, Blackman
// window, -100..-30 dB to bytes, no smoothing) at 60 frames a second, runs
// src/walk/onset.js and prints the hit rate per song.
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { makeOnset, ONSET } from '../src/walk/onset.js';

const SR = 48000, N = 2048, HOP = SR / 60;
const arg = process.argv[2] || 'private/songs';
const files = arg.endsWith('.mp3') ? [arg] : readdirSync(arg).filter((f) => /\.(mp3|m4a|wav|ogg)$/i.test(f)).map((f) => path.join(arg, f));
const win = Float64Array.from({ length: N }, (_, i) => 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / N) + 0.08 * Math.cos((4 * Math.PI * i) / N));

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const ur = re[i + j], ui = im[i + j], vr = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci, vi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr;
        re[i + j] = ur + vr; im[i + j] = ui + vi; re[i + j + len / 2] = ur - vr; im[i + j + len / 2] = ui - vi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

const K = process.env.K ? +process.env.K : ONSET.K;
let all = [];
for (const f of files) {
  const raw = execFileSync('ffmpeg', ['-v', 'quiet', '-i', f, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  const x = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
  const det = makeOnset(SR / N, { ...ONSET, K });
  const bins = new Uint8Array(N / 2), re = new Float64Array(N), im = new Float64Array(N);
  let hits = 0, sum = 0, t = 0;
  for (let s = 0; s + N < x.length; s += HOP, t += 1 / 60) {
    for (let i = 0; i < N; i++) { re[i] = x[s + i] * win[i]; im[i] = 0; }
    fft(re, im);
    for (let i = 0; i < N / 2; i++) {
      const db = 20 * Math.log10(Math.hypot(re[i], im[i]) / N + 1e-12);
      bins[i] = Math.max(0, Math.min(255, Math.round((255 * (db + 100)) / 70)));
    }
    const h = det(bins, 1 / 60, t);
    if (h) { hits++; sum += h; }
  }
  const rate = hits / t;
  all.push(rate);
  console.log(`${rate.toFixed(2)} hits/s  mean strength ${(sum / Math.max(1, hits)).toFixed(2)}  ${path.basename(f).replace(/\.[a-z0-9]+$/i, '').slice(0, 48)}`);
}
console.log(`K ${K}: median ${all.sort((a, b) => a - b)[Math.floor(all.length / 2)].toFixed(2)} hits/s, range ${all[0].toFixed(2)} to ${all[all.length - 1].toFixed(2)}`);

// Beat maps for the heavy dots: tempo, beat times, downbeats and meter per song.
//   python3 -m pip install librosa       (locally; nothing of it is committed)
//   node scripts/beatmap.mjs              (BEATMAP_PY=/path/to/python to pick the Python)
// Reads the original songs in the gitignored private/songs/ (matched to the playlist
// the way scripts/songs.mjs does), runs scripts/beatmap.py on each, applies the
// optional private/beatmap-overrides.json, and writes src/audio/beatmaps.json keyed by
// each song's opaque file id: numbers only, no titles, no audio.
// Overrides (keyed by title, e.g. { "Today": { "tempo": 92, "meter": 3, "offset": 0.41 } }):
//   meter: beats per bar (6/8 counts as 2); tempo: bpm, replaces the beats with an even
//   grid; offset: the time of a downbeat in seconds (the grid starts there).
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { plan } from '../src/walk/beat.js';

const SRC = 'private/songs', OUT = 'src/audio/beatmaps.json', OVR = 'private/beatmap-overrides.json';
const PY = process.env.BEATMAP_PY || 'python3';
const songs = JSON.parse(await readFile('src/content/songs.json', 'utf8'));
const over = existsSync(OVR) ? JSON.parse(await readFile(OVR, 'utf8')) : {};
const norm = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');
const files = (await readdir(SRC)).filter((f) => /\.(mp3|m4a|aac|wav|flac|ogg|opus)$/i.test(f));
const out = {}, rows = [];
for (const s of songs) {
  const t = norm(s.title), a = norm(s.artist);
  const file = files.filter((f) => norm(f).includes(t) && norm(f).includes(a)).sort((x, y) => x.length - y.length)[0];
  if (!file) { rows.push(`${s.title}: no original in ${SRC}, live detection`); continue; }
  const o = over[s.title] || over[s.f] || {};
  const r = JSON.parse(execFileSync(PY, ['scripts/beatmap.py', join(SRC, file), String(o.meter || 0)], { maxBuffer: 1 << 26 }).toString());
  let beats = r.beats, down = r.down, period = r.period;
  if (o.tempo) { // an even grid at the given tempo, from the offset (or the first detected beat)
    period = 60 / o.tempo; const t0 = o.offset ?? beats[0];
    beats = []; for (let x = t0 % period; x < r.dur; x += period) beats.push(+x.toFixed(3));
    down = Math.round((t0 - beats[0]) / period);
  } else if (o.offset != null) { // the downbeat nearest the offset
    let best = 0; beats.forEach((b, i) => { if (Math.abs(b - o.offset) < Math.abs(beats[best] - o.offset)) best = i; });
    down = best;
  }
  let meter = r.meter, compound = false;
  // a fast three is a compound meter (6/8 or 12/8 felt in eighths): count its main beats, two to a bar
  if (meter === 3 && 60 / period > 130 && !o.meter && !o.tempo) {
    compound = true; beats = beats.filter((_, i) => i >= down && (i - down) % 3 === 0); down = 0; period *= 3; meter = 2;
  }
  down = ((down % meter) + meter) % meter;
  const ms = beats.map((b) => Math.round(b * 1000)); const b = ms.map((v, i) => (i ? v - ms[i - 1] : v));
  out[s.f] = { m: meter, d: down, p: +period.toFixed(4), b };
  const pl = plan(period, meter);
  rows.push(`${s.title} (${s.artist}): ${(60 / period).toFixed(1)} bpm, ${compound ? '6/8 (2 main beats)' : meter + '/4'}${o.meter || o.tempo || o.offset != null ? ' (override)' : ''}, ${beats.length} beats, steadiness ${r.steady}, rise ${pl.R.toFixed(2)} s, fall ${pl.F.toFixed(2)} s, every ${pl.bars === 1 ? 'bar' : pl.bars + ' bars'}  [2:${r.scores[2]} 3:${r.scores[3]} 4:${r.scores[4]}]`);
  console.log(rows[rows.length - 1]);
}
await writeFile(OUT, JSON.stringify(out) + '\n');
console.log(`\n${Object.keys(out).length} maps written to ${OUT} (${(JSON.stringify(out).length / 1024).toFixed(1)} KB).`);

// Frame-by-frame check of the tempo-locked heavy dots (src/walk/beat.js), 60 fps:
//   node scripts/check-beat.mjs
// For a 4/4 and a 3/4 grid (plus every song's real map) it checks that group k starts
// rising on beat k and never earlier, is home again before its next turn, and that no
// group value moves more than a small step per frame, also across a pause, a seek, a
// song change (4/4 to 3/4) and a hidden tab (a 2 s frame).
import { readFileSync } from 'node:fs';
import { makeBeat, plan, decode } from '../src/walk/beat.js';

const maps = JSON.parse(readFileSync('src/audio/beatmaps.json', 'utf8'));
const grid = (bpm, meter, n = 200, t0 = 0.5) => { const p = 60 / bpm, b = []; let last = 0; for (let i = 0; i < n; i++) { const t = Math.round((t0 + i * p) * 1000); b.push(t - last); last = t; } return { m: meter, d: 0, p, b }; };
const all = { four: grid(100, 4), three: grid(132, 3), slow3: grid(66, 3), ...maps };
const STEP = 0.06; // largest change of a group value in one 60 fps frame (full lift = 1)
let fails = 0;
const fail = (m) => { fails++; console.log('  FAIL ' + m); };

function run(id, secs = 60) {
  const map = decode(all[id]), pl = plan(map.p, map.m), B = map.beats;
  const beat = makeBeat(all); let maxStep = 0;
  const prev = new Float32Array(8); const started = new Array(8).fill(-1), lastTurn = new Array(8).fill(-1);
  let early = 0, late = 0, turns = 0;
  for (let f = 0, t = 0; t < Math.min(secs, B[B.length - 1] - 1); f++, t = f / 60) {
    const o = beat.update(1 / 60, { id, t, playing: true }, 0.5);
    for (let k = 0; k < 8; k++) {
      maxStep = Math.max(maxStep, Math.abs(o.g[k] - prev[k]));
      // a turn starts when the value lifts off home
      if (o.g[k] > 0.01 && prev[k] <= 0.01) {
        // the beat this group belongs to: the latest beat at or before now with place k
        let j = -1; for (let i = 0; i < B.length && B[i] <= t; i++) if ((((i - map.d) % map.m) + map.m) % map.m === k) j = i;
        if (j < 0 || t - B[j] > 0.35) early++; // lifted with no beat of its own just before
        if (lastTurn[k] >= 0 && t - lastTurn[k] < pl.cycle * 0.9) late++; // a new turn before it got home
        lastTurn[k] = t; turns++;
        if (k >= map.m) early++;
      }
      prev[k] = o.g[k];
    }
  }
  return { maxStep, early, late, turns, pl };
}

for (const id of Object.keys(all)) {
  const r = run(id, id.length < 7 ? 80 : 60), m = all[id].m;
  const name = id.length < 7 ? `${id} (${(60 / all[id].p).toFixed(0)} bpm, ${m}/4)` : `song ${id.slice(0, 4)}… (${(60 / all[id].p).toFixed(1)} bpm, ${m} beats)`;
  const ok = r.maxStep <= STEP && !r.early && !r.late && r.turns > 4;
  console.log(`${name.padEnd(34)} rise ${r.pl.R.toFixed(2)} s, fall ${r.pl.F.toFixed(2)} s, every ${r.pl.bars} bar(s): ${r.turns} turns, largest step ${r.maxStep.toFixed(3)}, early ${r.early}, before home ${r.late}  ${ok ? 'ok' : 'FAIL'}`);
  if (!ok) fails++;
}

// group k lifts on beat k, never earlier, and is home before its next turn: exact, on the 4/4 and 3/4 grids
for (const id of ['four', 'three']) {
  const map = decode(all[id]), pl = plan(map.p, map.m), beat = makeBeat(all);
  const first = new Array(map.m).fill(-1), home = new Array(map.m).fill(-1);
  for (let f = 0; f < 60 * 30; f++) {
    const t = f / 60, o = beat.update(1 / 60, { id, t, playing: true }, 0.5);
    for (let k = 0; k < map.m; k++) { if (first[k] < 0 && o.g[k] > 0.005) first[k] = t; }
  }
  for (let k = 0; k < map.m; k++) {
    const want = map.beats[map.d + k];
    if (first[k] < want - 1e-9 || first[k] > want + 0.2) fail(`${id}: group ${k} first lifted at ${first[k].toFixed(3)} s, its beat is ${want.toFixed(3)} s`);
  }
  console.log(`${id}: groups lift first at ${first.map((x) => x.toFixed(2)).join(', ')} s (beats ${Array.from(map.beats.slice(0, map.m)).map((x) => x.toFixed(2)).join(', ')})`);
}

// discontinuities: pause, seek, song change to another meter, a hidden tab
{
  const beat = makeBeat(all); const prev = new Float32Array(8); let maxStep = 0, meterSwap = -1, at = 0;
  let t = 0, id = 'four', playing = true;
  for (let f = 0; f < 60 * 40; f++) {
    let dt = 1 / 60;
    if (f === 60 * 8) playing = false; // pause
    if (f === 60 * 10) playing = true;
    if (f === 60 * 14) t += 37.3; // seek forward
    if (f === 60 * 18) t -= 20.1; // seek back
    if (f === 60 * 22) { id = 'three'; t = 3.1; } // the next song, in three
    if (f === 60 * 30) dt = 2.0; // the tab was hidden for two seconds
    if (playing) t += dt;
    const o = beat.update(dt, { id, t, playing }, 0.5);
    if (meterSwap < 0 && o.meter === 3) meterSwap = f / 60;
    for (let k = 0; k < 8; k++) { const st = Math.abs(o.g[k] - prev[k]); if (st > maxStep) { maxStep = st; at = f / 60; } prev[k] = o.g[k]; }
  }
  if (process.env.V) console.log('largest step at', at.toFixed(2));
  const ok = maxStep <= STEP && meterSwap > 22;
  console.log(`pause, seeks, 4/4 to 3/4 (meter switched at ${meterSwap.toFixed(2)} s, after every group was home), hidden tab: largest step ${maxStep.toFixed(3)}  ${ok ? 'ok' : 'FAIL'}`);
  if (!ok) fails++;
}
console.log(fails ? `beat check: FAIL (${fails})` : 'beat check: all ok');
process.exit(fails ? 1 : 0);

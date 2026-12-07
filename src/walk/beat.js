// Tempo-locked heavy dots (round 5). The heavy dots (8% of all dots) are split evenly
// into N groups, one per beat of the bar (N = the song's meter: 4 in 4/4, 3 in 3/4,
// 6/8 counts as 2). On its own beat a group rises, vertical and floaty (an ease-out
// over about one beat, never under 0.7 s), then floats back down to exactly where it
// started over the rest of its cycle (never under 2 s), home before its next turn.
// If a bar is too short for those minimums, the groups act on every other bar (or
// every third), never faster.
//
// The beat grid comes from an offline beat map per song (src/audio/beatmaps.json,
// written by scripts/beatmap.mjs, keyed by the song's opaque file id), followed from
// the audio element's currentTime, so seeking, pausing and song changes stay in sync.
// A song without a map falls back to live onsets (60 to 600 Hz) counted in fours.
// The 60 to 600 Hz energy only scales how high each lift goes (against the song's own
// running level, at least 35%).
//
// Pure apart from the state it is given, so scripts/check-beat.mjs runs this exact code.
// Nothing jumps: the curve itself starts and ends at rest; anything that would jump it
// (a seek, a song change, a hidden tab) is carried by an offset that a critically damped
// spring takes back to zero (the frame step clamped at 1/30 s), and a meter change first
// eases every group home before the split changes.
export const MIN_RISE = 0.7, MIN_FALL = 2, MAX_GROUPS = 8, AMP_FLOOR = 0.35;

// rise and fall for a song: rise about one beat, fall the rest of the cycle
export function plan(period, meter) {
  const P = Math.max(0.2, period), N = Math.max(1, Math.min(MAX_GROUPS, meter));
  const R = Math.max(MIN_RISE, P), M = 0.04; // home a moment before its next turn
  let bars = 1;
  while (R + Math.max(MIN_FALL, (N - 1) * P - M) + M > bars * N * P + 1e-6 && bars < 4) bars++;
  const cycle = bars * N * P;
  const F = Math.max(MIN_FALL, cycle - R - M);
  return { R, F, bars, cycle, N, P };
}

// one group's shape against the time since its beat: 0 at home, 1 at the top
export function curve(s, R, F) {
  if (s <= 0) return 0;
  if (s < R) { const x = s / R, y = 1 - x; return 1 - y * y * y * (1 + 3 * x); } // the lift: starts at rest, fastest a third of the way, eases out
  const x = (s - R) / F;
  if (x >= 1) return 0;
  return 0.5 + 0.5 * Math.cos(Math.PI * x); // ease in and out: the slow float down
}

// decode a map entry: { m: meter, d: index of the first downbeat, p: period s, b: [ms deltas] }
export function decode(e) {
  if (!e || e.beats) return e;
  const beats = new Float64Array(e.b.length); let t = 0;
  for (let i = 0; i < e.b.length; i++) { t += e.b[i]; beats[i] = t / 1000; }
  return Object.assign(e, { beats });
}

// last beat index at or before t (binary search), -1 before the first
export function beatAt(beats, t) {
  let lo = 0, hi = beats.length - 1, r = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (beats[mid] <= t) { r = mid; lo = mid + 1; } else hi = mid - 1; }
  return r;
}

// The groups' target values at time t of a mapped song (before the followers).
// out[k] = curve of group k since its most recent turn; turns: beats whose place in
// the bar is k, on every `bars`-th bar.
export function targets(map, t, out, pl = plan(map.p, map.m)) {
  out.fill(0);
  const B = map.beats, N = pl.N, i = beatAt(B, t);
  if (i < 0) return out;
  for (let k = 0; k < N; k++) {
    // the newest j <= i with (j - d) mod N = k and its bar index a multiple of `bars`
    const rel = i - map.d;
    let j = map.d + Math.floor((rel - k) / N) * N + k; // place k in this bar or the last
    if (j > i) j -= N;
    while (j >= 0 && ((((j - map.d - k) / N) % pl.bars) + pl.bars) % pl.bars !== 0) j -= N;
    if (j < 0) continue;
    // the cycle may stretch past a slower rubato beat: still bounded by its own fall
    out[k] = curve(t - B[j], pl.R, pl.F);
  }
  return out;
}

// The runtime driver. update() is called once a frame with:
//   dt: seconds since the last frame; song: { id, t, playing } or null;
//   band: 60 to 600 Hz energy now (0..1); hit: a live onset this frame (fallback only)
// It returns { g: Float32Array(8) smoothed group values (0..1, times this beat's
// amplitude), meter, beat (index), mapped }.
export function makeBeat(maps = {}) {
  const tgt = new Float32Array(MAX_GROUPS), val = new Float32Array(MAX_GROUPS), vel = new Float32Array(MAX_GROUPS);
  const off = new Float32Array(MAX_GROUPS), last = new Float32Array(MAX_GROUPS);
  const amp = new Float32Array(MAX_GROUPS).fill(1), lastTurn = new Float64Array(MAX_GROUPS).fill(-1);
  let meter = 4, want = 4, id = null, map = null, pl = plan(0.5, 4), avg = 0, gate = 0;
  const live = { n: 0, last: -9, period: 0.55, turns: new Float64Array(MAX_GROUPS).fill(-99) };
  const out = { g: val, meter, beat: -1, mapped: false, plan: pl, log: null };
  const W = 6; // the spring that absorbs a jump: a full lift glides away in about a second
  out.update = (dt0, song, band = 0, hit = 0, now = 0) => {
    const dt = Math.min(Math.max(dt0, 0), 1 / 30);
    // the song's running level in the band, for the lift's height
    avg = avg ? avg + (band - avg) * (1 - Math.exp(-dt / 6)) : band;
    if ((song?.id ?? null) !== id) {
      id = song?.id ?? null; map = id && maps[id] ? decode(maps[id]) : null;
      want = map ? Math.max(1, Math.min(MAX_GROUPS, map.m)) : 4;
      pl = map ? plan(map.p, want) : plan(live.period, 4);
      live.n = 0; live.turns.fill(-99); lastTurn.fill(-1);
      out.mapped = !!map;
    }
    const playing = !!(song && song.playing);
    // a meter change waits until every group is home, so no dot ever changes group mid-air
    const changing = want !== meter;
    gate += ((playing && !changing ? 1 : 0) - gate) * (1 - Math.exp(-dt * 2.2));
    if (changing && gate < 0.02 && val.every((v) => Math.abs(v) < 0.004)) { meter = want; pl = map ? plan(map.p, meter) : plan(live.period, meter); }
    out.meter = meter; out.plan = pl;
    tgt.fill(0);
    if (playing && !changing) {
      if (map) {
        targets(map, song.t, tgt, pl);
        const i = beatAt(map.beats, song.t); out.beat = i;
        // a new turn: latch its height from the band energy right now
        if (i >= 0) {
          const k = (((i - map.d) % meter) + meter) % meter;
          if (lastTurn[k] !== i && tgt[k] > 0 && song.t - map.beats[i] < 0.25) {
            lastTurn[k] = i; amp[k] = Math.max(AMP_FLOOR, Math.min(1, avg > 1e-4 ? (band / avg) * 0.7 : 1));
            if (out.log) out.log.push(`${k}@${song.t.toFixed(2)}`);
          }
        }
      } else {
        // live: accepted onsets are beats, counted in fours; the period follows them
        if (hit && now - live.last > 0.25) {
          const gap = now - live.last; live.last = now;
          if (gap < 1.5) live.period += (Math.max(0.3, Math.min(1.2, gap)) - live.period) * 0.2;
          const k = live.n % meter, bar = Math.floor(live.n / meter); live.n++;
          pl = plan(live.period, meter);
          if (bar % pl.bars === 0 && now - live.turns[k] > pl.R + pl.F) { live.turns[k] = now; amp[k] = Math.max(AMP_FLOOR, Math.min(1, avg > 1e-4 ? (band / avg) * 0.7 : 1)); }
          out.beat = live.n;
        }
        for (let k = 0; k < meter; k++) tgt[k] = curve(now - live.turns[k], pl.R, pl.F);
      }
    }
    for (let k = 0; k < MAX_GROUPS; k++) {
      const x = tgt[k] * amp[k] * gate;
      // the curve moves at most about 2.6/s; anything faster is a jump (seek, song change,
      // hidden tab): carry it in the offset so the value itself stays put
      const d = x - last[k]; last[k] = x;
      // (against the real time since the last frame, so a slow device is not mistaken for a
      // jump; a frame over 0.2 s means the tab was hidden)
      if (dt0 > 0.2 || Math.abs(d) > 2.7 * Math.min(dt0, 0.2) + 0.004) off[k] -= d;
      for (let t = dt; t > 1e-6; t -= 1 / 120) {
        const h = Math.min(t, 1 / 120);
        vel[k] += (-W * W * off[k] - 2 * W * vel[k]) * h; off[k] += vel[k] * h;
      }
      val[k] = Math.max(0, x + off[k]);
    }
    return out;
  };
  return out;
}

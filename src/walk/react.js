// Listens to whatever is playing (a tap on Howler's master gain) and turns it into
// smooth drivers for the dots. Nothing here jumps: every value goes through a
// smoother or a spring, with the frame step clamped at 1/30 s, so a dropped frame
// or a refocused tab cannot teleport anything.
//  - heavy dots (round 5): tempo-locked, one group per beat of the bar, from the song's
//    offline beat map (src/walk/beat.js); the 60 to 600 Hz energy only sets how high
//    each lift goes. Songs without a map fall back to live onsets in that band.
//  - swell: smoothed loudness, a slow lift for the regular dots
//  - light: mids and treble (2-8 kHz), from a smoothed analyser
//  - on: is anything playing, faded over about a second
import { makeOnset, ONSET } from './onset.js';
import { makeBeat } from './beat.js';
import maps from '../audio/beatmaps.json';

export function makeReactor(ctx, master, songNow = () => null) {
  const an = ctx.createAnalyser(); // raw, for the fallback onsets
  an.fftSize = 2048; an.smoothingTimeConstant = 0;
  const sm = ctx.createAnalyser(); // smoothed, for the swell, the lift heights and the light dots
  sm.fftSize = 1024; sm.smoothingTimeConstant = 0.8;
  master.connect(an); master.connect(sm);
  const raw = new Uint8Array(an.frequencyBinCount), bins = new Uint8Array(sm.frequencyBinCount), wave = new Float32Array(sm.fftSize);
  const hz = ctx.sampleRate / sm.fftSize;
  const band = (lo, hi) => [Math.max(1, Math.floor(lo / hz)), Math.max(Math.floor(lo / hz) + 1, Math.floor(hi / hz))];
  const B = band(20, 250), L = band(2000, 8000), H = band(60, 600);
  const onset = makeOnset(ctx.sampleRate / an.fftSize, { ...ONSET, hi: 600 });
  const beat = makeBeat(maps);
  const out = { bass: 0, light: 0, loud: 0, on: 0, energy: 0, low: 0, beat, onsets: 0 };
  const avg = ([a, b]) => { let s = 0; for (let i = a; i < b; i++) s += bins[i]; return s / ((b - a) * 255); };
  const follow = (cur, x, dt, up, down) => cur + (x - cur) * (1 - Math.exp(-dt * (x > cur ? up : down)));
  let rms = 0, quiet = 0, lastId = null;
  out.update = (dt0, now) => {
    const dt = Math.min(dt0, 1 / 30);
    an.getByteFrequencyData(raw); sm.getByteFrequencyData(bins); sm.getFloatTimeDomainData(wave);
    let e = 0; for (let i = 0; i < wave.length; i += 2) e += wave[i] * wave[i];
    const level = Math.sqrt(e / (wave.length / 2));
    out.bass = follow(out.bass, avg(B), dt, 8, 3);
    out.light = follow(out.light, avg(L) * 2.2, dt, 3, 1.2); // soft songs: lift the treble
    out.low = follow(out.low, avg(H), dt, 6, 2); // 60 to 600 Hz, smoothed: how high a lift goes
    const playing = level > 0.004;
    quiet = playing ? 0 : quiet + dt;
    out.on = follow(out.on, playing || quiet < 0.4 ? 1 : 0, dt, 1.1, 0.9); // about a second either way
    rms = rms ? follow(rms, level, dt, 0.15, 0.15) : level;
    out.loud = follow(out.loud, playing ? Math.min(1.4, level / Math.max(rms, 1e-3)) * 0.6 : 0, dt, 0.9, 0.5);
    out.energy = out.loud;
    const song = songNow();
    if ((song?.id ?? null) !== lastId) { lastId = song?.id ?? null; onset.reset(); }
    // live onsets only matter for a song without a map
    const hit = song && !maps[song.id] && playing ? onset(raw, dt, now) : 0;
    if (hit) out.onsets++;
    beat.update(dt0, song && { ...song, playing: song.playing && playing }, out.low, hit, now);
    return out;
  };
  return out;
}

export function testTone(ctx, master) {
  const g = ctx.createGain(); g.gain.value = 0.18; g.connect(master);
  let t = ctx.currentTime + 0.1, alive = true;
  const noise = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate); const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const step = 60 / 112 / 2;
  let i = 0;
  const tick = () => {
    if (!alive) return;
    while (t < ctx.currentTime + 0.3) {
      if (i % 2 === 0) { const o = ctx.createOscillator(), e = ctx.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18); e.gain.setValueAtTime(0.9, t); e.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(e).connect(g); o.start(t); o.stop(t + 0.32); }
      const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), e2 = ctx.createGain(); s.buffer = noise; hp.type = 'highpass'; hp.frequency.value = 7000; e2.gain.value = 0.25; s.connect(hp).connect(e2).connect(g); s.start(t);
      t += step; i++;
    }
    setTimeout(tick, 100);
  };
  tick();
  return () => { alive = false; g.disconnect(); };
}

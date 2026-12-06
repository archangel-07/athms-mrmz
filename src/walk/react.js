// Listens to whatever is playing (a tap on Howler's master gain) and turns it into
// smooth drivers for the dots. Nothing here jumps: every value goes through a
// damped spring or an attack and release smoother, with the frame step clamped
// at 1/30 s so a dropped frame or a refocused tab cannot teleport anything.
//  - onsets (src/walk/onset.js: spectral flux 60 Hz to 6 kHz) push the heavy dots.
//    Two critically damped springs, vertical and horizontal, take turns: a hit kicks
//    the next group with a velocity impulse (it rises, peaks after about 0.8 s and
//    settles back over 3 to 5 s with no overshoot). A hit that lands while the other
//    group is still out sends that one home faster (still continuous).
//  - swell: smoothed loudness, a slow lift between hits
//  - light: mids and treble (2-8 kHz), from a smoothed analyser
//  - on: is anything playing, faded over about a second
import { makeOnset } from './onset.js';

export function makeReactor(ctx, master) {
  const an = ctx.createAnalyser(); // raw, for the flux
  an.fftSize = 2048; an.smoothingTimeConstant = 0;
  const sm = ctx.createAnalyser(); // smoothed, for the swell and the light dots
  sm.fftSize = 1024; sm.smoothingTimeConstant = 0.8;
  master.connect(an); master.connect(sm);
  const raw = new Uint8Array(an.frequencyBinCount), bins = new Uint8Array(sm.frequencyBinCount), wave = new Float32Array(sm.fftSize);
  const hz = ctx.sampleRate / sm.fftSize;
  const band = (lo, hi) => [Math.max(1, Math.floor(lo / hz)), Math.max(Math.floor(lo / hz) + 1, Math.floor(hi / hz))];
  const B = band(20, 250), L = band(2000, 8000);
  const onset = makeOnset(ctx.sampleRate / an.fftSize);
  const out = { bass: 0, light: 0, loud: 0, on: 0, kickV: 0, kickH: 0, energy: 0, onsets: 0, hits: [] };
  const avg = ([a, b]) => { let s = 0; for (let i = a; i < b; i++) s += bins[i]; return s / ((b - a) * 255); };
  const follow = (cur, x, dt, up, down) => cur + (x - cur) * (1 - Math.exp(-dt * (x > cur ? up : down)));
  // heavy springs: x displacement (peak about the hit's strength), v velocity
  const W = 1.2, WF = 3.0; // settle in about 4 s; the fast return when a new hit comes
  const sp = [{ x: 0, v: 0, p: 0, fast: false }, { x: 0, v: 0, p: 0, fast: false }];
  let cur = 1, rms = 0, quiet = 0;
  const step = (s, dt) => {
    const w = s.fast ? WF : W;
    for (let t = dt; t > 1e-6; t -= 1 / 120) {
      const h = Math.min(t, 1 / 120);
      const dv = s.p * (1 - Math.exp(-h / 0.12)); s.p -= dv; // a hit is a push over about 0.12 s, so the rise starts smoothly
      s.v += dv + (-w * w * s.x - 2 * w * s.v) * h; s.x += s.v * h;
    }
    if (s.fast && s.p < 0.01 && Math.abs(s.x) < 0.01 && Math.abs(s.v) < 0.05) s.fast = false;
  };
  out.update = (dt0, now) => {
    const dt = Math.min(dt0, 1 / 30);
    an.getByteFrequencyData(raw); sm.getByteFrequencyData(bins); sm.getFloatTimeDomainData(wave);
    let e = 0; for (let i = 0; i < wave.length; i += 2) e += wave[i] * wave[i];
    const level = Math.sqrt(e / (wave.length / 2));
    out.bass = follow(out.bass, avg(B), dt, 8, 3);
    out.light = follow(out.light, avg(L) * 2.2, dt, 3, 1.2); // soft songs: lift the treble
    const playing = level > 0.004;
    quiet = playing ? 0 : quiet + dt;
    out.on = follow(out.on, playing || quiet < 0.4 ? 1 : 0, dt, 1.1, 0.9); // about a second either way
    // swell: loudness against this song's own running level, so quiet songs still lift
    rms = rms ? follow(rms, level, dt, 0.15, 0.15) : level;
    out.loud = follow(out.loud, playing ? Math.min(1.4, level / Math.max(rms, 1e-3)) * 0.6 : 0, dt, 0.9, 0.5);
    out.energy = out.loud;
    if (!playing && quiet > 1.5) onset.reset(); // a new song (or a seek after a pause) learns again
    const hit = playing ? onset(raw, dt, now) : 0;
    if (hit) {
      out.onsets++; out.hits.push(now);
      const prev = sp[cur];
      if (Math.abs(prev.x) > 0.05) prev.fast = true; // still out: home through origin, faster
      cur ^= 1; const s = sp[cur]; s.fast = false;
      s.p += W * Math.E * hit; // peaks near `hit`
      if (out.log) out.log.push((cur ? 'H' : 'V') + now.toFixed(2));
    }
    step(sp[0], dt); step(sp[1], dt);
    out.kickV = sp[0].x; out.kickH = sp[1].x;
    while (out.hits.length && now - out.hits[0] > 10) out.hits.shift();
    return out;
  };
  out.rate = () => out.hits.length / 10;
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

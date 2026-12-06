// Listens to whatever is playing (a tap on Howler's master gain).
//  - bass onsets (20-250 Hz, raw and fast): a frame where bass energy passes about
//    1.5x its running average (adaptive per song, at least 180 ms apart) fires one
//    impulse for the heavy dots; odd hits kick vertical, even hits horizontal.
//    Impulses jump up fast and decay over about half a second. Songs without a clear
//    beat get a slow swell on the bass level instead.
//  - light: mids and treble (2-8 kHz), smoothed with separate attack and release
//  - loud: overall loudness, heavily smoothed; on: is anything playing at all
export function makeReactor(ctx, master) {
  const an = ctx.createAnalyser();
  an.fftSize = 1024; an.smoothingTimeConstant = 0.0; // raw, the smoothing is ours
  master.connect(an);
  const bins = new Uint8Array(an.frequencyBinCount);
  const hz = ctx.sampleRate / an.fftSize;
  const band = (lo, hi) => [Math.max(1, Math.floor(lo / hz)), Math.max(Math.floor(lo / hz) + 1, Math.floor(hi / hz))];
  const B = band(20, 250), L = band(2000, 8000), A = band(20, 12000);
  const out = { bass: 0, light: 0, loud: 0, on: 0, kickV: 0, kickH: 0, energy: 0, onsets: 0 };
  let bassAvg = 0, last = -9, flip = 0, lastOnset = -99, swell = 0;
  const avg = ([a, b]) => { let s = 0; for (let i = a; i < b; i++) s += bins[i]; return s / ((b - a) * 255); };
  const follow = (cur, x, dt, up, down) => cur + (x - cur) * Math.min(1, dt * (x > cur ? up : down));
  out.update = (dt, now) => {
    an.getByteFrequencyData(bins);
    const bass = avg(B), light = avg(L), loud = avg(A);
    out.bass = follow(out.bass, bass, dt, 20, 6);
    out.light = follow(out.light, light * 2.2, dt, 3, 1.2); // soft songs: lift the treble
    out.loud = follow(out.loud, loud * 2.0, dt, 1.2, 0.5);
    out.on = follow(out.on, loud > 0.015 ? 1 : 0, dt, 2, 0.4);
    // adaptive onset: compare against a slow running average of this song's bass
    // (seeded when the music comes in, so a song's first second is not one long onset)
    if (out.on < 0.5) bassAvg = Math.max(bassAvg * 0.9, bass);
    bassAvg += (bass - bassAvg) * Math.min(1, dt * 0.9);
    if (out.on > 0.5 && bass > bassAvg * 1.5 && bass > 0.06 && now - last > 0.18) {
      last = now; lastOnset = now; out.onsets++;
      if ((flip ^= 1)) out.kickV = 1; else out.kickH = 1;
      if (out.log) out.log.push((flip ? 'V' : 'H') + (now - (out.t0 ?? now)).toFixed(2));
    }
    // fast attack above, half a second release
    out.kickV = Math.max(0, out.kickV - dt * 2.0); out.kickH = Math.max(0, out.kickH - dt * 2.0);
    // no clear beat for a while: a slow swell on the bass level, vertical only
    swell = follow(swell, now - lastOnset > 4 ? out.bass * 2.0 : 0, dt, 0.8, 0.8);
    out.kickV = Math.max(out.kickV, Math.min(0.6, swell));
    out.energy = out.loud;
    return out;
  };
  return out;
}

// A quiet test signal for the spike: a soft kick at 112 bpm and a hat.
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

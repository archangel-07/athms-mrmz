// Listens to whatever is playing (a tap on Howler's master gain): smoothed bass,
// mid, treble, a beat pulse from spectral flux (never more than ~3 per second),
// and an overall energy that nudges the dots' clock. Slight on purpose.
export function makeReactor(ctx, master) {
  const an = ctx.createAnalyser();
  an.fftSize = 1024; an.smoothingTimeConstant = 0.55;
  master.connect(an);
  const bins = new Uint8Array(an.frequencyBinCount);
  const prev = new Float32Array(an.frequencyBinCount);
  const hz = ctx.sampleRate / an.fftSize;
  const band = (lo, hi) => [Math.floor(lo / hz), Math.max(Math.floor(lo / hz) + 1, Math.floor(hi / hz))];
  const B = band(30, 160), M = band(160, 2000), T = band(2000, 9000);
  const out = { bass: 0, mid: 0, treble: 0, beat: 0, energy: 0 };
  let fluxAvg = 0, lastBeat = 0;
  const avg = ([a, b]) => { let s = 0; for (let i = a; i < b; i++) s += bins[i]; return s / ((b - a) * 255); };
  out.update = (dt, now) => {
    an.getByteFrequencyData(bins);
    const k = Math.min(1, dt * 6);
    out.bass += (avg(B) - out.bass) * k; out.mid += (avg(M) - out.mid) * k; out.treble += (avg(T) - out.treble) * k;
    let flux = 0;
    for (let i = B[0]; i < M[1]; i++) { const v = bins[i] / 255; flux += Math.max(0, v - prev[i]); prev[i] = v; }
    fluxAvg += (flux - fluxAvg) * Math.min(1, dt * 1.5);
    if (flux > fluxAvg * 1.6 + 0.4 && now - lastBeat > 0.34) { out.beat = 1; lastBeat = now; }
    out.beat = Math.max(0, out.beat - dt * 3.2);
    out.energy += ((out.bass * 0.5 + out.mid * 0.35 + out.treble * 0.15) - out.energy) * Math.min(1, dt * 2);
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

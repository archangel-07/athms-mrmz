// Onsets (round 5: only the fallback for a song without a beat map, in 60 to 600 Hz): spectral flux (the positive change
// between successive spectra), against an adaptive threshold (running mean plus a
// multiple of the running deviation), at least 250 ms apart. Catches kicks, bass
// notes, low plucks and piano strikes (round 4.5: 2.1 to 2.9 hits/s on all 18 songs). Pure, so the tuning script
// (scripts/onsets.mjs) runs the very same code over decoded songs.
//   bins: Uint8Array of an AnalyserNode (smoothing 0), hz: Hz per bin
//   returns 0, or the onset's strength normalized by this song's typical onset (about 0.4 to 1.6)
export const ONSET = { lo: 60, hi: 1000, K: 1.6, gap: 0.25, tau: 1.6, floor: 0.0035 };

export function makeOnset(hz, o = ONSET) {
  const a = Math.max(1, Math.floor(o.lo / hz)), b = Math.max(a + 1, Math.ceil(o.hi / hz));
  let prev = null, mean = 0, dev = 0, last = -9, typ = 0, warm = 0;
  const det = (bins, dt, now) => {
    if (!prev) { prev = new Float32Array(b - a); for (let i = a; i < b; i++) prev[i - a] = bins[i]; return 0; }
    let f = 0;
    for (let i = a; i < b; i++) { const v = bins[i], d = v - prev[i - a]; if (d > 0) f += d; prev[i - a] = v; }
    f /= (b - a) * 255;
    const k = 1 - Math.exp(-Math.min(dt, 1 / 30) / o.tau);
    const thr = mean + o.K * dev;
    warm = Math.min(1, warm + dt / 1.2); // the first second of a song only learns
    let hit = 0;
    if (warm >= 1 && f > thr && f > o.floor && now - last > o.gap) {
      last = now;
      const ex = f - mean;
      typ = typ ? typ + (ex - typ) * 0.12 : ex;
      hit = Math.max(0.4, Math.min(1.6, ex / Math.max(typ, 1e-4)));
    }
    mean += (f - mean) * k; dev += (Math.abs(f - mean) - dev) * k;
    return hit;
  };
  det.reset = () => { prev = null; mean = 0; dev = 0; warm = 0; };
  return det;
}

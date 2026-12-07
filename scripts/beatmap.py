# Beat analysis for scripts/beatmap.mjs (run locally; needs librosa: pip install librosa).
# Reads one audio file, prints JSON: tempo, beat times, meter and the first downbeat.
#   python3 scripts/beatmap.py <file> [meter]
# Meter: the beat-level accent pattern (low-band energy and onset strength per beat) is
# compared at a bar of 2, 3 and 4 beats; the downbeat is the phase with the strongest
# low end. Only numbers come out, never audio.
import json
import sys

import librosa
import numpy as np

path = sys.argv[1]
force = int(sys.argv[2]) if len(sys.argv) > 2 and sys.argv[2] != '0' else 0
y, sr = librosa.load(path, sr=22050, mono=True)
hop = 512
env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop, aggregate=np.median)
tempo, frames = librosa.beat.beat_track(onset_envelope=env, sr=sr, hop_length=hop, trim=False)
tempo = float(np.atleast_1d(tempo)[0])
beats = librosa.frames_to_time(frames, sr=sr, hop_length=hop)

# low band (60 to 600 Hz) energy per frame, then per beat
S = np.abs(librosa.stft(y, n_fft=2048, hop_length=hop))
freqs = librosa.fft_frequencies(sr=sr, n_fft=2048)
band = S[(freqs >= 60) & (freqs <= 600)].mean(axis=0)
low = S[(freqs >= 40) & (freqs <= 160)].mean(axis=0)
def per_beat(x):
    out = []
    for i, f in enumerate(frames):
        a = f; b = frames[i + 1] if i + 1 < len(frames) else min(len(x), f + 10)
        b = max(b, a + 1)
        out.append(float(x[a:min(b, a + 6)].mean()))  # the attack, not the whole beat
    v = np.array(out)
    return (v - v.mean()) / (v.std() + 1e-9)

acc = per_beat(low) + 0.6 * per_beat(env)
def meter_score(n):
    if len(acc) < n * 8:
        return -9, 0
    best, ph = -9, 0
    for p in range(n):
        s = acc[p::n].mean() - np.delete(acc, np.s_[p::n]).mean()
        if s > best:
            best, ph = s, p
    return best, ph

scores = {n: meter_score(n) for n in (2, 3, 4)}
if force:
    meter = force
else:
    # 4 unless 3 is clearly stronger (2 folds into 4: same downbeats, a slower cycle)
    meter = 3 if scores[3][0] > max(scores[4][0], scores[2][0]) * 1.15 + 0.05 else 4
phase = scores[meter][1]
intervals = np.diff(beats)
print(json.dumps({
    'tempo': round(tempo, 1),
    'period': round(float(np.median(intervals)) if len(intervals) else 60 / tempo, 4),
    'beats': [round(float(t), 3) for t in beats],
    'meter': meter,
    'down': int(phase),
    'scores': {str(k): round(float(v[0]), 3) for k, v in scores.items()},
    'steady': round(float(np.std(intervals) / np.median(intervals)), 3) if len(intervals) else 0,
    'dur': round(len(y) / sr, 2),
}))

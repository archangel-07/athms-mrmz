import { Howl, Howler } from 'howler';
import sprites from './sprite.json';
import { songs, ambient, sfxVolume } from './manifest.js';

const BASE = import.meta.env.BASE_URL;
let sfx = null;
let rooms = null;
let started = false;
// takes: 'thump', 'thump.1', ... are the same sound recorded more than once
const takes = {};
for (const k of Object.keys(sprites.sfx)) (takes[k.replace(/\.\d+$/, '')] ||= []).push(k);
const lastTake = {};
let bed = null;
let song = null;
let songId = null;
const MUTE = 'ofy.mute';

export function isMuted() { try { return localStorage.getItem(MUTE) === '1'; } catch { return false; } }

export function initAudio() {
  if (started) return;
  started = true;
  sfx = new Howl({ src: [`${BASE}a/sfx.webm`, `${BASE}a/sfx.mp3`], sprite: sprites.sfx, preload: true });
  Howler.mute(isMuted());
  try { bed = makeBed(Howler.ctx, Howler.masterGain); } catch (e) { console.warn('ambient off', e); }
}

export function setMuted(m) {
  try { localStorage.setItem(MUTE, m ? '1' : '0'); } catch { /* ignore */ }
  Howler.mute(m);
  if (Howler.ctx?.state === 'suspended' && !m) Howler.ctx.resume();
}

// One of the takes, with a small random nudge in pitch (about 4%) and level
// (about 1.5 dB) so repeats never sound identical. `exact` turns that off.
export function play(name, { volume, rate = 1, delay = 0, pan = 0, exact = false } = {}) {
  const list = takes[name];
  if (!sfx || !list) return;
  const go = () => {
    let k = list[Math.floor(Math.random() * list.length)];
    if (list.length > 1 && k === lastTake[name]) k = list[(list.indexOf(k) + 1) % list.length];
    lastTake[name] = k;
    const id = sfx.play(k);
    const j = (a) => (exact ? 0 : (Math.random() * 2 - 1) * a);
    sfx.volume(Math.min(1, (volume ?? sfxVolume[name] ?? sfxVolume.default) * 10 ** (j(1.5) / 20)), id);
    const r = rate * (1 + j(0.04));
    if (Math.abs(r - 1) > 0.002) sfx.rate(r, id);
    if (pan) sfx.stereo(pan, id);
  };
  delay ? setTimeout(go, delay * 1000) : go();
}

// Room tones: four quiet loops that run all the time at the hub; each one's
// level follows where she is (cross-fades of about a second).
const tone = {};
export function roomTones() {
  if (rooms || !started) return;
  rooms = new Howl({ src: [`${BASE}a/rooms.webm`, `${BASE}a/rooms.mp3`], sprite: sprites.rooms });
  rooms.once('load', () => {
    for (const k of Object.keys(sprites.rooms)) { const id = rooms.play(k); rooms.volume(0, id); tone[k] = { id, v: 0, want: tone[k]?.want ?? 0 }; }
    for (const k of Object.keys(tone)) setRoom(k, tone[k].want, 1.5);
  });
}
export function setRoom(name, v, sec = 1) {
  const t = tone[name] || (tone[name] = { want: v, v: 0 });
  t.want = v;
  if (t.id === undefined || Math.abs(t.v - v) < 0.01) return;
  rooms.fade(rooms.volume(t.id), v, sec * 1000, t.id);
  t.v = v;
}

export function mood(name) { bed?.mood(name); }
// The real songs replace the generated bed.
export function ambientOff() { bed?.stop(); bed = null; }

export function playSong(id) {
  const cfg = songs[id];
  if (songId === id) return;
  stopSong();
  if (!cfg?.src) return;
  songId = id;
  const loop = cfg.loop && cfg.loop.end;
  const s = new Howl({
    src: cfg.src.map((p) => `${BASE}${p}`), volume: 0, loop: !!cfg.loop && !loop,
    sprite: loop ? { main: [cfg.loop.start * 1000, (cfg.loop.end - cfg.loop.start) * 1000, true], intro: [0, cfg.loop.start * 1000] } : undefined,
  });
  song = s;
  s.once('load', () => {
    if (song !== s) return;
    if (loop && cfg.loop.start > 0.05) { s.play('intro'); s.once('end', () => song === s && s.play('main')); } else s.play(loop ? 'main' : undefined);
    s.fade(0, cfg.volume ?? 0.6, (cfg.fadeIn ?? 2) * 1000);
    bed?.duck(true);
  });
}

export function stopSong() {
  if (!song) return;
  const s = song, cfg = songs[songId] || {};
  song = null; songId = null;
  s.fade(s.volume(), 0, (cfg.fadeOut ?? 1.5) * 1000);
  setTimeout(() => s.unload(), (cfg.fadeOut ?? 1.5) * 1000 + 100);
  bed?.duck(false);
}

// ---- generated ambient bed: detuned sine chord through a low-pass, plus
// slow random bell plinks from the mood's scale. Never loops, so it never clicks.
function makeBed(ctx, out) {
  const master = ctx.createGain(); master.gain.value = 0;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.4;
  master.connect(out); lp.connect(master);
  const voices = [];
  for (let i = 0; i < 4; i++) {
    for (const det of [-4, 5]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.detune.value = det;
      const g = ctx.createGain(); g.gain.value = 0.11 / (1 + i * 0.4);
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05 + Math.random() * 0.09;
      const lg = ctx.createGain(); lg.gain.value = 0.05; lfo.connect(lg); lg.connect(g.gain);
      o.connect(g); g.connect(lp); o.start(); lfo.start();
      voices.push({ o, i });
    }
  }
  let cur = ambient.night, ducked = false, timer = null;
  const level = () => (ducked ? ambient.duckTo : 1) * cur.volume;
  function retune(m, t) {
    const now = ctx.currentTime;
    voices.forEach(({ o, i }) => o.frequency.setTargetAtTime(m.root * m.chord[i], now, t / 3));
    lp.frequency.setTargetAtTime(m.filter, now, t / 3);
    master.gain.setTargetAtTime(level(), now, t / 3);
  }
  function plink() {
    const m = cur, now = ctx.currentTime;
    const f = m.root * 2 * m.plinks[Math.floor(Math.random() * m.plinks.length)];
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.035, now + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
    o.connect(g); g.connect(master); o.start(now); o.stop(now + 3.3);
    timer = setTimeout(plink, 2600 + Math.random() * 4200);
  }
  retune(cur, 4);
  timer = setTimeout(plink, 1500);
  return {
    mood(name) { const m = ambient[name]; if (!m || m === cur) return; cur = m; retune(m, ambient.fade); },
    duck(on) { ducked = on; master.gain.setTargetAtTime(level(), ctx.currentTime, 0.8); },
    stop() { clearTimeout(timer); master.gain.setTargetAtTime(0, ctx.currentTime, 0.3); },
  };
}

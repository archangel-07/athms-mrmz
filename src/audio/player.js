// Shuffle player for the 18 songs. Each song is an encrypted AAC file that is
// decrypted to a Blob URL and played by an <audio> element routed into Howler's
// master gain (so mute and the dots' analyser hear it). Two elements crossfade.
// Only the current song and the next one are kept in memory.
import { Howler } from 'howler';
import list from '../content/songs.json';
import { decrypt } from '../lib/crypto.js';

const BASE = import.meta.env.BASE_URL;
const VOL = 0.42; // songs sit under the effects and room tones
const XF = 1.8; // crossfade seconds
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';

const shuffled = (n, avoidFirst) => {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  if (n > 1 && a[0] === avoidFirst) { const j = 1 + Math.floor(Math.random() * (n - 1)); [a[0], a[j]] = [a[j], a[0]]; }
  return a;
};

class Player {
  constructor() {
    this.songs = list;
    this.ready = false; this.cur = -1; this.bag = []; this.history = []; this.shuffle = true; this.playing = false;
    this.urls = new Map(); this.subs = new Set(); this.active = 0; this.ducked = false; this.switching = false;
  }

  get has() { return this.songs.length > 0; }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  emit() { for (const f of this.subs) f(this); }
  get song() { return this.songs[this.cur]; }
  get el() { return this.els?.[this.active]?.el; }

  // Must run inside the gate tap: wires the graph and unlocks both elements (iOS).
  unlock() {
    if (!this.has || this.els) return;
    const ctx = Howler.ctx;
    if (!ctx) return;
    this.els = [0, 1].map(() => {
      const el = new Audio(); el.preload = 'auto'; el.playsInline = true; el.setAttribute('playsinline', ''); el.crossOrigin = 'anonymous';
      const src = ctx.createMediaElementSource(el), g = ctx.createGain(); g.gain.value = 0;
      src.connect(g); g.connect(Howler.masterGain);
      el.src = SILENT; el.play().then(() => { if (el.src === SILENT) el.pause(); }).catch(() => {}); // only the silent unlock, never a song that started meanwhile
      el.addEventListener('timeupdate', () => this.tick(el));
      el.addEventListener('ended', () => { if (el === this.el && !this.switching) this.next(); });
      return { el, g };
    });
    this.analyser = ctx.createAnalyser(); this.analyser.fftSize = 64; this.analyser.smoothingTimeConstant = 0.7;
    Howler.masterGain.connect(this.analyser);
    this.ready = true;
    this.setupSession();
  }

  start() {
    if (!this.ready || this.cur >= 0) return;
    this.bag = shuffled(this.songs.length);
    this.play(this.bag.shift(), { fade: 2.5 });
  }

  refill() {
    while (this.bag.length < 6) this.bag.push(...shuffled(this.songs.length, this.bag.length ? this.bag[this.bag.length - 1] : this.cur));
  }

  upNext(n = 5) {
    if (!this.shuffle) return Array.from({ length: n }, (_, k) => (this.cur + 1 + k) % this.songs.length);
    this.refill();
    return this.bag.slice(0, n);
  }

  async url(i) {
    if (this.urls.has(i)) return this.urls.get(i);
    const p = fetch(`${BASE}m/${this.songs[i].f}.bin`).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(decrypt).then((b) => URL.createObjectURL(new Blob([b], { type: this.songs[i].type })));
    this.urls.set(i, p);
    p.catch(() => this.urls.delete(i));
    return p;
  }

  forget(keep) {
    for (const [i, p] of this.urls) if (!keep.includes(i)) { p.then((u) => URL.revokeObjectURL(u)).catch(() => {}); this.urls.delete(i); }
  }

  async play(i, { fade = XF, fromHistory = false } = {}) {
    if (!this.ready) return;
    if (this.cur >= 0 && !fromHistory) this.history.push(this.cur);
    this.cur = i; this.switching = true; this.emit();
    const ctx = Howler.ctx;
    let u;
    try { u = await this.url(i); } catch (e) { console.warn('song failed', e); this.switching = false; setTimeout(() => this.next(), 500); return; }
    if (this.cur !== i) return; // she picked another one meanwhile
    const old = this.els[this.active], nu = this.els[1 - this.active];
    this.active = 1 - this.active;
    nu.el.src = u; nu.el.currentTime = 0;
    const now = ctx.currentTime;
    nu.g.gain.cancelScheduledValues(now); nu.g.gain.setValueAtTime(0, now); nu.g.gain.linearRampToValueAtTime(this.level(), now + fade);
    old.g.gain.cancelScheduledValues(now); old.g.gain.setValueAtTime(old.g.gain.value, now); old.g.gain.linearRampToValueAtTime(0, now + fade);
    setTimeout(() => { if (this.els[this.active] !== old) old.el.pause(); }, fade * 1000 + 100);
    try { await nu.el.play(); this.playing = true; } catch (e) { this.playing = false; console.warn('play blocked', e); }
    this.switching = false;
    const nx = this.upNext(1)[0];
    this.forget([i, nx]);
    this.url(nx).catch(() => {}); // preload just the next one
    this.updateSession(); this.emit();
  }

  tick(el) {
    if (el !== this.el || this.switching || !this.playing) return;
    if (el.duration && el.duration - el.currentTime < XF + 0.05) this.next();
    if ((this.tk = (this.tk || 0) + 1) % 4 === 0) this.emit();
  }

  next() {
    if (!this.ready) return;
    let i;
    if (this.shuffle) { this.refill(); i = this.bag.shift(); } else i = (this.cur + 1) % this.songs.length;
    this.play(i);
  }

  prev() {
    if (!this.ready) return;
    if (this.el && this.el.currentTime > 4) { this.el.currentTime = 0; return; }
    const i = this.history.pop();
    if (i === undefined) { if (this.el) this.el.currentTime = 0; return; }
    if (this.shuffle) this.bag.unshift(this.cur);
    this.play(i, { fromHistory: true });
  }

  pick(i) { // play this one now; it counts as played in the current cycle
    const k = this.bag.indexOf(i); if (k >= 0) this.bag.splice(k, 1);
    this.play(i);
  }

  toggle() {
    if (!this.el) return;
    if (this.el.paused) { Howler.ctx.resume(); this.el.play().then(() => { this.playing = true; this.emit(); }).catch(() => {}); }
    else { this.el.pause(); this.playing = false; this.emit(); }
    this.updateSession();
  }

  setShuffle(on) {
    this.shuffle = on;
    if (on) { this.bag = shuffled(this.songs.length, this.cur).filter((k) => k !== this.cur); }
    this.emit();
  }

  // Two reasons to go quiet, never stacked: a story is open (down to 25%), or a
  // chapter video with sound is playing (silent). The quieter one wins.
  level() { const d = this.ducks || {}; return VOL * (d.video ? 0 : d.story ? 0.25 : 1); }
  duck(on, why = 'video') {
    this.ducks ||= { video: false, story: false };
    if (on === this.ducks[why]) return; // never disturb a cross-fade for nothing
    const before = this.level();
    this.ducks[why] = on;
    this.ducked = this.ducks.video || this.ducks.story;
    if (!this.ready || this.level() === before) return;
    const g = this.els[this.active].g.gain, now = Howler.ctx.currentTime;
    const t = this.level() < before ? 0.4 : 0.8;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(this.level(), now + t);
  }

  progress() { const e = this.el; return e && e.duration ? e.currentTime / e.duration : 0; }

  level3() { // three bar levels for the pill
    if (!this.analyser) return [0, 0, 0];
    const b = this.fb || (this.fb = new Uint8Array(this.analyser.frequencyBinCount));
    this.analyser.getByteFrequencyData(b);
    return [b[1] / 255, b[4] / 255, b[10] / 255];
  }

  setupSession() {
    const ms = navigator.mediaSession; if (!ms) return;
    const set = (a, f) => { try { ms.setActionHandler(a, f); } catch { /* unsupported */ } };
    set('play', () => this.toggle()); set('pause', () => this.toggle());
    set('previoustrack', () => this.prev()); set('nexttrack', () => this.next());
  }
  updateSession() {
    const ms = navigator.mediaSession; if (!ms || !this.song || typeof MediaMetadata === 'undefined') return;
    ms.metadata = new MediaMetadata({ title: this.song.title, artist: this.song.artist, album: 'Our first year' });
    ms.playbackState = this.playing ? 'playing' : 'paused';
  }
}

export const player = new Player();

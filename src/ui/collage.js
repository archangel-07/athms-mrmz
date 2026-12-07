// The letter's collage: every chapter photo and video in a grid of mixed tile sizes that
// drifts slowly upward and loops with no seam (the grid is laid out twice, one copy under
// the other, and the scroll wraps after exactly one copy's height).
//
// Kept light: nothing decrypts until start() (after the letter's first line), then tiles
// near the view load through a queue, a few at a time, each with a URL of its own that is
// revoked when the tile drifts far out of view. Only videos on screen play (muted, inline,
// looping), at most six at once on a phone; the rest hold a still frame or nothing.
import * as media from '../lib/media.js';
import { reduced } from '../lib/motion.js';

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function makeCollage(host, { speed = 24, seed = (Math.random() * 2 ** 31) | 0 } = {}) {
  const r = rng(seed);
  const list = media.keys();
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }

  const box = document.createElement('div'); box.className = 'collage'; box.setAttribute('aria-hidden', 'true');
  const track = document.createElement('div'); track.className = 'collage__track';
  box.append(track); host.append(box);

  // tile shape from the picture's own proportions, with a few wide and tall ones for rhythm
  const shape = (m, i) => {
    const a = m.w / m.h;
    if (a < 0.45) return 'strip'; // a photobooth strip: one column, three rows
    if (a > 1.2) return r() < 0.4 && i % 3 !== 2 ? 'wide' : 'one';
    if (a < 0.85) return r() < 0.5 ? 'tall' : 'one';
    return r() < 0.25 ? 'big' : 'one';
  };
  const shapes = list.map((k, i) => shape(media.info(k, 'full'), i));
  const tiles = [];
  const grid = () => {
    const g = document.createElement('div'); g.className = 'collage__grid';
    list.forEach((k, i) => {
      const m = media.info(k, 'full'), vid = m.type.startsWith('video');
      const t = document.createElement('div'); t.className = `collage__tile collage__tile--${shapes[i]}`;
      const el = document.createElement(vid ? 'video' : 'img');
      if (vid) { el.muted = true; el.loop = true; el.playsInline = true; el.setAttribute('playsinline', ''); el.setAttribute('muted', ''); el.preload = 'auto'; }
      else { el.alt = ''; el.decoding = 'async'; }
      t.append(el); g.append(t);
      tiles.push({ t, el, key: k, vid, size: vid ? 'full' : 'card', url: null, state: 'idle', near: false, seen: false });
    });
    return g;
  };
  track.append(grid(), grid()); // the second copy makes the loop seamless

  // ---- loading: a small queue, a few decrypts at a time
  const stats = (window.__collage ||= { urls: 0, made: 0, freed: 0, live: 0 });
  let started = false, alive = true, running = 0;
  const MAX = 3, queue = [];
  const free = (x) => {
    if (x.vid) { x.el.pause(); x.el.removeAttribute('src'); x.el.load(); } else x.el.removeAttribute('src');
    if (x.url) { URL.revokeObjectURL(x.url); x.url = null; stats.urls--; stats.freed++; }
    x.state = 'idle'; x.t.classList.remove('is-in');
  };
  const pump = () => {
    while (alive && running < MAX && queue.length) {
      const x = queue.shift();
      if (!x.near || x.state !== 'queued') { if (x.state === 'queued') x.state = 'idle'; continue; }
      x.state = 'loading'; running++;
      media.fresh(x.key, x.size).then((u) => {
        stats.urls++; stats.made++;
        if (!alive || !x.near) { URL.revokeObjectURL(u); stats.urls--; stats.freed++; x.state = 'idle'; return; }
        x.url = u; x.el.src = u; x.state = 'ready';
        const show = () => x.t.classList.add('is-in');
        if (x.vid) { x.el.addEventListener('loadeddata', show, { once: true }); playable(); } else (x.el.decode?.() || Promise.resolve()).then(show, show);
      }).catch(() => { x.state = 'idle'; }).finally(() => { running--; pump(); });
    }
  };
  const want = (x) => { if (started && x.near && x.state === 'idle') { x.state = 'queued'; queue.push(x); pump(); } };

  // near the view: load; far: free. On screen: may play.
  const byEl = new Map(tiles.map((x) => [x.t, x]));
  const nearIO = new IntersectionObserver((es) => {
    for (const e of es) { const x = byEl.get(e.target); x.near = e.isIntersecting; if (x.near) want(x); else if (x.state === 'ready' || x.state === 'queued') free(x); }
  }, { root: box, rootMargin: '60% 0px 60% 0px' });
  const seenIO = new IntersectionObserver((es) => {
    for (const e of es) byEl.get(e.target).seen = e.isIntersecting;
    playable();
  }, { root: box, threshold: 0.05 });
  tiles.forEach((x) => { nearIO.observe(x.t); if (x.vid) seenIO.observe(x.t); });

  // only on-screen videos play, at most six on a phone
  const cap = matchMedia('(pointer: coarse)').matches ? 6 : 12;
  function playable() {
    let n = 0;
    for (const x of tiles) {
      if (!x.vid || x.state !== 'ready') continue;
      const go = x.seen && n < cap && !document.hidden;
      if (go) { n++; if (x.el.paused) x.el.play().catch(() => {}); } else if (!x.el.paused) x.el.pause();
    }
    stats.live = n;
  }
  const vis = () => playable();
  document.addEventListener('visibilitychange', vis);

  // ---- the drift: time-based, wraps after one copy's height (a copy plus the gap)
  let y = 0, last = 0, raf = 0, period = 0, fr = 0;
  const loop = (t) => {
    raf = 0;
    if (!alive) return;
    if (!host.isConnected) { stop(); return; }
    const dt = last ? Math.min(0.25, (t - last) / 1000) : 0; last = t; // a slow frame keeps the pace; a hidden tab does not jump
    if (!period || ++fr % 60 === 0) period = track.firstElementChild.offsetHeight + parseFloat(getComputedStyle(track).rowGap || '0'); // one copy and the gap after it
    if (!reduced()) { y += dt * speed; if (period > 0) y %= period; }
    track.style.transform = `translate3d(0, ${-y.toFixed(2)}px, 0)`;
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  function stop() {
    if (!alive) return;
    alive = false; cancelAnimationFrame(raf);
    nearIO.disconnect(); seenIO.disconnect(); document.removeEventListener('visibilitychange', vis);
    tiles.forEach((x) => { if (x.state !== 'idle' || x.url) free(x); });
  }
  return {
    el: box,
    start() { if (started) return; started = true; tiles.forEach(want); },
    stop,
  };
}

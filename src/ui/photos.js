// Photos are never dots: true color, sharp, a paper margin (no lace on photos).
// Space is reserved from the manifest's sizes, so nothing shifts when they decrypt.
import { player } from '../audio/player.js';
import * as media from '../lib/media.js';

export function photo({ key, alt, small = false, size = 'card', tilt = '', maxH, zoom = true }) {
  const m = media.info(key, size);
  const fig = document.createElement(zoom ? 'button' : 'figure');
  if (zoom) { fig.type = 'button'; fig.setAttribute('aria-label', `${alt} Tap to see it bigger.`); }
  fig.className = `photo${tilt ? ` photo--tilt-${tilt}` : ''}`;
  const img = document.createElement('img');
  img.alt = alt; img.width = m.w; img.height = m.h; img.decoding = 'async';
  img.style.aspectRatio = `${m.w} / ${m.h}`;
  if (small) { img.style.maxWidth = `${Math.min(m.w, 240)}px`; }
  if (maxH) img.style.maxHeight = maxH;
  fig.append(img);
  fig.ready = media.url(key, size).then((u) => { img.src = u; return img.decode?.().catch(() => {}); }).catch(() => { img.alt = `${alt} (couldn't load)`; });
  // sharp at the screen's pixel ratio: a card shown bigger than its pixels swaps to the full size
  const full = media.info(key, 'full');
  if (size !== 'full' && full.w > m.w) {
    const ro = new ResizeObserver(() => {
      if (img.clientWidth * Math.min(2, devicePixelRatio || 1) <= m.w * 1.05) return;
      ro.disconnect();
      fig.ready.then(() => media.url(key, 'full')).then((u) => { const n = new Image(); n.src = u; return n.decode().then(() => { img.src = u; }); }).catch(() => {});
    });
    ro.observe(img);
  }
  if (zoom) fig.addEventListener('click', () => lightbox({ key, alt, small }));
  return fig;
}

export function video({ key, label }) {
  const m = media.info(key, 'full');
  const fig = document.createElement('figure');
  fig.className = 'photo';
  fig.style.cursor = 'default';
  const v = document.createElement('video');
  v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.controls = false;
  v.width = m.w; v.height = m.h; v.style.aspectRatio = `${m.w} / ${m.h}`;
  v.setAttribute('aria-label', label);
  fig.append(v);
  fig.ready = media.url(key, 'full').then((u) => { v.src = u; return v.play().catch(() => { v.controls = true; }); });
  // the songs drop to 20% while a clip plays with its sound on
  const duck = () => player.duck(fig.isConnected && !v.muted && !v.paused);
  ['play', 'pause', 'volumechange', 'ended'].forEach((ev) => v.addEventListener(ev, duck));
  // once the card is closed, stop the clip (a detached video keeps decoding)
  const watch = setInterval(() => {
    if (fig.isConnected) return;
    clearInterval(watch); v.pause(); v.removeAttribute('src'); v.load(); duck();
  }, 1000);
  return fig;
}

let lastFocus = null;
export function lightbox({ key, alt, small, node }) {
  lastFocus = document.activeElement;
  const lb = document.createElement('button');
  lb.type = 'button'; lb.className = 'lightbox'; lb.setAttribute('aria-label', 'Close the photo');
  const inner = node || photo({ key, alt, small, size: small ? 'card' : 'full', zoom: false });
  lb.append(inner);
  document.body.append(lb);
  requestAnimationFrame(() => lb.classList.add('is-open'));
  const close = () => {
    lb.classList.remove('is-open'); setTimeout(() => lb.remove(), 300);
    removeEventListener('keydown', onKey); lastFocus?.focus?.();
  };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  lb.addEventListener('click', close);
  addEventListener('keydown', onKey);
  lb.focus();
  return lb;
}

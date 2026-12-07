// Sparkles (only ever as an answer to something she did), the lemon note, text reveals.
// timing marks per story (animation, text, photo), read by scripts/check-timing.cjs
export const timing = (k) => { const T = (window.__ofyTiming ||= { id: null, marks: [] }); T.marks.push([T.id, k, performance.now()]); };
import gsap from 'gsap';
import { reduced } from './motion.js';

const fx = () => document.getElementById('fx');
// UI sparkle (the discovery counter, the letter's yes): the small 2D gold stars from
// before round 3, nothing else. Sparkles for objects in the room are 3D and live in
// src/walk/sparkle3d.js. Reduce motion: no stars.
const STAR = 'M12 0c.9 6.6 4.5 10.2 12 12-7.5 1.8-11.1 5.4-12 12-.9-6.6-4.5-10.2-12-12C7.5 10.2 11.1 6.6 12 0z';

export function sparkle(x, y, n = 6, spread = 60) {
  if (reduced()) return;
  const root = fx();
  for (let i = 0; i < n; i++) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'sparkle'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = `<path d="${STAR}"/>`;
    s.style.left = `${x}px`; s.style.top = `${y}px`;
    root.append(s);
    const a = Math.random() * Math.PI * 2, d = spread * (0.4 + Math.random() * 0.6);
    const sc = 0.45 + Math.random() * 0.6;
    gsap.fromTo(s, { scale: 0, rotate: 0, opacity: 1 }, { x: Math.cos(a) * d, y: Math.sin(a) * d, scale: sc, rotate: 45 + Math.random() * 60, duration: 0.55 + Math.random() * 0.3, ease: 'power3.out' });
    gsap.to(s, { opacity: 0, scale: 0, duration: 0.4, delay: 0.55 + Math.random() * 0.25, ease: 'power2.in', onComplete: () => s.remove() });
  }
}

export function sparkleAt(el, n, spread) {
  const r = el.getBoundingClientRect();
  sparkle(r.left + r.width / 2, r.top + r.height / 2, n, spread);
}

// A small note when she finds a lemon. Quiet: no stamp, no fanfare.
export function lemonNote(text) {
  document.querySelector('.lemon-line')?.remove();
  const ln = Object.assign(document.createElement('div'), { className: 'lemon-line', textContent: text });
  ln.setAttribute('role', 'status');
  document.body.append(ln);
  gsap.timeline({ onComplete: () => ln.remove() })
    .fromTo(ln, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: reduced() ? 0.2 : 0.45 })
    .to(ln, { opacity: 0, y: reduced() ? 0 : -8, duration: 0.5, ease: 'power2.in' }, 3.2);
}

// Soft dot-dissolve: a few words at a time resolve from a dot mask.
export function reveal(el, text, { chunk = 3, gap = 0.22, delay = 0 } = {}) {
  if (delay > 0) setTimeout(() => timing('text'), delay * 1000); else timing('text');
  el.textContent = '';
  const words = text.split(/\s+/).filter(Boolean);
  const els = [];
  for (let k = 0; k < words.length; k += chunk) {
    if (k) el.append(document.createTextNode(' '));
    const s = document.createElement('span'); s.className = 'w'; s.textContent = words.slice(k, k + chunk).join(' ');
    el.append(s); els.push(s);
  }
  el.setAttribute('aria-label', text);
  if (reduced()) { els.forEach((s) => s.classList.add('is-in')); return gsap.timeline().fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.4, delay }); }
  const tl = gsap.timeline({ delay });
  els.forEach((s, i) => {
    tl.fromTo(s, { '--r': '0px', opacity: 0.2 }, { '--r': '3px', opacity: 1, duration: 0.55, ease: 'power2.out', onComplete: () => s.classList.add('is-in') }, i * gap);
  });
  return tl;
}

// Photo resolves from a dot mask into full color.
// A photo waits hidden (class is-waiting, its space kept) until its moment; this is the
// moment. Each one is logged for scripts/check-timing.cjs.
export function resolvePhoto(fig, delay = 0) {
  const img = fig.querySelector('img,video');
  if (!img) return;
  const show = () => { fig.classList.remove('is-waiting'); timing('photo'); };
  if (delay > 0) setTimeout(show, delay * 1000); else show();
  if (reduced()) { gsap.fromTo(fig, { opacity: 0 }, { opacity: 1, duration: 0.4, delay }); return; }
  fig.classList.add('is-resolving');
  gsap.fromTo(img, { '--r': '0px', filter: 'grayscale(1) contrast(1.15)' }, {
    '--r': '5.2px', filter: 'grayscale(0) contrast(1)', duration: 1.1, delay, ease: 'power2.inOut',
    onComplete: () => { fig.classList.remove('is-resolving'); img.style.filter = ''; },
  });
}

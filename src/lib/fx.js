// Sparkles (only ever as an answer to something she did), stamps, text reveals.
import gsap from 'gsap';
import { reduced } from './motion.js';

const fx = () => document.getElementById('fx');
const STAR = 'M12 0c.9 6.6 4.5 10.2 12 12-7.5 1.8-11.1 5.4-12 12-.9-6.6-4.5-10.2-12-12C7.5 10.2 11.1 6.6 12 0z';

export function sparkle(x, y, n = 6, spread = 60) {
  const root = fx();
  for (let i = 0; i < n; i++) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'sparkle');
    s.innerHTML = `<path d="${STAR}"/>`;
    s.style.left = `${x}px`; s.style.top = `${y}px`;
    root.append(s);
    const a = Math.random() * Math.PI * 2, d = spread * (0.4 + Math.random() * 0.6);
    const sc = 0.45 + Math.random() * 0.6;
    if (reduced()) {
      gsap.fromTo(s, { opacity: 0, x: Math.cos(a) * d, y: Math.sin(a) * d, scale: sc }, { opacity: 1, duration: 0.25, yoyo: true, repeat: 1, onComplete: () => s.remove() });
    } else {
      gsap.fromTo(s, { scale: 0, rotate: 0, opacity: 1 }, { x: Math.cos(a) * d, y: Math.sin(a) * d, scale: sc, rotate: 45 + Math.random() * 60, duration: 0.55 + Math.random() * 0.3, ease: 'power3.out' });
      gsap.to(s, { opacity: 0, scale: 0, duration: 0.4, delay: 0.55 + Math.random() * 0.25, ease: 'power2.in', onComplete: () => s.remove() });
    }
  }
}

export function sparkleAt(el, n, spread) {
  const r = el.getBoundingClientRect();
  sparkle(r.left + r.width / 2, r.top + r.height / 2, n, spread);
}

export function stamp(text, line) {
  const st = document.createElement('div'); st.className = 'stamp'; st.textContent = text; st.setAttribute('role', 'status');
  document.body.append(st);
  const ln = line ? Object.assign(document.createElement('div'), { className: 'lemon-line', textContent: line }) : null;
  if (ln) document.body.append(ln);
  const tl = gsap.timeline({ onComplete: () => { st.remove(); ln?.remove(); } });
  if (reduced()) tl.fromTo([st, ln].filter(Boolean), { opacity: 0 }, { opacity: 1, duration: 0.2 }).to([st, ln].filter(Boolean), { opacity: 0, duration: 0.4, delay: 1.8 });
  else {
    tl.fromTo(st, { scale: 2.2, opacity: 0, rotate: -18 }, { scale: 1, opacity: 1, rotate: -8, duration: 0.32, ease: 'back.out(2.2)' });
    if (ln) tl.fromTo(ln, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.4 }, 0.25);
    tl.to([st, ln].filter(Boolean), { opacity: 0, y: -10, duration: 0.45, ease: 'power2.in' }, 2.1);
  }
}

// Soft dot-dissolve: a few words at a time resolve from a dot mask.
export function reveal(el, text, { chunk = 3, gap = 0.22, delay = 0 } = {}) {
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
export function resolvePhoto(fig, delay = 0) {
  const img = fig.querySelector('img,video');
  if (!img) return;
  if (reduced()) { gsap.fromTo(fig, { opacity: 0 }, { opacity: 1, duration: 0.4, delay }); return; }
  fig.classList.add('is-resolving');
  gsap.fromTo(img, { '--r': '0px', filter: 'grayscale(1) contrast(1.15)' }, {
    '--r': '5.2px', filter: 'grayscale(0) contrast(1)', duration: 1.1, delay, ease: 'power2.inOut',
    onComplete: () => { fig.classList.remove('is-resolving'); img.style.filter = ''; },
  });
}

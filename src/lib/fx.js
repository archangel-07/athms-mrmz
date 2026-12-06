// Sparkles (only ever as an answer to something she did), the lemon note, text reveals.
import gsap from 'gsap';
import { reduced } from './motion.js';

const fx = () => document.getElementById('fx');
import * as audio from '../audio/audio.js';

// Gold sparkle: a burst of small gold dots with a warm glow that spiral upward and
// outward, twinkle and fade. Three variants, each tied to one of the sparkle sounds
// (scripts/sfx.mjs); a random one per event, never the same twice in a row. The
// burst is brightest when its sound is loudest (PEAK, seconds into the take), and
// every burst gets its own rotation and spiral direction.
const PEAK = { sparkle_sweep: 0.37, sparkle_whoosh: 0.41, sparkle_glitter: 0.87 };
const VARIANTS = {
  sparkle_sweep: { n: 48, reach: 1.15, rise: 0.55, spin: 2.4, life: 1.6, size: [1.6, 3.4] }, // wide, sweeping
  sparkle_whoosh: { n: 40, reach: 0.7, rise: 1.15, spin: 3.4, life: 1.3, size: [1.5, 3.0] }, // a tight rising curl
  sparkle_glitter: { n: 70, reach: 1.3, rise: 0.4, spin: 1.5, life: 2.3, size: [1.2, 2.6] }, // slow fine glitter
};
let last = null, cv = null, ctx = null, bursts = [], raf = 0;

function canvas() {
  if (cv?.isConnected) return;
  cv = document.createElement('canvas'); cv.className = 'fx-cv'; cv.setAttribute('aria-hidden', 'true');
  fx().append(cv); ctx = cv.getContext('2d');
  const size = () => { const d = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * d; cv.height = innerHeight * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
  size(); addEventListener('resize', size);
}

function tick(now) {
  raf = 0;
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  ctx.globalCompositeOperation = 'lighter';
  bursts = bursts.filter((b) => {
    const t = (now - b.t0) / 1000, V = b.V;
    if (t > V.life + 0.3) return false;
    // brightness: rises to the sound's peak, then fades
    const env = t < b.peak ? Math.pow(Math.max(0, t / b.peak), 1.6) : Math.exp(-((t - b.peak) / Math.max(0.3, V.life - b.peak)) * 2.6);
    for (const q of b.parts) {
      const u = Math.max(0, t - q.delay) / V.life;
      if (u <= 0) continue;
      const grow = 1 - Math.exp(-2.4 * u);
      const ang = q.a0 + b.dir * V.spin * u * q.spinK;
      const rad = b.R * V.reach * q.rK * (b.still ? 1 : grow);
      const x = b.x + Math.cos(ang) * rad, y = b.y + Math.sin(ang) * rad * 0.75 - (b.still ? 0 : b.R * V.rise * u * q.riseK);
      // twinkle under 3 per second, never a flash
      const tw = 0.62 + 0.38 * Math.sin(t * 11 + q.ph);
      const al = Math.min(1, env * tw * (1 - Math.max(0, u - 0.75) * 4));
      if (al < 0.02) continue;
      ctx.fillStyle = `rgba(255, 170, 60, ${(0.3 * al).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(x, y, q.s * 3.6, 0, 6.283); ctx.fill();
      ctx.fillStyle = `rgba(255, 226, 150, ${al.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(x, y, q.s, 0, 6.283); ctx.fill();
    }
    return true;
  });
  ctx.globalCompositeOperation = 'source-over';
  if (bursts.length) raf = requestAnimationFrame(tick); else ctx.clearRect(0, 0, innerWidth, innerHeight);
}

// x, y in css px; n scales the dot count (old callers passed 3 to 14), spread the size in px
export function sparkle(x, y, n = 6, spread = 60, { sound = true, volume = 0.5 } = {}) {
  canvas();
  const keys = Object.keys(VARIANTS).filter((k) => k !== last);
  const v = keys[Math.floor(Math.random() * keys.length)]; last = v;
  if (sound) audio.play(v, { volume });
  const V = VARIANTS[v], count = Math.round(V.n * Math.min(1.6, Math.max(0.5, n / 6)));
  const rot = Math.random() * Math.PI * 2;
  const parts = Array.from({ length: count }, (_, i) => ({
    a0: rot + (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.5,
    rK: 0.35 + Math.random() * 0.75, riseK: 0.5 + Math.random(), spinK: 0.7 + Math.random() * 0.6,
    s: V.size[0] + Math.random() * (V.size[1] - V.size[0]), ph: Math.random() * 6.28, delay: Math.random() * 0.18,
  }));
  bursts.push({ x, y, V, parts, R: Math.max(24, spread * 1.6), dir: Math.random() < 0.5 ? -1 : 1, t0: performance.now(), peak: PEAK[v], still: reduced() });
  if (!raf) raf = requestAnimationFrame(tick);
}

export function sparkleAt(el, n, spread) {
  const r = el.getBoundingClientRect();
  sparkle(r.left + r.width / 2, r.top + r.height / 2, n, spread);
}

// A small note when she finds a lemon. Quiet: no stamp, no fanfare.
export function lemonNote(text, count = '') {
  document.querySelector('.lemon-line')?.remove();
  const ln = Object.assign(document.createElement('div'), { className: 'lemon-line', textContent: text });
  if (count) { const c = document.createElement('span'); c.className = 'lemon-line__count'; c.textContent = count; ln.append(c); }
  ln.setAttribute('role', 'status');
  document.body.append(ln);
  gsap.timeline({ onComplete: () => ln.remove() })
    .fromTo(ln, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: reduced() ? 0.2 : 0.45 })
    .to(ln, { opacity: 0, y: reduced() ? 0 : -8, duration: 0.5, ease: 'power2.in' }, 3.2);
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

// Sparkles (only ever as an answer to something she did), the lemon note, text reveals.
import gsap from 'gsap';
import { reduced } from './motion.js';

const fx = () => document.getElementById('fx');
import * as audio from '../audio/audio.js';

// Gold sparkle: a tall column of spiraling gold around the object, about a third of the
// screen high and wide, rising and widening, with two or three rings of dots spreading
// from its base, a slow bright core, a warm glow on what is around it and a few long
// four-point glints. Hundreds of dots, additive, gold with brighter centers, twinkling
// (under 3 a second), fading over about five seconds. Contained: no full-screen flash.
// Three variants, each tied to one of the sparkle sounds and clearly different in shape:
//   sweep:   one wide spiral that sweeps up and out
//   whoosh:  a punchy pop outward, then a slow drift upward
//   glitter: builds gradually into three interwoven spirals
// A random one per event, never the same twice in a row, with its own rotation and
// spiral direction; brightest when its sound is loudest (PEAK, seconds into the take).
// Reduce motion: no effect and no sound.
const PEAK = { sparkle_sweep: 0.37, sparkle_whoosh: 0.41, sparkle_glitter: 0.87 };
const LIFE = 5.2;
let last = null, cv = null, ctx = null, bursts = [], raf = 0, dot = null;

function canvas() {
  if (cv?.isConnected) return;
  cv = document.createElement('canvas'); cv.className = 'fx-cv'; cv.setAttribute('aria-hidden', 'true');
  fx().append(cv); ctx = cv.getContext('2d');
  const size = () => { const d = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * d; cv.height = innerHeight * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
  size(); addEventListener('resize', size);
  // one soft gold dot, drawn once and stamped (much cheaper than an arc per dot)
  dot = document.createElement('canvas'); dot.width = dot.height = 64;
  const g = dot.getContext('2d'), rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(255, 250, 225, 1)'); rg.addColorStop(0.18, 'rgba(255, 222, 140, 1)'); rg.addColorStop(0.42, 'rgba(242, 176, 70, .45)'); rg.addColorStop(1, 'rgba(230, 140, 40, 0)');
  g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
}

const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
function glint(x, y, len, a, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  for (const [w, l] of [[1.6, len], [1.2, len * 0.55]]) {
    for (let k = 0; k < 2; k++) {
      ctx.rotate(Math.PI / 2 * (k ? 1 : 0) + (l !== len && !k ? Math.PI / 4 : 0));
      const gr = ctx.createLinearGradient(-l, 0, l, 0);
      gr.addColorStop(0, 'rgba(255, 220, 140, 0)'); gr.addColorStop(0.5, `rgba(255, 248, 220, ${a})`); gr.addColorStop(1, 'rgba(255, 220, 140, 0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(-l, 0); ctx.lineTo(0, -w); ctx.lineTo(l, 0); ctx.lineTo(0, w); ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

function tick(now) {
  raf = 0;
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  ctx.globalCompositeOperation = 'lighter';
  bursts = bursts.filter((b) => {
    const t = Math.max(0, (now - b.t0) / 1000); // a frame stamped just before the burst began
    if (t > LIFE) return false;
    const { x: cx, y: cy, W, H, v, dir, rot } = b;
    // brightness: rises to the sound's peak, holds a moment, then fades slowly
    const env = t < b.peak ? Math.pow(t / b.peak, 1.4) : t < b.peak + 0.5 ? 1 : Math.exp(-((t - b.peak - 0.5) / (LIFE - b.peak - 0.5)) * 3.2);
    // warm glow on the surroundings, and the slow bright core
    const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, W * 0.95);
    gr.addColorStop(0, `rgba(255, 196, 96, ${(0.42 * env).toFixed(3)})`); gr.addColorStop(0.45, `rgba(240, 150, 50, ${(0.16 * env).toFixed(3)})`); gr.addColorStop(1, 'rgba(240, 150, 50, 0)');
    ctx.fillStyle = gr; ctx.fillRect(cx - W, cy - W, W * 2, W * 2);
    const cr = W * (0.22 + 0.04 * Math.sin(t * 1.6));
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, cr);
    core.addColorStop(0, `rgba(255, 252, 235, ${(0.85 * env).toFixed(3)})`); core.addColorStop(0.4, `rgba(255, 214, 120, ${(0.45 * env).toFixed(3)})`); core.addColorStop(1, 'rgba(255, 190, 80, 0)');
    ctx.fillStyle = core; ctx.fillRect(cx - cr, cy - cr, cr * 2, cr * 2);
    const base = cy + H * 0.38, top = cy - H * 0.62;
    // the column
    for (const q of b.parts) {
      let x, y, depth, al;
      if (v === 'sparkle_sweep') { // one wide spiral climbing and opening out
        const u = Math.min(1, ease(t / 2.4) * 1.08 - q.s * 0.08), along = q.s * Math.max(0, u);
        const ang = rot + dir * (q.s * 7.5 + t * 1.1) + q.j;
        const rad = W * 0.5 * (0.12 + 0.88 * along) * (0.85 + 0.15 * Math.sin(t + q.ph));
        x = cx + Math.cos(ang) * rad; depth = Math.sin(ang); y = base - (base - top) * along + depth * rad * 0.22 - t * 6;
        al = u > q.s * 0.9 ? 1 : 0;
      } else if (v === 'sparkle_whoosh') { // pop outward fast, then drift upward and spread
        const pop = ease(t / 0.45), drift = Math.max(0, t - 0.35);
        const ang = rot + q.a + dir * drift * 0.35 * q.k;
        const rad = W * 0.5 * q.r * (0.75 * pop + 0.25 * ease(drift / 3));
        x = cx + Math.cos(ang) * rad; depth = Math.sin(ang);
        y = cy + depth * rad * 0.45 - pop * H * 0.12 * q.k - drift * H * 0.11 * (0.5 + q.k);
        al = 1;
      } else { // glitter: three interwoven spirals that build up dot by dot
        const arm = q.i % 3, appear = q.s * 2.1;
        if (t < appear) continue;
        const along = q.s, ang = rot + dir * (along * 9 + t * 0.9) + arm * 2.094 + q.j * 0.4;
        const rad = W * 0.5 * (0.2 + 0.7 * along) * (0.9 + 0.1 * Math.sin(t * 0.8 + arm));
        x = cx + Math.cos(ang) * rad; depth = Math.sin(ang); y = base - (base - top) * along * ease((t - appear) / 0.8 + 0.4) + depth * rad * 0.2;
        al = ease((t - appear) / 0.5);
      }
      const tw = 0.6 + 0.4 * Math.sin(t * 10 + q.ph); // about 1.6 a second
      const a = env * tw * al * (0.55 + 0.45 * (depth * 0.5 + 0.5));
      if (a < 0.02) continue;
      const sz = q.sz * (0.8 + 0.4 * (depth * 0.5 + 0.5));
      ctx.globalAlpha = Math.min(1, a); ctx.drawImage(dot, x - sz, y - sz, sz * 2, sz * 2);
    }
    // rings of dots spreading from the base
    for (let j = 0; j < b.rings; j++) {
      const t0 = b.peak * 0.6 + j * 0.45, u = (t - t0) / 1.9;
      if (u <= 0 || u >= 1) continue;
      const R = W * 0.58 * ease(u), ra = env * (1 - u) * 0.9, n = b.ringN;
      for (let k = 0; k < n; k++) {
        const ang = rot + (k / n) * 6.283 + j * 0.3, d = Math.sin(ang);
        ctx.globalAlpha = Math.min(1, ra * (0.5 + 0.5 * (d * 0.5 + 0.5)));
        const sz = 3.2 + 1.4 * (d * 0.5 + 0.5);
        ctx.drawImage(dot, cx + Math.cos(ang) * R - sz, cy + H * 0.12 + d * R * 0.28 - sz, sz * 2, sz * 2);
      }
    }
    ctx.globalAlpha = 1;
    // a few long four-point glints around the brightest moment
    for (const g of b.glints) {
      const u = (t - b.peak - g.d) / 1.4;
      if (u <= 0 || u >= 1) continue;
      glint(cx + g.x * W * 0.5, cy + g.y * H * 0.5, g.len * Math.sin(u * Math.PI), Math.sin(u * Math.PI) * env, g.r + u * 0.4);
    }
    return true;
  });
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  if (bursts.length) raf = requestAnimationFrame(tick); else ctx.clearRect(0, 0, innerWidth, innerHeight);
}

// x, y in css px: the object's center on screen. (n and spread are from the old small
// sparkle and only nudge the size now.)
export function sparkle(x, y, n = 6, spread = 60, { sound = true, volume = 0.5 } = {}) {
  if (reduced()) return; // reduce motion: neither the effect nor its sound
  canvas();
  const keys = ['sparkle_sweep', 'sparkle_whoosh', 'sparkle_glitter'].filter((k) => k !== last);
  const v = keys[Math.floor(Math.random() * keys.length)]; last = v;
  if (sound) audio.play(v, { volume });
  const phone = Math.min(innerWidth, innerHeight) < 600;
  const N = (phone ? 230 : 430) * (v === 'sparkle_glitter' ? 1.1 : 1);
  const k = Math.min(1.15, Math.max(0.85, 0.9 + spread / 400));
  const W = Math.min(innerWidth, 1100) * 0.36 * k * (phone ? 1.25 : 1), H = innerHeight * 0.36 * k;
  const rot = Math.random() * Math.PI * 2, dir = Math.random() < 0.5 ? -1 : 1;
  const parts = Array.from({ length: Math.round(N) }, (_, i) => ({
    i, s: Math.pow(Math.random(), 0.8), j: (Math.random() - 0.5) * 0.9, a: Math.random() * 6.283, r: 0.25 + Math.random() * 0.85,
    k: 0.4 + Math.random(), ph: Math.random() * 6.283, sz: (phone ? 2.8 : 3.4) + Math.random() * (phone ? 3.5 : 5) * (Math.random() < 0.14 ? 2 : 1),
  }));
  const glints = Array.from({ length: 3 + Math.floor(Math.random() * 2) }, (_, i) => ({ x: (Math.random() - 0.5) * 1.3, y: (Math.random() - 0.7) * 1.2, len: (phone ? 34 : 50) + Math.random() * (phone ? 30 : 50), r: Math.random(), d: i * 0.35 + Math.random() * 0.3 }));
  bursts.push({ x, y, W, H, v, dir, rot, parts, glints, rings: v === 'sparkle_whoosh' ? 3 : 2, ringN: phone ? 36 : 54, t0: performance.now(), peak: PEAK[v] });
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

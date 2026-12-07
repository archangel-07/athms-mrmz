// Lace drawn as dots on a canvas, from the point lists in src/gl/lace-data.json
// (made by scripts/lace.mjs). Dot size stays the same everywhere; a piece is
// scaled by changing its pitch. Lace is a background or a border that runs off
// the edges: it never boxes anything in.
//   page:  one of five layouts each time (seeded, never the same twice in a row)
//   strip: a vertical run of big motifs on the story panel's inner edge
//   frame: a border inside a card's own box (small stories)
// Dots grow a little with a piece's scale, so big lace still reads as lace.
// A few dots shimmer slowly. With draw: true the dots appear one by one along
// the strokes (the loading screen).
import DATA from '../gl/lace-data.json';
import { reduced } from './motion.js';

const THEMES = {
  light: { dot: [85, 40, 111], a: 0.5, glow: [242, 193, 78] },
  white: { dot: [85, 40, 111], a: 0.7, glow: [242, 193, 78] },
  dark: { dot: [233, 221, 245], a: 0.62, glow: [242, 193, 78] },
};

// seeded random, and a different variant from last time for each layout
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const lastPick = {};
// the loader and login pair is remembered across visits (localStorage), so a new load
// never repeats the last pattern; other pages only within the visit
function pick(kind, n, r) {
  const store = kind === 'pair' ? localStorage : sessionStorage;
  let prev = lastPick[kind];
  try { prev ??= +store.getItem(`ofy.lace.${kind}`); } catch { /* storage unavailable */ }
  let v = Math.floor(r() * n); if (n > 1 && v === prev) v = (v + 1 + Math.floor(r() * (n - 1))) % n;
  lastPick[kind] = v;
  try { store.setItem(`ofy.lace.${kind}`, String(v)); } catch { /* storage unavailable */ }
  return v;
}
// One pattern for the loader and the login screen: the same seed and variant, so the
// dark loader fades into a light login with the very same lace. New on every load.
export function lacePair() { const seed = (Math.random() * 2 ** 31) | 0; return { seed, variant: pick('pair', 5, rng(seed)) }; }

// place a piece: [piece, x, y (css px of its top-left), pitch, flipX, flipY, rotated a quarter turn]
// A corner piece placed at corner k (0 top-left, 1 top-right, 2 bottom-left, 3 bottom-right),
// `size` css px wide, a little of it off the edge
const cornerAt = (P, k, size, w, h, off = -0.06) => {
  const p = size / P.w, cw = P.w * p, ch = P.h * p, fx = k === 1 || k === 3, fy = k >= 2;
  return [P, fx ? w - cw * (1 + off) : off * cw, fy ? h - ch * (1 + off) : off * ch, p, fx, fy];
};
// Full pages (login, loading, letter): one of several layouts, so it looks different
// each time; some enlarge a single corner until it spans most of the screen.
function pagePieces(w, h, r, variant) {
  const out = [], S = Math.min(w, h), C = DATA.corner;
  const k = Math.floor(r() * 4), opp = 3 - k;
  const sideRun = (m, size) => {
    const pm = size / m.h, y = (h - m.h * pm) / 2;
    out.push([m, -m.w * pm * 0.35, y, pm, false, false], [m, w - m.w * pm * 0.65, y, pm, true, false]);
  };
  switch (variant) {
    case 0: // four corners, large
      for (let i = 0; i < 4; i++) out.push(cornerAt(C, i, S * 0.52, w, h));
      if (h - S * 1.2 > 160 && w > 600) sideRun(DATA.big[7] || DATA.big[0], (h - S * 1.15) * 0.8);
      break;
    case 1: // one giant corner, the opposite one small, the rest empty
      out.push(cornerAt(C, k, Math.min(S * 0.98, C.w * 6.5), w, h, -0.1));
      out.push(cornerAt(C, opp, S * 0.3, w, h));
      break;
    case 2: // a diagonal pair, big, and tall motifs down the sides
      out.push(cornerAt(C, k, S * 0.7, w, h), cornerAt(C, opp, S * 0.7, w, h));
      if (w > 600) sideRun(DATA.big[Math.floor(r() * DATA.big.length)], h * 0.42);
      break;
    case 3: // a big corner, and tall motifs climbing the far side
      { out.push(cornerAt(C, k, S * 0.75, w, h, -0.08));
        const right = k === 0 || k === 2, m = DATA.big[Math.floor(r() * DATA.big.length)], pm = Math.min(6, (h * 0.3) / m.h);
        for (let j = 0; j < 3; j++) out.push([m, right ? w - m.w * pm * 0.7 : -m.w * pm * 0.3, h * (0.08 + j * 0.31), pm, right, j % 2 === 1]); }
      break;
    default: // giant corner and its mirror: a frame that sweeps across two corners
      out.push(cornerAt(C, k, S * 0.82, w, h, -0.08), cornerAt(C, k ^ 1, S * 0.82, w, h, -0.08));
      out.push(cornerAt(C, opp, S * 0.26, w, h), cornerAt(C, opp ^ 1, S * 0.26, w, h));
  }
  return out;
}

// The story panel's (and settings') inner edge: big motifs centered on the edge, so only
// their inner half shows and the lace runs off the edge; the order and size vary. At most
// STRIP_B px of it shows, so the panel's padding (1.5x that) keeps the words clear.
export const STRIP_B = 52;
function stripPieces(w, h, r) {
  const out = [];
  const pool = [...DATA.big, ...DATA.small.slice(0, 3)].filter(Boolean);
  const pr = 3.4 + r() * 1.0, gap = 4 + r() * 12;
  let y = -r() * 40, i = Math.floor(r() * pool.length);
  while (y < h) {
    const m = pool[i % pool.length], p = Math.min(pr, (2 * STRIP_B) / m.w);
    out.push([m, -m.w * p * 0.5, y, p, false, r() < 0.5]);
    y += m.h * p + gap; i += 1 + Math.floor(r() * 3);
  }
  return out;
}

// A card's border, all of it inside the card's own box (the canvas is the card): a band
// FRAME_B px thick of small motifs along each edge and a small rosette in each corner.
// The card's padding is 1.5x the band, so the words never touch it.
export const FRAME_B = 22;
function framePieces(w, h, r) {
  const out = [], B = FRAME_B, I = 2; // band thickness, and its distance from the card's edge
  const pool = [DATA.small[4], DATA.small[2]].filter(Boolean), m0 = pool[Math.floor(r() * pool.length)];
  const p = B / m0.w, L = m0.h * p, gap = 5;
  const rose = DATA.small[1] || m0, pc = (B + 8) / Math.max(rose.w, rose.h), C = Math.max(rose.w, rose.h) * pc + 6; // corner zone
  // along the top and bottom (a quarter turn, so the motif's width is the band), then the sides
  const runH = (y, fy) => { const span = w - 2 * C, n = Math.max(1, Math.floor((span + gap) / (L + gap))), sx = C + (span - n * (L + gap) + gap) / 2; for (let j = 0; j < n; j++) out.push([m0, sx + j * (L + gap), y, p, false, fy, true]); };
  const runV = (x, fx) => { const span = h - 2 * C, n = Math.max(1, Math.floor((span + gap) / (L + gap))), sy = C + (span - n * (L + gap) + gap) / 2; for (let j = 0; j < n; j++) out.push([m0, x, sy + j * (L + gap), p, fx, j % 2 === 1]); };
  runH(I, false); runH(h - I - B, true); runV(I, false); runV(w - I - B, true);
  for (let k = 0; k < 4; k++) { const fx = k === 1 || k === 3, fy = k >= 2; out.push([rose, fx ? w - I - rose.w * pc : I, fy ? h - I - rose.h * pc : I, pc, fx, fy]); }
  return out;
}

export function makeLace(host, opt = {}) {
  const o = { theme: 'light', layout: 'page', draw: false, dur: 2600, r: 0.95, seed: (Math.random() * 2 ** 31) | 0, ...opt };
  const variant = o.layout !== 'page' ? 0 : o.variant ?? pick('page', 5, rng(o.seed));
  const T = THEMES[o.theme] || THEMES.light;
  const cv = document.createElement('canvas');
  cv.className = `lace-cv lace-cv--${o.layout}`;
  cv.setAttribute('aria-hidden', 'true');
  host.prepend(cv);
  const ctx = cv.getContext('2d');
  let dots = new Float32Array(0), shimmer = [], W = 0, H = 0, dpr = 1, raf = 0, start = 0, drawing = o.draw && !reduced(), alive = true;
  const base = document.createElement('canvas'), bctx = base.getContext('2d');

  const layout = () => {
    // the canvas's own layout size (a strip is narrower than its host); untransformed
    if (!cv.clientWidth && getComputedStyle(cv).display === 'none') return; // hidden here (a phone's panel has no strip): nothing to build
    W = Math.max(1, cv.clientWidth || host.clientWidth); H = Math.max(1, cv.clientHeight || host.clientHeight);
    dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = base.width = Math.round(W * dpr); cv.height = base.height = Math.round(H * dpr);
    const r = rng(o.seed); // same layout on every resize of this instance
    const pieces = o.layout === 'strip' ? stripPieces(W, H, r) : o.layout === 'frame' ? framePieces(W, H, r) : pagePieces(W, H, r, variant);
    const list = [];
    for (const [m, x, y, p, fx, fy, rot] of pieces) {
      const pp = m.p, rad = o.layout === 'frame' ? Math.max(0.6, Math.min(0.95, p * 0.55)) : Math.max(o.r, p * 0.3);
      for (let i = 0; i < pp.length; i += 2) {
        let gx = pp[i], gy = pp[i + 1];
        if (rot) [gx, gy] = [gy, m.w - 1 - gx];
        const ww = rot ? m.h : m.w, hh = rot ? m.w : m.h;
        if (fx) gx = ww - 1 - gx; if (fy) gy = hh - 1 - gy;
        // big pieces: a little jitter so the dot grid never shows
        const jit = o.layout === 'page' && p > 2.5;
        const jx = jit ? (((i * 2654435761) >>> 0) % 1000 / 1000 - 0.5) * p * 0.34 : 0, jy = jit ? (((i * 40503 + 7) >>> 0) % 1000 / 1000 - 0.5) * p * 0.34 : 0;
        const X = x + gx * p + jx, Y = y + gy * p + jy;
        // frames stay inside their own box: a dot whose disc would cross the edge is left out
        const m0 = o.layout === 'frame' ? rad + 0.5 : -4;
        if (X > m0 && Y > m0 && X < W - m0 && Y < H - m0) list.push(X, Y, i / pp.length, rad);
      }
    }
    dots = new Float32Array(list);
    // a few dots shimmer: about one in forty
    shimmer = [];
    for (let i = 0; i < dots.length; i += 4) if (((i * 2654435761) >>> 0) % 40 === 0) shimmer.push(i);
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0); bctx.clearRect(0, 0, W, H);
    paint(bctx, 1);
  };
  const col = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  // draw dots whose stroke order is below `upto` (0..1, per piece)
  function paint(c, upto) {
    c.fillStyle = col(T.dot, T.a);
    c.beginPath();
    for (let i = 0; i < dots.length; i += 4) {
      if (dots[i + 2] > upto) continue;
      c.moveTo(dots[i] + dots[i + 3], dots[i + 1]); c.arc(dots[i], dots[i + 1], dots[i + 3], 0, Math.PI * 2);
    }
    c.fill();
  }
  let last = 0;
  const frame = (t) => {
    raf = 0;
    if (!alive) return;
    if (t - last < 33 && !drawing) { raf = requestAnimationFrame(frame); return; } // shimmer at ~30 fps
    last = t;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    if (drawing) {
      const k = Math.min(1, (t - start) / o.dur);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); paint(ctx, k * k * (3 - 2 * k));
      if (k >= 1) drawing = false;
    } else ctx.drawImage(base, 0, 0);
    if (!drawing && !reduced()) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const s = t / 1000;
      for (const i of shimmer) {
        const ph = (i * 0.618) % 6.283, a = Math.max(0, Math.sin(s * 0.7 + ph)) ** 6;
        if (a < 0.03) continue;
        ctx.fillStyle = col(T.glow, 0.85 * a); ctx.beginPath(); ctx.arc(dots[i], dots[i + 1], dots[i + 3] * 1.5, 0, 7); ctx.fill();
        ctx.fillStyle = col(T.glow, 0.18 * a); ctx.beginPath(); ctx.arc(dots[i], dots[i + 1], dots[i + 3] * 4, 0, 7); ctx.fill();
      }
    }
    if (!document.hidden && cv.isConnected && (drawing || !reduced())) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (!raf && alive) raf = requestAnimationFrame(frame); };
  const ro = new ResizeObserver(() => { layout(); kick(); });
  ro.observe(host);
  const vis = () => { if (!document.hidden) kick(); };
  document.addEventListener('visibilitychange', vis);
  layout();
  start = performance.now();
  kick();
  return {
    el: cv,
    redraw() { drawing = !reduced(); start = performance.now(); kick(); },
    stop() { alive = false; ro.disconnect(); document.removeEventListener('visibilitychange', vis); cancelAnimationFrame(raf); cv.remove(); },
  };
}

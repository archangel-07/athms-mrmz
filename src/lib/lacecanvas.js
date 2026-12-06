// Lace drawn as dots on a canvas, from the point lists in src/gl/lace-data.json
// (made by scripts/lace.mjs). Dot size stays the same everywhere; a piece is
// scaled by changing its pitch. Lace is a background or a border that runs off
// the edges: it never boxes anything in.
//   page:  four mirrored corner flourishes plus scroll pieces down the sides
//   strip: a narrow vertical run of motifs (the story panel's inner edge)
// A few dots shimmer slowly. With draw: true the dots appear one by one along
// the strokes (the loading screen).
import DATA from '../gl/lace-data.json';
import { reduced } from './motion.js';

const THEMES = {
  light: { dot: [85, 40, 111], a: 0.5, glow: [242, 193, 78] },
  white: { dot: [85, 40, 111], a: 0.55, glow: [242, 193, 78] },
  dark: { dot: [233, 221, 245], a: 0.62, glow: [242, 193, 78] },
};

// place a piece: [piece, x, y (css px of its top-left), pitch, flipX, flipY]
function pagePieces(w, h) {
  const out = [];
  const C = DATA.corner;
  // corners: about 38% of the short side, a little of each one off screen
  const pc = Math.max(1.5, Math.min(3.4, (Math.min(w, h) * 0.42) / C.w));
  const cw = C.w * pc, ch = C.h * pc, off = -0.06;
  out.push([C, off * cw, off * ch, pc, false, false]);
  out.push([C, w - cw * (1 + off), off * ch, pc, true, false]);
  out.push([C, off * cw, h - ch * (1 + off), pc, false, true]);
  out.push([C, w - cw * (1 + off), h - ch * (1 + off), pc, true, true]);
  // sides: tall motifs between the corners when there is room
  const gap = h - 2 * ch * 0.94;
  if (gap > 160 && w > 600) {
    const m = DATA.big[7] || DATA.big[0];
    const pm = Math.min(pc, (gap * 0.8) / m.h);
    const y = (h - m.h * pm) / 2;
    out.push([m, -m.w * pm * 0.3, y, pm, false, false]);
    out.push([m, w - m.w * pm * 0.7, y, pm, true, false]);
  }
  return out;
}

function stripPieces(w, h) {
  // motifs centered on the panel's edge, so only their inner half shows: the lace
  // runs off the edge rather than boxing the panel in
  const out = [];
  const seq = [DATA.big[7], DATA.small[1], DATA.big[4], DATA.small[2], DATA.big[0]].filter(Boolean);
  const p = 1.7;
  let y = -10, i = 0;
  while (y < h) {
    const m = seq[i % seq.length];
    out.push([m, -m.w * p * 0.5, y, p, false, i % 2 === 1]);
    y += m.h * p + 10; i++;
  }
  return out;
}

export function makeLace(host, opt = {}) {
  const o = { theme: 'light', layout: 'page', draw: false, dur: 2600, r: 0.95, ...opt };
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
    W = Math.max(1, cv.clientWidth || host.clientWidth); H = Math.max(1, cv.clientHeight || host.clientHeight);
    dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = base.width = Math.round(W * dpr); cv.height = base.height = Math.round(H * dpr);
    const pieces = o.layout === 'strip' ? stripPieces(W, H) : pagePieces(W, H);
    const list = [];
    for (const [m, x, y, p, fx, fy] of pieces) {
      const pp = m.p;
      for (let i = 0; i < pp.length; i += 2) {
        const gx = fx ? m.w - 1 - pp[i] : pp[i], gy = fy ? m.h - 1 - pp[i + 1] : pp[i + 1];
        const X = x + gx * p, Y = y + gy * p;
        if (X > -4 && Y > -4 && X < W + 4 && Y < H + 4) list.push(X, Y, i / pp.length);
      }
    }
    dots = new Float32Array(list);
    // a few dots shimmer: about one in forty
    shimmer = [];
    for (let i = 0; i < dots.length; i += 3) if (((i * 2654435761) >>> 0) % 40 === 0) shimmer.push(i);
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0); bctx.clearRect(0, 0, W, H);
    paint(bctx, 1);
  };
  const col = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  // draw dots whose stroke order is below `upto` (0..1, per piece)
  function paint(c, upto) {
    c.fillStyle = col(T.dot, T.a);
    c.beginPath();
    for (let i = 0; i < dots.length; i += 3) {
      if (dots[i + 2] > upto) continue;
      c.moveTo(dots[i] + o.r, dots[i + 1]); c.arc(dots[i], dots[i + 1], o.r, 0, Math.PI * 2);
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
        ctx.fillStyle = col(T.glow, 0.85 * a); ctx.beginPath(); ctx.arc(dots[i], dots[i + 1], o.r * 1.5, 0, 7); ctx.fill();
        ctx.fillStyle = col(T.glow, 0.18 * a); ctx.beginPath(); ctx.arc(dots[i], dots[i + 1], o.r * 4, 0, 7); ctx.fill();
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

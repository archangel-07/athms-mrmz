// Lace drawn as dots, from the point lists in src/gl/lace-data.json (made by
// scripts/lace.mjs). Dot size stays the same everywhere; a piece is scaled by
// changing its pitch. Lace is a background or a border that runs off the edges:
// it never boxes anything in.
//   page:  one of five layouts each time (seeded, never the same twice in a row)
//   strip: a vertical run of big motifs on the story panel's inner edge
//   frame: a border around a card (small stories), clipped to the card's box
// Dots grow a little with a piece's scale, so big lace still reads as lace.
// A few dots shimmer slowly.
//
// Round 5 rendering: one shared WebGL context draws every lace on screen (loader, login,
// letter, story panel, settings, frames). Each lace keeps its own 2D canvas in the page
// (so it sits in the right place in the DOM's stacking order) and copies its pixels
// from the shared GL canvas after each draw. A lace's dots go to the GPU once, as one
// points buffer (cached by layout, size and seed, so reopening a panel uploads nothing).
// The reveal is one uniform: each dot has its own time along the strokes and eases in
// over 250 ms, the whole lace in about a second. No per-dot work in JavaScript per frame.
// Then the finished lace is kept as a picture, and the shimmer (about one dot in forty,
// 30 fps) draws over it; it pauses when the tab or the lace is hidden, and with reduce
// motion nothing redraws at all. Without WebGL the same dots are painted with the 2D
// canvas (no per-dot easing).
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
  const gap = 4 + r() * 12, pr = 3.4 + r() * 1.0;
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

// ---- the shared GL lace renderer ------------------------------------------------
const GL = { tried: false, gl: null, cv: null, prog: null, loc: null, cache: new Map() };
const VS = `attribute vec2 aP; attribute float aT, aR, aPh;
uniform vec2 uRes; uniform float uDpr, uRev, uSpread, uFade, uTime, uShim;
varying float vA, vS, vCore, vEdge;
void main() {
  float k = clamp((uRev - aT * uSpread) / uFade, 0.0, 1.0); k = k * k * (3.0 - 2.0 * k);
  float s = aPh >= 0.0 ? pow(max(0.0, sin(uTime * 0.7 + aPh)), 6.0) * uShim * k : 0.0;
  float rad = aR * (0.45 + 0.55 * k);
  float size = (s > 0.03 ? rad * 8.0 : rad * 2.0 + 1.0) * uDpr;
  vA = k; vS = s; vCore = s > 0.03 ? 0.25 : rad * 2.0 * uDpr / size; vEdge = 2.0 / size;
  gl_PointSize = k <= 0.0 ? 0.0 : size;
  vec2 c = aP / uRes * 2.0 - 1.0; gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
}`;
const FS = `precision mediump float;
uniform vec3 uCol, uGlow; uniform float uAlpha;
varying float vA, vS, vCore, vEdge;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  float a = (1.0 - smoothstep(vCore - vEdge, vCore, r)) * uAlpha;
  vec4 o = vec4(uCol * a, a);
  if (vS > 0.03) { // the shimmer: a gold core and a soft halo over the dot
    float g1 = (1.0 - smoothstep(0.375 - vEdge, 0.375, r)) * 0.85 * vS, g2 = (1.0 - smoothstep(0.85, 1.0, r)) * 0.18 * vS;
    o = vec4(uGlow * g1, g1) + o * (1.0 - g1); o = vec4(uGlow * g2, g2) + o * (1.0 - g2);
  }
  if (o.a < 0.004) discard;
  gl_FragColor = o * vA;
}`;
function glInit() {
  if (GL.tried) return GL.gl;
  GL.tried = true;
  try {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1;
    const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false });
    if (!gl) return null;
    const sh = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    const loc = {}; for (const n of ['aP', 'aT', 'aR', 'aPh']) loc[n] = gl.getAttribLocation(prog, n);
    for (const n of ['uRes', 'uDpr', 'uRev', 'uSpread', 'uFade', 'uTime', 'uShim', 'uCol', 'uGlow', 'uAlpha']) loc[n] = gl.getUniformLocation(prog, n);
    gl.useProgram(prog); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST);
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); GL.gl = null; GL.cache.clear(); });
    Object.assign(GL, { gl, cv, prog, loc });
    return gl;
  } catch (e) { console.warn('lace: 2D fallback', e); GL.gl = null; return null; }
}
// one points buffer per lace layout (x, y, order, radius, shimmer phase or -1), kept for reuse
function glBuffer(key, dots) {
  const gl = GL.gl; let b = GL.cache.get(key);
  if (b) { GL.cache.delete(key); GL.cache.set(key, b); return b; } // most recent last
  const n = dots.length / 4, data = new Float32Array(n * 5);
  for (let i = 0, j = 0; i < dots.length; i += 4, j += 5) {
    data[j] = dots[i]; data[j + 1] = dots[i + 1]; data[j + 2] = dots[i + 2]; data[j + 3] = dots[i + 3];
    data[j + 4] = ((i * 2654435761) >>> 0) % 40 === 0 ? (i * 0.618) % 6.283 : -1; // about one in forty shimmers
  }
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  b = { buf, n, dots }; GL.cache.set(key, b);
  while (GL.cache.size > 12) { const [k0, v0] = GL.cache.entries().next().value; gl.deleteBuffer(v0.buf); GL.cache.delete(k0); }
  return b;
}
function glDraw(b, Wp, Hp, W, H, dpr, T, rev, spread, time, shim) {
  const gl = GL.gl, cv = GL.cv, L = GL.loc;
  if (cv.width < Wp || cv.height < Hp) { cv.width = Math.max(cv.width, Wp); cv.height = Math.max(cv.height, Hp); }
  const y0 = cv.height - Hp; // the top left of the GL canvas, which is what drawImage reads
  gl.viewport(0, y0, Wp, Hp); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y0, Wp, Hp);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform2f(L.uRes, W, H); gl.uniform1f(L.uDpr, dpr); gl.uniform1f(L.uRev, rev); gl.uniform1f(L.uSpread, spread); gl.uniform1f(L.uFade, 0.25);
  gl.uniform1f(L.uTime, time); gl.uniform1f(L.uShim, shim); gl.uniform1f(L.uAlpha, T.a);
  gl.uniform3f(L.uCol, T.dot[0] / 255, T.dot[1] / 255, T.dot[2] / 255); gl.uniform3f(L.uGlow, T.glow[0] / 255, T.glow[1] / 255, T.glow[2] / 255);
  gl.bindBuffer(gl.ARRAY_BUFFER, b.buf);
  const st = 20; [['aP', 2, 0], ['aT', 1, 8], ['aR', 1, 12], ['aPh', 1, 16]].forEach(([n, k, o]) => { gl.enableVertexAttribArray(L[n]); gl.vertexAttribPointer(L[n], k, gl.FLOAT, false, st, o); });
  gl.drawArrays(gl.POINTS, 0, b.n);
  gl.disable(gl.SCISSOR_TEST);
  return y0;
}

export function makeLace(host, opt = {}) {
  // strips and frames use one of a few fixed seeds, so reopening finds its buffer ready
  const seed0 = opt.layout && opt.layout !== 'page' && opt.seed == null ? 1000 + Math.floor(Math.random() * 4) * 7919 : null;
  const o = { theme: 'light', layout: 'page', draw: false, dur: 1100, r: 0.95, seed: seed0 ?? ((Math.random() * 2 ** 31) | 0), ...opt };
  const variant = o.layout !== 'page' ? 0 : o.variant ?? pick('page', 5, rng(o.seed));
  const T = THEMES[o.theme] || THEMES.light;
  const cv = document.createElement('canvas');
  cv.className = `lace-cv lace-cv--${o.layout}`;
  cv.setAttribute('aria-hidden', 'true');
  host.prepend(cv);
  const ctx = cv.getContext('2d');
  const gl = glInit();
  let dots = new Float32Array(0), shimmer = [], W = 0, H = 0, dpr = 1, raf = 0, start = 0, alive = true, key = '', seen = true;
  let drawing = o.draw && !reduced();
  // the finished lace, kept as a picture (copied from the GL canvas, or painted without
  // WebGL); the shimmer then draws a few gold dots over it, so a still lace costs one copy
  let base = null, bctx = null;
  const bake = () => {
    base = document.createElement('canvas'); bctx = base.getContext('2d'); base.width = cv.width; base.height = cv.height;
    if (gl && GL.gl) { const b = GL.cache.get(key) || glBuffer(key, dots); glDraw(b, cv.width, cv.height, W, H, dpr, T, 99, spread, 0, 0); bctx.drawImage(GL.cv, 0, 0, cv.width, cv.height, 0, 0, cv.width, cv.height); }
    else { bctx.setTransform(dpr, 0, 0, dpr, 0, 0); paint(bctx, 1); }
    shimmer = []; for (let i = 0; i < dots.length; i += 4) if (((i * 2654435761) >>> 0) % 40 === 0) shimmer.push(i);
  };
  const spread = Math.max(0.2, o.dur / 1000 - 0.25); // the last dot starts 250 ms before the end
  const stats = (window.__lace ||= { ms: 0, frames: 0, layout: 0, dots: 0, inst: 0 });
  // caps by viewport: a phone gets fewer lace dots than a desktop
  const cap = Math.round(Math.min(26000, Math.max(5000, innerWidth * innerHeight / 45)));

  const layout = () => {
    const t0 = performance.now();
    // the canvas's own layout size (a strip is narrower than its host); untransformed
    if (!cv.clientWidth && getComputedStyle(cv).display === 'none') { stats.layout += performance.now() - t0; return; } // hidden here (a phone's panel has no strip): nothing to build
    W = Math.max(1, cv.clientWidth || host.clientWidth); H = Math.max(1, cv.clientHeight || host.clientHeight);
    dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    key = `${o.layout}|${variant}|${o.seed}|${Math.round(W)}|${Math.round(H)}|${o.r}`;
    if (gl && GL.cache.has(key)) { dots = GL.cache.get(key).dots; base = null; stats.layout += performance.now() - t0; return; } // built before: nothing to do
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
    // over the cap: keep an even share (fixed by index, so it never flickers)
    let arr = list;
    if (list.length / 4 > cap) { const k = cap / (list.length / 4); arr = []; for (let i = 0, j = 0; i < list.length; i += 4, j++) if (Math.floor((j + 1) * k) > Math.floor(j * k)) arr.push(list[i], list[i + 1], list[i + 2], list[i + 3]); }
    dots = new Float32Array(arr);
    stats.dots += dots.length / 4; stats.inst++;
    base = null;
    if (gl) glBuffer(key, dots);
    stats.layout += performance.now() - t0;
  };
  const col = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  // 2D fallback: draw dots whose stroke order is below `upto` (0..1, per piece)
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
    const t0 = performance.now(); try { draw(t); } finally { stats.ms += performance.now() - t0; stats.frames++; }
  };
  const draw = (t) => {
    if (t - last < 33 && !drawing) { raf = requestAnimationFrame(frame); return; } // shimmer at ~30 fps
    last = t;
    const el = (t - start) / 1000, shim = reduced() ? 0 : 1;
    if (drawing && el >= o.dur / 1000) drawing = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    if (drawing && gl && GL.gl) { // the reveal: one uniform, every dot easing in on its own time
      const b = GL.cache.get(key) || glBuffer(key, dots);
      glDraw(b, cv.width, cv.height, W, H, dpr, T, el, spread, 0, 0);
      ctx.drawImage(GL.cv, 0, 0, cv.width, cv.height, 0, 0, cv.width, cv.height);
    } else if (drawing) { const k = Math.min(1, el / (o.dur / 1000)); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); paint(ctx, k); }
    else {
      if (!base) bake();
      ctx.drawImage(base, 0, 0);
      if (shim) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const s = t / 1000;
        for (const i of shimmer) {
          const ph = (i * 0.618) % 6.283, a = Math.max(0, Math.sin(s * 0.7 + ph)) ** 6;
          if (a < 0.03) continue;
          ctx.fillStyle = col(T.glow, 0.85 * a); ctx.beginPath(); ctx.arc(dots[i], dots[i + 1], dots[i + 3] * 1.5, 0, 7); ctx.fill();
          ctx.fillStyle = col(T.glow, 0.18 * a); ctx.beginPath(); ctx.arc(dots[i], dots[i + 1], dots[i + 3] * 4, 0, 7); ctx.fill();
        }
      }
    }
    // keep going while it draws or shimmers, and only while it can be seen
    if (!document.hidden && cv.isConnected && seen && (drawing || shim)) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (!raf && alive) raf = requestAnimationFrame(frame); };
  // a GL context loss mid-way: the next frame rebuilds the buffer from the kept dots
  const ro = new ResizeObserver(() => { layout(); kick(); });
  ro.observe(host);
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) kick(); });
  io.observe(cv);
  const vis = () => { if (!document.hidden) kick(); };
  document.addEventListener('visibilitychange', vis);
  layout();
  start = performance.now();
  kick();
  return {
    el: cv,
    redraw() { drawing = !reduced(); start = performance.now(); kick(); },
    stop() { alive = false; ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', vis); cancelAnimationFrame(raf); cv.remove(); },
  };
}

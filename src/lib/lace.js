// Lace frames built from real lace parts, as SVG:
//   - a scalloped outer edge with picot dots (plum line, lilac fill)
//   - a band of motifs between the corners (eyelet flowers, leaf pairs, trefoils),
//     spaced by hand-ish jitter so the rhythm never looks machine-made
//   - a small leaf vine and a stitch row along the inner edge
//   - four different corners: a rosette, a leaf spray, an eyelet cluster, a heart rosette
// Everything draws itself on, outward from the top-left corner.
import { reduced as reduce } from './motion.js';

const NS = 'http://www.w3.org/2000/svg';
const f1 = (v) => v.toFixed(1);

function rng(seed) { let s = (Math.abs(Math.round(seed)) % 2147483646) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function build(svg, w, h, o) {
  const T = o.size, ins = o.inset, mini = T < 18;
  const rand = rng(w * 7 + h * 13 + T * 31);
  const per = 2 * ((w - 2 * ins) + (h - 2 * ins));
  const parts = [];
  const delay = (t) => Math.round((Math.min(t, per - t) / (per / 2)) * o.dur);
  const put = (tag, attrs, cls, t) => {
    let a = `<${tag} class="${cls}"`;
    for (const k in attrs) a += ` ${k}="${typeof attrs[k] === 'number' ? f1(attrs[k]) : attrs[k]}"`;
    if (o.draw) a += ` style="--d:${delay(t)}ms"`;
    parts.push(a + '/>');
  };
  const circ = (x, y, r, cls, t) => put('circle', { cx: x, cy: y, r }, cls, t);
  // petal: a lens along `deg`, centered on x,y (a path, so CSS transforms never fight an SVG transform attribute)
  const ell = (x, y, rx, ry, deg, cls, t) => {
    const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), k = ry * 2;
    const ax = x - c * rx, ay = y - s * rx, bx = x + c * rx, by = y + s * rx;
    put('path', { d: `M${f1(ax)} ${f1(ay)}Q${f1(x - s * k)} ${f1(y + c * k)} ${f1(bx)} ${f1(by)}Q${f1(x + s * k)} ${f1(y - c * k)} ${f1(ax)} ${f1(ay)}Z` }, cls, t);
  };
  const leaf = (x, y, len, deg, cls, t) => {
    const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), wd = len * 0.36;
    const tip = [x + c * len, y + s * len], m1 = [x + c * len * 0.5 - s * wd, y + s * len * 0.5 + c * wd], m2 = [x + c * len * 0.5 + s * wd, y + s * len * 0.5 - c * wd];
    put('path', { d: `M${f1(x)} ${f1(y)}Q${f1(m1[0])} ${f1(m1[1])} ${f1(tip[0])} ${f1(tip[1])}Q${f1(m2[0])} ${f1(m2[1])} ${f1(x)} ${f1(y)}Z` }, cls, t);
  };

  // motifs ---------------------------------------------------------------
  const flower = (x, y, R, rot, t) => {
    const k = rand() < 0.5 ? 5 : 6;
    for (let i = 0; i < k; i++) { const a = rot + (i / k) * Math.PI * 2; ell(x + Math.cos(a) * R * 0.55, y + Math.sin(a) * R * 0.55, R * 0.4, R * 0.25, (a * 180) / Math.PI, 'f', t); }
    circ(x, y, R * 0.24, 'h', t);
  };
  const leafPair = (x, y, R, dir, t) => {
    const deg = (dir * 180) / Math.PI;
    leaf(x, y, R * 0.95, deg - 38, 'f', t); leaf(x, y, R * 0.95, deg + 180 + 38, 'f', t);
    circ(x, y, R * 0.13, 'k', t);
  };
  const trefoil = (x, y, R, rot, t) => {
    for (let i = 0; i < 3; i++) { const a = rot + (i / 3) * Math.PI * 2 - Math.PI / 2; circ(x + Math.cos(a) * R * 0.36, y + Math.sin(a) * R * 0.36, R * 0.22, 'f', t); }
    circ(x, y, R * 0.1, 'p', t);
  };

  // edges -----------------------------------------------------------------
  const x0 = ins, y0 = ins, x1 = w - ins, y1 = h - ins;
  // [start x, y, dir x, y, outward normal x, y, length]
  const edges = [[x0, y0, 1, 0, 0, -1, x1 - x0], [x1, y0, 0, 1, 1, 0, y1 - y0], [x1, y1, -1, 0, 0, 1, x1 - x0], [x0, y1, 0, -1, -1, 0, y1 - y0]];
  const C = T * 1.2; // corner zone
  const sd = T * 0.3, band = T - sd;
  let run = 0;
  for (const [ax, ay, dx, dy, nx, ny, L] of edges) {
    const P = (s, q) => [ax + dx * s - nx * q, ay + dy * s - ny * q]; // q measured inward from the outer line
    const span = L - 2 * C;
    if (span > T) {
      // scallops + picots
      const n = Math.max(1, Math.round(span / (T * 0.82)));
      const sw = span / n;
      for (let i = 0; i < n; i++) {
        const s0 = C + i * sw, t = run + s0 + sw / 2;
        const a = P(s0, sd), b = P(s0 + sw, sd), c = P(s0 + sw / 2, -sd);
        put('path', { d: `M${f1(a[0])} ${f1(a[1])}Q${f1(c[0])} ${f1(c[1])} ${f1(b[0])} ${f1(b[1])}Z` }, 's', t);
        const pk = P(s0 + sw / 2, -1.6); circ(pk[0], pk[1], mini ? 0.8 : 1.15, 'p', t);
        if (!mini) for (const u of [0.2, 0.8]) { const q = sd * (1 - 4 * u * (1 - u)); const pp = P(s0 + sw * u, q - 1.7); circ(pp[0], pp[1], 0.85, 'p', t); }
      }
      // header line under the scallops
      const la = P(C, sd), lb = P(L - C, sd);
      put('path', { d: `M${f1(la[0])} ${f1(la[1])}L${f1(lb[0])} ${f1(lb[1])}`, pathLength: 1 }, 'ln', run + L / 2);
      // motif band: irregular rhythm
      const qc = sd + band * 0.5;
      let s = C + band * 0.7;
      const dir = Math.atan2(dy, dx);
      let last = -1;
      while (s < L - C - band * 0.6) {
        const [x, y] = P(s, qc), t = run + s, R = band * 0.46;
        let pick = rand();
        if (mini) { (pick < 0.6 ? trefoil : flower)(x, y, R * 1.05, rand() * 6, t); }
        else {
          if (pick < 0.48 && last !== 0) { flower(x, y, R, rand() * 6, t); last = 0; }
          else if (pick < 0.78 && last !== 1) { leafPair(x, y, R, dir, t); last = 1; }
          else if (pick < 0.93) { trefoil(x, y, R * 0.95, dir + (rand() - 0.5) * 0.6, t); last = 2; }
          else { circ(x, y, R * 0.16, 'p', t); last = 3; }
        }
        s += band * (mini ? 1.1 : 1.08) * (0.82 + rand() * 0.42);
      }
      if (!mini) {
        // leaf vine along the inner edge
        const qv = T - 0.5, wl = band * 1.3, amp = 1.3;
        let d = '';
        for (let si = C; si <= L - C + 0.1; si += 3) { const p = P(si, qv + Math.sin((si / wl) * Math.PI * 2) * amp); d += `${d ? 'L' : 'M'}${f1(p[0])} ${f1(p[1])}`; }
        put('path', { d, pathLength: 1 }, 'ln ln--vine', run + L / 2);
        let crest = 0;
        for (let si = C + wl * 0.25; si < L - C; si += wl, crest++) {
          if (rand() < 0.35) continue;
          const p = P(si, qv + amp);
          leaf(p[0], p[1], band * 0.32, (dir * 180) / Math.PI + (crest % 2 ? 140 : 40) * (nx || ny ? 1 : 1) + (ny === -1 || nx === 1 ? 0 : 0), 'f f--small', run + si);
        }
        // stitches
        for (let si = C; si < L - C; si += 5) { const p = P(si, T + 2.2); circ(p[0], p[1], 0.6, 'p p--stitch', run + si); }
      }
    }
    run += L;
  }

  // corners: four different ones -------------------------------------------
  const corners = [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]];
  const Rc = T * (mini ? 0.62 : 0.66);
  corners.forEach(([cx, cy, sx, sy], ci) => {
    const co = T * (mini ? 0.5 : 0.58), x = cx + sx * co, y = cy + sy * co, t = (ci * per) / 4;
    const out = Math.atan2(-sy, -sx); // pointing to the outer corner
    if (mini) {
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ell(x + Math.cos(a) * Rc * 0.5, y + Math.sin(a) * Rc * 0.5, Rc * 0.36, Rc * 0.22, (a * 180) / Math.PI, 'f', t); }
      circ(x, y, Rc * 0.2, ci % 2 ? 'k' : 'h', t);
      return;
    }
    const v = ci % 4;
    if (v === 0) { // rosette
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; circ(x + Math.cos(a) * Rc * 1.0, y + Math.sin(a) * Rc * 1.0, 1.1, 'p', t); }
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; ell(x + Math.cos(a) * Rc * 0.62, y + Math.sin(a) * Rc * 0.62, Rc * 0.34, Rc * 0.2, (a * 180) / Math.PI, 's', t); }
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.3; ell(x + Math.cos(a) * Rc * 0.3, y + Math.sin(a) * Rc * 0.3, Rc * 0.2, Rc * 0.12, (a * 180) / Math.PI, 'f', t); }
      circ(x, y, Rc * 0.13, 'k', t);
    } else if (v === 1) { // leaf spray on a curved stem
      const a0 = out + Math.PI; // stem runs from the corner inward
      const sx0 = x + Math.cos(out) * Rc * 0.9, sy0 = y + Math.sin(out) * Rc * 0.9;
      const ex = x + Math.cos(a0) * Rc * 0.8, ey = y + Math.sin(a0) * Rc * 0.8;
      const mx = x + Math.cos(a0 + 1.4) * Rc * 0.5, my = y + Math.sin(a0 + 1.4) * Rc * 0.5;
      put('path', { d: `M${f1(sx0)} ${f1(sy0)}Q${f1(mx)} ${f1(my)} ${f1(ex)} ${f1(ey)}`, pathLength: 1 }, 'ln', t);
      for (let i = 0; i < 5; i++) {
        const u = 0.15 + i * 0.18, px = (1 - u) ** 2 * sx0 + 2 * u * (1 - u) * mx + u * u * ex, py = (1 - u) ** 2 * sy0 + 2 * u * (1 - u) * my + u * u * ey;
        leaf(px, py, Rc * (0.62 - i * 0.05), (a0 * 180) / Math.PI + (i % 2 ? 55 : -55), 'f', t);
      }
      circ(ex, ey, Rc * 0.16, 'k', t);
      circ(sx0, sy0, Rc * 0.12, 'h', t);
    } else if (v === 2) { // eyelet cluster
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; circ(x + Math.cos(a) * Rc * 0.66, y + Math.sin(a) * Rc * 0.66, 1.15, 'p', t); }
      circ(x, y, Rc * 0.46, 's', t);
      circ(x, y, Rc * 0.24, 'h', t);
      for (const da of [-0.9, 0, 0.9]) { const a = out + Math.PI + da; circ(x + Math.cos(a) * Rc * 0.98, y + Math.sin(a) * Rc * 0.98, Rc * 0.16, 'h', t); }
      circ(x, y, Rc * 0.08, 'k', t);
    } else { // heart rosette: six petals made of paired circles
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.26, px = x + Math.cos(a) * Rc * 0.55, py = y + Math.sin(a) * Rc * 0.55;
        const qx = -Math.sin(a) * Rc * 0.12, qy = Math.cos(a) * Rc * 0.12;
        circ(px + qx, py + qy, Rc * 0.19, 'f', t); circ(px - qx, py - qy, Rc * 0.19, 'f', t);
        circ(x + Math.cos(a + 0.52) * Rc * 0.98, y + Math.sin(a + 0.52) * Rc * 0.98, 1.1, 'p', t);
      }
      circ(x, y, Rc * 0.22, 'h', t);
      circ(x, y, Rc * 0.1, 'k', t);
    }
  });

  svg.setAttribute('viewBox', `0 0 ${f1(w)} ${f1(h)}`);
  svg.innerHTML = parts.join('');
}

export function lace(el, opt = {}) {
  const big = innerWidth >= 700;
  const o = { size: big ? 30 : 24, inset: 4, dur: 1200, ...opt };
  let svg = el.querySelector(':scope > svg.lace');
  if (!svg) { svg = document.createElementNS(NS, 'svg'); svg.setAttribute('aria-hidden', 'true'); el.prepend(svg); }
  svg.setAttribute('class', `lace${o.night ? ' lace--night' : ''}`);
  if (o.inset < 0) svg.style.inset = `${o.inset}px`;
  let draw = o.draw !== false && !reduce();
  let lastW = 0, lastH = 0, lastX = NaN, lastY = NaN;
  const render = () => {
    let w, h;
    if (o.fit) {
      // frame a child (the photo itself), not the whole box: layout sizes, so a tilt doesn't skew it
      const f = o.fit, pad = o.pad ?? 0;
      w = f.offsetWidth + 2 * pad; h = f.offsetHeight + 2 * pad;
      const x = f.offsetLeft - pad, y = f.offsetTop - pad;
      if (x !== lastX || y !== lastY) { lastX = x; lastY = y; Object.assign(svg.style, { inset: 'auto', left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` }); }
    } else {
      const r = el.getBoundingClientRect();
      w = r.width - 2 * Math.min(0, o.inset); h = r.height - 2 * Math.min(0, o.inset);
    }
    if (w < 10 || (Math.abs(w - lastW) < 1 && Math.abs(h - lastH) < 1)) return;
    lastW = w; lastH = h;
    build(svg, w, h, { ...o, inset: Math.max(0, o.inset), draw });
    draw = false; // later resizes redraw quietly
    // the drawn lace is not symmetric (four different corners, scallops that reach
    // out), so measure its real bounding box and move it so that box is centered
    try {
      svg.style.translate = '';
      const bb = svg.getBBox();
      const dx = bb.x + bb.width / 2 - w / 2, dy = bb.y + bb.height / 2 - h / 2;
      if (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05) svg.style.translate = `${(-dx).toFixed(2)}px ${(-dy).toFixed(2)}px`;
    } catch { /* not rendered yet */ }
  };
  render();
  if (o.draw !== false && !reduce()) {
    svg.classList.remove('is-drawing'); void svg.getBoundingClientRect(); svg.classList.add('is-drawing');
    setTimeout(() => svg.classList.remove('is-drawing'), o.dur + 1400);
  }
  el._laceRO?.disconnect();
  el._laceRO = new ResizeObserver(() => render()); el._laceRO.observe(el); if (o.fit) el._laceRO.observe(o.fit);
  return svg;
}

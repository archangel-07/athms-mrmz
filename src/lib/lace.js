// Lace borders made of dots along a scalloped path, with spiral corner
// flourishes. Draws itself on from the top-left corner around the frame.
const NS = 'http://www.w3.org/2000/svg';
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function build(svg, w, h, opt) {
  const { inset = 9, scallop = 16, amp = 4, step = 5.2, draw = true, dur = 1100 } = opt;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.replaceChildren();
  const pts = [];
  const x0 = inset, y0 = inset, x1 = w - inset, y1 = h - inset;
  const edges = [[x0, y0, x1, y0, 0, -1], [x1, y0, x1, y1, 1, 0], [x1, y1, x0, y1, 0, 1], [x0, y1, x0, y0, -1, 0]];
  const per = 2 * ((x1 - x0) + (y1 - y0));
  let run = 0;
  for (const [ax, ay, bx, by, nx, ny] of edges) {
    const len = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.round(len / scallop));
    const sl = len / n;
    for (let d = 0; d < len; d += step) {
      const u = (d % sl) / sl;
      const off = Math.sin(Math.PI * u) * amp;
      const x = ax + (bx - ax) * (d / len) + nx * off, y = ay + (by - ay) * (d / len) + ny * off;
      pts.push([x, y, u > 0.42 && u < 0.58 ? 1.55 : 1.05, run + d, u > 0.42 && u < 0.58]);
      // inner stitched row
      if (Math.round(d / step) % 2 === 0) pts.push([ax + (bx - ax) * (d / len) - nx * 5, ay + (by - ay) * (d / len) - ny * 5, 0.6, run + d, false]);
    }
    run += len;
  }
  // spiral flourishes in the corners
  const corners = [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]];
  corners.forEach(([cx, cy, sx, sy], ci) => {
    const ox = cx + sx * 15, oy = cy + sy * 15;
    for (let i = 0; i < 16; i++) {
      const a = i * 0.62, r = 2 + i * 0.62;
      pts.push([ox + sx * Math.cos(a) * r, oy + sy * Math.sin(a) * r, 0.65 + i * 0.045, (ci * per) / 4 + i * 6, false]);
    }
    pts.push([cx + sx * 4, cy + sy * 4, 2.1, (ci * per) / 4, true]);
  });
  const frag = document.createDocumentFragment();
  for (const [x, y, r, t, key] of pts) {
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', x.toFixed(1)); c.setAttribute('cy', y.toFixed(1)); c.setAttribute('r', r.toFixed(2));
    if (key) c.setAttribute('class', 'k');
    if (draw) c.style.setProperty('--d', `${Math.round((Math.min(t, per - t) / (per / 2)) * dur)}ms`);
    frag.append(c);
  }
  svg.append(frag);
}

export function lace(el, opt = {}) {
  let svg = el.querySelector(':scope > svg.lace');
  if (!svg) { svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', `lace${opt.night ? ' lace--night' : ''}`); svg.setAttribute('aria-hidden', 'true'); el.prepend(svg); }
  const draw = opt.draw !== false && !reduce();
  const render = () => { const r = el.getBoundingClientRect(); if (r.width > 10) build(svg, r.width, r.height, { ...opt, draw }); };
  render();
  if (draw) { svg.classList.remove('is-drawing'); void svg.getBoundingClientRect(); svg.classList.add('is-drawing'); }
  if (!el._laceRO) { el._laceRO = new ResizeObserver(() => render()); el._laceRO.observe(el); }
  return svg;
}

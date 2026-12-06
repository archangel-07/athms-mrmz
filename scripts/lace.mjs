// Lace pipeline: node scripts/lace.mjs
// Reads assets-src/lace/ and writes src/gl/lace-data.json, small point lists on a
// fixed grid (one unit = one dot pitch). Everything is drawn later with the same
// dot size, so scaling a piece changes its pitch, never the dot size.
//   - dotted-scroll.png and dotted-corner.png are already braille-style dot art:
//     their dots are found and snapped to the grid as they are.
//   - rococo-sheet.webp is cut into motifs (connected blobs of ink), thresholded,
//     and each motif becomes a dot grid in 2 x 4 cells: a dot is on where its cell
//     has enough ink, so heavy ink fills the cell and thin strokes leave single dots.
// Each list is ordered along the strokes (nearest neighbour walk) so the loader
// can draw it dot by dot. Each piece also carries its real bounding box.
import sharp from 'sharp';
import { writeFileSync, mkdirSync } from 'node:fs';

const SRC = 'assets-src/lace/';
const OUT = 'src/gl/lace-data.json';

async function gray(file) {
  const { data, info } = await sharp(SRC + file).flatten({ background: '#fff' }).greyscale().raw().toBuffer({ resolveWithObject: true });
  return { px: data, w: info.width, h: info.height };
}

// connected components of pixels where ink(x,y) is true; 8-neighbour
function blobs(w, h, ink) {
  const lab = new Int32Array(w * h).fill(-1), out = [], st = [];
  for (let i = 0; i < w * h; i++) {
    if (lab[i] >= 0 || !ink(i)) continue;
    const b = { n: 0, sx: 0, sy: 0, x0: w, y0: h, x1: 0, y1: 0, id: out.length };
    lab[i] = b.id; st.push(i);
    while (st.length) {
      const j = st.pop(), x = j % w, y = (j / w) | 0;
      b.n++; b.sx += x; b.sy += y;
      if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const k = ny * w + nx; if (lab[k] < 0 && ink(k)) { lab[k] = b.id; st.push(k); }
      }
    }
    out.push(b);
  }
  return { out, lab };
}

// order points along strokes: greedy nearest neighbour walk from the top-left-most dot
function order(pts) {
  if (pts.length < 2) return pts;
  const left = pts.slice(), res = [];
  let ci = 0; let best = Infinity;
  left.forEach((p, i) => { const s = p[0] + p[1]; if (s < best) { best = s; ci = i; } });
  let cur = left.splice(ci, 1)[0]; res.push(cur);
  while (left.length) {
    let bi = 0, bd = Infinity;
    for (let i = 0; i < left.length; i++) { const dx = left[i][0] - cur[0], dy = left[i][1] - cur[1], d = dx * dx + dy * dy; if (d < bd) { bd = d; bi = i; } }
    cur = left.splice(bi, 1)[0]; res.push(cur);
  }
  return res;
}

function pack(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const o = order(pts.map(([x, y]) => [x - x0, y - y0]));
  return { w: x1 - x0 + 1, h: y1 - y0 + 1, n: o.length, p: o.flat() };
}

// already dotted art: find each printed dot, snap to the grid
async function dotted(file) {
  const g = await gray(file);
  const { out } = blobs(g.w, g.h, (i) => g.px[i] < 140);
  const dots = out.filter((b) => b.n >= 2 && b.n < 40).map((b) => [b.sx / b.n, b.sy / b.n]);
  // pitch: median nearest-neighbour distance
  const nn = dots.slice(0, 400).map(([x, y]) => { let m = Infinity; for (const [u, v] of dots) { const d = Math.hypot(u - x, v - y); if (d > 0.5 && d < m) m = d; } return m; }).sort((a, b) => a - b);
  const pitch = nn[nn.length >> 1];
  const seen = new Set(), pts = [];
  for (const [x, y] of dots) { const gx = Math.round(x / pitch), gy = Math.round(y / pitch), k = gx + ',' + gy; if (!seen.has(k)) { seen.add(k); pts.push([gx, gy]); } }
  // the corner art carries stray registration marks in its far corners: keep the main body
  // (tiny clusters far from everything else): cluster with a 4-pitch link, drop clusters under 12 dots
  const cid = new Int32Array(pts.length).fill(-1), sizes = [];
  for (let i = 0; i < pts.length; i++) {
    if (cid[i] >= 0) continue;
    const id = sizes.length, st = [i]; cid[i] = id; let n = 0;
    while (st.length) {
      const j = st.pop(); n++;
      for (let k = 0; k < pts.length; k++) if (cid[k] < 0 && Math.abs(pts[k][0] - pts[j][0]) <= 4 && Math.abs(pts[k][1] - pts[j][1]) <= 4) { cid[k] = id; st.push(k); }
    }
    sizes.push(n);
  }
  const main = pts.filter((_, i) => sizes[cid[i]] >= 12);
  return { pitch, piece: pack(main) };
}

// ink motifs from the rococo sheet
async function motifs(file, rows) {
  const g = await gray(file);
  const W = g.w, H = g.h;
  let own = -1; // only ink that belongs to the motif being sampled
  const inkAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H || lab[y * W + x] !== own) ? 0 : Math.max(0, Math.min(1, (190 - g.px[y * W + x]) / 110));
  // group strokes into motifs: dilate the ink a few pixels, then label
  const R = 7, dil = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g.px[y * W + x] < 120) {
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H) dil[ny * W + nx] = 1; }
  }
  const { out, lab } = blobs(W, H, (i) => dil[i] === 1);
  const cut = out.filter((b) => b.n > 1500 && b.x0 > 6 && b.y0 > 6 && b.x1 < W - 6 && b.y1 < H - 6).sort((a, b) => (a.y0 - b.y0) || (a.x0 - b.x0));
  const list = [];
  for (const b of cut) {
    const bh = b.y1 - b.y0, bw = b.x1 - b.x0; own = b.id;
    // pitch in source pixels: a motif is `rows` dots tall at most, never finer than 3 px
    const pitch = Math.max(3, Math.max(bh, bw) / rows);
    const pts = [];
    for (let gy = 0; gy * pitch < bh + pitch; gy++) for (let gx = 0; gx * pitch < bw + pitch; gx++) {
      // ink coverage of this dot's cell
      let s = 0, n = 0;
      const cx = b.x0 + gx * pitch, cy = b.y0 + gy * pitch;
      for (let yy = 0; yy < pitch; yy++) for (let xx = 0; xx < pitch; xx++) { s += inkAt(Math.round(cx + xx), Math.round(cy + yy)); n++; }
      // 2 x 4 braille cells: the second column and the lower rows need a little more
      // ink, so thin strokes leave single dots and heavy ink fills the whole cell
      const bias = (gx % 2) * 0.04 + ((gy % 4) >= 2 ? 0.03 : 0);
      if (s / n > 0.16 + bias) pts.push([gx, gy]);
    }
    if (pts.length > 25) list.push({ area: bw * bh, src: [b.x0, b.y0, bw, bh], ...pack(pts) });
  }
  return list;
}

const scroll = await dotted('dotted-scroll.png');
const corner = await dotted('dotted-corner.png');
const mot = await motifs('rococo-sheet.webp', 64);
// keep the most useful: big flourishes for edges, small ones as dividers
mot.sort((a, b) => b.area - a.area);
const big = mot.slice(0, 8).map(({ area, src, ...m }) => m);
const small = mot.slice(8).filter((m) => m.n < 900).slice(0, 6).map(({ area, src, ...m }) => m);
const data = { note: 'Generated by scripts/lace.mjs from assets-src/lace. Units are dot pitches.', scroll: scroll.piece, corner: corner.piece, big, small };
mkdirSync('src/gl', { recursive: true });
writeFileSync(OUT, JSON.stringify(data));
const size = JSON.stringify(data).length;
console.log(`lace: scroll ${scroll.piece.w}x${scroll.piece.h} (${scroll.piece.n} dots, pitch ${scroll.pitch.toFixed(2)}px), corner ${corner.piece.w}x${corner.piece.h} (${corner.piece.n}), ${big.length} big + ${small.length} small motifs, ${(size / 1024).toFixed(1)} KB`);

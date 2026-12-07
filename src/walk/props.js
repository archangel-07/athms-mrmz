// Every prop at real scale (1 unit = 1 m), built in code. Each prop is a Group
// with its origin on the floor (or on the surface it sits on) at the centre of
// its footprint, front facing +z. Parts are stand-in meshes carrying a `look`
// (color, procedural texture, point density, emissive) that the renderer turns
// into points. userData names the parts the chapter animations move.
//
// look.own: the mesh gets its own copy of the point material, so its glow or
// opacity can be animated on its own (screens, the ring light, silhouettes).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makeMesh } from './world.js';

const V2 = (x, y) => new THREE.Vector2(x, y);
export const rb = (w, h, d, r = 0.01, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, Math.max(0.0005, Math.min(r, w / 2 - 0.0005, h / 2 - 0.0005, d / 2 - 0.0005)));
const cyl = (rt, rb_, h, s = 24, open = false) => new THREE.CylinderGeometry(rt, rb_, h, s, 1, open);
const sph = (r, ws = 18, hs = 12) => new THREE.SphereGeometry(r, ws, hs);
const lathe = (pts, s = 28) => new THREE.LatheGeometry(pts.map(([x, y]) => V2(x, y)), s);
const torus = (r, t, rs = 10, ts = 40, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, rs, ts, arc);
const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent?.add(g); return g; };

// put(parent, geometry, look, position, rotation)
function put(parent, geo, look, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = makeMesh(geo, { density: 3, edges: true, ...look }, parent, x, y, z);
  m.rotation.set(rx, ry, rz);
  return m;
}

// ---- palette (natural, warm; the story colours are the accents) ----
export const C = {
  oak: '#B98E62', oakDark: '#8A6446', walnut: '#6E4A33', white: '#F4EFE8', offwhite: '#EAE3D9', cream: '#F3E6D0',
  linen: '#E9E1D6', lilac: '#BC96E6', lavender: '#E9DDF5', plum: '#55286F', burgundy: '#690017', rose: '#C99A9E',
  sage: '#7E9470', leaf: '#5F7F4E', black: '#2A2629', charcoal: '#3A3538', steel: '#B9B6B2', brass: '#C9A24B',
  terracotta: '#C27B5A', red: '#C0272D', blue: '#2A4BA0', lemon: '#F2D33B', cork: '#C49A6A', glass: '#DCE6EE',
};

// =========================================================== bedroom
// Bed 1.6 x 2.1, headboard against the wall (at z = -1.05 local).
export function bed() {
  const g = grp();
  const fr = { color: C.oak, tex: 'wood', density: 2 };
  put(g, rb(1.66, 0.22, 2.12, 0.02), fr, 0, 0.2, 0); // frame rails
  for (const [x, z] of [[-0.78, -1.0], [0.78, -1.0], [-0.78, 1.0], [0.78, 1.0]]) put(g, rb(0.06, 0.12, 0.06, 0.008), fr, x, 0.06, z);
  put(g, rb(1.6, 0.24, 2.02, 0.06, 3), { color: C.white, tex: 'linen', density: 1.6 }, 0, 0.43, 0.02); // mattress
  // duvet: soft slab over the lower two thirds, folded edge at the top
  put(g, rb(1.7, 0.09, 1.55, 0.04, 3), { color: C.lavender, tex: 'linen', density: 1.6 }, 0, 0.58, 0.28);
  put(g, rb(1.7, 0.1, 0.22, 0.045, 3), { color: '#F1EAF7', tex: 'linen', density: 2 }, 0, 0.6, -0.48);
  for (const s of [-1, 1]) put(g, rb(0.06, 0.34, 1.55, 0.03, 3), { color: C.lavender, tex: 'linen', density: 1.4 }, s * 0.84, 0.43, 0.28); // duvet drop
  // pillows
  for (const s of [-1, 1]) put(g, rb(0.66, 0.14, 0.42, 0.06, 3), { color: C.white, tex: 'linen', density: 2.2 }, s * 0.38, 0.62, -0.76, -0.25, 0, s * 0.03);
  put(g, rb(0.46, 0.3, 0.12, 0.05, 3), { color: C.burgundy, tex: 'knit', density: 2.6 }, -0.2, 0.74, -0.6, -0.25, 0.15, 0.04); // accent cushion
  // throw blanket at the foot, draped over the end
  put(g, rb(1.72, 0.035, 0.55, 0.015), { color: C.burgundy, tex: 'knit', density: 2.2 }, 0, 0.64, 0.68);
  put(g, rb(1.72, 0.3, 0.035, 0.015), { color: C.burgundy, tex: 'knit', density: 2 }, 0, 0.5, 0.97, 0.08);
  // upholstered headboard with channels
  const hb = { color: '#D8C6B4', tex: 'weave', density: 2 };
  put(g, rb(1.76, 1.08, 0.1, 0.04, 3), hb, 0, 0.54, -1.06);
  for (let i = 0; i < 6; i++) put(g, rb(0.27, 0.78, 0.05, 0.025, 3), hb, -0.69 + i * 0.276, 0.66, -0.995);
  return g;
}

// Nightstand 0.5 x 0.45 x 0.58 with a drawer, a small lamp, books.
// Bookshelf 0.8 wide, 1.5 tall, 0.3 deep, a rounded top; spines in the palette,
// a small plant and a frame. Front +z, back against the wall.
export function bookshelf() {
  const g = grp();
  const wd = { color: C.white, tex: 'paint', density: 3 };
  const W = 0.8, Hh = 1.3, Dd = 0.3, t = 0.022;
  for (const s of [-1, 1]) put(g, rb(t, Hh, Dd, 0.006), wd, s * (W / 2 - t / 2), Hh / 2, 0);
  put(g, rb(W, Hh, 0.012, 0.004), { color: C.lavender, tex: 'paint', density: 2, edges: false }, 0, Hh / 2, -Dd / 2 + 0.006); // back
  // the arch on top: a half disc, open in front like the shelves
  const arch = new THREE.CylinderGeometry(W / 2, W / 2, Dd, 28, 1, false, -Math.PI / 2, Math.PI); arch.rotateX(Math.PI / 2);
  put(g, arch, wd, 0, Hh, 0);
  const shelves = [0.06, 0.38, 0.7, 1.0, Hh];
  for (const y of shelves) put(g, rb(W - 2 * t, t, Dd - 0.02, 0.004), wd, 0, y, 0.005);
  put(g, rb(W, 0.06, 0.02, 0.004), wd, 0, 0.03, Dd / 2 - 0.01); // plinth
  const spines = ['#BC96E6', '#A379C9', '#ADB9E3', '#55286F', '#690017', '#E9DDF5', '#A4031F', '#FBF3EE', '#7E9470', '#C9A24B'];
  let k = 0;
  const row = (y, x0, x1, lean) => {
    let x = x0;
    while (x < x1) {
      const w = 0.022 + ((k * 37) % 5) * 0.006, h = 0.2 + ((k * 53) % 7) * 0.012;
      if (x + w > x1) break;
      put(g, rb(w, h, 0.19, 0.003), { color: spines[k % spines.length], density: 7 }, x + w / 2, y + t / 2 + h / 2, -0.02);
      x += w + 0.002; k++;
    }
    if (lean) put(g, rb(0.028, 0.22, 0.19, 0.003), { color: spines[(k + 3) % spines.length], density: 7 }, x + 0.05, y + t / 2 + 0.105, -0.02, 0, 0, -0.35);
  };
  row(0.06, -0.36, 0.3, false);
  row(0.38, -0.36, 0.05, true);
  row(0.7, 0.02, 0.36, false);
  row(1.0, -0.36, -0.05, false);
  // a small plant on the second shelf, a frame on the third, a candle on top shelf
  put(g, cyl(0.055, 0.045, 0.09, 18), { color: C.terracotta, tex: 'clay', density: 10 }, 0.24, 0.38 + t / 2 + 0.045, 0.0);
  for (let i = 0; i < 6; i++) put(g, sph(0.035, 10, 8), { color: C.leaf, tex: 'leafy', density: 14, edges: false }, 0.24 + Math.cos(i * 1.05) * 0.04, 0.53 + (i % 3) * 0.03, Math.sin(i * 1.05) * 0.04);
  put(g, rb(0.16, 0.2, 0.015, 0.004), { color: C.oak, tex: 'wood', density: 10 }, -0.2, 0.7 + t / 2 + 0.1, -0.06, -0.12);
  put(g, rb(0.12, 0.15, 0.004, 0.002), { color: '#F1D8DE', density: 14, edges: false }, -0.2, 0.7 + t / 2 + 0.1, -0.051, -0.12);
  put(g, cyl(0.035, 0.035, 0.07, 16), { color: C.cream, density: 12 }, 0.22, 1.0 + t / 2 + 0.035, 0.0);
  // a lemon tucked in the gap between the frame and the books on the third shelf (round 5)
  g.userData = { lemonSpot: new THREE.Vector3(-0.055, 0.7 + t / 2, 0.01) };
  return g;
}

export function nightstand() {
  const g = grp();
  const w = { color: C.oak, tex: 'wood', density: 3 };
  put(g, rb(0.5, 0.5, 0.42, 0.012), w, 0, 0.33, 0);
  for (const [x, z] of [[-0.21, -0.17], [0.21, -0.17], [-0.21, 0.17], [0.21, 0.17]]) put(g, cyl(0.014, 0.01, 0.08, 10), { color: C.oakDark, density: 4 }, x, 0.04, z);
  put(g, rb(0.44, 0.17, 0.02, 0.006), { color: '#C49C72', tex: 'wood', density: 3.5 }, 0, 0.47, 0.21); // drawer
  put(g, rb(0.44, 0.17, 0.02, 0.006), { color: '#C49C72', tex: 'wood', density: 3.5 }, 0, 0.27, 0.21);
  for (const y of [0.47, 0.27]) put(g, sph(0.012, 10, 8), { color: C.brass, density: 12 }, 0, y, 0.235);
  // lamp: ceramic base, linen shade (glows)
  const lamp = grp(g, -0.1, 0.58, -0.06);
  put(lamp, lathe([[0, 0], [0.06, 0], [0.075, 0.05], [0.07, 0.13], [0.03, 0.18], [0.012, 0.22], [0, 0.22]], 24), { color: '#D9C9E8', density: 8 }, 0, 0, 0);
  put(lamp, cyl(0.075, 0.11, 0.15, 28, true), { color: '#FFE7C8', emissive: 1.5, density: 6, own: true }, 0, 0.27, 0);
  // books
  put(g, rb(0.2, 0.03, 0.15, 0.004), { color: C.cream, density: 8 }, 0.13, 0.595, 0.03, 0, 0.2);
  put(g, rb(0.18, 0.025, 0.13, 0.004), { color: '#5D6F92', density: 8 }, 0.13, 0.62, 0.03, 0, 0.05);
  g.userData = { lamp, topY: 0.58, lemonSpot: new THREE.Vector3(-0.1, 0.58, 0.1) }; // under the lamp's light
  return g;
}

// Costume fang set (all white plastic), about 6 cm across, lying on its back.
export function fangs() {
  const root = grp();
  const g = grp(root);
  const plastic = { color: '#F1EEEA', density: 90, edges: true }, tooth = { color: '#FFFFFF', density: 110, edges: true };
  const R = 0.028;
  put(g, torus(R, 0.005, 8, 24, Math.PI), plastic, 0, 0, 0, Math.PI / 2).scale.set(1, 0.85, 1);
  for (let i = 0; i <= 10; i++) {
    if (i === 2 || i === 8) continue;
    const a = (i / 10) * Math.PI;
    put(g, rb(0.0075, 0.012, 0.006, 0.002), tooth, Math.cos(a) * R, -0.008, Math.sin(a) * R * 0.85, 0, -a + Math.PI / 2);
  }
  const fang = (i) => {
    const a = (i / 10) * Math.PI;
    const p = grp(g, Math.cos(a) * R, -0.004, Math.sin(a) * R * 0.85);
    put(p, cyl(0.0048, 0.0048, 0.007, 10), tooth, 0, -0.0035, 0);
    put(p, new THREE.ConeGeometry(0.0048, 0.02, 12), tooth, 0, -0.017, 0, Math.PI);
    return p;
  };
  fang(2);
  const chip = fang(8); // the one that came off
  g.rotation.x = -0.85; g.position.y = 0.032; g.scale.setScalar(1.6);
  root.userData = { chip, inner: g };
  return root;
}

// Vanity table 0.9 x 0.45 x 0.76 with a stool, the ring-light mirror and a few things.
export function vanity() {
  const g = grp();
  const wt = { color: C.white, tex: 'paint', density: 3 };
  put(g, rb(0.9, 0.035, 0.45, 0.01), wt, 0, 0.74, 0);
  put(g, rb(0.86, 0.12, 0.4, 0.01), wt, 0, 0.66, 0);
  put(g, rb(0.36, 0.09, 0.015, 0.004), { color: '#F8F4EE', density: 4 }, 0, 0.66, 0.205);
  put(g, rb(0.08, 0.012, 0.012, 0.005), { color: C.brass, density: 14 }, 0, 0.66, 0.218);
  for (const [x, z] of [[-0.41, -0.18], [0.41, -0.18], [-0.41, 0.18], [0.41, 0.18]]) put(g, cyl(0.016, 0.012, 0.6, 10), { color: C.offwhite, density: 4 }, x, 0.3, z);
  // stool, tucked in
  put(g, cyl(0.17, 0.17, 0.08, 28), { color: C.lavender, tex: 'weave', density: 4 }, 0.05, 0.46, 0.38);
  for (const a of [0.5, 2.6, 4.7]) put(g, cyl(0.012, 0.012, 0.42, 8), { color: C.brass, density: 8 }, 0.05 + Math.cos(a) * 0.12, 0.21, 0.38 + Math.sin(a) * 0.12, 0, 0, Math.cos(a) * 0.12);
  // makeup things
  put(g, cyl(0.022, 0.022, 0.09, 16), { color: '#E8C4C8', density: 14 }, 0.3, 0.8, -0.05);
  put(g, rb(0.05, 0.07, 0.03, 0.008), { color: '#F3D9E5', density: 14 }, 0.36, 0.79, 0.05);
  put(g, cyl(0.006, 0.006, 0.015, 8), { color: C.brass, density: 20 }, 0.36, 0.832, 0.05);
  put(g, cyl(0.03, 0.03, 0.02, 20), { color: C.burgundy, density: 16 }, -0.3, 0.765, 0.08);
  put(g, rb(0.12, 0.012, 0.08, 0.004), { color: '#F6EEF0', density: 12 }, -0.32, 0.762, -0.08);
  const mirror = ringMirror(); mirror.position.set(0, 0.755, -0.08); g.add(mirror);
  g.userData = { mirror, topY: 0.755, lemonSpot: new THREE.Vector3(0.2, 0.755, 0.05) }; // next to the ring light
  return g;
}

// Tabletop ring-light mirror: round mirror inside a white LED ring, a small
// round magnifier lower left, on a stem with a round base.
export function ringMirror() {
  const g = grp();
  const wht = { color: '#F7F5F2', density: 16 };
  put(g, cyl(0.075, 0.085, 0.022, 32), wht, 0, 0.011, 0);
  put(g, cyl(0.009, 0.009, 0.2, 12), wht, 0, 0.12, 0);
  const head = grp(g, 0, 0.36, 0);
  put(head, cyl(0.165, 0.165, 0.025, 48), wht, 0, 0, -0.012, Math.PI / 2);
  const ring = put(head, torus(0.148, 0.011, 10, 64), { color: '#FFF8EC', emissive: 0.15, density: 22, own: true }, 0, 0, 0.004);
  put(head, new THREE.CircleGeometry(0.134, 48), { color: '#C9D2E3', density: 7, edges: false, tex: 'mirror' }, 0, 0, 0.003);
  put(head, new THREE.CircleGeometry(0.045, 32), { color: '#B7C0D6', density: 14, edges: true }, -0.075, -0.08, 0.012);
  put(head, torus(0.046, 0.004, 8, 32), wht, -0.075, -0.08, 0.012);
  head.rotation.x = -0.08;
  g.userData = { ring, head };
  return g;
}

// Photobooth board on the wall: cork in an oak frame, the eight real strips
// (5 x 15 cm) pinned across it. The strip photos are drawn as true-color HTML
// overlays on these quads.
export const BOOTH_STRIPS = [
  ['strip_ican', 196 / 538], ['strip_pink', 172 / 504], ['strip_chii', 168 / 510], ['strip_photoism', 164 / 506],
  ['strip_bwcheck', 165 / 505], ['strip_boots', 180 / 553], ['strip_owl', 182 / 536], ['strip_sepia', 146 / 716],
];
export function corkBoard() {
  const g = grp();
  put(g, rb(1.2, 0.8, 0.025, 0.006), { color: C.oak, tex: 'wood', density: 3 }, 0, 0, 0);
  put(g, rb(1.13, 0.73, 0.015, 0.003), { color: C.cork, tex: 'cork', density: 3, edges: false }, 0, 0, 0.012);
  // the eight real strips, big enough to read from a few steps away; their photos are
  // dots too (app.js builds them from the decrypted strips after the passcode)
  const strips = [], H = 0.3, gap = 0.02;
  const total = BOOTH_STRIPS.reduce((a, [, r]) => a + r * H, 0) + gap * (BOOTH_STRIPS.length - 1);
  let x = -total / 2;
  BOOTH_STRIPS.forEach(([key, r], i) => {
    const w = r * H;
    const s = grp(g, x + w / 2, 0.27 + (i % 2 ? -0.025 : 0.01), 0.024);
    put(s, sph(0.006, 8, 6), { color: C.burgundy, density: 30, edges: false }, 0, 0, 0.006);
    s.rotation.z = ((i * 37) % 7 - 3) * 0.018;
    s.userData = { key, w, h: H };
    strips.push(s);
    x += w + gap;
  });
  // a few notes and a polaroid-ish card in the lower half
  put(g, rb(0.09, 0.09, 0.002, 0.001), { color: '#F6E7A8', density: 10, edges: false }, -0.42, -0.24, 0.022, 0, 0, 0.08);
  put(g, rb(0.11, 0.08, 0.002, 0.001), { color: '#F2D7E0', density: 10, edges: false }, 0.38, -0.25, 0.022, 0, 0, -0.06);
  put(g, rb(0.14, 0.1, 0.002, 0.001), { color: C.lavender, density: 10, edges: false }, -0.05, -0.27, 0.022, 0, 0, 0.03);
  g.userData.strips = strips;
  return g;
}

// Red Panda: Squishmallow-style egg (about 30 cm tall, taller than wide,
// narrower at the top), orange-red with a darker lower half, cream ears and cheeks.
function eggHalf(R, Hh, a0, a1, segs = 32) {
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const phi = a0 + (a1 - a0) * (i / 16), y = -Math.cos(phi) * Hh;
    pts.push(V2(Math.max(0.0005, Math.sin(phi) * R * (1 - 0.17 * (y / Hh))), y));
  }
  return new THREE.LatheGeometry(pts, segs);
}
export function mei() {
  const root = grp();
  const g = grp(root);
  const R = 0.115, Hh = 0.15, split = Math.PI * 0.46, fur = { tex: 'plush', density: 14, edges: false };
  const bot = put(g, eggHalf(R, Hh, 0, split), { ...fur, color: '#7A2E22' });
  const top = put(g, eggHalf(R, Hh, split, Math.PI), { ...fur, color: '#C8542C' });
  const cream = { color: '#F4E6D0', density: 18, edges: false, tex: 'plush' };
  for (const s of [-1, 1]) {
    const ear = put(g, new THREE.ConeGeometry(0.032, 0.05, 4), { ...fur, color: '#B84A28' }, s * 0.054, 0.137, 0, 0, Math.PI / 4, -s * 0.38);
    put(g, new THREE.ConeGeometry(0.019, 0.032, 4), cream, s * 0.051, 0.134, 0.009, 0, Math.PI / 4, -s * 0.38);
    void ear;
    put(g, sph(0.026, 12, 8), cream, s * 0.05, 0.03, 0.094).scale.set(1.1, 1.35, 0.45);
    put(g, sph(0.008, 8, 6), { color: '#1C1416', density: 40, edges: false }, s * 0.03, 0.06, 0.097);
  }
  put(g, sph(0.026, 12, 8), cream, 0, 0.024, 0.106).scale.set(1.2, 0.85, 0.6);
  put(g, sph(0.0075, 8, 6), { color: '#2A1A1A', density: 40, edges: false }, 0, 0.03, 0.12);
  g.position.y = Hh * 0.96;
  root.userData = { body: g, top, bot };
  return root;
}

// Spider-Man hug plush (about 35 cm sitting): red head and top, blue lower half, white eyes, legs.
export function spidey() {
  const root = grp();
  const g = grp(root);
  const red = { color: C.red, tex: 'plush', density: 12, edges: false }, blue = { color: C.blue, tex: 'plush', density: 12, edges: false };
  put(g, new THREE.CapsuleGeometry(0.07, 0.09, 6, 16), red, 0, 0.12, 0);
  put(g, new THREE.CapsuleGeometry(0.072, 0.04, 6, 16), blue, 0, 0.075, 0).scale.set(1, 0.9, 1);
  put(g, sph(0.088, 22, 16), red, 0, 0.25, 0).scale.set(1, 1.08, 0.95);
  for (const s of [-1, 1]) {
    put(g, sph(0.028, 12, 8), { color: '#FAFAF7', density: 30, edges: true }, s * 0.035, 0.26, 0.072, 0, 0, s * 0.5).scale.set(1, 1.35, 0.4);
    put(g, new THREE.CapsuleGeometry(0.021, 0.045, 4, 8), red, s * 0.08, 0.17, 0.006, 0, 0, s * -0.9);
    put(g, new THREE.CapsuleGeometry(0.022, 0.055, 4, 10), blue, s * 0.035, 0.04, 0.055, Math.PI / 2 - 0.15, 0, s * 0.12);
    put(g, sph(0.025, 10, 8), red, s * 0.04, 0.032, 0.107).scale.set(1, 0.9, 1.15);
  }
  root.userData = { body: g };
  return root;
}

// Woven basket (35 cm) with a bag of chips and a little box in it.
export function basket() {
  const g = grp();
  put(g, lathe([[0, 0], [0.15, 0], [0.175, 0.17], [0.172, 0.178], [0.16, 0.012]], 32), { color: '#C9A46E', tex: 'basket', density: 5, edges: false, side: 2 });
  put(g, torus(0.174, 0.008, 8, 40), { color: '#B08A55', density: 8 }, 0, 0.176, 0, Math.PI / 2);
  put(g, rb(0.13, 0.2, 0.05, 0.02, 3), { color: C.burgundy, density: 8 }, -0.04, 0.2, -0.02, 0.1, 0.2, 0.08); // chips
  put(g, rb(0.09, 0.03, 0.05, 0.01), { color: '#E9C46A', density: 10 }, -0.04, 0.3, -0.02, 0.1, 0.2, 0.08);
  put(g, rb(0.08, 0.1, 0.05, 0.006), { color: '#F3EEE6', density: 10 }, 0.07, 0.15, 0.04, 0, -0.3);
  return g;
}

// Felt letterboard, 25 cm square, on a little easel; three rows of letters slide in.
export function letterboard() {
  const g = grp();
  const b = grp(g, 0, 0.14, 0);
  put(b, rb(0.26, 0.26, 0.018, 0.004), { color: C.oak, tex: 'wood', density: 60 }, 0, 0, 0);
  put(b, new THREE.PlaneGeometry(0.235, 0.235), { color: '#232025', tex: 'felt', density: 40, edges: false }, 0, 0, 0.0095);
  const rows = [];
  for (let r = 0; r < 3; r++) {
    const row = put(b, new THREE.PlaneGeometry(0.16 - r * 0.02, 0.022), { color: '#F6F2EA', density: 30, edges: false }, 0, 0.06 - r * 0.055, 0.011);
    row.scale.x = 0.001; rows.push(row);
  }
  b.rotation.x = -0.18;
  put(g, rb(0.015, 0.2, 0.015, 0.004), { color: C.oakDark, density: 10 }, 0, 0.1, -0.06, 0.35); // easel leg
  g.userData = { rows, board: b };
  return g;
}

// A single red rose, 45 cm.
export function rose() {
  const g = grp();
  put(g, cyl(0.0035, 0.0035, 0.42, 6), { color: '#4E6B3A', density: 30, edges: false }, 0, 0.21, 0);
  put(g, sph(0.018, 8, 6), { color: '#5C7D45', density: 30, edges: false }, 0.012, 0.2, 0).scale.set(1.6, 0.3, 0.8);
  put(g, sph(0.016, 8, 6), { color: '#5C7D45', density: 30, edges: false }, -0.012, 0.3, 0.004).scale.set(1.5, 0.3, 0.8);
  const bud = grp(g, 0, 0.435, 0);
  for (let i = 0; i < 6; i++) put(bud, sph(0.02, 10, 8), { color: '#9E1B2A', density: 40, edges: false }, Math.cos(i * 1.05) * 0.01, 0, Math.sin(i * 1.05) * 0.01).scale.set(0.8, 1.25, 0.8);
  put(bud, sph(0.016, 10, 8), { color: '#7A1220', density: 40, edges: false }, 0, 0.014, 0);
  g.userData = { bud };
  return g;
}

// =========================================================== living room
// Couch 2.1 long (x), 0.88 deep, back at -z. Seat 0.45, back 0.85.
export function couch() {
  const g = grp();
  const f = { color: C.rose, tex: 'weave', density: 2.4 };
  put(g, rb(2.1, 0.24, 0.86, 0.05, 3), f, 0, 0.2, 0); // base
  for (const [x, z] of [[-0.98, -0.36], [0.98, -0.36], [-0.98, 0.36], [0.98, 0.36]]) put(g, cyl(0.018, 0.014, 0.08, 10), { color: C.walnut, density: 6 }, x, 0.04, z);
  put(g, rb(2.1, 0.5, 0.2, 0.07, 3), f, 0, 0.55, -0.33); // back
  for (const s of [-1, 1]) put(g, rb(0.18, 0.3, 0.86, 0.07, 3), f, s * 0.96, 0.45, 0); // arms
  const cushions = [];
  for (let i = 0; i < 3; i++) cushions.push(put(g, rb(0.57, 0.14, 0.6, 0.05, 3), { ...f, density: 2.8 }, -0.58 + i * 0.58, 0.39, 0.08));
  for (let i = 0; i < 3; i++) put(g, rb(0.56, 0.4, 0.14, 0.06, 3), { ...f, density: 2.6 }, -0.58 + i * 0.58, 0.64, -0.17, -0.12);
  // throw pillows and a knit blanket over one arm
  put(g, rb(0.42, 0.42, 0.13, 0.06, 3), { color: C.cream, tex: 'knit', density: 4 }, -0.68, 0.62, -0.05, -0.2, 0.25, 0.08);
  put(g, rb(0.38, 0.38, 0.12, 0.06, 3), { color: C.plum, tex: 'weave', density: 4 }, 0.7, 0.61, -0.06, -0.2, -0.3, -0.1);
  put(g, rb(0.5, 0.02, 0.9, 0.01), { color: C.lavender, tex: 'knit', density: 3 }, 0.92, 0.61, 0.0);
  put(g, rb(0.5, 0.3, 0.02, 0.01), { color: C.lavender, tex: 'knit', density: 3 }, 0.92, 0.46, 0.45);
  g.userData = { cushions, lemonSpot: new THREE.Vector3(0.29, 0.46, 0.15) }; // between two seat cushions
  return g;
}

// Plain wall clock, 30 cm, white face, thin black rim.
export function clock() {
  // round 5: a dial that reads up close, in dots: a dense cream face (boost: extra dots per
  // area on top of the key-object density), twelve burgundy ticks, gold hands with a soft
  // glow, and a rim outlined in brighter gold dots
  const g = grp();
  put(g, cyl(0.15, 0.15, 0.045, 48), { color: '#FBF3E4', density: 45, boost: 3 }, 0, 0, 0.006, Math.PI / 2);
  put(g, torus(0.152, 0.011, 10, 64), { color: '#E8C77A', emissive: 0.35, density: 30, boost: 3 }, 0, 0, 0.03);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, big = i % 3 === 0, L = big ? 0.03 : 0.018, W = big ? 0.011 : 0.007;
    put(g, rb(W, L, 0.003, 0.001), { color: '#A4031F', density: 80, boost: 5, edges: false }, Math.sin(a) * 0.122, Math.cos(a) * 0.122, 0.037, 0, 0, -a);
  }
  const gold = { color: '#D9A93F', emissive: 0.9, density: 90, boost: 5, edges: false };
  const hand = (len, w, look) => { const p = grp(g, 0, 0, 0.041); put(p, rb(w, len, 0.004, 0.001), look, 0, len / 2 - 0.014, 0); return p; };
  const hour = hand(0.08, 0.017, gold), minute = hand(0.115, 0.011, gold);
  const second = hand(0.118, 0.0035, { color: '#A4031F', emissive: 0.4, density: 90, boost: 5, edges: false }); second.position.z = 0.044;
  put(g, cyl(0.009, 0.009, 0.008, 12), { color: '#D9A93F', emissive: 0.9, density: 60, boost: 5 }, 0, 0, 0.047, Math.PI / 2);
  hour.rotation.z = -Math.PI * 2 * (7.25 / 12); minute.rotation.z = -Math.PI * 2 * 0.25; second.rotation.z = -1.1;
  g.userData = { hour, minute, second };
  return g;
}

// Gaming desk 2.1 x 0.6 x 0.75 (walnut top on black legs): monitor, laptop on a
// cooling stand, RGB keyboard, mouse on a pad, a mug, and two chairs.
export function gamingDesk() {
  const g = grp();
  const top = 0.75, blk = { color: C.charcoal, density: 4 };
  put(g, rb(2.1, 0.03, 0.62, 0.008), { color: C.walnut, tex: 'wood', density: 2.6 }, 0, top - 0.015, 0);
  for (const s of [-1, 1]) {
    put(g, rb(0.05, top - 0.03, 0.05, 0.006), blk, s * 1.0, (top - 0.03) / 2, -0.25);
    put(g, rb(0.05, top - 0.03, 0.05, 0.006), blk, s * 1.0, (top - 0.03) / 2, 0.25);
    put(g, rb(0.05, 0.04, 0.55, 0.006), blk, s * 1.0, 0.04, 0);
  }
  // desk mat
  put(g, rb(0.9, 0.004, 0.35, 0.002), { color: '#2E2A3A', density: 4, edges: true }, 0.25, top + 0.002, 0.08);
  // monitor 27"
  put(g, rb(0.24, 0.012, 0.18, 0.004), blk, 0.3, top + 0.006, -0.18);
  put(g, rb(0.04, 0.3, 0.025, 0.006), blk, 0.3, top + 0.15, -0.22);
  put(g, rb(0.62, 0.37, 0.025, 0.008), { color: '#1F1C22', density: 5 }, 0.3, top + 0.42, -0.2);
  const screen = put(g, new THREE.PlaneGeometry(0.6, 0.34), { color: '#2A2F4A', emissive: 0.3, density: 9, edges: false, own: true, tex: 'screen' }, 0.3, top + 0.425, -0.187);
  // laptop on a cooling stand (left)
  const lap = grp(g, -0.62, top, -0.02);
  put(lap, rb(0.36, 0.025, 0.27, 0.004), blk, 0, 0.04, 0, 0.18);
  for (const s of [-1, 1]) put(lap, rb(0.02, 0.06, 0.24, 0.004), blk, s * 0.16, 0.025, 0, 0.18);
  put(lap, rb(0.34, 0.016, 0.24, 0.004), { color: '#B8B6BA', tex: 'brushed', density: 6 }, 0, 0.065, 0.005, 0.18);
  const lid = grp(lap, 0, 0.09, -0.115); lid.rotation.x = -0.2;
  put(lid, rb(0.34, 0.23, 0.008, 0.003), { color: '#B8B6BA', tex: 'brushed', density: 6 }, 0, 0.115, 0);
  const lapScreen = put(lid, new THREE.PlaneGeometry(0.31, 0.19), { color: '#3A3550', emissive: 0.25, density: 10, edges: false, own: true, tex: 'screen' }, 0, 0.118, 0.0045);
  // RGB keyboard: case + six key zones that light up
  put(g, rb(0.44, 0.025, 0.14, 0.005), { color: '#1E1B20', density: 8 }, 0.25, top + 0.017, 0.12);
  const keys = [];
  for (let i = 0; i < 6; i++) keys.push(put(g, rb(0.065, 0.012, 0.12, 0.003), { color: i % 2 ? '#8E2A44' : '#9A84C4', emissive: 0.25, density: 14, own: true, tex: 'keys' }, 0.087 + i * 0.065, top + 0.034, 0.12));
  put(g, new THREE.CapsuleGeometry(0.03, 0.04, 4, 10), { color: '#1E1B20', density: 10 }, 0.62, top + 0.017, 0.14, Math.PI / 2).scale.set(1, 1, 0.55);
  // mug
  put(g, cyl(0.04, 0.038, 0.095, 24), { color: C.lavender, density: 12 }, -0.25, top + 0.048, 0.15);
  put(g, torus(0.026, 0.006, 8, 16, Math.PI), { color: C.lavender, density: 14 }, -0.205, top + 0.05, 0.15, 0, 0, -Math.PI / 2);
  // two chairs, side by side, the second turned a little toward the first
  for (const [cx, cz, ry] of [[0.25, 0.62, 0], [-0.42, 0.66, 0.22]]) {
    const ch = grp(g, cx, 0, cz); ch.rotation.y = ry;
    put(ch, rb(0.5, 0.08, 0.48, 0.03, 3), { color: '#2F2B33', tex: 'weave', density: 3 }, 0, 0.47, 0);
    put(ch, rb(0.48, 0.62, 0.08, 0.04, 3), { color: '#2F2B33', tex: 'weave', density: 3 }, 0, 0.84, 0.23, -0.1);
    put(ch, rb(0.24, 0.08, 0.06, 0.03), { color: '#5B2A4A', density: 4 }, 0, 1.1, 0.21, -0.1);
    put(ch, cyl(0.022, 0.022, 0.36, 12), blk, 0, 0.27, 0);
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; put(ch, rb(0.3, 0.025, 0.04, 0.01), blk, Math.cos(a) * 0.15, 0.06, Math.sin(a) * 0.15, 0, -a); }
  }
  const lemonSpot = new THREE.Vector3(-0.03, top, 0.14); // beside the keyboard
  g.userData = { screen, lapScreen, keys, topY: top, lemonSpot };
  return g;
}

// Lego tulips (set 11501): three tulips in a small grey pot; each head's petals open.
export function tulips() {
  const g = grp();
  put(g, lathe([[0, 0], [0.045, 0], [0.05, 0.1], [0.046, 0.102], [0.041, 0.006]], 24), { color: '#9A9894', density: 18, side: 2 });
  put(g, cyl(0.043, 0.043, 0.01, 20), { color: '#6B5A48', density: 16, edges: false }, 0, 0.09, 0); // "soil" plate
  const heads = [];
  const cols = ['#C4243A', '#F0C2CF', '#E9A23B'];
  [[-0.03, 0.34, 0.0, -0.18], [0.012, 0.4, -0.012, 0.04], [0.035, 0.31, 0.02, 0.2]].forEach(([x, y, z, lean], i) => {
    put(g, cyl(0.004, 0.004, y - 0.09, 6), { color: '#4B7A3A', density: 40, edges: false }, x / 2, (y + 0.09) / 2, z / 2, 0, 0, -lean * 0.5);
    put(g, sph(0.02, 8, 6), { color: '#4B7A3A', density: 30, edges: false }, x * 0.4 + 0.012, 0.15 + i * 0.03, z * 0.4, 0, 0, 0.6).scale.set(0.35, 1.8, 0.7); // leaf
    const h = grp(g, x, y, z);
    const petals = [];
    for (let k = 0; k < 4; k++) {
      const piv = grp(h); piv.rotation.y = (k / 4) * Math.PI * 2;
      const tilt = grp(piv);
      put(tilt, new THREE.SphereGeometry(0.022, 10, 10, Math.PI / 4 - 0.12, Math.PI / 2 + 0.24, 0, Math.PI * 0.78), { color: cols[i], density: 40, edges: false, side: 2 }, 0, 0.022, 0).scale.set(1, 1.55, 1);
      tilt.userData.open = 0; petals.push(tilt);
    }
    put(h, sph(0.009, 8, 6), { color: '#F4E6A6', density: 50, edges: false }, 0, 0.014, 0);
    heads.push({ h, petals });
  });
  g.userData.heads = heads;
  return g;
}

// Low bookshelf 0.6 x 0.35 x 1.05 with books and a plant; the tulips go on top.
export function shelf() {
  const g = grp();
  const w = { color: C.oak, tex: 'wood', density: 3 };
  for (const s of [-1, 1]) put(g, rb(0.02, 1.05, 0.34, 0.004), w, s * 0.29, 0.525, 0);
  for (const y of [0.02, 0.36, 0.7, 1.04]) put(g, rb(0.6, 0.02, 0.34, 0.004), w, 0, y, 0);
  put(g, rb(0.58, 1.02, 0.01, 0.002), { color: '#A57E57', tex: 'wood', density: 2 }, 0, 0.53, -0.165);
  const bookCols = ['#7C8FB0', C.burgundy, '#D8C39A', C.plum, '#A9B79A', '#E2B8B5', '#3E4A61', C.cream];
  const books = (y, x0, n) => { let x = x0; for (let i = 0; i < n; i++) { const bw = 0.025 + (i * 7 % 3) * 0.008, bh = 0.2 + (i * 5 % 4) * 0.025; put(g, rb(bw, bh, 0.22, 0.003), { color: bookCols[(i + n) % bookCols.length], density: 8 }, x + bw / 2, y + bh / 2, 0.02); x += bw + 0.003; } };
  books(0.03, -0.27, 9); books(0.37, -0.27, 6);
  put(g, rb(0.18, 0.012, 0.13, 0.003), { color: '#E2B8B5', density: 8 }, 0.14, 0.376, 0.02); put(g, rb(0.17, 0.012, 0.12, 0.003), { color: '#7C8FB0', density: 8 }, 0.14, 0.389, 0.02);
  // small plant on the middle shelf
  put(g, cyl(0.05, 0.04, 0.09, 18), { color: C.terracotta, density: 10 }, 0.15, 0.755, 0.02);
  for (let i = 0; i < 5; i++) { const a = i * 1.3; put(g, sph(0.035, 8, 6), { color: C.leaf, tex: 'leafy', density: 14, edges: false }, 0.15 + Math.cos(a) * 0.03, 0.83 + (i % 2) * 0.02, 0.02 + Math.sin(a) * 0.03, 0, a, 0.6).scale.set(1.6, 0.35, 0.8); }
  g.userData = { topY: 1.05 };
  return g;
}

// Round rug, 2.4 m, its pattern drawn by the 'rug' texture.
export function rug() {
  const g = grp();
  put(g, cyl(1.2, 1.2, 0.012, 64), { color: C.lilac, tex: 'rug', edges: false, density: 2.6 }, 0, 0.006, 0);
  return g;
}

// Floor lamp: weighted base, brass pole, linen drum shade (glows).
export function floorLamp() {
  const g = grp();
  put(g, cyl(0.14, 0.15, 0.025, 32), { color: C.charcoal, density: 8 }, 0, 0.0125, 0);
  put(g, cyl(0.011, 0.011, 1.4, 10), { color: C.brass, density: 12, tex: 'brushed' }, 0, 0.72, 0);
  const shade = put(g, cyl(0.17, 0.2, 0.28, 36, true), { color: '#FFE9CC', emissive: 1.5, density: 5, own: true }, 0, 1.5, 0);
  g.userData = { shade };
  return g;
}

// Monstera-ish plant in a terracotta pot, about 1.1 m.
export function plant() {
  const g = grp();
  put(g, lathe([[0, 0], [0.13, 0], [0.17, 0.32], [0.18, 0.34], [0.16, 0.34], [0.15, 0.3]], 28), { color: C.terracotta, tex: 'clay', density: 4 });
  put(g, cyl(0.15, 0.15, 0.01, 24), { color: '#4A3A2E', density: 6, edges: false }, 0, 0.31, 0);
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, h = 0.45 + (i % 4) * 0.15, r = 0.12 + (i % 3) * 0.06;
    put(g, cyl(0.006, 0.006, h - 0.3, 6), { color: '#4E6B3A', density: 30, edges: false }, Math.cos(a) * r * 0.4, 0.3 + (h - 0.3) / 2, Math.sin(a) * r * 0.4, Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3);
    put(g, sph(0.11, 12, 8), { color: i % 3 ? C.leaf : '#6F8F55', tex: 'leafy', density: 5, edges: false }, Math.cos(a) * r, h, Math.sin(a) * r, -0.35 * Math.sin(a), a, 0.35 * Math.cos(a)).scale.set(1, 0.18, 0.75);
  }
  return g;
}

// Coffee table 0.9 x 0.55, oak, with books, a candle and a mug.
export function coffeeTable() {
  const g = grp();
  const w = { color: C.oak, tex: 'wood', density: 3 };
  put(g, rb(0.9, 0.035, 0.55, 0.012), w, 0, 0.4, 0);
  put(g, rb(0.84, 0.015, 0.49, 0.004), w, 0, 0.12, 0);
  for (const [x, z] of [[-0.41, -0.24], [0.41, -0.24], [-0.41, 0.24], [0.41, 0.24]]) put(g, rb(0.035, 0.38, 0.035, 0.008), w, x, 0.19, z);
  put(g, rb(0.26, 0.03, 0.2, 0.004), { color: C.plum, density: 6 }, -0.2, 0.432, 0.02, 0, 0.1);
  put(g, rb(0.24, 0.025, 0.18, 0.004), { color: C.cream, density: 6 }, -0.2, 0.46, 0.02, 0, 0.18);
  put(g, cyl(0.035, 0.035, 0.07, 18), { color: '#F2EADF', density: 12 }, 0.18, 0.453, -0.08);
  put(g, cyl(0.04, 0.038, 0.09, 20), { color: C.burgundy, density: 12 }, 0.24, 0.462, 0.1);
  put(g, rb(0.4, 0.04, 0.28, 0.01), { color: '#C9B8A6', tex: 'basket', density: 4 }, 0, 0.15, 0); // a tray of magazines below
  return g;
}

// Shoe rack by the front door, 0.8 x 0.3 x 0.5, with three pairs.
export function shoeRack() {
  const g = grp();
  const w = { color: C.oak, tex: 'wood', density: 3 };
  for (const s of [-1, 1]) put(g, rb(0.02, 0.5, 0.3, 0.004), w, s * 0.39, 0.25, 0);
  for (const y of [0.04, 0.26, 0.49]) put(g, rb(0.8, 0.02, 0.3, 0.004), w, 0, y, 0);
  const shoe = (x, y, col, sole = '#F4F0EA') => {
    for (const d of [-0.055, 0.055]) {
      put(g, rb(0.09, 0.07, 0.25, 0.03, 3), { color: col, density: 8 }, x + d, y + 0.045, 0.0, 0, 0.04 * Math.sign(d));
      put(g, rb(0.092, 0.018, 0.255, 0.008), { color: sole, density: 8 }, x + d, y + 0.009, 0.0, 0, 0.04 * Math.sign(d));
    }
  };
  shoe(-0.2, 0.05, '#F2EEE8'); shoe(0.2, 0.05, C.plum); shoe(-0.18, 0.27, '#B9A08A', '#5A4636');
  put(g, rb(0.22, 0.012, 0.16, 0.004), { color: C.burgundy, tex: 'weave', density: 6 }, 0.18, 0.506, 0); // a little tray for keys
  put(g, torus(0.012, 0.003, 6, 16), { color: C.brass, density: 30, edges: false }, 0.12, 0.515, 0.02, Math.PI / 2);
  g.userData = { lemonSpot: new THREE.Vector3(-0.18, 0.5, 0.02) };
  return g;
}

// =========================================================== kitchen
// Counter run along the north wall, `len` long: base cabinets, quartz top,
// sink and faucet, tile backsplash, open shelf, a kettle, a bowl (with a lemon in it).
export function counterRun(len = 3.1, ovenAt = -0.65, binkAt = 0.65, sinkAt = 0.05, { splash = 0.5, shelfAt = -0.95 } = {}) {
  const g = grp();
  const cab = { color: '#A7B39A', tex: 'paint', density: 2.4 }, door = { color: '#B1BCA4', tex: 'paint', density: 2.6 };
  put(g, rb(len, 0.08, 0.56, 0.006), { color: '#3E3A36', density: 2 }, 0, 0.04, -0.02); // toe kick
  // carcass on each side of the oven opening, so the open oven shows its cavity
  const carcass = (a, b) => { if (b - a > 0.01) put(g, rb(b - a, 0.78, 0.58, 0.008), cab, (a + b) / 2, 0.47, 0); };
  // a few mm of air each side of the oven, so its sides never share a plane with the cabinets
  const gap = 0.303;
  const sections = ovenAt == null ? [[-len / 2, len / 2]] : [[-len / 2, ovenAt - gap], [ovenAt + gap, len / 2]];
  let di = 0;
  for (const [a, b] of sections) {
    carcass(a, b);
    // doors laid out within each section, so none ever runs across the oven
    const w = b - a, n = Math.max(1, Math.round(w / 0.5));
    for (let i = 0; i < n; i++, di++) {
      const cx = a + (i + 0.5) * (w / n), dw = w / n - 0.01;
      if (dw < 0.08) continue;
      put(g, rb(dw, 0.62, 0.02, 0.005), door, cx, 0.42, 0.295);
      put(g, rb(dw, 0.13, 0.02, 0.005), door, cx, 0.79, 0.295);
      put(g, rb(Math.min(0.12, dw * 0.5), 0.012, 0.016, 0.005), { color: C.brass, density: 16 }, cx, 0.79, 0.31);
      put(g, rb(0.012, 0.12, 0.016, 0.005), { color: C.brass, density: 16 }, cx + (di % 2 ? -1 : 1) * (dw / 2 - 0.045), 0.6, 0.31);
    }
  }
  put(g, rb(len + 0.02, 0.035, 0.62, 0.006), { color: '#ECE7E1', tex: 'quartz', density: 2.6 }, 0, 0.877, 0.02);
  // backsplash, subway tile (stops under a window when there is one)
  put(g, rb(len, splash, 0.012, 0.002), { color: '#F1EDE6', tex: 'subway', density: 2.2, edges: false }, 0, 0.895 + splash / 2, -0.29);
  // sink + faucet
  put(g, rb(0.5, 0.012, 0.4, 0.04), { color: '#C9C6C2', tex: 'brushed', density: 6 }, sinkAt, 0.896, 0.01);
  put(g, rb(0.44, 0.012, 0.34, 0.04), { color: '#8E8C8A', density: 6, edges: false }, sinkAt, 0.899, 0.01);
  const fau = grp(g, sinkAt, 0.895, -0.22);
  put(fau, cyl(0.016, 0.02, 0.3, 14), { color: C.steel, density: 14, tex: 'brushed' }, 0, 0.15, 0);
  put(fau, torus(0.08, 0.012, 8, 20, Math.PI), { color: C.steel, density: 14 }, 0, 0.3, 0.08, 0, Math.PI / 2);
  // open shelf above
  put(g, rb(1.0, 0.03, 0.24, 0.005), { color: C.oak, tex: 'wood', density: 3 }, shelfAt, 1.6, -0.18);
  for (let i = 0; i < 4; i++) put(g, cyl(0.045, 0.04, 0.09, 18), { color: [C.white, C.lavender, '#E6CBA8', C.white][i], density: 10 }, shelfAt - 0.35 + i * 0.12, 1.66, -0.18);
  put(g, rb(0.26, 0.2, 0.1, 0.01), { color: C.sage, density: 8 }, shelfAt + 0.3, 1.715, -0.18); // cookbooks
  // kettle
  const kx = -len / 2 + 0.12;
  put(g, lathe([[0, 0], [0.08, 0], [0.09, 0.08], [0.07, 0.17], [0.03, 0.2], [0, 0.205]], 24), { color: C.offwhite, density: 10 }, kx, 0.895, 0.02);
  put(g, torus(0.06, 0.009, 8, 20, Math.PI), { color: C.charcoal, density: 14 }, kx, 1.08, 0.02, 0, Math.PI / 2);
  // fruit bowl
  put(g, lathe([[0, 0], [0.06, 0], [0.12, 0.06], [0.125, 0.07], [0.115, 0.07], [0.055, 0.008]], 28), { color: C.plum, density: 8, side: 2 }, 1.25, 0.895, 0.05);
  put(g, sph(0.035, 12, 10), { color: '#C2452D', density: 18, edges: false }, 1.21, 0.94, 0.03);
  put(g, sph(0.033, 12, 10), { color: '#E8A23C', density: 18, edges: false }, 1.29, 0.945, 0.07);
  // cutting board
  put(g, rb(0.32, 0.02, 0.22, 0.02), { color: C.oak, tex: 'wood', density: 6 }, -len / 2 + 0.42, 0.905, 0.06, 0, 0.1);
  g.userData = { topY: 0.895, bowl: new THREE.Vector3(1.25, 0.895, 0.05), oven: ovenAt, bink: binkAt };
  return g;
}

// Oven built into the counter (60 cm): door hinged at the bottom with a window,
// hob with four burners, knobs, a square brownie dish inside.
export function oven() {
  const g = grp();
  const blk = { color: '#2E2B2D', density: 5 }, st = { color: '#C9C6C2', tex: 'brushed', density: 6 };
  put(g, rb(0.6, 0.06, 0.04, 0.008), st, 0, 0.8, 0.29); // knob panel
  for (let i = 0; i < 4; i++) put(g, cyl(0.016, 0.016, 0.022, 14), { ...blk, density: 16 }, -0.21 + i * 0.14, 0.8, 0.32, Math.PI / 2);
  // hob (on the counter top)
  put(g, rb(0.58, 0.008, 0.52, 0.01), { color: '#1C1A1C', density: 4 }, 0, 0.9, 0.0);
  for (const [x, z] of [[-0.14, -0.12], [0.14, -0.12], [-0.14, 0.12], [0.14, 0.12]]) put(g, torus(0.07, 0.004, 6, 28), { color: '#6A6566', density: 12, edges: false }, x, 0.905, z, Math.PI / 2);
  // cavity, glowing when on
  put(g, rb(0.52, 0.5, 0.48, 0.01), { color: '#1E1B1D', density: 2, edges: false }, 0, 0.44, 0.02);
  const inner = put(g, new THREE.PlaneGeometry(0.48, 0.44), { color: '#FF9A55', emissive: 0.0, density: 6, edges: false, own: true }, 0, 0.44, -0.2);
  put(g, rb(0.48, 0.006, 0.42, 0.002), { color: '#8C8888', density: 8 }, 0, 0.33, 0.03); // rack
  const dish = grp(g, 0, 0.335, 0.03);
  put(dish, rb(0.24, 0.05, 0.24, 0.012), { color: '#F3EEE6', density: 14 }, 0, 0.025, 0);
  const brownie = put(dish, rb(0.21, 0.035, 0.21, 0.006), { color: '#4A2A1E', tex: 'brownie', density: 18 }, 0, 0.045, 0);
  for (let i = 0; i < 5; i++) put(dish, sph(0.009, 6, 5), { color: '#EFE0C2', density: 40, edges: false }, -0.07 + i * 0.035, 0.065, (i % 2 ? 0.04 : -0.04));
  // door, hinged at the bottom edge
  const door = grp(g, 0, 0.18, 0.29);
  put(door, rb(0.6, 0.56, 0.035, 0.008), st, 0, 0.28, 0);
  put(door, rb(0.42, 0.26, 0.006, 0.004), { color: '#3A3442', density: 8 }, 0, 0.29, 0.019);
  put(door, cyl(0.011, 0.011, 0.46, 12), { color: '#E4E1DD', density: 14 }, 0, 0.5, 0.05, 0, 0, Math.PI / 2);
  for (const s of [-1, 1]) put(door, rb(0.015, 0.015, 0.04, 0.005), { color: '#E4E1DD', density: 14 }, s * 0.2, 0.5, 0.03);
  put(g, rb(0.6, 0.14, 0.02, 0.006), st, 0, 0.09, 0.29); // drawer below
  g.userData = { door, dish, brownie, inner };
  return g;
}

// Fridge 0.7 x 0.7 x 1.8, two doors, bar handles, a few magnets and a note.
export function fridge() {
  const g = grp();
  const w = { color: '#E9E7E3', density: 2.4 };
  put(g, rb(0.7, 1.8, 0.66, 0.03, 3), w, 0, 0.9, -0.02);
  put(g, rb(0.69, 1.12, 0.04, 0.015), w, 0, 0.6, 0.33);
  put(g, rb(0.69, 0.62, 0.04, 0.015), w, 0, 1.5, 0.33);
  for (const [y, h] of [[0.85, 0.45], [1.36, 0.28]]) put(g, rb(0.022, h, 0.022, 0.01), { color: C.steel, tex: 'brushed', density: 14 }, 0.29, y, 0.375);
  const mag = [[-0.2, 1.55, C.burgundy], [-0.05, 1.62, C.lilac], [-0.15, 1.0, '#E8A23C']];
  for (const [x, y, c] of mag) put(g, cyl(0.016, 0.016, 0.01, 14), { color: c, density: 30 }, x, y, 0.356, Math.PI / 2);
  put(g, rb(0.09, 0.12, 0.002, 0.001), { color: '#F6E7A8', density: 14, edges: false }, -0.15, 0.94, 0.352, 0, 0, 0.05);
  put(g, rb(0.1, 0.07, 0.002, 0.001), { color: '#F8F6F2', density: 14, edges: false }, -0.02, 1.52, 0.352, 0, 0, -0.06);
  g.userData = { lemonSpot: new THREE.Vector3(0.1, 1.8, 0.05) }; // on top
  return g;
}

// Kitchen peninsula 2.0 x 0.5 x 0.95 with two stools on the living-room side.
export function peninsula() {
  const g = grp();
  put(g, rb(1.96, 0.9, 0.46, 0.008), { color: '#A7B39A', tex: 'paint', density: 2.4 }, 0, 0.45, 0);
  put(g, rb(2.04, 0.04, 0.56, 0.006), { color: '#ECE7E1', tex: 'quartz', density: 2.6 }, 0, 0.92, 0.03);
  for (const x of [-0.45, 0.45]) {
    const s = grp(g, x, 0, 0.55);
    put(s, cyl(0.17, 0.16, 0.05, 28), { color: C.oak, tex: 'wood', density: 6 }, 0, 0.66, 0);
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.78; put(s, cyl(0.012, 0.014, 0.66, 8), { color: C.charcoal, density: 10 }, Math.cos(a) * 0.12, 0.33, Math.sin(a) * 0.12, Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12); }
    put(s, torus(0.12, 0.007, 6, 28), { color: C.brass, density: 14 }, 0, 0.25, 0, Math.PI / 2);
  }
  put(g, cyl(0.06, 0.05, 0.13, 18), { color: C.white, density: 10 }, -0.6, 0.995, 0.02);
  for (let i = 0; i < 4; i++) put(g, cyl(0.004, 0.004, 0.25, 6), { color: '#4E6B3A', density: 30, edges: false }, -0.6 + (i - 1.5) * 0.015, 1.15, 0.02, 0, 0, (i - 1.5) * 0.15); // eucalyptus
  return g;
}

// Bink "Black Cherry" 17 oz mini: glass bottle about 18 x 9 cm, silicone sleeve,
// handled flip-cap lid with a straw. The coffee fills it in chapter "a".
export function binkBottle() {
  const g = grp();
  const glass = { color: '#E6D7DD', density: 30, edges: false, side: 2 };
  put(g, lathe([[0, 0], [0.04, 0], [0.0445, 0.006], [0.0445, 0.12], [0.038, 0.14], [0.034, 0.148], [0.034, 0.152]], 28), glass);
  put(g, lathe([[0.0465, 0.012], [0.048, 0.016], [0.048, 0.085], [0.0465, 0.09]], 28), { color: '#5A1426', tex: 'plush', density: 24, edges: false }); // Black Cherry sleeve
  const fill = grp(g, 0, 0.006, 0);
  const liquid = put(fill, cyl(0.04, 0.04, 1, 24), { color: '#3B2418', density: 30, edges: false }, 0, 0.5, 0);
  fill.scale.y = 0.001;
  put(g, cyl(0.037, 0.037, 0.025, 24), { color: '#2A2426', density: 30 }, 0, 0.165, 0);
  put(g, torus(0.022, 0.0045, 8, 18, Math.PI), { color: '#2A2426', density: 40 }, 0, 0.178, 0, 0, Math.PI / 2);
  put(g, cyl(0.0035, 0.0035, 0.06, 8), { color: '#F3EEE6', density: 50, edges: false }, 0.014, 0.19, 0.004, 0, 0, -0.25);
  g.userData = { fill, liquid };
  return g;
}

// =========================================================== bathroom
// Tub 1.7 x 0.75 x 0.55 with a frosted curtain on a rail; two silhouettes behind it.
export function tub() {
  const g = grp();
  const W = 1.7, D = 0.75, r = 0.16, wall = 0.07;
  const rr = (w, d, rad) => { const s = new THREE.Shape(); s.moveTo(-w / 2 + rad, -d / 2); s.lineTo(w / 2 - rad, -d / 2); s.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + rad); s.lineTo(w / 2, d / 2 - rad); s.quadraticCurveTo(w / 2, d / 2, w / 2 - rad, d / 2); s.lineTo(-w / 2 + rad, d / 2); s.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - rad); s.lineTo(-w / 2, -d / 2 + rad); s.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + rad, -d / 2); return s; };
  const shape = rr(W, D, r); const hole = rr(W - wall * 2, D - wall * 2, r * 0.7); shape.holes.push(new THREE.Path(hole.getPoints(24)));
  const rim = put(g, new THREE.ExtrudeGeometry(shape, { depth: 0.53, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 10 }), { color: '#F6F4F0', density: 2.6 }, 0, 0, 0, -Math.PI / 2);
  void rim;
  put(g, rb(W - 0.16, 0.02, D - 0.16, 0.08), { color: '#EEEBE6', density: 2, edges: false }, 0, 0.08, 0); // basin floor
  const water = put(g, new THREE.PlaneGeometry(W - 0.2, D - 0.2, 1, 1), { color: '#BFD3E0', density: 3, edges: false, own: true }, 0, 0.38, 0, -Math.PI / 2);
  // tap on the wall end
  put(g, cyl(0.012, 0.012, 0.12, 12), { color: C.steel, density: 14 }, -0.78, 0.6, -0.33, Math.PI / 2);
  // a rubber duck and a bottle on the rim
  put(g, sph(0.025, 10, 8), { color: '#F2D33B', density: 30, edges: false }, 0.7, 0.56, -0.33);
  put(g, rb(0.05, 0.14, 0.03, 0.01), { color: C.lavender, density: 20 }, 0.55, 0.6, -0.34);
  // rail + frosted curtain (wavy), pulled almost closed
  put(g, cyl(0.011, 0.011, W + 0.05, 10), { color: C.steel, density: 12 }, 0, 2.0, D / 2 + 0.04, 0, 0, Math.PI / 2);
  const cg = new THREE.PlaneGeometry(W - 0.15, 1.6, 48, 1);
  const pos = cg.attributes.position;
  for (let k = 0; k < pos.count; k++) pos.setZ(k, Math.sin(pos.getX(k) * 26) * 0.025);
  cg.computeVertexNormals();
  const curtain = grp(g, -0.05, 1.18, D / 2 + 0.04);
  put(curtain, cg, { color: '#EEE6F4', density: 2.4, edges: false, side: 2 }, 0, 0, 0);
  for (let i = 0; i < 12; i++) put(curtain, torus(0.012, 0.002, 6, 12), { color: C.steel, density: 30, edges: false }, -0.75 + i * 0.136, 0.81, 0);
  // two silhouettes showing through the frosted curtain, hidden until tapped
  const sil = [];
  for (const [x, s] of [[-0.3, 1], [0.25, 0.92]]) {
    const p = grp(curtain, x, -0.15, -0.09);
    const body = put(p, new THREE.CapsuleGeometry(0.15 * s, 0.32 * s, 4, 12), { color: '#9C86B8', density: 3, edges: false, own: true, fade: true }, 0, 0, 0); body.scale.z = 0.3;
    const head = put(p, sph(0.1 * s, 14, 10), { color: '#9C86B8', density: 3, edges: false, own: true, fade: true }, 0, 0.36 * s, 0); head.scale.z = 0.4;
    body.userData.still = head.userData.still = true; // characters: no heavy or camera drift
    sil.push(p);
  }
  g.userData = { water, curtain, sil, lemonSpot: new THREE.Vector3(0.45, 0.545, 0.33) }; // on the front rim
  return g;
}

// Pedestal sink with a mirror cabinet above, soap, a towel rail with two towels, a bath mat.
export function bathSink() {
  const g = grp();
  put(g, cyl(0.07, 0.09, 0.78, 20), { color: '#F6F4F0', density: 3 }, 0, 0.39, -0.08);
  put(g, rb(0.55, 0.14, 0.42, 0.05, 3), { color: '#F6F4F0', density: 3 }, 0, 0.83, 0);
  put(g, rb(0.42, 0.02, 0.28, 0.06), { color: '#E5E2DD', density: 4, edges: false }, 0, 0.895, 0.02);
  put(g, cyl(0.01, 0.012, 0.15, 10), { color: C.steel, density: 16 }, 0, 0.97, -0.16);
  put(g, rb(0.06, 0.04, 0.04, 0.012), { color: C.lavender, density: 20 }, 0.2, 0.92, -0.12);
  put(g, rb(0.5, 0.62, 0.12, 0.012), { color: C.white, density: 2.6 }, 0, 1.55, -0.15);
  put(g, rb(0.46, 0.58, 0.004, 0.002), { color: '#C9D2E3', tex: 'mirror', density: 4, edges: false }, 0, 1.55, -0.088);
  return g;
}
export function towelRail() {
  const g = grp();
  put(g, cyl(0.009, 0.009, 0.6, 10), { color: C.steel, density: 14 }, 0, 1.1, 0.06, 0, 0, Math.PI / 2);
  for (const s of [-1, 1]) put(g, cyl(0.012, 0.012, 0.06, 10), { color: C.steel, density: 14 }, s * 0.3, 1.1, 0.03, Math.PI / 2);
  put(g, rb(0.26, 0.55, 0.03, 0.012), { color: C.lavender, tex: 'terry', density: 4 }, -0.13, 0.84, 0.065);
  put(g, rb(0.24, 0.45, 0.03, 0.012), { color: C.white, tex: 'terry', density: 4 }, 0.14, 0.88, 0.065);
  put(g, rb(0.75, 0.012, 0.48, 0.02), { color: C.lavender, tex: 'terry', density: 3, edges: false }, 0, 0.006, 0.6); // bath mat
  return g;
}

// =========================================================== small things
// Lemon, about 8 cm, natural yellow.
export function lemon() {
  const prof = [];
  for (let k = 0; k <= 14; k++) {
    const t = k / 14, y = (t - 0.5) * 0.08;
    let x = Math.sin(Math.PI * t) * 0.027;
    if (t < 0.07 || t > 0.93) x *= 0.55;
    prof.push([Math.max(x, 0.0005), y]);
  }
  const g = grp();
  const m = put(g, lathe(prof, 20), { color: C.lemon, tex: 'peel', density: 70, edges: false }, 0, 0.027, 0, 0, 0, Math.PI / 2);
  put(g, cyl(0.003, 0.004, 0.008, 8), { color: '#7A8A3A', density: 200, edges: false }, -0.043, 0.027, 0, 0, 0, Math.PI / 2);
  put(g, sph(0.012, 8, 6), { color: '#5F7F3A', density: 150, edges: false }, -0.04, 0.034, 0.01, 0, 0.6, 0.4).scale.set(1.6, 0.25, 0.7);
  g.userData = { body: m };
  return g;
}

// Ceiling light: flush dome.
export function ceilingLight() {
  const g = grp();
  put(g, cyl(0.16, 0.16, 0.02, 32), { color: C.white, density: 4 }, 0, -0.01, 0);
  put(g, new THREE.SphereGeometry(0.15, 28, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), { color: '#FFF6E8', emissive: 0.9, density: 5, edges: false }, 0, -0.02, 0);
  return g;
}
// Wall switch / outlet plates (face +z)
export function switchPlate() { const g = grp(); put(g, rb(0.08, 0.12, 0.008, 0.003), { color: '#F8F6F2', density: 20 }, 0, 0, 0.004); put(g, rb(0.022, 0.04, 0.006, 0.002), { color: '#EDEAE5', density: 30 }, 0, 0, 0.011); return g; }
export function outlet() { const g = grp(); put(g, rb(0.08, 0.08, 0.008, 0.003), { color: '#F8F6F2', density: 20 }, 0, 0, 0.004); put(g, cyl(0.022, 0.022, 0.004, 18), { color: '#EDEAE5', density: 30, edges: false }, 0, 0, 0.009, Math.PI / 2); return g; }

// Window curtain panel (sheer), hanging from y top, `h` long, gathered.
export function curtainPanel(w = 0.5, h = 2.0, col = '#F3EDF6') {
  const g = grp();
  const cg = new THREE.PlaneGeometry(w, h, 24, 1); const p = cg.attributes.position;
  for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 40) * 0.02);
  cg.computeVertexNormals();
  put(g, cg, { color: col, tex: 'linen', density: 2, edges: false, side: 2 }, 0, -h / 2, 0);
  return g;
}

// Front door from the inside: panelled, with a lever handle and a peephole.
export function frontDoor() {
  const g = grp();
  const d = { color: '#E9DFD2', tex: 'paint', density: 2.4 };
  put(g, rb(0.88, 2.06, 0.045, 0.008), d, 0, 1.03, 0);
  for (const [y, h] of [[1.5, 0.75], [0.55, 0.75]]) put(g, rb(0.62, h, 0.012, 0.006), { ...d, color: '#E2D7C8' }, 0, y, 0.025);
  put(g, rb(0.13, 0.018, 0.02, 0.008), { color: C.brass, density: 20 }, -0.3, 1.0, 0.045);
  put(g, cyl(0.02, 0.02, 0.02, 14), { color: C.brass, density: 20 }, -0.36, 1.0, 0.035, Math.PI / 2);
  put(g, cyl(0.008, 0.008, 0.01, 12), { color: C.brass, density: 30 }, 0, 1.55, 0.03, Math.PI / 2);
  return g;
}

export const PROPS = {
  bed, nightstand, fangs, vanity, ringMirror, corkBoard, mei, spidey, basket, letterboard, rose,
  couch, clock, gamingDesk, tulips, shelf, rug, floorLamp, plant, coffeeTable, shoeRack,
  counterRun, oven, fridge, peninsula, binkBottle, tub, bathSink, towelRail, lemon, ceilingLight, frontDoor,
};

// =========================================================== prologue people
// A person at real scale, about h metres tall: torso, legs, arms, head, hair.
// Front faces +z. userData: body (leans), head (looks up), heads/faces for the glow.
export function person({ h = 1.7, top = '#8A8F9A', bottom = '#3A3A44', skin = '#D9A98A', hair = '#2A1E1A', long = false, messy = false } = {}) {
  const root = grp(), body = grp(root), k = h / 1.7;
  const cloth = (c) => ({ color: c, tex: 'linen', density: 5, edges: false });
  put(body, new THREE.CapsuleGeometry(0.075 * k, 0.72 * k, 4, 10), cloth(bottom), -0.09 * k, 0.45 * k, 0);
  put(body, new THREE.CapsuleGeometry(0.075 * k, 0.72 * k, 4, 10), cloth(bottom), 0.09 * k, 0.45 * k, 0);
  put(body, new THREE.CapsuleGeometry(0.17 * k, 0.4 * k, 6, 14), cloth(top), 0, 1.13 * k, 0).scale.z = 0.68;
  for (const s of [-1, 1]) put(body, new THREE.CapsuleGeometry(0.05 * k, 0.55 * k, 4, 8), cloth(top), s * 0.22 * k, 1.1 * k, 0, 0, 0, s * 0.08);
  // the head turns and tilts about the neck, not its own middle
  const head = grp(body, 0, 1.42 * k, 0), N = 0.08 * k;
  put(head, new THREE.CapsuleGeometry(0.045 * k, 0.06 * k, 4, 8), { color: skin, density: 8, edges: false }, 0, -0.08 * k + N, 0); // neck
  const face = put(head, sph(0.1 * k, 18, 14), { color: skin, density: 10, edges: false, own: true }, 0, 0.04 * k + N, 0);
  face.scale.set(0.95, 1.1, 1);
  const hr = { color: hair, tex: 'plush', density: 10, edges: false };
  put(head, sph(0.105 * k, 16, 12), hr, 0, 0.075 * k + N, -0.04 * k).scale.set(1.02, 0.95, 0.92);
  if (long) put(head, rb(0.22 * k, 0.3 * k, 0.09 * k, 0.04 * k, 3), hr, 0, -0.1 * k + N, -0.07 * k);
  if (messy) for (let i = 0; i < 7; i++) { const a = i * 0.9; put(head, sph(0.035 * k, 8, 6), hr, Math.cos(a) * 0.08 * k, 0.12 * k + N + (i % 3) * 0.012, Math.sin(a) * 0.06 * k - 0.02 * k); }
  root.userData = { body, head, face };
  return root;
}

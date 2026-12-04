// Every prop is built in code. Scale is "diorama": roughly a foot per unit,
// with the small things blown up so they still read as dots.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { dotMat, mat } from '../gl/material.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export function mesh(geo, m, x = 0, y = 0, z = 0, parent) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  parent?.add(o);
  return o;
}
export const rbox = (w, h, d, r = 0.08, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2));
const cyl = (rt, rb, h, s = 20) => new THREE.CylinderGeometry(rt, rb, h, s);
const sph = (r, ws = 20, hs = 14) => new THREE.SphereGeometry(r, ws, hs);
const group = (...kids) => { const g = new THREE.Group(); kids.forEach((k) => k && g.add(k)); return g; };

// ---------------- bedroom ----------------
export function bed() {
  const g = new THREE.Group();
  mesh(rbox(5.6, 1.1, 6.2, 0.15), mat(0.4), 0, 0.55, 0, g); // frame
  mesh(rbox(5.4, 0.7, 6.0, 0.25), mat(0.92, 'cream'), 0, 1.45, 0, g); // mattress
  mesh(rbox(5.6, 0.55, 4.0, 0.22), dotMat({ base: 0.62, hue: 'peri', stripe: 0 }), 0, 1.82, 1.05, g); // blanket
  mesh(rbox(5.8, 3.6, 0.35, 0.12), mat(0.3), 0, 1.8, -3.05, g); // headboard
  mesh(rbox(2.2, 0.55, 1.1, 0.25), mat(0.97, 'cream'), -1.3, 2.05, -2.3, g);
  mesh(rbox(2.2, 0.55, 1.1, 0.25), mat(0.97, 'cream'), 1.3, 2.05, -2.3, g);
  return g;
}

export function nightstand() {
  const g = new THREE.Group();
  mesh(rbox(1.9, 2.1, 1.7, 0.1), mat(0.5), 0, 1.05, 0, g);
  mesh(rbox(1.6, 0.06, 0.05, 0.02), mat(0.25), 0, 1.3, 0.86, g);
  return g;
}

// Costume fang set: one piece of white plastic (arch, teeth, two equal fangs).
// One fang is the one that came off: it loosens and drops in chapter 1.
export function fangs() {
  const g = new THREE.Group();
  const plastic = mat(0.66), tooth = mat(0.86);
  const arch = mesh(new THREE.TorusGeometry(0.5, 0.085, 10, 28, Math.PI), plastic, 0, 0, 0, g);
  arch.rotation.x = Math.PI / 2; arch.scale.set(1, 0.85, 1);
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI;
    if (i === 2 || i === 8) continue;
    const t = mesh(rbox(0.13, 0.22, 0.1, 0.035), tooth, Math.cos(a) * 0.5, -0.15, Math.sin(a) * 0.42, g);
    t.rotation.y = -a + Math.PI / 2;
  }
  const fang = (i) => {
    const a = (i / 10) * Math.PI;
    const p = new THREE.Group(); p.position.set(Math.cos(a) * 0.5, -0.08, Math.sin(a) * 0.42); g.add(p);
    mesh(cyl(0.085, 0.085, 0.12, 10), tooth, 0, -0.06, 0, p);
    const c = mesh(new THREE.ConeGeometry(0.085, 0.36, 12), tooth, 0, -0.3, 0, p); c.rotation.x = Math.PI;
    return p;
  };
  fang(2);
  const chip = fang(8); // the one that came off
  g.rotation.x = -0.85;
  const root = group(g);
  root.userData = { chip, inner: g };
  return root;
}

export function vanity() {
  const g = new THREE.Group();
  mesh(rbox(1.8, 0.2, 3.6, 0.06), mat(0.85, 'cream'), 0, 2.6, 0, g);
  for (const [x, z] of [[-0.75, -1.6], [0.75, -1.6], [-0.75, 1.6], [0.75, 1.6]]) mesh(cyl(0.07, 0.07, 2.5, 8), mat(0.4), x, 1.25, z, g);
  mesh(rbox(0.7, 0.9, 0.7, 0.2), mat(0.6), 0.3, 0.45, 0.3, g); // stool
  return g;
}

// Ring-light mirror on a stand (ref photo: round mirror, white light ring, small magnifier).
export function ringMirror() {
  const g = new THREE.Group();
  mesh(cyl(0.45, 0.5, 0.12, 24), mat(0.3), 0, 0.06, 0, g);
  mesh(cyl(0.06, 0.06, 1.1, 8), mat(0.3), 0, 0.6, 0, g);
  const head = new THREE.Group(); head.position.y = 2.0; g.add(head);
  const lightMat = dotMat({ base: 0.85, glow: 0 });
  const ring = mesh(new THREE.TorusGeometry(0.95, 0.12, 12, 40), lightMat, 0, 0, 0, head);
  mesh(new THREE.CircleGeometry(0.86, 36), mat(0.22, 'peri'), 0, 0, -0.02, head);
  mesh(new THREE.CircleGeometry(0.32, 24), mat(0.35, 'peri'), -0.35, -0.42, 0.03, head);
  mesh(cyl(0.98, 0.98, 0.1, 36), mat(0.25), 0, 0, -0.08, head).rotation.x = Math.PI / 2;
  g.userData = { ring, lightMat, head };
  return g;
}

// Photobooth board: every real strip is pinned here. The strip photos themselves are
// drawn as true-color HTML overlays mapped onto these quads (photos are never dots).
export const BOOTH_STRIPS = [
  ['strip_ican', 196 / 538], ['strip_pink', 172 / 504], ['strip_chii', 168 / 510], ['strip_photoism', 164 / 506],
  ['strip_bwcheck', 165 / 505], ['strip_boots', 180 / 553], ['strip_owl', 182 / 536], ['strip_sepia', 146 / 716],
];
export function corkBoard() {
  const g = new THREE.Group();
  mesh(rbox(3.4, 2.3, 0.14, 0.05), mat(0.45), 0, 0, 0, g); // frame
  mesh(rbox(3.1, 2.0, 0.1, 0.02), mat(0.66), 0, 0, 0.04, g); // cork
  const strips = [];
  const H = 1.0, gap = 0.055;
  const total = BOOTH_STRIPS.reduce((a, [, r]) => a + r * H, 0) + gap * (BOOTH_STRIPS.length - 1);
  let x = -total / 2;
  BOOTH_STRIPS.forEach(([key, r], i) => {
    const w = r * H;
    const s = new THREE.Group(); s.position.set(x + w / 2, 0.5 + (i % 2 ? -0.09 : 0.07) + (i === 7 ? 0.1 : 0), 0.12); g.add(s);
    mesh(rbox(w, H, 0.02, 0.005), mat(0.8), 0, -H / 2 - 0.02, 0, s);
    mesh(sph(0.045, 8, 6), mat(0.5, 'red'), 0, 0.0, 0.04, s);
    s.rotation.z = ((i * 37) % 7 - 3) * 0.018;
    s.userData = { key, w, h: H };
    strips.push(s);
    x += w + gap;
  });
  g.userData.strips = strips;
  return g;
}

// Red Panda: Squishmallow-style egg, taller than wide and narrower at the top.
// Orange-red top, darker lower half, cream ears and cheeks.
function eggHalf(R, H, a0, a1, segs = 30) {
  const pts = [];
  for (let i = 0; i <= 14; i++) {
    const phi = a0 + (a1 - a0) * (i / 14);
    const y = -Math.cos(phi) * H;
    pts.push(new THREE.Vector2(Math.max(0.001, Math.sin(phi) * R * (1 - 0.17 * (y / H))), y));
  }
  return new THREE.LatheGeometry(pts, segs);
}
export function mei() {
  const g = new THREE.Group();
  const R = 0.86, H = 1.12, split = Math.PI * 0.46;
  const bot = mesh(eggHalf(R, H, 0, split), mat(0.33, 'burgundy'), 0, 0, 0, g);
  const top = mesh(eggHalf(R, H, split, Math.PI), mat(0.62, 'red'), 0, 0, 0, g);
  const cream = mat(0.96, 'cream');
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(0.24, 0.38, 4), mat(0.55, 'red'), s * 0.4, 1.02, 0, g);
    ear.rotation.z = -s * 0.38; ear.rotation.y = Math.PI / 4;
    const inner = mesh(new THREE.ConeGeometry(0.14, 0.24, 4), cream, s * 0.38, 1.0, 0.07, g);
    inner.rotation.z = -s * 0.38; inner.rotation.y = Math.PI / 4;
    const cheek = mesh(sph(0.19, 12, 8), cream, s * 0.38, 0.22, 0.7, g); cheek.scale.set(1.1, 1.35, 0.45);
    mesh(sph(0.06, 8, 6), mat(0.08), s * 0.22, 0.44, 0.71, g); // eyes
  }
  const muzzle = mesh(sph(0.19, 12, 8), cream, 0, 0.18, 0.79, g); muzzle.scale.set(1.2, 0.85, 0.6);
  mesh(sph(0.055, 8, 6), mat(0.1), 0, 0.22, 0.9, g);
  g.position.y = H * 0.96;
  const root = group(g);
  root.userData = { body: g, top, bot };
  return root;
}

// Spider-Man hug-me plush: red head and top, blue lower half, big white eyes.
export function spidey() {
  const g = new THREE.Group();
  mesh(new THREE.CapsuleGeometry(0.55, 0.7, 6, 16), mat(0.5, 'red'), 0, 0.9, 0, g);
  const legs = mesh(new THREE.CapsuleGeometry(0.56, 0.3, 6, 16), mat(0.38, 'peri'), 0, 0.55, 0, g); legs.scale.set(1, 0.9, 1);
  mesh(sph(0.68, 22, 16), mat(0.5, 'red'), 0, 1.9, 0, g).scale.set(1, 1.08, 0.95);
  for (const s of [-1, 1]) {
    const eye = mesh(sph(0.22, 12, 8), mat(0.98, 'cream'), s * 0.27, 1.98, 0.55, g); eye.scale.set(1, 1.35, 0.4); eye.rotation.z = s * 0.5;
    const arm = mesh(new THREE.CapsuleGeometry(0.16, 0.35, 4, 8), mat(0.5, 'red'), s * 0.62, 1.3, 0.05, g); arm.rotation.z = s * -0.9;
    // legs, sitting: thighs forward, red boots at the ends
    const leg = mesh(new THREE.CapsuleGeometry(0.17, 0.42, 4, 10), mat(0.38, 'peri'), s * 0.27, 0.3, 0.42, g); leg.rotation.x = Math.PI / 2 - 0.15; leg.rotation.z = s * 0.12;
    mesh(sph(0.19, 10, 8), mat(0.5, 'red'), s * 0.31, 0.24, 0.82, g).scale.set(1, 0.9, 1.15);
  }
  const root = group(g);
  root.userData = { body: g };
  return root;
}

export function basket() {
  const g = new THREE.Group();
  const prof = [V(0.0, 0, 0), V(0.75, 0, 0), V(0.85, 0.6, 0), V(0.82, 0.62, 0), V(0.72, 0.06, 0)].map((v) => new THREE.Vector2(v.x, v.y));
  mesh(new THREE.LatheGeometry(prof, 24), dotMat({ base: 0.9, hue: 'cream', side: THREE.DoubleSide }), 0, 0, 0, g);
  mesh(rbox(0.5, 0.85, 0.3, 0.05), mat(0.4, 'burgundy'), -0.2, 0.75, -0.1, g); // the bag of chips peeking out
  mesh(rbox(0.4, 0.5, 0.2, 0.03), mat(0.85), 0.3, 0.55, 0.15, g);
  return g;
}

export function letterboard() {
  const g = new THREE.Group();
  mesh(rbox(1.5, 1.5, 0.1, 0.02), mat(0.78, 'cream'), 0, 0, 0, g);
  mesh(new THREE.PlaneGeometry(1.32, 1.32), mat(0.12), 0, 0, 0.056, g);
  const rows = [];
  for (let r = 0; r < 3; r++) {
    const row = mesh(new THREE.PlaneGeometry(0.9 - r * 0.1, 0.12), mat(0.95), 0, 0.35 - r * 0.33, 0.06, g);
    row.scale.x = 0.001; rows.push(row);
  }
  g.userData.rows = rows;
  g.rotation.x = -0.18;
  return g;
}

export function rose() {
  const g = new THREE.Group();
  mesh(cyl(0.03, 0.03, 1.6, 6), mat(0.4, 'peri'), 0, 0.8, 0, g);
  const leaf = mesh(sph(0.12, 8, 6), mat(0.4, 'peri'), 0.1, 0.7, 0, g); leaf.scale.set(1.6, 0.4, 0.8);
  const bud = new THREE.Group(); bud.position.y = 1.65; g.add(bud);
  for (let i = 0; i < 5; i++) {
    const p = mesh(sph(0.16, 10, 8), mat(0.42, 'red'), Math.cos(i * 1.26) * 0.08, 0, Math.sin(i * 1.26) * 0.08, bud);
    p.scale.set(0.8, 1.25, 0.8);
  }
  mesh(sph(0.13, 10, 8), mat(0.3, 'red'), 0, 0.12, 0, bud);
  return g;
}

// ---------------- living ----------------
export function couch() {
  const g = new THREE.Group();
  const m = mat(0.68, 'peri');
  mesh(rbox(6.2, 1.2, 2.6, 0.3), m, 0, 0.9, 0, g);
  mesh(rbox(6.2, 1.8, 0.7, 0.3), m, 0, 1.9, -1.0, g);
  mesh(rbox(0.7, 1.5, 2.6, 0.3), m, -3.0, 1.3, 0, g);
  mesh(rbox(0.7, 1.5, 2.6, 0.3), m, 3.0, 1.3, 0, g);
  mesh(rbox(1.3, 1.0, 0.4, 0.2), mat(0.9, 'cream'), -1.9, 2.0, -0.55, g).rotation.z = 0.15;
  return g;
}

export function clock() {
  const g = new THREE.Group();
  mesh(cyl(1.25, 1.25, 0.18, 40), mat(0.96, 'cream'), 0, 0, 0, g).rotation.x = Math.PI / 2;
  mesh(new THREE.TorusGeometry(1.25, 0.11, 10, 44), mat(0.35, 'burgundy'), 0, 0, 0.05, g);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    mesh(sph(i % 3 === 0 ? 0.09 : 0.05, 6, 5), mat(0.2), Math.sin(a) * 1.0, Math.cos(a) * 1.0, 0.12, g);
  }
  const hand = (len, w) => {
    const p = new THREE.Group(); p.position.z = 0.14; g.add(p);
    mesh(rbox(w, len, 0.04, 0.015), mat(0.15), 0, len / 2 - 0.08, 0, p);
    return p;
  };
  const hour = hand(0.62, 0.11), minute = hand(0.92, 0.07);
  mesh(sph(0.08, 8, 6), mat(0.3, 'burgundy'), 0, 0, 0.18, g);
  hour.rotation.z = -Math.PI * 2 * (7.25 / 12);
  minute.rotation.z = -Math.PI * 2 * 0.25;
  g.userData = { hour, minute };
  return g;
}

export function desk(w = 5.6) {
  const g = new THREE.Group();
  mesh(rbox(w, 0.18, 2.2, 0.05), mat(0.3), 0, 2.55, 0, g);
  for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) mesh(rbox(0.12, 2.5, 2.0, 0.03), mat(0.3), x, 1.25, 0, g);
  return g;
}

// Lego tulips (set 11501) in a grey vase. Each head is four petals that open.
export function tulips() {
  const g = new THREE.Group();
  const vprof = [[0, 0], [0.3, 0], [0.33, 0.9], [0.3, 0.92], [0.27, 0.05]].map(([x, y]) => new THREE.Vector2(x, y));
  mesh(new THREE.LatheGeometry(vprof, 18), dotMat({ base: 0.62, side: THREE.DoubleSide }), 0, 0, 0, g);
  const heads = [];
  const hues = ['red', 'neutral', 'burgundy', 'red', 'neutral'];
  const bases = [0.45, 0.6, 0.4, 0.62, 0.32];
  [[-0.32, 1.9, 0.05, -0.25], [0.05, 2.25, -0.05, 0.05], [0.36, 1.95, 0.08, 0.28], [-0.12, 1.65, 0.25, -0.1], [0.22, 1.55, -0.22, 0.18]].forEach(([x, y, z, lean], i) => {
    const stem = mesh(cyl(0.035, 0.035, y - 0.6, 6), mat(0.45, 'peri'), x / 2, (y + 0.6) / 2, z / 2, g);
    stem.rotation.z = -lean * 0.5;
    const h = new THREE.Group(); h.position.set(x, y, z); g.add(h);
    const petals = [];
    for (let k = 0; k < 4; k++) {
      const piv = new THREE.Group(); piv.rotation.y = (k / 4) * Math.PI * 2; h.add(piv);
      const tilt = new THREE.Group(); piv.add(tilt);
      const p = mesh(new THREE.SphereGeometry(0.2, 10, 10, Math.PI / 4 - 0.12, Math.PI / 2 + 0.24, 0, Math.PI * 0.78), dotMat({ base: bases[i], hue: hues[i], side: THREE.DoubleSide }), 0, 0.2, 0, tilt);
      p.scale.set(1, 1.55, 1);
      tilt.userData.open = 0;
      petals.push(tilt);
    }
    mesh(sph(0.1, 8, 6), mat(0.9, 'cream'), 0, 0.12, 0, h);
    h.scale.setScalar(0.92);
    heads.push({ h, petals });
  });
  g.userData.heads = heads;
  return g;
}

export function gamingSet() {
  const g = desk(5.6);
  const top = 2.64;
  // monitor
  mesh(rbox(0.5, 0.06, 0.4, 0.02), mat(0.2), 1.2, top + 0.03, -0.55, g);
  mesh(rbox(0.12, 0.9, 0.08, 0.02), mat(0.2), 1.2, top + 0.45, -0.62, g);
  mesh(rbox(2.6, 1.5, 0.12, 0.05), mat(0.15), 1.2, top + 1.2, -0.6, g);
  const screenMat = dotMat({ base: 0.25, hue: 'peri', glow: 0 });
  mesh(new THREE.PlaneGeometry(2.42, 1.34), screenMat, 1.2, top + 1.2, -0.535, g);
  // laptop on a cooling stand
  const stand = mesh(rbox(1.6, 0.12, 1.1, 0.03), mat(0.2), -0.9, top + 0.22, -0.3, g); stand.rotation.x = 0.22;
  mesh(rbox(1.5, 0.06, 1.0, 0.02), mat(0.25), -0.9, top + 0.32, -0.28, g).rotation.x = 0.22;
  const lid = mesh(rbox(1.5, 1.0, 0.05, 0.02), mat(0.22), -0.9, top + 0.82, -0.82, g); lid.rotation.x = -0.15;
  const lapScreen = dotMat({ base: 0.3, hue: 'neutral', glow: 0 });
  mesh(new THREE.PlaneGeometry(1.36, 0.86), lapScreen, -0.9, top + 0.82, -0.79, g).rotation.x = -0.15;
  // keyboard with per-zone RGB
  const keys = [];
  mesh(rbox(1.9, 0.1, 0.62, 0.03), mat(0.2), 1.1, top + 0.05, 0.35, g);
  for (let i = 0; i < 6; i++) {
    const km = dotMat({ base: 0.3, hue: i % 2 ? 'burgundy' : 'neutral', glow: 0 });
    mesh(rbox(0.28, 0.06, 0.5, 0.02), km, 0.32 + i * 0.31, top + 0.12, 0.35, g);
    keys.push(km);
  }
  mesh(new THREE.CapsuleGeometry(0.1, 0.12, 4, 8), mat(0.25), 2.45, top + 0.08, 0.4, g).rotation.x = Math.PI / 2;
  // chair
  const chair = new THREE.Group(); chair.position.set(1.0, 0, 1.9); g.add(chair);
  mesh(rbox(1.4, 0.25, 1.3, 0.1), mat(0.25), 0, 1.6, 0, chair);
  mesh(rbox(1.4, 1.7, 0.22, 0.12), mat(0.25), 0, 2.5, 0.6, chair);
  mesh(cyl(0.08, 0.08, 1.4, 8), mat(0.2), 0, 0.8, 0, chair);
  g.userData = { screenMat, lapScreen, keys, topY: top };
  return g;
}

// ---------------- kitchen ----------------
export function counterRun(len) {
  const g = new THREE.Group();
  mesh(rbox(len, 2.8, 2.2, 0.06), mat(0.82, 'cream'), 0, 1.4, 0, g);
  mesh(rbox(len + 0.2, 0.2, 2.4, 0.05), mat(0.42), 0, 2.9, 0.05, g);
  const n = Math.round(len / 2);
  for (let i = 0; i < n; i++) mesh(rbox(0.05, 2.2, 0.03, 0.01), mat(0.55), -len / 2 + (i + 0.5) * (len / n), 1.3, 1.11, g);
  return g;
}

export function oven() {
  const g = new THREE.Group();
  mesh(rbox(2.6, 3.0, 2.3, 0.08), mat(0.5), 0, 1.5, 0, g);
  mesh(rbox(2.3, 1.9, 0.1, 0.02), mat(0.08), 0, 1.35, 1.1, g); // cavity
  const inner = dotMat({ base: 0.15, hue: 'burgundy', glow: 0 });
  mesh(new THREE.PlaneGeometry(2.1, 1.7), inner, 0, 1.35, 1.0, g).rotation.y = Math.PI;
  // rack + dish + brownie
  mesh(rbox(2.0, 0.04, 1.6, 0.01), mat(0.5), 0, 1.0, 0.3, g);
  const dish = new THREE.Group(); dish.position.set(0, 1.05, 0.4); g.add(dish);
  mesh(rbox(1.3, 0.28, 0.9, 0.06), mat(0.88, 'cream'), 0, 0.14, 0, dish);
  const brownie = mesh(rbox(1.15, 0.22, 0.75, 0.05), mat(0.3, 'burgundy'), 0, 0.3, 0, dish);
  for (let i = 0; i < 5; i++) mesh(sph(0.07, 6, 5), mat(0.85, 'cream'), -0.4 + i * 0.2, 0.42, (i % 2 ? 0.12 : -0.12), dish); // cookie chunks
  // door hinged at the bottom
  const door = new THREE.Group(); door.position.set(0, 0.35, 1.18); g.add(door);
  mesh(rbox(2.5, 2.1, 0.14, 0.05), mat(0.55), 0, 1.05, 0, door);
  mesh(rbox(1.7, 1.0, 0.05, 0.03), mat(0.12, 'peri'), 0, 1.2, 0.07, door);
  mesh(rbox(1.6, 0.09, 0.09, 0.04), mat(0.25), 0, 1.95, 0.16, door);
  for (let i = 0; i < 4; i++) mesh(cyl(0.1, 0.1, 0.1, 10), mat(0.25), -0.9 + i * 0.6, 2.75, 1.17, g).rotation.x = Math.PI / 2;
  g.userData = { door, dish, brownie, inner };
  return g;
}

export function fridge() {
  const g = new THREE.Group();
  mesh(rbox(2.6, 6.2, 2.4, 0.15), mat(0.86, 'cream'), 0, 3.1, 0, g);
  mesh(rbox(2.5, 0.04, 0.04, 0.01), mat(0.5), 0, 4.2, 1.21, g);
  mesh(rbox(0.1, 1.0, 0.12, 0.04), mat(0.4), 1.0, 4.9, 1.25, g);
  mesh(rbox(0.1, 1.2, 0.12, 0.04), mat(0.4), 1.0, 3.3, 1.25, g);
  return g;
}

// Bink "Black Cherry" 17 oz: glass body, silicone sleeve, flip-cap lid with handle and straw.
export function binkBottle() {
  const g = new THREE.Group();
  const prof = [[0, 0], [0.42, 0], [0.47, 0.06], [0.47, 1.25], [0.4, 1.45], [0.36, 1.55], [0.36, 1.6]].map(([x, y]) => new THREE.Vector2(x, y));
  const glass = dotMat({ base: 0.68, hue: 'burgundy' });
  mesh(new THREE.LatheGeometry(prof, 28), glass, 0, 0, 0, g);
  const sleeve = [[0.5, 0.15], [0.52, 0.2], [0.52, 0.85], [0.5, 0.9]].map(([x, y]) => new THREE.Vector2(x, y));
  mesh(new THREE.LatheGeometry(sleeve, 28), mat(0.3, 'burgundy'), 0, 0, 0, g);
  // coffee inside: a cylinder that fills
  const fill = new THREE.Group(); fill.position.y = 0.06; g.add(fill);
  const liquid = mesh(cyl(0.43, 0.43, 1, 24), mat(0.35), 0, 0.5, 0, fill);
  fill.scale.y = 0.001;
  // lid
  mesh(cyl(0.4, 0.4, 0.28, 24), mat(0.2), 0, 1.72, 0, g);
  const handle = mesh(new THREE.TorusGeometry(0.22, 0.05, 8, 18, Math.PI), mat(0.2), 0, 1.86, 0, g);
  handle.rotation.y = Math.PI / 2;
  mesh(cyl(0.05, 0.05, 0.55, 8), mat(0.75, 'cream'), 0.16, 2.0, 0.05, g).rotation.z = -0.25;
  g.userData = { fill, liquid };
  return g;
}

// ---------------- bathroom ----------------
export function tub() {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  const W = 5.2, D = 2.5, r = 0.6;
  shape.moveTo(-W / 2 + r, -D / 2); shape.lineTo(W / 2 - r, -D / 2); shape.quadraticCurveTo(W / 2, -D / 2, W / 2, -D / 2 + r);
  shape.lineTo(W / 2, D / 2 - r); shape.quadraticCurveTo(W / 2, D / 2, W / 2 - r, D / 2); shape.lineTo(-W / 2 + r, D / 2);
  shape.quadraticCurveTo(-W / 2, D / 2, -W / 2, D / 2 - r); shape.lineTo(-W / 2, -D / 2 + r); shape.quadraticCurveTo(-W / 2, -D / 2, -W / 2 + r, -D / 2);
  const hole = new THREE.Path(); const i = 0.22;
  hole.moveTo(-W / 2 + r + i, -D / 2 + i); hole.lineTo(W / 2 - r - i, -D / 2 + i); hole.quadraticCurveTo(W / 2 - i, -D / 2 + i, W / 2 - i, -D / 2 + r + i);
  hole.lineTo(W / 2 - i, D / 2 - r - i); hole.quadraticCurveTo(W / 2 - i, D / 2 - i, W / 2 - r - i, D / 2 - i); hole.lineTo(-W / 2 + r + i, D / 2 - i);
  hole.quadraticCurveTo(-W / 2 + i, D / 2 - i, -W / 2 + i, D / 2 - r - i); hole.lineTo(-W / 2 + i, -D / 2 + r + i); hole.quadraticCurveTo(-W / 2 + i, -D / 2 + i, -W / 2 + r + i, -D / 2 + i);
  shape.holes.push(hole);
  const rim = mesh(new THREE.ExtrudeGeometry(shape, { depth: 2.0, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 8 }), mat(0.95, 'cream'), 0, 0, 0, g);
  rim.rotation.x = -Math.PI / 2;
  const water = mesh(new THREE.PlaneGeometry(W - 0.5, D - 0.5, 1, 1), dotMat({ base: 0.72, hue: 'peri' }), 0, 1.55, 0, g);
  water.rotation.x = -Math.PI / 2;
  mesh(cyl(0.05, 0.05, W + 0.2, 8), mat(0.4), 0, 6.0, D / 2 + 0.1, g).rotation.z = Math.PI / 2; // rail
  // frosted curtain: wavy plane
  const cg = new THREE.PlaneGeometry(W - 0.6, 4.3, 40, 1);
  const pos = cg.attributes.position;
  for (let k = 0; k < pos.count; k++) pos.setZ(k, Math.sin(pos.getX(k) * 4.2) * 0.12);
  cg.computeVertexNormals();
  const curtain = new THREE.Group(); curtain.position.set(-0.3, 3.85, D / 2 + 0.1); g.add(curtain);
  mesh(cg, dotMat({ base: 0.93, hue: 'cream', side: THREE.DoubleSide }), 0, 0, 0, curtain);
  // two silhouettes showing through the frosted curtain, hidden until tapped
  const sil = [];
  const silMat = dotMat({ base: 0.62, hue: 'peri' });
  silMat.uniforms.uOpacity.value = 0;
  for (const [x, s] of [[-0.75, 1], [0.6, 0.92]]) {
    const p = new THREE.Group(); p.position.set(x, -0.6, 0.2); curtain.add(p);
    const b = mesh(new THREE.CapsuleGeometry(0.5 * s, 1.2 * s, 4, 12), silMat, 0, 0, 0, p); b.scale.z = 0.2;
    const h = mesh(sph(0.38 * s, 14, 10), silMat, 0, 1.35 * s, 0, p); h.scale.z = 0.25;
    sil.push(p);
  }
  g.userData = { water, curtain, sil, silMat };
  return g;
}

// ---------------- lemon ----------------
export function lemon() {
  const prof = [];
  for (let k = 0; k <= 12; k++) {
    const t = k / 12, y = (t - 0.5) * 0.7;
    let x = Math.sin(Math.PI * t) * 0.24;
    if (t < 0.08 || t > 0.92) x *= 0.6;
    prof.push(new THREE.Vector2(Math.max(x, 0.001), y));
  }
  const m = mesh(new THREE.LatheGeometry(prof, 16), mat(0.88, 'cream'), 0, 0, 0);
  m.rotation.z = Math.PI / 2;
  return group(m);
}

// ---------------- people (prologue, made of dots) ----------------
export function person({ h = 1, base = 0.78, hair = false } = {}) {
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  const m = dotMat({ base });
  mesh(new THREE.CapsuleGeometry(0.5 * h, 1.7 * h, 6, 14), m, 0, 1.45 * h, 0, body);
  mesh(new THREE.CapsuleGeometry(0.17 * h, 1.2 * h, 4, 8), m, -0.22 * h, 0.62 * h, 0, body);
  mesh(new THREE.CapsuleGeometry(0.17 * h, 1.2 * h, 4, 8), m, 0.22 * h, 0.62 * h, 0, body);
  const head = new THREE.Group(); head.position.y = 2.95 * h; body.add(head);
  const hm = dotMat({ base: Math.min(1, base + 0.12) });
  mesh(sph(0.4 * h, 18, 12), hm, 0, 0, 0, head);
  const hair2 = dotMat({ base: base - 0.12 });
  if (hair) { const hr = mesh(sph(0.44 * h, 16, 12), hair2, 0, -0.08 * h, -0.1 * h, head); hr.scale.set(1.02, 1.15, 1); }
  g.userData = { body, head, mats: [m, hm, hair2] };
  return g;
}

export const PROPS = {
  fangs, ringMirror, corkBoard, mei, spidey, basket, letterboard, rose, clock, tulips, gamingSet, oven, binkBottle, tub, lemon,
  bed, nightstand, vanity, couch, fridge,
};

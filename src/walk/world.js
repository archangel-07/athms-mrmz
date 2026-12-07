// The apartment at real scale. 1 unit = 1 m. x runs east from the west wall,
// z runs south from the north wall, y is up. Footprint 9.6 x 8, ceilings 2.6.
//
// Every visible thing is a Mesh whose material is hidden: the meshes are only
// stand-ins (for sampling into points, for tapping, for the shadow bake).
// Each mesh carries userData.look = { color, tex, density, emissive, edges }.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as P from './props.js';

export const W = 9.6, D = 8, H = 2.6, T = 0.12; // wall thickness
export const ROOMS = { bedroom: 0, bath: 1, kitchen: 2, living: 3 };
export const zoneOf = (x, z) => (z > 3.8 ? 2 : x < 4.2 ? 0 : x < 6.2 ? 1 : 2); // kitchen + living share a zone (open plan)
export const roomOf = (x, z) => (z > 3.8 ? 'living' : x < 4.2 ? 'bedroom' : x < 6.2 ? 'bath' : 'kitchen');

const hidden = new THREE.MeshBasicMaterial({ visible: false });

export function makeMesh(geo, look, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, hidden);
  m.position.set(x, y, z);
  m.userData.look = { density: 1, edges: false, emissive: 0, tex: null, ...look };
  parent.add(m);
  return m;
}
export const box = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));

export function buildShell() {
  const root = new THREE.Group();
  const colliders = { segs: [], boxes: [] };
  const wallLook = { color: '#EDE4D8', tex: 'paint', density: 1 };
  const wallInLook = { color: '#EFE7DC', tex: 'paint', density: 1 };

  // A straight wall along x (axis 'x') or z, from a to b at fixed c, with openings.
  // opening: [from, to, bottom, top]
  const wall = (axis, c, a, b, openings = [], look = wallLook) => {
    const cuts = openings.slice().sort((p, q) => p[0] - q[0]);
    let s = a;
    const piece = (p0, p1, y0, y1) => {
      if (p1 - p0 < 0.01 || y1 - y0 < 0.01) return;
      const len = p1 - p0, mid = (p0 + p1) / 2, h = y1 - y0;
      const geo = axis === 'x' ? box(len, h, T, 0.01) : box(T, h, len, 0.01);
      const x = axis === 'x' ? mid : c, z = axis === 'x' ? c : mid;
      makeMesh(geo, { ...look, kind: 'wall' }, root, x, y0 + h / 2, z);
    };
    for (const [o0, o1, y0, y1] of cuts) {
      piece(s, o0, 0, H);
      piece(o0, o1, 0, y0);
      piece(o0, o1, y1, H);
      s = o1;
    }
    piece(s, b, 0, H);
    // collision: wall segments with gaps at door openings (bottom 0)
    let cs = a;
    for (const [o0, o1, y0] of cuts) {
      if (y0 < 0.05) { colliders.segs.push(axis === 'x' ? [cs, c, o0, c] : [c, cs, c, o0]); cs = o1; }
    }
    colliders.segs.push(axis === 'x' ? [cs, c, b, c] : [c, cs, c, b]);
  };

  // outer walls
  wall('x', 0, 0, W, [[1.25, 2.25, 1.25, 2.25], [7.45, 8.55, 1.15, 2.15]]); // north: bedroom + kitchen windows
  wall('x', D, 0, W, [[1.2, 2.1, 0, 2.1], [3.8, 6.0, 0.85, 2.3]]); // south: front door + living window
  wall('z', 0, 0, D);
  wall('z', W, 0, D);
  // interior
  wall('x', 3.8, 0, 6.2, [[3.0, 3.9, 0, 2.1], [4.8, 5.7, 0, 2.1]], wallInLook); // bedroom + bath doors
  wall('z', 4.2, 0, 3.8, [], wallInLook);
  wall('z', 6.2, 0, 3.8, [], wallInLook);

  // floor: oak everywhere except bathroom tile
  const floor = (x0, z0, x1, z1, look) => {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2);
    makeMesh(g, { ...look, kind: 'floor' }, root, (x0 + x1) / 2, 0, (z0 + z1) / 2);
  };
  floor(0, 0, 4.2, 3.8, { color: '#C49A6C', tex: 'oak' });
  floor(4.2, 0, 6.2, 3.8, { color: '#DCD7D0', tex: 'tile' });
  floor(6.2, 0, W, 3.8, { color: '#C49A6C', tex: 'oak' });
  floor(0, 3.8, W, D, { color: '#C49A6C', tex: 'oak' });
  // ceiling (sparser, nobody stares at it)
  const ceil = new THREE.PlaneGeometry(W, D); ceil.rotateX(Math.PI / 2);
  makeMesh(ceil, { color: '#F4EEE6', tex: 'paint', density: 0.6, kind: 'ceil', emissive: 0.14 }, root, W / 2, H, D / 2);

  // baseboards along the main runs
  const base = { color: '#F6F1EA', density: 1.6 };
  for (const [x0, z0, x1, z1] of [[0, 0.07, W, 0.07], [0, D - 0.07, W, D - 0.07]]) makeMesh(box(x1 - x0, 0.08, 0.02, 0.005), base, root, (x0 + x1) / 2, 0.04, z0);
  for (const [x, z0, z1] of [[0.07, 0, D], [W - 0.07, 0, D]]) makeMesh(box(0.02, 0.08, z1 - z0, 0.005), base, root, x, 0.04, (z0 + z1) / 2);

  // window glass glow + sills, door casing
  const glass = { color: '#E9F0FA', emissive: 0.75, density: 0.6, kind: 'glass' };
  makeMesh(box(1.0, 1.0, 0.01), glass, root, 1.75, 1.75, 0.0);
  makeMesh(box(1.1, 1.0, 0.01), glass, root, 8.0, 1.65, 0.0);
  makeMesh(box(2.2, 1.45, 0.01), glass, root, 4.9, 1.575, D);
  const sill = { color: '#F7F2EB', density: 2, edges: true };
  makeMesh(box(1.2, 0.04, 0.2), sill, root, 1.75, 1.24, 0.08);
  makeMesh(box(1.3, 0.04, 0.2), sill, root, 8.0, 1.14, 0.08);
  makeMesh(box(2.4, 0.04, 0.2), sill, root, 4.9, 0.84, D - 0.08);

  return { root, colliders };
}

// The furnished apartment: every prop from props.js at its place in the brief's
// plan. Returns the named objects the chapters animate, the tappable spots
// (with the camera view each chapter glides to), and the eight lemon spots.
const HALF = Math.PI / 2;
export function buildApartment(root, colliders) {
  const objs = {};
  const add = (id, obj, x, y, z, ry = 0) => { obj.position.set(x, y, z); obj.rotation.y = ry; root.add(obj); if (id) objs[id] = obj; return obj; };
  const fp = (x0, z0, x1, z1) => colliders.boxes.push([x0, z0, x1, z1]);
  // floor hidden under solid bases (no points spent there)
  colliders.solid = [[6.4, 0.08, 9.5, 0.66], [8.87, 1.08, 9.53, 1.75], [4.42, 0.1, 6.08, 0.82], [7.04, 3.04, 8.96, 3.46]];
  const at = (obj, v) => { obj.updateMatrixWorld(true); return v.clone().applyMatrix4(obj.matrixWorld); };

  // ---- bedroom
  add('bed', P.bed(), 1.7, 0, 1.25); fp(0.84, 0.12, 2.56, 2.33);
  add('mei', P.mei(), 1.35, 0.625, 0.95, 0.15);
  add('spidey', P.spidey(), 1.6, 0.625, 0.95, -0.2); // close enough that his lean ends against her
  const rose = add('rose', P.rose(), 1.68, 0.64, 1.15); rose.visible = false; rose.traverse((o) => { o.userData.anim = true; }); // drops in during chapter 4
  // the letterboard and the basket sit on the burgundy comforter
  add('basket', P.basket(), 1.3, 0.6, 1.95, 0.3);
  add('letterboard', P.letterboard(), 1.95, 0.6, 1.9, -0.15);
  add('nightstand', P.nightstand(), 0.42, 0, 0.32); fp(0.15, 0.08, 0.69, 0.56); // left of the bed, seen from its foot
  add('fangs', P.fangs(), 0.56, 0.645, 0.36, -0.5); // on the books
  const vanity = add('vanity', P.vanity(), 3.35, 0, 0.31); fp(2.88, 0.07, 3.82, 0.8); // centred between the bed and the bathroom wall
  objs.mirror = vanity.userData.mirror;
  const books = add('bookshelf', P.bookshelf(), 0.21, 0, 3.15, HALF); fp(0.06, 2.73, 0.38, 3.57); // the corner where the board used to hang
  add('cork', P.corkBoard(), 1.75, 1.45, 3.725, Math.PI); // facing the foot of the bed, under the window's centre line

  // ---- bathroom
  add('tub', P.tub(), 5.25, 0, 0.45); fp(4.38, 0.06, 6.12, 0.86);
  add('bathSink', P.bathSink(), 4.47, 0, 3.1, HALF); fp(4.24, 2.8, 4.72, 3.4);
  add('towels', P.towelRail(), 6.13, 0, 1.45, -HALF);

  // ---- kitchen
  const counter = add('counter', P.counterRun(3.1, -0.65, 0.65, 0.05, { splash: 0.25, shelfAt: -1.0 }), 7.95, 0, 0.37); fp(6.38, 0.05, 9.52, 0.7);
  add('oven', P.oven(), 7.3, 0, 0.37);
  add('bink', P.binkBottle(), 8.6, 0.895, 0.46, 0.4);
  add('fridge', P.fridge(), 9.21, 0, 1.42, -HALF); fp(8.84, 1.05, 9.56, 1.78);
  add('peninsula', P.peninsula(), 8.0, 0, 3.25); fp(6.98, 2.98, 9.02, 3.53); fp(7.36, 3.62, 8.64, 3.98);

  // ---- living room
  add('couch', P.couch(), 0.6, 0, 5.45, HALF); fp(0.14, 4.38, 1.05, 6.52);
  add('clock', P.clock(), 0.075, 1.78, 5.45, HALF);
  add('rug', P.rug(), 2.25, 0, 5.6);
  add('coffee', P.coffeeTable(), 1.85, 0, 5.45, HALF); fp(1.55, 4.98, 2.15, 5.92);
  add('floorLamp', P.floorLamp(), 0.42, 0, 6.95); fp(0.27, 6.8, 0.57, 7.1);
  add('plant', P.plant(), 9.15, 0, 5.2); fp(8.95, 5.0, 9.35, 5.4);
  const desk = add('gaming', P.gamingDesk(), 8.25, 0, 7.6, Math.PI); fp(7.18, 7.27, 9.32, 7.93); fp(7.72, 6.72, 8.28, 7.28); fp(8.38, 6.66, 8.98, 7.26); // desk, two chairs
  add('shelf', P.shelf(), 6.7, 0, 7.76, Math.PI); fp(6.38, 7.57, 7.02, 7.95);
  add('tulips', P.tulips(), 6.62, 1.05, 7.74, 0.3);
  add('shoeRack', P.shoeRack(), 2.65, 0, 7.78, Math.PI); fp(2.23, 7.6, 3.07, 7.95);
  add('frontDoor', P.frontDoor(), 1.65, 0, 7.97, Math.PI);

  // ---- trim: ceiling lights, curtains, switches, outlets
  for (const [x, z] of [[2.1, 1.9], [5.2, 2.0], [7.9, 1.9], [2.4, 5.9], [6.4, 5.9]]) add(null, P.ceilingLight(), x, H, z);
  for (const x of [1.0, 2.5]) add(null, P.curtainPanel(0.42, 2.3), x, 2.45, 0.13);
  for (const x of [3.55, 6.25]) add(null, P.curtainPanel(0.48, 2.3), x, 2.45, D - 0.13, Math.PI);
  add(null, P.switchPlate(), 2.85, 1.2, 3.86); add(null, P.switchPlate(), 2.6, 1.2, 3.74, Math.PI);
  add(null, P.switchPlate(), 2.3, 1.2, D - 0.065, Math.PI); add(null, P.switchPlate(), 4.65, 1.2, 3.86);
  add(null, P.outlet(), 3.3, 0.3, 0.065); add(null, P.outlet(), 0.065, 0.3, 4.1, HALF); add(null, P.outlet(), 7.6, 0.3, D - 0.065, Math.PI);

  // ---- the three lemons (world positions; hidden in plain sight). The tub's
  // only appears once the tub chapter is done and the curtain has opened.
  const lemons = {
    desk: at(books, books.userData.lemonSpot), // (the id stays 'desk' so saved progress still counts; it now sits in the bedroom bookshelf)
    fridge: at(objs.fridge, objs.fridge.userData.lemonSpot),
    tub: at(objs.tub, objs.tub.userData.lemonSpot),
  };
  const lemonObjs = {};
  Object.entries(lemons).forEach(([id, p], i) => {
    const l = add(null, P.lemon(), p.x, p.y, p.z, i * 1.7);
    l.userData.lemon = id;
    lemonObjs[id] = l;
  });
  void counter; void vanity; void desk;

  // ---- tappable spots: what each is, and where the camera goes for it
  // view: camera position and the point it looks at, in metres.
  const spots = {
    c1: { obj: 'fangs', label: 'The fangs on the nightstand', tip: 'the fangs', view: { pos: [0.66, 1.1, 1.02], look: [0.55, 0.75, 0.37], r: 0.5 } },
    c2: { obj: 'oven', label: 'The oven', tip: 'the oven', view: { pos: [7.5, 1.32, 2.0], look: [7.3, 0.62, 0.62], r: 0.85 } },
    c3: { obj: 'letterboard', also: ['basket'], label: 'The basket and the letterboard on the bed', tip: 'the letterboard', view: { pos: [2.05, 1.38, 3.2], look: [1.65, 0.72, 1.92], r: 0.85 } },
    c4: { obj: 'spidey', also: ['mei'], label: 'Spider-Man and the Red Panda on the bed', tip: 'Spidey + Red Panda', view: { pos: [1.75, 1.25, 2.05], look: [1.47, 0.75, 0.98], r: 0.7 } },
    c5: { obj: 'tub', label: 'The tub with the frosted shower curtain', tip: 'the tub', view: { pos: [5.3, 1.55, 3.3], look: [5.22, 1.05, 0.8], r: 1.3 } },
    c6: { obj: 'clock', label: 'The wall clock', tip: 'the clock', view: { pos: [1.4, 1.62, 5.5], look: [0.08, 1.76, 5.45], r: 0.45 } },
    c7: { obj: 'mirror', label: 'The ring light mirror', tip: 'the mirror', locked: true, view: { pos: [3.28, 1.38, 1.28], look: [3.35, 1.06, 0.22], r: 0.6 } },
    a: { obj: 'bink', label: 'The Bink bottle on the counter', tip: 'the bottle', view: { pos: [8.48, 1.25, 1.08], look: [8.6, 0.99, 0.46], r: 0.45 } },
    b: { obj: 'tulips', label: 'The Lego tulips on the shelf', tip: 'the tulips', view: { pos: [6.9, 1.58, 6.95], look: [6.65, 1.36, 7.74], r: 0.5 } },
    c: { obj: 'gaming', label: 'The gaming desk', tip: 'the desk', view: { pos: [8.05, 1.55, 6.25], look: [8.1, 0.98, 7.6], r: 1.0 } },
    d: { obj: 'cork', label: 'The photobooth strips on the cork board', tip: 'the photobooth strips', view: { pos: [1.78, 1.52, 2.6], look: [1.75, 1.45, 3.7], r: 0.85 } },
  };
  return { objs, spots, lemons: lemonObjs };
}

// Surfaces nobody can see from inside the apartment: outside faces, wall tops,
// undersides near the floor, backs pressed against a wall, floor under solid bases.
export function makeKeep(colliders) {
  return (p, n, mesh) => {
    if (p.x < -0.004 || p.x > W + 0.004 || p.z < -0.004 || p.z > D + 0.004) return false;
    const kind = mesh.userData.look.kind;
    if (kind === 'wall') return p.y > 0.002 && p.y < H - 0.002;
    if (kind === 'floor') return !colliders.solid.some(([x0, z0, x1, z1]) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1);
    if (kind === 'ceil' || kind === 'glass') return true;
    if (n && n.y < -0.6 && p.y < 0.3) return false;
    for (const [x0, z0, x1, z1] of colliders.segs) {
      const dx = x1 - x0, dz = z1 - z0, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((p.x - x0) * dx + (p.z - z0) * dz) / L2));
      const ex = x0 + dx * t - p.x, ez = z0 + dz * t - p.z, d = Math.hypot(ex, ez);
      if (d < 0.1 && (!n || (n.x * ex + n.z * ez) / Math.max(d, 1e-4) > 0.5)) return false;
    }
    return true;
  };
}

// Dots that would sit inside something solid: inside a wall, or inside another
// prop's box where two props touch (the oven against a cabinet). Boxes are tested
// in their own space, shrunk by 3 mm so faces that only touch keep their dots.
export function makeSolids(root) {
  const top = (o) => { while (o.parent && o.parent !== root) o = o.parent; return o; };
  const boxes = [], cell = 0.5, grid = new Map();
  root.updateMatrixWorld(true);
  root.traverse((m) => {
    if (!m.isMesh || !m.geometry.parameters || m.geometry.parameters.width == null) return;
    const lk = m.userData.look;
    if (lk.own || lk.fade || m.userData.lemonId || m.userData.anim) return;
    const { width: w, height: h, depth: d } = m.geometry.parameters, e = 0.003;
    if (Math.min(w, h, d) < 0.02) return; // thin panels hide nothing
    const b = { m, top: top(m), inv: m.matrixWorld.clone().invert(), hx: w / 2 - e, hy: h / 2 - e, hz: d / 2 - e };
    const bb = new THREE.Box3().setFromObject(m);
    for (let x = Math.floor(bb.min.x / cell); x <= Math.floor(bb.max.x / cell); x++)
      for (let z = Math.floor(bb.min.z / cell); z <= Math.floor(bb.max.z / cell); z++) {
        const k = x * 1000 + z; (grid.get(k) || grid.set(k, []).get(k)).push(b);
      }
    boxes.push(b);
  });
  const q = new THREE.Vector3();
  const tops = new WeakMap();
  return (p, mesh) => {
    let t = tops.get(mesh); if (!t) { t = top(mesh); tops.set(mesh, t); }
    const l = grid.get(Math.floor(p.x / cell) * 1000 + Math.floor(p.z / cell)); if (!l) return false;
    for (const b of l) {
      if (b.top === t) continue;
      q.copy(p).applyMatrix4(b.inv);
      if (Math.abs(q.x) < b.hx && Math.abs(q.y) < b.hy && Math.abs(q.z) < b.hz) return true;
    }
    return false;
  };
}

// Where "Rooms" takes her: a standing spot and a heading for each room.
export const ROOM_POSES = {
  living: { label: 'Living room', x: 2.4, z: 6.9, yaw: 0.5 },
  kitchen: { label: 'Kitchen', x: 7.6, z: 2.3, yaw: 0.25 },
  bedroom: { label: 'Bedroom', x: 3.45, z: 3.0, yaw: 0.45 },
  bath: { label: 'Bathroom', x: 5.25, z: 3.1, yaw: 0.0 },
};

// Practical lights: [x, y, z, range, color, zone, id]. Some start off and come on in a chapter.
export const LIGHTS = [
  [0.32, 0.86, 0.3, 2.4, '#FFD9B0', 0, 'bedside'],
  [3.35, 1.12, 0.42, 1.9, '#F3E6FF', 0, 'ring'],
  [5.2, 2.35, 2.0, 3.2, '#FFF1E0', 1, 'bath'],
  [7.3, 0.45, 0.85, 1.7, '#FFB070', 2, 'oven'],
  [7.95, 1.18, 7.45, 2.2, '#B8C4FF', 2, 'monitor'],
  [0.42, 1.5, 6.95, 3.4, '#FFE2C0', 2, 'floorlamp'],
];

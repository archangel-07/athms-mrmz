// The apartment at real scale. 1 unit = 1 m. x runs east from the west wall,
// z runs south from the north wall, y is up. Footprint 9.6 x 8, ceilings 2.6.
//
// Every visible thing is a Mesh whose material is hidden: the meshes are only
// stand-ins (for sampling into points, for tapping, for the shadow bake).
// Each mesh carries userData.look = { color, tex, density, emissive, edges }.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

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
  makeMesh(ceil, { color: '#F4EEE6', tex: 'paint', density: 0.8, kind: 'ceil' }, root, W / 2, H, D / 2);

  // baseboards along the main runs
  const base = { color: '#F6F1EA', density: 1.6 };
  for (const [x0, z0, x1, z1] of [[0, 0.07, W, 0.07], [0, D - 0.07, W, D - 0.07]]) makeMesh(box(x1 - x0, 0.08, 0.02, 0.005), base, root, (x0 + x1) / 2, 0.04, z0);
  for (const [x, z0, z1] of [[0.07, 0, D], [W - 0.07, 0, D]]) makeMesh(box(0.02, 0.08, z1 - z0, 0.005), base, root, x, 0.04, (z0 + z1) / 2);

  // window glass glow + sills, door casing
  const glass = { color: '#E9F0FA', emissive: 0.9, density: 0.6, kind: 'glass' };
  makeMesh(box(1.0, 1.0, 0.01), glass, root, 1.75, 1.75, 0.0);
  makeMesh(box(1.1, 1.0, 0.01), glass, root, 8.0, 1.65, 0.0);
  makeMesh(box(2.2, 1.45, 0.01), glass, root, 4.9, 1.575, D);
  const sill = { color: '#F7F2EB', density: 2, edges: true };
  makeMesh(box(1.2, 0.04, 0.2), sill, root, 1.75, 1.24, 0.08);
  makeMesh(box(1.3, 0.04, 0.2), sill, root, 8.0, 1.14, 0.08);
  makeMesh(box(2.4, 0.04, 0.2), sill, root, 4.9, 0.84, D - 0.08);
  // front door (closed, behind her at the start)
  makeMesh(box(0.86, 2.06, 0.04, 0.01), { color: '#E9DFD2', density: 1.5, edges: true }, root, 1.65, 1.03, D + 0.02);

  return { root, colliders };
}

// Gray-box furniture for the spike (real footprints from the brief); each gets a footprint collider.
export function buildBlockout(root, colliders) {
  const objs = {};
  const fp = (x0, z0, x1, z1) => colliders.boxes.push([x0, z0, x1, z1]);
  const put = (id, geo, look, x, y, z) => (objs[id] = makeMesh(geo, { edges: true, density: 2.2, ...look }, root, x, y, z));
  // bedroom
  put('bed', box(1.6, 0.5, 2.1, 0.08), { color: '#EFE6D6', tex: 'weave' }, 1.7, 0.25, 1.25); fp(0.9, 0.2, 2.5, 2.3);
  put('headboard', box(1.7, 1.0, 0.08, 0.03), { color: '#B89478', tex: 'wood' }, 1.7, 0.5, 0.16);
  put('throw', box(1.62, 0.04, 0.7, 0.02), { color: '#690017', tex: 'weave' }, 1.7, 0.52, 1.95);
  put('nightstand', box(0.5, 0.58, 0.45, 0.03), { color: '#B89478', tex: 'wood' }, 2.85, 0.29, 0.33); fp(2.6, 0.1, 3.1, 0.55);
  put('lampshade', new THREE.CylinderGeometry(0.1, 0.14, 0.18, 20, 1, true), { color: '#BC96E6', emissive: 1.6, density: 3 }, 2.85, 0.86, 0.3);
  put('vanity', box(0.9, 0.76, 0.45, 0.03), { color: '#F3ECE4', tex: 'wood' }, 3.65, 0.38, 0.33); fp(3.2, 0.1, 4.1, 0.55);
  put('ring', new THREE.TorusGeometry(0.22, 0.025, 10, 40), { color: '#F6EEFF', emissive: 2.2, density: 4 }, 3.65, 1.2, 0.3);
  // bathroom
  put('tub', box(1.7, 0.55, 0.75, 0.12), { color: '#F2F0EC' }, 5.25, 0.275, 0.5); fp(4.4, 0.1, 6.1, 0.88);
  put('curtain', box(1.7, 1.6, 0.02, 0.01), { color: '#E9DDF5', density: 1.6 }, 5.25, 1.45, 0.92);
  put('sink', box(0.55, 0.85, 0.45, 0.04), { color: '#F2F0EC' }, 4.6, 0.425, 3.45); fp(4.3, 3.2, 4.9, 3.7);
  // kitchen
  put('counter', box(3.1, 0.9, 0.62, 0.02), { color: '#D9CFC2', tex: 'wood' }, 7.95, 0.45, 0.36); fp(6.4, 0.05, 9.5, 0.67);
  put('top', box(3.14, 0.04, 0.66, 0.01), { color: '#ECE7E1' }, 7.95, 0.92, 0.36);
  put('oven', box(0.6, 0.62, 0.02, 0.01), { color: '#3A3236', emissive: 0.0 }, 7.3, 0.45, 0.68);
  put('fridge', box(0.7, 1.8, 0.7, 0.04), { color: '#E6E6E2' }, 9.2, 0.9, 1.4); fp(8.85, 1.05, 9.55, 1.75);
  put('peninsula', box(2.0, 0.95, 0.5, 0.03), { color: '#D9CFC2', tex: 'wood' }, 8.0, 0.475, 3.25); fp(7.0, 3.0, 9.0, 3.5);
  // living
  put('couch', box(0.8, 0.8, 2.3, 0.1), { color: '#C99A9E', tex: 'weave' }, 0.6, 0.4, 5.45); fp(0.2, 4.3, 1.0, 6.6);
  put('rug', new THREE.CylinderGeometry(1.2, 1.2, 0.012, 48), { color: '#BC96E6', tex: 'rug', edges: false, density: 2.5 }, 3.2, 0.006, 5.6);
  put('table', box(0.9, 0.4, 0.6, 0.04), { color: '#B89478', tex: 'wood' }, 2.6, 0.2, 5.5); fp(2.15, 5.2, 3.05, 5.8);
  put('desk', box(2.1, 0.75, 0.6, 0.02), { color: '#8B6A4E', tex: 'wood' }, 8.25, 0.375, 7.62); fp(7.2, 7.3, 9.3, 7.95);
  put('monitor', box(0.6, 0.36, 0.03, 0.01), { color: '#ADB9E3', emissive: 1.4, density: 3 }, 8.3, 1.05, 7.75);
  put('shelf', box(0.6, 1.6, 0.4, 0.02), { color: '#B89478', tex: 'wood' }, 6.7, 0.8, 7.75); fp(6.4, 7.5, 7.0, 7.95);
  put('lamp', new THREE.CylinderGeometry(0.16, 0.22, 0.28, 24, 1, true), { color: '#E9DDF5', emissive: 1.5, density: 3 }, 2.2, 1.55, 4.4); fp(2.05, 4.25, 2.35, 4.55);
  put('pole', new THREE.CylinderGeometry(0.015, 0.015, 1.45, 8), { color: '#55286F' }, 2.2, 0.72, 4.4);
  put('plant', new THREE.IcosahedronGeometry(0.32, 1), { color: '#6E8B5E', density: 3 }, 9.15, 0.75, 5.2); fp(8.9, 5.0, 9.4, 5.4);
  put('pot', new THREE.CylinderGeometry(0.17, 0.13, 0.4, 20), { color: '#C9A58A' }, 9.15, 0.2, 5.2);
  return objs;
}

// Practical lights: [x, y, z, range, color, zone]
export const LIGHTS = [
  [2.85, 0.95, 0.35, 2.6, '#FFD9B0', 0], // bedside lamp
  [3.65, 1.2, 0.45, 2.0, '#F3E6FF', 0], // ring light
  [5.2, 2.35, 2.0, 3.2, '#FFF1E0', 1], // bathroom ceiling
  [7.3, 0.45, 0.9, 1.6, '#FFB070', 2], // oven glow
  [8.3, 1.05, 7.4, 2.2, '#B8C4FF', 2], // monitor
  [2.2, 1.5, 4.5, 3.6, '#FFE2C0', 2], // floor lamp
];

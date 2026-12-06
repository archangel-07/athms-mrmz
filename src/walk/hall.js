// Night prologue: the dorm hallway at real scale, a few people far down it,
// and the two of them in the middle. Same points renderer as the apartment,
// lit by the hallway's own ceiling panels. The hall runs along -z from z = 3.
import * as THREE from 'three';
import { makeMesh, box } from './world.js';
import * as P from './props.js';

export const HALL = { w: 2.0, h: 2.6, z0: 3, z1: -15 };

export function buildHall() {
  const root = new THREE.Group();
  const { w, h, z0, z1 } = HALL, L = z0 - z1, zc = (z0 + z1) / 2;
  const colliders = { segs: [[-w / 2, z0, -w / 2, z1], [w / 2, z0, w / 2, z1]], boxes: [], solid: [] };
  const fl = new THREE.PlaneGeometry(w, L); fl.rotateX(-Math.PI / 2);
  makeMesh(fl, { color: '#9C9A94', tex: 'tile', density: 1.2, kind: 'floor' }, root, 0, 0, zc);
  const ce = new THREE.PlaneGeometry(w, L); ce.rotateX(Math.PI / 2);
  makeMesh(ce, { color: '#D8D4CC', tex: 'paint', density: 0.6, kind: 'ceil' }, root, 0, h, zc);
  for (const s of [-1, 1]) {
    const wg = new THREE.PlaneGeometry(L, h); wg.rotateY(-s * Math.PI / 2);
    makeMesh(wg, { color: '#E4DDD0', tex: 'paint', density: 1, kind: 'wall' }, root, s * w / 2, h / 2, zc);
    makeMesh(box(0.02, 0.1, L, 0.004), { color: '#7E776E', density: 1.6 }, root, s * (w / 2 - 0.01), 0.05, zc); // base
    // doors every 3 m, alternating sides
    for (let z = z0 - 1.6 - (s > 0 ? 1.5 : 0); z > z1 + 1; z -= 3) {
      const d = makeMesh(box(0.05, 2.05, 0.9, 0.01), { color: '#8C6A4E', tex: 'wood', density: 1.4, edges: true }, root, s * (w / 2 - 0.025), 1.025, z);
      void d;
      makeMesh(box(0.03, 0.14, 0.1, 0.01), { color: '#C9C4BC', density: 6 }, root, s * (w / 2 - 0.05), 1.55, z - 0.3); // number plate
      makeMesh(new THREE.SphereGeometry(0.025, 8, 6), { color: '#C9A24B', density: 10 }, root, s * (w / 2 - 0.06), 1.0, z + 0.33); // knob
    }
  }
  // ceiling panels, every 3 m (they glow; the lights list follows them)
  const lights = [];
  for (let z = z0 - 1; z > z1; z -= 3) {
    makeMesh(box(0.5, 0.04, 1.1, 0.01), { color: '#FFF1DA', emissive: 1.2, density: 3, kind: 'glass' }, root, 0, h - 0.02, z);
    lights.push([0, h - 0.2, z, 3.4, '#FFE2BC', 0]);
  }
  // exit sign at the far end
  makeMesh(box(0.4, 0.16, 0.05, 0.01), { color: '#E0453A', emissive: 1.4, density: 8, kind: 'glass' }, root, 0, h - 0.3, z1 + 0.1);
  makeMesh(new THREE.PlaneGeometry(w, h), { color: '#CFC8BC', tex: 'paint', density: 1, kind: 'wall' }, root, 0, h / 2, z1);

  // people further down, a little too loud
  const crowd = [];
  [[-0.55, -6.5, 1.66, '#6A5A7A'], [0.5, -7.6, 1.78, '#4E5D6E'], [-0.2, -9.6, 1.6, '#7A4A4A'], [0.6, -11.2, 1.74, '#5A6A55'], [-0.6, -12.4, 1.68, '#8A7A60']].forEach(([x, z, hh, c], i) => {
    const p = P.person({ h: hh, top: c, bottom: '#2E2C33', long: i % 2 === 1, hair: i % 3 ? '#2A1E1A' : '#5A3E2A' });
    p.position.set(x, 0, z); p.rotation.y = (i * 2.3) % 6.28; root.add(p); crowd.push(p);
  });
  // the two of them: him in a grey tee, her in lilac pajamas with messy hair, standing
  // just in front of him with her back to his chest (she leans into him in the first beat)
  const him = P.person({ h: 1.78, top: '#9A9EA6', bottom: '#2F3340', skin: '#B9835E', hair: '#1C1412' });
  him.position.set(0.22, 0, 0); him.rotation.y = -0.12; root.add(him);
  const her = P.person({ h: 1.6, top: '#C9B3E6', bottom: '#B9A3D9', skin: '#E2B496', hair: '#2E1F1A', long: true, messy: true });
  her.position.set(-0.08, 0, 0.21); her.rotation.y = 0.14; root.add(her);
  return { root, colliders, lights, him, her, crowd };
}

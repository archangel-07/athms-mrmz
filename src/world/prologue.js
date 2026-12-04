// Night prologue: a dorm hallway made of dots, a few people far down it,
// and the two of them in the middle.
import * as THREE from 'three';
import { mesh, rbox, person } from './props.js';
import { mat, dotMat } from '../gl/material.js';

export function buildPrologue() {
  const scene = new THREE.Scene();
  const root = new THREE.Group(); scene.add(root);
  const L = 60, W = 7.5, H = 8.5;
  const floor = mesh(new THREE.PlaneGeometry(W, L), dotMat({ base: 0.36, stripe: 0 }), 0, 0, -L / 2 + 8, root); floor.rotation.x = -Math.PI / 2;
  const ceil = mesh(new THREE.PlaneGeometry(W, L), mat(0.18), 0, H, -L / 2 + 8, root); ceil.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) {
    const wall = mesh(new THREE.PlaneGeometry(L, H), mat(0.3), s * W / 2, H / 2, -L / 2 + 8, root); wall.rotation.y = -s * Math.PI / 2;
    for (let z = 4; z > -L + 10; z -= 7.5) {
      mesh(rbox(0.15, 6.4, 3.0, 0.04), mat(0.45), s * (W / 2 - 0.05), 3.2, z + (s > 0 ? 3.2 : 0), root); // door frame
      mesh(rbox(0.1, 6.0, 2.6, 0.04), mat(0.22), s * (W / 2 - 0.1), 3.0, z + (s > 0 ? 3.2 : 0), root);
    }
  }
  const lights = [];
  for (let z = 6; z > -L + 8; z -= 6) {
    const l = mesh(rbox(1.8, 0.1, 1.0, 0.03), dotMat({ base: 0.7, glow: 0.35 }), 0, H - 0.08, z, root);
    lights.push(l);
  }
  // exit sign far away
  mesh(rbox(1.2, 0.5, 0.1, 0.03), dotMat({ base: 0.8, hue: 'red', glow: 0.2 }), 0, H - 0.8, -L + 9, root);

  // people further down the hall, a little too loud
  const crowd = [];
  [[-1.8, -16, 0.95], [1.5, -19, 1.0], [-0.6, -24, 0.9], [2.2, -27, 1.05], [-2.4, -30, 0.95], [0.9, -13, 0.92]].forEach(([x, z, h]) => {
    const p = person({ h, base: 0.42, hair: Math.random() > 0.5 }); p.position.set(x, 0, z); p.rotation.y = Math.random() * 6; root.add(p); crowd.push(p);
  });

  const him = person({ h: 1.08, base: 0.82 }); him.position.set(0.55, 0, 0); root.add(him);
  const her = person({ h: 0.95, base: 0.86, hair: true }); her.position.set(-0.55, 0, 0.15); her.rotation.y = Math.PI * 0.92; root.add(her);
  him.rotation.y = -0.1;

  return { scene, root, him, her, crowd, lights };
}

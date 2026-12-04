// The one-bedroom cutaway: bedroom left, living middle, kitchen + bathroom right.
import * as THREE from 'three';
import * as P from './props.js';
import { mat, dotMat, own } from '../gl/material.js';

const { mesh, rbox } = P;

export function buildApartment() {
  const scene = new THREE.Scene();
  const root = new THREE.Group(); scene.add(root);
  const wallM = mat(0.93, 'cream');
  const wallSide = mat(0.7, 'cream');
  const floorM = dotMat({ base: 0.86, hue: 'cream', stripe: 0 });

  // floor slab with a darker edge so the diorama reads as an object
  mesh(rbox(31, 0.9, 12.2, 0.3), mat(0.42), 0, -0.45, -0.1, root);
  mesh(new THREE.PlaneGeometry(30.4, 11.6), floorM, 0, 0.01, -0.1, root).rotation.x = -Math.PI / 2;
  // rugs
  mesh(new THREE.CircleGeometry(2.6, 40), mat(0.7, 'neutral'), -1.6, 0.03, -0.4, root).rotation.x = -Math.PI / 2;
  mesh(rbox(4.2, 0.04, 2.6, 0.02), mat(0.72, 'peri'), -10.4, 0.04, 2.0, root);

  // back wall with three windows
  const H = 8.5, ZB = -6;
  const windows = [{ x: -12.6, w: 2.8 }, { x: 2.6, w: 3.2 }, { x: 9.6, w: 2.4 }];
  const wy0 = 3.4, wy1 = 6.9;
  let x = -15.2;
  for (const w of [...windows, { x: 15.2 + 100, w: 0 }]) {
    const x1 = Math.min(w.x - w.w / 2, 15.2);
    if (x1 > x) mesh(rbox(x1 - x, H, 0.45, 0.04), wallM, (x + x1) / 2, H / 2, ZB, root);
    if (w.w) {
      mesh(rbox(w.w, wy0, 0.45, 0.04), wallM, w.x, wy0 / 2, ZB, root);
      mesh(rbox(w.w, H - wy1, 0.45, 0.04), wallM, w.x, (wy1 + H) / 2, ZB, root);
      // frame + panes + sill
      mesh(rbox(w.w + 0.2, 0.22, 0.8, 0.05), mat(0.6), w.x, wy0, ZB + 0.15, root);
      mesh(rbox(0.12, wy1 - wy0, 0.2, 0.03), mat(0.55), w.x, (wy0 + wy1) / 2, ZB, root);
      mesh(rbox(w.w, 0.1, 0.2, 0.03), mat(0.55), w.x, (wy0 + wy1) / 2 + 0.3, ZB, root);
      const pane = mesh(new THREE.PlaneGeometry(w.w, wy1 - wy0), dotMat({ base: 0.98, hue: 'peri', glow: 0.1 }), w.x, (wy0 + wy1) / 2, ZB - 0.1, root);
      w.pane = pane;
    }
    x = w.x + w.w / 2;
  }
  // left wall
  mesh(rbox(0.45, H, 12.2, 0.04), wallSide, -15.3, H / 2, -0.1, root);
  // partition stubs
  mesh(rbox(0.35, H, 3.2, 0.04), wallSide, -5, H / 2, -4.45, root);
  mesh(rbox(0.35, H, 2.2, 0.04), wallSide, 5.2, H / 2, -4.95, root);
  // bathroom: low wall with a doorway, so the tub stays visible
  mesh(rbox(3.2, 3.4, 0.3, 0.04), wallSide, 6.8, 1.7, -1.6, root);
  mesh(rbox(3.8, 3.4, 0.3, 0.04), wallSide, 13.3, 1.7, -1.6, root);
  mesh(rbox(0.3, 3.4, 4.4, 0.04), wallSide, 5.2, 1.7, -3.6, root);
  // wall art (small, quiet)
  mesh(rbox(1.5, 1.9, 0.08, 0.03), mat(0.5, 'burgundy'), -9.2, 6.2, ZB + 0.28, root);

  const objs = {};
  const add = (id, obj, x, y, z, ry = 0, s = 1) => {
    obj.position.set(x, y, z); obj.rotation.y = ry; obj.scale.setScalar(s); root.add(obj);
    objs[id] = obj; return obj;
  };

  // ---- bedroom ----
  add('bed', P.bed(), -10.6, 0, -2.6);
  add('nightstand', P.nightstand(), -6.6, 0, -4.7);
  add('fangs', P.fangs(), -6.6, 2.42, -4.55, 0.3, 1.45);
  add('vanity', P.vanity(), -14.0, 0, 1.6);
  add('mirror', P.ringMirror(), -14.2, 2.7, 1.6, 0.7, 1.0);
  add('cork', P.corkBoard(), -6.9, 5.7, ZB + 0.32);
  add('spidey', P.spidey(), -11.6, 1.85, -3.9, 0.25, 0.85);
  add('mei', P.mei(), -9.6, 1.85, -3.9, -0.25, 0.9);
  add('basket', P.basket(), -9.2, 2.15, 0.9, 0, 1.1);
  add('letterboard', P.letterboard(), -11.4, 2.75, 0.8, 0.2, 1.0);
  const rose = add('rose', P.rose(), -10.6, 6, -3.2, 0, 0.9); rose.visible = false;

  // ---- living ----
  add('couch', P.couch(), -1.7, 0, -4.4);
  add('clock', P.clock(), -1.7, 5.8, ZB + 0.32);
  add('gaming', P.gamingSet(), 2.3, 0, -4.3);
  add('tulips', P.tulips(), 0.15, 2.64, -4.55, 0, 0.95);

  // ---- kitchen ----
  add('counter', P.counterRun(9.2), 9.8, 0, 0.6);
  add('oven', P.oven(), 8.6, 0, 0.75);
  add('fridge', P.fridge(), 13.9, 0, 3.4, -Math.PI / 2);
  add('bink', P.binkBottle(), 11.9, 3.0, 0.8, 0, 1.15);

  // ---- bathroom ----
  add('tub', P.tub(), 10.2, 0, -4.4);

  // ---- hidden lemon: on top of the fridge, tucked at the back ----
  add('lemon', P.lemon(), 14.2, 6.45, 2.8, 0.4, 1.0);

  // dust motes for the light shafts (drawn on top, after the dots)
  const overlay = new THREE.Scene();
  const N = 70;
  const pos = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const w = windows[i % 3];
    pos.set([w.x + (Math.random() - 0.5) * 4, 1 + Math.random() * 6, ZB + 1 + Math.random() * 6], i * 3);
    seed[i] = Math.random();
  }
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  mg.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const moteU = { uTime: { value: 0 }, uCol: { value: new THREE.Color('#C9A24B') }, uSize: { value: 4 }, uI: { value: 0.6 } };
  const motes = new THREE.Points(mg, new THREE.ShaderMaterial({
    uniforms: moteU, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `attribute float seed; uniform float uTime, uSize; varying float vA;
      void main(){ vec3 p = position; float t = uTime * (0.08 + seed * 0.06) + seed * 20.0;
        p.x += sin(t * 1.3) * 0.8; p.y += mod(t * 0.6, 6.0) - 3.0 + sin(t) * 0.3; p.z += cos(t * 0.9) * 0.6;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * (0.6 + seed * 0.8); vA = 0.35 + 0.65 * fract(seed * 7.0); }`,
    fragmentShader: `uniform vec3 uCol; uniform float uI; varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(uCol, (1.0 - smoothstep(0.3, 0.5, d)) * vA * uI); }`,
  }));
  overlay.add(motes);

  // hotspots: what's tappable, and where the camera goes for each
  const spots = {
    c1: { obj: 'fangs', label: 'The fangs on the nightstand', tip: 'fangs', off: [0, 0.5, 0], view: { dist: 7, el: 0.38, az: 0.15 } },
    c2: { obj: 'oven', label: 'The oven', tip: 'oven', off: [0, 1.6, 1.2], view: { dist: 11, el: 0.22, az: 0.1, look: [0, 1.2, 0.8] } },
    c3: { obj: 'basket', label: 'The basket and the letterboard at the foot of the bed', tip: 'basket', off: [-0.9, 0.7, 0], view: { dist: 9, el: 0.42, az: -0.05, look: [-1.0, 0.5, 0] } },
    c4: { obj: 'mei', label: 'Spider-Man and the Red Panda on the bed', tip: 'Spidey + Red Panda', off: [-1.0, 1.0, 0], view: { dist: 9, el: 0.3, az: 0.05, look: [-1.0, 1.0, 0] } },
    c5: { obj: 'tub', label: 'The tub with the frosted shower curtain', tip: 'the tub', off: [-0.3, 3.6, 1.2], view: { dist: 15, el: 0.28, az: -0.12, look: [-0.3, 3.0, 0.5] } },
    c6: { obj: 'clock', label: 'The wall clock', tip: 'clock', off: [0, 0, 0.2], view: { dist: 8, el: 0.1, az: 0.05 } },
    c7: { obj: 'mirror', label: 'The ring light mirror', tip: 'mirror', off: [0, 2.0, 0], view: { dist: 7, el: 0.16, az: 0.2, look: [0, 2.0, 0] }, locked: true },
    a: { obj: 'bink', label: 'The Bink bottle on the counter', tip: 'bottle', off: [0, 1.0, 0], view: { dist: 6.5, el: 0.3, az: -0.1, look: [0, 1.0, 0] } },
    b: { obj: 'tulips', label: 'The Lego tulips on the desk', tip: 'tulips', off: [0, 1.8, 0], view: { dist: 7, el: 0.25, az: -0.15, look: [0, 1.6, 0] } },
    c: { obj: 'gaming', label: 'The gaming desk', tip: 'desk', off: [1.2, 3.6, -0.4], view: { dist: 10, el: 0.25, az: 0.0, look: [0.6, 3.2, 0] } },
    d: { obj: 'cork', label: 'The photobooth board on the wall', tip: 'photobooth strips', off: [0, 0, 0.2], view: { dist: 8, el: 0.12, az: 0.05 } },
  };

  for (const id of new Set([...Object.values(spots).map((x) => x.obj), 'spidey', 'letterboard', 'lemon', 'rose'])) own(objs[id]);
  return { scene, root, objs, spots, windows, overlay, moteU };
}

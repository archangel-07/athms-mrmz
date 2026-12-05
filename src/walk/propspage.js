// Props test page for the walk: each prop alone, at real scale, through the same
// point renderer and light as the apartment (sun through a window, sky fill, a
// warm practical light, baked shadow and AO). Drag to orbit, pinch or wheel to zoom.
import * as THREE from 'three';
import { makeMesh, box } from './world.js';
import { makePointMaterial, makeBackingMaterial, MAX_LIGHTS } from './pointmat.js';
import { sampleMesh, weightedArea, bakeShadow, lightFns } from './points.js';
import { Post } from './post.js';
import * as P from './props.js';

THREE.ColorManagement.enabled = false;
const params = new URLSearchParams(location.search);
const canvas = document.getElementById('gl');
const r = new THREE.WebGLRenderer({ canvas, antialias: false });
r.outputColorSpace = THREE.LinearSRGBColorSpace;
const phone = matchMedia('(pointer: coarse)').matches;
const post = new Post(r, { samples: 4, blurPasses: phone ? 1 : 3 });
const cam = new THREE.PerspectiveCamera(40, 1, 0.02, 40);
const CX = 4.8, CZ = 4.0; // the bake is centred here

// name -> [builder, label, rotation y]
const LIST = {
  bed: ['Bed', P.bed], nightstand: ['Nightstand + lamp', P.nightstand], fangs: ['Fang set', P.fangs], vanity: ['Vanity + ring-light mirror', P.vanity],
  ringMirror: ['Ring-light mirror', P.ringMirror], corkBoard: ['Photobooth board', P.corkBoard], mei: ['Red Panda', P.mei], spidey: ['Spider-Man plush', P.spidey],
  basket: ['Basket', P.basket], letterboard: ['Letterboard', P.letterboard], rose: ['Rose', P.rose],
  couch: ['Couch', P.couch], clock: ['Wall clock', P.clock], gamingDesk: ['Gaming desk', P.gamingDesk], tulips: ['Lego tulips', P.tulips],
  shelf: ['Shelf', P.shelf], rug: ['Rug', P.rug], floorLamp: ['Floor lamp', P.floorLamp], plant: ['Plant', P.plant], coffeeTable: ['Coffee table', P.coffeeTable],
  shoeRack: ['Shoe rack', P.shoeRack], counterRun: ['Kitchen counter', P.counterRun], oven: ['Oven + brownie', P.oven], fridge: ['Fridge', P.fridge],
  peninsula: ['Peninsula + stools', P.peninsula], binkBottle: ['Bink bottle', P.binkBottle], tub: ['Tub + curtain', P.tub], bathSink: ['Bathroom sink', P.bathSink],
  towelRail: ['Towel rail + mat', P.towelRail], lemon: ['Lemon', P.lemon], frontDoor: ['Front door', P.frontDoor],
};
// small things sit on a little table so they are seen at the height she sees them
const ON_TABLE = new Set(['fangs', 'ringMirror', 'mei', 'spidey', 'basket', 'letterboard', 'rose', 'tulips', 'binkBottle', 'lemon', 'oven']);
const ON_WALL = { clock: 1.6, corkBoard: 1.45 };

let state = null;
function build(name) {
  const scene = new THREE.Scene();
  const root = new THREE.Group(); scene.add(root);
  const colliders = { segs: [[CX - 3, CZ - 1.4, CX + 3, CZ - 1.4]], boxes: [] };
  // floor + back wall + side wall with a window gap for the sun
  const fl = new THREE.PlaneGeometry(6, 5); fl.rotateX(-Math.PI / 2);
  makeMesh(fl, { color: '#C49A6C', tex: 'oak', kind: 'floor' }, root, CX, 0, CZ + 1);
  makeMesh(box(6, 2.6, 0.12, 0.01), { color: '#EDE4D8', tex: 'paint', kind: 'wall' }, root, CX, 1.3, CZ - 1.46);
  makeMesh(box(6, 0.08, 0.02, 0.005), { color: '#F6F1EA', density: 1.6 }, root, CX, 0.04, CZ - 1.39);
  const [label, fn] = LIST[name];
  const obj = fn();
  let y = 0, z = CZ;
  if (ON_TABLE.has(name) && name !== 'oven') {
    makeMesh(box(0.7, 0.72, 0.5, 0.01), { color: '#8A6446', tex: 'wood', density: 5, edges: true }, root, CX, 0.36, CZ); // a plain plinth
    y = 0.72;
  }
  if (name === 'oven') { const c = P.counterRun(1.8, 0); c.position.set(CX, 0, CZ - 1.09); root.add(c); z = CZ - 1.09; obj.userData.door.rotation.x = 1.2; }
  if (name === 'counterRun' || name === 'fridge' || name === 'bathSink' || name === 'towelRail' || name === 'frontDoor' || name === 'shelf' || name === 'peninsula') z = CZ - 1.4 + (name === 'counterRun' ? 0.31 : name === 'fridge' ? 0.37 : name === 'bathSink' ? 0.21 : name === 'shelf' ? 0.17 : name === 'peninsula' ? 0.6 : 0.0);
  if (ON_WALL[name]) { y = ON_WALL[name]; z = CZ - 1.38; }
  obj.position.set(CX, y, z); root.add(obj);
  if (name === 'counterRun') { const o = P.oven(); o.position.x = -0.65; obj.add(o); }
  if (name === 'nightstand') { const f = P.fangs(); f.position.set(CX + 0.12, 0.58, CZ + 0.02); root.add(f); }
  root.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(obj);
  if (!ON_WALL[name] && name !== 'rug') colliders.boxes.push([bb.min.x, bb.min.z, bb.max.x, bb.max.z]);

  const mat = makePointMaterial(), u = mat.uniforms;
  const meshes = []; root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const shadowAt = bakeShadow(r, scene, meshes, u.uSunDir.value, 2048);
  const light = lightFns(shadowAt, colliders, 2.6);
  const perM2 = +(params.get('perm2') || (phone ? 220 : 420));
  weightedArea(meshes);
  let total = 0;
  for (const m of meshes) {
    const lk = m.userData.look;
    let mm = mat;
    if (lk.own) { mm = mat.clone(); mm.uniforms = { ...u, uPulse: { value: 0 }, uGlow: { value: 0 }, uOpacity: { value: lk.fade ? 0.0 : 1 } }; }
    total += sampleMesh(m, perM2, mm, light).userData.count;
    if (!lk.emissive && !lk.own && lk.kind !== 'glass') m.material = makeBackingMaterial(lk.color, u, lk.side === 2 ? THREE.DoubleSide : THREE.FrontSide);
  }
  // a warm lamp to the front-left, the cool screen glow for the desk
  // this set has no ceiling or outer walls, so the sun is dimmed to what comes through a window
  u.uSunCol.value.multiplyScalar(0.42); u.uFill.value = 0.72;
  const L = [[CX - 1.2, 1.5, CZ + 1.2, 2.6, '#FFE2C0', 2]];
  u.uNL.value = L.length;
  L.forEach(([x, yy, zz, rr, c, zn], i) => { const cc = new THREE.Color(c); u.uLPos.value[i].set(x, yy, zz, rr); u.uLCol.value[i].set(cc.r, cc.g, cc.b, zn); });
  const size = bb.getSize(new THREE.Vector3()), ctr = bb.getCenter(new THREE.Vector3());
  const span = Math.max(size.x, size.y, size.z);
  state = { scene, mat, u, ctr, dist: span * 2.4 + 0.12, az: 0.5, el: 0.32, total, label, span };
  if (ON_WALL[name]) { state.az = 0; state.el = 0.05; }
  info.textContent = `${label} · ${Math.round(total / 1000)}k points · ${size.x.toFixed(2)} x ${size.y.toFixed(2)} x ${size.z.toFixed(2)} m`;
  [...bar.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.n === name)));
  history.replaceState(null, '', `?p=${name}${params.has('perm2') ? `&perm2=${params.get('perm2')}` : ''}`);
  resize();
}

const bar = document.getElementById('bar'), info = document.getElementById('info');
for (const [n, [label]] of Object.entries(LIST)) {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset.n = n;
  b.onclick = () => build(n); bar.append(b);
}

// orbit
let drag = null; const pts = new Map();
canvas.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointermove', (e) => {
  if (!pts.has(e.pointerId) || !state) return;
  if (pts.size === 2) {
    const [a, b] = [...pts.values()], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]);
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    const [c, d] = [...pts.values()], d1 = Math.hypot(c[0] - d[0], c[1] - d[1]);
    state.dist = THREE.MathUtils.clamp(state.dist * d0 / Math.max(1, d1), state.span * 0.6 + 0.1, 12); return;
  }
  pts.set(e.pointerId, [e.clientX, e.clientY]);
  state.az -= (e.clientX - drag.x) * 0.008; state.el = THREE.MathUtils.clamp(state.el + (e.clientY - drag.y) * 0.006, -0.1, 1.3);
  drag = { x: e.clientX, y: e.clientY };
});
const upFn = (e) => pts.delete(e.pointerId);
canvas.addEventListener('pointerup', upFn); canvas.addEventListener('pointercancel', upFn);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (state) state.dist = THREE.MathUtils.clamp(state.dist * Math.exp(e.deltaY * 0.001), state.span * 0.6 + 0.1, 12); }, { passive: false });

function resize() {
  const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
  r.setPixelRatio(dpr); r.setSize(w, h, false); post.setSize(w, h, dpr);
  cam.aspect = w / h; cam.updateProjectionMatrix();
  if (state) { state.u.uProj.value = (h * dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))); state.u.uMaxPx.value = 30 * dpr; state.u.uSize.value = 1.05 / Math.sqrt(+(params.get('perm2') || (phone ? 220 : 420))); }
}
addEventListener('resize', resize);

const clock = new THREE.Timer();
function loop() {
  requestAnimationFrame(loop);
  if (!state) return;
  clock.update(); const t = clock.getElapsed(), s = state;
  s.u.uTime.value = t; s.u.uClock.value = t; s.u.uNL.value = Math.min(s.u.uNL.value, MAX_LIGHTS);
  cam.position.set(s.ctr.x + Math.sin(s.az) * Math.cos(s.el) * s.dist, s.ctr.y + Math.sin(s.el) * s.dist, s.ctr.z + Math.cos(s.az) * Math.cos(s.el) * s.dist);
  cam.lookAt(s.ctr);
  post.render(() => { r.setClearColor(0xFBF3EE, 1); r.clear(); r.render(s.scene, cam); }, t);
}
build(params.get('p') in LIST ? params.get('p') : 'bed');
loop();
window.__props = { build, get state() { return state; }, LIST };

// Props-only test page: each prop alone through the dot shader. Drag to orbit, tap to ripple.
import * as THREE from 'three';
import { Dots } from './gl/dots.js';
import { shared } from './gl/material.js';
import { PROPS } from './world/props.js';
import { buildApartment } from './world/apartment.js';
import { buildPrologue } from './world/prologue.js';

const dots = new Dots(document.getElementById('gl'));
dots.u.uStyleA.value = 0;
const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
let scene = new THREE.Scene();
let dist = 6, az = 0.5, el = 0.35, target = new THREE.Vector3(0, 1, 0);
const names = ['hub', 'prologue', ...Object.keys(PROPS)];
const bar = document.getElementById('bar');
const info = document.getElementById('info');
let current = new URLSearchParams(location.search).get('p') || 'hub';

function show(name) {
  current = name;
  scene = new THREE.Scene();
  if (name === 'hub') {
    const a = buildApartment(); scene = a.scene; dist = 46; el = 0.42; az = 0; target.set(0, 2, -1);
  } else if (name === 'prologue') {
    const p = buildPrologue(); scene = p.scene; dist = 14; el = 0.08; az = 0; target.set(0, 3.5, 0);
  } else {
    const o = PROPS[name](); scene.add(o);
    const box = new THREE.Box3().setFromObject(o); const s = box.getSize(new THREE.Vector3());
    box.getCenter(target); dist = Math.max(s.x, s.y, s.z) * 2.6 + 1; el = 0.3; az = 0.5;
  }
  [...bar.children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.n === name));
  history.replaceState(null, '', `?p=${name}`);
}
for (const n of names) {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = n === 'mei' ? 'Red Panda' : n; b.dataset.n = n; b.onclick = () => show(n); bar.append(b);
}
document.getElementById('night').onclick = () => { dots.u.uStyleA.value = dots.u.uStyleA.value ? 0 : 1; document.body.style.background = dots.u.uStyleA.value ? '#210B2C' : '#FBF3EE'; };
let dens = [1, 1.35, 0.75], di = 0;
document.getElementById('dense').onclick = () => { di = (di + 1) % dens.length; dots.setDensity(dens[di]); };

let drag = null;
const cv = dots.r.domElement;
cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, az, el, moved: false }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.hypot(dx, dy) > 4) drag.moved = true; az = drag.az - dx * 0.008; el = Math.max(-0.2, Math.min(1.3, drag.el + dy * 0.006)); });
cv.addEventListener('pointerup', (e) => { if (drag && !drag.moved) dots.ripple(e.clientX, e.clientY, 1); drag = null; });
cv.addEventListener('wheel', (e) => { dist *= 1 + Math.sign(e.deltaY) * 0.08; }, { passive: true });
addEventListener('resize', () => dots.resize());

show(current);
let last = performance.now();
function loop(now) {
  const dt = (now - last) / 1000; last = now;
  shared.uTime.value = now / 1000;
  cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 1 ? 50 : 35; cam.updateProjectionMatrix();
  cam.position.set(target.x + Math.sin(az) * Math.cos(el) * dist, target.y + Math.sin(el) * dist, target.z + Math.cos(az) * Math.cos(el) * dist);
  cam.lookAt(target);
  shared.uNear.value = Math.max(0.1, dist - 12); shared.uFar.value = dist + 18;
  dots.render({ scene, camera: cam });
  dots.adapt(dt);
  info.textContent = `${current} · ${dots.cols}x${dots.rows} dots · q${dots.quality} · ${(1 / Math.max(dt, 1e-3)).toFixed(0)}fps`;
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

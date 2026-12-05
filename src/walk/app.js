// Walkable apartment (spike): world-space points, true color, real light, walking.
import * as THREE from 'three';
import { Howler } from 'howler';
import { buildShell, buildBlockout, LIGHTS, H, roomOf } from './world.js';
import * as audio from '../audio/audio.js';
import { makePointMaterial, makeBackingMaterial, MAX_LIGHTS } from './pointmat.js';
import { sampleMesh, weightedArea, bakeShadow, lightFns } from './points.js';
import { Post } from './post.js';
import { Walker } from './controls.js';
import { makeReactor, testTone } from './react.js';
import { reduced } from '../lib/motion.js';

THREE.ColorManagement.enabled = false;
const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const WINDOWS = [[1.75, 0], [8.0, 0], [4.9, 8]]; // window centres (x, z)

export async function start() {
  const canvas = $('#gl');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    if (!renderer.capabilities.isWebGL2) throw new Error('webgl2 needed');
  } catch (e) { console.warn('WebGL unavailable', e); const m = await import('../app.js'); m.fallback(); return; }
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor('#E9DDF5', 1);
  const app = new Walk(renderer);
  window.__walk = app;
  await app.init();
}

class Walk {
  constructor(renderer) {
    this.r = renderer;
    this.phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
    this.budget = +(params.get('pts') || (this.phone ? 120000 : 250000));
    this.maxDpr = Math.min(devicePixelRatio || 1, this.phone ? 1.5 : 2);
    this.dpr = this.maxDpr;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(70, 1, 0.05, 40);
    this.mat = makePointMaterial();
    this.u = this.mat.uniforms;
    this.post = new Post(renderer, { samples: 4, blurPasses: this.phone ? 1 : 3 });
    this.clock = 0; this.t = 0; this.last = performance.now();
    this.ripI = 0; this.frames = []; this.density = 1;
  }

  async init() {
    const { root, colliders } = buildShell();
    this.objs = buildBlockout(root, colliders);
    this.colliders = colliders;
    this.scene.add(root);
    root.updateMatrixWorld(true);
    const meshes = []; root.traverse((o) => { if (o.isMesh) meshes.push(o); });
    this.meshes = meshes;

    // sun shadow, baked once into each point
    const sunDir = this.u.uSunDir.value;
    const shadowAt = bakeShadow(this.r, this.scene, meshes, sunDir, this.phone ? 1024 : 2048);
    const light = lightFns(shadowAt, colliders, H);
    const perM2 = this.budget / weightedArea(meshes);
    this.baseSize = 1.05 / Math.sqrt(perM2);
    let total = 0;
    const interactive = new Set(['bed', 'nightstand', 'vanity', 'ring', 'tub', 'curtain', 'counter', 'fridge', 'couch', 'desk', 'monitor', 'shelf', 'lamp', 'plant']);
    for (const m of meshes) {
      const id = Object.entries(this.objs).find(([, o]) => o === m)?.[0];
      let mat = this.mat;
      if (id && interactive.has(id)) { mat = this.mat.clone(); mat.uniforms = { ...this.u, uPulse: { value: 0 } }; m.userData.id = id; }
      const pts = sampleMesh(m, perM2, mat, light);
      total += pts.userData.count;
      m.userData.pts = pts;
    }
    this.total = total;
    // dim solid surfaces behind the dots (glass and emissive shades stay dots only)
    for (const m of meshes) { const lk = m.userData.look; if (!lk.emissive && lk.kind !== 'glass') m.material = makeBackingMaterial(lk.color, this.u); }

    // practical lights (all on desktop, the three nearest on phones)
    this.lights = LIGHTS.map(([x, y, z, range, col, zone]) => ({ p: new THREE.Vector3(x, y, z), range, col: new THREE.Color(col), zone }));
    this.motes();
    this.sparkles();

    this.walker = new Walker(this.cam, this.r.domElement, colliders);
    this.walker.reduced = reduced();
    this.walker.onTap = (x, y) => this.tap(x, y);
    this.walker.onFirstMove = () => this.hint?.classList.add('is-gone');
    // footsteps: wood everywhere, tile in the bathroom; feet alternate left and right
    this.walker.onStep = (foot, pace) => {
      const p = this.walker.pos, tile = roomOf(p.x, p.y) === 'bath';
      audio.play(tile ? 'step_tile' : 'step_wood', { volume: (tile ? 0.2 : 0.24) * (0.55 + 0.45 * pace), pan: foot ? 0.12 : -0.12 });
    };
    this.ui();

    try { this.react = makeReactor(Howler.ctx, Howler.masterGain); } catch (e) { console.warn('no analyser', e); }
    addEventListener('resize', () => this.resize());
    this.resize();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
    audio.roomTones();
    audio.play('handle', { volume: 0.5, delay: 0.4 }); // she has just come in the front door
    dispatchEvent(new Event('ofy:hub'));
  }

  // Quiet room tones follow her: the fridge in the kitchen (a little of it
  // carries into the open living room), the bedroom's hush, drips in the
  // bathroom, and the city through whichever window is close.
  ambience() {
    const p = this.walker.pos, r = roomOf(p.x, p.y);
    if (r !== this.room) {
      this.room = r;
      audio.setRoom('room_kitchen', r === 'kitchen' ? 0.5 : r === 'living' ? 0.16 : 0);
      audio.setRoom('room_bed', r === 'bedroom' ? 0.55 : r === 'living' ? 0.2 : 0);
      audio.setRoom('room_bath', r === 'bath' ? 0.45 : 0);
    }
    const d = Math.min(...WINDOWS.map(([x, z]) => Math.hypot(p.x - x, p.y - z)));
    audio.setRoom('room_city', Math.round(Math.max(0, 1 - d / 3.2) * 0.4 * 20) / 20, 0.8);
  }

  ui() {
    const app = $('#app');
    this.hint = document.createElement('p'); this.hint.className = 'walk-hint';
    this.hint.textContent = this.phone ? 'Drag to look, stick to move.' : 'Click to look around, WASD or arrows to walk.';
    this.label = document.createElement('div'); this.label.className = 'walk-label'; this.label.hidden = true;
    app.append(this.hint, this.label);
    $('#readtext').hidden = true;
    if (params.has('debug') || true) {
      this.dbg = document.createElement('div'); this.dbg.className = 'walk-dbg';
      const tone = document.createElement('button'); tone.type = 'button'; tone.className = 'hud__btn'; tone.textContent = 'Test tone';
      tone.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.stopTone) { this.stopTone(); this.stopTone = null; tone.textContent = 'Test tone'; }
        else { Howler.ctx.resume(); this.stopTone = testTone(Howler.ctx, Howler.masterGain); tone.textContent = 'Stop tone'; }
      });
      this.dbgText = document.createElement('span');
      this.dbg.append(tone, this.dbgText);
      app.append(this.dbg);
    }
  }

  motes() {
    const N = 260, pos = new Float32Array(N * 3), seed = new Float32Array(N);
    const boxes = [[1.2, 2.3, 0.9, 2.3, 0.1, 1.8], [7.4, 8.6, 0.9, 2.2, 0.1, 1.6], [3.6, 6.2, 0.5, 2.3, 5.6, 7.9]];
    for (let i = 0; i < N; i++) {
      const b = boxes[i % 3];
      pos.set([b[0] + Math.random() * (b[1] - b[0]), b[2] + Math.random() * (b[3] - b[2]), b[4] + Math.random() * (b[5] - b[4])], i * 3);
      seed[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.moteU = { uTime: this.u.uClock, uProj: this.u.uProj, uCol: { value: new THREE.Color('#FFE9C8') } };
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.moteU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float seed; uniform float uTime, uProj; varying float vA;
        void main(){ vec3 p = position; float t = uTime * (0.05 + seed * 0.04) + seed * 30.0;
          p += vec3(sin(t * 1.3), sin(t * 0.7) * 0.6, cos(t)) * 0.18;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(0.006 * uProj / -mv.z, 1.0, 6.0); vA = (0.25 + 0.5 * fract(seed * 7.0)) * (0.6 + 0.4 * sin(uTime * 0.8 + seed * 40.0)); }`,
      fragmentShader: `uniform vec3 uCol; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(uCol * vA * (1.0 - d * 2.0), 1.0); }`,
    }));
    m.frustumCulled = false; m.renderOrder = 2;
    this.scene.add(m);
  }

  // Gold four-point stars with a soft halo and a short flare line. Bright enough to bloom.
  sparkles() {
    const N = 24;
    this.spk = { pos: new Float32Array(N * 3), t0: new Float32Array(N).fill(-99), size: new Float32Array(N), i: 0, N };
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.spk.pos, 3));
    g.setAttribute('t0', new THREE.BufferAttribute(this.spk.t0, 1));
    g.setAttribute('sz', new THREE.BufferAttribute(this.spk.size, 1));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uClock: this.u.uClock, uProj: this.u.uProj, uCol: { value: new THREE.Color('#C9A24B') } },
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float t0, sz; uniform float uClock, uProj; varying float vK;
        void main(){ float age = uClock - t0; vK = age > 0.0 && age < 0.9 ? sin(3.14159 * age / 0.9) : 0.0;
          vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = vK > 0.0 ? clamp(sz * uProj / -mv.z * (0.7 + 0.3 * vK), 4.0, 140.0) : 0.0; }`,
      fragmentShader: `uniform vec3 uCol; varying float vK;
        void main(){ vec2 p = (gl_PointCoord - 0.5) * 2.0; float r = length(p);
          float star = max(0.0, 1.0 - abs(p.x) * 9.0 - abs(p.y) * 1.1) + max(0.0, 1.0 - abs(p.y) * 9.0 - abs(p.x) * 1.1);
          float halo = exp(-r * r * 9.0) * 0.6; float flare = max(0.0, 1.0 - abs(p.y) * 40.0) * (1.0 - abs(p.x)) * 0.35;
          float a = (star + halo + flare) * vK; if (a < 0.01) discard; gl_FragColor = vec4(uCol * a * 3.0, 1.0); }`,
    }));
    m.frustumCulled = false; m.renderOrder = 3;
    this.spkPts = m; this.scene.add(m);
  }

  sparkle(p, n = 4) {
    const s = this.spk;
    for (let k = 0; k < n; k++) {
      const i = s.i++ % s.N;
      s.pos.set([p.x + (Math.random() - 0.5) * 0.25, p.y + Math.random() * 0.25, p.z + (Math.random() - 0.5) * 0.25], i * 3);
      s.t0[i] = this.clock + k * 0.12; s.size[i] = 0.08 + Math.random() * 0.07;
    }
    const g = this.spkPts.geometry; g.attributes.position.needsUpdate = true; g.attributes.t0.needsUpdate = true; g.attributes.sz.needsUpdate = true;
  }

  tap(x, y) {
    const rc = new THREE.Raycaster(); rc.far = 12;
    rc.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), this.cam);
    const hit = rc.intersectObjects(this.meshes, false)[0];
    if (!hit) return;
    const R = this.u.uRip.value[this.ripI++ % 4]; R.set(hit.point.x, hit.point.y, hit.point.z, this.clock);
    if (hit.object.userData.id) this.sparkle(hit.point, 4);
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.r.setPixelRatio(this.dpr); this.r.setSize(w, h, false);
    this.cam.aspect = w / h; this.cam.fov = w < h ? 72 : 62; this.cam.updateProjectionMatrix();
    this.post.setSize(w, h, this.dpr);
    this.u.uProj.value = (h * this.dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2)));
    this.u.uMaxPx.value = 30 * this.dpr;
  }

  adapt(dt) {
    if (params.get('q') === 'fixed') return;
    this.frames.push(dt); if (this.frames.length < 40) return;
    const avg = this.frames.reduce((a, b) => a + b, 0) / this.frames.length; this.frames.length = 0;
    const floor = 1 / 30, good = 1 / 50;
    if (avg > floor * 1.08) {
      if (this.density > 0.45) this.density = Math.max(0.4, this.density * 0.82);
      else if (this.dpr > 1) { this.dpr = Math.max(1, this.dpr - 0.25); this.resize(); }
    } else if (avg < good && this.density < 1) this.density = Math.min(1, this.density + 0.05);
  }

  highlight() {
    // the nearest object within 3 m that is roughly in view gets a soft pulse and a label
    const fwd = new THREE.Vector3(); this.cam.getWorldDirection(fwd);
    let best = null, bd = 3;
    const c = new THREE.Vector3();
    for (const m of this.meshes) {
      if (!m.userData.id) continue;
      m.geometry.boundingSphere || m.geometry.computeBoundingSphere();
      c.copy(m.geometry.boundingSphere.center).applyMatrix4(m.matrixWorld);
      const d = c.distanceTo(this.cam.position);
      const dir = c.clone().sub(this.cam.position).normalize();
      if (d < bd && dir.dot(fwd) > 0.72) { bd = d; best = m; }
    }
    for (const m of this.meshes) {
      const pm = m.userData.pts?.material; if (!pm || pm === this.mat) continue;
      const goal = m === best ? 1 : 0; pm.uniforms.uPulse.value += (goal - pm.uniforms.uPulse.value) * 0.1;
    }
    if (best) {
      c.copy(best.geometry.boundingSphere.center).applyMatrix4(best.matrixWorld); c.y += best.geometry.boundingSphere.radius * 0.6;
      c.project(this.cam);
      this.label.hidden = false; this.label.textContent = best.userData.id;
      this.label.style.transform = `translate(${((c.x * 0.5 + 0.5) * innerWidth).toFixed(0)}px, ${((-c.y * 0.5 + 0.5) * innerHeight).toFixed(0)}px) translate(-50%, -120%)`;
    } else this.label.hidden = true;
  }

  loop(now) {
    requestAnimationFrame(this.loop);
    if (document.hidden) { this.last = now; return; }
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    this.clock += dt;
    const u = this.u, motion = reduced() ? 0 : 1;
    let energy = 0;
    if (this.react) {
      const m = this.react.update(dt, this.clock);
      energy = m.energy;
      u.uMusic.value.set(m.bass, m.mid, m.treble, m.beat).multiplyScalar(motion);
    }
    this.t += dt * (1 + 0.5 * energy * motion);
    u.uTime.value = this.t; u.uClock.value = this.clock; u.uMotion.value = motion;

    this.walker.update(dt);
    this.ambience();
    this.cam.updateMatrixWorld();
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.cam.quaternion);
    u.uCamVel.value.copy(this.walker.smVel).multiplyScalar(motion); u.uCamRight.value.copy(right); u.uYawVel.value = this.walker.yawVel * motion;

    // practical lights: phones get the three nearest
    const L = this.lights.map((l) => ({ l, d: l.p.distanceTo(this.cam.position) })).sort((a, b) => a.d - b.d).slice(0, this.phone ? 3 : MAX_LIGHTS);
    u.uNL.value = L.length;
    L.forEach(({ l }, i) => { u.uLPos.value[i].set(l.p.x, l.p.y, l.p.z, l.range); u.uLCol.value[i].set(l.col.r, l.col.g, l.col.b, l.zone); });

    u.uDensity.value = this.density;
    u.uSize.value = this.baseSize / Math.sqrt(this.density);
    this.highlight();
    this.post.render(() => this.r.render(this.scene, this.cam), this.clock);
    this.adapt(dt);
    if (this.dbgText && (this.dbgN = (this.dbgN || 0) + 1) % 20 === 0) this.dbgText.textContent = `${Math.round(1 / Math.max(dt, 1e-3))} fps · ${Math.round(this.total * this.density / 1000)}k pts · dpr ${this.dpr}`;
  }
}

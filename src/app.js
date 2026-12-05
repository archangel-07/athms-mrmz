import * as THREE from 'three';
import gsap from 'gsap';
import { Dots } from './gl/dots.js';
import { shared } from './gl/material.js';
import { buildApartment } from './world/apartment.js';
import { buildPrologue } from './world/prologue.js';
import { state, ALL, CHAPTERS, LITTLE } from './lib/state.js';
import * as audio from './audio/audio.js';
import { reduced } from './lib/motion.js';
import { sparkle, lemonNote, reveal } from './lib/fx.js';
import { prologue as BEATS, ui, lemons as LEMON, chapters as CH, little as LT } from './content/copy.js';
import { openTextView } from './ui/textview.js';
import { runChapter, runLittle } from './ui/chapters.js';
import { openLetter } from './ui/letter.js';
import { LEMON_SVG } from './ui/icons.js';
import { lace } from './lib/lace.js';
import * as media from './lib/media.js';

const $ = (s) => document.querySelector(s);
const body = document.body;
const V = new THREE.Vector3();

export function fallback() {
  body.classList.remove('is-night');
  $('#gl').style.display = 'none';
  $('#readtext').hidden = true;
  openTextView({ fallback: true });
}

export async function start() {
  let dots;
  try { dots = new Dots($('#gl')); } catch (e) { console.warn('WebGL unavailable', e); fallback(); return; }
  $('#gl').addEventListener('webglcontextlost', (e) => { e.preventDefault(); fallback(); }, { once: true });

  const app = new App(dots);
  window.__app = app; // handy for testing from the console
  window.__state = state;
  app.begin();
}

class App {
  constructor(dots) {
    this.dots = dots;
    this.u = dots.u;
    this.mode = 'boot';
    this.hubCam = new THREE.PerspectiveCamera(32, 1, 0.5, 200);
    this.proCam = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
    this.build();
    // where the hub camera is: target, angles, distance, view offset (fractions of the screen)
    this.cam = { tx: 0, ty: 2.2, tz: -1, az: 0, el: 0.6, dist: 40, ox: 0, oy: 0 };
    this.pan = 0; this.panGoal = 0;
    this.nudge = { az: 0, el: 0, gaz: 0, gel: 0 };
    this.light = { i: 0, col: new THREE.Color('#FBF3EE') };
    this.portrait = false;
    this.ui();
    this.input();
    addEventListener('resize', () => this.resize());
    this.resize();
    this.last = performance.now();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  build() {
    if (this.apt) this.apt.scene.traverse((o) => o.geometry?.dispose());
    if (this.pro) this.pro.scene.traverse((o) => o.geometry?.dispose());
    this.apt = buildApartment();
    this.pro = buildPrologue();
    this.hubLayer = { scene: this.apt.scene, camera: this.hubCam, overlay: this.apt.overlay };
    this.proLayer = { scene: this.pro.scene, camera: this.proCam };
  }

  begin() {
    const s = state.get();
    $('#readtext').hidden = false;
    if (s.seenPrologue) this.enterHub({ instant: true });
    else this.startPrologue();
  }

  // ---------------------------------------------------------------- layout
  resize() {
    this.dots.resize();
    const w = innerWidth, h = innerHeight;
    this.portrait = w / h < 0.85;
    this.landPhone = h < 500 && w > h;
    for (const c of [this.hubCam, this.proCam]) { c.aspect = w / h; }
    this.hubCam.fov = this.portrait ? 46 : 32;
    this.proCam.fov = this.portrait ? 62 : 45;
    this.hubCam.updateProjectionMatrix(); this.proCam.updateProjectionMatrix();
    this.fitW = this.portrait ? 12 : 35;
    this.panMax = this.portrait ? (31 - this.fitW) / 2 : 0;
  }

  hubView() {
    const c = this.hubCam;
    const tv = Math.tan(THREE.MathUtils.degToRad(c.fov / 2));
    const th = tv * c.aspect;
    const dist = Math.max(this.fitW / (2 * th), (this.portrait ? 10.5 : 21) / (2 * tv));
    return { tx: this.pan, ty: this.portrait ? 3.0 : 2.2, tz: -0.9, az: 0, el: this.portrait ? 0.66 : 0.68, dist, ox: 0, oy: this.portrait ? 0.04 : 0.02 };
  }

  // ---------------------------------------------------------------- loop
  loop(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    requestAnimationFrame(this.loop);
    if (document.hidden) return;
    const t = now / 1000;
    shared.uTime.value = t;
    this.u.uMotion.value = reduced() ? 0 : 1;
    this.apt.moteU.uTime.value = t;

    // hub camera
    if (this.mode === 'hub' || this.mode === 'dawn') {
      this.pan += (this.panGoal - this.pan) * Math.min(1, dt * 6);
      Object.assign(this.cam, this.hubView());
    }
    const n = this.nudge;
    n.az += (n.gaz - n.az) * Math.min(1, dt * 4); n.el += (n.gel - n.el) * Math.min(1, dt * 4);
    const sway = reduced() ? 0 : 1;
    const az = this.cam.az + n.az + Math.sin(t * 0.21) * 0.022 * sway;
    const el = this.cam.el + n.el + Math.sin(t * 0.17 + 1) * 0.012 * sway;
    const c = this.cam, cam = this.hubCam;
    cam.position.set(c.tx + Math.sin(az) * Math.cos(el) * c.dist, c.ty + Math.sin(el) * c.dist, c.tz + Math.cos(az) * Math.cos(el) * c.dist);
    cam.lookAt(c.tx, c.ty, c.tz);
    const w = innerWidth, h = innerHeight;
    if (c.ox || c.oy) cam.setViewOffset(w, h, c.ox * w, c.oy * h, w, h); else cam.clearViewOffset();
    cam.updateMatrixWorld();

    // depth range follows whichever layer is on top
    const onHub = this.u.uMix.value > 0.5 || this.u.uSweepOn.value > 0.5;
    if (onHub) { shared.uNear.value = Math.max(0.5, c.dist - 16); shared.uFar.value = c.dist + 14; } else { shared.uNear.value = 2; shared.uFar.value = 55; }

    this.updateLight(t);
    if (this.mode === 'hub') this.placeSpots(t);
    this.placeBooth();
    if (this.mode === 'prologue') this.placeProLemon();
    this.tick?.(t, dt);
    this.chTick?.(t, dt);
    this.dots.render(this.proLayer, this.hubLayer);
    this.dots.adapt(dt);
  }

  updateLight() {
    const u = this.u, cam = this.hubCam;
    u.uBeamI.value = this.light.i;
    u.uLightCol.value.copy(this.light.col);
    const dpr = this.dots.dpr, h = innerHeight;
    const toPx = (v) => { v.project(cam); return [(v.x * 0.5 + 0.5) * innerWidth * dpr, (v.y * 0.5 + 0.5) * h * dpr]; };
    this.apt.windows.forEach((win, i) => {
      if (i > 2) return;
      const a = toPx(V.set(win.x - 0.4, 6.6, -5.9));
      const b = toPx(V.set(win.x + 3.4, 0, 1.0));
      const e1 = toPx(V.set(win.x - win.w / 2, 5.2, -5.9)), e2 = toPx(V.set(win.x + win.w / 2, 5.2, -5.9));
      u.uBeam.value[i].set(a[0], a[1], b[0], b[1]);
      u.uBeamW.value.setComponent(i, Math.abs(e2[0] - e1[0]) * 0.42);
    });
    this.apt.moteU.uI.value = this.light.i * 0.7;
    this.apt.moteU.uSize.value = 3.2 * this.dots.dpr;
    this.apt.moteU.uCol.value.copy(this.light.col).lerp(new THREE.Color('#C9A24B'), 0.5);
  }

  lightTo(hex, i, dur = 2) {
    const col = new THREE.Color(hex);
    gsap.to(this.light.col, { r: col.r, g: col.g, b: col.b, duration: dur, ease: 'sine.inOut' });
    gsap.to(this.light, { i, duration: dur, ease: 'sine.inOut' });
  }

  // screen position (css px) of an object + local offset
  project(obj, off = [0, 0, 0]) {
    obj.updateMatrixWorld();
    V.set(...off).applyMatrix4(obj.matrixWorld);
    V.project(this.hubCam);
    return { x: (V.x * 0.5 + 0.5) * innerWidth, y: (-V.y * 0.5 + 0.5) * innerHeight, z: V.z };
  }
  worldPos(obj, off = [0, 0, 0]) { obj.updateMatrixWorld(); return new THREE.Vector3(...off).applyMatrix4(obj.matrixWorld); }

  // ---------------------------------------------------------------- input
  input() {
    const cv = this.dots.r.domElement;
    let d = null;
    cv.addEventListener('pointerdown', (e) => {
      d = { x: e.clientX, y: e.clientY, pan: this.panGoal, gaz: this.nudge.gaz, gel: this.nudge.gel, moved: false, id: e.pointerId };
      cv.setPointerCapture?.(e.pointerId);
    });
    cv.addEventListener('pointermove', (e) => {
      if (d && d.id === e.pointerId) {
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (Math.hypot(dx, dy) > 6) d.moved = true;
        if (this.mode === 'hub' && d.moved) {
          if (this.portrait) this.panGoal = THREE.MathUtils.clamp(d.pan - dx / innerWidth * this.fitW * 1.1, -this.panMax, this.panMax);
          else this.nudge.gaz = THREE.MathUtils.clamp(d.gaz - dx * 0.0012, -0.1, 0.1);
          this.nudge.gel = THREE.MathUtils.clamp(d.gel + dy * 0.0008, -0.05, 0.06);
          this.hint?.(null);
        }
      } else if (e.pointerType === 'mouse' && this.mode === 'hub') {
        this.nudge.gaz = ((e.clientX / innerWidth) - 0.5) * -0.09;
        this.nudge.gel = ((e.clientY / innerHeight) - 0.5) * 0.04;
      }
    });
    const up = (e) => {
      if (!d || d.id !== e.pointerId) return;
      if (!d.moved) { this.dots.ripple(e.clientX, e.clientY, 0.9); this.onTap?.(e); }
      if (this.portrait) this.nudge.gel = 0;
      d = null;
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', () => { d = null; });
    addEventListener('keydown', (e) => {
      if (this.mode !== 'hub' || !this.portrait) return;
      if (e.key === 'ArrowLeft') this.panGoal = Math.max(-this.panMax, this.panGoal - 3);
      if (e.key === 'ArrowRight') this.panGoal = Math.min(this.panMax, this.panGoal + 3);
    });
  }

  // ---------------------------------------------------------------- ui shell
  ui() {
    const app = $('#app');
    // the real photobooth strips, mapped onto the board (true color, never dots)
    this.booth = document.createElement('div'); this.booth.className = 'booth'; this.booth.setAttribute('aria-hidden', 'true');
    this.boothImgs = this.apt.objs.cork.userData.strips.map((s) => {
      const img = document.createElement('img'); img.alt = ''; img.decoding = 'async';
      img.style.width = '100px'; img.style.height = `${(100 * s.userData.h / s.userData.w).toFixed(1)}px`; img.style.visibility = 'hidden';
      media.url(s.userData.key).then((u) => { img.src = u; img.style.visibility = ''; }).catch(() => {});
      this.booth.append(img); return img;
    });
    app.prepend(this.booth);
    // medallions
    const medals = document.createElement('nav');
    medals.className = 'medals'; medals.hidden = true; medals.setAttribute('aria-label', ui.medalsLabel);
    const list = document.createElement('ol'); list.style.cssText = 'display:contents;list-style:none;margin:0;padding:0';
    this.medalEls = {};
    ALL.forEach((id, i) => {
      if (i === CHAPTERS.length) { const sep = document.createElement('li'); sep.className = 'medals__sep'; sep.setAttribute('aria-hidden', 'true'); list.append(sep); }
      const li = document.createElement('li'); li.style.display = 'contents';
      const svg = medalSVG(); svg.classList.add('medal'); li.append(svg);
      const name = CH[id]?.title || LT[id]?.title;
      svg.setAttribute('role', 'img');
      this.medalEls[id] = { svg, name };
      list.append(li);
    });
    medals.append(list);
    const count = document.createElement('span'); count.className = 'medals__count'; medals.append(count);
    app.append(medals);
    this.medals = medals; this.medalCount = count;

    // hotspots
    const spots = document.createElement('div'); spots.className = 'hotspots'; spots.hidden = true;
    app.append(spots);
    this.spotsEl = spots;
    this.spotBtns = {};
    for (const [id, s] of Object.entries(this.apt.spots)) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'spot is-new'; b.dataset.id = id;
      b.innerHTML = `<span class="spot__tip">${s.tip}</span>`;
      b.setAttribute('aria-label', s.label);
      b.addEventListener('click', () => this.openSpot(id, b));
      spots.append(b);
      this.spotBtns[id] = b;
    }
    const lb = document.createElement('button');
    lb.type = 'button'; lb.className = 'spot spot--lemon'; lb.setAttribute('aria-label', ui.lemonLabel);
    lb.addEventListener('click', () => { const r = lb.getBoundingClientRect(); this.lemon('hub', r.left + 22, r.top + 22); });
    spots.append(lb);
    this.lemonBtn = lb;

    // hint line
    const hint = document.createElement('p'); hint.className = 'hint is-hidden'; hint.setAttribute('aria-live', 'polite');
    app.append(hint);
    let ht = null;
    this.hint = (text, ms = 5200) => {
      clearTimeout(ht);
      if (!text) { hint.classList.add('is-hidden'); return; }
      hint.textContent = text; hint.classList.remove('is-hidden');
      if (ms) ht = setTimeout(() => hint.classList.add('is-hidden'), ms);
    };

    // read as text
    $('#readtext').addEventListener('click', () => {
      const prev = document.activeElement;
      openTextView({ onClose: () => prev?.focus?.() });
    });

    state.on(() => this.refresh());
    this.refresh();
  }

  refresh() {
    const s = state.get();
    let n = 0;
    for (const id of ALL) {
      const done = s.done.includes(id); if (done) n++;
      const m = this.medalEls[id];
      m.svg.classList.toggle('is-done', done);
      m.svg.setAttribute('aria-label', `${m.name}: ${done ? 'opened' : 'not yet'}`);
    }
    this.medalCount.textContent = `${n}/10`;
    for (const [id, b] of Object.entries(this.spotBtns)) {
      const done = id === 'c7' ? false : s.done.includes(id);
      const locked = id === 'c7' && !state.mirrorOpen();
      b.classList.toggle('is-done', done);
      b.classList.toggle('is-new', !done && !locked);
      b.classList.toggle('is-locked', locked);
      b.setAttribute('aria-label', `${this.apt.spots[id].label}${locked ? ' (locked for now)' : done ? ' (opened)' : ''}`);
    }
    this.lemonBtn.hidden = state.hasLemon('hub');
    // pulse unseen objects in the dots themselves
    this.pulseIds = Object.keys(this.spotBtns).filter((id) => !s.done.includes(id) && (id !== 'c7' || state.mirrorOpen()));
  }

  placeBooth() {
    if (!this.booth) return;
    const show = this.mode !== 'prologue' && this.mode !== 'boot' && (this.u.uMix.value > 0.5 && this.u.uSweepOn.value < 0.5);
    const op = show ? Math.max(0, 1 - this.u.uStyleB.value * 1.6) * (1 - this.u.uScatterB.value) : 0;
    this.booth.style.opacity = op.toFixed(2);
    if (op <= 0) return;
    const v = new THREE.Vector3(), w = innerWidth, h = innerHeight, cam = this.hubCam;
    const P = (o, x, y) => { v.set(x, y, 0); o.localToWorld(v); v.project(cam); return [(v.x * 0.5 + 0.5) * w, (-v.y * 0.5 + 0.5) * h]; };
    this.apt.objs.cork.userData.strips.forEach((s, i) => {
      const { w: sw, h: sh } = s.userData, z = 0.015;
      const tl = P(s, -sw / 2, -0.02), tr = P(s, sw / 2, -0.02), bl = P(s, -sw / 2, -sh - 0.02);
      const W = 100, H = 100 * sh / sw;
      const img = this.boothImgs[i];
      img.style.transform = `matrix(${((tr[0] - tl[0]) / W).toFixed(4)},${((tr[1] - tl[1]) / W).toFixed(4)},${((bl[0] - tl[0]) / H).toFixed(4)},${((bl[1] - tl[1]) / H).toFixed(4)},${tl[0].toFixed(1)},${tl[1].toFixed(1)})`;
      void z;
    });
  }

  placeSpots(t) {
    const pulse = reduced() ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.4);
    for (const [id, b] of Object.entries(this.spotBtns)) {
      const s = this.apt.spots[id];
      const obj = this.apt.objs[s.obj];
      const p = this.project(obj, s.off);
      const off = p.x < -30 || p.x > innerWidth + 30 || p.z > 1;
      b.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      b.style.visibility = off ? 'hidden' : '';
      // dots pulse on unseen objects
      const on = this.pulseIds.includes(id);
      obj.traverse((o) => { if (o.material?.uniforms?.uPulse) o.material.uniforms.uPulse.value = on ? pulse * 0.5 : 0; });
    }
    const lp = this.project(this.apt.objs.lemon);
    this.lemonBtn.style.transform = `translate(${lp.x.toFixed(1)}px, ${lp.y.toFixed(1)}px)`;
    this.lemonBtn.style.visibility = lp.x < -30 || lp.x > innerWidth + 30 ? 'hidden' : '';
  }

  // ---------------------------------------------------------------- prologue
  startPrologue({ fromReset = false } = {}) {
    this.mode = 'prologue';
    body.classList.add('is-night');
    const u = this.u;
    u.uStyleA.value = 1; u.uStyleB.value = 0; u.uMix.value = 0; u.uSweepOn.value = 0; u.uScatterB.value = 0; u.uDimB.value = 1;
    this.light.i = 0;
    this.medals.hidden = true; this.spotsEl.hidden = true;
    audio.mood('night');
    audio.playSong('prologue');
    const P = this.pro, cam = this.proCam;
    const camS = { x: 0, y: 4.4, z: 13.5, ly: 3.1 };
    this.tick = () => { cam.position.set(camS.x, camS.y, camS.z); cam.lookAt(0, camS.ly, -4); };
    // the hallway forms from scattered dots
    u.uScatterA.value = 1;
    gsap.to(u.uScatterA, { value: 0, duration: reduced() ? 0.6 : 2.6, ease: 'power2.inOut', delay: fromReset ? 0.2 : 0.3 });
    P.him.userData.mats.concat(P.her.userData.mats).forEach((m) => { m.uniforms.uOpacity.value = 0; });
    gsap.to(P.him.userData.mats.concat(P.her.userData.mats).map((m) => m.uniforms.uOpacity), { value: 1, duration: 1.6, delay: 1.4, ease: 'sine.inOut' });

    // beats UI
    const wrap = document.createElement('section'); wrap.className = 'beats'; wrap.setAttribute('aria-label', 'The night we met');
    const box = document.createElement('div'); box.className = 'beats__box';
    const txt = document.createElement('p'); txt.className = 'beats__text'; txt.setAttribute('aria-live', 'polite');
    box.append(txt);
    const next = document.createElement('button'); next.type = 'button'; next.className = 'btn btn--ghost beats__next'; next.textContent = ui.next;
    wrap.append(box, next);
    const zone = document.createElement('button'); zone.type = 'button'; zone.className = 'tapzone'; zone.tabIndex = -1; zone.setAttribute('aria-hidden', 'true');
    const lem = document.createElement('button'); lem.type = 'button'; lem.className = 'lemon'; lem.innerHTML = LEMON_SVG; lem.setAttribute('aria-label', ui.lemonLabel);
    lem.style.cssText = 'position:fixed;z-index:21;left:0;top:0';
    lem.hidden = state.hasLemon('prologue');
    lem.addEventListener('click', (e) => { e.stopPropagation(); const r = lem.getBoundingClientRect(); this.lemon('prologue', r.left + 22, r.top + 22); lem.hidden = true; });
    $('#app').append(zone, wrap, lem);
    this.proLemon = lem;

    let i = -1, busy = false;
    const beatAnims = [
      () => {},
      () => { // she leans against him
        gsap.to(P.her.userData.body.rotation, { z: -0.22, duration: 1.4, ease: 'sine.inOut' });
        gsap.to(P.her.position, { x: -0.15, duration: 1.4, ease: 'sine.inOut' });
        gsap.to(camS, { z: 11.5, y: 4.1, duration: 2.2, ease: 'sine.inOut' });
      },
      () => { // turns around, looks up
        gsap.to(P.her.userData.body.rotation, { z: 0, duration: 0.9, ease: 'sine.inOut' });
        gsap.to(P.her.position, { x: -0.6, z: 0.6, duration: 1.1, ease: 'sine.inOut' });
        gsap.to(P.her.rotation, { y: -0.55, duration: 1.4, ease: 'power2.inOut' });
        gsap.to(P.her.userData.head.rotation, { x: -0.4, duration: 1.2, delay: 0.6, ease: 'sine.out' });
        gsap.to(P.him.rotation, { y: -0.6, duration: 1.4, delay: 0.3, ease: 'sine.inOut' });
        gsap.to(camS, { z: 9.5, y: 3.9, x: 0.4, duration: 2.4, ease: 'sine.inOut' });
      },
      () => { // smile back
        gsap.to(P.him.userData.head.rotation, { x: 0.18, duration: 1, ease: 'sine.inOut' });
        for (const m of [P.him.userData.mats[1], P.her.userData.mats[1]]) gsap.to(m.uniforms.uGlow, { value: 0.18, duration: 1.6, ease: 'sine.inOut' });
        gsap.to(camS, { z: 8.2, y: 3.8, duration: 3, ease: 'sine.inOut' });
        this.dots.ripple(innerWidth / 2, innerHeight * 0.42, 0.6);
      },
    ];
    const step = () => {
      if (busy) return;
      i++;
      audio.play('tap');
      if (i >= BEATS.length) { busy = true; cleanup(); this.dawn(); return; }
      busy = true; setTimeout(() => { busy = false; }, 650);
      if (i === 0) { box.classList.add('is-on'); lace(box, { dur: 900 }); }
      reveal(txt, BEATS[i], { chunk: 3, gap: 0.2 });
      beatAnims[i]();
      next.textContent = ui.next;
    };
    const cleanup = () => {
      gsap.to([wrap, lem], { opacity: 0, duration: 0.5, onComplete: () => { wrap.remove(); lem.remove(); } });
      zone.remove();
    };
    next.addEventListener('click', step);
    zone.addEventListener('click', (e) => { this.dots.ripple(e.clientX, e.clientY, 0.7); step(); });
    gsap.delayedCall(fromReset ? 1.2 : 1.8, () => { step(); next.focus({ preventScroll: true }); });
  }

  placeProLemon() {
    if (!this.proLemon || this.proLemon.hidden) return;
    const v = new THREE.Vector3(2.6, 1.0, -9).project(this.proCam);
    this.proLemon.style.transform = `translate(${((v.x * 0.5 + 0.5) * innerWidth - 22).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * innerHeight - 22).toFixed(1)}px)`;
  }

  dawn() {
    this.mode = 'dawn';
    const u = this.u;
    audio.play('whoosh');
    audio.mood('day');
    this.lightTo('#E9A8B8', 0.9, 1.2);
    const done = () => {
      u.uSweepOn.value = 0; u.uMix.value = 1;
      this.lightTo('#FBF3EE', 0.75, 2.5);
      this.enterHub({});
    };
    gsap.delayedCall(1.2, () => body.classList.remove('is-night'));
    if (reduced()) {
      gsap.to(u.uMix, { value: 1, duration: 1.2, ease: 'sine.inOut', onComplete: done });
      return;
    }
    u.uSweepOn.value = 1; u.uSweep.value = -0.15;
    gsap.to(u.uSweep, { value: 1.2, duration: 3, ease: 'sine.inOut', onComplete: done });
  }

  // ---------------------------------------------------------------- hub
  enterHub({ instant = false }) {
    dispatchEvent(new Event('ofy:hub'));
    state.set('seenPrologue', true);
    const u = this.u;
    u.uMix.value = 1; u.uSweepOn.value = 0; u.uStyleB.value = 0; u.uScatterB.value = 0; u.uDimB.value = 1;
    body.classList.remove('is-night');
    if (instant) { this.light.i = 0.75; this.light.col.set('#FBF3EE'); audio.mood('day'); }
    this.tick = null;
    this.mode = 'hub';
    this.medals.hidden = false;
    this.spotsEl.hidden = false;
    if (this.portrait && !instant && !reduced()) {
      this.panGoal = -this.panMax; this.pan = -this.panMax;
      gsap.to(this, { panGoal: this.panMax * 0.6, duration: 2.6, ease: 'sine.inOut', delay: 0.4 });
      gsap.to(this, { panGoal: 0, duration: 1.8, ease: 'sine.inOut', delay: 3.0 });
    }
    if (!state.get().done.length) gsap.delayedCall(instant ? 0.6 : 2.6, () => this.hint(this.portrait ? ui.hubHintPan : ui.hubHint, 7000));
    this.checkMirror(false);
  }

  checkMirror(announce = true) {
    const open = state.mirrorOpen();
    const lm = this.apt.objs.mirror.userData.lightMat.uniforms.uGlow;
    if (open && !this.mirrorShimmer) {
      this.mirrorShimmer = gsap.to(lm, { value: 0.25, duration: 1.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });
      if (announce) {
        audio.play('chime', { delay: 0.6 });
        this.hint(ui.mirrorOpen, 5000);
        const p = this.project(this.apt.objs.mirror, [0, 2, 0]);
        this.dots.ripple(p.x, p.y, 1.2);
      }
    }
  }

  async openSpot(id, btn) {
    if (this.mode !== 'hub') return;
    const spot = this.apt.spots[id];
    if (id === 'c7' && !state.mirrorOpen()) {
      audio.play('locked');
      this.hint(ui.mirrorLocked, 3600);
      const r = btn.getBoundingClientRect(); this.dots.ripple(r.left + r.width / 2, r.top + r.height / 2, 0.5);
      return;
    }
    this.mode = 'chapter';
    this.hint(null);
    audio.play('tap');
    const r = btn.getBoundingClientRect();
    this.dots.ripple(r.left + r.width / 2, r.top + r.height / 2, 1.1);
    this.spotsEl.hidden = true;
    const isLittle = LITTLE.includes(id);
    const from = { ...this.cam };
    await this.glideTo(this.chapterView(spot, isLittle), isLittle ? 1.0 : 1.2);
    const ctx = this.ctx();
    if (isLittle) await runLittle(id, ctx); else await runChapter(id, ctx);
    const first = id !== 'c7' && state.markDone(id);
    if (id === 'c7') { state.markDone('c7'); this.toLetter(); return; }
    await this.glideTo({ ...this.hubView() }, 0.85, from);
    this.mode = 'hub';
    this.spotsEl.hidden = false;
    btn.focus({ preventScroll: true });
    if (first) {
      audio.play('complete');
      const m = this.medalEls[id].svg.getBoundingClientRect();
      sparkle(m.left + m.width / 2, m.top + m.height / 2, 5, 30);
      if (state.mirrorOpen()) setTimeout(() => this.checkMirror(true), 700);
    }
  }

  chapterView(spot, little) {
    const obj = this.apt.objs[spot.obj];
    const v = spot.view;
    const p = this.worldPos(obj, v.look || spot.off);
    const k = this.portrait ? 1.45 : this.landPhone ? 1.15 : 1;
    const ox = this.portrait ? 0 : this.landPhone ? 0.22 : (innerWidth >= 900 ? (little ? 0 : 0.17) : 0);
    const oy = this.portrait ? (little ? 0.16 : 0.26) : (innerWidth >= 900 ? (little ? 0.12 : 0) : (little ? 0.14 : 0.24));
    return { tx: p.x, ty: p.y, tz: p.z, az: v.az, el: v.el, dist: v.dist * k, ox, oy };
  }

  glideTo(to, dur, fromState) {
    return new Promise((res) => {
      if (fromState) Object.assign(this.cam, { ...this.cam });
      this.nudge.gaz = 0; this.nudge.gel = 0;
      if (reduced()) {
        gsap.to(this.u, { duration: 0 });
        const fade = gsap.timeline({ onComplete: res });
        fade.to(this.u.uScatterB, { value: 0.5, duration: 0.25 }).add(() => Object.assign(this.cam, to)).to(this.u.uScatterB, { value: 0, duration: 0.35 });
        return;
      }
      gsap.to(this.cam, { ...to, duration: dur, ease: 'power2.inOut', onComplete: res });
      // dots loosen and re-form on the way
      gsap.timeline().to(this.u.uScatterB, { value: 0.32, duration: dur * 0.45, ease: 'sine.in' }).to(this.u.uScatterB, { value: 0, duration: dur * 0.55, ease: 'sine.out' });
    });
  }

  ctx() {
    return {
      app: this, objs: this.apt.objs, apt: this.apt, dots: this.dots, u: this.u,
      project: (o, off) => this.project(o, off), lemon: (id, x, y) => this.lemon(id, x, y),
      setTick: (fn) => { this.chTick = fn; },
    };
  }

  lemon(id, x, y) {
    if (!state.addLemon(id)) return;
    audio.play('pluck');
    sparkle(x, y, 5, 34);
    this.dots.ripple(x, y, 0.8);
    const all = LEMON.ids.every((l) => state.hasLemon(l));
    lemonNote(all ? `${LEMON.found} ${LEMON.all}` : LEMON.found);
    this.refresh();
  }

  // ---------------------------------------------------------------- letter + reset
  async toLetter() {
    dispatchEvent(new Event('ofy:leave-hub'));
    this.mode = 'letter';
    state.set('letter', true);
    this.medals.hidden = true; this.spotsEl.hidden = true;
    const u = this.u;
    audio.stopSong();
    audio.mood('letter');
    audio.play('page', { delay: 0.5 });
    audio.playSong('letter');
    this.lightTo('#BC96E6', 0.5, 2.5);
    body.classList.add('is-night');
    const hv = this.hubView();
    gsap.to(this.cam, { ...hv, el: 0.75, dist: hv.dist * 1.25, duration: 4, ease: 'sine.inOut' });
    gsap.to(u.uStyleB, { value: 1, duration: reduced() ? 1 : 2.8, ease: 'sine.inOut' });
    gsap.to(u.uScatterB, { value: 0.18, duration: 3, ease: 'sine.inOut' });
    gsap.to(u.uDimB, { value: 0.42, duration: 3, ease: 'sine.inOut' });
    await new Promise((r) => setTimeout(r, reduced() ? 900 : 2200));
    const yesBtn = await openLetter();
    // reset: sparkle, dots burst, back to the start with sound still on
    const r = yesBtn.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    audio.play('sparkle'); audio.play('burst', { delay: 0.05 });
    sparkle(cx, cy, 14, 120);
    for (let k = 0; k < 4; k++) setTimeout(() => this.dots.ripple(cx, cy, 1.6 - k * 0.25), k * 160);
    gsap.to(u.uScatterB, { value: 1, duration: 1.1, ease: 'power2.in' });
    gsap.to(this.light, { i: 0, duration: 1 });
    await new Promise((res) => setTimeout(res, 1300));
    document.querySelector('.letter')?.remove();
    audio.stopSong();
    state.reset();
    this.mirrorShimmer?.kill(); this.mirrorShimmer = null;
    this.build();
    this.refresh();
    this.pan = this.panGoal = 0;
    this.startPrologue({ fromReset: true });
  }
}

function medalSVG() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  let inner = '';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    inner += `<circle class="ring" cx="${(10 + Math.cos(a) * 7.6).toFixed(2)}" cy="${(10 + Math.sin(a) * 7.6).toFixed(2)}" r="${i % 2 ? 0.9 : 1.3}"/>`;
  }
  inner += '<circle class="core" cx="10" cy="10" r="4"/>';
  svg.innerHTML = inner;
  return svg;
}

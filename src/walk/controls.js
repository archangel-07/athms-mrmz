// Walking: WASD / arrows + mouse look (pointer lock, or drag if refused) on
// desktop; a floating joystick bottom-left + drag-to-look on touch. Collision is
// a 2D circle against wall segments and furniture footprints, sliding along them.
import * as THREE from 'three';

const R = 0.24; // body radius
const SPEED = 1.6;

export class Walker {
  constructor(camera, dom, colliders, { x = 1.65, z = 7.35, yaw = -0.55 } = {}) {
    this.cam = camera; this.dom = dom; this.col = colliders;
    this.pos = new THREE.Vector2(x, z); this.yaw = yaw; this.pitch = -0.04;
    this.eye = 1.6; this.bob = 0; this.enabled = true; this.reduced = false;
    this.keys = new Set(); this.joy = null; this.look = null;
    this.vel = new THREE.Vector3(); this.smVel = new THREE.Vector3(); this.yawVel = 0; this.lastYaw = yaw; this.pitchVel = 0; this.lastPitch = -0.04;
    this.moved = false; this.onFirstMove = null; this.onTap = null; this.onStep = null; this.speed = 0; this.foot = 0;
    this.locked = false; this.lockRefused = false; this.touchUI = false;
    // settings: look sensitivity, drag direction, walk speed, the key that toggles the mouse lock
    this.sens = 1; this.invert = false; this.speedK = 1; this.lockKey = 'AltLeft';
    this.byUs = false; this.onEscUnlock = null; this.onLock = null; this.dragging = false;
    this.joyEl = document.createElement('div'); this.joyEl.className = 'joy'; this.joyEl.innerHTML = '<span class="joy__knob"></span>'; this.joyEl.hidden = true;
    document.getElementById('app').append(this.joyEl);
    this.bind();
  }

  bind() {
    const d = this.dom;
    addEventListener('keydown', (e) => {
      if (!this.enabled || e.target.closest?.('input,textarea,[role=dialog]')) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { this.keys.add(k); if (k.startsWith('arrow')) e.preventDefault(); }
    });
    // the lock key (Left Alt by default) toggles the mouse lock: leaving is ours to do,
    // so there is no cooldown; the browser menu never gets the Alt
    addEventListener('keydown', (e) => {
      if (e.code !== this.lockKey) return;
      e.preventDefault();
      if (e.repeat || !this.enabled || this.touchUI) return;
      this.toggleLock();
    });
    addEventListener('keyup', (e) => { if (e.code === this.lockKey) e.preventDefault(); this.keys.delete(e.key.toLowerCase()); });
    addEventListener('blur', () => this.keys.clear());
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === d;
      if (this.locked) { this.lockRefused = false; this.onLock?.(true); }
      else if (was) { this.onLock?.(false); if (!this.byUs) this.onEscUnlock?.(); }
      this.byUs = false;
    });
    // a refused lock (right after Esc the browser says no): one quiet retry a little later
    document.addEventListener('pointerlockerror', () => {
      if (this.retried) { this.lockRefused = true; return; }
      this.retried = true;
      setTimeout(() => { if (this.enabled && !this.locked) this.lock(); }, 1300);
    });
    d.addEventListener('mousemove', (e) => {
      if (!this.locked || !this.enabled) return;
      this.turn(-e.movementX * 0.0022 * this.sens, -e.movementY * 0.0022 * this.sens);
    });
    // the visible base (and a ring around it, 1.5x its size) grabs the thumb straight away,
    // without moving: the stick is where she sees it. Anywhere else on the lower left the
    // base floats to the thumb as before.
    this.joyEl.addEventListener('pointerdown', (e) => {
      if (!this.enabled || this.joy || document.body.classList.contains('is-modal')) return;
      e.preventDefault(); e.stopPropagation();
      const b = this.joyEl.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
      this.joy = { id: e.pointerId, x: cx, y: cy, dx: 0, dy: 0 };
      this.joyEl.classList.remove('joy--rest'); this.joyEl.style.transform = `translate(${cx - 60}px, ${cy - 60}px)`;
      this.joyEl.setPointerCapture?.(e.pointerId);
      this.moveJoy(e);
    });
    d.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      const touch = e.pointerType !== 'mouse';
      if (touch && !this.joy && e.clientX < innerWidth * 0.5 && e.clientY > innerHeight * 0.45) {
        this.joy = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
        this.joyEl.hidden = false; this.joyEl.classList.remove('joy--rest'); this.joyEl.style.transform = `translate(${e.clientX - 60}px, ${e.clientY - 60}px)`;
        this.setKnob(0, 0);
      } else if (!this.look) {
        this.look = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false };
      }
      d.setPointerCapture?.(e.pointerId);
    });
    // moves and lifts are heard on the window, so a captured base and the canvas both report
    addEventListener('pointermove', (e) => {
      if (this.joy && e.pointerId === this.joy.id) this.moveJoy(e);
      else if (this.look && e.pointerId === this.look.id) {
        const dx = e.clientX - this.look.x, dy = e.clientY - this.look.y;
        this.look.x = e.clientX; this.look.y = e.clientY;
        if (Math.hypot(e.clientX - this.look.sx, e.clientY - this.look.sy) > 8) this.look.moved = true;
        // dragging turns the view toward the drag (right turns right, up looks up); a setting flips it
        if (this.look.moved && !(this.locked)) { const k = (e.pointerType === 'mouse' ? 0.004 : 0.006) * this.sens * (this.invert ? -1 : 1); this.turn(-dx * k, -dy * k); this.dragging = true; }
      }
    });
    const up = (e) => {
      if (this.joy && e.pointerId === this.joy.id) { this.joy = null; this.joyEl.hidden = true; }
      else if (this.look && e.pointerId === this.look.id) {
        const tap = !this.look.moved && performance.now() - this.look.t < 500;
        this.look = null; this.dragging = false;
        if (tap) {
          if (this.locked) this.onTap?.(innerWidth / 2, innerHeight / 2, e);
          else {
            this.onTap?.(e.clientX, e.clientY, e);
            // desktop: a click also captures the mouse for looking around
            if (e.pointerType === 'mouse' && this.enabled) { this.retried = false; this.lock(); }
          }
        }
      }
    };
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  }

  moveJoy(e) {
    let dx = e.clientX - this.joy.x, dy = e.clientY - this.joy.y; const L = Math.hypot(dx, dy);
    if (L > 60) { dx *= 60 / L; dy *= 60 / L; }
    this.joy.dx = dx / 60; this.joy.dy = dy / 60; this.setKnob(dx, dy);
  }

  lock() {
    const d = this.dom; if (!d.requestPointerLock || this.locked) return;
    try { const p = d.requestPointerLock(); p?.catch?.(() => {}); } catch { /* refused */ }
  }
  unlock() { if (document.pointerLockElement) { this.byUs = true; document.exitPointerLock(); } }
  toggleLock() { if (this.locked) this.unlock(); else { this.retried = false; this.lock(); } }

  setKnob(dx, dy) { this.joyEl.firstChild.style.transform = `translate(${dx}px, ${dy}px)`; }
  turn(dyaw, dpitch) { this.yaw += dyaw; this.pitch = THREE.MathUtils.clamp(this.pitch + dpitch, -1.1, 1.1); }
  release() { this.unlock(); this.keys.clear(); this.joy = null; this.joyEl.hidden = true; this.look = null; }

  input() {
    let f = 0, s = 0;
    const k = this.keys;
    if (k.has('w') || k.has('arrowup')) f += 1;
    if (k.has('s') || k.has('arrowdown')) f -= 1;
    if (k.has('a')) s -= 1;
    if (k.has('d')) s += 1;
    if (k.has('arrowleft')) this.yaw += 0.03;
    if (k.has('arrowright')) this.yaw -= 0.03;
    if (this.joy) { f += -this.joy.dy; s += this.joy.dx; }
    const L = Math.hypot(f, s); if (L > 1) { f /= L; s /= L; }
    return [f, s];
  }

  collide(p) {
    for (let it = 0; it < 3; it++) {
      for (const [x0, z0, x1, z1] of this.col.segs) this.push(p, x0, z0, x1, z1, R + 0.06);
      for (const [x0, z0, x1, z1] of this.col.boxes) {
        const cx = Math.max(x0, Math.min(p.x, x1)), cz = Math.max(z0, Math.min(p.y, z1));
        const dx = p.x - cx, dz = p.y - cz, d = Math.hypot(dx, dz);
        if (d < R) {
          if (d > 1e-5) { p.x = cx + dx / d * R; p.y = cz + dz / d * R; }
          else { // inside: push out along the shortest side
            const o = [p.x - x0, x1 - p.x, p.y - z0, z1 - p.y], i = o.indexOf(Math.min(...o));
            if (i === 0) p.x = x0 - R; else if (i === 1) p.x = x1 + R; else if (i === 2) p.y = z0 - R; else p.y = z1 + R;
          }
        }
      }
    }
    p.x = Math.max(0.3, Math.min(9.3, p.x)); p.y = Math.max(0.3, Math.min(7.7, p.y));
  }

  push(p, x0, z0, x1, z1, r) {
    const dx = x1 - x0, dz = z1 - z0, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((p.x - x0) * dx + (p.y - z0) * dz) / L2));
    const cx = x0 + dx * t, cz = z0 + dz * t, ex = p.x - cx, ez = p.y - cz, d = Math.hypot(ex, ez);
    if (d < r && d > 1e-6) { p.x = cx + ex / d * r; p.y = cz + ez / d * r; }
  }

  // on touch the stick rests, faded, bottom-left while she can walk, so she can see where it is
  rest() {
    if (this.joy) return;
    const show = this.touchUI && this.enabled && !document.body.classList.contains('is-modal');
    if (show === (!this.joyEl.hidden && this.joyEl.classList.contains('joy--rest'))) return;
    this.joyEl.hidden = !show; this.joyEl.classList.toggle('joy--rest', show);
    if (show) { this.joyEl.style.transform = ''; this.setKnob(0, 0); }
  }

  update(dt) {
    const before = this.pos.clone();
    if (document.body.classList.contains('is-modal')) { this.keys.clear(); this.joy = null; this.joyEl.hidden = true; this.look = null; }
    this.rest();
    if (this.enabled && !document.body.classList.contains('is-modal')) {
      const [f, s] = this.input();
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      const sp = SPEED * this.speedK;
      const want = new THREE.Vector2((fx * f + rx * s) * sp, (fz * f + rz * s) * sp);
      const p = this.pos.clone().addScaledVector(want, dt);
      this.collide(p);
      this.pos.copy(p);
      if (!this.moved && want.lengthSq() > 0.01) { this.moved = true; this.onFirstMove?.(); }
    }
    const v = this.pos.clone().sub(before).divideScalar(Math.max(dt, 1e-3));
    this.speed = v.length();
    this.vel.set(v.x, 0, v.y);
    this.smVel.lerp(this.vel, Math.min(1, dt * 4));
    const yv = (this.yaw - this.lastYaw) / Math.max(dt, 1e-3); this.lastYaw = this.yaw;
    this.yawVel += (yv - this.yawVel) * Math.min(1, dt * 5);
    const pv = (this.pitch - this.lastPitch) / Math.max(dt, 1e-3); this.lastPitch = this.pitch;
    this.pitchVel += (pv - this.pitchVel) * Math.min(1, dt * 5);
    // one dip of the head per step (about 2.2 steps a second at full pace);
    // the foot lands at the bottom of each dip
    if (this.speed > 0.2) {
      const before = Math.floor(this.bob / Math.PI);
      this.bob += dt * this.speed * 4.4;
      if (Math.floor(this.bob / Math.PI) !== before) { this.foot ^= 1; this.onStep?.(this.foot, Math.min(1, this.speed / SPEED)); }
    }
    const bobY = this.reduced ? 0 : (Math.abs(Math.sin(this.bob)) - 0.64) * 0.026 * Math.min(1, this.speed / SPEED);
    this.cam.position.set(this.pos.x, this.eye + bobY, this.pos.y);
    this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}

// What happens inside each object. Every chapter: camera is already there,
// a sheet slides up with a few words and photos, the object does its thing,
// and the promise resolves when she heads back to the apartment.
import * as THREE from 'three';
import gsap from 'gsap';
import { chapters as CH, little as LT, ui } from '../content/copy.js';
import * as audio from '../audio/audio.js';
import { reveal, resolvePhoto, sparkle } from '../lib/fx.js';
import { lace } from '../lib/lace.js';
import { reduced } from '../lib/motion.js';
import { photo, video, lightbox } from './photos.js';
import { dotMat, HUE } from '../gl/material.js';
import { state } from '../lib/state.js';
import { LEMON_SVG } from './icons.js';
import * as media from '../lib/media.js';

const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
const D = (s) => (reduced() ? Math.min(s, 0.35) : s);

// where the lemon hides in each chapter card
const LEMON_SPOT = {
  c1: 'right:8px;top:8px', c2: 'left:46%;bottom:6px', c3: 'right:10px;top:46%', c4: 'left:8px;bottom:8px',
  c5: 'right:48px;top:6px', c6: 'left:6px;top:36%', c7: 'right:8px;bottom:62px',
};

// ---------------------------------------------------------------- sheet
function makeSheet(id, { action = ui.back } = {}) {
  const c = CH[id];
  const el = document.createElement('section');
  el.className = 'sheet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-labelledby', 'sheet-title');
  el.innerHTML = `
    <p class="sheet__num">Chapter ${c.n}</p>
    <h2 class="sheet__title" id="sheet-title" tabindex="-1">${c.title}</h2>
    <p class="sheet__body"></p>
    <div class="sheet__extra"></div>
    <div class="sheet__stage"></div>
    <div class="sheet__actions"><span></span><button type="button" class="btn btn--burgundy sheet__close">${action}</button></div>`;
  document.getElementById('app').append(el);
  const body = el.querySelector('.sheet__body');
  body.style.minHeight = '3em';
  const stage = el.querySelector('.sheet__stage');
  const close = el.querySelector('.sheet__close');
  close.style.visibility = 'hidden';
  // hidden lemon
  if (!state.hasLemon(id)) {
    const lem = document.createElement('button');
    lem.type = 'button'; lem.className = 'lemon'; lem.innerHTML = LEMON_SVG; lem.setAttribute('aria-label', ui.lemonLabel);
    lem.style.cssText = `position:absolute;${LEMON_SPOT[id]}`;
    lem.addEventListener('click', () => { const r = lem.getBoundingClientRect(); window.__app.lemon(id, r.left + 22, r.top + 22); lem.remove(); });
    el.append(lem);
  }
  requestAnimationFrame(() => {
    el.classList.add('is-open');
    lace(el, { dur: 1000 });
  });
  const done = new Promise((res) => {
    const finish = () => { removeEventListener('keydown', onKey); el.classList.remove('is-open'); setTimeout(() => el.remove(), 650); res(); };
    const onKey = (e) => { if (e.key === 'Escape' && close.style.visibility !== 'hidden' && !document.querySelector('.lightbox')) finish(); };
    close.addEventListener('click', () => { audio.play('tap'); finish(); });
    addEventListener('keydown', onKey);
  });
  setTimeout(() => el.querySelector('.sheet__title').focus({ preventScroll: true }), 120);
  return {
    el, body, stage, extra: el.querySelector('.sheet__extra'), close, done,
    text: (t = c.text, delay = 0) => reveal(body, t, { chunk: 3, gap: 0.22, delay }),
    showClose: () => { close.style.visibility = ''; gsap.fromTo(close, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.4 }); },
  };
}

// Photos that always fit the stage: all in a row if they stay big enough,
// otherwise one at a time with a small pager.
function gallery(stage, list, { dates = false } = {}) {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:relative;width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px';
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:12px;align-items:center;justify-content:center;flex:1 1 auto;min-height:0;width:100%';
  wrap.append(row);
  stage.append(wrap);
  const figs = list.map((p, i) => {
    const f = photo({ ...p, tilt: i % 2 ? 'r' : 'l' });
    if (dates && p.date) { const cap = document.createElement('span'); cap.className = 'sr-only'; cap.textContent = p.date; f.append(cap); f.dataset.date = p.date; }
    return f;
  });
  const asp = figs.map((f) => { const img = f.querySelector('img'); return img.width / img.height; });
  let pager = null, cur = 0, mode = 'row';
  const fit = () => {
    const W = stage.clientWidth, H = stage.clientHeight;
    const gap = 12, pad = 14;
    const hRow = Math.min(H - pad, (W - gap * (figs.length - 1) - pad * figs.length) / asp.reduce((a, b) => a + b, 0));
    mode = figs.length === 1 || hRow > Math.min(170, H * 0.7) ? 'row' : 'pager';
    row.replaceChildren();
    const sizeFig = (f, i, h) => {
      const img = f.querySelector('img');
      const cap = list[i].small ? 300 : 9999;
      h = Math.min(h, cap, img.height);
      img.style.height = `${Math.max(40, h).toFixed(0)}px`; img.style.width = `${(Math.max(40, h) * asp[i]).toFixed(0)}px`;
      img.style.maxWidth = 'none'; img.style.maxHeight = 'none';
    };
    if (mode === 'row') { figs.forEach((f, i) => { sizeFig(f, i, hRow); row.append(f); }); pager?.remove(); pager = null; }
    else {
      const ph = H - pad - 48;
      figs.forEach((f, i) => sizeFig(f, i, Math.min(ph, (W - pad * 2) / asp[i])));
      row.append(figs[cur]);
      if (!pager) {
        pager = document.createElement('div'); pager.style.cssText = 'display:flex;gap:2px;justify-content:center';
        figs.forEach((_, i) => {
          const b = document.createElement('button'); b.type = 'button';
          b.style.cssText = 'width:44px;height:40px;border:0;background:none;cursor:pointer;display:grid;place-items:center';
          b.setAttribute('aria-label', `Photo ${i + 1} of ${figs.length}${list[i].date ? `, ${list[i].date}` : ''}`);
          b.innerHTML = `<span style="display:flex;align-items:center;gap:5px;font:500 .72rem var(--sans);color:var(--plum)"><span class="pg" style="width:9px;height:9px;border-radius:50%;border:1.5px solid var(--burgundy)"></span>${list[i].date || ''}</span>`;
          b.addEventListener('click', () => show(i, true));
          pager.append(b);
        });
        wrap.append(pager);
      }
      markPager();
    }
  };
  const markPager = () => pager?.querySelectorAll('.pg').forEach((d, i) => { d.style.background = i === cur ? 'var(--burgundy)' : 'transparent'; });
  const show = (i, user) => {
    cur = i;
    if (mode === 'pager') {
      row.replaceChildren(figs[i]); markPager();
      figs[i].ready.then(() => resolvePhoto(figs[i]));
      if (user) audio.play('tap');
    }
  };
  fit();
  const ro = new ResizeObserver(() => fit()); ro.observe(stage);
  return {
    figs, wrap,
    get mode() { return mode; },
    async reveal(stagger = 0.35) {
      if (mode === 'row') figs.forEach((f, i) => f.ready.then(() => resolvePhoto(f, i * stagger)));
      else { await figs[cur].ready; resolvePhoto(figs[cur]); }
    },
    show,
    async ready() { await Promise.all(figs.map((f) => f.ready)); },
  };
}

// An in-scene prompt ("pick them up") that sits on the object.
function action(ctx, obj, off, label) {
  return new Promise((res) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'spot spot--action is-new'; b.setAttribute('aria-label', label);
    b.innerHTML = `<span class="spot__label">${label}</span>`;
    b.style.zIndex = 26;
    document.getElementById('app').append(b);
    const place = () => { const p = ctx.project(obj, off); b.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`; };
    ctx.setTick(place); place();
    const go = () => { const r = b.getBoundingClientRect(); ctx.dots.ripple(r.left + r.width / 2, r.top + r.height / 2, 1.2); const had = document.activeElement === b; b.remove(); ctx.setTick(null); ctx.app.onTap = null; res();
      if (had) setTimeout(() => document.querySelector('.sheet .sheet__title, .note button')?.focus({ preventScroll: true }), 150); };
    b.addEventListener('click', go);
    ctx.app.onTap = go; // tapping the scene itself works too
    setTimeout(() => b.focus({ preventScroll: true }), 700);
  });
}

function burstAt(ctx, obj, off, amp = 1.2) { const p = ctx.project(obj, off); ctx.dots.ripple(p.x, p.y, amp); return p; }
function scatterPulse(ctx, peak = 0.35, dur = 0.9) {
  gsap.timeline().to(ctx.u.uScatterB, { value: peak, duration: dur * 0.3, ease: 'power2.out' }).to(ctx.u.uScatterB, { value: 0, duration: dur * 0.7, ease: 'sine.inOut' });
}

// ---------------------------------------------------------------- chapters
export async function runChapter(id, ctx) {
  return SCRIPTS[id](ctx);
}

const SCRIPTS = {
  async c1(ctx) { // fangs: pick up, chipped tooth wobbles, dots burst, photos resolve
    const f = ctx.objs.fangs;
    f.userData.restoreChip?.();
    const s = makeSheet('c1');
    const g = gallery(s.stage, CH.c1.photos);
    await action(ctx, f, [0, 0.3, 0], 'pick them up');
    audio.play('plastic');
    const home = { y: f.position.y, ry: f.rotation.y };
    gsap.to(f.position, { y: f.position.y + 0.9, duration: D(0.8), ease: 'back.out(1.6)' });
    gsap.to(f.rotation, { y: 0, duration: D(0.8), ease: 'power2.out' });
    // shake: the loose fang wobbles more each time, then lets go and drops onto the nightstand
    const { chip, inner } = f.userData;
    const home0 = { p: chip.position.clone(), r: chip.rotation.clone() };
    const shake = gsap.timeline({ delay: D(0.7) });
    shake.to(f.rotation, { z: 0.12, duration: 0.07, yoyo: true, repeat: reduced() ? 1 : 7, ease: 'sine.inOut' }, 0);
    shake.to(chip.rotation, { z: 0.15, duration: 0.07, yoyo: true, repeat: 3, ease: 'sine.inOut' }, 0);
    shake.to(chip.rotation, { z: 0.45, duration: 0.07, yoyo: true, repeat: 3, ease: 'sine.inOut' }, 0.28);
    shake.add(() => audio.play('plastic', { volume: 0.4, rate: 1.15 }), 0.5);
    await wait(D(0.7) + 0.6);
    f.rotation.z = 0;
    const root = ctx.apt.root;
    root.attach(chip); // keep where it is in the world, then fall freely
    const floor = 2.16; // nightstand top
    const drop = chip.position.y - floor;
    audio.play('fangdrop', { delay: Math.sqrt(drop / 9.8) * 0.9 });
    const fall = gsap.timeline();
    fall.to(chip.position, { y: floor, duration: Math.max(0.3, Math.sqrt(2 * drop / 9.8) * 0.9), ease: 'power2.in' })
      .to(chip.position, { y: floor + 0.18, duration: 0.14, ease: 'power2.out' })
      .to(chip.position, { y: floor, duration: 0.14, ease: 'power2.in' })
      .to(chip.position, { y: floor + 0.05, duration: 0.07, ease: 'power1.out' })
      .to(chip.position, { y: floor, duration: 0.07, ease: 'power1.in' });
    gsap.to(chip.position, { x: chip.position.x + 0.35, z: chip.position.z + 0.25, duration: fall.duration(), ease: 'power1.out' });
    gsap.to(chip.rotation, { x: Math.PI / 2, z: 1.2, duration: fall.duration() * 0.6, ease: 'power1.in' });
    f.userData.restoreChip = () => { gsap.killTweensOf([chip.position, chip.rotation]); inner.add(chip); chip.position.copy(home0.p); chip.rotation.copy(home0.r); };
    await wait(D(1.0));
    const p = burstAt(ctx, f, [0, 0, 0], 1.4); scatterPulse(ctx, 0.3);
    audio.play('sparkle', { volume: 0.4 }); sparkle(p.x, p.y, 5, 40);
    s.text();
    await g.ready().catch(() => {}); g.reveal(0.4);
    await wait(D(2));
    s.showClose();
    await s.done;
    gsap.to(f.position, { y: home.y, duration: 0.6, ease: 'power2.inOut' });
    gsap.to(f.rotation, { y: home.ry, duration: 0.6 });
    // the fang stays on the nightstand; it goes back next time the chapter opens
  },

  async c2(ctx) { // oven: door opens, steam rises as dots, the brownie is presented
    const o = ctx.objs.oven;
    const { door, dish, inner } = o.userData;
    const s = makeSheet('c2');
    await action(ctx, o, [0, 2.0, 1.4], 'open the oven');
    audio.play('oven');
    gsap.to(door.rotation, { x: 1.45, duration: D(1.1), ease: 'power2.out' });
    gsap.to(inner.uniforms.uGlow, { value: 0.45, duration: 1.2 });
    audio.play('sizzle', { delay: 0.4 });
    // steam: little dot puffs rising out of the oven
    const puffs = [];
    const root = ctx.apt.root;
    const base = ctx.app.worldPos(dish, [0, 0.5, 0]);
    for (let i = 0; i < (reduced() ? 4 : 16); i++) {
      const m = dotMat({ base: 0.97, hue: 'cream' });
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.14 + Math.random() * 0.12, 8, 6), m);
      puff.position.copy(base).add(new THREE.Vector3((Math.random() - 0.5) * 1, 0, 0.6 + Math.random() * 0.6));
      root.add(puff); puffs.push(puff);
      const dl = 0.5 + i * 0.12;
      gsap.to(puff.position, { y: puff.position.y + 3 + Math.random() * 1.5, x: puff.position.x + (Math.random() - 0.5) * 1.2, duration: D(2.4), delay: dl, ease: 'sine.out' });
      gsap.fromTo(puff.scale, { x: 0.3, y: 0.3, z: 0.3 }, { x: 1.6, y: 1.6, z: 1.6, duration: D(2.4), delay: dl });
      gsap.to(m.uniforms.uOpacity, { value: 0, duration: 1, delay: dl + 1.6 });
    }
    s.text(undefined, 0.6);
    await wait(D(1.8));
    gsap.to(dish.position, { z: dish.position.z + 1.3, y: dish.position.y + 0.25, duration: D(1), ease: 'power2.out' });
    await wait(D(1.1));
    audio.play('ding');
    audio.play('yes', { delay: 1.1, volume: 0.4 }); // brownie reveal
    const p = burstAt(ctx, dish, [0, 0.4, 0], 0.7);
    sparkle(p.x, p.y, 4, 30);
    await wait(D(1.4));
    s.showClose();
    await s.done;
    puffs.forEach((pf) => { root.remove(pf); pf.geometry.dispose(); });
    gsap.to(door.rotation, { x: 0, duration: 0.7, ease: 'power2.inOut' });
    gsap.to(inner.uniforms.uGlow, { value: 0, duration: 0.7 });
  },

  async c3(ctx) { // red panda: letterboard tiles click in, yes chime, then the photo
    const s = makeSheet('c3');
    const board = document.createElement('div'); board.className = 'board'; board.setAttribute('role', 'img'); board.setAttribute('aria-label', 'Letterboard: May I be your boyfriend?');
    s.stage.append(board);
    const lb = ctx.objs.letterboard.userData.rows;
    const mei = ctx.objs.mei.userData.body;
    let tile = 0;
    const rows = CH.c3.board.map(() => { const r = document.createElement('div'); r.className = 'board__row'; board.append(r); return r; });
    await wait(D(0.6));
    for (let ri = 0; ri < CH.c3.board.length; ri++) {
      const word = CH.c3.board[ri];
      for (const ch of word) {
        const t = document.createElement('span'); t.className = 'tile'; t.textContent = ch === ' ' ? ' ' : ch; t.setAttribute('aria-hidden', 'true');
        rows[ri].append(t);
        if (ch !== ' ') { audio.play('tile', { rate: 0.9 + Math.random() * 0.25, volume: 0.5 }); gsap.fromTo(t, { y: -10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.18, ease: 'back.out(3)' }); }
        tile++;
        await wait(reduced() ? 0.02 : 0.11);
      }
      gsap.to(lb[ri].scale, { x: 1, duration: 0.4, ease: 'power2.out' });
    }
    await wait(D(0.5));
    audio.play('yes');
    gsap.fromTo(mei.position, { y: 0.88 }, { y: 1.6, duration: 0.28, yoyo: true, repeat: 3, ease: 'power2.out' });
    const r = board.getBoundingClientRect(); sparkle(r.left + r.width / 2, r.top + r.height / 2, 6, 70);
    burstAt(ctx, ctx.objs.letterboard, [0, 0, 0], 1);
    s.text();
    await wait(D(2.2));
    await gsap.to(board, { opacity: 0, scale: 0.92, duration: 0.4 });
    board.remove();
    const g = gallery(s.stage, CH.c3.photos);
    await g.ready().catch(() => {}); g.reveal();
    await wait(D(1.2));
    s.showClose();
    await s.done;
  },

  async c4(ctx) { // plushes lean together, a rose drops in
    const sp = ctx.objs.spidey, mei = ctx.objs.mei, rose = ctx.objs.rose;
    const s = makeSheet('c4');
    const g = gallery(s.stage, CH.c4.photos);
    await wait(D(0.6));
    audio.play('thump', { volume: 0.5 });
    gsap.to(sp.userData.body.rotation, { z: -0.28, duration: D(1.1), ease: 'sine.inOut' });
    gsap.to(mei.userData.body.rotation, { z: 0.24, duration: D(1.1), ease: 'sine.inOut', delay: 0.15 });
    await wait(D(1.2));
    const land = ctx.app.worldPos(sp, [0, 0, 0]).lerp(ctx.app.worldPos(mei, [0, 0, 0]), 0.5);
    rose.visible = true;
    rose.position.set(land.x, land.y + 6, land.z + 0.9);
    rose.rotation.set(0, 0, 0.9);
    gsap.to(rose.position, { y: land.y + 0.2, duration: D(0.9), ease: 'bounce.out' });
    gsap.to(rose.rotation, { z: 1.35, duration: D(0.9), ease: 'power2.out' });
    await wait(D(0.75));
    audio.play('thump'); audio.play('fanfare', { delay: 0.2 });
    const p = burstAt(ctx, rose, [0, 0.8, 0], 1); sparkle(p.x, p.y, 5, 36);
    s.text();
    await g.ready().catch(() => {}); g.reveal(0.4);
    await wait(D(2.2));
    s.showClose();
    await s.done;
  },

  async c5(ctx) { // tub: tap the curtain, two silhouettes shake with laughter, water ripples, "what if" cards
    const t = ctx.objs.tub;
    const { sil, silMat, water, curtain } = t.userData;
    const s = makeSheet('c5');
    await action(ctx, curtain, [0, 0.4, 0.2], 'tap the curtain');
    audio.play('curtain');
    audio.play('drip', { delay: 0.7 });
    gsap.to(silMat.uniforms.uOpacity, { value: 0.35, duration: D(0.9) });
    gsap.fromTo(curtain.rotation, { y: 0 }, { y: 0.04, duration: 0.3, yoyo: true, repeat: 1 });
    await wait(D(0.8));
    if (!reduced()) sil.forEach((p, i) => {
      gsap.to(p.position, { y: p.position.y + 0.12, duration: 0.09, yoyo: true, repeat: 30, ease: 'sine.inOut', delay: i * 0.05 });
      gsap.to(p.rotation, { z: 0.08 * (i ? 1 : -1), duration: 0.16, yoyo: true, repeat: 16, ease: 'sine.inOut' });
    });
    // ripples across the water
    let n = 0;
    const rip = setInterval(() => {
      const p = ctx.project(water, [(Math.random() - 0.5) * 3.6, (Math.random() - 0.5) * 1.2, 0]);
      ctx.dots.ripple(p.x, p.y, 0.6 + Math.random() * 0.4);
      if (++n > 7) clearInterval(rip);
    }, reduced() ? 2000 : 420);
    // floating "what if" cards
    CH.c5.whatifs.forEach((w, i) => setTimeout(() => {
      const p = ctx.project(t, [-2.0 + i * 0.8, 4.0 + (i % 2) * 0.7, 1.5]);
      const card = document.createElement('div'); card.className = 'whatif'; card.textContent = w; card.setAttribute('aria-hidden', 'true');
      card.style.left = `${Math.min(innerWidth - 80, Math.max(80, p.x))}px`; card.style.top = `${Math.max(90, p.y)}px`;
      document.getElementById('fx').append(card);
      gsap.fromTo(card, { opacity: 0, y: 10, xPercent: -50, rotate: (Math.random() - 0.5) * 10 }, { opacity: 1, y: -50 - i * 6, duration: D(1.2), ease: 'sine.out' });
      gsap.to(card, { opacity: 0, y: -90, duration: 0.9, delay: 2.2, onComplete: () => card.remove() });
    }, 500 + i * 600));
    s.text(undefined, 0.8);
    audio.play('drip', { delay: 2.2, volume: 0.4 });
    await wait(D(3.4));
    s.showClose();
    await s.done;
    clearInterval(rip);
    gsap.to(silMat.uniforms.uOpacity, { value: 0, duration: 0.6 });
  },

  async c6(ctx) { // clock: hands sweep through three weekends; dotted road out (hopeful) and back (quiet)
    const { hour, minute } = ctx.objs.clock.userData;
    const s = makeSheet('c6');
    const road = makeRoad(); s.extra.append(road.el);
    const g = gallery(s.stage, CH.c6.photos, { dates: true });
    s.text();
    await g.ready().catch(() => {});
    road.out(D(3.2));
    for (let i = 0; i < 3; i++) {
      audio.play('tick', { volume: 0.55 });
      gsap.to(minute.rotation, { z: minute.rotation.z - Math.PI * 2 * 3, duration: D(1.1), ease: 'power1.inOut' });
      gsap.to(hour.rotation, { z: hour.rotation.z - Math.PI * 2 * 0.25, duration: D(1.1), ease: 'power1.inOut' });
      await wait(D(1.15));
      burstAt(ctx, ctx.objs.clock, [0, 0, 0.2], 0.5);
      if (g.mode === 'pager') g.show(i); else if (i === 0) g.reveal(0.5);
      await wait(D(i === 2 ? 0.6 : 1.4));
    }
    audio.play('pad', { delay: 0.2 });
    road.back(D(3));
    await wait(D(2.6));
    s.showClose();
    await s.done;
  },

  async c7(ctx) { // mirror: the ring light comes on, dots assemble her smirk
    const m = ctx.objs.mirror;
    const { lightMat } = m.userData;
    const s = makeSheet('c7', { action: ui.keepGoing });
    s.el.querySelector('.sheet__num').textContent = 'Chapter 7, the last one';
    await action(ctx, m, [0, 2.0, 0], 'turn the light on');
    window.__app.mirrorShimmer?.kill();
    audio.play('hum');
    gsap.fromTo(lightMat.uniforms.uGlow, { value: 0 }, { value: 0.85, duration: D(1.4), ease: 'power2.out' });
    audio.stopSong(); audio.playSong('mirror');
    await wait(D(1.2));
    const p = burstAt(ctx, m, [0, 2.0, 0], 1.3); scatterPulse(ctx, 0.45, 1.6);
    const g = gallery(s.stage, CH.c7.photos);
    await g.ready().catch(() => {});
    audio.play('chime');
    sparkle(p.x, p.y, 4, 40);
    g.reveal(0.9);
    s.text(undefined, 1.2);
    await wait(D(4));
    s.showClose();
    await s.done;
  },
};

function makeRoad() {
  const NS = 'http://www.w3.org/2000/svg';
  const el = document.createElementNS(NS, 'svg');
  el.setAttribute('viewBox', '0 0 320 30'); el.setAttribute('aria-hidden', 'true');
  el.style.cssText = 'width:100%;height:28px;display:block;overflow:visible';
  const dots = [];
  for (let i = 0; i <= 52; i++) {
    const x = 8 + i * 5.8, y = 15 + Math.sin(i * 0.33) * 7;
    const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', x.toFixed(1)); c.setAttribute('cy', y.toFixed(1)); c.setAttribute('r', '1.9');
    c.style.fill = '#690017'; c.style.opacity = 0; el.append(c); dots.push(c);
  }
  return {
    el,
    out(d) { gsap.to(dots, { opacity: 1, duration: 0.2, stagger: d / dots.length, ease: 'none' }); },
    back(d) {
      gsap.to([...dots].reverse(), { attr: { r: 1.15 }, opacity: 0.5, fill: '#A379C9', duration: 0.3, stagger: d / dots.length, ease: 'none' });
    },
  };
}

// ---------------------------------------------------------------- little things
function makeNote(id) {
  const l = LT[id];
  const el = document.createElement('section');
  el.className = 'note'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', l.title);
  el.innerHTML = `<p class="note__line"></p><div class="note__row"><div class="note__media"></div><button type="button" class="btn btn--burgundy">${ui.littleBack}</button></div>`;
  document.getElementById('app').append(el);
  requestAnimationFrame(() => { el.classList.add('is-open'); lace(el, { dur: 900 }); });
  const line = el.querySelector('.note__line');
  const btn = el.querySelector('button');
  const done = new Promise((res) => {
    const finish = () => { removeEventListener('keydown', onKey); el.classList.remove('is-open'); setTimeout(() => el.remove(), 600); res(); };
    const onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('.lightbox')) finish(); };
    btn.addEventListener('click', () => { audio.play('tap'); finish(); });
    addEventListener('keydown', onKey);
  });
  setTimeout(() => btn.focus({ preventScroll: true }), 300);
  return { el, line, media: el.querySelector('.note__media'), done, text: () => reveal(line, l.text, { chunk: 3, gap: 0.18 }) };
}

export async function runLittle(id, ctx) { return LITTLE[id](ctx); }

const LITTLE = {
  async a(ctx) { // Bink bottle: the drink pours in as dots
    const b = ctx.objs.bink;
    const { fill } = b.userData;
    const n = makeNote('a');
    audio.play('pour');
    const drops = [];
    const top = ctx.app.worldPos(b, [0, 2.6, 0]);
    for (let i = 0; i < (reduced() ? 0 : 10); i++) {
      const m = dotMat({ base: 0.4 });
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), m);
      d.position.copy(top).add(new THREE.Vector3(0.18, 0.6, 0.05)); ctx.apt.root.add(d); drops.push(d);
      gsap.to(d.position, { y: top.y - 0.9, duration: 0.5, delay: i * 0.13, ease: 'power2.in', onComplete: () => { m.uniforms.uOpacity.value = 0; } });
    }
    gsap.fromTo(fill.scale, { y: 0.001 }, { y: 1.05, duration: D(1.6), ease: 'sine.inOut' });
    n.text();
    await wait(D(1.5));
    audio.play('ice');
    burstAt(ctx, b, [0, 1.0, 0], 0.6);
    await n.done;
    drops.forEach((d) => { ctx.apt.root.remove(d); d.geometry.dispose(); });
  },

  async b(ctx) { // tulips bloom one at a time
    const { heads } = ctx.objs.tulips.userData;
    const n = makeNote('b');
    const f = photo({ ...LT.b.photos[0], tilt: 'r' });
    f.querySelector('img').style.cssText += ';height:min(22vh,150px);width:auto';
    n.media.append(f);
    f.ready.then(() => resolvePhoto(f, 1.2));
    n.text();
    for (let i = 0; i < heads.length; i++) {
      await wait(D(0.42));
      audio.play('pop', { rate: 0.9 + i * 0.07 });
      heads[i].petals.forEach((p) => gsap.to(p.rotation, { x: 0.75, duration: D(0.7), ease: 'back.out(1.8)' }));
      const p = burstAt(ctx, heads[i].h, [0, 0, 0], 0.35);
      if (i === heads.length - 1) sparkle(p.x, p.y, 3, 24);
    }
    await n.done;
  },

  async c(ctx) { // gaming desk: screen flickers on, keyboard glows lilac and burgundy
    const { screenMat, lapScreen, keys } = ctx.objs.gaming.userData;
    const n = makeNote('c');
    audio.play('keys');
    // a gentle flicker, well under 3 per second
    gsap.timeline().to(screenMat.uniforms.uGlow, { value: 0.5, duration: 0.18 }).to(screenMat.uniforms.uGlow, { value: 0.2, duration: 0.35 }).to(screenMat.uniforms.uGlow, { value: 0.62, duration: 0.4 });
    gsap.to(lapScreen.uniforms.uGlow, { value: 0.5, duration: 0.8, delay: 0.3 });
    let k = 0;
    const wave = setInterval(() => {
      keys.forEach((m, i) => { m.uniforms.uHue.value = (i + k) % 2 ? HUE.burgundy : HUE.neutral; m.uniforms.uGlow.value = 0.25 + 0.25 * ((i + k) % 3 === 0); });
      k++;
    }, reduced() ? 2000 : 450);
    n.text();
    await wait(D(0.8)); audio.play('keys', { delay: 0.3, volume: 0.5 });
    await n.done;
    clearInterval(wave);
  },

  async d(ctx) { // photobooth board: the strips on the wall flutter one by one; the card holds the two clips + the tray
    const { strips } = ctx.objs.cork.userData;
    const n = makeNote('d');
    n.el.classList.add('note--wide');
    const row = n.el.querySelector('.note__row'); row.style.flexDirection = 'column'; row.style.alignItems = 'stretch';
    n.media.classList.add('note__media--booth');
    for (const v of LT.d.videos) n.media.append(video(v));
    n.media.append(photo({ ...LT.d.tray, size: 'card' }));
    n.text();
    for (let i = 0; i < strips.length; i++) {
      gsap.fromTo(strips[i].rotation, { x: 0.45 }, { x: 0, duration: D(0.5), ease: 'back.out(3)' });
      audio.play('shutter', { volume: 0.35, rate: 1 + i * 0.03 });
      await wait(reduced() ? 0.05 : 0.22);
    }
    burstAt(ctx, ctx.objs.cork, [0, 0, 0.2], 0.6);
    await n.done;
  },
};

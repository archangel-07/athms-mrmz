// The walkable apartment: world-space points, true color, real light, walking.
// Walk up to something (it glows and gets a label), tap it or press E: the
// camera glides to that chapter's view, the chapter plays, and the camera
// glides back to exactly where she stood.
import * as THREE from 'three';
import gsap from 'gsap';
import { Howler } from 'howler';
import { buildShell, buildApartment, makeKeep, makeSolids, ROOM_POSES, LIGHTS, H, roomOf, ROOMS } from './world.js';
import * as audio from '../audio/audio.js';
import { makePointMaterial, makeBackingMaterial, depthMaterial, MAX_LIGHTS } from './pointmat.js';
import { sampleMesh, weightedArea, bakeShadow, lightFns, mergePoints, CLASS } from './points.js';
import { Post } from './post.js';
import { Walker } from './controls.js';
import { buildHall, HALL } from './hall.js';
import { makeReactor } from './react.js';
import { makeSparkle3D } from './sparkle3d.js';
import { reduced } from '../lib/motion.js';
import { state, ALL, CHAPTERS, LITTLE } from '../lib/state.js';
import { sparkle, lemonNote, reveal } from '../lib/fx.js';
import { lace } from '../lib/lace.js';
import { ui, lemons as LEMON, chapters as CH, little as LT, prologue as BEATS } from '../content/copy.js';
import { openTextView } from '../ui/textview.js';
import { runChapter, runLittle } from '../ui/chapters.js';
import { openLetter } from '../ui/letter.js';
import * as media from '../lib/media.js';
import { settings, DEFAULTS } from '../lib/settings.js';
import { photo } from '../ui/photos.js';
import { player } from '../audio/player.js';
import { makePrompts, keyName } from '../ui/prompts.js';
import { openSettings, isSettingsOpen } from '../ui/settings.js';

THREE.ColorManagement.enabled = false;
const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const WINDOWS = [[1.75, 0], [8.0, 0], [4.9, 8]]; // window centres (x, z)
const START = { x: 1.65, z: 7.3, yaw: -0.35 }; // just inside the front door, looking into the living room
const V = new THREE.Vector3();
const REACH = 2; // m: nothing opens from farther than this (round 5)
const ownOf = (objs) => { const S = new Set(); objs.forEach((o) => o.traverse((m) => m.isMesh && S.add(m))); return S; };
const V2 = new THREE.Vector3();
const D_ = 8; // apartment depth (z)
// the window light takes on the color of the last thing she opened
const STORY_LIGHT = { c1: '#F7C6CF', c2: '#FFCF9A', c3: '#F9C3A8', c4: '#F4B3C4', c5: '#CFE0F4', c6: '#DCCBF4', a: '#F0D2B4', b: '#F8C4CF', c: '#D2CCF6', d: '#F6DCC0' };

// Everything 3D is built and warmed up behind the loading screen, before the
// passcode: building the dots, compiling every shader variant, uploading every
// chunk and texture, one frame through the bloom. After the passcode, start()
// only has to begin.
let prepP = null;
export function prepare(progress = () => {}) { return (prepP ||= boot(progress)); }

export async function start() {
  const app = await prepare();
  if (!app) { fallback(); return; }
  app.begin();
}

async function boot(progress) {
  const canvas = $('#gl');
  let renderer;
  // ask a throwaway canvas first, so a phone without WebGL2 goes straight to the text view
  let ok = false;
  try { const gl = document.createElement('canvas').getContext('webgl2'); ok = !!gl; gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { ok = false; }
  if (!ok) return null;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    if (!renderer.capabilities.isWebGL2) throw new Error('webgl2 needed');
  } catch { return null; }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fallback(); }, { once: true });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor('#E9DDF5', 1);
  const app = new Walk(renderer);
  window.__walk = app;
  window.__state = state;
  window.__ofy = { gsap, player, photo, settings, DEFAULTS, sparkle }; // app.sparkle3 is the room's 3D sparkle // hooks for scripts/check-layout.cjs
  try { await app.init(progress); } catch (e) { console.error(e); return null; }
  return app;
}

export function fallback() {
  document.body.classList.remove('is-night');
  $('#gl').style.display = 'none';
  $('#readtext').hidden = true;
  openTextView({ fallback: true });
}

class Walk {
  constructor(renderer) {
    this.r = renderer;
    this.phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.budget = +(params.get('pts') || (this.phone ? 200000 : this.touch ? 290000 : 600000));
    this.maxDpr = Math.min(devicePixelRatio || 1, this.phone ? 1.5 : 2);
    this.dpr = this.maxDpr;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(70, 1, 0.03, 40);
    this.mat = makePointMaterial();
    this.u = this.mat.uniforms;
    this.post = new Post(renderer, { samples: 4, blurPasses: this.phone ? 1 : 3 });
    this.clock = 0; this.t = 0; this.last = performance.now();
    this.ripI = 0; this.frames = []; this.density = 1;
    this.mode = 'boot';
    this.view = { ox: 0, oy: 0 };
    this.target = null; this.frame = 0;
    // the look: dots only in a void (default) or the round 2 classic look
    this.classic = params.get('classic') === '1' || (!params.has('classic') && settings.get('classic'));
    this.voidMode = params.get('void') || settings.get('void');
    this.voidCol = new THREE.Color();
  }

  // Rooms gather from a loose cloud the first time she walks into them (once per visit).
  initReveal() {
    let seen = [];
    try { seen = JSON.parse(sessionStorage.getItem('ofy.revealed') || '[]'); } catch { /* ignore */ }
    this.revealed = new Set(seen);
    const v = this.u.uReveal.value, all = reduced() || this.classic;
    for (const [room, i] of Object.entries(ROOMS)) v.setComponent(i, all || this.revealed.has(room) ? 1 : 0);
    // where each room's dots gather from: a small ball in the middle of the room
    const C = { bedroom: [2.1, 1.2, 1.9, 0.75], bath: [5.2, 1.2, 1.9, 0.5], kitchen: [7.9, 1.2, 1.9, 0.65], living: [4.4, 1.25, 5.8, 0.9] };
    for (const [room, i] of Object.entries(ROOMS)) this.u.uRoomC.value[i].set(...C[room]);
  }
  reveal(room, dur = 1.15, again = false) {
    if (!room || (this.revealed.has(room) && !again)) return;
    if (again && !reduced() && !this.classic) this.u.uReveal.value.setComponent(ROOMS[room], 0);
    this.revealed.add(room);
    try { sessionStorage.setItem('ofy.revealed', JSON.stringify([...this.revealed])); } catch { /* ignore */ }
    const v = this.u.uReveal.value, i = ROOMS[room], o = { k: v.getComponent(i) };
    if (reduced() || this.classic) { v.setComponent(i, 1); return; }
    gsap.to(o, { k: 1, duration: dur, ease: 'power2.out', onUpdate: () => v.setComponent(i, o.k) });
  }

  // dots or classic, light or dark void: uniforms and material swaps only
  applyLook() {
    const dark = this.voidMode !== 'light', cl = this.classic;
    this.voidCol.set(cl ? '#E9DDF5' : dark ? '#210B2C' : '#FBF3EE');
    this.u.uFogCol.value.copy(this.voidCol);
    this.u.uClassic.value = cl ? 1 : 0;
    this.u.uHaze.value = cl ? 0.65 : dark ? 0.5 : 0.55;
    if (this.hu) { this.hu.uClassic.value = cl ? 1 : 0; this.hu.uFogCol.value.set(cl ? '#1E1430' : '#210B2C'); }
    this._dawnCol = new THREE.Color();
    this.hallVoid = new THREE.Color(cl ? '#140C20' : '#210B2C');
    for (const m of [...(this.meshes || []), ...(this.hallMeshes || [])]) if (m.userData.matDots) m.material = cl ? m.userData.matClassic : m.userData.matDots;
    const cu = this.post.comp.uniforms;
    cu.uVig.value = cl ? 0.35 : dark ? 0.4 : 0.14;
    this.post.bright.uniforms.uThresh.value = !cl && !dark ? 1.15 : 0.95;
    document.body.classList.toggle('void-light', !cl && !dark);
  }

  async init(progress) {
    const { root, colliders } = buildShell();
    this.root = root;
    const apt = buildApartment(root, colliders);
    this.objs = apt.objs; this.spots = apt.spots; this.lemonObjs = apt.lemons;
    this.colliders = colliders;
    this.initReveal();
    this.scene.add(root);
    root.updateMatrixWorld(true);
    this.snapshot();

    // which group each mesh belongs to: a spot (chapter object) or a lemon
    for (const [id, s] of Object.entries(this.spots)) for (const k of [s.obj, ...(s.also || [])]) this.objs[k].traverse((o) => { o.userData.spot = id; });
    for (const [id, l] of Object.entries(this.lemonObjs)) l.traverse((o) => { o.userData.lemonId = id; });
    const meshes = []; root.traverse((o) => { if (o.isMesh) meshes.push(o); });
    this.meshes = meshes;
    this.walls = meshes.filter((m) => m.userData.look.kind === 'wall');

    this.walker = new Walker(this.cam, this.r.domElement, colliders, START); this.walker.touchUI = this.touch;
    this.walker.enabled = false;
    this.walker.reduced = reduced();
    this.applySettings();
    settings.on(() => this.applySettings());
    this.walker.onTap = (x, y) => this.tap(x, y);
    this.walker.onFirstMove = () => { this.hintEl?.classList.add('is-gone'); this.prompts?.used(this.touch ? 'twalk' : 'walk'); };
    this.walker.onLock = (on) => { if (on) { this.escaped = false; this.prompts?.used('look'); this.hint(null); } };
    this.walker.onEscUnlock = () => {
      if (this.mode !== 'walk') return;
      this.escaped = true;
      this.hint(`Press ${keyName(this.walker.lockKey)} to look around`, 4200);
    };
    // footsteps: wood everywhere, tile in the bathroom; feet alternate left and right
    this.walker.onStep = (foot, pace) => {
      const p = this.walker.pos, tile = roomOf(p.x, p.y) === 'bath';
      audio.play(tile ? 'step_tile' : 'step_wood', { volume: (tile ? 0.2 : 0.24) * (0.55 + 0.45 * pace), pan: foot ? 0.12 : -0.12 });
    };
    // taps on the scene during a chapter ("pick them up" also works by tapping the object)
    this.r.domElement.addEventListener('click', () => { if (this.mode === 'chapter' && this.onTap) this.onTap(); });
    this.lights = LIGHTS.map(([x, y, z, range, col, zone, id]) => ({ id, p: new THREE.Vector3(x, y, z), range, col: new THREE.Color(col), zone, k: id === 'ring' || id === 'oven' ? 0 : id === 'monitor' ? 0.35 : 1 }));
    this.lightK0 = Object.fromEntries(this.lights.map((l) => [l.id, l.k]));
    this.ui();

    // the prologue's hallway is small: sample it now and start there
    this.buildHall();
    addEventListener('resize', () => this.resize());
    this.resize();
    this.mode = 'loading';
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
    progress(0.08);
    // the apartment: sampled a little at a time so the loader keeps drawing
    await this.sampleApartment((k) => progress(0.08 + k * 0.6));
    this.sparkles();
    this.spk3 = makeSparkle3D(this.u, { phone: this.phone }); this.scene.add(this.spk3.group); // compiled in the warm-up
    this.shafts();
    this.boothQuads();
    await this.warmUp((k) => progress(0.68 + k * 0.32));
    progress(1);
  }

  // after the passcode (inside her tap, so sound may start)
  begin() {
    if (this.begun) return;
    this.begun = true;
    this.gearBtn.hidden = false;
    // the beat grid follows the playing song's own clock (its opaque id picks the beat map)
    const songNow = () => { const s = player.song, el = player.el; return s && el ? { id: s.f, t: el.currentTime, playing: !el.paused && !player.switching } : null; };
    try { this.react = makeReactor(Howler.ctx, Howler.masterGain, songNow); } catch (e) { console.warn('no analyser', e); }
    this.boothPhotos(); this.preloadStories();
    if (!state.get().seenPrologue) this.startPrologue();
    else { this.u.uGlobalFade.value = 0; this.enterWalk(); gsap.to(this.u.uGlobalFade, { value: 1, duration: 1.2, ease: 'sine.inOut' }); }
  }

  // ---------------------------------------------------------------- warm-up
  // First use of anything on the GPU is what made the first click hang: shader
  // compile and link, geometry and texture upload, the bloom targets. Do all of
  // it now, a little per frame, while the loader draws.
  async warmUp(progress = () => {}) {
    const r = this.r, gl = r.getContext(), t0 = performance.now();
    const frame = () => new Promise((res) => requestAnimationFrame(() => res()));
    // 0. the close-up dot layers for every story, hidden until opened
    this.detailCache ||= new Map();
    for (const [id, spot] of Object.entries(this.spots)) {
      if (this.detailCache.has(id)) continue;
      const d = this.buildDetail(new THREE.Vector3(...spot.view.look), spot.view.r || 1.25, 5);
      d.cached = true; this.detailCache.set(id, d);
      await frame();
    }
    const scenes = [[this.scene, this.cam], [this.hscene, this.hcam]];
    // everything visible for the pass (lemons, the rose, silhouettes...), put back after
    const hidden = [];
    for (const [sc] of scenes) sc.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    const looks = (cl) => { for (const m of [...this.meshes, ...(this.hallMeshes || [])]) if (m.userData.matDots) m.material = cl ? m.userData.matClassic : m.userData.matDots; };
    // 1. compile every variant, for the bloom buffer (the target is part of the program key)
    r.setRenderTarget(this.post.main);
    for (const cl of [!this.classic, this.classic]) {
      looks(cl);
      for (const [sc, cam] of scenes) { await r.compileAsync(sc, cam); await frame(); }
    }
    // without KHR_parallel_shader_compile compileAsync returns at once: wait on a fence
    await this.gpuIdle(gl);
    progress(0.25);
    // 2. upload every dot chunk, mesh and texture by drawing it hidden, a few per frame
    const items = [];
    for (const [sc, cam] of scenes) sc.traverse((o) => { if (o.isMesh || o.isPoints) items.push([o, sc, cam]); });
    const lc = new THREE.PerspectiveCamera(); const L = 7;
    for (let i = 0; i < items.length; i += 24) {
      const batch = items.slice(i, i + 24);
      for (const [o] of batch) { o.layers.enable(L); o.userData.fc = o.frustumCulled; o.frustumCulled = false; }
      for (const [sc, cam] of scenes) {
        if (!batch.some((b) => b[1] === sc)) continue;
        lc.copy(cam); lc.layers.set(L);
        r.setRenderTarget(this.post.a); r.render(sc, lc);
      }
      for (const [o] of batch) { o.layers.disable(L); o.frustumCulled = o.userData.fc; }
      progress(0.25 + 0.55 * Math.min(1, (i + 24) / items.length));
      await frame();
    }
    const texs = new Set();
    for (const [sc] of scenes) sc.traverse((o) => {
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of ms) { if (m.map) texs.add(m.map); for (const u of Object.values(m.uniforms || {})) if (u?.value?.isTexture) texs.add(u.value); }
    });
    texs.forEach((t) => r.initTexture(t));
    // put things back
    looks(this.classic);
    hidden.forEach((o) => { o.visible = false; });
    // 3. one full frame through the bloom chain, for each scene
    const cam0 = this.cam.position.clone();
    this.cam.position.set(START.x, 1.6, START.z); this.cam.updateMatrixWorld();
    this.post.render(() => { r.setClearColor(this.voidCol, 1); r.clear(); r.render(this.scene, this.cam); }, 0);
    this.post.render(() => { r.setClearColor(this.hallVoid, 1); r.clear(); r.render(this.hscene, this.hcam); }, 0);
    this.cam.position.copy(cam0);
    await this.gpuIdle(gl);
    this.warm = { ms: Math.round(performance.now() - t0), programs: r.info.programs.length };
    console.info(`warm-up ${this.warm.ms} ms, ${this.warm.programs} programs`);
    progress(1);
  }

  gpuIdle(gl) {
    return new Promise((res) => {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
      const t = performance.now();
      const poll = () => {
        const st = gl.clientWaitSync(sync, 0, 0);
        if (st === gl.ALREADY_SIGNALED || st === gl.CONDITION_SATISFIED || st === gl.WAIT_FAILED || performance.now() - t > 5000) { gl.deleteSync(sync); res(); }
        else setTimeout(poll, 16);
      };
      poll();
    });
  }

  async sampleApartment(progress = () => {}) {
    const meshes = this.meshes, colliders = this.colliders;
    // sun shadow, baked once into each point
    const shadowAt = bakeShadow(this.r, this.scene, meshes, this.u.uSunDir.value, this.phone ? 1024 : 2048);
    const light = lightFns(shadowAt, colliders, H);
    const keep0 = makeKeep(colliders), solid = makeSolids(this.root);
    const keep = (p, n, m) => keep0(p, n, m) && (m.userData.look.own || !solid(p, m));
    for (const m of meshes) { m.userData.cls = classOf(m); m.userData.dens = CLASS[m.userData.cls].d * (m.userData.look.boost || 1); } // boost: a few parts that must read up close (the clock's dial)
    const perM2 = this.budget / weightedArea(meshes, keep);
    this.keep = keep; this.lightFn = light; this.perM2 = perM2;
    this.baseSize = 1.05 / Math.sqrt(perM2);
    // spots and lemons share one material per group (so the whole thing glows
    // together); 'own' parts (screens, the ring light, silhouettes) get their own copy
    this.groupU = {};
    const groupMat = (key) => {
      if (!this.groupU[key]) { const m = this.mat.clone(); m.uniforms = { ...this.u, uPulse: { value: 0 } }; this.groupU[key] = m; }
      return this.groupU[key];
    };
    let total = 0, t = performance.now();
    const chunks = new Map(); // static dots, merged per room and class
    let mi = 0;
    for (const m of meshes) {
      if (performance.now() - t > 14) { progress(mi / meshes.length); await new Promise((r) => requestAnimationFrame(() => r())); t = performance.now(); }
      mi++;
      const lk = m.userData.look, key = m.userData.spot || (m.userData.lemonId && `lemon:${m.userData.lemonId}`);
      let mat = key ? groupMat(key) : this.mat;
      if (lk.own) { const base = mat; mat = base.clone(); mat.uniforms = { ...base.uniforms, uGlow: { value: 0 }, uOpacity: { value: lk.fade ? 0 : 1 } }; }
      const pts = sampleMesh(m, perM2, mat, light, keep);
      total += pts.userData.count;
      m.userData.ptsMat = mat;
      if (lk.fade) { mat.depthTest = false; pts.renderOrder = 4; } // silhouettes show through the frosted curtain
      // the meshes themselves: dim solid surfaces (classic) or depth only (dots)
      const side = lk.side === 2 ? THREE.DoubleSide : THREE.FrontSide;
      const backed = lk.emissive < 0.3 && !lk.own && lk.kind !== 'glass';
      m.userData.matClassic = backed ? makeBackingMaterial(lk.color, this.u, side) : m.material;
      m.userData.matDots = lk.fade ? m.material : depthMaterial(side);
      m.material = this.classic ? m.userData.matClassic : m.userData.matDots;
      m.renderOrder = -1; // surfaces first, so a dot behind a nearer surface never shows through
      if (!key && !lk.own && !lk.fade && !m.userData.anim) {
        m.userData.pts = null;
        const bb = new THREE.Box3().setFromObject(m), c = bb.getCenter(V);
        const ck = `${roomOf(c.x, c.z)}|${m.userData.cls}`;
        (chunks.get(ck) || chunks.set(ck, []).get(ck)).push(pts);
      } else m.userData.pts = pts;
    }
    this.chunks = [];
    for (const [ck, items] of chunks) {
      const c = mergePoints(items, this.mat); c.name = ck;
      for (const p of items) { p.parent.remove(p); p.geometry.dispose(); }
      this.root.add(c); this.chunks.push(c);
    }
    this.total = total;
    this.applyLook();
  }

  // ---------------------------------------------------------------- prologue
  buildHall() {
    const H0 = buildHall();
    this.hall = H0;
    this.hscene = new THREE.Scene(); this.hscene.add(H0.root);
    H0.root.updateMatrixWorld(true);
    this.hallHome = [];
    H0.root.traverse((o) => this.hallHome.push({ o, p: o.position.clone(), r: o.rotation.clone() }));
    this.hcam = new THREE.PerspectiveCamera(60, 1, 0.03, 30);
    const hm = this.hmat = makePointMaterial(), hu = this.hu = hm.uniforms;
    // night: no sun, a dim violet sky through nothing, the hallway's own panels
    hu.uSunCol.value.setRGB(0, 0, 0); hu.uSky.value.set('#4A3D66'); hu.uGround.value.set('#2E2438'); hu.uFill.value = 0.5;
    hu.uFogCol.value.set('#1E1430'); hu.uFogNear.value = 3; hu.uFogFar.value = 15;
    const meshes = []; H0.root.traverse((o) => { if (o.isMesh) meshes.push(o); });
    const light = lightFns(null, H0.colliders, HALL.h);
    // people are characters (5x, finer dots); doors, panels and fixtures are props
    const people = new Set(); for (const g of [H0.him, H0.her, ...H0.crowd]) g.traverse((o) => { if (o.isMesh) { people.add(o); o.userData.still = true; } }); // characters: no heavy or camera drift
    const clsH = (m) => { const k = m.userData.look.kind; return k === 'wall' || k === 'floor' || k === 'ceil' ? 'surf' : people.has(m) ? 'key' : 'prop'; };
    const two = new Set(); for (const g of [H0.him, H0.her]) g.traverse((o) => o.isMesh && two.add(o));
    // the two of them are the whole scene up close: 2.5x the key density on top
    for (const m of meshes) { m.userData.cls = clsH(m); m.userData.dens = CLASS[m.userData.cls].d * (two.has(m) ? 2.5 : 1); }
    const perM2 = (this.phone ? 110000 : 160000) / weightedArea(meshes); // phones: a little denser than the rooms
    this.hallSize = 1.05 / Math.sqrt(perM2);
    for (const m of meshes) {
      const lk = m.userData.look;
      let mat = hm;
      if (lk.own) { mat = hm.clone(); mat.uniforms = { ...hu, uGlow: { value: 0 }, uOpacity: { value: 1 } }; }
      m.userData.room = 0;
      m.userData.pts = sampleMesh(m, perM2, mat, light);
      m.userData.ptsMat = mat;
      m.userData.matClassic = lk.emissive < 0.3 && !lk.own && lk.kind !== 'glass' ? makeBackingMaterial(lk.color, hu) : m.material;
      m.userData.matDots = depthMaterial();
      m.renderOrder = -1;
    }
    this.hallMeshes = meshes;
    this.applyLook();
    this.hallLights = H0.lights.map(([x, y, z, range, col]) => ({ p: new THREE.Vector3(x, y, z), range, col: new THREE.Color(col) }));
  }

  startPrologue({ fromReset = false } = {}) {
    this.mode = 'prologue';
    this.prompts?.set([]); this.reticle?.classList.remove('is-on');
    document.body.classList.add('is-night');
    this.medals.hidden = true; this.spotNav.hidden = true; this.roomsBtn.hidden = true;
    $('#readtext').hidden = false;
    for (const h of this.hallHome) { h.o.position.copy(h.p); h.o.rotation.copy(h.r); }
    const { him, her } = this.hall;
    const faces = [him.userData.face, her.userData.face].map((f) => f.userData.pts.material.uniforms.uGlow);
    faces.forEach((g) => { g.value = 0; });
    const hu = this.hu;
    hu.uGlobalFade.value = 0;
    gsap.to(hu.uGlobalFade, { value: 1, duration: reduced() ? 0.6 : 2.4, ease: 'sine.inOut', delay: fromReset ? 0.2 : 0.3 });
    const D = (s) => (reduced() ? 0.01 : s);
    const camS = this.camS = { x: 0, y: 1.6, z: 3.3, ly: 1.18 };

    // beats UI
    const wrap = document.createElement('section'); wrap.className = 'beats'; wrap.setAttribute('aria-label', 'The night we met');
    const box = document.createElement('div'); box.className = 'beats__box';
    const txt = document.createElement('p'); txt.className = 'beats__text'; txt.setAttribute('aria-live', 'polite');
    box.append(txt);
    const next = document.createElement('button'); next.type = 'button'; next.className = 'btn btn--ghost beats__next'; next.textContent = ui.next;
    wrap.append(box, next);
    const zone = document.createElement('button'); zone.type = 'button'; zone.className = 'tapzone'; zone.tabIndex = -1; zone.setAttribute('aria-hidden', 'true');
    $('#app').append(zone, wrap);

    let i = -1, busy = false;
    const beatAnims = [
      () => {},
      () => { // she leans to the right, upper back against his chest, head tilted toward his shoulder
        // (her head ends beside his chin, never in it: scripts check the clearance frame by frame)
        gsap.to(her.position, { x: -0.05, z: 0.22, duration: D(1.4), ease: 'sine.inOut' });
        gsap.to(her.userData.body.rotation, { z: -0.1, x: -0.05, duration: D(1.4), ease: 'sine.inOut' });
        gsap.to(her.userData.head.rotation, { z: -0.2, x: -0.04, duration: D(1.6), delay: D(0.3), ease: 'sine.inOut' });
        gsap.to(camS, { z: 2.75, y: 1.55, duration: D(2.2), ease: 'sine.inOut' });
      },
      () => { // turns around, looks up, and smiles first: her face lights softly. One
        // continuous timeline: she straightens and steps forward off his chest first,
        // then turns in place, so her head never swings through his
        const tl = gsap.timeline();
        tl.to(her.userData.body.rotation, { z: 0, x: 0, duration: D(0.8), ease: 'sine.inOut' }, 0)
          .to(her.userData.head.rotation, { z: 0, x: 0, duration: D(0.8), ease: 'sine.inOut' }, 0)
          .to(her.position, { x: -0.06, z: 0.3, duration: D(0.8), ease: 'sine.inOut' }, 0)
          .to(her.rotation, { y: 1.3, duration: D(1.3), ease: 'sine.inOut' }, D(0.55)) // in profile, facing him
          .to(her.position, { x: -0.14, z: 0.16, duration: D(1.0), ease: 'sine.inOut' }, D(0.95))
          .to(her.userData.head.rotation, { x: -0.3, duration: D(1.0), ease: 'sine.out' }, D(1.5))
          .to(him.position, { z: 0.06, duration: D(1.2), ease: 'sine.inOut' }, D(0.3))
          .to(him.rotation, { y: -1.35, duration: D(1.4), ease: 'sine.inOut' }, D(0.5));
        gsap.to(camS, { z: 2.25, y: 1.5, x: 0.05, duration: D(2.4), ease: 'sine.inOut' });
        gsap.to(faces[1], { value: 0.38, duration: 1.6, delay: D(1.9), ease: 'sine.inOut' });
      },
      () => { // he smiles back: her glow fades, his face lights
        gsap.to(him.userData.head.rotation, { x: 0.16, duration: D(1), ease: 'sine.inOut' });
        gsap.to(faces[1], { value: 0, duration: 1.2, ease: 'sine.inOut', overwrite: true }); // even if her glow had not started yet
        gsap.to(faces[0], { value: 0.38, duration: 1.6, delay: 0.5, ease: 'sine.inOut', overwrite: true });
        gsap.to(camS, { z: 1.95, y: 1.5, duration: D(3), ease: 'sine.inOut', overwrite: 'auto' });
        this.rip(him.userData.head.getWorldPosition(new THREE.Vector3()), 0.6, this.hu);
      },
    ];
    const step = () => {
      if (busy) return;
      i++;
      audio.play('tap');
      if (i >= BEATS.length) { busy = true; cleanup(); this.dawn(); return; }
      busy = true; setTimeout(() => { busy = false; }, 650);
      if (i === 0) box.classList.add('is-on'); // a plain subtitle bar: no frame, no lace
      reveal(txt, BEATS[i], { chunk: 3, gap: 0.2 });
      beatAnims[i]();
    };
    const cleanup = () => {
      gsap.to(wrap, { opacity: 0, duration: 0.5, onComplete: () => wrap.remove() });
      zone.remove();
    };
    next.addEventListener('click', step);
    zone.addEventListener('click', () => step());
    gsap.delayedCall(fromReset ? 1.2 : 1.8, () => { step(); next.focus({ preventScroll: true }); });
  }

  async dawn() {
    // (the apartment was built and warmed up behind the loader)
    this.mode = 'dawn';
    audio.play('whoosh');
    const w = this.walker; w.pos.set(START.x, START.z); w.yaw = START.yaw; w.pitch = -0.04; w.update(0.016);
    this.u.uGlobalFade.value = 1;
    const cu = this.post.comp.uniforms;
    const done = () => { cu.uWipe.value = -1; this.hu.uLeave.value = 0; this.dawnK = null; this.enterWalk(); };
    if (reduced()) { // a fade instead of the dissolve
      this.reveal('living');
      gsap.delayedCall(0.6, () => document.body.classList.remove('is-night'));
      this.u.uGlobalFade.value = 0; this.mode = 'dawnfade';
      gsap.timeline({ onComplete: done }).to(this.hu.uGlobalFade, { value: 0, duration: 0.6 }).add(() => { this.mode = 'walk-in'; }).to(this.u.uGlobalFade, { value: 1, duration: 0.8 });
      return;
    }
    // The dissolve, about 2 s: the prologue's dots drift up, curl and fade, each on its own
    // time, while the living room gathers in from its glowing ball. Both are drawn in the
    // same frame (the hallway over the room), so nothing slides and nothing is overlaid.
    this.dawnK = 0;
    const hu = this.hu, all = gsap.timeline({ onComplete: done });
    all.to(hu.uLeave, { value: 1, duration: 1.8, ease: 'sine.in' }, 0)
      .to(this, { dawnK: 1, duration: 1.3, ease: 'sine.inOut' }, 0.4)
      .add(() => this.reveal('living', 1.5, true), 0.25)
      .add(() => document.body.classList.remove('is-night'), 0.9)
      .to({}, { duration: 0.1 }, 1.95);
  }

  // Every object's starting transform, so the final button can put the apartment back.
  snapshot() {
    this.home = [];
    this.root.traverse((o) => this.home.push({ o, parent: o.parent, p: o.position.clone(), r: o.rotation.clone(), s: o.scale.clone(), v: o.visible }));
  }
  restore() {
    if (this.objs?.tub) this.objs.tub.userData.curtain.userData.open = false;
    for (const h of this.home) { if (h.o.parent !== h.parent) h.parent.add(h.o); h.o.position.copy(h.p); h.o.rotation.copy(h.r); h.o.scale.copy(h.s); h.o.visible = h.v; }
    for (const m of this.meshes) { const u = m.userData.pts?.material.uniforms; if (u && m.userData.look.own) { u.uGlow.value = 0; u.uOpacity.value = m.userData.look.fade ? 0 : 1; } }
    for (const l of this.lights) l.k = this.lightK0[l.id];
    delete this.objs.fangs.userData.restoreChip;
  }

  // The eight real photobooth strips as dense dots on the cork board: readable faces from
  // a few steps away. Each strip is one point cloud on a jittered grid (2.2 mm on desktop),
  // built before the warm-up in paper white so its shader and buffers are ready; after the
  // passcode the decrypted strips are sampled on an offscreen canvas and only the colors
  // are re-sent. Nothing of the photos is ever stored in plain form: this happens in memory.
  boothQuads() {
    const sp = this.phone ? 0.003 : 0.0022;
    const mat = this.boothMat = new THREE.ShaderMaterial({
      uniforms: { uProj: this.u.uProj, uMinPx: this.u.uMinPx, uSize: { value: sp * 1.3 }, uMix: { value: 0 }, uFade: this.u.uGlobalFade, uFogCol: this.u.uFogCol },
      vertexShader: `attribute vec3 aPhoto; uniform float uProj, uMinPx, uSize, uMix; varying vec3 vC;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float d0 = length(mv.xyz); mv.xyz *= max(0.02, d0 - 0.018) / d0; // in front of the cork's own dots, which lift up to 14 mm
          gl_Position = projectionMatrix * mv;
          vC = mix(vec3(0.97, 0.965, 0.95), aPhoto, uMix); gl_PointSize = max(uMinPx, uSize * uProj / -mv.z); }`,
      fragmentShader: `uniform float uFade; uniform vec3 uFogCol; varying vec3 vC;
        void main(){ if (length(gl_PointCoord - 0.5) > 0.5) discard; gl_FragColor = vec4(mix(uFogCol, vC, uFade), 1.0); }`,
    });
    this.booth = this.objs.cork.userData.strips.map((s) => {
      const { key, w, h } = s.userData;
      const cols = Math.round(w / sp), rows = Math.round(h / sp), n = cols * rows;
      const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3).fill(1);
      let i = 0;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
        const jx = (Math.random() - 0.5) * 0.5, jy = (Math.random() - 0.5) * 0.5; // a jittered grid: no stripes
        const u = (c + 0.5 + jx) / cols, v = (r + 0.5 + jy) / rows;
        pos[i * 3] = (u - 0.5) * w; pos[i * 3 + 1] = -0.006 - v * h; pos[i * 3 + 2] = 0.002;
        uv[i * 2] = u; uv[i * 2 + 1] = v;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('aPhoto', new THREE.BufferAttribute(col, 3));
      g.computeBoundingSphere();
      const pts = new THREE.Points(g, mat); pts.frustumCulled = false; s.add(pts);
      return { key, pts, uv, cols, rows };
    });
  }

  // after the passcode: decrypt each strip, sample it, fill in the colors (one strip per idle moment)
  async boothPhotos() {
    for (const b of this.booth || []) {
      try {
        const url = await media.url(b.key);
        const bmp = await createImageBitmap(await (await fetch(url)).blob());
        const cv = document.createElement('canvas'); cv.width = b.cols; cv.height = b.rows;
        const c2 = cv.getContext('2d', { willReadFrequently: true }); c2.imageSmoothingQuality = 'high';
        c2.drawImage(bmp, 0, 0, b.cols, b.rows); bmp.close?.();
        const px = c2.getImageData(0, 0, b.cols, b.rows).data, a = b.pts.geometry.attributes.aPhoto, n = a.count;
        for (let i = 0; i < n; i++) {
          const x = Math.min(b.cols - 1, Math.floor(b.uv[i * 2] * b.cols)), y = Math.min(b.rows - 1, Math.floor(b.uv[i * 2 + 1] * b.rows)), o = (y * b.cols + x) * 4;
          a.array[i * 3] = px[o] / 255; a.array[i * 3 + 1] = px[o + 1] / 255; a.array[i * 3 + 2] = px[o + 2] / 255;
        }
        a.needsUpdate = true;
        await new Promise((r) => (window.requestIdleCallback || setTimeout)(r, { timeout: 300 }));
      } catch { /* that strip stays paper white */ }
    }
    gsap.to(this.boothMat.uniforms.uMix, { value: 1, duration: 1.2, ease: 'sine.inOut' });
  }

  // after the passcode, quietly decrypt every story's photos and clips (one at a time, when
  // the page is idle), so opening a story never waits on a download or a decrypt
  preloadStories() {
    const keys = [];
    for (const c of Object.values(CH)) for (const ph of c.photos || []) keys.push([ph.key, 'card']);
    for (const l of Object.values(LT)) {
      for (const v of l.videos || []) keys.push([v.key, 'full']);
      for (const ph of l.photos || []) keys.push([ph.key, 'card']);
      if (l.photo?.key) keys.push([l.photo.key, 'card']);
      if (l.tray?.key) keys.push([l.tray.key, 'card']);
    }
    const idle = (f) => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 1500 }) : setTimeout(f, 200));
    const next = () => { const k = keys.shift(); if (!k) return; media.url(k[0], k[1]).catch(() => {}).finally(() => idle(next)); };
    idle(next);
  }

  settingsPanel() {
    if (isSettingsOpen()) return;
    const w = this.walker, was = w.enabled;
    w.unlock(); w.keys.clear(); w.enabled = false; // opening it lets go of the mouse, through code
    this.label.hidden = true;
    openSettings({
      touch: this.touch,
      canReset: this.mode === 'walk',
      onReset: () => this.restart(),
      onClose: () => { if (this.mode === 'walk') w.enabled = was || true; },
    });
  }

  // back to the very beginning (Reset progress, and after the letter)
  restart({ fromLetter = false } = {}) {
    document.querySelector('.letter')?.remove();
    if (fromLetter) audio.stopSong();
    state.reset();
    try { sessionStorage.removeItem('ofy.revealed'); } catch { /* ignore */ }
    this.initReveal();
    this.undetail(0);
    this.mirrorShimmer?.kill(); this.mirrorShimmer = null;
    this.restore();
    this.refresh();
    document.body.classList.remove('is-night');
    this.post.comp.uniforms.uExposure.value = 1.12;
    const w = this.walker; w.pos.set(START.x, START.z); w.yaw = START.yaw; w.pitch = -0.04; w.enabled = false; w.unlock();
    this.view.ox = 0; this.view.oy = 0;
    player.duck(false, 'story');
    this.startPrologue({ fromReset: true });
  }

  fullscreen() {
    const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const tip = () => this.hint('Add to Home Screen for full screen', 5200);
    if (document.fullscreenElement) { document.exitFullscreen?.().catch(() => {}); return; }
    const de = document.documentElement;
    if (ios || !de.requestFullscreen) { tip(); return; }
    de.requestFullscreen({ navigationUI: 'hide' }).then(() => { if (!this.touch && this.mode === 'walk') this.walker.lock(); }).catch(tip);
  }

  // what the bottom prompts say, from what she is doing right now
  updatePrompts() {
    const w = this.walker, P = this.prompts, mode = this.mode;
    if (document.querySelector('.rooms-menu:not([hidden]), .settings.is-open')) { P.set(this.touch ? [] : [{ id: 'back', keys: ['Esc'], verb: 'Back', always: true }]); return; }
    if (mode === 'chapter' || mode === 'little') {
      const c = document.querySelector('.sheet__close'), n = document.querySelector('.note.is-open');
      const can = n || (c && c.style.visibility !== 'hidden');
      P.set(!this.touch && can ? [{ id: 'close', keys: ['Enter'], verb: 'to close', always: true }, { id: 'esc', keys: ['Esc'], verb: 'Back', always: true }] : []);
      return;
    }
    if (mode !== 'walk') { P.set([]); return; }
    const near = this.target, verb = near?.kind === 'lemon' ? 'Look closer' : 'Open';
    const items = [];
    if (this.touch) {
      items.push({ id: 'twalk', keys: ['Stick'], verb: 'Walk' }, { id: 'tlook', keys: ['Drag'], verb: 'Look' });
      if (near) items.push({ id: 'topen', keys: ['Tap'], verb });
    } else {
      const lk = keyName(w.lockKey);
      if (this.escaped && !w.locked) items.push({ id: 'relock', keys: [lk], verb: 'Look around', always: true });
      else if (!w.locked) items.push({ id: 'look', keys: ['Click'], verb: 'Look around' });
      items.push({ id: 'walk', keys: ['W', 'A', 'S', 'D'], verb: 'Walk' });
      if (w.locked) items.push({ id: 'free', keys: [lk], verb: 'Free the cursor' });
      if (near) items.push({ id: 'open', keys: ['E'], verb });
    }
    P.set(items);
  }

  // settings that apply live (none of them recompiles a shader)
  applySettings() {
    const S = settings.all(), w = this.walker;
    w.sens = S.lookSens; w.invert = S.lookInvert; w.speedK = S.walkSpeed; w.lockKey = S.lockKey;
    this.dotScale = S.dotSize;
    this.userDensity = S.density;
    const auto = matchMedia('(pointer: fine) and (min-width: 900px)').matches ? 1.25 : 1;
    document.documentElement.style.setProperty('--ui-scale', S.uiScale === 'auto' ? auto : S.uiScale / 100);
    const cl = params.has('classic') ? params.get('classic') === '1' : S.classic, vm = params.get('void') || S.void;
    if (cl !== this.classic || vm !== this.voidMode) {
      this.classic = cl; this.voidMode = vm; this.applyLook();
      if (cl) this.u.uReveal.value.set(1, 1, 1, 1);
    }
    document.body.classList.toggle('show-fps', !!S.fps);
    if (S.quality !== this.quality) this.setQuality(S.quality);
    if (w) w.reduced = reduced();
  }

  // ---------------------------------------------------------------- ui
  ui() {
    const app = $('#app');
    this.hintEl = document.createElement('p'); this.hintEl.className = `walk-hint is-gone${this.touch ? ' is-touch' : ''}`;
    this.hintEl.textContent = this.touch ? 'Drag to look, stick to move.' : 'Click to look around, WASD or arrows to walk.';
    this.label = document.createElement('button'); this.label.type = 'button'; this.label.className = 'walk-label'; this.label.hidden = true; this.label.tabIndex = -1;
    this.label.addEventListener('click', (e) => { e.stopPropagation(); this.activate(this.target); });
    this.hintEl.hidden = true; // the prompts along the bottom do this job now
    app.append(this.hintEl, this.label);
    this.prompts = makePrompts(app);
    // the reticle: a small triangle in the middle while the mouse is locked or a finger is looking around
    this.reticle = document.createElement('div'); this.reticle.className = 'reticle'; this.reticle.setAttribute('aria-hidden', 'true');
    this.reticle.innerHTML = '<svg viewBox="0 0 20 18" width="16" height="14"><path d="M10 2 L18 16 L2 16 Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
    app.append(this.reticle);
    // full screen: real full screen where the browser allows it, a tip where it does not (iPhone)
    const fs = document.createElement('button'); fs.type = 'button'; fs.className = 'hud__btn'; fs.id = 'fullscreen'; fs.hidden = true;
    fs.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="hud__label">Full screen</span>';
    fs.setAttribute('aria-label', 'Full screen'); fs.title = 'Full screen';
    fs.addEventListener('click', () => this.fullscreen());
    $('#hud').prepend(fs); this.fsBtn = fs;
    // settings: the gear, or M
    const gear = document.createElement('button'); gear.type = 'button'; gear.className = 'hud__btn hud__btn--icon settings-btn'; gear.id = 'settings-btn';
    gear.innerHTML = '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 2.8v2.6M12 18.6v2.6M21.2 12h-2.6M5.4 12H2.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8M18.5 18.5l-1.8-1.8M7.3 7.3 5.5 5.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="12" r="6.4" fill="none" stroke="currentColor" stroke-width="1.9"/></svg>';
    gear.setAttribute('aria-label', 'Settings (M)'); gear.title = 'Settings (M)';
    gear.addEventListener('click', () => this.settingsPanel()); gear.hidden = true;
    $('#hud').append(gear); this.gearBtn = gear;
    addEventListener('keydown', (e) => {
      if ((e.key !== 'm' && e.key !== 'M') || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || this.mode === 'loading' || this.mode === 'boot' || isSettingsOpen()) return;
      e.preventDefault(); this.settingsPanel();
    });
    this.dbgText = document.createElement('div'); this.dbgText.className = `walk-dbg${params.has('debug') ? ' is-debug' : ''}`; this.dbgText.setAttribute('aria-hidden', 'true'); app.append(this.dbgText);

    // a hint line for the mirror and friends
    const hint = document.createElement('p'); hint.className = 'hint is-hidden'; hint.setAttribute('aria-live', 'polite');
    app.append(hint);
    let ht = null;
    this.hint = (text, ms = 5200) => {
      clearTimeout(ht);
      if (!text) { hint.classList.add('is-hidden'); return; }
      hint.textContent = text; hint.classList.remove('is-hidden');
      if (ms) ht = setTimeout(() => hint.classList.add('is-hidden'), ms);
    };

    // medallions
    const medals = document.createElement('nav');
    medals.className = 'medals'; medals.hidden = true; medals.setAttribute('aria-label', ui.medalsLabel);
    const list = document.createElement('ol'); list.style.cssText = 'display:contents;list-style:none;margin:0;padding:0';
    this.medalEls = {};
    ALL.forEach((id, i) => {
      if (i === CHAPTERS.length) { const sep = document.createElement('li'); sep.className = 'medals__sep'; sep.setAttribute('aria-hidden', 'true'); list.append(sep); }
      const li = document.createElement('li'); li.style.display = 'contents';
      const svg = medalSVG(); svg.classList.add('medal'); svg.setAttribute('role', 'img'); li.append(svg);
      this.medalEls[id] = { svg, name: CH[id]?.title || LT[id]?.title };
      list.append(li);
    });
    medals.append(list);
    const count = document.createElement('span'); count.className = 'medals__count'; medals.append(count);
    // (no lemon counter: the lemons are a hidden easter egg; progress is saved quietly)
    app.append(medals);
    this.medals = medals; this.medalCount = count;

    // keyboard path: every spot as a button (Tab to it, Enter to open), and the rooms
    const nav = document.createElement('nav'); nav.className = 'walk-spots'; nav.setAttribute('aria-label', 'Things in the apartment'); nav.hidden = true;
    this.spotBtns = {};
    for (const [id, s] of Object.entries(this.spots)) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'walk-spot'; b.textContent = s.label;
      b.addEventListener('click', () => this.openSpot(id));
      nav.append(b); this.spotBtns[id] = b;
    }
    app.append(nav); this.spotNav = nav;

    const hud = $('#hud');
    const rooms = document.createElement('button'); rooms.type = 'button'; rooms.className = 'hud__btn'; rooms.id = 'rooms'; rooms.hidden = true; rooms.title = 'Rooms';
    rooms.setAttribute('aria-haspopup', 'true'); rooms.setAttribute('aria-expanded', 'false');
    rooms.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10v8.5h11V10"/><path d="M10.5 18.5v-4.5h3v4.5"/></svg><span class="hud__label">Rooms</span>';
    hud.prepend(rooms);
    const menu = document.createElement('div'); menu.className = 'rooms-menu'; menu.hidden = true; menu.setAttribute('role', 'menu');
    for (const [id, r] of Object.entries(ROOM_POSES)) {
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.textContent = r.label;
      b.addEventListener('click', () => { closeMenu(); this.goRoom(id); });
      menu.append(b);
    }
    app.append(menu);
    const closeMenu = () => { menu.hidden = true; rooms.setAttribute('aria-expanded', 'false'); };
    rooms.addEventListener('click', (e) => {
      e.stopPropagation(); audio.play('tap');
      const open = menu.hidden; menu.hidden = !open; rooms.setAttribute('aria-expanded', String(open));
      if (open) { this.walker.release(); menu.querySelector('button').focus({ preventScroll: true }); }
    });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { closeMenu(); rooms.focus(); } });
    addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target) && e.target !== rooms) closeMenu(); });
    this.roomsBtn = rooms;

    // read as text (pauses the walking while it is open)
    $('#readtext').addEventListener('click', () => {
      const prev = document.activeElement;
      this.walker.release(); document.body.classList.add('is-modal');
      openTextView({ onClose: () => { document.body.classList.remove('is-modal'); prev?.focus?.(); } });
    });

    // E (or Enter) opens what is highlighted
    addEventListener('keydown', (e) => {
      if (this.mode !== 'walk' || e.repeat || document.body.classList.contains('is-modal')) return;
      if (e.target.closest?.(e.key === 'Enter' ? 'input,textarea,button,a,[role=dialog]' : 'input,textarea,[role=dialog]')) return;
      if ((e.key === 'e' || e.key === 'E' || e.key === 'Enter') && this.target) { e.preventDefault(); this.activate(this.target); }
    });

    state.on(() => this.refresh());
    this.refresh();
  }

  refresh() {
    const s = state.get();
    this.tintShafts();
    let n = 0;
    for (const id of ALL) {
      const done = s.done.includes(id); if (done) n++;
      const m = this.medalEls[id];
      m.svg.classList.toggle('is-done', done);
      m.svg.setAttribute('aria-label', `${m.name}: ${done ? 'opened' : 'not yet'}`);
    }
    this.medalCount.textContent = `${n}/10`;
    for (const [id, b] of Object.entries(this.spotBtns)) {
      const locked = id === 'c7' && !state.mirrorOpen();
      b.textContent = `${this.spots[id].label}${locked ? ' (locked for now)' : s.done.includes(id) && id !== 'c7' ? ' (opened)' : ''}`;
    }
    for (const [id, l] of Object.entries(this.lemonObjs)) l.visible = !state.hasLemon(id) && this.lemonOut(id);
    if (state.isDone('c5') || state.hasLemon('tub')) this.openCurtain(false);
  }

  // the tub's lemon only exists once the tub chapter is done (the curtain is open)
  lemonOut(id) { return id !== 'tub' || state.isDone('c5') || state.hasLemon('tub'); }
  openCurtain(animate = true) {
    const c = this.objs.tub.userData.curtain;
    if (c.userData.open) return;
    c.userData.open = true;
    const to = { x: 0.22 }, px = c.position.x - 0.58; // bunched up at the end of the rail
    if (!animate || reduced()) { c.scale.x = to.x; c.position.x = px; return; }
    audio.play('curtain');
    gsap.to(c.scale, { x: to.x, duration: 1.4, ease: 'power2.inOut' });
    gsap.to(c.position, { x: px, duration: 1.4, ease: 'power2.inOut' });
    const l = this.lemonObjs.tub;
    if (l && !state.hasLemon('tub')) { l.visible = true; l.scale.setScalar(0.01); gsap.to(l.scale, { x: 1, y: 1, z: 1, duration: 0.6, delay: 1.1, ease: 'back.out(2)' }); }
  }

  // ?debug=range: rulers at the three caps (surface, furniture, key object) a step in
  // front of her, sliders that change the caps live, a button that holds every heavy group
  // at the top, and the measured counter, couch seat and mug in the console
  rangeDebug() {
    if (this._range || params.get('debug') !== 'range') return;
    const u = this.u.uHeavy.value, top = (o) => new THREE.Box3().setFromObject(o).max.y;
    const mugH = (() => { let h = 0; this.objs.gaming.traverse((o) => { if (o.isMesh && o.geometry.type === 'CylinderGeometry' && o.geometry.parameters.radiusTop === 0.04) h = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).y; }); return h; })();
    const seat = Math.max(...this.objs.couch.userData.cushions.map(top));
    // the worktop: the highest thin, wide slab of the counter run under 1.2 m (not its wall shelf)
    let work = 0; this.objs.counter.traverse((o) => { if (!o.isMesh) return; const b = new THREE.Box3().setFromObject(o), z = b.getSize(new THREE.Vector3()); if (z.y < 0.08 && z.x > 1 && b.max.y < 1.2) work = Math.max(work, b.max.y); });
    console.log(`range: counter top ${work.toFixed(3)} m, couch seat ${seat.toFixed(3)} m, mug ${mugH.toFixed(3)} m · caps: surfaces ${u.y} m, furniture ${u.z} m, key objects ${u.w} m`);
    const cols = ['#E8C77A', '#BC96E6', '#A4031F'], bars = [];
    [u.y, u.z, u.w].forEach((h, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.025, 1, 0.025), new THREE.MeshBasicMaterial({ color: cols[i] })); this.root.add(m); bars.push(m); });
    // the rulers stand on the floor a step and a half in front of her, wherever she is
    const fit = () => {
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.cam.quaternion).setY(0).normalize(), side = new THREE.Vector3(-fwd.z, 0, fwd.x);
      bars.forEach((m, i) => { const h = Math.max(0.005, [u.y, u.z, u.w][i]); m.position.copy(this.cam.position).addScaledVector(fwd, 1.4).addScaledVector(side, (i - 1) * 0.3); m.scale.y = h; m.position.y = h / 2; });
    };
    fit();
    const el = document.createElement('div'); el.className = 'range-dbg';
    el.style.cssText = 'position:fixed;z-index:60;left:12px;bottom:12px;padding:10px 12px;border-radius:12px;background:rgba(251,243,238,.95);font:12px var(--sans);color:#55286F;display:grid;gap:6px;';
    const row = (label, k, col) => {
      const r = document.createElement('label'); r.style.cssText = 'display:grid;grid-template-columns:14px 80px 140px 50px;align-items:center;gap:6px;';
      r.innerHTML = `<span style="color:${col}">■</span><span>${label}</span>`;
      const inp = document.createElement('input'); inp.type = 'range'; inp.min = 0; inp.max = 1.5; inp.step = 0.01; inp.value = u[k];
      const out = document.createElement('output'); out.textContent = `${(+u[k]).toFixed(2)} m`;
      inp.oninput = () => { u[k] = +inp.value; out.textContent = `${u[k].toFixed(2)} m`; fit(); };
      r.append(inp, out); el.append(r);
    };
    row('surfaces', 'y', cols[0]); row('furniture', 'z', cols[1]); row('key objects', 'w', cols[2]);
    const hold = document.createElement('button'); hold.type = 'button'; hold.textContent = 'Hold every group at the top';
    hold.onclick = () => { fit(); this.dbgLift = !this.dbgLift; hold.textContent = this.dbgLift ? 'Let them go' : 'Hold every group at the top'; };
    el.append(hold); document.getElementById('app').append(el);
    this._range = { el, bars };
  }

  enterWalk() {
    this.rangeDebug();
    dispatchEvent(new Event('ofy:hub'));
    state.set('seenPrologue', true);
    this.mode = 'walk';
    this.walker.enabled = true;
    if (!this.tones) { this.tones = true; audio.roomTones(); }
    audio.play('handle', { volume: 0.5, delay: 0.3 }); // she has just come in the front door
    this.hintEl.classList.remove('is-gone'); this.walker.moved = false;
    this.medals.hidden = false; this.spotNav.hidden = false; this.roomsBtn.hidden = false;
    $('#readtext').hidden = false; this.fsBtn.hidden = false;
    this.checkMirror(false);
  }

  // ---------------------------------------------------------------- targets
  // Spots and lemons she can reach: a centre and radius for each (taken once; the
  // objects that move only move a little, and only inside their own chapter).
  targets() {
    if (this._targets) return this._targets;
    const T = [];
    const sphere = (objs) => { const b = new THREE.Box3(); objs.forEach((o) => b.expandByObject(o)); return b.getBoundingSphere(new THREE.Sphere()); };
    for (const [id, s] of Object.entries(this.spots)) {
      const objs = [this.objs[s.obj], ...(s.also || []).map((k) => this.objs[k])];
      T.push({ kind: 'spot', id, sph: sphere(objs), reach: REACH, cone: 0.8, own: ownOf(objs) });
    }
    for (const [id, l] of Object.entries(this.lemonObjs)) T.push({ kind: 'lemon', id, obj: l, sph: sphere([l]), reach: REACH, cone: 0.93, own: ownOf([l]) });
    return (this._targets = T);
  }

  // Line of sight: rays from the eye to a few points on the target, against every solid
  // surface (the same meshes that write the invisible depth layer, and the walls),
  // ignoring the target's own meshes. Visible if any of them gets through.
  seen(t) {
    const eye = this.cam.position, rc = this._los ||= new THREE.Raycaster();
    this._solid ||= this.meshes.filter((m) => { const lk = m.userData.look; return lk.kind !== 'glass' && !lk.fade; });
    const c = t.sph.center, r = t.sph.radius;
    for (const o of [[0, 0, 0], [0, 0.45, 0], [0.35, 0.1, 0], [-0.35, 0.1, 0]]) {
      const p = V2.set(c.x + o[0] * r, c.y + o[1] * r, c.z + o[2] * r);
      const dir = p.sub(eye); const d = dir.length(); dir.divideScalar(d);
      rc.set(eye, dir); rc.near = 0; rc.far = d;
      const hits = rc.intersectObjects(this._solid, false);
      if (!hits.some((h) => !t.own.has(h.object))) return true;
    }
    return false;
  }
  // how far she is from it: from the eye to the nearest side of the target
  reachOf(t) { return Math.max(0, t.sph.center.distanceTo(this.cam.position) - t.sph.radius * 0.6); }

  // the nearest thing within reach that she is roughly looking at, and not behind a wall
  pick() {
    const fwd = V.set(0, 0, -1).applyQuaternion(this.cam.quaternion).clone();
    const eye = this.cam.position;
    let best = null, bs = -1;
    for (const t of this.targets()) {
      if (t.kind === 'lemon' && (state.hasLemon(t.id) || !this.lemonOut(t.id))) continue;
      const d = t.sph.center.distanceTo(eye);
      if (this.reachOf(t) > t.reach) continue; // out of reach: no hover, no tint
      const dot = V.copy(t.sph.center).sub(eye).normalize().dot(fwd);
      const cone = Math.min(t.cone, Math.cos(Math.atan2(t.sph.radius, d) + Math.acos(t.cone)));
      if (dot < cone) continue;
      const score = dot - d * 0.06 + (t.kind === 'lemon' ? 0.05 : 0);
      if (score > bs) { bs = score; best = t; }
    }
    if (best && !this.seen(best)) best = null; // never through a wall or a cabinet
    return best;
  }

  highlight() {
    if (this.frame % 4 === 0) this.target = this.mode === 'walk' ? this.pick() : null;
    const tgt = this.target;
    for (const [key, m] of Object.entries(this.groupU)) {
      const on = tgt && key === (tgt.kind === 'spot' ? tgt.id : `lemon:${tgt.id}`);
      const u = m.uniforms.uPulse; u.value += ((on ? 1 : 0) - u.value) * 0.12;
    }
    if (!tgt) { this.label.hidden = true; return; }
    V.copy(tgt.sph.center); V.y += tgt.sph.radius * 0.7; V.project(this.cam);
    const x = (V.x * 0.5 + 0.5) * innerWidth, y = (-V.y * 0.5 + 0.5) * innerHeight;
    let text;
    if (tgt.kind === 'lemon') text = 'a lemon';
    else {
      const s = this.spots[tgt.id];
      text = tgt.id === 'c7' && !state.mirrorOpen() ? `${s.tip} (not yet)` : s.tip;
    }
    const key = this.touch ? 'tap' : 'E';
    this.label.hidden = false;
    this.label.innerHTML = `${text}<span class="walk-label__key">${key}</span>`;
    this.label.setAttribute('aria-label', tgt.kind === 'lemon' ? ui.lemonLabel : this.spots[tgt.id].label);
    // keep it under the top controls (medallions, music pill, buttons)
    if (this.frame % 30 === 0 || this.topBar == null) {
      let b = 0;
      for (const el of document.querySelectorAll('.hud, .medals, .pill')) { if (el.hidden) continue; const r = el.getBoundingClientRect(); if (r.height && r.top < innerHeight * 0.3) b = Math.max(b, r.bottom); }
      this.topBar = b;
    }
    const minY = this.topBar + 8 + this.label.offsetHeight * 1.2;
    this.label.style.transform = `translate(${Math.min(innerWidth - 60, Math.max(60, x)).toFixed(0)}px, ${Math.max(minY, y).toFixed(0)}px) translate(-50%, -120%)`;
  }

  activate(t) {
    if (!t || this.mode !== 'walk') return;
    this.prompts.used(this.touch ? 'topen' : 'open');
    if (t.kind === 'lemon') this.lemon(t.id);
    else this.openSpot(t.id);
  }

  // A tap tests the ray against simple shapes: each target's bounding sphere, then
  // only the walls and floor (box meshes) for what is in the way. Cheap enough that
  // the tap itself never stalls.
  tap(x, y) {
    if (this.mode !== 'walk') return;
    const rc = this._rc ||= new THREE.Raycaster();
    rc.far = 12;
    rc.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), this.cam);
    this._shell ||= this.meshes.filter((m) => { const k = m.userData.look.kind; return k === 'wall' || k === 'floor'; });
    const wall = rc.intersectObjects(this._shell, false)[0];
    const far = wall ? wall.distance : 12;
    let best = null, bd = far;
    const hit = new THREE.Vector3();
    for (const t of this.targets()) {
      if (t.kind === 'lemon' && (state.hasLemon(t.id) || !this.lemonOut(t.id))) continue;
      // a little smaller than the bounding sphere, so a near miss stays a miss
      const sph = this._sph ||= new THREE.Sphere();
      sph.center.copy(t.sph.center); sph.radius = t.sph.radius * 0.8;
      if (!rc.ray.intersectSphere(sph, hit)) continue;
      const d = hit.distanceTo(rc.ray.origin);
      if (d < bd) { bd = d; best = { t, p: hit.clone() }; }
    }
    // only within reach (2 m) and in plain sight
    if (best && (this.reachOf(best.t) > best.t.reach || !this.seen(best.t))) best = null;
    if (best) {
      this.rip(best.p, 0.9);
      if (best.t.kind === 'lemon') this.lemon(best.t.id);
      else this.openSpot(best.t.id);
    } else if (wall) this.rip(wall.point, 0.9);
  }

  // A drag leaves a wake: each frame the point under the finger (on the walls and floor) is
  // added to a short path in the world, and the shader runs one wave along all of it.
  dragWake() {
    const u = this.u, P = u.uPath.value, box = u.uPathBox.value, lk = this.walker.look;
    if (lk?.moved && !this.walker.locked && this.mode === 'walk' && !reduced()) {
      const rc = this._rc ||= new THREE.Raycaster();
      rc.far = 12;
      rc.setFromCamera(V2.set((lk.x / innerWidth) * 2 - 1, -(lk.y / innerHeight) * 2 + 1, 0), this.cam);
      this._shell ||= this.meshes.filter((m) => { const k = m.userData.look.kind; return k === 'wall' || k === 'floor'; });
      const hit = rc.intersectObjects(this._shell, false)[0];
      const last = P[P.length - 1];
      if (hit) {
        const q = hit.point, d = last.w > -50 ? Math.hypot(q.x - last.x, q.y - last.y, q.z - last.z) : 9;
        if (d > 0.07 || (this.clock - last.w > 0.12 && d > 0.015)) {
          for (let i = 0; i < P.length - 1; i++) P[i].copy(P[i + 1]);
          last.set(q.x, q.y, q.z, this.clock);
        }
      }
    }
    // the sphere the shader tests first: around every point still making waves
    let n = 0, cx = 0, cy = 0, cz = 0;
    for (const p of P) if (p.w > -50 && this.clock - p.w < 2.9) { n++; cx += p.x; cy += p.y; cz += p.z; }
    if (!n) { box.w = 0; return; }
    cx /= n; cy /= n; cz /= n;
    let rr = 0; for (const p of P) if (p.w > -50 && this.clock - p.w < 2.9) rr = Math.max(rr, Math.hypot(p.x - cx, p.y - cy, p.z - cz));
    box.set(cx, cy, cz, rr + 3.5);
  }

  rip(p, amp = 1, u = this.u) { u.uRip.value[this.ripI++ % 4].set(p.x, p.y, p.z, this.clock - (1 - Math.min(1, amp)) * 0.3); }

  // screen position (css px) of an object + local offset
  project(obj, off = [0, 0, 0]) {
    obj.updateMatrixWorld();
    V.set(...off).applyMatrix4(obj.matrixWorld).project(this.cam);
    return { x: (V.x * 0.5 + 0.5) * innerWidth, y: (-V.y * 0.5 + 0.5) * innerHeight, z: V.z };
  }
  worldPos(obj, off = [0, 0, 0]) { obj.updateMatrixWorld(); return new THREE.Vector3(...off).applyMatrix4(obj.matrixWorld); }

  goRoom(id) {
    if (this.mode !== 'walk') return;
    const r = ROOM_POSES[id], w = this.walker;
    this.reveal(id);
    this.mode = 'glide'; w.enabled = false;
    const to = { x: r.x, z: r.z, yaw: r.yaw };
    const done = () => { this.mode = 'walk'; w.enabled = true; };
    if (reduced()) {
      gsap.timeline({ onComplete: done }).to(this.u.uGlobalFade, { value: 0, duration: 0.25 })
        .add(() => { w.pos.set(to.x, to.z); w.yaw = to.yaw; w.pitch = -0.04; w.update(0.016); }).to(this.u.uGlobalFade, { value: 1, duration: 0.35 });
      return;
    }
    // the shortest way round for the heading
    let dy = (to.yaw - w.yaw) % (Math.PI * 2); if (dy > Math.PI) dy -= Math.PI * 2; if (dy < -Math.PI) dy += Math.PI * 2;
    const g = { x: w.pos.x, z: w.pos.y, yaw: w.yaw, pitch: w.pitch };
    const dist = Math.hypot(to.x - g.x, to.z - g.z);
    gsap.to(g, { x: to.x, z: to.z, yaw: w.yaw + dy, pitch: -0.04, duration: Math.min(2.2, 0.8 + dist * 0.22), ease: 'power2.inOut',
      onUpdate: () => { w.pos.set(g.x, g.z); w.yaw = g.yaw; w.pitch = g.pitch; }, onComplete: done });
    gsap.timeline().to(this.u.uGlobalFade, { value: 0.55, duration: 0.4 }).to(this.u.uGlobalFade, { value: 1, duration: 0.6 }, '+=0.4');
  }

  // ---------------------------------------------------------------- chapters
  viewPose(spot, little) {
    const v = spot.view, look = new THREE.Vector3(...v.look);
    const w = innerWidth, h = innerHeight, portrait = w / h < 0.85, landPhone = h < 500 && w > h;
    let k = portrait ? 1.3 : landPhone ? 1.05 : 1;
    // backing off for a narrow screen must not put the camera in a wall: stay 0.4 m
    // inside the room the object is in
    const B = { bedroom: [0, 4.2, 0, 3.8], bath: [4.2, 6.2, 0, 3.8], kitchen: [6.2, 9.6, 0, 3.8], living: [0, 9.6, 3.8, 8] }[roomOf(look.x, look.z)];
    const d = new THREE.Vector3(...v.pos).sub(look), M = 0.4;
    for (const [c, lo, hi] of [['x', B[0], B[1]], ['z', B[2], B[3]]]) {
      if (Math.abs(d[c]) < 1e-4) continue;
      const lim = (d[c] > 0 ? hi - M : lo + M) - look[c];
      if (lim / d[c] > 0) k = Math.max(1, Math.min(k, lim / d[c]));
    }
    const pos = d.multiplyScalar(k).add(look);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, look, new THREE.Vector3(0, 1, 0)));
    // keep the object in the clear part of the screen: left of the desktop panel
    // (clamp(420, 30vw, 560) wide), above the phone sheet (45% high, under the top buttons)
    // small stories: the card on the right (28% wide, 52 px in), so the object sits in the
    // left two thirds, never under the card and never at the screen center; on a phone the
    // bottom sheet is 46% high
    const desk = w >= 900 && w >= h;
    const panel = little ? Math.max(340, w * 0.28) + 52 : Math.min(560, Math.max(420, w * 0.3));
    const ox = desk ? panel / (2 * w) : landPhone ? 0.22 : 0;
    const oy = desk ? 0 : landPhone ? 0 : portrait ? (little ? 0.19 : 0.165) : 0.2;
    return { pos, q, ox, oy };
  }

  glide(to, dur) {
    const from = { pos: this.cam.position.clone(), q: this.cam.quaternion.clone(), ox: this.view.ox, oy: this.view.oy };
    const set = (e) => {
      this.cam.position.lerpVectors(from.pos, to.pos, e);
      this.cam.quaternion.slerpQuaternions(from.q, to.q, e);
      this.view.ox = from.ox + (to.ox - from.ox) * e; this.view.oy = from.oy + (to.oy - from.oy) * e;
    };
    return new Promise((res) => {
      if (reduced()) {
        gsap.timeline({ onComplete: res }).to(this.u.uGlobalFade, { value: 0, duration: 0.25 }).add(() => set(1)).to(this.u.uGlobalFade, { value: 1, duration: 0.35 });
        return;
      }
      const g = { t: 0 };
      gsap.to(g, { t: 1, duration: dur, ease: 'power2.inOut', onUpdate: () => set(g.t), onComplete: res });
    });
  }

  async openSpot(id) {
    if (this.mode !== 'walk') return;
    const spot = this.spots[id];
    this.reveal(roomOf(spot.view.look[0], spot.view.look[2]));
    if (id === 'c7' && !state.mirrorOpen()) {
      audio.play('locked');
      this.hint(ui.mirrorLocked, 3600);
      this.rip(this.worldPos(this.objs.mirror, [0, 0.36, 0]), 0.5);
      return;
    }
    this.mode = 'chapter';
    this.walker.release(); this.walker.enabled = false;
    this.hint(null); this.label.hidden = true; this.target = null; this.hintEl.classList.add('is-gone');
    this.spotNav.hidden = true; this.roomsBtn.hidden = true;
    audio.play('tap');
    const isLittle = LITTLE.includes(id);
    player.duck(true, 'story'); // the music steps back while she reads (lemons never do this)
    const byKey = document.activeElement === this.spotBtns[id];
    const back = { pos: this.cam.position.clone(), q: this.cam.quaternion.clone(), ox: 0, oy: 0 };
    this.detail(new THREE.Vector3(...spot.view.look), spot.view.r || 1.25, 5, id);
    await this.glide(this.viewPose(spot, isLittle), isLittle ? 1.1 : 1.4);
    const ctx = this.ctx();
    try { if (isLittle) await runLittle(id, ctx); else await runChapter(id, ctx); } catch (e) { console.error(e); }
    this.chTick = null; this.onTap = null;
    if (id !== 'c7') player.duck(false, 'story');
    this.prompts.used('close');
    if (id === 'c7') { state.markDone('c7'); this.toLetter(); return; }
    const first = state.markDone(id);
    if (id === 'c5') { this.openCurtain(true); await new Promise((r) => setTimeout(r, reduced() ? 300 : 1900)); }
    this.undetail(1.1);
    await this.glide(back, 1.1);
    this.mode = 'walk';
    this.walker.enabled = true;
    this.spotNav.hidden = false; this.roomsBtn.hidden = false;
    if (byKey) this.spotBtns[id].focus({ preventScroll: true });
    else if (document.activeElement === document.body || !document.activeElement) this.r.domElement.focus?.();
    if (first) {
      audio.play('complete');
      const m = this.medalEls[id].svg.getBoundingClientRect();
      sparkle(m.left + m.width / 2, m.top + m.height / 2, 5, 30);
      if (state.mirrorOpen()) setTimeout(() => this.checkMirror(true), 700);
    }
  }

  checkMirror(announce = true) {
    if (!state.mirrorOpen() || this.mirrorShimmer) return;
    const ringU = this.objs.mirror.userData.ring.userData.pts.material.uniforms.uGlow;
    this.mirrorShimmer = gsap.to(ringU, { value: 0.35, duration: 1.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    this.light('ring', 0.35, 1.6);
    if (announce) {
      audio.play('chime', { delay: 0.6 });
      this.hint(ui.mirrorOpen, 5000);
      this.rip(this.worldPos(this.objs.mirror, [0, 0.36, 0]), 1.2);
    }
  }

  // Close-up detail: a finer layer of points (k times the density, smaller dots)
  // inside a sphere around what the camera looks at; the coarse points there fade out.
  // A finer layer of dots on the object being read about. Built for every spot
  // during the warm-up and kept hidden, so opening a story samples nothing.
  detail(center, R, k = 5, id = null) {
    this.undetail(0);
    this.detailCache ||= new Map();
    let d = id && this.detailCache.get(id);
    if (!d) { d = this.buildDetail(center, R, k); if (id) { d.cached = true; this.detailCache.set(id, d); } }
    d.layer.forEach((p) => { p.visible = true; });
    this.detailLayer = d;
    this.u.uHole.value.set(center.x, center.y, center.z, 0);
    gsap.to(this.u.uHole.value, { w: R, duration: reduced() ? 0.01 : 1.2, ease: 'sine.inOut', delay: reduced() ? 0 : 0.3 });
  }

  buildDetail(center, R, k = 5) {
    const t0 = performance.now();
    const keepIn = (p, n, m) => p.distanceTo(center) < R + 0.02 && this.keep(p, n, m);
    const sph = new THREE.Sphere(), layer = [];
    const mats = new Map();
    // what is inside, and how much finer we can afford (capped, so a close-up costs little)
    const near = [];
    let wa = 0;
    for (const m of this.meshes) {
      const base = m.userData.ptsMat; if (!base) continue;
      m.geometry.boundingSphere || m.geometry.computeBoundingSphere();
      sph.copy(m.geometry.boundingSphere).applyMatrix4(m.matrixWorld);
      if (sph.center.distanceTo(center) > R + sph.radius) continue;
      weightedArea([m], keepIn);
      if (m.userData.keep < 0.03) { delete m.userData.sampler; continue; }
      near.push(m); wa += m.userData.area * m.userData.keep * m.userData.dens;
    }
    const cap = this.phone ? 22000 : 42000;
    k = Math.max(1.5, Math.min(k, cap / (this.perM2 * wa)));
    for (const m of near) {
      const base = m.userData.ptsMat;
      if (!mats.has(base)) { const dm = base.clone(); dm.uniforms = { ...base.uniforms, uHoleMode: { value: -1 }, uSizeMul: { value: 1 / Math.sqrt(k) } }; mats.set(base, dm); }
      const km = k; // finer dots, same spacing-to-size ratio as the room
      const pts = sampleMesh(m, this.perM2 * km, mats.get(base), this.lightFn, keepIn);
      if (m.userData.look.fade) pts.renderOrder = 4;
      const aB = pts.geometry.attributes.aB; for (let i = 0; i < aB.count; i++) aB.setZ(i, aB.getZ(i) / Math.sqrt(km));
      layer.push(pts);
    }
    layer.forEach((p) => { p.visible = false; });
    if (params.has('debug')) console.log(`detail: ${layer.reduce((a, p) => a + p.userData.count, 0)} pts in ${Math.round(performance.now() - t0)} ms`);
    return { layer, mats: [...mats.values()] };
  }
  undetail(dur = 1) {
    const d = this.detailLayer; if (!d) return;
    this.detailLayer = null;
    const drop = () => {
      if (d.cached) { d.layer.forEach((p) => { p.visible = false; }); return; }
      d.layer.forEach((p) => { p.parent?.remove(p); p.geometry.dispose(); }); d.mats.forEach((m) => m.dispose());
    };
    gsap.killTweensOf(this.u.uHole.value);
    if (!dur) { this.u.uHole.value.w = 0; drop(); return; }
    gsap.to(this.u.uHole.value, { w: 0, duration: dur, ease: 'sine.inOut', onComplete: drop });
  }

  ctxOwn(obj) { const out = []; obj.traverse((o) => { if (o.isMesh && o.userData.look?.own) out.push(o.userData.pts.material.uniforms); }); return out; }

  light(id, k, dur = 1) { const l = this.lights.find((x) => x.id === id); if (l) gsap.to(l, { k, duration: dur, ease: 'sine.inOut' }); }

  // Light shafts through the three windows: soft additive beams that drift, in
  // a color that follows the story (the last thing she opened tints the light).
  shafts() {
    const sun = this.u.uSunDir.value.clone();
    const into = new THREE.Vector3(0.12, -0.42, 1).normalize(); // north windows: soft sky light falling into the room
    const wins = [
      { x0: 1.25, x1: 2.25, y0: 1.25, y1: 2.25, z: 0.05, d: into, len: 3.0 },
      { x0: 7.45, x1: 8.55, y0: 1.15, y1: 2.15, z: 0.05, d: into, len: 2.6 },
      { x0: 3.8, x1: 6.0, y0: 0.85, y1: 2.3, z: D_ - 0.05, d: sun.clone().negate(), len: 0 },
    ];
    this.shaftU = { uCol: { value: new THREE.Color('#FFE6C4') }, uTime: this.u.uClock, uI: { value: 0.11 }, uFade: this.u.uGlobalFade };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.shaftU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float aT; varying float vT; varying vec3 vW, vN; void main(){ vT = aT; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform vec3 uCol; uniform float uTime, uI, uFade; varying float vT; varying vec3 vW, vN;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main(){
          vec3 v = normalize(cameraPosition - vW);
          float edge = pow(1.0 - abs(dot(v, normalize(vN))), 1.5); // thin at the sides, like dust catching light
          float fall = smoothstep(0.0, 0.12, vT) * (1.0 - smoothstep(0.55, 1.0, vT));
          float n = 0.65 + 0.35 * vn(vW.xz * 3.0 + vW.y * 2.0 + uTime * 0.12);
          float a = (0.35 + 0.65 * (1.0 - edge)) * fall * n * uI * uFade;
          gl_FragColor = vec4(uCol * a, 1.0);
        }`,
    });
    for (const w of wins) {
      const c = [[w.x0, w.y0], [w.x1, w.y0], [w.x1, w.y1], [w.x0, w.y1]].map(([x, y]) => new THREE.Vector3(x, y, w.z));
      const far = c.map((p) => { const L = w.len || Math.min(6, (p.y + 0.02) / -w.d.y); return p.clone().addScaledVector(w.d, L); });
      const pos = [], t = [];
      const quad = (a, b, cc, d, ta, tb) => { pos.push(...a, ...b, ...cc, ...a, ...cc, ...d); t.push(ta, ta, tb, ta, tb, tb); };
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(c[i].toArray(), c[j].toArray(), far[j].toArray(), far[i].toArray(), 0, 1); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(t, 1));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); m.renderOrder = 1; m.frustumCulled = false;
      this.scene.add(m);
    }
    this.dust(wins);
    this.tintShafts(false);
  }

  tintShafts(animate = true) {
    if (!this.shaftU) return;
    const s = state.get();
    const last = s.done[s.done.length - 1];
    const hex = s.letter ? '#C9A8F0' : state.mirrorOpen() ? '#F6D9A0' : (STORY_LIGHT[last] || '#FFE6C4');
    const c = new THREE.Color(hex), u = this.shaftU.uCol.value;
    if (animate) gsap.to(u, { r: c.r, g: c.g, b: c.b, duration: 3, ease: 'sine.inOut' }); else u.copy(c);
  }

  // a small soft cloud of points (steam, drops)
  puff({ color = '#FFFFFF', size = 0.01, r = 0.05, n = 40, additive = true } = {}) {
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(Math.cbrt(Math.random()) * r); pos.set([v.x, v.y, v.z], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const u = { uCol: { value: new THREE.Color(color) }, uOpacity: { value: 1 }, uSize: { value: size }, uProj: this.u.uProj };
    const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: 'uniform float uSize, uProj; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uSize * uProj / -mv.z, 1.0, 40.0); }',
      fragmentShader: `uniform vec3 uCol; uniform float uOpacity; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; float a = (1.0 - d * 2.0) * uOpacity; gl_FragColor = vec4(uCol * ${additive ? 'a * 0.6' : '1.0'}, ${additive ? '1.0' : 'a'}); }` });
    const obj = new THREE.Points(g, m); obj.frustumCulled = false; obj.renderOrder = 2;
    this.scene.add(obj);
    return { obj, u, dispose: () => { this.scene.remove(obj); g.dispose(); m.dispose(); } };
  }

  ctx() {
    const own = (mesh) => mesh.userData.pts.material.uniforms;
    return {
      app: this, objs: this.objs, apt: { root: this.root }, u: this.u,
      U: own,
      Us: (obj) => this.ctxOwn(obj),
      project: (o, off) => this.project(o, off),
      rip: (p, amp) => this.rip(p, amp),
      light: (id, k, dur) => this.light(id, k, dur),
      puff: (o) => this.puff(o),
      setTick: (fn) => { this.chTick = fn; },
      // a short camera move inside a story (the clock turns the view square to its dial);
      // skipped under reduce motion, where the story view simply stays
      glide: (view, dur = 1) => (reduced() ? Promise.resolve() : this.glide(this.viewPose({ view }, false), dur)),
    };
  }

  // ---------------------------------------------------------------- lemons
  lemon(id) {
    if (!state.addLemon(id)) return;
    const l = this.lemonObjs[id];
    const p = this.project(l, [0, 0.03, 0]);
    audio.play('pluck');
    this.sparkle3(l, [0, 0.03, 0], { size: 0.8 });
    this.rip(this.worldPos(l), 0.8);
    gsap.to(l.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.35, ease: 'back.in(2)', onComplete: () => { l.visible = false; l.scale.set(1, 1, 1); } });
    const n = LEMON.ids.filter((x) => state.hasLemon(x)).length;
    lemonNote(n === LEMON.ids.length ? LEMON.all : LEMON.found); // no count: she never learns how many there are
    this.target = null;
  }

  // now and then one lemon she hasn't found catches the light
  glint() {
    if (this.mode !== 'walk' || reduced()) return;
    const eye = this.cam.position, fwd = V.set(0, 0, -1).applyQuaternion(this.cam.quaternion).clone();
    const cand = Object.entries(this.lemonObjs).filter(([id, l]) => {
      if (state.hasLemon(id) || !this.lemonOut(id)) return false;
      const c = this.worldPos(l, [0, 0.03, 0]), d = c.distanceTo(eye);
      return d < 6 && c.sub(eye).normalize().dot(fwd) > 0.6;
    });
    if (!cand.length) return;
    const [, l] = cand[Math.floor(Math.random() * cand.length)];
    const s = this.spk, i = s.i++ % s.N, c = this.worldPos(l, [0.01, 0.06, 0]);
    s.pos.set([c.x, c.y, c.z], i * 3); s.t0[i] = this.clock; s.size[i] = 0.05;
    const g = this.spkPts.geometry; g.attributes.position.needsUpdate = true; g.attributes.t0.needsUpdate = true; g.attributes.sz.needsUpdate = true;
  }

  // ---------------------------------------------------------------- letter + reset
  async toLetter() {
    dispatchEvent(new Event('ofy:leave-hub'));
    this.mode = 'letter';
    state.set('letter', true);
    this.medals.hidden = true; this.spotNav.hidden = true; this.roomsBtn.hidden = true;
    audio.stopSong();
    audio.play('page', { delay: 0.5 });
    audio.playSong('letter');
    document.body.classList.add('is-night');
    this.undetail(3);
    // ease back from the mirror, the room dims to lilac
    const v = this.viewPose({ view: { pos: [3.35, 1.55, 2.6], look: [3.0, 1.1, 0.3] } }, true);
    this.glide({ ...v, ox: 0, oy: 0 }, 4);
    gsap.to(this.u.uGlobalFade, { value: 0.5, duration: 3, ease: 'sine.inOut' });
    gsap.to(this.post.comp.uniforms.uExposure, { value: 0.9, duration: 3 });
    await new Promise((r) => setTimeout(r, reduced() ? 900 : 2200));
    const yesBtn = await openLetter();
    // reset: sparkle, the points let go, back to the start with sound still on
    const r = yesBtn.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    audio.play('burst', { delay: 0.05 });
    sparkle(cx, cy, 14, 120);
    for (let k = 0; k < 4; k++) setTimeout(() => this.rip(this.cam.position.clone().add(V.set(0, 0, -1.5).applyQuaternion(this.cam.quaternion)), 1.6 - k * 0.25), k * 160);
    gsap.to(this.u.uGlobalFade, { value: 0, duration: 1.1, ease: 'power2.in' });
    await new Promise((res) => setTimeout(res, 1300));
    this.restart({ fromLetter: true });
  }

  // ---------------------------------------------------------------- ambience
  // Quiet room tones follow her: the fridge in the kitchen (a little of it
  // carries into the open living room), the bedroom's hush, drips in the
  // bathroom, and the city through whichever window is close.
  ambience() {
    const p = this.cam.position, r = roomOf(p.x, p.z);
    if (r !== this.room) {
      this.room = r;
      audio.setRoom('room_kitchen', r === 'kitchen' ? 0.5 : r === 'living' ? 0.16 : 0);
      audio.setRoom('room_bed', r === 'bedroom' ? 0.55 : r === 'living' ? 0.2 : 0);
      audio.setRoom('room_bath', r === 'bath' ? 0.45 : 0);
    }
    const d = Math.min(...WINDOWS.map(([x, z]) => Math.hypot(p.x - x, p.z - z)));
    audio.setRoom('room_city', Math.round(Math.max(0, 1 - d / 3.2) * 0.4 * 20) / 20, 0.8);
  }

  // Dust in the light beams: motes that live only inside the ray volumes and drift
  // slowly along them with one shared flow, each as bright as the beam where it is.
  // Only time moves them (not the music, not the camera).
  dust(wins) {
    const N = this.phone ? 300 : 420;
    this.dustU = [];
    for (const w of wins) {
      const pos = new Float32Array(N * 3), seed = new Float32Array(N * 4);
      for (let i = 0; i < N; i++) seed.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.BufferAttribute(seed, 4));
      const u = {
        uTime: this.u.uClock, uProj: this.u.uProj, uCol: this.shaftU.uCol, uI: this.shaftU.uI, uFade: this.u.uGlobalFade,
        uO: { value: new THREE.Vector3(w.x0, w.y0, w.z) }, uX: { value: new THREE.Vector3(w.x1 - w.x0, 0, 0) }, uY: { value: new THREE.Vector3(0, w.y1 - w.y0, 0) },
        uD: { value: w.d.clone() }, uLen: { value: w.len },
      };
      this.dustU.push(u);
      const m = new THREE.Points(g, new THREE.ShaderMaterial({
        uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `attribute vec4 aS; uniform float uTime, uProj, uLen, uI, uFade; uniform vec3 uO, uX, uY, uD; varying float vA;
          void main(){
            // where across the window and how far along the beam; one slow shared flow inward
            float t = uTime * 0.012;
            float s = fract(aS.z + t);
            float a = clamp(aS.x + 0.04 * sin(uTime * 0.11 + aS.w * 6.28), 0.02, 0.98);
            float b = clamp(aS.y + 0.04 * sin(uTime * 0.09 + aS.z * 6.28), 0.02, 0.98);
            vec3 p0 = uO + uX * a + uY * b;
            float L = uLen > 0.0 ? uLen : min(6.0, (p0.y + 0.02) / -uD.y);
            vec3 p = p0 + uD * (s * L);
            vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp(0.008 * uProj / -mv.z, 1.5, 5.0);
            // the beam's own brightness here (same falloff as the shaft)
            float fall = smoothstep(0.0, 0.12, s) * (1.0 - smoothstep(0.55, 1.0, s));
            vA = fall * uI * uFade * (11.0 + 6.0 * aS.w) * (0.75 + 0.25 * sin(uTime * 0.7 + aS.w * 40.0));
          }`,
        fragmentShader: `uniform vec3 uCol; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5 || vA < 0.004) discard; gl_FragColor = vec4(uCol * vA * (1.0 - d * 2.0), 1.0); }`,
      }));
      m.frustumCulled = false; m.renderOrder = 2;
      this.scene.add(m);
    }
  }

  // The gold sparkle for an object in the room: 3D, from the object, depth-tested.
  // Reduce motion: no effect and no sound.
  sparkle3(obj, off = [0, 0, 0], opts) {
    if (reduced() || !this.spk3) return;
    // it rises out of the top of the object (from inside, the object's own depth would hide it)
    let at = obj.isVector3 ? obj : null;
    if (!at) { const bb = new THREE.Box3().setFromObject(obj); at = bb.getCenter(new THREE.Vector3()); at.y = bb.max.y - (bb.max.y - bb.min.y) * 0.12; }
    const v = this.spk3.fire(at, this.cam, opts);
    audio.play(v, { volume: 0.5 });
  }

  // Gold glints: a small dot with a soft halo, bright enough to bloom.
  sparkles() {
    const N = 24;
    this.spk = { pos: new Float32Array(N * 3), t0: new Float32Array(N).fill(-99), size: new Float32Array(N), i: 0, N };
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.spk.pos, 3));
    g.setAttribute('t0', new THREE.BufferAttribute(this.spk.t0, 1));
    g.setAttribute('sz', new THREE.BufferAttribute(this.spk.size, 1));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uClock: this.u.uClock, uProj: this.u.uProj, uCol: { value: new THREE.Color('#C9A24B') } },
      transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float t0, sz; uniform float uClock, uProj; varying float vK;
        void main(){ float age = uClock - t0; vK = age > 0.0 && age < 0.9 ? sin(3.14159 * age / 0.9) : 0.0;
          vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = vK > 0.0 ? clamp(sz * uProj / -mv.z * (0.7 + 0.3 * vK), 4.0, 140.0) : 0.0; }`,
      fragmentShader: `uniform vec3 uCol; varying float vK;
        void main(){ vec2 p = (gl_PointCoord - 0.5) * 2.0; float r = length(p);
          float core = 1.0 - smoothstep(0.12, 0.2, r); // a small gold dot with a warm glow (no star shapes)
          float halo = exp(-r * r * 10.0) * 0.55;
          float a = (core + halo) * vK; if (a < 0.01) discard; gl_FragColor = vec4(uCol * a * 3.0, 1.0); }`,
    }));
    m.frustumCulled = false; m.renderOrder = 3;
    this.spkPts = m; this.scene.add(m);
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.r.setPixelRatio(this.dpr); this.r.setSize(w, h, false);
    this.cam.aspect = w / h; this.cam.fov = w < h ? 72 : 62; this.cam.updateProjectionMatrix();
    this.post.setSize(w, h, this.dpr);
    this.u.uProj.value = (h * this.dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2)));
    // dots: one world size, 0.9% of the screen height at 1.5 m (12.6 px at 1440p nearest,
    // about 4.5 px at 4 m, 1.8 px at 10 m); key objects draw at 70% of it
    this.dotW = 0.027 * Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2));
    const maxPt = this.maxPt ||= Math.max(16, this.r.getContext().getParameter(this.r.getContext().ALIASED_POINT_SIZE_RANGE)[1] || 64);
    this.u.uMaxPx.value = maxPt; this.u.uMinPx.value = 1.5 * this.dpr; this.u.uViewH.value = h * this.dpr;
    if (this.hcam) {
      this.hcam.aspect = w / h; this.hcam.fov = w < h ? 74 : 58; this.hcam.updateProjectionMatrix();
      this.hu.uProj.value = (h * this.dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(this.hcam.fov / 2)));
      this.hu.uMaxPx.value = maxPt; this.hu.uMinPx.value = 1.5 * this.dpr; this.hu.uViewH.value = h * this.dpr;
      this.hDotW = 0.027 * Math.tan(THREE.MathUtils.degToRad(this.hcam.fov / 2));
    }
  }

  // bloom is the first thing to go: off when frames take over 22 ms for two
  // seconds, back when they stay under 15 ms for five
  bloomWatch(dt) {
    if (params.get('q') === 'fixed') return;
    const P = this.post;
    if (dt > 0.022) { this.slowT = (this.slowT || 0) + dt; this.fastT = 0; } else if (dt < 0.015) { this.fastT = (this.fastT || 0) + dt; this.slowT = 0; }
    if (!P.skipBloom && this.slowT > 2) { P.skipBloom = true; this.slowT = 0; }
    else if (P.skipBloom && this.fastT > 5 && this.quality !== 'light') { P.skipBloom = false; this.fastT = 0; }
  }

  // quality: Auto steps density (then resolution) down when the frame rate falls,
  // and back up; the fixed tiers pin both. Uniforms and sizes only, no recompile.
  setQuality(q) {
    this.quality = q;
    const tiers = { high: [1, this.maxDpr], balanced: [0.7, Math.min(this.maxDpr, 1.5)], light: [0.45, 1] };
    if (tiers[q]) { const [d, r] = tiers[q]; this.density = d; if (this.dpr !== r) { this.dpr = r; this.resize(); } this.post.skipBloom = q === 'light'; }
    else if (q === 'auto' && this.post.skipBloom && !this.slowT) this.post.skipBloom = false;
  }

  adapt(dt) {
    if (params.get('q') === 'fixed' || (this.quality && this.quality !== 'auto')) return;
    this.frames.push(dt); if (this.frames.length < 40) return;
    const avg = this.frames.reduce((a, b) => a + b, 0) / this.frames.length; this.frames.length = 0;
    const floor = 1 / 30, good = 1 / 50;
    if (avg > floor * 1.08) {
      if (this.density > 0.45) this.density = Math.max(0.4, this.density * 0.82);
      else if (this.dpr > 1) { this.dpr = Math.max(1, this.dpr - 0.25); this.resize(); }
    } else if (avg < good && this.density < 1) this.density = Math.min(1, this.density + 0.05);
  }

  loop(now) {
    requestAnimationFrame(this.loop);
    if (document.hidden) { this.last = now; return; }
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    this.clock += dt; this.frame++;
    // every driver below is smoothed with the step clamped at 1/30 s: a dropped frame,
    // a refocused tab, a settings toggle or a quality change never makes a dot jump
    const ds = Math.min(dt, 1 / 30), ease = (cur, x, rate) => cur + (x - cur) * (1 - Math.exp(-ds * rate));
    const u = this.u, hu = this.hu;
    const motion = this.motionS = ease(this.motionS ?? (reduced() ? 0 : 1), reduced() ? 0 : 1, 2.5);
    let energy = 0;
    if (this.react) {
      const m = this.react.update(dt, this.clock);
      energy = m.energy;
      u.uMusic.value.set(m.bass, m.light, m.loud, m.on);
      const km = this.kickMot = ease(this.kickMot ?? motion, reduced() ? 0 : 1, 0.9); // reduce motion eases the heavy dots home, slowly
      // ?debug=range can hold every group at the top (eased, like everything else)
      const lift = this.dbgLiftS = ease(this.dbgLiftS ?? 0, this.dbgLift ? 1 : 0, 2);
      const g = m.beat.g.map((v) => v + (1 - v) * lift);
      u.uBeat0.value.set(g[0] * km, g[1] * km, g[2] * km, g[3] * km); u.uBeat1.value.set(g[4] * km, g[5] * km, g[6] * km, g[7] * km);
      u.uHeavy.value.x = m.beat.meter;
      for (const k of ['uBeat0', 'uBeat1', 'uHeavy']) hu[k].value.copy(u[k].value);
      hu.uMusic.value.copy(u.uMusic.value);
      if (params.has('debug') && this.frame % 60 === 0) { // the grid per song in ?debug
        const title = player.song?.title || '', st = this.songStat, b = m.beat;
        if (!st || st.title !== title) {
          if (title) console.log(`heavy: ${b.mapped ? 'beat map' : 'live onsets'}, ${(60 / b.plan.P).toFixed(1)} bpm, ${b.plan.N} groups, rise ${b.plan.R.toFixed(2)} s, fall ${b.plan.F.toFixed(2)} s, every ${b.plan.bars} bar(s) · ${title}`);
          this.songStat = { title };
        }
      }
    }
    this.t += ds * (1 + 0.5 * energy * motion);
    this.densS = ease(this.densS ?? (this.userDensity ?? 1), this.userDensity ?? 1, 1.5);
    this.thinS = ease(this.thinS ?? this.density, this.density, 1.5); // the auto tier: surfaces thin first
    this.dotScaleS = ease(this.dotScaleS ?? (this.dotScale ?? 1), this.dotScale ?? 1, 6);
    for (const x of [u, hu]) { x.uTime.value = this.t; x.uClock.value = this.clock; x.uMotion.value = motion; x.uDensity.value = this.densS; x.uThin.value = this.thinS; x.uDotScale.value = this.dotScaleS; }
    const mode = this.mode;
    const hall = mode === 'prologue' || mode === 'dawn' || mode === 'dawnfade';
    const apt = this.baseSize && (mode !== 'prologue' && mode !== 'loading' && mode !== 'dawnfade');

    if (hall) {
      const c = this.camS, hc = this.hcam;
      const sway = motion * 0.012;
      hc.position.set(c.x + Math.sin(this.clock * 0.21) * sway, c.y + Math.sin(this.clock * 0.17 + 1) * sway * 0.5, c.z);
      hc.lookAt(c.x * 0.3, c.ly, -3); hc.updateMatrixWorld();
      hu.uSize.value = this.classic ? this.hallSize / Math.sqrt(this.density) : this.hDotW;
      const L = this.hallLights.map((l) => ({ l, d: l.p.distanceTo(hc.position) })).sort((a, b) => a.d - b.d).slice(0, this.phone ? 3 : MAX_LIGHTS);
      hu.uNL.value = L.length;
      L.forEach(({ l }, i) => { hu.uLPos.value[i].set(l.p.x, l.p.y, l.p.z, l.range); hu.uLCol.value[i].set(l.col.r, l.col.g, l.col.b, 0); });
    }
    if (apt) {
      if (mode === 'walk' || mode === 'glide') { this.walker.update(dt); if (this.frame % 10 === 0) this.reveal(roomOf(this.cam.position.x, this.cam.position.z)); }
      else { this.walker.smVel.multiplyScalar(0.9); this.walker.yawVel *= 0.9; this.walker.pitchVel *= 0.9; this.walker.rest(); }
      if (mode !== 'dawn') this.ambience();
      const w = innerWidth, h = innerHeight;
      if (this.view.ox || this.view.oy) this.cam.setViewOffset(w, h, this.view.ox * w, this.view.oy * h, w, h); else this.cam.clearViewOffset();
      this.cam.updateMatrixWorld();
      const right = V.set(1, 0, 0).applyQuaternion(this.cam.quaternion);
      // camera drivers, smoothed and clamped: a glide or a cut turns the camera, never the dots
      const cl = (v) => Math.max(-3, Math.min(3, v));
      u.uCamVel.value.lerp(V2.copy(this.walker.smVel).multiplyScalar(motion), 1 - Math.exp(-ds * 6));
      u.uCamRight.value.lerp(right, 1 - Math.exp(-ds * 3)).normalize();
      u.uYawVel.value = ease(u.uYawVel.value, cl(this.walker.yawVel) * motion, 6); u.uPitchVel.value = ease(u.uPitchVel.value, cl(this.walker.pitchVel) * motion, 6);
      // practical lights: phones get the three nearest that are on
      const L = this.lights.filter((l) => l.k > 0.01).map((l) => ({ l, d: l.p.distanceTo(this.cam.position) })).sort((a, b) => a.d - b.d).slice(0, this.phone ? 3 : MAX_LIGHTS);
      u.uNL.value = L.length;
      L.forEach(({ l }, i) => { u.uLPos.value[i].set(l.p.x, l.p.y, l.p.z, l.range); u.uLCol.value[i].set(l.col.r * l.k, l.col.g * l.k, l.col.b * l.k, l.zone); });
      u.uSize.value = this.classic ? this.baseSize / Math.sqrt(this.density) : this.dotW;
      this.highlight();
      if (this.frame % 6 === 0) this.updatePrompts();
      const wk = this.walker, on = mode === 'walk' && (wk.locked || (this.touch && wk.dragging));
      this.reticle.classList.toggle('is-on', on); this.reticle.classList.toggle('is-hot', on && !!this.target);
      this.chTick?.(this.clock, dt);
      this.dragWake();
      this.spk3?.update();
      if (this.clock > (this.nextGlint ??= 6)) { this.nextGlint = this.clock + 9 + Math.random() * 2; this.glint(); }
    }
    const r = this.r;
    const drawHall = () => { r.setClearColor(this.hallVoid, 1); r.clear(); r.render(this.hscene, this.hcam); };
    const drawApt = () => { r.setClearColor(this.voidCol, 1); r.clear(); r.render(this.scene, this.cam); };
    if (mode === 'dawn') { // the room behind, the hallway's last dots in front of it
      const both = () => {
        r.setClearColor(this._dawnCol.copy(this.hallVoid).lerp(this.voidCol, this.dawnK || 0), 1); r.clear();
        const ac = r.autoClear; r.autoClear = false;
        r.render(this.scene, this.cam); r.clearDepth(); r.render(this.hscene, this.hcam);
        r.autoClear = ac;
      };
      this.post.render(both, this.clock);
    } else if (hall) this.post.render(drawHall, this.clock);
    else if (apt) this.post.render(drawApt, this.clock);
    else this.post.render(() => { r.setClearColor(this.voidCol, 1); r.clear(); }, this.clock);
    if (mode === 'walk' || mode === 'prologue') this.adapt(dt);
    if (mode !== 'loading') this.bloomWatch(dt);
    if (this.dbgText && this.frame % 20 === 0) this.dbgText.textContent = `${Math.round(1 / Math.max(dt, 1e-3))} fps · ${Math.round((hall ? 0 : this.total || 0) * this.density / 1000)}k pts · dpr ${this.dpr} · ${mode}`;
  }
}

// size class of a mesh: surfaces, key objects (chapter things and lemons), props
function classOf(m) {
  const k = m.userData.look.kind;
  if (k === 'wall' || k === 'floor' || k === 'ceil' || k === 'glass') return 'surf';
  return m.userData.spot || m.userData.lemonId ? 'key' : 'prop';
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

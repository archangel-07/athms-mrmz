// Layout checks, run against the dev server (npx vite) or a preview:
//   OFY_PASS_FILE=/path/outside/the/repo node scripts/check-layout.cjs [url]
// The passcode is read from a file outside the repo and is never printed.
// Fails (exit 1) when:
//   - on a phone (390 x 844) any story object's center falls under the bottom
//     sheet (45% of the height) or off screen once the camera has glided there
//   - on desktop (1440 x 900) any object's center falls under the story panel
//   - a photo's lace frame is off-center from the photo by more than 1 px (390 and 1440)
//   - (desktop) after opening every story, lemon and setting, renderer.info.programs
//     has grown past the warm-up (a shader variant the warm-up missed)
const { chromium } = require('playwright');
const fs = require('fs');
const URL = process.argv[2] || 'http://localhost:5173/athms-mrmz/';
const pass = fs.readFileSync(process.env.OFY_PASS_FILE, 'utf8').trim();
const KEYS = ['fangs_hall', 'fangs_zoo', 'ask_board', 'val_rose'];

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let fail = 0;
  for (const [W, H, touch] of [[390, 844, true], [1440, 900, false]]) {
    const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
    await ctx.addInitScript(() => { try { sessionStorage.setItem('ofy.progress', JSON.stringify({ seenPrologue: true })); } catch {} });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => { console.log('page error:', e.message); fail++; });
    await p.goto(URL + '?q=fixed');
    await p.waitForFunction(() => !document.querySelector('.loader') || document.querySelector('.loader').classList.contains('is-done'), null, { timeout: 300000 });
    await p.fill('#pass', pass); await p.click('#gate-go');
    await p.waitForFunction(() => window.__walk && window.__walk.mode === 'walk', null, { timeout: 240000 });
    const res = await p.evaluate(() => {
      const a = window.__walk, cam = a.cam, w = innerWidth, h = innerHeight;
      const desk = w >= 900 && w >= h, panel = Math.min(560, Math.max(420, w * 0.3));
      const out = [];
      const V = cam.position.constructor;
      for (const id of Object.keys(a.spots)) {
        const s = a.spots[id], obj = a.objs[s.obj];
        if (!obj) continue;
        const pose = a.viewPose(s, false);
        cam.position.copy(pose.pos); cam.quaternion.copy(pose.q);
        cam.setViewOffset(w, h, pose.ox * w, pose.oy * h, w, h); cam.updateMatrixWorld();
        // object center: the middle of its meshes' world bounds
        obj.updateMatrixWorld(true);
        const lo = new V(Infinity, Infinity, Infinity), hi = new V(-Infinity, -Infinity, -Infinity), c = new V();
        obj.traverse((m) => {
          if (!m.isMesh || !m.geometry) return;
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          const bb = m.geometry.boundingBox;
          for (let i = 0; i < 8; i++) {
            c.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(m.matrixWorld);
            lo.min(c); hi.max(c);
          }
        });
        c.addVectors(lo, hi).multiplyScalar(0.5).project(cam);
        const x = (c.x + 1) / 2 * w, y = (1 - c.y) / 2 * h;
        const ok = desk ? (x > 0 && x < w - panel - 8 && y > 0 && y < h) : (x > 0 && x < w && y > 40 && y < h * 0.55 - 8);
        out.push({ id, x: Math.round(x), y: Math.round(y), ok });
      }
      cam.clearViewOffset();
      return out;
    });
    for (const r of res) { if (!r.ok) fail++; console.log(`${W}x${H} ${r.id.padEnd(3)} center ${r.x},${r.y} ${r.ok ? 'clear' : 'UNDER THE PANEL OR OFF SCREEN'}`); }

    // photo frames: the lace's drawn bounding box must be centered on the photo
    const frames = await p.evaluate(async (keys) => {
      const { photo } = window.__ofy;
      const box = document.createElement('div');
      box.style.cssText = 'position:fixed;inset:0;z-index:99;display:flex;flex-wrap:wrap;gap:20px;align-items:center;justify-content:center;background:#fff';
      document.body.append(box);
      const figs = keys.map((k) => photo({ key: k, alt: k }));
      figs.forEach((f) => { const img = f.querySelector('img'); img.style.height = `${Math.min(260, innerHeight / 3)}px`; img.style.width = 'auto'; box.append(f); });
      await Promise.all(figs.map((f) => f.ready));
      await new Promise((r) => setTimeout(r, 400));
      const out = figs.map((f, i) => {
        const svg = f.querySelector('svg.lace'), img = f.querySelector('img');
        const sr = svg.getBoundingClientRect(), ir = img.getBoundingClientRect(), bb = svg.getBBox();
        const dx = sr.left + bb.x + bb.width / 2 - (ir.left + ir.width / 2), dy = sr.top + bb.y + bb.height / 2 - (ir.top + ir.height / 2);
        return { key: keys[i], dx: +dx.toFixed(2), dy: +dy.toFixed(2) };
      });
      box.remove();
      return out;
    }, KEYS);
    for (const f of frames) { const ok = Math.abs(f.dx) <= 1 && Math.abs(f.dy) <= 1; if (!ok) fail++; console.log(`${W}x${H} frame ${f.key} offset ${f.dx},${f.dy} ${ok ? 'ok' : 'OFF CENTER'}`); }

    // click-everything pass: open every story and lemon and every setting, then
    // the shader program count must not have grown past the warm-up
    if (!process.env.SKIP_PASS && !touch) {
      const p0 = await p.evaluate(() => window.__walk.r.info.programs.length);
      const ids = await p.evaluate(() => Object.keys(window.__walk.spots).filter((i) => i !== 'c7').concat('c7'));
      for (const id of ids) {
        await p.evaluate((id) => { const a = window.__walk; a.mode = 'walk'; a.openSpot(id); }, id);
        const closed = await p.waitForFunction(() => {
          const act = document.querySelector('.spot--action'); if (act) { act.click(); return false; } // "pick them up" and friends
          const c = document.querySelector('.sheet__close'); if (c && c.style.visibility !== 'hidden' && c.isConnected) { c.click(); return true; }
          const n = document.querySelector('.note.is-open .btn'); if (n) { n.click(); return true; }
          return window.__walk.mode === 'walk';
        }, null, { timeout: 90000, polling: 500 }).then(() => true).catch(() => false);
        await p.waitForFunction(() => window.__walk.mode === 'walk', null, { timeout: 30000 }).catch(() => {});
        console.log(`pass ${id.padEnd(3)} ${closed ? 'opened and closed' : 'TIMED OUT'}  programs ${await p.evaluate(() => window.__walk.r.info.programs.length)}`);
        if (!closed) fail++;
      }
      await p.evaluate(async () => {
        const a = window.__walk;
        for (const l of ['desk', 'fridge', 'tub']) { a.mode = 'walk'; try { a.lemon(l); } catch (e) { console.error(e); } await new Promise((r) => setTimeout(r, 1500)); }
        const { settings, DEFAULTS } = window.__ofy;
        const vals = { quality: ['high', 'balanced', 'light', 'auto'], reduce: ['on', 'off', 'system'], void: ['light', 'dark'], classic: [true, false], uiScale: [150, 100, 'auto'], lookInvert: [true, false], fps: [true, false], dotSize: [1.5, 1], density: [0.5, 1], walkSpeed: [1.4, 1] };
        for (const [k, list] of Object.entries(vals)) for (const v of list) { settings.set(k, v); await new Promise((r) => setTimeout(r, 400)); }
        for (const [k, v] of Object.entries(DEFAULTS)) settings.set(k, v);
        document.querySelector('.settings-btn')?.click(); await new Promise((r) => setTimeout(r, 800));
      });
      await p.waitForTimeout(1500);
      const p1 = await p.evaluate(() => window.__walk.r.info.programs.length);
      const ok = p1 <= p0;
      console.log(`programs after warm-up ${await p.evaluate(() => window.__walk.warm?.programs)}, before the pass ${p0}, after ${p1}: ${ok ? 'ok' : 'GREW (a variant is missing from the warm-up)'}`);
      if (!ok) fail++;
    }
    await ctx.close();
  }
  await b.close();
  console.log(fail ? `FAILED: ${fail}` : 'all clear');
  process.exit(fail ? 1 : 0);
})();

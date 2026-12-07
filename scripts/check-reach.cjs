// Click rules: every object (and every lemon) can be picked from where she would stand
// to look at it, and none can be picked from beyond 2.3 m or through a wall.
//   OFY_PASS_FILE=... node scripts/check-reach.cjs http://localhost:4173/athms-mrmz/
const { chromium } = require('playwright');
const fs = require('fs');
const URL = process.argv[2] || 'http://localhost:4173/athms-mrmz/';
(async () => {
  const pass = fs.readFileSync(process.env.OFY_PASS_FILE, 'utf8').trim();
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => sessionStorage.setItem('ofy.progress', JSON.stringify({ seenPrologue: true, done: ['c5'] })));
  const p = await ctx.newPage();
  await p.goto(URL + '?q=fixed&pts=60000');
  await p.waitForFunction(() => document.querySelector('.loader')?.classList.contains('is-done') ?? true, null, { timeout: 300000 });
  await p.fill('#pass', pass); await p.click('#gate-go');
  await p.waitForFunction(() => window.__walk && window.__walk.mode === 'walk', null, { timeout: 240000 });
  const res = await p.evaluate(async () => {
    const a = window.__walk, w = a.walker, out = [];
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const look = async (x, z, tx, ty, tz) => {
      w.pos.set(x, z); const dx = tx - x, dz = tz - z; w.yaw = Math.atan2(-dx, -dz);
      w.pitch = Math.atan2(ty - w.eye, Math.hypot(dx, dz)); w.lastYaw = w.yaw; w.lastPitch = w.pitch;
      await frame(); a.cam.updateMatrixWorld(); return a.pick();
    };
    const walkable = (x, z) => { const q = w.pos.clone().set(x, z); w.collide(q); return q.distanceTo(w.pos.clone().set(x, z)) < 1e-3; };
    for (const t of a.targets()) {
      const c = t.sph.center;
      // somewhere she can stand, 0.6 to 1.8 m out, from which it picks (16 directions)
      let near = null, at = null, rf = null;
      for (const rad of [0.6, 0.9, 1.2, 1.5, 1.8]) {
        for (let k = 0; k < 16 && !near; k++) {
          const ang = (k / 16) * Math.PI * 2, x = c.x + Math.cos(ang) * (rad + t.sph.radius * 0.5), z = c.z + Math.sin(ang) * (rad + t.sph.radius * 0.5);
          if (!walkable(x, z)) continue;
          const got = await look(x, z, c.x, c.y, c.z);
          if (got && got.id === t.id) { near = got; at = [x, z]; }
        }
        if (near) break;
      }
      // and from every walkable spot more than 2.3 m from its nearest side, never
      let farBad = 0, farN = 0;
      for (let k = 0; k < 16; k++) for (const rad of [2.6, 3.2, 4.5]) {
        const ang = (k / 16) * Math.PI * 2, x = c.x + Math.cos(ang) * (rad + t.sph.radius * 0.6), z = c.z + Math.sin(ang) * (rad + t.sph.radius * 0.6);
        if (!walkable(x, z)) continue;
        const got = await look(x, z, c.x, c.y, c.z); farN++;
        if (got && got.id === t.id && a.reachOf(t) > 2.3) farBad++;
      }
      out.push(`${(t.kind + ' ' + t.id).padEnd(14)} near ${near ? 'ok from (' + at.map((v) => v.toFixed(2)) + ')' : 'FAIL: nowhere'}   beyond 2.3 m: ${farBad ? 'FAIL ' + farBad : 'ok'} (${farN} spots)`);
    }
    // through a wall: stand in the bathroom, look at the bedroom's cork board through the wall
    const cork = a.targets().find((t) => t.id === 'd');
    const thru = await look(1.75, 4.35, cork.sph.center.x, cork.sph.center.y, cork.sph.center.z);
    out.push(`through a wall (cork board from behind it, ${cork.sph.center.distanceTo(a.cam.position).toFixed(2)} m): ${thru && thru.id === 'd' ? 'FAIL' : 'ok'}`);
    return out;
  });
  console.log(res.join('\n'));
  console.log(res.some((l) => l.includes('FAIL')) ? 'reach check: FAIL' : 'reach check: all ok');
  await b.close();
})();

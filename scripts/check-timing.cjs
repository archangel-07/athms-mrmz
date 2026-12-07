// Story timing: in every chapter and small story, the photos and clips appear only after
// the main animation has started and the text has appeared, never when the object is
// clicked. Fangs: only after the shake (the second interaction). Clock: one photo per
// turn, in order. Prints the order per story and fails if a photo comes first.
//   OFY_PASS_FILE=... node scripts/check-timing.cjs http://localhost:4173/athms-mrmz/
const { chromium } = require('playwright');
const fs = require('fs');
const URL = process.argv[2] || 'http://localhost:4173/athms-mrmz/';
const IDS = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'a', 'b', 'c', 'd', 'c7'];
(async () => {
  const pass = fs.readFileSync(process.env.OFY_PASS_FILE, 'utf8').trim();
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +(process.env.W || 1440), height: +(process.env.H || 900) } });
  await ctx.addInitScript(() => sessionStorage.setItem('ofy.progress', JSON.stringify({ seenPrologue: true })));
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '?q=fixed&pts=60000');
  await p.waitForFunction(() => document.querySelector('.loader')?.classList.contains('is-done') ?? true, null, { timeout: 300000 });
  await p.fill('#pass', pass); await p.click('#gate-go');
  await p.waitForFunction(() => window.__walk && window.__walk.mode === 'walk', null, { timeout: 240000 });
  let bad = 0;
  for (const id of IDS) {
    await p.evaluate((id) => { window.__ofyTiming = { id: null, marks: [] }; window.__walk.openSpot(id); }, id);
    const t0 = Date.now();
    // play it through: press each in-scene prompt as it appears, until the close button shows
    while (Date.now() - t0 < 60000) {
      await p.waitForTimeout(700);
      const st = await p.evaluate(() => {
        const act = document.querySelector('.spot--action'); if (act) { act.click(); return 'act'; }
        const c = document.querySelector('.sheet__close'); if (c && c.style.visibility !== 'hidden') return 'done';
        if (document.querySelector('.note.is-open')) return 'note';
        return 'wait';
      });
      if (st === 'done') break;
      if (st === 'note' && Date.now() - t0 > 9000) break;
    }
    await p.waitForTimeout(2500);
    const m = await p.evaluate((id) => window.__ofyTiming.marks.filter((x) => x[0] === id).map(([, k, t]) => [k, t]), id);
    const T0 = m.length ? m[0][1] : 0, at = (k) => m.filter((x) => x[0] === k).map((x) => x[1]);
    const anim = at('anim')[0], text = at('text')[0], photos = at('photo'), shake = at('shake')[0];
    const why = [];
    if (anim == null) why.push('no animation mark');
    if (photos.length) {
      if (text == null) why.push('photos but no text');
      if (photos[0] < Math.max(anim ?? 1e12, text ?? 1e12) - 5) why.push('a photo came first');
      if (id === 'c1' && !(photos[0] > shake)) why.push('fangs: photos before the shake');
      if (id === 'c6') { if (photos.length !== 3) why.push(`clock: ${photos.length} photos, want 3`); for (let i = 1; i < photos.length; i++) if (photos[i] - photos[i - 1] < 500) why.push('clock: photos not one per turn'); }
    }
    if (why.length) bad++;
    const fmt = (t) => (t == null ? '-' : `${((t - T0) / 1000).toFixed(2)} s`);
    console.log(`${id.padEnd(3)} animation ${fmt(anim)}${shake != null ? `, shake ${fmt(shake)}` : ''}, text ${fmt(text)}, photos ${photos.length ? photos.map(fmt).join(' ') : 'none'}  ${why.length ? 'FAIL: ' + why.join('; ') : 'ok'}`);
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => window.__walk.mode === 'walk', null, { timeout: 30000 }).catch(() => {});
    await p.waitForTimeout(600);
  }
  console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'no page errors');
  console.log(bad ? `timing check: FAIL (${bad})` : 'timing check: all ok');
  await b.close();
})();

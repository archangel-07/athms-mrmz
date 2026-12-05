// Now-playing pill (top edge, appears at the hub) and the queue menu (a real
// dialog: focus moves in and is trapped, Esc and the scrim close it, focus goes
// back to the pill; walking and looking are paused while it is open).
import { player } from '../audio/player.js';
import { setMuted, isMuted } from '../audio/audio.js';
import { reduced } from '../lib/motion.js';

const I = {
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 6v12M18 6l-9 6 9 6z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 6v12M6 6l9 6-9 6z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h3c4 0 6 10 10 10h4M17 14l3 3-3 3M3 17h3c1.6 0 2.8-1.6 3.9-3.6M13.2 9.6C14.2 8.2 15.2 7 16 7h4M17 4l3 3-3 3"/></svg>',
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/></svg>',
  muted: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M17 9l5 5M22 9l-5 5"/></svg>',
};

export function initMusicUI() {
  if (!player.has) return;
  const pill = document.createElement('button');
  pill.type = 'button'; pill.className = 'pill'; pill.hidden = true; pill.setAttribute('aria-haspopup', 'dialog');
  pill.innerHTML = '<span class="pill__bars" aria-hidden="true"><i></i><i></i><i></i></span><span class="pill__text"><span class="pill__title"></span><span class="pill__artist"></span></span>';
  document.body.append(pill);
  const bars = [...pill.querySelectorAll('.pill__bars i')];

  const show = () => { if (!pill.hidden) return; pill.hidden = false; requestAnimationFrame(() => pill.classList.add('is-in')); };
  addEventListener('ofy:hub', show);
  addEventListener('ofy:leave-hub', () => { pill.classList.remove('is-in'); setTimeout(() => { pill.hidden = true; }, 400); });

  const sync = () => {
    const s = player.song; if (!s) return;
    pill.querySelector('.pill__title').textContent = s.title;
    pill.querySelector('.pill__artist').textContent = s.artist;
    pill.setAttribute('aria-label', `Now playing: ${s.title} by ${s.artist}. Open the music menu.`);
    pill.classList.toggle('is-paused', !player.playing);
  };
  player.on(sync);

  // the three bars follow the music, gently; still under reduced motion
  const loop = () => {
    requestAnimationFrame(loop);
    if (pill.hidden) return;
    const L = reduced() || !player.playing ? [0.35, 0.6, 0.45] : player.level3();
    bars.forEach((b, i) => { b.style.transform = `scaleY(${(0.25 + 0.75 * Math.min(1, L[i] * 1.3)).toFixed(2)})`; });
  };
  loop();

  pill.addEventListener('click', () => openMenu(pill));
}

function openMenu(pill) {
  const scrim = document.createElement('div'); scrim.className = 'qm-scrim';
  const dlg = document.createElement('section');
  dlg.className = 'qm'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-labelledby', 'qm-title');
  dlg.innerHTML = `
    <h2 class="qm__h" id="qm-title">Music</h2>
    <div class="qm__now">
      <p class="qm__title"></p><p class="qm__artist"></p>
      <div class="qm__prog" aria-hidden="true"><i></i></div>
      <div class="qm__ctrl">
        <button type="button" class="qm__btn" data-a="shuffle"></button>
        <button type="button" class="qm__btn" data-a="prev" aria-label="Previous song">${I.prev}</button>
        <button type="button" class="qm__btn qm__btn--big" data-a="toggle"></button>
        <button type="button" class="qm__btn" data-a="next" aria-label="Next song">${I.next}</button>
        <button type="button" class="qm__btn" data-a="mute"></button>
      </div>
    </div>
    <h3 class="qm__sub">Up next</h3><ol class="qm__list qm__list--next"></ol>
    <h3 class="qm__sub">All songs</h3><ol class="qm__list qm__list--all"></ol>
    <button type="button" class="qm__close btn btn--ghost">Close</button>`;
  document.body.append(scrim, dlg);
  document.body.classList.add('is-modal');
  requestAnimationFrame(() => { scrim.classList.add('is-in'); dlg.classList.add('is-in'); });

  const row = (i, cls = '') => {
    const s = player.songs[i];
    const li = document.createElement('li');
    const b = document.createElement('button'); b.type = 'button'; b.className = `qm__song ${cls}`; b.dataset.i = i;
    b.innerHTML = `<span class="qm__st"></span><span class="qm__sa"></span>`;
    b.firstChild.textContent = s.title; b.lastChild.textContent = s.artist;
    b.setAttribute('aria-label', `Play ${s.title} by ${s.artist}`);
    li.append(b); return li;
  };
  const all = dlg.querySelector('.qm__list--all');
  player.songs.forEach((_, i) => all.append(row(i)));

  const render = () => {
    const s = player.song;
    dlg.querySelector('.qm__title').textContent = s?.title || '';
    dlg.querySelector('.qm__artist').textContent = s?.artist || '';
    const t = dlg.querySelector('[data-a=toggle]');
    t.innerHTML = player.playing ? I.pause : I.play; t.setAttribute('aria-label', player.playing ? 'Pause' : 'Play');
    const sh = dlg.querySelector('[data-a=shuffle]');
    sh.innerHTML = I.shuffle; sh.setAttribute('aria-pressed', String(player.shuffle)); sh.setAttribute('aria-label', player.shuffle ? 'Shuffle is on' : 'Shuffle is off');
    const m = dlg.querySelector('[data-a=mute]'), mu = isMuted();
    m.innerHTML = mu ? I.muted : I.sound; m.setAttribute('aria-pressed', String(mu)); m.setAttribute('aria-label', mu ? 'Turn sound back on' : 'Mute sound');
    const nx = dlg.querySelector('.qm__list--next'); nx.replaceChildren(...player.upNext(5).map((i) => row(i)));
    all.querySelectorAll('.qm__song').forEach((b) => { if (+b.dataset.i === player.cur) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  };
  const prog = dlg.querySelector('.qm__prog i');
  let raf = 0;
  const progLoop = () => { raf = requestAnimationFrame(progLoop); prog.style.transform = `scaleX(${player.progress().toFixed(4)})`; };
  progLoop();
  render();
  const off = player.on(() => render());

  dlg.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('qm__song')) { player.pick(+b.dataset.i); return; }
    const a = b.dataset.a;
    if (a === 'toggle') player.toggle();
    else if (a === 'next') player.next();
    else if (a === 'prev') player.prev();
    else if (a === 'shuffle') player.setShuffle(!player.shuffle);
    else if (a === 'mute') { setMuted(!isMuted()); render(); document.getElementById('mute')?.dispatchEvent(new Event('ofy:sync')); }
    else if (b.classList.contains('qm__close')) close();
  });
  const close = () => {
    cancelAnimationFrame(raf); off(); removeEventListener('keydown', onKey, true);
    scrim.classList.remove('is-in'); dlg.classList.remove('is-in');
    document.body.classList.remove('is-modal');
    setTimeout(() => { scrim.remove(); dlg.remove(); }, 350);
    pill.focus({ preventScroll: true });
  };
  scrim.addEventListener('click', close);
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...dlg.querySelectorAll('button')].filter((b) => b.offsetParent !== null);
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    else if (!dlg.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  };
  addEventListener('keydown', onKey, true);
  setTimeout(() => dlg.querySelector('[data-a=toggle]').focus({ preventScroll: true }), 60);
}

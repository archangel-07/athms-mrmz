import './styles/main.css';
import { tryPasscode, restoreSession } from './lib/crypto.js';
import { makeLace, lacePair } from './lib/lacecanvas.js';
import { initAudio, play, setMuted, isMuted, ambientOff } from './audio/audio.js';
import { player } from './audio/player.js';
import { initMusicUI } from './ui/music.js';
import { prologue, credits } from './content/copy.js';

const $ = (s) => document.querySelector(s);
const gate = $('#gate');
const card = gate.querySelector('.gate__card');
const form = $('#gate-form');
const input = $('#pass');
const msg = $('#gate-msg');
const resume = $('#gate-resume');
const mute = $('#mute');

// Loading screen: dark, lace drawing itself dot by dot, a thin progress line and
// one of Angelo's lines. The whole 3D side is built and warmed up behind it
// (downloads, dots, shaders, uploads), then it fades into the light login.
const loader = $('#loader');
const bar = loader.querySelector('.loader__bar i');
const p3 = prologue[3];
loader.querySelector('.loader__line').textContent = p3.slice(p3.indexOf('It took'));
loader.querySelector('.loader__credits').textContent = credits;
const pair = lacePair(); // the loader and the login share one pattern, new each load
const loaderLace = makeLace(loader, { theme: 'dark', layout: 'page', draw: true, dur: 3200, ...pair });
let shown = 0;
const progress = (k) => { shown = Math.max(shown, k); bar.style.transform = `scaleX(${shown.toFixed(3)})`; };
const t0 = performance.now();
const appP = import('./walk/app.js');
appP.then((m) => { progress(0.05); return m.prepare(progress); })
  .catch((e) => console.error(e))
  .then(() => new Promise((r) => setTimeout(r, Math.max(0, 1600 - (performance.now() - t0))))) // let the lace finish a first pass
  .then(() => {
    progress(1);
    loader.classList.add('is-done');
    loader.setAttribute('aria-label', 'Loaded');
    setTimeout(() => { loaderLace.stop(); loader.remove(); }, 1300);
    if (!form.hidden) input.focus({ preventScroll: true });
  });

// lace runs off the page edges behind the card, never around it
makeLace(gate, { theme: 'light', layout: 'page', ...pair });

function syncMute() {
  const m = isMuted();
  mute.setAttribute('aria-pressed', String(m));
  mute.setAttribute('aria-label', m ? 'Turn sound back on' : 'Mute sound');
}
syncMute();
mute.addEventListener('click', () => { setMuted(!isMuted()); syncMute(); });
mute.addEventListener('ofy:sync', syncMute);

async function enter() {
  initAudio(); // inside the tap, so browsers allow sound
  play('unlock');
  if (player.has) { player.unlock(); if (player.ready) { ambientOff(); player.start(); initMusicUI(); } }
  gate.classList.add('is-leaving');
  document.body.classList.remove('is-gate');
  let app;
  try { app = await appP; } catch (e) {
    console.error(e);
    msg.textContent = "Something didn't load. A refresh usually fixes it.";
    gate.classList.remove('is-leaving');
    return;
  }
  await app.start();
  setTimeout(() => gate.remove(), 1000);
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = input.value.trim();
  if (!v) { input.focus(); return; }
  gate.classList.add('is-busy');
  msg.textContent = '';
  let ok = false;
  try { ok = await tryPasscode(v); } catch (err) { console.error(err); }
  gate.classList.remove('is-busy');
  if (ok) { input.blur(); enter(); return; }
  card.classList.remove('is-wrong'); void card.offsetWidth; card.classList.add('is-wrong');
  msg.textContent = 'Not that one. Try again?';
  input.select();
});

// Came back in the same tab: skip the passcode, but still ask for one tap
// so the browser lets the sound start.
restoreSession().then((ok) => {
  if (!ok) { if (!loader.isConnected) setTimeout(() => input.focus({ preventScroll: true }), 300); return; }
  form.hidden = true;
  resume.hidden = false;
  resume.addEventListener('click', enter, { once: true });
  resume.focus({ preventScroll: true });
});

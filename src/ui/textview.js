// "Read as text": the whole story in plain order, with the photos.
// Also the fallback when WebGL won't start.
import { prologue, chapters, little, ui } from '../content/copy.js';
import { photo } from './photos.js';
import letterRaw from '../content/letter.md?raw';
import { state } from '../lib/state.js';

export function letterLines() { return letterRaw.split(/\r?\n/).map((l) => l.trimEnd()).filter((l) => l.length); }

export function openTextView({ fallback = false, onClose } = {}) {
  const wrap = document.createElement('section');
  wrap.className = 'textview'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', 'The story as text');
  const inner = document.createElement('div'); inner.className = 'textview__inner'; wrap.append(inner);
  const h = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; inner.append(e); return e; };
  const photos = (list) => { if (!list?.length) return; const d = document.createElement('div'); d.className = 'photos'; list.forEach((p) => d.append(photo({ ...p, small: p.small }))); inner.append(d); };

  if (fallback) h('p', ui.noGL, 'hand');
  h('h2', 'The night we met');
  prologue.forEach((t) => h('p', t));
  for (const id of ['c1', 'c2', 'c3', 'c4', 'c5', 'c6']) {
    const c = chapters[id];
    h('h2', `${c.n}. ${c.title}`); h('p', c.text); photos(c.photos);
  }
  h('h2', 'Little things');
  for (const id of ['a', 'b', 'c', 'd']) {
    const l = little[id];
    h('h3', l.title); h('p', l.text, 'hand');
    photos(l.photos);
    if (l.strips) photos([...l.strips, l.tray]);
  }
  const c7 = chapters.c7;
  h('h2', `${c7.n}. ${c7.title}`); h('p', c7.text); photos(c7.photos);
  if (fallback || state.get().letter) {
    h('h2', 'The letter');
    letterLines().forEach((l) => h('p', l, 'hand'));
    h('p', ui.finalButton, 'hand');
  }

  const close = document.createElement('button');
  close.type = 'button'; close.className = 'btn btn--burgundy textview__close'; close.textContent = ui.closeText;
  if (fallback) close.hidden = true;
  const done = () => { wrap.remove(); close.remove(); removeEventListener('keydown', onKey); onClose?.(); };
  const onKey = (e) => { if (e.key === 'Escape' && !fallback && !document.querySelector('.lightbox')) done(); };
  close.addEventListener('click', done);
  addEventListener('keydown', onKey);
  document.body.append(wrap, close);
  (fallback ? wrap : close).focus?.();
  return { close: done };
}

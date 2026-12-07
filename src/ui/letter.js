// The night letter: Angelo's words, line by line, on a quiet lace page. It covers the whole
// screen: on a desktop or a phone held sideways the right half is a slow collage of every
// chapter's photos and videos; on a phone held upright the collage drifts behind the page,
// faint, and the page is paper.
import gsap from 'gsap';
import { ui } from '../content/copy.js';
import { letterLines } from './textview.js';
import { makeLace } from '../lib/lacecanvas.js';
import { makeCollage } from './collage.js';
import { reduced } from '../lib/motion.js';
import * as audio from '../audio/audio.js';

export function openLetter() {
  return new Promise((resolve) => {
    const wrap = document.createElement('section');
    wrap.className = 'letter'; wrap.setAttribute('aria-label', 'A letter');
    wrap.innerHTML = `<div class="letter__wall"></div><div class="letter__side"><div class="letter__page"><div class="letter__lines" aria-live="polite"></div>
      <div class="letter__foot"><button type="button" class="btn btn--red letter__yes" hidden>${ui.finalButton}</button>
</div></div></div>`;
    document.getElementById('app').append(wrap);
    const collage = makeCollage(wrap.querySelector('.letter__wall'));
    const page = wrap.querySelector('.letter__page');
    const box = wrap.querySelector('.letter__lines');
    const yes = wrap.querySelector('.letter__yes');
    makeLace(wrap.querySelector('.letter__side'), { theme: 'dark', layout: 'page', draw: true, dur: 1100 }); // a new pattern each time
    const lines = letterLines();
    const ps = lines.map((l) => {
      const p = document.createElement('p'); p.textContent = l;
      if (/PLACEHOLDER/.test(l)) p.className = 'letter__placeholder';
      box.append(p); return p;
    });
    let i = 0, timer = null;
    const nextLine = () => {
      clearTimeout(timer);
      if (i < ps.length) {
        ps[i].classList.add('is-in');
        if (i === 0) setTimeout(() => collage.start(), 600); // the photos start loading once the words have begun
        ps[i].scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
        i++;
        timer = setTimeout(nextLine, Math.min(5200, 1400 + ps[i - 1].textContent.length * 38));
      } else {
        yes.hidden = false;
        requestAnimationFrame(() => yes.classList.add('is-in'));
        wrap.removeEventListener('click', skip);
        setTimeout(() => yes.focus({ preventScroll: true }), 400);
      }
    };
    // a tap moves the letter along a little faster
    const skip = (e) => { if (e.target === yes) return; nextLine(); };
    wrap.addEventListener('click', skip);
    timer = setTimeout(nextLine, 900);
    yes.addEventListener('click', () => {
      yes.disabled = true;
      gsap.to(page, { opacity: 0, scale: 0.97, duration: 0.9, delay: 0.2, ease: 'power2.in' });
      gsap.to(collage.el, { opacity: 0, duration: 1, delay: 0.2, ease: 'power2.in' });
      resolve(yes);
    }, { once: true });
  });
}

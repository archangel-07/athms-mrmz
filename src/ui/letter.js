// The night letter: Angelo's words, line by line, on a quiet lace page.
import gsap from 'gsap';
import { ui, credits } from '../content/copy.js';
import { letterLines } from './textview.js';
import { lace } from '../lib/lace.js';
import { reduced } from '../lib/motion.js';
import * as audio from '../audio/audio.js';

export function openLetter() {
  return new Promise((resolve) => {
    const wrap = document.createElement('section');
    wrap.className = 'letter'; wrap.setAttribute('aria-label', 'A letter');
    wrap.innerHTML = `<div class="letter__page"><div class="letter__lines" aria-live="polite"></div>
      <div class="letter__foot"><button type="button" class="btn btn--red letter__yes" hidden>${ui.finalButton}</button>
      <p class="credits">${credits}</p></div></div>`;
    document.getElementById('app').append(wrap);
    const page = wrap.querySelector('.letter__page');
    const box = wrap.querySelector('.letter__lines');
    const yes = wrap.querySelector('.letter__yes');
    const cr = wrap.querySelector('.credits'); cr.style.opacity = 0;
    lace(page, { night: true, inset: 8, scallop: 22, amp: 4, dur: 1600 });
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
        ps[i].scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
        i++;
        timer = setTimeout(nextLine, Math.min(5200, 1400 + ps[i - 1].textContent.length * 38));
      } else {
        yes.hidden = false;
        requestAnimationFrame(() => yes.classList.add('is-in'));
        gsap.to(cr, { opacity: 1, duration: 1.2, delay: 0.6 });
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
      resolve(yes);
    }, { once: true });
  });
}

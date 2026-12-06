// Settings: a white lace panel like the story panel (right side on desktop, a
// sheet on phones). Everything applies live and is saved on this device. No
// setting recompiles a shader: they are uniforms, sizes and material swaps.
import { settings, DEFAULTS } from '../lib/settings.js';
import { makeLace } from '../lib/lacecanvas.js';
import { keyName } from './prompts.js';
import * as audio from '../audio/audio.js';
import { panelUp } from '../lib/panel.js';

const seg = (k, label, opts) => ({ k, label, type: 'seg', opts });
const range = (k, label, min, max, step, fmt) => ({ k, label, type: 'range', min, max, step, fmt });
const toggle = (k, label, hint) => ({ k, label, type: 'toggle', hint });
const pct = (v) => `${Math.round(v * 100)}%`;

const MAIN = [
  seg('quality', 'Quality', [['auto', 'Auto'], ['high', 'High'], ['balanced', 'Balanced'], ['light', 'Light']]),
  seg('reduce', 'Reduce motion', [['system', 'Like my device'], ['on', 'On'], ['off', 'Off']]),
  range('lookSens', 'Look sensitivity', 0.4, 2, 0.05, pct),
  toggle('lookInvert', 'Invert look', 'Drag moves the view the other way'),
  seg('uiScale', 'Text and button size', [['auto', 'Auto'], [100, '100%'], [125, '125%'], [150, '150%']]),
  seg('void', 'Background', [['dark', 'Dark'], ['light', 'Light']]),
  range('walkSpeed', 'Walk speed', 0.6, 1.6, 0.05, pct),
  range('dotSize', 'Dot size', 0.6, 1.6, 0.05, pct),
  range('density', 'Dot density', 0.4, 1, 0.05, pct),
];
const ADVANCED = [
  toggle('classic', 'Classic look', 'The round 2 style: soft dots on dim surfaces'),
  toggle('fps', 'Frame rate counter'),
];

let open = null;

export function isSettingsOpen() { return !!open; }

export function openSettings({ touch = false, canReset = true, onReset, onClose } = {}) {
  if (open) return open;
  const el = document.createElement('section');
  el.className = 'settings'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'settings-title');
  const row = (c) => {
    const id = `set-${c.k}`, v = settings.get(c.k);
    if (c.type === 'seg') {
      return `<fieldset class="set set--seg"><legend class="set__label">${c.label}</legend><div class="seg">${c.opts.map(([val, txt]) =>
        `<label class="seg__opt"><input type="radio" name="${id}" value="${val}"${String(v) === String(val) ? ' checked' : ''}><span>${txt}</span></label>`).join('')}</div></fieldset>`;
    }
    if (c.type === 'range') {
      return `<div class="set set--range"><label class="set__label" for="${id}">${c.label} <output class="set__val" for="${id}">${c.fmt(v)}</output></label>
        <input id="${id}" type="range" min="${c.min}" max="${c.max}" step="${c.step}" value="${v}" data-k="${c.k}"></div>`;
    }
    return `<div class="set set--toggle"><label class="tog" for="${id}"><span class="tog__text"><span class="set__label">${c.label}</span>${c.hint ? `<span class="set__hint">${c.hint}</span>` : ''}</span>
      <input id="${id}" type="checkbox" role="switch" data-k="${c.k}"${v ? ' checked' : ''}><span class="tog__sw" aria-hidden="true"></span></label></div>`;
  };
  el.innerHTML = `<div class="settings__in">
    <div class="settings__head"><h2 id="settings-title" class="settings__title" tabindex="-1">Settings</h2>
      <button type="button" class="btn btn--ghost settings__close" aria-label="Close settings">Close</button></div>
    ${MAIN.map(row).join('')}
    ${touch ? '' : `<div class="set set--key"><span class="set__label" id="set-key-l">Look-around key</span>
      <button type="button" class="keycap-btn" aria-describedby="set-key-l"><kbd>${keyName(settings.get('lockKey'))}</kbd><span class="keycap-btn__txt">Change</span></button></div>`}
    <details class="set-adv"><summary>Advanced</summary>${ADVANCED.map(row).join('')}</details>
    <div class="set set--reset"><button type="button" class="btn btn--ghost set-reset">Reset progress</button>
      <div class="set-confirm" hidden><p class="set__hint">This clears the medallions and lemons and starts again from the hallway. Your settings stay.</p>
        <div class="set-confirm__row"><button type="button" class="btn btn--burgundy set-reset-yes">Yes, start over</button><button type="button" class="btn btn--ghost set-reset-no">Keep my progress</button></div></div></div>
    <button type="button" class="set-defaults">Put settings back to how they started</button>
  </div>`;
  document.getElementById('app').append(el);
  const strip = makeLace(el, { theme: 'white', layout: 'strip' });
  requestAnimationFrame(() => el.classList.add('is-open'));
  panelUp(true);
  const last = document.activeElement;
  setTimeout(() => el.querySelector('.settings__title').focus({ preventScroll: true }), 80);

  // live changes
  el.addEventListener('change', (e) => {
    const t = e.target;
    if (t.type === 'radio') { settings.set(t.name.slice(4), /^\d+$/.test(t.value) ? +t.value : t.value); audio.play('tap', { volume: 0.4 }); }
    else if (t.type === 'checkbox' && t.dataset.k) { settings.set(t.dataset.k, t.checked); audio.play('tap', { volume: 0.4 }); }
  });
  el.addEventListener('input', (e) => {
    const t = e.target; if (t.type !== 'range') return;
    settings.set(t.dataset.k, +t.value);
    const c = MAIN.find((m) => m.k === t.dataset.k); t.closest('.set').querySelector('.set__val').textContent = c.fmt(+t.value);
  });

  // rebind the look-around key: the next key pressed (Esc cancels)
  const kb = el.querySelector('.keycap-btn');
  let listening = false;
  kb?.addEventListener('click', () => {
    if (listening) return;
    listening = true; kb.classList.add('is-listening'); kb.querySelector('.keycap-btn__txt').textContent = 'Press a key';
    const onKey = (e) => {
      e.preventDefault(); e.stopPropagation();
      removeEventListener('keydown', onKey, true);
      listening = false; kb.classList.remove('is-listening');
      if (e.code !== 'Escape' && !/^(Key[WASDEM]|Arrow|Tab|Enter|Space)/.test(e.code)) settings.set('lockKey', e.code);
      kb.querySelector('kbd').textContent = keyName(settings.get('lockKey'));
      kb.querySelector('.keycap-btn__txt').textContent = 'Change';
    };
    addEventListener('keydown', onKey, true);
  });

  // reset progress, with a confirm step
  const confirm = el.querySelector('.set-confirm'), resetBtn = el.querySelector('.set-reset');
  if (!canReset) { resetBtn.disabled = true; resetBtn.insertAdjacentHTML('afterend', '<p class="set__hint">Close the story you are in first.</p>'); }
  resetBtn.addEventListener('click', () => { confirm.hidden = false; resetBtn.hidden = true; el.querySelector('.set-reset-no').focus(); });
  el.querySelector('.set-reset-no').addEventListener('click', () => { confirm.hidden = true; resetBtn.hidden = false; resetBtn.focus(); });
  el.querySelector('.set-reset-yes').addEventListener('click', () => { close(); onReset?.(); });
  el.querySelector('.set-defaults').addEventListener('click', () => {
    for (const [k, v] of Object.entries(DEFAULTS)) settings.set(k, v);
    close(); openSettings({ touch, canReset, onReset, onClose });
  });

  const onKey = (e) => {
    if (listening) return;
    if (e.key === 'Escape' || ((e.key === 'm' || e.key === 'M') && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName))) { e.preventDefault(); close(); return; }
    if (e.key === 'Tab') { // keep Tab inside
      const f = [...el.querySelectorAll('button, input, summary, [tabindex="-1"]')].filter((b) => !b.disabled && b.getClientRects().length && !b.closest('[hidden]'));
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  };
  addEventListener('keydown', onKey);
  const onScene = (e) => { if (e.target.id === 'gl') close(); };
  setTimeout(() => addEventListener('pointerdown', onScene), 300);
  el.querySelector('.settings__close').addEventListener('click', () => { audio.play('tap'); close(); });

  function close() {
    if (!open) return;
    open = null;
    removeEventListener('keydown', onKey); removeEventListener('pointerdown', onScene);
    el.classList.remove('is-open'); panelUp(false);
    setTimeout(() => { strip.stop(); el.remove(); }, 500);
    if (last?.isConnected) last.focus?.({ preventScroll: true });
    onClose?.();
  }
  open = { el, close };
  return open;
}

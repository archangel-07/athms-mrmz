import { settings } from './settings.js';

// Reduce motion follows the system unless she picked On or Off in settings.
const mq = matchMedia('(prefers-reduced-motion: reduce)');
export const reduced = () => { const s = settings.get('reduce'); return s === 'on' ? true : s === 'off' ? false : mq.matches; };
export const onReducedChange = (fn) => {
  mq.addEventListener?.('change', () => fn(reduced()));
  settings.on((k) => { if (k === 'reduce') fn(reduced()); });
};

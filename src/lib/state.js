// Progress for one playthrough. Lives in sessionStorage so a reload keeps it,
// and the final button wipes it.
export const CHAPTERS = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'];
export const LITTLE = ['a', 'b', 'c', 'd'];
export const ALL = [...CHAPTERS, ...LITTLE];
const KEY = 'ofy.progress';

const blank = () => ({ done: [], lemons: [], seenPrologue: false, letter: false });
let s = blank();
try { s = { ...blank(), ...JSON.parse(sessionStorage.getItem(KEY) || '{}') }; } catch { /* ignore */ }

const subs = new Set();
const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } subs.forEach((f) => f(s)); };

export const state = {
  get: () => s,
  isDone: (id) => s.done.includes(id),
  markDone(id) { if (!s.done.includes(id)) { s.done.push(id); save(); return true; } return false; },
  mirrorOpen: () => ALL.every((id) => s.done.includes(id)),
  hasLemon: (id) => s.lemons.includes(id),
  addLemon(id) { if (!s.lemons.includes(id)) { s.lemons.push(id); save(); return true; } return false; },
  set(k, v) { s[k] = v; save(); },
  reset() { s = blank(); save(); },
  on(fn) { subs.add(fn); return () => subs.delete(fn); },
};

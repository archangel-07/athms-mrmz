// Settings saved on this device. localStorage can be missing or throw (private
// modes, full storage): everything still works, it just won't remember.
const KEY = 'ofy.settings';
export const DEFAULTS = {
  quality: 'auto', // auto | high | balanced | light
  reduce: 'system', // system | on | off
  lookSens: 1, // 0.4 .. 2
  lookInvert: false, // false: drag turns the view toward the drag
  uiScale: 'auto', // auto | 100 | 125 | 150
  void: 'dark', // light | dark
  lockKey: 'AltLeft',
  classic: false,
  dotSize: 1, // 0.6 .. 1.6
  density: 1, // 0.4 .. 1
  walkSpeed: 1, // 0.6 .. 1.6
  fps: false,
};
let s = { ...DEFAULTS };
try { s = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* storage unavailable */ }
const subs = new Set();
export const settings = {
  get: (k) => s[k],
  all: () => ({ ...s }),
  set(k, v) {
    s[k] = v;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
    subs.forEach((f) => f(k, v, s));
  },
  on(f) { subs.add(f); return () => subs.delete(f); },
};

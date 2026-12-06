// Game-style prompts along the bottom: a key cap with the key's name and a short
// verb, on a dark panel. Which ones show depends on what she is doing (walking,
// near something, reading a story, in a menu). Each one stops showing after she
// has used it a few times. Counts are kept on the device when it allows.
const KEY = 'ofy.hints';
const ENOUGH = 3;
let used = {};
try { used = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* storage unavailable */ }

// "AltLeft" -> "Left Alt", "KeyE" -> "E"
export function keyName(code) {
  if (!code) return '';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const m = code.match(/^(Alt|Control|Shift|Meta)(Left|Right)$/);
  if (m) return `${m[2]} ${{ Control: 'Ctrl', Meta: 'Cmd' }[m[1]] || m[1]}`;
  return { Space: 'Space', Backquote: '`', Tab: 'Tab', CapsLock: 'Caps Lock' }[code] || code;
}

export function makePrompts(parent) {
  const el = document.createElement('div');
  el.className = 'prompts is-empty';
  el.setAttribute('aria-hidden', 'true'); // the same help is in the labels and the text view
  parent.append(el);
  let cur = '';
  return {
    el,
    // items: [{ id, keys: ['E'], verb: 'Open', always }]
    set(items) {
      const show = items.filter((i) => i.always || (used[i.id] || 0) < ENOUGH);
      const html = show.map((i) => `<span class="prompt">${i.keys.map((k) => `<kbd>${k}</kbd>`).join('')}<span class="prompt__verb">${i.verb}</span></span>`).join('');
      if (html === cur) return;
      cur = html; el.innerHTML = html; el.classList.toggle('is-empty', !show.length);
    },
    used(id) {
      used[id] = (used[id] || 0) + 1;
      try { localStorage.setItem(KEY, JSON.stringify(used)); } catch { /* storage unavailable */ }
    },
  };
}

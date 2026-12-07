import manifest from '../content/media.json';
import { decrypt } from './crypto.js';

const urls = new Map();
const BASE = import.meta.env.BASE_URL;

export function info(key, size = 'card') {
  const m = manifest[key];
  if (!m) throw new Error(`no media ${key}`);
  return { ...(m[size] || m.full), type: m.type };
}

export function url(key, size = 'card') {
  const { f, type } = info(key, size);
  if (!urls.has(f)) {
    urls.set(f, fetch(`${BASE}m/${f}.bin`)
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(decrypt)
      .then((plain) => URL.createObjectURL(new Blob([plain], { type })))
      .catch((e) => { urls.delete(f); throw e; }));
  }
  return urls.get(f);
}

export const preload = (keys, size = 'card') => Promise.allSettled(keys.map((k) => url(k, size)));

// A URL of its own, for a caller that frees it (URL.revokeObjectURL) when done; the
// letter's collage uses this so its memory stays flat while it scrolls.
export function fresh(key, size = 'card') {
  const { f, type } = info(key, size);
  return fetch(`${BASE}m/${f}.bin`)
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then(decrypt)
    .then((plain) => URL.createObjectURL(new Blob([plain], { type })));
}
export const keys = () => Object.keys(manifest);

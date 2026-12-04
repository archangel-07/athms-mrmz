// Front-door lock + media key. The passcode never appears in this repo:
// PBKDF2 gives 512 bits, the first half is compared to a stored verifier,
// the second half decrypts the photos and videos (AES-GCM).
import kdf from '../content/kdf.json';

const hex = (h) => Uint8Array.from(h.match(/../g), (b) => parseInt(b, 16));
const toHex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join('');
const SKEY = 'ofy.k';

let aesKey = null;

export async function tryPasscode(pass) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: hex(kdf.salt), iterations: kdf.iterations }, base, 512));
  if (toHex(bits.slice(0, 32)) !== kdf.verifier) return false;
  const raw = bits.slice(32);
  aesKey = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  try { sessionStorage.setItem(SKEY, toHex(raw)); } catch { /* private mode: fine */ }
  return true;
}

export async function restoreSession() {
  try {
    const h = sessionStorage.getItem(SKEY);
    if (!h || h.length !== 64) return false;
    aesKey = await crypto.subtle.importKey('raw', hex(h), 'AES-GCM', false, ['decrypt']);
    return true;
  } catch { return false; }
}

export async function decrypt(buf) {
  if (!aesKey) throw new Error('locked');
  const u8 = new Uint8Array(buf);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8.slice(0, 12) }, aesKey, u8.slice(12));
}

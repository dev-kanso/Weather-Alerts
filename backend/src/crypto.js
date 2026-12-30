// Web Crypto only: identical in Workers and Node 22.
const enc = new TextEncoder(), dec = new TextDecoder();
export const b64u = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export const randomToken = (n = 32) => b64u(crypto.getRandomValues(new Uint8Array(n)));
export const sha256 = async s => b64u(await crypto.subtle.digest('SHA-256', enc.encode(s)));

// DATA_KEY: 32 random bytes, base64. Separate encryption and MAC keys are derived from it.
export async function loadKeys(secret) {
  let raw;
  try { raw = unb64u(String(secret).trim()); } catch { raw = []; }
  if (raw.length !== 32) throw new Error('config');
  const base = await crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveKey']);
  const derive = (info, alg, use) => crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode(info) }, base, alg, false, use);
  return {
    aes: await derive('endpoint-encryption-v1', { name: 'AES-GCM', length: 256 }, ['encrypt', 'decrypt']),
    mac: await derive('lookup-mac-v1', { name: 'HMAC', hash: 'SHA-256', length: 256 }, ['sign']),
  };
}
export const hmac = async (keys, s) => b64u(await crypto.subtle.sign('HMAC', keys.mac, enc.encode(s)));

// The record id is bound as additional data, so a ciphertext cannot be moved to another row.
export async function seal(keys, text, id) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(id) }, keys.aes, enc.encode(text));
  return `v1.${b64u(iv)}.${b64u(ct)}`;
}
export async function open(keys, sealed, id) {
  const [v, iv, ct] = sealed.split('.');
  if (v !== 'v1') throw new Error('key_version');
  return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(iv), additionalData: enc.encode(id) }, keys.aes, unb64u(ct)));
}

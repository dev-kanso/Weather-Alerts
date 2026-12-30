// VAPID (RFC 8292) and payload-less Web Push (RFC 8030). Web Crypto only.
import { b64u } from '../crypto.js';

const enc = new TextEncoder();
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
// Apple asks senders not to make a new token more than once an hour, so tokens are kept for the life
// of the Worker isolate (best effort), not just one run.
const tokens = new Map();
const EC = { name: 'ECDSA', namedCurve: 'P-256' }, SIGN = { name: 'ECDSA', hash: 'SHA-256' };

// Returns null unless push is switched on. Throws 'vapid_config' if switched on but wrong.
export async function loadVapid(env) {
  if (env.PUSH_ENABLED !== '1') return null;
  try {
    const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: d, VAPID_SUBJECT: subject } = env;
    if (!/^(mailto:[^\s@]+@[^\s@]+|https:\/\/\S+)$/.test(subject ?? '')) throw 0;
    const p = bytes(pub);
    if (p.length !== 65 || p[0] !== 4 || bytes(d).length !== 32) throw 0;
    const jwk = { kty: 'EC', crv: 'P-256', x: b64u(p.slice(1, 33)), y: b64u(p.slice(33)) };
    const key = await crypto.subtle.importKey('jwk', { ...jwk, d }, EC, false, ['sign']);
    const check = await crypto.subtle.importKey('jwk', jwk, EC, false, ['verify']);
    const sample = enc.encode('pair');
    if (!await crypto.subtle.verify(SIGN, check, await crypto.subtle.sign(SIGN, key, sample), sample)) throw 0;
    return { publicKey: pub, key, subject };
  } catch { throw new Error('vapid_config'); }
}

export async function authorization(vapid, endpoint, now) {
  const aud = new URL(endpoint).origin;
  const id = `${vapid.publicKey}|${vapid.subject}|${aud}`;
  const kept = tokens.get(id);
  if (kept && kept.exp - now > 3600 && kept.exp - now <= 12 * 3600) return kept.header;
  const part = o => b64u(enc.encode(JSON.stringify(o)));
  const exp = now + 12 * 3600;
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud, exp, sub: vapid.subject })}`;
  const sig = b64u(await crypto.subtle.sign(SIGN, vapid.key, enc.encode(unsigned)));
  const header = `vapid t=${unsigned}.${sig}, k=${vapid.publicKey}`;
  tokens.set(id, { header, exp });
  return header;
}

// outcome: accepted | gone (delete) | rejected (our fault; keep) | retry
export async function sendPush(vapid, endpoint, { now, ttl = 3600, fetcher = fetch }) {
  try {
    const res = await fetcher(endpoint, {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(5000),
      headers: { authorization: await authorization(vapid, endpoint, now), ttl: String(ttl), urgency: 'high', 'content-length': '0' },
    });
    const s = res.status;
    const outcome = [200, 201, 202].includes(s) ? 'accepted' : s === 404 || s === 410 ? 'gone'
      : s === 429 || s >= 500 ? 'retry' : 'rejected';
    return { outcome, status: s };
  } catch { return { outcome: 'retry', status: null }; }
}

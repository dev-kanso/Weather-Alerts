import { loadKeys, randomToken, sha256, hmac, seal } from './crypto.js';
import { ApiError, exactKeys, validatePrefs, validatePlaceId, validateEndpoint } from './validate.js';
import * as data from './data.js';
import { loadVapid, sendPush } from './push/vapid.js';
import { open } from './crypto.js';
import { runMonitor } from './monitor.js';
import { MONITOR_CRON, LIMITS } from './constants.js';
import { report } from './health.js';

const MAX_BODY = 4096, HOUR = 3600;
const json = (status, body, headers = {}) => new Response(body === null ? null : JSON.stringify(body), {
  status,
  headers: {
    ...(body === null ? {} : { 'content-type': 'application/json; charset=utf-8' }),
    'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
    'content-security-policy': "default-src 'none'; frame-ancestors 'none'", ...headers,
  },
});

async function readJson(request) {
  if (!/^application\/json\b/i.test(request.headers.get('content-type') || ''))
    throw new ApiError(415, 'unsupported_media_type', 'Send JSON.');
  const tooBig = () => new ApiError(413, 'body_too_large', 'Request is too large.');
  if (Number(request.headers.get('content-length')) > MAX_BODY) throw tooBig();
  const chunks = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    if ((size += chunk.length) > MAX_BODY) throw tooBig();
    chunks.push(chunk);
  }
  try { return JSON.parse(await new Blob(chunks).text()); }
  catch { throw new ApiError(400, 'invalid_json', 'The request could not be read.'); }
}

// IPv6 is grouped by /64 so one connection cannot rotate through addresses.
function network(request) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  if (!ip.includes(':')) return ip;
  const [head, tail = ''] = ip.split('::');
  const a = head.split(':').filter(Boolean), b = tail.split(':').filter(Boolean);
  const full = ip.includes('::') ? [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b] : a;
  return full.slice(0, 4).map(x => x.toLowerCase().replace(/^0+(?=.)/, '')).join(':');
}

async function limit(env, keys, kind, subject, now) {
  const key = await hmac(keys, `${kind}|${subject}`);
  if (!await data.hit(env.DB, key, HOUR, LIMITS[kind], now))
    throw new ApiError(429, 'rate_limited', 'Too many attempts. Try again later.');
}

async function authenticate(request, env, keys, now) {
  const m = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get('authorization') || '');
  const sub = m && await data.findByToken(env.DB, await sha256(m[1]), now);
  if (sub) return sub;
  await limit(env, keys, 'badToken', network(request), now);
  throw new ApiError(401, 'unauthorized', 'This device is not signed up.');
}

// What a subscriber may see about themselves. Never the endpoint, hashes or internal id.
const view = s => ({
  status: s.status,
  place: { id: s.place_id, name: s.place_name, state: s.place_state, kind: s.place_kind },
  prefs: JSON.parse(s.prefs),
  createdAt: s.created_at,
});

async function knownPlace(env, id) {
  const place = await data.findPlace(env.DB, validatePlaceId(id));
  if (!place) throw new ApiError(400, 'unknown_place', 'Choose a place from the list.');
  return place;
}
const pilotFull = () => new ApiError(409, 'pilot_full', 'The pilot is full. We have not saved your details.');

// Sends to the caller's own subscription only. There is no route that can address anyone else.
async function testPush(env, keys, sub, vapid, now) {
  await data.setTest(env.DB, sub.id, now);
  const result = await sendPush(vapid, await open(keys, sub.endpoint_enc, sub.id), { now, ttl: 300, fetcher: env.pushFetch });
  if (result.outcome === 'gone') {
    await data.deleteSubscription(env.DB, sub.id, now);
    throw new ApiError(410, 'subscription_gone', 'This browser’s notification address has expired. Set up again.');
  }
  await data.logAttempt(env.DB, sub.id, 'test', result, now).run();
  if (result.outcome !== 'accepted') throw new ApiError(502, 'push_failed', 'The test notification could not be sent. Try again later.');
}
const pushConfig = env => loadVapid(env).catch(() => { console.error('vapid_config'); return null; });

const routes = {
  'GET /api/health': async ({ env, now }) => {
    const body = await report(env, await pushConfig(env), now);
    return json(body.ok ? 200 : 503, body);
  },

  'GET /api/availability': async ({ env, now }) => {
    const { active } = await data.counts(env.DB, '', now);
    const vapid = await pushConfig(env);
    return json(200, { registrationOpen: env.REGISTRATION_OPEN === '1', pilotFull: active >= data.PILOT_CAP, vapidPublicKey: vapid?.publicKey ?? null });
  },

  'POST /api/subscription': async ({ request, env, keys, now }) => {
    if (env.REGISTRATION_OPEN !== '1') throw new ApiError(503, 'registration_closed', 'Sign-up is not open. Nothing was saved.');
    const body = exactKeys(await readJson(request), ['endpoint', 'placeId', 'prefs']);
    const endpoint = validateEndpoint(body.endpoint);
    const prefs = validatePrefs(body.prefs);
    const place = await knownPlace(env, body.placeId);
    await limit(env, keys, 'signup', network(request), now);
    await limit(env, keys, 'signupGlobal', 'all', now);
    const endpointHash = await hmac(keys, `endpoint|${endpoint}`);
    const n = await data.counts(env.DB, endpointHash, now);
    if (n.active >= data.PILOT_CAP && !n.mine) throw pilotFull();
    if (n.pending >= data.PENDING_CAP) throw new ApiError(503, 'busy', 'Too many sign-ups are waiting. Try again later.');
    const id = randomToken(16), token = randomToken();
    await data.createPending(env.DB, {
      id, endpointHash, now, placeId: place.id, prefs: JSON.stringify(prefs),
      tokenHash: await sha256(token), endpointEnc: await seal(keys, endpoint, id),
    });
    return json(201, { token, status: 'pending' });
  },

  // Activation needs the push service to accept a test push. The simulated flag is for local development.
  'POST /api/subscription/activate': async ({ env, keys, now, sub }) => {
    const vapid = await pushConfig(env);
    if (!vapid && env.ALLOW_SIMULATED_ACTIVATION !== '1')
      throw new ApiError(503, 'activation_unavailable', 'Test notifications are not available yet.');
    if (sub.status !== 'active') {
      if (vapid) await testPush(env, keys, sub, vapid, now);
      if (!await data.activate(env.DB, sub, now)) throw pilotFull();
    }
    return json(200, { status: 'active' });
  },

  'GET /api/subscription': async ({ sub }) => json(200, view(sub)),

  'PUT /api/subscription/preferences': async ({ request, env, sub }) => {
    const prefs = validatePrefs(exactKeys(await readJson(request), ['prefs']).prefs);
    await data.setPrefs(env.DB, sub.id, JSON.stringify(prefs));
    return json(200, view({ ...sub, prefs: JSON.stringify(prefs) }));
  },

  'PUT /api/subscription/location': async ({ request, env, sub }) => {
    const place = await knownPlace(env, exactKeys(await readJson(request), ['placeId']).placeId);
    await data.setPlace(env.DB, sub.id, place.id);
    return json(200, view({ ...sub, place_id: place.id, place_name: place.name, place_state: place.state, place_kind: place.kind }));
  },

  'PUT /api/subscription/endpoint': async ({ request, env, keys, sub }) => {
    // Replacing an address removes other records that use it, so only a proven (active) record may.
    if (sub.status !== 'active') throw new ApiError(409, 'not_active', 'Finish setting up first.');
    const endpoint = validateEndpoint(exactKeys(await readJson(request), ['endpoint']).endpoint);
    await data.setEndpoint(env.DB, sub.id, await hmac(keys, `endpoint|${endpoint}`), await seal(keys, endpoint, sub.id));
    return json(204, null);
  },

  'DELETE /api/subscription': async ({ env, now, sub }) => {
    await data.deleteSubscription(env.DB, sub.id, now);
    return json(204, null);
  },

  'POST /api/push/test': async ({ env, keys, now, sub }) => {
    const vapid = await pushConfig(env);
    if (!vapid || sub.status !== 'active') throw new ApiError(503, 'push_unavailable', 'Test notifications are not available.');
    await limit(env, keys, 'test', sub.id, now);
    await testPush(env, keys, sub, vapid, now);
    return json(202, { status: 'accepted' });
  },

  // Called by the service worker after an empty push.
  'POST /api/push/pending': async ({ env, now, sub }) => json(200, await data.takePending(env.DB, sub.id, now)),

  'GET /api/history': async ({ env, now, sub }) =>
    json(200, { items: (await data.history(env.DB, sub.id, now)).results }),

  // An empty list means "no alerts" only when alertsState is 'current'.
  'GET /api/status': async ({ env, now, sub }) => json(200, {
    serverTime: now, ...await data.status(env.DB, sub.place_id, now, sub.activated_at ?? 0),
    forecastAlerts: await data.forecastAlerts(env.DB, sub.id, sub.place_id),
  }),
};
const PUBLIC = ['GET /api/health', 'GET /api/availability', 'POST /api/subscription'];

async function handle(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/')) return env.ASSETS ? env.ASSETS.fetch(request) : json(404, null);
  const origin = request.headers.get('origin');
  const allowed = !origin || origin === url.origin || origin === env.WEB_ORIGIN;
  const cors = origin && allowed ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {};
  const fail = (e, headers = cors) => json(e.status, { error: { code: e.code, message: e.message, fields: e.fields } }, headers);
  try {
    if (!allowed) throw new ApiError(403, 'forbidden_origin', 'Request not allowed.');
    const methods = Object.keys(routes).filter(k => k.split(' ')[1] === url.pathname).map(k => k.split(' ')[0]);
    if (!methods.length) throw new ApiError(404, 'not_found', 'Not found.');
    if (request.method === 'OPTIONS') return json(204, null, {
      ...cors, 'access-control-allow-methods': methods.join(', '),
      'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '600',
    });
    const name = `${request.method} ${url.pathname}`;
    if (!Object.hasOwn(routes, name))
      return fail(new ApiError(405, 'method_not_allowed', 'Method not allowed.'), { ...cors, allow: methods.join(', ') });
    const ctx = { request, env, keys: await loadKeys(env.DATA_KEY), now: Math.floor(Date.now() / 1000) };
    if (!PUBLIC.includes(name)) {
      ctx.sub = await authenticate(request, env, ctx.keys, ctx.now);
      if (request.method !== 'GET' && request.method !== 'DELETE') // deleting is never throttled
        await limit(env, ctx.keys, 'write', ctx.sub.id, ctx.now);
    }
    const response = await routes[name](ctx);
    for (const [k, v] of Object.entries(cors)) response.headers.set(k, v);
    return response;
  } catch (e) {
    if (e instanceof ApiError) return fail(e);
    console.error('api_error', e?.name); // never the message, URL, headers or body
    return fail(new ApiError(503, 'unavailable', 'Something went wrong. Please try again.'));
  }
}

export default {
  fetch: handle,
  async scheduled(event, env) {
    if (event.cron !== MONITOR_CRON) return void await data.cleanup(env.DB, Math.floor(Date.now() / 1000));
    try {
      const summary = await runMonitor(env);
      if (summary.skipped !== 'disabled') console.log('monitor', JSON.stringify(summary)); // counts and codes only
    } catch (e) { console.error('monitor_error', e?.name); }
  },
};

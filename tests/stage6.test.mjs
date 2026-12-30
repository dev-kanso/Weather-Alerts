// node --test tests/stage6.test.mjs  Web Push with a mocked push service and browser. Keys are made per run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import worker from '../backend/src/index.js';
import { runMonitor } from '../backend/src/monitor.js';
import { loadVapid } from '../backend/src/push/vapid.js';
import { localD1 } from '../scripts/local-d1.mjs';
import { mockNws, alert, collection, grid } from './nws-mock.mjs';

async function vapidEnv() {
  const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return { PUSH_ENABLED: '1', VAPID_SUBJECT: 'mailto:owner@example.org', publicKey: k.publicKey,
    VAPID_PUBLIC_KEY: Buffer.from(await crypto.subtle.exportKey('raw', k.publicKey)).toString('base64url'),
    VAPID_PRIVATE_KEY: (await crypto.subtle.exportKey('jwk', k.privateKey)).d };
}
const PREFS = { heat: true, cold: true, rain: true, wind: true, storm: true, snow: true, other: true, advisories: false,
  maxT: 100, maxTOn: true, minT: 20, minTOn: true, rainIn: 2, rainInOn: true, gust: 45, gustOn: true,
  snowIn: 2, snowInOn: true, iceIn: 0.1, iceInOn: true };

async function setup() {
  const DB = localD1(); DB.migrate();
  DB.sqlite.exec("INSERT INTO places VALUES ('p:1000000','place','CA','CA','Town',37,-122)");
  const sent = [], push = { status: 201 };
  const env = { DB, ...await vapidEnv(), DATA_KEY: randomBytes(32).toString('base64'), REGISTRATION_OPEN: '1',
    MONITORING_ENABLED: '1', NWS_CONTACT: 'owner@example.org',
    pushFetch: async (url, init) => { sent.push({ url, init }); return { status: push.status }; } };
  const call = async (method, path, token, body) => {
    const res = await worker.fetch(new Request(`https://app.test${path}`, { method,
      headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body) }), env);
    return { status: res.status, body: res.status === 204 ? null : await res.json() };
  };
  const join = async (n, prefs = PREFS) => {
    const { body } = await call('POST', '/api/subscription', null, { endpoint: `https://fcm.googleapis.com/fcm/send/test-${n}`, placeId: 'p:1000000', prefs });
    await call('POST', '/api/subscription/activate', body.token);
    return body.token;
  };
  const sql = s => DB.sqlite.prepare(s).all().map(r => ({ ...r }));
  const clock = { t: Math.floor(Date.now() / 1000) }, nws = mockNws(clock);
  let alerts = [];
  nws.grid = () => grid(clock.t, {}, { maxT: 25, minT: 10, gust: 16, rain: 0 });
  nws.alerts = () => collection(...alerts);
  const run = async (mins = 2) => { clock.t += mins * 60; return runMonitor(env, { fetch: nws.fetch, now: () => clock.t }); };
  return { env, DB, sent, push, call, join, sql, run, clock, warn: (over = {}) => { alerts = [alert(clock.t + 660, ['CAC001'], over)]; } };
}

test('VAPID configuration is validated', async () => {
  const good = await vapidEnv();
  assert.ok(await loadVapid(good));
  assert.equal(await loadVapid({}), null);
  for (const bad of [{ VAPID_SUBJECT: 'me' }, { VAPID_PRIVATE_KEY: 'x' }, { VAPID_PRIVATE_KEY: (await vapidEnv()).VAPID_PRIVATE_KEY }])
    await assert.rejects(loadVapid({ ...good, ...bad }), /vapid_config/);
});

test('activation sends one signed, empty test push and stores the endpoint encrypted', async () => {
  const s = await setup(), token = await s.join(1);
  assert.equal(s.sent.length, 1);
  const { headers, body } = s.sent[0].init;
  assert.equal(body, undefined);
  const [, h, c, sig, k] = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(headers.authorization);
  assert.equal(k, s.env.VAPID_PUBLIC_KEY);
  assert.equal(JSON.parse(Buffer.from(c, 'base64url')).aud, 'https://fcm.googleapis.com');
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, s.env.publicKey, Buffer.from(sig, 'base64url'), Buffer.from(`${h}.${c}`)));
  assert.ok(!JSON.stringify(s.sql('SELECT * FROM subscriptions')).includes('test-1'));
  const first = (await s.call('POST', '/api/push/pending', token)).body;
  assert.deepEqual(first, { items: [], test: true });
  assert.equal((await s.call('POST', '/api/push/pending', token)).body.test, false);
});

test('test push reaches only the caller and is throttled', async () => {
  const s = await setup(), a = await s.join(1); await s.join(2); s.sent.length = 0;
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await s.call('POST', '/api/push/test', a)).status);
  assert.deepEqual(codes, [202, 202, 202, 202, 202, 429]);
  assert.ok(s.sent.every(x => x.url.endsWith('test-1')));
  assert.equal((await s.call('POST', '/api/push/test', null)).status, 401);
});

test('alerts: preferences respected, one send, no duplicates, history and removal', async () => {
  const s = await setup(), a = await s.join(1), b = await s.join(2, { ...PREFS, rain: false });
  await s.run(); s.sent.length = 0; s.warn(); await s.run();
  assert.equal(s.sent.length, 1);
  assert.ok(s.sent[0].url.endsWith('test-1'));
  const { items } = (await s.call('POST', '/api/push/pending', a)).body;
  assert.equal(items[0].title, 'NWS: Flood Warning');
  assert.match(items[0].body, /^Town: /);
  assert.deepEqual((await s.call('POST', '/api/push/pending', b)).body.items, []);
  await s.run(); await s.run();
  assert.equal(s.sent.length, 1);
  assert.equal((await s.call('GET', '/api/history', a)).body.items.length, 1);
  await s.call('DELETE', '/api/subscription', a);
  assert.equal(s.sql('SELECT * FROM notifications').length, 0);
  assert.equal(s.sql('SELECT * FROM delivery_attempts').length, 1); // only b's activation
});

for (const [status, check] of [
  [410, s => assert.equal(s.sql('SELECT * FROM subscriptions').length, 0)],
  [404, s => assert.equal(s.sql('SELECT * FROM subscriptions').length, 0)],
  [403, s => assert.equal(s.sql('SELECT status FROM notifications')[0].status, 'queued')],
  [503, s => assert.equal(s.sql('SELECT status FROM notifications')[0].status, 'queued')],
]) test(`push service answers ${status}`, async () => {
  const s = await setup(); await s.join(1); await s.run(); s.push.status = status; s.warn(); await s.run();
  check(s);
});

test('a failed send is retried, then delivered; preferences are rechecked', async () => {
  const s = await setup(), a = await s.join(1); await s.run(); s.push.status = 503; s.warn(); await s.run();
  s.push.status = 201; await s.run();
  assert.equal(s.sql('SELECT status FROM notifications')[0].status, 'sent');
  const t = await setup(), token = await t.join(1); await t.run(); t.push.status = 503; t.warn(); await t.run();
  await t.call('PUT', '/api/subscription/preferences', token, { prefs: { ...PREFS, rain: false } });
  t.sent.length = 0; t.push.status = 201; await t.run();
  assert.equal(t.sent.length, 0);
});

test('nothing is sent when push is off', async () => {
  const s = await setup(); await s.join(1); await s.run(); s.env.PUSH_ENABLED = '0'; s.sent.length = 0; s.warn(); await s.run();
  assert.equal(s.sent.length, 0);
  s.env.PUSH_ENABLED = '1'; await s.run(120); // old changes are not sent later
  assert.equal(s.sent.length, 0);
});

const fakeIdb = map => ({ open() {
  const open = {};
  queueMicrotask(() => {
    open.result = { close() {}, transaction: () => { const tx = { objectStore: () => ({
      get: k => ({ result: map.get(k) }), put: (v, k) => ({ result: map.set(k, v) }), delete: k => ({ result: map.delete(k) }) }) };
      setImmediate(() => tx.oncomplete()); return tx; } };
    open.onsuccess();
  });
  return open;
} });

test('service worker shows alerts, a marked test, or a safe generic notice; clicks open details', async () => {
  const on = {}, shown = [], opened = [];
  let reply;
  vm.runInNewContext(readFileSync(new URL('../web/sw.js', import.meta.url), 'utf8'), {
    indexedDB: fakeIdb(new Map([['token', 't']])),
    fetch: async () => { if (!reply) throw new Error('offline'); return { ok: true, json: async () => reply }; },
    self: { addEventListener: (k, f) => { on[k] = f; }, registration: { showNotification: async (title, o) => shown.push([title, o.data.url]) },
      clients: { matchAll: async () => [], openWindow: async u => opened.push(u) } },
  });
  const fire = async (k, extra) => { let p; on[k]({ waitUntil: x => { p = x; }, ...extra }); await p; };
  reply = { items: [{ id: 1, title: 'NWS: Flood Warning', body: 'x' }], test: true }; await fire('push');
  reply = null; await fire('push');
  assert.deepEqual(shown.map(x => x[0]), ['NWS: Flood Warning', 'TEST: not a weather alert', 'Weather alerts: open to check']);
  await fire('notificationclick', { notification: { close() {}, data: { url: '/#history' } } });
  assert.deepEqual(opened, ['/#history']);
});

test('frontend permission and subscription states', async () => {
  const Notification = { permission: 'denied' };
  let sub = null;
  const reg = { pushManager: { getSubscription: async () => sub } }, calls = [], map = new Map();
  const ctx = vm.createContext({ Notification, window: { PushManager: 1 }, atob,
    navigator: { serviceWorker: { register: async () => {}, ready: Promise.resolve(reg) } },
    api: async (...a) => calls.push(a), store: async (m, run) => run({ get: k => map.get(k), put: (v, k) => map.set(k, v) }) });
  vm.runInContext(readFileSync(new URL('../web/push.js', import.meta.url), 'utf8'), ctx);
  const state = () => vm.runInContext('refreshPush()', ctx);
  assert.equal(await state(), 'blocked');
  Notification.permission = 'default'; assert.equal(await state(), 'off');
  Notification.permission = 'granted'; assert.equal(await state(), 'off');
  sub = { endpoint: 'https://fcm.googleapis.com/x' };
  assert.equal(await state(), 'on'); assert.equal(await state(), 'on');
  assert.equal(calls.length, 1); // server told once
  delete ctx.window.PushManager; assert.equal(await state(), 'unavailable');
});

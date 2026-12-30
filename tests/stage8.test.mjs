// node --test tests/stage8.test.mjs  Regressions found in the Stage 8 review, and one full journey. Nothing external.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import worker from '../backend/src/index.js';
import { takePending } from '../backend/src/data.js';
import { runMonitor } from '../backend/src/monitor.js';
import { localD1 } from '../scripts/local-d1.mjs';
import { mockNws, alert, collection, grid } from './nws-mock.mjs';

const PREFS = { advisories: false, heat: true, cold: true, rain: true, wind: true, storm: true, snow: true, other: true,
  maxT: 100, maxTOn: true, minT: 20, minTOn: true, rainIn: 2, rainInOn: true, gust: 45, gustOn: true,
  snowIn: 2, snowInOn: true, iceIn: 0.1, iceInOn: true };

function setup() {
  const DB = localD1(); DB.migrate();
  DB.sqlite.exec("INSERT INTO places VALUES ('p:1000000','place','CA','CA','Town',37,-122)");
  const env = { DB, DATA_KEY: randomBytes(32).toString('base64'), REGISTRATION_OPEN: '1', ALLOW_SIMULATED_ACTIVATION: '1',
    MONITORING_ENABLED: '1', NWS_CONTACT: 'owner@example.org' };
  const call = async (method, path, token, body) => {
    const res = await worker.fetch(new Request(`https://app.test${path}`, { method,
      headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body) }), env);
    return { status: res.status, body: res.status === 204 ? null : await res.json() };
  };
  const create = async n => (await call('POST', '/api/subscription', null,
    { endpoint: `https://fcm.googleapis.com/fcm/send/test-${n}`, placeId: 'p:1000000', prefs: PREFS })).body.token;
  return { DB, env, call, create };
}

test('a record that was never activated cannot remove another subscription', async () => {
  const s = setup(), victim = await s.create(1);
  await s.call('POST', '/api/subscription/activate', victim);
  const other = await s.create(2);
  const res = await s.call('PUT', '/api/subscription/endpoint', other, { endpoint: 'https://fcm.googleapis.com/fcm/send/test-1' });
  assert.equal(res.status, 409);
  assert.equal((await s.call('GET', '/api/subscription', victim)).status, 200);
});

test('an expired queued alert is not handed to the device', async () => {
  const s = setup();
  await s.call('POST', '/api/subscription/activate', await s.create(1));
  const { id } = s.DB.sqlite.prepare('SELECT id FROM subscriptions').get(), now = Math.floor(Date.now() / 1000);
  s.DB.sqlite.prepare(`INSERT INTO notifications (subscription_id, event_key, type, title, body, source, place_name, sent_at, status, expires_at)
    VALUES (?, 'k', 'official', 'old', 'b', 's', 'Town', ?, 'queued', ?)`).run(id, now - 1800, now - 60);
  assert.deepEqual((await takePending(s.DB, id, now)).items, []);
});

test('journey: sign up, monitor, status shows both kinds of alert to their owner only, delete', async () => {
  const s = setup(), token = await s.create(1);
  await s.call('POST', '/api/subscription/activate', token);
  const clock = { t: Math.floor(Date.now() / 1000) - 200 }, nws = mockNws(clock);
  nws.grid = () => grid(clock.t, {}, { maxT: 45, minT: 15, gust: 16, rain: 0 }); // 45 C is over the 100 F limit
  nws.alerts = () => collection(alert(clock.t + 3600, ['CAC001']));
  for (let i = 0; i < 2; i++) { await runMonitor(s.env, { fetch: nws.fetch, now: () => clock.t }); clock.t += 90; }
  const { body } = await s.call('GET', '/api/status', token);
  assert.equal(body.monitoring, 'on');
  assert.equal(body.official.length, 1);
  assert.ok(body.forecastAlerts.length >= 1);
  assert.deepEqual(Object.keys(body.forecastAlerts[0]), ['title', 'reason', 'date']);
  const second = await s.create(2);
  await s.call('POST', '/api/subscription/activate', second);
  assert.deepEqual((await s.call('GET', '/api/status', second)).body.forecastAlerts, []); // not evaluated for them yet
  assert.equal((await s.call('DELETE', '/api/subscription', token)).status, 204);
  assert.equal((await s.call('GET', '/api/status', token)).status, 401);
});

// node --test tests/stage10.test.mjs  Maintenance stage: false reassurance, health check, retention,
// and a rehearsal of the deletion steps of a database restore (local SQLite, not Cloudflare).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import worker from '../backend/src/index.js';
import * as data from '../backend/src/data.js';
import { runMonitor } from '../backend/src/monitor.js';
import { localD1 } from '../scripts/local-d1.mjs';
import { mockNws, collection, grid } from './nws-mock.mjs';

const PREFS = { advisories: false, heat: true, cold: true, rain: true, wind: true, storm: true, snow: true, other: true,
  maxT: 100, maxTOn: true, minT: 20, minTOn: true, rainIn: 2, rainInOn: true, gust: 45, gustOn: true,
  snowIn: 2, snowInOn: true, iceIn: 0.1, iceInOn: true };
const seconds = () => Math.floor(Date.now() / 1000);

function setup(file) {
  const DB = localD1(file); DB.migrate();
  DB.sqlite.exec("INSERT INTO places VALUES ('p:1000000','place','CA','CA','Town',37,-122)");
  const env = { DB, DATA_KEY: randomBytes(32).toString('base64'), REGISTRATION_OPEN: '1', ALLOW_SIMULATED_ACTIVATION: '1',
    MONITORING_ENABLED: '1', NWS_CONTACT: 'owner@example.org' };
  const call = async (method, path, token, body) => {
    const res = await worker.fetch(new Request(`https://app.test${path}`, { method,
      headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body) }), env);
    return { status: res.status, body: res.status === 204 ? null : await res.json() };
  };
  const join = async (n = 1) => {
    const token = (await call('POST', '/api/subscription', null,
      { endpoint: `https://fcm.googleapis.com/fcm/send/test-${n}`, placeId: 'p:1000000', prefs: PREFS })).body.token;
    await call('POST', '/api/subscription/activate', token);
    return token;
  };
  const clock = { t: seconds() }, nws = mockNws(clock);
  nws.grid = () => grid(clock.t, {}, { maxT: 45, minT: 15, gust: 16, rain: 0 }); // over the heat limit
  nws.alerts = () => collection();
  const monitor = async (times = 2) => {
    for (let i = 0; i < times; i++) { await runMonitor(env, { fetch: nws.fetch, now: () => clock.t }); clock.t += 90; }
  };
  return { DB, env, call, join, clock, nws, monitor };
}
// Evaluation reads alert_events; dropping the table makes exactly that step fail.
const breakEvaluation = DB => DB.sqlite.exec('ALTER TABLE alert_events RENAME TO alert_events_off');
const repairEvaluation = DB => DB.sqlite.exec('ALTER TABLE alert_events_off RENAME TO alert_events');

test('status: forecast alerts are not vouched for when evaluation never succeeded', async () => {
  const s = setup(), token = await s.join();
  // Fail only the evaluation query, after forecasts have been stored.
  const prepare = s.DB.prepare;
  s.DB.prepare = sql => { if (/SELECT \* FROM alert_events/.test(sql)) throw new Error('boom'); return prepare(sql); };
  for (let i = 0; i < 2; i++) { await assert.rejects(runMonitor(s.env, { fetch: s.nws.fetch, now: () => s.clock.t })); s.clock.t += 90; }
  s.DB.prepare = prepare;
  const { body } = await s.call('GET', '/api/status', token);
  assert.equal(body.forecastState, 'current'); // the data itself is fresh
  assert.equal(body.evaluationState, 'unknown'); // but nobody compared it with the limits
});

test('status: evaluation is current after a good run, stale when it stops', async () => {
  const s = setup(), token = await s.join();
  await s.monitor();
  assert.equal((await s.call('GET', '/api/status', token)).body.evaluationState, 'current');
  // The monitor stopped a while ago: data and its evaluation aged together.
  s.DB.sqlite.exec(`UPDATE subscriptions SET activated_at = activated_at - 3600;
    UPDATE feed_status SET last_success_at = last_success_at - 3600;
    UPDATE monitor_state SET data = json_set(data, '$.evaluatedAt', ${seconds() - 600})`);
  assert.equal((await s.call('GET', '/api/status', token)).body.evaluationState, 'stale');
});

test('health: reports each part, needs no sign-in, and exposes no subscriber data', async () => {
  const s = setup();
  let res = await s.call('GET', '/api/health');
  assert.equal(res.status, 503);
  assert.equal(res.body.checks.monitorRun.state, 'never');
  await s.join();
  await s.monitor();
  res = await s.call('GET', '/api/health');
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.deepEqual([res.body.ok, res.body.database, res.body.monitoring, res.body.checks.officialAlerts.state,
    res.body.checks.evaluation.state, res.body.checks.forecasts.state, res.body.checks.push],
    [true, 'ok', 'on', 'ok', 'ok', 'ok', 'off']);
  assert.doesNotMatch(JSON.stringify(res.body), /p:1000000|CAC001|Town|fcm|test-1|owner@/);
});

test('health: fails when alerts go stale, the database fails or push is misconfigured', async () => {
  const s = setup(); await s.join(); await s.monitor();
  s.DB.sqlite.exec(`UPDATE monitor_state SET data = json_set(data, '$.lastRunAt', ${seconds() - 900})`);
  let res = await s.call('GET', '/api/health');
  assert.equal(res.status, 503);
  assert.equal(res.body.checks.monitorRun.state, 'stale');
  s.env.PUSH_ENABLED = '1';
  assert.equal((await s.call('GET', '/api/health')).body.checks.push, 'misconfigured');
  delete s.env.PUSH_ENABLED;
  s.DB.sqlite.exec('DROP TABLE monitor_state');
  res = await s.call('GET', '/api/health');
  assert.equal(res.status, 503);
  assert.equal(res.body.database, 'error');
});

test('health: with monitoring switched off it says so and does not report failure', async () => {
  const s = setup(); s.env.MONITORING_ENABLED = '0';
  const { status, body } = await s.call('GET', '/api/health');
  assert.equal(status, 200);
  assert.equal(body.monitoring, 'off');
});

test('cleanup records its time, survives a monitor run, and removes unshown tests', async () => {
  const s = setup(); await s.join();
  const { id } = s.DB.sqlite.prepare('SELECT id FROM subscriptions').get(), at = seconds();
  await data.setTest(s.DB, id, at - 600);
  // Cleanup and monitor both fire at minute 17: cleanup lands while the monitor holds the lock.
  const fetch = async (...a) => { await data.cleanup(s.DB, at); return s.nws.fetch(...a); };
  await runMonitor(s.env, { fetch, now: () => s.clock.t });
  assert.equal(s.DB.sqlite.prepare('SELECT cleanup_at FROM monitor_state').get().cleanup_at, at);
  assert.equal(s.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM push_tests').get().n, 0);
});

test('restore rehearsal: deletions made after the restore point are re-applied', async () => {
  const { mkdtempSync, copyFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(`${tmpdir()}/wx-restore-`), live = `${dir}/live.sqlite`, point = `${dir}/point.sqlite`;
  try {
    const s = setup(live), leaver = await s.join(1), stayer = await s.join(2);
    copyFileSync(live, point); // stands in for the Time Travel restore point
    assert.equal((await s.call('DELETE', '/api/subscription', leaver)).status, 204);
    // Same SQL as ROLLBACK_AND_RECOVERY.md steps 2 and 4.
    const ledger = s.DB.sqlite.prepare("SELECT 'INSERT OR REPLACE INTO deletions VALUES (' || quote(subscription_id) || ',' || deleted_at || ');' AS s FROM deletions").all().map(r => r.s);
    s.DB.sqlite.close();
    copyFileSync(point, live);
    const restored = localD1(live); s.env.DB = restored;
    assert.equal((await s.call('GET', '/api/subscription', leaver)).status, 200); // the deletion came back
    restored.sqlite.exec(ledger.join('\n'));
    restored.sqlite.exec('DELETE FROM subscriptions WHERE id IN (SELECT subscription_id FROM deletions)');
    assert.equal((await s.call('GET', '/api/subscription', leaver)).status, 401);
    assert.equal((await s.call('GET', '/api/subscription', stayer)).status, 200);
    assert.deepEqual(restored.sqlite.prepare('PRAGMA foreign_key_check').all(), []);
    restored.sqlite.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('browser: a changed VAPID key is reported as notifications off', async () => {
  const vm = await import('node:vm'), { readFileSync } = await import('node:fs');
  const b = k => Buffer.from(k).toString('base64url');
  const sub = { endpoint: 'https://push.example/1', options: { applicationServerKey: new Uint8Array([1, 2, 3]).buffer } };
  const ctx = vm.createContext({
    atob, Uint8Array, Notification: { permission: 'granted' }, window: { PushManager: 1 },
    navigator: { serviceWorker: { register: async () => {}, ready: Promise.resolve({ pushManager: { getSubscription: async () => sub } }) } },
    store: async () => sub.endpoint, api: async () => {},
  });
  vm.runInContext(readFileSync(new URL('../web/push.js', import.meta.url), 'utf8'), ctx);
  assert.equal(await vm.runInContext(`refreshPush('${b([1, 2, 3])}')`, ctx), 'on');
  assert.equal(await vm.runInContext(`refreshPush('${b([9, 9, 9])}')`, ctx), 'off');
});

// node --test tests/api.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import vm from 'node:vm';
import worker from '../backend/src/index.js';
import { LIMITS } from '../backend/src/constants.js';
import { THRESHOLDS, CATEGORIES, validateEndpoint } from '../backend/src/validate.js';
import { loadKeys, open, seal } from '../backend/src/crypto.js';
import * as data from '../backend/src/data.js';
import { localD1 } from '../scripts/local-d1.mjs';
import { build, write } from '../scripts/build_places.mjs';

const fixture = f => readFileSync(new URL(`fixtures/${f}`, import.meta.url), 'utf8');
const built = build(fixture('places.txt'), fixture('zcta.txt'), fixture('rel.txt'));
const out = mkdtempSync(join(tmpdir(), 'places-'));
write(built, out);
const seed = readFileSync(join(out, 'seed.sql'), 'utf8');
const PREFS = { advisories: false, heat: true, cold: true, rain: true, wind: true, storm: true, snow: true, other: true,
  maxT: 100, maxTOn: true, minT: 20, minTOn: true, rainIn: 2, rainInOn: true, gust: 45, gustOn: true,
  snowIn: 2, snowInOn: true, iceIn: 0.1, iceInOn: true };
const OAK = 'p:0653000', AUS = 'p:4805000';
const ep = n => `https://fcm.googleapis.com/fcm/send/test-${n}`;
const now = () => Math.floor(Date.now() / 1000);

function setup(extra = {}) {
  const DB = localD1();
  DB.migrate();
  DB.sqlite.exec(seed);
  const env = { DB, DATA_KEY: randomBytes(32).toString('base64'), REGISTRATION_OPEN: '1', ALLOW_SIMULATED_ACTIVATION: '1', ...extra };
  let ip = 0;
  const call = async (method, path, { body, raw, token, headers = {} } = {}) => {
    const h = { 'cf-connecting-ip': `10.0.${ip >> 8}.${ip++ & 255}`, ...headers };
    if (token) h.authorization = `Bearer ${token}`;
    if (body !== undefined || raw !== undefined) h['content-type'] ??= 'application/json';
    const res = await worker.fetch(new Request(`https://api.test${path}`, { method, headers: h, body: raw ?? (body && JSON.stringify(body)) }), env);
    const text = await res.text();
    return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null, code: text ? JSON.parse(text).error?.code : undefined };
  };
  const signUp = async (n = 1, placeId = OAK, activate = true) => {
    const r = await call('POST', '/api/subscription', { body: { endpoint: ep(n), placeId, prefs: PREFS } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    if (activate) assert.equal((await call('POST', '/api/subscription/activate', { token: r.body.token })).status, 200);
    return r.body.token;
  };
  const rows = (sql, ...a) => DB.sqlite.prepare(sql).all(...a);
  const count = t => rows(`SELECT COUNT(*) AS n FROM ${t}`)[0].n;
  return { env, call, signUp, rows, count, DB };
}

test('server categories and limits match the frontend', () => {
  const src = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  const cats = vm.runInNewContext(src.slice(src.indexOf('const CATS'), src.indexOf('const defaults')) + ';CATS');
  assert.deepEqual([...cats.map(c => c[0])], CATEGORIES);
  const limits = Object.fromEntries(cats.flatMap(c => [...c[2]]).map(t => [t[0], [t[4], t[5], t[6]]]));
  assert.deepEqual(JSON.parse(JSON.stringify(limits)), THRESHOLDS);
});

test('sign-up stores a pending record without plain secrets', async () => {
  const { call, rows, env } = setup();
  const r = await call('POST', '/api/subscription', { body: { endpoint: ep('secretpart'), placeId: OAK, prefs: PREFS } });
  assert.equal(r.status, 201);
  assert.match(r.body.token, /^[A-Za-z0-9_-]{43}$/);
  const [row] = rows('SELECT * FROM subscriptions');
  assert.equal(row.status, 'pending');
  const dump = JSON.stringify([rows('SELECT * FROM subscriptions'), rows('SELECT * FROM throttle')]);
  for (const secret of [r.body.token, 'secretpart', 'googleapis', '10.0.0']) assert.ok(!dump.includes(secret), secret);
  const keys = await loadKeys(env.DATA_KEY);
  assert.equal(await open(keys, row.endpoint_enc, row.id), ep('secretpart'));
  await assert.rejects(open(keys, row.endpoint_enc, 'other-row'));
  await assert.rejects(open(await loadKeys(randomBytes(32).toString('base64')), row.endpoint_enc, row.id));
  assert.notEqual(await seal(keys, 'x', 'a'), await seal(keys, 'x', 'a'));
});

test('subscriber view exposes no internal fields', async () => {
  const { call, signUp } = setup();
  const r = await call('GET', '/api/subscription', { token: await signUp() });
  assert.deepEqual(Object.keys(r.body).sort(), ['createdAt', 'place', 'prefs', 'status']);
  assert.equal(r.body.place.name, 'Oakland');
  assert.equal(r.headers.get('cache-control'), 'no-store');
});

test('closed by default: registration and activation', async () => {
  const closed = setup({ REGISTRATION_OPEN: undefined });
  const body = { endpoint: ep(1), placeId: OAK, prefs: PREFS };
  assert.equal((await closed.call('POST', '/api/subscription', { body })).code, 'registration_closed');
  assert.equal(closed.count('subscriptions'), 0);
  const noPush = setup({ ALLOW_SIMULATED_ACTIVATION: undefined });
  const token = await noPush.signUp(1, OAK, false);
  assert.equal((await noPush.call('POST', '/api/subscription/activate', { token })).code, 'activation_unavailable');
});

test('invalid and malicious input is rejected and nothing is saved', async () => {
  const { call, count } = setup();
  const good = { endpoint: ep(1), placeId: OAK, prefs: PREFS };
  const cases = [
    [{ ...good, email: 'a@b.c' }, 'invalid_body'], [{ endpoint: good.endpoint, placeId: OAK }, 'invalid_body'], [[good], 'invalid_body'],
    [{ ...good, placeId: "p:0653000' OR 1=1--" }, 'invalid_place'], [{ ...good, placeId: { lat: 1, lon: 2 } }, 'invalid_place'],
    [{ ...good, placeId: 'p:9999999' }, 'unknown_place'], [{ ...good, placeId: 'p:7200000' }, 'unknown_place'],
    [{ ...good, prefs: { ...PREFS, maxT: 131 } }, 'invalid_preferences'], [{ ...good, prefs: { ...PREFS, maxT: '100' } }, 'invalid_preferences'],
    [{ ...good, prefs: { ...PREFS, rainIn: 2.05 } }, 'invalid_preferences'], [{ ...good, prefs: { ...PREFS, heat: 'yes' } }, 'invalid_preferences'],
    [{ ...good, prefs: { ...PREFS, ...Object.fromEntries(CATEGORIES.map(c => [c, false])) } }, 'invalid_preferences'],
    [{ ...good, prefs: { ...PREFS, note: '<script>' } }, 'invalid_body'],
    [{ ...good, prefs: JSON.parse('{"__proto__":{"a":1}}') }, 'invalid_body'],
  ];
  for (const [body, code] of cases) {
    const r = await call('POST', '/api/subscription', { body });
    assert.deepEqual([r.status, r.code], [400, code], JSON.stringify(body).slice(0, 120));
  }
  assert.equal(count('subscriptions'), 0);
  assert.equal(count('places'), 8);
});

test('push address allow-list', () => {
  for (const ok of [ep(1), 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/abc', 'https://wns2-par02p.notify.windows.com/w/?token=x'])
    validateEndpoint(ok);
  for (const no of ['http://fcm.googleapis.com/x', 'https://evil.test/x', 'https://fcm.googleapis.com.evil.test/x', 'https://evil.test/https://fcm.googleapis.com/',
    'https://127.0.0.1/x', 'https://fcm.googleapis.com@evil.test/x', 'https://u:p@fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x',
    'https://fcm.googleapis.com/', 'https://evilpush.apple.com.test/x', 'https://notify.windows.com/x', ' ' + ep(1), ep('a'.repeat(1000)), 5, null])
    assert.throws(() => validateEndpoint(no), undefined, String(no));
});

test('API errors: body, type, method, route, origin, config, database', async t => {
  const s = setup();
  assert.equal((await s.call('POST', '/api/subscription', { raw: '{' })).code, 'invalid_json');
  assert.equal((await s.call('POST', '/api/subscription', { raw: '{}', headers: { 'content-type': 'text/plain' } })).status, 415);
  assert.equal((await s.call('POST', '/api/subscription', { raw: JSON.stringify({ x: 'a'.repeat(5000) }) })).status, 413);
  const wrong = await s.call('PATCH', '/api/subscription');
  assert.deepEqual([wrong.status, wrong.headers.get('allow')], [405, 'POST, GET, DELETE']);
  assert.equal((await s.call('GET', '/api/nope')).status, 404);
  assert.equal((await s.call('GET', '/api/constructor')).status, 404);
  const foreign = await s.call('GET', '/api/availability', { headers: { origin: 'https://evil.test' } });
  assert.deepEqual([foreign.status, foreign.headers.get('access-control-allow-origin')], [403, null]);
  s.env.WEB_ORIGIN = 'https://site.test';
  const pre = await s.call('OPTIONS', '/api/subscription', { headers: { origin: 'https://site.test' } });
  assert.deepEqual([pre.status, pre.headers.get('access-control-allow-origin')], [204, 'https://site.test']);

  const log = t.mock.method(console, 'error', () => {});
  const noKey = setup({ DATA_KEY: 'short' });
  assert.equal((await noKey.call('GET', '/api/subscription', { token: 'a'.repeat(43) })).status, 503);
  const token = await s.signUp();
  s.env.DB = { prepare() { throw new Error(`boom ${token} ${ep(1)}`); } };
  const down = await s.call('GET', '/api/history', { token });
  assert.deepEqual([down.status, down.code], [503, 'unavailable']);
  assert.ok(!JSON.stringify([down.body, log.mock.calls.map(c => c.arguments)]).match(/boom|test-1/));
});

test('authorization: each token reaches only its own record', async () => {
  const s = setup();
  const a = await s.signUp(1, OAK), b = await s.signUp(2, AUS);
  const [{ id }] = s.rows('SELECT id FROM subscriptions WHERE place_id = ?', OAK);
  s.DB.sqlite.prepare("INSERT INTO notifications (subscription_id,event_key,type,title,body,source,place_name,sent_at) VALUES (?,'e1','official','A only','t','s','Oakland',?)").run(id, now());
  assert.equal((await s.call('GET', '/api/history', { token: a })).body.items.length, 1);
  assert.equal((await s.call('GET', '/api/history', { token: b })).body.items.length, 0);
  assert.equal((await s.call('GET', '/api/history?subscription=' + id, { token: b })).body.items.length, 0);
  const routes = [['GET', '/api/subscription'], ['DELETE', '/api/subscription'], ['GET', '/api/history'], ['GET', '/api/status'],
    ['PUT', '/api/subscription/preferences'], ['PUT', '/api/subscription/location'], ['PUT', '/api/subscription/endpoint'], ['POST', '/api/subscription/activate']];
  for (const [m, p] of routes) for (const token of [undefined, 'x'.repeat(43), 'short', id]) {
    assert.equal((await s.call(m, p, { token, body: m === 'PUT' ? {} : undefined })).status, 401, `${m} ${p} ${token}`);
  }
  await s.call('PUT', '/api/subscription/preferences', { token: a, body: { prefs: { ...PREFS, maxT: 90 } } });
  assert.equal((await s.call('GET', '/api/subscription', { token: b })).body.prefs.maxT, 100);
});

test('updating preferences, place and push address', async () => {
  const s = setup();
  const token = await s.signUp();
  assert.equal((await s.call('PUT', '/api/subscription/preferences', { token, body: { prefs: { ...PREFS, gust: 60 } } })).body.prefs.gust, 60);
  assert.equal((await s.call('PUT', '/api/subscription/preferences', { token, body: { prefs: { ...PREFS, gust: 1 } } })).status, 400);
  assert.equal((await s.call('GET', '/api/subscription', { token })).body.prefs.gust, 60);
  const moved = await s.call('PUT', '/api/subscription/location', { token, body: { placeId: 'z:01103' } });
  assert.deepEqual([moved.body.place.name, moved.body.place.state], ['ZIP 01103', 'MA']);
  assert.deepEqual(s.rows('SELECT place_id FROM locations').map(r => r.place_id), ['z:01103']);
  const before = s.rows('SELECT endpoint_hash FROM subscriptions')[0].endpoint_hash;
  assert.equal((await s.call('PUT', '/api/subscription/endpoint', { token, body: { endpoint: ep('new') } })).status, 204);
  assert.notEqual(s.rows('SELECT endpoint_hash FROM subscriptions')[0].endpoint_hash, before);
});

test('same browser: old record survives until the new one is activated', async () => {
  const s = setup();
  const first = await s.signUp(1, OAK);
  const second = await s.signUp(1, AUS, false);
  assert.equal((await s.call('GET', '/api/subscription', { token: first })).status, 200);
  await s.call('POST', '/api/subscription/activate', { token: second });
  assert.equal((await s.call('GET', '/api/subscription', { token: first })).status, 401);
  assert.equal(s.count('subscriptions'), 1);
  assert.equal(s.count('locations'), 1);
});

test('pilot cap, including activation of a record made before it filled', async () => {
  const s = setup();
  const early = await s.signUp('early', OAK, false);
  s.DB.sqlite.exec(`INSERT INTO locations (place_id) VALUES ('${AUS}')`);
  const add = s.DB.sqlite.prepare("INSERT INTO subscriptions (id,token_hash,endpoint_hash,endpoint_enc,place_id,prefs,status,created_at) VALUES (?,?,?,'v1.a.b',?,'{}','active',?)");
  for (let i = 0; i < data.PILOT_CAP; i++) add.run(`i${i}`, `t${i}`, `e${i}`, AUS, now());
  assert.equal((await s.call('GET', '/api/availability')).body.pilotFull, true);
  assert.equal((await s.call('POST', '/api/subscription/activate', { token: early })).code, 'pilot_full');
  assert.equal((await s.call('POST', '/api/subscription', { body: { endpoint: ep(9), placeId: OAK, prefs: PREFS } })).code, 'pilot_full');
});

test('rate limits; deletion is never throttled', async () => {
  const s = setup();
  const headers = { 'cf-connecting-ip': '203.0.113.7' };
  const post = n => s.call('POST', '/api/subscription', { headers, body: { endpoint: ep(n), placeId: OAK, prefs: PREFS } });
  for (let i = 0; i < LIMITS.signup; i++) assert.equal((await post(i)).status, 201);
  assert.equal((await post(99)).status, 429);
  assert.equal((await post(99)).status, 429);
  assert.equal(Math.max(...s.rows('SELECT count FROM throttle WHERE count < ?', 100).map(r => r.count)), LIMITS.signup, 'no writes past the limit');
  const token = await s.signUp('mine');
  for (let i = 0; i < LIMITS.write; i++) await s.call('PUT', '/api/subscription/preferences', { token, body: { prefs: PREFS } });
  assert.equal((await s.call('PUT', '/api/subscription/preferences', { token, body: { prefs: PREFS } })).status, 429);
  assert.equal((await s.call('DELETE', '/api/subscription', { token })).status, 204);
  const v6 = i => s.call('GET', '/api/subscription', { headers: { 'cf-connecting-ip': `2001:db8:1:2::${i}` } });
  for (let i = 0; i < LIMITS.badToken; i++) assert.equal((await v6(i)).status, 401);
  assert.equal((await v6(999)).status, 429);
});

test('status never claims there are no alerts before monitoring exists', async () => {
  const s = setup();
  const r = await s.call('GET', '/api/status', { token: await s.signUp() });
  assert.deepEqual([r.body.monitoring, r.body.alertsCheckedAt, r.body.forecastCheckedAt], ['not_started', null, null]);
});

test('delete removes all live data and keeps only the ledger id', async () => {
  const s = setup();
  const token = await s.signUp(1, OAK), other = await s.signUp(2, AUS);
  const [{ id }] = s.rows('SELECT id FROM subscriptions WHERE place_id = ?', OAK);
  s.DB.sqlite.prepare("INSERT INTO notifications (subscription_id,event_key,type,title,body,source,place_name,sent_at) VALUES (?,'e','forecast','t','b','s','Oakland',?)").run(id, now());
  assert.equal((await s.call('DELETE', '/api/subscription', { token })).status, 204);
  assert.deepEqual([s.count('subscriptions'), s.count('notifications'), s.count('locations'), s.count('deletions')], [1, 0, 1, 1]);
  assert.deepEqual(Object.keys(s.rows('SELECT * FROM deletions')[0]), ['subscription_id', 'deleted_at']);
  assert.equal((await s.call('GET', '/api/subscription', { token })).status, 401);
  assert.equal((await s.call('GET', '/api/subscription', { token: other })).status, 200);
});

test('a failed delete changes nothing (transaction)', async t => {
  t.mock.method(console, 'error', () => {});
  const s = setup();
  const token = await s.signUp();
  s.DB.sqlite.exec("CREATE TRIGGER fail BEFORE DELETE ON subscriptions BEGIN SELECT RAISE(ABORT, 'x'); END");
  assert.equal((await s.call('DELETE', '/api/subscription', { token })).status, 503);
  assert.deepEqual([s.count('subscriptions'), s.count('deletions')], [1, 0]);
});

test('retention cleanup', async () => {
  const s = setup();
  const pending = await s.signUp(1, OAK, false);
  await s.signUp(2, AUS);
  const t = now(), [{ id }] = s.rows("SELECT id FROM subscriptions WHERE status = 'active'");
  const note = s.DB.sqlite.prepare("INSERT INTO notifications (subscription_id,event_key,type,title,body,source,place_name,sent_at) VALUES (?,?,'official','t','b','s','Austin',?)");
  note.run(id, 'old', t - data.HISTORY_TTL - 5); note.run(id, 'new', t - 100);
  s.DB.sqlite.prepare('INSERT INTO deletions VALUES (?,?)').run('gone', t - data.LEDGER_TTL - 5);
  s.DB.sqlite.prepare("UPDATE subscriptions SET created_at = ? WHERE status = 'pending'").run(t - data.PENDING_TTL - 5);
  s.DB.sqlite.exec('UPDATE throttle SET window_start = 0');
  assert.equal((await s.call('GET', '/api/subscription', { token: pending })).status, 401, 'expired before cleanup');
  s.DB.sqlite.exec('DELETE FROM throttle'); s.DB.sqlite.exec("INSERT INTO throttle VALUES ('k', 0, 1)");
  await worker.scheduled({}, s.env);
  assert.deepEqual([s.count('subscriptions'), s.count('notifications'), s.count('deletions'), s.count('throttle'), s.count('locations')], [1, 1, 0, 0, 1]);
});

test('place importer: states, suffixes, territories, errors and re-import', () => {
  assert.equal(built.places.length, 4);
  assert.equal(built.zips.length, 4);
  assert.deepEqual(JSON.parse(readFileSync(join(out, 'web/places/IL.json'), 'utf8')), [['p:1772000', 'Springfield']]);
  assert.deepEqual(JSON.parse(readFileSync(join(out, 'web/places/zip/011.json'), 'utf8')), { '01103': ['MA'] });
  const two = build(fixture('places.txt'), fixture('zcta.txt'), fixture('rel.txt') + '62701|29510|900\n');
  assert.deepEqual(two.zips.find(z => z.id === 'z:62701').states, ['MO', 'IL']);
  const tabbed = build(fixture('places.txt').replaceAll('|', '\t'), fixture('zcta.txt'), fixture('rel.txt'));
  assert.equal(tabbed.places.length, 4);
  assert.throws(() => build('USPS|GEOID\n', fixture('zcta.txt'), fixture('rel.txt')), /Missing column/);
  assert.throws(() => build(fixture('places.txt').replace('39.79', ''), fixture('zcta.txt'), fixture('rel.txt')), /Bad coordinates/);
  const s = setup();
  s.DB.sqlite.exec(seed);
  assert.equal(s.count('places'), 8);
});

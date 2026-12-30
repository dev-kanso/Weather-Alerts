// node --test tests/monitor.test.mjs   (all NWS responses are mocked; nothing external is contacted)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import worker from '../backend/src/index.js';
import { MONITOR_CRON } from '../backend/src/constants.js';
import * as data from '../backend/src/data.js';
import { runMonitor, backoff, LIMITS } from '../backend/src/monitor.js';
import { normalizePoint } from '../backend/src/providers/nws-points.js';
import { normalizeAlerts } from '../backend/src/providers/nws-alerts.js';
import { normalizeGrid, parseInterval, localDays, localDate } from '../backend/src/providers/nws-forecast.js';
import { userAgent } from '../backend/src/providers/nws-http.js';
import { localD1 } from '../scripts/local-d1.mjs';
import { mockNws, point, alert, collection, grid, iso } from './nws-mock.mjs';

const NOW = Date.parse('2026-07-15T19:00:00Z') / 1000; // noon in California
const PT = 'America/Los_Angeles';
const zonesOf = u => u.searchParams.get('zone').split(',');

function setup({ places = 1, subscribersPerPlace = 1, env: extra = {} } = {}) {
  const DB = localD1();
  DB.migrate();
  const clock = { t: NOW };
  const nws = mockNws(clock);
  const env = { DB, MONITORING_ENABLED: '1', NWS_CONTACT: 'owner@example.org', DATA_KEY: randomBytes(32).toString('base64'), ...extra };
  const sql = (s, ...a) => DB.sqlite.prepare(s).all(...a);
  let n = 0;
  const addPlace = (i, { status = 'active', subscribers = 1 } = {}) => {
    const id = `p:${String(1000000 + i)}`;
    DB.sqlite.prepare("INSERT OR IGNORE INTO places VALUES (?, 'place', 'CA', 'CA', ?, ?, -122.2712345)").run(id, `Town${i}`, 37 + i / 1000);
    DB.sqlite.prepare('INSERT OR IGNORE INTO locations (place_id) VALUES (?)').run(id);
    for (let k = 0; k < subscribers; k++, n++)
      DB.sqlite.prepare("INSERT INTO subscriptions (id,token_hash,endpoint_hash,endpoint_enc,place_id,prefs,status,created_at) VALUES (?,?,?,'x',?,'{}',?,?)")
        .run(`s${n}`, `t${n}`, `e${n}`, id, status, NOW);
    return id;
  };
  for (let i = 0; i < places; i++) addPlace(i, { subscribers: subscribersPerPlace });
  const run = (options = {}) => runMonitor(env, { fetch: nws.fetch, now: () => clock.t, ...options });
  const minutes = async n => { let last; for (let i = 0; i < n; i++) { clock.t += 60; last = await run(); } return last; };
  const status = (i = 0) => data.status(DB, `p:${1000000 + i}`, clock.t);
  const memory = () => JSON.parse(sql('SELECT data FROM monitor_state')[0].data);
  return { env, DB, clock, nws, sql, run, minutes, status, memory, addPlace };
}
// First run maps the zones, the second checks alerts for them.
async function ready(options) { const s = setup(options); await s.run(); await s.minutes(1); return s; }

test('off unless enabled and a contact is set: no requests at all', async () => {
  for (const env of [{ MONITORING_ENABLED: '0' }, { MONITORING_ENABLED: undefined }, { NWS_CONTACT: '' }, { NWS_CONTACT: 'bad\r\nx: y' }]) {
    const s = setup({ env });
    assert.ok((await s.run()).skipped);
    assert.equal(s.nws.calls.length, 0);
  }
  const toml = readFileSync(new URL('../backend/wrangler.toml', import.meta.url), 'utf8');
  assert.match(toml, /MONITORING_ENABLED = "0"/);
  assert.ok(toml.includes(`"${MONITOR_CRON}"`));
  assert.equal(userAgent('https://example.org/contact'), '(weather-alerts, https://example.org/contact)');
});

test('location mapping: four decimals, User-Agent, zones and grid stored', async () => {
  const s = await ready();
  assert.equal(s.nws.calls[0].url.pathname, '/points/37,-122.2712');
  assert.ok(s.nws.calls.every(c => c.headers['user-agent'] === '(weather-alerts, owner@example.org)' && c.url.origin === 'https://api.weather.gov'));
  const [l] = s.sql('SELECT * FROM locations');
  assert.deepEqual([l.county_zone, l.forecast_zone, l.fire_zone, l.grid_id, l.grid_x, l.grid_y, l.time_zone],
    ['CAC001', 'CAZ508', 'CAZ515', 'MTR', 90, 105, PT]);
  for (const bad of [{}, point({ county: null }), point({ gridId: '../x' }), point({ timeZone: 'Mars/Base' }), point({ gridX: '9' }), point({ forecastZone: 'x/CAC001' })])
    assert.throws(() => normalizePoint(bad), /malformed/);
});

test('mapping is refreshed weekly; a failed refresh keeps the old zones; a moved grid drops old readings', async () => {
  const s = await ready();
  s.clock.t += LIMITS.pointRefresh;
  s.nws.points = () => new Response('', { status: 503 });
  await s.run();
  assert.equal(s.sql('SELECT forecast_zone, point_error FROM locations')[0].forecast_zone, 'CAZ508');
  assert.equal(s.sql('SELECT point_error FROM locations')[0].point_error, 'server_error');
  s.nws.points = () => point({ gridX: 91 });
  s.nws.grid = () => new Response('', { status: 503 });
  await s.minutes(2);
  assert.equal(s.sql('SELECT grid_x FROM locations')[0].grid_x, 91);
  assert.equal(s.sql('SELECT * FROM forecast_events').length, 0);
});

test('successful run: times recorded and status is current', async () => {
  const s = setup();
  s.nws.alerts = () => collection(alert(s.clock.t, ['CAC001', 'CAZ999']));
  assert.equal((await s.status()).alertsState, 'unknown');
  await s.run();
  await s.minutes(1);
  const st = await s.status();
  assert.deepEqual([st.monitoring, st.alertsState, st.forecastState], ['on', 'current', 'current']);
  assert.equal(st.alertsCheckedAt, s.clock.t);
  assert.equal(st.official[0].event, 'Flood Warning');
  assert.equal(st.official[0].issuer, 'NWS Test Office');
  assert.equal(st.official[0].sourceUrl, 'https://api.weather.gov/alerts/urn%3Aoid%3Atest.1');
  assert.equal(st.forecast.filter(f => f.metric === 'maxT')[0].value, 104);
});

test('alert request and normalization: wording kept, tests ignored, bad items make it incomplete', async () => {
  const s = await ready();
  const call = s.nws.calls.find(c => c.url.pathname === '/alerts/active');
  assert.equal(call.url.searchParams.get('status'), 'actual');
  assert.deepEqual(zonesOf(call.url), ['CAC001', 'CAZ508', 'CAZ515']);
  const good = alert(NOW, ['CAC001'], { parameters: { VTEC: ['/O.NEW.KMTR.FL.W.0012.260715T1900Z-260716T0100Z/'] }, references: [{ identifier: 'old' }], description: 'x'.repeat(9000) });
  const out = normalizeAlerts(collection(good, alert(NOW, ['CAC001'], { id: 't', status: 'Test' })));
  assert.equal(out.complete, true);
  assert.equal(out.alerts.length, 1);
  assert.equal(out.alerts[0].record.event_key, 'KMTR.FL.W.0012');
  assert.equal(out.alerts[0].record.refs, '["old"]');
  assert.match(out.alerts[0].record.body, /Shortened/);
  for (const over of [{ id: null }, { event: 5 }, { expires: 'soon' }, { sent: null }, { messageType: 'Ack' }, { geocode: {} }, { geocode: { UGC: ['x'] } }, { senderName: null }])
    assert.equal(normalizeAlerts(collection(alert(NOW, ['CAC001'], over))).complete, false, JSON.stringify(over));
  assert.throws(() => normalizeAlerts({ type: 'FeatureCollection' }), /malformed/);
  assert.equal(normalizeAlerts({ ...collection(), pagination: { next: 'x' } }).complete, false);
});

test('zone matching: fire and public zone numbers do not cross, other areas are not stored', async () => {
  const s = await ready();
  s.nws.alerts = () => collection(
    alert(s.clock.t, ['CAZ515'], { id: 'fire-mine', event: 'Red Flag Warning' }),
    alert(s.clock.t, ['CAZ508'], { id: 'fire-other-area', event: 'Red Flag Warning' }),
    alert(s.clock.t, ['CAZ515'], { id: 'public-other-area', event: 'Heat Advisory' }),
    alert(s.clock.t, ['CAZ508'], { id: 'public-mine', event: 'Heat Advisory' }),
    alert(s.clock.t, ['CAC001'], { id: 'county' }),
    alert(s.clock.t, ['CAZ001'], { id: 'elsewhere' }),
    alert(s.clock.t, ['CAC001'], { id: 'cancel', messageType: 'Cancel' }));
  await s.minutes(1);
  assert.deepEqual((await s.status()).official.map(a => a.id).sort(), ['county', 'fire-mine', 'public-mine']);
  assert.ok(!s.sql('SELECT id FROM official_alerts').some(a => a.id === 'elsewhere'));
});

test('failures and partial answers never remove alerts or look like "no alerts"', async t => {
  const cases = {
    timeout: (u, init) => new Promise((_, no) => { const keep = setTimeout(() => {}, 1000); init.signal.addEventListener('abort', () => { clearTimeout(keep); no(init.signal.reason); }); }),
    network: () => { throw new TypeError('fetch failed'); },
    server_error: () => new Response('', { status: 500 }),
    invalid_json: () => new Response('<html>', { status: 200 }),
    malformed: () => ({ nothing: true }),
    partial_item: () => collection(alert(NOW, ['CAC001'], { id: null })),
    too_large: () => new Response('{}', { headers: { 'content-length': '9000000' } }),
  };
  for (const [name, handler] of Object.entries(cases)) await t.test(name, async () => {
    const s = setup();
    s.nws.alerts = () => collection(alert(NOW, ['CAC001']));
    await s.run(); await s.minutes(1);
    const good = s.clock.t;
    s.nws.alerts = handler;
    s.clock.t += 60;
    const summary = await s.run({ timeoutMs: 20 });
    assert.notEqual(summary.alerts, 'ok');
    let st = await s.status();
    assert.equal(st.alertsCheckedAt, good);
    assert.equal(st.official.length, 1);
    s.clock.t = good + data.ALERT_FRESH + 1;
    st = await s.status();
    assert.equal(st.alertsState, 'stale');
    assert.equal(st.official.length, 1);
  });
});

test('recovery: after a complete check the state is current and ended alerts leave', async () => {
  const s = setup();
  s.nws.alerts = () => collection(alert(NOW, ['CAC001']));
  await s.run(); await s.minutes(1);
  s.nws.alerts = () => new Response('', { status: 500 });
  await s.minutes(10);
  assert.equal((await s.status()).alertsState, 'stale');
  s.nws.alerts = () => collection();
  await s.minutes(6);
  const st = await s.status();
  assert.deepEqual([st.alertsState, st.official.length], ['current', 0]);
  assert.equal(s.sql('SELECT * FROM official_alerts').length, 1, 'kept for history');
  assert.ok(s.sql('SELECT ended_at FROM alert_zones')[0].ended_at);
  s.nws.alerts = () => collection(alert(NOW, ['CAC001']));
  await s.minutes(1);
  assert.equal((await s.status()).official.length, 1, 'comes back if listed again');
});

test('a failed database write does not record the zones as checked', async () => {
  const s = await ready();
  const before = s.memory().zones;
  s.DB.sqlite.exec("CREATE TRIGGER fail BEFORE INSERT ON official_alerts BEGIN SELECT RAISE(ABORT, 'x'); END");
  s.nws.alerts = () => collection(alert(s.clock.t, ['CAC001']));
  s.clock.t += 600;
  await assert.rejects(s.run());
  assert.deepEqual(s.memory().zones, before);
  assert.equal((await s.status()).alertsState, 'stale');
  assert.equal(s.sql('SELECT lock_until FROM monitor_state')[0].lock_until, 0, 'lock released');
});

test('one failed zone group: the others are current, it is not', async () => {
  const s = setup({ places: 30 });
  s.nws.points = u => { const i = Math.round((Number(u.pathname.split('/')[2].split(',')[0]) - 37) * 1000), z = String(100 + i);
    return point({ county: `x/CAC${z}`, forecastZone: `x/CAZ${z}`, fireWeatherZone: `x/CAZ${z}` }); };
  await s.minutes(16);
  s.nws.alerts = u => zonesOf(u).includes('CAZ129') ? new Response('', { status: 500 }) : collection();
  s.clock.t += 600;
  const summary = await s.run();
  assert.equal(summary.alerts, 'partial');
  assert.equal((await s.status(0)).alertsState, 'current');
  assert.equal((await s.status(29)).alertsState, 'stale');
});

test('rate limit and block: everything pauses, Retry-After is honoured', async () => {
  for (const [code, headers, wait] of [[429, { 'retry-after': '600' }, 600], [429, {}, 60], [403, {}, 900]]) {
    const s = await ready();
    s.nws.alerts = () => new Response('', { status: code, headers });
    s.clock.t += 4000; // forecast also due
    const calls = s.nws.calls.length;
    await s.run();
    assert.equal(s.nws.calls.length, calls + 1, 'nothing after the refusal');
    assert.equal(s.memory().pauseUntil, s.clock.t + wait);
    s.clock.t += wait - 1;
    assert.equal((await s.run()).skipped, 'paused');
    s.nws.alerts = () => collection();
    s.clock.t += 2;
    assert.equal((await s.run()).alerts, 'ok');
  }
});

test('backoff grows and is capped', async () => {
  assert.deepEqual([1, 2, 3, 4, 20].map(n => backoff(n, 300)), [60, 120, 240, 300, 300]);
  const s = await ready();
  s.nws.alerts = () => new Response('', { status: 500 });
  const before = s.nws.count('alerts');
  await s.minutes(30);
  assert.ok(s.nws.count('alerts') - before <= 9);
});

test('shared locations: one grid request and deduplicated zones; pending sign-ups are not fetched', async () => {
  const s = setup({ places: 6, subscribersPerPlace: 5 });
  s.addPlace(50, { status: 'pending' });
  await s.minutes(3);
  assert.equal(s.nws.count('points'), 6);
  s.sql('DELETE FROM feed_status RETURNING 1');
  const before = s.nws.calls.length;
  await s.minutes(1);
  const added = s.nws.calls.slice(before);
  assert.equal(added.filter(c => c.url.pathname.startsWith('/gridpoints')).length, 1);
  assert.equal(added.filter(c => c.url.pathname === '/alerts/active').length, 1);
  assert.deepEqual(zonesOf(added[0].url), ['CAC001', 'CAZ508', 'CAZ515']);
  assert.equal(s.sql('SELECT DISTINCT place_id FROM feed_status').length, 6);
});

test('schedule: forecasts hourly, alerts every minute, never twice within 30 s', async () => {
  const s = await ready();
  const [a, g] = [s.nws.count('alerts'), s.nws.count('gridpoints')];
  s.clock.t += 10;
  await s.run();
  assert.equal(s.nws.count('alerts'), a);
  await s.minutes(120);
  assert.equal(s.nws.count('alerts') - a, 120);
  assert.equal(s.nws.count('gridpoints') - g, 2);
});

test('overlap: a second run does nothing while one holds the lock; a dead run expires', async () => {
  const s = await ready();
  let release;
  s.nws.alerts = () => new Promise(r => { release = () => r(collection()); });
  s.clock.t += 60;
  const first = s.run();
  while (!release) await new Promise(r => setImmediate(r));
  assert.equal((await s.run()).skipped, 'locked');
  release(); await first;
  s.DB.sqlite.exec(`UPDATE monitor_state SET lock_until = ${s.clock.t + LIMITS.leaseSeconds}, lock_token = 'dead'`);
  s.nws.alerts = () => collection();
  assert.equal((await s.run()).skipped, 'locked');
  s.clock.t += LIMITS.leaseSeconds;
  assert.equal((await s.run()).alerts, 'ok');
});

test('a slow run stops starting work', async () => {
  const s = setup({ places: 2 });
  s.nws.points = () => { s.clock.t += LIMITS.budgetSeconds; return point(); };
  await s.run();
  assert.equal(s.nws.calls.length, 1);
});

test('forecast units, daily assignment and totals', () => {
  const out = normalizeGrid(grid(NOW), { timeZone: PT, now: NOW });
  const get = (m, d) => out.readings.find(r => r.metric === m && r.date === d)?.value;
  assert.deepEqual(out.missing, []);
  assert.deepEqual(['maxT', 'minT', 'gust', 'rainIn', 'snowIn', 'iceIn'].map(m => get(m, '2026-07-16')), [104, 14, 50, 1, 0, 0]);
  // 6 h periods starting 00, 06, 12, 18 UTC: four of them start on each local day.
  const rain = { uom: 'wmoUnit:mm', values: grid(NOW).properties.quantitativePrecipitation.values.map(v =>
    ({ ...v, value: v.validTime.startsWith('2026-07-16T06') ? 25.4 : 0 })) }; // 23:00 on the 15th
  const r = normalizeGrid(grid(NOW, { quantitativePrecipitation: rain }), { timeZone: PT, now: NOW });
  assert.equal(r.readings.find(x => x.metric === 'rainIn' && x.date === '2026-07-15').value, 1);
  // An overnight low belongs to the morning it ends.
  const low = { uom: 'wmoUnit:degF', values: [{ validTime: '2026-07-16T02:00:00+00:00/PT14H', value: 33 }] };
  assert.equal(normalizeGrid(grid(NOW, { minTemperature: low }), { timeZone: PT, now: NOW }).readings.find(x => x.metric === 'minT').date, '2026-07-16');
});

test('forecast gaps are missing, never zero', () => {
  const all = grid(NOW).properties;
  const gap = { ...all.snowfallAmount, values: all.snowfallAmount.values.map(v => v.validTime.startsWith('2026-07-16T12') ? { ...v, value: null } : v) };
  for (const over of [{ snowfallAmount: gap }, { snowfallAmount: undefined }, { snowfallAmount: { uom: 'wmoUnit:ft', values: [] } },
    { snowfallAmount: { ...all.snowfallAmount, values: [{ validTime: 'bad', value: 1 }] } }]) {
    const out = normalizeGrid(grid(NOW, over), { timeZone: PT, now: NOW });
    assert.ok(out.missing.includes('snowIn:2026-07-16'));
    assert.ok(!out.readings.some(r => r.metric === 'snowIn' && r.date === '2026-07-16'));
  }
  assert.ok(normalizeGrid(grid(NOW, {}, { maxT: 500 }), { timeZone: PT, now: NOW }).missing.includes('maxT:2026-07-16'));
  assert.throws(() => normalizeGrid({ properties: {} }, { timeZone: PT, now: NOW }), /malformed/);
  assert.throws(() => normalizeGrid({ properties: { updateTime: iso(NOW) } }, { timeZone: PT, now: NOW }), /malformed/);
  assert.throws(() => normalizeGrid(grid(NOW, { updateTime: iso(NOW - 13 * 3600) }), { timeZone: PT, now: NOW }), /stale_source/);
});

test('intervals and local days across daylight saving', () => {
  assert.deepEqual(parseInterval('2026-01-01T00:00:00+00:00/P1DT2H30M'), [1767225600, 1767225600 + 95400]);
  assert.equal(parseInterval('2026-01-01T00:00:00+00:00/PT0H'), null);
  assert.equal(parseInterval('NOW/PT1H'), null);
  const hours = (at, tz) => localDays(Date.parse(at) / 1000, tz).map(d => (d.end - d.start) / 3600);
  assert.deepEqual(hours('2026-03-07T20:00:00Z', PT), [24, 23]);
  assert.deepEqual(hours('2026-10-31T20:00:00Z', PT), [24, 25]);
  assert.equal(localDays(Date.parse('2026-12-31T20:00:00Z') / 1000, 'Pacific/Honolulu')[1].date, '2027-01-01');
  assert.equal(localDate(NOW, 'Pacific/Honolulu'), '2026-07-15');
});

test('forecast failure, partial result and recovery', async () => {
  const s = await ready();
  const good = (await s.status()).forecastCheckedAt;
  const rows = s.sql('SELECT * FROM forecast_events');
  s.nws.grid = () => new Response('', { status: 500 });
  s.clock.t = good + 3600; await s.run();
  assert.deepEqual(s.sql('SELECT * FROM forecast_events'), rows, 'untouched');
  assert.deepEqual({ ...s.sql('SELECT outcome, error, fail_count FROM feed_status')[0] }, { outcome: 'failed', error: 'server_error', fail_count: 1 });
  s.clock.t = good + data.FORECAST_FRESH + 1;
  assert.equal((await s.status()).forecastState, 'stale');
  s.nws.grid = () => grid(s.clock.t, { iceAccumulation: undefined });
  await s.run();
  let st = await s.status();
  assert.equal(st.forecastState, 'partial');
  assert.equal(st.forecastCheckedAt, good, 'a partial result is not a complete check');
  assert.ok(st.forecastMissing.some(m => m.startsWith('iceIn:')));
  s.nws.grid = () => grid(s.clock.t);
  s.clock.t += LIMITS.partialRefresh; await s.run();
  st = await s.status();
  assert.deepEqual([st.forecastState, st.forecastMissing, st.forecastError], ['current', [], null]);
});

test('unexpected problems are logged without subscriber or location details', async t => {
  const log = t.mock.method(console, 'log', () => {}), errors = t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('https://api.weather.gov/points/37,-122'); });
  const s = setup();
  await worker.scheduled({ cron: MONITOR_CRON }, s.env);
  s.env.DB = { prepare() { throw new Error('secret p:1000000'); } };
  await worker.scheduled({ cron: MONITOR_CRON }, s.env);
  const text = JSON.stringify([...log.mock.calls, ...errors.mock.calls].map(c => c.arguments));
  assert.match(text, /network/);
  assert.doesNotMatch(text, /122|p:1000000|Town|CAZ|example\.org|secret/);
});

test('deleting the last subscriber removes the location data and stops fetching it', async () => {
  const s = await ready();
  s.nws.alerts = () => collection(alert(s.clock.t, ['CAC001']));
  await s.minutes(1);
  await data.deleteSubscription(s.DB, 's0', s.clock.t);
  assert.equal(s.sql('SELECT * FROM forecast_events').length + s.sql('SELECT * FROM feed_status').length, 0);
  const calls = s.nws.calls.length;
  await s.minutes(2);
  assert.equal(s.nws.calls.length, calls);
  assert.deepEqual(s.memory().zones, {});
});

// Cloudflare Free plan: 50 subrequests and 50 D1 queries per invocation; 100,000 rows written per day.
test('per-run limits at the pilot cap, and capacity', async () => {
  const s = setup({ places: 100 });
  let queries = 0, most = 0, mostRequests = 0;
  const { prepare, batch } = s.DB;
  s.DB.prepare = sql => { queries++; return prepare(sql); }; // each statement counts, batched or not
  s.DB.batch = batch;
  s.nws.points = u => { const i = Math.round((Number(u.pathname.split('/')[2].split(',')[0]) - 37) * 1000), z = String(100 + i);
    return point({ county: `x/CAC${z}`, forecastZone: `x/CAZ${z}`, fireWeatherZone: `x/CAZ${300 + i}`, gridX: i }); };
  for (let i = 0; i < 180; i++) {
    queries = 0; const before = s.nws.calls.length;
    s.clock.t += 60; await s.run();
    most = Math.max(most, queries); mostRequests = Math.max(mostRequests, s.nws.calls.length - before);
  }
  assert.ok(most <= 50, `queries ${most}`);
  assert.ok(mostRequests <= 25, `requests ${mostRequests}`); // room for one redirect each
  for (let i = 0; i < 100; i++) {
    const st = await s.status(i);
    assert.deepEqual([st.alertsState, st.forecastState], ['current', 'current'], `place ${i}`);
  }
  console.log(`# at 100 places: max ${most} D1 queries and ${mostRequests} requests per run`);
});

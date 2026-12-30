// node --test tests/stage5.test.mjs  Stage 5 scenarios through the real monitor, with mocked NWS data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as data from '../backend/src/data.js';
import { runMonitor } from '../backend/src/monitor.js';
import { localD1 } from '../scripts/local-d1.mjs';
import { mockNws, alert, collection, grid } from './nws-mock.mjs';

const NOW = Date.parse('2026-07-15T19:00:00Z') / 1000; // noon Pacific
const ALL = { heat: true, cold: true, rain: true, wind: true, storm: true, snow: true, other: true, advisories: false,
  maxT: 100, maxTOn: true, minT: 20, minTOn: true, rainIn: 2, rainInOn: true, gust: 45, gustOn: true,
  snowIn: 2, snowInOn: true, iceIn: 0.1, iceInOn: true };
const CALM = { maxT: 25, minT: 10, gust: 16, rain: 0 }; // 77 F, 50 F, 10 mph, dry
const HOT = { ...CALM, maxT: 40 };                      // 104 F

async function setup(users = [ALL]) {
  const DB = localD1(); DB.migrate();
  const clock = { t: NOW }, nws = mockNws(clock);
  const env = { DB, MONITORING_ENABLED: '1', NWS_CONTACT: 'owner@example.org' };
  const x = (s, ...a) => DB.sqlite.prepare(s).run(...a);
  const sql = s => DB.sqlite.prepare(s).all().map(r => ({ ...r }));
  const place = id => { x("INSERT OR IGNORE INTO places VALUES (?,'place','CA','CA','Town',37,-122)", id); x('INSERT OR IGNORE INTO locations (place_id) VALUES (?)', id); };
  place('p:1000000');
  users.forEach((p, i) => x("INSERT INTO subscriptions VALUES (?,?,?,'x','p:1000000',?,'active',?,?)",
    `s${i}`, `t${i}`, `e${i}`, JSON.stringify(p), NOW - 9999, NOW - 9999));
  let weather = CALM, alerts = [];
  nws.grid = () => grid(clock.t, {}, weather);
  nws.alerts = () => collection(...alerts);
  const run = async (mins = 1) => { clock.t += mins * 60; return runMonitor(env, { fetch: nws.fetch, now: () => clock.t }); };
  await run(); await run();
  return { DB, clock, nws, x, sql, run, place,
    weather: w => { weather = w; }, alerts: (...a) => { alerts = a; },
    events: () => sql('SELECT * FROM alert_events ORDER BY subscription_id, event_id').map(e => ({ ...e, record: JSON.parse(e.record) })),
    changes: () => sql('SELECT * FROM alert_changes ORDER BY at, subscription_id, event_id, revision') };
}
const official = (s, over = {}) => alert(s.clock.t, ['CAC001'], over);

test('1 conditions above limits create a stored forecast alert with delivery fields', async () => {
  const s = await setup(); s.weather(HOT); await s.run(61);
  const [e] = s.events();
  assert.equal(e.event_id, 'forecast:heat:p:1000000:2026-07-15');
  assert.equal(e.record.label, 'Forecast estimate');
  assert.equal(e.record.title, 'Forecast: heat at or above your 100°F limit');
  assert.equal(e.record.placeName, 'Town');
  assert.match(e.record.reason, /104°F.*2026-07-15 near Town\. From NWS forecast data issued .*Not an official warning\./);
  assert.doesNotMatch(e.record.title + e.record.reason, /Watch|Advisory/);
});

test('2 conditions below limits create nothing', async () => {
  const s = await setup(); await s.run(61);
  assert.deepEqual(s.events(), []);
});

test('3 official alerts are identified, classified and linked to their full text', async () => {
  const s = await setup();
  s.alerts(official(s), official(s, { id: 'b', event: 'Severe Thunderstorm Watch' }), official(s, { id: 'c', event: 'Tornado Warning', severity: 'Extreme' }));
  await s.run();
  const got = Object.fromEntries(s.events().map(e => [e.record.title, [e.source, e.record.category, e.record.severity.level]]));
  assert.deepEqual(got, {
    'NWS: Flood Warning': ['nws_official', 'rain', 'warning'],
    'NWS: Severe Thunderstorm Watch': ['nws_official', 'storm', 'watch'],
    'NWS: Tornado Warning': ['nws_official', 'other', 'warning'],
  });
  for (const e of s.events())
    assert.equal(s.sql(`SELECT body FROM official_alerts WHERE id = '${e.record.messageId}'`)[0].body, 'Test description');
});

test('4 preferences exclude unwanted notifications per subscriber', async () => {
  const s = await setup([ALL, { ...ALL, rain: false, heat: false }]);
  s.weather(HOT); s.alerts(official(s), official(s, { id: 'b', event: 'Heat Advisory' }));
  await s.run(61);
  const eligible = id => s.changes().filter(c => c.subscription_id === id && c.notify).map(c => c.event_id.split(':')[0]);
  assert.ok(eligible('s0').includes('forecast') && eligible('s0').includes('nws'));
  assert.deepEqual(eligible('s1'), []);
  assert.equal(s.changes().filter(c => c.event_id === 'nws:b' && c.notify).length, 0); // advisories off
  assert.equal(s.events().filter(e => e.subscription_id === 's1' && e.source === 'app_forecast').length, 0);
});

test('5 an ongoing event is not duplicated, including a routine re-issue', async () => {
  const s = await setup(); s.weather(HOT);
  s.alerts(official(s)); await s.run(61); const n = s.changes().length;
  await s.run(); await s.run(61);
  assert.equal(s.changes().length, n);
  s.alerts(official(s, { id: 'r2', messageType: 'Update', references: [{ identifier: 'urn:oid:test.1' }], description: 'New text' }));
  await s.run();
  const floods = s.events().filter(e => e.source === 'nws_official');
  assert.equal(floods.length, 1);
  assert.equal(floods[0].record.messageId, 'r2'); // newest wording is what gets shown
  assert.equal(s.changes().filter(c => c.event_id === floods[0].event_id && c.notify).length, 1);
});

test('6 severity changes update the same event', async () => {
  const s = await setup(); s.weather(HOT); s.alerts(official(s, { severity: 'Moderate' })); await s.run(61);
  s.weather({ ...CALM, maxT: 45 }); // 113 F
  s.alerts(official(s, { id: 'r2', messageType: 'Update', references: [{ identifier: 'urn:oid:test.1' }] }));
  await s.run(61);
  const up = s.changes().filter(c => c.change === 'escalation');
  assert.deepEqual(up.map(c => [c.event_id.split(':')[0], c.notify]).sort(), [['forecast', 0], ['forecast', 0], ['nws', 1]]);
  assert.equal(s.events().filter(e => e.source === 'nws_official').length, 1);
});

test('7 expiry closes events without a notice', async () => {
  const s = await setup(); s.weather(HOT);
  s.alerts(official(s, { expires: new Date((NOW + 7200) * 1000).toISOString() })); await s.run(61);
  s.nws.grid = s.nws.alerts = () => { throw new Error('down'); };
  await s.run(180);
  assert.equal(s.events().find(e => e.source === 'nws_official').state, 'expired');
  await s.run(48 * 60);
  assert.ok(s.events().every(e => e.state === 'expired'));
  assert.ok(s.changes().filter(c => c.change === 'expired').every(c => !c.notify));
});

test('8 failed, stale, malformed or partial data never resolves an active event', async () => {
  const s = await setup(); s.weather(HOT); s.alerts(official(s, { expires: new Date((NOW + 86400) * 1000).toISOString() })); await s.run(61);
  const active = () => s.events().filter(e => e.state === 'active').length;
  const n = active();
  s.nws.grid = s.nws.alerts = () => { throw new Error('down'); };
  await s.run(5 * 60); assert.equal(active(), n);
  s.nws.grid = () => ({ ...grid(s.clock.t - 86400, {}, CALM) }); // old source data
  s.nws.alerts = () => collection({ properties: {} });             // unreadable alert
  await s.run(20); assert.equal(active(), n);
  s.nws.grid = () => grid(s.clock.t, { maxTemperature: undefined }, CALM);
  s.nws.alerts = () => ({ ...collection(), pagination: { next: 'more' } });
  await s.run(61); assert.equal(active(), n);
});

test("a shrinking remainder of today's rain, snow or wind does not resolve today's event", async () => {
  const s = await setup();
  s.weather({ ...CALM, rain: 30, gust: 90 }); await s.run(61);
  s.weather(CALM); await s.run(61);
  const state = Object.fromEntries(s.events().map(e => [e.event_id.replace('p:1000000:', ''), e.state]));
  assert.equal(state['forecast:rain:2026-07-15'], 'active');
  assert.equal(state['forecast:wind:2026-07-15'], 'active');
  assert.equal(state['forecast:rain:2026-07-16'], 'resolved'); // a real downgrade for tomorrow
  // The person's own change still applies to today.
  s.x('UPDATE subscriptions SET prefs = ?', JSON.stringify({ ...ALL, rainInOn: false })); await s.run();
  assert.equal(s.events().find(e => e.event_id.endsWith('rain:p:1000000:2026-07-15')).state, 'resolved');
});

test('a move keeps a continuing official alert on the new place', async () => {
  const s = await setup(); s.alerts(official(s)); await s.run();
  s.place('p:1000001'); s.x("UPDATE subscriptions SET place_id = 'p:1000001'"); await s.run(); await s.run();
  assert.equal(s.events()[0].place_id, 'p:1000001');
  assert.equal(s.changes().filter(c => c.notify).length, 1);
});

test('cancellation notifies once; deleting a subscription removes its alert data', async () => {
  const s = await setup();
  const vtec = a => ({ parameters: { VTEC: [`/O.${a}.KMTR.FL.W.0001.000000T0000Z-261231T0000Z/`] } });
  s.alerts(official(s, vtec('NEW'))); await s.run();
  s.alerts(official(s, { id: 'c', messageType: 'Cancel', sent: new Date(s.clock.t * 1000).toISOString(), ...vtec('CAN') }));
  await s.run(); await s.run();
  assert.deepEqual(s.changes().map(c => [c.change, c.notify]), [['new', 1], ['cancelled', 1]]);
  await data.deleteSubscription(s.DB, 's0', s.clock.t);
  assert.equal(s.events().length + s.changes().length, 0);
});

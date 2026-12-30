// node --test tests/   Smoke checks for Stage 5A; not full verification.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localD1 } from '../scripts/local-d1.mjs';
import * as data from '../backend/src/data.js';
import { evaluateAlerts } from '../backend/src/alerts/engine.js';
import { categorize, evaluateReading } from '../backend/src/alerts/rules.js';

const NOW = Date.parse('2026-07-15T19:00:00Z') / 1000;
const prefs = { heat: true, rain: true, advisories: false, maxT: 100, maxTOn: true };

function setup() {
  const DB = localD1(); DB.migrate();
  const x = (s, ...a) => DB.sqlite.prepare(s).run(...a);
  x("INSERT INTO places VALUES ('p:1000000','place','CA','CA','Town',37,-122)");
  x("INSERT INTO locations (place_id,county_zone,forecast_zone,fire_zone,time_zone) VALUES ('p:1000000','CAC001','CAZ001','CAZ001','America/Los_Angeles')");
  x("INSERT INTO subscriptions VALUES ('s','t','e','x','p:1000000',?,'active',?,?)", JSON.stringify(prefs), NOW - 999, NOW - 999);
  x("UPDATE monitor_state SET lock_token='k'");
  const run = (t = NOW) => evaluateAlerts(DB, { token: 'k', now: t });
  const reading = (value, fetched = NOW) => x(`INSERT OR REPLACE INTO forecast_events
    VALUES ('p:1000000','heat','maxT','2026-07-15',?,'NWS',?,?)`, value, NOW, fetched);
  const log = () => DB.sqlite.prepare('SELECT change, notify FROM alert_changes ORDER BY at, event_id, revision').all().map(r => `${r.change}:${r.notify}`);
  return { DB, x, run, reading, log };
}

test('rules: boundary and categories', () => {
  assert.ok(evaluateReading('maxT', 100, prefs));
  assert.equal(evaluateReading('maxT', 99.9, prefs), null);
  assert.deepEqual(['Flash Flood Warning', 'Severe Thunderstorm Watch', 'Freezing Rain Advisory', 'Tornado Warning', 'Extreme Cold Warning'].map(categorize),
    ['rain', 'storm', 'snow', 'other', 'cold']);
});

test('forecast: new, duplicate, escalation, stale hold, resolve, reopen', async () => {
  const s = setup();
  s.x('UPDATE subscriptions SET activated_at = ?', NOW - 1);
  s.reading(101); await s.run(); await s.run();
  s.reading(111); await s.run(NOW + 60);
  s.reading(80, NOW - 4 * 3600); await s.run(NOW + 120); // stale: no change
  assert.deepEqual(s.log(), ['new:1', 'escalation:0']);
  s.reading(80); await s.run(NOW + 180);
  s.reading(102); await s.run(NOW + 240);
  assert.deepEqual(s.log().slice(2), ['resolved:0', 'reopened:0']);
});

test('official: new, repeat, missing data, cancel, expiry, lost lock', async () => {
  const s = setup();
  const put = (id, type, act, ends = NOW + 3600) => {
    s.x(`INSERT INTO official_alerts (id,event_key,event,issuer,body,message_type,vtec,refs,source_url,issued_at,expires_at)
      VALUES (?,?,'Flood Warning','NWS X','b',?,?,'[]','u',?,?)`, id, 'KXXX.FL.W.0001', type, `/O.${act}.KXXX.FL.W.0001.x/`, NOW + id.length, ends);
    s.x("INSERT INTO alert_zones (zone,alert_id) VALUES ('CAC001',?)", id);
  };
  put('a', 'Alert', 'NEW'); await s.run(); await s.run(NOW + 60);
  assert.deepEqual(s.log(), ['new:1']);
  put('bb', 'Cancel', 'CAN'); await s.run(NOW + 120); await s.run(NOW + 180);
  assert.deepEqual(s.log(), ['new:1', 'cancelled:1']);

  const e = setup();
  e.x(`INSERT INTO official_alerts (id,event_key,event,issuer,body,message_type,refs,source_url,issued_at,expires_at)
    VALUES ('z','z','Heat Advisory','NWS X','b','Alert','[]','u',?,?)`, NOW, NOW + 600);
  e.x("INSERT INTO alert_zones (zone,alert_id) VALUES ('CAC001','z')");
  await evaluateAlerts(e.DB, { token: 'other', now: NOW });
  assert.deepEqual(e.log(), []);
  await e.run();
  e.x('DELETE FROM alert_zones'); await e.run(NOW + 60); // no evidence: stays active
  await e.run(NOW + 601);
  assert.deepEqual(e.log(), ['new:0', 'expired:0']);
  await data.cleanup(e.DB, NOW + 40 * 86400);
  assert.deepEqual(e.log(), []);
});
test('evaluation loads events only for active subscriptions', async () => {
  const s = setup();

  // Create a second subscription, then deactivate it.
  s.x(
    "INSERT INTO subscriptions VALUES ('inactive','t2','e2','x','p:1000000',?,'active',?,?)",
    JSON.stringify(prefs), NOW - 999, NOW - 999
  );
  s.x("UPDATE subscriptions SET status = 'pending' WHERE id = 'inactive'");
  // Give both subscriptions an existing resolved event.
  for (const id of ['s', 'inactive']) {
    s.x(`INSERT INTO alert_events
      (subscription_id,event_id,place_id,source,state,revision,notified,record,updated_at,closed_at)
      VALUES (?, 'test-event', 'p:1000000', 'app_forecast', 'resolved', 1, 0, '{}', ?, ?)`,
      id, NOW, NOW
    );
  }

  const loaded = await data.loadForEvaluation(s.DB);

  assert.deepEqual(
    loaded.events.map(e => e.subscription_id),
    ['s']
  );
});
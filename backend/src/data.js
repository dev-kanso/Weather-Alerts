// All SQL lives here. Values are always bound parameters.
import { FIRE_EVENTS } from './providers/nws-alerts.js';
import { localDate } from './providers/nws-forecast.js';
export const DAY = 86400, HISTORY_TTL = 30 * DAY, PENDING_TTL = DAY, LEDGER_TTL = 8 * DAY;
export const PILOT_CAP = 100, PENDING_CAP = 100;

const q = (db, sql, ...args) => db.prepare(sql).bind(...args);
export const findPlace = (db, id) => q(db, 'SELECT id, kind, state, name FROM places WHERE id = ?', id).first();
const addLocation = (db, placeId) => q(db, 'INSERT OR IGNORE INTO locations (place_id) VALUES (?)', placeId);
const dropUnused = db => q(db, 'DELETE FROM locations WHERE place_id NOT IN (SELECT place_id FROM subscriptions)');

// Expired pending records stop working even before cleanup removes them.
export const findByToken = (db, tokenHash, now) => q(db,
  `SELECT s.*, p.name AS place_name, p.state AS place_state, p.kind AS place_kind
     FROM subscriptions s JOIN places p ON p.id = s.place_id
    WHERE s.token_hash = ? AND (s.status = 'active' OR s.created_at > ?)`, tokenHash, now - PENDING_TTL).first();

export const counts = (db, endpointHash, now) => q(db,
  `SELECT (SELECT COUNT(*) FROM subscriptions WHERE status = 'active') AS active,
          (SELECT COUNT(*) FROM subscriptions WHERE status = 'active' AND endpoint_hash = ?1) AS mine,
          (SELECT COUNT(*) FROM subscriptions WHERE status = 'pending' AND created_at > ?2 AND endpoint_hash <> ?1) AS pending`,
  endpointHash, now - PENDING_TTL).first();

export const createPending = (db, s) => db.batch([
  q(db, "DELETE FROM subscriptions WHERE endpoint_hash = ? AND status = 'pending'", s.endpointHash),
  addLocation(db, s.placeId),
  q(db, `INSERT INTO subscriptions (id, token_hash, endpoint_hash, endpoint_enc, place_id, prefs, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
    s.id, s.tokenHash, s.endpointHash, s.endpointEnc, s.placeId, s.prefs, s.now),
  dropUnused(db),
]);

// One transaction: replaces older records for the same browser and enforces the cap.
export async function activate(db, sub, now) {
  const [, updated] = await db.batch([
    q(db, 'DELETE FROM subscriptions WHERE endpoint_hash = ? AND id <> ?', sub.endpoint_hash, sub.id),
    q(db, `UPDATE subscriptions SET status = 'active', activated_at = ?
            WHERE id = ? AND (SELECT COUNT(*) FROM subscriptions WHERE status = 'active') < ?`, now, sub.id, PILOT_CAP),
    dropUnused(db),
  ]);
  return updated.meta.changes === 1;
}

export const setPrefs = (db, id, prefs) => q(db, 'UPDATE subscriptions SET prefs = ? WHERE id = ?', prefs, id).run();
export const setPlace = (db, id, placeId) => db.batch([
  addLocation(db, placeId),
  q(db, 'UPDATE subscriptions SET place_id = ? WHERE id = ?', placeId, id),
  dropUnused(db),
]);
export const setEndpoint = (db, id, hash, sealed) => db.batch([
  q(db, 'DELETE FROM subscriptions WHERE endpoint_hash = ? AND id <> ?', hash, id),
  q(db, 'UPDATE subscriptions SET endpoint_hash = ?, endpoint_enc = ? WHERE id = ?', hash, sealed, id),
  dropUnused(db),
]);

// Also the path Stage 4 must use when a push service answers 404 or 410.
export const deleteSubscription = (db, id, now) => db.batch([
  q(db, 'INSERT OR REPLACE INTO deletions (subscription_id, deleted_at) VALUES (?, ?)', id, now),
  q(db, 'DELETE FROM subscriptions WHERE id = ?', id), // history goes by cascade
  dropUnused(db),
]);

export const history = (db, id, now) => q(db,
  `SELECT id, type, title, body, source, place_name AS placeName, sent_at AS sentAt FROM notifications
    WHERE subscription_id = ? AND sent_at > ? AND status = 'sent' ORDER BY sent_at DESC, id DESC LIMIT 200`, id, now - HISTORY_TTL).all();

// Which of an alert's zone links count for a place. Fire zone numbers overlap forecast zone numbers,
// so fire events count only through the fire zone and other events only through the others.
const FIRE = FIRE_EVENTS.map(e => `'${e}'`).join(',');
export const ALERT_FRESH = 300, FORECAST_FRESH = 3 * 3600;

export async function status(db, placeId, now, activatedAt = 0) {
  const [location, state, feed] = await db.batch([
    q(db, 'SELECT county_zone, forecast_zone, fire_zone, time_zone, point_error FROM locations WHERE place_id = ?', placeId),
    q(db, 'SELECT data FROM monitor_state WHERE id = 1'),
    q(db, `SELECT last_success_at, last_partial_at, outcome, error, missing FROM feed_status WHERE feed = 'forecast' AND place_id = ?`, placeId),
  ]);
  const l = location.results[0] ?? {}, f = feed.results[0];
  const memory = JSON.parse(state.results[0]?.data ?? '{}');
  const today = l.time_zone ? localDate(now, l.time_zone) : '9999';
  const [official, forecast] = await db.batch([
    q(db, `SELECT DISTINCT a.id, a.event, a.issuer, a.headline, a.body, a.instruction, a.area, a.severity, a.urgency,
                  a.certainty, a.source_url AS sourceUrl, a.issued_at AS issuedAt, a.onset_at AS onsetAt,
                  a.ends_at AS endsAt, a.expires_at AS expiresAt
             FROM locations l
             JOIN alert_zones z ON z.zone IN (l.county_zone, l.forecast_zone, l.fire_zone) AND z.ended_at IS NULL
             JOIN official_alerts a ON a.id = z.alert_id
            WHERE l.place_id = ? AND COALESCE(a.ends_at, a.expires_at) > ? AND a.message_type <> 'Cancel'
              AND (z.zone = l.county_zone
                   OR (z.zone = l.forecast_zone AND (l.fire_zone = l.forecast_zone OR a.event NOT IN (${FIRE})))
                   OR (z.zone = l.fire_zone AND a.event IN (${FIRE})))
            ORDER BY a.issued_at DESC`, placeId, now),
    q(db, `SELECT category, metric, date, value, provider, issued_at AS issuedAt, fetched_at AS fetchedAt
             FROM forecast_events WHERE place_id = ? AND date >= ? ORDER BY date, metric`, placeId, today),
  ]);
  // Alerts are only as fresh as the oldest of the place's zones; one unchecked zone means unknown.
  const zones = [l.county_zone, l.forecast_zone, l.fire_zone];
  const times = zones.map(z => z && memory.zones?.[z]);
  const alertsCheckedAt = times.every(Boolean) ? Math.min(...times) : null;
  const state_ = (at, fresh) => at === null ? 'unknown' : now - at <= fresh ? 'current' : 'stale';
  const forecastCheckedAt = f?.last_success_at ?? null;
  const forecastDataAt = Math.max(f?.last_success_at ?? 0, f?.last_partial_at ?? 0) || null;
  // Forecast alerts can be trusted only if evaluation ran after the data arrived and after sign-up.
  const evaluatedAt = memory.evaluatedAt ?? null;
  const evaluationState = evaluatedAt === null || evaluatedAt < Math.max(forecastDataAt ?? 0, activatedAt) ? 'unknown'
    : now - evaluatedAt <= ALERT_FRESH ? 'current' : 'stale';
  return {
    evaluationState, evaluatedAt,
    monitoring: memory.zones || f ? 'on' : 'not_started',
    alertsState: state_(alertsCheckedAt, ALERT_FRESH), alertsCheckedAt,
    // 'partial' never reads as current-and-complete.
    forecastState: f?.outcome === 'partial' && state_(forecastDataAt, FORECAST_FRESH) === 'current'
      ? 'partial' : state_(forecastCheckedAt, FORECAST_FRESH),
    forecastCheckedAt, forecastDataAt, forecastError: f?.error ?? null, forecastMissing: f?.missing ? JSON.parse(f.missing) : [],
    official: official.results, forecast: forecast.results,
  };
}

// The caller's own open forecast alerts for their current place.
export const forecastAlerts = async (db, id, placeId) => (await q(db,
  `SELECT record FROM alert_events WHERE subscription_id = ? AND place_id = ? AND state = 'active' AND source <> 'nws_official'
    ORDER BY updated_at DESC`, id, placeId).all()).results.map(r => {
  const { title, reason, date } = JSON.parse(r.record);
  return { title, reason, date };
});

// ---- Monitoring. Every function here uses a fixed number of statements, whatever the
// number of places, to stay within D1's per-invocation query limit.
export async function acquireLock(db, token, now, lease) {
  const row = await q(db, 'UPDATE monitor_state SET lock_until = ?, lock_token = ? WHERE id = 1 AND lock_until <= ? RETURNING data',
    now + lease, token, now).first();
  return row && JSON.parse(row.data);
}
export const releaseLock = (db, token, state) =>
  q(db, 'UPDATE monitor_state SET lock_until = 0, lock_token = NULL, data = ? WHERE id = 1 AND lock_token = ?', state, token).run();

const ACTIVE = "place_id IN (SELECT place_id FROM subscriptions WHERE status = 'active')";

export async function activeZones(db) {
  const { results } = await q(db, `SELECT county_zone, forecast_zone, fire_zone FROM locations WHERE ${ACTIVE}`).all();
  return [...new Set(results.flatMap(r => [r.county_zone, r.forecast_zone, r.fire_zone]).filter(Boolean))].sort();
}

const COLUMNS = ['id', 'event_key', 'event', 'issuer', 'headline', 'body', 'instruction', 'area', 'severity', 'urgency',
  'certainty', 'message_type', 'vtec', 'refs', 'geometry', 'source_url', 'issued_at', 'onset_at', 'ends_at', 'expires_at'];
const field = name => `json_extract(value, '$.${name}')`;

// Keeps each JSON parameter well under D1's size limit for a single value.
function pages(list, max = 500_000) {
  const out = [];
  let page = [], size = 0;
  for (const item of list.map(x => JSON.stringify(x))) {
    if (page.length && size + item.length > max) { out.push(`[${page}]`); page = []; size = 0; }
    page.push(item); size += item.length;
  }
  if (page.length) out.push(`[${page}]`);
  return out;
}

// One transaction: new messages, zone links, ended links and the check times change together.
export async function saveAlerts(db, { token, records, links, checked, wanted, now, state }) {
  const { results } = await q(db, 'SELECT id FROM official_alerts WHERE id IN (SELECT value FROM json_each(?))',
    JSON.stringify(records.map(r => r.id))).all();
  const known = new Set(results.map(r => r.id));
  await db.batch([
    ...pages(records.filter(r => !known.has(r.id))).map(page => q(db,
      `INSERT OR IGNORE INTO official_alerts (${COLUMNS}) SELECT ${COLUMNS.map(field)} FROM json_each(?)`, page)),
    q(db, `INSERT INTO alert_zones (zone, alert_id) SELECT ${field('zone')}, ${field('id')} FROM json_each(?) WHERE true
           ON CONFLICT (zone, alert_id) DO UPDATE SET ended_at = NULL WHERE ended_at IS NOT NULL`, JSON.stringify(links)),
    // Only zones that were read completely (or that nobody needs any more) can lose an alert.
    q(db, `UPDATE alert_zones SET ended_at = ?1 WHERE ended_at IS NULL
             AND (zone IN (SELECT value FROM json_each(?2)) OR zone NOT IN (SELECT value FROM json_each(?3)))
             AND zone || ' ' || alert_id NOT IN (SELECT ${field('zone')} || ' ' || ${field('id')} FROM json_each(?4))`,
      now, JSON.stringify(checked), JSON.stringify(wanted), JSON.stringify(links)),
    q(db, 'UPDATE monitor_state SET data = ? WHERE id = 1 AND lock_token = ?', state, token),
  ]);
}

export const duePoints = async (db, now, refresh, limit) => (await q(db,
  `SELECT l.place_id, l.point_fail_count, l.grid_id, l.grid_x, l.grid_y, p.lat, p.lon
     FROM locations l JOIN places p ON p.id = l.place_id
    WHERE l.${ACTIVE} AND l.point_next_at <= ?1 AND (l.zones_checked_at IS NULL OR l.zones_checked_at <= ?2)
    ORDER BY l.zones_checked_at IS NOT NULL, l.point_next_at LIMIT ?3`, now, now - refresh, limit).all()).results;

export function savePoint(db, old, p, now) {
  const moved = old.grid_id !== null && (old.grid_id !== p.grid_id || old.grid_x !== p.grid_x || old.grid_y !== p.grid_y);
  return db.batch([
    q(db, `UPDATE locations SET county_zone = ?, forecast_zone = ?, fire_zone = ?, grid_id = ?, grid_x = ?, grid_y = ?,
             time_zone = ?, zones_checked_at = ?, point_next_at = 0, point_fail_count = 0, point_error = NULL WHERE place_id = ?`,
      p.county_zone, p.forecast_zone, p.fire_zone, p.grid_id, p.grid_x, p.grid_y, p.time_zone, now, old.place_id),
    // Readings from another grid cell must not pass as readings for the new one.
    ...(moved ? [q(db, 'DELETE FROM forecast_events WHERE place_id = ?', old.place_id),
      q(db, 'DELETE FROM feed_status WHERE place_id = ?', old.place_id)] : []),
  ]);
}
export const pointFailed = (db, placeId, next, error) => q(db,
  'UPDATE locations SET point_next_at = ?, point_fail_count = point_fail_count + 1, point_error = ? WHERE place_id = ?',
  next, error, placeId).run();

// All active places in the `grids` most overdue grid cells.
export const dueForecasts = async (db, now, grids) => (await q(db,
  `WITH due AS (
     SELECT l.place_id, l.grid_id, l.grid_x, l.grid_y, l.time_zone, COALESCE(f.fail_count, 0) AS fail_count,
            COALESCE(f.next_attempt_at, 0) AS next_at
       FROM locations l LEFT JOIN feed_status f ON f.feed = 'forecast' AND f.place_id = l.place_id
      WHERE l.${ACTIVE} AND l.grid_id IS NOT NULL),
   cells AS (SELECT grid_id, grid_x, grid_y FROM due WHERE next_at <= ?1
              GROUP BY grid_id, grid_x, grid_y ORDER BY MIN(next_at) LIMIT ?2)
   SELECT due.* FROM due JOIN cells USING (grid_id, grid_x, grid_y)`, now, grids).all()).results;

export function saveForecasts(db, readings, statuses, oldestDate) {
  return db.batch([
    ...pages(readings).map(page => q(db,
      `INSERT INTO forecast_events (place_id, category, metric, date, value, provider, issued_at, fetched_at)
       SELECT ${['place', 'category', 'metric', 'date', 'value'].map(field)}, 'NWS', ${field('issued')}, ${field('fetched')}
         FROM json_each(?) WHERE true
       ON CONFLICT (place_id, metric, date) DO UPDATE SET value = excluded.value, issued_at = excluded.issued_at, fetched_at = excluded.fetched_at`, page)),
    // A failed attempt keeps the earlier success times.
    q(db, `INSERT INTO feed_status (feed, place_id, last_success_at, last_partial_at, last_attempt_at, next_attempt_at, fail_count, outcome, error, missing)
           SELECT 'forecast', ${['place', 'success', 'partial', 'attempt', 'next', 'failures', 'outcome', 'error', 'missing'].map(field)}
             FROM json_each(?) WHERE true
           ON CONFLICT (feed, place_id) DO UPDATE SET
             last_success_at = COALESCE(excluded.last_success_at, last_success_at),
             last_partial_at = COALESCE(excluded.last_partial_at, last_partial_at),
             last_attempt_at = excluded.last_attempt_at, next_attempt_at = excluded.next_attempt_at,
             fail_count = excluded.fail_count, outcome = excluded.outcome, error = excluded.error,
             missing = CASE WHEN excluded.outcome = 'failed' THEN missing ELSE excluded.missing END`, JSON.stringify(statuses)),
    q(db, `DELETE FROM forecast_events WHERE place_id IN (SELECT ${field('place')} FROM json_each(?)) AND date < ?`,
      JSON.stringify(statuses), oldestDate),
  ]);
}

// ---- Alert evaluation (Stage 5). A fixed number of statements.
const MINE = `(z.zone = l.county_zone
  OR (z.zone = l.forecast_zone AND (l.fire_zone = l.forecast_zone OR a.event NOT IN (${FIRE})))
  OR (z.zone = l.fire_zone AND a.event IN (${FIRE})))`;

export async function loadForEvaluation(db) {
  const [subs, messages, readings, events] = await db.batch([
    q(db, `SELECT s.id, s.place_id, s.prefs, s.activated_at, l.time_zone, p.name AS place_name
             FROM subscriptions s JOIN locations l ON l.place_id = s.place_id JOIN places p ON p.id = s.place_id WHERE s.status = 'active'`),
    q(db, `SELECT l.place_id, a.id, a.event_key, a.event, a.issuer, a.headline, a.severity, a.message_type, a.vtec,
                  a.refs, a.source_url, a.issued_at, a.onset_at, a.ends_at, a.expires_at, MAX(z.ended_at IS NULL) AS live
             FROM locations l
             JOIN alert_zones z ON z.zone IN (l.county_zone, l.forecast_zone, l.fire_zone)
             JOIN official_alerts a ON a.id = z.alert_id
            WHERE l.${ACTIVE} AND ${MINE}
            GROUP BY l.place_id, a.id`),
    q(db, `SELECT place_id, metric, date, value, issued_at, fetched_at FROM forecast_events WHERE ${ACTIVE}`),
    q(db, `SELECT e.* FROM alert_events e
       JOIN subscriptions s ON s.id = e.subscription_id
       WHERE s.status = 'active'`),
  ]);
  return { subs: subs.results, messages: messages.results, readings: readings.results, events: events.results };
}

// Both statements apply only while this run still holds the lock. Retries cannot duplicate a revision.
export function saveEvents(db, token, changes) {
  const held = 'EXISTS (SELECT 1 FROM monitor_state WHERE id = 1 AND lock_token = ?2)';
  const alive = `${field('subscription_id')} IN (SELECT id FROM subscriptions)`; // deleted during the run
  const cols = ['subscription_id', 'event_id', 'place_id', 'source', 'state', 'revision', 'notified', 'record', 'updated_at', 'closed_at'];
  return db.batch(pages(changes).flatMap(page => [
    q(db, `INSERT INTO alert_events (${cols}) SELECT ${cols.map(field)} FROM json_each(?1) WHERE ${held} AND ${alive}
           ON CONFLICT (subscription_id, event_id) DO UPDATE SET place_id = excluded.place_id, state = excluded.state,
             revision = excluded.revision, notified = excluded.notified, record = excluded.record,
             updated_at = excluded.updated_at, closed_at = excluded.closed_at
           WHERE excluded.revision > alert_events.revision`, page, token),
    q(db, `INSERT OR IGNORE INTO alert_changes (subscription_id, event_id, revision, change, notify, at)
           SELECT ${['subscription_id', 'event_id', 'revision', 'change', 'notify', 'updated_at'].map(field)}
             FROM json_each(?1) WHERE ${held} AND ${alive}`, page, token),
  ]));
}

// True while under the limit. Once over it, nothing more is written.
export async function hit(db, key, windowSeconds, max, now) {
  const row = await q(db, `INSERT INTO throttle (key, window_start, count) VALUES (?, ?, 1)
    ON CONFLICT (key, window_start) DO UPDATE SET count = count + 1 WHERE count < ? RETURNING count`,
    key, now - now % windowSeconds, max).first();
  return row !== null;
}

export const health = db => q(db, 'SELECT data, cleanup_at FROM monitor_state WHERE id = 1').first();

export const cleanup = (db, now) => db.batch([
  // Own column: the monitor rewrites `data` and both crons can run in the same minute.
  q(db, 'UPDATE monitor_state SET cleanup_at = ? WHERE id = 1', now),
  q(db, 'DELETE FROM push_tests WHERE at <= ?', now - 300),
  q(db, "DELETE FROM subscriptions WHERE status = 'pending' AND created_at <= ?", now - PENDING_TTL),
  q(db, 'DELETE FROM notifications WHERE sent_at <= ?', now - HISTORY_TTL),
  q(db, 'DELETE FROM delivery_attempts WHERE at <= ?', now - HISTORY_TTL),
  q(db, 'DELETE FROM throttle WHERE window_start <= ?', now - DAY),
  q(db, 'DELETE FROM deletions WHERE deleted_at <= ?', now - LEDGER_TTL),
  q(db, 'DELETE FROM official_alerts WHERE expires_at <= ?', now - HISTORY_TTL),
  q(db, 'DELETE FROM alert_events WHERE closed_at <= ?', now - HISTORY_TTL), // changes cascade
  dropUnused(db),
]);

// ---- Web Push (Stage 6).
export const unhandledChanges = async db => (await q(db,
  `SELECT c.subscription_id, c.event_id, c.revision, c.change, c.at, e.state, e.record, e.place_id AS event_place,
          s.status, s.prefs, s.place_id, p.name AS place_name
     FROM alert_changes c
     JOIN alert_events e ON e.subscription_id = c.subscription_id AND e.event_id = c.event_id
     JOIN subscriptions s ON s.id = c.subscription_id JOIN places p ON p.id = s.place_id
    WHERE c.notify = 1 AND c.handled_at IS NULL ORDER BY c.at LIMIT 200`).all()).results;

export function saveQueue(db, rows, handled, now) {
  const cols = ['subscription_id', 'event_key', 'type', 'title', 'body', 'source', 'place_name', 'sent_at', 'event_id', 'change', 'expires_at'];
  return db.batch([
    q(db, `INSERT OR IGNORE INTO notifications (${cols}, status) SELECT ${cols.map(field)}, 'queued' FROM json_each(?)`, JSON.stringify(rows)),
    q(db, `UPDATE alert_changes SET handled_at = ?1 WHERE handled_at IS NULL AND (subscription_id, event_id, revision) IN
             (SELECT ${['subscription_id', 'event_id', 'revision'].map(field)} FROM json_each(?2))`,
      now, JSON.stringify(handled.map(c => ({ subscription_id: c.subscription_id, event_id: c.event_id, revision: c.revision })))),
  ]);
}
export const expireQueue = (db, now) => q(db, "DELETE FROM notifications WHERE status = 'queued' AND expires_at <= ?", now).run();
export const dropQueued = (db, ids) => q(db, 'DELETE FROM notifications WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(ids)).run();

// Everything due for the `limit` most urgent subscriptions (official first, then oldest).
export const dueNotifications = async (db, now, limit) => (await q(db,
  `WITH due AS (SELECT subscription_id FROM notifications WHERE status = 'queued' AND next_attempt_at <= ?1
                 GROUP BY subscription_id ORDER BY MIN(type <> 'official'), MIN(sent_at) LIMIT ?2)
   SELECT n.id, n.subscription_id, n.change, e.state, e.record, e.place_id AS event_place,
          s.status AS status_sub, s.prefs, s.place_id, s.endpoint_enc
     FROM notifications n JOIN due USING (subscription_id)
     JOIN subscriptions s ON s.id = n.subscription_id
     JOIN alert_events e ON e.subscription_id = n.subscription_id AND e.event_id = n.event_id
    WHERE n.status = 'queued' AND n.next_attempt_at <= ?1`, now, limit).all()).results;

export const logAttempt = (db, id, kind, r, now) => q(db,
  'INSERT INTO delivery_attempts (subscription_id, at, kind, outcome, status) VALUES (?, ?, ?, ?, ?)', id, now, kind, r.outcome, r.status);

export const recordSend = (db, id, rows, r, now, max) => db.batch([
  logAttempt(db, id, 'alert', r, now),
  q(db, `UPDATE notifications SET attempts = attempts + 1,
           status = CASE WHEN ?1 = 'accepted' THEN 'sent' WHEN attempts + 1 >= ?2 THEN 'failed' ELSE 'queued' END,
           sent_at = CASE WHEN ?1 = 'accepted' THEN ?3 ELSE sent_at END,
           next_attempt_at = ?3 + 60 * (1 << attempts)
         WHERE id IN (SELECT value FROM json_each(?4))`, r.outcome, max, now, JSON.stringify(rows.map(x => x.id))),
]);

export const setTest = (db, id, now) => q(db, 'INSERT OR REPLACE INTO push_tests (subscription_id, at) VALUES (?, ?)', id, now).run();

// What this device has not shown yet; reading it marks it shown.
export async function takePending(db, id, now) {
  const [items, test] = await db.batch([
    q(db, `UPDATE notifications SET fetched_at = ?1 WHERE subscription_id = ?2 AND fetched_at IS NULL AND sent_at > ?1 - 3600 AND status <> 'failed'
             AND (expires_at IS NULL OR expires_at > ?1)
             RETURNING id, type, title, body`, now, id),
    q(db, 'DELETE FROM push_tests WHERE subscription_id = ? AND at > ? RETURNING at', id, now - 300),
  ]);
  return { items: items.results, test: test.results.length > 0 };
}

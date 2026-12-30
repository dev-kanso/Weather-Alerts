// One scheduled monitoring run. Order: official alerts, then zone mapping, then forecasts.
// A failure never deletes or ends stored data; it only leaves timestamps old.
import * as data from './data.js';
import { evaluateAlerts } from './alerts/engine.js';
import { randomToken, loadKeys } from './crypto.js';
import { loadVapid } from './push/vapid.js';
import { deliver } from './push/deliver.js';
import { createClient, userAgent, ProviderError } from './providers/nws-http.js';
import { fetchPoint } from './providers/nws-points.js';
import { fetchActive, ZONES_PER_REQUEST } from './providers/nws-alerts.js';
import { fetchForecast, localDate } from './providers/nws-forecast.js';

export const LIMITS = {
  leaseSeconds: 90, budgetSeconds: 30, alertMinSeconds: 30,
  pointsPerRun: 2, gridsPerRun: 2,
  pointRefresh: 7 * 86400, forecastRefresh: 3600, partialRefresh: 1800,
};
// 60 s, 120 s, 240 s ... up to max
export const backoff = (failures, max) => Math.min(60 * 2 ** Math.min(failures - 1, 10), max);
const stopsRun = e => e.code === 'rate_limited' || e.code === 'blocked';
const code = e => { if (e instanceof ProviderError) return e.code; throw e; }; // programming errors are not provider failures
const chunk = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, (i + 1) * n));

export async function runMonitor(env, options = {}) {
  if (env.MONITORING_ENABLED !== '1') return { skipped: 'disabled' };
  const agent = userAgent(env.NWS_CONTACT);
  if (!agent) return { skipped: 'no_contact' };
  const now = options.now ?? (() => Math.floor(Date.now() / 1000));
  const token = randomToken(12), started = now();
  const state = await data.acquireLock(env.DB, token, started, LIMITS.leaseSeconds);
  if (!state) return { skipped: 'locked' };

  const client = createClient({ agent, now, fetcher: options.fetch, timeoutMs: options.timeoutMs });
  const summary = { alerts: 'none', points: 0, forecasts: 0, errors: {} };
  const run = {
    env, state, client, summary, now,
    late: () => now() - started >= LIMITS.budgetSeconds,
    failed(e) {
      const c = code(e);
      summary.errors[c] = (summary.errors[c] ?? 0) + 1;
      state.lastError = { code: c, at: now() };
      if (stopsRun(e)) {
        state.throttles = (state.throttles ?? 0) + 1;
        const wait = e.retryAfter ?? backoff(state.throttles, 900);
        state.pauseUntil = now() + (c === 'blocked' ? Math.max(wait, 900) : wait);
      }
      return c;
    },
    paused: () => (state.pauseUntil ?? 0) > now(),
  };
  try {
    // Evaluation uses stored data only, so it also runs while NWS requests are paused (for expiry).
    const evaluate = async () => {
      const stats = {};
      summary.events = await evaluateAlerts(env.DB, { token, now: now(), stats });
      // Only after it succeeds: status must not call forecast limits checked when they were not.
      state.evaluatedAt = now();
      state.forecast = stats;
      try { // a push problem must not fail the weather run
        const vapid = await loadVapid(env);
        if (vapid) summary.push = await deliver(env, { keys: await loadKeys(env.DATA_KEY), vapid, now: now() });
      } catch (e) { summary.errors[e.message === 'vapid_config' ? 'vapid_config' : 'push'] = 1; }
    };
    if (run.paused()) { await evaluate(); state.lastRunAt = now(); return { skipped: 'paused' }; }
    for (const step of [checkAlerts, resolvePoints, checkForecasts]) if (!run.paused() && !run.late()) await step(run, token);
    if (client.requests && !run.paused()) state.throttles = 0;
    await evaluate();
    state.lastRunAt = now();
  } finally {
    summary.requests = client.requests;
    await data.releaseLock(env.DB, token, JSON.stringify(state));
  }
  return summary;
}

async function checkAlerts(run, token) {
  const { env, state, client, now } = run;
  const wanted = await data.activeZones(env.DB);
  state.wanted = wanted.length; // for /api/health
  const previous = state.zones ?? {};
  // Forget zones no subscriber needs, so they read as "never checked" if they come back.
  state.zones = Object.fromEntries(wanted.filter(z => previous[z]).map(z => [z, previous[z]]));
  const alerts = state.alerts ?? { failures: 0, nextAt: 0 };
  const t = now();
  if (!wanted.length || t < alerts.nextAt || t - (alerts.lastAt ?? -Infinity) < LIMITS.alertMinSeconds) return;
  alerts.lastAt = t;
  state.alerts = alerts;

  const found = new Map(), checked = [];
  let failures = 0, partial = 0;
  // Longest unchecked first, so a slow run cannot always starve the same zones.
  const groups = chunk([...wanted].sort((a, b) => (previous[a] ?? 0) - (previous[b] ?? 0)), ZONES_PER_REQUEST);
  for (const zones of groups) {
    if (run.paused() || run.late()) break;
    try {
      const result = await fetchActive(client, zones);
      for (const a of result.alerts) found.set(a.record.id, a);
      if (result.complete) checked.push(...zones);
      else { partial++; run.failed(new ProviderError('malformed')); }
    } catch (e) { failures++; run.failed(e); }
  }

  const want = new Set(wanted), records = [], links = [];
  // Link by the alert's own zone list: a county query also returns other zones' alerts.
  for (const { record, zones } of found.values()) {
    const mine = zones.filter(z => want.has(z));
    if (!mine.length) continue;
    records.push(record);
    for (const zone of mine) links.push({ id: record.id, zone });
  }
  const at = now();
  const complete = checked.length === wanted.length;
  // Back off only when nothing answered; one bad zone group must not slow the others.
  const nothing = failures > 0 && !checked.length && !partial;
  alerts.failures = nothing ? alerts.failures + 1 : 0;
  alerts.nextAt = nothing ? t + backoff(alerts.failures, 300) - 5 : 0; // -5: cron is not exact
  const zones = { ...state.zones, ...Object.fromEntries(checked.map(z => [z, at])) };
  await data.saveAlerts(env.DB, { token, records, links, checked, wanted, now: at, state: JSON.stringify({ ...state, zones }) });
  state.zones = zones; // only after the alerts are stored: a failed write must not look like a check
  run.summary.alerts = complete ? 'ok' : checked.length || partial ? 'partial' : failures ? 'failed' : 'none';
}

async function resolvePoints(run) {
  const { env, client, now } = run;
  for (const loc of await data.duePoints(env.DB, now(), LIMITS.pointRefresh, LIMITS.pointsPerRun)) {
    if (run.paused() || run.late()) break;
    try {
      await data.savePoint(env.DB, loc, await fetchPoint(client, loc.lat, loc.lon), now());
      run.summary.points++;
    } catch (e) {
      const error = run.failed(e); // earlier zones, if any, are kept
      const wait = error === 'not_found' ? 86400 : backoff(loc.point_fail_count + 1, 3600);
      await data.pointFailed(env.DB, loc.place_id, now() + wait, error);
    }
  }
}

async function checkForecasts(run) {
  const { env, client, now } = run;
  const due = await data.dueForecasts(env.DB, now(), LIMITS.gridsPerRun);
  // Places in the same grid cell share one request.
  const cells = Map.groupBy(due, l => `${l.grid_id}/${l.grid_x},${l.grid_y}/${l.time_zone}`);
  const readings = [], statuses = [];
  for (const places of cells.values()) {
    if (run.paused() || run.late()) break;
    const [first] = places;
    let result, error = null;
    try {
      result = await fetchForecast(client, { gridId: first.grid_id, gridX: first.grid_x, gridY: first.grid_y, timeZone: first.time_zone }, now());
      run.summary.forecasts++;
    } catch (e) { error = run.failed(e); }
    const at = now();
    const outcome = error ? 'failed' : result.missing.length ? 'partial' : 'ok';
    for (const place of places) {
      const failures = error ? place.fail_count + 1 : 0;
      statuses.push({
        place: place.place_id, outcome, error, failures,
        missing: result?.missing.length ? JSON.stringify(result.missing) : null,
        success: outcome === 'ok' ? at : null, partial: outcome === 'partial' ? at : null, attempt: at,
        next: at + (outcome === 'ok' ? LIMITS.forecastRefresh : outcome === 'partial' ? LIMITS.partialRefresh : backoff(failures, LIMITS.forecastRefresh)),
      });
      for (const r of result?.readings ?? [])
        readings.push({ place: place.place_id, ...r, issued: result.issuedAt, fetched: at });
    }
  }
  // Dates before yesterday (UTC) are past in every US time zone.
  if (statuses.length) await data.saveForecasts(env.DB, readings, statuses, localDate(now() - 86400, 'UTC'));
}

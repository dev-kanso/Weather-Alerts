// Public health report: states and ages only. No counts, places, zones, addresses or subscriber data.
// One database row per call.
import { health } from './data.js';
import { userAgent } from './providers/nws-http.js';

const RUN_FRESH = 300, CLEANUP_FRESH = 2 * 3600;

export async function report(env, vapid, now) {
  const push = env.PUSH_ENABLED !== '1' ? 'off' : vapid ? 'configured' : 'misconfigured';
  const monitoring = env.MONITORING_ENABLED !== '1' ? 'off' : userAgent(env.NWS_CONTACT) ? 'on' : 'misconfigured';
  let row, memory;
  try {
    row = await health(env.DB);
    memory = JSON.parse(row.data);
  } catch {
    return { ok: false, serverTime: now, database: 'error', monitoring, checks: { push } };
  }
  const timed = (at, fresh) => !at ? { state: 'never', ageSeconds: null }
    : { state: now - at <= fresh ? 'ok' : 'stale', ageSeconds: Math.max(0, now - at) };
  const zonesFresh = Object.values(memory.zones ?? {}).filter(at => now - at <= RUN_FRESH).length;
  const f = memory.forecast;
  const checks = {
    monitorRun: timed(memory.lastRunAt, RUN_FRESH),
    officialAlerts: { state: memory.wanted === undefined ? 'never' : !memory.wanted ? 'idle' : zonesFresh >= memory.wanted ? 'ok' : 'stale' },
    evaluation: timed(memory.evaluatedAt, RUN_FRESH),
    forecasts: { state: !f ? 'never' : !f.places ? 'idle' : !f.missing ? 'ok' : f.missing < f.places ? 'degraded' : 'failing' },
    nwsPaused: (memory.pauseUntil ?? 0) > now,
    cleanup: timed(row.cleanup_at, CLEANUP_FRESH),
    push,
  };
  // Switched-off monitoring is reported, not failed. The owner script can require it to be on.
  const monitorOk = checks.monitorRun.state === 'ok' && checks.evaluation.state === 'ok' &&
    ['ok', 'idle'].includes(checks.officialAlerts.state) && checks.forecasts.state !== 'failing';
  const ok = monitoring !== 'misconfigured' && (monitoring === 'off' || monitorOk) &&
    checks.cleanup.state !== 'stale' && push !== 'misconfigured';
  return { ok, serverTime: now, database: 'ok', monitoring, checks };
}

// Loads stored data, runs the lifecycle for every active subscription, saves changes in one transaction.
import { officialCandidates, thresholdCandidates, reconcile } from './lifecycle.js';
import { loadForEvaluation, saveEvents, FORECAST_FRESH } from '../data.js';
import { localDays } from '../providers/nws-forecast.js';

export async function evaluateAlerts(db, { token, now, stats = {} }) {
  const { subs, messages, readings, events } = await loadForEvaluation(db);
  const by = (list, key) => Map.groupBy(list, x => x[key]);
  const msg = by(messages, 'place_id'), read = by(readings, 'place_id'), ev = by(events, 'subscription_id');
  const places = [...new Set(subs.map(s => s.place_id))];
  stats.places = places.length;
  stats.missing = places.filter(p => !(read.get(p) ?? []).some(r => now - r.fetched_at <= FORECAST_FRESH)).length;
  const changes = [];
  for (const row of subs) {
    const sub = { ...row, prefs: JSON.parse(row.prefs) };
    const existing = (ev.get(sub.id) ?? []).map(e => ({ ...e, record: JSON.parse(e.record) }));
    const candidates = officialCandidates(msg.get(sub.place_id) ?? [], sub, now, existing);
    if (sub.time_zone) {
      const [today, tomorrow] = localDays(now, sub.time_zone).map(d => d.date);
      candidates.push(...thresholdCandidates(read.get(sub.place_id) ?? [], sub,
        { now, today, tomorrow, freshFor: FORECAST_FRESH }, existing));
    }
    for (const c of reconcile(existing, candidates, { now, placeId: sub.place_id }))
      changes.push({ ...c, subscription_id: sub.id, record: JSON.stringify(c.record) });
  }
  if (changes.length) await saveEvents(db, token, changes);
  return { changes: changes.length, notify: changes.filter(c => c.notify).length };
}

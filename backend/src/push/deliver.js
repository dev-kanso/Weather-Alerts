// Turns eligible alert changes into queued notifications, then sends them.
import * as data from '../data.js';
import { open } from '../crypto.js';
import { sendPush } from './vapid.js';
import { officialEligible, enabled } from '../alerts/rules.js';

export const PUSH_LIMITS = { perRun: 5, maxAttempts: 5, maxAge: 3600 };

// Checked when queuing AND again before every send.
export function stillEligible(prefs, record, state, change, now) {
  if (change === 'cancelled') {
    if (state !== 'cancelled') return false;
  } else if (state !== 'active') return false;
  if (record.source === 'nws_official')
    return (change === 'cancelled' || record.endsAt > now) && officialEligible(prefs, record.category, record.severity.level);
  return record.triggers.some(t => enabled(prefs, t.metric));
}

export function compose(record, change, placeName) {
  const official = record.source === 'nws_official';
  const prefix = change === 'cancelled' ? 'Cancelled: ' : change === 'escalation' ? 'Upgraded: ' : '';
  return {
    type: official ? 'official' : 'forecast',
    title: prefix + record.title,
    body: `${placeName}: ${change === 'cancelled' ? 'NWS cancelled this alert.' : record.reason}`.slice(0, 300),
    source: official ? `${record.issuer}. ${record.sourceUrl}` : 'From NWS forecast data. Not an official warning.',
  };
}

export async function queueNotifications(db, now) {
  const changes = await data.unhandledChanges(db);
  if (!changes.length) return 0;
  const rows = [];
  for (const c of changes) {
    const record = JSON.parse(c.record);
    if (c.status !== 'active' || c.event_place !== c.place_id || now - c.at > PUSH_LIMITS.maxAge) continue;
    if (!stillEligible(JSON.parse(c.prefs), record, c.state, c.change, now)) continue;
    rows.push({
      subscription_id: c.subscription_id, event_id: c.event_id, event_key: `${c.event_id}#${c.revision}`,
      change: c.change, place_name: c.place_name, sent_at: now,
      expires_at: c.change === 'cancelled' || !record.endsAt ? now + PUSH_LIMITS.maxAge : Math.min(record.endsAt, now + PUSH_LIMITS.maxAge),
      ...compose(record, c.change, c.place_name),
    });
  }
  await data.saveQueue(db, rows, changes, now);
  return rows.length;
}

// One push per subscription: the service worker then fetches everything waiting.
export async function deliver(env, { keys, vapid, now }) {
  const db = env.DB, summary = { queued: await queueNotifications(db, now), accepted: 0, gone: 0, rejected: 0, retry: 0 };
  await data.expireQueue(db, now);
  const due = Map.groupBy(await data.dueNotifications(db, now, PUSH_LIMITS.perRun), r => r.subscription_id);
  for (const [id, rows] of due) {
    const ok = rows.filter(r => r.status_sub === 'active' && r.event_place === r.place_id &&
      stillEligible(JSON.parse(r.prefs), JSON.parse(r.record), r.state, r.change, now));
    await data.dropQueued(db, rows.filter(r => !ok.includes(r)).map(r => r.id));
    if (!ok.length) continue;
    let endpoint;
    try { endpoint = await open(keys, ok[0].endpoint_enc, id); }
    catch { summary.rejected++; await data.recordSend(db, id, ok, { outcome: 'rejected', status: null }, now, PUSH_LIMITS.maxAttempts); continue; }
    const result = await sendPush(vapid, endpoint, { now, fetcher: env.pushFetch });
    summary[result.outcome]++;
    if (result.outcome === 'gone') await data.deleteSubscription(db, id, now);
    else await data.recordSend(db, id, ok, result, now, PUSH_LIMITS.maxAttempts);
    if (result.status === 429) break;
  }
  return summary;
}

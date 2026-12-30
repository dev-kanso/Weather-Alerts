// Pure lifecycle: builds candidates from stored data and compares them with stored events.
// Nothing is closed because data is missing or old; closing needs positive evidence or elapsed time.
import { FORECAST_RULES, categorize, officialSeverity, officialEligible, enabled, evaluateReading } from './rules.js';

// NWS periods already past drop out of the grid, so today's totals and peak only shrink with time.
const REMAINDER_ONLY = ['rainIn', 'snowIn', 'iceIn', 'gust'];
const action = vtec => /^\/[A-Z]\.([A-Z]{3})\./.exec(vtec ?? '')?.[1];
const isCancel = m => m.message_type === 'Cancel' || ['CAN', 'UPG', 'EXP'].includes(action(m.vtec));
const endOf = m => m.ends_at ?? m.expires_at;

// VTEC messages group by event key; others follow NWS "references" so a re-issue is not a new event.
function groupMessages(messages) {
  const keyOf = new Map(), groups = new Map();
  for (const m of [...messages].sort((a, b) => a.issued_at - b.issued_at || (a.id < b.id ? -1 : 1))) {
    const earlier = m.vtec ? null : JSON.parse(m.refs ?? '[]').map(r => keyOf.get(r)).find(Boolean);
    const key = earlier ?? m.event_key;
    keyOf.set(m.id, key);
    groups.set(key, [...groups.get(key) ?? [], m]);
  }
  return groups;
}

export function officialCandidates(messages, sub, now, existing) {
  const out = [];
  for (const [key, list] of groupMessages(messages)) {
    // A stored event keeps its id even if the first message of its chain has been pruned.
    const ids = new Set(list.map(m => m.id));
    const prior = existing.find(e => e.source === 'nws_official' &&
      (e.event_id === `nws:${key}` || e.record.messageIds.some(i => ids.has(i))));
    const newest = list.at(-1).issued_at;
    const latest = list.filter(m => m.issued_at === newest);
    const m = latest.find(x => !isCancel(x)) ?? latest[0];
    const live = list.some(x => x.live);
    let state = 'active', why = null;
    if (isCancel(m)) {
      const a = action(m.vtec);
      [state, why] = a === 'UPG' ? ['resolved', 'upgraded'] : a === 'EXP' ? ['expired', 'nws_expired'] : ['cancelled', 'nws_cancelled'];
    } else if (endOf(m) <= now) [state, why] = ['expired', 'end_time_passed'];
    else if (!live) [state, why] = ['resolved', 'no_longer_listed'];
    const category = categorize(m.event), severity = officialSeverity(m.event, m.severity);
    out.push({
      id: prior?.event_id ?? `nws:${key}`, state, why,
      eligible: officialEligible(sub.prefs, category, severity.level),
      preexisting: list[0].issued_at <= sub.activated_at,
      record: {
        source: 'nws_official', label: 'Official NWS alert', category, severity,
        title: `NWS: ${m.event}`, headline: m.headline, issuer: m.issuer,
        reason: `${m.issuer} issued a ${m.event} for your area`,
        startsAt: m.onset_at, endsAt: endOf(m), issuedAt: m.issued_at, sourceUrl: m.source_url,
        messageId: m.id, messageIds: [...new Set([...prior?.record.messageIds ?? [], ...ids])].slice(-20),
      },
    });
  }
  return out;
}

// readings: {metric, date, value, issued_at, fetched_at, basis?: 'forecast'|'observation'}
export function thresholdCandidates(readings, sub, { now, today, tomorrow, freshFor }, existing) {
  const fresh = new Map(), keys = new Set();
  for (const r of readings) {
    if (now - r.fetched_at > freshFor || (r.date !== today && r.date !== tomorrow)) continue;
    const basis = r.basis ?? 'forecast', category = FORECAST_RULES[r.metric].category;
    fresh.set(`${basis}:${r.metric}:${r.date}`, r);
    keys.add(`${basis}:${category}:${sub.place_id}:${r.date}`);
  }
  for (const e of existing) if (e.source !== 'nws_official' && e.record.placeId === sub.place_id) keys.add(e.event_id);

  const out = [];
  for (const id of keys) {
    const [basis, category, ...rest] = id.split(':'), date = rest.at(-1);
    const old = existing.find(e => e.event_id === id);
    if (date < today) { if (old) out.push({ id, state: 'expired', why: 'period_ended' }); continue; }
    const triggers = [];
    let unknown = false, off = true;
    for (const [metric, rule] of Object.entries(FORECAST_RULES)) {
      if (rule.category !== category) continue;
      const before = old?.record.triggers.find(t => t.metric === metric);
      if (!enabled(sub.prefs, metric)) continue;
      off = false;
      let r = fresh.get(`${basis}:${metric}:${date}`);
      // For today, a lower remainder is not evidence that the earlier value was wrong.
      if (before && date === today && REMAINDER_ONLY.includes(metric) && !(r?.value >= before.value))
        r = { value: before.value, issued_at: before.issuedAt };
      if (!r) { if (before) { triggers.push(before); unknown = true; } continue; }
      const t = evaluateReading(metric, r.value, sub.prefs);
      if (t) triggers.push({ ...t, issuedAt: r.issued_at });
    }
    if (!triggers.length) {
      if (old) out.push({ id, state: 'resolved', why: off ? 'choices_changed' : 'below_limit' });
      continue;
    }
    // Only missing data behind it: keep the event exactly as it was.
    if (unknown && triggers.every(t => old.record.triggers.includes(t))) continue;
    const severity = triggers.map(t => t.severity).sort((a, b) => b.rank - a.rank)[0];
    const issuedAt = Math.max(...triggers.map(t => t.issuedAt));
    const observed = basis === 'observation';
    out.push({
      id, state: 'active', why: null, eligible: true, preexisting: issuedAt <= sub.activated_at,
      record: {
        source: `app_${basis}`, label: observed ? 'Observed value' : 'Forecast estimate',
        category, severity, date, placeId: sub.place_id, triggers, issuedAt,
        placeName: sub.place_name,
        title: `${observed ? 'Observed' : 'Forecast'}: ${triggers.map(t => phrase(t)).join(', ')}`,
        reason: `${triggers.map(t => t.reason).join('; ')} on ${date} near ${sub.place_name}. From NWS ${basis} data issued ${when(issuedAt, sub.time_zone)}. Not an official warning.`,
      },
    });
  }
  return out;
}

// Title wording from PRODUCT_REQUIREMENTS.md section 6.
function phrase(t) {
  const rule = FORECAST_RULES[t.metric];
  return `${t.metric === 'iceIn' ? 'ice' : rule.category} at or ${rule.low ? 'below' : 'above'} your ${t.limit}${rule.unit} limit`;
}
const when = (seconds, timeZone) => new Intl.DateTimeFormat('en-US',
  { timeZone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(seconds * 1000);

function changed(before, after) {
  if (after.severity.rank > before.severity.rank) return 'escalation';
  if (after.severity.rank < before.severity.rank) return 'deescalation';
  if (after.source === 'nws_official')
    return ['messageId', 'endsAt', 'startsAt', 'title', 'headline'].some(k => before[k] !== after[k]) ? 'update' : null;
  const values = new Map(before.triggers.map(t => [t.metric, t]));
  return after.triggers.length !== before.triggers.length || after.triggers.some(t => {
    const b = values.get(t.metric);
    return !b || b.limit !== t.limit || Math.abs(t.value - b.value) >= FORECAST_RULES[t.metric].step - 1e-9;
  }) ? 'update' : null;
}

// Returns only the events that changed, so identical input produces nothing.
export function reconcile(existing, candidates, { now, placeId }) {
  const out = [], seen = new Set();
  const old = new Map(existing.map(e => [e.event_id, e]));
  const push = (event_id, prev, state, record, change, notify, closedAt) => out.push({
    event_id, state, record, change, notify: notify ? 1 : 0,
    place_id: state === 'active' ? placeId : prev?.place_id ?? placeId, source: record.source,
    revision: (prev?.revision ?? 0) + 1, notified: notify || prev?.notified ? 1 : 0,
    updated_at: now, closed_at: closedAt,
  });
  const close = (e, state, why) => {
    const official = e.source === 'nws_official';
    push(e.event_id, e, state, { ...e.record, closedReason: why }, state, official && state === 'cancelled' && e.notified, now);
  };
  for (const c of candidates) {
    if (seen.has(c.id)) continue;
    seen.add(c.id);
    const e = old.get(c.id);
    if (c.state !== 'active') { if (e?.state === 'active') close(e, c.state, c.why); continue; }
    if (!e) push(c.id, null, 'active', c.record, 'new', c.eligible && !c.preexisting, null);
    else if (e.state !== 'active') // forecasts: one notice per category and date
      push(c.id, e, 'active', c.record, 'reopened', c.record.source === 'nws_official' && e.state === 'cancelled' && c.eligible, null);
    else {
      const change = changed(e.record, c.record);
      const official = c.record.source === 'nws_official';
      // Escalations notify; an event not yet notified also notifies once it becomes eligible by escalating.
      const moved = e.place_id !== placeId; // same alert, subscriber's new place
      if (change || moved) push(c.id, e, 'active', c.record, change ?? 'update', official && change === 'escalation' && c.eligible, null);
    }
  }
  for (const e of existing) {
    if (seen.has(e.event_id) || e.state !== 'active') continue;
    if (e.place_id !== placeId) close(e, 'resolved', 'place_changed');
    else if (e.source === 'nws_official' && e.record.endsAt <= now) close(e, 'expired', 'end_time_passed');
    // Otherwise there is no information: keep it active.
  }
  return out;
}

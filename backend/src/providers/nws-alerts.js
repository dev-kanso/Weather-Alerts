// Official alerts: fetch for a set of zones and normalize. Wording is passed through unchanged.
import { ProviderError, NWS } from './nws-http.js';

export const ZONES_PER_REQUEST = 40;
export const FIRE_EVENTS = ['Red Flag Warning', 'Fire Weather Watch']; // issued for fire weather zones
const MAX_TEXT = 8000, MAX_GEOMETRY = 20_000;

const text = (v, max = 300) => typeof v === 'string' && v ? v.slice(0, max) : null;
const seconds = v => { const t = typeof v === 'string' ? Date.parse(v) : NaN; return Number.isFinite(t) ? Math.floor(t / 1000) : null; };
// Cut long NWS text visibly; the source link has the full message.
const long = v => typeof v !== 'string' ? null : v.length > MAX_TEXT ? `${v.slice(0, MAX_TEXT)}\n[Shortened. See the source.]` : v;

function normalizeOne(feature) {
  const p = feature?.properties;
  const id = text(p?.id), event = text(p?.event), issuer = text(p?.senderName) ?? text(p?.sender);
  const issuedAt = seconds(p?.sent), expiresAt = seconds(p?.expires);
  const zones = p?.geocode?.UGC;
  if (!id || !event || !issuer || issuedAt === null || expiresAt === null || !text(p.status) ||
      !['Alert', 'Update', 'Cancel'].includes(p.messageType) ||
      !Array.isArray(zones) || !zones.length || !zones.every(z => /^[A-Z]{2}[CZ]\d{3}$/.test(z))) return null;
  if (p.status !== 'Actual') return 'ignored'; // tests and exercises are never shown
  const vtec = text(p.parameters?.VTEC?.[0]);
  const m = vtec && /^\/[A-Z]\.[A-Z]{3}\.([A-Z]{4}\.[A-Z]{2}\.[A-Z]\.\d{4})\./.exec(vtec);
  const geometry = feature.geometry ? JSON.stringify(feature.geometry) : null;
  return {
    zones, record: {
      id, event, issuer, vtec, event_key: m ? m[1] : id, message_type: p.messageType,
      headline: text(p.headline, 1000), body: long(p.description) ?? '', instruction: long(p.instruction),
      area: text(p.areaDesc, 2000), severity: text(p.severity), urgency: text(p.urgency), certainty: text(p.certainty),
      refs: JSON.stringify((Array.isArray(p.references) ? p.references : []).map(r => text(r?.identifier)).filter(Boolean)),
      geometry: geometry && geometry.length <= MAX_GEOMETRY ? geometry : null,
      source_url: `${NWS}/alerts/${encodeURIComponent(id)}`,
      issued_at: issuedAt, onset_at: seconds(p.onset), ends_at: seconds(p.ends), expires_at: expiresAt,
    },
  };
}

// complete=false means something could not be read: keep what was read, but claim nothing
// about what is absent.
export function normalizeAlerts(json) {
  if (json?.type !== 'FeatureCollection' || !Array.isArray(json.features)) throw new ProviderError('malformed');
  const alerts = [];
  let complete = !json.pagination?.next;
  for (const feature of json.features) {
    const alert = normalizeOne(feature);
    if (alert === null) complete = false;
    else if (alert !== 'ignored') alerts.push(alert);
  }
  return { alerts, complete };
}

export const fetchActive = async (client, zones) =>
  normalizeAlerts(await client.getJson(`/alerts/active?status=actual&zone=${zones.join(',')}`, 3_000_000));

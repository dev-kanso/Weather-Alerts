// Pure classification and threshold rules. See docs/ALERT_RULES.md and THRESHOLD_DEFAULTS.md.
export const DEFAULTS = { maxT: 100, minT: 20, rainIn: 2.0, gust: 45, snowIn: 2.0, iceIn: 0.10 };

// First match wins. Anything unmatched is 'other' and is never dropped.
const NAMES = [
  ['other', /tornado|hurricane(?! force)|tropical|typhoon|tsunami|fire|red flag/i],
  ['storm', /thunderstorm/i],
  ['rain', /flood|hydrologic/i],
  ['snow', /snow|winter|blizzard|ice storm|freezing rain|sleet|freezing fog|squall/i],
  ['cold', /cold|freeze|frost|wind chill/i],
  ['heat', /heat/i],
  ['wind', /wind|gale/i],
];
export const categorize = event => NAMES.find(([, r]) => r.test(event))?.[0] ?? 'other';

export const officialKind = event => /(warning|watch|advisory|statement|outlook)$/i.exec(event)?.[1].toLowerCase() ?? 'other';
const KIND_RANK = { outlook: 1, statement: 1, advisory: 1, watch: 2, other: 3, warning: 3 };
// Rank orders changes within an event. NWS's own severity word is kept unchanged.
export function officialSeverity(event, nws) {
  const kind = officialKind(event);
  return { level: kind, nws: nws ?? null, rank: KIND_RANK[kind] * 10 + (['Minor', 'Moderate', 'Severe', 'Extreme'].indexOf(nws) + 1) };
}

export const officialEligible = (prefs, category, kind) =>
  prefs[category] === true && (!['advisory', 'statement', 'outlook'].includes(kind) || prefs.advisories === true);

// metric: category, direction, unit, label, step = smallest change worth recording, high = PROPOSED "high" band.
export const FORECAST_RULES = {
  maxT: { category: 'heat', low: false, unit: '°F', label: 'high temperature', step: 3, high: t => t + 10 },
  minT: { category: 'cold', low: true, unit: '°F', label: 'low temperature', step: 3, high: t => t - 10 },
  gust: { category: 'wind', low: false, unit: ' mph', label: 'wind gust', step: 5, high: t => t + 13 },
  rainIn: { category: 'rain', low: false, unit: ' in', label: 'rain total', step: 0.5, high: t => t * 2 },
  snowIn: { category: 'snow', low: false, unit: ' in', label: 'snow total', step: 1, high: t => t * 2 },
  iceIn: { category: 'snow', low: false, unit: ' in', label: 'ice accumulation', step: 0.05, high: t => t * 2 },
};

export const enabled = (prefs, metric) =>
  prefs[FORECAST_RULES[metric].category] === true && prefs[`${metric}On`] === true;

// Returns the trigger for one reading, or null if the limit is not reached.
export function evaluateReading(metric, value, prefs) {
  const rule = FORECAST_RULES[metric], limit = prefs[metric] ?? DEFAULTS[metric];
  const past = bound => rule.low ? value <= bound : value >= bound;
  if (!Number.isFinite(value) || !past(limit)) return null;
  const high = past(rule.high(limit));
  return {
    metric, value, limit, severity: high ? { level: 'high', rank: 2 } : { level: 'standard', rank: 1 },
    reason: `${rule.label} ${value}${rule.unit} is at or ${rule.low ? 'below' : 'above'} your ${limit}${rule.unit} limit`,
  };
}

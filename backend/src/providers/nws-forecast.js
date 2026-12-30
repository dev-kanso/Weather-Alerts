// Forecast: one raw grid request gives all six numbers the alert choices use.
// A value that cannot be computed for a whole period is left out and listed as missing,
// never filled with zero.
import { ProviderError } from './nws-http.js';

const MAX_GRID_AGE = 12 * 3600, DAY = 86400;
const C_TO_F = v => v * 9 / 5 + 32, same = v => v;
const TEMP = { 'wmoUnit:degC': C_TO_F, 'wmoUnit:degF': same };
const SPEED = { 'wmoUnit:km_h-1': v => v / 1.609344, 'wmoUnit:m_s-1': v => v * 2.236936, 'wmoUnit:kn': v => v * 1.150779 };
const DEPTH = { 'wmoUnit:mm': v => v / 25.4, 'wmoUnit:m': v => v / 0.0254 };

// metric: [grid layer, category, unit table, method, min, max, decimals]
export const METRICS = {
  maxT: ['maxTemperature', 'heat', TEMP, 'high', -100, 150, 1],
  minT: ['minTemperature', 'cold', TEMP, 'low', -100, 150, 1],
  gust: ['windGust', 'wind', SPEED, 'peak', 0, 300, 1],
  rainIn: ['quantitativePrecipitation', 'rain', DEPTH, 'sum', 0, 100, 2],
  snowIn: ['snowfallAmount', 'snow', DEPTH, 'sum', 0, 200, 2],
  iceIn: ['iceAccumulation', 'snow', DEPTH, 'sum', 0, 20, 2],
};

// '2026-12-30T18:00:00+00:00/P1DT3H' -> [start, end] in seconds, or null
export function parseInterval(value) {
  const [from, length, extra] = typeof value === 'string' ? value.split('/') : [];
  const start = Date.parse(from) / 1000;
  if (!Number.isFinite(start) || !length || extra !== undefined) return null;
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(length);
  const end = m ? start + (+m[1] || 0) * DAY + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 : Date.parse(length) / 1000;
  return end > start ? [start, end] : null;
}

export const localDate = (seconds, timeZone) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(seconds * 1000);

// Today, tomorrow and their exact boundaries in the place's time zone (days can be 23 or 25 hours).
export function localDays(now, timeZone) {
  const clock = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  const offset = t => {
    const p = Object.fromEntries(clock.formatToParts(t * 1000).map(x => [x.type, +x.value]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) / 1000 - t;
  };
  const [y, m, d] = localDate(now, timeZone).split('-').map(Number);
  const midnight = n => { const utc = Date.UTC(y, m - 1, d + n) / 1000; return utc - offset(utc - offset(utc)); };
  return [0, 1].map(n => ({ date: new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10), start: midnight(n), end: midnight(n + 1) }));
}

function series(layer, units) {
  const convert = layer && Object.hasOwn(units, layer.uom) ? units[layer.uom] : null;
  if (!convert || !Array.isArray(layer.values)) return null;
  const out = [];
  for (const item of layer.values) {
    const span = parseInterval(item?.validTime);
    if (!span) return null;
    out.push({ start: span[0], end: span[1], value: Number.isFinite(item.value) ? convert(item.value) : null });
  }
  return out.sort((a, b) => a.start - b.start);
}

// True when values run without a gap from `from` to `to`.
function covers(items, from, to) {
  let cursor = from;
  for (const i of items) if (i.value !== null && i.start <= cursor && i.end > cursor) cursor = i.end;
  return cursor >= to;
}

export function normalizeGrid(json, { timeZone, now }) {
  const p = json?.properties;
  const issuedAt = Math.floor(Date.parse(p?.updateTime) / 1000);
  if (!Number.isFinite(issuedAt)) throw new ProviderError('malformed');
  if (now - issuedAt > MAX_GRID_AGE) throw new ProviderError('stale_source');
  const readings = [], missing = [], days = localDays(now, timeZone);
  for (const [metric, [layer, category, units, method, min, max, decimals]] of Object.entries(METRICS)) {
    const items = series(p[layer], units);
    days.forEach((day, n) => {
      // Amounts count on the day their period starts; an overnight low on the morning it ends.
      const picked = (items ?? []).filter(i => i.value !== null && (
        method === 'low' ? i.end > day.start && i.end <= day.end :
        method === 'peak' ? i.end > Math.max(now, day.start) && i.start < day.end :
        i.start >= day.start && i.start < day.end));
      const whole = method === 'high' || method === 'low' ? picked.length > 0 : covers(items ?? [], Math.max(now, day.start), day.end);
      const values = picked.map(i => i.value);
      const value = method === 'sum' ? values.reduce((a, b) => a + b, 0) : method === 'low' ? Math.min(...values) : Math.max(...values);
      if (whole && values.every(v => v >= min && v <= max) && value >= min && value <= max)
        readings.push({ metric, category, date: day.date, value: Number(value.toFixed(decimals)) });
      // Today's high or low may simply be over already.
      else if (!(n === 0 && (method === 'high' || method === 'low'))) missing.push(`${metric}:${day.date}`);
    });
  }
  if (!readings.length) throw new ProviderError('malformed');
  return { issuedAt, readings, missing };
}

export const fetchForecast = async (client, { gridId, gridX, gridY, timeZone }, now) =>
  normalizeGrid(await client.getJson(`/gridpoints/${gridId}/${gridX},${gridY}`, 2_000_000), { timeZone, now });

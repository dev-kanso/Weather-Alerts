// Location mapping: a place's centre point -> forecast office grid, time zone and alert zones.
import { ProviderError } from './nws-http.js';

// Zone id from a zone URL such as https://api.weather.gov/zones/county/KSC177
function zoneId(url, type) {
  const m = typeof url === 'string' && /\/([A-Z]{2}[CZ]\d{3})$/.exec(url);
  return m && m[1][2] === type ? m[1] : null;
}

export function normalizePoint(json) {
  const p = json?.properties;
  const out = p && {
    county_zone: zoneId(p.county, 'C'),
    forecast_zone: zoneId(p.forecastZone, 'Z'),
    fire_zone: zoneId(p.fireWeatherZone, 'Z'),
    grid_id: /^[A-Z]{3}$/.test(p.gridId) ? p.gridId : null,
    grid_x: Number.isInteger(p.gridX) && p.gridX >= 0 ? p.gridX : null,
    grid_y: Number.isInteger(p.gridY) && p.gridY >= 0 ? p.gridY : null,
    time_zone: validZone(p.timeZone) ? p.timeZone : null,
  };
  // All or nothing: a half-mapped place would silently miss alerts.
  if (!out || Object.values(out).some(v => v === null)) throw new ProviderError('malformed');
  return out;
}

function validZone(tz) {
  if (typeof tz !== 'string' || !tz) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}

const coordinate = n => Number(n.toFixed(4)); // NWS accepts at most four decimals
export const fetchPoint = async (client, lat, lon) =>
  normalizePoint(await client.getJson(`/points/${coordinate(lat)},${coordinate(lon)}`, 100_000));

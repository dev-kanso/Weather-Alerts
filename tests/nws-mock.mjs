// Invented NWS responses in the documented shape. Not recorded from the real service.
export const iso = s => new Date(s * 1000).toISOString().replace('.000Z', '+00:00');

export const point = (over = {}) => ({ properties: {
  gridId: 'MTR', gridX: 90, gridY: 105, timeZone: 'America/Los_Angeles',
  county: 'https://api.weather.gov/zones/county/CAC001',
  forecastZone: 'https://api.weather.gov/zones/forecast/CAZ508',
  fireWeatherZone: 'https://api.weather.gov/zones/fire/CAZ515', ...over,
} });

export const alert = (now, zones, over = {}) => ({ geometry: null, properties: {
  id: 'urn:oid:test.1', event: 'Flood Warning', senderName: 'NWS Test Office', status: 'Actual', messageType: 'Alert',
  sent: iso(now - 600), expires: iso(now + 6 * 3600), ends: null, severity: 'Severe', urgency: 'Expected', certainty: 'Likely',
  headline: 'Test headline', description: 'Test description', instruction: 'Test instruction', areaDesc: 'Test area',
  geocode: { UGC: zones }, references: [], parameters: {}, ...over,
} });
export const collection = (...features) => ({ type: 'FeatureCollection', features });

// Six-hour periods starting two days back, so any time zone is covered.
export function grid(now, over = {}, values = {}) {
  const from = now - (now % 21600) - 2 * 86400;
  const layer = (uom, v, hours = 6) => ({ uom, values: Array.from({ length: 144 / hours * 6 / 6 }, (_, i) =>
    ({ validTime: `${iso(from + i * hours * 3600)}/PT${hours}H`, value: v })) });
  return { properties: {
    updateTime: iso(now - 1800),
    maxTemperature: layer('wmoUnit:degC', values.maxT ?? 40), minTemperature: layer('wmoUnit:degC', values.minT ?? -10),
    windGust: layer('wmoUnit:km_h-1', values.gust ?? 80.4672), quantitativePrecipitation: layer('wmoUnit:mm', values.rain ?? 6.35),
    snowfallAmount: layer('wmoUnit:mm', values.snow ?? 0), iceAccumulation: layer('wmoUnit:mm', values.ice ?? 0), ...over,
  } };
}

// A fetch() stand-in. Handlers return a body, a Response, or throw.
export function mockNws(clock) {
  const mock = {
    calls: [],
    points: () => point(), alerts: () => collection(), grid: () => grid(clock.t),
    fetch: async (url, init) => {
      const u = new URL(url);
      mock.calls.push({ url: u, headers: init.headers });
      const kind = u.pathname.split('/')[1];
      const out = await (kind === 'points' ? mock.points(u) : kind === 'alerts' ? mock.alerts(u, init) : mock.grid(u));
      return out instanceof Response ? out : new Response(JSON.stringify(out), { status: 200 });
    },
    count: kind => mock.calls.filter(c => c.url.pathname.startsWith(`/${kind}`)).length,
  };
  return mock;
}

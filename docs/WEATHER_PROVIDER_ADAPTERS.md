# Weather Provider Adapters (Stage 4)
One provider: the National Weather Service (NWS), `https://api.weather.gov`. **Proposed, not approved** (decision 3).
**No real NWS response has been seen by this code.** All tests use invented responses.

## Code
`backend/src/providers/`: `nws-http.js` (the only network code), `nws-points.js`, `nws-alerts.js`, `nws-forecast.js`.
Another provider means new adapters returning the same structures; `monitor.js` currently imports the NWS ones directly.

## Endpoints
| Request | Used for | Accepted size |
|---|---|---|
| `GET /points/{lat},{lon}` (4 decimals at most) | Grid cell, time zone, county, forecast and fire zones | 100 KB |
| `GET /alerts/active?status=actual&zone=A,B,...` (40 zones at most) | Official alerts | 3 MB |
| `GET /gridpoints/{office}/{x},{y}` | Raw forecast grid | 2 MB |

Observations are **not** retrieved: no alert rule or screen in the requirements uses them.
URLs are built from validated values; URLs inside responses are never followed. A redirect away from `api.weather.gov` is rejected.

## Sources checked, 2026-12-30
| Source | Supports |
|---|---|
| https://weather.gov/documentation/services-web-api (official, stored copy) | Free use; User-Agent with contact; unpublished rate limit, retry usually after about 5 s; grid mapping can change; `/alerts/active` |
| https://github.com/weather-gov/api/blob/master/gridpoints.md (official) | Layer names, ISO 8601 intervals, merged equal values, `null` values |
| https://www.weather.gov/media/documentation/docs/NWS_Geolocation.pdf (official, stored copy) | County and zone alerts; polygons; fire zones |
| https://github.com/api-evangelist/national-weather-service (**third-party copy** of the OpenAPI file) | Comma-separated `zone` and `status` parameters; alert fields |

Not confirmed: unit codes (`wmoUnit:degC`, `km_h-1`, `mm` assumed), real response sizes, how `/alerts/active` treats an unknown zone, and whether it accepts fire zone codes in every state.

## Internal format
Times are Unix seconds UTC. Forecast dates are local `YYYY-MM-DD`.

**Official alert** (`official_alerts`, zones in `alert_zones`): `id, event_key, event, issuer, headline, body, instruction, area, severity, urgency, certainty, message_type, vtec, refs, geometry, source_url, issued_at, onset_at, ends_at, expires_at`.
NWS wording is unchanged. Description and instruction over 8,000 characters are cut with a visible note; polygons over 20,000 characters are not kept.
`event_key` is the VTEC office, phenomenon, significance and number, else the id. **Numbers restart each year; Stage 5 must allow for that.**

**Forecast reading** (`forecast_events`): `place_id, category, metric, date, value, provider, issued_at, fetched_at`.

| metric | NWS layer | Unit | Daily value |
|---|---|---|---|
| maxT | maxTemperature | °F | highest of periods starting that day |
| minT | minTemperature | °F | lowest of periods **ending** that day (the overnight low that morning) |
| gust | windGust | mph | highest of periods touching the rest of the day |
| rainIn | quantitativePrecipitation | in | sum of periods starting that day |
| snowIn | snowfallAmount | in | same |
| iceIn | iceAccumulation | in | same |

Days are today and tomorrow in the place's time zone. For gust and totals, the data must run without a gap to the end of the day, otherwise the value is listed as missing. It is never filled with zero. Today's high and low may be absent once over. Today's totals reflect what the grid still lists, so may not include rain already fallen.

## Location and zone matching
- A county query also returns alerts for other zones in that county, so alerts are linked **only by their own zone list** (`geocode.UGC`).
- County warnings (tornado, flash flood and others) match through the county code. Their polygons are stored but not yet used, so a warning elsewhere in the county is shown. Stage 5 decides.
- Fire zone numbers overlap public forecast zone numbers. "Red Flag Warning" and "Fire Weather Watch" count only through the fire zone; other events only through county or forecast zone. Check the two names against NWS in Stage 5.
- Marine zones are not mapped.

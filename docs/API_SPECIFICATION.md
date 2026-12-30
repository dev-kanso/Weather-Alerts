# API Specification (Stage 3)
JSON over HTTPS. All responses are `Cache-Control: no-store`. Bodies are limited to 4 KB, must be `application/json`, and must contain **exactly** the listed fields.

**Auth:** `Authorization: Bearer <token>`. No ids in URLs; the token alone selects the record.

| Method and path | Auth | Request | Success |
|---|---|---|---|
| GET /api/health | No | | 200 or 503 `{ok, serverTime, database, monitoring, checks}` (MONITORING_AND_HEALTH_CHECKS.md) |
| GET /api/availability | No | | 200 `{registrationOpen, pilotFull, vapidPublicKey}` |
| POST /api/push/test | Yes | | 202 `{status:"accepted"}` |
| POST /api/push/pending | Yes | | 200 `{items:[{id,type,title,body}], test}` |
| POST /api/subscription | No | `{endpoint, placeId, prefs}` | 201 `{token, status:"pending"}`. The token is shown once |
| POST /api/subscription/activate | Yes | | 200 `{status:"active"}`. **Development only** |
| GET /api/subscription | Yes | | 200 `{status, place:{id,name,state,kind}, prefs, createdAt}` |
| PUT /api/subscription/preferences | Yes | `{prefs}` | 200, as GET |
| PUT /api/subscription/location | Yes | `{placeId}` | 200, as GET |
| PUT /api/subscription/endpoint | Yes | `{endpoint}` | 204 |
| DELETE /api/subscription | Yes | | 204 |
| GET /api/history | Yes | | 200 `{items:[{id,type,title,body,source,placeName,sentAt}]}`, newest first, 30 days, max 200 |
| GET /api/status | Yes | | 200, fields in SCHEDULED_MONITORING.md |

Empty lists say nothing about the weather unless the matching state is `current`. `forecast` holds raw readings; applying limits is Stage 5.

**placeId:** `p:<7-digit place GEOID>` or `z:<5-digit ZCTA>`, and it must exist in `places`.

**prefs:** all fields required. Booleans `advisories, heat, cold, rain, wind, storm, snow, other` (at least one of the last seven true) and `maxTOn, minTOn, rainInOn, gustOn, snowInOn, iceInOn`. Numbers `maxT` 80-130, `minT` -60-50, `rainIn` 0.5-10 (0.1), `gust` 25-100, `snowIn` 0.5-36 (0.5), `iceIn` 0.01-2 (0.01).

**endpoint:** HTTPS, at most 1000 characters, default port, no credentials, on `fcm.googleapis.com`, `updates.push.services.mozilla.com`, `*.push.apple.com` or `*.notify.windows.com`.

## Errors
`{"error":{"code","message","fields?"}}`

| Status | Codes |
|---|---|
| 400 | invalid_json, invalid_body, invalid_preferences, invalid_place, unknown_place, invalid_endpoint |
| 401 / 403 | unauthorized / forbidden_origin |
| 404 / 405 | not_found / method_not_allowed |
| 409 / 413 / 415 / 429 | pilot_full / body_too_large / unsupported_media_type / rate_limited |
| 503 | registration_closed, activation_unavailable, busy, unavailable |

## Limits (per hour)
5 sign-ups per network address, 200 sign-ups in total, 30 bad tokens per address, 60 changes per subscription. Deleting is never limited. At most 100 active and 100 pending records.

## CORS
Same origin, plus the one origin in `WEB_ORIGIN`. No cookies are used.

## Configuration
| Name | Meaning | Default |
|---|---|---|
| DATA_KEY (secret) | 32 random bytes, base64 | Required; API returns 503 without it |
| REGISTRATION_OPEN | "1" accepts sign-ups | Closed |
| ALLOW_SIMULATED_ACTIVATION | "1" allows activation without a test push. Never set in production | Off |
| WEB_ORIGIN | Separate site origin | Empty |

A separately hosted site also needs `api` set in `web/config.js` and a `connect-src` entry in both CSP declarations.

## Stage 8 changes
- `PUT /api/subscription/endpoint` returns 409 `not_active` for a record that is not yet activated.
- `GET /api/status` also returns `forecastAlerts`: the caller's open forecast alerts for their current place, as `{title, reason, date}`.

## Stage 10 changes
- `GET /api/status` also returns `evaluationState` (`current`/`stale`/`unknown`) and `evaluatedAt`. An empty `forecastAlerts` means "none" only when both `forecastState` and `evaluationState` are `current`.

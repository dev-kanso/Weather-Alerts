# Push operations
## Lifecycle
pending (24 h) → test push accepted → active → deleted by the user, or on 404/410. A changed browser address is saved by the service worker or on the next visit (`PUT /api/subscription/endpoint`). Removing permission alone does not tell the server.

## Delivery
- Runs at the end of each monitor run, so it needs `MONITORING_ENABLED` and `PUSH_ENABLED` both `1`.
- Up to 5 devices per run, official alerts first; one push per device covers all its waiting alerts.
- Eligibility (still active, place, preferences, not ended) is checked when queued and again before each send.
- One row per `event_id#revision`, so a change is not queued twice. A crash between sending and recording can repeat a push; the device does not show fetched items again.
- Changes or queued messages older than 1 hour are dropped.

| Push service answer | Action |
|---|---|
| 200, 201, 202 | sent; appears in History |
| 404, 410 | delete the subscription and its data |
| 429 | retry with backoff; stop this run |
| 5xx, network error | retry after 1, 2, 4, 8 min; `failed` after 5 attempts |
| other (400, 401, 403, 413) | keep the subscription, retry as above; check VAPID settings |

`delivery_attempts` records time, kind, outcome and status code, never endpoints or message text. Kept 30 days.

## Test notifications
`POST /api/push/test` sends only to the caller's own subscription, 5 per hour, titled "TEST: not a weather alert". No route sends to everyone.

## Pause
Set `PUSH_ENABLED=0`.

## Known limits
- **Capacity:** 5 per minute means about 20 minutes to reach 100 subscribers in one event. Too slow for warnings; raising it needs a real test of D1 query, subrequest and CPU limits (R1, R3).
- The device needs network access after the push; otherwise it shows a generic "open to check" notice.
- History lists what the push service accepted, not what the device displayed.

# Failure Handling (Stage 4)
Rule: a failure never deletes or ends stored data. It only leaves check times old, and old data is labelled.

| Event | Recorded as | Effect and retry |
|---|---|---|
| Timeout (10 s), network error | `timeout`, `network` | Data kept; retried with backoff |
| HTTP 5xx, 404, other | `server_error`, `not_found`, `http_error` | Same. `/points` 404: retry in 24 h |
| 429 | `rate_limited` | **All requests pause** for Retry-After (max 1 h), else 60 s doubling to 15 min |
| 403 | `blocked` | Same, at least 15 min. Check the contact setting |
| Not JSON, wrong shape, too large | `invalid_json`, `malformed`, `too_large` | Nothing stored from it |
| One alert unreadable | `malformed` | Readable alerts stored; no alert ended; those zones not marked checked |
| Grid older than 12 h | `stale_source` | Not used |
| Some forecast values unavailable | outcome `partial`, `forecastMissing` | Available values stored; not counted as a complete check |
| Database write fails | run error | Check times are not advanced |
| Run killed | nothing | Lock expires after 90 s |

Backoff: alerts 60 to 300 s, only when no request succeeded; mapping up to 1 h; forecasts up to 1 h.
An alert leaves the list only when a complete check of its zone no longer lists it, or its end (else expiry) time passes. Cancel messages are stored but not shown.
Test and exercise messages are ignored.

## Where to look
`locations.point_error`, `feed_status`, `monitor_state.data` (last error, pause), and one log line per run with counts and codes only. No place, zone, coordinate, URL or subscriber appears in logs. Worker logs are turned off in wrangler.toml, so in production that line is not kept unless the owner enables them.

## Not covered
- **Nobody is told if monitoring stops.** The page would show stale status, but no owner alert exists. The GitHub Actions idea (R12) is unverified and not built.
- One zone code rejected by NWS would fail its whole group of 40 until the weekly mapping refresh, or indefinitely if NWS keeps returning it. Those zones show as stale.
- One permanently unreadable alert keeps its zones stale while it is active.
- A forecast that lacks a layer for some area stays `partial` there.
- The page does not yet display any of these states (see PROJECT_STATUS.md).

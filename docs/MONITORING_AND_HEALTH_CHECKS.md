# Monitoring and health checks

Status 2026-12-30: **nothing is deployed, so nothing is being monitored.** "Implemented" below means the code exists and passed local tests. It has not run on Cloudflare.

## Three kinds of check
| Kind | What | State |
|---|---|---|
| Built-in automation | Monitor cron (every minute), cleanup cron (hourly), retry and backoff, pause on NWS 429/403, removal of subscriptions on push 404/410, stale labels on the dashboard | Implemented |
| On-demand diagnostics | `GET /api/health`, `scripts/check_health.py`, `scripts/diagnose.py` | Implemented; the owner runs them |
| Unattended outside check | `docs/examples/health-check.github-workflow.yml` | **Example only, not active.** Needs owner approval |

Cloudflare's own checks cannot report that the whole Worker is down. Until an outside check is approved, **nobody is told when something breaks**; you find out by looking.

## Health endpoint
    python3 scripts/check_health.py https://SITE --expect-monitoring

No sign-in. Returns 200 when healthy and 503 when not. It reports states and ages only, no counts or subscriber data, and reads one database row.

| Field | Healthy | Meaning of anything else |
|---|---|---|
| `database` | `ok` | `error`: D1 unreachable, over a daily limit, or migration 0005 missing |
| `monitoring` | `on` (`off` is accepted unless `--expect-monitoring`) | `misconfigured`: enabled with no usable NWS_CONTACT |
| `checks.monitorRun` | `ok` (finished within 5 min) | `stale`/`never`: cron missing, run failing or killed |
| `checks.officialAlerts` | `ok` or `idle` (no subscribers) | `stale`: at least one needed zone not checked for 5 min |
| `checks.evaluation` | `ok` | Alerts may be fetched but **not being turned into notifications** |
| `checks.forecasts` | `ok`, `degraded`, `idle` | `failing`: no place has a forecast under 3 h old |
| `checks.nwsPaused` | `false` | NWS asked us to slow down or blocked us (does not fail by itself) |
| `checks.cleanup` | `ok` (within 2 h) | `stale` fails: retention promises are at risk. `never` is noted, not failed |
| `checks.push` | `configured` or `off` | `misconfigured`: VAPID values are wrong |

A missing or wrong `DATA_KEY` gives a plain 503 with no report. Right after the first sign-up in a new place, expect a failure for a few minutes. **Check again after 5 minutes before acting.**

`ok` does not prove notifications reach devices: rejected pushes show only in `diagnose.py`.

## Database report
    python3 scripts/diagnose.py --env production

Read-only. Integrity, retention, deletion and delivery counts; exit 1 if a must-be-zero check fails. Needs your Wrangler login. The `--sqlite` mode was tested locally; **the `--env` mode has not been run against Cloudflare.**

## What to watch
| Subject | Automated | By hand |
|---|---|---|
| Application availability | Health check, once an outside check is approved | Open the site |
| Backend API health | `/api/health` | `curl $SITE/api/availability` |
| Database availability | `database` field | Cloudflare dashboard, D1 |
| Scheduled monitoring | `monitorRun`, `evaluation` | `diagnose.py`, "monitor" line |
| Weather data freshness | `officialAlerts`, `forecasts`; dashboard labels | Compare the dashboard with weather.gov |
| Provider failures | Backoff and pause are automatic; `nwsPaused` | "monitor" last_error, "forecast feed", "place mapping errors" |
| Alert processing | `evaluation` | "largest tables", a test subscription of your own |
| Notification delivery | Retries (5 attempts) | "deliveries, last 24 h", "notification queue"; "Send a test notification" |
| Expired subscriptions | Removed on 404/410 | "subscriptions" counts. A dead address is found only at the next send |
| Resource consumption | None | Cloudflare dashboard (see OPERATIONS_GUIDE.md, thresholds) |

## Error codes (`last_error`, forecast `error`)
`timeout`, `network`, `server_error`: NWS or the path to it. `rate_limited`, `blocked`: see the NWS incident. `malformed`, `invalid_json`, `too_large`: NWS returned something unexpected, so check for a format change. `not_found`: a place NWS cannot map. `stale_source`: NWS grid over 12 h old.

## Logs
Worker logs are **off** (`observability.enabled = false`), so past errors are not kept. `wrangler tail` shows live events, including IP addresses: do not save or share its output. Turning logs on would change the privacy position and needs your decision.

# Scheduled Monitoring (Stage 4)
`backend/src/monitor.js`, run by the Worker `scheduled` handler. **Nothing is running anywhere.**

## Switches
| Variable | Meaning | Value in wrangler.toml |
|---|---|---|
| MONITORING_ENABLED | "1" allows real NWS requests | "0" |
| NWS_CONTACT | Email or https address for the User-Agent | empty |

Both are needed, or no request is made. Cron: `* * * * *` (monitor), `17 * * * *` (cleanup).

## One run
1. Take the lock (one database row, 90 s lease). If held, stop.
2. **Alerts** for the zones of places with active subscribers, each zone once, 40 per request.
3. **Mapping** for up to 2 places not yet mapped, or mapped over 7 days ago.
4. **Forecasts** for up to 2 grid cells that are due. Places in one cell share the request.
5. Release the lock. No new request starts after 30 s or a rate limit.

## Intervals
| Data | Refresh | Shown as stale after |
|---|---|---|
| Alerts | every run (1 min), never under 30 s | 5 min |
| Forecast | 60 min; 30 min after a partial result | 3 h |
| Zone and grid mapping | 7 days | (old mapping is kept) |

A new sign-up needs a run to map the place and another to check its alerts. Until then status is `unknown`.

## Status returned by GET /api/status
`monitoring` (`not_started`/`on`), `alertsState` (`current`/`stale`/`unknown`), `alertsCheckedAt` (oldest of the place's three zones), `forecastState` (also `partial`), `forecastCheckedAt` (last complete), `forecastDataAt`, `forecastError`, `forecastMissing`, `official`, `forecast`.
**An empty `official` list means "no alerts" only when `alertsState` is `current`.** Each forecast reading has its own `fetchedAt`; readings older than 3 h must not be used.

## Limits (Cloudflare Free)
| Limit | Measured or estimated at 100 places |
|---|---|
| 50 D1 queries per run | **Measured in test: at most 14** |
| 50 subrequests per run | **Measured in test: at most 12** |
| 100,000 rows written per day | Estimate: 36,000 to 70,000 |
| 5,000,000 rows read per day | Estimate: about 1,000,000 |
| 10 ms CPU per run | **Not established. At risk, see below** |

Forecast capacity is 120 grid cells an hour. With 100 cells that all return partial results, refreshes slip to about 50 min.

Official status is kept per zone in a single row. A status row per place per minute would be 144,000 writes a day at 100 places, over the limit.

## CPU risk (R1)
`node scripts/measure-cpu.mjs`, synthetic data, Node 22 in a one-core sandbox, three repeats:

| Case | First call in a new process | Later calls |
|---|---|---|
| Forecast grid, 9 to 114 KB | 11 to 12 ms | 0.5 to 0.8 ms |
| 200 alerts, 487 KB | about 1.5 ms | about 1 ms |

The first forecast call is slow whatever the size. A single first time zone calculation (`Intl`) alone measured 9.8 ms. If Workers behaves similarly, a cold run could be terminated, and `GET /api/status` uses the same function.
**This is not a Workers measurement**; it does not show the design fails. It must be measured on a real Free account, with real payloads, before launch. If it fails, one option is to replace `Intl` with a small table of US time zone rules. Not done: no evidence yet that it is needed.
A terminated run stores no new check times, so status turns stale rather than showing "no alerts". Repeated termination would mean no monitoring at all. A killed run holds the lock for up to 90 s.

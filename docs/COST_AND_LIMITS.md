# Cost and Limits (checked 2026-12-29)

Target cost: **$0**. No free tier here is unlimited or guaranteed to stay as it is. Labels as in PROVIDER_RESEARCH.md.

## Cloudflare Free plan
| Item | Limit | If exceeded |
|---|---|---|
| Worker requests | 100,000/day, reset 00:00 UTC [Os] | Error 1027 [3P] |
| CPU per request **and per cron run** | **10 ms** [Os] | Invocation terminated (error 1102) [Os] |
| Subrequests | 50 per invocation [Os] | Further fetches fail [3P] |
| Cron Triggers | 5 per account [Os]; fastest is once a minute, UTC [3P] | Deploy of extra trigger fails [3P] |
| Static asset requests | Free, unlimited [3P] | n/a |
| Static files | 20,000, 25 MiB each [3P] | Deploy fails [3P] |
| Pages builds (if used) | 500/month [3P] | Builds refused [3P] |
| D1 rows read / written | 5M / 100k per day [Os] | Queries error until 00:00 UTC [Os] |
| D1 storage | 500 MB per database, 5 GB total, 10 databases [3P] | Writes fail [3P] |
| D1 queries per invocation | 50 documented; one test saw more [3P] | Treat 50 as the limit |
| D1 Time Travel | 7 days [3P] | Older states unrecoverable |
| Logs | about 7 days, daily ingestion cap [3P] | Ingestion stops |

Waiting on network calls does not count as CPU time [Os]. Paid plan is a $5/month minimum [3P] and is **out of scope**. Staying on Free with no payment method means limits cause failures, not bills [3P]; confirm at account setup.

## Other services
| Service | Limit | If exceeded |
|---|---|---|
| NWS alerts | 30 s minimum recommended interval; rate limit unpublished [O] | Temporary block; possible ban for continued abuse |
| Open-Meteo (not in v1) | 10k/day, 300k/month [3P] | 429 |
| MET Norway (not in v1) | 20 req/s per application [Os] | Throttle or block |
| Pirate Weather (not in v1) | 10k/month [Os] | Unconfirmed |
| GitHub Pages (not used) | 100 GB/month soft [Os] | GitHub may limit or contact you |

## Capacity: the real constraint
These are **estimates, not measurements**.

- A standard Web Push message needs per-recipient encryption. Within 10 ms CPU, one run may manage only a few sends. At 5/minute, 100 subscribers in one storm would take 20 minutes.
- **Proposed:** send a push with no payload (no encryption; reuse one VAPID signature per push service), and have the service worker fetch the alert text. The 50-subrequest cap then allows about 40-45 sends per minute: 100 subscribers in about 3 minutes, 500 in about 12.
- Cost of this design: one extra API request per delivery, and a generic fallback message if the fetch fails.
- **Pilot cap: 100 subscribers**, raised only after load tests.

## Daily budget at 100 subscribers (estimate)
| Use | Volume | Share of limit |
|---|---|---|
| Cron runs | 1,440 | 1.4% of requests |
| Page/API/content fetches | under 5,000 | under 5% |
| D1 writes (status, state, history) | under 10,000 | under 10% |
| D1 reads (indexed) | under 1M | under 20% |
| NWS calls | about 1 alert call/minute plus about 100 forecasts/hour | within etiquette |

## Unproven, must be tested first (Stage 1 gate)
1. Fetching and parsing NWS alert and hourly-forecast JSON inside 10 ms CPU, during a large event.
2. Sends per run with payload-less push.
3. Filtering alerts by a list of zones in one request.

If test 1 fails, the all-Cloudflare design is not viable as described and must be revisited.

## Possible costs to avoid
Custom domain (not needed), email (needs domain), SMS, Workers Paid.

## Stage 9 re-check (2026-12-30)
No limit change found since the Stage 0 check of 2026-12-29. Search excerpts and some pages, not a full terms review.

| Item | Finding |
|---|---|
| Workers Free | 100,000 requests/day, 10 ms CPU per request and per cron run, 50 subrequests, 5 cron triggers per account; 20,000 asset files of 25 MiB (official docs) |
| D1 Free | 500 MB per database, 10 databases, 50 queries per invocation, Time Travel 7 days (official limits page) |
| D1 daily limits | 5M rows read, 100k written. Hard failure since 2026-09-01 (official changelog) |
| Pages | Not used (decision 2) |
| NWS | Still free for any purpose; User-Agent required, to be replaced by an API key at an unstated date; rate limit unpublished (official page) |
| Web Push | Apple: iOS 16.4+ Home Screen apps, no developer programme needed, tokens not to be refreshed more than hourly (official page). Other push services' terms not reviewed |
| Email | Not implemented |

**Viability at $0:** not disproved, not proven. CPU is the risk: a first forecast parse took 16-31 ms in Node on the
Stage 9 machine (limit 10 ms; Node is not Workers). If the preview test fails, the $0 options are: evaluate only changed
data in smaller batches, lower the pilot cap, use a smaller NWS forecast product (loses some values), or move the monitor
to a computer you already own (less reliable). Workers Paid (from $5/month) breaks the constraint.

## Stage 10 re-check (2026-12-30)
Search results and excerpts of Cloudflare documentation: Workers Free 100,000 requests/day (error 1027 beyond), 10 ms CPU, 5 cron triggers; D1 Free 500 MB per database, 50 queries per invocation, Time Travel 7 days, errors at daily limits until 00:00 UTC. New: Worker versions older than 30 days may be deleted, except the 100 most recent. NWS still uses a User-Agent and says API keys will come later. No change to the $0 plan; CPU remains unproven. Operating thresholds: OPERATIONS_GUIDE.md.

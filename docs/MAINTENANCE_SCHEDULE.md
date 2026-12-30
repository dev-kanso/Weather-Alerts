# Maintenance schedule

Applies after deployment. Times are rough estimates for one person.

## Automatic (implemented, runs only once deployed)
| When | What |
|---|---|
| Every minute | Alerts, forecasts, evaluation, sending, expired-subscription removal |
| Hourly | Retention cleanup |
| Every 3 hours | Outside health check: **only if you approve and activate the example workflow** |

Without the workflow, do the health check by hand daily.

## By you
| How often | Task | About |
|---|---|---|
| Daily, first 2 weeks | `check_health.py`; Cloudflare CPU, errors, D1 usage; `diagnose.py` | 10 min |
| Daily afterwards | Read any failure email; otherwise nothing (no workflow: run `check_health.py`) | 1 min |
| Weekly | `check_health.py`, `diagnose.py`, usage against thresholds, send yourself a test, glance at provider email | 10 min |
| Monthly | Compare one dashboard with weather.gov; delete-my-data check on your test device; confirm the workflow is still enabled | 20 min |
| Quarterly | Security review: access, two-factor, tokens, Wrangler and Node versions, advisories | 45 min |
| Quarterly | Provider revalidation (below) | 30 min |
| Every 6 months | Restore drill on preview; review these documents and the privacy text against what the code stores | 1 h |
| Yearly | New Census Gazetteer files; rebuild and re-seed (preview and production on different days) | 1-2 h |
| Before April 2027 | Move off Node 22 | 1 h |

**During severe weather**, check health more often: that is when load is highest and failure matters most.

## Provider revalidation
Record the date and result in COST_AND_LIMITS.md.
- Cloudflare: Workers and D1 Free limits, CPU limit, cron count, Time Travel window, terms for a public service.
- NWS: terms, User-Agent rule, **API key announcement**, service change notices.
- Browsers and push services: Web Push changes, especially Apple.
- GitHub (if the workflow is used): schedule limits and minutes. Public repositories have schedules disabled after 60 days without activity, and runs can be delayed or dropped.
- Census: file format and vintage.

If a change means $0 operation or permitted use no longer holds, pause and decide before doing anything else.

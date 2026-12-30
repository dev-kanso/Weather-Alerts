# Architecture (proposed, not yet approved)

## Overview
```mermaid
flowchart LR
  U[Phone or browser] -->|loads| W[Static site<br/>Workers static assets]
  U -->|settings, fetch alert text| A[API Worker]
  M[Monitor Worker<br/>cron, every minute] --> N[NWS API]
  A --> D[(D1)]
  M --> D
  M -->|payload-less push| P[Google / Mozilla / Apple push]
  P --> U
```
The phone never polls weather. It wakes on a push, or when the user opens the site.

Stage 4 built the monitor inside the one Worker, and it (not the API) does the `/points` mapping: see SCHEDULED_MONITORING.md and decisions 34-42.

## Components
- **Web:** plain HTML/CSS/JS, no third-party scripts or fonts. Manifest and service worker. Per-state place files loaded on demand.
- **API Worker:** subscribe, change settings, history, status, delete. Also fills each new location's grid and zones from `/points`.
- **Monitor Worker:** alerts, forecasts, rule matching, send queue.
- **D1:** subscriptions, locations (shared between subscribers in the same place), rules, alert state, notification history, feed status.
- **GitHub:** source and review. No secrets in the repository.

Web and API are separate deployments, so the API allows only the web origin (CORS).

## Provider interface (replaceable)
- `AlertSource.fetchActive(zones)` returns normalized **OfficialAlert** records: issuer, original event name, severity, urgency, certainty, times, message type, identifiers, source link.
- `ForecastSource.fetch(location)` returns normalized **ForecastPoint** records with provider and issue time.

The two are separate types and tables. A forecast rule can never create an OfficialAlert.

| | Official | Forecast-derived |
|---|---|---|
| Title | "NWS: Flood Warning" (original wording) | "Forecast: heat above your 100°F limit" |
| Source line | Issuing office and link | "Prediction from NWS forecast, issued [time]" |

## Monitoring cycle
1. Every minute: fetch active alerts for subscribed zones.
2. Match by county and forecast zone; use the alert polygon when present. Location is a city or ZIP centre, so tell users that nearby warnings may differ from their exact position.
3. A few locations per run: refresh forecasts so each is checked hourly. Refresh zone mapping weekly.
4. Queue matches, then send, most severe first, continuing across runs.

## Avoiding duplicates
- Unique key (subscriber, event). Use NWS event identifiers (VTEC) where present, else alert ID and its references.
- Notify on new, upgraded or cancelled; not on routine re-issues.
- Forecast triggers: once per category per forecast day, with a margin before re-arming.

## Failures must be visible
- Store last successful fetch for each feed and location.
- A failed or partial fetch **keeps** existing alert state. It never clears alerts.
- Alerts older than 5 minutes or forecasts older than 3 hours show **"Status unknown: check official sources"**, never "No alerts". The browser judges age from the timestamp.
- Send failures: retry with a limit; delete subscriptions on 404/410; drop messages for expired alerts.
- A dead monitor cannot report itself. Proposed: a scheduled GitHub Actions check of `/status` that emails the owner (scheduling is best-effort and limits were not verified).
- Hitting a Cloudflare daily limit stops the service until 00:00 UTC. The site should say so.

## Fallbacks
- No second alert source in v1. IPAWS is a future option.
- MET Norway is the forecast fallback candidate, not built until approved.

## Choose the web address once
Push subscriptions are tied to the site's origin. Changing from a free `workers.dev` address later means every user must subscribe again.

## Alternatives considered (5 = best)
| Option | Reliability | Cost | Ease | Upkeep | Privacy | Longevity | Note |
|---|---|---|---|---|---|---|---|
| **A. All Cloudflare + NWS** | 3 | 5 | 4 | 4 | 4 | 3 | Recommended; tight CPU limit |
| B. GitHub Pages + Cloudflare backend | 3 | 5 | 3 | 3 | 4 | 3 | Two vendors, no gain |
| C. GitHub Actions as the monitor | 1 | 5 | 4 | 3 | 3 | 2 | Best-effort schedule [U]; unsuitable for warnings |
| D. Cloudflare Paid | 4 | 1 | 4 | 4 | 4 | 4 | Breaks the no-paid rule |

Scores are judgement, not measurement. Priority used: reliability, then cost, privacy, longevity, upkeep, ease.

# Final project audit (Stage 10, 2026-12-30)

## Verdict
**Development of the planned stages is complete. The application is NOT production-ready and has not been deployed or activated.** It has never run on Cloudflare, read a real NWS response or sent to a real push service. Two acceptance criteria are not met (Q6, Q7) and release testing on real devices has not happened.

## Evidence used
Run for this audit on local copies (Node 22.24, SQLite, mocked NWS and push, Chromium): Node tests 88/88 (80 before Stage 10), browser smoke 27/27, integration 21/21, dashboard 13/13, `check_deploy.py` (structure) OK. CPU script: first forecast parse 11.6-12.0 ms in Node against a 10 ms Workers limit. Not rerun: local workerd/D1, Wrangler dry-run (Wrangler not available in this session), axe accessibility scan.

## Stage 1 acceptance criteria
Key: **Local** = shown by a local test or code reading; **Partial**; **No** = not met; **Untested**.

| ID | Result | Note |
|---|---|---|
| V1-V3 | Local | Browser tests; no real iPhone |
| L1-L4 | Local | Test fixtures only; real Census data never imported |
| C1, A1-A6 | Local | |
| S1 | Local | |
| S2 | Partial | Code asks permission first; live "denied" path not browser-tested |
| S3 | Partial (differs) | Activates when the push service accepts the test, not when the device fetches it (decision 53) |
| S4, S5 | Local | |
| R1-R3 | Local | Mock push; the source link is in History |
| R4 | Partial | Notice only for an explicit cancel message; an alert that just disappears sends none. Real feed behavior unknown |
| R5-R7 | Local | |
| R8 | Local | Wording differs from the requirements |
| R9, R10 | Local | |
| D1-D4 | Local | Strengthened in Stage 10 |
| H1-H3, T1-T3 | Local | T3 by code reading |
| X1-X3 | Local | |
| X4 | Partial | SQL rehearsed on SQLite; not on Cloudflare |
| Q1 | Untested | Keyboard-only and screen reader |
| Q2 | Partial | Automated scan (Stage 8) and 320 px; not 200% zoom |
| Q3 | Partial | Core files about 12 KB gzipped; real state place files unmeasured |
| Q4, Q5 | Local | |
| Q6 | **No** | CPU at risk; no large-event test |
| Q7 | **No** | 5 devices per minute: about 20 minutes for 100 subscribers, target 5 |
| Q8 | Local | Flags; not exercised on Cloudflare |
| Q9 | Untested | No real device |

The project brief's success definition (a real user receives a timely notification, within verified free limits) is **not demonstrated**.

## Implemented
Sign-up by city or ZIP; categories and thresholds; NWS alert and forecast ingestion; official/forecast separation; lifecycle and de-duplication; payload-less Web Push with retry; dashboard with freshness labels; 30-day history; change settings; delete; retention cleanup; throttles and pilot cap; preview/production configuration. Stage 10 added health check, diagnostics and the operating documents.

## Incomplete or not built
Fast delivery; unattended outage alerting (example only); observations, forecast thunderstorm/flood triggers and polygon matching; forecast events in History only when sent; email, SMS (excluded); approved privacy text, contact and public name.

## Fixed in Stage 10
1. The dashboard could say "No forecast alerts" when forecasts had arrived but had not been compared with the person's limits (for example if evaluation crashed every run).
2. A dashboard left open kept saying "No active NWS alerts" after the data had gone stale.
3. After a VAPID key change, Settings would still say notifications were on.
4. Unshown test-notification markers were never cleaned up.

## Known bugs and limits remaining
| Severity | Item |
|---|---|
| High | CPU limit may make monitoring fail on the Free plan (decision 50) |
| High | Delivery too slow for warnings (decision 55) |
| Medium | Disappearing alerts send no cancellation |
| Medium | Paused or failing notifications are not shown on the dashboard |
| Medium | An error in an early monitor step skips evaluation and sending for that run |
| Medium | About 20 network addresses can fill all pending sign-ups for up to 24 h |
| Low | After changing place or choices, "No forecast alerts" can show until the next run (about 1 minute) |
| Low | One bad zone can keep up to 40 zones stale |
| Low | Activation not under the test-push limit; an address change needs no test push |
| Low | Dead subscriptions count against the cap until a send fails |
| Low | Accessibility: loading not reliably announced, focus lost on Refresh; a stale-data redraw closes opened details |

## Security and privacy risks
The two sign-up and activation items above; `/api/health` is public (states and ages only) and, like other public routes, can be used to spend the request quota; Cloudflare and push-service terms and retention not reviewed; no penetration test; no legal review, including breach-notice duties; restore keeps deleted data up to 7 days; replaced records have no deletion-ledger entry. This audit and the Stage 10 changes had no independent review.

## Verified versus unverified
| Verified locally | Unverified |
|---|---|
| Logic, API, lifecycle, deletion, retention, health states, restore SQL, browser screens | Workers CPU, D1, cron, `_headers` on Cloudflare; real NWS; real push and devices; Census import; load; Time Travel; all Wrangler commands in the Stage 10 documents; the GitHub workflow |

## External configuration still required
Cloudflare account (no payment method); two D1 databases and their ids; DATA_KEY and VAPID keys per environment; NWS_CONTACT; VAPID_SUBJECT; contact and public name on the privacy page; three Census files; a Git repository; optional workflow variable SITE_URL.

## Deployment prerequisites, in order
1. Owner approval of architecture, providers, terms and privacy text.
2. Preview deploy with migrations 0001-0005, everything off.
3. Measure CPU with real NWS data. **Stop if it fails.**
4. Test push on real devices; rehearse restore and rollback; large-event test.
5. Decide delivery speed and outage alerting.
6. Complete PRODUCTION_CHECKLIST.md, then separate approval for production, monitoring, push and registration.

## Outstanding owner decisions
Approve or change DECISIONS.md (nothing there is approved); 39 (overnight lows); 43, 56, 59 (privacy wording); 44 (severity bands); 47 (observations); 50 (CPU); 55 (speed); 58 (dashboard); 64 (banner); 67-71 (Stage 10); contact address; test account; one real NWS check.

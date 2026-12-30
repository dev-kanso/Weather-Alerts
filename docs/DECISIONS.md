# Decisions

Nothing here is **Approved**. Stage 2 was authorized on 2026-12-30; that does not approve these decisions. On 2026-12-30 the owner authorized Stage 1 and said to use the proposed Stage 0 architecture as the working basis for planning. That is not approval of the architecture, providers or licences.

| # | Decision | Reason | Status | Date |
|---|---|---|---|---|
| 1 | Cloudflare Workers (static assets, API, cron monitor) and D1, Free plan | Fewest vendors, $0 | Proposed; working basis; subject to CPU test | 12-29 |
| 2 | GitHub for source only | Pages adds a vendor without benefit | Proposed | 12-29 |
| 3 | NWS for alerts **and** forecasts | Official, US coverage, any-purpose use | Proposed | 12-29 |
| 4 | No Open-Meteo in v1; MET Norway as fallback candidate | Fewer licence conditions | Proposed | 12-29 |
| 5 | Web Push only | Free | Proposed | 12-29 |
| 6 | Email excluded from v1 | Needs a domain (cost) | Proposed | 12-29 |
| 7 | SMS excluded | No zero-cost option found | Proposed | 12-29 |
| 8 | Census Gazetteer data for locations | No runtime geocoder, private | Proposed | 12-29 |
| 9 | Payload-less push | Fits CPU limit | Proposed, to be tested | 12-29 |
| 10 | Pilot cap of 100 subscribers | Untested capacity | Proposed | 12-29 |
| 11 | No accounts; random device token | Minimum data | Proposed | 12-29 |
| 12 | 50 states and DC only | Territories unchecked | Proposed | 12-30 |
| 13 | No registration without push support | No other channel | Proposed | 12-30 |
| 14 | Default categories all on; advisories off; thresholds 100°F, 20°F, 2.0 in rain, 45 mph, 2.0 in snow, 0.10 in ice | Useful with little noise | Proposed | 12-30 |
| 15 | Dashboard shows all official alerts, whatever the notification choices | Safety | Proposed | 12-30 |
| 16 | Forecast alerts: today and tomorrow, once per category per date | Limits repeats | Proposed | 12-30 |
| 17 | Alerts already active at signup are not pushed | Avoids a burst; visible on dashboard | Proposed | 12-30 |
| 18 | Unsubscribe and delete are one action | Least stored data | Proposed | 12-30 |
| 19 | Quiet hours deferred (differs from the data table in the security plan) | Not in brief | Proposed | 12-30 |
| 20 | Token stored in IndexedDB | Service worker needs it | Proposed | 12-30 |
| 21 | Stage order: limit tests are a gate before Stage 3, not part of Stage 1 (differs from the earlier status note) | Stage 1 file is requirements only; Stage 2 uses mock data | Proposed | 12-30 |
| 22 | Frontend in web/, plain scripts, hash routing, no build step | Smallest, no dependencies | Proposed (implemented) | 12-30 |
| 23 | Sample data and preview menus on screen until integration | Never pass mock data off as live | Proposed (implemented) | 12-30 |
| 24 | Stage 3 built before the R1-R4 limit tests (departs from 21) | Owner requested Stage 3; no account exists for real tests | Needs owner acknowledgement | 12-30 |
| 25 | Sign-up and simulated activation are off unless configured | Nothing collected by accident | Proposed (implemented) | 12-30 |
| 26 | Do not collect push encryption keys | Unused by payload-less push; if 9 fails, people must re-subscribe | Proposed (implemented) | 12-30 |
| 27 | Keyed IP hash for throttling, up to about 25 h | Security plan calls for a per-IP limit | Proposed (implemented) | 12-30 |
| 28 | Deletion ledger, 8 days | Re-apply deletions after restore | Proposed (implemented) | 12-30 |
| 29 | Also accept Windows push (Edge) | Desktop browser support | Proposed (implemented) | 12-30 |
| 30 | Static place files split by state and ZIP prefix | No typed input reaches the API before consent | Proposed (implemented) | 12-30 |
| 31 | ZIP state taken from the Census ZCTA-county file | ZCTA file has no state | Proposed (implemented) | 12-30 |
| 32 | Old record replaced only when the new one activates | An unfinished sign-up cannot cut off alerts | Proposed (implemented) | 12-30 |
| 33 | Data notice and privacy draft wording extended for 27 and 28 | Notice must match what is stored | Proposed; wording needs approval | 12-30 |
| 34 | Monitor does the `/points` mapping, not the API (differs from architecture) | Retries easily; sign-up never waits on NWS | Proposed (implemented) | 12-30 |
| 35 | Raw grid is the only forecast request | It holds all six values | Proposed (implemented) | 12-30 |
| 36 | No observations in v1 | No rule or screen uses them | Proposed | 12-30 |
| 37 | Also map the fire weather zone; fire events match only through it | Otherwise Red Flag alerts can be missed or misplaced | Proposed (implemented) | 12-30 |
| 38 | Alert check times per zone in one row (replaces per-place alert status) | Per-place writes would exceed the D1 daily limit | Proposed (implemented) | 12-30 |
| 39 | Overnight low counts on the morning it ends (differs from the "day it starts" rule, which was written for amounts) | Matches when the cold happens | Needs owner decision | 12-30 |
| 40 | Forecast grid over 12 h old is not used | Old data must not pass as current | Proposed (implemented) | 12-30 |
| 41 | Refresh: alerts 1 min, forecast 60 min, mapping 7 days; 2 mappings and 2 grid cells per run | Fits subrequest and query limits | Proposed (implemented) | 12-30 |
| 42 | Monitoring off unless enabled **and** a contact is set | No accidental real requests | Proposed (implemented) | 12-30 |
| 43 | Alert state and change log stored per subscriber; closed events kept 30 days. **The data notice and DATA_RETENTION.md mention only notification history** | Limits and choices differ per person | Needs owner decision (privacy wording) | 12-30 |
| 44 | Forecast "high" severity bands (THRESHOLD_DEFAULTS.md) | No approved bands exist | Needs owner decision | 12-30 |
| 45 | Smallest recorded forecast change (same file) | Avoid routine updates | Proposed | 12-30 |
| 46 | Official severity and categories derived from event name; unmatched goes to "other" | Never drop an alert | Proposed (implemented); name list unverified | 12-30 |
| 47 | Observation evaluation supported but not fed; decision 36 unchanged | Stage 5A asked for it; no approved observation source | Needs owner decision to add a source | 12-30 |
| 48 | Forecast escalation, update and reopening never notify | Keeps decision 16 | Proposed (implemented) | 12-30 |
| 49 | Today's amount and gust events are held, not lowered or resolved, when the remaining forecast shrinks. A genuine downgrade for today is therefore not shown | Past periods leave the grid | Proposed (implemented) | 12-30 |
| 50 | Evaluation cost at 100 subscribers (about 40 ms in Node) exceeds the 10 ms limit. Options: evaluate only places whose data changed and in small batches; lower the pilot cap; a paid plan (breaks $0) | Extends risk R1 | **Needs owner decision before launch** | 12-30 |
| 51 | A forecast alert can be sent again for the same date after the person changes place | It concerns a different place | Proposed | 12-30 |
| 52 | Payload-less push kept (9, 26); the service worker fetches text with the device token | Fits CPU limit; no content through push services | Proposed (implemented) | 12-30 |
| 53 | Activation requires the push service to accept a test push | Security plan | Proposed (implemented) | 12-30 |
| 54 | Delete a subscription on 404 or 410 only | Other errors may be our fault | Proposed (implemented) | 12-30 |
| 55 | 5 devices per run; 5 attempts; drop after 1 hour | Free limits; stale alerts mislead | Needs owner decision (speed) | 12-30 |
| 56 | Delivery results kept 30 days; data notice extended | Required logging | Needs owner decision (privacy wording) | 12-30 |
| 57 | Email stays excluded after Stage 7 review; updates the reason in 6 (some providers need no domain, but none passed the tracking and sender checks) | EMAIL_PROVIDER_REVIEW.md | Proposed; needs owner acknowledgement | 12-30 |
| 58 | Live dashboard built in Stage 8; status API also returns the caller's open forecast alerts | Documented requirement (D1-D4) had no assigned stage and blocked the core journey | Needs owner acknowledgement | 12-30 |
| 59 | Data notice discloses alert events, data sent to NWS, and 25 h throttle retention | Notice must match behaviour | Proposed; wording needs approval | 12-30 |
| 60 | Only active subscriptions may change their push address | Closes deletion of another record by a pending one | Proposed (implemented) | 12-30 |
| 61 | Constants moved from the Worker entry to `constants.js` | workerd refused to start the Worker with non-handler exports | Implemented (fix) | 12-30 |
| 62 | Separate preview and production environments; top level is local only; version preview URLs off | Keep test settings and data away from production | Proposed (implemented) | 12-30 |
| 63 | `scripts/build.mjs` publishes `dist/web`: live mode, no sample data | `web/config.js` alone would have shipped preview mode | Proposed (implemented) | 12-30 |
| 64 | "Development version" banner left unchanged | Wording is the owner's choice | Needs owner decision | 12-30 |
| 65 | VAPID token reused across runs while the isolate lives | Apple asks for no more than one refresh an hour | Proposed (implemented) | 12-30 |
| 66 | Rollback document named ROLLBACK_AND_RECOVERY.md (stage file says ROLLBACK_GUIDE.md) | Owner's Stage 9 instructions | Proposed | 12-30 |
| 67 | Public `GET /api/health` with states and ages only; 503 when unhealthy | Needed to see a stopped monitor without logs, secrets or analytics | Proposed (implemented); needs owner acknowledgement | 12-30 |
| 68 | Status reports whether evaluation is current; forecast "none" requires it. Open dashboard redraws from held data when it ages (no request) | Never give false reassurance | Proposed (implemented) | 12-30 |
| 69 | Outside health check supplied as an inactive GitHub Actions example | Activation is the owner's; runs can be delayed or dropped | Needs owner decision | 12-30 |
| 70 | No database exports or backup service; Time Travel only | An export would outlive the 7-day privacy statement; no new cost | Proposed | 12-30 |
| 71 | Stage 10 documents follow the owner's names; OPERATIONS_GUIDE.md covers the stage file's MAINTENANCE_GUIDE.md; FUTURE_ROADMAP.md also written | The two instructions named different files | Proposed (implemented) | 12-30 |

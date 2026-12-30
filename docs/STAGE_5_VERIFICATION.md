# Stage 5 verification (5B)
All weather data was mocked. No real NWS request, notification, account or deployment.

## Scenarios (`tests/stage5.test.mjs`, through `runMonitor`)
| # | Scenario | Result |
|---|---|---|
| 1 | Above limit creates a forecast alert | Pass after fix (title, place, issue time) |
| 2 | Below limits creates nothing | Pass |
| 3 | Official alerts identified and classified | Pass |
| 4 | Preferences exclude notifications | Pass |
| 5 | Ongoing event and re-issue not duplicated | Pass (now also keeps the newest message) |
| 6 | Severity change updates the same event | Pass |
| 7 | Expiry | Pass |
| 8 | Failed, stale, malformed, partial data | Pass |
| + | Today's remaining rain/wind shrinking | Pass after fix |
| + | Move during a continuing official alert | Pass after fix |
| + | Cancellation once; deletion removes data | Pass |

## Fixed
1. Today's rain, snow, ice and gust events resolved as past forecast periods dropped out. Today's event now keeps its highest value unless the person changes that choice.
2. After a move, a continuing official alert stayed tied to the old place.
3. A re-issued official message with new text but the same title and times left the record pointing at the old message.
4. Forecast title and wording did not follow PRODUCT_REQUIREMENTS.md section 6.

## Results
- `node --test tests/*.test.mjs`: 61/61. Browser: integration 21/21, smoke 27/27.
- Local workerd and D1 (Wrangler 4.72.0, temporary harness, mocked NWS, compatibility date lowered to 2025-09-01): migrations 0001-0003 applied; four monitor runs stored 3 events, later runs changed nothing.
- Cost at 100 subscribers, 500 events (Node, in-memory SQLite): about 80 ms CPU for the first evaluation, about 40 ms when nothing changes.

## Not verified
Real NWS responses (including how cancellations appear), deployed Workers CPU and D1 limits, DST and midnight in evaluation, upgrade (UPG) sequences, fire-zone matching in evaluation.

## What a sender and the frontend get
`alert_events.record`: source, label, category, severity, title, reason; official: headline, issuer, times, sourceUrl, `messageId` (full text and instruction in `official_alerts`); forecast: date, placeName, triggers, issuedAt. `alert_changes`: change and `notify`. **No API route or screen exposes events yet.**

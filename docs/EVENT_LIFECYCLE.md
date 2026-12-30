# Event lifecycle
Runs at the end of each monitor run, including runs where NWS requests are paused. Stored in `alert_events` and `alert_changes` (migration 0003).

## Identity
- Official: `nws:<VTEC office.phenomenon.significance.number>`; without VTEC, the NWS id, continued through `references`.
- Forecast: `forecast:<category>:<place>:<date>`.
- A Watch followed by a Warning is two events (different VTEC). An `UPG` message closes the old one without a notice.

## Changes
| Change | When | notify |
|---|---|---|
| new | first seen | if eligible and not issued before activation |
| update | times, title, headline, or a material forecast change | 0 |
| escalation / deescalation | severity rank moved | official escalation only |
| cancelled | NWS Cancel / CAN | official, if an earlier change was eligible |
| expired | end time or forecast date passed, or NWS EXP | 0 |
| resolved | complete zone check no longer lists it; fresh values below the limit; upgrade; place or choices changed | 0 |
| reopened | a closed event returns | only an official one that was cancelled |

## Safety
- Missing, partial or stale data never resolves an event. Official alerts still expire at their stated end; forecast events at the end of their date.
- Forecast readings older than 3 hours are ignored. An event resolves only when every metric behind it has a fresh value below the limit (or was switched off).
- Unchanged input writes nothing. Writes are one transaction, require the run lock, and are keyed by revision, so retries do not duplicate.
- Closed events are deleted after 30 days; all are deleted with the subscription.

- Today's rain, snow, ice and gust values cover only the hours still ahead, so today's event is not lowered or resolved by a smaller remainder (switching the trigger off or raising the limit still applies). It expires at the end of the day.
- A new official message updates the record, without a notice unless severity rises. A move carries a continuing official alert to the new place.

## For Stage 6
- `notify = 1` means eligible, **not sent**. Re-check that the event is still active before sending.
- `notifications` is unique on (subscription, event_key): use `event_id#revision`, or escalation and cancellation rows will be rejected.

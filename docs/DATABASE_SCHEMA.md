# Database Schema (Stage 3)
Migrations: `backend/migrations/0001_init.sql`, `0002_monitoring.sql` (Stage 4). Database: Cloudflare D1 (SQLite). Times are Unix seconds, UTC.
Local apply (needs Wrangler, not a project dependency): `wrangler d1 migrations apply weather-alerts --local` from `backend/`.

| Table | Holds | Personal? | Why | Removed |
|---|---|---|---|---|
| places | Census place and ZIP-area id, names, state(s), centre point | No | Validate choices | Replaced by re-import |
| locations | Places in use; NWS zones and grid, mapping retry state | Linked | Shared weather lookups | When no subscription uses it |
| subscriptions | Internal random id, token hash, keyed hash and encrypted form of push address, place, alert choices, status, created/activated times | Yes | Deliver and manage alerts | Delete; pending after 24 h |
| notifications | Title, text, source, type, place name, sent time, event key | Yes | History and de-duplication | 30 days, or with the subscription |
| official_alerts | NWS alert fields, wording unchanged | No | Official alerts | 30 days after expiry |
| alert_zones | Which zones list each alert, and when it stopped | Linked | Match alerts to places | With the alert |
| monitor_state | Run lock; per-zone check times; pause and last error | Linked (zone codes) | Scheduling and freshness | Unused zones dropped at the next run |
| forecast_events | Forecast reading per place, metric and date | No | Stage 4-5; kept apart from official alerts | With the location |
| feed_status | Forecast attempts, results and next due time per place | No | Show stale data honestly | With the location |
| throttle | Keyed hash of network address or subscription, hour, count | Pseudonymous | Abuse limits | Cleanup after 24 h |
| deletions | Deleted internal id and time | Pseudonymous | Re-apply after restore | After 8 days |

Constraints: unique token hash; one **active** record per push address; foreign keys cascade history; CHECKs on kind, status, type and coordinates.

There is no send-queue table yet (Stage 4-6). Push encryption keys are **not** collected: the proposed payload-less push does not use them.

## Seeding cost
The national files hold about 66,000 rows (about 32,400 places and 33,800 ZIP areas, per a third-party count of the 2026 files). `places` is `WITHOUT ROWID` so each insert should count as one D1 row written, within the 100,000/day limit. **Not verified on real D1.** Check the dashboard after the first load; re-importing writes every row again.

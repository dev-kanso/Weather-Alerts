# Data Retention and Deletion (Stage 3)

Stage 6 (wording needs approval): delivery results 30 days; a waiting test up to 5 minutes (the row is removed when shown or with the subscription); queued alerts up to 1 hour before being dropped by a monitor run.

| Data | Kept until |
|---|---|
| Subscription, choices, place, token hash, push address | Delete, or (Stage 4) push service reports it gone |
| Never-activated record | Unusable after 24 h; removed at the next hourly cleanup |
| Notification history | Hidden after 30 days; removed at next cleanup |
| Zone codes and check times | Dropped at the next monitor run after no place needs them |
| NWS alerts | 30 days after expiry (public data) |
| Throttle hashes | Removed once over 24 h old |
| Deletion ledger (id, time) | 8 days |
| Database recovery history (Cloudflare) | Up to 7 days [3P] |

Cleanup runs from the Worker `scheduled` handler. It is configured (hourly) but **not running anywhere** until deployment.

Stage 10: a test marker never shown is removed by the hourly cleanup after 5 minutes.

## Delete
One transaction: add ledger entry, delete subscription (history cascades), delete unused location. If it fails, nothing changes and the person is told. The browser then erases its token. Throttle rows are not tied back to the record and expire on their own.

## After a database restore (before sending resumes)
A restore also rolls back the ledger, so export it **first**:
1. `SELECT subscription_id FROM deletions;` and save the result.
2. Restore.
3. `DELETE FROM subscriptions WHERE id IN (<saved ids>);`, then run cleanup.

If the database is too damaged to export, later deletions cannot be identified. This procedure has not been rehearsed.

## Replacing a record
When a new sign-up from the same push address is activated, the old record and its history are deleted (no ledger entry: after a restore both could return, and only one can be active per address).

## Third parties (not reviewed)
Cloudflare sees IP addresses, request metadata and, while processing, request contents including the token. Worker logs are turned off in the proposed config; Cloudflare's own retention is unknown. Push services will see delivery metadata from Stage 6.

NWS would receive the centre point of each chosen place and the zone codes in use, from the server, with the owner's contact. No subscriber data is sent. The on-screen privacy draft does not mention this yet.

## Additions beyond the security plan, for approval
- Keyed hash of the network address, for throttling.
- The deletion ledger.
- Quiet hours and push encryption keys are listed or implied there but **not** collected.
The on-screen data notice and privacy draft now mention the first two.

Stage 8: per-subscriber alert events and their change log are kept until 30 days after the event closes, or deleted with the subscription.

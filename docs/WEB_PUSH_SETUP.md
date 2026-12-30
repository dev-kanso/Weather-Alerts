# Web Push setup (Stage 6)
Nothing here has been deployed or switched on.

## How it works
1. After a tap, the browser asks permission, registers `sw.js` and creates a subscription with our VAPID public key.
2. The server accepts the endpoint from known push hosts only, encrypts it (AES-GCM) and keeps a keyed hash.
3. Activation sends a test push. The record becomes active only if the push service accepts it (acceptance is not proof the device showed it).
4. The monitor queues eligible changes (`notify = 1`) and sends an **empty** push.
5. The service worker calls `POST /api/push/pending` with the device token and shows what is waiting.

No message content passes through the push service, and subscription encryption keys are not collected.

## Configuration
| Name | Kind | Value |
|---|---|---|
| `PUSH_ENABLED` | var | `0` until approved |
| `VAPID_PUBLIC_KEY` | var | from the generator |
| `VAPID_PRIVATE_KEY` | **secret** | from the generator |
| `VAPID_SUBJECT` | var | `mailto:` or `https:` contact; push services see it |
| `DATA_KEY` | secret | already required |

Generate keys on your own machine: `node scripts/gen-vapid.mjs`. Local Worker: put values in `backend/.dev.vars` (ignored by git). Deployed, after approval: `wrangler secret put VAPID_PRIVATE_KEY`. Apply migration 0004.

Changing the key pair breaks existing subscriptions. A device repairs itself only when its owner opens Settings and turns notifications back on.

Sites must be HTTPS (localhost is allowed for testing). `scripts/dev-server.mjs` still uses a stand-in endpoint and sends nothing.

## Payload
Push body: none. Headers: VAPID `Authorization`, `TTL` (3600 s alerts, 300 s tests), `Urgency: high`.
`/api/push/pending` returns `{items: [{id, type, title, body}], test}`. Titles start `NWS:` or `Forecast:` (with `Cancelled:` or `Upgraded:`); bodies start with the place name.

## Database (migration 0004)
`notifications` gains queue columns (status, event, change, expiry, attempts, fetched). New: `push_tests`, `delivery_attempts`, `alert_changes.handled_at` (existing rows are marked handled, so no backlog is sent).

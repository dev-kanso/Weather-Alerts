# Production checklist

`[x]` verified locally at Stage 9. `[ ]` open.

## Local (done)
- [x] Node tests 88/88; browser smoke 27/27, integration 21/21, dashboard 13/13 (Stage 10)
- [x] Worker starts in local workerd; sign-up, simulated activation, status, history, delete
- [x] Migrations 0001-0004 apply to local D1; a second run applies nothing (Stage 9)
- [ ] Migration 0005 and the Stage 10 code on local or real D1 (Node SQLite only so far)
- [x] Dry-run bundle for preview and production (75 KB, 22 KB gzipped)
- [x] Build holds no sample places, sample alerts, dev flags or secret names

## Blockers before launch
- [ ] CPU within 10 ms on real Workers (decision 50)
- [ ] Real NWS responses, push services and devices tested
- [ ] Real Census import
- [ ] Contact address and public name chosen: NWS_CONTACT, VAPID_SUBJECT, privacy page (`web/app.js` says "Not chosen yet.")
- [ ] Privacy wording and terms approved, with legal review (decisions 43, 56, 59)
- [ ] Cloudflare and push-service terms allow a public service
- [ ] Banner still reads "Development version": keep for the pilot or change (decision 64)
- [ ] Pending sign-up flood (SECURITY_REVIEW.md, Medium): fix or accept
- [ ] Architecture, providers and remaining DECISIONS.md items approved
- [ ] Outside health check approved and tested (docs/examples; nothing alerts the owner today, R12)
- [ ] Restore drill run on preview (BACKUP_AND_RECOVERY.md)

## Environment
- [ ] No payment method on the account
- [ ] Database ids set; secrets set and stored safely; preview and production differ
- [ ] `check_deploy.py --release production` passes
- [ ] At most 5 cron triggers on the whole account

## Health checks (BASE = site address)
| Check | Expected |
|---|---|
| `curl $BASE/api/availability` | 200; flags match what you set; `vapidPublicKey` null while push is off. Also proves DB and DATA_KEY |
| `python3 scripts/check_health.py $BASE` | OK; `monitoring` matches your flag |
| `curl $BASE/config.js` | `window.CONFIG = { api: '' };` |
| `curl -i $BASE/api/status` | 401 |
| `curl -I $BASE/` | CSP, nosniff, referrer headers |
| `curl -i $BASE/wrangler.toml` | 404 |

## After deployment
- [ ] Health checks pass; the test notification arrives on your device
- [ ] Monitor state advances (query below); cleanup cron shows no errors after an hour
- [ ] Deleting your data works, then returns you to the start
- [ ] Daily for the first week: Worker errors and CPU, D1 usage, the queries below

## Monitoring and troubleshooting
    cd backend
    W d1 execute DB --remote --env production --command "SELECT data, lock_until FROM monitor_state"
    W d1 execute DB --remote --env production --command "SELECT status, COUNT(*) FROM subscriptions GROUP BY status"
    W d1 execute DB --remote --env production --command "SELECT outcome, status, COUNT(*) FROM delivery_attempts WHERE at > unixepoch()-86400 GROUP BY 1,2"
    W d1 execute DB --remote --env production --command "SELECT outcome, error, COUNT(*) FROM feed_status GROUP BY 1,2"

| Symptom | Likely cause and action |
|---|---|
| All API calls 503 | DATA_KEY missing or wrong, D1 unreachable, or daily D1 limit reached (resets 00:00 UTC) |
| Error 1102 / exceededCpu | CPU limit. Turn monitoring off and revisit decision 50 |
| `vapidPublicKey` null with push on | Key pair or subject wrong (`vapid_config`) |
| Push `rejected` 401/403 | VAPID keys or subject |
| NWS `blocked` or `rate_limited` | Monitor pauses itself. Check the contact; do not force retries |
| Dashboard says monitoring not started | Flag, contact, monitor cron, or no active subscriber |

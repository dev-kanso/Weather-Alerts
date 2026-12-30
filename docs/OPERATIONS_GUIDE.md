# Operations guide

For one owner. Also serves as the `MAINTENANCE_GUIDE.md` named in the Stage 10 file. Nothing is deployed; commands against Cloudflare are **untested**. `W` = `npx wrangler@4.173.1`, run from `backend/` unless noted.

See also: MONITORING_AND_HEALTH_CHECKS.md, INCIDENT_RESPONSE.md, BACKUP_AND_RECOVERY.md, MAINTENANCE_SCHEDULE.md.

## Switches
In `wrangler.toml` under `[env.production.vars]`, then `W deploy --env production`.

| Switch at "0" | Stops | Users see |
|---|---|---|
| PUSH_ENABLED | All notifications | Dashboard still updates. **Nothing on the dashboard says notifications are off** |
| MONITORING_ENABLED | NWS requests, evaluation and sending | "Status unknown" within 5 min |
| REGISTRATION_OPEN | New sign-ups | "Sign-up is not open" |

Deleting data keeps working in every case. Keep both cron lines: retention depends on cleanup.

**A deploy also uploads the site.** `dist/web` must exist with place data. From the project root: `node scripts/build.mjs --places ../census-out/web/places`, then `python3 scripts/check_deploy.py --release production`. Keep `census-out` or the Census files so you can do this in a hurry.

**Pause:** set PUSH and REGISTRATION to "0" (add MONITORING if NWS or the database is the problem). **Resume:** MONITORING, confirm health, then PUSH, send yourself a test, then REGISTRATION. Changes older than 1 hour are dropped, so resuming does not release a backlog.

## Resource use and limits
Limits checked 2026-12-30 (COST_AND_LIMITS.md). Recheck quarterly. The thresholds are proposals.

| Resource (Free plan) | Limit | Watch at | Act at | At the limit |
|---|---|---|---|---|
| Worker requests / day | 100,000 (account-wide) | 50,000 | 70,000 | API fails (error 1027) until 00:00 UTC |
| CPU per request or cron run | 10 ms | any reading over 7 ms | any `exceededCpu` | That run is killed |
| D1 rows written / day | 100,000 | 70,000 | 85,000 | Queries fail until 00:00 UTC |
| D1 rows read / day | 5,000,000 | 2,500,000 | 4,000,000 | Queries fail until 00:00 UTC |
| D1 size per database | 500 MB | 250 MB | 400 MB | Writes fail |
| Cron triggers per account | 5 | | 5 | Another cannot be added (this app uses 2 in production, 1 in preview) |
| Active subscribers | 100 (our cap) | 80 | 100 | New sign-ups refused |

The write estimate at 100 places is 36,000 to 70,000 a day, so little headroom is expected. None of this was measured on Cloudflare.

**When acting, in order:** close registration; find the cause (`diagnose.py`, dashboard metrics); if it is abuse, keep registration closed; if it is normal load, lower the pilot cap (`PILOT_CAP` in `backend/src/data.js`); pause monitoring if the alternative is repeated failures. Pausing is safe because the dashboard says "Status unknown". **Never upgrade the plan or add a payment method.**

**What degrades safely:** sign-up (closes), forecasts (stale after 3 h), alerts (unknown after 5 min), forecast alerts (not vouched for if evaluation stops), history (error, never an invented empty list).
**What degrades silently:** notifications. A person who does not open the site is not told that they stopped.

## Things that could cost money
Workers Paid (from $5/month) and any "upgrade to remove limits" prompt; a custom domain; email or SMS providers; a paid monitoring service; GitHub Actions minutes beyond your allowance on a private repository; adding a payment method for anything on the same account. With no payment method, limits should cause failures and not bills; confirm this at account setup.

## Security maintenance
**Dependencies.** The shipped app has no packages. Only the tools need care:
- Wrangler (pinned 4.173.1): quarterly, read its changelog; to check advisories, in an empty folder run `npm install --package-lock-only wrangler@<version> && npm audit`.
- Node 22 and Python 3.11+: Node 22 is scheduled to reach end of life in April 2027 (confirm at nodejs.org); move to the next LTS before then and rerun all tests.
- Playwright is unpinned and used only for tests.
- `compatibility_date` (2026-12-01): change only on purpose, then retest on preview.
To update: change one thing, run all tests, deploy to preview, check health, then production.

**Access review (quarterly).** Two-factor sign-in on Cloudflare, GitHub and the contact mailbox; only you as member; delete unused API tokens; `W logout` on machines you no longer use; no payment method; GitHub secret scanning on, if your repository plan offers it.

**Logs.** Off by design. See MONITORING_AND_HEALTH_CHECKS.md.

**Secrets.** Keep DATA_KEY and VAPID_PRIVATE_KEY in a password manager, different per environment. Do not rotate on a schedule: both rotations cost every subscriber their sign-up. Rotate only on exposure or loss.

| Secret | How to rotate |
|---|---|
| DATA_KEY | Pause. `W secret put DATA_KEY --env production`. Delete all subscriptions (below). Resume. There is no re-encryption |
| VAPID pair | Pause. `node scripts/gen-vapid.mjs`; put the private key with `W secret put VAPID_PRIVATE_KEY --env production`; set the public key in vars; deploy; delete all subscriptions (below). Resume |
| Cloudflare login | Revoke the token in the dashboard, then `W login` |

If subscriptions are kept after a VAPID change, pushes are rejected. A browser now shows "Notifications are off" only when the person visits Settings.

**Delete all subscriptions** (irreversible, apart from the 7-day restore window):

    W d1 execute DB --remote --env production --command "INSERT OR REPLACE INTO deletions SELECT id, CAST(strftime('%s','now') AS INTEGER) FROM subscriptions"
    W d1 execute DB --remote --env production --command "DELETE FROM subscriptions"

The first command keeps them deleted through a later restore. Browsers are signed out at their next visit.

## Privacy and retention
Retention is enforced by the hourly cleanup (DATA_RETENTION.md). Monthly: `diagnose.py` must show zero in every must-be-zero line. Before any change that stores something new, update the on-screen notice first and get approval.

**Deletion requests.** People delete their own data in Settings. You hold no name or email, so you cannot find one person's record from a message. Someone who lost their browser data can turn off notification permission; removal then happens at the next send that fails.

**Verify your own deletion (monthly on your test device):** delete in Settings, then `diagnose.py`: the subscription count drops by one and "deleted subscriptions still present" is 0.

# Backup and recovery

No database exists yet. No restore has been run on Cloudflare.

## What the Free plan gives
| Available | Not available |
|---|---|
| D1 Time Travel: restore to any minute of the **last 7 days**, always on, no extra cost (Cloudflare documentation, checked 2026-12-30) | Anything older than 7 days (30 days needs Workers Paid) |
| Rollback of Worker code to recent versions (the 100 most recent are kept; older than 30 days may be deleted) | Rollback does not restore data or schema |
| Migrations and place data can be rebuilt from the source and Census files | Secrets cannot be read back: your password manager is the only copy |

Also assume: a restore **overwrites** the database in place; a deleted database or closed account takes its history with it (unverified, treat as unrecoverable).

**No separate backups are made, on purpose.** An export copies subscriber data and would outlive the 7-day statement in the privacy notice. Do not add one, or any backup service, without deciding that first. So the only subscriber recovery is Time Travel.

## What to keep yourself
- The source code (a Git repository plus one offline copy), including `wrangler.toml` with the database ids.
- DATA_KEY and VAPID keys, per environment, in a password manager.
- The three Census files or `census-out`, with their vintage noted.

## Restore the database
Use the steps in ROLLBACK_AND_RECOVERY.md, "Restore the database". In short: pause, **save the deletion ledger first**, restore, re-apply deletions, check, resume. Then:

    W d1 migrations apply DB --remote --env production    # if the restore point predates a migration
    python3 scripts/diagnose.py --env production          # from the project root

Before every migration or manual SQL change, record a bookmark: `W d1 time-travel info DB --env production`.

The ledger and re-apply SQL were rehearsed on local SQLite (`tests/stage10.test.mjs`). The Wrangler commands, the `node` one-liner and Time Travel were **not**.

## Recovery limitations
- Deletions made between saving the ledger and restoring can come back.
- If the database is too damaged to export the ledger, later deletions cannot be identified. Then delete all subscriptions rather than message people who left (OPERATIONS_GUIDE.md).
- Sign-ups after the restore point are lost; those people are told to set up again.
- A record replaced by a newer sign-up can reappear (no ledger entry for replacements).
- Recent notifications may repeat.
- Damage found after 7 days cannot be undone.

## Migrations
Files in `backend/migrations/`, numbered without gaps, forward only and additive. Order for a release: tests, bookmark, `migrations apply` on preview, deploy preview, check, then the same on production. **Apply before deploying**: the Stage 10 code needs migration `0005_maintenance.sql`. There are no down-migrations; reverse a mistake with a new migration or a restore.

## Integrity, deletion and retention checks
`diagnose.py` covers `quick_check`, foreign keys, orphaned rows, ledger entries that are still subscribed, and every retention period. If a retention line fails, check the cleanup cron first; it removes the backlog on its next run. Investigate any other failure before changing data by hand.

## Drill
Before launch, then every 6 months, **on preview only** with your own test sign-ups: sign up twice, note the time, delete one, run the restore steps, and confirm the deleted one stays deleted and the other works. Record the result here.

| Date | Environment | Result |
|---|---|---|
| (never run) | | |

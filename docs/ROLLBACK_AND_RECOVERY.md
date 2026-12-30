# Rollback and recovery

Not rehearsed against Cloudflare. Rehearse on preview before launch.

## Stop sending (first response to most incidents)
Set `PUSH_ENABLED`, `MONITORING_ENABLED` and `REGISTRATION_OPEN` to "0" in `wrangler.toml`, then
`W deploy --env production`. Deleting data keeps working. Tell users to check official sources.
Keep the cleanup cron: retention depends on it.

## Roll back code and site
    cd backend
    W deployments list --env production
    W rollback <VERSION_ID> --env production
- Database contents and schema are **not** rolled back.
- A rollback restores that version's variables, so it can **turn push or registration back on**.
  Check `/api/availability` at once and redeploy with flags "0" if needed.
- Assume cron triggers are not changed by rollback (unverified). Check them in the dashboard.
- There is nothing to roll back to on the first deployment: use "Stop sending".
- Never roll back to the Stage 8 code: it does not start on Workers (decision 61).
- Cloudflare keeps the 100 most recent versions; others older than 30 days may be deleted (changelog of 2026-11-19).
- Code from before Stage 10 has no `/api/health`.

## Migrations
Forward only. Keep them additive so older code still works. Before applying one to production, note a bookmark:
`W d1 time-travel info DB --env production`.

## Restore the database (Time Travel, 7 days on Free)
A restore also rewinds the deletion ledger, so deletions must be saved first and re-applied.
1. Stop sending (above).
2. Save the ledger (random ids and times only):

       W d1 execute DB --remote --env production --json --command "SELECT 'INSERT OR REPLACE INTO deletions VALUES (' || quote(subscription_id) || ',' || deleted_at || ');' AS s FROM deletions" > ledger.json
       node -e "const r=require('./ledger.json')[0].results;require('fs').writeFileSync('ledger.sql',r.map(x=>x.s).join('\n'))"

3. `W d1 time-travel restore DB --env production --timestamp <RFC3339>`
4. Re-apply (skip the first command if ledger.sql is empty):

       W d1 execute DB --remote --env production --file ledger.sql
       W d1 execute DB --remote --env production --command "DELETE FROM subscriptions WHERE id IN (SELECT subscription_id FROM deletions)"

5. Delete `ledger.json` and `ledger.sql`. Re-apply any newer migrations, run `diagnose.py` and the health check, then re-enable one flag at a time.

Limits: deletions made between steps 2 and 3 can return. Sign-ups after the restore point are lost.
A record replaced by a newer sign-up after that point can reappear; the newer device is told to set up again.
Recent notifications may repeat.

## Other recovery
- **Exports:** not recommended. They copy subscriber data and outlive the 7-day recovery promise in the privacy text.
- **Place data:** rebuild from Census files and re-run the seed.
- **DATA_KEY lost:** subscriptions cannot be recovered. Clear them and ask people to sign up again.
- **DATA_KEY or VAPID key exposed:** stop sending, replace the key, clear subscriptions.
  A new secret does not require new code; `W secret put` publishes immediately.

# Deployment guide

**Do not run any step here without the owner's approval.** None has been run against Cloudflare.
**[YOU]** = the owner must sign in, click, grant permission or accept terms.
Commands run from the project root unless they begin with `cd backend`.

## 0. Before you start
Node 22+, Python 3.11+. Use a fixed Wrangler version: `npx wrangler@4.173.1` (written `W` below).

## 1. Repository **[YOU]**
Create or choose a Git repository (private is fine). Check `git status` shows no `.dev.vars`, keys or `dist/`.

## 2. Cloudflare account **[YOU]**
1. Read Cloudflare's terms and privacy terms for a public service (not yet reviewed).
2. Sign up for Workers Free. Do not add a payment method. Stop if one is demanded.
3. `W login` (opens a browser to grant access).

## 3. Place data **[YOU]** downloads the three Census files
See LOCATION_RESOLUTION.md, then:

    node scripts/build_places.mjs places.txt zcta.txt zcta_county_rel.txt ../census-out
    node scripts/build.mjs --places ../census-out/web/places

## 4. Databases
    cd backend
    W d1 create weather-alerts-preview
    W d1 create weather-alerts
Copy each printed `database_id` into its block in `wrangler.toml`.

## 5. Secrets **[YOU]** (see ENVIRONMENT_CONFIGURATION.md)
    W secret put DATA_KEY --env preview
Paste at the prompt; never put it on the command line. If Wrangler offers to create the Worker, accept.
Repeat for production later with a different value.

## 6. Migrations and seed data (preview)
    W d1 migrations apply DB --remote --env preview
    W d1 execute DB --remote --env preview --file ../../census-out/seed.sql

The seed is one row per place or ZIP area (estimated 60,000-70,000, not measured). The free limit is
100,000 rows written per day **for the whole account**, so seed preview and production on different UTC days,
and never re-run it the same day. The database may be unavailable while importing.

## 7. Deploy the preview **[YOU]** approve
    cd ..
    python3 scripts/check_deploy.py --release preview
    cd backend && W deploy --env preview

The preview address is public. Keep it to yourself and close registration after testing.

## 8. Test the preview
Stage A, everything off: the health checks in PRODUCTION_CHECKLIST.md.

Stage B, push **[YOU]** approve: run `node scripts/gen-vapid.mjs`; put the public key and subject in
`[env.preview.vars]`; `W secret put VAPID_PRIVATE_KEY --env preview`; add it to `secrets.required`;
set `PUSH_ENABLED="1"` and `REGISTRATION_OPEN="1"`; deploy. Sign up on your own devices only.

Stage C, monitoring **[YOU]** approve real NWS requests: set `NWS_CONTACT` and `MONITORING_ENABLED="1"`,
add `"* * * * *"` to preview `crons`, deploy. Allow up to 15 minutes for the schedule. Watch for at least 24 hours:
- CPU time and `exceededCpu` errors in the dashboard (Workers metrics). **This is the launch gate (10 ms limit).**
- D1 rows read/written per day, and no "too many queries" errors (limit 50 per invocation).
- Real NWS responses parse; `monitor_state` shows no repeating `lastError`.
- Sends per run, and a test with many sign-ups up to the pilot cap of 100.

Afterwards set all three flags back to "0", remove the monitor cron and deploy.

## 9. Devices **[YOU]**
On Android Chrome, desktop Chrome, Firefox, Edge, Safari on macOS and an iPhone Home Screen app:
allow notifications, receive the test, tap it, change place, delete data. Record results in BROWSER_COMPATIBILITY.md.

## 10. Production **[YOU]** final approval
Only when PRODUCTION_CHECKLIST.md is complete. Repeat steps 5 and 6 with `--env production` and new keys.
Deploy with all flags "0" first, run health checks, then enable monitoring and push, send yourself a test,
and open registration last. Opening it needs monitoring and push on:

    python3 scripts/check_deploy.py --release production
    cd backend && W deploy --env production

To undo a deployment see ROLLBACK_AND_RECOVERY.md.

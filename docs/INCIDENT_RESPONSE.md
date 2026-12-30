# Incident response

Nothing is deployed and none of this has been rehearsed on Cloudflare. "Pause" and "resume" are defined in OPERATIONS_GUIDE.md.

**First rule:** if you are unsure whether alerts are correct, pause. A visible "Status unknown" is safer than a wrong answer.
**Telling users:** there is no broadcast channel, by design. The only notice you can give is on the site (edit the banner and deploy).
**Record** for each incident: time, how noticed, what you did, time recovered. No subscriber data.

## 1. NWS outage, rate limit or block
1. **Detect:** `officialAlerts` stale, `nwsPaused` true; `diagnose.py` last_error `server_error`, `timeout`, `rate_limited`, `blocked`.
2. **Users see:** "Status unknown: check official sources" after 5 min (forecasts after 3 h). Existing alerts stay, marked possibly out of date. No new notifications.
3. **Act:** wait; backoff is automatic. Do not force retries. For `blocked`, check NWS_CONTACT and NWS service notices (weather.gov/notification).
4. **Recover:** automatic when NWS answers. If `malformed` or `invalid_json` persists, NWS may have changed format (including its announced move to API keys): pause and fix the code.
5. **Verify:** health 200; dashboard time is current and matches weather.gov for your test place.

## 2. Weather data stale
1. **Detect:** dashboard "Status unknown"; health `officialAlerts`, `forecasts` or `evaluation` failing.
2. **Users see:** unknown labels; never "No active alerts" for data over 5 min old. Forecast alerts are not vouched for unless evaluation is current.
3. **Act:** find which part is stale and go to incident 1, 3 or 4.
4. **Recover:** by fixing that part. Never edit timestamps.
5. **Verify:** ages return to under 300 s (alerts, evaluation).

One bad zone code can keep its group of up to 40 zones stale (FAILURE_HANDLING.md).

## 3. Scheduled jobs failing
1. **Detect:** `monitorRun` stale or `cleanup` stale.
2. **Users see:** "Status unknown"; no notifications. If only cleanup fails, nothing visible, but retention is breached.
3. **Act:** Cloudflare dashboard: check the Worker's cron triggers and errors (`exceededCpu`?). Check both cron lines and the flags. `W tail --env production` for `monitor_error`.
4. **Recover:** redeploy to restore crons. After a bad release, `W rollback` (ROLLBACK_AND_RECOVERY.md). Repeated `exceededCpu` is the known design risk (decision 50): pause; there is no configuration fix on Free.
5. **Verify:** `monitorRun` ok twice, 5 min apart; cleanup ok within 2 h.

## 4. Database errors
1. **Detect:** health `database: error`; site errors.
2. **Users see:** "Something went wrong" or "Status unknown". Saved settings are unchanged. Sends stop.
3. **Act:** check Cloudflare status and D1 daily limits. Pause registration.
4. **Recover:** limit: wait for 00:00 UTC and reduce use (incident 7). Bad migration or corrupted data: restore (BACKUP_AND_RECOVERY.md).
5. **Verify:** `diagnose.py` exits 0; health 200; your test device loads its settings.

## 5. Notification delivery failures
1. **Detect:** `diagnose.py` deliveries show `rejected` or `retry`, queue shows `failed`; your test does not arrive; health `push: misconfigured`. Health can be 200 while pushes are rejected.
2. **Users see:** nothing. Alerts remain on the dashboard.
3. **Act:** 401/403: VAPID keys or subject. 429/5xx: the push service; wait. Accepted but not shown: device settings, Focus, battery saver.
4. **Recover:** correct configuration and deploy. Messages over 1 hour old are dropped, not resent.
5. **Verify:** "Send a test notification" arrives; new `accepted` rows.

## 6. Expired push subscriptions
1. **Detect:** `gone` outcomes (note: the record and its delivery rows are deleted at once, so you mostly see the subscriber count fall).
2. **Users see:** notifications stopped; at the next visit, "This device is no longer signed up. Set up again."
3. **Act:** nothing for single cases. A sudden mass loss suggests a key or site-address change: pause and check.
4. **Recover:** people sign up again. Deleted records are not restored on purpose.
5. **Verify:** your test device still receives.

## 7. Unexpected resource use
1. **Detect:** Cloudflare metrics pass a threshold in OPERATIONS_GUIDE.md; error 1027 or D1 limit errors.
2. **Users see:** at a limit, errors until 00:00 UTC; the site cannot vouch for alerts and no notifications go out.
3. **Act:** close registration. For a request flood, pausing does not stop the requests; consider Cloudflare's free firewall options (not assessed).
4. **Recover:** wait for reset; remove the cause.
5. **Verify:** next day's usage back under the watch level.

A flood can also fill the 100 pending sign-ups and block new ones for up to 24 h (SECURITY_REVIEW.md).

## 8. Security incident
Includes: exposed secret, account takeover, unexpected code or data access, notifications you did not cause.
1. **Detect:** secret-scanning or provider email; unknown deployments, members or tokens; odd data.
2. **Users see:** whatever the attacker does; possibly nothing.
3. **Act:** secure the accounts (password, two-factor, revoke sessions and tokens), then pause. If account control is lost, contact Cloudflare support and ask it to disable the Worker.
4. **Recover:** redeploy from a source copy you trust; rotate what could have been read (OPERATIONS_GUIDE.md); delete all subscriptions if DATA_KEY, the VAPID key or the database may be exposed.
5. **Verify:** only your deployments and tokens listed; `diagnose.py` clean; fresh sign-up works.

Legal duties to report a breach were not researched. Get advice promptly if personal data may have been accessed.

## 9. Accidental data loss
1. **Detect:** subscriber count drops; devices told they are not signed up.
2. **Users see:** alerts stop; "Set up again".
3. **Act:** **pause at once and note the time.** The restore window is 7 days.
4. **Recover:** BACKUP_AND_RECOVERY.md. If the database itself was deleted, assume subscriber data cannot be recovered.
5. **Verify:** counts as expected, deletions re-applied, `diagnose.py` exits 0.

## 10. Application downtime
1. **Detect:** `check_health.py` says UNREACHABLE or returns no report; the site does not load.
2. **Users see:** "We can't reach the service" or a browser error; no notifications. An open dashboard turns to "Status unknown" by itself.
3. **Act:** check Cloudflare status, daily limits, recent deployments.
4. **Recover:** roll back a bad release, or wait out the provider or limit. **Do not move to a new web address**: every sign-up would be lost.
5. **Verify:** health 200; test notification arrives.

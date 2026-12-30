# Security and Privacy Plan (proposed)

This is an engineering plan, not legal advice. Privacy-law duties were not researched; have them reviewed before public launch.

## Data collected (minimum)
| Data | Why | Retention |
|---|---|---|
| Push endpoint and keys | Deliver notifications | Until unsubscribe or push service reports it gone |
| Chosen city/ZIP, its coordinates and zones | Match weather | Same |
| Categories, thresholds, quiet hours | Rules | Same |
| Notification history | User view, de-duplication | 30 days |
| Hash of a random management token | Proves ownership | Same as subscription |

No name, email, phone, street address, GPS, analytics or advertising identifiers. Cloudflare and push services necessarily see IP addresses or delivery metadata; their retention was not reviewed.

## No accounts
The server issues a long random token, stored on the device; only its hash is stored server-side. It is sent in a header, never in a URL. If the user clears storage, they re-subscribe; the same push endpoint replaces the old record.

## Controls
- Secrets (VAPID private key, data key) in Cloudflare secrets only. Secret scanning on the repository.
- Treat push endpoints as secrets: encrypt at rest (include in CPU test), never log.
- Accept endpoints only from known push-service hosts over HTTPS (prevents the server being used to call arbitrary URLs).
- Validate all input; accept place IDs, not free-form coordinates. Parameterized SQL.
- Strict Content Security Policy, HTTPS, CORS limited to the web origin.
- Render alert text as plain text.
- Abuse limits: cap on subscribers, per-IP sign-up throttle (no third-party CAPTCHA script), require a successful test push to activate, delete unactivated records after 24 hours.
- Owner accounts: two-factor authentication on GitHub and Cloudflare.

## Deletion
- "Delete my data" removes subscription, rules, token and history immediately; removes the location if no one else uses it.
- Database recovery history can retain deleted data for up to 7 days [3P]. Say so in the privacy notice. After a restore, re-apply deletions.
- Removing browser permission alone does not tell the server; it is cleaned up when a send fails.

## User notices
- Supplements, does not replace, Wireless Emergency Alerts, NOAA Weather Radio or local officials.
- Delivery is not guaranteed; say when data was last checked.
- Not affiliated with or endorsed by NWS. Credit NWS and Census.

## Incident basics
Ability to pause all sending, rotate keys (rotating VAPID keys forces re-subscription), and delete all data.

# Environment configuration (Stage 9, 2026-12-30)

Nothing has been created at Cloudflare. "Checked locally" means Wrangler 4.173.1 on this code, not the real service.

## Environments
| | Local development | Preview | Production |
|---|---|---|---|
| Selected by | `node scripts/dev-server.mjs` (or `wrangler dev`) | `--env preview` | `--env production` |
| Worker | weather-alerts-dev | weather-alerts-preview | weather-alerts |
| D1 | local file / memory | weather-alerts-preview | weather-alerts |
| Static files | `web/` | `dist/web` | `dist/web` |
| Crons | both | cleanup only | monitor and cleanup |

Never deploy without `--env`. Vars, secrets and D1 bindings are not inherited between environments.
The same `dist/web` serves preview and production (same-origin API), so rebuild before each deploy.

## Variables (backend/wrangler.toml; not secret)
| Name | Default | Meaning |
|---|---|---|
| REGISTRATION_OPEN | "0" | "1" accepts sign-ups. Activation also needs push on |
| MONITORING_ENABLED | "0" | "1" makes real NWS requests. Needs NWS_CONTACT |
| NWS_CONTACT | "" | Email or https URL, sent as `User-Agent: (weather-alerts, <contact>)` |
| WEB_ORIGIN | "" | Only if the site is served from another origin. Leave empty |
| PUSH_ENABLED | "0" | "1" sends real pushes |
| VAPID_PUBLIC_KEY | "" | From `node scripts/gen-vapid.mjs` |
| VAPID_SUBJECT | "" | `mailto:` or `https:` contact shown to push services. Use a real one |

## Secrets (`wrangler secret put NAME --env <env>`; never in a file in the repository)
| Name | How to make it | If lost or changed |
|---|---|---|
| DATA_KEY | `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` | Stored push addresses become unreadable. No rotation support: everyone must sign up again |
| VAPID_PRIVATE_KEY | `node scripts/gen-vapid.mjs` (with its public key) | Every browser must re-subscribe |

Use different values for preview and production. Keep them in a password manager.
When enabling push, add VAPID_PRIVATE_KEY to that environment's `secrets.required`.
`ALLOW_SIMULATED_ACTIVATION` and `devPush` are for local development only.

## Routes
`GET /api/health`, `GET /api/availability` and `POST /api/subscription` are public. These need the device token:
`POST /api/subscription/activate`; `GET`/`DELETE /api/subscription`; `PUT /api/subscription/{preferences,location,endpoint}`;
`POST /api/push/{test,pending}`; `GET /api/history`; `GET /api/status`. Everything else is a static file or 404.

## Domain, HTTPS, service worker
- The free `*.workers.dev` address provides HTTPS, which service workers and Web Push require. No domain purchase.
- **Choose the address before launch.** Tokens and push subscriptions belong to the origin; changing it loses every sign-up.
- `sw.js` is served from the site root, handles push and notification clicks only, and caches nothing.
- `web/_headers` sets CSP, nosniff and referrer policy (applied in the local runtime).
- iPhone and iPad need the site added to the Home Screen (iOS 16.4+).

## Logging
`observability.enabled = false`, so no logs are stored (privacy default, unchanged). Code logs only counts and error codes.
`wrangler tail --env production` shows live events including request details such as IP address: do not save or share its output.

## Checks
`python3 scripts/check_deploy.py` (structure) and `--release preview|production` (filled-in values and place data).

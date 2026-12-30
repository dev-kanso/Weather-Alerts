# Backend Implementation (Stage 3)
Stage 3 record. For monitoring see SCHEDULED_MONITORING.md.
Related: DATABASE_SCHEMA.md, API_SPECIFICATION.md, LOCATION_RESOLUTION.md, DATA_RETENTION.md.

## Layout
`backend/src/` Worker (`index.js` routes, `data.js` all SQL, `validate.js`, `crypto.js`); `backend/migrations/`; `backend/wrangler.toml` (proposed, placeholder database id); `scripts/` (place importer, dev server, SQLite stand-in for D1); `web/api.js`, `web/config.js`, `web/_headers`. No runtime or package dependencies.

## Run and test (from the project root, Node 22+)
- Preview, sample data: `python3 -m http.server 8000 -d web`
- With backend: `node scripts/dev-server.mjs`, open http://localhost:8000 (sample places, in-memory database, new key each start; needs a browser with push support, since the page checks for it)
- `node --test tests/api.test.mjs`
- `python3 tests/smoke.py` and `python3 tests/integration.py` (Playwright, test tool only)

## Security measures
- 256-bit random token, only its SHA-256 stored; every query is scoped to the record it selects.
- Push address: host allow-list, AES-GCM encrypted with the record id bound in, separate keyed hash for matching. Keys derived from `DATA_KEY` with HKDF.
- Unknown fields rejected; only known place ids; parameterized SQL; 4 KB body limit.
- Generic errors; logs carry only an error class name.
- Origin check, no cookies, restrictive headers and CSP.
- Sign-up and activation closed unless switched on.
- Token kept in IndexedDB: any script running on the site's origin could read it, so no third-party scripts.

## Test results, 2026-12-30
| Test | Result |
|---|---|
| `tests/api.test.mjs` (Node SQLite stand-in) | 17/17 passed |
| `tests/integration.py` (Chromium + dev server) | 21/21 passed |
| `tests/smoke.py` (Stage 2 preview) | 27/27 passed |
| Manual requests on local workerd and D1 (Wrangler 4.172.1, installed temporarily outside the project): migration, seed, create, activate, read, move, change, status, history, delete, reuse of token, scheduled cleanup, static page | All returned the expected status codes |

## Known limitations
- **R1-R4 (CPU, raw grid data, send rate, zone filtering) are still untested.** CPU time of these API routes is also unmeasured; local timings are not CPU measurements.
- Nothing has run on Cloudflare. The importer has not seen real Census files.
- No push subscription, service worker, monitoring or notifications. The dashboard always says status unknown.
- **Activation design gap:** a push with no content cannot carry a secret, so "the device fetched the test message" does not prove the push arrived; the client already holds the token. Stage 6 must at least require the push service to accept the test send, or use an encrypted payload.
- Someone who knows a browser's push address could replace its subscription.
- Abuse: many addresses could fill the 100 pending slots for up to 24 h, or use up free daily request and write quotas. Every accepted bad-token or sign-up attempt writes to D1.
- No rotation procedure for `DATA_KEY`; changing it makes stored push addresses unreadable.
- Owner "pause sending" switch belongs to Stage 4-6.
- Accessibility and real devices not tested.

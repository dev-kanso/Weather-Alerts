# Stage 8 security review
Scope: backend, migrations, frontend, service worker, config, repository files. Code review plus local tests. Not a penetration test.

## Fixed
| Severity | Finding | Fix |
|---|---|---|
| High | A never-activated record could `PUT /api/subscription/endpoint` with another person's push address and delete their subscription and history. Needs knowledge of that address, which is secret. | Only active records may replace an address (409 otherwise). |
| Low | `/api/push/pending` could return a queued alert after it expired. | Expired items are filtered out. |

## Checked, no defect found
Bearer token (256-bit, only the hash stored); per-record authorization; exact-field input validation; bound SQL parameters; push host allow-list and no redirect following; AES-GCM endpoint encryption bound to the record id; origin check and no cookies (so no CSRF path); generic errors; logs carry codes and counts only; output escaping of NWS text; CSP; no email field accepted; secret pattern search of the project files found no keys.

## Open
| Severity | Risk | Recommendation |
|---|---|---|
| Medium | About 20 network addresses can fill the 100 pending sign-ups and block new ones for up to 24 h. | Shorten pending life to about 1 h, or require the test push before storing. |
| Low | Activation is limited only by the general 60 writes per hour. It can push only to the record's own address. | Apply the test-push limit. |
| Low | An active subscriber can point their record at another allow-listed push address they know; this removes the other record. Same secrecy assumption. | Require a test push on address change. |
| Unverified | Behaviour and headers on Cloudflare (`_headers`, client IP header, log retention). | Check in Stage 9 test environment. |

## Dependencies
The app has no package dependencies, so there is nothing to scan in shipped code. Wrangler and Playwright are unpinned tools and were not audited.

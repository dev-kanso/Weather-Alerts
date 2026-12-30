# Project Status

Last updated: 2026-12-30

## Current stage
Stage 10, maintenance and operations: **done** (2026-12-30), awaiting owner review. **This was the final planned development stage.** Development complete; **not production-ready; nothing deployed or activated.** See FINAL_AUDIT.md.

## Overall status
Local only: Node 88/88, smoke 27/27, integration 21/21, dashboard 13/13. Workerd/D1 and Wrangler dry-run were last run at Stage 9, before the Stage 10 code changes.
Added: `/api/health`, `check_health.py`, `diagnose.py`, migration 0005, operating documents. Fixed: four issues listed in FINAL_AUDIT.md.

## Approved architecture
None formally approved. The proposed docs/ARCHITECTURE.md is the working basis.

## Completed
- Stages 0 to 6 as described in their documents; Stage 7 evaluated and email excluded; Stage 8 above.

## Next exact task
No further stage is planned. Owner: review FINAL_AUDIT.md, then decide whether to authorize a preview test account. Run the CPU measurement first.

## Stage 6
- Done: see WEB_PUSH_SETUP.md, PUSH_OPERATIONS.md, BROWSER_COMPATIBILITY.md.
- Tests 2026-12-30: `node --test tests/*.test.mjs` 73/73, smoke 27/27, browser integration 21/21 (development mode).
- Not verified: real push services, devices, Workers, D1 (migration 0004 ran on Node SQLite only).
- Open: decisions 55 and 56.

Stage 5 details, tests and limits: STAGE_5_VERIFICATION.md.

### Completed in Stage 5
Rules, severity, per-subscriber eligibility, event lifecycle, duplicate prevention, migration 0003, monitor integration.

### Limitations and risks
- CPU: decision 50.
- A cancelled alert that simply disappears from NWS gets no cancellation notice.
- Forecast thunderstorm and flood triggers and observations are unsupported; event names not checked against the NWS list.
- Events are not shown on the dashboard.

### Stage 5 owner decisions
43 (privacy wording), 44 (severity bands), 47 (observations), 49, 50 (CPU), and where the dashboard work belongs.

## Blockers
None for building Stage 5 locally. Before launch:
- **CPU limit (R1): at risk.** First forecast calculation took 11-12 ms in Node against a 10 ms limit. Needs a real Workers test.
- No real NWS response has been tested. Unit codes, sizes and zone filtering (R2, R4) need a check.
- R3 (send rate) untested. Terms review (R5, R6) and real Census import still open.

## Not done
- No **active** owner alert if monitoring stops (R12): health check and example workflow exist. No polygon matching.

## Owner decisions needed
1. Approve or change DECISIONS.md. Note 24 and 39. No provider is formally approved; NWS was used as the working basis.
2. Choose the contact address (and public name) for the NWS User-Agent.
3. Approve a test account and the limit tests.
4. Approve one manual, low-volume check against the real NWS API.
5. Confirm the dashboard built in Stage 8 (decision 58) and the privacy wording (59).
6. Still open: push activation proof, stays-free confirmation, Census files, privacy/legal review.

## Tests actually run
- Stage 5B: Node 61/61, browser integration 21/21, smoke 27/27, monitor on local workerd and D1 with mocked NWS.
- Stage 5A: `node --test tests/*.test.mjs` 50/50 (3 new), plus a mocked end-to-end monitor run (second and later runs made no changes). Browser tests not rerun.
- 2026-12-30: API 17/17, monitor 30/30 (47 in `node --test`), browser integration 21/21, Stage 2 smoke 27/27.
- Monitor run twice on local workerd and D1 (Wrangler 4.172.1) with mocked NWS; status returned current data.
- CPU measured in Node only. No real NWS request, no Cloudflare run.

## External services and accounts
None connected, configured, changed or deployed.

## Cost and billing status
- Paid service enabled: No
- Billing information entered: No
- Free-tier limits reviewed: Partly (several figures third-party)

## Approval gates
Architecture, providers and licences, external accounts, deployment, live notifications: all Pending.

## Known issues
Open risks R1-R13 in PRODUCT_REQUIREMENTS.md section 11. R1 could change the design. Limits of monitoring: FAILURE_HANDLING.md.

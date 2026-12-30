# Stage 8 test plan
All local: in-memory SQLite, mocked NWS and push service, Chromium. No external service contacted by the app or tests.

| Layer | Command (project root) | Covers |
|---|---|---|
| Unit and integration | `node --test tests/*.test.mjs` | API, validation, isolation, monitor, rules, lifecycle, Web Push, Stage 8 regressions and one journey |
| Browser, sample mode | `python3 tests/smoke.py` | Screens and preview states |
| Browser, connected mode | `python3 tests/integration.py` | Sign-up to deletion |
| Browser, live dashboard | `python3 tests/dashboard.py` | Fresh, stale, unknown, partial, offline, escaping |
| Accessibility (one-off) | axe-core 4.10.2 in Chromium, light and dark, 320 px (script not kept in the project) | Automated rules only |

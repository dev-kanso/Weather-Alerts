# Frontend implementation (Stage 2)
Plain HTML, CSS and JavaScript. No dependencies or build step.

## Run and test (from the project root)
- Run: `python3 -m http.server 8000 -d web`, then open http://localhost:8000
- Previews: `?nopush`, `?ios`; on-screen "Preview state/outcome" menus (remove at integration).
- Test: `python3 tests/smoke.py` (test tool only: Playwright with Chromium). Syntax: `node --check web/app.js`

## Components
- `web/index.html`: page shell, sample-data banner, CSP, footer.
- `web/app.css`: responsive light/dark styles; solid frame = official, dashed = forecast.
- `web/app.js`: hash-routed screens S1-S9, validation, states.
- `web/mock.js`: invented places and alerts.

## Tests run 2026-12-30
`tests/smoke.py`: 27/27 passed (headless Chromium). The first run found a field name collision, fixed; three later failures were test timing, fixed.
Code and pages are about 7.6 KB gzipped.

**Not tested:** screen reader, full keyboard pass, contrast measurement, 200% zoom, desktop-width visual review, real phones, other browsers. No linter beyond syntax checks.

## Limitations
- Nothing persists; reload restarts setup. Only four sample places.
- Dashboard alerts are fixed samples and ignore the chosen categories and thresholds.
- History items expand in place. Privacy text is a short draft with no contact.
- Not built: manifest, service worker, push permission, state place files.

## For later stages
- API: places, subscribe, settings, history, status, delete (repeat all validation server-side).
- Use server time to judge data age (the preview uses the device clock).
- IndexedDB token, real state files, pilot-full check when location opens.
- Stage 6: manifest, service worker, permission prompt, test push, permission-removed recovery.

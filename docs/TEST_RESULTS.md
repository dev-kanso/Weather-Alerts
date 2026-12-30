# Stage 8 test results (2026-12-30, Node 22.24.0)

## Passed
- Before changes: Node 73/73, smoke 27/27, browser integration 21/21.
- After changes: Node 76/76, smoke 27/27, browser integration 21/21, dashboard 11/11.
- axe-core: no violations on home, place, choices, review, dashboard, history, settings, privacy (light and dark).
- Contrast of error, muted and link text on page background: 6.1:1 to 10:1.
- Page files: about 37 KB raw, 13 KB gzipped together (target 100 KB).

## Failed
- CPU target (R1): first forecast calculation about 16 ms in Node (limit 10 ms); warm about 1 ms. Synthetic data, not a Workers measurement.
- Q7 (all sends attempted within 5 minutes for 100 subscribers): by design 5 per one-minute run, so about 20 minutes. Found by code reading.

## Not tested
Real NWS responses; Cloudflare Workers, D1 and cron (not rerun this stage); migration 0004 on D1; real push services and devices; iOS Home Screen install; screen readers; manual keyboard-only walkthrough; 200% zoom; real Census import; database restore procedure; load or large-event simulation.

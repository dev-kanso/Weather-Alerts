# Stage 6 — Web Push notifications

## Prompt to give Claude

Read all current project documentation and inspect the existing code. Implement Web Push only, using the approved architecture and current browser standards.

### Requirements

- HTTPS in deployed environments.
- Minimal service worker.
- User-initiated permission request only.
- Push subscription creation and removal.
- VAPID authentication.
- Secure server-side subscription storage.
- Server-side push delivery.
- Expired or invalid subscription cleanup.
- Delivery attempt logging.
- Link each notification to relevant event details.
- Respect user preferences and duplicate suppression.

The service worker must not poll weather data, continuously execute scripts, request GPS, or perform unrelated background work.

### Device behavior

Document actual compatibility and limitations for:
- Android browsers.
- iOS Safari and Home Screen web apps.
- Desktop browsers.

Explain that iOS web push requires an eligible version of iOS, an added-to-Home-Screen web app, and explicit permission. Do not promise guaranteed delivery.

### Test mode

Provide a safe test-notification function that is clearly separated from live weather alerts and cannot accidentally message all subscribers.

### Deliverables

Create:
- `docs/WEB_PUSH_SETUP.md`
- `docs/BROWSER_COMPATIBILITY.md`
- `docs/PUSH_OPERATIONS.md`
- Update `PROJECT_STATUS.md` and `DECISIONS.md`.

Do not deploy or activate public live notifications without owner approval. Run available tests and report actual results. Stop for review.

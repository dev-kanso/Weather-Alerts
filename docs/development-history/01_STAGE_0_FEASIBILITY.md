# Stage 0 — Feasibility, provider research, and architecture

## Prompt to give Claude

You are the technical architect for the project described in `00_PROJECT_BRIEF.md`.

Complete Stage 0 only. Do not write application code, create external accounts, change settings, deploy anything, or enable live notifications.

### Research tasks

Use current official documentation and terms, not memory or assumptions. Cite the official sources and record the date checked.

Evaluate:
1. GitHub source control and the suitability/limitations of GitHub Pages.
2. Cloudflare Pages, Workers, Cron Triggers, and D1, including current free limits and billing/upgrade behavior.
3. National Weather Service API: access, data coverage, request guidance, reliability, and public-use conditions.
4. Open-Meteo: forecast capability, free-tier limits, non-commercial terms, attribution, and whether this exact public notification service is permitted.
5. At least two alternative forecast providers, if relevant.
6. Web Push: VAPID, service workers, browser support, Android behavior, iOS Home Screen requirement, and delivery limitations.
7. Email: whether any free provider permits transactional messages to public users at the anticipated scale. Do not assume a free personal mailbox is suitable for bulk or transactional delivery.
8. SMS: establish whether a legitimate sustainable zero-cost option exists; otherwise exclude it.
9. Geocoding: authorized options for converting city/state or ZIP into coordinates and weather-alert zones.
10. Security, privacy, retention, and account deletion requirements.

### Architecture requirements

Recommend an architecture where:
- The static website is separate from the backend.
- Scheduled monitoring runs server-side.
- Weather provider integrations are replaceable.
- Official alerts and forecast-derived triggers remain distinguishable.
- The phone does not poll weather data.
- Push subscriptions and secrets are stored securely.
- Monitoring failures are visible and do not get interpreted as safe weather.

### Required deliverables

Create or update:
- `docs/ARCHITECTURE.md`
- `docs/PROVIDER_RESEARCH.md`
- `docs/COST_AND_LIMITS.md`
- `docs/SECURITY_PRIVACY_PLAN.md`
- `PROJECT_STATUS.md`
- `DECISIONS.md`

For every service, identify free limits, licensing, public-use rights, attribution, data retention, and what happens if the limit is exceeded. Explicitly flag uncertainty.

### Decision report

Recommend the simplest sustainable free architecture. Rank choices by reliability, cost, ease of implementation, maintenance, privacy, and long-term sustainability.

Do not present a free tier as unlimited. Do not assume public use is permitted merely because the source is open or the project is open source.

Stop after presenting the report and wait for the project owner's approval before Stage 1.

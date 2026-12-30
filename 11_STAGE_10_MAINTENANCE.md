# Stage 10 — Maintenance and future development

## Prompt to give Claude

Review the deployed or deployment-ready application and prepare a low-maintenance operating plan.

Do not add features or change production without approval.

### Maintenance plan

Document:
- How to check whether scheduled monitoring is running.
- How to identify provider outages.
- How to review notification failures.
- How to inspect free-tier usage.
- How to avoid accidental paid upgrades.
- How to rotate secrets.
- How to handle expired push subscriptions.
- How to update dependencies safely.
- How to back up and restore data where supported.
- How to respond to a security issue.
- How to pause notifications safely.

### Future features

Evaluate, but do not automatically implement:
- Multiple saved locations.
- Additional authorized weather providers.
- International coverage.
- Additional notification channels.
- User-defined quiet hours.
- Daily or weekly summaries.
- Weather history and trends.
- Optional severe-weather preparedness resources.

Rank future features by user value, complexity, cost, reliability, and maintenance burden.

### Deliverables

Create:
- `docs/MAINTENANCE_GUIDE.md`
- `docs/INCIDENT_RESPONSE.md`
- `docs/FUTURE_ROADMAP.md`
- Update `PROJECT_STATUS.md` and `DECISIONS.md`.

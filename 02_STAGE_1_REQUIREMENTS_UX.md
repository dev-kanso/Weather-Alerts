# Stage 1 — Product requirements and user experience

## Prompt to give Claude

Read:
- `00_PROJECT_BRIEF.md`
- `PROJECT_STATUS.md`
- `DECISIONS.md`
- `docs/ARCHITECTURE.md`
- `docs/PROVIDER_RESEARCH.md`
- `docs/COST_AND_LIMITS.md`

Use the approved architecture only. If a required decision is not approved, identify it rather than guessing.

Complete Stage 1: turn the project brief into implementable product requirements and a simple user experience. Do not deploy or connect external services.

### Define

1. Primary user journeys: visit, register location, choose channels, configure alerts, confirm subscription, receive alert, view history, change settings, unsubscribe, delete account.
2. Screen-by-screen requirements.
3. Mobile-first wireframes in text or simple diagrams.
4. Form fields and validation.
5. Default alert preferences and how users change thresholds.
6. Clear explanation of official alerts versus forecast-derived triggers.
7. Accessibility and low-bandwidth requirements.
8. Privacy notices and consent points.
9. Error and empty states, including stale weather data and unavailable providers.
10. User-facing wording that avoids implying guaranteed delivery or official emergency authority.

### Acceptance criteria

Write testable acceptance criteria for each user journey. Define what counts as a successful first release and what is explicitly deferred.

### Deliverables

Create:
- `docs/PRODUCT_REQUIREMENTS.md`
- `docs/USER_FLOWS.md`
- `docs/UX_WIREFRAMES.md`
- `docs/ACCEPTANCE_CRITERIA.md`
- Update `PROJECT_STATUS.md` and `DECISIONS.md`.

Do not add features simply because they are easy to code. Keep the initial product small and useful. Stop for owner review before Stage 2.

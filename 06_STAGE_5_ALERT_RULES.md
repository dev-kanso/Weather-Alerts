# Stage 5 — Weather event rules and lifecycle

## Prompt to give Claude

Read the project brief, requirements, approved provider documentation, database schema, and current code. Preserve existing working components.

Implement Stage 5 only: the event classification and alert evaluation engine.

### Supported categories

- Extreme heat.
- Extreme cold.
- Heavy rain.
- High winds and gusts.
- Thunderstorms.
- Flooding.
- Snow, ice, and freezing rain.
- Relevant official advisories, watches, and warnings.

Only implement categories supported by the approved data sources. Clearly identify unsupported categories.

### Rules

- Allow user-configured thresholds where meaningful.
- Provide sensible defaults.
- Document units, time windows, and threshold semantics.
- Distinguish observed, forecast, and officially issued information.
- Avoid alerting on insignificant routine changes.
- Do not invent precision that the source data does not support.

### Event lifecycle

Implement:
- New event detection.
- Duplicate prevention.
- Event updates.
- Severity escalation.
- Cancellation.
- Expiration.
- Re-notification rules.
- Per-user notification eligibility.

Use stable event identifiers and idempotent processing where possible.

A single weather event must not create repeated notifications on every scheduled check.

### Safety wording

Do not label a forecast-derived threshold as an official warning. Preserve official alert language and source links. The product supplements, not replaces, official emergency systems.

### Deliverables

Create:
- `docs/ALERT_RULES.md`
- `docs/EVENT_LIFECYCLE.md`
- `docs/THRESHOLD_DEFAULTS.md`
- Test cases covering normal, boundary, duplicate, update, cancellation, and stale-data scenarios.
- Update `PROJECT_STATUS.md` and `DECISIONS.md`.

Run tests and report actual results. Stop before live notification delivery.

# Stage 4 — Weather providers and scheduled monitoring

## Prompt to give Claude

Read all current project documentation and inspect the current implementation. Preserve working code. Use only providers and usage patterns approved in `DECISIONS.md`.

Implement Stage 4 only.

### Provider adapters

Create separate, replaceable adapters for:
- National Weather Service official alerts, if approved and applicable.
- The approved forecast provider.

Do not scrape websites or use undocumented/private endpoints. Respect provider request guidance, rate limits, attribution, caching, and licensing.

### Scheduled monitoring

Implement server-side scheduled checks using the approved scheduler.

The phone must never be responsible for weather polling.

The monitor should:
1. Load active subscribed locations and preferences efficiently.
2. Fetch relevant provider data.
3. Validate and normalize responses.
4. Store the last successful retrieval/check time.
5. Detect provider failures and malformed or missing data.
6. Apply safe retry/backoff behavior.
7. Avoid excessive API requests by grouping locations or caching where permitted.
8. Record monitoring failures.

Do not interpret missing or stale data as safe weather.

### Official alert handling

Preserve the original issuing authority, alert identifier, classification, timestamps, affected area, description, and official link where available.

Keep official alerts separate from forecast-derived conditions.

### Deliverables

Create:
- `docs/WEATHER_PROVIDER_ADAPTERS.md`
- `docs/SCHEDULED_MONITORING.md`
- `docs/FAILURE_HANDLING.md`
- Update `PROJECT_STATUS.md` and `DECISIONS.md`.

Include test fixtures or mocked responses. Do not enable live notifications or deploy. Report which checks were actually run. Stop for review.

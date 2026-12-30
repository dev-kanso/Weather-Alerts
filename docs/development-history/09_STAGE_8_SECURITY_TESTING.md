# Stage 8 — Security, privacy, accessibility, and testing

## Prompt to give Claude

Conduct a structured quality review of the current implementation. Do not deploy or enable live public notifications.

### Functional tests

Test:
- Location registration and validation.
- Location updates.
- Preference changes.
- Forecast retrieval.
- Official alert ingestion.
- Weather thresholds.
- New event detection.
- Duplicate suppression.
- Updates and escalations.
- Cancellations and expirations.
- Push subscription and unsubscribe.
- Email only if implemented.
- Account deletion.
- Provider outage and stale data behavior.

### Security review

Check:
- No secrets in public repository or frontend bundles.
- Server-side authorization.
- User data isolation.
- Input validation.
- Rate limiting.
- CSRF or equivalent protections where applicable.
- Safe handling of push endpoints and subscription keys.
- Secure unsubscribe and deletion flows.
- Dependency vulnerabilities.
- Database access rules.
- Error messages that do not expose sensitive details.

### Privacy review

Confirm data minimization, retention, deletion, consent, and provider disclosures. Prepare plain-language privacy and terms documents for owner review. Do not claim legal compliance without qualified review.

### Accessibility and performance

Check keyboard use, semantic labels, contrast, screen-reader basics, mobile layout, page weight, and unnecessary dependencies.

### Reliability

Verify monitoring timestamps, failure logging, retry behavior, and that missing data is never silently interpreted as safe.

### Deliverables

Create:
- `docs/TEST_PLAN.md`
- `docs/TEST_RESULTS.md`
- `docs/SECURITY_REVIEW.md`
- `docs/PRIVACY_REVIEW.md`
- `docs/KNOWN_LIMITATIONS.md`
- Update `PROJECT_STATUS.md` and `DECISIONS.md`.

Report tested, untested, and failed items separately. Fix issues within scope, but do not deploy. Stop for owner review.

# Stage 7 — Optional email notifications (conditional)

## Prompt to give Claude

This stage is conditional. First verify that a provider exists whose current free plan and terms permit the intended public transactional notification service.

Do not proceed if the only available option requires payment, a credit card, a paid trial, or violates provider terms. In that case, document the limitation and leave email disabled.

If a suitable provider is verified and approved:

1. Implement email verification or confirmation as appropriate.
2. Send weather notifications only to opted-in users.
3. Include event category, location, severity, source, issue time, and a link to details.
4. Include a reliable unsubscribe mechanism.
5. Prevent duplicate emails.
6. Handle bounces, failures, and provider rate limits.
7. Keep API credentials server-side.
8. Never use a personal mailbox in a way that violates its terms or sending limits.

Push and email preferences must be independent.

Create:
- `docs/EMAIL_PROVIDER_REVIEW.md`
- `docs/EMAIL_IMPLEMENTATION.md` if implemented
- Update `PROJECT_STATUS.md` and `DECISIONS.md`.

Do not enable live email delivery until the owner approves the provider and test plan. Do not add SMS.

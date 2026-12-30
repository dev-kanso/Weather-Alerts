# Stage 3 — Backend, database, and location handling

## Prompt to give Claude

Read the current project documentation and inspect the existing code before changing anything. Preserve working code. Follow the approved architecture and free-tier constraints.

Implement Stage 3 only.

### Build

1. Minimal database schema for users/subscribers, locations, preferences, push subscriptions (if needed at this stage), weather events, and notification history.
2. Server-side API endpoints for registration, location updates, preferences, history, unsubscribe, and account deletion as appropriate to the approved authentication model.
3. Location resolution from city/state or ZIP using an authorized provider.
4. Validation for ambiguous, invalid, or unsupported locations.
5. Secure access controls so users can access only their own information.
6. Server-side secrets handling.
7. Basic rate limiting and input validation.

### Data minimization

Store only what is necessary. Document why each field is needed, how long it is retained, and how it is deleted.

Do not add unnecessary personal information or continuous location tracking.

### Reliability

Handle database and provider errors safely. Do not silently treat missing data as a normal result.

### Deliverables

Create:
- `docs/DATABASE_SCHEMA.md`
- `docs/API_SPECIFICATION.md`
- `docs/LOCATION_RESOLUTION.md`
- `docs/DATA_RETENTION.md`
- Update `PROJECT_STATUS.md` and `DECISIONS.md`.

Run tests and report actual results. Do not create external accounts, deploy, or activate live services without approval. Stop for review.

# Lightweight Weather Alerts — Project Kit

This kit is designed for staged development with Claude's free sessions. It avoids asking Claude to build the whole application in one conversation.

## How to use

1. Start with `00_PROJECT_BRIEF.md` and `01_STAGE_0_FEASIBILITY.md`.
2. Give Claude only the current stage prompt, not every future prompt.
3. At the end of each session, give Claude `SESSION_HANDOFF_PROMPT.md`.
4. Ask Claude to update `PROJECT_STATUS.md`, `DECISIONS.md`, and any relevant technical documents.
5. Download/save the updated files locally and provide them to Claude in the next session.
6. Do not approve paid services, account changes, deployments, or live notifications without reviewing them yourself.

## Suggested project folder

Keep these files in a local folder and, once a repository exists, store the project documentation in a `/docs` folder in the repository.

## Important cost rule

"Free to build" is not the same as "free to operate." Every provider, API, database, hosting service, email service, and scheduled job must be checked for current free-tier limits, licensing, public-use permission, and billing behavior before adoption.

## Initial technical direction (not yet approved)

- Source control: GitHub.
- Static website: investigate Cloudflare Pages.
- Scheduled backend: investigate Cloudflare Workers and Cron Triggers.
- Database: investigate Cloudflare D1.
- Official US alerts: National Weather Service API.
- Forecasts: investigate Open-Meteo and alternatives.
- Notifications: Web Push first; email only after verifying a genuinely sustainable free delivery option.
- SMS: exclude from the first release unless a verified zero-cost option is found.

Do not treat these as final decisions until Stage 0 validates them.

## Stage map

| Stage | Purpose | Required output |
|---|---|---|
| 0 | Feasibility and architecture | Approved architecture and cost/licensing report |
| 1 | Requirements and UX | User flows, wireframes, acceptance criteria |
| 2 | Repository and frontend foundation | Running local/static UI with mock data |
| 3 | Data and backend foundation | Database schema, location handling, secure backend |
| 4 | Weather providers and monitoring | Authorized data integrations and scheduled checks |
| 5 | Alert rules and event lifecycle | Threshold evaluation, severity, deduplication |
| 6 | Web Push | Push subscriptions and delivery |
| 7 | Email (conditional) | Email delivery only if free and permitted |
| 8 | Security, privacy, testing | Test results, policies, risk review |
| 9 | Deployment | Approved deployment and operational guide |
| 10 | Maintenance and future improvements | Monitoring, backups, change process |

## Non-negotiable product principles

- No native mobile app required.
- No continuous GPS or location tracking.
- No continuous weather polling from the phone.
- Server-side scheduled monitoring.
- User-entered location.
- User-controlled weather categories and thresholds.
- Official government warnings clearly distinguished from forecast-derived conditions.
- No scraping or undocumented/private endpoints.
- No advertising or tracking.
- No paid subscriptions, paid APIs, mandatory billing, or automatic upgrades.
- No external account changes, deployment, or live notification activation without explicit owner approval.
- Never claim delivery is guaranteed or that the service replaces official emergency alert systems.

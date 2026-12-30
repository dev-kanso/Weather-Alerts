# Stage 9 — Deployment preparation and launch

## Prompt to give Claude

Prepare the application for deployment using only the approved free architecture.

Do not deploy until the owner explicitly approves the final deployment checklist.

### Before deployment

Verify:
- All provider licenses and free-tier permissions remain valid.
- No paid plan or billing requirement has been introduced.
- Secrets are configured through the approved secure mechanism.
- Production environment variables are documented.
- Database migrations are ready.
- Domain and HTTPS requirements are understood.
- Push subscription flow is ready.
- Test notification flow is safe.
- Privacy policy and terms are ready for owner review.
- Monitoring and failure visibility are in place.
- Backups and recovery steps are documented where supported.

### Deployment guide

Write beginner-friendly instructions for:
1. Creating or selecting the repository.
2. Configuring the approved hosting project.
3. Configuring backend and database.
4. Setting secrets safely.
5. Running migrations.
6. Deploying a preview.
7. Testing the preview.
8. Deploying production after approval.
9. Verifying push behavior on supported devices.
10. Rolling back a failed deployment.

Clearly identify which steps require the owner to click, sign in, grant permissions, or approve terms.

### Deliverables

Create:
- `docs/DEPLOYMENT_GUIDE.md`
- `docs/PRODUCTION_CHECKLIST.md`
- `docs/ROLLBACK_GUIDE.md`
- Update `PROJECT_STATUS.md` and `DECISIONS.md`.

Stop and request explicit approval before any production deployment or live notification activation.

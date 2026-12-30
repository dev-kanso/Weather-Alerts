# Stage 2 — Repository and frontend foundation

## Prompt to give Claude

Read the project brief, approved architecture, product requirements, acceptance criteria, project status, and decision log.

Implement Stage 2 only: the frontend foundation.

### Requirements

- Use the approved stack.
- Build a responsive, accessible, lightweight website.
- Implement landing, location setup, notification preferences, dashboard, history, and settings screens to the extent supported by the current stage.
- Use clearly labelled mock data where backend data is not yet available.
- Do not imply that mock alerts are live.
- Keep dependencies minimal.
- Do not add advertising, analytics, trackers, unnecessary animations, or large UI frameworks without a documented reason.
- Keep secrets out of the frontend.
- Do not deploy.

### Engineering practices

- Use a clear, maintainable folder structure.
- Add setup and local development instructions.
- Add basic linting or validation if the approved stack supports it without paid services.
- Include accessible labels, keyboard navigation, and responsive layouts.
- Explain how to run and test the site locally.

### Deliverables

Provide the complete changed file list, explain each major component, and update:
- `docs/FRONTEND_IMPLEMENTATION.md`
- `PROJECT_STATUS.md`
- `DECISIONS.md`

Run available local checks and report actual results. Do not claim a test passed unless it was run.

Stop before backend integration or deployment.

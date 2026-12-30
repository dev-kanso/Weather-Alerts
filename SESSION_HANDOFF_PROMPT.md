# Reusable prompt — End-of-session handoff

Use this at the end of every Claude session, especially before the free session limit is reached.

You are preparing this project for continuation in a separate conversation. Do not assume the next conversation will have access to this chat.

1. Summarize exactly what was completed in this session.
2. List every file created, edited, or deleted.
3. Record commands and tests actually run, with their real outcomes.
4. List incomplete work and known defects.
5. Identify decisions made, decisions still pending, and any assumptions.
6. Record any external services, accounts, permissions, or settings touched. If none, say none.
7. Confirm whether any billing, deployment, live notification, or external account change occurred. If none, say none.
8. Update `PROJECT_STATUS.md` with:
   - Current stage.
   - Completed tasks.
   - In-progress tasks.
   - Next exact task.
   - Blockers.
   - Test status.
   - Approval status.
9. Update `DECISIONS.md` with decisions and rationale. Mark unapproved recommendations as PROPOSED, not APPROVED.
10. Update the relevant `docs/` files so they reflect the current implementation, not an outdated plan.
11. Produce a concise `NEXT_SESSION_PROMPT.md` that tells the next Claude conversation exactly what to read and what single task to perform next.
12. Do not start the next stage.

The handoff must be self-contained. Do not rely on phrases such as "as discussed above" or "see previous chat." Do not claim that a feature works unless it has been implemented and tested.

At the end, list the exact files I should save or download and provide their complete contents when practical. Keep the handoff compact enough to fit into a free Claude session.

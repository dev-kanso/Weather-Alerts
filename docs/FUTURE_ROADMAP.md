# Future features (evaluated, none implemented)

Ratings are judgment, not measurement. Each needs your approval. **None should start before the launch blockers in FINAL_AUDIT.md are closed**: several add CPU or database load, which is already the main risk.

| Rank | Feature | User value | Complexity | Cost risk | Reliability effect | Upkeep | Note |
|---|---|---|---|---|---|---|---|
| 1 | Quiet hours | High | Low-Medium | None | Risk of muting an urgent warning; warnings should bypass | Low | Stores new data: update notice |
| 2 | Preparedness links | Medium | Low | None | None | Low (check links) | Link to official pages only |
| 3 | Multiple places | High | Medium-High | Free limits | More load per person; lowers capacity | Medium | Revisit data model and cap |
| 4 | Daily or weekly summary | Medium | Medium | Free limits | A burst of sends at one hour, at 5 per minute | Medium | Capacity first |
| 5 | Second provider (MET Norway, IPAWS) | Medium (resilience) | High | None expected | Better in outages, if well tested | High | IPAWS needs an application |
| 6 | Email | Medium | Medium | Domain cost likely | Adds a channel | High | Excluded at Stage 7 |
| 7 | History and trends | Low | Medium | Storage, writes | Neutral | Medium | Conflicts with data minimization |
| 8 | International coverage | Low for current users | Very high | Unknown | New sources and rules | Very high | Outside the brief's scope |

Closer to fixes than features, and worth more than any row above: faster sending, a notice on the dashboard when notifications are paused, and an approved outage check.

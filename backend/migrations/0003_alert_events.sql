-- Stage 5: per-subscriber alert events and their change log. Times are Unix seconds (UTC).
CREATE TABLE alert_events (
  subscription_id TEXT NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  event_id   TEXT NOT NULL,
  place_id   TEXT NOT NULL,
  source     TEXT NOT NULL CHECK (source IN ('nws_official','app_forecast','app_observation')),
  state      TEXT NOT NULL CHECK (state IN ('active','cancelled','expired','resolved')),
  revision   INTEGER NOT NULL,
  notified   INTEGER NOT NULL,   -- 1 once any change was eligible to send
  record     TEXT NOT NULL,      -- normalized alert record (JSON)
  updated_at INTEGER NOT NULL,
  closed_at  INTEGER,
  PRIMARY KEY (subscription_id, event_id)
) WITHOUT ROWID;

-- One row per meaningful change. Stage 6 reads rows with notify = 1.
CREATE TABLE alert_changes (
  subscription_id TEXT NOT NULL,
  event_id  TEXT NOT NULL,
  revision  INTEGER NOT NULL,
  change    TEXT NOT NULL,
  notify    INTEGER NOT NULL,
  at        INTEGER NOT NULL,
  PRIMARY KEY (subscription_id, event_id, revision),
  FOREIGN KEY (subscription_id, event_id) REFERENCES alert_events(subscription_id, event_id) ON DELETE CASCADE
) WITHOUT ROWID;

-- Stage 6: Web Push delivery. Times are Unix seconds (UTC).
-- A test waiting to be shown; set only by the owner of the subscription.
CREATE TABLE push_tests (
  subscription_id TEXT PRIMARY KEY REFERENCES subscriptions(id) ON DELETE CASCADE,
  at INTEGER NOT NULL
);
ALTER TABLE alert_changes ADD COLUMN handled_at INTEGER;
UPDATE alert_changes SET handled_at = at;                      -- never send a backlog
CREATE INDEX alert_changes_unhandled ON alert_changes(at) WHERE notify = 1 AND handled_at IS NULL;
-- notifications is now both the send queue and the history.
ALTER TABLE notifications ADD COLUMN status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('queued','sent','failed'));
ALTER TABLE notifications ADD COLUMN event_id TEXT;
ALTER TABLE notifications ADD COLUMN change TEXT;
ALTER TABLE notifications ADD COLUMN expires_at INTEGER;
ALTER TABLE notifications ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE notifications ADD COLUMN next_attempt_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE notifications ADD COLUMN fetched_at INTEGER;       -- shown by the service worker
CREATE INDEX notifications_queued ON notifications(next_attempt_at) WHERE status = 'queued';
-- No endpoint or response text is ever logged.
CREATE TABLE delivery_attempts (
  id              INTEGER PRIMARY KEY,
  subscription_id TEXT NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  at              INTEGER NOT NULL,
  kind            TEXT NOT NULL CHECK (kind IN ('alert','test')),
  outcome         TEXT NOT NULL CHECK (outcome IN ('accepted','gone','rejected','retry')),
  status          INTEGER
);

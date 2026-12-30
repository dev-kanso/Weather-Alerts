-- Stage 4: scheduled monitoring. All times are Unix seconds (UTC).
-- Nothing wrote to the three recreated tables before Stage 4, so dropping them loses nothing.

ALTER TABLE locations ADD COLUMN fire_zone TEXT;
ALTER TABLE locations ADD COLUMN point_next_at INTEGER NOT NULL DEFAULT 0; -- earliest next /points try after a failure
ALTER TABLE locations ADD COLUMN point_fail_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE locations ADD COLUMN point_error TEXT;

-- One row per NWS message; the zones it covers are in alert_zones. Messages never change once stored.
DROP TABLE official_alerts;
CREATE TABLE official_alerts (
  id           TEXT PRIMARY KEY,
  event_key    TEXT NOT NULL,       -- VTEC office.phenomenon.significance.number, else id
  event        TEXT NOT NULL,       -- NWS wording, unchanged
  issuer       TEXT NOT NULL,
  headline     TEXT,
  body         TEXT NOT NULL,
  instruction  TEXT,
  area         TEXT,
  severity     TEXT,
  urgency      TEXT,
  certainty    TEXT,
  message_type TEXT NOT NULL,
  vtec         TEXT,
  refs         TEXT NOT NULL,       -- JSON list of earlier message ids
  geometry     TEXT,                -- warning polygon (GeoJSON) when NWS sends one
  source_url   TEXT NOT NULL,
  issued_at    INTEGER NOT NULL,
  onset_at     INTEGER,
  ends_at      INTEGER,
  expires_at   INTEGER NOT NULL
);
CREATE INDEX official_alerts_expiry ON official_alerts(expires_at);

CREATE TABLE alert_zones (
  zone     TEXT NOT NULL,
  alert_id TEXT NOT NULL REFERENCES official_alerts(id) ON DELETE CASCADE,
  ended_at INTEGER,                 -- set when a complete check no longer lists it
  PRIMARY KEY (zone, alert_id)
) WITHOUT ROWID;
CREATE INDEX alert_zones_alert ON alert_zones(alert_id);

-- WITHOUT ROWID: one row written per insert, to stay within the D1 daily write limit.
DROP TABLE forecast_events;
CREATE TABLE forecast_events (
  place_id   TEXT NOT NULL REFERENCES locations(place_id) ON DELETE CASCADE,
  category   TEXT NOT NULL,
  metric     TEXT NOT NULL,
  date       TEXT NOT NULL,         -- local YYYY-MM-DD
  value      REAL NOT NULL,
  provider   TEXT NOT NULL,
  issued_at  INTEGER NOT NULL,      -- when NWS produced the grid
  fetched_at INTEGER NOT NULL,      -- when this value was last confirmed
  PRIMARY KEY (place_id, metric, date)
) WITHOUT ROWID;

-- Forecast status per place. Official alert status is kept per zone in monitor_state.
DROP TABLE feed_status;
CREATE TABLE feed_status (
  feed            TEXT NOT NULL,    -- 'forecast'
  place_id        TEXT NOT NULL REFERENCES locations(place_id) ON DELETE CASCADE,
  last_success_at INTEGER,          -- last COMPLETE result
  last_partial_at INTEGER,          -- last usable result with something missing
  last_attempt_at INTEGER NOT NULL,
  next_attempt_at INTEGER NOT NULL,
  fail_count      INTEGER NOT NULL DEFAULT 0,
  outcome         TEXT NOT NULL CHECK (outcome IN ('ok','partial','failed')),
  error           TEXT,             -- short code, never provider text
  missing         TEXT,             -- 'metric:date' list
  PRIMARY KEY (feed, place_id)
) WITHOUT ROWID;

-- One row: the run lock and the monitor's memory. data is JSON.
CREATE TABLE monitor_state (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  lock_until INTEGER NOT NULL,
  lock_token TEXT,
  data       TEXT NOT NULL
);
INSERT INTO monitor_state (id, lock_until, data) VALUES (1, 0, '{}');

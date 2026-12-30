-- Stage 3 schema. All times are Unix seconds (UTC).
-- Reference data (Census), no personal information.
CREATE TABLE places (
  id     TEXT PRIMARY KEY,          -- 'p:<GEOID>' place, 'z:<ZCTA>' ZIP area
  kind   TEXT NOT NULL CHECK (kind IN ('place','zip')),
  state  TEXT NOT NULL CHECK (length(state) = 2), -- first state; see states
  states TEXT NOT NULL,             -- comma list; a ZIP area can cross state lines
  name   TEXT NOT NULL,
  lat    REAL NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lon    REAL NOT NULL CHECK (lon BETWEEN -180 AND 180)
) WITHOUT ROWID;                     -- no separate key index: fewer D1 writes when seeding

-- One row per place in use. NWS grid and zones are filled in Stage 4.
CREATE TABLE locations (
  place_id      TEXT PRIMARY KEY REFERENCES places(id),
  county_zone   TEXT,
  forecast_zone TEXT,
  grid_id       TEXT,
  grid_x        INTEGER,
  grid_y        INTEGER,
  time_zone     TEXT,
  zones_checked_at INTEGER
);

CREATE TABLE subscriptions (
  id            TEXT PRIMARY KEY,   -- random, never sent to the client
  token_hash    TEXT NOT NULL UNIQUE,
  endpoint_hash TEXT NOT NULL,      -- keyed HMAC, for replacement
  endpoint_enc  TEXT NOT NULL,      -- AES-GCM
  place_id      TEXT NOT NULL REFERENCES locations(place_id),
  prefs         TEXT NOT NULL,      -- validated JSON
  status        TEXT NOT NULL CHECK (status IN ('pending','active')),
  created_at    INTEGER NOT NULL,
  activated_at  INTEGER
);
CREATE INDEX subscriptions_place ON subscriptions(place_id);
CREATE INDEX subscriptions_status ON subscriptions(status, created_at);
CREATE INDEX subscriptions_endpoint ON subscriptions(endpoint_hash);
CREATE UNIQUE INDEX subscriptions_active_endpoint ON subscriptions(endpoint_hash) WHERE status = 'active';

-- Official alerts and forecast triggers are deliberately separate tables.
CREATE TABLE official_alerts (
  id          TEXT PRIMARY KEY,
  event_key   TEXT NOT NULL,
  zone        TEXT NOT NULL,
  event       TEXT NOT NULL,        -- NWS wording, unchanged
  issuer      TEXT NOT NULL,
  severity    TEXT,
  urgency     TEXT,
  certainty   TEXT,
  message_type TEXT NOT NULL,
  body        TEXT NOT NULL,
  source_url  TEXT NOT NULL,
  issued_at   INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL
);
CREATE INDEX official_alerts_zone ON official_alerts(zone, expires_at);

CREATE TABLE forecast_events (
  place_id    TEXT NOT NULL REFERENCES locations(place_id) ON DELETE CASCADE,
  category    TEXT NOT NULL,
  metric      TEXT NOT NULL,
  date        TEXT NOT NULL,        -- local YYYY-MM-DD
  value       REAL NOT NULL,
  provider    TEXT NOT NULL,
  issued_at   INTEGER NOT NULL,
  PRIMARY KEY (place_id, metric, date)
);

CREATE TABLE feed_status (
  feed            TEXT NOT NULL,    -- 'alerts' or 'forecast'
  place_id        TEXT NOT NULL REFERENCES locations(place_id) ON DELETE CASCADE,
  last_success_at INTEGER,
  last_attempt_at INTEGER NOT NULL,
  PRIMARY KEY (feed, place_id)
);

CREATE TABLE notifications (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  subscription_id TEXT NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  event_key       TEXT NOT NULL,
  type            TEXT NOT NULL CHECK (type IN ('official','forecast')),
  title           TEXT NOT NULL,
  body            TEXT NOT NULL,
  source          TEXT NOT NULL,
  place_name      TEXT NOT NULL,
  sent_at         INTEGER NOT NULL,
  UNIQUE (subscription_id, event_key)
);
CREATE INDEX notifications_sent ON notifications(sent_at);
CREATE INDEX notifications_sub ON notifications(subscription_id, sent_at);

-- Short-lived abuse counters. Key is a keyed HMAC, never a raw IP address.
CREATE TABLE throttle (
  key          TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count        INTEGER NOT NULL,
  PRIMARY KEY (key, window_start)
) WITHOUT ROWID;

-- Lets deletions be re-applied after a database restore.
CREATE TABLE deletions (
  subscription_id TEXT PRIMARY KEY,
  deleted_at      INTEGER NOT NULL
);

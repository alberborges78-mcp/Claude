CREATE TABLE IF NOT EXISTS event_single_bindings (
  event TEXT NOT NULL REFERENCES event_open_admissions(event),
  sid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  username TEXT NOT NULL UNIQUE,
  ip TEXT NOT NULL,
  requested_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  claim_until INTEGER NOT NULL DEFAULT 0,
  prepared_mac TEXT,
  confirmed_at INTEGER,
  PRIMARY KEY (event, sid)
);
CREATE INDEX IF NOT EXISTS event_single_bindings_queue
  ON event_single_bindings(expires_at, claim_until, requested_at);

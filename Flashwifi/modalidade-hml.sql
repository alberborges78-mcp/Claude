-- Local HML only. Reapplying never changes an existing decision.
CREATE TABLE IF NOT EXISTS flash_mode (
  id INTEGER PRIMARY KEY CHECK(id=1),
  mode TEXT NOT NULL CHECK(mode IN ('paid','event','drain-paid','drain-event')),
  revision INTEGER NOT NULL DEFAULT 0,
  busy INTEGER NOT NULL DEFAULT 0 CHECK(busy>=0)
);
INSERT OR IGNORE INTO flash_mode(id,mode) VALUES (1,'paid');

CREATE TABLE IF NOT EXISTS flash_mode_audit (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  attempted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  finished_at TEXT,
  previous_mode TEXT,
  new_mode TEXT,
  requested_mode TEXT,
  requested_revision INTEGER,
  previous_revision INTEGER,
  new_revision INTEGER,
  result TEXT NOT NULL DEFAULT 'started'
);

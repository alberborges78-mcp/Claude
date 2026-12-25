CREATE TABLE IF NOT EXISTS manual_access (
  id TEXT PRIMARY KEY, device TEXT NOT NULL, client_key TEXT NOT NULL,
  mac TEXT NOT NULL, ip TEXT NOT NULL, name TEXT NOT NULL, reason TEXT NOT NULL,
  duration INTEGER NOT NULL CHECK(duration BETWEEN 60 AND 86400),
  operator TEXT NOT NULL, created_at INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending','granting','active','revoking','ended','expired','failed')),
  expires_at INTEGER, confirmed_at INTEGER, ended_at INTEGER,
  claim TEXT, claimed_at INTEGER, error TEXT, end_operator TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS manual_access_open
  ON manual_access(device, mac) WHERE status IN ('pending','granting','active','revoking');
CREATE INDEX IF NOT EXISTS manual_access_history ON manual_access(device, created_at DESC);

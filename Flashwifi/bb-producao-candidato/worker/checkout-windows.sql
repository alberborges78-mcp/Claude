CREATE TABLE IF NOT EXISTS checkout_windows (
  client_id TEXT PRIMARY KEY,
  id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  retry_at TEXT NOT NULL
);

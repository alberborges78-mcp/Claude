CREATE TABLE IF NOT EXISTS event_native_probe (
  challenge TEXT PRIMARY KEY,
  browser_hash TEXT NOT NULL,
  expires INTEGER NOT NULL,
  observed INTEGER NOT NULL DEFAULT 0,
  consumed INTEGER NOT NULL DEFAULT 0
);

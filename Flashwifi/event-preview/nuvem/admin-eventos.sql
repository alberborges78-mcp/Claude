CREATE TABLE IF NOT EXISTS event_admin_records (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  client TEXT NOT NULL,
  place TEXT NOT NULL,
  starts TEXT NOT NULL,
  ends TEXT NOT NULL CHECK (ends > starts),
  method TEXT NOT NULL,
  total INTEGER NOT NULL CHECK (total BETWEEN 0 AND 99999999999),
  CHECK ((total = 0 AND method = '') OR (total > 0 AND method <> ''))
);

CREATE TABLE IF NOT EXISTS event_admin_contracts (
  event TEXT PRIMARY KEY REFERENCES event_admin_records(id),
  issued TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS event_admin_receipts (
  id TEXT PRIMARY KEY,
  event TEXT NOT NULL REFERENCES event_admin_records(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL,
  received TEXT NOT NULL,
  balance INTEGER NOT NULL CHECK (balance >= 0)
);

CREATE INDEX IF NOT EXISTS event_admin_receipts_by_event ON event_admin_receipts(event);

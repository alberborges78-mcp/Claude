-- Decisões duráveis. Uma linha cancelada impede a chegada atrasada do mesmo ID.
CREATE TABLE IF NOT EXISTS event_guest_verify_receiver (
  singleton INTEGER PRIMARY KEY CHECK (singleton=1),
  identity TEXT NOT NULL
);
INSERT OR IGNORE INTO event_guest_verify_receiver VALUES (1,lower(hex(randomblob(16))));

CREATE TABLE IF NOT EXISTS event_guest_verify_inbox (
  id TEXT PRIMARY KEY NOT NULL,
  mode TEXT NOT NULL CHECK (mode='event'),
  revision INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind='guest_verify_v1'),
  device TEXT NOT NULL,
  event_device TEXT NOT NULL,
  receiver TEXT NOT NULL,
  entity TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('processed','canceled')),
  execution TEXT,
  CHECK ((outcome='processed') = (execution IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS event_guest_verify_revision ON event_guest_verify_inbox(device,revision);

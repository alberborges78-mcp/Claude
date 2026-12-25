CREATE TABLE IF NOT EXISTS event_admin_revised_contracts (
  event TEXT PRIMARY KEY REFERENCES event_admin_records(id),
  issued TEXT NOT NULL,
  details TEXT NOT NULL,
  received INTEGER NOT NULL CHECK (received >= 0)
);

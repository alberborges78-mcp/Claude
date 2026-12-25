CREATE TABLE IF NOT EXISTS event_portal_settings (
  event_id TEXT PRIMARY KEY REFERENCES event_admin_records(id),
  settings TEXT NOT NULL CHECK(length(settings)<=4096),
  updated_at TEXT NOT NULL
);

-- FlashWiFi Eventos HML: metadados das mídias do portal.
-- Binários permanecem exclusivamente no bucket R2 EVENT_MEDIA.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS event_portal_assets (
  asset_id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES event_admin_records(id) ON DELETE CASCADE,
  object_key TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/webp','image/jpeg','image/png')),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 153600),
  width INTEGER NOT NULL CHECK (width = 960),
  height INTEGER NOT NULL CHECK (height = 320),
  position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 2),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  etag TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(event_id, position)
);

CREATE INDEX IF NOT EXISTS event_portal_assets_event_enabled
  ON event_portal_assets(event_id, enabled, position);

-- Journal de compensa??o: objetos R2 ainda sem metadado confirmado.
CREATE TABLE IF NOT EXISTS event_portal_asset_orphans (
  object_key TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS event_portal_asset_orphans_created ON event_portal_asset_orphans(created_at);

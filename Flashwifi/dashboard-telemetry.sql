CREATE TABLE IF NOT EXISTS dashboard_telemetry (
  device TEXT NOT NULL,
  slot INTEGER NOT NULL,
  sampled_at INTEGER NOT NULL,
  uptime_seconds INTEGER NOT NULL,
  download_bytes INTEGER NOT NULL,
  upload_bytes INTEGER NOT NULL,
  snapshot TEXT NOT NULL,
  PRIMARY KEY (device, slot)
) WITHOUT ROWID;

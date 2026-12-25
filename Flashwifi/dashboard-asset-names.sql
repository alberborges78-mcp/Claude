CREATE TABLE IF NOT EXISTS dashboard_asset_names (
  device TEXT NOT NULL,
  asset_key TEXT NOT NULL,
  name TEXT NOT NULL CHECK(length(name) <= 80),
  PRIMARY KEY (device, asset_key)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, price_cents INTEGER NOT NULL,
  duration_seconds INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, plan_id TEXT NOT NULL REFERENCES plans(id), amount_cents INTEGER NOT NULL,
  duration_seconds INTEGER NOT NULL, client_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, expires_at TEXT
);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL UNIQUE REFERENCES orders(id),
  provider_payment_id TEXT UNIQUE, status TEXT NOT NULL DEFAULT 'pending', amount_cents INTEGER NOT NULL,
  confirmed_at TEXT
);
CREATE TABLE IF NOT EXISTS device_queue (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL UNIQUE REFERENCES orders(id), device_id TEXT NOT NULL DEFAULT 'FLASH-WIFI',
  client_id TEXT NOT NULL, duration_seconds INTEGER NOT NULL CHECK(duration_seconds > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','claimed','completed','failed')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, claimed_at TEXT, claim_token TEXT,
  acknowledged_at TEXT, result TEXT, attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT
);
CREATE TABLE IF NOT EXISTS access_grants (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL UNIQUE REFERENCES orders(id), client_id TEXT NOT NULL,
  started_at TEXT NOT NULL, ends_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active'
);
CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY, provider_event_id TEXT NOT NULL UNIQUE, processed_at TEXT
);
INSERT OR IGNORE INTO plans (id, name, price_cents, duration_seconds) VALUES
  ('1h','1 hora',500,3600), ('2h','2 horas',1300,7200), ('4h','4 horas',2500,14400);

CREATE TABLE IF NOT EXISTS starlink_settings (
 id INTEGER PRIMARY KEY CHECK(id=1), monthly_cents INTEGER NOT NULL DEFAULT 0,
 standby_cents INTEGER NOT NULL DEFAULT 3600, closing_day INTEGER NOT NULL DEFAULT 21,
 credit INTEGER NOT NULL DEFAULT 0, target_cents INTEGER NOT NULL DEFAULT 500
);
INSERT OR IGNORE INTO starlink_settings(id) VALUES(1);
CREATE TABLE IF NOT EXISTS starlink_cycles (
 start_date TEXT PRIMARY KEY, activation_date TEXT, pause_date TEXT,
 end_date TEXT NOT NULL, monthly_cents INTEGER NOT NULL,
 standby_cents INTEGER NOT NULL, credit INTEGER NOT NULL,
 estimate_cents INTEGER NOT NULL, actual_cents INTEGER,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS operational_expenses (
 id TEXT PRIMARY KEY, expense_date TEXT NOT NULL, description TEXT NOT NULL,
 amount_cents INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

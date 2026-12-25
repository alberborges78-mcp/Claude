CREATE TABLE IF NOT EXISTS order_contacts (order_id TEXT PRIMARY KEY REFERENCES orders(id), payer_email TEXT NOT NULL, plan_name TEXT NOT NULL);

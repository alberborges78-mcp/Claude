CREATE TABLE IF NOT EXISTS event_open_registrations (
  access_id TEXT PRIMARY KEY REFERENCES event_cloud_sessions(id),
  event TEXT NOT NULL REFERENCES event_open_admissions(event),
  sid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  name TEXT NOT NULL,
  phone_mask TEXT NOT NULL,
  email TEXT NOT NULL,
  email_tag TEXT NOT NULL,
  email_verified_at INTEGER,
  service_at INTEGER NOT NULL,
  service_version TEXT NOT NULL,
  service_source TEXT NOT NULL,
  service_purpose TEXT NOT NULL DEFAULT 'acesso-wifi-evento',
  marketing_consent INTEGER NOT NULL CHECK (marketing_consent IN (0,1)),
  marketing_consent_at INTEGER NOT NULL,
  marketing_consent_version TEXT NOT NULL,
  marketing_consent_source TEXT NOT NULL,
  marketing_purpose TEXT NOT NULL DEFAULT 'comunicacoes-marketing-evento',
  marketing_phone TEXT,
  phone_ciphertext TEXT,
  marketing_withdrawn_at INTEGER,
  marketing_withdrawn_source TEXT,
  CHECK (marketing_consent = 1 OR marketing_withdrawn_at IS NULL),
  CHECK ((marketing_withdrawn_at IS NULL) = (marketing_withdrawn_source IS NULL)),
  CHECK ((marketing_consent = 1 AND marketing_withdrawn_at IS NULL) = (marketing_phone IS NOT NULL)),
  UNIQUE (event,sid,epoch)
);

CREATE INDEX IF NOT EXISTS event_open_registration_admin ON event_open_registrations(event,access_id);

CREATE TABLE IF NOT EXISTS event_open_email_confirmations (
  access_id TEXT PRIMARY KEY REFERENCES event_open_registrations(access_id),
  token_hash TEXT NOT NULL,
  issued_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  window_start INTEGER NOT NULL,
  issued_count INTEGER NOT NULL CHECK (issued_count BETWEEN 1 AND 3),
  consumed_at INTEGER
);

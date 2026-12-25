-- Depois de modalidade-hml.sql. Somente instalação aditiva.
CREATE TABLE IF NOT EXISTS flash_guest_verify_outbox (
  id TEXT PRIMARY KEY NOT NULL,
  mode TEXT NOT NULL CHECK (mode='event'),
  revision INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind='guest_verify_v1'),
  device TEXT NOT NULL,
  event_device TEXT NOT NULL,
  receiver TEXT NOT NULL,
  entity TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'started'
    CHECK (state IN ('started','uncertain','confirmed','failed_terminal')),
  lease_until INTEGER NOT NULL,
  finished_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS flash_guest_verify_open_device
  ON flash_guest_verify_outbox(device) WHERE state IN ('started','uncertain');
CREATE INDEX IF NOT EXISTS flash_guest_verify_recovery
  ON flash_guest_verify_outbox(lease_until,id) WHERE state IN ('started','uncertain');

-- Participa do mesmo commit que registra a identidade da ocupação.
CREATE TRIGGER IF NOT EXISTS flash_guest_verify_acquire
AFTER INSERT ON flash_guest_verify_outbox
BEGIN
  UPDATE flash_mode SET busy=busy+1 WHERE id=1 AND mode=NEW.mode AND revision=NEW.revision;
  SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'guest_verify_mode_changed') END;
END;

CREATE TRIGGER IF NOT EXISTS flash_guest_verify_release
AFTER UPDATE OF state ON flash_guest_verify_outbox
WHEN OLD.state IN ('started','uncertain') AND NEW.state IN ('confirmed','failed_terminal')
BEGIN
  UPDATE flash_mode SET busy=busy-1 WHERE id=1 AND mode=OLD.mode AND revision=OLD.revision AND busy>0;
  SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'guest_verify_lease_missing') END;
END;

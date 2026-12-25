CREATE TABLE event_cloud_events (
  id TEXT PRIMARY KEY,
  device TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('active','paused','ended')),
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL CHECK (ends_at > starts_at),
  changed_at INTEGER NOT NULL,
  UNIQUE (id, device)
);

CREATE TABLE event_cloud_sessions (
  id TEXT PRIMARY KEY,
  event TEXT NOT NULL,
  device TEXT NOT NULL,
  mac TEXT NOT NULL,
  ip TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending','granting','active','revoking','closed')),
  due_at INTEGER NOT NULL,
  claim TEXT UNIQUE,
  claim_until INTEGER,
  last_claim TEXT,
  last_result TEXT,
  FOREIGN KEY (event, device) REFERENCES event_cloud_events(id, device)
);

CREATE UNIQUE INDEX event_cloud_device_client_open ON event_cloud_sessions(device, mac)
  WHERE state <> 'closed';
CREATE INDEX event_cloud_device_queue ON event_cloud_sessions(device, state, due_at);
CREATE INDEX event_cloud_sessions_by_event ON event_cloud_sessions(event, device, state);

CREATE TABLE event_cloud_grant_permits (
  id TEXT PRIMARY KEY REFERENCES event_cloud_sessions(id),
  claim TEXT NOT NULL,
  nonce TEXT NOT NULL,
  valid_until INTEGER NOT NULL
);

CREATE TRIGGER event_cloud_clear_permit
AFTER UPDATE OF state ON event_cloud_sessions
WHEN OLD.state='granting' AND NEW.state <> 'granting'
BEGIN
  DELETE FROM event_cloud_grant_permits WHERE id=NEW.id;
END;

CREATE TRIGGER event_cloud_close_admissions
AFTER UPDATE OF state ON event_cloud_events
WHEN NEW.state IN ('paused','ended') AND OLD.state <> NEW.state
BEGIN
  UPDATE event_cloud_sessions
  SET state=CASE WHEN state='pending' THEN 'closed' ELSE 'revoking' END,
      due_at=NEW.changed_at,claim=NULL,claim_until=NULL
  WHERE event=NEW.id AND device=NEW.device
    AND (state='pending'
      OR (state='granting' AND (NEW.state='ended' OR last_result IS NULL))
      OR (NEW.state='ended' AND state='active'));
END;

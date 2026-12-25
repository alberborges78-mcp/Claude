CREATE TABLE IF NOT EXISTS event_open_admissions (
  event TEXT PRIMARY KEY REFERENCES event_admin_records(id),
  epoch INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS event_open_codes (
  event TEXT NOT NULL REFERENCES event_open_admissions(event),
  mac TEXT NOT NULL,
  ip TEXT NOT NULL,
  phone_tag TEXT NOT NULL,
  sid TEXT NOT NULL,
  request_id TEXT NOT NULL,
  form_tag TEXT NOT NULL,
  digest TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('sending','sent','queued','review','invalid','used','exhausted')),
  attempts INTEGER NOT NULL,
  sends INTEGER NOT NULL,
  sent_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  access_id TEXT UNIQUE,
  PRIMARY KEY (event, mac),
  UNIQUE (event, phone_tag),
  UNIQUE (event, sid)
);

CREATE TABLE IF NOT EXISTS event_open_guests (
  event TEXT NOT NULL REFERENCES event_open_admissions(event),
  name TEXT NOT NULL,
  access_id TEXT PRIMARY KEY REFERENCES event_cloud_sessions(id),
  verified_at INTEGER NOT NULL,
  terms_version TEXT NOT NULL,
  contact_phone TEXT,
  contact_at INTEGER,
  CHECK ((contact_phone IS NULL) = (contact_at IS NULL))
);

CREATE TRIGGER IF NOT EXISTS event_open_invalidate
AFTER UPDATE OF state ON event_cloud_events
WHEN NEW.state IN ('paused','ended') AND OLD.state<>NEW.state
BEGIN
  UPDATE event_open_admissions SET epoch=epoch+1 WHERE event=NEW.id;
  UPDATE event_open_codes SET state='invalid',digest=''
  WHERE event=NEW.id AND state IN ('sending','sent','queued','review','exhausted');
END;

CREATE TRIGGER IF NOT EXISTS event_open_one_window
BEFORE INSERT ON event_cloud_events
WHEN NEW.state IN ('active','paused') AND EXISTS (
  SELECT 1 FROM event_cloud_events previous
  WHERE previous.id<>NEW.id AND previous.device=NEW.device
    AND (EXISTS (SELECT 1 FROM event_open_admissions a WHERE a.event IN (previous.id,NEW.id)))
    AND (
      (previous.state IN ('active','paused') AND previous.starts_at<NEW.ends_at
        AND previous.ends_at>MAX(NEW.starts_at,NEW.changed_at))
      OR (NEW.starts_at<=NEW.changed_at AND EXISTS (
        SELECT 1 FROM event_cloud_sessions s
        WHERE s.event=previous.id AND s.state IN ('pending','granting','active','revoking')
      ))
    )
)
BEGIN
  SELECT RAISE(ABORT, 'event_open_overlap');
END;

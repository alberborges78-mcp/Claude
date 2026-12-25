CREATE TABLE IF NOT EXISTS event_cloud_otp (
  event TEXT PRIMARY KEY REFERENCES event_cloud_events(id),
  session TEXT NOT NULL,
  digest TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('sending','sent','queued','review','invalid','used','exhausted')),
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 5,
  access_id TEXT UNIQUE
);

CREATE TRIGGER IF NOT EXISTS event_cloud_invalidate_otp
AFTER UPDATE OF state ON event_cloud_events
WHEN NEW.state IN ('paused','ended') AND OLD.state<>NEW.state
BEGIN
  UPDATE event_cloud_otp SET state='invalid',digest=''
  WHERE event=NEW.id AND state IN ('sending','sent','queued');
END;


CREATE TABLE IF NOT EXISTS event_cloud_guest_codes (
  event TEXT NOT NULL REFERENCES event_cloud_events(id),
  guest TEXT NOT NULL,
  session TEXT NOT NULL,
  digest TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('sending','sent','queued','review','invalid','used','exhausted')),
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 5,
  access_id TEXT UNIQUE,
  PRIMARY KEY (event, guest),
  UNIQUE (event, session)
);

CREATE TRIGGER IF NOT EXISTS event_cloud_invalidate_guest_codes
AFTER UPDATE OF state ON event_cloud_events
WHEN NEW.state IN ('paused','ended') AND OLD.state<>NEW.state
BEGIN
  UPDATE event_cloud_guest_codes SET state='invalid',digest=''
  WHERE event=NEW.id AND state IN ('sending','sent','queued');
END;

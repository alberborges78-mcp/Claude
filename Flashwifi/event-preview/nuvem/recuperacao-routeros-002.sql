-- Apply once to the existing Event D1, with the event executor drained and stopped.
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

DROP TRIGGER event_cloud_close_admissions;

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

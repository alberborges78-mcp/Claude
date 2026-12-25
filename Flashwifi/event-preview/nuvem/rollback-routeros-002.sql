-- HML only. Stop writers and drain first. Preserve the permit table and all data.
DROP TRIGGER event_cloud_clear_permit;
DROP TRIGGER event_cloud_close_admissions;
CREATE TRIGGER event_cloud_close_admissions
AFTER UPDATE OF state ON event_cloud_events
WHEN NEW.state IN ('paused','ended') AND OLD.state <> NEW.state
BEGIN
  UPDATE event_cloud_sessions
  SET state=CASE WHEN state='pending' THEN 'closed' ELSE 'revoking' END,
      due_at=MAX(NEW.changed_at, COALESCE(claim_until, NEW.changed_at)),
      claim=NULL, claim_until=NULL
  WHERE event=NEW.id AND device=NEW.device
    AND (state IN ('pending','granting') OR (NEW.state='ended' AND state='active'));
END;

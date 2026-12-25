ALTER TABLE event_open_registrations ADD COLUMN phone_tag TEXT
  CHECK (phone_tag IS NULL OR (length(phone_tag)=64 AND phone_tag NOT GLOB '*[^0-9a-f]*'));
ALTER TABLE event_open_registrations ADD COLUMN device_mac TEXT;

UPDATE event_open_registrations AS r
SET device_mac=(SELECT UPPER(s.mac) FROM event_cloud_sessions s WHERE s.id=r.access_id AND s.event=r.event),
    phone_tag=(SELECT c.phone_tag FROM event_open_codes c WHERE c.access_id=r.access_id AND c.event=r.event);

CREATE UNIQUE INDEX event_open_reg_event_phone ON event_open_registrations(event,phone_tag)
  WHERE phone_tag IS NOT NULL;
CREATE UNIQUE INDEX event_open_reg_event_email ON event_open_registrations(event,email_tag);
CREATE UNIQUE INDEX event_open_reg_event_mac ON event_open_registrations(event,device_mac)
  WHERE device_mac IS NOT NULL;

CREATE TRIGGER event_open_reg_require_identity
BEFORE INSERT ON event_open_registrations
WHEN NEW.phone_tag IS NULL OR NEW.device_mac IS NULL OR NOT EXISTS (
  SELECT 1 FROM event_cloud_sessions s
  WHERE s.id=NEW.access_id AND s.event=NEW.event AND UPPER(s.mac)=NEW.device_mac
)
BEGIN
  SELECT RAISE(ABORT,'registration_identity_required');
END;

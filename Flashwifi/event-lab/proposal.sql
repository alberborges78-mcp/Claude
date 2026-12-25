-- SQLite descartável. Tempos absolutos em segundos Unix UTC.
CREATE TABLE events (
 id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, client TEXT NOT NULL,
 starts INTEGER NOT NULL, ends INTEGER NOT NULL CHECK(ends>starts),
 zone TEXT NOT NULL, router TEXT NOT NULL, network TEXT NOT NULL, closed INTEGER
) STRICT;
CREATE INDEX event_schedule ON events(closed,ends,starts);
CREATE TABLE event_participants (
 id TEXT PRIMARY KEY NOT NULL, event TEXT NOT NULL REFERENCES events,
 phone_key TEXT NOT NULL, identity_box TEXT NOT NULL, verified INTEGER,
 UNIQUE(event,phone_key)
) STRICT;
CREATE TABLE event_challenges (
 id TEXT PRIMARY KEY NOT NULL, participant TEXT NOT NULL REFERENCES event_participants,
 mac TEXT NOT NULL, ip TEXT NOT NULL, verifier TEXT NOT NULL,
 created INTEGER NOT NULL, expires INTEGER NOT NULL CHECK(expires>created),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0),
 status TEXT NOT NULL CHECK(status IN ('SENT','FAILED','REVIEW','used','invalid')),
 marketing INTEGER NOT NULL CHECK(marketing IN (0,1)), pending_box TEXT NOT NULL
) STRICT;
CREATE UNIQUE INDEX event_live_code ON event_challenges(participant) WHERE status='SENT';
CREATE INDEX event_device_rate ON event_challenges(mac,created);
CREATE INDEX event_phone_rate ON event_challenges(participant,created);
CREATE INDEX event_phone_lookup ON event_participants(phone_key);
CREATE TABLE event_consents (
 seq INTEGER PRIMARY KEY, participant TEXT NOT NULL REFERENCES event_participants,
 purpose TEXT NOT NULL CHECK(purpose IN ('terms','marketing')),
 accepted INTEGER NOT NULL CHECK(accepted IN (0,1)), version TEXT NOT NULL, at INTEGER NOT NULL
) STRICT;
CREATE INDEX event_choices ON event_consents(participant,purpose,seq DESC);
CREATE VIEW event_campaign AS
 SELECT p.event,p.id,p.identity_box FROM event_participants p WHERE verified IS NOT NULL
 AND (SELECT accepted FROM event_consents WHERE participant=p.id AND purpose='marketing'
 ORDER BY seq DESC LIMIT 1)=1;
CREATE TABLE event_sessions (
 id TEXT PRIMARY KEY NOT NULL, challenge TEXT NOT NULL UNIQUE REFERENCES event_challenges,
 router TEXT NOT NULL, mac TEXT NOT NULL, expires INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('requested','authorized','expired','revoked','denied'))
) STRICT;
CREATE UNIQUE INDEX event_owner ON event_sessions(router,mac) WHERE state IN ('requested','authorized');
CREATE INDEX event_expiry ON event_sessions(state,expires);
CREATE TABLE event_jobs (
 id TEXT PRIMARY KEY NOT NULL, session TEXT NOT NULL REFERENCES event_sessions,
 action TEXT NOT NULL CHECK(action IN ('grant','revoke')),
 state TEXT NOT NULL DEFAULT 'ready' CHECK(state IN ('ready','leased','done','discarded','review')),
 due INTEGER NOT NULL, token TEXT, tries INTEGER NOT NULL DEFAULT 0,
 UNIQUE(session,action)
) STRICT;
CREATE INDEX event_dispatch ON event_jobs(state,due,action);
CREATE UNIQUE INDEX event_lease ON event_jobs(token) WHERE token IS NOT NULL;
CREATE TABLE event_audit (
 seq INTEGER PRIMARY KEY, at INTEGER NOT NULL, event TEXT NOT NULL REFERENCES events,
 participant TEXT REFERENCES event_participants, challenge TEXT REFERENCES event_challenges,
 session TEXT REFERENCES event_sessions, kind TEXT NOT NULL, reason TEXT,
 router TEXT NOT NULL, network TEXT NOT NULL, mac TEXT, ip TEXT
) STRICT;
CREATE INDEX event_history ON event_audit(event,at);
CREATE INDEX event_trace ON event_audit(session,seq);

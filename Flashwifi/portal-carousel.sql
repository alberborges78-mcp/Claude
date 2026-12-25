CREATE TABLE IF NOT EXISTS portal_carousel (
  id TEXT PRIMARY KEY,
  position INTEGER NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK(type IN ('image/webp', 'video/mp4')),
  seconds INTEGER NOT NULL CHECK(seconds BETWEEN 1 AND 60),
  media TEXT NOT NULL,
  cover TEXT,
  alt TEXT NOT NULL
);

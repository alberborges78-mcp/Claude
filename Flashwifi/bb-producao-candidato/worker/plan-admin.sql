ALTER TABLE plans ADD COLUMN description TEXT NOT NULL DEFAULT ''
  CHECK (length(description) <= 240);

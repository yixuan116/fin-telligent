-- Personal Agent, D1 schema.
--
-- Only hashes are stored: a leaked copy of this database cannot be used to
-- sign in anywhere. Revoking a link is a DELETE from invites.

CREATE TABLE IF NOT EXISTS invites (
  token_hash TEXT PRIMARY KEY,      -- SHA-256 of the token in the link
  user_id    TEXT NOT NULL,         -- whose state the link opens
  label      TEXT,                  -- a note to yourself, never shown in the app
  created_at INTEGER NOT NULL       -- epoch ms
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,      -- SHA-256 of the cookie value
  user_id    TEXT NOT NULL,
  expires_at INTEGER NOT NULL,      -- epoch ms
  invite     TEXT                   -- the label of the link it came from
);
CREATE INDEX IF NOT EXISTS sessions_expires_at ON sessions (expires_at);
CREATE INDEX IF NOT EXISTS sessions_invite ON sessions (user_id, invite);

-- Added later; harmless to run again on a database that already has it.
-- ALTER TABLE sessions ADD COLUMN invite TEXT;

-- One row per user: the whole app state as JSON, exactly the shape the page
-- keeps in memory (canvases, events, fields, vals, tasks, settings).
CREATE TABLE IF NOT EXISTS states (
  user_id    TEXT PRIMARY KEY,
  state      TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Pipeline (admin only): people and the posts they are hiring through.
-- Deletes are soft. field_sources is JSON, {field: "manual" | "agent"};
-- an agent never overwrites a manual field.
CREATE TABLE IF NOT EXISTS people (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name             TEXT NOT NULL DEFAULT '',
  title                 TEXT NOT NULL DEFAULT '',
  company               TEXT NOT NULL DEFAULT '',
  role_type             TEXT NOT NULL DEFAULT 'hm' CHECK (role_type IN ('hm', 'poster', 'recruiter')),
  photo                 TEXT,             -- R2 key in PHOTOS, as day photos
  reports_to            INTEGER REFERENCES people(id),
  reports_to_confidence TEXT NOT NULL DEFAULT 'inferred' CHECK (reports_to_confidence IN ('confirmed', 'inferred')),
  name_incomplete       INTEGER NOT NULL DEFAULT 0,
  email                 TEXT,
  email_source          TEXT,
  field_sources         TEXT NOT NULL DEFAULT '{}',
  created_at            INTEGER NOT NULL,
  updated_at            INTEGER NOT NULL,
  deleted_at            INTEGER
);
CREATE INDEX IF NOT EXISTS people_name_company ON people (lower(trim(full_name)), lower(trim(company)));

CREATE TABLE IF NOT EXISTS posts (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  person_id         INTEGER NOT NULL REFERENCES people(id),
  hiring_for        TEXT NOT NULL DEFAULT '',
  post_date         TEXT,                 -- YYYY-MM-DD
  link              TEXT,
  source_screenshot TEXT,
  field_sources     TEXT NOT NULL DEFAULT '{}',
  created_at        INTEGER NOT NULL,
  updated_at        INTEGER NOT NULL,
  deleted_at        INTEGER
);
CREATE INDEX IF NOT EXISTS posts_person ON posts (person_id);
CREATE INDEX IF NOT EXISTS posts_screenshot ON posts (source_screenshot);

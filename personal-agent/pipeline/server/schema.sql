-- Pipeline's own D1 database (a-y-pipeline, bound as PIPELINE_DB).
--   npx wrangler d1 execute a-y-pipeline --remote --file=pipeline/server/schema.sql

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
  found_via             TEXT,             -- where the person was found, free text
  connection            TEXT CHECK (connection IN ('1st', 'follow', 'none')),   -- null: not set
  is_signal             INTEGER NOT NULL DEFAULT 0,   -- 1: role_type read as signal, before 0002
  role                  TEXT CHECK (role IN ('finance', 'recruiter', 'business')),   -- the role the app reads; null: not known
  legacy_role           TEXT,             -- the role before 0002 (hm, poster, recruiter, signal); '' when made after
  tag_label             TEXT,             -- a business person's own function, up to 12 characters
  status                TEXT NOT NULL DEFAULT '未联系',   -- the latest write, never in field_sources
  field_sources         TEXT NOT NULL DEFAULT '{}',
  created_at            INTEGER NOT NULL,
  updated_at            INTEGER NOT NULL,
  deleted_at            INTEGER
);
-- Added later; on a database made before it:
--   ALTER TABLE people ADD COLUMN found_via TEXT;
-- connection, is_signal and the signals table: migrations/0001-signals.sql.
-- role, legacy_role, tag_label and companies: migrations/0002-company-main-line.sql.
-- status and status_options: migrations/0003-status.sql.
-- person_links: migrations/0004-links.sql.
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

-- Who put whose post in my feed: from liked, commented on, reposted or
-- posted it, to is the post's author. Weights are in api.js. Soft deletes.
CREATE TABLE IF NOT EXISTS signals (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  from_person_id INTEGER NOT NULL REFERENCES people(id),
  to_person_id   INTEGER NOT NULL REFERENCES people(id),
  kind           TEXT NOT NULL CHECK (kind IN ('post', 'repost', 'comment', 'like')),
  date           TEXT NOT NULL,           -- YYYY-MM-DD
  post_id        INTEGER REFERENCES posts(id),
  created_at     INTEGER NOT NULL,
  deleted_at     INTEGER
);

-- A company's own facts, keyed lower(trim(company)) as people match it.
CREATE TABLE IF NOT EXISTS companies (
  key        TEXT PRIMARY KEY,
  name       TEXT NOT NULL DEFAULT '',
  is_agency  INTEGER NOT NULL DEFAULT 0,   -- 1: a search or staffing firm, shown as Headhunter
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Statuses typed by hand, oldest first; the three presets are not rows.
CREATE TABLE IF NOT EXISTS status_options (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  label      TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);

-- Columns added by hand in the table: a name each, one value per person.
-- Values count as manual (source); an agent write never replaces one.
CREATE TABLE IF NOT EXISTS custom_columns (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL DEFAULT '',
  position   INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE TABLE IF NOT EXISTS custom_values (
  column_id  INTEGER NOT NULL REFERENCES custom_columns(id),
  person_id  INTEGER NOT NULL REFERENCES people(id),
  value      TEXT NOT NULL DEFAULT '',
  source     TEXT NOT NULL DEFAULT 'manual',
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (column_id, person_id)
);

-- Work emails: any number per person, each an email and where it came from,
-- both free text. created_by is "manual" or "agent"; an agent may add
-- entries but never edits or removes a manual one. Deletes are soft.
-- (people.email and people.email_source are older and left as they are.)
CREATE TABLE IF NOT EXISTS person_emails (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  person_id  INTEGER NOT NULL REFERENCES people(id),
  email      TEXT NOT NULL DEFAULT '',
  source     TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT 'manual' CHECK (created_by IN ('manual', 'agent')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS person_emails_person ON person_emails (person_id);

-- A person's own links: any http or https address, any number per person,
-- with or without a post (a post keeps its own in posts.link). created_by
-- as in person_emails. Deletes are soft; deleted_by says who removed it, as
-- an agent may not add back what was removed by hand.
CREATE TABLE IF NOT EXISTS person_links (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  person_id  INTEGER NOT NULL REFERENCES people(id),
  url        TEXT NOT NULL,
  created_by TEXT NOT NULL DEFAULT 'manual' CHECK (created_by IN ('manual', 'agent')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  deleted_by TEXT CHECK (deleted_by IN ('manual', 'agent'))
);
CREATE INDEX IF NOT EXISTS person_links_person ON person_links (person_id);

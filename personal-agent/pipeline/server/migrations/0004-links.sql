-- A person's own links, any number, with or without a post. Additive: no row
-- or column goes, and posts.link stays as it is.
--   npx wrangler d1 execute a-y-pipeline --remote --file=pipeline/server/migrations/0004-links.sql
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

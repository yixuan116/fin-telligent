-- A status per person, and the statuses typed by hand. Additive: no row or column goes.
--   npx wrangler d1 execute a-y-pipeline --remote --file=pipeline/server/migrations/0003-status.sql
--
-- Every person, old and new, starts at 未联系. The three presets are not
-- rows: status_options holds only the ones typed in, oldest first, and a
-- label is never there twice. Status is the latest write; it is not kept
-- in field_sources (see setStatus in api.js).
ALTER TABLE people ADD COLUMN status TEXT NOT NULL DEFAULT '未联系';

CREATE TABLE IF NOT EXISTS status_options (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  label      TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);

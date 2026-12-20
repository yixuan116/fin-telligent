-- Sweet Spot's second layer: the connection tag, Signal people, signal lines.
-- Additive only; run once on a database made before them:
--   npx wrangler d1 execute a-y-pipeline --remote --file=pipeline/server/migrations/0001-signals.sql
--
-- role_type's CHECK knows three values, and SQLite changes a CHECK only by
-- rebuilding the table. So the fourth, signal, is a flag of its own, and
-- the server reads and writes it as role_type (roleIn, roleOut in api.js).
ALTER TABLE people ADD COLUMN connection TEXT CHECK (connection IN ('1st', 'follow', 'none'));
ALTER TABLE people ADD COLUMN is_signal INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS signals (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  from_person_id INTEGER NOT NULL REFERENCES people(id),
  to_person_id   INTEGER NOT NULL REFERENCES people(id),
  kind           TEXT NOT NULL CHECK (kind IN ('post', 'repost', 'comment', 'like')),
  date           TEXT NOT NULL,
  post_id        INTEGER REFERENCES posts(id),
  created_at     INTEGER NOT NULL,
  deleted_at     INTEGER
);

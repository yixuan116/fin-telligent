-- Train of Thought's own D1 database (a-y-thought, bound as THOUGHT_DB).
--   npx wrangler d1 execute a-y-thought --remote --file=thought/server/schema.sql
--
-- Only the index lives here. A page's drawing (the Excalidraw scene JSON)
-- is in R2 under thought/, at the page's r2_key, because strokes get large.
-- Titles are words, never dates; dates are stored, not shown as names.
-- Deletes are soft.
CREATE TABLE IF NOT EXISTS topics (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT NOT NULL,
  title      TEXT NOT NULL DEFAULT 'Untitled',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS topics_user ON topics (user_id);

CREATE TABLE IF NOT EXISTS pages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT NOT NULL,
  topic_id   INTEGER NOT NULL REFERENCES topics(id),
  title      TEXT NOT NULL DEFAULT 'Untitled',
  r2_key     TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,   -- also the scene's version: rises with every save
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS pages_topic ON pages (topic_id);
CREATE INDEX IF NOT EXISTS pages_user ON pages (user_id);

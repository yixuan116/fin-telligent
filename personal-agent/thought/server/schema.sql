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

-- The latest summary of each page, made by reading the page (see reader.js).
-- One row per page: a new summary replaces the old one. points and tags
-- are JSON lists; scene_version is the drawing's version it was made from,
-- so the same drawing is never read twice.
CREATE TABLE IF NOT EXISTS page_summaries (
  page_id       INTEGER PRIMARY KEY REFERENCES pages(id),
  title         TEXT NOT NULL DEFAULT '',
  points        TEXT NOT NULL DEFAULT '[]',
  tags          TEXT NOT NULL DEFAULT '[]',
  scene_version INTEGER NOT NULL,
  created_at    INTEGER NOT NULL
);

-- The conversation about each page, from the chat dock below the canvas.
-- One row per turn: role is 'user' or 'assistant'. A question and its
-- answer are written together, only once the answer exists. model is the
-- model that answered, as the chat shows it ("Qwen 3.8 27B · Workers AI");
-- empty on questions and on turns from before it was kept. A database made
-- before the column existed gets it from migrations/0001-chat-model.sql.
CREATE TABLE IF NOT EXISTS page_chats (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  page_id    INTEGER NOT NULL REFERENCES pages(id),
  role       TEXT NOT NULL,
  text       TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  model      TEXT
);
CREATE INDEX IF NOT EXISTS page_chats_page ON page_chats (page_id, id);

-- What a page says, in words, for search later: written by tidying the page
-- from the chat. source is 'manual' when the person confirmed or corrected
-- the reading, 'agent' when an English-only reading was written directly.
-- One row per tidy run; the latest row is the page's text.
CREATE TABLE IF NOT EXISTS page_transcripts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  page_id    INTEGER NOT NULL REFERENCES pages(id),
  text       TEXT NOT NULL,
  source     TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS page_transcripts_page ON page_transcripts (page_id, id);

-- A reading with Chinese in it, waiting in the chat for "确认" or a
-- corrected text before anything is written to the page. One per page.
CREATE TABLE IF NOT EXISTS page_tidy_pending (
  page_id    INTEGER PRIMARY KEY REFERENCES pages(id),
  reading    TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

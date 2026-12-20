-- MCP's record of its own writes, in personal-agent-db beside states.
--   npx wrangler d1 execute personal-agent-db --remote --file=mcp/server/schema.sql
--
-- One row per MCP write. record is what was there before the write (an
-- update or a delete); an add or a restore has no earlier version. A write
-- that was a section's names it in section_id and carries item_id 0. The
-- live items stay in states, in the shape they always had.
--
-- Added later; run once on a database that already has the table:
--   ALTER TABLE mcp_versions ADD COLUMN section_id TEXT;
CREATE TABLE IF NOT EXISTS mcp_versions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     TEXT NOT NULL,
  at          INTEGER NOT NULL,   -- epoch ms
  action      TEXT NOT NULL CHECK (action IN ('add', 'update', 'delete', 'restore')),
  canvas_id   TEXT NOT NULL,
  canvas_name TEXT NOT NULL,
  item_id     INTEGER NOT NULL,
  title       TEXT NOT NULL,
  position    INTEGER,            -- where the item stood in its list
  record      TEXT,               -- JSON, what the write found there
  section_id  TEXT                -- the section this write was about, if it was one
);
CREATE INDEX IF NOT EXISTS mcp_versions_item ON mcp_versions (user_id, item_id);
CREATE INDEX IF NOT EXISTS mcp_versions_section ON mcp_versions (user_id, section_id);

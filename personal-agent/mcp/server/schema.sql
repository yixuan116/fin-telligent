-- MCP's record of its own writes, in personal-agent-db beside states.
--   npx wrangler d1 execute personal-agent-db --remote --file=mcp/server/schema.sql
--
-- One row per MCP write. record is the item as it was before the write (an
-- update or a delete); an add or a restore has no earlier version. The live
-- items stay in states, in the shape they always had.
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
  record      TEXT                -- JSON, the item before the write
);
CREATE INDEX IF NOT EXISTS mcp_versions_item ON mcp_versions (user_id, item_id);

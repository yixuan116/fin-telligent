-- Targets: roles already applied to (matched by Claude against the Notion
-- application list). Additive: existing rows keep everything and the two
-- new columns stay NULL. Run once, on a database made before schema.sql had
-- the columns:
--   wrangler d1 execute a-y-targets --remote --file targets/server/migrations/0001-applied.sql
ALTER TABLE roles ADD COLUMN applied_at TEXT;
ALTER TABLE roles ADD COLUMN applied_match TEXT;

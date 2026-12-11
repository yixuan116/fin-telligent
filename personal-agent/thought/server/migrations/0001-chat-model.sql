-- Train of Thought: the model behind each chat answer. Additive: existing
-- rows keep everything and their model stays empty. Run once, on a database
-- made before schema.sql had the column:
--   wrangler d1 execute a-y-thought --remote --file thought/server/migrations/0001-chat-model.sql
ALTER TABLE page_chats ADD COLUMN model TEXT;

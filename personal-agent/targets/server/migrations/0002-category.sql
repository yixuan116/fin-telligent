-- Targets: a category per role, assigned by Claude (one of R&D / Product,
-- GTM, Ops / Supply Chain, Corporate, Accounting, Non-finance). Additive:
-- existing rows keep everything and category stays NULL. Run once, on a
-- database made before schema.sql had the column:
--   wrangler d1 execute a-y-targets --remote --file targets/server/migrations/0002-category.sql
ALTER TABLE roles ADD COLUMN category TEXT;

-- Company as the main line, role as a tag. Additive: no row or column goes.
--   npx wrangler d1 execute a-y-pipeline --remote --file=pipeline/server/migrations/0002-company-main-line.sql
--
-- Two roles and a third for the business side: finance, recruiter,
-- business, or none (null). role_type and is_signal stay as they were;
-- legacy_role keeps the value a person had before (hm, poster, recruiter
-- or signal), and is '' for anyone made after. The server reads role.
ALTER TABLE people ADD COLUMN role TEXT CHECK (role IN ('finance', 'recruiter', 'business'));
ALTER TABLE people ADD COLUMN legacy_role TEXT;
ALTER TABLE people ADD COLUMN tag_label TEXT;   -- up to 12 characters, a business person's own function (CTO, GTM)
UPDATE people SET
  legacy_role = CASE WHEN is_signal = 1 THEN 'signal' ELSE role_type END,
  role = CASE WHEN is_signal = 1 THEN NULL WHEN role_type = 'recruiter' THEN 'recruiter' ELSE 'finance' END
WHERE legacy_role IS NULL;

-- A company's own facts, keyed as people's company is matched:
-- lower(trim(company)). is_agency: a search or staffing firm (Headhunter).
CREATE TABLE IF NOT EXISTS companies (
  key        TEXT PRIMARY KEY,
  name       TEXT NOT NULL DEFAULT '',
  is_agency  INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

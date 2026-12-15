-- Targets' own D1 database (a-y-targets, bound as TARGETS_DB).
--   npx wrangler d1 execute a-y-targets --remote --file=targets/server/schema.sql

-- Roles from job alerts, one per company + title. Deletes are soft, and a
-- deleted role is never recreated. field_sources is JSON,
-- {field: "manual" | "agent"}; an agent never overwrites a manual field.
CREATE TABLE IF NOT EXISTS roles (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  company        TEXT NOT NULL DEFAULT '',
  company_domain TEXT,
  title          TEXT NOT NULL DEFAULT '',
  verdict        TEXT NOT NULL DEFAULT '' CHECK (verdict IN ('go', 'hold', 'pass', '')),
  received_at    INTEGER,               -- ms, when the alert email arrived
  source         TEXT,                  -- e.g. Gmail
  platform       TEXT,                  -- e.g. LinkedIn, Wellfound, Greenhouse
  email_link     TEXT,                  -- the Gmail link to the source email
  posting_url    TEXT,
  jd             TEXT,
  hm_person_id   INTEGER,               -- a Sweet Spot people id (a-y-pipeline), or null
  field_sources  TEXT NOT NULL DEFAULT '{}',
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL,
  deleted_at     INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS roles_company_title ON roles (lower(trim(company)), lower(trim(title)));

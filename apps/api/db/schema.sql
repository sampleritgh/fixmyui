-- FixMyUI database schema (PostgreSQL 13+)
-- Safe to run many times: every statement uses IF NOT EXISTS.

-- A "site audit" = crawl one website and audit many of its pages
CREATE TABLE IF NOT EXISTS site_audits (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  start_url    TEXT NOT NULL,
  max_pages    INT NOT NULL DEFAULT 10,
  extra_urls   TEXT[] NOT NULL DEFAULT '{}',
  status       TEXT NOT NULL DEFAULT 'discovering'
               CHECK (status IN ('discovering', 'auditing', 'done', 'failed')),
  logged_in    BOOLEAN NOT NULL DEFAULT false,
  pages_found  INT NOT NULL DEFAULT 0,
  error        TEXT,
  note         TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at  TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS audits (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  url                 TEXT NOT NULL,
  final_url           TEXT,
  page_title          TEXT,
  status              TEXT NOT NULL DEFAULT 'queued'
                      CHECK (status IN ('queued', 'running', 'done', 'failed')),
  error               TEXT,
  accessibility_score INT,
  performance_score   INT,
  seo_score           INT,
  perf                JSONB,
  seo                 JSONB,
  screenshot_file     TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at         TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_audits_url_created ON audits (url, created_at DESC);

-- Each page audit can belong to a site audit (NULL = single-page audit)
ALTER TABLE audits ADD COLUMN IF NOT EXISTS site_audit_id UUID REFERENCES site_audits(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_audits_site ON audits (site_audit_id);

-- Screenshot stored in the database (JPEG bytes), because cloud servers can lose files on restart
ALTER TABLE audits ADD COLUMN IF NOT EXISTS screenshot BYTEA;

CREATE TABLE IF NOT EXISTS issues (
  id               SERIAL PRIMARY KEY,
  audit_id         UUID NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
  rule_id          TEXT NOT NULL,
  impact           TEXT,
  help             TEXT,
  description      TEXT,
  help_url         TEXT,
  selector         TEXT,
  html             TEXT,
  failure_summary  TEXT,
  ai_explanation   TEXT,
  ai_fixed_code    TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_issues_audit ON issues (audit_id);

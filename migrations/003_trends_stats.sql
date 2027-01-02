-- Precomputed Trends aggregates. Additive only: this does not alter
-- records, OSHA, EPA, or any existing source rows.

CREATE TABLE IF NOT EXISTS trends_year_stats (
  source TEXT NOT NULL,
  year INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT '',
  naics_sector TEXT NOT NULL DEFAULT '',
  record_count BIGINT NOT NULL,
  penalty_usd NUMERIC,
  proposed_penalty_usd NUMERIC,
  reported_cost_usd NUMERIC,
  fatalities BIGINT NOT NULL DEFAULT 0,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (source, year, state, naics_sector)
);

CREATE INDEX IF NOT EXISTS idx_trends_year_stats_source_year
  ON trends_year_stats (source, year);

CREATE INDEX IF NOT EXISTS idx_trends_year_stats_state
  ON trends_year_stats (state);

CREATE TABLE IF NOT EXISTS trends_penalty_rankings (
  source TEXT NOT NULL,
  company_key TEXT NOT NULL,
  company_name TEXT NOT NULL,
  company_slug TEXT,
  year INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT '',
  naics_sector TEXT NOT NULL DEFAULT '',
  penalty_usd NUMERIC NOT NULL,
  proposed_penalty_usd NUMERIC,
  record_count BIGINT NOT NULL,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (source, company_key, year, state, naics_sector)
);

CREATE INDEX IF NOT EXISTS idx_trends_penalty_rankings_source_year
  ON trends_penalty_rankings (source, year);

CREATE INDEX IF NOT EXISTS idx_trends_penalty_rankings_state
  ON trends_penalty_rankings (state);

CREATE INDEX IF NOT EXISTS idx_trends_penalty_rankings_source_company
  ON trends_penalty_rankings (source, company_key);

CREATE TABLE IF NOT EXISTS trends_penalty_leaders (
  source TEXT NOT NULL,
  year_from INTEGER NOT NULL,
  year_to INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT '',
  naics_sector TEXT NOT NULL DEFAULT '',
  rank INTEGER NOT NULL,
  company_key TEXT NOT NULL,
  company_name TEXT NOT NULL,
  company_slug TEXT,
  penalty_usd NUMERIC NOT NULL,
  proposed_penalty_usd NUMERIC,
  record_count BIGINT NOT NULL,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (source, year_from, year_to, state, naics_sector, rank)
);

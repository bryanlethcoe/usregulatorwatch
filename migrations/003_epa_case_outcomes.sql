-- Precomputed EPA ICIS case outcomes and DOJ-referred case list.
-- Additive only: this does not alter epa_case_* source tables or existing rows.

CREATE TABLE IF NOT EXISTS epa_case_outcome_stats (
  dimension TEXT NOT NULL,
  dimension_key TEXT NOT NULL,
  cases BIGINT NOT NULL,
  with_outcome BIGINT NOT NULL,
  no_outcome BIGINT NOT NULL,
  doj_docket_cases BIGINT NOT NULL,
  header_assessed_cases BIGINT NOT NULL,
  header_assessed_sum NUMERIC,
  federal_penalty_cases BIGINT NOT NULL,
  federal_penalty_sum NUMERIC,
  collected_cases BIGINT NOT NULL,
  collected_sum NUMERIC,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (dimension, dimension_key)
);

CREATE TABLE IF NOT EXISTS epa_case_outcome_breakdown (
  dimension TEXT NOT NULL,
  dimension_key TEXT NOT NULL,
  outcome_label TEXT NOT NULL,
  cases BIGINT NOT NULL,
  federal_penalty_sum NUMERIC,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (dimension, dimension_key, outcome_label)
);

CREATE TABLE IF NOT EXISTS epa_case_status_breakdown (
  dimension TEXT NOT NULL,
  dimension_key TEXT NOT NULL,
  status_label TEXT NOT NULL,
  cases BIGINT NOT NULL,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (dimension, dimension_key, status_label)
);

CREATE TABLE IF NOT EXISTS epa_case_timing_stats (
  pair_key TEXT NOT NULL,
  dimension TEXT NOT NULL,
  dimension_key TEXT NOT NULL,
  cases_with_both BIGINT NOT NULL,
  median_days NUMERIC,
  avg_days NUMERIC,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (pair_key, dimension, dimension_key)
);

CREATE TABLE IF NOT EXISTS epa_doj_referred_cases (
  activity_id TEXT PRIMARY KEY,
  case_number TEXT,
  case_name TEXT,
  defendant_names TEXT,
  facility_names TEXT,
  registry_id TEXT,
  state_code TEXT,
  statutes TEXT,
  fiscal_year INTEGER,
  activity_status_desc TEXT,
  activity_status_date TEXT,
  enf_outcome_desc TEXT,
  doj_docket_nmbr TEXT NOT NULL,
  header_penalty_assessed NUMERIC,
  federal_penalty NUMERIC,
  penalty_collected NUMERIC,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_epa_doj_referred_cases_year
  ON epa_doj_referred_cases (fiscal_year DESC NULLS LAST, activity_id DESC);
CREATE INDEX IF NOT EXISTS idx_epa_doj_referred_cases_state
  ON epa_doj_referred_cases (state_code);
CREATE INDEX IF NOT EXISTS idx_epa_doj_referred_cases_outcome
  ON epa_doj_referred_cases (enf_outcome_desc);
CREATE INDEX IF NOT EXISTS idx_epa_doj_referred_cases_case_number
  ON epa_doj_referred_cases (case_number);
CREATE INDEX IF NOT EXISTS idx_epa_doj_referred_cases_docket
  ON epa_doj_referred_cases (doj_docket_nmbr);

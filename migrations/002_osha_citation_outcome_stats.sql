-- Precomputed OSHA citation outcomes. Additive only: this does not alter
-- osha_violations, osha_inspections, or any existing rows.

CREATE TABLE IF NOT EXISTS osha_citation_outcome_stats (
  dimension TEXT NOT NULL,
  dimension_key TEXT NOT NULL,
  citations BIGINT NOT NULL,
  deleted BIGINT NOT NULL,
  contested BIGINT NOT NULL,
  non_deleted BIGINT NOT NULL,
  penalty_base BIGINT NOT NULL,
  unchanged BIGINT NOT NULL,
  reduced_above_zero BIGINT NOT NULL,
  reduced_to_zero BIGINT NOT NULL,
  increased BIGINT NOT NULL,
  current_missing BIGINT NOT NULL,
  initial_penalty_sum NUMERIC,
  current_penalty_sum NUMERIC,
  compared_initial_sum NUMERIC,
  compared_current_sum NUMERIC,
  reduced_count BIGINT NOT NULL,
  median_dollar_reduction NUMERIC,
  avg_dollar_reduction NUMERIC,
  median_pct_reduction NUMERIC,
  avg_pct_reduction NUMERIC,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (dimension, dimension_key)
);

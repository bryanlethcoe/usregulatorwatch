#!/usr/bin/env node
/**
 * Populate osha_citation_outcome_stats from the loaded OSHA tables.
 * Additive: creates/upserts the summary table only. Never truncates or
 * updates osha_violations, osha_inspections, or other source rows.
 */
import pg from "pg";

const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL or DATABASE_URL_UNPOOLED is required");
  process.exit(1);
}

const CREATE_SQL = `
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
`;

const CLASSIFIED_CTE = `
WITH joined AS (
  SELECT
    COALESCE(v.delete_flag, '') = 'X' AS deleted,
    (
      v.contest_date IS NOT NULL
      AND btrim(v.contest_date) <> ''
      AND v.contest_date <> 'NaT'
    ) AS contested,
    v.initial_penalty,
    v.current_penalty,
    NULLIF(btrim(v.viol_type), '') AS viol_type,
    LEFT(v.issuance_date, 4) AS issue_year,
    NULLIF(btrim(i.site_state), '') AS site_state,
    CASE
      WHEN i.naics_code IS NULL OR btrim(i.naics_code) = '' THEN NULL
      WHEN LEFT(i.naics_code, 2) IN ('31', '32', '33') THEN '31-33'
      WHEN LEFT(i.naics_code, 2) IN ('44', '45') THEN '44-45'
      WHEN LEFT(i.naics_code, 2) IN ('48', '49') THEN '48-49'
      ELSE LEFT(i.naics_code, 2)
    END AS naics_sector
  FROM osha_violations v
  LEFT JOIN osha_inspections i ON i.activity_nr = v.activity_nr
),
classified AS (
  SELECT
    *,
    (NOT deleted AND initial_penalty > 0) AS penalty_base,
    (
      NOT deleted
      AND initial_penalty > 0
      AND current_penalty IS NOT NULL
      AND current_penalty = initial_penalty
    ) AS unchanged,
    (
      NOT deleted
      AND initial_penalty > 0
      AND current_penalty IS NOT NULL
      AND current_penalty > 0
      AND current_penalty < initial_penalty
    ) AS reduced_above_zero,
    (NOT deleted AND initial_penalty > 0 AND current_penalty = 0) AS reduced_to_zero,
    (
      NOT deleted
      AND initial_penalty > 0
      AND current_penalty IS NOT NULL
      AND current_penalty > initial_penalty
    ) AS increased,
    (NOT deleted AND initial_penalty > 0 AND current_penalty IS NULL) AS current_missing,
    (
      NOT deleted
      AND initial_penalty > 0
      AND current_penalty IS NOT NULL
      AND current_penalty < initial_penalty
    ) AS reduced
  FROM joined
)
`;

const METRICS = `
  COUNT(*)::bigint AS citations,
  COUNT(*) FILTER (WHERE deleted)::bigint AS deleted,
  COUNT(*) FILTER (WHERE contested)::bigint AS contested,
  COUNT(*) FILTER (WHERE NOT deleted)::bigint AS non_deleted,
  COUNT(*) FILTER (WHERE penalty_base)::bigint AS penalty_base,
  COUNT(*) FILTER (WHERE unchanged)::bigint AS unchanged,
  COUNT(*) FILTER (WHERE reduced_above_zero)::bigint AS reduced_above_zero,
  COUNT(*) FILTER (WHERE reduced_to_zero)::bigint AS reduced_to_zero,
  COUNT(*) FILTER (WHERE increased)::bigint AS increased,
  COUNT(*) FILTER (WHERE current_missing)::bigint AS current_missing,
  SUM(initial_penalty) FILTER (WHERE NOT deleted) AS initial_penalty_sum,
  SUM(current_penalty) FILTER (WHERE NOT deleted) AS current_penalty_sum,
  SUM(initial_penalty) FILTER (WHERE penalty_base AND current_penalty IS NOT NULL) AS compared_initial_sum,
  SUM(current_penalty) FILTER (WHERE penalty_base AND current_penalty IS NOT NULL) AS compared_current_sum,
  COUNT(*) FILTER (WHERE reduced)::bigint AS reduced_count,
  percentile_cont(0.5) WITHIN GROUP (ORDER BY (initial_penalty - current_penalty))
    FILTER (WHERE reduced) AS median_dollar_reduction,
  AVG(initial_penalty - current_penalty) FILTER (WHERE reduced) AS avg_dollar_reduction,
  percentile_cont(0.5) WITHIN GROUP (ORDER BY ((initial_penalty - current_penalty) / initial_penalty))
    FILTER (WHERE reduced) AS median_pct_reduction,
  AVG((initial_penalty - current_penalty) / initial_penalty) FILTER (WHERE reduced) AS avg_pct_reduction
`;

const CONFLICT_UPDATE = `
ON CONFLICT (dimension, dimension_key) DO UPDATE SET
  citations = EXCLUDED.citations,
  deleted = EXCLUDED.deleted,
  contested = EXCLUDED.contested,
  non_deleted = EXCLUDED.non_deleted,
  penalty_base = EXCLUDED.penalty_base,
  unchanged = EXCLUDED.unchanged,
  reduced_above_zero = EXCLUDED.reduced_above_zero,
  reduced_to_zero = EXCLUDED.reduced_to_zero,
  increased = EXCLUDED.increased,
  current_missing = EXCLUDED.current_missing,
  initial_penalty_sum = EXCLUDED.initial_penalty_sum,
  current_penalty_sum = EXCLUDED.current_penalty_sum,
  compared_initial_sum = EXCLUDED.compared_initial_sum,
  compared_current_sum = EXCLUDED.compared_current_sum,
  reduced_count = EXCLUDED.reduced_count,
  median_dollar_reduction = EXCLUDED.median_dollar_reduction,
  avg_dollar_reduction = EXCLUDED.avg_dollar_reduction,
  median_pct_reduction = EXCLUDED.median_pct_reduction,
  avg_pct_reduction = EXCLUDED.avg_pct_reduction,
  computed_at = EXCLUDED.computed_at
`;

function dimensionUpsertSql(keySql, minYear) {
  const yearFilter = minYear ? `WHERE issue_year >= '${minYear}'` : "";
  return `
INSERT INTO osha_citation_outcome_stats (
  dimension, dimension_key, citations, deleted, contested, non_deleted, penalty_base,
  unchanged, reduced_above_zero, reduced_to_zero, increased, current_missing,
  initial_penalty_sum, current_penalty_sum, compared_initial_sum, compared_current_sum,
  reduced_count, median_dollar_reduction, avg_dollar_reduction, median_pct_reduction,
  avg_pct_reduction, computed_at
)
SELECT
  $1, dimension_key, citations, deleted, contested, non_deleted, penalty_base,
  unchanged, reduced_above_zero, reduced_to_zero, increased, current_missing,
  initial_penalty_sum, current_penalty_sum, compared_initial_sum, compared_current_sum,
  reduced_count, median_dollar_reduction, avg_dollar_reduction, median_pct_reduction,
  avg_pct_reduction, NOW()
FROM (
  ${CLASSIFIED_CTE}
  SELECT
    COALESCE(${keySql}, 'unknown') AS dimension_key,
    ${METRICS}
  FROM classified
  ${yearFilter}
  GROUP BY 1
) aggregated
${CONFLICT_UPDATE}
`;
}

const OVERALL_UPSERT = `
INSERT INTO osha_citation_outcome_stats (
  dimension, dimension_key, citations, deleted, contested, non_deleted, penalty_base,
  unchanged, reduced_above_zero, reduced_to_zero, increased, current_missing,
  initial_penalty_sum, current_penalty_sum, compared_initial_sum, compared_current_sum,
  reduced_count, median_dollar_reduction, avg_dollar_reduction, median_pct_reduction,
  avg_pct_reduction, computed_at
)
SELECT
  'overall', 'all', citations, deleted, contested, non_deleted, penalty_base,
  unchanged, reduced_above_zero, reduced_to_zero, increased, current_missing,
  initial_penalty_sum, current_penalty_sum, compared_initial_sum, compared_current_sum,
  reduced_count, median_dollar_reduction, avg_dollar_reduction, median_pct_reduction,
  avg_pct_reduction, NOW()
FROM (
  ${CLASSIFIED_CTE}
  SELECT ${METRICS}
  FROM classified
) aggregated
${CONFLICT_UPDATE}
`;

async function upsertDimension(client, dimension, keySql, minYear) {
  console.log(`computing ${dimension}...`);
  const started = Date.now();
  await client.query(dimensionUpsertSql(keySql, minYear), [dimension]);
  console.log(`  ${dimension} done in ${((Date.now() - started) / 1000).toFixed(1)}s`);
}

const client = new pg.Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
});

await client.connect();
try {
  await client.query("SET statement_timeout = 0");
  await client.query(CREATE_SQL);
  console.log("computing overall...");
  const started = Date.now();
  await client.query(OVERALL_UPSERT);
  console.log(`  overall done in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  await upsertDimension(client, "year", "issue_year", "2010");
  await upsertDimension(client, "state", "site_state", null);
  await upsertDimension(client, "naics_sector", "naics_sector", null);
  await upsertDimension(client, "viol_type", "viol_type", null);
  const check = await client.query(
    `SELECT dimension, COUNT(*)::int AS n FROM osha_citation_outcome_stats GROUP BY dimension ORDER BY dimension`,
  );
  console.log(check.rows);
} finally {
  await client.end();
}

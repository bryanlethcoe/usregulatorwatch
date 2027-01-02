#!/usr/bin/env node
/**
 * Populate additive EPA outcome summary tables from the loaded ICIS case files.
 * Does not truncate, reload, delete, or update source epa_case_* rows.
 */
import { readFileSync } from "node:fs";
import pg from "pg";

function loadDatabaseUrl() {
  if (process.env.DATABASE_URL?.trim()) return process.env.DATABASE_URL.trim();
  try {
    const text = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
    const match = text.match(/^DATABASE_URL=(.*)$/m);
    return match?.[1]?.trim() || "";
  } catch {
    return "";
  }
}

const CASE_STATE_SQL = `
  SELECT activity_id,
         CASE
           WHEN COUNT(DISTINCT NULLIF(btrim(state_code), '')) = 1
             THEN MIN(NULLIF(btrim(state_code), ''))
           WHEN COUNT(DISTINCT NULLIF(btrim(state_code), '')) > 1
             THEN 'MULTI'
           ELSE NULL
         END AS state_code
  FROM epa_case_facilities
  GROUP BY activity_id
`;

async function main() {
  const databaseUrl = loadDatabaseUrl();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set");
  }
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL statement_timeout = '180000'");

    await client.query("DELETE FROM epa_case_outcome_stats");
    await client.query("DELETE FROM epa_case_outcome_breakdown");
    await client.query("DELETE FROM epa_case_status_breakdown");
    await client.query("DELETE FROM epa_case_timing_stats");
    await client.query("DELETE FROM epa_doj_referred_cases");

    await client.query(`
      CREATE TEMP TABLE epa_case_outcome_base ON COMMIT DROP AS
      SELECT
        e.activity_id,
        e.case_number,
        e.case_name,
        e.fiscal_year::int AS fiscal_year,
        COALESCE(cs.state_code, 'Not reported') AS state_code,
        NULLIF(btrim(e.activity_status_desc), '') AS status_label,
        NULLIF(btrim(e.enf_outcome_desc), '') AS outcome_label,
        NULLIF(btrim(e.doj_docket_nmbr), '') AS doj_docket_nmbr,
        e.activity_status_date,
        e.total_penalty_assessed_amt,
        p.fed_penalty,
        p.penalty_collected_amt
      FROM epa_case_enforcements e
      LEFT JOIN (${CASE_STATE_SQL}) cs ON cs.activity_id = e.activity_id
      LEFT JOIN epa_case_penalties p ON p.activity_id = e.activity_id
    `);

    const insertStats = async (dimension, keySql, fromSql = "epa_case_outcome_base") => {
      await client.query(`
        INSERT INTO epa_case_outcome_stats (
          dimension, dimension_key, cases, with_outcome, no_outcome, doj_docket_cases,
          header_assessed_cases, header_assessed_sum, federal_penalty_cases, federal_penalty_sum,
          collected_cases, collected_sum
        )
        SELECT
          $1,
          ${keySql},
          COUNT(*)::bigint,
          COUNT(*) FILTER (WHERE outcome_label IS NOT NULL)::bigint,
          COUNT(*) FILTER (WHERE outcome_label IS NULL)::bigint,
          COUNT(*) FILTER (WHERE doj_docket_nmbr IS NOT NULL)::bigint,
          COUNT(*) FILTER (WHERE total_penalty_assessed_amt IS NOT NULL AND total_penalty_assessed_amt > 0)::bigint,
          SUM(total_penalty_assessed_amt) FILTER (WHERE total_penalty_assessed_amt > 0),
          COUNT(*) FILTER (WHERE fed_penalty IS NOT NULL AND fed_penalty > 0)::bigint,
          SUM(fed_penalty) FILTER (WHERE fed_penalty > 0),
          COUNT(*) FILTER (WHERE penalty_collected_amt IS NOT NULL AND penalty_collected_amt > 0)::bigint,
          SUM(penalty_collected_amt) FILTER (WHERE penalty_collected_amt > 0)
        FROM ${fromSql}
        GROUP BY 2
      `, [dimension]);
    };

    await insertStats("overall", `'all'`);
    await insertStats("year", `fiscal_year::text`);
    await insertStats("state", `state_code`);

    await client.query(`
      INSERT INTO epa_case_outcome_stats (
        dimension, dimension_key, cases, with_outcome, no_outcome, doj_docket_cases,
        header_assessed_cases, header_assessed_sum, federal_penalty_cases, federal_penalty_sum,
        collected_cases, collected_sum
      )
      SELECT
        'statute',
        COALESCE(NULLIF(btrim(ls.statute_code), ''), 'Not reported'),
        COUNT(DISTINCT b.activity_id)::bigint,
        COUNT(DISTINCT b.activity_id) FILTER (WHERE b.outcome_label IS NOT NULL)::bigint,
        COUNT(DISTINCT b.activity_id) FILTER (WHERE b.outcome_label IS NULL)::bigint,
        COUNT(DISTINCT b.activity_id) FILTER (WHERE b.doj_docket_nmbr IS NOT NULL)::bigint,
        COUNT(DISTINCT b.activity_id) FILTER (WHERE b.total_penalty_assessed_amt > 0)::bigint,
        SUM(b.total_penalty_assessed_amt) FILTER (WHERE b.total_penalty_assessed_amt > 0),
        COUNT(DISTINCT b.activity_id) FILTER (WHERE b.fed_penalty > 0)::bigint,
        SUM(b.fed_penalty) FILTER (WHERE b.fed_penalty > 0),
        COUNT(DISTINCT b.activity_id) FILTER (WHERE b.penalty_collected_amt > 0)::bigint,
        SUM(b.penalty_collected_amt) FILTER (WHERE b.penalty_collected_amt > 0)
      FROM epa_case_outcome_base b
      JOIN epa_case_law_sections ls ON ls.activity_id = b.activity_id
      GROUP BY 2
    `);

    await client.query(`
      INSERT INTO epa_case_outcome_stats (
        dimension, dimension_key, cases, with_outcome, no_outcome, doj_docket_cases,
        header_assessed_cases, header_assessed_sum, federal_penalty_cases, federal_penalty_sum,
        collected_cases, collected_sum
      )
      SELECT
        'program',
        COALESCE(NULLIF(btrim(pr.program_desc), ''), pr.program_code, 'Not reported'),
        COUNT(DISTINCT b.activity_id)::bigint,
        COUNT(DISTINCT b.activity_id) FILTER (WHERE b.outcome_label IS NOT NULL)::bigint,
        COUNT(DISTINCT b.activity_id) FILTER (WHERE b.outcome_label IS NULL)::bigint,
        COUNT(DISTINCT b.activity_id) FILTER (WHERE b.doj_docket_nmbr IS NOT NULL)::bigint,
        COUNT(DISTINCT b.activity_id) FILTER (WHERE b.total_penalty_assessed_amt > 0)::bigint,
        SUM(b.total_penalty_assessed_amt) FILTER (WHERE b.total_penalty_assessed_amt > 0),
        COUNT(DISTINCT b.activity_id) FILTER (WHERE b.fed_penalty > 0)::bigint,
        SUM(b.fed_penalty) FILTER (WHERE b.fed_penalty > 0),
        COUNT(DISTINCT b.activity_id) FILTER (WHERE b.penalty_collected_amt > 0)::bigint,
        SUM(b.penalty_collected_amt) FILTER (WHERE b.penalty_collected_amt > 0)
      FROM epa_case_outcome_base b
      JOIN epa_case_programs pr ON pr.activity_id = b.activity_id
      GROUP BY 2
    `);

    await client.query(`
      INSERT INTO epa_case_outcome_breakdown (dimension, dimension_key, outcome_label, cases, federal_penalty_sum)
      SELECT 'overall', 'all', COALESCE(outcome_label, 'No outcome reported'), COUNT(*)::bigint,
             SUM(fed_penalty) FILTER (WHERE fed_penalty > 0)
      FROM epa_case_outcome_base
      GROUP BY 3
    `);
    await client.query(`
      INSERT INTO epa_case_outcome_breakdown (dimension, dimension_key, outcome_label, cases, federal_penalty_sum)
      SELECT 'year', fiscal_year::text, COALESCE(outcome_label, 'No outcome reported'), COUNT(*)::bigint,
             SUM(fed_penalty) FILTER (WHERE fed_penalty > 0)
      FROM epa_case_outcome_base
      GROUP BY 2, 3
    `);

    await client.query(`
      INSERT INTO epa_case_status_breakdown (dimension, dimension_key, status_label, cases)
      SELECT 'overall', 'all', COALESCE(status_label, 'Status not reported'), COUNT(*)::bigint
      FROM epa_case_outcome_base
      GROUP BY 3
    `);

    await client.query(`
      CREATE TEMP TABLE epa_case_milestone_bounds ON COMMIT DROP AS
      SELECT
        activity_id,
        MIN(CASE WHEN actual_date ~ '^[0-9]{1,2}/[0-9]{1,2}/[0-9]{4}$' THEN to_date(actual_date, 'MM/DD/YYYY') END) AS first_dt,
        MIN(CASE WHEN actual_date ~ '^[0-9]{1,2}/[0-9]{1,2}/[0-9]{4}$' THEN to_date(actual_date, 'MM/DD/YYYY') END)
          FILTER (WHERE sub_activity_type_desc IN ('Complaint Filed/Proposed Order', 'Complaint Filed With Court')) AS complaint_dt,
        MIN(CASE WHEN actual_date ~ '^[0-9]{1,2}/[0-9]{1,2}/[0-9]{4}$' THEN to_date(actual_date, 'MM/DD/YYYY') END)
          FILTER (WHERE sub_activity_type_desc = 'Final Order Issued') AS final_issued,
        MIN(CASE WHEN actual_date ~ '^[0-9]{1,2}/[0-9]{1,2}/[0-9]{4}$' THEN to_date(actual_date, 'MM/DD/YYYY') END)
          FILTER (WHERE sub_activity_type_desc = 'Final Order Entered') AS final_entered,
        MIN(CASE WHEN actual_date ~ '^[0-9]{1,2}/[0-9]{1,2}/[0-9]{4}$' THEN to_date(actual_date, 'MM/DD/YYYY') END)
          FILTER (WHERE sub_activity_type_desc = 'Enforcement Action Closed') AS closed,
        MIN(CASE WHEN actual_date ~ '^[0-9]{1,2}/[0-9]{1,2}/[0-9]{4}$' THEN to_date(actual_date, 'MM/DD/YYYY') END)
          FILTER (WHERE sub_activity_type_desc = 'Referred To Dept Of Justice') AS doj_ref
      FROM epa_case_milestones
      GROUP BY activity_id
    `);

    const insertTiming = async (pairKey, startCol, endCol) => {
      await client.query(`
        INSERT INTO epa_case_timing_stats (pair_key, dimension, dimension_key, cases_with_both, median_days, avg_days)
        SELECT $1, 'overall', 'all',
               COUNT(*)::bigint,
               PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY (${endCol} - ${startCol})),
               AVG(${endCol} - ${startCol})
        FROM epa_case_milestone_bounds
        WHERE ${startCol} IS NOT NULL AND ${endCol} IS NOT NULL AND ${endCol} >= ${startCol}
      `, [pairKey]);
      await client.query(`
        INSERT INTO epa_case_timing_stats (pair_key, dimension, dimension_key, cases_with_both, median_days, avg_days)
        SELECT $1, 'year', b.fiscal_year::text,
               COUNT(*)::bigint,
               PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY (m.${endCol} - m.${startCol})),
               AVG(m.${endCol} - m.${startCol})
        FROM epa_case_milestone_bounds m
        JOIN epa_case_outcome_base b ON b.activity_id = m.activity_id
        WHERE m.${startCol} IS NOT NULL AND m.${endCol} IS NOT NULL AND m.${endCol} >= m.${startCol}
        GROUP BY b.fiscal_year
      `, [pairKey]);
    };

    await insertTiming("first_to_final_order", "first_dt", "final_issued");
    await insertTiming("first_to_closed", "first_dt", "closed");
    await insertTiming("complaint_to_final_order", "complaint_dt", "final_issued");
    await insertTiming("complaint_to_closed", "complaint_dt", "closed");
    await insertTiming("doj_referral_to_entered", "doj_ref", "final_entered");

    await client.query(`
      INSERT INTO epa_doj_referred_cases (
        activity_id, case_number, case_name, defendant_names, facility_names, registry_id,
        state_code, statutes, fiscal_year, activity_status_desc, activity_status_date,
        enf_outcome_desc, doj_docket_nmbr, header_penalty_assessed, federal_penalty, penalty_collected
      )
      SELECT
        b.activity_id,
        b.case_number,
        b.case_name,
        (
          SELECT string_agg(DISTINCT d.defendant_name, '; ' ORDER BY d.defendant_name)
          FROM epa_case_defendants d
          WHERE d.activity_id = b.activity_id AND d.defendant_name IS NOT NULL
        ),
        (
          SELECT string_agg(DISTINCT f.facility_name, '; ' ORDER BY f.facility_name)
          FROM epa_case_facilities f
          WHERE f.activity_id = b.activity_id AND f.facility_name IS NOT NULL
        ),
        (
          SELECT MIN(f.registry_id)
          FROM epa_case_facilities f
          WHERE f.activity_id = b.activity_id AND f.registry_id IS NOT NULL
        ),
        NULLIF(b.state_code, 'Not reported'),
        (
          SELECT string_agg(DISTINCT ls.statute_code, ', ' ORDER BY ls.statute_code)
          FROM epa_case_law_sections ls
          WHERE ls.activity_id = b.activity_id AND ls.statute_code IS NOT NULL
        ),
        b.fiscal_year,
        b.status_label,
        b.activity_status_date,
        b.outcome_label,
        b.doj_docket_nmbr,
        b.total_penalty_assessed_amt,
        b.fed_penalty,
        b.penalty_collected_amt
      FROM epa_case_outcome_base b
      WHERE b.doj_docket_nmbr IS NOT NULL
    `);

    await client.query("COMMIT");

    const summary = await client.query(`
      SELECT cases, no_outcome, doj_docket_cases, federal_penalty_sum
      FROM epa_case_outcome_stats
      WHERE dimension = 'overall' AND dimension_key = 'all'
    `);
    const doj = await client.query(`SELECT COUNT(*)::int AS n FROM epa_doj_referred_cases`);
    console.log(JSON.stringify({ overall: summary.rows[0], doj_rows: doj.rows[0].n }, null, 2));
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

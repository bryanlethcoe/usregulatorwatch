#!/usr/bin/env node
/**
 * Populate trends_year_stats and trends_penalty_rankings from loaded tables.
 * Additive: creates and replaces rows only in these two summary tables.
 * Never truncates, reloads, deletes, or updates source records.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL or DATABASE_URL_UNPOOLED is required");
  process.exit(1);
}

const migration = fs.readFileSync(
  path.join(process.cwd(), "migrations/003_trends_stats.sql"),
  "utf8",
);

const NAICS_SECTOR_SQL = (expr) => `
  CASE
    WHEN ${expr} IS NULL OR btrim(${expr}) = '' THEN 'unknown'
    WHEN LEFT(btrim(${expr}), 2) IN ('00', '99') THEN 'unknown'
    WHEN btrim(${expr}) !~ '^[0-9]{2}' THEN 'unknown'
    WHEN LEFT(btrim(${expr}), 2) IN ('31', '32', '33') THEN '31-33'
    WHEN LEFT(btrim(${expr}), 2) IN ('44', '45') THEN '44-45'
    WHEN LEFT(btrim(${expr}), 2) IN ('48', '49') THEN '48-49'
    ELSE LEFT(btrim(${expr}), 2)
  END
`;

const STATE_SQL = (expr) => `
  CASE
    WHEN ${expr} IS NULL OR btrim(${expr}::text) = '' THEN ''
    WHEN upper(btrim(${expr}::text)) ~ '^[A-Z]{2}$' THEN upper(btrim(${expr}::text))
    ELSE ''
  END
`;

async function run(client, label, sql, params = []) {
  console.log(`computing ${label}...`);
  const started = Date.now();
  const result = await client.query(sql, params);
  console.log(`  ${label} done in ${((Date.now() - started) / 1000).toFixed(1)}s (${result.rowCount ?? 0} rows)`);
}

const client = new pg.Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
});

await client.connect();
try {
  await client.query("SET statement_timeout = 0");
  await client.query("SET work_mem = '256MB'");
  await client.query(migration);

  // Replace only the additive summary tables created by this script.
  await client.query("DELETE FROM trends_year_stats");
  await client.query("DELETE FROM trends_penalty_rankings");
  await client.query("DELETE FROM trends_penalty_leaders");

  await run(
    client,
    "phase 1 year stats",
    `
    INSERT INTO trends_year_stats (
      source, year, state, naics_sector, record_count, penalty_usd,
      proposed_penalty_usd, reported_cost_usd, fatalities, computed_at
    )
    SELECT
      agency,
      EXTRACT(YEAR FROM event_date)::int,
      ${STATE_SQL("state")},
      '',
      COUNT(*)::bigint,
      SUM(
        CASE
          WHEN agency = 'PHMSA' THEN COALESCE(NULLIF(metadata->>'assessed_penalty_usd', '')::numeric, penalty_usd)
          ELSE penalty_usd
        END
      ),
      SUM(NULLIF(metadata->>'proposed_penalty_usd', '')::numeric),
      SUM(reported_cost_usd),
      COALESCE(SUM(fatalities), 0)::bigint,
      NOW()
    FROM records
    WHERE event_date IS NOT NULL
    GROUP BY 1, 2, 3
    `,
  );

  await run(
    client,
    "EPA enforcement year stats",
    `
    INSERT INTO trends_year_stats (
      source, year, state, naics_sector, record_count, penalty_usd,
      proposed_penalty_usd, reported_cost_usd, fatalities, computed_at
    )
    SELECT
      'EPA',
      e.fiscal_year::int,
      ${STATE_SQL("f.state_code")},
      ${NAICS_SECTOR_SQL("f.primary_naics_code")},
      COUNT(*)::bigint,
      SUM(e.total_penalty_assessed_amt),
      NULL,
      NULL,
      0,
      NOW()
    FROM epa_case_enforcements e
    LEFT JOIN (
      SELECT DISTINCT ON (activity_id)
        activity_id,
        state_code,
        primary_naics_code
      FROM epa_case_facilities
      ORDER BY activity_id, registry_id NULLS LAST
    ) f ON f.activity_id = e.activity_id
    WHERE e.fiscal_year IS NOT NULL
    GROUP BY 1, 2, 3, 4
    `,
  );

  await run(
    client,
    "OSHA inspection year stats",
    `
    INSERT INTO trends_year_stats (
      source, year, state, naics_sector, record_count, penalty_usd,
      proposed_penalty_usd, reported_cost_usd, fatalities, computed_at
    )
    SELECT
      'OSHA',
      LEFT(i.open_date, 4)::int,
      ${STATE_SQL("i.site_state")},
      ${NAICS_SECTOR_SQL("i.naics_code")},
      COUNT(*)::bigint,
      SUM(p.penalty_usd),
      NULL,
      NULL,
      0,
      NOW()
    FROM osha_inspections i
    LEFT JOIN (
      SELECT activity_nr, SUM(current_penalty) AS penalty_usd
      FROM osha_violations
      WHERE COALESCE(delete_flag, '') <> 'X'
      GROUP BY activity_nr
    ) p ON p.activity_nr = i.activity_nr
    WHERE i.open_date ~ '^[0-9]{4}'
    GROUP BY 1, 2, 3, 4
    `,
  );

  await run(
    client,
    "PHMSA penalty rankings",
    `
    INSERT INTO trends_penalty_rankings (
      source, company_key, company_name, company_slug, year, state, naics_sector,
      penalty_usd, proposed_penalty_usd, record_count, computed_at
    )
    SELECT
      'PHMSA',
      COALESCE(NULLIF(company_slug, ''), lower(company_name)),
      company_name,
      company_slug,
      EXTRACT(YEAR FROM event_date)::int,
      ${STATE_SQL("state")},
      '',
      COALESCE(SUM(COALESCE(NULLIF(metadata->>'assessed_penalty_usd', '')::numeric, penalty_usd)), 0),
      COALESCE(SUM(NULLIF(metadata->>'proposed_penalty_usd', '')::numeric), 0),
      COUNT(*)::bigint,
      NOW()
    FROM records
    WHERE agency = 'PHMSA'
      AND event_date IS NOT NULL
      AND company_name IS NOT NULL
      AND (
        COALESCE(NULLIF(metadata->>'proposed_penalty_usd', '')::numeric, 0) > 0
        OR COALESCE(NULLIF(metadata->>'assessed_penalty_usd', '')::numeric, 0) > 0
        OR COALESCE(penalty_usd, 0) > 0
      )
    GROUP BY 1, 2, 3, 4, 5, 6
    `,
  );

  await run(
    client,
    "EPA penalty rankings",
    `
    INSERT INTO trends_penalty_rankings (
      source, company_key, company_name, company_slug, year, state, naics_sector,
      penalty_usd, proposed_penalty_usd, record_count, computed_at
    )
    SELECT
      'EPA',
      lower(d.defendant_name),
      d.defendant_name,
      NULL,
      e.fiscal_year::int,
      ${STATE_SQL("f.state_code")},
      ${NAICS_SECTOR_SQL("f.primary_naics_code")},
      SUM(e.total_penalty_assessed_amt),
      NULL,
      COUNT(*)::bigint,
      NOW()
    FROM epa_case_enforcements e
    JOIN (
      SELECT DISTINCT ON (activity_id)
        activity_id,
        defendant_name
      FROM epa_case_defendants
      WHERE defendant_name IS NOT NULL AND btrim(defendant_name) <> ''
      ORDER BY activity_id, defendant_name
    ) d ON d.activity_id = e.activity_id
    LEFT JOIN (
      SELECT DISTINCT ON (activity_id)
        activity_id,
        state_code,
        primary_naics_code
      FROM epa_case_facilities
      ORDER BY activity_id, registry_id NULLS LAST
    ) f ON f.activity_id = e.activity_id
    WHERE e.fiscal_year IS NOT NULL
      AND COALESCE(e.total_penalty_assessed_amt, 0) > 0
    GROUP BY 1, 2, 3, 5, 6, 7
    `,
  );

  await run(
    client,
    "OSHA penalty rankings",
    `
    INSERT INTO trends_penalty_rankings (
      source, company_key, company_name, company_slug, year, state, naics_sector,
      penalty_usd, proposed_penalty_usd, record_count, computed_at
    )
    SELECT
      'OSHA',
      lower(COALESCE(NULLIF(btrim(i.estab_name), ''), 'establishment not stored')),
      COALESCE(NULLIF(btrim(i.estab_name), ''), 'Establishment not stored'),
      NULL,
      LEFT(i.open_date, 4)::int,
      ${STATE_SQL("i.site_state")},
      ${NAICS_SECTOR_SQL("i.naics_code")},
      SUM(p.penalty_usd),
      NULL,
      COUNT(*)::bigint,
      NOW()
    FROM osha_inspections i
    JOIN (
      SELECT activity_nr, SUM(current_penalty) AS penalty_usd
      FROM osha_violations
      WHERE COALESCE(delete_flag, '') <> 'X'
        AND current_penalty > 0
      GROUP BY activity_nr
    ) p ON p.activity_nr = i.activity_nr
    WHERE i.open_date ~ '^[0-9]{4}'
    GROUP BY 1, 2, 3, 5, 6, 7
    `,
  );

  const check = await client.query(`
    SELECT 'year' AS kind, source, COUNT(*)::int AS n, SUM(record_count)::bigint AS records
    FROM trends_year_stats
    GROUP BY source
    UNION ALL
    SELECT 'rank', source, COUNT(*)::int, SUM(record_count)::bigint
    FROM trends_penalty_rankings
    GROUP BY source
    ORDER BY 1, 2
  `);
  console.log(check.rows);
} finally {
  await client.end();
}

const leaders = spawnSync(process.execPath, ["scripts/compute-trends-leaders.mjs"], {
  stdio: "inherit",
  env: process.env,
});
if (leaders.status !== 0) {
  process.exit(leaders.status ?? 1);
}

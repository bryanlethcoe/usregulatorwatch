#!/usr/bin/env node
/**
 * Refresh PHMSA ranking assessed fallbacks and populate trends_penalty_leaders.
 * Touches only the additive Trends summary tables.
 */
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

async function insertWindowLeaders(client, source, yearFrom, yearTo, dimension) {
  const extraSelect =
    dimension === "state"
      ? "state,"
      : dimension === "naics"
        ? "naics_sector,"
        : dimension === "year"
          ? "year,"
          : "";
  const extraGroup =
    dimension === "state"
      ? ", state"
      : dimension === "naics"
        ? ", naics_sector"
        : dimension === "year"
          ? ", year"
          : "";
  const extraWhere =
    dimension === "state"
      ? "AND state <> ''"
      : dimension === "naics"
        ? "AND naics_sector <> ''"
        : "";
  const yearFromExpr = dimension === "year" ? "year" : String(yearFrom);
  const yearToExpr = dimension === "year" ? "year" : String(yearTo);
  const stateExpr = dimension === "state" ? "state" : "''";
  const naicsExpr = dimension === "naics" ? "naics_sector" : "''";
  const partition = dimension === "all" ? "" : `PARTITION BY ${dimension === "naics" ? "naics_sector" : dimension}`;

  console.log(`  ${source} ${dimension} ${yearFrom}-${yearTo}`);
  const started = Date.now();
  await client.query(
    `
    INSERT INTO trends_penalty_leaders (
      source, year_from, year_to, state, naics_sector, rank,
      company_key, company_name, company_slug, penalty_usd,
      proposed_penalty_usd, record_count, computed_at
    )
    SELECT
      $1, year_from, year_to, state, naics_sector, rank,
      company_key, company_name, company_slug, penalty_usd,
      proposed_penalty_usd, record_count, NOW()
    FROM (
      SELECT
        ${yearFromExpr} AS year_from,
        ${yearToExpr} AS year_to,
        ${stateExpr} AS state,
        ${naicsExpr} AS naics_sector,
        company_key,
        company_name,
        company_slug,
        penalty_usd,
        proposed_penalty_usd,
        record_count,
        ROW_NUMBER() OVER (
          ${partition}
          ORDER BY
            ${source === "PHMSA" ? "COALESCE(proposed_penalty_usd, 0) DESC, penalty_usd DESC, company_name" : "penalty_usd DESC, company_name"}
        ) AS rank
      FROM (
        SELECT
          ${extraSelect}
          company_key,
          MIN(company_name) AS company_name,
          MIN(company_slug) AS company_slug,
          SUM(penalty_usd) AS penalty_usd,
          SUM(proposed_penalty_usd) AS proposed_penalty_usd,
          SUM(record_count)::bigint AS record_count
        FROM trends_penalty_rankings
        WHERE source = $1
          AND year >= $2
          AND year <= $3
          ${extraWhere}
        GROUP BY company_key${extraGroup}
        HAVING SUM(penalty_usd) > 0 OR SUM(COALESCE(proposed_penalty_usd, 0)) > 0
      ) grouped
    ) ranked
    WHERE rank <= 10
    ON CONFLICT (source, year_from, year_to, state, naics_sector, rank) DO UPDATE SET
      company_key = EXCLUDED.company_key,
      company_name = EXCLUDED.company_name,
      company_slug = EXCLUDED.company_slug,
      penalty_usd = EXCLUDED.penalty_usd,
      proposed_penalty_usd = EXCLUDED.proposed_penalty_usd,
      record_count = EXCLUDED.record_count,
      computed_at = EXCLUDED.computed_at
    `,
    [source, yearFrom, yearTo],
  );
  console.log(`    done in ${((Date.now() - started) / 1000).toFixed(1)}s`);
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

  console.log("refreshing PHMSA rankings...");
  await client.query("DELETE FROM trends_penalty_rankings WHERE source = 'PHMSA'");
  await client.query(`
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
      CASE
        WHEN state IS NULL OR btrim(state::text) = '' THEN ''
        WHEN upper(btrim(state::text)) ~ '^[A-Z]{2}$' THEN upper(btrim(state::text))
        ELSE ''
      END,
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
  `);

  console.log("computing penalty leaders...");
  await client.query("DELETE FROM trends_penalty_leaders");
  for (const source of ["PHMSA", "EPA", "OSHA"]) {
    await insertWindowLeaders(client, source, 1990, 2027, "all");
    await insertWindowLeaders(client, source, 2010, 2027, "all");
    await insertWindowLeaders(client, source, 1970, 2027, "year");
    await insertWindowLeaders(client, source, 1990, 2027, "state");
    await insertWindowLeaders(client, source, 2010, 2027, "state");
    if (source !== "PHMSA") {
      await insertWindowLeaders(client, source, 1990, 2027, "naics");
      await insertWindowLeaders(client, source, 2010, 2027, "naics");
    }
  }
  const count = await client.query(`SELECT COUNT(*)::int AS n FROM trends_penalty_leaders`);
  console.log(count.rows[0]);
} finally {
  await client.end();
}

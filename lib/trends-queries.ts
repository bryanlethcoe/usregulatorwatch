import { cacheLife } from "next/cache";
import { hasDatabaseUrl, queryTimed } from "@/lib/db";
import { tableExists } from "@/lib/tables";
import {
  effectiveYearFrom,
  effectiveYearTo,
  sourcesForFilter,
  type TrendsFilters,
  type TrendsPenaltyRank,
  type TrendsSource,
  type TrendsYearRow,
} from "@/lib/trends";

function toNumber(value: unknown): number {
  const numeric = Number(value ?? 0);
  return Number.isFinite(numeric) ? numeric : 0;
}

function mapYearRow(row: Record<string, unknown>): TrendsYearRow {
  return {
    source: String(row.source) as TrendsSource,
    year: toNumber(row.year),
    state: String(row.state ?? ""),
    naics_sector: String(row.naics_sector ?? ""),
    record_count: toNumber(row.record_count),
    penalty_usd: row.penalty_usd == null ? null : String(row.penalty_usd),
    proposed_penalty_usd: row.proposed_penalty_usd == null ? null : String(row.proposed_penalty_usd),
    reported_cost_usd: row.reported_cost_usd == null ? null : String(row.reported_cost_usd),
    fatalities: toNumber(row.fatalities),
  };
}

export async function trendsTablesReady(): Promise<boolean> {
  if (!hasDatabaseUrl()) return false;
  return (await tableExists("trends_year_stats")) && (await tableExists("trends_penalty_rankings"));
}

async function loadLeaders(
  filters: TrendsFilters,
  source: TrendsSource,
  limit: number,
): Promise<TrendsPenaltyRank[] | null> {
  if (!(await tableExists("trends_penalty_leaders"))) return null;
  const rows = await queryTimed<Record<string, unknown>>(
    `
    SELECT
      source, company_key, company_name, company_slug,
      penalty_usd::text AS penalty_usd,
      proposed_penalty_usd::text AS proposed_penalty_usd,
      record_count
    FROM trends_penalty_leaders
    WHERE source = $1
      AND year_from = $2
      AND year_to = $3
      AND state = $4
      AND naics_sector = $5
      AND rank <= $6
    ORDER BY rank
    `,
    [
      source,
      effectiveYearFrom(filters),
      effectiveYearTo(filters),
      filters.state ?? "",
      filters.naics ?? "",
      limit,
    ],
    8_000,
  );
  if (rows.length === 0) return null;
  return rows.map((row) => ({
    source: String(row.source) as TrendsSource,
    company_key: String(row.company_key),
    company_name: String(row.company_name),
    company_slug: row.company_slug == null ? null : String(row.company_slug),
    penalty_usd: String(row.penalty_usd ?? "0"),
    proposed_penalty_usd: row.proposed_penalty_usd == null ? null : String(row.proposed_penalty_usd),
    record_count: toNumber(row.record_count),
  }));
}

export async function loadTrendsYearRows(filters: TrendsFilters): Promise<TrendsYearRow[]> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!(await trendsTablesReady())) return [];

  const sources = sourcesForFilter(filters);
  const params: unknown[] = [sources, effectiveYearFrom(filters), effectiveYearTo(filters)];
  const clauses = [
    "source = ANY($1::text[])",
    "year >= $2",
    "year <= $3",
  ];
  if (filters.state) {
    params.push(filters.state);
    clauses.push(`state = $${params.length}`);
  }
  if (filters.naics) {
    params.push(filters.naics);
    clauses.push(`naics_sector = $${params.length}`);
  }

  const rows = await queryTimed<Record<string, unknown>>(
    `
    SELECT
      source,
      year,
      state,
      naics_sector,
      record_count,
      penalty_usd::text AS penalty_usd,
      proposed_penalty_usd::text AS proposed_penalty_usd,
      reported_cost_usd::text AS reported_cost_usd,
      fatalities
    FROM trends_year_stats
    WHERE ${clauses.join(" AND ")}
    `,
    params,
    8_000,
  );
  return rows.map(mapYearRow);
}

export async function loadTrendsPenaltyRanks(
  filters: TrendsFilters,
  source: TrendsSource,
  limit = 10,
): Promise<TrendsPenaltyRank[]> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!(await trendsTablesReady())) return [];

  const leaders = await loadLeaders(filters, source, limit);
  if (leaders) return leaders;

  const params: unknown[] = [source, effectiveYearFrom(filters), effectiveYearTo(filters)];
  const clauses = ["source = $1", "year >= $2", "year <= $3"];
  if (filters.state) {
    params.push(filters.state);
    clauses.push(`state = $${params.length}`);
  }
  if (filters.naics) {
    params.push(filters.naics);
    clauses.push(`naics_sector = $${params.length}`);
  }
  params.push(limit);

  const order =
    source === "PHMSA"
      ? "SUM(COALESCE(proposed_penalty_usd, 0)) DESC, SUM(penalty_usd) DESC, company_name"
      : "SUM(penalty_usd) DESC, company_name";

  const rows = await queryTimed<Record<string, unknown>>(
    `
    SELECT
      source,
      company_key,
      MIN(company_name) AS company_name,
      MIN(company_slug) AS company_slug,
      SUM(penalty_usd)::text AS penalty_usd,
      SUM(proposed_penalty_usd)::text AS proposed_penalty_usd,
      SUM(record_count)::bigint AS record_count
    FROM trends_penalty_rankings
    WHERE ${clauses.join(" AND ")}
    GROUP BY source, company_key
    HAVING SUM(penalty_usd) > 0 OR SUM(COALESCE(proposed_penalty_usd, 0)) > 0
    ORDER BY ${order}
    LIMIT $${params.length}
    `,
    params,
    25_000,
  );

  return rows.map((row) => ({
    source: String(row.source) as TrendsSource,
    company_key: String(row.company_key),
    company_name: String(row.company_name),
    company_slug: row.company_slug == null ? null : String(row.company_slug),
    penalty_usd: String(row.penalty_usd ?? "0"),
    proposed_penalty_usd: row.proposed_penalty_usd == null ? null : String(row.proposed_penalty_usd),
    record_count: toNumber(row.record_count),
  }));
}

export type YearSeriesPoint = {
  year: number;
  values: Record<string, number>;
  total: number;
};

export function rollupYearCounts(rows: TrendsYearRow[], sources: TrendsSource[]): YearSeriesPoint[] {
  const byYear = new Map<number, Record<string, number>>();
  for (const row of rows) {
    const current = byYear.get(row.year) ?? Object.fromEntries(sources.map((source) => [source, 0]));
    current[row.source] = (current[row.source] ?? 0) + row.record_count;
    byYear.set(row.year, current);
  }
  return [...byYear.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([year, values]) => ({
      year,
      values,
      total: sources.reduce((sum, source) => sum + (values[source] ?? 0), 0),
    }));
}

export function rollupYearMoney(
  rows: TrendsYearRow[],
  field: "penalty_usd" | "proposed_penalty_usd" | "reported_cost_usd",
  sources: TrendsSource[],
): YearSeriesPoint[] {
  const byYear = new Map<number, Record<string, number>>();
  for (const row of rows) {
    if (!sources.includes(row.source)) continue;
    const amount = Number(row[field] ?? 0);
    if (!Number.isFinite(amount) || amount === 0) {
      if (!byYear.has(row.year)) {
        byYear.set(row.year, Object.fromEntries(sources.map((source) => [source, 0])));
      }
      continue;
    }
    const current = byYear.get(row.year) ?? Object.fromEntries(sources.map((source) => [source, 0]));
    current[row.source] = (current[row.source] ?? 0) + amount;
    byYear.set(row.year, current);
  }
  return [...byYear.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([year, values]) => ({
      year,
      values,
      total: sources.reduce((sum, source) => sum + (values[source] ?? 0), 0),
    }));
}

export function sumField(rows: TrendsYearRow[], field: "record_count" | "fatalities"): number {
  return rows.reduce((sum, row) => sum + row[field], 0);
}

export function sumMoney(
  rows: TrendsYearRow[],
  field: "penalty_usd" | "proposed_penalty_usd" | "reported_cost_usd",
): number {
  return rows.reduce((sum, row) => sum + Number(row[field] ?? 0), 0);
}

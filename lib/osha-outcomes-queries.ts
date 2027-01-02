import { cacheLife } from "next/cache";
import { hasDatabaseUrl, queryTimed } from "@/lib/db";
import type { OshaOutcomeStatsRow } from "@/lib/osha-outcomes";
import { tableExists } from "@/lib/tables";

function toNumber(value: unknown): number {
  const numeric = Number(value ?? 0);
  return Number.isFinite(numeric) ? numeric : 0;
}

function mapRow(row: Record<string, unknown>): OshaOutcomeStatsRow {
  return {
    dimension: String(row.dimension),
    dimension_key: String(row.dimension_key),
    citations: toNumber(row.citations),
    deleted: toNumber(row.deleted),
    contested: toNumber(row.contested),
    non_deleted: toNumber(row.non_deleted),
    penalty_base: toNumber(row.penalty_base),
    unchanged: toNumber(row.unchanged),
    reduced_above_zero: toNumber(row.reduced_above_zero),
    reduced_to_zero: toNumber(row.reduced_to_zero),
    increased: toNumber(row.increased),
    current_missing: toNumber(row.current_missing),
    initial_penalty_sum: row.initial_penalty_sum == null ? null : String(row.initial_penalty_sum),
    current_penalty_sum: row.current_penalty_sum == null ? null : String(row.current_penalty_sum),
    compared_initial_sum: row.compared_initial_sum == null ? null : String(row.compared_initial_sum),
    compared_current_sum: row.compared_current_sum == null ? null : String(row.compared_current_sum),
    reduced_count: toNumber(row.reduced_count),
    median_dollar_reduction:
      row.median_dollar_reduction == null ? null : String(row.median_dollar_reduction),
    avg_dollar_reduction: row.avg_dollar_reduction == null ? null : String(row.avg_dollar_reduction),
    median_pct_reduction: row.median_pct_reduction == null ? null : String(row.median_pct_reduction),
    avg_pct_reduction: row.avg_pct_reduction == null ? null : String(row.avg_pct_reduction),
    computed_at: String(row.computed_at ?? ""),
  };
}

export async function getOshaCitationOutcomes(): Promise<{
  overall: OshaOutcomeStatsRow | null;
  years: OshaOutcomeStatsRow[];
  states: OshaOutcomeStatsRow[];
  naics: OshaOutcomeStatsRow[];
  violTypes: OshaOutcomeStatsRow[];
}> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!hasDatabaseUrl() || !(await tableExists("osha_citation_outcome_stats"))) {
    return { overall: null, years: [], states: [], naics: [], violTypes: [] };
  }

  const rows = (
    await queryTimed<Record<string, unknown>>(
      `
      SELECT
        dimension, dimension_key, citations, deleted, contested, non_deleted, penalty_base,
        unchanged, reduced_above_zero, reduced_to_zero, increased, current_missing,
        initial_penalty_sum::text AS initial_penalty_sum,
        current_penalty_sum::text AS current_penalty_sum,
        compared_initial_sum::text AS compared_initial_sum,
        compared_current_sum::text AS compared_current_sum,
        reduced_count,
        median_dollar_reduction::text AS median_dollar_reduction,
        avg_dollar_reduction::text AS avg_dollar_reduction,
        median_pct_reduction::text AS median_pct_reduction,
        avg_pct_reduction::text AS avg_pct_reduction,
        computed_at::text AS computed_at
      FROM osha_citation_outcome_stats
      `,
    )
  ).map(mapRow);

  const byDimension = (dimension: string) => rows.filter((row) => row.dimension === dimension);
  return {
    overall: rows.find((row) => row.dimension === "overall" && row.dimension_key === "all") ?? null,
    years: byDimension("year").sort((a, b) => a.dimension_key.localeCompare(b.dimension_key)),
    states: byDimension("state").sort((a, b) => b.citations - a.citations),
    naics: byDimension("naics_sector").sort((a, b) => b.citations - a.citations),
    violTypes: byDimension("viol_type").sort((a, b) => b.citations - a.citations),
  };
}

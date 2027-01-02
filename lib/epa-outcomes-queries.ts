import { cacheLife } from "next/cache";
import { hasDatabaseUrl, queryTimed, queryTimedOne } from "@/lib/db";
import { DOJ_PAGE_SIZE, outcomeLabel } from "@/lib/epa-outcomes";
import type { EpaDojFilters } from "@/lib/epa-doj-filters";
import { hasMoreOffset, splitHasMore } from "@/lib/has-more";
import { tableExists } from "@/lib/tables";

export type EpaOutcomeStatsRow = {
  dimension: string;
  dimension_key: string;
  cases: string;
  with_outcome: string;
  no_outcome: string;
  doj_docket_cases: string;
  header_assessed_cases: string;
  header_assessed_sum: string | null;
  federal_penalty_cases: string;
  federal_penalty_sum: string | null;
  collected_cases: string;
  collected_sum: string | null;
};

export type EpaOutcomeBreakdownRow = {
  dimension: string;
  dimension_key: string;
  outcome_label: string;
  cases: string;
  federal_penalty_sum: string | null;
};

export type EpaStatusBreakdownRow = {
  dimension: string;
  dimension_key: string;
  status_label: string;
  cases: string;
};

export type EpaTimingStatsRow = {
  pair_key: string;
  dimension: string;
  dimension_key: string;
  cases_with_both: string;
  median_days: string | null;
  avg_days: string | null;
};

export type EpaDojCaseRow = {
  activity_id: string;
  case_number: string | null;
  case_name: string | null;
  defendant_names: string | null;
  facility_names: string | null;
  registry_id: string | null;
  state_code: string | null;
  statutes: string | null;
  fiscal_year: number | null;
  activity_status_desc: string | null;
  activity_status_date: string | null;
  enf_outcome_desc: string | null;
  doj_docket_nmbr: string;
  header_penalty_assessed: string | null;
  federal_penalty: string | null;
  penalty_collected: string | null;
};

export type EpaCaseDetail = {
  activity_id: string;
  case_number: string | null;
  case_name: string | null;
  state_code: string | null;
  region_code: string | null;
  fiscal_year: string | null;
  activity_status_desc: string | null;
  activity_status_date: string | null;
  case_status_date: string | null;
  doj_docket_nmbr: string | null;
  enf_outcome_desc: string | null;
  total_penalty_assessed_amt: string | null;
  total_cost_recovery_amt: string | null;
  total_comp_action_amt: string | null;
  lead: string | null;
  federal_penalty: string | null;
  penalty_collected: string | null;
  defendants: string[];
  facilities: Array<{
    registry_id: string | null;
    facility_name: string | null;
    city: string | null;
    state_code: string | null;
  }>;
  statutes: string[];
  programs: string[];
  milestones: Array<{ label: string; actual_date: string | null }>;
};

async function outcomesReady(): Promise<boolean> {
  return hasDatabaseUrl() && (await tableExists("epa_case_outcome_stats"));
}

export async function getEpaCaseOutcomes(): Promise<{
  overall: EpaOutcomeStatsRow | null;
  outcomes: EpaOutcomeBreakdownRow[];
  statuses: EpaStatusBreakdownRow[];
  years: EpaOutcomeStatsRow[];
  states: EpaOutcomeStatsRow[];
  statutes: EpaOutcomeStatsRow[];
  programs: EpaOutcomeStatsRow[];
  timing: EpaTimingStatsRow[];
  yearOutcomes: EpaOutcomeBreakdownRow[];
}> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!(await outcomesReady())) {
    return {
      overall: null,
      outcomes: [],
      statuses: [],
      years: [],
      states: [],
      statutes: [],
      programs: [],
      timing: [],
      yearOutcomes: [],
    };
  }

  const [stats, outcomes, statuses, timing] = await Promise.all([
    queryTimed<EpaOutcomeStatsRow>(
      `
      SELECT dimension, dimension_key, cases::text, with_outcome::text, no_outcome::text,
             doj_docket_cases::text, header_assessed_cases::text, header_assessed_sum::text,
             federal_penalty_cases::text, federal_penalty_sum::text, collected_cases::text,
             collected_sum::text
      FROM epa_case_outcome_stats
      `,
    ),
    queryTimed<EpaOutcomeBreakdownRow>(
      `
      SELECT dimension, dimension_key, outcome_label, cases::text, federal_penalty_sum::text
      FROM epa_case_outcome_breakdown
      `,
    ),
    queryTimed<EpaStatusBreakdownRow>(
      `
      SELECT dimension, dimension_key, status_label, cases::text
      FROM epa_case_status_breakdown
      `,
    ),
    queryTimed<EpaTimingStatsRow>(
      `
      SELECT pair_key, dimension, dimension_key, cases_with_both::text, median_days::text, avg_days::text
      FROM epa_case_timing_stats
      `,
    ),
  ]);

  const byDim = (dimension: string) => stats.filter((row) => row.dimension === dimension);
  return {
    overall: stats.find((row) => row.dimension === "overall") ?? null,
    outcomes: outcomes
      .filter((row) => row.dimension === "overall")
      .sort((a, b) => Number(b.cases) - Number(a.cases)),
    statuses: statuses
      .filter((row) => row.dimension === "overall")
      .sort((a, b) => Number(b.cases) - Number(a.cases)),
    years: byDim("year").sort((a, b) => Number(a.dimension_key) - Number(b.dimension_key)),
    states: byDim("state").sort((a, b) => Number(b.cases) - Number(a.cases)),
    statutes: byDim("statute").sort((a, b) => Number(b.cases) - Number(a.cases)),
    programs: byDim("program").sort((a, b) => Number(b.cases) - Number(a.cases)).slice(0, 15),
    timing: timing.filter((row) => row.dimension === "overall"),
    yearOutcomes: outcomes.filter((row) => row.dimension === "year"),
  };
}

export async function getEpaDojCases(filters: EpaDojFilters): Promise<{
  rows: EpaDojCaseRow[];
  hasMore: boolean;
  page: number;
  total: number | null;
}> {
  if (!(await tableExists("epa_doj_referred_cases"))) {
    return { rows: [], hasMore: false, page: filters.page, total: null };
  }

  const params: unknown[] = [];
  const clauses: string[] = [];
  const push = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };
  if (filters.caseNumber) clauses.push(`case_number = ${push(filters.caseNumber)}`);
  if (filters.docket) clauses.push(`doj_docket_nmbr = ${push(filters.docket)}`);
  if (filters.state) clauses.push(`state_code = ${push(filters.state)}`);
  if (filters.year) clauses.push(`fiscal_year = ${push(filters.year)}`);
  if (filters.statute) clauses.push(`statutes ILIKE ${push(`%${filters.statute}%`)}`);
  if (filters.outcome === "No outcome reported") {
    clauses.push(`(enf_outcome_desc IS NULL OR btrim(enf_outcome_desc) = '')`);
  } else if (filters.outcome) {
    clauses.push(`enf_outcome_desc = ${push(filters.outcome)}`);
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const filterParams = [...params];
  const limit = DOJ_PAGE_SIZE + 1;
  const offset = hasMoreOffset(filters.page, DOJ_PAGE_SIZE);
  const rows = await queryTimed<EpaDojCaseRow>(
    `
    SELECT activity_id, case_number, case_name, defendant_names, facility_names, registry_id,
           state_code, statutes, fiscal_year, activity_status_desc, activity_status_date,
           enf_outcome_desc, doj_docket_nmbr, header_penalty_assessed::text AS header_penalty_assessed,
           federal_penalty::text AS federal_penalty, penalty_collected::text AS penalty_collected
    FROM epa_doj_referred_cases
    ${where}
    ORDER BY fiscal_year DESC NULLS LAST, activity_id DESC
    LIMIT ${push(limit)} OFFSET ${push(offset)}
    `,
    params,
  );
  const totalRow = await queryTimedOne<{ n: string }>(
    `SELECT COUNT(*)::text AS n FROM epa_doj_referred_cases ${where}`,
    filterParams,
  );
  return {
    ...splitHasMore(rows, DOJ_PAGE_SIZE, filters.page),
    total: totalRow ? Number(totalRow.n) : null,
  };
}

export async function getEpaCaseDetail(activityId: string): Promise<EpaCaseDetail | null> {
  if (!hasDatabaseUrl() || !(await tableExists("epa_case_enforcements"))) return null;
  const row = await queryTimedOne<Omit<EpaCaseDetail, "defendants" | "facilities" | "statutes" | "programs" | "milestones">>(
    `
    SELECT e.activity_id, e.case_number, e.case_name, e.state_code, e.region_code,
           e.fiscal_year::text AS fiscal_year, e.activity_status_desc, e.activity_status_date,
           e.case_status_date, e.doj_docket_nmbr, e.enf_outcome_desc,
           e.total_penalty_assessed_amt::text AS total_penalty_assessed_amt,
           e.total_cost_recovery_amt::text AS total_cost_recovery_amt,
           e.total_comp_action_amt::text AS total_comp_action_amt, e.lead,
           p.fed_penalty::text AS federal_penalty, p.penalty_collected_amt::text AS penalty_collected
    FROM epa_case_enforcements e
    LEFT JOIN epa_case_penalties p ON p.activity_id = e.activity_id
    WHERE e.activity_id = $1
    `,
    [activityId],
  );
  if (!row) return null;

  const [defendants, facilities, statutes, programs, milestones] = await Promise.all([
    queryTimed<{ defendant_name: string | null }>(
      `SELECT defendant_name FROM epa_case_defendants WHERE activity_id = $1 ORDER BY defendant_name LIMIT 25`,
      [activityId],
    ),
    queryTimed<EpaCaseDetail["facilities"][number]>(
      `
      SELECT registry_id, facility_name, city, state_code
      FROM epa_case_facilities
      WHERE activity_id = $1
      ORDER BY facility_name
      LIMIT 25
      `,
      [activityId],
    ),
    queryTimed<{ statute_code: string | null }>(
      `
      SELECT DISTINCT statute_code
      FROM epa_case_law_sections
      WHERE activity_id = $1 AND statute_code IS NOT NULL
      ORDER BY statute_code
      `,
      [activityId],
    ),
    queryTimed<{ program_desc: string | null }>(
      `
      SELECT DISTINCT program_desc
      FROM epa_case_programs
      WHERE activity_id = $1 AND program_desc IS NOT NULL
      ORDER BY program_desc
      LIMIT 20
      `,
      [activityId],
    ),
    queryTimed<{ label: string; actual_date: string | null }>(
      `
      SELECT sub_activity_type_desc AS label, actual_date
      FROM epa_case_milestones
      WHERE activity_id = $1
      ORDER BY actual_date, sub_activity_type_desc
      LIMIT 40
      `,
      [activityId],
    ),
  ]);

  return {
    ...row,
    enf_outcome_desc: outcomeLabel(row.enf_outcome_desc) === "No outcome reported" ? null : row.enf_outcome_desc,
    defendants: defendants.map((item) => item.defendant_name).filter((value): value is string => Boolean(value)),
    facilities,
    statutes: statutes.map((item) => item.statute_code).filter((value): value is string => Boolean(value)),
    programs: programs.map((item) => item.program_desc).filter((value): value is string => Boolean(value)),
    milestones,
  };
}

export async function getEpaCasesForFacility(registryId: string): Promise<
  Array<{
    activity_id: string;
    case_number: string | null;
    case_name: string | null;
    fiscal_year: string | null;
    enf_outcome_desc: string | null;
    doj_docket_nmbr: string | null;
  }>
> {
  if (!hasDatabaseUrl() || !(await tableExists("epa_case_facilities"))) return [];
  return queryTimed(
    `
    SELECT e.activity_id, e.case_number, e.case_name, e.fiscal_year::text AS fiscal_year,
           e.enf_outcome_desc, e.doj_docket_nmbr
    FROM epa_case_facilities f
    JOIN epa_case_enforcements e ON e.activity_id = f.activity_id
    WHERE f.registry_id = $1
    ORDER BY e.fiscal_year DESC NULLS LAST, e.activity_id DESC
    LIMIT 15
    `,
    [registryId],
  );
}

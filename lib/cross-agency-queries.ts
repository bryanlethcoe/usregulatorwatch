import { cacheLife } from "next/cache";
import { PAGE_SIZE } from "@/lib/constants";
import { hasDatabaseUrl, queryTimed, queryTimedOne } from "@/lib/db";
import { pageOffset } from "@/lib/pagination";
import { tableExists } from "@/lib/tables";

export type RecentOshaMatch = {
  activity_nr: string;
  estab_name: string | null;
  site_city: string | null;
  site_state: string | null;
  open_date: string | null;
  match_label: string;
};

export type RecentEpaFacility = {
  registry_id: string;
  fac_name: string | null;
  city: string | null;
  state: string | null;
};

export type RecentEpaCase = {
  activity_id: string;
  case_name: string | null;
  case_number: string | null;
  fiscal_year: string | number | null;
  status: string | null;
  penalty_usd: string | null;
};

export type RecentTriFacility = {
  trifd: string;
  registry_id: string | null;
  facility_name: string | null;
  city: string | null;
  state: string | null;
  latest_reporting_year: number | null;
  parent_name: string | null;
};

export type RelatedCompany = {
  slug: string;
  name: string;
  records?: number;
};

export type CompanyCrossAgencyRollup = {
  company_slug: string;
  display_name: string;
  payload: {
    stage1: {
      agencies: string[];
      total_records: number;
      incident_count: number;
      enforcement_count: number;
      investigation_count: number;
      notification_count: number;
      total_fatalities: number;
      total_injuries: number;
      total_reported_cost_usd: string;
      total_penalty_usd: string;
      latest_event_date: string | null;
      agency_counts: Record<string, number>;
    };
    parent: {
      slug: string;
      name: string;
      confidence: string;
      match_method: string;
      latest_reporting_year: number | null;
    } | null;
    related_companies: RelatedCompany[];
    osha: {
      inspection_count: number;
      penalty_usd: string;
      match_label: string;
      recent: RecentOshaMatch[];
    };
    epa_frs: { facility_count: number; recent: RecentEpaFacility[] };
    epa_icis: { case_count: number; penalty_usd: string; recent: RecentEpaCase[] };
    epa_tri: { facility_count: number; recent: RecentTriFacility[] };
    epa_rmp: { record_count: number };
  };
};

export type ParentCrossAgencyRollup = {
  parent_slug: string;
  rollup_parent_co_name: string;
  payload: {
    latest_reporting_year: number | null;
    facility_count: number;
    phase1_record_count: number;
    related_companies: RelatedCompany[];
    phase1_agencies: Array<{
      agency: string;
      record_count: number;
      penalty_usd: string;
      reported_cost_usd: string;
    }>;
    osha: {
      inspection_count: number;
      penalty_usd: string;
      match_label: string;
      recent: RecentOshaMatch[];
    };
    epa_icis: { case_count: number; penalty_usd: string; recent: RecentEpaCase[] };
    epa_frs: { facility_count: number };
    epa_tri: { facility_count: number };
  };
};

export type MatchCoverage = {
  generated_at?: string;
  stage1_records?: number;
  company_profiles?: number;
  tri_record_links?: number;
  tri_company_links?: number;
  tri_record_coverage_pct?: number;
  tri_company_coverage_pct?: number;
  bsee_investigations?: number;
  bsee_investigations_without_operator?: number;
  ntsb_records?: number;
  ntsb_with_company_name?: number;
  osha_inspections?: number;
  osha_name_only_candidates?: number;
  osha_name_only_distinct_inspections?: number;
  osha_high_confidence_matches?: number;
  osha_high_confidence_companies?: number;
  osha_uncertain_excluded?: number;
  osha_ambiguous_high_excluded?: number;
  epa_frs_company_links?: number;
  epa_icis_company_links?: number;
  epa_tri_company_links?: number;
  parent_osha_matches?: number;
  parent_epa_cases?: number;
};

async function ready(table: string): Promise<boolean> {
  return hasDatabaseUrl() && (await tableExists(table));
}

export async function getCompanyCrossAgencyRollup(
  slug: string,
): Promise<CompanyCrossAgencyRollup | null> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!(await ready("company_cross_agency_rollups"))) return null;
  return queryTimedOne<CompanyCrossAgencyRollup>(
    `SELECT company_slug, display_name, payload FROM company_cross_agency_rollups WHERE company_slug = $1`,
    [slug],
  );
}

export async function getParentCrossAgencyRollup(
  slug: string,
): Promise<ParentCrossAgencyRollup | null> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!(await ready("parent_cross_agency_rollups"))) return null;
  return queryTimedOne<ParentCrossAgencyRollup>(
    `SELECT parent_slug, rollup_parent_co_name, payload FROM parent_cross_agency_rollups WHERE parent_slug = $1`,
    [slug],
  );
}

export async function getMatchCoverage(): Promise<MatchCoverage | null> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!(await ready("cross_agency_match_coverage"))) return null;
  const row = await queryTimedOne<{ payload: MatchCoverage }>(
    `SELECT payload FROM cross_agency_match_coverage WHERE key = 'summary'`,
  );
  return row?.payload ?? null;
}

export async function getCompanyOshaMatches(filters: {
  slug: string;
  page: number;
}): Promise<{ rows: RecentOshaMatch[]; total: number; page: number }> {
  if (!(await ready("company_osha_matches"))) return { rows: [], total: 0, page: 1 };
  const countRow = await queryTimedOne<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM company_osha_matches WHERE company_slug = $1`,
    [filters.slug],
  );
  const total = Number(countRow?.total ?? 0);
  const page = Math.min(Math.max(filters.page, 1), Math.max(1, Math.ceil(total / PAGE_SIZE) || 1));
  const rows = await queryTimed<RecentOshaMatch>(
    `
    SELECT activity_nr, estab_name, site_city, site_state, open_date, 'Name/address match' AS match_label
    FROM company_osha_matches
    WHERE company_slug = $1
    ORDER BY open_date DESC NULLS LAST, activity_nr
    LIMIT $2 OFFSET $3
    `,
    [filters.slug, PAGE_SIZE, pageOffset(page)],
  );
  return { rows, total, page };
}

export async function getCompanyEpaCases(filters: {
  slug: string;
  page: number;
}): Promise<{ rows: RecentEpaCase[]; total: number; page: number }> {
  if (!(await ready("company_epa_cases"))) return { rows: [], total: 0, page: 1 };
  const countRow = await queryTimedOne<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM company_epa_cases WHERE company_slug = $1`,
    [filters.slug],
  );
  const total = Number(countRow?.total ?? 0);
  const page = Math.min(Math.max(filters.page, 1), Math.max(1, Math.ceil(total / PAGE_SIZE) || 1));
  const rows = await queryTimed<RecentEpaCase>(
    `
    SELECT activity_id, case_name, case_number, fiscal_year::text AS fiscal_year, status,
           penalty_usd::text AS penalty_usd
    FROM company_epa_cases
    WHERE company_slug = $1
    ORDER BY fiscal_year DESC NULLS LAST, activity_id
    LIMIT $2 OFFSET $3
    `,
    [filters.slug, PAGE_SIZE, pageOffset(page)],
  );
  return { rows, total, page };
}

export async function getCompanyEpaFacilities(filters: {
  slug: string;
  page: number;
}): Promise<{ rows: RecentEpaFacility[]; total: number; page: number }> {
  if (!(await ready("company_epa_facilities"))) return { rows: [], total: 0, page: 1 };
  const countRow = await queryTimedOne<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM company_epa_facilities WHERE company_slug = $1`,
    [filters.slug],
  );
  const total = Number(countRow?.total ?? 0);
  const page = Math.min(Math.max(filters.page, 1), Math.max(1, Math.ceil(total / PAGE_SIZE) || 1));
  const rows = await queryTimed<RecentEpaFacility>(
    `
    SELECT registry_id, fac_name, city, state
    FROM company_epa_facilities
    WHERE company_slug = $1
    ORDER BY fac_name NULLS LAST, registry_id
    LIMIT $2 OFFSET $3
    `,
    [filters.slug, PAGE_SIZE, pageOffset(page)],
  );
  return { rows, total, page };
}

export async function getCompanyTriFacilities(filters: {
  slug: string;
  page: number;
}): Promise<{ rows: RecentTriFacility[]; total: number; page: number }> {
  if (!(await ready("company_tri_facilities"))) return { rows: [], total: 0, page: 1 };
  const countRow = await queryTimedOne<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM company_tri_facilities WHERE company_slug = $1`,
    [filters.slug],
  );
  const total = Number(countRow?.total ?? 0);
  const page = Math.min(Math.max(filters.page, 1), Math.max(1, Math.ceil(total / PAGE_SIZE) || 1));
  const rows = await queryTimed<RecentTriFacility>(
    `
    SELECT trifd, registry_id, facility_name, city, state, latest_reporting_year, parent_name
    FROM company_tri_facilities
    WHERE company_slug = $1
    ORDER BY latest_reporting_year DESC NULLS LAST, trifd
    LIMIT $2 OFFSET $3
    `,
    [filters.slug, PAGE_SIZE, pageOffset(page)],
  );
  return { rows, total, page };
}

export async function getParentOshaMatches(filters: {
  slug: string;
  page: number;
}): Promise<{ rows: RecentOshaMatch[]; total: number; page: number }> {
  if (!(await ready("parent_osha_matches"))) return { rows: [], total: 0, page: 1 };
  const countRow = await queryTimedOne<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM parent_osha_matches WHERE parent_slug = $1`,
    [filters.slug],
  );
  const total = Number(countRow?.total ?? 0);
  const page = Math.min(Math.max(filters.page, 1), Math.max(1, Math.ceil(total / PAGE_SIZE) || 1));
  const rows = await queryTimed<RecentOshaMatch>(
    `
    SELECT activity_nr, estab_name, site_city, site_state, open_date, 'Name/address match' AS match_label
    FROM parent_osha_matches
    WHERE parent_slug = $1
    ORDER BY open_date DESC NULLS LAST, activity_nr
    LIMIT $2 OFFSET $3
    `,
    [filters.slug, PAGE_SIZE, pageOffset(page)],
  );
  return { rows, total, page };
}

export async function getParentEpaCases(filters: {
  slug: string;
  page: number;
}): Promise<{ rows: RecentEpaCase[]; total: number; page: number }> {
  if (!(await ready("parent_epa_cases"))) return { rows: [], total: 0, page: 1 };
  const countRow = await queryTimedOne<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM parent_epa_cases WHERE parent_slug = $1`,
    [filters.slug],
  );
  const total = Number(countRow?.total ?? 0);
  const page = Math.min(Math.max(filters.page, 1), Math.max(1, Math.ceil(total / PAGE_SIZE) || 1));
  const rows = await queryTimed<RecentEpaCase>(
    `
    SELECT activity_id, case_name, case_number, fiscal_year::text AS fiscal_year, status,
           penalty_usd::text AS penalty_usd
    FROM parent_epa_cases
    WHERE parent_slug = $1
    ORDER BY fiscal_year DESC NULLS LAST, activity_id
    LIMIT $2 OFFSET $3
    `,
    [filters.slug, PAGE_SIZE, pageOffset(page)],
  );
  return { rows, total, page };
}

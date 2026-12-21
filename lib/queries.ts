import { cacheLife } from "next/cache";
import {
  AGENCY_PAIRS,
  PAGE_SIZE,
  VERIFIED_AGENCIES,
  type AgencyCode,
} from "@/lib/constants";
import { hasDatabaseUrl, query, queryOne } from "@/lib/db";
import { tableExists } from "@/lib/tables";
import {
  canUsePrecomputedLinkCount,
  canUsePrecomputedRecordCount,
  type RecordFeedFilters,
} from "@/lib/filters";
import { clampPage, pageOffset } from "@/lib/pagination";
import type {
  AgencyRow,
  AgencyStats,
  CompanyProfile,
  CrossAgencyLink,
  OverallStats,
  RecordRow,
  SiteStatsBundle,
  StateStats,
  YearStats,
} from "@/lib/types";

const RECORD_LIST_COLUMNS = `
  r.id,
  r.agency,
  r.record_type,
  r.source_id,
  r.title,
  r.company_name,
  r.company_slug,
  r.facility_name,
  r.epa_frs_id,
  r.state,
  r.city,
  r.county,
  r.event_date::text AS event_date,
  r.fatalities,
  r.injuries,
  r.reported_cost_usd::text AS reported_cost_usd,
  r.penalty_usd::text AS penalty_usd,
  r.status,
  left(r.summary, 320) AS summary,
  r.source_url,
  r.pdf_url,
  r.phmsawatch_url,
  r.metadata
`;

const RECORD_DETAIL_COLUMNS = `
  r.id,
  r.agency,
  r.record_type,
  r.source_id,
  r.title,
  r.company_name,
  r.company_slug,
  r.facility_name,
  r.epa_frs_id,
  r.state,
  r.city,
  r.county,
  r.event_date::text AS event_date,
  r.fatalities,
  r.injuries,
  r.reported_cost_usd::text AS reported_cost_usd,
  r.penalty_usd::text AS penalty_usd,
  r.status,
  r.summary,
  r.source_url,
  r.pdf_url,
  r.phmsawatch_url,
  r.metadata
`;

type SqlParts = { where: string; params: unknown[] };

function push(params: unknown[], value: unknown): string {
  params.push(value);
  return `$${params.length}`;
}

export function buildRecordWhere(
  filters: RecordFeedFilters,
  alias = "r",
  options?: { searchDocketTitles?: boolean },
): SqlParts {
  const params: unknown[] = [];
  const clauses: string[] = [];

  if (filters.agency === "verified") {
    clauses.push(`${alias}.agency <> 'NRC'`);
  } else {
    clauses.push(`${alias}.agency = ${push(params, filters.agency)}`);
  }
  if (filters.state) {
    clauses.push(`${alias}.state = ${push(params, filters.state)}`);
  }
  if (filters.type) {
    clauses.push(`${alias}.record_type = ${push(params, filters.type)}`);
  }
  if (filters.fatalities) {
    clauses.push(`COALESCE(${alias}.fatalities, 0) > 0`);
  }
  if (filters.injuries) {
    clauses.push(`COALESCE(${alias}.injuries, 0) > 0`);
  }
  if (filters.cost) {
    clauses.push(`${alias}.reported_cost_usd > 0`);
  }
  if (filters.penalty) {
    clauses.push(`${alias}.penalty_usd > 0`);
  }
  if (filters.q) {
    const qPlaceholder = push(params, filters.q);
    const recordMatch = `${alias}.search_tsv @@ websearch_to_tsquery('english', ${qPlaceholder})`;
    if (options?.searchDocketTitles) {
      clauses.push(`(
        ${recordMatch}
        OR (
          ${alias}.agency = 'NTSB'
          AND EXISTS (
            SELECT 1
            FROM ntsb_docket_items d
            WHERE (d.record_id = ${alias}.id OR d.ntsb_number = ${alias}.source_id)
              AND d.search_tsv @@ websearch_to_tsquery('english', ${qPlaceholder})
          )
        )
      )`);
    } else {
      clauses.push(recordMatch);
    }
  }

  return {
    where: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "",
    params,
  };
}

async function loadSiteStatsUncached(): Promise<SiteStatsBundle> {
  if (!hasDatabaseUrl()) {
    return {
      overall: null,
      byAgency: [],
      byYear: {},
      byState: {},
      crossAgencySummary: {},
      updatedAt: null,
    };
  }

  const rows = await query<{ key: string; payload: unknown; updated_at: string }>(
    `SELECT key, payload, updated_at::text AS updated_at FROM site_stats`,
  );
  const byKey = new Map(rows.map((row) => [row.key, row]));
  return {
    overall: (byKey.get("overall")?.payload as OverallStats) ?? null,
    byAgency: (byKey.get("by_agency")?.payload as AgencyStats[]) ?? [],
    byYear: (byKey.get("by_year")?.payload as Record<string, YearStats>) ?? {},
    byState: (byKey.get("by_state")?.payload as Record<string, StateStats>) ?? {},
    crossAgencySummary:
      (byKey.get("cross_agency_summary")?.payload as Record<string, number>) ?? {},
    updatedAt: byKey.get("overall")?.updated_at ?? rows[0]?.updated_at ?? null,
  };
}

export async function getSiteStats(): Promise<SiteStatsBundle> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  return loadSiteStatsUncached();
}

export function verifiedRecordCount(stats: SiteStatsBundle): number {
  return stats.byAgency
    .filter((agency) => agency.code !== "NRC")
    .reduce((sum, agency) => sum + agency.record_count, 0);
}

export function precomputedRecordCount(
  stats: SiteStatsBundle,
  filters: RecordFeedFilters,
): number | null {
  if (!canUsePrecomputedRecordCount(filters)) return null;
  if (filters.agency === "verified") return verifiedRecordCount(stats);
  return stats.byAgency.find((agency) => agency.code === filters.agency)?.record_count ?? 0;
}

export function pairCountFromStats(
  summary: Record<string, number>,
  pair?: string,
  confidence?: "high" | "medium",
): number | null {
  if (Object.keys(summary).length === 0) return null;
  if (!pair && !confidence) {
    return Object.values(summary).reduce((sum, value) => sum + value, 0);
  }
  const entries = Object.entries(summary);
  return entries.reduce((sum, [key, value]) => {
    const matchPair = pair ? key.startsWith(`${pair}_`) : true;
    const matchConfidence = confidence ? key.endsWith(`_${confidence}`) : true;
    return matchPair && matchConfidence ? sum + value : sum;
  }, 0);
}

async function attachLinkCounts(records: RecordRow[]): Promise<RecordRow[]> {
  if (records.length === 0) return records;
  const ids = records.map((record) => record.id);
  const rows = await query<{ record_id: string; linked_agency_count: string }>(
    `
    SELECT record_id, COUNT(DISTINCT other_agency)::text AS linked_agency_count
    FROM (
      SELECT record_a_id AS record_id, agency_b AS other_agency
      FROM cross_agency_links
      WHERE record_a_id = ANY($1::text[])
      UNION ALL
      SELECT record_b_id AS record_id, agency_a AS other_agency
      FROM cross_agency_links
      WHERE record_b_id = ANY($1::text[])
    ) linked
    GROUP BY record_id
    `,
    [ids],
  );
  const counts = new Map(
    rows.map((row) => [row.record_id, Number(row.linked_agency_count) + 1]),
  );
  return records.map((record) => ({
    ...record,
    linked_agency_count: counts.get(record.id),
  }));
}

export async function getRecordFeed(filters: RecordFeedFilters): Promise<{
  records: RecordRow[];
  total: number;
  page: number;
}> {
  const stats = await getSiteStats();
  const searchDocketTitles = Boolean(filters.q) && (await tableExists("ntsb_docket_items"));
  const { where, params } = buildRecordWhere(filters, "r", { searchDocketTitles });
  let total = precomputedRecordCount(stats, filters);
  if (total === null) {
    if (!hasDatabaseUrl()) {
      total = 0;
    } else {
      const countRow = await queryOne<{ total: string }>(
        `SELECT COUNT(*)::text AS total FROM records r ${where}`,
        params,
      );
      total = Number(countRow?.total ?? 0);
    }
  }

  const page = clampPage(filters.page, total);
  if (!hasDatabaseUrl()) {
    return { records: [], total, page };
  }

  const order = filters.q
    ? `ORDER BY ts_rank(r.search_tsv, websearch_to_tsquery('english', $${params.length})) DESC, r.event_date DESC NULLS LAST, r.id`
    : `ORDER BY r.event_date DESC NULLS LAST, r.id`;

  const limitPlaceholder = `$${params.length + 1}`;
  const offsetPlaceholder = `$${params.length + 2}`;
  const records = await query<RecordRow>(
    `
    SELECT ${RECORD_LIST_COLUMNS}
    FROM records r
    ${where}
    ${order}
    LIMIT ${limitPlaceholder} OFFSET ${offsetPlaceholder}
    `,
    [...params, PAGE_SIZE, pageOffset(page)],
  );

  return { records: await attachLinkCounts(records), total, page };
}

export async function getRecordById(id: string): Promise<RecordRow | null> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!hasDatabaseUrl()) return null;
  return queryOne<RecordRow>(
    `SELECT ${RECORD_DETAIL_COLUMNS} FROM records r WHERE r.id = $1`,
    [id],
  );
}

export async function getRelatedLinks(recordId: string): Promise<CrossAgencyLink[]> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!hasDatabaseUrl()) return [];
  return queryLinkedRecords(
    `WHERE l.record_a_id = $1 OR l.record_b_id = $1`,
    [recordId],
    20,
    0,
  );
}

function mapJoinedLink(row: Record<string, unknown>): CrossAgencyLink {
  const recordA: RecordRow = {
    id: String(row.a_id),
    agency: row.a_agency as AgencyCode,
    record_type: row.a_record_type as RecordRow["record_type"],
    source_id: String(row.a_source_id),
    title: String(row.a_title),
    company_name: (row.a_company_name as string | null) ?? null,
    company_slug: (row.a_company_slug as string | null) ?? null,
    facility_name: (row.a_facility_name as string | null) ?? null,
    epa_frs_id: (row.a_epa_frs_id as string | null) ?? null,
    state: (row.a_state as string | null) ?? null,
    city: (row.a_city as string | null) ?? null,
    county: (row.a_county as string | null) ?? null,
    event_date: (row.a_event_date as string | null) ?? null,
    fatalities: (row.a_fatalities as number | null) ?? null,
    injuries: (row.a_injuries as number | null) ?? null,
    reported_cost_usd: (row.a_reported_cost_usd as string | null) ?? null,
    penalty_usd: (row.a_penalty_usd as string | null) ?? null,
    status: (row.a_status as string | null) ?? null,
    summary: (row.a_summary as string | null) ?? null,
    source_url: (row.a_source_url as string | null) ?? null,
    pdf_url: (row.a_pdf_url as string | null) ?? null,
    phmsawatch_url: (row.a_phmsawatch_url as string | null) ?? null,
    metadata: (row.a_metadata as Record<string, unknown>) ?? {},
  };
  const recordB: RecordRow = {
    id: String(row.b_id),
    agency: row.b_agency as AgencyCode,
    record_type: row.b_record_type as RecordRow["record_type"],
    source_id: String(row.b_source_id),
    title: String(row.b_title),
    company_name: (row.b_company_name as string | null) ?? null,
    company_slug: (row.b_company_slug as string | null) ?? null,
    facility_name: (row.b_facility_name as string | null) ?? null,
    epa_frs_id: (row.b_epa_frs_id as string | null) ?? null,
    state: (row.b_state as string | null) ?? null,
    city: (row.b_city as string | null) ?? null,
    county: (row.b_county as string | null) ?? null,
    event_date: (row.b_event_date as string | null) ?? null,
    fatalities: (row.b_fatalities as number | null) ?? null,
    injuries: (row.b_injuries as number | null) ?? null,
    reported_cost_usd: (row.b_reported_cost_usd as string | null) ?? null,
    penalty_usd: (row.b_penalty_usd as string | null) ?? null,
    status: (row.b_status as string | null) ?? null,
    summary: (row.b_summary as string | null) ?? null,
    source_url: (row.b_source_url as string | null) ?? null,
    pdf_url: (row.b_pdf_url as string | null) ?? null,
    phmsawatch_url: (row.b_phmsawatch_url as string | null) ?? null,
    metadata: (row.b_metadata as Record<string, unknown>) ?? {},
  };
  return {
    id: String(row.id),
    record_a_id: String(row.record_a_id),
    record_b_id: String(row.record_b_id),
    agency_a: row.agency_a as AgencyCode,
    agency_b: row.agency_b as AgencyCode,
    confidence: row.confidence as "high" | "medium",
    date_diff_days: Number(row.date_diff_days),
    match_reason: String(row.match_reason),
    metadata: (row.metadata as Record<string, unknown>) ?? {},
    record_a: recordA,
    record_b: recordB,
  };
}

const LINK_SELECT = `
  l.id,
  l.record_a_id,
  l.record_b_id,
  l.agency_a,
  l.agency_b,
  l.confidence,
  l.date_diff_days,
  l.match_reason,
  l.metadata,
  ra.id AS a_id, ra.agency AS a_agency, ra.record_type AS a_record_type, ra.source_id AS a_source_id,
  ra.title AS a_title, ra.company_name AS a_company_name, ra.company_slug AS a_company_slug,
  ra.facility_name AS a_facility_name, ra.epa_frs_id AS a_epa_frs_id, ra.state AS a_state, ra.city AS a_city,
  ra.county AS a_county, ra.event_date::text AS a_event_date, ra.fatalities AS a_fatalities, ra.injuries AS a_injuries,
  ra.reported_cost_usd::text AS a_reported_cost_usd, ra.penalty_usd::text AS a_penalty_usd, ra.status AS a_status,
  left(ra.summary, 220) AS a_summary, ra.source_url AS a_source_url, ra.pdf_url AS a_pdf_url,
  ra.phmsawatch_url AS a_phmsawatch_url, ra.metadata AS a_metadata,
  rb.id AS b_id, rb.agency AS b_agency, rb.record_type AS b_record_type, rb.source_id AS b_source_id,
  rb.title AS b_title, rb.company_name AS b_company_name, rb.company_slug AS b_company_slug,
  rb.facility_name AS b_facility_name, rb.epa_frs_id AS b_epa_frs_id, rb.state AS b_state, rb.city AS b_city,
  rb.county AS b_county, rb.event_date::text AS b_event_date, rb.fatalities AS b_fatalities, rb.injuries AS b_injuries,
  rb.reported_cost_usd::text AS b_reported_cost_usd, rb.penalty_usd::text AS b_penalty_usd, rb.status AS b_status,
  left(rb.summary, 220) AS b_summary, rb.source_url AS b_source_url, rb.pdf_url AS b_pdf_url,
  rb.phmsawatch_url AS b_phmsawatch_url, rb.metadata AS b_metadata
`;

async function queryLinkedRecords(
  where: string,
  params: unknown[],
  limit: number,
  offset: number,
): Promise<CrossAgencyLink[]> {
  const rows = await query<Record<string, unknown>>(
    `
    SELECT ${LINK_SELECT}
    FROM cross_agency_links l
    JOIN records ra ON ra.id = l.record_a_id
    JOIN records rb ON rb.id = l.record_b_id
    ${where}
    ORDER BY GREATEST(ra.event_date, rb.event_date) DESC NULLS LAST, l.id
    LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `,
    [...params, limit, offset],
  );
  return rows.map(mapJoinedLink);
}

export async function getLinkedFeed(filters: {
  pair?: string;
  confidence?: "high" | "medium";
  state?: string;
  page: number;
}): Promise<{ links: CrossAgencyLink[]; total: number; page: number }> {
  const stats = await getSiteStats();
  const params: unknown[] = [];
  const clauses: string[] = [];

  if (filters.pair) {
    const pair = AGENCY_PAIRS.find((item) => item.value === filters.pair);
    if (pair) {
      params.push(pair.a, pair.b);
      clauses.push(
        `((l.agency_a = $1 AND l.agency_b = $2) OR (l.agency_a = $2 AND l.agency_b = $1))`,
      );
    }
  }
  if (filters.confidence) {
    params.push(filters.confidence);
    clauses.push(`l.confidence = $${params.length}`);
  }
  if (filters.state) {
    params.push(filters.state);
    clauses.push(
      `(l.metadata->>'state' = $${params.length} OR ra.state = $${params.length} OR rb.state = $${params.length})`,
    );
  }

  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  let total: number;
  if (canUsePrecomputedLinkCount(filters) && !filters.state) {
    total =
      pairCountFromStats(stats.crossAgencySummary, filters.pair, filters.confidence) ??
      stats.overall?.total_cross_agency_links ??
      0;
  } else if (!hasDatabaseUrl()) {
    total = 0;
  } else {
    const countRow = await queryOne<{ total: string }>(
      `
      SELECT COUNT(*)::text AS total
      FROM cross_agency_links l
      JOIN records ra ON ra.id = l.record_a_id
      JOIN records rb ON rb.id = l.record_b_id
      ${where}
      `,
      params,
    );
    total = Number(countRow?.total ?? 0);
  }

  const page = clampPage(filters.page, total);
  if (!hasDatabaseUrl()) return { links: [], total, page };
  const links = await queryLinkedRecords(where, params, PAGE_SIZE, pageOffset(page));
  return { links, total, page };
}

export async function getCompanies(filters: {
  q?: string;
  multi?: boolean;
  page: number;
}): Promise<{ companies: CompanyProfile[]; total: number; page: number }> {
  const stats = await getSiteStats();
  const params: unknown[] = [];
  const clauses: string[] = [];
  if (filters.q) {
    params.push(`%${filters.q}%`);
    clauses.push(`display_name ILIKE $${params.length}`);
  }
  if (filters.multi) {
    clauses.push(`cardinality(agencies) >= 2`);
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";

  let total: number;
  if (!filters.q && !filters.multi) {
    total = stats.overall?.total_companies ?? 0;
  } else if (!filters.q && filters.multi && hasDatabaseUrl()) {
    const countRow = await queryOne<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM company_profiles WHERE cardinality(agencies) >= 2`,
    );
    total = Number(countRow?.total ?? 0);
  } else if (!hasDatabaseUrl()) {
    total = 0;
  } else {
    const countRow = await queryOne<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM company_profiles ${where}`,
      params,
    );
    total = Number(countRow?.total ?? 0);
  }

  const page = clampPage(filters.page, total);
  if (!hasDatabaseUrl()) return { companies: [], total, page };

  const companies = await query<CompanyProfile>(
    `
    SELECT
      company_slug,
      display_name,
      agencies,
      total_records,
      incident_count,
      enforcement_count,
      investigation_count,
      recommendation_count,
      notification_count,
      total_fatalities,
      total_injuries,
      total_reported_cost_usd::text AS total_reported_cost_usd,
      total_penalty_usd::text AS total_penalty_usd,
      latest_event_date::text AS latest_event_date,
      metadata
    FROM company_profiles
    ${where}
    ORDER BY total_records DESC, display_name
    LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `,
    [...params, PAGE_SIZE, pageOffset(page)],
  );
  return { companies, total, page };
}

export async function getCompanyMoneyCoverage(slug: string): Promise<{
  recordsWithReportedCost: number;
  recordsWithPenalty: number;
}> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!hasDatabaseUrl()) {
    return { recordsWithReportedCost: 0, recordsWithPenalty: 0 };
  }
  const row = await queryOne<{
    records_with_reported_cost: number;
    records_with_penalty: number;
  }>(
    `
    SELECT
      COUNT(*) FILTER (WHERE reported_cost_usd IS NOT NULL)::int AS records_with_reported_cost,
      COUNT(*) FILTER (WHERE penalty_usd IS NOT NULL)::int AS records_with_penalty
    FROM records
    WHERE company_slug = $1
    `,
    [slug],
  );
  return {
    recordsWithReportedCost: Number(row?.records_with_reported_cost ?? 0),
    recordsWithPenalty: Number(row?.records_with_penalty ?? 0),
  };
}

export async function getCompanyBySlug(slug: string): Promise<CompanyProfile | null> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!hasDatabaseUrl()) return null;
  return queryOne<CompanyProfile>(
    `
    SELECT
      company_slug,
      display_name,
      agencies,
      total_records,
      incident_count,
      enforcement_count,
      investigation_count,
      recommendation_count,
      notification_count,
      total_fatalities,
      total_injuries,
      total_reported_cost_usd::text AS total_reported_cost_usd,
      total_penalty_usd::text AS total_penalty_usd,
      latest_event_date::text AS latest_event_date,
      metadata
    FROM company_profiles
    WHERE company_slug = $1
    `,
    [slug],
  );
}

export async function getCompanyRecords(filters: {
  slug: string;
  agency?: AgencyCode;
  page: number;
  totalHint?: number;
}): Promise<{ records: RecordRow[]; total: number; page: number }> {
  const params: unknown[] = [filters.slug];
  let where = `WHERE r.company_slug = $1`;
  if (filters.agency) {
    params.push(filters.agency);
    where += ` AND r.agency = $2`;
  }

  let total = filters.totalHint;
  if (total === undefined) {
    if (!hasDatabaseUrl()) total = 0;
    else {
      const countRow = await queryOne<{ total: string }>(
        `SELECT COUNT(*)::text AS total FROM records r ${where}`,
        params,
      );
      total = Number(countRow?.total ?? 0);
    }
  }

  const page = clampPage(filters.page, total);
  if (!hasDatabaseUrl()) return { records: [], total, page };
  const records = await query<RecordRow>(
    `
    SELECT ${RECORD_LIST_COLUMNS}
    FROM records r
    ${where}
    ORDER BY r.event_date DESC NULLS LAST, r.id
    LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `,
    [...params, PAGE_SIZE, pageOffset(page)],
  );
  return { records: await attachLinkCounts(records), total, page };
}

export async function getAgencies(): Promise<AgencyRow[]> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!hasDatabaseUrl()) return [];
  return query<AgencyRow>(
    `
    SELECT
      code,
      display_name,
      short_name,
      source_url,
      license_attribution,
      record_count,
      facility_count,
      earliest_date::text AS earliest_date,
      latest_date::text AS latest_date,
      last_refreshed_at::text AS last_refreshed_at,
      metadata
    FROM agencies
    ORDER BY record_count DESC, code
    `,
  );
}

export async function getAgencyByCode(code: AgencyCode): Promise<AgencyRow | null> {
  const agencies = await getAgencies();
  return agencies.find((agency) => agency.code === code) ?? null;
}

export function companyAgencyCount(
  company: CompanyProfile,
  agency?: AgencyCode,
): number {
  if (!agency) return company.total_records;
  const counts = company.metadata?.agency_counts;
  if (counts && typeof counts === "object" && agency in (counts as Record<string, unknown>)) {
    return Number((counts as Record<string, number>)[agency] ?? 0);
  }
  return company.total_records;
}

export { VERIFIED_AGENCIES };

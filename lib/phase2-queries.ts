import { cacheLife } from "next/cache";
import { PAGE_SIZE } from "@/lib/constants";
import { hasDatabaseUrl, queryTimed, queryTimedOne } from "@/lib/db";
import type { EpaListFilters, OshaListFilters, ParentListFilters } from "@/lib/phase2-filters";
import { triQueryIsBounded } from "@/lib/phase2-filters";
import { hasMoreOffset, splitHasMore, type HasMorePage } from "@/lib/has-more";
import { shouldShowParentBadge } from "@/lib/parents";
import { datePrefixRange, stateNameFromCode } from "@/lib/source-dates";
import { tableExists } from "@/lib/tables";
import type { RecordRow } from "@/lib/types";
import { pageOffset } from "@/lib/pagination";

export type ParentRollup = {
  rollup_parent_co_name: string;
  slug: string;
  is_epa_standardized: boolean | null;
  facility_count: number;
  tri_facility_count: number;
  facilities_reporting_since_2020: number;
  state_count: number;
  states: string[] | null;
  member_parent_names: string[] | null;
  subsidiary_names: string[] | null;
  duns_numbers: string[] | null;
  standard_foreign_parent_co_name: string | null;
  first_reporting_year: number | null;
  latest_reporting_year: number | null;
  phase1_facility_count: number;
  phase1_record_count: number;
  phase1_agency_count: number;
  phase1_company_slugs: string[] | null;
  agencies?: string[];
};

export type ParentFacilityRow = {
  trifd: string;
  registry_id: string | null;
  tri_facility_name: string | null;
  frs_facility_name: string | null;
  city: string | null;
  state: string | null;
  latest_reporting_year: number | null;
  parent_reporting_year: number | null;
  parent_co_name: string | null;
  standard_parent_co_name: string | null;
  linked_programs: string[] | null;
  rollup_parent_co_name: string | null;
};

export type ParentPhase1Record = RecordRow & {
  confidence: string;
  match_method: string;
};

export type ParentBadgeLink = {
  rollup_parent_co_name: string;
  slug: string;
  confidence: string;
  match_method: string;
  latest_reporting_year: number | null;
};

export type OshaInspectionRow = {
  activity_nr: string;
  reporting_id: string | null;
  estab_name: string | null;
  site_address: string | null;
  site_city: string | null;
  site_state: string | null;
  site_zip: string | null;
  naics_code: string | null;
  sic_code: string | null;
  insp_type: string | null;
  insp_scope: string | null;
  safety_hlth: string | null;
  open_date: string | null;
  close_case_date: string | null;
  close_conf_date: string | null;
  nr_in_estab: string | null;
};

export type OshaViolationRow = {
  activity_nr: string;
  citation_id: string | null;
  delete_flag: string | null;
  standard: string | null;
  viol_type: string | null;
  issuance_date: string | null;
  abate_date: string | null;
  abate_complete: string | null;
  current_penalty: string | null;
  initial_penalty: string | null;
  contest_date: string | null;
  final_order_date: string | null;
  nr_instances: string | null;
  nr_exposed: string | null;
};

export type OshaSevereRow = {
  id: string;
  inspection: string | null;
  employer: string | null;
  city: string | null;
  state: string | null;
  event_date: string | null;
  primary_naics: string | null;
  hospitalized: string | null;
  amputation: string | null;
  final_narrative: string | null;
};

export type OshaAccidentRow = {
  summary_nr: string;
  event_date: string | null;
  event_desc: string | null;
  fatality: string | null;
  abstract_text: string | null;
};

export type EpaFacilityRow = {
  registry_id: string;
  fac_name: string | null;
  fac_city: string | null;
  fac_state: string | null;
  fac_naics_codes: string | null;
  fac_total_penalties: string | null;
  fac_compliance_status: string | null;
  dfr_url: string | null;
};

export type EpaTriRow = {
  reporting_year: number;
  trifd: string | null;
  frs_id: string | null;
  facility_name: string | null;
  city: string | null;
  st: string | null;
  chemical: string | null;
  cas_number: string | null;
  parent_co_name: string | null;
  standard_parent_co_name: string | null;
  total_releases: string | null;
  unit_of_measure: string | null;
};

export type EpaCaseRow = {
  activity_id: string;
  case_number: string | null;
  case_name: string | null;
  state_code: string | null;
  region_code: string | null;
  fiscal_year: string | null;
  activity_status_date: string | null;
  total_penalty_assessed_amt: string | null;
  enf_outcome_desc: string | null;
};

const PARENT_COLUMNS = `
  rollup_parent_co_name,
  slug,
  is_epa_standardized,
  facility_count,
  tri_facility_count,
  facilities_reporting_since_2020,
  state_count,
  states,
  member_parent_names,
  subsidiary_names,
  duns_numbers,
  standard_foreign_parent_co_name,
  first_reporting_year,
  latest_reporting_year,
  phase1_facility_count,
  phase1_record_count,
  phase1_agency_count,
  phase1_company_slugs
`;

async function phase2Ready(table: string): Promise<boolean> {
  return hasDatabaseUrl() && (await tableExists(table));
}

export async function getParentFeed(filters: ParentListFilters): Promise<{
  parents: ParentRollup[];
  total: number;
  page: number;
}> {
  if (!(await phase2Ready("parent_company_rollups"))) {
    return { parents: [], total: 0, page: 1 };
  }

  const params: unknown[] = [];
  const clauses: string[] = [];
  if (filters.q) {
    params.push(`%${filters.q}%`);
    clauses.push(
      `(rollup_parent_co_name ILIKE $${params.length} OR slug ILIKE $${params.length})`,
    );
  }
  if (filters.state) {
    params.push(filters.state);
    clauses.push(`$${params.length} = ANY(states)`);
  }
  if (filters.activeSince2020) {
    clauses.push(`facilities_reporting_since_2020 > 0`);
  }
  if (filters.multiAgency) {
    clauses.push(`phase1_agency_count >= 2`);
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const countRow = await queryTimedOne<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM parent_company_rollups ${where}`,
    params,
  );
  const total = Number(countRow?.total ?? 0);
  const page = Math.min(Math.max(filters.page, 1), Math.max(1, Math.ceil(total / PAGE_SIZE) || 1));
  const parents = await queryTimed<ParentRollup>(
    `
    SELECT ${PARENT_COLUMNS}
    FROM parent_company_rollups
    ${where}
    ORDER BY facility_count DESC, rollup_parent_co_name
    LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `,
    [...params, PAGE_SIZE, pageOffset(page)],
  );
  const agencies = await getParentAgencies(parents.map((parent) => parent.rollup_parent_co_name));
  return {
    parents: parents.map((parent) => ({
      ...parent,
      agencies: agencies.get(parent.rollup_parent_co_name) ?? [],
    })),
    total,
    page,
  };
}

async function getParentAgencies(names: string[]): Promise<Map<string, string[]>> {
  if (names.length === 0) return new Map();
  const rows = await queryTimed<{ rollup_parent_co_name: string; agencies: string[] }>(
    `
    SELECT rollup_parent_co_name, array_agg(DISTINCT agency ORDER BY agency) AS agencies
    FROM parent_company_phase1_links
    WHERE rollup_parent_co_name = ANY($1::text[])
      AND agency IS NOT NULL
    GROUP BY rollup_parent_co_name
    `,
    [names],
  );
  return new Map(rows.map((row) => [row.rollup_parent_co_name, row.agencies ?? []]));
}

export async function getParentBySlug(slug: string): Promise<ParentRollup | null> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!(await phase2Ready("parent_company_rollups"))) return null;
  const parent = await queryTimedOne<ParentRollup>(
    `SELECT ${PARENT_COLUMNS} FROM parent_company_rollups WHERE slug = $1`,
    [slug],
  );
  if (!parent) return null;
  const agencies = await getParentAgencies([parent.rollup_parent_co_name]);
  return { ...parent, agencies: agencies.get(parent.rollup_parent_co_name) ?? [] };
}

export async function getParentFacilities(filters: {
  parentName: string;
  page: number;
}): Promise<{ facilities: ParentFacilityRow[]; total: number; page: number }> {
  if (!(await phase2Ready("parent_company_crosswalk"))) {
    return { facilities: [], total: 0, page: 1 };
  }
  const countRow = await queryTimedOne<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM parent_company_crosswalk WHERE rollup_parent_co_name = $1`,
    [filters.parentName],
  );
  const total = Number(countRow?.total ?? 0);
  const page = Math.min(Math.max(filters.page, 1), Math.max(1, Math.ceil(total / PAGE_SIZE) || 1));
  const facilities = await queryTimed<ParentFacilityRow>(
    `
    SELECT
      trifd, registry_id, tri_facility_name, frs_facility_name, city, state,
      latest_reporting_year, parent_reporting_year, parent_co_name, standard_parent_co_name,
      linked_programs, rollup_parent_co_name
    FROM parent_company_crosswalk
    WHERE rollup_parent_co_name = $1
    ORDER BY latest_reporting_year DESC NULLS LAST, state, tri_facility_name
    LIMIT $2 OFFSET $3
    `,
    [filters.parentName, PAGE_SIZE, pageOffset(page)],
  );
  return { facilities, total, page };
}

export async function getParentPhase1Records(filters: {
  parentName: string;
  page: number;
}): Promise<{ records: ParentPhase1Record[]; total: number; page: number }> {
  if (!(await phase2Ready("parent_company_phase1_links"))) {
    return { records: [], total: 0, page: 1 };
  }
  const countRow = await queryTimedOne<{ total: string }>(
    `
    SELECT COUNT(*)::text AS total
    FROM parent_company_phase1_links
    WHERE entity_type = 'record' AND rollup_parent_co_name = $1
    `,
    [filters.parentName],
  );
  const total = Number(countRow?.total ?? 0);
  const page = Math.min(Math.max(filters.page, 1), Math.max(1, Math.ceil(total / PAGE_SIZE) || 1));
  const records = await queryTimed<ParentPhase1Record>(
    `
    SELECT
      r.id, r.agency, r.record_type, r.source_id, r.title, r.company_name, r.company_slug,
      r.facility_name, r.epa_frs_id, r.state, r.city, r.county, r.event_date::text AS event_date,
      r.fatalities, r.injuries, r.reported_cost_usd::text AS reported_cost_usd,
      r.penalty_usd::text AS penalty_usd, r.status, left(r.summary, 280) AS summary,
      r.source_url, r.pdf_url, r.phmsawatch_url, r.metadata,
      l.confidence, l.match_method
    FROM parent_company_phase1_links l
    JOIN records r ON r.id = l.entity_id
    WHERE l.entity_type = 'record' AND l.rollup_parent_co_name = $1
    ORDER BY r.event_date DESC NULLS LAST, r.id
    LIMIT $2 OFFSET $3
    `,
    [filters.parentName, PAGE_SIZE, pageOffset(page)],
  );
  return { records, total, page };
}

export async function getParentBadgeForRecord(record: {
  id: string;
  agency: string;
}): Promise<ParentBadgeLink | null> {
  if (!(await phase2Ready("parent_company_phase1_links"))) return null;
  const row = await queryTimedOne<ParentBadgeLink>(
    `
    SELECT
      l.rollup_parent_co_name,
      p.slug,
      l.confidence,
      l.match_method,
      p.latest_reporting_year
    FROM parent_company_phase1_links l
    JOIN parent_company_rollups p ON p.rollup_parent_co_name = l.rollup_parent_co_name
    WHERE l.entity_type = 'record' AND l.entity_id = $1
    `,
    [record.id],
  );
  if (!row) return null;
  if (!shouldShowParentBadge({ entityType: "record", agency: record.agency, confidence: row.confidence })) {
    return null;
  }
  return row;
}

export async function getParentBadgeForCompany(slug: string): Promise<ParentBadgeLink | null> {
  if (!(await phase2Ready("parent_company_phase1_links"))) return null;
  const row = await queryTimedOne<ParentBadgeLink>(
    `
    SELECT
      l.rollup_parent_co_name,
      p.slug,
      l.confidence,
      l.match_method,
      p.latest_reporting_year
    FROM parent_company_phase1_links l
    JOIN parent_company_rollups p ON p.rollup_parent_co_name = l.rollup_parent_co_name
    WHERE l.entity_type = 'company_profile' AND l.entity_id = $1
    `,
    [slug],
  );
  if (!row) return null;
  if (!shouldShowParentBadge({ entityType: "company_profile", confidence: row.confidence })) {
    return null;
  }
  return row;
}

function push(params: unknown[], value: unknown): string {
  params.push(value);
  return `$${params.length}`;
}

export async function getOshaFeed(filters: OshaListFilters): Promise<
  HasMorePage<OshaInspectionRow | OshaSevereRow | OshaAccidentRow> & { view: OshaListFilters["view"] }
> {
  const page = filters.page;
  const limit = PAGE_SIZE + 1;
  const offset = hasMoreOffset(page, PAGE_SIZE);

  if (filters.view === "severe") {
    if (!(await phase2Ready("osha_severe_injury_reports"))) {
      return { rows: [], hasMore: false, page, view: filters.view };
    }
    const params: unknown[] = [];
    const clauses: string[] = [];
    if (filters.activityNr) {
      clauses.push(`inspection = ${push(params, filters.activityNr)}`);
    }
    if (filters.state) {
      const stateName = stateNameFromCode(filters.state);
      clauses.push(`state = ${push(params, stateName ?? filters.state)}`);
    }
    if (filters.naics) {
      clauses.push(`primary_naics LIKE ${push(params, `${filters.naics}%`)}`);
    }
    if (filters.openYear) {
      // Severe-injury dates are stored as M/D/YYYY text. Keep the year filter bounded
      // by requiring a state (indexed) so this never becomes a full-table scan.
      if (filters.state) {
        clauses.push(`event_date LIKE ${push(params, `%/${filters.openYear.slice(0, 4)}`)}`);
      }
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = await queryTimed<OshaSevereRow>(
      `
      SELECT id, inspection, employer, city, state, event_date, primary_naics,
             hospitalized::text AS hospitalized, amputation::text AS amputation,
             left(final_narrative, 280) AS final_narrative
      FROM osha_severe_injury_reports
      ${where}
      ORDER BY event_date DESC NULLS LAST, id
      LIMIT ${push(params, limit)} OFFSET ${push(params, offset)}
      `,
      params,
    );
    return { ...splitHasMore(rows, PAGE_SIZE, page), view: filters.view };
  }

  if (filters.view === "accidents") {
    if (!(await phase2Ready("osha_accidents"))) {
      return { rows: [], hasMore: false, page, view: filters.view };
    }
    const params: unknown[] = [];
    const clauses: string[] = [];
    if (filters.openYear) {
      const range = datePrefixRange(filters.openYear);
      if (range) {
        clauses.push(`event_date >= ${push(params, range.start)} AND event_date < ${push(params, range.end)}`);
      }
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = await queryTimed<OshaAccidentRow>(
      `
      SELECT summary_nr, event_date, left(event_desc, 220) AS event_desc, fatality,
             left(abstract_text, 220) AS abstract_text
      FROM osha_accidents
      ${where}
      ORDER BY event_date DESC NULLS LAST, summary_nr
      LIMIT ${push(params, limit)} OFFSET ${push(params, offset)}
      `,
      params,
    );
    return { ...splitHasMore(rows, PAGE_SIZE, page), view: filters.view };
  }

  if (!(await phase2Ready("osha_inspections"))) {
    return { rows: [], hasMore: false, page, view: "inspections" };
  }
  const params: unknown[] = [];
  const clauses: string[] = [];
  if (filters.activityNr) {
    clauses.push(`activity_nr = ${push(params, filters.activityNr)}`);
  }
  if (filters.state) {
    clauses.push(`site_state = ${push(params, filters.state)}`);
  }
  if (filters.naics) {
    clauses.push(`naics_code LIKE ${push(params, `${filters.naics}%`)}`);
  }
  if (filters.sic) {
    clauses.push(`sic_code LIKE ${push(params, `${filters.sic}%`)}`);
  }
  if (filters.inspType) {
    clauses.push(`insp_type = ${push(params, filters.inspType)}`);
  }
  if (filters.openYear) {
    const range = datePrefixRange(filters.openYear);
    if (range) {
      clauses.push(`open_date >= ${push(params, range.start)} AND open_date < ${push(params, range.end)}`);
    }
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const rows = await queryTimed<OshaInspectionRow>(
    `
    SELECT activity_nr, reporting_id, estab_name, site_address, site_city, site_state, site_zip,
           naics_code, sic_code, insp_type, insp_scope, safety_hlth, open_date, close_case_date,
           close_conf_date, nr_in_estab
    FROM osha_inspections
    ${where}
    ORDER BY open_date DESC NULLS LAST, activity_nr
    LIMIT ${push(params, limit)} OFFSET ${push(params, offset)}
    `,
    params,
  );
  return { ...splitHasMore(rows, PAGE_SIZE, page), view: "inspections" };
}

export async function getOshaInspection(activityNr: string): Promise<OshaInspectionRow | null> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!(await phase2Ready("osha_inspections"))) return null;
  return queryTimedOne<OshaInspectionRow>(
    `
    SELECT activity_nr, reporting_id, estab_name, site_address, site_city, site_state, site_zip,
           naics_code, sic_code, insp_type, insp_scope, safety_hlth, open_date, close_case_date,
           close_conf_date, nr_in_estab
    FROM osha_inspections
    WHERE activity_nr = $1
    `,
    [activityNr],
  );
}

export async function getOshaViolations(activityNr: string): Promise<OshaViolationRow[]> {
  if (!(await phase2Ready("osha_violations"))) return [];
  return queryTimed<OshaViolationRow>(
    `
    SELECT activity_nr, citation_id, delete_flag, standard, viol_type, issuance_date, abate_date, abate_complete,
           current_penalty::text AS current_penalty, initial_penalty::text AS initial_penalty,
           contest_date, final_order_date, nr_instances, nr_exposed
    FROM osha_violations
    WHERE activity_nr = $1
    ORDER BY citation_id
    LIMIT 200
    `,
    [activityNr],
  );
}

export async function getOshaInspectionAccidents(activityNr: string): Promise<{
  injuries: Array<{
    summary_nr: string;
    degree_of_inj: string | null;
    nature_of_inj: string | null;
    part_of_body: string | null;
    event_type: string | null;
  }>;
  accidents: OshaAccidentRow[];
  abstracts: Array<{ summary_nr: string; line_nr: string | null; abstract_text: string | null }>;
  severe: OshaSevereRow[];
}> {
  const injuries = (await phase2Ready("osha_accident_injuries"))
    ? await queryTimed<{
        summary_nr: string;
        degree_of_inj: string | null;
        nature_of_inj: string | null;
        part_of_body: string | null;
        event_type: string | null;
      }>(
        `
        SELECT summary_nr, degree_of_inj::text AS degree_of_inj, nature_of_inj, part_of_body, event_type
        FROM osha_accident_injuries
        WHERE rel_insp_nr = $1
        LIMIT 50
        `,
        [activityNr],
      )
    : [];
  const summaryNrs = [...new Set(injuries.map((row) => row.summary_nr).filter(Boolean))];
  const accidents =
    summaryNrs.length && (await phase2Ready("osha_accidents"))
      ? await queryTimed<OshaAccidentRow>(
          `
          SELECT summary_nr, event_date, event_desc, fatality, abstract_text
          FROM osha_accidents
          WHERE summary_nr = ANY($1::text[])
          LIMIT 20
          `,
          [summaryNrs],
        )
      : [];
  const abstracts =
    summaryNrs.length && (await phase2Ready("osha_accident_abstracts"))
      ? await queryTimed<{ summary_nr: string; line_nr: string | null; abstract_text: string | null }>(
          `
          SELECT summary_nr, line_nr, abstract_text
          FROM osha_accident_abstracts
          WHERE summary_nr = ANY($1::text[])
          ORDER BY summary_nr, line_nr
          LIMIT 80
          `,
          [summaryNrs],
        )
      : [];
  const severe = (await phase2Ready("osha_severe_injury_reports"))
    ? await queryTimed<OshaSevereRow>(
        `
        SELECT id, inspection, employer, city, state, event_date, primary_naics,
               hospitalized::text AS hospitalized, amputation::text AS amputation, final_narrative
        FROM osha_severe_injury_reports
        WHERE inspection = $1
        LIMIT 20
        `,
        [activityNr],
      )
    : [];
  return { injuries, accidents, abstracts, severe };
}

export async function getEpaFeed(filters: EpaListFilters): Promise<
  HasMorePage<EpaFacilityRow | EpaTriRow | EpaCaseRow> & { view: EpaListFilters["view"]; needsFilter?: boolean }
> {
  const page = filters.page;
  const limit = PAGE_SIZE + 1;
  const offset = hasMoreOffset(page, PAGE_SIZE);

  if (filters.view === "tri") {
    if (!triQueryIsBounded(filters)) {
      return { rows: [], hasMore: false, page, view: "tri", needsFilter: true };
    }
    if (!(await phase2Ready("epa_tri_releases"))) {
      return { rows: [], hasMore: false, page, view: "tri" };
    }
    const params: unknown[] = [];
    const clauses: string[] = [];
    if (filters.parentSlug || filters.parent) {
      const parentName = filters.parentSlug
        ? (
            await queryTimedOne<{ rollup_parent_co_name: string }>(
              `SELECT rollup_parent_co_name FROM parent_company_rollups WHERE slug = $1`,
              [filters.parentSlug],
            )
          )?.rollup_parent_co_name
        : filters.parent;
      if (parentName) {
        clauses.push(
          `trifd IN (SELECT trifd FROM parent_company_crosswalk WHERE rollup_parent_co_name = ${push(params, parentName)} OR standard_parent_co_name = ${push(params, parentName)})`,
        );
      }
    }
    if (filters.registryId) {
      clauses.push(`frs_id = ${push(params, filters.registryId)}`);
    }
    if (filters.state) {
      clauses.push(`st = ${push(params, filters.state)}`);
    }
    if (filters.year) {
      clauses.push(`reporting_year = ${push(params, filters.year)}`);
    }
    if (filters.cas) {
      clauses.push(`cas_number = ${push(params, filters.cas)}`);
    } else if (filters.chemical) {
      clauses.push(`chemical ILIKE ${push(params, `${filters.chemical}%`)}`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = await queryTimed<EpaTriRow>(
      `
      SELECT reporting_year, trifd, frs_id, facility_name, city, st, chemical, cas_number,
             parent_co_name, standard_parent_co_name, total_releases::text AS total_releases, unit_of_measure
      FROM epa_tri_releases
      ${where}
      ORDER BY reporting_year DESC, facility_name, chemical
      LIMIT ${push(params, limit)} OFFSET ${push(params, offset)}
      `,
      params,
    );
    return { ...splitHasMore(rows, PAGE_SIZE, page), view: "tri" };
  }

  if (filters.view === "cases") {
    if (!(await phase2Ready("epa_case_enforcements"))) {
      return { rows: [], hasMore: false, page, view: "cases" };
    }
    const params: unknown[] = [];
    const clauses: string[] = [];
    if (filters.caseNumber) {
      clauses.push(`e.case_number = ${push(params, filters.caseNumber)}`);
    }
    if (filters.activityId) {
      clauses.push(`e.activity_id = ${push(params, filters.activityId)}`);
    }
    if (filters.region) {
      clauses.push(`e.region_code = ${push(params, filters.region.padStart(2, "0"))}`);
    }
    if (filters.state) {
      clauses.push(
        `EXISTS (
          SELECT 1 FROM epa_case_facilities f
          WHERE f.activity_id = e.activity_id AND f.state_code = ${push(params, filters.state)}
        )`,
      );
    }
    if (filters.minPenalty) {
      clauses.push(`e.total_penalty_assessed_amt >= ${push(params, filters.minPenalty)}`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = await queryTimed<EpaCaseRow>(
      `
      SELECT e.activity_id, e.case_number, e.case_name, e.state_code, e.region_code,
             e.fiscal_year::text AS fiscal_year, e.activity_status_date,
             e.total_penalty_assessed_amt::text AS total_penalty_assessed_amt, e.enf_outcome_desc
      FROM epa_case_enforcements e
      ${where}
      ORDER BY e.fiscal_year DESC NULLS LAST, e.activity_id DESC
      LIMIT ${push(params, limit)} OFFSET ${push(params, offset)}
      `,
      params,
    );
    return { ...splitHasMore(rows, PAGE_SIZE, page), view: "cases" };
  }

  if (!(await phase2Ready("epa_echo_exporter"))) {
    return { rows: [], hasMore: false, page, view: "facilities" };
  }

  if (filters.registryId) {
    const rows = await queryTimed<EpaFacilityRow>(
      `
      SELECT registry_id, fac_name, fac_city, fac_state, fac_naics_codes,
             fac_total_penalties::text AS fac_total_penalties, fac_compliance_status, dfr_url
      FROM epa_echo_exporter
      WHERE registry_id = $1
      LIMIT 2
      `,
      [filters.registryId],
    );
    if (rows.length === 0 && (await phase2Ready("epa_frs_facilities"))) {
      const frs = await queryTimed<EpaFacilityRow>(
        `
        SELECT registry_id, fac_name, fac_city, fac_state, NULL AS fac_naics_codes,
               NULL AS fac_total_penalties, NULL AS fac_compliance_status, NULL AS dfr_url
        FROM epa_frs_facilities
        WHERE registry_id = $1
        LIMIT 2
        `,
        [filters.registryId],
      );
      return { ...splitHasMore(frs, PAGE_SIZE, page), view: "facilities" };
    }
    return { ...splitHasMore(rows, PAGE_SIZE, page), view: "facilities" };
  }

  if (filters.naics) {
    const params: unknown[] = [ `${filters.naics}%` ];
    const stateClause = filters.state ? `AND e.fac_state = ${push(params, filters.state)}` : "";
    const penaltyClause = filters.minPenalty
      ? `AND e.fac_total_penalties >= ${push(params, filters.minPenalty)}`
      : "";
    const rows = await queryTimed<EpaFacilityRow>(
      `
      SELECT e.registry_id, e.fac_name, e.fac_city, e.fac_state, e.fac_naics_codes,
             e.fac_total_penalties::text AS fac_total_penalties, e.fac_compliance_status, e.dfr_url
      FROM (
        SELECT DISTINCT registry_id
        FROM epa_frs_naics_codes
        WHERE naics_code LIKE $1
      ) n
      JOIN epa_echo_exporter e ON e.registry_id = n.registry_id
      WHERE TRUE
      ${stateClause}
      ${penaltyClause}
      ORDER BY e.fac_total_penalties::numeric DESC NULLS LAST, e.registry_id
      LIMIT ${push(params, limit)} OFFSET ${push(params, offset)}
      `,
      params,
    );
    return { ...splitHasMore(rows, PAGE_SIZE, page), view: "facilities" };
  }

  const params: unknown[] = [];
  const clauses: string[] = [];
  if (filters.minPenalty || !filters.state) {
    clauses.push(`fac_total_penalties IS NOT NULL AND fac_total_penalties > 0`);
  }
  if (filters.state) {
    clauses.push(`fac_state = ${push(params, filters.state)}`);
  }
  if (filters.minPenalty) {
    clauses.push(`fac_total_penalties >= ${push(params, filters.minPenalty)}`);
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const order = filters.state && !filters.minPenalty
    ? `ORDER BY epa_echo_exporter.fac_name, epa_echo_exporter.registry_id`
    : `ORDER BY epa_echo_exporter.fac_total_penalties DESC NULLS LAST, epa_echo_exporter.registry_id`;
  const rows = await queryTimed<EpaFacilityRow>(
    `
    SELECT registry_id, fac_name, fac_city, fac_state, fac_naics_codes,
           fac_total_penalties::text AS fac_total_penalties, fac_compliance_status, dfr_url
    FROM epa_echo_exporter
    ${where}
    ${order}
    LIMIT ${push(params, limit)} OFFSET ${push(params, offset)}
    `,
    params,
  );
  return { ...splitHasMore(rows, PAGE_SIZE, page), view: "facilities" };
}

export type EpaFacilityDetail = {
  registry_id: string;
  frs: {
    fac_name: string | null;
    fac_street: string | null;
    fac_city: string | null;
    fac_state: string | null;
    fac_zip: string | null;
    fac_county: string | null;
  } | null;
  echo: EpaFacilityRow & {
    fac_street: string | null;
    fac_zip: string | null;
    fac_county: string | null;
  } | null;
  programs: Array<{ pgm_sys_acrnm: string; pgm_sys_id: string; primary_name: string | null }>;
  tri: Array<{
    reporting_year: number;
    chemical: string | null;
    cas_number: string | null;
    total_releases: string | null;
    unit_of_measure: string | null;
  }>;
  parents: ParentFacilityRow[];
  phase1Records: RecordRow[];
  phase1Facilities: Array<{
    id: string;
    name: string | null;
    agency: string;
    city: string | null;
    state: string | null;
    epa_frs_id: string | null;
    company_slug: string | null;
  }>;
};

export async function getEpaFacilityDetail(registryId: string): Promise<EpaFacilityDetail | null> {
  if (!(await phase2Ready("epa_frs_facilities")) && !(await phase2Ready("epa_echo_exporter"))) {
    return null;
  }
  const frs = (await phase2Ready("epa_frs_facilities"))
    ? await queryTimedOne<NonNullable<EpaFacilityDetail["frs"]> & { registry_id: string }>(
        `
        SELECT registry_id, fac_name, fac_street, fac_city, fac_state, fac_zip, fac_county
        FROM epa_frs_facilities
        WHERE registry_id = $1
        `,
        [registryId],
      )
    : null;
  const echo = (await phase2Ready("epa_echo_exporter"))
    ? await queryTimedOne<NonNullable<EpaFacilityDetail["echo"]>>(
        `
        SELECT registry_id, fac_name, fac_street, fac_city, fac_state, fac_zip, fac_county, fac_naics_codes,
               fac_total_penalties::text AS fac_total_penalties, fac_compliance_status, dfr_url
        FROM epa_echo_exporter
        WHERE registry_id = $1
        `,
        [registryId],
      )
    : null;
  if (!frs && !echo) return null;

  const programs = (await phase2Ready("epa_frs_program_links"))
    ? await queryTimed<{ pgm_sys_acrnm: string; pgm_sys_id: string; primary_name: string | null }>(
        `
        SELECT pgm_sys_acrnm, pgm_sys_id, primary_name
        FROM epa_frs_program_links
        WHERE registry_id = $1
        ORDER BY pgm_sys_acrnm, pgm_sys_id
        LIMIT 80
        `,
        [registryId],
      )
    : [];
  const tri = (await phase2Ready("epa_tri_releases"))
    ? await queryTimed<EpaFacilityDetail["tri"][number]>(
        `
        SELECT reporting_year, chemical, cas_number, total_releases::text AS total_releases, unit_of_measure
        FROM epa_tri_releases
        WHERE frs_id = $1
        ORDER BY reporting_year DESC, chemical
        LIMIT 40
        `,
        [registryId],
      )
    : [];
  const parents = (await phase2Ready("parent_company_crosswalk"))
    ? await queryTimed<ParentFacilityRow>(
        `
        SELECT trifd, registry_id, tri_facility_name, frs_facility_name, city, state,
               latest_reporting_year, parent_reporting_year, parent_co_name, standard_parent_co_name,
               linked_programs, rollup_parent_co_name
        FROM parent_company_crosswalk
        WHERE registry_id = $1
        ORDER BY latest_reporting_year DESC NULLS LAST
        LIMIT 10
        `,
        [registryId],
      )
    : [];

  const rmpIds = programs.filter((program) => program.pgm_sys_acrnm === "RMP").map((program) => program.pgm_sys_id);
  const phase1Facilities = await queryTimed<EpaFacilityDetail["phase1Facilities"][number]>(
    `
    SELECT id, name, agency, city, state::text AS state, epa_frs_id, company_slug
    FROM facilities
    WHERE epa_frs_id = $1
       OR epa_frs_id = ANY($2::text[])
    LIMIT 20
    `,
    [registryId, rmpIds],
  );

  const phase1Ids = (await phase2Ready("parent_company_crosswalk"))
    ? (
        await queryTimed<{ phase1_facility_ids: string[] | null }>(
          `SELECT phase1_facility_ids FROM parent_company_crosswalk WHERE registry_id = $1`,
          [registryId],
        )
      ).flatMap((row) => row.phase1_facility_ids ?? [])
    : [];

  const facilitiesById =
    phase1Ids.length > 0
      ? await queryTimed<EpaFacilityDetail["phase1Facilities"][number]>(
          `
          SELECT id, name, agency, city, state::text AS state, epa_frs_id, company_slug
          FROM facilities
          WHERE id = ANY($1::text[])
          LIMIT 20
          `,
          [phase1Ids],
        )
      : [];

  const facilityMap = new Map<string, EpaFacilityDetail["phase1Facilities"][number]>();
  for (const facility of [...phase1Facilities, ...facilitiesById]) {
    facilityMap.set(facility.id, facility);
  }

  const rmpLookupIds = [...new Set([registryId, ...rmpIds, ...[...facilityMap.values()].map((row) => row.epa_frs_id).filter(Boolean)])] as string[];
  const phase1Records = await queryTimed<RecordRow>(
    `
    SELECT
      r.id, r.agency, r.record_type, r.source_id, r.title, r.company_name, r.company_slug,
      r.facility_name, r.epa_frs_id, r.state, r.city, r.county, r.event_date::text AS event_date,
      r.fatalities, r.injuries, r.reported_cost_usd::text AS reported_cost_usd,
      r.penalty_usd::text AS penalty_usd, r.status, left(r.summary, 280) AS summary,
      r.source_url, r.pdf_url, r.phmsawatch_url, r.metadata
    FROM records r
    WHERE r.epa_frs_id = ANY($1::text[])
    ORDER BY r.event_date DESC NULLS LAST, r.id
    LIMIT 20
    `,
    [rmpLookupIds],
  );

  return {
    registry_id: registryId,
    frs,
    echo,
    programs,
    tri,
    parents,
    phase1Records,
    phase1Facilities: [...facilityMap.values()],
  };
}

export async function getParentSlugByName(name: string): Promise<string | null> {
  if (!(await phase2Ready("parent_company_rollups"))) return null;
  const row = await queryTimedOne<{ slug: string }>(
    `SELECT slug FROM parent_company_rollups WHERE rollup_parent_co_name = $1`,
    [name],
  );
  return row?.slug ?? null;
}

export async function getParentSlugsByName(names: string[]): Promise<Map<string, string>> {
  if (names.length === 0 || !(await phase2Ready("parent_company_rollups"))) return new Map();
  const rows = await queryTimed<{ rollup_parent_co_name: string; slug: string }>(
    `
    SELECT rollup_parent_co_name, slug
    FROM parent_company_rollups
    WHERE rollup_parent_co_name = ANY($1::text[])
    `,
    [names],
  );
  return new Map(rows.map((row) => [row.rollup_parent_co_name, row.slug]));
}

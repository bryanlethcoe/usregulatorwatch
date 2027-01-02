import { cacheLife } from "next/cache";
import { PAGE_SIZE } from "@/lib/constants";
import { hasDatabaseUrl, query, queryOne } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { tableExists } from "@/lib/tables";

export type TimelineListRow = {
  id: string;
  title: string;
  operator_name: string | null;
  city: string | null;
  state: string | null;
  start_date: string | null;
  latest_date: string | null;
  overall_status: "open" | "closed";
  item_count: number;
  agency_count: number;
  agencies: string[];
  reported_total_cost_usd: string | null;
  penalty_usd: string | null;
};

export type TimelineItemRow = {
  timeline_id: string;
  item_key: string;
  sort_date: string | null;
  agency: string;
  item_type: string;
  status: string | null;
  item_open: boolean;
  title: string;
  href: string;
  match_method: string;
  confidence: string;
  match_label: string;
  reported_cost_usd: string | null;
  penalty_usd: string | null;
};

export type TimelineCoverage = {
  nrc_report_number?: { key: number; loaded: number };
  nrc_update_citation?: { key: number; loaded: number };
  phmsa_incident_report_number?: { key: number; loaded: number };
  osha_inspection_number?: { key: number; matched: number; injury_rows: number };
  high_cross_agency?: { kept: number; skipped_medium: number };
  nrc_phmsa_date_location_operator?: { kept: number };
  ntsb_phmsa_date_location_operator?: { kept: number };
  csb_phmsa_date_location_operator?: { kept: number };
  csb_investigation_incident?: { kept: number; ambiguous: number };
  epa_icis?: { kept: number; ambiguous: number; candidate_facilities: number };
  bsee_investigation?: { linked: number; reason: string };
  link_counts?: Array<{ link_type: string; confidence: string; n: number }>;
  timeline_counts?: { timelines: number; open_timelines: number; closed_timelines: number };
};

async function timelinesReady(): Promise<boolean> {
  return hasDatabaseUrl() && (await tableExists("incident_timelines"));
}

export async function getTimelineCoverage(): Promise<TimelineCoverage | null> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!(await timelinesReady()) || !(await tableExists("incident_timeline_stats"))) return null;
  const row = await queryOne<{ payload: TimelineCoverage }>(
    `SELECT payload FROM incident_timeline_stats WHERE key = 'coverage'`,
  );
  return row?.payload ?? null;
}

export async function getTimelineFeed(filters: {
  q?: string;
  state?: string;
  status?: "open" | "closed";
  agency?: string;
  page: number;
}): Promise<{ rows: TimelineListRow[]; total: number; page: number }> {
  if (!(await timelinesReady())) return { rows: [], total: 0, page: 1 };
  const params: unknown[] = [];
  const clauses: string[] = [];
  if (filters.q) {
    params.push(filters.q);
    clauses.push(`search_tsv @@ websearch_to_tsquery('english', $${params.length})`);
  }
  if (filters.state) {
    params.push(filters.state);
    clauses.push(`state = $${params.length}`);
  }
  if (filters.status) {
    params.push(filters.status);
    clauses.push(`overall_status = $${params.length}`);
  }
  if (filters.agency) {
    params.push(filters.agency);
    clauses.push(`$${params.length} = ANY(agencies)`);
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const countRow = await queryOne<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM incident_timelines ${where}`,
    params,
  );
  const total = Number(countRow?.total ?? 0);
  const page = clampPage(filters.page, total, PAGE_SIZE);
  const rows = await query<TimelineListRow>(
    `
    SELECT id, title, operator_name, city, state, start_date::text AS start_date,
           latest_date::text AS latest_date, overall_status, item_count, agency_count,
           agencies, reported_total_cost_usd::text AS reported_total_cost_usd,
           penalty_usd::text AS penalty_usd
    FROM incident_timelines
    ${where}
    ORDER BY latest_date DESC NULLS LAST, id
    LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `,
    [...params, PAGE_SIZE, pageOffset(page, PAGE_SIZE)],
  );
  return { rows, total, page };
}

export async function getTimelineById(id: string): Promise<TimelineListRow | null> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!(await timelinesReady())) return null;
  return queryOne<TimelineListRow>(
    `
    SELECT id, title, operator_name, city, state, start_date::text AS start_date,
           latest_date::text AS latest_date, overall_status, item_count, agency_count,
           agencies, reported_total_cost_usd::text AS reported_total_cost_usd,
           penalty_usd::text AS penalty_usd
    FROM incident_timelines
    WHERE id = $1
    `,
    [id],
  );
}

export async function getTimelineItems(id: string): Promise<TimelineItemRow[]> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!(await timelinesReady())) return [];
  return query<TimelineItemRow>(
    `
    SELECT timeline_id, item_key, sort_date::text AS sort_date, agency, item_type, status,
           item_open, title, href, match_method, confidence, match_label,
           reported_cost_usd::text AS reported_cost_usd, penalty_usd::text AS penalty_usd
    FROM incident_timeline_items
    WHERE timeline_id = $1
    ORDER BY sort_date ASC NULLS LAST, item_key
    `,
    [id],
  );
}

export async function getTimelineIdForMember(memberKey: string): Promise<string | null> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!(await timelinesReady()) || !(await tableExists("incident_timeline_members"))) return null;
  const row = await queryOne<{ timeline_id: string }>(
    `SELECT timeline_id FROM incident_timeline_members WHERE member_key = $1`,
    [memberKey],
  );
  return row?.timeline_id ?? null;
}

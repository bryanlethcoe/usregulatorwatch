import { cacheLife } from "next/cache";
import { PAGE_SIZE } from "@/lib/constants";
import { hasDatabaseUrl, query, queryOne } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { getSiteStats } from "@/lib/queries";
import type { RecordRow } from "@/lib/types";

export type RecommendationFilters = {
  q?: string;
  status?: "open" | "closed";
  urgent?: boolean;
  page: number;
};

export async function getRecommendationFeed(filters: RecommendationFilters): Promise<{
  records: RecordRow[];
  total: number;
  page: number;
  openCount: number;
  closedCount: number;
}> {
  const stats = await getSiteStats();
  const precomputedTotal = stats.overall?.record_type_counts?.recommendation ?? null;
  const unfiltered = !filters.q && !filters.status && !filters.urgent;

  const params: unknown[] = [];
  const clauses = [`r.record_type = 'recommendation'`];
  if (filters.status === "open") {
    clauses.push(`r.status ILIKE 'Open%'`);
  } else if (filters.status === "closed") {
    clauses.push(`r.status ILIKE 'Closed%'`);
  }
  if (filters.urgent) {
    clauses.push(`r.metadata->>'urgent' = 'Yes'`);
  }
  if (filters.q) {
    params.push(filters.q);
    clauses.push(`r.search_tsv @@ websearch_to_tsquery('english', $${params.length})`);
  }
  const where = `WHERE ${clauses.join(" AND ")}`;

  let total: number;
  if (unfiltered && precomputedTotal !== null) {
    total = precomputedTotal;
  } else if (!hasDatabaseUrl()) {
    total = 0;
  } else {
    const countRow = await queryOne<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM records r ${where}`,
      params,
    );
    total = Number(countRow?.total ?? 0);
  }

  const page = clampPage(filters.page, total);
  if (!hasDatabaseUrl()) {
    return { records: [], total, page, openCount: 0, closedCount: 0 };
  }

  const { openCount, closedCount } = await getRecommendationStatusCounts();

  const records = await query<RecordRow>(
    `
    SELECT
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
    FROM records r
    ${where}
    ORDER BY r.event_date DESC NULLS LAST, r.id
    LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `,
    [...params, PAGE_SIZE, pageOffset(page)],
  );

  return {
    records,
    total,
    page,
    openCount,
    closedCount,
  };
}

async function getRecommendationStatusCounts(): Promise<{
  openCount: number;
  closedCount: number;
}> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!hasDatabaseUrl()) return { openCount: 0, closedCount: 0 };
  const statusRows = await query<{ bucket: string; n: string }>(
    `
    SELECT
      CASE
        WHEN status ILIKE 'Open%' THEN 'open'
        WHEN status ILIKE 'Closed%' THEN 'closed'
        ELSE 'other'
      END AS bucket,
      COUNT(*)::text AS n
    FROM records
    WHERE record_type = 'recommendation'
    GROUP BY 1
    `,
  );
  return {
    openCount: Number(statusRows.find((row) => row.bucket === "open")?.n ?? 0),
    closedCount: Number(statusRows.find((row) => row.bucket === "closed")?.n ?? 0),
  };
}

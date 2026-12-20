import { cacheLife } from "next/cache";
import { PAGE_SIZE } from "@/lib/constants";
import { hasDatabaseUrl, query, queryOne } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { isUndefinedTableError, tableExists } from "@/lib/tables";

export type DocketStatus =
  | "released"
  | "not_released"
  | "no_docket_record"
  | "fetch_error";

export type NtsbDocket = {
  ntsb_number: string;
  record_id: string | null;
  docket_url: string;
  docket_status: DocketStatus;
  item_count: number;
};

export type DocketItem = {
  id: string;
  ntsb_number: string;
  sequence: number;
  item_order: number;
  title: string;
  category: string;
  file_link: string | null;
  viewer_link: string;
  link_is_fallback: boolean;
  is_ntsb_report: boolean | null;
  docket_url: string;
};

export type DocketFeed = {
  available: boolean;
  docket: NtsbDocket | null;
  items: DocketItem[];
  categories: string[];
  total: number;
  page: number;
};

const EMPTY_FEED: DocketFeed = {
  available: false,
  docket: null,
  items: [],
  categories: [],
  total: 0,
  page: 1,
};

function asDocketStatus(value: string): DocketStatus {
  if (
    value === "released" ||
    value === "not_released" ||
    value === "no_docket_record" ||
    value === "fetch_error"
  ) {
    return value;
  }
  return "fetch_error";
}

export async function getNtsbDocketFeed(filters: {
  recordId: string;
  ntsbNumber: string;
  category?: string;
  q?: string;
  page: number;
}): Promise<DocketFeed> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!hasDatabaseUrl()) return EMPTY_FEED;
  if (!(await tableExists("ntsb_dockets")) || !(await tableExists("ntsb_docket_items"))) {
    return EMPTY_FEED;
  }

  try {
    const docketRow = await queryOne<{
      ntsb_number: string;
      record_id: string | null;
      docket_url: string;
      docket_status: string;
      item_count: number;
    }>(
      `
      SELECT ntsb_number, record_id, docket_url, docket_status, item_count
      FROM ntsb_dockets
      WHERE record_id = $1 OR ntsb_number = $2
      ORDER BY CASE WHEN record_id = $1 THEN 0 ELSE 1 END
      LIMIT 1
      `,
      [filters.recordId, filters.ntsbNumber],
    );

    const docket: NtsbDocket | null = docketRow
      ? {
          ntsb_number: docketRow.ntsb_number,
          record_id: docketRow.record_id,
          docket_url: docketRow.docket_url,
          docket_status: asDocketStatus(docketRow.docket_status),
          item_count: Number(docketRow.item_count ?? 0),
        }
      : null;

    const params: unknown[] = [filters.recordId, filters.ntsbNumber];
    const clauses = [`(record_id = $1 OR ntsb_number = $2)`];
    if (filters.category) {
      params.push(filters.category);
      clauses.push(`category = $${params.length}`);
    }
    if (filters.q) {
      params.push(filters.q);
      clauses.push(`search_tsv @@ websearch_to_tsquery('english', $${params.length})`);
    }
    const where = `WHERE ${clauses.join(" AND ")}`;

    const countRow = await queryOne<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM ntsb_docket_items ${where}`,
      params,
    );
    const total = Number(countRow?.total ?? 0);
    const page = clampPage(filters.page, total);

    const categoryRows = await query<{ category: string }>(
      `
      SELECT DISTINCT category
      FROM ntsb_docket_items
      WHERE record_id = $1 OR ntsb_number = $2
      ORDER BY 1
      `,
      [filters.recordId, filters.ntsbNumber],
    );

    const items = await query<{
      id: string;
      ntsb_number: string;
      sequence: number;
      item_order: number;
      title: string;
      category: string;
      file_link: string | null;
      viewer_link: string;
      link_is_fallback: boolean;
      is_ntsb_report: boolean | null;
      docket_url: string;
    }>(
      `
      SELECT
        id::text AS id,
        ntsb_number,
        sequence,
        item_order,
        title,
        category,
        NULLIF(file_link, '') AS file_link,
        viewer_link,
        link_is_fallback,
        is_ntsb_report,
        docket_url
      FROM ntsb_docket_items
      ${where}
      ORDER BY item_order
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}
      `,
      [...params, PAGE_SIZE, pageOffset(page)],
    );

    return {
      available: true,
      docket,
      items: items.map((item) => ({
        id: item.id,
        ntsb_number: item.ntsb_number,
        sequence: item.sequence,
        item_order: item.item_order,
        title: item.title,
        category: item.category,
        file_link: item.file_link,
        viewer_link: item.viewer_link,
        link_is_fallback: item.link_is_fallback,
        is_ntsb_report: item.is_ntsb_report,
        docket_url: item.docket_url,
      })),
      categories: categoryRows.map((row) => row.category),
      total,
      page,
    };
  } catch (error) {
    if (isUndefinedTableError(error)) return EMPTY_FEED;
    throw error;
  }
}

export function groupDocketItems(items: DocketItem[]): { category: string; items: DocketItem[] }[] {
  const groups = new Map<string, DocketItem[]>();
  for (const item of items) {
    const list = groups.get(item.category) ?? [];
    list.push(item);
    groups.set(item.category, list);
  }
  return [...groups.entries()].map(([category, grouped]) => ({ category, items: grouped }));
}

export function docketStatusNote(status: DocketStatus | null | undefined): string | null {
  if (status === "not_released") {
    return "Docket not yet released.";
  }
  if (status === "no_docket_record") {
    return "NTSB has no docket record for this investigation. Many pre-1994 pipeline investigations have no public docket.";
  }
  if (status === "fetch_error") {
    return "The docket status could not be confirmed. Use the NTSB docket page for the official file list.";
  }
  return null;
}

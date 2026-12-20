import { cacheLife } from "next/cache";
import { PAGE_SIZE } from "@/lib/constants";
import { hasDatabaseUrl, query, queryOne } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { isUndefinedTableError, tableExists } from "@/lib/tables";

export type DocketItem = {
  ntsb_number: string;
  sequence: number | null;
  title: string;
  category: string;
  file_link: string | null;
  viewer_link: string | null;
  is_ntsb_report: boolean | null;
};

export type DocketFeed = {
  available: boolean;
  items: DocketItem[];
  categories: string[];
  total: number;
  page: number;
};

const EMPTY_FEED: DocketFeed = {
  available: false,
  items: [],
  categories: [],
  total: 0,
  page: 1,
};

function normalizeCategory(value: string | null | undefined): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : "Uncategorized";
}

export async function getNtsbDocketFeed(filters: {
  ntsbNumber: string;
  category?: string;
  q?: string;
  page: number;
}): Promise<DocketFeed> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!hasDatabaseUrl()) return EMPTY_FEED;
  if (!(await tableExists("ntsb_docket_items"))) return EMPTY_FEED;

  try {
    const params: unknown[] = [filters.ntsbNumber];
    const clauses = [`upper(ntsb_number) = upper($1)`];
    if (filters.category) {
      params.push(filters.category);
      clauses.push(`coalesce(nullif(trim(category), ''), 'Uncategorized') = $${params.length}`);
    }
    if (filters.q) {
      params.push(filters.q);
      clauses.push(
        `to_tsvector('english', coalesce(title, '')) @@ websearch_to_tsquery('english', $${params.length})`,
      );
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
      SELECT DISTINCT coalesce(nullif(trim(category), ''), 'Uncategorized') AS category
      FROM ntsb_docket_items
      WHERE upper(ntsb_number) = upper($1)
      ORDER BY 1
      `,
      [filters.ntsbNumber],
    );

    const items = await query<{
      ntsb_number: string;
      sequence: number | null;
      title: string | null;
      category: string | null;
      file_link: string | null;
      viewer_link: string | null;
      is_ntsb_report: boolean | null;
    }>(
      `
      SELECT
        ntsb_number,
        sequence,
        title,
        category,
        file_link,
        viewer_link,
        is_ntsb_report
      FROM ntsb_docket_items
      ${where}
      ORDER BY coalesce(nullif(trim(category), ''), 'Uncategorized'), sequence NULLS LAST, title
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}
      `,
      [...params, PAGE_SIZE, pageOffset(page)],
    );

    return {
      available: true,
      items: items.map((item) => ({
        ntsb_number: item.ntsb_number,
        sequence: item.sequence,
        title: item.title?.trim() || "Untitled docket item",
        category: normalizeCategory(item.category),
        file_link: item.file_link,
        viewer_link: item.viewer_link,
        is_ntsb_report: item.is_ntsb_report,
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

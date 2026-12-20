export type HasMorePage<T> = {
  rows: T[];
  hasMore: boolean;
  page: number;
};

export function splitHasMore<T>(rows: T[], pageSize: number, page: number): HasMorePage<T> {
  const safePage = Math.max(page, 1);
  return {
    rows: rows.slice(0, pageSize),
    hasMore: rows.length > pageSize,
    page: safePage,
  };
}

export function hasMoreOffset(page: number, pageSize: number): number {
  return (Math.max(page, 1) - 1) * pageSize;
}

export function clampHasMorePage(page: number, maxPage = 100): number {
  if (!Number.isFinite(page) || page < 1) return 1;
  return Math.min(Math.floor(page), maxPage);
}

export function showingHasMoreLabel(
  page: number,
  rowCount: number,
  hasMore: boolean,
  pageSize: number,
): string {
  if (rowCount <= 0) return "Showing 0";
  const start = hasMoreOffset(page, pageSize) + 1;
  const end = start + rowCount - 1;
  return hasMore
    ? `Showing ${start.toLocaleString("en-US")}–${end.toLocaleString("en-US")}`
    : `Showing ${start.toLocaleString("en-US")}–${end.toLocaleString("en-US")}`;
}

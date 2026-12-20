import { PAGE_SIZE } from "@/lib/constants";

export function parsePage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number.parseInt(raw ?? "1", 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return parsed;
}

export function pageOffset(page: number, pageSize = PAGE_SIZE): number {
  return (Math.max(page, 1) - 1) * pageSize;
}

export function totalPages(total: number, pageSize = PAGE_SIZE): number {
  if (total <= 0) return 1;
  return Math.ceil(total / pageSize);
}

export function clampPage(page: number, total: number, pageSize = PAGE_SIZE): number {
  return Math.min(Math.max(page, 1), totalPages(total, pageSize));
}

export function showingLabel(
  page: number,
  total: number,
  pageSize = PAGE_SIZE,
): string {
  if (total <= 0) return "Showing 0 of 0";
  const safePage = clampPage(page, total, pageSize);
  const start = pageOffset(safePage, pageSize) + 1;
  const end = Math.min(safePage * pageSize, total);
  return `Showing ${start.toLocaleString("en-US")}–${end.toLocaleString("en-US")} of ${total.toLocaleString("en-US")}`;
}

export function buildPageHref(
  pathname: string,
  params: Record<string, string | undefined>,
  page: number,
  pageParam = "page",
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  if (page > 1) search.set(pageParam, String(page));
  else search.delete(pageParam);
  const qs = search.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

import Link from "next/link";
import { showingHasMoreLabel } from "@/lib/has-more";
import { buildPageHref } from "@/lib/pagination";
import { PAGE_SIZE } from "@/lib/constants";

export function HasMorePagination({
  pathname,
  params,
  page,
  rowCount,
  hasMore,
  pageSize = PAGE_SIZE,
}: {
  pathname: string;
  params: Record<string, string | undefined>;
  page: number;
  rowCount: number;
  hasMore: boolean;
  pageSize?: number;
}) {
  const prev = page > 1 ? page - 1 : null;
  const next = hasMore ? page + 1 : null;

  return (
    <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="mono text-sm text-[var(--ink-soft)]">
        {showingHasMoreLabel(page, rowCount, hasMore, pageSize)}
        {hasMore ? " · more available" : ""}
      </p>
      <div className="flex gap-2">
        {prev ? (
          <Link className="btn" href={buildPageHref(pathname, params, prev)}>
            Previous
          </Link>
        ) : (
          <span className="btn opacity-40">Previous</span>
        )}
        {next ? (
          <Link className="btn" href={buildPageHref(pathname, params, next)}>
            Next
          </Link>
        ) : (
          <span className="btn opacity-40">Next</span>
        )}
      </div>
    </div>
  );
}

import Link from "next/link";
import { buildPageHref, showingLabel, totalPages } from "@/lib/pagination";

export function Pagination({
  pathname,
  params,
  page,
  total,
  pageParam = "page",
}: {
  pathname: string;
  params: Record<string, string | undefined>;
  page: number;
  total: number;
  pageParam?: string;
}) {
  const pages = totalPages(total);
  const prev = page > 1 ? page - 1 : null;
  const next = page < pages ? page + 1 : null;

  return (
    <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="mono text-sm text-[var(--ink-soft)]">{showingLabel(page, total)}</p>
      <div className="flex gap-2">
        {prev ? (
          <Link className="btn" href={buildPageHref(pathname, params, prev, pageParam)}>
            Previous
          </Link>
        ) : (
          <span className="btn opacity-40">Previous</span>
        )}
        {next ? (
          <Link className="btn" href={buildPageHref(pathname, params, next, pageParam)}>
            Next
          </Link>
        ) : (
          <span className="btn opacity-40">Next</span>
        )}
      </div>
    </div>
  );
}

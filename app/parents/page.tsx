import Link from "next/link";
import { Suspense } from "react";
import { AgencyBadge } from "@/components/AgencyBadge";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { Pagination } from "@/components/Pagination";
import { QueryTimeoutNotice } from "@/components/QueryTimeoutNotice";
import { US_STATES } from "@/lib/constants";
import { hasDatabaseUrl, runWithTimeout } from "@/lib/db";
import { formatCount } from "@/lib/format";
import { PARENT_CROSSWALK_COUNTS } from "@/lib/phase2-counts";
import { parseParentListFilters } from "@/lib/phase2-filters";
import { getParentFeed } from "@/lib/phase2-queries";

export default function ParentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="site-shell py-8">
      <p className="kicker">EPA TRI + FRS parent rollups</p>
      <h1 className="serif mt-2 text-4xl">Parent companies</h1>
      <p className="mt-3 max-w-3xl text-lg text-[var(--ink-soft)]">
        {formatCount(PARENT_CROSSWALK_COUNTS.parent_company_rollups)} consolidated parent rollups built from
        the latest EPA TRI reported parent names and FRS facility links. These pages describe TRI reporting
        relationships, not current legal ownership.
      </p>
      <Suspense fallback={<div className="card mt-6">Loading parent companies…</div>}>
        <ParentsContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ParentsContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters = parseParentListFilters(params);
  const query = {
    q: filters.q,
    state: filters.state,
    active: filters.activeSince2020 ? "1" : undefined,
    multi: filters.multiAgency ? "1" : undefined,
  };

  const loaded = await runWithTimeout(() => getParentFeed(filters));
  if (!loaded.ok) return <QueryTimeoutNotice />;
  const feed = loaded.value;

  return (
    <>
      <form className="card mt-6 grid gap-3 md:grid-cols-4" method="get">
        <label className="md:col-span-2 text-sm">
          Search parents
          <input
            className="mt-1"
            type="search"
            name="q"
            defaultValue={filters.q ?? ""}
            placeholder="DOW INC or dow-inc"
          />
        </label>
        <label className="text-sm">
          State
          <select className="mt-1" name="state" defaultValue={filters.state ?? ""}>
            <option value="">All states</option>
            {US_STATES.map((state) => (
              <option key={state} value={state}>
                {state}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-col justify-end gap-2 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" name="active" value="1" defaultChecked={filters.activeSince2020} />
            Active since 2020
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="multi" value="1" defaultChecked={filters.multiAgency} />
            Multi-agency Phase 1 links
          </label>
        </div>
        <button className="btn btn-primary md:col-span-4 md:w-fit" type="submit">
          Search
        </button>
      </form>

      {!hasDatabaseUrl() ? (
        <div className="mt-6">
          <DatabaseNotice />
        </div>
      ) : null}

      <div className="mt-6 space-y-3">
        {feed.parents.map((parent) => (
          <article key={parent.slug} className="card">
            <h2 className="serif text-2xl">
              <Link className="hover:underline" href={`/parents/${parent.slug}`}>
                {parent.rollup_parent_co_name}
              </Link>
            </h2>
            <p className="mt-2 text-sm text-[var(--ink-soft)]">
              {formatCount(parent.facility_count)} TRI/FRS facilities · {formatCount(parent.state_count)} states ·{" "}
              {formatCount(parent.phase1_record_count)} linked Phase 1 records
              {parent.latest_reporting_year
                ? ` · Latest EPA TRI reported parent (${parent.latest_reporting_year})`
                : ""}
            </p>
            {parent.agencies && parent.agencies.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {parent.agencies.map((agency) => (
                  <AgencyBadge key={agency} agency={agency} />
                ))}
              </div>
            ) : null}
          </article>
        ))}
      </div>

      <Pagination pathname="/parents" params={query} page={feed.page} total={feed.total} />
    </>
  );
}

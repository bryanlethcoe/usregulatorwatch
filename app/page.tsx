import Link from "next/link";
import { Suspense } from "react";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { KpiBar } from "@/components/KpiBar";
import { Pagination } from "@/components/Pagination";
import { RecordCard } from "@/components/RecordCard";
import {
  AGENCY_META,
  FERC_WATCH_HOME,
  RECORD_TYPES,
  US_STATES,
  VERIFIED_AGENCIES,
} from "@/lib/constants";
import { hasDatabaseUrl } from "@/lib/db";
import { parseRecordFeedFilters, recordFeedQueryParams } from "@/lib/filters";
import { parsePage } from "@/lib/pagination";
import { getRecordFeed, getSiteStats } from "@/lib/queries";

export default function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="site-shell py-8">
      <section className="mb-8 max-w-3xl">
        <p className="kicker">Public records desk</p>
        <h1 className="serif mt-2 text-4xl leading-tight md:text-5xl">
          Federal incident, enforcement, and investigation records.
        </h1>
        <p className="mt-3 text-lg leading-7 text-[var(--ink-soft)]">
          The default feed shows verified agency records from CSB, EPA RMP, BSEE, NTSB Pipeline, and PHMSA.
          NRC rows are unverified initial notifications and stay behind an explicit filter.
          Parent-company rollups, OSHA inspections, and EPA bulk facilities are available from the
          header. FERC LNG project filings are on{" "}
          <a
            className="underline"
            href={FERC_WATCH_HOME}
            target="_blank"
            rel="noopener noreferrer"
          >
            FERC Watch
          </a>
          .
        </p>
      </section>
      <Suspense fallback={<div className="card">Loading the public record desk…</div>}>
        <HomeContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function HomeContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters = parseRecordFeedFilters({
    ...params,
    page: String(parsePage(params.page)),
  });
  const stats = await getSiteStats();
  const feed = await getRecordFeed(filters);
  const query = recordFeedQueryParams(filters);

  return (
    <>
      <KpiBar stats={stats} />

      <form className="card mt-6 grid gap-3 md:grid-cols-4" method="get">
        <label className="md:col-span-2 text-sm">
          Search filings
          <input
            className="mt-1"
            type="search"
            name="q"
            defaultValue={filters.q ?? ""}
            placeholder="Company, facility, city, source ID, or NTSB docket title"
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
        <label className="text-sm">
          Record type
          <select className="mt-1" name="type" defaultValue={filters.type ?? ""}>
            <option value="">All types</option>
            {RECORD_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </label>
        {filters.agency !== "verified" ? (
          <input type="hidden" name="agency" value={filters.agency} />
        ) : null}
        {filters.fatalities ? <input type="hidden" name="fatalities" value="1" /> : null}
        {filters.injuries ? <input type="hidden" name="injuries" value="1" /> : null}
        {filters.cost ? <input type="hidden" name="cost" value="1" /> : null}
        {filters.penalty ? <input type="hidden" name="penalty" value="1" /> : null}
        <div className="md:col-span-4">
          <button className="btn btn-primary" type="submit">
            Apply filters
          </button>
        </div>
      </form>

      <div className="mt-5 flex flex-wrap gap-2">
        <FilterPill href={hrefWith({ ...query, agency: undefined })} active={filters.agency === "verified"}>
          All Verified
        </FilterPill>
        {VERIFIED_AGENCIES.map((code) => (
          <FilterPill
            key={code}
            href={hrefWith({ ...query, agency: code })}
            active={filters.agency === code}
          >
            {AGENCY_META[code].shortName}
          </FilterPill>
        ))}
        <FilterPill href={hrefWith({ ...query, agency: "NRC" })} active={filters.agency === "NRC"}>
          NRC
        </FilterPill>
      </div>

      {filters.agency === "NRC" ? (
        <p className="mt-4 rounded-xl border border-[var(--rule)] bg-[var(--accent-soft)] px-4 py-3 text-sm">
          These 64,274 NRC rows are unverified initial notifications from the National Response Center.
          They are kept separate from verified CSB, EPA RMP, BSEE, NTSB, and PHMSA records.
        </p>
      ) : null}

      {filters.fatalities || filters.injuries || filters.cost || filters.penalty ? (
        <p className="mt-4 text-sm text-[var(--ink-soft)]">
          Showing verified records
          {filters.fatalities ? " with reported fatalities" : ""}
          {filters.injuries ? " with reported injuries" : ""}
          {filters.cost ? " with a reported incident cost" : ""}
          {filters.penalty ? " with a reported penalty" : ""}
          . Reported costs and penalties stay separate.{" "}
          <Link className="underline" href="/">
            Clear this KPI filter
          </Link>
        </p>
      ) : null}

      {!hasDatabaseUrl() ? (
        <div className="mt-6">
          <DatabaseNotice />
        </div>
      ) : null}

      <div className="mt-6 space-y-3">
        {feed.records.map((record) => (
          <RecordCard key={record.id} record={record} />
        ))}
        {feed.records.length === 0 && hasDatabaseUrl() ? (
          <div className="card">No records match these filters.</div>
        ) : null}
      </div>

      <Pagination pathname="/" params={query} page={feed.page} total={feed.total} />
    </>
  );
}

function hrefWith(params: Record<string, string | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const qs = search.toString();
  return qs ? `/?${qs}` : "/";
}

function FilterPill({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className={`btn ${active ? "btn-primary" : ""}`}>
      {children}
    </Link>
  );
}
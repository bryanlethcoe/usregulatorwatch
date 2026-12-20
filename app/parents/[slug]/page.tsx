import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AgencyBadge } from "@/components/AgencyBadge";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { Pagination } from "@/components/Pagination";
import { QueryTimeoutNotice } from "@/components/QueryTimeoutNotice";
import { hasDatabaseUrl, runWithTimeout } from "@/lib/db";
import { formatCount, formatDate } from "@/lib/format";
import { parsePage } from "@/lib/pagination";
import { latestTriParentLabel, parseParentSlug } from "@/lib/parents";
import {
  getParentBySlug,
  getParentFacilities,
  getParentPhase1Records,
} from "@/lib/phase2-queries";

export default function ParentPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="site-shell py-8">
      <Suspense fallback={<div className="card">Loading parent rollup…</div>}>
        <ParentContent params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ParentContent({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!hasDatabaseUrl()) return <DatabaseNotice />;
  const { slug: rawSlug } = await params;
  const slug = parseParentSlug(rawSlug);
  if (!slug) notFound();
  const query = await searchParams;
  const tab = query.tab === "facilities" ? "facilities" : "records";
  const page = parsePage(query.page);

  const loaded = await runWithTimeout(async () => {
    const parent = await getParentBySlug(slug);
    if (!parent) return null;
    const [records, facilities] = await Promise.all([
      tab === "records"
        ? getParentPhase1Records({ parentName: parent.rollup_parent_co_name, page })
        : Promise.resolve({ records: [], total: parent.phase1_record_count, page: 1 }),
      tab === "facilities"
        ? getParentFacilities({ parentName: parent.rollup_parent_co_name, page })
        : Promise.resolve({ facilities: [], total: parent.facility_count, page: 1 }),
    ]);
    return { parent, records, facilities };
  });
  if (!loaded.ok) return <QueryTimeoutNotice />;
  if (!loaded.value) notFound();
  const { parent, records, facilities } = loaded.value;
  const variants = [
    ...(parent.member_parent_names ?? []),
    ...(parent.subsidiary_names ?? []),
  ].filter((name, index, all) => name && all.indexOf(name) === index);

  return (
      <article>
        <p className="kicker">Parent company rollup</p>
        <h1 className="serif mt-2 text-4xl">{parent.rollup_parent_co_name}</h1>
        <p className="mt-3 max-w-3xl text-[var(--ink-soft)]">
          {latestTriParentLabel(parent.latest_reporting_year)}. A facility sold after its last TRI filing
          can still appear under the parent named on that report.
        </p>
        {parent.agencies && parent.agencies.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {parent.agencies.map((agency) => (
              <AgencyBadge key={agency} agency={agency} />
            ))}
          </div>
        ) : null}

        <div className="kpi-grid mt-6">
          <Stat label="TRI/FRS facilities" value={formatCount(parent.facility_count)} />
          <Stat label="States" value={formatCount(parent.state_count)} />
          <Stat label="Phase 1 records" value={formatCount(parent.phase1_record_count)} />
          <Stat
            label="Reporting since 2020"
            value={formatCount(parent.facilities_reporting_since_2020)}
          />
        </div>

        {variants.length > 0 ? (
          <section className="card mt-6">
            <h2 className="serif text-2xl">Reported parent name variants</h2>
            <p className="mt-2 text-sm leading-6">{variants.join(" · ")}</p>
          </section>
        ) : null}

        {parent.duns_numbers && parent.duns_numbers.length > 0 ? (
          <section className="card mt-4">
            <h2 className="serif text-2xl">D-U-N-S numbers</h2>
            <p className="mono mt-2 text-sm">{parent.duns_numbers.join(" · ")}</p>
          </section>
        ) : null}

        <div className="mt-6 flex flex-wrap gap-2">
          <Link
            className={`btn ${tab === "records" ? "btn-primary" : ""}`}
            href={`/parents/${slug}`}
          >
            Linked Phase 1 records
          </Link>
          <Link
            className={`btn ${tab === "facilities" ? "btn-primary" : ""}`}
            href={`/parents/${slug}?tab=facilities`}
          >
            EPA TRI / FRS facilities
          </Link>
          <Link className="btn" href={`/epa?view=tri&parent_slug=${slug}`}>
            TRI releases
          </Link>
        </div>

        {tab === "records" ? (
          <section className="mt-6 space-y-3">
            {records.records.length === 0 ? (
              <div className="card">No Phase 1 records are linked to this parent rollup.</div>
            ) : (
              records.records.map((record) => (
                <article key={record.id} className="card">
                  <div className="flex flex-wrap items-center gap-2">
                    <AgencyBadge agency={record.agency} />
                    <span
                      className="pill"
                      style={{ background: record.confidence === "high" ? "#e7efe4" : "#f3e4d4" }}
                    >
                      {record.confidence} confidence
                    </span>
                    <span className="mono text-sm text-[var(--ink-soft)]">
                      {formatDate(record.event_date)}
                    </span>
                  </div>
                  <h3 className="serif mt-2 text-xl">
                    <Link className="hover:underline" href={`/records/${record.id}`}>
                      {record.title}
                    </Link>
                  </h3>
                </article>
              ))
            )}
            <Pagination
              pathname={`/parents/${slug}`}
              params={{}}
              page={records.page}
              total={records.total}
            />
          </section>
        ) : (
          <section className="mt-6 space-y-3">
            {facilities.facilities.length === 0 ? (
              <div className="card">No TRI/FRS facilities are stored for this parent rollup.</div>
            ) : (
              facilities.facilities.map((facility) => (
                <article key={facility.trifd} className="card">
                  <h3 className="serif text-xl">
                    {facility.registry_id ? (
                      <Link
                        className="hover:underline"
                        href={`/epa/facilities/${facility.registry_id}`}
                      >
                        {facility.frs_facility_name || facility.tri_facility_name || facility.trifd}
                      </Link>
                    ) : (
                      facility.tri_facility_name || facility.trifd
                    )}
                  </h3>
                  <p className="mt-2 text-sm text-[var(--ink-soft)]">
                    {[facility.city, facility.state].filter(Boolean).join(", ") || "Location not reported"}
                    {facility.latest_reporting_year
                      ? ` · Latest TRI year ${facility.latest_reporting_year}`
                      : ""}
                  </p>
                  <p className="mt-1 text-sm">
                    {latestTriParentLabel(facility.parent_reporting_year ?? facility.latest_reporting_year)}
                    {facility.parent_co_name ? `: ${facility.parent_co_name}` : ""}
                  </p>
                  {facility.linked_programs && facility.linked_programs.length > 0 ? (
                    <p className="mt-2 text-sm text-[var(--ink-soft)]">
                      EPA programs: {facility.linked_programs.join(", ")}
                    </p>
                  ) : null}
                </article>
              ))
            )}
            <Pagination
              pathname={`/parents/${slug}`}
              params={{ tab: "facilities" }}
              page={facilities.page}
              total={facilities.total}
            />
          </section>
        )}
      </article>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card">
      <p className="kicker">{label}</p>
      <p className="serif mt-1 text-2xl">{value}</p>
    </div>
  );
}

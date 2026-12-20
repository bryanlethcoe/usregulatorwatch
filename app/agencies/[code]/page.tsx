import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AgencyBadge } from "@/components/AgencyBadge";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { Pagination } from "@/components/Pagination";
import { RecordCard } from "@/components/RecordCard";
import { AGENCY_SLUGS } from "@/lib/constants";
import { hasDatabaseUrl } from "@/lib/db";
import { formatCount, formatDate } from "@/lib/format";
import { parsePage } from "@/lib/pagination";
import { PHMSA_WATCH_HOME } from "@/lib/phmsa";
import { getAgencyByCode, getRecordFeed } from "@/lib/queries";

export default function AgencyPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="site-shell py-8">
      <Suspense fallback={<div className="card">Loading agency hub…</div>}>
        <AgencyContent params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function AgencyContent({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { code } = await params;
  const agencyCode = AGENCY_SLUGS[code.toLowerCase()];
  if (!agencyCode) notFound();
  if (!hasDatabaseUrl()) return <DatabaseNotice />;
  const agency = await getAgencyByCode(agencyCode);
  if (!agency) notFound();
  const page = parsePage((await searchParams).page);
  const feed = await getRecordFeed({ agency: agencyCode, page });

  return (
    <article>
      <AgencyBadge agency={agency.code} />
      <h1 className="serif mt-3 text-4xl">{agency.display_name}</h1>
      <p className="mt-3 max-w-3xl text-[var(--ink-soft)]">{agency.license_attribution}</p>
      {agency.code === "NRC" ? (
        <p className="mt-3 rounded-xl bg-[var(--accent-soft)] px-4 py-3 text-sm">
          NRC records are unverified initial notifications.
        </p>
      ) : null}
      {agency.code === "PHMSA" ? (
        <p className="mt-4">
          <a className="btn btn-primary" href={PHMSA_WATCH_HOME} rel="noreferrer">
            Open PHMSA Watch
          </a>
        </p>
      ) : null}
      <p className="mono mt-3 text-sm">
        {formatCount(agency.record_count)} records · {formatDate(agency.earliest_date)} →{" "}
        {formatDate(agency.latest_date)}
      </p>
      <div className="mt-6 space-y-3">
        {feed.records.map((record) => (
          <RecordCard key={record.id} record={record} />
        ))}
      </div>
      <Pagination
        pathname={`/agencies/${code}`}
        params={{}}
        page={feed.page}
        total={feed.total}
      />
    </article>
  );
}

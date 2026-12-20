import Link from "next/link";
import { Suspense } from "react";
import { AgencyBadge } from "@/components/AgencyBadge";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { Pagination } from "@/components/Pagination";
import { hasDatabaseUrl } from "@/lib/db";
import { parseFlag, parseQuery, parseRecommendationStatus } from "@/lib/filters";
import { formatCount, formatDate, snippet } from "@/lib/format";
import { parsePage } from "@/lib/pagination";
import { PHMSA_WATCH_BULLETINS } from "@/lib/phmsa";
import { getRecommendationFeed } from "@/lib/recommendations";

export default function RecommendationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="site-shell py-8">
      <p className="kicker">Safety recommendations and bulletins</p>
      <h1 className="serif mt-2 text-4xl">Recommendations</h1>
      <p className="mt-3 max-w-3xl text-lg text-[var(--ink-soft)]">
        CSB safety recommendations are listed here with the status stored on each record.
        NTSB pipeline investigations in this dataset do not currently include recommendation rows.
        PHMSA advisory bulletins stay on PHMSA Watch.
      </p>
      <p className="mt-4">
        <a className="btn" href={PHMSA_WATCH_BULLETINS} rel="noreferrer">
          PHMSA advisory bulletins
        </a>
      </p>
      <Suspense fallback={<div className="card mt-6">Loading recommendations…</div>}>
        <RecommendationsContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function RecommendationsContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const q = parseQuery(params.q);
  const status = parseRecommendationStatus(params.status);
  const urgent = parseFlag(params.urgent);
  const page = parsePage(params.page);
  const feed = await getRecommendationFeed({ q, status, urgent, page });
  const query = {
    q,
    status,
    urgent: urgent ? "1" : undefined,
  };

  return (
    <>
      <div className="kpi-grid mt-6">
        <Link href="/recommendations" className="card kpi-card">
          <p className="kicker">CSB recommendations</p>
          <p className="serif mt-1 text-2xl">{formatCount(feed.openCount + feed.closedCount || feed.total)}</p>
        </Link>
        <Link href="/recommendations?status=open" className="card kpi-card">
          <p className="kicker">Open</p>
          <p className="serif mt-1 text-2xl">{formatCount(feed.openCount)}</p>
        </Link>
        <Link href="/recommendations?status=closed" className="card kpi-card">
          <p className="kicker">Closed</p>
          <p className="serif mt-1 text-2xl">{formatCount(feed.closedCount)}</p>
        </Link>
        <Link href="/recommendations?urgent=1" className="card kpi-card">
          <p className="kicker">Urgent</p>
          <p className="serif mt-1 text-2xl">Filter</p>
        </Link>
      </div>

      <form className="card mt-6 grid gap-3 md:grid-cols-4" method="get">
        <label className="md:col-span-2 text-sm">
          Search recommendations
          <input
            className="mt-1"
            type="search"
            name="q"
            defaultValue={q ?? ""}
            placeholder="Recipient, case, or recommendation text"
          />
        </label>
        <label className="text-sm">
          Status
          <select className="mt-1" name="status" defaultValue={status ?? ""}>
            <option value="">Open and closed</option>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
          </select>
        </label>
        <label className="flex items-end gap-2 text-sm">
          <input type="checkbox" name="urgent" value="1" defaultChecked={urgent} />
          Urgent only
        </label>
        <div className="md:col-span-4">
          <button className="btn btn-primary" type="submit">
            Apply filters
          </button>
        </div>
      </form>

      {!hasDatabaseUrl() ? (
        <div className="mt-6">
          <DatabaseNotice />
        </div>
      ) : null}

      {status || urgent || q ? (
        <p className="mt-4 text-sm text-[var(--ink-soft)]">
          Showing {formatCount(feed.total)} recommendation{feed.total === 1 ? "" : "s"}
          {status ? ` with ${status} status` : ""}
          {urgent ? " marked urgent" : ""}
          {q ? ` matching “${q}”` : ""}.
        </p>
      ) : null}

      <div className="mt-6 space-y-3">
        {feed.records.map((record) => (
          <article key={record.id} className="card">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <AgencyBadge agency={record.agency} />
              <span className="pill" style={{ background: "#efe8db" }}>
                {record.status ?? "Status not reported"}
              </span>
              {record.metadata?.urgent === "Yes" ? (
                <span className="pill" style={{ background: "#f6e4e0" }}>
                  Urgent
                </span>
              ) : null}
              <span className="mono text-[var(--ink-soft)]">{formatDate(record.event_date)}</span>
            </div>
            <h2 className="serif mt-2 text-xl leading-snug">
              <Link href={`/records/${record.id}`} className="hover:underline">
                {record.title}
              </Link>
            </h2>
            <p className="mt-1 text-sm text-[var(--ink-soft)]">
              {typeof record.metadata?.recipient_type === "string"
                ? record.metadata.recipient_type
                : "Recipient not reported"}
              {record.company_name ? ` · ${record.company_name}` : ""}
            </p>
            {snippet(record.summary) ? (
              <p className="mt-2 leading-6">{snippet(record.summary)}</p>
            ) : null}
          </article>
        ))}
        {feed.records.length === 0 && hasDatabaseUrl() ? (
          <div className="card">No recommendations match these filters.</div>
        ) : null}
      </div>

      <Pagination pathname="/recommendations" params={query} page={feed.page} total={feed.total} />
    </>
  );
}

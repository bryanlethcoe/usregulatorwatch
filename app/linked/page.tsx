import Link from "next/link";
import { Suspense } from "react";
import { AgencyBadge } from "@/components/AgencyBadge";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { Pagination } from "@/components/Pagination";
import { AGENCY_PAIRS, US_STATES } from "@/lib/constants";
import { hasDatabaseUrl } from "@/lib/db";
import {
  parseAgencyPair,
  parseConfidence,
  parseState,
} from "@/lib/filters";
import { formatDate } from "@/lib/format";
import { companyOrFacility, formatLocation } from "@/lib/location";
import { parsePage } from "@/lib/pagination";
import { getLinkedFeed } from "@/lib/queries";
import type { RecordRow } from "@/lib/types";

export default function LinkedPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="site-shell py-8">
      <p className="kicker">Cross-agency matching</p>
      <h1 className="serif mt-2 text-4xl">Linked incidents across agencies</h1>
      <p className="mt-3 max-w-3xl text-lg text-[var(--ink-soft)]">
        Linked pairs connect records that share location, a nearby date, and operator tokens.
        Each pair keeps both source filings intact.
      </p>
      <Suspense fallback={<div className="card mt-6">Loading linked incidents…</div>}>
        <LinkedContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function LinkedContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const pair = parseAgencyPair(params.pair);
  const confidence = parseConfidence(params.confidence);
  const state = parseState(params.state);
  const page = parsePage(params.page);
  const feed = await getLinkedFeed({ pair, confidence, state, page });
  const query = { pair, confidence, state };

  return (
    <>
      <form className="card mt-6 grid gap-3 md:grid-cols-4" method="get">
        <label className="text-sm">
          Agency pair
          <select className="mt-1" name="pair" defaultValue={pair ?? ""}>
            <option value="">All pairs</option>
            {AGENCY_PAIRS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Confidence
          <select className="mt-1" name="confidence" defaultValue={confidence ?? ""}>
            <option value="">High and medium</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
          </select>
        </label>
        <label className="text-sm">
          State
          <select className="mt-1" name="state" defaultValue={state ?? ""}>
            <option value="">All states</option>
            {US_STATES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end">
          <button className="btn btn-primary" type="submit">
            Filter pairs
          </button>
        </div>
      </form>

      {!hasDatabaseUrl() ? (
        <div className="mt-6">
          <DatabaseNotice />
        </div>
      ) : null}

      <p className="mt-4 text-sm text-[var(--ink-soft)]">
        {feed.total.toLocaleString("en-US")} matching pair{feed.total === 1 ? "" : "s"}
        {pair || confidence || state ? " for the current filters" : ""}.
      </p>

      <div className="mt-6 space-y-4">
        {feed.links.map((link) => (
          <article key={link.id} className="card">
            <div className="flex flex-wrap items-center gap-2">
              <AgencyBadge agency={link.agency_a} />
              <span>↔</span>
              <AgencyBadge agency={link.agency_b} />
              <span className="pill" style={{ background: link.confidence === "high" ? "#e7efe4" : "#f3e4d4" }}>
                {link.confidence} confidence
              </span>
            </div>
            <p className="mt-2 text-sm leading-6">{link.match_reason}</p>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <LinkedRecord record={link.record_a} />
              <LinkedRecord record={link.record_b} />
            </div>
          </article>
        ))}
      </div>

      <Pagination pathname="/linked" params={query} page={feed.page} total={feed.total} />
    </>
  );
}

function LinkedRecord({ record }: { record: RecordRow }) {
  return (
    <div className="rounded-xl border border-[var(--rule)] p-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <AgencyBadge agency={record.agency} />
        <span className="mono text-[var(--ink-soft)]">{formatDate(record.event_date)}</span>
      </div>
      <h2 className="serif mt-2 text-lg leading-snug">
        <Link className="hover:underline" href={`/records/${record.id}`}>
          {record.title}
        </Link>
      </h2>
      <p className="mt-1 text-sm text-[var(--ink-soft)]">
        {companyOrFacility(record)} · {formatLocation(record)}
      </p>
    </div>
  );
}
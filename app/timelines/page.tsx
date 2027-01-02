import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { Pagination } from "@/components/Pagination";
import { US_STATES } from "@/lib/constants";
import { hasDatabaseUrl } from "@/lib/db";
import { firstParam, parseQuery, parseState } from "@/lib/filters";
import { formatCount, formatDate, formatMoney, hasPositiveMoney } from "@/lib/format";
import { parsePage } from "@/lib/pagination";
import { timelineHref } from "@/lib/timeline-links";
import { getTimelineCoverage, getTimelineFeed } from "@/lib/timeline-queries";
import { overallStatusLabel } from "@/lib/timeline-status";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const params = await searchParams;
  const filtered = Boolean(
    parseQuery(params.q) || parseState(params.state) || firstParam(params.status) || firstParam(params.agency),
  );
  return {
    title: "Incident-to-enforcement timelines",
    robots: filtered ? { index: false, follow: true } : undefined,
  };
}

export default function TimelinesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="site-shell py-8">
      <p className="kicker">Linked public records</p>
      <h1 className="serif mt-2 text-4xl">Incident-to-enforcement timelines</h1>
      <p className="mt-3 max-w-3xl text-lg text-[var(--ink-soft)]">
        Each timeline follows stored keys first: NRC report numbers on PHMSA filings, NRC updates that
        cite an original report, PHMSA incident Report_Number values on enforcement cases, and OSHA
        inspection numbers on accident rows. Cross-agency matches without a shared key appear only when
        the match is high-confidence and are labeled as matched by date, location, and operator. A
        closed item closes only itself. If any linked case is still open, the timeline stays open.
      </p>
      <Suspense fallback={<div className="card mt-6">Loading timelines…</div>}>
        <TimelinesContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function TimelinesContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const q = parseQuery(params.q);
  const state = parseState(params.state);
  const statusRaw = firstParam(params.status)?.trim().toLowerCase();
  const status = statusRaw === "open" || statusRaw === "closed" ? statusRaw : undefined;
  const agency = firstParam(params.agency)?.trim().toUpperCase() || undefined;
  const page = parsePage(params.page);
  const [feed, coverage] = await Promise.all([
    getTimelineFeed({ q, state, status, agency, page }),
    getTimelineCoverage(),
  ]);
  const query = { q, state, status, agency };

  return (
    <>
      {!hasDatabaseUrl() ? (
        <div className="mt-6">
          <DatabaseNotice />
        </div>
      ) : null}

      {coverage ? (
        <dl className="mt-6 grid gap-3 md:grid-cols-3">
          <Stat
            label="Timelines"
            value={formatCount(coverage.timeline_counts?.timelines ?? feed.total)}
            hint={`${formatCount(coverage.timeline_counts?.open_timelines ?? 0)} still open`}
          />
          <Stat
            label="NRC report-number links"
            value={formatCount(coverage.nrc_report_number?.loaded ?? 0)}
            hint={`${formatCount(coverage.nrc_report_number?.key ?? 0)} stored numbers`}
          />
          <Stat
            label="PHMSA incident-to-enforcement links"
            value={formatCount(coverage.phmsa_incident_report_number?.loaded ?? 0)}
            hint="Stored Report_Number on the citing case"
          />
          <Stat
            label="OSHA accident-to-inspection matches"
            value={formatCount(coverage.osha_inspection_number?.matched ?? 0)}
            hint={`${formatCount(coverage.osha_inspection_number?.injury_rows ?? 0)} injury rows`}
          />
          <Stat
            label="High-confidence cross-agency links"
            value={formatCount(coverage.high_cross_agency?.kept ?? 0)}
            hint="Matched by date, location, and operator"
          />
          <Stat
            label="Medium-confidence links kept out"
            value={formatCount(coverage.high_cross_agency?.skipped_medium ?? 0)}
            hint="Uncertain matches stay off the timelines"
          />
        </dl>
      ) : null}

      <form className="card mt-6 grid gap-3 md:grid-cols-5" method="get">
        <label className="text-sm md:col-span-2">
          Search timelines
          <input
            className="mt-1"
            type="search"
            name="q"
            defaultValue={q ?? ""}
            placeholder="Operator, NRC, report number, OSHA inspection, city"
          />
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
        <label className="text-sm">
          Status
          <select className="mt-1" name="status" defaultValue={status ?? ""}>
            <option value="">Open and closed</option>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
          </select>
        </label>
        <label className="text-sm">
          Agency
          <select className="mt-1" name="agency" defaultValue={agency ?? ""}>
            <option value="">All agencies</option>
            {["NRC", "PHMSA", "NTSB", "CSB", "OSHA", "EPA_RMP", "EPA", "BSEE"].map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end">
          <button className="btn btn-primary" type="submit">
            Search
          </button>
        </div>
      </form>

      <p className="mt-4 text-sm text-[var(--ink-soft)]">
        {feed.total.toLocaleString("en-US")} matching timeline{feed.total === 1 ? "" : "s"}
        {q || state || status || agency ? " for the current filters" : ""}.
      </p>

      <div className="mt-6 space-y-4">
        {feed.rows.map((row) => (
          <article key={row.id} className="card">
            <p className="kicker">
              {overallStatusLabel(row.overall_status)} · {row.item_count} items · {row.agencies.join(" · ")}
            </p>
            <h2 className="serif mt-2 text-2xl leading-snug">
              <Link className="hover:underline" href={timelineHref(row.id)}>
                {row.title}
              </Link>
            </h2>
            <p className="mt-2 text-sm text-[var(--ink-soft)]">
              {row.operator_name || "Operator not named"}
              {" · "}
              {[row.city, row.state].filter(Boolean).join(", ") || "Location not reported"}
              {" · "}
              {formatDate(row.start_date)}
              {row.latest_date && row.latest_date !== row.start_date ? ` to ${formatDate(row.latest_date)}` : ""}
            </p>
            <p className="mt-2 text-sm">
              {hasPositiveMoney(row.reported_total_cost_usd)
                ? `Reported total cost ${formatMoney(row.reported_total_cost_usd)}`
                : "Reported total cost not reported"}
              {" · "}
              {hasPositiveMoney(row.penalty_usd)
                ? `Penalties ${formatMoney(row.penalty_usd)}`
                : "Penalties not reported"}
            </p>
          </article>
        ))}
      </div>

      <Pagination pathname="/timelines" params={query} page={feed.page} total={feed.total} />
    </>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="card">
      <dt className="kicker">{label}</dt>
      <dd className="serif mt-1 text-2xl">{value}</dd>
      <p className="mt-1 text-sm text-[var(--ink-soft)]">{hint}</p>
    </div>
  );
}

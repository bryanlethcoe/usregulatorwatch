import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { HasMorePagination } from "@/components/HasMorePagination";
import { QueryTimeoutNotice } from "@/components/QueryTimeoutNotice";
import { US_STATES } from "@/lib/constants";
import { hasDatabaseUrl, runWithTimeout } from "@/lib/db";
import { dojFiltersAreActive, parseEpaDojFilters } from "@/lib/epa-doj-filters";
import {
  DOJ_PAGE_SIZE,
  NO_OUTCOME_LABEL,
  echoCaseReportUrl,
  epaCasePath,
  outcomeLabel,
  redactCaseTitle,
  redactPublicName,
} from "@/lib/epa-outcomes";
import { getEpaDojCases } from "@/lib/epa-outcomes-queries";
import { formatCount, formatMoney, hasPositiveMoney } from "@/lib/format";
import { formatSourceDate } from "@/lib/source-dates";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const filters = parseEpaDojFilters(await searchParams);
  return {
    title: "EPA DOJ-referred cases",
    description:
      "EPA ICIS cases that store a Department of Justice docket number, with links to the case page and the ECHO case report.",
    robots: dojFiltersAreActive(filters) ? { index: false, follow: true } : undefined,
  };
}

export default function EpaDojCasesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="site-shell py-8">
      <p className="kicker">EPA cases referred through DOJ</p>
      <h1 className="serif mt-2 text-4xl">DOJ-referred cases</h1>
      <p className="mt-3 max-w-3xl text-lg text-[var(--ink-soft)]">
        EPA ICIS cases that store a DOJ docket number. A stored docket is the loaded marker for a
        DOJ-referred case. Penalty figures stay separate from any incident damage.
      </p>
      <Suspense fallback={<div className="card mt-6">Loading DOJ-referred cases…</div>}>
        <DojContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function DojContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = parseEpaDojFilters(await searchParams);
  const query = {
    state: filters.state,
    year: filters.year ? String(filters.year) : undefined,
    outcome: filters.outcome,
    statute: filters.statute,
    case_number: filters.caseNumber,
    docket: filters.docket,
  };

  if (!hasDatabaseUrl()) {
    return (
      <div className="mt-6">
        <DatabaseNotice />
      </div>
    );
  }

  const loaded = await runWithTimeout(() => getEpaDojCases(filters));
  if (!loaded.ok) return <QueryTimeoutNotice />;
  const feed = loaded.value;

  return (
    <>
      <p className="mt-4 text-sm">
        <Link className="underline" href="/epa/outcomes">
          EPA case outcomes
        </Link>
        {" · "}
        <Link className="underline" href="/epa?view=cases">
          EPA case explorer
        </Link>
      </p>

      <form className="card mt-4 grid gap-3 md:grid-cols-3" method="get">
        <label className="text-sm">
          Case number
          <input className="mt-1" type="text" name="case_number" defaultValue={filters.caseNumber ?? ""} />
        </label>
        <label className="text-sm">
          DOJ docket
          <input className="mt-1" type="text" name="docket" defaultValue={filters.docket ?? ""} />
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
          Fiscal year
          <input className="mt-1" type="text" name="year" defaultValue={filters.year ? String(filters.year) : ""} />
        </label>
        <label className="text-sm">
          Statute
          <input className="mt-1" type="text" name="statute" defaultValue={filters.statute ?? ""} placeholder="CWA" />
        </label>
        <label className="text-sm">
          Outcome
          <input
            className="mt-1"
            type="text"
            name="outcome"
            defaultValue={filters.outcome ?? ""}
            placeholder={NO_OUTCOME_LABEL}
          />
        </label>
        <div className="flex items-end">
          <button className="btn btn-primary" type="submit">
            Filter
          </button>
        </div>
      </form>

      <p className="mt-4 text-sm text-[var(--ink-soft)]">
        {feed.total !== null ? `${formatCount(feed.total)} stored cases with a DOJ docket.` : null}{" "}
        Results are paged {DOJ_PAGE_SIZE} at a time.
      </p>

      <div className="mt-4 space-y-3">
        {feed.rows.length === 0 ? (
          <div className="card">No DOJ-referred cases matched those filters.</div>
        ) : (
          feed.rows.map((row) => {
            const defendants = (row.defendant_names ?? "")
              .split(";")
              .map((name) => redactPublicName(name))
              .filter(Boolean);
            const facilities = (row.facility_names ?? "")
              .split(";")
              .map((name) => redactPublicName(name))
              .filter(Boolean);
            const partyLine = (defendants.length ? defendants : facilities).slice(0, 4).join("; ");
            const extraParties = Math.max((defendants.length ? defendants : facilities).length - 4, 0);
            const echoUrl = echoCaseReportUrl(row.case_number);
            return (
              <article key={row.activity_id} className="card">
                <p className="kicker">
                  Case {row.case_number || row.activity_id}
                  {row.doj_docket_nmbr ? ` · DOJ ${row.doj_docket_nmbr}` : ""}
                </p>
                <h2 className="serif mt-1 text-2xl">
                  <Link className="hover:underline" href={epaCasePath(row.activity_id)}>
                    {redactCaseTitle(row.case_name, (row.defendant_names ?? "").split(";"))}
                  </Link>
                </h2>
                <p className="mt-2 text-sm text-[var(--ink-soft)]">
                  {partyLine || "Defendant or facility not listed"}
                  {extraParties ? ` · and ${extraParties} more` : ""}
                  {row.state_code ? ` · ${row.state_code}` : ""}
                  {row.statutes ? ` · ${row.statutes}` : ""}
                  {row.fiscal_year ? ` · FY ${row.fiscal_year}` : ""}
                  {row.activity_status_date ? ` · ${formatSourceDate(row.activity_status_date)}` : ""}
                </p>
                <p className="mt-2 text-sm">
                  Outcome {outcomeLabel(row.enf_outcome_desc)}
                  {" · "}
                  Federal penalty{" "}
                  {hasPositiveMoney(row.federal_penalty) ? formatMoney(row.federal_penalty) : "Not reported"}
                  {" · "}
                  Case assessed total{" "}
                  {hasPositiveMoney(row.header_penalty_assessed)
                    ? formatMoney(row.header_penalty_assessed)
                    : "Not reported"}
                </p>
                <p className="mt-3 flex flex-wrap gap-3 text-sm">
                  <Link className="underline" href={epaCasePath(row.activity_id)}>
                    EPA case page
                  </Link>
                  {echoUrl ? (
                    <a className="underline" href={echoUrl} target="_blank" rel="noopener noreferrer">
                      ECHO case report
                    </a>
                  ) : null}
                  {row.registry_id ? (
                    <Link className="underline" href={`/epa/facilities/${row.registry_id}`}>
                      Facility {row.registry_id}
                    </Link>
                  ) : null}
                </p>
              </article>
            );
          })
        )}
      </div>

      <HasMorePagination
        pathname="/epa/doj-cases"
        params={query}
        page={feed.page}
        rowCount={feed.rows.length}
        hasMore={feed.hasMore}
        pageSize={DOJ_PAGE_SIZE}
      />
    </>
  );
}

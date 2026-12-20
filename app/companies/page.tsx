import Link from "next/link";
import { Suspense } from "react";
import { AgencyBadge } from "@/components/AgencyBadge";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { Pagination } from "@/components/Pagination";
import { hasDatabaseUrl } from "@/lib/db";
import { parseMultiAgency, parseQuery } from "@/lib/filters";
import { formatCount, formatDate, formatMoney, hasPositiveMoney } from "@/lib/format";
import { parsePage } from "@/lib/pagination";
import { getCompanies } from "@/lib/queries";

export default function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="site-shell py-8">
      <p className="kicker">Operator directory</p>
      <h1 className="serif mt-2 text-4xl">Companies</h1>
      <p className="mt-3 max-w-3xl text-lg text-[var(--ink-soft)]">
        12,995 company profiles assembled from agency filings. Multi-agency companies appear in two or more
        source systems.
      </p>
      <Suspense fallback={<div className="card mt-6">Loading companies…</div>}>
        <CompaniesContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function CompaniesContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const q = parseQuery(params.q);
  const multi = parseMultiAgency(params.multi);
  const page = parsePage(params.page);
  const feed = await getCompanies({ q, multi, page });
  const query = { q, multi: multi ? "1" : undefined };

  return (
    <>
      <form className="card mt-6 flex flex-col gap-3 md:flex-row md:items-end" method="get">
        <label className="flex-1 text-sm">
          Search companies
          <input className="mt-1" type="search" name="q" defaultValue={q ?? ""} placeholder="Operator name" />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="multi" value="1" defaultChecked={multi} />
          Multi-agency companies
        </label>
        <button className="btn btn-primary" type="submit">
          Search
        </button>
      </form>

      {!hasDatabaseUrl() ? (
        <div className="mt-6">
          <DatabaseNotice />
        </div>
      ) : null}

      <div className="mt-6 space-y-3">
        {feed.companies.map((company) => (
          <article key={company.company_slug} className="card">
            <h2 className="serif text-2xl">
              <Link className="hover:underline" href={`/companies/${company.company_slug}`}>
                {company.display_name}
              </Link>
            </h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {company.agencies.map((agency) => (
                <AgencyBadge key={agency} agency={agency} />
              ))}
            </div>
            <p className="mt-2 text-sm text-[var(--ink-soft)]">
              {formatCount(company.total_records)} records · latest {formatDate(company.latest_event_date)}
              {hasPositiveMoney(company.total_reported_cost_usd)
                ? ` · Reported total cost ${formatMoney(company.total_reported_cost_usd)}`
                : ""}
              {hasPositiveMoney(company.total_penalty_usd)
                ? ` · Total penalties ${formatMoney(company.total_penalty_usd)}`
                : ""}
            </p>
          </article>
        ))}
      </div>

      <Pagination pathname="/companies" params={query} page={feed.page} total={feed.total} />
    </>
  );
}

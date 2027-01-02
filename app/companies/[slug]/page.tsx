import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AgencyBadge } from "@/components/AgencyBadge";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { Pagination } from "@/components/Pagination";
import { ParentBadge } from "@/components/ParentBadge";
import { RecordCard } from "@/components/RecordCard";
import { ALL_AGENCIES, type AgencyCode } from "@/lib/constants";
import { getCompanyContextNote } from "@/lib/company-context";
import {
  companyHasNrcOrBsee,
  formatCompanyCostKpi,
  formatCompanyPenaltyKpi,
} from "@/lib/company-money";
import { hasDatabaseUrl } from "@/lib/db";
import { parseAgencyFilter } from "@/lib/filters";
import { formatCount, formatDate } from "@/lib/format";
import { parsePage } from "@/lib/pagination";
import { getParentBadgeForCompany } from "@/lib/phase2-queries";
import {
  companyAgencyCount,
  getCompanyBySlug,
  getCompanyMoneyCoverage,
  getCompanyRecords,
} from "@/lib/queries";

export default function CompanyPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="site-shell py-8">
      <Suspense fallback={<div className="card">Loading company profile…</div>}>
        <CompanyContent params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function CompanyContent({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!hasDatabaseUrl()) return <DatabaseNotice />;
  const { slug } = await params;
  const query = await searchParams;
  const [company, parentLink, moneyCoverage] = await Promise.all([
    getCompanyBySlug(slug),
    getParentBadgeForCompany(slug),
    getCompanyMoneyCoverage(slug),
  ]);
  if (!company) notFound();

  const agencyParam = parseAgencyFilter(query.agency);
  const agency = agencyParam === "verified" ? undefined : (agencyParam as AgencyCode);
  const page = parsePage(query.page);
  const totalHint = companyAgencyCount(company, agency);
  const feed = await getCompanyRecords({ slug, agency, page, totalHint });
  const reportedCost = formatCompanyCostKpi({
    total: company.total_reported_cost_usd,
    recordsWithReportedCost: moneyCoverage.recordsWithReportedCost,
    agencies: company.agencies,
  });
  const penalties = formatCompanyPenaltyKpi({
    total: company.total_penalty_usd,
    recordsWithPenalty: moneyCoverage.recordsWithPenalty,
  });
  const contextNote = getCompanyContextNote(slug);

  return (
    <article>
      <p className="kicker">Company profile</p>
      <h1 className="serif mt-2 text-4xl">{company.display_name}</h1>
      <div className="mt-3 flex flex-wrap gap-2">
        {company.agencies.map((code) => (
          <AgencyBadge key={code} agency={code} />
        ))}
      </div>
      {parentLink ? <ParentBadge link={parentLink} /> : null}
      {company.agencies.includes("EPA_RMP") ? (
        <p className="mt-3 text-sm text-[var(--ink-soft)]">
          This profile lists operators sharing EPA RMP and other stored programs.{" "}
          <Link className="underline" href="/epa/outcomes">
            EPA case outcomes
          </Link>
          {" · "}
          <Link className="underline" href="/epa/doj-cases">
            DOJ-referred EPA cases
          </Link>
        </p>
      ) : null}

      <div className="kpi-grid mt-6">
        <Stat label="Records" value={formatCount(company.total_records)} />
        <Stat label="Fatalities" value={formatCount(company.total_fatalities)} />
        <Stat label="Injuries" value={formatCount(company.total_injuries)} />
        <Stat label="Latest event" value={formatDate(company.latest_event_date)} />
        <Stat label="Reported total cost" value={reportedCost.value} hint={reportedCost.hint} />
        <Stat label="Total penalties" value={penalties.value} hint={penalties.hint} />
      </div>
      {companyHasNrcOrBsee(company.agencies) ? (
        <p className="mt-3 text-sm text-[var(--ink-soft)]">
          NRC call-in notifications and BSEE INC counts do not include reported cost or civil penalty
          dollar fields.
        </p>
      ) : null}
      {contextNote ? (
        <aside className="card mt-4">
          <p className="text-sm leading-6 text-[var(--ink-soft)]">{contextNote.text}</p>
          <p className="mt-2 text-sm">
            <a className="underline" href={contextNote.href} rel="noreferrer">
              {contextNote.linkLabel}
            </a>
          </p>
        </aside>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-2">
        <Link className={`btn ${!agency ? "btn-primary" : ""}`} href={`/companies/${slug}`}>
          All agencies
        </Link>
        {ALL_AGENCIES.filter((code) => company.agencies.includes(code)).map((code) => (
          <Link
            key={code}
            className={`btn ${agency === code ? "btn-primary" : ""}`}
            href={`/companies/${slug}?agency=${code}`}
          >
            {code === "EPA_RMP" ? "EPA RMP" : code === "NTSB" ? "NTSB Pipeline" : code}
          </Link>
        ))}
      </div>

      <div className="mt-6 space-y-3">
        {feed.records.map((record) => (
          <RecordCard key={record.id} record={record} />
        ))}
      </div>
      <Pagination
        pathname={`/companies/${slug}`}
        params={{ agency }}
        page={feed.page}
        total={feed.total}
      />
    </article>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card">
      <p className="kicker">{label}</p>
      <p className="serif mt-1 text-2xl">{value}</p>
      {hint ? <p className="mt-1 text-sm text-[var(--ink-soft)]">{hint}</p> : null}
    </div>
  );
}

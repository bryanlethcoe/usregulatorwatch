import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AgencyBadge } from "@/components/AgencyBadge";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { Pagination } from "@/components/Pagination";
import { ParentBadge } from "@/components/ParentBadge";
import { ProfileStat } from "@/components/ProfileStat";
import { RecordCard } from "@/components/RecordCard";
import { ALL_AGENCIES, type AgencyCode } from "@/lib/constants";
import { getCompanyContextNote } from "@/lib/company-context";
import {
  companyHasNrcOrBsee,
  formatCompanyCostKpi,
  formatCompanyPenaltyKpi,
} from "@/lib/company-money";
import {
  getCompanyCrossAgencyRollup,
  getCompanyEpaCases,
  getCompanyEpaFacilities,
  getCompanyOshaMatches,
  getCompanyTriFacilities,
} from "@/lib/cross-agency-queries";
import { hasDatabaseUrl } from "@/lib/db";
import { firstParam, parseAgencyFilter } from "@/lib/filters";
import { formatCount, formatDate, formatMoney, hasPositiveMoney } from "@/lib/format";
import { parsePage } from "@/lib/pagination";
import { latestTriParentLabel } from "@/lib/parents";
import { getParentBadgeForCompany } from "@/lib/phase2-queries";
import {
  epaIcisExplorerHref,
  operatorsSharingProgramsLabel,
  relatedFacilitiesLabel,
  reportedTotalCostLabel,
} from "@/lib/profile-copy";
import {
  companyAgencyCount,
  getCompanyBySlug,
  getCompanyMoneyCoverage,
  getCompanyRecords,
} from "@/lib/queries";
import { formatSourceDate } from "@/lib/source-dates";

const PROFILE_TABS = ["overview", "records", "osha", "frs", "icis", "tri"] as const;
type ProfileTab = (typeof PROFILE_TABS)[number];

function parseTab(value: string | string[] | undefined): ProfileTab {
  const raw = firstParam(value)?.trim().toLowerCase();
  return (PROFILE_TABS as readonly string[]).includes(raw ?? "")
    ? (raw as ProfileTab)
    : "overview";
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const { slug } = await params;
  const query = await searchParams;
  const filtered = Boolean(firstParam(query.agency) || firstParam(query.tab) || firstParam(query.page));
  const company = hasDatabaseUrl() ? await getCompanyBySlug(slug) : null;
  return {
    title: company?.display_name ?? "Company profile",
    robots: filtered ? { index: false, follow: true } : undefined,
  };
}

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
  const [company, parentLink, moneyCoverage, rollup] = await Promise.all([
    getCompanyBySlug(slug),
    getParentBadgeForCompany(slug),
    getCompanyMoneyCoverage(slug),
    getCompanyCrossAgencyRollup(slug),
  ]);
  if (!company) notFound();

  const agencyParam = parseAgencyFilter(query.agency);
  const agency = agencyParam === "verified" ? undefined : (agencyParam as AgencyCode);
  const tab = firstParam(query.tab) ? parseTab(query.tab) : agency ? "records" : "overview";
  const page = parsePage(query.page);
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
  const payload = rollup?.payload;
  const extraAgencies = [
    payload?.osha.inspection_count ? "OSHA" : null,
    payload?.epa_frs.facility_count ? "EPA FRS" : null,
    payload?.epa_icis.case_count ? "EPA ICIS" : null,
    payload?.epa_tri.facility_count ? "EPA TRI" : null,
  ].filter(Boolean);

  return (
    <article>
      <p className="kicker">Company profile</p>
      <h1 className="serif mt-2 text-4xl">{company.display_name}</h1>
      <p className="mt-3 max-w-3xl text-[var(--ink-soft)]">
        Records from NRC, BSEE, PHMSA, EPA, OSHA, CSB, and NTSB Pipeline that share this company
        name or a related facility. OSHA rows are name/address matches. TRI parent names describe
        reported filing relationships.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {company.agencies.map((code) => (
          <AgencyBadge key={code} agency={code} />
        ))}
        {extraAgencies.map((label) => (
          <span key={label} className="pill" style={{ background: "#efe8db" }}>
            {label}
          </span>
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
        <ProfileStat label="Stage 1 records" value={formatCount(company.total_records)} />
        <ProfileStat label="Fatalities" value={formatCount(company.total_fatalities)} />
        <ProfileStat label="Injuries" value={formatCount(company.total_injuries)} />
        <ProfileStat label="Latest event" value={formatDate(company.latest_event_date)} />
        <ProfileStat label={reportedTotalCostLabel()} value={reportedCost.value} hint={reportedCost.hint} />
        <ProfileStat label="Stage 1 penalties" value={penalties.value} hint={penalties.hint} />
        <ProfileStat
          label="OSHA inspections"
          value={formatCount(payload?.osha.inspection_count ?? 0)}
          hint={payload?.osha.inspection_count ? "Name/address match" : "No high-confidence match"}
        />
        <ProfileStat
          label="EPA ICIS cases"
          value={formatCount(payload?.epa_icis.case_count ?? 0)}
          hint={
            hasPositiveMoney(payload?.epa_icis.penalty_usd)
              ? `Assessed penalties ${formatMoney(payload?.epa_icis.penalty_usd)}`
              : undefined
          }
        />
      </div>
      {companyHasNrcOrBsee(company.agencies) ? (
        <p className="mt-3 text-sm text-[var(--ink-soft)]">
          NRC call-in notifications and BSEE INC counts do not include reported cost or civil penalty
          dollar fields. BSEE investigations have no operator in the source file and are not linked
          to this profile.
        </p>
      ) : (
        <p className="mt-3 text-sm text-[var(--ink-soft)]">
          BSEE investigations have no operator in the source file and are not linked to company
          profiles.
        </p>
      )}
      {contextNote ? (
        <aside className="card mt-4">
          <p className="text-sm leading-6 text-[var(--ink-soft)]">{contextNote.text}</p>
          <p className="mt-2 text-sm">
            <a
              className="underline"
              href={contextNote.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {contextNote.linkLabel}
            </a>
          </p>
        </aside>
      ) : null}

      {payload?.related_companies && payload.related_companies.length > 0 ? (
        <section className="card mt-6">
          <h2 className="serif text-2xl">{operatorsSharingProgramsLabel(payload.parent?.name)}</h2>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">
            {payload.parent
              ? `${latestTriParentLabel(payload.parent.latest_reporting_year)}. These profiles share a TRI parent name; that is not a current ownership claim.`
              : "These profiles share a TRI parent name; that is not a current ownership claim."}
          </p>
          <ul className="mt-3 space-y-1 text-sm">
            {payload.related_companies.slice(0, 12).map((related) => (
              <li key={related.slug}>
                <Link className="underline" href={`/companies/${related.slug}`}>
                  {related.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-2">
        <TabLink slug={slug} tab="overview" current={tab} label="Overview" />
        <TabLink slug={slug} tab="records" current={tab} label="Stage 1 records" />
        <TabLink slug={slug} tab="osha" current={tab} label="OSHA" />
        <TabLink slug={slug} tab="frs" current={tab} label="EPA FRS" />
        <TabLink slug={slug} tab="icis" current={tab} label="EPA ICIS" />
        <TabLink slug={slug} tab="tri" current={tab} label="EPA TRI" />
      </div>

      {tab === "overview" ? (
        <OverviewSections slug={slug} companyAgencies={company.agencies} payload={payload} />
      ) : null}

      {tab === "records" ? (
        <RecordsSection slug={slug} agency={agency} page={page} company={company} />
      ) : null}

      {tab === "osha" ? <OshaSection slug={slug} page={page} /> : null}
      {tab === "frs" ? <FrsSection slug={slug} page={page} /> : null}
      {tab === "icis" ? <IcisSection slug={slug} page={page} /> : null}
      {tab === "tri" ? <TriSection slug={slug} page={page} /> : null}
    </article>
  );
}

function TabLink({
  slug,
  tab,
  current,
  label,
}: {
  slug: string;
  tab: ProfileTab;
  current: ProfileTab;
  label: string;
}) {
  const href = tab === "overview" ? `/companies/${slug}` : `/companies/${slug}?tab=${tab}`;
  return (
    <Link className={`btn ${current === tab ? "btn-primary" : ""}`} href={href}>
      {label}
    </Link>
  );
}

function OverviewSections({
  slug,
  companyAgencies,
  payload,
}: {
  slug: string;
  companyAgencies: AgencyCode[];
  payload: NonNullable<Awaited<ReturnType<typeof getCompanyCrossAgencyRollup>>>["payload"] | undefined;
}) {
  return (
    <div className="mt-6 space-y-6">
      <section className="card">
        <h2 className="serif text-2xl">Stage 1 agencies</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {ALL_AGENCIES.filter((code) => companyAgencies.includes(code)).map((code) => (
            <Link
              key={code}
              className="rounded-xl border border-[var(--rule)] p-3 hover:border-[var(--rule-strong)]"
              href={`/companies/${slug}?tab=records&agency=${code}`}
            >
              <AgencyBadge agency={code} />
              <p className="mt-2 text-sm text-[var(--ink-soft)]">
                {formatCount(payload?.stage1.agency_counts?.[code] ?? 0)} records
              </p>
            </Link>
          ))}
        </div>
        {companyAgencies.includes("NTSB") ? (
          <p className="mt-3 text-sm text-[var(--ink-soft)]">
            NTSB Pipeline company names come from the live investigation records.
          </p>
        ) : null}
      </section>

      <section>
        <div className="flex items-end justify-between gap-3">
          <h2 className="serif text-2xl">OSHA inspections</h2>
          <Link className="underline text-sm" href={`/companies/${slug}?tab=osha`}>
            All OSHA matches
          </Link>
        </div>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          OSHA has no facility ID. Only exact normalized name and same city/state matches are shown,
          labeled as name/address matches. Uncertain matches stay out of these totals.
        </p>
        <p className="mt-2 text-sm">
          {formatCount(payload?.osha.inspection_count ?? 0)} inspections
          {hasPositiveMoney(payload?.osha.penalty_usd)
            ? ` · current penalties ${formatMoney(payload?.osha.penalty_usd)}`
            : ""}
        </p>
        <div className="mt-3 space-y-3">
          {(payload?.osha.recent ?? []).length === 0 ? (
            <div className="card">No high-confidence OSHA name/address matches are stored for this profile.</div>
          ) : (
            payload?.osha.recent.map((row) => <OshaCard key={row.activity_nr} row={row} />)
          )}
        </div>
      </section>

      <section>
        <div className="flex items-end justify-between gap-3">
          <h2 className="serif text-2xl">{relatedFacilitiesLabel()}</h2>
          <Link className="underline text-sm" href={`/companies/${slug}?tab=frs`}>
            All EPA FRS facilities
          </Link>
        </div>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          EPA RMP program IDs on Stage 1 records are matched through FRS program links.
        </p>
        <div className="mt-3 space-y-3">
          {(payload?.epa_frs.recent ?? []).length === 0 ? (
            <div className="card">No related EPA FRS facilities are linked to this profile.</div>
          ) : (
            payload?.epa_frs.recent.map((row) => <FrsCard key={row.registry_id} row={row} />)
          )}
        </div>
      </section>

      <section>
        <div className="flex items-end justify-between gap-3">
          <h2 className="serif text-2xl">EPA ICIS cases</h2>
          <Link className="underline text-sm" href={`/companies/${slug}?tab=icis`}>
            All ICIS cases
          </Link>
        </div>
        <p className="mt-2 text-sm">
          {formatCount(payload?.epa_icis.case_count ?? 0)} cases
          {hasPositiveMoney(payload?.epa_icis.penalty_usd)
            ? ` · assessed penalties ${formatMoney(payload?.epa_icis.penalty_usd)}`
            : ""}
        </p>
        <div className="mt-3 space-y-3">
          {(payload?.epa_icis.recent ?? []).length === 0 ? (
            <div className="card">No EPA ICIS cases are linked through related FRS facilities.</div>
          ) : (
            payload?.epa_icis.recent.map((row) => <IcisCard key={row.activity_id} row={row} />)
          )}
        </div>
      </section>

      <section>
        <div className="flex items-end justify-between gap-3">
          <h2 className="serif text-2xl">EPA TRI facilities</h2>
          <Link className="underline text-sm" href={`/companies/${slug}?tab=tri`}>
            All TRI facilities
          </Link>
        </div>
        <div className="mt-3 space-y-3">
          {(payload?.epa_tri.recent ?? []).length === 0 ? (
            <div className="card">No TRI facilities share an FRS registry ID with this profile.</div>
          ) : (
            payload?.epa_tri.recent.map((row) => <TriCard key={row.trifd} row={row} />)
          )}
        </div>
      </section>
    </div>
  );
}

async function RecordsSection({
  slug,
  agency,
  page,
  company,
}: {
  slug: string;
  agency?: AgencyCode;
  page: number;
  company: NonNullable<Awaited<ReturnType<typeof getCompanyBySlug>>>;
}) {
  const totalHint = companyAgencyCount(company, agency);
  const feed = await getCompanyRecords({ slug, agency, page, totalHint });
  return (
    <div className="mt-6">
      <div className="flex flex-wrap gap-2">
        <Link className={`btn ${!agency ? "btn-primary" : ""}`} href={`/companies/${slug}?tab=records`}>
          All agencies
        </Link>
        {ALL_AGENCIES.filter((code) => company.agencies.includes(code)).map((code) => (
          <Link
            key={code}
            className={`btn ${agency === code ? "btn-primary" : ""}`}
            href={`/companies/${slug}?tab=records&agency=${code}`}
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
        params={{ tab: "records", agency }}
        page={feed.page}
        total={feed.total}
      />
    </div>
  );
}

async function OshaSection({ slug, page }: { slug: string; page: number }) {
  const feed = await getCompanyOshaMatches({ slug, page });
  return (
    <section className="mt-6">
      <h2 className="serif text-2xl">OSHA inspections</h2>
      <p className="mt-2 text-sm text-[var(--ink-soft)]">
        Name/address matches only. Each row links to the OSHA inspection page.
      </p>
      <div className="mt-4 space-y-3">
        {feed.rows.length === 0 ? (
          <div className="card">No high-confidence OSHA name/address matches are stored for this profile.</div>
        ) : (
          feed.rows.map((row) => <OshaCard key={row.activity_nr} row={row} />)
        )}
      </div>
      <Pagination pathname={`/companies/${slug}`} params={{ tab: "osha" }} page={feed.page} total={feed.total} />
    </section>
  );
}

async function FrsSection({ slug, page }: { slug: string; page: number }) {
  const feed = await getCompanyEpaFacilities({ slug, page });
  return (
    <section className="mt-6">
      <h2 className="serif text-2xl">{relatedFacilitiesLabel()}</h2>
      <div className="mt-4 space-y-3">
        {feed.rows.length === 0 ? (
          <div className="card">No related EPA FRS facilities are linked to this profile.</div>
        ) : (
          feed.rows.map((row) => <FrsCard key={row.registry_id} row={row} />)
        )}
      </div>
      <Pagination pathname={`/companies/${slug}`} params={{ tab: "frs" }} page={feed.page} total={feed.total} />
    </section>
  );
}

async function IcisSection({ slug, page }: { slug: string; page: number }) {
  const feed = await getCompanyEpaCases({ slug, page });
  return (
    <section className="mt-6">
      <h2 className="serif text-2xl">EPA ICIS cases</h2>
      <div className="mt-4 space-y-3">
        {feed.rows.length === 0 ? (
          <div className="card">No EPA ICIS cases are linked through related FRS facilities.</div>
        ) : (
          feed.rows.map((row) => <IcisCard key={row.activity_id} row={row} />)
        )}
      </div>
      <Pagination pathname={`/companies/${slug}`} params={{ tab: "icis" }} page={feed.page} total={feed.total} />
    </section>
  );
}

async function TriSection({ slug, page }: { slug: string; page: number }) {
  const feed = await getCompanyTriFacilities({ slug, page });
  return (
    <section className="mt-6">
      <h2 className="serif text-2xl">EPA TRI facilities</h2>
      <div className="mt-4 space-y-3">
        {feed.rows.length === 0 ? (
          <div className="card">No TRI facilities share an FRS registry ID with this profile.</div>
        ) : (
          feed.rows.map((row) => <TriCard key={row.trifd} row={row} />)
        )}
      </div>
      <Pagination pathname={`/companies/${slug}`} params={{ tab: "tri" }} page={feed.page} total={feed.total} />
    </section>
  );
}

function OshaCard({
  row,
}: {
  row: {
    activity_nr: string;
    estab_name: string | null;
    site_city: string | null;
    site_state: string | null;
    open_date: string | null;
    match_label?: string;
  };
}) {
  return (
    <article className="card">
      <p className="kicker">OSHA inspection {row.activity_nr}</p>
      <h3 className="serif mt-2 text-xl">
        <Link className="hover:underline" href={`/osha/inspections/${row.activity_nr}`}>
          {row.estab_name || "Establishment not named"}
        </Link>
      </h3>
      <p className="mt-2 text-sm text-[var(--ink-soft)]">
        {[row.site_city, row.site_state].filter(Boolean).join(", ") || "Location not reported"}
        {row.open_date ? ` · opened ${formatSourceDate(row.open_date)}` : ""}
      </p>
      <p className="mt-2 text-sm">{row.match_label || "Name/address match"}</p>
    </article>
  );
}

function FrsCard({
  row,
}: {
  row: { registry_id: string; fac_name: string | null; city: string | null; state: string | null };
}) {
  return (
    <article className="card">
      <p className="kicker">EPA FRS {row.registry_id}</p>
      <h3 className="serif mt-2 text-xl">
        <Link className="hover:underline" href={`/epa/facilities/${row.registry_id}`}>
          {row.fac_name || row.registry_id}
        </Link>
      </h3>
      <p className="mt-2 text-sm text-[var(--ink-soft)]">
        {[row.city, row.state].filter(Boolean).join(", ") || "Location not reported"}
      </p>
    </article>
  );
}

function IcisCard({
  row,
}: {
  row: {
    activity_id: string;
    case_name: string | null;
    case_number: string | null;
    fiscal_year: string | number | null;
    status: string | null;
    penalty_usd: string | null;
  };
}) {
  return (
    <article className="card">
      <p className="kicker">EPA ICIS {row.activity_id}</p>
      <h3 className="serif mt-2 text-xl">
        <Link className="hover:underline" href={epaIcisExplorerHref(row.activity_id)}>
          {row.case_name || row.case_number || row.activity_id}
        </Link>
      </h3>
      <p className="mt-2 text-sm text-[var(--ink-soft)]">
        {[row.case_number, row.fiscal_year ? `FY ${row.fiscal_year}` : null, row.status]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {hasPositiveMoney(row.penalty_usd) ? (
        <p className="mt-2 text-sm">Assessed penalty {formatMoney(row.penalty_usd)}</p>
      ) : null}
    </article>
  );
}

function TriCard({
  row,
}: {
  row: {
    trifd: string;
    registry_id: string | null;
    facility_name: string | null;
    city: string | null;
    state: string | null;
    latest_reporting_year: number | null;
    parent_name: string | null;
  };
}) {
  return (
    <article className="card">
      <p className="kicker">TRI {row.trifd}</p>
      <h3 className="serif mt-2 text-xl">
        {row.registry_id ? (
          <Link className="hover:underline" href={`/epa/facilities/${row.registry_id}`}>
            {row.facility_name || row.trifd}
          </Link>
        ) : (
          row.facility_name || row.trifd
        )}
      </h3>
      <p className="mt-2 text-sm text-[var(--ink-soft)]">
        {[row.city, row.state].filter(Boolean).join(", ") || "Location not reported"}
        {row.latest_reporting_year ? ` · Latest TRI year ${row.latest_reporting_year}` : ""}
      </p>
      {row.parent_name ? (
        <p className="mt-1 text-sm">
          {latestTriParentLabel(row.latest_reporting_year)}: {row.parent_name}
        </p>
      ) : null}
    </article>
  );
}

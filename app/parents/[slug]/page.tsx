import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AgencyBadge } from "@/components/AgencyBadge";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { Pagination } from "@/components/Pagination";
import { ProfileStat } from "@/components/ProfileStat";
import { QueryTimeoutNotice } from "@/components/QueryTimeoutNotice";
import {
  getParentCrossAgencyRollup,
  getParentEpaCases,
  getParentOshaMatches,
} from "@/lib/cross-agency-queries";
import { hasDatabaseUrl, runWithTimeout } from "@/lib/db";
import { firstParam } from "@/lib/filters";
import { formatCount, formatDate, formatMoney, hasPositiveMoney } from "@/lib/format";
import { parsePage } from "@/lib/pagination";
import { latestTriParentLabel, parseParentSlug } from "@/lib/parents";
import {
  getParentBySlug,
  getParentFacilities,
  getParentPhase1Records,
} from "@/lib/phase2-queries";
import {
  epaIcisExplorerHref,
  operatorsSharingProgramsLabel,
  relatedFacilitiesLabel,
  reportedTotalCostLabel,
} from "@/lib/profile-copy";
import { formatSourceDate } from "@/lib/source-dates";

const PARENT_TABS = ["overview", "records", "facilities", "osha", "icis"] as const;
type ParentTab = (typeof PARENT_TABS)[number];

function parseTab(value: string | string[] | undefined): ParentTab {
  const raw = firstParam(value)?.trim().toLowerCase();
  if (raw === "facilities") return "facilities";
  return (PARENT_TABS as readonly string[]).includes(raw ?? "") ? (raw as ParentTab) : "overview";
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const { slug: rawSlug } = await params;
  const slug = parseParentSlug(rawSlug);
  const query = await searchParams;
  const filtered = Boolean(firstParam(query.tab) || firstParam(query.page));
  const parent = slug && hasDatabaseUrl() ? await getParentBySlug(slug) : null;
  return {
    title: parent?.rollup_parent_co_name ?? "Parent company rollup",
    robots: filtered ? { index: false, follow: true } : undefined,
  };
}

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
  const tab = parseTab(query.tab);
  const page = parsePage(query.page);

  const loaded = await runWithTimeout(async () => {
    const parent = await getParentBySlug(slug);
    if (!parent) return null;
    const [records, facilities, rollup, osha, icis] = await Promise.all([
      tab === "records"
        ? getParentPhase1Records({ parentName: parent.rollup_parent_co_name, page })
        : Promise.resolve({ records: [], total: parent.phase1_record_count, page: 1 }),
      tab === "facilities"
        ? getParentFacilities({ parentName: parent.rollup_parent_co_name, page })
        : Promise.resolve({ facilities: [], total: parent.facility_count, page: 1 }),
      getParentCrossAgencyRollup(slug),
      tab === "osha" ? getParentOshaMatches({ slug, page }) : Promise.resolve(null),
      tab === "icis" ? getParentEpaCases({ slug, page }) : Promise.resolve(null),
    ]);
    return { parent, records, facilities, rollup, osha, icis };
  });
  if (!loaded.ok) return <QueryTimeoutNotice />;
  if (!loaded.value) notFound();
  const { parent, records, facilities, rollup, osha, icis } = loaded.value;
  const payload = rollup?.payload;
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
        can still appear under the parent named on that report. Related facilities and operators
        sharing programs are grouped from that reported parent name.
      </p>
      {parent.agencies && parent.agencies.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {parent.agencies.map((agency) => (
            <AgencyBadge key={agency} agency={agency} />
          ))}
        </div>
      ) : null}

      <div className="kpi-grid mt-6">
        <ProfileStat label="TRI/FRS facilities" value={formatCount(parent.facility_count)} />
        <ProfileStat label="States" value={formatCount(parent.state_count)} />
        <ProfileStat label="Stage 1 records" value={formatCount(parent.phase1_record_count)} />
        <ProfileStat
          label="Reporting since 2020"
          value={formatCount(parent.facilities_reporting_since_2020)}
        />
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

      {payload?.related_companies && payload.related_companies.length > 0 ? (
        <section className="card mt-6">
          <h2 className="serif text-2xl">{operatorsSharingProgramsLabel(parent.rollup_parent_co_name)}</h2>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">
            Company profiles linked to this {latestTriParentLabel(parent.latest_reporting_year)} name.
          </p>
          <ul className="mt-3 space-y-1 text-sm">
            {payload.related_companies.slice(0, 20).map((related) => (
              <li key={related.slug}>
                <Link className="underline" href={`/companies/${related.slug}`}>
                  {related.name}
                </Link>
                {related.records ? ` · ${formatCount(related.records)} Stage 1 records` : ""}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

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
        <TabLink slug={slug} tab="overview" current={tab} label="Overview" />
        <TabLink slug={slug} tab="records" current={tab} label="Linked Stage 1 records" />
        <TabLink slug={slug} tab="facilities" current={tab} label="EPA TRI / FRS facilities" />
        <TabLink slug={slug} tab="osha" current={tab} label="OSHA" />
        <TabLink slug={slug} tab="icis" current={tab} label="EPA ICIS" />
        <Link className="btn" href={`/epa?view=tri&parent_slug=${slug}`}>
          TRI releases
        </Link>
      </div>

      {tab === "overview" ? (
        <section className="mt-6 space-y-6">
          <div className="card">
            <h2 className="serif text-2xl">Stage 1 agencies</h2>
            <p className="mt-2 text-sm text-[var(--ink-soft)]">
              High- and medium-confidence Stage 1 links only. Reported total cost and penalties stay
              separate.
            </p>
            <div className="mt-4 space-y-3">
              {(payload?.phase1_agencies ?? []).length === 0 ? (
                <p>No high- or medium-confidence Stage 1 records are linked to this parent rollup.</p>
              ) : (
                payload?.phase1_agencies.map((agency) => (
                  <div key={agency.agency} className="rounded-xl border border-[var(--rule)] p-3">
                    <AgencyBadge agency={agency.agency} />
                    <p className="mt-2 text-sm text-[var(--ink-soft)]">
                      {formatCount(agency.record_count)} records
                      {hasPositiveMoney(agency.reported_cost_usd)
                        ? ` · ${reportedTotalCostLabel()} ${formatMoney(agency.reported_cost_usd)}`
                        : ""}
                      {hasPositiveMoney(agency.penalty_usd)
                        ? ` · penalties ${formatMoney(agency.penalty_usd)}`
                        : ""}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div>
            <div className="flex items-end justify-between gap-3">
              <h2 className="serif text-2xl">OSHA inspections</h2>
              <Link className="underline text-sm" href={`/parents/${slug}?tab=osha`}>
                All OSHA matches
              </Link>
            </div>
            <p className="mt-2 text-sm text-[var(--ink-soft)]">
              Rolled up from high-confidence name/address matches on linked company profiles.
            </p>
            <div className="mt-3 space-y-3">
              {(payload?.osha.recent ?? []).length === 0 ? (
                <div className="card">No high-confidence OSHA name/address matches are stored for this rollup.</div>
              ) : (
                payload?.osha.recent.map((row) => (
                  <article key={row.activity_nr} className="card">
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
                    <p className="mt-2 text-sm">Name/address match</p>
                  </article>
                ))
              )}
            </div>
          </div>

          <div>
            <div className="flex items-end justify-between gap-3">
              <h2 className="serif text-2xl">EPA ICIS cases</h2>
              <Link className="underline text-sm" href={`/parents/${slug}?tab=icis`}>
                All ICIS cases
              </Link>
            </div>
            <div className="mt-3 space-y-3">
              {(payload?.epa_icis.recent ?? []).length === 0 ? (
                <div className="card">No EPA ICIS cases are linked through related FRS facilities.</div>
              ) : (
                payload?.epa_icis.recent.map((row) => (
                  <article key={row.activity_id} className="card">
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
                ))
              )}
            </div>
          </div>
        </section>
      ) : null}

      {tab === "records" ? (
        <section className="mt-6 space-y-3">
          {records.records.length === 0 ? (
            <div className="card">No Stage 1 records are linked to this parent rollup.</div>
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
                {record.company_slug ? (
                  <p className="mt-2 text-sm">
                    <Link className="underline" href={`/companies/${record.company_slug}`}>
                      {record.company_name || record.company_slug}
                    </Link>
                  </p>
                ) : null}
              </article>
            ))
          )}
          <Pagination pathname={`/parents/${slug}`} params={{ tab: "records" }} page={records.page} total={records.total} />
        </section>
      ) : null}

      {tab === "facilities" ? (
        <section className="mt-6 space-y-3">
          <p className="text-sm text-[var(--ink-soft)]">{relatedFacilitiesLabel()}</p>
          {facilities.facilities.length === 0 ? (
            <div className="card">No TRI/FRS facilities are stored for this parent rollup.</div>
          ) : (
            facilities.facilities.map((facility) => (
              <article key={facility.trifd} className="card">
                <h3 className="serif text-xl">
                  {facility.registry_id ? (
                    <Link className="hover:underline" href={`/epa/facilities/${facility.registry_id}`}>
                      {facility.frs_facility_name || facility.tri_facility_name || facility.trifd}
                    </Link>
                  ) : (
                    facility.tri_facility_name || facility.trifd
                  )}
                </h3>
                <p className="mt-2 text-sm text-[var(--ink-soft)]">
                  {[facility.city, facility.state].filter(Boolean).join(", ") || "Location not reported"}
                  {facility.latest_reporting_year ? ` · Latest TRI year ${facility.latest_reporting_year}` : ""}
                </p>
                <p className="mt-1 text-sm">
                  {latestTriParentLabel(facility.parent_reporting_year ?? facility.latest_reporting_year)}
                  {facility.parent_co_name ? `: ${facility.parent_co_name}` : ""}
                </p>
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
      ) : null}

      {tab === "osha" && osha ? (
        <section className="mt-6 space-y-3">
          {osha.rows.map((row) => (
            <article key={row.activity_nr} className="card">
              <p className="kicker">OSHA inspection {row.activity_nr}</p>
              <h3 className="serif mt-2 text-xl">
                <Link className="hover:underline" href={`/osha/inspections/${row.activity_nr}`}>
                  {row.estab_name || "Establishment not named"}
                </Link>
              </h3>
              <p className="mt-2 text-sm">Name/address match</p>
            </article>
          ))}
          <Pagination pathname={`/parents/${slug}`} params={{ tab: "osha" }} page={osha.page} total={osha.total} />
        </section>
      ) : null}

      {tab === "icis" && icis ? (
        <section className="mt-6 space-y-3">
          {icis.rows.map((row) => (
            <article key={row.activity_id} className="card">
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
          ))}
          <Pagination pathname={`/parents/${slug}`} params={{ tab: "icis" }} page={icis.page} total={icis.total} />
        </section>
      ) : null}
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
  tab: ParentTab;
  current: ParentTab;
  label: string;
}) {
  const href = tab === "overview" ? `/parents/${slug}` : `/parents/${slug}?tab=${tab}`;
  return (
    <Link className={`btn ${current === tab ? "btn-primary" : ""}`} href={href}>
      {label}
    </Link>
  );
}

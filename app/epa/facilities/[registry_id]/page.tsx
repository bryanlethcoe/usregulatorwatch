import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AgencyBadge } from "@/components/AgencyBadge";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { QueryTimeoutNotice } from "@/components/QueryTimeoutNotice";
import { hasDatabaseUrl, runWithTimeout } from "@/lib/db";
import { formatDate, formatMoney, hasPositiveMoney } from "@/lib/format";
import { latestTriParentLabel } from "@/lib/parents";
import { getEpaFacilityDetail, getParentSlugsByName } from "@/lib/phase2-queries";
import { getEpaCasesForFacility } from "@/lib/epa-outcomes-queries";
import { outcomeLabel, redactCaseTitle, redactPublicName } from "@/lib/epa-outcomes";

export default function EpaFacilityPage({
  params,
}: {
  params: Promise<{ registry_id: string }>;
}) {
  return (
    <main className="site-shell py-8">
      <Suspense fallback={<div className="card">Loading EPA facility…</div>}>
        <FacilityContent params={params} />
      </Suspense>
    </main>
  );
}

async function FacilityContent({
  params,
}: {
  params: Promise<{ registry_id: string }>;
}) {
  if (!hasDatabaseUrl()) return <DatabaseNotice />;
  const { registry_id } = await params;
  if (!/^\d{6,15}$/.test(registry_id)) notFound();

  const loaded = await runWithTimeout(async () => {
    const facility = await getEpaFacilityDetail(registry_id);
    if (!facility) return null;
    const parentNames = [
      ...new Set(
        facility.parents
          .map((parent) => parent.rollup_parent_co_name)
          .filter((value): value is string => Boolean(value)),
      ),
    ];
    const [slugs, cases] = await Promise.all([
      getParentSlugsByName(parentNames),
      getEpaCasesForFacility(registry_id),
    ]);
    return { facility, slugs, cases };
  });
  if (!loaded.ok) return <QueryTimeoutNotice />;
  if (!loaded.value) notFound();
  const { facility, slugs, cases } = loaded.value;
  const name = facility.echo?.fac_name || facility.frs?.fac_name || registry_id;
  const city = facility.echo?.fac_city || facility.frs?.fac_city;
  const state = facility.echo?.fac_state || facility.frs?.fac_state;
  const programs = [...new Set(facility.programs.map((program) => program.pgm_sys_acrnm))];

  return (
      <article>
        <p className="kicker">EPA FRS {registry_id}</p>
        <h1 className="serif mt-2 text-4xl">{redactPublicName(name) || name}</h1>
        <p className="mt-2 text-[var(--ink-soft)]">
          {[city, state].filter(Boolean).join(", ") || "Location not reported"}
        </p>

        <div className="kpi-grid mt-6">
          <div className="card">
            <p className="kicker">ECHO total penalties</p>
            <p className="serif mt-1 text-2xl">
              {hasPositiveMoney(facility.echo?.fac_total_penalties)
                ? formatMoney(facility.echo?.fac_total_penalties)
                : "Not reported"}
            </p>
          </div>
          <div className="card">
            <p className="kicker">Linked EPA programs</p>
            <p className="serif mt-1 text-2xl">{programs.length}</p>
          </div>
        </div>

        {facility.echo?.dfr_url ? (
          <p className="mt-4">
            <a
              className="btn"
              href={facility.echo.dfr_url}
              target="_blank"
              rel="noopener noreferrer"
            >
              EPA ECHO detailed facility report
            </a>
          </p>
        ) : null}

        <p className="mt-4 text-sm">
          <Link className="underline" href="/epa/outcomes">
            EPA case outcomes
          </Link>
          {" · "}
          <Link className="underline" href="/epa/doj-cases">
            DOJ-referred cases
          </Link>
        </p>

        {facility.parents.length > 0 ? (
          <section className="card mt-6">
            <h2 className="serif text-2xl">Latest EPA TRI reported parent</h2>
            <div className="mt-3 space-y-3">
              {facility.parents.map((parent) => {
                const slug = parent.rollup_parent_co_name
                  ? slugs.get(parent.rollup_parent_co_name)
                  : undefined;
                return (
                  <p key={parent.trifd}>
                    {latestTriParentLabel(parent.parent_reporting_year ?? parent.latest_reporting_year)}
                    {": "}
                    {slug ? (
                      <Link className="underline" href={`/parents/${slug}`}>
                        {parent.rollup_parent_co_name}
                      </Link>
                    ) : (
                      parent.rollup_parent_co_name || parent.parent_co_name
                    )}
                    {parent.tri_facility_name ? ` · ${redactPublicName(parent.tri_facility_name)}` : ""}
                  </p>
                );
              })}
            </div>
          </section>
        ) : null}

        <section className="mt-8">
          <h2 className="serif text-3xl">EPA enforcement cases</h2>
          <div className="mt-4 space-y-2">
            {cases.length === 0 ? (
              <div className="card">No ICIS case rows are stored for this registry ID.</div>
            ) : (
              cases.map((item) => (
                <div key={item.activity_id} className="card">
                  <p className="kicker">Case {item.case_number || item.activity_id}</p>
                  <p className="mt-1">
                    <Link className="underline" href={`/epa/cases/${item.activity_id}`}>
                      {redactCaseTitle(item.case_name)}
                    </Link>
                  </p>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">
                    {item.fiscal_year ? `FY ${item.fiscal_year} · ` : ""}
                    {outcomeLabel(item.enf_outcome_desc)}
                    {item.doj_docket_nmbr ? ` · DOJ ${item.doj_docket_nmbr}` : ""}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="mt-8">
          <h2 className="serif text-3xl">Linked EPA programs</h2>
          <div className="mt-4 space-y-2">
            {facility.programs.length === 0 ? (
              <div className="card">No FRS program links are stored for this registry ID.</div>
            ) : (
              facility.programs.map((program) => (
                <div key={`${program.pgm_sys_acrnm}-${program.pgm_sys_id}`} className="card">
                  <p className="kicker">{program.pgm_sys_acrnm}</p>
                  <p className="mt-1">{redactPublicName(program.primary_name) || "Program facility"}</p>
                  <p className="mono mt-1 text-sm text-[var(--ink-soft)]">{program.pgm_sys_id}</p>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="mt-8">
          <h2 className="serif text-3xl">TRI chemical releases</h2>
          <div className="mt-4 space-y-2">
            {facility.tri.length === 0 ? (
              <div className="card">No TRI release rows are stored for this registry ID.</div>
            ) : (
              facility.tri.map((row, index) => (
                <div key={`${row.reporting_year}-${row.chemical}-${index}`} className="card">
                  <p className="kicker">TRI {row.reporting_year}</p>
                  <p className="mt-1">
                    {row.chemical || "Chemical not listed"}
                    {row.cas_number ? ` · CAS ${row.cas_number}` : ""}
                  </p>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">
                    {row.total_releases ?? "not reported"}
                    {row.unit_of_measure ? ` ${row.unit_of_measure}` : ""}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="mt-8">
          <h2 className="serif text-3xl">Matched Phase 1 records</h2>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">
            EPA RMP Phase 1 rows store the RMP program ID. Those IDs are matched through FRS program links.
          </p>
          <div className="mt-4 space-y-3">
            {facility.phase1Facilities.map((item) => (
              <div key={item.id} className="card">
                <AgencyBadge agency={item.agency} />
                <p className="mt-2">{item.name}</p>
                {item.company_slug ? (
                  <Link className="underline text-sm" href={`/companies/${item.company_slug}`}>
                    Company profile
                  </Link>
                ) : null}
              </div>
            ))}
            {facility.phase1Records.length === 0 ? (
              <div className="card">No Phase 1 records matched this registry or its RMP program IDs.</div>
            ) : (
              facility.phase1Records.map((record) => (
                <article key={record.id} className="card">
                  <div className="flex flex-wrap items-center gap-2">
                    <AgencyBadge agency={record.agency} />
                    <span className="mono text-sm text-[var(--ink-soft)]">{formatDate(record.event_date)}</span>
                  </div>
                  <h3 className="serif mt-2 text-xl">
                    <Link className="hover:underline" href={`/records/${record.id}`}>
                      {record.title}
                    </Link>
                  </h3>
                </article>
              ))
            )}
          </div>
        </section>
      </article>
  );
}

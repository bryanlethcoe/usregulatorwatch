import Link from "next/link";
import { Suspense } from "react";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { HasMorePagination } from "@/components/HasMorePagination";
import { QueryTimeoutNotice } from "@/components/QueryTimeoutNotice";
import { US_STATES } from "@/lib/constants";
import { hasDatabaseUrl, runWithTimeout } from "@/lib/db";
import { formatCount, formatMoney, hasPositiveMoney } from "@/lib/format";
import { EPA_ROW_COUNT, EPA_TABLE_COUNTS } from "@/lib/phase2-counts";
import { parseEpaListFilters } from "@/lib/phase2-filters";
import {
  getEpaFeed,
  getParentSlugByName,
  type EpaCaseRow,
  type EpaFacilityRow,
  type EpaTriRow,
} from "@/lib/phase2-queries";
import { formatSourceDate } from "@/lib/source-dates";
import { outcomeLabel, redactCaseTitle, redactPublicName } from "@/lib/epa-outcomes";

export default function EpaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="site-shell py-8">
      <p className="kicker">All-industry EPA bulk extract</p>
      <h1 className="serif mt-2 text-4xl">EPA facilities, TRI, and cases</h1>
      <p className="mt-3 max-w-3xl text-lg text-[var(--ink-soft)]">
        {formatCount(EPA_ROW_COUNT)} loaded EPA bulk rows. Facility, TRI, and case views use indexed
        filters. TRI parent names are the latest reported parent on the filing, not a current ownership claim.
      </p>
      <div className="kpi-grid mt-6">
        <Kpi label="FRS facilities" value={EPA_TABLE_COUNTS.epa_frs_facilities} />
        <Kpi label="ECHO exporter" value={EPA_TABLE_COUNTS.epa_echo_exporter} />
        <Kpi label="TRI releases" value={EPA_TABLE_COUNTS.epa_tri_releases} />
        <Kpi label="Case enforcements" value={EPA_TABLE_COUNTS.epa_case_enforcements} />
      </div>
      <Suspense fallback={<div className="card mt-6">Loading EPA rows…</div>}>
        <EpaContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function EpaContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters = parseEpaListFilters(params);
  const query = {
    view: filters.view === "facilities" ? undefined : filters.view,
    state: filters.state,
    registry_id: filters.registryId,
    naics: filters.naics,
    min_penalty: filters.minPenalty ? String(filters.minPenalty) : undefined,
    year: filters.year ? String(filters.year) : undefined,
    cas: filters.cas,
    chemical: filters.chemical,
    parent: filters.parent,
    parent_slug: filters.parentSlug,
    case_number: filters.caseNumber,
    activity_id: filters.activityId,
    region: filters.region,
  };

  const loaded = await runWithTimeout(() => getEpaFeed(filters));
  if (!loaded.ok) return <QueryTimeoutNotice />;
  const feed = loaded.value;

  return (
    <>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link className={`btn ${filters.view === "facilities" ? "btn-primary" : ""}`} href="/epa">
          Facilities
        </Link>
        <Link className={`btn ${filters.view === "tri" ? "btn-primary" : ""}`} href="/epa?view=tri">
          TRI releases
        </Link>
        <Link className={`btn ${filters.view === "cases" ? "btn-primary" : ""}`} href="/epa?view=cases">
          Case enforcements
        </Link>
        <Link className="btn" href="/epa/outcomes">
          Case outcomes
        </Link>
        <Link className="btn" href="/epa/doj-cases">
          DOJ-referred cases
        </Link>
      </div>

      <form className="card mt-4 grid gap-3 md:grid-cols-4" method="get">
        <input type="hidden" name="view" value={filters.view} />
        {filters.view === "facilities" ? (
          <>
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
              Registry ID
              <input
                className="mt-1"
                type="text"
                name="registry_id"
                defaultValue={filters.registryId ?? ""}
                placeholder="110001244724"
              />
            </label>
            <label className="text-sm">
              NAICS
              <input className="mt-1" type="text" name="naics" defaultValue={filters.naics ?? ""} placeholder="325180" />
            </label>
            <label className="text-sm">
              Minimum total penalties
              <input
                className="mt-1"
                type="text"
                name="min_penalty"
                defaultValue={filters.minPenalty ? String(filters.minPenalty) : ""}
                placeholder="100000"
              />
            </label>
          </>
        ) : null}
        {filters.view === "tri" ? (
          <>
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
              Reporting year
              <input
                className="mt-1"
                type="text"
                name="year"
                defaultValue={filters.year ? String(filters.year) : ""}
                placeholder="2024"
              />
            </label>
            <label className="text-sm">
              CAS number
              <input className="mt-1" type="text" name="cas" defaultValue={filters.cas ?? ""} placeholder="110-54-3" />
            </label>
            <label className="text-sm">
              Chemical prefix
              <input
                className="mt-1"
                type="text"
                name="chemical"
                defaultValue={filters.chemical ?? ""}
                placeholder="Benzene"
              />
            </label>
            <label className="text-sm md:col-span-2">
              Parent company
              <input
                className="mt-1"
                type="text"
                name="parent"
                defaultValue={filters.parent ?? ""}
                placeholder="DOW INC"
              />
            </label>
            {filters.parentSlug ? <input type="hidden" name="parent_slug" value={filters.parentSlug} /> : null}
          </>
        ) : null}
        {filters.view === "cases" ? (
          <>
            <label className="text-sm">
              Case number
              <input
                className="mt-1"
                type="text"
                name="case_number"
                defaultValue={filters.caseNumber ?? ""}
                placeholder="01-2024-2076"
              />
            </label>
            <label className="text-sm">
              Activity ID
              <input
                className="mt-1"
                type="text"
                name="activity_id"
                defaultValue={filters.activityId ?? ""}
              />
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
              EPA region
              <input className="mt-1" type="text" name="region" defaultValue={filters.region ?? ""} placeholder="06" />
            </label>
            <label className="text-sm">
              Minimum penalty
              <input
                className="mt-1"
                type="text"
                name="min_penalty"
                defaultValue={filters.minPenalty ? String(filters.minPenalty) : ""}
              />
            </label>
          </>
        ) : null}
        <div className="flex items-end">
          <button className="btn btn-primary" type="submit">
            Filter
          </button>
        </div>
      </form>

      {!hasDatabaseUrl() ? (
        <div className="mt-6">
          <DatabaseNotice />
        </div>
      ) : null}

      {feed.needsFilter ? (
        <div className="card mt-6">
          TRI has 3.3 million rows and no full-text index. Choose a reporting year, state, CAS number,
          registry ID, or parent company before searching.
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {feed.rows.length === 0 ? (
            <div className="card">No EPA rows matched those indexed filters.</div>
          ) : filters.view === "tri" ? (
            (feed.rows as EpaTriRow[]).map((row, index) => (
              <TriCard key={`${row.trifd}-${row.chemical}-${index}`} row={row} />
            ))
          ) : filters.view === "cases" ? (
            (feed.rows as EpaCaseRow[]).map((row) => (
              <article key={row.activity_id} className="card">
                <p className="kicker">Case {row.case_number || row.activity_id}</p>
                <h2 className="serif mt-1 text-2xl">
                  <Link className="hover:underline" href={`/epa/cases/${row.activity_id}`}>
                    {redactCaseTitle(row.case_name)}
                  </Link>
                </h2>
                <p className="mt-2 text-sm text-[var(--ink-soft)]">
                  {row.region_code ? `Region ${row.region_code}` : "Region not listed"}
                  {row.fiscal_year ? ` · FY ${row.fiscal_year}` : ""}
                  {row.activity_status_date ? ` · ${formatSourceDate(row.activity_status_date)}` : ""}
                </p>
                <p className="mt-2 text-sm">
                  Outcome {outcomeLabel(row.enf_outcome_desc)}
                  {" · "}
                  Case assessed total{" "}
                  {hasPositiveMoney(row.total_penalty_assessed_amt)
                    ? formatMoney(row.total_penalty_assessed_amt)
                    : "Not reported"}
                </p>
              </article>
            ))
          ) : (
            (feed.rows as EpaFacilityRow[]).map((row) => (
              <article key={row.registry_id} className="card">
                <p className="kicker">FRS {row.registry_id}</p>
                <h2 className="serif mt-1 text-2xl">
                  <Link className="hover:underline" href={`/epa/facilities/${row.registry_id}`}>
                    {redactPublicName(row.fac_name) || "Facility not named"}
                  </Link>
                </h2>
                <p className="mt-2 text-sm text-[var(--ink-soft)]">
                  {[row.fac_city, row.fac_state].filter(Boolean).join(", ")}
                  {row.fac_naics_codes ? ` · NAICS ${row.fac_naics_codes}` : ""}
                </p>
                <p className="mt-2 text-sm">
                  Total penalties{" "}
                  {hasPositiveMoney(row.fac_total_penalties)
                    ? formatMoney(row.fac_total_penalties)
                    : "Not reported"}
                </p>
              </article>
            ))
          )}
        </div>
      )}

      {!feed.needsFilter ? (
        <HasMorePagination
          pathname="/epa"
          params={query}
          page={feed.page}
          rowCount={feed.rows.length}
          hasMore={feed.hasMore}
        />
      ) : null}
    </>
  );
}

async function TriCard({ row }: { row: EpaTriRow }) {
  const parentName = row.standard_parent_co_name || row.parent_co_name;
  const slug =
    parentName && parentName !== "NA" ? await getParentSlugByName(parentName) : null;
  return (
    <article className="card">
      <p className="kicker">TRI {row.reporting_year}</p>
      <h2 className="serif mt-1 text-2xl">
        {row.frs_id ? (
          <Link className="hover:underline" href={`/epa/facilities/${row.frs_id}`}>
            {redactPublicName(row.facility_name) || row.trifd}
          </Link>
        ) : (
          redactPublicName(row.facility_name) || row.trifd
        )}
      </h2>
      <p className="mt-2 text-sm text-[var(--ink-soft)]">
        {[row.city, row.st].filter(Boolean).join(", ")} · {row.chemical || "Chemical not listed"}
        {row.cas_number ? ` · CAS ${row.cas_number}` : ""}
      </p>
      <p className="mt-2 text-sm">
        Total releases {row.total_releases ?? "not reported"}
        {row.unit_of_measure ? ` ${row.unit_of_measure}` : ""}
      </p>
      {parentName && parentName !== "NA" ? (
        <p className="mt-2 text-sm">
          Latest EPA TRI reported parent ({row.reporting_year}):{" "}
          {slug ? (
            <Link className="underline" href={`/parents/${slug}`}>
              {parentName}
            </Link>
          ) : (
            parentName
          )}
        </p>
      ) : null}
    </article>
  );
}

function Kpi({ label, value }: { label: string; value: number }) {
  return (
    <div className="card">
      <p className="kicker">{label}</p>
      <p className="serif mt-1 text-2xl">{formatCount(value)}</p>
    </div>
  );
}

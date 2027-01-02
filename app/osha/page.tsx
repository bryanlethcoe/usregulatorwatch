import Link from "next/link";
import { Suspense } from "react";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { HasMorePagination } from "@/components/HasMorePagination";
import { QueryTimeoutNotice } from "@/components/QueryTimeoutNotice";
import { US_STATES } from "@/lib/constants";
import { hasDatabaseUrl, runWithTimeout } from "@/lib/db";
import { formatCount } from "@/lib/format";
import { OSHA_INSPECTION_TYPES, labelFromMap } from "@/lib/osha-codes";
import { OSHA_ROW_COUNT, OSHA_TABLE_COUNTS } from "@/lib/phase2-counts";
import { parseOshaListFilters } from "@/lib/phase2-filters";
import {
  getOshaFeed,
  type OshaAccidentRow,
  type OshaInspectionRow,
  type OshaSevereRow,
} from "@/lib/phase2-queries";
import { formatSourceDate } from "@/lib/source-dates";

export default function OshaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="site-shell py-8">
      <p className="kicker">All-industry OSHA bulk extract</p>
      <h1 className="serif mt-2 text-4xl">OSHA inspections and injuries</h1>
      <p className="mt-3 max-w-3xl text-lg text-[var(--ink-soft)]">
        {formatCount(OSHA_ROW_COUNT)} loaded OSHA rows across inspections, citations, accidents, and severe
        injury reports. Filters use indexed fields. Penalty amounts stay separate from any incident damage.{" "}
        <Link className="underline" href="/osha/outcomes">
          See how citations were resolved
        </Link>
        .
      </p>
      <div className="kpi-grid mt-6">
        <Kpi label="Inspections" value={OSHA_TABLE_COUNTS.osha_inspections} />
        <Kpi label="Violations" value={OSHA_TABLE_COUNTS.osha_violations} />
        <Kpi label="Accidents" value={OSHA_TABLE_COUNTS.osha_accidents} />
        <Kpi label="Severe injuries" value={OSHA_TABLE_COUNTS.osha_severe_injury_reports} />
      </div>
      <Suspense fallback={<div className="card mt-6">Loading OSHA rows…</div>}>
        <OshaContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function OshaContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters = parseOshaListFilters(params);
  const query = {
    view: filters.view === "inspections" ? undefined : filters.view,
    state: filters.state,
    activity_nr: filters.activityNr,
    naics: filters.naics,
    sic: filters.sic,
    insp_type: filters.inspType,
    year: filters.openYear,
  };

  const loaded = await runWithTimeout(() => getOshaFeed(filters));
  if (!loaded.ok) return <QueryTimeoutNotice />;
  const feed = loaded.value;

  return (
    <>
      <form className="card mt-6 grid gap-3 md:grid-cols-4" method="get">
        <label className="text-sm">
          View
          <select className="mt-1" name="view" defaultValue={filters.view}>
            <option value="inspections">Recent inspections</option>
            <option value="severe">Severe injury reports</option>
            <option value="accidents">Accident investigations</option>
          </select>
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
          Activity number
          <input
            className="mt-1"
            type="text"
            name="activity_nr"
            defaultValue={filters.activityNr ?? ""}
            placeholder="348951260"
          />
        </label>
        <label className="text-sm">
          Open year or date
          <input
            className="mt-1"
            type="text"
            name="year"
            defaultValue={filters.openYear ?? ""}
            placeholder="2026 or 2026-12"
          />
        </label>
        <p className="md:col-span-4 text-sm text-[var(--ink-soft)]">
          The default inspection and accident views use 2026 so the date index can be used. Add a state,
          activity number, NAICS, or SIC to search other years.
        </p>
        <label className="text-sm">
          NAICS
          <input className="mt-1" type="text" name="naics" defaultValue={filters.naics ?? ""} placeholder="325180" />
        </label>
        <label className="text-sm">
          SIC
          <input className="mt-1" type="text" name="sic" defaultValue={filters.sic ?? ""} placeholder="2819" />
        </label>
        <label className="text-sm">
          Inspection type
          <select className="mt-1" name="insp_type" defaultValue={filters.inspType ?? ""}>
            <option value="">Any type</option>
            {Object.entries(OSHA_INSPECTION_TYPES).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </label>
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

      <div className="mt-6 space-y-3">
        {feed.rows.length === 0 ? (
          <div className="card">No OSHA rows matched those indexed filters.</div>
        ) : filters.view === "severe" ? (
          (feed.rows as OshaSevereRow[]).map((row) => (
            <article key={row.id} className="card">
              <p className="kicker">Severe injury report</p>
              <h2 className="serif mt-1 text-2xl">{row.employer || "Employer not named"}</h2>
              <p className="mt-2 text-sm text-[var(--ink-soft)]">
                {[row.city, row.state].filter(Boolean).join(", ")} · {formatSourceDate(row.event_date)}
              </p>
              {row.final_narrative ? <p className="mt-2 text-sm leading-6">{row.final_narrative}</p> : null}
              {row.inspection ? (
                <p className="mt-3">
                  <Link className="underline" href={`/osha/inspections/${row.inspection}`}>
                    Inspection {row.inspection}
                  </Link>
                </p>
              ) : null}
            </article>
          ))
        ) : filters.view === "accidents" ? (
          (feed.rows as OshaAccidentRow[]).map((row) => (
            <article key={row.summary_nr} className="card">
              <p className="kicker">Accident {row.summary_nr}</p>
              <h2 className="serif mt-1 text-2xl">
                <Link className="hover:underline" href={`/osha/accidents/${row.summary_nr}`}>
                  {row.event_desc || "Accident investigation"}
                </Link>
              </h2>
              <p className="mt-2 text-sm text-[var(--ink-soft)]">{formatSourceDate(row.event_date)}</p>
              {row.abstract_text ? <p className="mt-2 text-sm leading-6">{row.abstract_text}</p> : null}
            </article>
          ))
        ) : (
          (feed.rows as OshaInspectionRow[]).map((row) => (
            <article key={row.activity_nr} className="card">
              <p className="kicker">Inspection {row.activity_nr}</p>
              <h2 className="serif mt-1 text-2xl">
                <Link className="hover:underline" href={`/osha/inspections/${row.activity_nr}`}>
                  {row.estab_name || "Establishment not named"}
                </Link>
              </h2>
              <p className="mt-2 text-sm text-[var(--ink-soft)]">
                {[row.site_city, row.site_state].filter(Boolean).join(", ")} · opened{" "}
                {formatSourceDate(row.open_date)}
                {row.naics_code ? ` · NAICS ${row.naics_code}` : ""}
                {row.insp_type ? ` · ${labelFromMap(OSHA_INSPECTION_TYPES, row.insp_type)}` : ""}
              </p>
            </article>
          ))
        )}
      </div>

      <HasMorePagination
        pathname="/osha"
        params={query}
        page={feed.page}
        rowCount={feed.rows.length}
        hasMore={feed.hasMore}
      />
    </>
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

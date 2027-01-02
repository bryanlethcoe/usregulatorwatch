import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BarList } from "@/components/BarList";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { YearBarChart } from "@/components/YearBarChart";
import { US_STATES } from "@/lib/constants";
import { hasDatabaseUrl } from "@/lib/db";
import { formatCount, formatMoney } from "@/lib/format";
import { getSiteStats } from "@/lib/queries";
import {
  loadTrendsPenaltyRanks,
  loadTrendsYearRows,
  rollupYearCounts,
  rollupYearMoney,
  sumField,
  sumMoney,
  trendsTablesReady,
} from "@/lib/trends-queries";
import {
  NAICS_SECTOR_CODES,
  OSHA_NAICS_MISSING_SHARE,
  TRENDS_DEFAULT_YEAR_FROM,
  TRENDS_INDUSTRY_YEAR_FROM,
  TRENDS_SOURCE_COLORS,
  TRENDS_SOURCE_META,
  TRENDS_SOURCES,
  TRENDS_YEAR_MAX,
  TRENDS_YEAR_MIN,
  effectiveYearFrom,
  effectiveYearTo,
  naicsSectorLabel,
  parseTrendsFilters,
  rankingNote,
  sourcesForFilter,
  trendsFiltersAreActive,
  type TrendsFilters,
  type TrendsSource,
} from "@/lib/trends";
import "./trends.css";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const filters = parseTrendsFilters(await searchParams);
  const filtered = trendsFiltersAreActive(filters);
  return {
    title: "Trends",
    description:
      "Year-over-year federal record counts, reported total cost, and penalty rankings across NRC, BSEE, PHMSA, EPA, CSB, NTSB Pipeline, and OSHA.",
    alternates: { canonical: "/trends" },
    robots: filtered ? { index: false, follow: true } : { index: true, follow: true },
  };
}

export default function TrendsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="site-shell py-8">
      <p className="kicker">Filterable federal record charts</p>
      <h1 className="serif mt-2 text-4xl">Trends</h1>
      <p className="mt-3 max-w-3xl text-lg text-[var(--ink-soft)]">
        Year-over-year record counts, reported total cost, and penalty rankings for NRC, BSEE, PHMSA,
        EPA, CSB, NTSB Pipeline, and OSHA. Reported total cost and penalties stay in separate series.
        OSHA citation resolutions, including reductions and deletions, are on the{" "}
        <Link className="underline" href="/osha/outcomes">
          OSHA citation outcomes
        </Link>{" "}
        page.{" "}
        <Link className="underline" href="/epa/outcomes">
          EPA case outcomes
        </Link>{" "}
        and{" "}
        <Link className="underline" href="/epa/doj-cases">
          DOJ-referred EPA cases
        </Link>{" "}
        are listed separately.
      </p>
      <Suspense fallback={<div className="card mt-6">Loading trends…</div>}>
        <TrendsContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function TrendsContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!hasDatabaseUrl()) return <div className="mt-6"><DatabaseNotice /></div>;

  const params = await searchParams;
  const filters = parseTrendsFilters(params);
  const ready = await trendsTablesReady();
  if (!ready) {
    return (
      <div className="card mt-6">
        Precomputed Trends aggregates are not available yet. The rest of the desk still lists records
        from the loaded tables.
      </div>
    );
  }

  const sources = sourcesForFilter(filters);
  const rows = await loadTrendsYearRows(filters);
  const rankingSources = sources.filter((source) => TRENDS_SOURCE_META[source].hasPenalties);
  const rankings = await Promise.all(
    rankingSources.map(async (source) => ({
      source,
      rows: await loadTrendsPenaltyRanks(filters, source),
    })),
  );
  const stats = await getSiteStats();
  const pairs = Object.entries(stats.crossAgencySummary)
    .map(([key, value]) => ({ key, value }))
    .sort((a, b) => b.value - a.value);

  const countSeries = sources.map((source) => ({
    key: source,
    label: TRENDS_SOURCE_META[source].shortLabel,
    color: TRENDS_SOURCE_COLORS[source],
  }));
  const countPoints = rollupYearCounts(rows, sources);
  const penaltySources = sources.filter((source) => TRENDS_SOURCE_META[source].hasPenalties);
  const penaltyPoints = rollupYearMoney(rows, "penalty_usd", penaltySources);
  const proposedPoints = rollupYearMoney(rows, "proposed_penalty_usd", ["PHMSA"]);
  const costSources = sources.filter((source) => TRENDS_SOURCE_META[source].hasCost);
  const costPoints = rollupYearMoney(rows, "reported_cost_usd", costSources);
  const yearFrom = effectiveYearFrom(filters);
  const yearTo = effectiveYearTo(filters);
  const filtered = trendsFiltersAreActive(filters);
  const years = [];
  for (let year = TRENDS_YEAR_MAX; year >= TRENDS_YEAR_MIN; year -= 1) years.push(year);

  return (
    <div className="mt-6 grid min-w-0 gap-4">
      <form className="card grid gap-3 md:grid-cols-3" method="get" aria-label="Filter trends">
        <label className="text-sm">
          Agency or source
          <select className="mt-1" name="agency" defaultValue={filters.agency ?? ""}>
            <option value="">All sources</option>
            {TRENDS_SOURCES.map((source) => (
              <option key={source} value={source}>
                {TRENDS_SOURCE_META[source].shortLabel}
              </option>
            ))}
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
          Industry (NAICS sector)
          <select className="mt-1" name="naics" defaultValue={filters.naics ?? ""}>
            <option value="">All industries</option>
            {NAICS_SECTOR_CODES.map((code) => (
              <option key={code} value={code}>
                {naicsSectorLabel(code)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          From year
          <select className="mt-1" name="from" defaultValue={filters.from ?? ""}>
            <option value="">
              {filters.naics ? `${TRENDS_INDUSTRY_YEAR_FROM} onward` : `${TRENDS_DEFAULT_YEAR_FROM} onward`}
            </option>
            {years.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Through year
          <select className="mt-1" name="to" defaultValue={filters.to ?? ""}>
            <option value="">Latest year</option>
            {years.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end gap-2">
          <button className="btn btn-primary" type="submit">
            Update charts
          </button>
          {filtered ? (
            <Link className="btn" href="/trends">
              Clear
            </Link>
          ) : null}
        </div>
      </form>

      <p className="text-sm text-[var(--ink-soft)]">
        Charts use precomputed totals for {yearFrom}–{yearTo}
        {filters.state ? ` in ${filters.state}` : ""}
        {filters.agency ? ` · ${TRENDS_SOURCE_META[filters.agency].shortLabel}` : ""}
        {filters.naics ? ` · ${naicsSectorLabel(filters.naics)}` : ""}. NRC rows are unverified
        notifications. OSHA industry views start in {TRENDS_INDUSTRY_YEAR_FROM} because NAICS is
        missing for {OSHA_NAICS_MISSING_SHARE} of inspections, almost all before 2000. Industry
        filters apply to OSHA inspections and EPA enforcement cases, which store NAICS codes.
      </p>

      <div className="kpi-grid">
        <Kpi label="Records" value={formatCount(sumField(rows, "record_count"))} />
        <Kpi
          label="Reported total cost"
          value={formatMoney(sumMoney(rows, "reported_cost_usd")) ?? "$0"}
        />
        <Kpi
          label="Penalties"
          value={formatMoney(sumMoney(rows, "penalty_usd")) ?? "$0"}
        />
        <Kpi label="Fatalities" value={formatCount(sumField(rows, "fatalities"))} />
      </div>

      <section className="card">
        <h2 className="serif text-2xl">Records by year</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          Counts are stored filings for each source. OSHA counts inspections. EPA counts civil
          enforcement cases. EPA RMP counts Risk Management Program incidents.
        </p>
        <div className="mt-4">
          <YearBarChart
            points={countPoints}
            series={countSeries}
            ariaLabel="Record counts by year and source"
          />
        </div>
        <YearTable
          caption="Record counts by year and source"
          points={countPoints}
          series={countSeries}
        />
      </section>

      {penaltySources.length > 0 ? (
        <section className="card">
          <h2 className="serif text-2xl">Penalties by year</h2>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">
            PHMSA assessed penalties, EPA assessed case penalties, and OSHA current citation
            penalties. These amounts are never added to reported incident costs.
          </p>
          <div className="mt-4">
            <YearBarChart
              points={penaltyPoints}
              series={penaltySources.map((source) => ({
                key: source,
                label: TRENDS_SOURCE_META[source].shortLabel,
                color: TRENDS_SOURCE_COLORS[source],
              }))}
              ariaLabel="Penalties by year"
              money
            />
          </div>
          {sources.includes("PHMSA") ? (
            <div className="mt-6">
              <h3 className="serif text-xl">PHMSA proposed civil penalties by year</h3>
              <div className="mt-3">
                <YearBarChart
                  points={proposedPoints}
                  series={[{ key: "PHMSA", label: "Proposed", color: TRENDS_SOURCE_COLORS.PHMSA }]}
                  ariaLabel="PHMSA proposed civil penalties by year"
                  money
                />
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {costSources.length > 0 ? (
        <section className="card">
          <h2 className="serif text-2xl">Reported total cost by year</h2>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">
            Summed incident costs from PHMSA and EPA RMP filings. Not every incident reports a cost.
            Penalties are listed separately and are not included here.
          </p>
          <div className="mt-4">
            <YearBarChart
              points={costPoints}
              series={costSources.map((source) => ({
                key: source,
                label: TRENDS_SOURCE_META[source].shortLabel,
                color: TRENDS_SOURCE_COLORS[source],
              }))}
              ariaLabel="Reported total cost by year"
              money
            />
          </div>
        </section>
      ) : null}

      {rankings.map(({ source, rows: rankRows }) => (
        <PenaltyRanking key={source} source={source} rows={rankRows} filters={filters} />
      ))}

      {!filters.agency && !filters.state && !filters.naics && !filters.from && !filters.to ? (
        <section className="card">
          <h2 className="serif text-2xl">Cross-agency link pairs</h2>
          <div className="mt-4">
            <BarList
              items={pairs.map((row) => ({
                label: row.key.replaceAll("_", " "),
                value: row.value,
              }))}
            />
          </div>
        </section>
      ) : null}
    </div>
  );
}

function PenaltyRanking({
  source,
  rows,
  filters,
}: {
  source: TrendsSource;
  rows: Awaited<ReturnType<typeof loadTrendsPenaltyRanks>>;
  filters: TrendsFilters;
}) {
  const title =
    source === "PHMSA"
      ? "Companies and operators by proposed civil penalty"
      : source === "OSHA"
        ? "OSHA establishments by current citation penalty"
        : "EPA defendants by assessed case penalty";
  return (
    <section className="card">
      <h2 className="serif text-2xl">{title}</h2>
      <p className="mt-2 text-sm text-[var(--ink-soft)]">{rankingNote(source)}</p>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--ink-soft)]">No penalties match this selection.</p>
      ) : (
        <>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <caption className="sr-only">{title}</caption>
              <thead>
                <tr className="border-b border-[var(--rule)]">
                  <th className="py-2">{source === "PHMSA" ? "Company or operator" : "Name"}</th>
                  {source === "PHMSA" ? <th>Proposed</th> : null}
                  <th>{source === "PHMSA" ? "Assessed" : "Penalties"}</th>
                  <th>Records</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.company_key} className="border-b border-[var(--rule)]">
                    <td className="py-3">
                      {row.company_slug ? (
                        <Link className="underline" href={`/companies/${row.company_slug}`}>
                          {row.company_name}
                        </Link>
                      ) : (
                        row.company_name
                      )}
                    </td>
                    {source === "PHMSA" ? (
                      <td className="mono">{formatMoney(row.proposed_penalty_usd) ?? "$0"}</td>
                    ) : null}
                    <td className="mono">{formatMoney(row.penalty_usd) ?? "$0"}</td>
                    <td className="mono">{formatCount(row.record_count)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {filters.naics && source === "PHMSA" ? (
        <p className="mt-3 text-sm text-[var(--ink-soft)]">
          PHMSA filings in this extract do not store NAICS sectors, so this ranking stays empty when
          an industry filter is applied.
        </p>
      ) : null}
    </section>
  );
}

function YearTable({
  caption,
  points,
  series,
}: {
  caption: string;
  points: { year: number; values: Record<string, number>; total: number }[];
  series: { key: string; label: string }[];
}) {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-[var(--rule)]">
            <th className="py-2">Year</th>
            {series.map((item) => (
              <th key={item.key}>{item.label}</th>
            ))}
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.year} className="border-b border-[var(--rule)]">
              <td className="py-2">{point.year}</td>
              {series.map((item) => (
                <td key={item.key} className="mono">
                  {formatCount(point.values[item.key] ?? 0)}
                </td>
              ))}
              <td className="mono">{formatCount(point.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="card">
      <p className="kicker">{label}</p>
      <p className="serif mt-1 text-2xl">{value}</p>
    </div>
  );
}

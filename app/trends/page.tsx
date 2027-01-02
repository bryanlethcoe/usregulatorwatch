import Link from "next/link";
import { Suspense } from "react";
import { BarList } from "@/components/BarList";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { AGENCY_META, type AgencyCode } from "@/lib/constants";
import { hasDatabaseUrl } from "@/lib/db";
import { formatMoney } from "@/lib/format";
import { getSiteStats } from "@/lib/queries";

export default function TrendsPage() {
  return (
    <main className="site-shell py-8">
      <p className="kicker">Precomputed site statistics</p>
      <h1 className="serif mt-2 text-4xl">Trends</h1>
      <p className="mt-3 max-w-3xl text-lg text-[var(--ink-soft)]">
        These charts use the site’s precomputed totals. Annual volume includes NRC unverified
        notifications. Reported total cost and penalties stay in separate series.{" "}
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
        <TrendsContent />
      </Suspense>
    </main>
  );
}

async function TrendsContent() {
  if (!hasDatabaseUrl()) return <div className="mt-6"><DatabaseNotice /></div>;
  const stats = await getSiteStats();
  const years = Object.entries(stats.byYear)
    .map(([year, value]) => ({ year, ...value }))
    .filter((row) => Number(row.year) >= 1990);
  const states = Object.entries(stats.byState)
    .map(([state, value]) => ({ state, ...value }))
    .sort((a, b) => b.records - a.records)
    .slice(0, 12);
  const pairs = Object.entries(stats.crossAgencySummary)
    .map(([key, value]) => ({ key, value }))
    .sort((a, b) => b.value - a.value);

  return (
    <div className="mt-6 grid gap-4">
      <section className="card">
        <h2 className="serif text-2xl">Records by agency</h2>
        <div className="mt-4">
          <BarList
            items={stats.byAgency.map((agency) => ({
              label: AGENCY_META[agency.code as AgencyCode]?.shortName ?? agency.short_name,
              value: agency.record_count,
              hint: agency.code === "NRC" ? "unverified notifications" : undefined,
            }))}
          />
        </div>
      </section>

      <section className="card">
        <h2 className="serif text-2xl">Annual volume since 1990</h2>
        <div className="mt-4">
          <BarList
            items={years.map((row) => ({
              label: row.year,
              value: row.records,
              hint: `cost ${formatMoney(row.reported_cost_usd) ?? "$0"} · penalties ${formatMoney(row.penalty_usd) ?? "$0"}`,
            }))}
          />
        </div>
      </section>

      <section className="card">
        <h2 className="serif text-2xl">Top states</h2>
        <div className="mt-4">
          <BarList
            items={states.map((row) => ({
              label: row.state,
              value: row.records,
              hint: `${row.fatalities} fatalities`,
            }))}
          />
        </div>
      </section>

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
    </div>
  );
}

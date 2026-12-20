import Link from "next/link";
import { formatCount, formatMoney } from "@/lib/format";
import type { SiteStatsBundle } from "@/lib/types";
import { verifiedRecordCount } from "@/lib/queries";

export function KpiBar({ stats }: { stats: SiteStatsBundle }) {
  const overall = stats.overall;
  if (!overall) {
    return (
      <div className="card">
        Live KPIs load from precomputed <span className="mono">site_stats</span> when the database is available.
      </div>
    );
  }

  const items = [
    { label: "Verified agency records", value: formatCount(verifiedRecordCount(stats)), href: "/" },
    {
      label: "NRC notifications",
      value: formatCount(stats.byAgency.find((a) => a.code === "NRC")?.record_count ?? 0),
      href: "/?agency=NRC",
    },
    { label: "Companies", value: formatCount(overall.total_companies), href: "/companies" },
    { label: "Cross-agency links", value: formatCount(overall.total_cross_agency_links), href: "/linked" },
    { label: "Fatalities", value: formatCount(overall.total_fatalities), href: "/?fatalities=1" },
    { label: "Injuries", value: formatCount(overall.total_injuries), href: "/?injuries=1" },
    {
      label: "Reported total cost",
      value: formatMoney(overall.total_reported_cost_usd) ?? "—",
      href: "/?cost=1",
    },
    {
      label: "Total penalties",
      value: formatMoney(overall.total_penalty_usd) ?? "—",
      href: "/?penalty=1",
    },
  ];

  return (
    <div className="kpi-grid">
      {items.map((item) => (
        <Link key={item.label} href={item.href} className="card kpi-card">
          <p className="kicker">{item.label}</p>
          <p className="serif mt-1 text-2xl">{item.value}</p>
        </Link>
      ))}
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AgencyBadge } from "@/components/AgencyBadge";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { hasDatabaseUrl } from "@/lib/db";
import { formatDate, formatMoney, hasPositiveMoney } from "@/lib/format";
import { getTimelineById, getTimelineItems } from "@/lib/timeline-queries";
import { overallStatusLabel, overallStatusNote } from "@/lib/timeline-status";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return { title: `Timeline ${decodeURIComponent(id)}` };
}

export default function TimelinePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="site-shell py-8">
      <Suspense fallback={<div className="card">Loading timeline…</div>}>
        <TimelineContent params={params} />
      </Suspense>
    </main>
  );
}

async function TimelineContent({ params }: { params: Promise<{ id: string }> }) {
  if (!hasDatabaseUrl()) return <DatabaseNotice />;
  const { id } = await params;
  const decoded = decodeURIComponent(id);
  const timeline = await getTimelineById(decoded);
  if (!timeline) notFound();
  const items = await getTimelineItems(decoded);

  return (
    <article>
      <p className="crumbs text-sm">
        <Link href="/timelines" className="underline">
          Timelines
        </Link>
        {" / "}
        <span className="mono">{timeline.id}</span>
      </p>
      <p className="kicker mt-4">Incident-to-enforcement timeline</p>
      <h1 className="serif mt-2 text-4xl leading-tight">{timeline.title}</h1>
      <p className="mt-2 text-[var(--ink-soft)]">
        {timeline.operator_name || "Operator not named"}
        {" · "}
        {[timeline.city, timeline.state].filter(Boolean).join(", ") || "Location not reported"}
      </p>
      <p className="mt-3">
        <span className="pill" style={{ background: timeline.overall_status === "open" ? "#f3e4d4" : "#e7efe4" }}>
          {overallStatusLabel(timeline.overall_status)}
        </span>
      </p>
      <p className="mt-3 max-w-3xl text-[var(--ink-soft)]">{overallStatusNote(timeline.overall_status)}</p>

      <div className="mt-6 grid gap-3 md:grid-cols-2">
        <div className="card">
          <p className="kicker">Reported total cost</p>
          <p className="serif mt-1 text-2xl">
            {hasPositiveMoney(timeline.reported_total_cost_usd)
              ? formatMoney(timeline.reported_total_cost_usd)
              : "Not reported"}
          </p>
        </div>
        <div className="card">
          <p className="kicker">Penalties</p>
          <p className="serif mt-1 text-2xl">
            {hasPositiveMoney(timeline.penalty_usd) ? formatMoney(timeline.penalty_usd) : "Not reported"}
          </p>
        </div>
      </div>
      <p className="mt-3 text-sm text-[var(--ink-soft)]">
        Reported incident costs and penalties stay separate. They are not added together, and no ratio is
        drawn between them.
      </p>

      <ol className="mt-8 space-y-4">
        {items.map((item) => (
          <li key={item.item_key} className="card">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="mono text-[var(--ink-soft)]">{formatDate(item.sort_date)}</span>
              {item.agency === "OSHA" || item.agency === "EPA" ? (
                <span className="pill">{item.agency}</span>
              ) : (
                <AgencyBadge agency={item.agency} />
              )}
              <span className="pill" style={{ background: "#efe8db" }}>
                {item.item_type.replaceAll("_", " ")}
              </span>
              <span className="pill" style={{ background: item.item_open ? "#f3e4d4" : "#e7efe4" }}>
                {item.status || (item.item_open ? "Open" : "Closed")}
              </span>
            </div>
            <h2 className="serif mt-2 text-xl leading-snug">
              <Link className="hover:underline" href={item.href}>
                {item.title}
              </Link>
            </h2>
            <p className="mt-2 text-sm text-[var(--ink-soft)]">{item.match_label}</p>
            {hasPositiveMoney(item.reported_cost_usd) ? (
              <p className="mt-2 text-sm">Reported cost {formatMoney(item.reported_cost_usd)}</p>
            ) : null}
            {hasPositiveMoney(item.penalty_usd) ? (
              <p className="mt-1 text-sm">Penalty {formatMoney(item.penalty_usd)}</p>
            ) : null}
          </li>
        ))}
      </ol>

      <p className="mt-8">
        <Link className="btn" href="/timelines">
          Back to timeline search
        </Link>
      </p>
    </article>
  );
}

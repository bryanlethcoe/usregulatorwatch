import Link from "next/link";
import { AgencyBadge } from "@/components/AgencyBadge";
import { formatDate, hasPositiveMoney, separateCostAndPenalty, snippet } from "@/lib/format";
import { companyOrFacility, formatLocation } from "@/lib/location";
import { phmsaWatchRecordUrl } from "@/lib/phmsa";
import type { RecordRow } from "@/lib/types";

function harmLabel(record: RecordRow): string | null {
  const bits: string[] = [];
  if (record.fatalities && record.fatalities > 0) {
    bits.push(`${record.fatalities} ${record.fatalities === 1 ? "fatality" : "fatalities"}`);
  } else if (record.metadata?.has_fatality === true) {
    bits.push("Fatality reported");
  }
  if (record.injuries && record.injuries > 0) {
    bits.push(`${record.injuries} ${record.injuries === 1 ? "injury" : "injuries"}`);
  } else if (record.metadata?.has_serious_injury === true) {
    bits.push("Serious injury reported");
  }
  return bits.length ? bits.join(" · ") : null;
}

export function RecordCard({ record }: { record: RecordRow }) {
  const money = separateCostAndPenalty(record);
  const harm = harmLabel(record);
  const phmsaWatchUrl = phmsaWatchRecordUrl(record);

  return (
    <article className="card">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <AgencyBadge agency={record.agency} />
        <span className="pill" style={{ background: "#efe8db", color: "#4d453b" }}>
          {record.record_type}
        </span>
        <span className="mono text-[var(--ink-soft)]">{formatDate(record.event_date)}</span>
        {record.agency === "NRC" ? (
          <span className="text-xs uppercase tracking-wide text-[var(--ink-soft)]">
            Unverified initial notification
          </span>
        ) : null}
      </div>
      <h2 className="serif mt-2 text-xl leading-snug">
        <Link href={`/records/${record.id}`} className="hover:underline">
          {record.title}
        </Link>
      </h2>
      <p className="mt-1 text-sm text-[var(--ink-soft)]">
        {record.company_slug ? (
          <Link href={`/companies/${record.company_slug}`} className="underline">
            {companyOrFacility(record)}
          </Link>
        ) : (
          companyOrFacility(record)
        )}
        {" · "}
        {formatLocation(record)}
      </p>
      {snippet(record.summary) ? (
        <p className="mt-2 text-[0.98rem] leading-6">{snippet(record.summary)}</p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        {harm ? <span className="pill" style={{ background: "#f6e4e0" }}>{harm}</span> : null}
        {hasPositiveMoney(record.reported_cost_usd) ? (
          <span className="pill" style={{ background: "#efe8db" }}>
            Estimated property damage {money.reportedCostLabel}
          </span>
        ) : null}
        {hasPositiveMoney(record.penalty_usd) ? (
          <span className="pill" style={{ background: "#efe8db" }}>
            Penalty {money.penaltyLabel}
          </span>
        ) : null}
        {record.linked_agency_count && record.linked_agency_count > 1 ? (
          <span className="pill" style={{ background: "#e7efe4" }}>
            Linked across {record.linked_agency_count} agencies
          </span>
        ) : null}
        {phmsaWatchUrl ? (
          <a className="underline" href={phmsaWatchUrl} target="_blank" rel="noopener noreferrer">
            PHMSA Watch filing
          </a>
        ) : null}
      </div>
    </article>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AgencyBadge } from "@/components/AgencyBadge";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { NtsbDocketSection } from "@/components/NtsbDocketSection";
import { ParentBadge } from "@/components/ParentBadge";
import { hasDatabaseUrl } from "@/lib/db";
import { getNtsbDocketFeed } from "@/lib/dockets";
import { firstParam, parseQuery } from "@/lib/filters";
import {
  formatDate,
  hasPositiveMoney,
  separateCostAndPenalty,
} from "@/lib/format";
import { companyOrFacility, formatLocation } from "@/lib/location";
import { ntsbNumberFromRecord, rewriteNtsbDocketUrl } from "@/lib/ntsb";
import { parsePage } from "@/lib/pagination";
import { phmsaWatchRecordUrl } from "@/lib/phmsa";
import { redactNarrative } from "@/lib/redact";
import { getParentBadgeForRecord } from "@/lib/phase2-queries";
import { getRecordById, getRelatedLinks } from "@/lib/queries";
import { timelineHref } from "@/lib/timeline-links";
import { getTimelineIdForMember } from "@/lib/timeline-queries";
import { formatSourceDate } from "@/lib/source-dates";
import { sourceLinkLabel } from "@/lib/source-link";

export default function RecordPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="site-shell py-8">
      <Suspense fallback={<div className="card">Loading record…</div>}>
        <RecordContent params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function RecordContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  if (!hasDatabaseUrl()) return <DatabaseNotice />;
  const record = await getRecordById(id);
  if (!record) notFound();
  const ntsbNumber = record.agency === "NTSB" ? ntsbNumberFromRecord(record) : null;
  const docketCategory = firstParam(query.docket_category)?.trim() || undefined;
  const docketQuery = parseQuery(query.docket_q);
  const [related, docketFeed, parentLink, timelineId] = await Promise.all([
    getRelatedLinks(record.id),
    record.agency === "NTSB" && ntsbNumber
      ? getNtsbDocketFeed({
          recordId: record.id,
          ntsbNumber,
          category: docketCategory,
          q: docketQuery,
          page: parsePage(query.docket_page),
        })
      : Promise.resolve(null),
    getParentBadgeForRecord({ id: record.id, agency: record.agency }),
    getTimelineIdForMember(record.id),
  ]);
  const money = separateCostAndPenalty(record);
  const metadataEntries = curatedMetadata(record.metadata, record);
  const phmsaWatchUrl = phmsaWatchRecordUrl(record);
  const summary = redactNarrative(record.summary, {
    olympiaNrc: record.source_id === "1481390" || record.source_id === "1481200",
  });

  return (
    <article>
      <p className="kicker">Record {record.source_id}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <AgencyBadge agency={record.agency} />
        <span className="pill" style={{ background: "#efe8db" }}>
          {record.record_type}
        </span>
        {record.agency === "NRC" ? (
          <span className="text-sm text-[var(--ink-soft)]">Unverified initial notification</span>
        ) : null}
      </div>
      <h1 className="serif mt-3 text-4xl leading-tight">{record.title}</h1>
      <p className="mt-2 text-[var(--ink-soft)]">
        {record.company_slug ? (
          <Link className="underline" href={`/companies/${record.company_slug}`}>
            {companyOrFacility(record)}
          </Link>
        ) : (
          companyOrFacility(record)
        )}
        {" · "}
        {formatLocation(record)}
        {" · "}
        <span className="mono">{formatDate(record.event_date)}</span>
        {record.agency === "CSB" && typeof record.metadata?.report_release_date === "string" ? (
          <>
            {" · "}
            <span className="mono">
              Report released {formatSourceDate(record.metadata.report_release_date)}
            </span>
          </>
        ) : null}
      </p>
      {parentLink ? <ParentBadge link={parentLink} /> : null}

      {timelineId ? (
        <p className="mt-4">
          <Link className="btn btn-primary" href={timelineHref(timelineId)}>
            Open incident-to-enforcement timeline
          </Link>
        </p>
      ) : null}

      {phmsaWatchUrl ? (
        <p className="mt-4">
          <a
            className="btn btn-primary"
            href={phmsaWatchUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            View full filing on PHMSA Watch
          </a>
        </p>
      ) : null}

      <div className="mt-6 grid gap-3 md:grid-cols-2">
        <div className="card">
          <p className="kicker">Estimated property damage</p>
          <p className="serif mt-1 text-2xl">
            {hasPositiveMoney(record.reported_cost_usd) ? money.reportedCostLabel : "Not reported"}
          </p>
        </div>
        <div className="card">
          <p className="kicker">Penalty</p>
          <p className="serif mt-1 text-2xl">
            {hasPositiveMoney(record.penalty_usd) ? money.penaltyLabel : "Not reported"}
          </p>
        </div>
      </div>

      {summary ? <p className="mt-6 text-lg leading-8">{summary}</p> : null}

      {record.agency === "CSB" && record.record_type === "incident" ? (
        <p className="mt-4 text-sm text-[var(--ink-soft)]">
          CSB Accidental Release Reporting Rule events use checkmarks for fatality, serious injury, and
          substantial property damage. Numeric fatality and injury counts are stored only when the source
          provided them.
        </p>
      ) : null}
      {record.agency === "BSEE" ? (
        <p className="mt-4 text-sm text-[var(--ink-soft)]">
          BSEE records describe activity in federal Outer Continental Shelf waters. Many rows have no
          USPS state because the location is offshore.
        </p>
      ) : null}
      {record.agency === "EPA_RMP" ? (
        <p className="mt-4 text-sm text-[var(--ink-soft)]">
          EPA RMP accident history is compiled by the Data Liberation Project and licensed under CC BY-SA 4.0.
        </p>
      ) : null}

      <dl className="card mt-6 grid gap-3 md:grid-cols-2">
        <Detail label="Agency source ID" value={record.source_id} mono />
        <Detail label="Status" value={record.status} />
        <Detail label="Facility" value={record.facility_name} />
        <Detail label="EPA FRS ID" value={record.epa_frs_id} mono />
        <Detail
          label="Fatalities"
          value={
            record.fatalities !== null
              ? String(record.fatalities)
              : record.metadata?.has_fatality === true
                ? "Reported (checkmark)"
                : record.metadata?.has_fatality === false
                  ? "Not indicated"
                  : null
          }
        />
        <Detail
          label="Injuries"
          value={
            record.injuries !== null
              ? String(record.injuries)
              : record.metadata?.has_serious_injury === true
                ? "Serious injury reported (checkmark)"
                : record.metadata?.has_serious_injury === false
                  ? "Not indicated"
                  : null
          }
        />
        {metadataEntries.map(([label, value]) => (
          <Detail key={label} label={label} value={value} />
        ))}
      </dl>

      <div className="mt-6 flex flex-wrap gap-3">
        {record.source_url ? (
          <a className="btn" href={record.source_url} target="_blank" rel="noopener noreferrer">
            {sourceLinkLabel(record)}
          </a>
        ) : null}
        {record.agency === "CSB" && typeof record.metadata?.report_pdf_url === "string" ? (
          <a
            className="btn"
            href={record.metadata.report_pdf_url}
            target="_blank"
            rel="noopener noreferrer"
          >
            CSB report
          </a>
        ) : record.pdf_url ? (
          <a className="btn" href={record.pdf_url} target="_blank" rel="noopener noreferrer">
            PDF filing
          </a>
        ) : null}
        {record.company_slug ? (
          <Link className="btn" href={`/companies/${record.company_slug}`}>
            Company profile
          </Link>
        ) : null}
      </div>

      {record.agency === "NTSB" && ntsbNumber && docketFeed ? (
        <NtsbDocketSection
          recordId={record.id}
          ntsbNumber={ntsbNumber}
          storedDocketUrl={
            typeof record.metadata?.docket_url === "string" ? record.metadata.docket_url : null
          }
          feed={docketFeed}
          category={docketCategory}
          q={docketQuery}
        />
      ) : null}

      <section className="mt-10">
        <h2 className="serif text-3xl">Related Records Across Agencies</h2>
        <p className="mt-2 text-[var(--ink-soft)]">
          Matches use date proximity, location, and shared operator tokens. Same-source merges are excluded.
        </p>
        <div className="mt-4 space-y-3">
          {related.length === 0 ? (
            <div className="card">No cross-agency matches are stored for this record.</div>
          ) : (
            related.map((link) => {
              const other = link.record_a_id === record.id ? link.record_b : link.record_a;
              return (
                <div key={link.id} className="card">
                  <div className="flex flex-wrap items-center gap-2">
                    <AgencyBadge agency={other.agency} />
                    <span className="pill" style={{ background: link.confidence === "high" ? "#e7efe4" : "#f3e4d4" }}>
                      {link.confidence} confidence
                    </span>
                    <span className="mono text-sm text-[var(--ink-soft)]">
                      {link.date_diff_days} day{link.date_diff_days === 1 ? "" : "s"} apart
                    </span>
                  </div>
                  <h3 className="serif mt-2 text-xl">
                    <Link className="hover:underline" href={`/records/${other.id}`}>
                      {other.title}
                    </Link>
                  </h3>
                  <p className="mt-2 text-sm leading-6">{link.match_reason}</p>
                </div>
              );
            })
          )}
        </div>
      </section>
    </article>
  );
}

function Detail({
  label,
  value,
  mono,
}: {
  label: string;
  value: string | null | undefined;
  mono?: boolean;
}) {
  if (!value) return null;
  return (
    <div>
      <dt className="kicker">{label}</dt>
      <dd className={mono ? "mono mt-1" : "mt-1"}>
        {/^https?:\/\//i.test(value) ? (
          <a className="underline break-all" href={value} target="_blank" rel="noopener noreferrer">
            {value}
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}

const HIDDEN_METADATA = new Set([
  "dataset",
  "latitude",
  "longitude",
  "has_fatality",
  "has_serious_injury",
  "has_substantial_property_damage",
  "report_pdf_url",
  "report_release_date",
  "incident_date",
  "operator_name",
  "documents",
]);

function curatedMetadata(
  metadata: Record<string, unknown>,
  record: { agency: string; source_id: string },
): [string, string][] {
  return Object.entries(metadata)
    .filter(([key, value]) => !HIDDEN_METADATA.has(key) && value !== null && value !== "")
    .slice(0, 16)
    .map(([key, value]) => {
      const rendered = Array.isArray(value) ? value.join(", ") : String(value);
      if (key === "docket_url" && record.agency === "NTSB") {
        return [key.replaceAll("_", " "), rewriteNtsbDocketUrl(rendered, record.source_id) ?? rendered];
      }
      return [key.replaceAll("_", " "), rendered];
    });
}

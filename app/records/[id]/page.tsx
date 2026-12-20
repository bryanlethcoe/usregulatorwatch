import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AgencyBadge } from "@/components/AgencyBadge";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { hasDatabaseUrl } from "@/lib/db";
import {
  formatDate,
  hasPositiveMoney,
  separateCostAndPenalty,
} from "@/lib/format";
import { companyOrFacility, formatLocation } from "@/lib/location";
import { getRecordById, getRelatedLinks } from "@/lib/queries";

export default function RecordPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <main className="site-shell py-8">
      <Suspense fallback={<div className="card">Loading record…</div>}>
        <RecordContent params={params} />
      </Suspense>
    </main>
  );
}

async function RecordContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!hasDatabaseUrl()) return <DatabaseNotice />;
  const record = await getRecordById(id);
  if (!record) notFound();
  const related = await getRelatedLinks(record.id);
  const money = separateCostAndPenalty(record);
  const metadataEntries = curatedMetadata(record.metadata);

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
      </p>

      {record.phmsawatch_url ? (
        <p className="mt-4">
          <a className="btn btn-primary" href={record.phmsawatch_url} rel="noreferrer">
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

      {record.summary ? <p className="mt-6 text-lg leading-8">{record.summary}</p> : null}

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
          <a className="btn" href={record.source_url} rel="noreferrer">
            Official source
          </a>
        ) : null}
        {record.pdf_url ? (
          <a className="btn" href={record.pdf_url} rel="noreferrer">
            PDF filing
          </a>
        ) : null}
        {record.company_slug ? (
          <Link className="btn" href={`/companies/${record.company_slug}`}>
            Company profile
          </Link>
        ) : null}
      </div>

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
      <dd className={mono ? "mono mt-1" : "mt-1"}>{value}</dd>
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
]);

function curatedMetadata(metadata: Record<string, unknown>): [string, string][] {
  return Object.entries(metadata)
    .filter(([key, value]) => !HIDDEN_METADATA.has(key) && value !== null && value !== "")
    .slice(0, 16)
    .map(([key, value]) => [
      key.replaceAll("_", " "),
      Array.isArray(value) ? value.join(", ") : String(value),
    ]);
}

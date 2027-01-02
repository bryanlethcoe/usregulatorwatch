import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { QueryTimeoutNotice } from "@/components/QueryTimeoutNotice";
import { hasDatabaseUrl, runWithTimeout } from "@/lib/db";
import {
  OSHA_INSPECTION_SCOPES,
  OSHA_INSPECTION_TYPES,
  OSHA_SAFETY_HEALTH,
  OSHA_VIOLATION_TYPES,
  labelFromMap,
} from "@/lib/osha-codes";
import { formatStoredPenalty, isOshaContested, isOshaDeleted } from "@/lib/osha-outcomes";
import {
  getOshaInspection,
  getOshaInspectionAccidents,
  getOshaViolations,
} from "@/lib/phase2-queries";
import { formatSourceDate } from "@/lib/source-dates";

export default function OshaInspectionPage({
  params,
}: {
  params: Promise<{ activity_nr: string }>;
}) {
  return (
    <main className="site-shell py-8">
      <Suspense fallback={<div className="card">Loading OSHA inspection…</div>}>
        <InspectionContent params={params} />
      </Suspense>
    </main>
  );
}

async function InspectionContent({
  params,
}: {
  params: Promise<{ activity_nr: string }>;
}) {
  if (!hasDatabaseUrl()) return <DatabaseNotice />;
  const { activity_nr } = await params;
  if (!/^\d{3,12}$/.test(activity_nr)) notFound();

  const loaded = await runWithTimeout(async () => {
    const inspection = await getOshaInspection(activity_nr);
    if (!inspection) return null;
    const [violations, accidents] = await Promise.all([
      getOshaViolations(activity_nr),
      getOshaInspectionAccidents(activity_nr),
    ]);
    return { inspection, violations, accidents };
  });
  if (!loaded.ok) return <QueryTimeoutNotice />;
  if (!loaded.value) notFound();
  const { inspection, violations, accidents } = loaded.value;

  return (
      <article>
        <p className="kicker">OSHA inspection {inspection.activity_nr}</p>
        <h1 className="serif mt-2 text-4xl">{inspection.estab_name || "Establishment not named"}</h1>
        <p className="mt-2 text-[var(--ink-soft)]">
          {[inspection.site_address, inspection.site_city, inspection.site_state, inspection.site_zip]
            .filter(Boolean)
            .join(", ")}
        </p>

        <dl className="card mt-6 grid gap-3 md:grid-cols-2">
          <Detail label="Opened" value={formatSourceDate(inspection.open_date)} />
          <Detail label="Closed" value={formatSourceDate(inspection.close_case_date)} />
          <Detail label="NAICS" value={inspection.naics_code} mono />
          <Detail label="SIC" value={inspection.sic_code} mono />
          <Detail label="Inspection type" value={labelFromMap(OSHA_INSPECTION_TYPES, inspection.insp_type)} />
          <Detail label="Scope" value={labelFromMap(OSHA_INSPECTION_SCOPES, inspection.insp_scope)} />
          <Detail label="Safety or health" value={labelFromMap(OSHA_SAFETY_HEALTH, inspection.safety_hlth)} />
          <Detail label="Employees on site" value={inspection.nr_in_estab} />
        </dl>

        <section className="mt-8">
          <h2 className="serif text-3xl">Cited violations</h2>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">
            Current and initial penalties are OSHA citation amounts. They are not combined with any
            property or incident damage.
          </p>
          <div className="mt-4 space-y-3">
            {violations.length === 0 ? (
              <div className="card">No citations are stored for this inspection.</div>
            ) : (
              violations.map((violation) => {
                const deleted = isOshaDeleted(violation.delete_flag);
                const contested = isOshaContested(violation.contest_date);
                return (
                  <article key={`${violation.activity_nr}-${violation.citation_id}`} className="card">
                    <p className="kicker">Citation {violation.citation_id}</p>
                    <h3 className="serif mt-1 text-xl">{violation.standard || "Standard not listed"}</h3>
                    {deleted || contested ? (
                      <p className="mt-2 flex flex-wrap gap-2">
                        {deleted ? <span className="pill pill-deleted">Deleted by OSHA</span> : null}
                        {contested ? <span className="pill pill-contested">Contested</span> : null}
                      </p>
                    ) : null}
                    <p className="mt-2 text-sm text-[var(--ink-soft)]">
                      {labelFromMap(OSHA_VIOLATION_TYPES, violation.viol_type) || "Type not listed"}
                      {violation.issuance_date ? ` · issued ${formatSourceDate(violation.issuance_date)}` : ""}
                      {violation.abate_complete ? ` · abatement ${violation.abate_complete}` : ""}
                    </p>
                    <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                      <div>
                        <dt className="kicker">Initial penalty</dt>
                        <dd className="mt-1">{formatStoredPenalty(violation.initial_penalty)}</dd>
                      </div>
                      <div>
                        <dt className="kicker">Current penalty</dt>
                        <dd className="mt-1">{formatStoredPenalty(violation.current_penalty)}</dd>
                      </div>
                    </dl>
                  </article>
                );
              })
            )}
          </div>
        </section>

        <section className="mt-8">
          <h2 className="serif text-3xl">Accident and injury details</h2>
          <div className="mt-4 space-y-3">
            {accidents.injuries.length === 0 &&
            accidents.accidents.length === 0 &&
            accidents.severe.length === 0 ? (
              <div className="card">No linked accident or severe-injury rows are stored for this inspection.</div>
            ) : null}
            {accidents.accidents.map((accident) => (
              <article key={accident.summary_nr} className="card">
                <p className="kicker">Accident {accident.summary_nr}</p>
                <h3 className="serif mt-1 text-xl">{accident.event_desc || "Accident investigation"}</h3>
                <p className="mt-2 text-sm text-[var(--ink-soft)]">{formatSourceDate(accident.event_date)}</p>
                {accident.abstract_text ? <p className="mt-2 leading-7">{accident.abstract_text}</p> : null}
              </article>
            ))}
            {accidents.abstracts.map((abstract) => (
              <article key={`${abstract.summary_nr}-${abstract.line_nr}`} className="card">
                <p className="kicker">
                  Abstract {abstract.summary_nr}
                  {abstract.line_nr ? ` · line ${abstract.line_nr}` : ""}
                </p>
                <p className="mt-2 leading-7">{abstract.abstract_text}</p>
              </article>
            ))}
            {accidents.injuries.map((injury, index) => (
              <article key={`${injury.summary_nr}-${index}`} className="card">
                <p className="kicker">Injury on accident {injury.summary_nr}</p>
                <p className="mt-2 text-sm">
                  Degree {injury.degree_of_inj || "not listed"} · nature {injury.nature_of_inj || "not listed"} ·
                  body part {injury.part_of_body || "not listed"} · event {injury.event_type || "not listed"}
                </p>
              </article>
            ))}
            {accidents.severe.map((report) => (
              <article key={report.id} className="card">
                <p className="kicker">Severe injury report</p>
                <h3 className="serif mt-1 text-xl">{report.employer || "Employer not named"}</h3>
                <p className="mt-2 text-sm text-[var(--ink-soft)]">{formatSourceDate(report.event_date)}</p>
                {report.final_narrative ? <p className="mt-2 leading-7">{report.final_narrative}</p> : null}
              </article>
            ))}
          </div>
        </section>

        <p className="mt-8">
          <Link className="btn" href="/osha">
            Back to OSHA explorer
          </Link>
        </p>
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
  if (!value || value === "Date unknown") return null;
  return (
    <div>
      <dt className="kicker">{label}</dt>
      <dd className={mono ? "mono mt-1" : "mt-1"}>{value}</dd>
    </div>
  );
}

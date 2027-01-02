import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { hasDatabaseUrl, queryTimed, queryTimedOne } from "@/lib/db";
import { formatMoney, hasPositiveMoney } from "@/lib/format";
import { redactNarrative } from "@/lib/redact";
import { formatSourceDate } from "@/lib/source-dates";
import { tableExists } from "@/lib/tables";
import { timelineHref } from "@/lib/timeline-links";
import { getTimelineIdForMember } from "@/lib/timeline-queries";

export default function OshaAccidentPage({
  params,
}: {
  params: Promise<{ summary_nr: string }>;
}) {
  return (
    <main className="site-shell py-8">
      <Suspense fallback={<div className="card">Loading OSHA accident…</div>}>
        <AccidentContent params={params} />
      </Suspense>
    </main>
  );
}

async function AccidentContent({ params }: { params: Promise<{ summary_nr: string }> }) {
  if (!hasDatabaseUrl()) return <DatabaseNotice />;
  const { summary_nr } = await params;
  if (!/^\d{3,15}$/.test(summary_nr)) notFound();
  if (!(await tableExists("osha_accidents"))) notFound();

  const accident = await queryTimedOne<{
    summary_nr: string;
    event_date: string | null;
    event_desc: string | null;
    fatality: string | null;
    abstract_text: string | null;
  }>(
    `
    SELECT summary_nr, event_date::text AS event_date, event_desc, fatality, abstract_text
    FROM osha_accidents
    WHERE summary_nr = $1
    `,
    [summary_nr],
  );
  if (!accident) notFound();

  const inspections = (await tableExists("osha_accident_injuries"))
    ? await queryTimed<{ activity_nr: string; estab_name: string | null; site_city: string | null; site_state: string | null }>(
        `
        SELECT DISTINCT i.activity_nr, i.estab_name, i.site_city, i.site_state
        FROM osha_accident_injuries j
        JOIN osha_inspections i ON i.activity_nr = j.rel_insp_nr
        WHERE j.summary_nr = $1
        `,
        [summary_nr],
      )
    : [];
  const citations =
    inspections.length > 0
      ? await queryTimed<{
          activity_nr: string;
          citation_id: string | null;
          standard: string | null;
          current_penalty: string | null;
        }>(
          `
          SELECT activity_nr, citation_id, standard, current_penalty::text AS current_penalty
          FROM osha_violations
          WHERE activity_nr = ANY($1::text[])
          ORDER BY activity_nr, citation_id
          LIMIT 200
          `,
          [inspections.map((row) => row.activity_nr)],
        )
      : [];
  const timelineId = await getTimelineIdForMember(`osha-accident-${summary_nr}`);
  const narrative = redactNarrative(accident.abstract_text);

  return (
    <article>
      <p className="kicker">OSHA accident {accident.summary_nr}</p>
      <h1 className="serif mt-2 text-4xl">{accident.event_desc || "Accident investigation"}</h1>
      <p className="mt-2 text-[var(--ink-soft)]">{formatSourceDate(accident.event_date)}</p>
      {narrative ? <p className="mt-6 text-lg leading-8">{narrative}</p> : null}

      {timelineId ? (
        <p className="mt-4">
          <Link className="btn btn-primary" href={timelineHref(timelineId)}>
            Open incident-to-enforcement timeline
          </Link>
        </p>
      ) : null}

      <section className="mt-8">
        <h2 className="serif text-3xl">Linked inspection</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          The inspection number is stored on the OSHA accident injury row.
        </p>
        <div className="mt-4 space-y-3">
          {inspections.length === 0 ? (
            <div className="card">No matching inspection is stored for this accident.</div>
          ) : (
            inspections.map((inspection) => (
              <article key={inspection.activity_nr} className="card">
                <p className="kicker">Inspection {inspection.activity_nr}</p>
                <h3 className="serif mt-1 text-xl">
                  <Link className="hover:underline" href={`/osha/inspections/${inspection.activity_nr}`}>
                    {inspection.estab_name || "Establishment not named"}
                  </Link>
                </h3>
                <p className="mt-2 text-sm text-[var(--ink-soft)]">
                  {[inspection.site_city, inspection.site_state].filter(Boolean).join(", ")}
                </p>
              </article>
            ))
          )}
        </div>
      </section>

      <section className="mt-8">
        <h2 className="serif text-3xl">Citations</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          Citation penalties are OSHA amounts. They are not combined with any incident cost.
        </p>
        <div className="mt-4 space-y-3">
          {citations.length === 0 ? (
            <div className="card">No citations are stored for the linked inspection.</div>
          ) : (
            citations.map((citation) => (
              <article key={`${citation.activity_nr}-${citation.citation_id}`} className="card">
                <p className="kicker">Citation {citation.citation_id}</p>
                <h3 className="serif mt-1 text-xl">{citation.standard || "Standard not listed"}</h3>
                <p className="mt-2 text-sm">
                  Current penalty{" "}
                  {hasPositiveMoney(citation.current_penalty)
                    ? formatMoney(citation.current_penalty)
                    : "Not reported"}
                </p>
                <p className="mt-2">
                  <Link className="underline" href={`/osha/inspections/${citation.activity_nr}`}>
                    Inspection {citation.activity_nr}
                  </Link>
                </p>
              </article>
            ))
          )}
        </div>
      </section>
    </article>
  );
}

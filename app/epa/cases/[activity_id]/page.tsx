import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { QueryTimeoutNotice } from "@/components/QueryTimeoutNotice";
import { hasDatabaseUrl, runWithTimeout } from "@/lib/db";
import {
  echoCaseReportUrl,
  outcomeLabel,
  redactCaseTitle,
  redactPublicName,
  statuteLabel,
} from "@/lib/epa-outcomes";
import { getEpaCaseDetail } from "@/lib/epa-outcomes-queries";
import { formatMoney, hasPositiveMoney } from "@/lib/format";
import { formatSourceDate } from "@/lib/source-dates";

export const metadata: Metadata = {
  title: "EPA enforcement case",
};

export default function EpaCasePage({
  params,
}: {
  params: Promise<{ activity_id: string }>;
}) {
  return (
    <main className="site-shell py-8">
      <Suspense fallback={<div className="card">Loading EPA case…</div>}>
        <CaseContent params={params} />
      </Suspense>
    </main>
  );
}

async function CaseContent({
  params,
}: {
  params: Promise<{ activity_id: string }>;
}) {
  if (!hasDatabaseUrl()) return <DatabaseNotice />;
  const { activity_id } = await params;
  if (!/^\d{3,20}$/.test(activity_id)) notFound();

  const loaded = await runWithTimeout(() => getEpaCaseDetail(activity_id));
  if (!loaded.ok) return <QueryTimeoutNotice />;
  if (!loaded.value) notFound();
  const detail = loaded.value;
  const echoUrl = echoCaseReportUrl(detail.case_number);
  const defendants = detail.defendants.map((name) => redactPublicName(name)).filter(Boolean);

  return (
    <article>
      <p className="kicker">EPA case {detail.case_number || detail.activity_id}</p>
      <h1 className="serif mt-2 text-4xl">{redactCaseTitle(detail.case_name, detail.defendants)}</h1>
      <p className="mt-2 text-[var(--ink-soft)]">
        {detail.region_code ? `Region ${detail.region_code}` : "Region not listed"}
        {detail.fiscal_year ? ` · FY ${detail.fiscal_year}` : ""}
        {detail.activity_status_desc ? ` · ${detail.activity_status_desc}` : ""}
        {detail.activity_status_date ? ` · ${formatSourceDate(detail.activity_status_date)}` : ""}
      </p>

      <div className="kpi-grid mt-6">
        <div className="card">
          <p className="kicker">Outcome</p>
          <p className="serif mt-1 text-2xl">{outcomeLabel(detail.enf_outcome_desc)}</p>
        </div>
        <div className="card">
          <p className="kicker">Federal penalty assessed</p>
          <p className="serif mt-1 text-2xl">
            {hasPositiveMoney(detail.federal_penalty) ? formatMoney(detail.federal_penalty) : "Not reported"}
          </p>
        </div>
        <div className="card">
          <p className="kicker">Case assessed total</p>
          <p className="serif mt-1 text-2xl">
            {hasPositiveMoney(detail.total_penalty_assessed_amt)
              ? formatMoney(detail.total_penalty_assessed_amt)
              : "Not reported"}
          </p>
        </div>
        <div className="card">
          <p className="kicker">Penalty collected</p>
          <p className="serif mt-1 text-2xl">
            {hasPositiveMoney(detail.penalty_collected) ? formatMoney(detail.penalty_collected) : "Not reported"}
          </p>
        </div>
      </div>

      <p className="mt-4 text-sm text-[var(--ink-soft)]">
        Assessed and collected amounts are stored separately. Proposed penalty amounts are not stored
        in the loaded ICIS tables. These figures are not added to incident costs.
      </p>

      <dl className="card mt-6 grid gap-3 md:grid-cols-2">
        <Detail label="Activity ID" value={detail.activity_id} mono />
        <Detail label="DOJ docket" value={detail.doj_docket_nmbr} mono />
        <Detail label="Lead" value={detail.lead} />
        <Detail label="Case status date" value={detail.case_status_date ? formatSourceDate(detail.case_status_date) : null} />
        <Detail
          label="Cost recovery awarded"
          value={hasPositiveMoney(detail.total_cost_recovery_amt) ? formatMoney(detail.total_cost_recovery_amt) : null}
        />
        <Detail
          label="Compliance action cost"
          value={hasPositiveMoney(detail.total_comp_action_amt) ? formatMoney(detail.total_comp_action_amt) : null}
        />
      </dl>

      <p className="mt-4 flex flex-wrap gap-3 text-sm">
        {echoUrl ? (
          <a className="btn" href={echoUrl} target="_blank" rel="noopener noreferrer">
            ECHO case report
          </a>
        ) : null}
        {detail.doj_docket_nmbr ? (
          <Link className="btn" href="/epa/doj-cases">
            DOJ-referred cases
          </Link>
        ) : null}
        <Link className="btn" href="/epa/outcomes">
          EPA case outcomes
        </Link>
      </p>

      <section className="mt-8">
        <h2 className="serif text-3xl">Defendants and facilities</h2>
        <div className="mt-4 space-y-2">
          {defendants.length === 0 ? (
            <div className="card">No defendant name is stored for this case.</div>
          ) : (
            defendants.map((name) => (
              <div key={name} className="card">
                {name}
              </div>
            ))
          )}
          {detail.facilities.map((facility, index) => (
            <div key={`${facility.registry_id}-${index}`} className="card">
              <p className="kicker">Facility</p>
              <p className="mt-1">
                {facility.registry_id ? (
                  <Link className="underline" href={`/epa/facilities/${facility.registry_id}`}>
                    {redactPublicName(facility.facility_name) || facility.registry_id}
                  </Link>
                ) : (
                  redactPublicName(facility.facility_name) || "Facility not named"
                )}
              </p>
              <p className="mt-1 text-sm text-[var(--ink-soft)]">
                {[facility.city, facility.state_code].filter(Boolean).join(", ")}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-8">
        <h2 className="serif text-3xl">Statutes and programs</h2>
        <p className="mt-2 text-sm">
          {detail.statutes.length
            ? detail.statutes.map((code) => statuteLabel(code)).join(" · ")
            : "No statute is stored for this case."}
        </p>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          {detail.programs.length ? detail.programs.join(" · ") : "No program description is stored."}
        </p>
      </section>

      <section className="mt-8">
        <h2 className="serif text-3xl">Milestones</h2>
        <div className="mt-4 space-y-2">
          {detail.milestones.length === 0 ? (
            <div className="card">No milestones are stored for this case.</div>
          ) : (
            detail.milestones.map((milestone, index) => (
              <div key={`${milestone.label}-${index}`} className="card">
                <p>{milestone.label}</p>
                <p className="mt-1 text-sm text-[var(--ink-soft)]">{formatSourceDate(milestone.actual_date)}</p>
              </div>
            ))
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
  if (!value || value === "Date unknown") return null;
  return (
    <div>
      <dt className="kicker">{label}</dt>
      <dd className={mono ? "mono mt-1" : "mt-1"}>{value}</dd>
    </div>
  );
}

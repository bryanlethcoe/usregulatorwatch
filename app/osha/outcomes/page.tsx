import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { YearOutcomeChart } from "@/components/YearOutcomeChart";
import { hasDatabaseUrl } from "@/lib/db";
import { formatCount, formatMoney } from "@/lib/format";
import {
  formatPctReduction,
  formatShare,
  naicsSectorLabel,
  OSHA_OUTCOMES_YEAR_START,
  outcomeRows,
  violationTypeLabel,
  type OshaOutcomeStatsRow,
} from "@/lib/osha-outcomes";
import { getOshaCitationOutcomes } from "@/lib/osha-outcomes-queries";
import { PHASE2_LOADED_AT } from "@/lib/phase2-counts";

export const metadata: Metadata = {
  title: "OSHA citation outcomes",
  description:
    "How stored OSHA citations were resolved: initial versus current penalties, deletions, contests, and breakdowns by year, state, industry, and violation type.",
};

export default function OshaOutcomesPage() {
  return (
    <main className="site-shell py-8">
      <p className="kicker">OSHA enforcement outcomes</p>
      <h1 className="serif mt-2 text-4xl">Citation outcomes</h1>
      <p className="mt-3 max-w-3xl text-lg text-[var(--ink-soft)]">
        How stored OSHA citations were resolved: the initial penalty, the current penalty, reductions,
        deletions, and contests. Penalty amounts stay separate from any incident damage.
      </p>
      <Suspense fallback={<div className="card mt-6">Loading citation outcomes…</div>}>
        <OutcomesContent />
      </Suspense>
    </main>
  );
}

async function OutcomesContent() {
  if (!hasDatabaseUrl()) {
    return (
      <div className="mt-6">
        <DatabaseNotice />
      </div>
    );
  }

  const data = await getOshaCitationOutcomes();
  if (!data.overall) {
    return (
      <div className="card mt-6">
        Precomputed OSHA citation outcomes are not available yet. The explorer still lists inspections
        and citations from the loaded tables.
      </div>
    );
  }

  const overall = data.overall;
  const comparedInitial = formatMoney(overall.compared_initial_sum);
  const comparedCurrent = formatMoney(overall.compared_current_sum);

  return (
    <div className="mt-6 grid gap-4">
      <p className="text-sm text-[var(--ink-soft)]">
        Figures come from the loaded OSHA inspection and violation tables, refreshed with the Phase 2
        extract dated {PHASE2_LOADED_AT}. Deleted citations stay in the extract with OSHA’s{" "}
        <span className="mono">delete_flag = X</span> and are counted here rather than dropped. Source:{" "}
        <a
          className="underline"
          href="https://www.dol.gov/agencies/osha/data"
          target="_blank"
          rel="noopener noreferrer"
        >
          OSHA enforcement data
        </a>
        .
      </p>

      <div className="kpi-grid">
        <Kpi label="Citations" value={formatCount(overall.citations)} />
        <Kpi
          label="Deleted by OSHA"
          value={formatCount(overall.deleted)}
          hint={formatShare(overall.deleted, overall.citations)}
        />
        <Kpi
          label="Reduced but above $0"
          value={formatShare(overall.reduced_above_zero, overall.penalty_base)}
          hint={`${formatCount(overall.reduced_above_zero)} of ${formatCount(overall.penalty_base)}`}
        />
        <Kpi
          label="Reduced to $0"
          value={formatShare(overall.reduced_to_zero, overall.penalty_base)}
          hint={`${formatCount(overall.reduced_to_zero)} of ${formatCount(overall.penalty_base)}`}
        />
      </div>

      <section className="card">
        <h2 className="serif text-2xl">Initial and current penalties</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          These totals cover non-deleted citations that stored both an initial penalty above $0 and a
          current penalty. They are OSHA citation amounts only.
        </p>
        <dl className="mt-4 grid gap-3 md:grid-cols-2">
          <div>
            <dt className="kicker">Initial penalties</dt>
            <dd className="serif mt-1 text-2xl">{comparedInitial ?? "—"}</dd>
          </div>
          <div>
            <dt className="kicker">Current penalties</dt>
            <dd className="serif mt-1 text-2xl">{comparedCurrent ?? "—"}</dd>
          </div>
          <div>
            <dt className="kicker">Median reduction</dt>
            <dd className="mt-1">
              {formatMoney(overall.median_dollar_reduction) ?? "—"}
              {overall.median_pct_reduction
                ? ` · ${formatPctReduction(overall.median_pct_reduction)}`
                : ""}
            </dd>
          </div>
          <div>
            <dt className="kicker">Average reduction</dt>
            <dd className="mt-1">
              {formatMoney(overall.avg_dollar_reduction) ?? "—"}
              {overall.avg_pct_reduction ? ` · ${formatPctReduction(overall.avg_pct_reduction)}` : ""}
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-sm text-[var(--ink-soft)]">
          Median and average reductions use non-deleted citations whose current penalty is below the
          initial penalty, including reductions to $0.
        </p>
      </section>

      <section className="card">
        <h2 className="serif text-2xl">How citations were resolved</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          Penalty outcomes cover non-deleted citations with an initial penalty above $0. Deleted
          citations are listed separately because OSHA keeps those rows and flags them. Shares of the
          penalty-base column use that initial-penalty set.
        </p>
        <p className="mt-2 text-sm text-[var(--ink-soft)] md:hidden">
          On a narrow screen, scroll a table sideways to see every column.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">OSHA citation penalty outcomes</caption>
            <thead>
              <tr className="border-b border-[var(--rule)]">
                <th className="py-2">Outcome</th>
                <th>Citations</th>
                <th>Share of all citations</th>
                <th>Share of initial penalties above $0</th>
              </tr>
            </thead>
            <tbody>
              {outcomeRows(overall).map((row) => (
                <tr key={row.key} className="border-b border-[var(--rule)]">
                  <td className="py-3">{row.label}</td>
                  <td className="mono">{formatCount(row.count)}</td>
                  <td className="mono">{row.shareOfCitations}</td>
                  <td className="mono">{row.shareOfPenaltyBase ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2 className="serif text-2xl">Contested citations</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          A citation is counted as contested when the stored contest date is present. Contests can
          overlap the penalty outcomes above.
        </p>
        <dl className="mt-4 grid gap-3 md:grid-cols-2">
          <div>
            <dt className="kicker">Citations with a contest date</dt>
            <dd className="serif mt-1 text-2xl">{formatCount(overall.contested)}</dd>
          </div>
          <div>
            <dt className="kicker">Share of all citations</dt>
            <dd className="serif mt-1 text-2xl">{formatShare(overall.contested, overall.citations)}</dd>
          </div>
        </dl>
      </section>

      <section className="card">
        <h2 className="serif text-2xl">Outcomes by issuance year</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          Year is the stored citation issuance year. The chart starts in {OSHA_OUTCOMES_YEAR_START}{" "}
          because NAICS and penalty fields are sparse in earlier extracts. Recent years can still
          change as contests close.
        </p>
        <div className="mt-4">
          <YearOutcomeChart years={data.years} />
        </div>
        <BreakdownTable
          caption="OSHA citation outcomes by issuance year"
          rows={data.years}
          labelHeader="Year"
          labelFor={(row) => row.dimension_key}
        />
      </section>

      <section className="card">
        <h2 className="serif text-2xl">Outcomes by state</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          State is the inspection site state stored on the matching OSHA inspection.
        </p>
        <BreakdownTable
          caption="OSHA citation outcomes by state"
          rows={data.states}
          labelHeader="State"
          labelFor={(row) => (row.dimension_key === "unknown" ? "State not stored" : row.dimension_key)}
        />
      </section>

      <section className="card">
        <h2 className="serif text-2xl">Outcomes by industry</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          Industry is the NAICS sector stored on the matching inspection, where a NAICS code is
          present.
        </p>
        <BreakdownTable
          caption="OSHA citation outcomes by NAICS sector"
          rows={data.naics}
          labelHeader="NAICS sector"
          labelFor={(row) => naicsSectorLabel(row.dimension_key)}
        />
      </section>

      <section className="card">
        <h2 className="serif text-2xl">Outcomes by violation type</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          Violation type is the stored OSHA code: serious, willful, repeat, other, or unclassified.
        </p>
        <BreakdownTable
          caption="OSHA citation outcomes by violation type"
          rows={data.violTypes}
          labelHeader="Violation type"
          labelFor={(row) => violationTypeLabel(row.dimension_key)}
        />
      </section>

      <section className="card space-y-3 leading-7">
        <h2 className="serif text-2xl">What the loaded records include</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            {formatCount(overall.citations)} citation rows are stored, including{" "}
            {formatCount(overall.deleted)} flagged deleted by OSHA.
          </li>
          <li>
            {formatCount(overall.penalty_base)} non-deleted citations store an initial penalty above
            $0. That set is the denominator for the reduction shares.
          </li>
          <li>
            {formatCount(overall.current_missing)} of those citations have no stored current penalty
            and are left out of the initial-versus-current totals.
          </li>
          <li>
            {formatCount(overall.contested)} citations store a contest date.
          </li>
          <li>This page does not estimate a missing current penalty or a missing contest date.</li>
        </ul>
      </section>

      <p>
        <Link className="btn" href="/osha">
          Back to OSHA explorer
        </Link>
      </p>
    </div>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card">
      <p className="kicker">{label}</p>
      <p className="serif mt-1 text-2xl">{value}</p>
      {hint ? <p className="mt-1 text-sm text-[var(--ink-soft)]">{hint}</p> : null}
    </div>
  );
}

function BreakdownTable({
  caption,
  rows,
  labelHeader,
  labelFor,
}: {
  caption: string;
  rows: OshaOutcomeStatsRow[];
  labelHeader: string;
  labelFor: (row: OshaOutcomeStatsRow) => string;
}) {
  return (
    <div className="mt-4 overflow-x-auto">
      <p className="mb-2 text-sm text-[var(--ink-soft)] md:hidden">
        On a narrow screen, scroll a table sideways to see every column.
      </p>
      <table className="w-full min-w-[860px] text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-[var(--rule)]">
            <th className="py-2">{labelHeader}</th>
            <th>Citations</th>
            <th>Deleted</th>
            <th>Reduced above $0</th>
            <th>Reduced to $0</th>
            <th>Unchanged</th>
            <th>Increased</th>
            <th>Median reduction</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.dimension}-${row.dimension_key}`} className="border-b border-[var(--rule)]">
              <td className="py-3">{labelFor(row)}</td>
              <td className="mono">{formatCount(row.citations)}</td>
              <td className="mono">
                {formatCount(row.deleted)} · {formatShare(row.deleted, row.citations)}
              </td>
              <td className="mono">
                {formatCount(row.reduced_above_zero)} ·{" "}
                {formatShare(row.reduced_above_zero, row.penalty_base)}
              </td>
              <td className="mono">
                {formatCount(row.reduced_to_zero)} · {formatShare(row.reduced_to_zero, row.penalty_base)}
              </td>
              <td className="mono">
                {formatCount(row.unchanged)} · {formatShare(row.unchanged, row.penalty_base)}
              </td>
              <td className="mono">
                {formatCount(row.increased)} · {formatShare(row.increased, row.penalty_base)}
              </td>
              <td className="mono">{formatMoney(row.median_dollar_reduction) ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

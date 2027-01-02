import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BarList } from "@/components/BarList";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { YearCountChart } from "@/components/YearCountChart";
import { hasDatabaseUrl } from "@/lib/db";
import {
  EPA_OUTCOMES_YEAR_START,
  NO_OUTCOME_LABEL,
  TIMING_PAIRS,
  formatDays,
  formatShare,
  statuteLabel,
} from "@/lib/epa-outcomes";
import { getEpaCaseOutcomes } from "@/lib/epa-outcomes-queries";
import { formatCount, formatMoney } from "@/lib/format";
import { PHASE2_LOADED_AT } from "@/lib/phase2-counts";

export const metadata: Metadata = {
  title: "EPA case outcomes",
  description:
    "How stored EPA ICIS enforcement cases were resolved: outcomes, status, penalties, time between milestones, and breakdowns by year, state, and statute.",
};

export default function EpaOutcomesPage() {
  return (
    <main className="site-shell py-8">
      <p className="kicker">EPA enforcement outcomes</p>
      <h1 className="serif mt-2 text-4xl">Case outcomes</h1>
      <p className="mt-3 max-w-3xl text-lg text-[var(--ink-soft)]">
        How stored EPA ICIS cases were resolved. Outcome, status, and milestone figures come from the
        loaded case files. Cases with no stored outcome are shown as {NO_OUTCOME_LABEL}. Penalty
        amounts stay separate from any incident damage.
      </p>
      <Suspense fallback={<div className="card mt-6">Loading EPA case outcomes…</div>}>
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

  const data = await getEpaCaseOutcomes();
  if (!data.overall) {
    return (
      <div className="card mt-6">
        Precomputed EPA case outcomes are not available yet. The EPA explorer still lists stored
        facilities and cases.
      </div>
    );
  }

  const overall = data.overall;
  const cases = Number(overall.cases);
  const noOutcome = Number(overall.no_outcome);
  const years = data.years.filter((row) => Number(row.dimension_key) >= EPA_OUTCOMES_YEAR_START);

  return (
    <div className="mt-6 grid min-w-0 gap-4">
      <p className="text-sm text-[var(--ink-soft)]">
        Figures come from the loaded EPA ICIS case tables, refreshed with the Phase 2 extract dated{" "}
        {PHASE2_LOADED_AT}. Source:{" "}
        <a
          className="underline"
          href="https://echo.epa.gov/tools/data-downloads"
          target="_blank"
          rel="noopener noreferrer"
        >
          EPA ECHO data downloads
        </a>
        .{" "}
        <Link className="underline" href="/epa/doj-cases">
          DOJ-referred cases
        </Link>{" "}
        lists every stored case with a DOJ docket number.
      </p>

      <div className="kpi-grid">
        <Kpi label="EPA cases" value={formatCount(cases)} />
        <Kpi
          label="No outcome reported"
          value={formatCount(noOutcome)}
          hint={formatShare(noOutcome, cases)}
        />
        <Kpi label="Cases with a DOJ docket" value={formatCount(Number(overall.doj_docket_cases))} />
        <Kpi
          label="Federal penalty assessed"
          value={formatMoney(overall.federal_penalty_sum) ?? "Not reported"}
          hint={`${formatCount(Number(overall.federal_penalty_cases))} cases`}
        />
      </div>

      <section className="card">
        <h2 className="serif text-2xl">How cases were resolved</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          Each row is the stored enforcement outcome. Blank outcomes stay in {NO_OUTCOME_LABEL} and
          are not inferred from status or penalties. Shares are of all loaded cases.
        </p>
        <div className="table-scroll mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th>Outcome</th>
                <th>Cases</th>
                <th>Share</th>
                <th>Federal penalty assessed</th>
              </tr>
            </thead>
            <tbody>
              {data.outcomes.map((row) => (
                <tr key={row.outcome_label}>
                  <td>{row.outcome_label}</td>
                  <td className="mono">{formatCount(Number(row.cases))}</td>
                  <td>{formatShare(Number(row.cases), cases)}</td>
                  <td>{formatMoney(row.federal_penalty_sum) ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2 className="serif text-2xl">Stored case status</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          Status is the current activity status stored on the case. It is not used to fill a missing
          outcome.
        </p>
        <div className="mt-4">
          <BarList
            items={data.statuses.map((row) => ({
              label: row.status_label,
              value: Number(row.cases),
              hint: formatShare(Number(row.cases), cases),
            }))}
          />
        </div>
      </section>

      <section className="card">
        <h2 className="serif text-2xl">Penalties stored on the cases</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          The loaded ICIS tables store assessed and collected amounts. They do not store a proposed
          penalty amount, so this page does not estimate one. Header assessed totals, federal
          penalties, and collected amounts stay in separate figures and are not added to incident
          costs.
        </p>
        <div className="kpi-grid mt-4">
          <Kpi
            label="Case assessed total"
            value={formatMoney(overall.header_assessed_sum) ?? "Not reported"}
            hint={`${formatCount(Number(overall.header_assessed_cases))} cases`}
          />
          <Kpi
            label="Federal penalty assessed"
            value={formatMoney(overall.federal_penalty_sum) ?? "Not reported"}
            hint={`${formatCount(Number(overall.federal_penalty_cases))} cases`}
          />
          <Kpi
            label="Penalty collected"
            value={formatMoney(overall.collected_sum) ?? "Not reported"}
            hint={`${formatCount(Number(overall.collected_cases))} cases`}
          />
        </div>
      </section>

      <section className="card">
        <h2 className="serif text-2xl">Time between milestones</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          Days run from the earlier stored milestone to the later one. A case missing either date, or
          with the later milestone dated first, is left out of the median and average and is counted
          only in the coverage note.
        </p>
        <div className="table-scroll mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th>Milestones</th>
                <th>Cases with both dates</th>
                <th>Median</th>
                <th>Average</th>
              </tr>
            </thead>
            <tbody>
              {TIMING_PAIRS.map((pair) => {
                const row = data.timing.find((item) => item.pair_key === pair.key);
                return (
                  <tr key={pair.key}>
                    <td>{pair.label}</td>
                    <td className="mono">{formatCount(Number(row?.cases_with_both ?? 0))}</td>
                    <td>{formatDays(row?.median_days)}</td>
                    <td>{formatDays(row?.avg_days)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2 className="serif text-2xl">Cases by fiscal year</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          The year is the fiscal year stored on the case. Years before {EPA_OUTCOMES_YEAR_START} stay
          in the overall totals.
        </p>
        <div className="mt-4">
          <YearCountChart
            items={years.map((row) => ({
              year: row.dimension_key,
              value: Number(row.cases),
            }))}
          />
        </div>
        <div className="table-scroll mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th>Year</th>
                <th>Cases</th>
                <th>No outcome reported</th>
                <th>DOJ docket</th>
                <th>Federal penalty assessed</th>
              </tr>
            </thead>
            <tbody>
              {years.map((row) => (
                <tr key={row.dimension_key}>
                  <td>{row.dimension_key}</td>
                  <td className="mono">{formatCount(Number(row.cases))}</td>
                  <td>
                    {formatCount(Number(row.no_outcome))} · {formatShare(Number(row.no_outcome), Number(row.cases))}
                  </td>
                  <td className="mono">{formatCount(Number(row.doj_docket_cases))}</td>
                  <td>{formatMoney(row.federal_penalty_sum) ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2 className="serif text-2xl">By facility state</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          The case header state field is blank in this extract. State comes from linked case
          facilities. A case with facilities in more than one state is counted as MULTI.
        </p>
        <div className="table-scroll mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th>State</th>
                <th>Cases</th>
                <th>No outcome reported</th>
                <th>Federal penalty assessed</th>
              </tr>
            </thead>
            <tbody>
              {data.states.slice(0, 20).map((row) => (
                <tr key={row.dimension_key}>
                  <td>{row.dimension_key}</td>
                  <td className="mono">{formatCount(Number(row.cases))}</td>
                  <td>{formatShare(Number(row.no_outcome), Number(row.cases))}</td>
                  <td>{formatMoney(row.federal_penalty_sum) ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2 className="serif text-2xl">By statute</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          A case can store more than one statute, so statute rows are not additive to the case total.
        </p>
        <div className="table-scroll mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th>Statute</th>
                <th>Cases</th>
                <th>No outcome reported</th>
                <th>DOJ docket</th>
                <th>Federal penalty assessed</th>
              </tr>
            </thead>
            <tbody>
              {data.statutes.map((row) => (
                <tr key={row.dimension_key}>
                  <td>{statuteLabel(row.dimension_key)}</td>
                  <td className="mono">{formatCount(Number(row.cases))}</td>
                  <td>{formatShare(Number(row.no_outcome), Number(row.cases))}</td>
                  <td className="mono">{formatCount(Number(row.doj_docket_cases))}</td>
                  <td>{formatMoney(row.federal_penalty_sum) ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2 className="serif text-2xl">By program</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          Programs are the ICIS program descriptions stored on the case. A case can store more than
          one program.
        </p>
        <div className="mt-4">
          <BarList
            items={data.programs.map((row) => ({
              label: row.dimension_key,
              value: Number(row.cases),
              hint: `${formatShare(Number(row.no_outcome), Number(row.cases))} no outcome reported`,
            }))}
          />
        </div>
      </section>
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

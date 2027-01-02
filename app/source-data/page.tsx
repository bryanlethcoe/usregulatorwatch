import { Suspense } from "react";
import { AgencyBadge } from "@/components/AgencyBadge";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { FERC_WATCH_HOME } from "@/lib/constants";
import { hasDatabaseUrl } from "@/lib/db";
import { formatCount, formatDate } from "@/lib/format";
import {
  EPA_ROW_COUNT,
  EPA_TABLE_COUNT,
  OSHA_ROW_COUNT,
  OSHA_TABLE_COUNT,
  PARENT_CROSSWALK_COUNTS,
  PHASE2_LOADED_AT,
} from "@/lib/phase2-counts";
import { getMatchCoverage } from "@/lib/cross-agency-queries";
import { getAgencies } from "@/lib/queries";

export default function SourceDataPage() {
  return (
    <main className="site-shell py-8">
      <p className="kicker">Methodology</p>
      <h1 className="serif mt-2 text-4xl">Source data</h1>
      <p className="mt-3 max-w-3xl text-lg text-[var(--ink-soft)]">
        Phase 1 publishes six federal sources. Phase 2 adds all-industry OSHA and EPA bulk extracts plus
        an EPA TRI + FRS parent-company crosswalk. The table below lists each Phase 1 agency’s current
        record and facility counts, coverage dates, and license terms. FERC LNG project milestones and
        eLibrary filings are tracked on{" "}
        <a
          className="underline"
          href={FERC_WATCH_HOME}
          target="_blank"
          rel="noopener noreferrer"
        >
          FERC Watch
        </a>
        .
      </p>
      <Suspense fallback={<div className="card mt-6">Loading source table…</div>}>
        <SourceContent />
      </Suspense>
    </main>
  );
}

async function SourceContent() {
  const agencies = hasDatabaseUrl() ? await getAgencies() : [];
  const coverage = hasDatabaseUrl() ? await getMatchCoverage() : null;

  return (
    <>
      {!hasDatabaseUrl() ? (
        <div className="mt-6">
          <DatabaseNotice />
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto card">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--rule)]">
                <th className="py-2">Agency</th>
                <th>Records</th>
                <th>Facilities</th>
                <th>Coverage</th>
                <th>Attribution</th>
              </tr>
            </thead>
            <tbody>
              {agencies.map((agency) => (
                <tr key={agency.code} className="border-b border-[var(--rule)] align-top">
                  <td className="py-3">
                    <AgencyBadge agency={agency.code} />
                    <div className="mt-1">{agency.display_name}</div>
                    <a className="underline" href={agency.source_url}>
                      Source
                    </a>
                    {agency.code === "PHMSA" ? (
                      <div>
                        <a className="underline" href="https://phmsawatch.com" rel="noreferrer">
                          PHMSA Watch
                        </a>
                      </div>
                    ) : null}
                  </td>
                  <td className="mono py-3">{formatCount(agency.record_count)}</td>
                  <td className="mono py-3">{formatCount(agency.facility_count)}</td>
                  <td className="mono py-3">
                    {formatDate(agency.earliest_date)} → {formatDate(agency.latest_date)}
                  </td>
                  <td className="py-3">{agency.license_attribution}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <section className="card mt-6 space-y-3 leading-7">
        <h2 className="serif text-2xl">Attribution and caveats</h2>
        <p>
          EPA Risk Management Program accident history is compiled by the Data Liberation Project and
          licensed under{" "}
          <a className="underline" href="https://creativecommons.org/licenses/by-sa/4.0/">
            CC BY-SA 4.0
          </a>
          .
        </p>
        <p>
          CSB Accidental Release Reporting Rule events often store checkmarks for fatality, serious injury,
          and substantial property damage rather than numeric counts. The site shows those checkmarks when
          counts are absent.
        </p>
        <p>
          BSEE investigations and incidents of noncompliance describe federal Outer Continental Shelf waters.
          Offshore rows frequently have no USPS state; location is shown from the OCS region or area block.
        </p>
        <p>
          NRC rows are unverified initial notifications. They remain available through the NRC filter and are
          excluded from the default verified feed.
        </p>
        <p>
          USCG NRC call-in notifications and BSEE INC counts do not carry reported cost or civil penalty
          dollar fields in their public datasets.
        </p>
        <p>
          Cross-agency links require different agencies, a date gap of at most three days, and location or
          token evidence. Record IDs are ordered so the same pair cannot be stored twice, and same-source
          merges are rejected.
        </p>
        <p>
          Reported incident costs and civil penalties stay in separate columns. The site never adds those
          amounts together or turns them into ratios.
        </p>
        <p>
          Personal contact details are stripped before publication. Narratives are shown as stored public
          summaries.
        </p>
        <p>
          Phase 2 loaded on {PHASE2_LOADED_AT}. OSHA contributes {OSHA_TABLE_COUNT} tables and{" "}
          {formatCount(OSHA_ROW_COUNT)} rows: inspections, violations, accidents, accident injuries,
          accident abstracts, and severe injury reports. EPA bulk contributes {EPA_TABLE_COUNT} tables
          and {formatCount(EPA_ROW_COUNT)} rows from FRS, ECHO, TRI, ICIS case files, and RCRAInfo.
        </p>
        <p>
          The EPA TRI + FRS parent crosswalk maps {formatCount(PARENT_CROSSWALK_COUNTS.parent_company_crosswalk)}{" "}
          TRI facilities to {formatCount(PARENT_CROSSWALK_COUNTS.parent_company_rollups)} parent rollups.
          Parent pages always say “Latest EPA TRI reported parent (YYYY)” because a facility sold after
          its last TRI filing may still show the prior reported parent.
        </p>
        {coverage ? (
          <>
            <p>
              TRI parent links currently cover {formatCount(coverage.tri_record_links)} of{" "}
              {formatCount(coverage.stage1_records)} Stage 1 records (
              {coverage.tri_record_coverage_pct}%) and {formatCount(coverage.tri_company_links)} of{" "}
              {formatCount(coverage.company_profiles)} company profiles (
              {coverage.tri_company_coverage_pct}%).
            </p>
            <p>
              OSHA has no facility ID. Company and parent profiles keep only high-confidence
              name/address matches: exact normalized name and the same city and state.{" "}
              {formatCount(coverage.osha_high_confidence_matches)} inspections matched{" "}
              {formatCount(coverage.osha_high_confidence_companies)} company profiles.{" "}
              {formatCount(coverage.osha_uncertain_excluded)} name-only candidates and{" "}
              {formatCount(coverage.osha_ambiguous_high_excluded)} inspections that matched more than
              one company stayed out of the rollups.
            </p>
            <p>
              {formatCount(coverage.bsee_investigations_without_operator)} BSEE investigations have no
              operator in the source file and are not linked to companies. Live NTSB Pipeline records
              include company names for {formatCount(coverage.ntsb_with_company_name)} of{" "}
              {formatCount(coverage.ntsb_records)} investigations.
            </p>
          </>
        ) : null}
        <p>
          OSHA citation outcomes on `/osha/outcomes` use a precomputed summary of initial versus current
          penalties, deletions, and contests. Deleted OSHA citations remain stored with `delete_flag = X`.
          EPA case outcomes on `/epa/outcomes` use a precomputed summary of stored ICIS outcomes, status,
          penalties, and milestone timing. Cases with no stored outcome are labeled “No outcome reported.”
          `/epa/doj-cases` lists cases that store a DOJ docket number.
        </p>
        <p>
          OSHA dates are stored as text timestamps. EPA case status dates often use month/day/year text.
          Multi-million-row OSHA and EPA tables have btree indexes only, so the public explorers require
          indexed filters and never run unbounded counts or leading-wildcard name searches on those tables.
        </p>
        <p>
          OSHA source files are published by the U.S. Department of Labor. EPA FRS, ECHO, TRI, ICIS, and
          RCRA extracts are published by the U.S. Environmental Protection Agency. Confirm any material
          figure against the official source system.
        </p>
      </section>
    </>
  );
}

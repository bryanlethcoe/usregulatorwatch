import { Suspense } from "react";
import { AgencyBadge } from "@/components/AgencyBadge";
import { DatabaseNotice } from "@/components/DatabaseNotice";
import { hasDatabaseUrl } from "@/lib/db";
import { formatCount, formatDate } from "@/lib/format";
import { getAgencies } from "@/lib/queries";

export default function SourceDataPage() {
  return (
    <main className="site-shell py-8">
      <p className="kicker">Methodology</p>
      <h1 className="serif mt-2 text-4xl">Source data</h1>
      <p className="mt-3 max-w-3xl text-lg text-[var(--ink-soft)]">
        Phase 1 publishes six federal sources. The table below lists each agency’s current record and
        facility counts, coverage dates, and license terms.
      </p>
      <Suspense fallback={<div className="card mt-6">Loading source table…</div>}>
        <SourceContent />
      </Suspense>
    </main>
  );
}

async function SourceContent() {
  const agencies = hasDatabaseUrl() ? await getAgencies() : [];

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
          summaries. Some CSB investigation excerpts end mid-sentence in the source extract; the site
          does not invent the missing text.
        </p>
        <p>
          Phase 2 will add OSHA inspection and injury data plus EPA bulk extracts from ECHO, ICIS,
          RCRAInfo, and TRI.
        </p>
      </section>
    </>
  );
}

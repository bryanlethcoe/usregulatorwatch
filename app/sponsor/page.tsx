import { Suspense } from "react";
import { submitPublicNote } from "@/app/actions/submissions";
import { firstParam } from "@/lib/filters";
import { formatCount } from "@/lib/format";
import { getSiteStats, verifiedRecordCount } from "@/lib/queries";
import { submissionsTableReady } from "@/lib/submissions";

export default function SponsorPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="site-shell py-8">
      <p className="kicker">Public desk</p>
      <h1 className="serif mt-2 text-4xl">Sponsor US Regulator Watch</h1>
      <p className="mt-3 max-w-3xl text-lg text-[var(--ink-soft)]">
        This is a public docket of federal incident, enforcement, investigation, and recommendation
        records. There is no checkout on this site. Send a note and the publisher can reply with
        available placement.
      </p>
      <Suspense fallback={<div className="card mt-6">Loading sponsor desk…</div>}>
        <SponsorContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function SponsorContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const submitted = firstParam(params.submitted) === "1";
  const error = firstParam(params.error);
  const ready = await submissionsTableReady();
  const stats = await getSiteStats();

  return (
    <>
      <div className="kpi-grid mt-6">
        <div className="card">
          <p className="kicker">Verified records</p>
          <p className="serif mt-1 text-2xl">{formatCount(verifiedRecordCount(stats))}</p>
        </div>
        <div className="card">
          <p className="kicker">Companies</p>
          <p className="serif mt-1 text-2xl">{formatCount(stats.overall?.total_companies ?? 0)}</p>
        </div>
        <div className="card">
          <p className="kicker">Cross-agency links</p>
          <p className="serif mt-1 text-2xl">
            {formatCount(stats.overall?.total_cross_agency_links ?? 0)}
          </p>
        </div>
      </div>

      {submitted ? (
        <p className="card mt-6">Thank you. The inquiry is stored for the publisher.</p>
      ) : null}
      {error ? <p className="card mt-6">{error}</p> : null}

      {!ready ? (
        <div className="card mt-6">
          Inquiry storage is not available in this environment. This page stays informational until
          the submissions table is present.
        </div>
      ) : (
        <form action={submitPublicNote} className="card mt-6 grid gap-3">
          <input type="hidden" name="kind" value="sponsor" />
          <label className="hp-field">
            Website
            <input type="text" name="website" tabIndex={-1} autoComplete="off" />
          </label>
          <label className="text-sm">
            Organization
            <input className="mt-1" type="text" name="organization" />
          </label>
          <label className="text-sm">
            Note
            <textarea className="mt-1" name="message" required minLength={12} />
          </label>
          <label className="text-sm">
            Reply email, optional
            <input className="mt-1" type="email" name="reply_email" />
          </label>
          <button className="btn btn-primary" type="submit">
            Send inquiry
          </button>
        </form>
      )}
    </>
  );
}

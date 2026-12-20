import { Suspense } from "react";
import { submitPublicNote } from "@/app/actions/submissions";
import { firstParam } from "@/lib/filters";
import { submissionsTableReady } from "@/lib/submissions";

export default function SubmitPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="site-shell py-8">
      <p className="kicker">Public desk</p>
      <h1 className="serif mt-2 text-4xl">Submit a tip or correction</h1>
      <p className="mt-3 max-w-3xl text-lg text-[var(--ink-soft)]">
        Flag a missed filing, correct a public field, or add context. Notes stay pending until an
        editor reviews them. Do not include personal contact details of private individuals.
      </p>
      <Suspense fallback={<div className="card mt-6">Loading the submission desk…</div>}>
        <SubmitContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function SubmitContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const submitted = firstParam(params.submitted) === "1";
  const error = firstParam(params.error);
  const ready = await submissionsTableReady();

  return (
    <>
      {submitted ? (
        <p className="card mt-6">Thank you. The note is stored for editor review.</p>
      ) : null}
      {error ? <p className="card mt-6">{error}</p> : null}

      {!ready ? (
        <div className="card mt-6">
          Submission storage is not available in this environment. This page stays informational
          until the submissions table is present.
        </div>
      ) : (
        <form action={submitPublicNote} className="card mt-6 grid gap-3">
          <label className="hp-field">
            Website
            <input type="text" name="website" tabIndex={-1} autoComplete="off" />
          </label>
          <label className="text-sm">
            Kind
            <select className="mt-1" name="kind" defaultValue="tip">
              <option value="tip">Missed filing or tip</option>
              <option value="correction">Correction</option>
            </select>
          </label>
          <label className="text-sm">
            Record ID or source ID, if known
            <input className="mt-1" type="text" name="source_id" />
          </label>
          <label className="text-sm">
            Agency, if known
            <input className="mt-1" type="text" name="agency" />
          </label>
          <label className="text-sm">
            Note
            <textarea className="mt-1" name="message" required minLength={12} />
          </label>
          <label className="text-sm">
            Reply email, optional
            <input className="mt-1" type="email" name="reply_email" />
          </label>
          <p className="text-sm text-[var(--ink-soft)]">
            A reply email is stored only so an editor can follow up. It is never published.
          </p>
          <button className="btn btn-primary" type="submit">
            Send note
          </button>
        </form>
      )}
    </>
  );
}

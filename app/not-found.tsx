import Link from "next/link";

export default function NotFound() {
  return (
    <main className="site-shell py-16">
      <h1 className="serif text-4xl">Record not found</h1>
      <p className="mt-3 text-[var(--ink-soft)]">That filing is not in the current public dataset.</p>
      <p className="mt-6">
        <Link className="btn btn-primary" href="/">
          Return to records
        </Link>
      </p>
    </main>
  );
}

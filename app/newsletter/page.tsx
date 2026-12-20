export default function NewsletterPage() {
  return (
    <main className="site-shell py-8">
      <p className="kicker">Public desk</p>
      <h1 className="serif mt-2 text-4xl">Newsletter</h1>
      <p className="mt-3 max-w-3xl text-lg text-[var(--ink-soft)]">
        A short digest of recent verified filings is planned. NRC unverified initial notifications
        would stay in a separate section. No account is required.
      </p>
      <form className="card mt-6 grid gap-3 max-w-xl">
        <label className="text-sm">
          Email
          <input className="mt-1" type="email" name="email" disabled />
        </label>
        <button className="btn btn-primary" type="submit" disabled>
          Sign up
        </button>
        <p className="text-sm text-[var(--ink-soft)]">
          Signup is disabled. This site does not send mail yet, and interest is not recorded until a
          mailing list is configured. Recent records are available in the{" "}
          <a className="underline" href="/rss.xml">
            RSS feed
          </a>
          .
        </p>
      </form>
    </main>
  );
}

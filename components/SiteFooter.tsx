import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="footer">
      <div className="site-shell space-y-2">
        <p>
          US Regulator Watch republishes official federal filings for public inspection.
          Confirm anything material against the source linked on each record.
        </p>
        <p>
          EPA RMP data compiled by the{" "}
          <a href="https://www.data-liberation-project.org/datasets/epa-rmp/" className="underline">
            Data Liberation Project
          </a>
          , licensed under{" "}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/" className="underline">
            CC BY-SA 4.0
          </a>
          . Reported incident costs and civil penalties are kept as separate figures.
        </p>
        <p>
          NRC rows are unverified initial notifications.{" "}
          <Link href="/source-data" className="underline">
            Methodology and caveats
          </Link>
          .
        </p>
      </div>
    </footer>
  );
}

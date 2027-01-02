import Link from "next/link";
import { FERC_WATCH_HOME, RSS_PATH } from "@/lib/constants";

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
        <p className="flex flex-wrap gap-x-4 gap-y-2">
          <Link href="/timelines" className="underline">
            Timelines
          </Link>
          <Link href="/parents" className="underline">
            Parent companies
          </Link>
          <Link href="/osha" className="underline">
            OSHA
          </Link>
          <Link href="/osha/outcomes" className="underline">
            OSHA outcomes
          </Link>
          <Link href="/epa" className="underline">
            EPA
          </Link>
          <Link href="/epa/outcomes" className="underline">
            EPA outcomes
          </Link>
          <Link href="/epa/doj-cases" className="underline">
            DOJ cases
          </Link>
          <a
            href={FERC_WATCH_HOME}
            className="underline"
            target="_blank"
            rel="noopener noreferrer"
          >
            FERC
          </a>
          <Link href="/recommendations" className="underline">
            Safety recommendations
          </Link>
          <Link href="/submit" className="underline">
            Submit a tip or correction
          </Link>
          <Link href="/sponsor" className="underline">
            Sponsor
          </Link>
          <Link href="/newsletter" className="underline">
            Newsletter
          </Link>
          <a href={RSS_PATH} className="underline">
            RSS
          </a>
        </p>
      </div>
    </footer>
  );
}

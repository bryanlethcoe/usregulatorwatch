import Link from "next/link";
import { FERC_WATCH_HOME, SITE_NAME } from "@/lib/constants";

const NAV = [
  { href: "/", label: "Records" },
  { href: "/linked", label: "Linked" },
  { href: "/timelines", label: "Timelines" },
  { href: "/companies", label: "Companies" },
  { href: "/parents", label: "Parents" },
  { href: "/osha", label: "OSHA" },
  { href: "/osha/outcomes", label: "Outcomes" },
  { href: "/epa", label: "EPA" },
  { href: "/epa/outcomes", label: "EPA outcomes" },
  { href: "/epa/doj-cases", label: "DOJ cases" },
  { href: FERC_WATCH_HOME, label: "FERC", external: true },
  { href: "/recommendations", label: "Recommendations" },
  { href: "/trends", label: "Trends" },
  { href: "/source-data", label: "Source data" },
] as const;

export function SiteHeader() {
  return (
    <header className="masthead">
      <div className="site-shell flex flex-col gap-3 py-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="kicker">Public data · CSB · EPA · OSHA · FERC · BSEE · NTSB · PHMSA · NRC</p>
          <Link href="/" className="serif text-3xl tracking-tight md:text-4xl">
            {SITE_NAME}
          </Link>
        </div>
        <nav className="site-nav flex flex-wrap gap-x-4 gap-y-2 text-sm font-medium">
          {NAV.map((item) =>
            "external" in item && item.external ? (
              <a
                key={item.href}
                href={item.href}
                className="hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                {item.label}
              </a>
            ) : (
              <Link key={item.href} href={item.href} className="hover:underline">
                {item.label}
              </Link>
            ),
          )}
        </nav>
      </div>
    </header>
  );
}

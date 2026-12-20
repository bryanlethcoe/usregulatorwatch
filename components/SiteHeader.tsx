import Link from "next/link";
import { SITE_NAME } from "@/lib/constants";

const NAV = [
  { href: "/", label: "Records" },
  { href: "/linked", label: "Linked" },
  { href: "/companies", label: "Companies" },
  { href: "/parents", label: "Parents" },
  { href: "/osha", label: "OSHA" },
  { href: "/epa", label: "EPA" },
  { href: "/recommendations", label: "Recommendations" },
  { href: "/trends", label: "Trends" },
  { href: "/source-data", label: "Source data" },
];

export function SiteHeader() {
  return (
    <header className="masthead">
      <div className="site-shell flex flex-col gap-3 py-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="kicker">Public data · CSB · EPA · OSHA · BSEE · NTSB · PHMSA · NRC</p>
          <Link href="/" className="serif text-3xl tracking-tight md:text-4xl">
            {SITE_NAME}
          </Link>
        </div>
        <nav className="site-nav flex flex-wrap gap-x-4 gap-y-2 text-sm font-medium">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className="hover:underline">
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

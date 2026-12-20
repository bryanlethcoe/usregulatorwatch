import Link from "next/link";
import { latestTriParentLabel, parentRollupBadgeLabel } from "@/lib/parents";
import type { ParentBadgeLink } from "@/lib/phase2-queries";

export function ParentBadge({ link }: { link: ParentBadgeLink }) {
  return (
    <p className="mt-3">
      <Link
        href={`/parents/${link.slug}`}
        className="pill"
        style={{ background: "#efe8db", borderColor: "#d9d0c1" }}
      >
        {parentRollupBadgeLabel(link.rollup_parent_co_name)}
      </Link>
      <span className="ml-2 text-sm text-[var(--ink-soft)]">
        {latestTriParentLabel(link.latest_reporting_year)}
      </span>
    </p>
  );
}

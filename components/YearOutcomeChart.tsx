import { formatCount } from "@/lib/format";
import { formatShare, type OshaOutcomeStatsRow } from "@/lib/osha-outcomes";

const SERIES = [
  { key: "unchanged", label: "Unchanged", color: "#8a8176" },
  { key: "reduced_above_zero", label: "Reduced but above $0", color: "#8a3b12" },
  { key: "reduced_to_zero", label: "Reduced to $0", color: "#c47a3a" },
  { key: "increased", label: "Increased", color: "#2f5d3a" },
  { key: "deleted", label: "Deleted by OSHA", color: "#5c5348" },
  { key: "other", label: "Other stored citations", color: "#d9d0c1" },
] as const;

function seriesValue(row: OshaOutcomeStatsRow, key: (typeof SERIES)[number]["key"]): number {
  if (key === "unchanged") return row.unchanged;
  if (key === "reduced_above_zero") return row.reduced_above_zero;
  if (key === "reduced_to_zero") return row.reduced_to_zero;
  if (key === "increased") return row.increased;
  if (key === "deleted") return row.deleted;
  return Math.max(
    row.citations -
      row.unchanged -
      row.reduced_above_zero -
      row.reduced_to_zero -
      row.increased -
      row.deleted,
    0,
  );
}

export function YearOutcomeChart({ years }: { years: OshaOutcomeStatsRow[] }) {
  if (years.length === 0) return null;
  const maxCitations = Math.max(...years.map((row) => row.citations), 1);

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-[var(--ink-soft)]">
        {SERIES.map((series) => (
          <span key={series.key} className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 rounded-sm"
              style={{ background: series.color }}
            />
            {series.label}
          </span>
        ))}
      </div>
      <div className="year-chart" role="img" aria-label="OSHA citation outcomes by issuance year">
        {years.map((row) => {
          const height = Math.max((row.citations / maxCitations) * 100, 2);
          return (
            <div key={row.dimension_key} className="year-chart-col">
              <div className="year-chart-bar-wrap">
                <div
                  className="year-chart-bar"
                  style={{ height: `${height}%` }}
                  title={`${row.dimension_key}: ${formatCount(row.citations)} citations`}
                >
                  {SERIES.map((series) => {
                    const value = seriesValue(row, series.key);
                    const pct = row.citations ? (value / row.citations) * 100 : 0;
                    if (pct <= 0) return null;
                    return (
                      <div
                        key={series.key}
                        style={{ height: `${pct}%`, background: series.color }}
                        title={`${series.label}: ${formatCount(value)} (${formatShare(value, row.citations)})`}
                      />
                    );
                  })}
                </div>
              </div>
              <div className="year-chart-label">{row.dimension_key}</div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-sm text-[var(--ink-soft)]">
        Each year is labeled on the axis. Bar height is the number of citations issued that year.
        Segments are shares of that year’s citations.
      </p>
    </div>
  );
}

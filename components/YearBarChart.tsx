import { formatCount, formatMoney } from "@/lib/format";

export type YearBarSeries = {
  key: string;
  label: string;
  color: string;
};

export type YearBarPoint = {
  year: number;
  values: Record<string, number>;
  total: number;
};

export function YearBarChart({
  points,
  series,
  ariaLabel,
  money = false,
}: {
  points: YearBarPoint[];
  series: YearBarSeries[];
  ariaLabel: string;
  money?: boolean;
}) {
  if (points.length === 0) {
    return <p className="text-sm text-[var(--ink-soft)]">No rows match this selection.</p>;
  }

  const max = Math.max(...points.map((point) => point.total), 1);
  const formatValue = (value: number) => (money ? (formatMoney(value) ?? "$0") : formatCount(value));

  return (
    <div>
      {series.length > 1 ? (
        <div className="mb-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-[var(--ink-soft)]">
          {series.map((item) => (
            <span key={item.key} className="inline-flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-sm"
                style={{ background: item.color }}
              />
              {item.label}
            </span>
          ))}
        </div>
      ) : null}
      <div className="trends-year-chart" role="img" aria-label={ariaLabel}>
        {points.map((point) => {
          const height = Math.max((point.total / max) * 100, point.total > 0 ? 2 : 0);
          return (
            <div key={point.year} className="trends-year-chart-col">
              <div className="trends-year-chart-bar-wrap">
                <div
                  className="trends-year-chart-bar"
                  style={{ height: `${height}%` }}
                  title={`${point.year}: ${formatValue(point.total)}`}
                >
                  {series.map((item) => {
                    const value = point.values[item.key] ?? 0;
                    const pct = point.total ? (value / point.total) * 100 : 0;
                    if (pct <= 0) return null;
                    return (
                      <div
                        key={item.key}
                        style={{ height: `${pct}%`, background: item.color }}
                        title={`${point.year} ${item.label}: ${formatValue(value)}`}
                      />
                    );
                  })}
                </div>
              </div>
              <div className="trends-year-chart-label">{point.year}</div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-sm text-[var(--ink-soft)]">
        Each year is labeled on the axis. Bar height is the {money ? "dollar total" : "record count"} for
        that year.
      </p>
    </div>
  );
}

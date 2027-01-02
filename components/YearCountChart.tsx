export function YearCountChart({
  items,
}: {
  items: { year: string; value: number; hint?: string }[];
}) {
  const max = Math.max(...items.map((item) => item.value), 1);
  return (
    <div className="year-chart" role="img" aria-label="Cases by year">
      {items.map((item) => (
        <div key={item.year} className="year-chart-col">
          <div className="year-chart-bar-wrap" title={`${item.year}: ${item.value.toLocaleString("en-US")}`}>
            <div
              className="year-chart-bar"
              style={{ height: `${Math.max((item.value / max) * 100, item.value > 0 ? 2 : 0)}%` }}
            />
          </div>
          <span className="year-chart-label">{item.year}</span>
        </div>
      ))}
    </div>
  );
}

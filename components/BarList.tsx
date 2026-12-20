export function BarList({
  items,
}: {
  items: { label: string; value: number; hint?: string }[];
}) {
  const max = Math.max(...items.map((item) => item.value), 1);
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span>{item.label}</span>
            <span className="mono text-[var(--ink-soft)]">
              {item.value.toLocaleString("en-US")}
              {item.hint ? ` · ${item.hint}` : ""}
            </span>
          </div>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `${(item.value / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

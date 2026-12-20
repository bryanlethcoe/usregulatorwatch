const MONEY_PATTERN = /^-?\d+(\.\d+)?$/;

export function parseMoney(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return null;
  return numeric;
}

function trimTrailingZero(value: string): string {
  return value.replace(/\.0$/, "");
}

export function formatMoney(value: string | number | null | undefined): string | null {
  const amount = parseMoney(value);
  if (amount === null) return null;
  if (amount === 0) return "$0";

  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";

  if (abs >= 1_000_000_000) {
    return `${sign}$${trimTrailingZero((abs / 1_000_000_000).toFixed(1))}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}$${trimTrailingZero((abs / 1_000_000).toFixed(1))}M`;
  }
  if (abs >= 1_000) {
    return `${sign}$${trimTrailingZero((abs / 1_000).toFixed(1))}K`;
  }
  if (Number.isInteger(abs)) {
    return `${sign}$${abs.toLocaleString("en-US")}`;
  }
  return `${sign}$${abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return value.toLocaleString("en-US");
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "Date unknown";
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return String(value).slice(0, 10);
}

export function snippet(text: string | null | undefined, max = 220): string | null {
  if (!text) return null;
  const compact = text.replace(/\s+/g, " ").trim();
  if (compact.length <= max) return compact;
  return `${compact.slice(0, max - 1).trimEnd()}…`;
}

export function isNumericString(value: string): boolean {
  return MONEY_PATTERN.test(value);
}

export type SeparatedMoney = {
  reportedCostUsd: number | null;
  penaltyUsd: number | null;
  reportedCostLabel: string | null;
  penaltyLabel: string | null;
};

export function separateCostAndPenalty(input: {
  reported_cost_usd?: string | number | null;
  penalty_usd?: string | number | null;
}): SeparatedMoney {
  const reportedCostUsd = parseMoney(input.reported_cost_usd ?? null);
  const penaltyUsd = parseMoney(input.penalty_usd ?? null);
  return {
    reportedCostUsd,
    penaltyUsd,
    reportedCostLabel: formatMoney(reportedCostUsd),
    penaltyLabel: formatMoney(penaltyUsd),
  };
}

export function hasPositiveMoney(value: string | number | null | undefined): boolean {
  const amount = parseMoney(value);
  return amount !== null && amount > 0;
}

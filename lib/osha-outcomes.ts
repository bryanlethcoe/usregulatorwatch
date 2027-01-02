import { formatMoney, parseMoney } from "@/lib/format";
import { OSHA_VIOLATION_TYPES } from "@/lib/osha-codes";

export const OSHA_OUTCOMES_YEAR_START = 2010;

export const OSHA_NAICS_SECTORS: Record<string, string> = {
  "11": "Agriculture, forestry, fishing and hunting",
  "21": "Mining, quarrying, and oil and gas extraction",
  "22": "Utilities",
  "23": "Construction",
  "31-33": "Manufacturing",
  "42": "Wholesale trade",
  "44-45": "Retail trade",
  "48-49": "Transportation and warehousing",
  "51": "Information",
  "52": "Finance and insurance",
  "53": "Real estate and rental and leasing",
  "54": "Professional, scientific, and technical services",
  "55": "Management of companies and enterprises",
  "56": "Administrative and support and waste management",
  "61": "Educational services",
  "62": "Health care and social assistance",
  "71": "Arts, entertainment, and recreation",
  "72": "Accommodation and food services",
  "81": "Other services",
  "92": "Public administration",
  unknown: "NAICS sector not stored",
};

export type OshaOutcomeStatsRow = {
  dimension: string;
  dimension_key: string;
  citations: number;
  deleted: number;
  contested: number;
  non_deleted: number;
  penalty_base: number;
  unchanged: number;
  reduced_above_zero: number;
  reduced_to_zero: number;
  increased: number;
  current_missing: number;
  initial_penalty_sum: string | null;
  current_penalty_sum: string | null;
  compared_initial_sum: string | null;
  compared_current_sum: string | null;
  reduced_count: number;
  median_dollar_reduction: string | null;
  avg_dollar_reduction: string | null;
  median_pct_reduction: string | null;
  avg_pct_reduction: string | null;
  computed_at: string;
};

export type OshaCitationOutcomeKey =
  | "unchanged"
  | "reduced_above_zero"
  | "reduced_to_zero"
  | "increased"
  | "current_missing"
  | "deleted";

export const OSHA_OUTCOME_LABELS: Record<OshaCitationOutcomeKey, string> = {
  unchanged: "Unchanged",
  reduced_above_zero: "Reduced but above $0",
  reduced_to_zero: "Reduced to $0",
  increased: "Increased",
  current_missing: "Current penalty not stored",
  deleted: "Deleted by OSHA",
};

export function isOshaDeleted(deleteFlag: string | null | undefined): boolean {
  return (deleteFlag ?? "").trim().toUpperCase() === "X";
}

export function isOshaContested(contestDate: string | null | undefined): boolean {
  if (!contestDate) return false;
  const value = contestDate.trim();
  return value !== "" && value.toLowerCase() !== "nat";
}

export function formatStoredPenalty(value: string | number | null | undefined): string {
  const amount = parseMoney(value);
  if (amount === null) return "Not reported";
  return formatMoney(amount) ?? "Not reported";
}

export function formatShare(part: number, whole: number): string {
  if (!whole) return "—";
  const pct = (part / whole) * 100;
  return `${pct.toFixed(1)}%`;
}

export function formatPctReduction(value: string | number | null | undefined): string {
  const amount = parseMoney(value);
  if (amount === null) return "—";
  return `${(amount * 100).toFixed(1)}%`;
}

export function naicsSectorLabel(key: string): string {
  return OSHA_NAICS_SECTORS[key] ? `${OSHA_NAICS_SECTORS[key]} (${key})` : key;
}

export function violationTypeLabel(key: string): string {
  if (key === "unknown") return "Type not stored";
  const label = OSHA_VIOLATION_TYPES[key.trim().toUpperCase()];
  return label ? `${label} (${key})` : key;
}

export function outcomeRows(stats: OshaOutcomeStatsRow): Array<{
  key: OshaCitationOutcomeKey;
  label: string;
  count: number;
  shareOfCitations: string;
  shareOfPenaltyBase: string | null;
}> {
  return [
    {
      key: "unchanged",
      label: OSHA_OUTCOME_LABELS.unchanged,
      count: stats.unchanged,
      shareOfCitations: formatShare(stats.unchanged, stats.citations),
      shareOfPenaltyBase: formatShare(stats.unchanged, stats.penalty_base),
    },
    {
      key: "reduced_above_zero",
      label: OSHA_OUTCOME_LABELS.reduced_above_zero,
      count: stats.reduced_above_zero,
      shareOfCitations: formatShare(stats.reduced_above_zero, stats.citations),
      shareOfPenaltyBase: formatShare(stats.reduced_above_zero, stats.penalty_base),
    },
    {
      key: "reduced_to_zero",
      label: OSHA_OUTCOME_LABELS.reduced_to_zero,
      count: stats.reduced_to_zero,
      shareOfCitations: formatShare(stats.reduced_to_zero, stats.citations),
      shareOfPenaltyBase: formatShare(stats.reduced_to_zero, stats.penalty_base),
    },
    {
      key: "increased",
      label: OSHA_OUTCOME_LABELS.increased,
      count: stats.increased,
      shareOfCitations: formatShare(stats.increased, stats.citations),
      shareOfPenaltyBase: formatShare(stats.increased, stats.penalty_base),
    },
    {
      key: "current_missing",
      label: OSHA_OUTCOME_LABELS.current_missing,
      count: stats.current_missing,
      shareOfCitations: formatShare(stats.current_missing, stats.citations),
      shareOfPenaltyBase: formatShare(stats.current_missing, stats.penalty_base),
    },
    {
      key: "deleted",
      label: OSHA_OUTCOME_LABELS.deleted,
      count: stats.deleted,
      shareOfCitations: formatShare(stats.deleted, stats.citations),
      shareOfPenaltyBase: null,
    },
  ];
}

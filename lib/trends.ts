import { US_STATES } from "@/lib/constants";
import { firstParam, parseState, type SearchParamValue } from "@/lib/filters";

export const TRENDS_SOURCES = [
  "NRC",
  "BSEE",
  "PHMSA",
  "EPA_RMP",
  "EPA",
  "CSB",
  "NTSB",
  "OSHA",
] as const;

export type TrendsSource = (typeof TRENDS_SOURCES)[number];

export const TRENDS_SOURCE_META: Record<
  TrendsSource,
  { label: string; shortLabel: string; hasPenalties: boolean; hasCost: boolean; hasNaics: boolean }
> = {
  NRC: {
    label: "National Response Center",
    shortLabel: "NRC",
    hasPenalties: false,
    hasCost: false,
    hasNaics: false,
  },
  BSEE: {
    label: "Bureau of Safety and Environmental Enforcement",
    shortLabel: "BSEE",
    hasPenalties: false,
    hasCost: false,
    hasNaics: false,
  },
  PHMSA: {
    label: "Pipeline and Hazardous Materials Safety Administration",
    shortLabel: "PHMSA",
    hasPenalties: true,
    hasCost: true,
    hasNaics: false,
  },
  EPA_RMP: {
    label: "EPA Risk Management Program",
    shortLabel: "EPA RMP",
    hasPenalties: false,
    hasCost: true,
    hasNaics: false,
  },
  EPA: {
    label: "EPA civil enforcement cases",
    shortLabel: "EPA",
    hasPenalties: true,
    hasCost: false,
    hasNaics: true,
  },
  CSB: {
    label: "U.S. Chemical Safety and Hazard Investigation Board",
    shortLabel: "CSB",
    hasPenalties: false,
    hasCost: false,
    hasNaics: false,
  },
  NTSB: {
    label: "National Transportation Safety Board (Pipeline)",
    shortLabel: "NTSB Pipeline",
    hasPenalties: false,
    hasCost: false,
    hasNaics: false,
  },
  OSHA: {
    label: "Occupational Safety and Health Administration",
    shortLabel: "OSHA",
    hasPenalties: true,
    hasCost: false,
    hasNaics: true,
  },
};

export const TRENDS_SOURCE_COLORS: Record<TrendsSource, string> = {
  NRC: "#8a8176",
  BSEE: "#1d4463",
  PHMSA: "#8a3b12",
  EPA_RMP: "#2d5424",
  EPA: "#3d6b32",
  CSB: "#1d4f45",
  NTSB: "#353066",
  OSHA: "#7a3d12",
};

export const NAICS_SECTORS: Record<string, string> = {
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

export const NAICS_SECTOR_CODES = Object.keys(NAICS_SECTORS);

export const TRENDS_DEFAULT_YEAR_FROM = 1990;
export const TRENDS_INDUSTRY_YEAR_FROM = 2010;
export const OSHA_NAICS_MISSING_SHARE = "58.6%";
export const TRENDS_YEAR_MIN = 1970;
export const TRENDS_YEAR_MAX = 2027;

export type TrendsFilters = {
  agency?: TrendsSource;
  state?: string;
  from?: number;
  to?: number;
  naics?: string;
};

export type TrendsYearRow = {
  source: TrendsSource;
  year: number;
  state: string;
  naics_sector: string;
  record_count: number;
  penalty_usd: string | null;
  proposed_penalty_usd: string | null;
  reported_cost_usd: string | null;
  fatalities: number;
};

export type TrendsPenaltyRank = {
  source: TrendsSource;
  company_key: string;
  company_name: string;
  company_slug: string | null;
  penalty_usd: string;
  proposed_penalty_usd: string | null;
  record_count: number;
};

export function parseTrendsSource(value: SearchParamValue): TrendsSource | undefined {
  const raw = firstParam(value)?.trim();
  if (!raw) return undefined;
  const upper = raw.toUpperCase().replaceAll("-", "_");
  if ((TRENDS_SOURCES as readonly string[]).includes(upper)) {
    return upper as TrendsSource;
  }
  if (raw.toLowerCase() === "epa-rmp" || raw.toLowerCase() === "eparmi") return "EPA_RMP";
  if (raw.toLowerCase() === "ntsb-pipeline") return "NTSB";
  return undefined;
}

export function parseYearBound(value: SearchParamValue): number | undefined {
  const raw = firstParam(value)?.trim();
  if (!raw) return undefined;
  const year = Number.parseInt(raw, 10);
  if (!Number.isFinite(year) || year < TRENDS_YEAR_MIN || year > TRENDS_YEAR_MAX) {
    return undefined;
  }
  return year;
}

export function parseNaicsSector(value: SearchParamValue): string | undefined {
  const raw = firstParam(value)?.trim();
  if (!raw) return undefined;
  return NAICS_SECTOR_CODES.includes(raw) ? raw : undefined;
}

export function parseTrendsFilters(params: {
  agency?: SearchParamValue;
  state?: SearchParamValue;
  from?: SearchParamValue;
  to?: SearchParamValue;
  naics?: SearchParamValue;
}): TrendsFilters {
  const naics = parseNaicsSector(params.naics);
  let from = parseYearBound(params.from);
  const to = parseYearBound(params.to);
  if (naics && from === undefined) {
    from = TRENDS_INDUSTRY_YEAR_FROM;
  }
  if (from !== undefined && to !== undefined && from > to) {
    return { agency: parseTrendsSource(params.agency), state: parseState(params.state), from: to, to: from, naics };
  }
  return {
    agency: parseTrendsSource(params.agency),
    state: parseState(params.state),
    from,
    to,
    naics,
  };
}

export function trendsFiltersAreActive(filters: TrendsFilters): boolean {
  return Boolean(filters.agency || filters.state || filters.from || filters.to || filters.naics);
}

export function effectiveYearFrom(filters: TrendsFilters): number {
  if (filters.from !== undefined) return filters.from;
  if (filters.naics) return TRENDS_INDUSTRY_YEAR_FROM;
  return TRENDS_DEFAULT_YEAR_FROM;
}

export function effectiveYearTo(filters: TrendsFilters): number {
  return filters.to ?? TRENDS_YEAR_MAX;
}

export function sourcesForFilter(filters: TrendsFilters): TrendsSource[] {
  if (filters.agency) return [filters.agency];
  if (filters.naics) return TRENDS_SOURCES.filter((source) => TRENDS_SOURCE_META[source].hasNaics);
  return [...TRENDS_SOURCES];
}

export function naicsSectorLabel(key: string): string {
  return NAICS_SECTORS[key] ? `${NAICS_SECTORS[key]} (${key})` : key;
}

export function isKnownState(value: string): boolean {
  return (US_STATES as readonly string[]).includes(value);
}

export function rankingNote(source: TrendsSource): string {
  if (source === "PHMSA") {
    return "Company rows use the operator name stored on each PHMSA filing. Operators sharing PHMSA safety programs may appear as separate rows when the stored names differ. Amounts are proposed civil penalties, with assessed amounts beside them.";
  }
  if (source === "OSHA") {
    return "OSHA rows use the establishment name stored on each inspection. Current citation penalties exclude citations OSHA marked deleted.";
  }
  if (source === "EPA") {
    return "EPA rows use one stored defendant name per case so a case penalty is counted once. Latest EPA TRI reported parent names are not used for these rankings.";
  }
  return "This source does not store penalty amounts in the loaded extract.";
}

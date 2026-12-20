import {
  AGENCY_PAIRS,
  AGENCY_SLUGS,
  ALL_AGENCIES,
  RECORD_TYPES,
  US_STATES,
  type AgencyCode,
  type AgencyFilter,
  type RecordType,
} from "@/lib/constants";

export type SearchParamValue = string | string[] | undefined;

export function firstParam(value: SearchParamValue): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export function parseAgencyFilter(value: SearchParamValue): AgencyFilter {
  const raw = firstParam(value)?.trim();
  if (!raw || raw === "verified" || raw === "all" || raw === "all-verified") {
    return "verified";
  }
  const upper = raw.toUpperCase().replaceAll("-", "_");
  if ((ALL_AGENCIES as readonly string[]).includes(upper)) {
    return upper as AgencyCode;
  }
  const fromSlug = AGENCY_SLUGS[raw.toLowerCase()];
  return fromSlug ?? "verified";
}

export function parseRecordType(value: SearchParamValue): RecordType | undefined {
  const raw = firstParam(value)?.trim().toLowerCase();
  if (!raw) return undefined;
  return (RECORD_TYPES as readonly string[]).includes(raw)
    ? (raw as RecordType)
    : undefined;
}

export function parseState(value: SearchParamValue): string | undefined {
  const raw = firstParam(value)?.trim().toUpperCase();
  if (!raw) return undefined;
  return (US_STATES as readonly string[]).includes(raw) ? raw : undefined;
}

export function parseQuery(value: SearchParamValue): string | undefined {
  const raw = firstParam(value)?.trim();
  if (!raw) return undefined;
  return raw.slice(0, 200);
}

export function parseConfidence(
  value: SearchParamValue,
): "high" | "medium" | undefined {
  const raw = firstParam(value)?.trim().toLowerCase();
  if (raw === "high" || raw === "medium") return raw;
  return undefined;
}

export function parseAgencyPair(value: SearchParamValue): string | undefined {
  const raw = firstParam(value)?.trim().toUpperCase().replaceAll("-", "_").replaceAll("↔", "_");
  if (!raw) return undefined;
  return AGENCY_PAIRS.some((pair) => pair.value === raw) ? raw : undefined;
}

export function parseMultiAgency(value: SearchParamValue): boolean {
  const raw = firstParam(value)?.trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "multi";
}

export function parseFlag(value: SearchParamValue): boolean {
  const raw = firstParam(value)?.trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}

export function parseRecommendationStatus(
  value: SearchParamValue,
): "open" | "closed" | undefined {
  const raw = firstParam(value)?.trim().toLowerCase();
  if (raw === "open" || raw === "closed") return raw;
  return undefined;
}

export function agenciesForFilter(filter: AgencyFilter): AgencyCode[] | null {
  if (filter === "verified") return null;
  return [filter];
}

export function isVerifiedAgency(code: string): boolean {
  return code !== "NRC" && (ALL_AGENCIES as readonly string[]).includes(code);
}

export type RecordFeedFilters = {
  agency: AgencyFilter;
  q?: string;
  state?: string;
  type?: RecordType;
  fatalities?: boolean;
  injuries?: boolean;
  cost?: boolean;
  penalty?: boolean;
  page: number;
};

export function parseRecordFeedFilters(params: {
  agency?: SearchParamValue;
  q?: SearchParamValue;
  state?: SearchParamValue;
  type?: SearchParamValue;
  fatalities?: SearchParamValue;
  injuries?: SearchParamValue;
  cost?: SearchParamValue;
  penalty?: SearchParamValue;
  page?: SearchParamValue;
}): RecordFeedFilters {
  return {
    agency: parseAgencyFilter(params.agency),
    q: parseQuery(params.q),
    state: parseState(params.state),
    type: parseRecordType(params.type),
    fatalities: parseFlag(params.fatalities) || undefined,
    injuries: parseFlag(params.injuries) || undefined,
    cost: parseFlag(params.cost) || undefined,
    penalty: parseFlag(params.penalty) || undefined,
    page: Number.parseInt(firstParam(params.page) ?? "1", 10) || 1,
  };
}

export function canUsePrecomputedRecordCount(filters: RecordFeedFilters): boolean {
  return (
    !filters.q &&
    !filters.state &&
    !filters.type &&
    !filters.fatalities &&
    !filters.injuries &&
    !filters.cost &&
    !filters.penalty
  );
}

export function recordFeedQueryParams(
  filters: RecordFeedFilters,
): Record<string, string | undefined> {
  return {
    agency: filters.agency === "verified" ? undefined : filters.agency,
    q: filters.q,
    state: filters.state,
    type: filters.type,
    fatalities: filters.fatalities ? "1" : undefined,
    injuries: filters.injuries ? "1" : undefined,
    cost: filters.cost ? "1" : undefined,
    penalty: filters.penalty ? "1" : undefined,
  };
}

export function canUsePrecomputedLinkCount(filters: {
  pair?: string;
  confidence?: string;
  state?: string;
}): boolean {
  return !filters.state;
}

import { firstParam, parseState, type SearchParamValue } from "@/lib/filters";
import { clampHasMorePage } from "@/lib/has-more";
import { DOJ_PAGE_SIZE } from "@/lib/epa-outcomes";

export type EpaDojFilters = {
  state?: string;
  year?: number;
  outcome?: string;
  statute?: string;
  caseNumber?: string;
  docket?: string;
  page: number;
};

function parseCode(value: SearchParamValue, pattern: RegExp, max = 40): string | undefined {
  const raw = firstParam(value)?.trim();
  if (!raw) return undefined;
  return pattern.test(raw) ? raw.slice(0, max) : undefined;
}

export function parseEpaDojFilters(params: {
  state?: SearchParamValue;
  year?: SearchParamValue;
  outcome?: SearchParamValue;
  statute?: SearchParamValue;
  case_number?: SearchParamValue;
  docket?: SearchParamValue;
  page?: SearchParamValue;
}): EpaDojFilters {
  const yearRaw = firstParam(params.year)?.trim();
  const year = yearRaw && /^\d{4}$/.test(yearRaw) ? Number(yearRaw) : undefined;
  const outcomeRaw = firstParam(params.outcome)?.trim();
  return {
    state: parseState(params.state),
    year: year && year >= 1971 && year <= 2030 ? year : undefined,
    outcome: outcomeRaw ? outcomeRaw.slice(0, 80) : undefined,
    statute: parseCode(params.statute, /^[A-Za-z]{2,8}$/, 8)?.toUpperCase(),
    caseNumber: parseCode(params.case_number, /^[A-Za-z0-9-]{3,40}$/, 40),
    docket: parseCode(params.docket, /^[A-Za-z0-9:./-]{3,60}$/, 60),
    page: clampHasMorePage(Number.parseInt(firstParam(params.page) ?? "1", 10) || 1, 200),
  };
}

export function dojFiltersAreActive(filters: EpaDojFilters): boolean {
  return Boolean(
    filters.state || filters.year || filters.outcome || filters.statute || filters.caseNumber || filters.docket,
  );
}

export { DOJ_PAGE_SIZE };

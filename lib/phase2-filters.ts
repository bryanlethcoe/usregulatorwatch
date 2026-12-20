import { PAGE_SIZE } from "@/lib/constants";
import { firstParam, parseFlag, parseQuery, parseState, type SearchParamValue } from "@/lib/filters";
import { clampHasMorePage } from "@/lib/has-more";
import { parseParentSlug } from "@/lib/parents";
import { parseDatePrefix } from "@/lib/source-dates";

export type ParentListFilters = {
  q?: string;
  state?: string;
  activeSince2020?: boolean;
  multiAgency?: boolean;
  page: number;
};

export type OshaView = "inspections" | "severe" | "accidents";

export type OshaListFilters = {
  view: OshaView;
  state?: string;
  activityNr?: string;
  naics?: string;
  sic?: string;
  inspType?: string;
  openYear?: string;
  page: number;
};

export type EpaView = "facilities" | "tri" | "cases";

export type EpaListFilters = {
  view: EpaView;
  state?: string;
  registryId?: string;
  naics?: string;
  minPenalty?: number;
  year?: number;
  cas?: string;
  chemical?: string;
  parent?: string;
  parentSlug?: string;
  caseNumber?: string;
  activityId?: string;
  region?: string;
  page: number;
};

function parseCode(value: SearchParamValue, pattern: RegExp, max = 20): string | undefined {
  const raw = firstParam(value)?.trim();
  if (!raw) return undefined;
  return pattern.test(raw) ? raw.slice(0, max) : undefined;
}

export function parseParentListFilters(params: {
  q?: SearchParamValue;
  state?: SearchParamValue;
  active?: SearchParamValue;
  multi?: SearchParamValue;
  page?: SearchParamValue;
}): ParentListFilters {
  return {
    q: parseQuery(params.q),
    state: parseState(params.state),
    activeSince2020: parseFlag(params.active) || undefined,
    multiAgency: parseFlag(params.multi) || undefined,
    page: clampHasMorePage(Number.parseInt(firstParam(params.page) ?? "1", 10) || 1, 200),
  };
}

export function parseOshaListFilters(params: {
  view?: SearchParamValue;
  state?: SearchParamValue;
  activity_nr?: SearchParamValue;
  naics?: SearchParamValue;
  sic?: SearchParamValue;
  insp_type?: SearchParamValue;
  year?: SearchParamValue;
  page?: SearchParamValue;
}): OshaListFilters {
  const viewRaw = firstParam(params.view)?.trim().toLowerCase();
  const view: OshaView =
    viewRaw === "severe" || viewRaw === "accidents" ? viewRaw : "inspections";
  const filters: OshaListFilters = {
    view,
    state: parseState(params.state),
    activityNr: parseCode(params.activity_nr, /^\d{3,12}$/),
    naics: parseCode(params.naics, /^\d{2,6}$/),
    sic: parseCode(params.sic, /^\d{2,4}$/),
    inspType: parseCode(params.insp_type, /^[A-Za-z]$/, 1)?.toUpperCase(),
    openYear: parseDatePrefix(firstParam(params.year)),
    page: clampHasMorePage(Number.parseInt(firstParam(params.page) ?? "1", 10) || 1),
  };
  const hasIndexedBound = Boolean(
    filters.state || filters.activityNr || filters.naics || filters.sic || filters.openYear,
  );
  // Unfiltered ORDER BY open_date on 5.2M inspections becomes a sequential scan.
  // Default the hub to the current reporting year so the open_date index can be used.
  if (!hasIndexedBound && (view === "inspections" || view === "accidents")) {
    filters.openYear = "2026";
  }
  return filters;
}

export function parseEpaListFilters(params: {
  view?: SearchParamValue;
  state?: SearchParamValue;
  registry_id?: SearchParamValue;
  naics?: SearchParamValue;
  min_penalty?: SearchParamValue;
  year?: SearchParamValue;
  cas?: SearchParamValue;
  chemical?: SearchParamValue;
  parent?: SearchParamValue;
  parent_slug?: SearchParamValue;
  case_number?: SearchParamValue;
  activity_id?: SearchParamValue;
  region?: SearchParamValue;
  page?: SearchParamValue;
}): EpaListFilters {
  const viewRaw = firstParam(params.view)?.trim().toLowerCase();
  const view: EpaView = viewRaw === "tri" || viewRaw === "cases" ? viewRaw : "facilities";
  const yearRaw = firstParam(params.year)?.trim();
  const year = yearRaw && /^\d{4}$/.test(yearRaw) ? Number(yearRaw) : undefined;
  const minRaw = firstParam(params.min_penalty)?.trim();
  const minPenalty = minRaw && /^\d+(\.\d+)?$/.test(minRaw) ? Number(minRaw) : undefined;
  return {
    view,
    state: parseState(params.state),
    registryId: parseCode(params.registry_id, /^\d{6,15}$/, 15),
    naics: parseCode(params.naics, /^\d{2,6}$/),
    minPenalty: minPenalty && minPenalty > 0 ? minPenalty : undefined,
    year: year && year >= 1987 && year <= 2030 ? year : undefined,
    cas: parseCode(params.cas, /^[A-Za-z0-9-]{2,20}$/, 20),
    chemical: parseQuery(params.chemical),
    parent: parseQuery(params.parent),
    parentSlug: parseParentSlug(firstParam(params.parent_slug)),
    caseNumber: parseCode(params.case_number, /^[A-Za-z0-9-]{3,40}$/, 40),
    activityId: parseCode(params.activity_id, /^\d{3,20}$/, 20),
    region: parseCode(params.region, /^\d{1,2}$/, 2),
    page: clampHasMorePage(Number.parseInt(firstParam(params.page) ?? "1", 10) || 1),
  };
}

export function triQueryIsBounded(filters: EpaListFilters): boolean {
  return Boolean(
    filters.year ||
      filters.state ||
      filters.cas ||
      filters.parent ||
      filters.parentSlug ||
      filters.registryId,
  );
}

export { PAGE_SIZE };

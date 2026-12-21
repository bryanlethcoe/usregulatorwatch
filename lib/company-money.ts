import type { AgencyCode } from "@/lib/constants";
import { formatMoney, hasPositiveMoney, parseMoney } from "@/lib/format";

export const NOT_REPORTED_MONEY = {
  value: "—",
  hint: "Not reported",
} as const;

export type CompanyMoneyKpi = {
  value: string;
  hint?: string;
};

const NON_COST_AGENCIES = new Set<AgencyCode>(["NRC", "BSEE"]);

export function companyHasNrcOrBsee(agencies: readonly AgencyCode[]): boolean {
  return agencies.includes("NRC") || agencies.includes("BSEE");
}

function onlyNonCostAgencies(agencies: readonly AgencyCode[]): boolean {
  return agencies.length > 0 && agencies.every((agency) => NON_COST_AGENCIES.has(agency));
}

export function formatCompanyCostKpi(input: {
  total: string | number | null | undefined;
  recordsWithReportedCost: number;
  agencies: readonly AgencyCode[];
}): CompanyMoneyKpi {
  if (hasPositiveMoney(input.total)) {
    return { value: formatMoney(input.total) ?? "—" };
  }

  const total = parseMoney(input.total);
  if (input.recordsWithReportedCost === 0) {
    return NOT_REPORTED_MONEY;
  }
  if ((total === null || total === 0) && onlyNonCostAgencies(input.agencies)) {
    return NOT_REPORTED_MONEY;
  }
  return { value: formatMoney(input.total) ?? "$0" };
}

export function formatCompanyPenaltyKpi(input: {
  total: string | number | null | undefined;
  recordsWithPenalty: number;
}): CompanyMoneyKpi {
  if (hasPositiveMoney(input.total)) {
    return { value: formatMoney(input.total) ?? "—" };
  }
  if (input.recordsWithPenalty === 0) {
    return NOT_REPORTED_MONEY;
  }
  return { value: formatMoney(input.total) ?? "$0" };
}

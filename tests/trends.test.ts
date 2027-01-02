import { describe, expect, it } from "vitest";
import { formatMoney } from "@/lib/format";
import {
  OSHA_NAICS_MISSING_SHARE,
  TRENDS_INDUSTRY_YEAR_FROM,
  effectiveYearFrom,
  parseTrendsFilters,
  rankingNote,
  sourcesForFilter,
  trendsFiltersAreActive,
} from "@/lib/trends";
import { rollupYearCounts, rollupYearMoney } from "@/lib/trends-queries";

describe("trends filters", () => {
  it("defaults industry views to 2010 onward", () => {
    const filters = parseTrendsFilters({ naics: "23" });
    expect(filters.naics).toBe("23");
    expect(filters.from).toBe(TRENDS_INDUSTRY_YEAR_FROM);
    expect(effectiveYearFrom(filters)).toBe(2010);
    expect(sourcesForFilter(filters)).toEqual(["EPA", "OSHA"]);
  });

  it("treats unfiltered trends as inactive and keeps source filters", () => {
    expect(trendsFiltersAreActive(parseTrendsFilters({}))).toBe(false);
    expect(parseTrendsFilters({ agency: "osha" }).agency).toBe("OSHA");
    expect(parseTrendsFilters({ agency: "epa-rmp" }).agency).toBe("EPA_RMP");
    expect(parseTrendsFilters({ state: "tx", from: "2015", to: "2020" })).toMatchObject({
      state: "TX",
      from: 2015,
      to: 2020,
    });
  });

  it("rolls yearly counts and keeps cost and penalties in separate series", () => {
    const rows = [
      {
        source: "PHMSA" as const,
        year: 2018,
        state: "TX",
        naics_sector: "",
        record_count: 10,
        penalty_usd: "1000",
        proposed_penalty_usd: "1500",
        reported_cost_usd: "2000000",
        fatalities: 1,
      },
      {
        source: "OSHA" as const,
        year: 2018,
        state: "TX",
        naics_sector: "23",
        record_count: 4,
        penalty_usd: "800",
        proposed_penalty_usd: null,
        reported_cost_usd: null,
        fatalities: 0,
      },
    ];
    const counts = rollupYearCounts(rows, ["PHMSA", "OSHA"]);
    expect(counts).toEqual([
      { year: 2018, values: { PHMSA: 10, OSHA: 4 }, total: 14 },
    ]);
    const costs = rollupYearMoney(rows, "reported_cost_usd", ["PHMSA"]);
    const penalties = rollupYearMoney(rows, "penalty_usd", ["PHMSA", "OSHA"]);
    expect(costs[0]?.total).toBe(2_000_000);
    expect(penalties[0]?.total).toBe(1_800);
    expect(formatMoney(costs[0]?.total)).toBe("$2M");
    expect(formatMoney(penalties[0]?.total)).toBe("$1.8K");
  });

  it("uses operators-sharing wording and the OSHA NAICS coverage note", () => {
    expect(rankingNote("PHMSA")).toContain("Operators sharing PHMSA safety programs");
    expect(rankingNote("PHMSA")).not.toMatch(/owned by/i);
    expect(OSHA_NAICS_MISSING_SHARE).toBe("58.6%");
  });
});

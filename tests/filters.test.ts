import { describe, expect, it } from "vitest";
import {
  canUsePrecomputedRecordCount,
  parseAgencyFilter,
  parseAgencyPair,
  parseQuery,
  parseRecordFeedFilters,
  parseRecordType,
  parseState,
} from "@/lib/filters";
import { buildRecordWhere } from "@/lib/queries";

describe("query filters", () => {
  it("defaults the homepage feed to verified agencies and keeps NRC explicit", () => {
    expect(parseAgencyFilter(undefined)).toBe("verified");
    expect(parseAgencyFilter("all")).toBe("verified");
    expect(parseAgencyFilter("NRC")).toBe("NRC");
    expect(parseAgencyFilter("epa-rmp")).toBe("EPA_RMP");
    expect(parseAgencyFilter("CSB")).toBe("CSB");
  });

  it("accepts only known record types, states, and search text", () => {
    expect(parseRecordType("incident")).toBe("incident");
    expect(parseRecordType("rumor")).toBeUndefined();
    expect(parseState("tx")).toBe("TX");
    expect(parseState("Texas")).toBeUndefined();
    expect(parseQuery("  valero  ")).toBe("valero");
    expect(parseAgencyPair("CSB_EPA_RMP")).toBe("CSB_EPA_RMP");
    expect(parseAgencyPair("FOO_BAR")).toBeUndefined();
  });

  it("uses precomputed counts only when the feed is otherwise unfiltered", () => {
    expect(
      canUsePrecomputedRecordCount({ agency: "verified", page: 1 }),
    ).toBe(true);
    expect(
      canUsePrecomputedRecordCount({ agency: "NRC", page: 1 }),
    ).toBe(true);
    expect(
      canUsePrecomputedRecordCount({ agency: "verified", page: 1, state: "TX" }),
    ).toBe(false);
    expect(
      canUsePrecomputedRecordCount({ agency: "CSB", page: 1, q: "valero" }),
    ).toBe(false);
    expect(
      canUsePrecomputedRecordCount({ agency: "verified", page: 1, fatalities: true }),
    ).toBe(false);
  });

  it("builds parameterized SQL that excludes NRC on the default verified feed", () => {
    const verified = buildRecordWhere(parseRecordFeedFilters({}));
    expect(verified.where).toContain("r.agency <> 'NRC'");
    expect(verified.params).toEqual([]);

    const nrc = buildRecordWhere(parseRecordFeedFilters({ agency: "NRC", state: "TX", q: "pipeline" }));
    expect(nrc.where).toContain("r.agency = $1");
    expect(nrc.where).toContain("r.state = $2");
    expect(nrc.where).toContain("search_tsv @@ websearch_to_tsquery");
    expect(nrc.params).toEqual(["NRC", "TX", "pipeline"]);
  });

  it("adds KPI filters and optional docket-title search without scanning unrelated tables by default", () => {
    const kpi = buildRecordWhere(
      parseRecordFeedFilters({ fatalities: "1", cost: "1" }),
    );
    expect(kpi.where).toContain("COALESCE(r.fatalities, 0) > 0");
    expect(kpi.where).toContain("r.reported_cost_usd > 0");

    const docketSearch = buildRecordWhere(
      parseRecordFeedFilters({ q: "pipeline schematic" }),
      "r",
      { searchDocketTitles: true },
    );
    expect(docketSearch.where).toContain("ntsb_docket_items");
    expect(docketSearch.where).toContain("d.search_tsv @@ websearch_to_tsquery");
    expect(docketSearch.params).toEqual(["pipeline schematic"]);
  });
});

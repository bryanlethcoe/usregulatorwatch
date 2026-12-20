import { describe, expect, it } from "vitest";
import { formatMoney } from "@/lib/format";
import { splitHasMore, showingHasMoreLabel } from "@/lib/has-more";
import {
  latestTriParentLabel,
  parentRollupBadgeLabel,
  parseParentSlug,
  shouldShowParentBadge,
  slugifyParentName,
} from "@/lib/parents";
import { EPA_ROW_COUNT, OSHA_ROW_COUNT, PHASE2_TOTAL_ROWS } from "@/lib/phase2-counts";
import {
  parseEpaListFilters,
  parseOshaListFilters,
  parseParentListFilters,
  triQueryIsBounded,
} from "@/lib/phase2-filters";
import {
  datePrefixRange,
  formatSourceDate,
  parseDatePrefix,
  stateNameFromCode,
} from "@/lib/source-dates";

describe("Phase 2 date helpers", () => {
  it("normalizes OSHA timestamps, EPA US dates, and NaT blanks", () => {
    expect(formatSourceDate("2026-12-10 00:00:00+00:00")).toBe("2026-12-10");
    expect(formatSourceDate("12/31/2025")).toBe("2025-12-31");
    expect(formatSourceDate("1/3/2015")).toBe("2015-01-03");
    expect(formatSourceDate("NaT")).toBe("Date unknown");
    expect(formatSourceDate(null)).toBe("Date unknown");
  });

  it("builds indexed date-prefix ranges", () => {
    expect(parseDatePrefix("2026-12")).toBe("2026-12");
    expect(datePrefixRange("2026")).toEqual({ start: "2026", end: "2027" });
    expect(datePrefixRange("2026-12")).toEqual({ start: "2026-12", end: "2027-01" });
    expect(stateNameFromCode("LA")).toBe("LOUISIANA");
  });
});

describe("parent slug and wording helpers", () => {
  it("slugifies parent names and labels TRI relationships without ownership claims", () => {
    expect(slugifyParentName("DOW INC")).toBe("dow-inc");
    expect(slugifyParentName("E I DU PONT DE NEMOURS & CO")).toBe("e-i-du-pont-de-nemours-and-co");
    expect(parseParentSlug("dow-inc")).toBe("dow-inc");
    expect(parseParentSlug("DOW INC")).toBeUndefined();
    expect(latestTriParentLabel(2025)).toBe("Latest EPA TRI reported parent (2025)");
    expect(parentRollupBadgeLabel("DOW INC")).toBe("EPA TRI parent rollup: DOW INC");
    expect(latestTriParentLabel(2025).toLowerCase()).not.toContain("owned");
  });

  it("shows high and medium badges, plus CSB alias matches stored as low", () => {
    expect(shouldShowParentBadge({ entityType: "record", agency: "EPA_RMP", confidence: "high" })).toBe(true);
    expect(shouldShowParentBadge({ entityType: "company_profile", confidence: "medium" })).toBe(true);
    expect(shouldShowParentBadge({ entityType: "company_profile", confidence: "low" })).toBe(false);
    expect(
      shouldShowParentBadge({
        entityType: "record",
        agency: "CSB",
        confidence: "low",
      }),
    ).toBe(true);
  });
});

describe("Phase 2 filter parsers and query bounds", () => {
  it("parses parent, OSHA, and EPA filters from search params", () => {
    expect(parseParentListFilters({ q: "Dow", active: "1", multi: "1", state: "la" })).toMatchObject({
      q: "Dow",
      state: "LA",
      activeSince2020: true,
      multiAgency: true,
    });
    expect(parseOshaListFilters({ activity_nr: "348951260", year: "2026", view: "severe" })).toMatchObject({
      activityNr: "348951260",
      openYear: "2026",
      view: "severe",
    });
    expect(parseOshaListFilters({})).toMatchObject({ view: "inspections", openYear: "2026" });
    expect(parseEpaListFilters({ view: "tri", year: "2024", cas: "110-54-3" })).toMatchObject({
      view: "tri",
      year: 2024,
      cas: "110-54-3",
    });
  });

  it("requires an indexed TRI bound before scanning release rows", () => {
    expect(triQueryIsBounded(parseEpaListFilters({ view: "tri" }))).toBe(false);
    expect(triQueryIsBounded(parseEpaListFilters({ view: "tri", year: "2024" }))).toBe(true);
    expect(triQueryIsBounded(parseEpaListFilters({ view: "tri", parent_slug: "dow-inc" }))).toBe(true);
  });
});

describe("has-more pagination and static counts", () => {
  it("uses LIMIT N+1 pages without needing a full COUNT(*)", () => {
    const page = splitHasMore([1, 2, 3, 4], 3, 1);
    expect(page.rows).toEqual([1, 2, 3]);
    expect(page.hasMore).toBe(true);
    expect(showingHasMoreLabel(1, 3, true, 10)).toBe("Showing 1–3");
  });

  it("keeps loaded Phase 2 totals aligned with the handoff files", () => {
    expect(OSHA_ROW_COUNT).toBe(20_177_144);
    expect(EPA_ROW_COUNT).toBe(28_211_708);
    expect(PHASE2_TOTAL_ROWS).toBe(48_388_852);
  });

  it("still formats OSHA and EPA penalties without trailing .0", () => {
    expect(formatMoney(6207)).toBe("$6.2K");
    expect(formatMoney(1_138_150)).toBe("$1.1M");
  });
});

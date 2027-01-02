import { describe, expect, it } from "vitest";
import { parseEpaDojFilters, dojFiltersAreActive } from "@/lib/epa-doj-filters";
import {
  DOJ_PAGE_SIZE,
  NO_OUTCOME_LABEL,
  echoCaseReportUrl,
  formatDays,
  formatShare,
  looksLikePersonalName,
  outcomeLabel,
  redactCaseTitle,
  redactPublicName,
  stripContactDetails,
} from "@/lib/epa-outcomes";
import { formatMoney } from "@/lib/format";

describe("EPA outcome labels", () => {
  it("shows blank outcomes as No outcome reported", () => {
    expect(outcomeLabel(null)).toBe(NO_OUTCOME_LABEL);
    expect(outcomeLabel("")).toBe(NO_OUTCOME_LABEL);
    expect(outcomeLabel("Final Order With Penalty")).toBe("Final Order With Penalty");
    expect(outcomeLabel("Unknown")).toBe("Unknown");
  });

  it("formats shares and days without dangling decimals", () => {
    expect(formatShare(16161, 137469)).toBe("11.8%");
    expect(formatShare(0, 10)).toBe("0%");
    expect(formatDays(91.4)).toBe("91 days");
    expect(formatMoney(16_400_000_000)).toBe("$16.4B");
  });
});

describe("EPA public-name redaction", () => {
  it("strips emails and phones and redacts personal names", () => {
    expect(stripContactDetails("Andrew Johnson, AJohnson@oatey.com")).toBe("Andrew Johnson");
    expect(looksLikePersonalName("JUSTIN METTLER")).toBe(true);
    expect(looksLikePersonalName("BP Exploration & Production Inc.")).toBe(false);
    expect(redactPublicName("JUSTIN METTLER")).toBe("Individual named in the source file");
    expect(redactPublicName("Caterpillar, Inc.")).toBe("Caterpillar, Inc.");
    expect(redactCaseTitle("JUSTIN METTLER ID - JUDICIAL (CWA 404)", ["JUSTIN METTLER"])).toContain(
      "Individual named in the source file",
    );
    expect(redactPublicName("JUSTIN METTLER RESIDENCE NF SALMON RIVER")).toBe(
      "Individual named in the source file RESIDENCE NF SALMON RIVER",
    );
  });
});

describe("DOJ case filters and paging", () => {
  it("parses indexed filters and keeps page size at 25", () => {
    expect(DOJ_PAGE_SIZE).toBe(25);
    expect(parseEpaDojFilters({ state: "tx", year: "2024", statute: "cwa", page: "2" })).toMatchObject({
      state: "TX",
      year: 2024,
      statute: "CWA",
      page: 2,
    });
    expect(dojFiltersAreActive(parseEpaDojFilters({}))).toBe(false);
    expect(dojFiltersAreActive(parseEpaDojFilters({ docket: "2:26-cv-00738-RSM" }))).toBe(true);
  });

  it("builds ECHO case report URLs", () => {
    expect(echoCaseReportUrl("01-2024-2076")).toBe(
      "https://echo.epa.gov/enforcement-case-report?id=01-2024-2076",
    );
  });
});

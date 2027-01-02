import { describe, expect, it } from "vitest";
import {
  isHighConfidenceOshaMatch,
  normalizeOrgName,
  oshaMatchLabel,
} from "@/lib/org-name";
import { latestTriParentLabel } from "@/lib/parents";
import {
  operatorsSharingProgramsLabel,
  relatedFacilitiesLabel,
  reportedTotalCostLabel,
} from "@/lib/profile-copy";
import { formatMoney } from "@/lib/format";

describe("organization name normalization", () => {
  it("collapses punctuation, USA variants, and trailing legal suffixes", () => {
    expect(normalizeOrgName("Chevron U.S.A. Inc.")).toBe("chevron usa");
    expect(normalizeOrgName("CHEVRON U.S.A., INC.")).toBe("chevron usa");
    expect(normalizeOrgName("ENTERPRISE PRODUCTS OPERATING LLC")).toBe(
      "enterprise products operating",
    );
    expect(normalizeOrgName("The Dow Chemical Company")).toBe("dow chemical");
  });
});

describe("OSHA high-confidence matching", () => {
  it("requires exact normalized name and the same city and state", () => {
    expect(
      isHighConfidenceOshaMatch({
        companyName: "Chevron U.S.A. Inc.",
        oshaName: "CHEVRON U.S.A., INC.",
        companyCity: "Port Arthur",
        oshaCity: "PORT ARTHUR",
        companyState: "TX",
        oshaState: "tx",
      }),
    ).toBe(true);
    expect(
      isHighConfidenceOshaMatch({
        companyName: "Chevron U.S.A. Inc.",
        oshaName: "CHEVRON U.S.A., INC.",
        companyCity: "Port Arthur",
        oshaCity: "Houston",
        companyState: "TX",
        oshaState: "TX",
      }),
    ).toBe(false);
    expect(oshaMatchLabel()).toBe("Name/address match");
  });
});

describe("profile wording", () => {
  it("avoids ownership claims and keeps TRI parent labels", () => {
    expect(relatedFacilitiesLabel()).toBe("Related facilities");
    expect(operatorsSharingProgramsLabel("CHEVRON CORP")).toContain("Operators sharing programs");
    expect(operatorsSharingProgramsLabel("CHEVRON CORP").toLowerCase()).not.toContain("owned");
    expect(latestTriParentLabel(2025)).toBe("Latest EPA TRI reported parent (2025)");
    expect(reportedTotalCostLabel()).toBe("Reported total cost");
    expect(formatMoney(2_000_000)).toBe("$2M");
  });
});

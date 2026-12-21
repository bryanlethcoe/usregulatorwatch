import { describe, expect, it } from "vitest";
import { getCompanyContextNote } from "@/lib/company-context";
import { formatCompanyCostKpi, formatCompanyPenaltyKpi } from "@/lib/company-money";
import { sourceLinkLabel } from "@/lib/source-link";

describe("sourceLinkLabel", () => {
  it("labels BSEE INC, BSEE investigation, NRC, and EPA ECHO portal links", () => {
    expect(
      sourceLinkLabel({
        agency: "BSEE",
        record_type: "enforcement",
        id: "bsee-inc-20706",
        source_url: "https://www.data.bsee.gov/Company/INCs/Default.aspx",
      }),
    ).toBe("BSEE INCs query portal (filter by operator & date)");
    expect(
      sourceLinkLabel({
        agency: "BSEE",
        record_type: "investigation",
        id: "bsee-inv-1857",
        source_url: "https://www.data.bsee.gov/Main/RawData.aspx",
      }),
    ).toBe("BSEE Raw Data portal");
    expect(
      sourceLinkLabel({
        agency: "NRC",
        record_type: "notification",
        id: "nrc-1480908",
        source_url: "https://nrc.uscg.mil/",
      }),
    ).toBe("USCG NRC FOIA data portal");
    expect(
      sourceLinkLabel({
        agency: "EPA_RMP",
        record_type: "incident",
        id: "epa-rmp-acc-1000088037",
        source_url: "https://echo.epa.gov/detailed-facility-report?fid=110069619924",
      }),
    ).toBe("EPA ECHO Detailed Facility Report");
  });

  it("keeps Official source for per-record agency pages", () => {
    expect(
      sourceLinkLabel({
        agency: "PHMSA",
        record_type: "enforcement",
        id: "phmsa-enf-42026039NOPSO",
        source_url: "https://primis.phmsa.dot.gov/enforcement-documents/example",
      }),
    ).toBe("Official source");
    expect(
      sourceLinkLabel({
        agency: "CSB",
        record_type: "incident",
        id: "csb-arre-714",
        source_url: "https://www.csb.gov/news/incident-report-rule-form-/",
      }),
    ).toBe("Official source");
    expect(
      sourceLinkLabel({
        agency: "NTSB",
        record_type: "investigation",
        id: "ntsb-pipe-pld27fr001",
        source_url: "https://www.ntsb.gov/investigations/Pages/PLD27FR001.aspx",
      }),
    ).toBe("Official source");
  });
});

describe("company money KPIs", () => {
  it("shows Not reported when no records carry dollar fields", () => {
    expect(
      formatCompanyCostKpi({
        total: "0.00",
        recordsWithReportedCost: 0,
        agencies: ["NRC", "BSEE"],
      }),
    ).toEqual({ value: "—", hint: "Not reported" });
    expect(
      formatCompanyPenaltyKpi({
        total: "0.00",
        recordsWithPenalty: 0,
      }),
    ).toEqual({ value: "—", hint: "Not reported" });
  });

  it("keeps $0 when a cost- or penalty-reporting dataset stored zeros", () => {
    expect(
      formatCompanyCostKpi({
        total: "0.00",
        recordsWithReportedCost: 3,
        agencies: ["CSB", "EPA_RMP", "NRC"],
      }),
    ).toEqual({ value: "$0" });
    expect(
      formatCompanyPenaltyKpi({
        total: "0.00",
        recordsWithPenalty: 2,
      }),
    ).toEqual({ value: "$0" });
  });

  it("formats reported totals without combining cost and penalties", () => {
    expect(
      formatCompanyCostKpi({
        total: "20000500.00",
        recordsWithReportedCost: 6,
        agencies: ["EPA_RMP"],
      }),
    ).toEqual({ value: "$20M" });
    expect(
      formatCompanyPenaltyKpi({
        total: "900000.00",
        recordsWithPenalty: 1,
      }),
    ).toEqual({ value: "$900K" });
  });
});

describe("company context notes", () => {
  it("matches the live Taylor Energy slug and hyphenated variants", () => {
    expect(getCompanyContextNote("taylor-energy")?.linkLabel).toBe(
      "DOI: Taylor Energy MC-20 Oil Spill Settlement",
    );
    expect(getCompanyContextNote("taylor-energy-company")?.href).toContain("doi.gov/restoration");
    expect(getCompanyContextNote("taylor-fresh-foods")).toBeNull();
  });
});

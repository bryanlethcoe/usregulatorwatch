import { describe, expect, it } from "vitest";
import { citedNrcReportNumbers, parsePgTextArray } from "@/lib/nrc-updates";
import { redactNarrative } from "@/lib/redact";
import { MATCH_BY_DATE_LOCATION_OPERATOR, matchLabel } from "@/lib/timeline-links";
import { itemIsOpen, overallTimelineStatus } from "@/lib/timeline-status";

describe("NRC update citations", () => {
  it("reads the Olympia PHMSA update back to the original NRC report", () => {
    expect(
      citedNrcReportNumbers(
        "///THIS IS A PHMSA UPDATE TO NRC ORIGINAL REPORT 1481200/// THE UPDATE IS AS FOLLOWS:",
        "1481390",
      ),
    ).toEqual(["1481200"]);
  });

  it("reads 48-hour updates and corrections without citing the current report", () => {
    expect(
      citedNrcReportNumbers(
        "///////THIS IS A 48-HOUR PHMSA UPDATE FOR NRC REPORT NUMBER 1296989.////////",
        "1297144",
      ),
    ).toEqual(["1296989"]);
    expect(
      citedNrcReportNumbers("///// CORRECTION TO NRC REPORT NUMBER 1295725 /////", "1295816"),
    ).toEqual(["1295725"]);
  });
});

describe("PHMSA NRC number arrays", () => {
  it("parses postgres text arrays stored on incident metadata", () => {
    expect(parsePgTextArray("{1347398,1347652}")).toEqual(["1347398", "1347652"]);
    expect(parsePgTextArray("{}")).toEqual([]);
  });
});

describe("timeline status", () => {
  it("lets a closed item close only itself", () => {
    expect(
      itemIsOpen({
        agency: "PHMSA",
        itemType: "incident",
        status: "SUPPLEMENTAL FINAL",
      }),
    ).toBe(false);
    expect(
      itemIsOpen({
        agency: "PHMSA",
        itemType: "enforcement",
        status: "Open",
      }),
    ).toBe(true);
    expect(
      overallTimelineStatus([{ itemOpen: false }, { itemOpen: true }]),
    ).toBe("open");
    expect(overallTimelineStatus([{ itemOpen: false }, { itemOpen: false }])).toBe("closed");
  });

  it("keeps a timeline open while an OSHA inspection is still open", () => {
    expect(
      itemIsOpen({
        agency: "OSHA",
        itemType: "inspection",
        status: "Open",
        closedDate: null,
      }),
    ).toBe(true);
    expect(
      itemIsOpen({
        agency: "OSHA",
        itemType: "inspection",
        status: "Closed",
        closedDate: "2025-10-16",
      }),
    ).toBe(false);
  });
});

describe("cross-agency match labels", () => {
  it("labels date, location, and operator matches in those words", () => {
    expect(matchLabel("date_location_operator")).toBe(MATCH_BY_DATE_LOCATION_OPERATOR);
    expect(MATCH_BY_DATE_LOCATION_OPERATOR).toBe("matched by date, location, and operator");
  });
});

describe("narrative redaction", () => {
  it("removes contact details and keeps agency wording", () => {
    expect(redactNarrative("Call 360-555-0100 or ops@example.com")).toBe(
      "Call [redacted phone] or [redacted email]",
    );
  });

  it("keeps the Olympia street address off NRC 1481390 narratives", () => {
    const redacted = redactNarrative(
      "THE FIRE WAS AT 123 FAKE STREET, OLYMPIA. THE CALLER REPORTED A FIRE.",
      { olympiaNrc: true },
    );
    expect(redacted).not.toMatch(/123 FAKE STREET/i);
    expect(redacted).toMatch(/OLYMPIA|Olympia/);
  });
});

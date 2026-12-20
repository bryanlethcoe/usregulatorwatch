import { describe, expect, it } from "vitest";
import {
  docketItemHref,
  ntsbDocketPageUrl,
  rewriteNtsbDocketUrl,
} from "@/lib/ntsb";

describe("NTSB docket URLs", () => {
  it("rewrites stored data.ntsb.gov docket URLs to web.ntsb.gov", () => {
    expect(
      rewriteNtsbDocketUrl("https://data.ntsb.gov/Docket/?NTSBNumber=PLD27FR001"),
    ).toBe("https://web.ntsb.gov/Docket/?NTSBNumber=PLD27FR001");
  });

  it("keeps web.ntsb.gov URLs and builds a fallback docket page", () => {
    expect(
      rewriteNtsbDocketUrl("https://web.ntsb.gov/Docket/?NTSBNumber=DCA16FP003"),
    ).toBe("https://web.ntsb.gov/Docket/?NTSBNumber=DCA16FP003");
    expect(rewriteNtsbDocketUrl(null, "PLD26FR008")).toBe(
      "https://web.ntsb.gov/Docket/?NTSBNumber=PLD26FR008",
    );
    expect(ntsbDocketPageUrl("PLD26FR008")).toBe(
      "https://web.ntsb.gov/Docket/?NTSBNumber=PLD26FR008",
    );
  });

  it("links a docket item to its Box file when present", () => {
    expect(
      docketItemHref({
        ntsb_number: "PLD27FR001",
        file_link: "https://ntsb.box.com/s/example",
      }),
    ).toBe("https://ntsb.box.com/s/example");
    expect(docketItemHref({ ntsb_number: "PLD27FR001", file_link: null })).toBe(
      "https://web.ntsb.gov/Docket/?NTSBNumber=PLD27FR001",
    );
  });

  it("uses the docket page when the stored file link is blank or marked as a fallback", () => {
    expect(
      docketItemHref({
        ntsb_number: "PLD24FR001",
        file_link: "",
        viewer_link: "https://web.ntsb.gov/Docket/?NTSBNumber=PLD24FR001",
        link_is_fallback: true,
      }),
    ).toBe("https://web.ntsb.gov/Docket/?NTSBNumber=PLD24FR001");
  });
});

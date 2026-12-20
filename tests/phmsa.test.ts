import { describe, expect, it } from "vitest";
import { PHMSA_WATCH_HOME, phmsaWatchRecordUrl } from "@/lib/phmsa";

describe("PHMSA Watch outbound links", () => {
  it("uses the stored phmsawatch_url for PHMSA filings", () => {
    expect(
      phmsaWatchRecordUrl({
        agency: "PHMSA",
        source_id: "120020002M",
        phmsawatch_url: "https://phmsawatch.com/records/120020002M",
      }),
    ).toBe("https://phmsawatch.com/records/120020002M");
  });

  it("does not invent outbound filing links for other agencies", () => {
    expect(
      phmsaWatchRecordUrl({
        agency: "CSB",
        source_id: "ARRE-1",
        phmsawatch_url: null,
      }),
    ).toBeNull();
    expect(PHMSA_WATCH_HOME).toBe("https://phmsawatch.com");
  });
});

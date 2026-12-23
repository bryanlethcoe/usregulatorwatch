import { describe, expect, it } from "vitest";
import { FERC_WATCH_HOME } from "@/lib/constants";
import { PHMSA_WATCH_HOME } from "@/lib/phmsa";

describe("FERC Watch outbound link", () => {
  it("points FERC at the sister site, matching the PHMSA Watch convention", () => {
    expect(PHMSA_WATCH_HOME).toBe("https://phmsawatch.com");
    expect(FERC_WATCH_HOME).toBe("https://fercwatch.com");
  });
});

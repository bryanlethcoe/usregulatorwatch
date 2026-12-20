import { describe, expect, it } from "vitest";
import {
  buildPageHref,
  clampPage,
  pageOffset,
  parsePage,
  showingLabel,
  totalPages,
} from "@/lib/pagination";

describe("pagination helpers", () => {
  it("defaults invalid pages to 1 and uses a page size of 10", () => {
    expect(parsePage(undefined)).toBe(1);
    expect(parsePage("0")).toBe(1);
    expect(parsePage("nope")).toBe(1);
    expect(parsePage("3")).toBe(3);
    expect(pageOffset(1)).toBe(0);
    expect(pageOffset(3)).toBe(20);
  });

  it("builds accurate Showing X–Y of Z labels", () => {
    expect(showingLabel(1, 25)).toBe("Showing 1–10 of 25");
    expect(showingLabel(3, 25)).toBe("Showing 21–25 of 25");
    expect(showingLabel(1, 0)).toBe("Showing 0 of 0");
    expect(showingLabel(1, 78897)).toBe("Showing 1–10 of 78,897");
  });

  it("clamps overflow pages and omits page=1 from URLs", () => {
    expect(totalPages(25)).toBe(3);
    expect(clampPage(9, 25)).toBe(3);
    expect(buildPageHref("/", { agency: "CSB" }, 1)).toBe("/?agency=CSB");
    expect(buildPageHref("/linked", { pair: "CSB_PHMSA" }, 2)).toBe(
      "/linked?pair=CSB_PHMSA&page=2",
    );
  });
});

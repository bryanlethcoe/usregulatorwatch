import { describe, expect, it } from "vitest";
import { docketStatusNote } from "@/lib/dockets";

describe("NTSB docket status notes", () => {
  it("explains unreleased and missing docket records", () => {
    expect(docketStatusNote("not_released")).toBe("Docket not yet released.");
    expect(docketStatusNote("no_docket_record")).toContain("no docket record");
    expect(docketStatusNote("released")).toBeNull();
  });
});

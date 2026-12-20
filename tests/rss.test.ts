import { describe, expect, it } from "vitest";
import { escapeXml } from "@/lib/xml";

describe("RSS helpers", () => {
  it("escapes markup in titles and summaries", () => {
    expect(escapeXml(`A & B <C> "D"`)).toBe("A &amp; B &lt;C&gt; &quot;D&quot;");
  });
});

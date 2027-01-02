import { describe, expect, it } from "vitest";
import robots from "@/app/robots";

describe("robots.txt rules", () => {
  const result = robots();
  const rules = Array.isArray(result.rules) ? result.rules[0] : result.rules;
  const disallow = Array.isArray(rules.disallow)
    ? rules.disallow
    : rules.disallow
      ? [rules.disallow]
      : [];

  it("allows all crawlers, including AI bots, and asks for a 10-second delay", () => {
    expect(rules.userAgent).toBe("*");
    expect(rules.allow).toBe("/");
    expect(rules.crawlDelay).toBe(10);
    expect(result.host).toBe("https://usregulatorwatch.com");
    expect(result.sitemap).toBe("https://usregulatorwatch.com/sitemap.xml");
    expect(Array.isArray(result.rules) ? result.rules : [result.rules]).toHaveLength(1);
    expect(JSON.stringify(result)).not.toMatch(/GPTBot|ClaudeBot|ChatGPT-User|PerplexityBot/);
  });

  it("blocks API and this site's search/filter query URLs", () => {
    expect(disallow).toContain("/api/");
    for (const param of [
      "q",
      "agency",
      "cost",
      "fatalities",
      "injuries",
      "penalty",
      "state",
      "type",
      "year",
      "view",
      "docket_q",
      "outcome",
      "statute",
      "docket",
      "from",
      "to",
      "naics",
    ]) {
      expect(disallow).toContain(`/*?${param}=`);
      expect(disallow).toContain(`/*&${param}=`);
    }
  });

  it("leaves ordinary paging URLs crawlable, matching PHMSA Watch", () => {
    expect(disallow.some((rule) => rule.includes("page="))).toBe(false);
    expect(disallow.some((rule) => rule.includes("docket_page="))).toBe(false);
  });
});

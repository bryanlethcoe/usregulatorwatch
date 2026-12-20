import { describe, expect, it } from "vitest";
import {
  formatMoney,
  hasPositiveMoney,
  separateCostAndPenalty,
} from "@/lib/format";

describe("formatMoney", () => {
  it("drops trailing .0 on compact amounts", () => {
    expect(formatMoney(900_000)).toBe("$900K");
    expect(formatMoney(7_500_000)).toBe("$7.5M");
    expect(formatMoney(2_000_000)).toBe("$2M");
    expect(formatMoney("2000000.00")).toBe("$2M");
  });

  it("formats billions and zero without a dangling decimal", () => {
    expect(formatMoney(17_955_300_318)).toBe("$18B");
    expect(formatMoney(0)).toBe("$0");
    expect(formatMoney(null)).toBeNull();
  });
});

describe("cost and penalty separation", () => {
  it("keeps reported cost and penalties as independent fields", () => {
    const separated = separateCostAndPenalty({
      reported_cost_usd: "7500000.00",
      penalty_usd: "900000.00",
    });

    expect(separated.reportedCostUsd).toBe(7_500_000);
    expect(separated.penaltyUsd).toBe(900_000);
    expect(separated.reportedCostLabel).toBe("$7.5M");
    expect(separated.penaltyLabel).toBe("$900K");
    expect(separated).not.toHaveProperty("combinedUsd");
    expect(separated).not.toHaveProperty("totalUsd");
    expect(Object.keys(separated).sort()).toEqual([
      "penaltyLabel",
      "penaltyUsd",
      "reportedCostLabel",
      "reportedCostUsd",
    ]);
  });

  it("does not treat a missing counterpart as zero in the other field", () => {
    const costOnly = separateCostAndPenalty({ reported_cost_usd: "2000000", penalty_usd: null });
    expect(costOnly.reportedCostLabel).toBe("$2M");
    expect(costOnly.penaltyUsd).toBeNull();
    expect(hasPositiveMoney(costOnly.penaltyUsd)).toBe(false);
  });
});

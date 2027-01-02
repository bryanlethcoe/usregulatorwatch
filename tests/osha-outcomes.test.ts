import { describe, expect, it } from "vitest";
import { formatMoney } from "@/lib/format";
import {
  formatShare,
  formatStoredPenalty,
  isOshaContested,
  isOshaDeleted,
  outcomeRows,
  type OshaOutcomeStatsRow,
} from "@/lib/osha-outcomes";

const sample: OshaOutcomeStatsRow = {
  dimension: "overall",
  dimension_key: "all",
  citations: 13_308_767,
  deleted: 455_398,
  contested: 1_624_822,
  non_deleted: 12_853_369,
  penalty_base: 5_703_904,
  unchanged: 2_684_436,
  reduced_above_zero: 2_720_793,
  reduced_to_zero: 59_626,
  increased: 14_249,
  current_missing: 224_800,
  initial_penalty_sum: "10222634314.52",
  current_penalty_sum: "6703187905.36",
  compared_initial_sum: "1",
  compared_current_sum: "1",
  reduced_count: 2_780_419,
  median_dollar_reduction: "450",
  avg_dollar_reduction: "1205.62",
  median_pct_reduction: "0.5",
  avg_pct_reduction: "0.4696",
  computed_at: "2027-01-02",
};

describe("OSHA citation outcome helpers", () => {
  it("treats delete_flag X as deleted and keeps other flags active", () => {
    expect(isOshaDeleted("X")).toBe(true);
    expect(isOshaDeleted("x")).toBe(true);
    expect(isOshaDeleted(null)).toBe(false);
    expect(isOshaDeleted("")).toBe(false);
  });

  it("counts a stored contest date and ignores NaT blanks", () => {
    expect(isOshaContested("2026-02-18 00:00:00+00:00")).toBe(true);
    expect(isOshaContested("NaT")).toBe(false);
    expect(isOshaContested(null)).toBe(false);
  });

  it("shows stored $0 penalties and reserves Not reported for nulls", () => {
    expect(formatStoredPenalty("0.00")).toBe("$0");
    expect(formatStoredPenalty(0)).toBe("$0");
    expect(formatStoredPenalty(null)).toBe("Not reported");
    expect(formatStoredPenalty("")).toBe("Not reported");
    expect(formatMoney(0)).toBe("$0");
  });

  it("matches the researched reduction and deletion shares", () => {
    expect(formatShare(sample.reduced_above_zero, sample.penalty_base)).toBe("47.7%");
    expect(formatShare(sample.reduced_to_zero, sample.penalty_base)).toBe("1.0%");
    expect(formatShare(sample.deleted, sample.citations)).toBe("3.4%");
    const reduced = outcomeRows(sample).find((row) => row.key === "reduced_above_zero");
    expect(reduced?.shareOfPenaltyBase).toBe("47.7%");
  });
});

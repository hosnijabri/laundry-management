import { describe, expect, it } from "vitest";
import { DEFAULT_LOYALTY, loyaltyRules, pointsFor, rewardOn, statusFrom } from "@/lib/loyalty";

describe("loyalty", () => {
  it("falls back to defaults for missing or invalid values", () => {
    expect(loyaltyRules(undefined)).toEqual(DEFAULT_LOYALTY);
    const r = loyaltyRules({ enabled: false, perDinar: 2, rewardPoints: 0, rewardValue: "abc" });
    expect(r).toEqual({ enabled: false, perDinar: 2, rewardPoints: DEFAULT_LOYALTY.rewardPoints, rewardValue: DEFAULT_LOYALTY.rewardValue });
  });

  it("earns on whole dinars paid and caps a reward at the balance", () => {
    expect(pointsFor(12_999, DEFAULT_LOYALTY)).toBe(12);
    expect(pointsFor(-5_000, DEFAULT_LOYALTY)).toBe(0);
    expect(pointsFor(12_500, { ...DEFAULT_LOYALTY, perDinar: 2 })).toBe(25);
    expect(rewardOn(30_000, DEFAULT_LOYALTY)).toBe(5_000);
    expect(rewardOn(3_250, DEFAULT_LOYALTY)).toBe(3_250);
  });

  it("counts points left, rewards available and points to the next reward", () => {
    expect(statusFrom(250, 100, DEFAULT_LOYALTY)).toEqual({ points: 150, earned: 250, spent: 100, rewards: 1, toNext: 50 });
    expect(statusFrom(40, 100, DEFAULT_LOYALTY).points).toBe(0);
  });
});

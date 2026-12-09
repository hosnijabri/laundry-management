import { describe, expect, it } from "vitest";
import { DEFAULT_BONUS, bonusRules, periodRange, rank, score } from "@/lib/bonus";

describe("bonus rules", () => {
  it("falls back to defaults for missing or invalid values", () => {
    expect(bonusRules(null)).toEqual(DEFAULT_BONUS);
    const r = bonusRules({ points: { move: 2, order: -1, collect: 1.5 }, prize: "abc", period: "month" });
    expect(r.points.move).toBe(2);
    expect(r.points.order).toBe(DEFAULT_BONUS.points.order);
    expect(r.points.collect).toBe(DEFAULT_BONUS.points.collect);
    expect(r.prize).toBe(DEFAULT_BONUS.prize);
    expect(r.period).toBe("month");
  });

  it("scores and ranks, sharing places on ties", () => {
    expect(score({ move: 10, order: 2 }, DEFAULT_BONUS)).toBe(16);
    const out = rank(
      [
        { name: "Sami", counts: { order: 5 } }, // 15
        { name: "Mouna", counts: { move: 15 } }, // 15
        { name: "Fethi", counts: { move: 20 } }, // 20
        { name: "Hichem", counts: {} }, // 0
      ],
      DEFAULT_BONUS,
    );
    expect(out.map((r) => [r.name, r.points, r.place])).toEqual([
      ["Fethi", 20, 1],
      ["Mouna", 15, 2],
      ["Sami", 15, 2],
      ["Hichem", 0, 4],
    ]);
  });

  it("finds Monday-to-Monday weeks and calendar months in shop time (UTC+1)", () => {
    // Thursday 3 Dec 2026, 23:30 in Tunis = 22:30 UTC.
    const now = new Date("2026-12-03T22:30:00Z");
    expect(periodRange("week", now)).toEqual({ start: new Date("2026-11-29T23:00:00Z"), end: new Date("2026-12-06T23:00:00Z") });
    expect(periodRange("week", now, -1).start).toEqual(new Date("2026-11-22T23:00:00Z"));
    expect(periodRange("month", now)).toEqual({ start: new Date("2026-11-30T23:00:00Z"), end: new Date("2026-12-31T23:00:00Z") });
    // Sunday 23:30 local still belongs to that week; 00:30 Monday local starts the next.
    expect(periodRange("week", new Date("2026-12-06T22:30:00Z")).start).toEqual(new Date("2026-11-29T23:00:00Z"));
    expect(periodRange("week", new Date("2026-12-06T23:30:00Z")).start).toEqual(new Date("2026-12-06T23:00:00Z"));
  });
});

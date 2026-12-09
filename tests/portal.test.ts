import { describe, expect, it } from "vitest";
import { basketEstimate, basketLines, nextWeekday, pickupDays, pickupItems, weekdayName } from "@/lib/portal";

describe("customer page", () => {
  it("offers a week of pickup days across a month end", () => {
    expect(pickupDays("2026-12-29", 4)).toEqual(["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"]);
  });

  it("turns the basket into lines and estimates its price", () => {
    const lines = basketLines({ "g1:s1": 3, "g2:s1": 0, "g2:s2": 1 });
    expect(lines).toEqual([
      { garmentTypeId: "g1", serviceId: "s1", qty: 3 },
      { garmentTypeId: "g2", serviceId: "s2", qty: 1 },
    ]);
    expect(basketEstimate(lines, { g1: { s1: 2500 }, g2: { s1: 4000 } })).toBe(7500);
  });

  it("finds the next weekly pickup date, today included", () => {
    // 2026-12-07 is a Monday.
    expect(nextWeekday("2026-12-07", 1)).toBe("2026-12-07");
    expect(nextWeekday("2026-12-07", 0)).toBe("2026-12-13");
    expect(nextWeekday("2026-12-31", 5)).toBe("2027-01-01");
    expect(weekdayName(1, "en")).toBe("Monday");
  });

  it("drops malformed pickup lines", () => {
    expect(pickupItems([{ garmentTypeId: "g", serviceId: "s", qty: 2 }, { garmentTypeId: "g", qty: 1 }, null, { garmentTypeId: "g", serviceId: "s", qty: 0 }])).toEqual([
      { garmentTypeId: "g", serviceId: "s", qty: 2 },
    ]);
    expect(pickupItems("nope")).toEqual([]);
  });
});

import { expect, it } from "vitest";
import { heatGrid } from "@/lib/heat";

it("buckets by Monday-first weekday and hour in shop time (UTC+1)", () => {
  // Sunday 6 Dec 2026 23:30 UTC = Monday 00:30 in Tunis; Thursday 3 Dec 08:10 UTC = 09:10 local.
  const g = heatGrid([new Date("2026-12-06T23:30:00Z"), new Date("2026-12-03T08:10:00Z"), new Date("2026-12-03T08:50:00Z")]);
  expect(g[0][0]).toBe(1);
  expect(g[3][9]).toBe(2);
  expect(g.flat().reduce((a, b) => a + b, 0)).toBe(3);
});

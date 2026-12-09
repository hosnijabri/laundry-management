import { describe, expect, it } from "vitest";
import { overLimit } from "@/lib/rate-limit";

describe("rate limit", () => {
  it("allows max tries per window, then refuses until the window ends", () => {
    const key = `k-${Math.random()}`;
    const t0 = 1_000_000;
    expect([1, 2, 3].map(() => overLimit(key, 3, 60_000, t0))).toEqual([false, false, false]);
    expect(overLimit(key, 3, 60_000, t0 + 1)).toBe(true);
    expect(overLimit(key, 3, 60_000, t0 + 60_001)).toBe(false);
  });
});

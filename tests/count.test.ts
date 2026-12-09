import { describe, expect, it } from "vitest";
import { countFrame } from "@/lib/count";

describe("countFrame", () => {
  it("keeps decimals and surrounding text", () => {
    expect(countFrame("1250.500", 0)).toBe("0.000");
    expect(countFrame("1250.500", 0.5)).toBe("625.250");
    expect(countFrame("1250.500", 1)).toBe("1250.500");
    expect(countFrame("12 pcs", 0.5)).toBe("6 pcs");
  });
  it("leaves text without a number alone", () => {
    expect(countFrame("—", 0.5)).toBe("—");
  });
});

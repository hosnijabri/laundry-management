import { describe, expect, it } from "vitest";
import { assignPacks, coveredPriceMillimes, packActive, packExpiry, packRunningOut, type PackTerms } from "@/lib/packs";

const now = new Date("2026-12-06T10:00:00Z");
const day = 86_400_000;
const pack = (p: Partial<PackTerms>): PackTerms => ({ id: "a", quota: 3, used: 0, garmentTypeIds: [], serviceIds: [], expiresAt: null, ...p });
const shirt = { garmentTypeId: "shirt", serviceId: "dry" };
const suit = { garmentTypeId: "suit", serviceId: "dry" };

describe("prepaid packs", () => {
  it("is usable only when not cancelled, not expired and with garments left", () => {
    expect(packActive(pack({}), now)).toBe(true);
    expect(packActive(pack({ used: 3 }), now)).toBe(false);
    expect(packActive(pack({ expiresAt: new Date(now.getTime() - 1) }), now)).toBe(false);
    expect(packActive(pack({ expiresAt: new Date(now.getTime() + day).toISOString() }), now)).toBe(true);
    expect(packActive(pack({ cancelledAt: now }), now)).toBe(false);
  });

  it("covers only its garments and services, and stops when the pack is used up", () => {
    const shirts = pack({ quota: 2, garmentTypeIds: ["shirt"] });
    expect(assignPacks([shirts], [shirt, suit, shirt, shirt], now)).toEqual(["a", null, "a", null]);
    const ironOnly = pack({ serviceIds: ["iron"] });
    expect(assignPacks([ironOnly], [shirt], now)).toEqual([null]);
  });

  it("uses the pack that expires first, and never covers a line with a typed price", () => {
    const later = pack({ id: "later", expiresAt: new Date(now.getTime() + 20 * day) });
    const sooner = pack({ id: "sooner", quota: 1, expiresAt: new Date(now.getTime() + 2 * day) });
    const forever = pack({ id: "forever", expiresAt: null });
    expect(assignPacks([forever, later, sooner], [shirt, shirt, { ...shirt, priced: true }, shirt], now)).toEqual(["sooner", "later", null, "later"]);
  });

  it("charges only the express surcharge on a covered garment", () => {
    expect(coveredPriceMillimes(4000, 1, false)).toBe(0);
    expect(coveredPriceMillimes(4000, 1, true)).toBe(2000);
  });

  it("expires after its days, or never, and flags packs worth renewing", () => {
    expect(packExpiry(30, now)?.toISOString()).toBe("2027-01-05T10:00:00.000Z");
    expect(packExpiry(0, now)).toBeNull();
    expect(packRunningOut(pack({ quota: 20, used: 18 }), now)).toBe(true);
    expect(packRunningOut(pack({ quota: 20, used: 5, expiresAt: new Date(now.getTime() + 4 * day) }), now)).toBe(true);
    expect(packRunningOut(pack({ quota: 20, used: 5, expiresAt: new Date(now.getTime() + 9 * day) }), now)).toBe(false);
    expect(packRunningOut(pack({ used: 3 }), now)).toBe(false);
  });
});

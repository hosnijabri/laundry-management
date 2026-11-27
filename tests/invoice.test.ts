import { describe, expect, it } from "vitest";
import { businessDiscount, invoiceDue, invoiceLabel, monthRange, splitVat } from "@/lib/invoice";

describe("invoice maths", () => {
  it("splits TVA 19% out of a TTC amount without losing a millime", () => {
    expect(splitVat(119_000, 19)).toEqual({ ht: 100_000, vat: 19_000 });
    const { ht, vat } = splitVat(237_050, 19);
    expect(ht + vat).toBe(237_050);
    expect(ht).toBe(199_202);
  });
  it("adds the stamp and subtracts deposits", () => {
    expect(invoiceDue(100_000, 20_000)).toBe(81_000);
    expect(invoiceDue(10_000, 50_000)).toBe(1_000);
  });
  it("applies the client discount and caps it at 100%", () => {
    expect(businessDiscount(30_000, 15)).toBe(4_500);
    expect(businessDiscount(30_000, 0)).toBe(0);
    expect(businessDiscount(30_000, 150)).toBe(30_000);
  });
  it("labels and month windows", () => {
    expect(invoiceLabel(7, "2026-11-15T10:00:00Z")).toBe("2026-0007");
    const { start, end } = monthRange("2026-02");
    expect(start.toISOString()).toBe("2026-01-31T23:00:00.000Z");
    expect(end.toISOString()).toBe("2026-02-28T23:00:00.000Z");
  });
});

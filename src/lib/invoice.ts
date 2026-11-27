// Invoice arithmetic for business clients. Prices include TVA; everything is in integer millimes.

export const STAMP_MILLIMES = 1000; // timbre fiscal, 1.000 TND per invoice

/** Splits a TVA-inclusive amount into excl.-tax + TVA (rounded to the millime; HT + TVA === TTC). */
export function splitVat(ttcMillimes: number, ratePercent: number): { ht: number; vat: number } {
  const ht = Math.round((ttcMillimes * 100) / (100 + ratePercent));
  return { ht, vat: ttcMillimes - ht };
}

/** Amount to pay: orders total, minus deposits already taken, plus the stamp. */
export function invoiceDue(totalTtc: number, alreadyPaid: number, stamp = STAMP_MILLIMES): number {
  return Math.max(0, totalTtc - alreadyPaid) + stamp;
}

/** Automatic business discount on an order subtotal (whole percent). */
export function businessDiscount(subtotalMillimes: number, percent: number): number {
  return percent > 0 ? Math.round((subtotalMillimes * Math.min(100, percent)) / 100) : 0;
}

/** "2026-0007": invoice numbers are shown with the year of issue. */
export function invoiceLabel(number: number, issuedAt: Date | string): string {
  return `${new Date(issuedAt).getFullYear()}-${String(number).padStart(4, "0")}`;
}

/** [first day of month, first day of next month) in shop-local time (UTC+1, no DST). */
export function monthRange(ym: string): { start: Date; end: Date } {
  const [y, m] = ym.split("-").map(Number);
  return { start: new Date(Date.UTC(y, m - 1, 1, -1)), end: new Date(Date.UTC(y, m, 1, -1)) };
}

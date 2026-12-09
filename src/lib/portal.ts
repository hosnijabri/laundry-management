// Customer page helpers shared by the page and its tests. No DB, no framework.

/** The next `n` days (YYYY-MM-DD) starting at `today`, as offered for a pickup. */
export function pickupDays(today: string, n = 7): string[] {
  const start = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: n }, (_, i) => new Date(start + i * 86_400_000).toISOString().slice(0, 10));
}

export type BasketLine = { garmentTypeId: string; serviceId: string; qty: number };

/** Basket as sent to the server: one line per garment + service, empty lines dropped. Keys are "garmentId:serviceId". */
export function basketLines(qty: Record<string, number>): BasketLine[] {
  return Object.entries(qty)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => {
      const [garmentTypeId, serviceId] = k.split(":");
      return { garmentTypeId, serviceId, qty: n };
    });
}

/** Estimated price in millimes; lines without a known price count 0. */
export function basketEstimate(lines: BasketLine[], prices: Record<string, Record<string, number>>): number {
  return lines.reduce((a, l) => a + (prices[l.garmentTypeId]?.[l.serviceId] ?? 0) * l.qty, 0);
}

/** The clothes listed on an online pickup (Delivery.items JSON); anything malformed is dropped. */
export function pickupItems(json: unknown): BasketLine[] {
  if (!Array.isArray(json)) return [];
  return json.filter(
    (i): i is BasketLine =>
      !!i && typeof i.garmentTypeId === "string" && typeof i.serviceId === "string" && Number.isInteger(i.qty) && i.qty > 0,
  );
}

/** The first date on or after `today` (YYYY-MM-DD) that falls on `weekday` (0 = Sunday). */
export function nextWeekday(today: string, weekday: number): string {
  const start = Date.parse(`${today}T00:00:00Z`);
  const gap = (weekday - new Date(start).getUTCDay() + 7) % 7;
  return new Date(start + gap * 86_400_000).toISOString().slice(0, 10);
}

/** "Monday" / "lundi" / "الإثنين" for 0 = Sunday … 6 = Saturday. */
export function weekdayName(weekday: number, locale: string): string {
  const tag = locale === "ar" ? "ar-TN" : locale === "fr" ? "fr-FR" : "en-GB";
  // 7 January 2024 was a Sunday.
  return new Intl.DateTimeFormat(tag, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 7 + weekday)));
}

/** Remembers on a customer's phone which page is theirs, so the site opens straight on it. */
export const SPACE_COOKIE = "my_space";

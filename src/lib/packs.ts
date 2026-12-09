// Prepaid packs. A customer buys a pack (so many garments for a fixed price, valid some days); at reception each
// garment the pack covers costs nothing, and the pack's counter goes down by one per order line (a suit counts once).
// The same functions run in the browser (to show the total) and on the server (which decides).
import { itemPriceMillimes } from "@/lib/rules";

/** What a covered garment still costs: only the express surcharge (the pack pays the normal price). */
export const coveredPriceMillimes = (base: number, multiplier: number, express: boolean) =>
  itemPriceMillimes(base, multiplier, express) - itemPriceMillimes(base, multiplier, false);

export type PackTerms = {
  id: string;
  quota: number;
  used: number;
  /** Empty = every garment type. */
  garmentTypeIds: string[];
  /** Empty = every service. */
  serviceIds: string[];
  expiresAt: Date | string | null;
  cancelledAt?: Date | string | null;
};

export type PackLine = { garmentTypeId: string; serviceId: string; /** Staff typed a price: the line is charged, not covered. */ priced?: boolean };

const time = (d: Date | string) => (typeof d === "string" ? Date.parse(d) : d.getTime());

export const packLeft = (p: PackTerms) => Math.max(0, p.quota - p.used);

/** Usable now: not cancelled, not expired, garments left. */
export function packActive(p: PackTerms, now = new Date()): boolean {
  return !p.cancelledAt && (p.expiresAt === null || time(p.expiresAt) > now.getTime()) && packLeft(p) > 0;
}

export function packCovers(p: PackTerms, line: PackLine): boolean {
  return (!p.garmentTypeIds.length || p.garmentTypeIds.includes(line.garmentTypeId)) && (!p.serviceIds.length || p.serviceIds.includes(line.serviceId));
}

/**
 * Which pack pays for each line (null = the line is charged). Lines are taken in order; each uses the active pack
 * that covers it and expires first, while that pack still has garments left.
 */
export function assignPacks(packs: PackTerms[], lines: PackLine[], now = new Date()): (string | null)[] {
  const left = new Map(packs.filter((p) => packActive(p, now)).map((p) => [p.id, packLeft(p)]));
  const order = packs
    .filter((p) => left.has(p.id))
    .sort((a, b) => (a.expiresAt === null ? Infinity : time(a.expiresAt)) - (b.expiresAt === null ? Infinity : time(b.expiresAt)));
  return lines.map((l) => {
    if (l.priced) return null;
    const p = order.find((x) => left.get(x.id)! > 0 && packCovers(x, l));
    if (!p) return null;
    left.set(p.id, left.get(p.id)! - 1);
    return p.id;
  });
}

/** Expiry of a pack sold now: validDays after the sale, or never (0). */
export const packExpiry = (validDays: number, now = new Date()) => (validDays > 0 ? new Date(now.getTime() + validDays * 86_400_000) : null);

/** Worth a renewal message: at most 2 garments left or 5 days to go. */
export function packRunningOut(p: PackTerms, now = new Date()): boolean {
  if (!packActive(p, now)) return false;
  return packLeft(p) <= 2 || (p.expiresAt !== null && time(p.expiresAt) - now.getTime() <= 5 * 86_400_000);
}

/** What screens need about a customer's packs (Prisma select). */
export const PACK_SELECT = {
  id: true,
  nameAr: true,
  nameFr: true,
  nameEn: true,
  quota: true,
  used: true,
  garmentTypeIds: true,
  serviceIds: true,
  expiresAt: true,
  cancelledAt: true,
} as const;

/** Prisma filter for packs that may still be usable (the garment count is checked with packActive). */
export const openPacksWhere = (now = new Date()) => ({ cancelledAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] });

export type FoundPack = PackTerms & { nameAr: string; nameFr: string; nameEn: string };

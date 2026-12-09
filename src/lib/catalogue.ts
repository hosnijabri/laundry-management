import "server-only";
import type { TenantDb } from "@/lib/db";
import { nameOf } from "@/i18n/config";
import { currentPrices } from "@/lib/domain";
import { itemPriceMillimes, toMillimes } from "@/lib/rules";

/**
 * Services and garments with today's price per service (millimes, same rule as reception), for customers to read.
 * `staff` also lists the services hidden from customers (the driver counting at the door).
 */
export async function publicCatalogue(db: TenantDb, locale: string, staff = false) {
  const [types, services] = await Promise.all([
    db.garmentType.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { nameEn: "asc" }] }),
    db.service.findMany({ where: staff ? { active: true } : { active: true, online: true }, orderBy: { sortOrder: "asc" } }),
  ]);
  const prices = await db.$transaction((tx) => currentPrices(tx, types.map((g) => g.id)));
  return {
    services: services.map((s) => ({ id: s.id, name: nameOf(s, locale) })),
    garments: types
      .map((g) => ({
        id: g.id,
        name: nameOf(g, locale),
        icon: g.icon,
        prices: Object.fromEntries(
          services.flatMap((s) => {
            const p = prices.get(`${g.id}:${s.id}`);
            return p ? [[s.id, itemPriceMillimes(toMillimes(p.amount), Number(s.priceMultiplier), false)]] : [];
          }),
        ) as Record<string, number>,
      }))
      .filter((g) => Object.keys(g.prices).length > 0),
  };
}

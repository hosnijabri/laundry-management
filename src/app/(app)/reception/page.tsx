import { getLocale, getTranslations } from "next-intl/server";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { currentPrices, shopToday } from "@/lib/domain";
import { can } from "@/lib/permissions";
import { pickupItems } from "@/lib/portal";
import { fromMillimes, toMillimes } from "@/lib/rules";
import { nameOf } from "@/i18n/config";
import { PageHeader } from "@/components/bits";
import { NewOrderForm, type Catalogue, type FoundCustomer } from "./new-order-form";
import { PACK_SELECT, openPacksWhere, packActive } from "@/lib/packs";

export const metadata = { title: "Reception" };

export default async function ReceptionPage({ searchParams }: PageProps<"/reception">) {
  const user = await requirePage("order.create");
  const locale = await getLocale();
  const t = await getTranslations();
  const db = tenantDb(user.tenantId);
  const [types, services] = await Promise.all([
    db.garmentType.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { nameEn: "asc" }] }),
    db.service.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
  ]);
  const prices = await db.$transaction((tx) => currentPrices(tx, types.map((g) => g.id)));
  const { customer: customerId, pickup: pickupId } = await searchParams;
  const tenant = await db.tenant.findUniqueOrThrow({ where: { id: user.tenantId }, select: { deliveryFee: true } });
  const found =
    typeof customerId === "string" && /^[0-9a-f-]{36}$/i.test(customerId)
      ? await db.customer.findFirst({
          where: { id: customerId },
          select: {
            id: true,
            name: true,
            phone: true,
            isBusiness: true,
            discountPercent: true,
            address: true,
            orders: { where: { status: "READY" }, select: { orderNumber: true, rackSlot: true }, orderBy: { readyAt: "asc" } },
            packs: { where: openPacksWhere(), select: PACK_SELECT, orderBy: { createdAt: "asc" } },
          },
        })
      : null;
  const initialCustomer: FoundCustomer | null = found ? { ...found, packs: found.packs.filter((p) => packActive(p)) } : null;
  const plans = can(user.role, "payment.take")
    ? await db.packPlan.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] })
    : [];
  // A finished pickup for this customer that has no order yet: its fee goes on the new order.
  const pk =
    initialCustomer && typeof pickupId === "string" && /^[0-9a-f-]{36}$/i.test(pickupId)
      ? await db.delivery.findFirst({ where: { id: pickupId, kind: "PICKUP", status: "DONE", orderId: null, customerId: initialCustomer.id } })
      : null;
  const catalogue: Catalogue = {
    services: services.map((s) => ({ id: s.id, code: s.code, name: nameOf(s, locale), multiplier: Number(s.priceMultiplier) })),
    garments: types.map((g) => ({
      id: g.id,
      name: nameOf(g, locale),
      icon: g.icon,
      pieceCount: Array.isArray(g.pieces) ? g.pieces.length : 0,
      prices: Object.fromEntries(
        services.flatMap((s) => {
          const p = prices.get(`${g.id}:${s.id}`);
          return p ? [[s.id, toMillimes(p.amount)]] : [];
        }),
      ),
    })),
  };
  return (
    <>
      <PageHeader title={t("reception.title")} />
      <NewOrderForm catalogue={catalogue} canOverride={can(user.role, "price.override")} initialCustomer={initialCustomer}
        deliveryFeeM={toMillimes(tenant.deliveryFee)}
        pickup={pk ? { id: pk.id, feeM: toMillimes(pk.fee) } : null}
        initialLines={pk ? pickupItems(pk.items).flatMap((i) => Array.from({ length: i.qty }, () => ({ garmentTypeId: i.garmentTypeId, serviceId: i.serviceId }))) : []}
        plans={plans.map((p) => ({ id: p.id, name: nameOf(p, locale), price: fromMillimes(toMillimes(p.price)), quota: p.quota, validDays: p.validDays }))}
        today={shopToday()}
      />
    </>
  );
}

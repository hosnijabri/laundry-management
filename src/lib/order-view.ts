import "server-only";
import type { TenantDb } from "@/lib/db";
import { nameOf } from "@/i18n/config";
import { itemName } from "@/lib/format";
import { routeFor, toMillimes, type Stage } from "@/lib/rules";
import { localized, shopTexts } from "@/lib/shop-texts";

/** Everything the order sheet, ticket and workshop views need about one order. */
export async function loadOrder(db: TenantDb, id: string, locale: string) {
  const o = await db.order.findFirst({
    where: { id },
    include: {
      customer: true,
      tenant: true,
      createdBy: { select: { name: true } },
      collectedBy: { select: { name: true } },
      payments: { orderBy: { createdAt: "asc" }, include: { user: { select: { name: true } } } },
      deliveries: { where: { status: { not: "CANCELLED" } }, orderBy: { createdAt: "asc" } },
      notes: { orderBy: { createdAt: "asc" }, include: { user: { select: { name: true } } } },
      items: {
        orderBy: { itemSeq: "asc" },
        include: {
          garmentType: true,
          workshop: true,
          service: true,
          photos: { select: { id: true }, orderBy: { createdAt: "asc" } },
          issues: { orderBy: { createdAt: "desc" }, include: { createdBy: { select: { name: true } } } },
        },
      },
    },
  });
  if (!o) return null;
  const texts = shopTexts(o.tenant.messages);
  const items = o.items.map((it) => {
    const open = it.issues.find((i) => i.status === "OPEN");
    return {
      id: it.id,
      seq: it.itemSeq,
      code: it.code,
      name: itemName(it, it.garmentType, locale),
      icon: it.garmentType.icon,
      workshopId: it.workshopId,
      workshop: nameOf(it.workshop, locale),
      colour: it.colour,
      serviceName: nameOf(it.service, locale),
      route: routeFor(it.service.code, it.service.route as Stage[]),
      stage: it.currentStage as Stage,
      onHold: it.onHold,
      conditions: it.conditions,
      instructions: it.instructions,
      note: it.note,
      setGroup: it.setGroup,
      photos: it.photos.map((p) => p.id),
      price: it.priceSnapshot.toString(),
      fromPack: it.customerPackId !== null,
      openIssue: open
        ? { id: open.id, type: open.type, note: open.note, by: open.createdBy.name, at: open.createdAt }
        : null,
    };
  });
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    trackToken: o.trackToken,
    paperTicketNo: o.paperTicketNo,
    status: o.status,
    receivedAt: o.receivedAt,
    dueAt: o.dueAt,
    express: o.express,
    inspected: o.inspected,
    rackSlot: o.rackSlot,
    readyAt: o.readyAt,
    collectedAt: o.collectedAt,
    credit: o.credit,
    total: o.total.toString(),
    discount: o.discount.toString(),
    paid: o.paid.toString(),
    balanceM: Math.max(0, toMillimes(o.total) - toMillimes(o.paid)),
    deliveryM: o.deliveries.reduce((a, d) => a + toMillimes(d.fee), 0),
    deliveries: o.deliveries.map((d) => ({
      id: d.id,
      kind: d.kind,
      status: d.status,
      address: d.address,
      date: d.scheduledFor,
      fee: d.fee.toString(),
    })),
    createdBy: o.createdBy.name,
    collectedBy: o.collectedBy?.name ?? null,
    customer: {
      id: o.customer.id,
      name: o.customer.name,
      phone: o.customer.phone,
      address: o.customer.address,
      locale: o.customer.locale,
      isBusiness: o.customer.isBusiness,
      familyName: o.customer.familyName,
      familyPhone: o.customer.familyPhone,
    },
    tenant: {
      name: o.tenant.name,
      deliveryFee: o.tenant.deliveryFee.toString(),
      phone: o.tenant.phone,
      address: o.tenant.address,
      openingHours: o.tenant.openingHours,
      messages: o.tenant.messages,
      policy: localized(texts.policy, locale),
      tracking: localized(texts.tracking, locale),
    },
    payments: o.payments.map((p) => ({ id: p.id, amount: p.amount.toString(), method: p.method, at: p.createdAt, by: p.user.name })),
    notes: o.notes.map((n) => ({ id: n.id, body: n.body, at: n.createdAt, by: n.user.name, itemId: n.orderItemId })),
    items,
    /** Garments a prepaid pack paid for (a suit's pieces count once). */
    packGarments: new Set(o.items.filter((i) => i.customerPackId).map((i) => i.setGroup ?? i.id)).size,
  };
}

export type OrderView = NonNullable<Awaited<ReturnType<typeof loadOrder>>>;

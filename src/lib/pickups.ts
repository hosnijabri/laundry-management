import "server-only";
import { tenantDb } from "@/lib/db";
import { RuleError } from "@/lib/rules";
import { shopToday } from "@/lib/domain";

const DAY = 86_400_000;

export type PickupInput = { items: { garmentTypeId: string; serviceId: string; qty: number }[]; address: string; date: string; slot: string; note: string };

/** A pickup the customer asked for themselves (no staff user). Shared by the customer page and the shop's home page. */
export async function createPickup(c: { id: string; tenantId: string; address: string }, input: PickupInput) {
  const today = shopToday();
  const last = shopToday(Date.now() + 30 * DAY);
  if (input.date < today || input.date > last) throw new RuleError("invalid_date");
  const db = tenantDb(c.tenantId);
  return db.$transaction(async (tx) => {
    // One open request at a time keeps a leaked or replayed link from flooding the driver's list.
    // The weekly pickup's own trip does not count: the customer may still ask for an extra one.
    const open = await tx.delivery.count({
      where: { customerId: c.id, kind: "PICKUP", status: "PENDING", createdById: null, standingId: null },
    });
    if (open > 0) throw new RuleError("pickup_pending");
    const gIds = [...new Set(input.items.map((i) => i.garmentTypeId))];
    const sIds = [...new Set(input.items.map((i) => i.serviceId))];
    const [g, s] = await Promise.all([
      tx.garmentType.count({ where: { id: { in: gIds }, active: true } }),
      tx.service.count({ where: { id: { in: sIds }, active: true, online: true } }),
    ]);
    if (g !== gIds.length || s !== sIds.length) throw new RuleError("invalid_input");
    const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: c.tenantId }, select: { deliveryFee: true } });
    const d = await tx.delivery.create({
      data: {
        tenantId: c.tenantId,
        kind: "PICKUP",
        customerId: c.id,
        address: input.address,
        scheduledFor: new Date(input.date),
        fee: tenant.deliveryFee,
        note: input.note,
        items: input.items,
        slot: input.slot,
        createdById: null,
      },
    });
    if (!c.address) await tx.customer.update({ where: { id: c.id }, data: { address: input.address } });
    return { id: d.id };
  });
}


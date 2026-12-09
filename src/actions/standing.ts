"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/lib/session";
import { RuleError } from "@/lib/rules";
import { standingPickupSchema, standingStopSchema } from "@/lib/schemas";
import { audit, shopToday } from "@/lib/domain";
import { ensureStandingPickups } from "@/lib/standing";

/** Sets (or changes) a customer's weekly pickup. Its not-yet-done trip is redone with the new day, time and address. */
export async function saveStandingPickup(raw: unknown) {
  return runAction(standingPickupSchema, "delivery.manage", raw, async (input, { user, db }) => {
    await db.$transaction(async (tx) => {
      const c = await tx.customer.findFirst({ where: { id: input.customerId }, select: { id: true, address: true } });
      if (!c) throw new RuleError("customer_not_found");
      const terms = { weekday: input.weekday, slot: input.slot, address: input.address, active: true };
      const s = await tx.standingPickup.upsert({
        where: { customerId: c.id },
        create: { ...terms, customerId: c.id, tenantId: user.tenantId },
        update: terms,
      });
      // Generated trips not done yet carry the old terms: drop them, the line below makes the right one.
      await tx.delivery.deleteMany({ where: { standingId: s.id, status: "PENDING", scheduledFor: { gte: new Date(shopToday()) } } });
      if (!c.address) await tx.customer.update({ where: { id: c.id }, data: { address: input.address } });
      await ensureStandingPickups(tx, user.tenantId, c.id);
      await audit(tx, user, "WEEKLY_PICKUP", "Customer", c.id, null, terms);
    });
    revalidatePath(`/customers/${input.customerId}`);
    revalidatePath("/deliveries");
    return null;
  });
}

/** Stops the weekly pickup; a trip already planned but not done is taken off the driver's list. */
export async function stopStandingPickup(raw: unknown) {
  return runAction(standingStopSchema, "delivery.manage", raw, async (input, { user, db }) => {
    await db.$transaction(async (tx) => {
      const s = await tx.standingPickup.findFirst({ where: { customerId: input.customerId, active: true } });
      if (!s) throw new RuleError("not_found");
      await tx.standingPickup.update({ where: { id: s.id }, data: { active: false } });
      await tx.delivery.deleteMany({ where: { standingId: s.id, status: "PENDING" } });
      await audit(tx, user, "WEEKLY_PICKUP_STOP", "Customer", input.customerId, { weekday: s.weekday, slot: s.slot }, null);
    });
    revalidatePath(`/customers/${input.customerId}`);
    revalidatePath("/deliveries");
    return null;
  });
}

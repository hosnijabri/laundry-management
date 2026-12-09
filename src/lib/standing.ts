import "server-only";
import type { TenantDb, TenantTx } from "@/lib/db";
import { shopToday } from "@/lib/domain";
import { nextWeekday } from "@/lib/portal";

/**
 * Puts each active weekly pickup's next trip (within the coming 7 days) on the driver's list. Safe to call on
 * every load: one trip per weekly pickup and date (unique index), and a trip the customer cancelled stays cancelled.
 */
export async function ensureStandingPickups(db: TenantDb | TenantTx, tenantId: string, customerId?: string) {
  const list = await db.standingPickup.findMany({
    where: { active: true, ...(customerId ? { customerId } : {}) },
    select: { id: true, customerId: true, weekday: true, slot: true, address: true },
  });
  if (list.length === 0) return;
  const today = shopToday();
  const { deliveryFee } = await db.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { deliveryFee: true } });
  await db.delivery.createMany({
    data: list.map((s) => ({
      tenantId,
      kind: "PICKUP" as const,
      customerId: s.customerId,
      address: s.address,
      scheduledFor: new Date(nextWeekday(today, s.weekday)),
      fee: deliveryFee,
      slot: s.slot,
      items: [],
      standingId: s.id,
      createdById: null,
    })),
    skipDuplicates: true,
  });
}

import "server-only";
import bcrypt from "bcryptjs";
import type { TenantTx } from "@/lib/db";
import type { CurrentUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { RuleError, deriveStatus, fromMillimes, toMillimes } from "@/lib/rules";
import type { Prisma } from "@/generated/prisma/client";

export async function audit(
  tx: TenantTx,
  user: CurrentUser,
  action: string,
  entity: string,
  entityId: string,
  before: unknown,
  after: unknown,
) {
  await tx.auditLog.create({
    data: {
      tenantId: user.tenantId,
      userId: user.id,
      action,
      entity,
      entityId,
      before: (before ?? undefined) as Prisma.InputJsonValue | undefined,
      after: (after ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  });
}

/** Recompute the cached Order.status from its items (rule 13). */
export async function syncOrderStatus(tx: TenantTx, orderId: string) {
  const o = await tx.order.findFirstOrThrow({
    where: { id: orderId },
    select: { readyAt: true, collectedAt: true, status: true, items: { select: { onHold: true } } },
  });
  const status = deriveStatus(o);
  if (status !== o.status) await tx.order.update({ where: { id: orderId }, data: { status } });
}

export async function openCashSessionId(tx: TenantTx, branchId: string): Promise<string | null> {
  const s = await tx.cashSession.findFirst({ where: { branchId, closedAt: null }, orderBy: { openedAt: "desc" } });
  return s?.id ?? null;
}

/** Reception price changes need an OWNER/MANAGER PIN; returns the approver id or null. */
export async function verifyManagerPin(tx: TenantTx, pin: string): Promise<string | null> {
  const managers = await tx.user.findMany({
    where: { active: true, role: { in: ["OWNER", "MANAGER"] }, pinHash: { not: null } },
    select: { id: true, pinHash: true },
  });
  for (const m of managers) if (await bcrypt.compare(pin, m.pinHash!)) return m.id;
  return null;
}

/** Current Price row for each (garmentType, service) pair. */
export async function currentPrices(tx: TenantTx, garmentTypeIds: string[], at = new Date()) {
  const rows = await tx.price.findMany({
    where: {
      garmentTypeId: { in: garmentTypeIds },
      validFrom: { lte: at },
      OR: [{ validTo: null }, { validTo: { gt: at } }],
    },
    orderBy: { validFrom: "desc" },
  });
  const map = new Map<string, (typeof rows)[number]>();
  for (const r of rows) {
    const k = `${r.garmentTypeId}:${r.serviceId}`;
    if (!map.has(k)) map.set(k, r);
  }
  return map;
}

/** Today as YYYY-MM-DD in the shop's fixed UTC+1 clock. */
export function shopToday(now = Date.now()) {
  return new Date(now + 3600_000).toISOString().slice(0, 10);
}

/**
 * Hands a ready order to the customer and settles the balance. Shared by the counter and the driver.
 * Business clients take it on account; a driver's cash stays out of the shop's till.
 */
export async function collectInTx(
  tx: TenantTx,
  user: CurrentUser,
  input: { orderId: string; method: "CASH" | "CARD"; credit: boolean },
) {
  const o = await tx.order.findFirst({ where: { id: input.orderId }, include: { customer: { select: { isBusiness: true } } } });
  if (!o) throw new RuleError("not_found");
  // Conditional update guards against double collection from two counters.
  const res = await tx.order.updateMany({
    where: { id: o.id, readyAt: { not: null }, collectedAt: null },
    data: { collectedAt: new Date(), collectedById: user.id, status: "COLLECTED" },
  });
  if (res.count === 0) throw new RuleError("order_not_ready");

  const balance = toMillimes(o.total) - toMillimes(o.paid);
  if (balance > 0 && !o.customer.isBusiness) {
    if (input.credit) {
      if (!can(user.role, "credit.grant")) throw new RuleError("credit_owner_only");
      await tx.order.update({ where: { id: o.id }, data: { credit: true } });
      await audit(tx, user, "CREDIT", "Order", o.id, { balance: fromMillimes(balance) }, { credit: true });
    } else {
      await tx.payment.create({
        data: {
          tenantId: user.tenantId,
          orderId: o.id,
          amount: fromMillimes(balance),
          method: input.method,
          userId: user.id,
          cashSessionId: input.method === "CASH" && user.role !== "DRIVER" ? await openCashSessionId(tx, o.branchId) : null,
        },
      });
      await tx.order.update({ where: { id: o.id }, data: { paid: o.total } });
    }
  }
  await tx.orderItem.updateMany({ where: { orderId: o.id }, data: { currentStage: "COLLECTED" } });
  return o.id;
}

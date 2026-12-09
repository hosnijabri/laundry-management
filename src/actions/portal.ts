"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { prisma, tenantDb } from "@/lib/db";
import { runAction, type ActionResult } from "@/lib/session";
import { RuleError } from "@/lib/rules";
import { portalCancelSchema, portalPickupSchema, portalQuickSchema, portalShareSchema } from "@/lib/schemas";
import { audit, shopToday } from "@/lib/domain";
import { createPickup } from "@/lib/pickups";
import { publicBase } from "@/lib/public-url";

const DAY = 86_400_000;

/** Like runAction, but the caller is a customer holding their page's secret instead of a signed-in user. */
async function runPortal<S extends z.ZodType<{ token: string }>, T>(
  schema: S,
  raw: unknown,
  fn: (input: z.infer<S>, c: { id: string; tenantId: string; address: string }) => Promise<T>,
): Promise<ActionResult<T>> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const c = await prisma.customer.findUnique({
    where: { portalToken: parsed.data.token },
    select: { id: true, tenantId: true, address: true },
  });
  if (!c) return { ok: false, error: "not_found" };
  try {
    const data = await fn(parsed.data, c);
    revalidatePath(`/c/${parsed.data.token}`);
    revalidatePath("/deliveries");
    return { ok: true, data };
  } catch (e) {
    if (e instanceof RuleError) return { ok: false, error: e.code };
    console.error(e);
    return { ok: false, error: "server_error" };
  }
}

/** The customer asks the driver to fetch their clothes, listing what they will hand over. */
export async function requestPickupOnline(raw: unknown) {
  return runPortal(portalPickupSchema, raw, (input, c) => createPickup(c, input));
}

/** One tap for customers who just want the driver to come: tomorrow morning, to their saved address, no list. */
export async function requestQuickPickup(raw: unknown) {
  return runPortal(portalQuickSchema, raw, async (_input, c) => {
    if (c.address.trim().length < 5) throw new RuleError("invalid_input");
    return createPickup(c, { items: [], address: c.address, date: shopToday(Date.now() + DAY), slot: "morning", note: "" });
  });
}

/** The customer withdraws a pickup they asked for, while the driver has not done it. */
export async function cancelPickupOnline(raw: unknown) {
  return runPortal(portalCancelSchema, raw, async (input, c) => {
    const res = await tenantDb(c.tenantId).delivery.updateMany({
      where: { id: input.id, customerId: c.id, kind: "PICKUP", status: "PENDING", createdById: null },
      data: { status: "CANCELLED" },
    });
    if (res.count === 0) throw new RuleError("not_found");
    return null;
  });
}

/** Staff get (or replace) the customer's private page link, to send by WhatsApp. */
export async function sharePortal(raw: unknown) {
  return runAction(portalShareSchema, "order.create", raw, async (input, { user, db }) => {
    const c = await db.customer.findFirst({ where: { id: input.customerId }, select: { id: true, portalToken: true } });
    if (!c) throw new RuleError("customer_not_found");
    let token = c.portalToken;
    if (!token || input.reset) {
      token = randomUUID();
      await db.$transaction(async (tx) => {
        await tx.customer.update({ where: { id: c.id }, data: { portalToken: token } });
        if (input.reset) await audit(tx, user, "PORTAL_RESET", "Customer", c.id, null, null);
      });
    }
    return { url: `${await publicBase()}/c/${token}` };
  });
}

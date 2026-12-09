"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/lib/session";
import { RuleError, fromMillimes, toMillimes } from "@/lib/rules";
import { cancelPackSchema, packPlanSchema, sellPackSchema } from "@/lib/schemas";
import { audit, openCashSessionId } from "@/lib/domain";
import { packExpiry } from "@/lib/packs";

export async function savePackPlan(raw: unknown) {
  return runAction(packPlanSchema, "settings.manage", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      // Only this shop's garments and services.
      const [types, services] = await Promise.all([
        tx.garmentType.count({ where: { id: { in: input.garmentTypeIds } } }),
        tx.service.count({ where: { id: { in: input.serviceIds } } }),
      ]);
      if (types !== new Set(input.garmentTypeIds).size || services !== new Set(input.serviceIds).size) throw new RuleError("not_found");
      const data = {
        nameAr: input.nameAr,
        nameFr: input.nameFr,
        nameEn: input.nameEn,
        price: fromMillimes(toMillimes(input.price)),
        quota: input.quota,
        validDays: input.validDays,
        garmentTypeIds: [...new Set(input.garmentTypeIds)],
        serviceIds: [...new Set(input.serviceIds)],
        sortOrder: input.sortOrder,
        active: input.active,
      };
      const before = input.id ? await tx.packPlan.findFirst({ where: { id: input.id } }) : null;
      if (input.id && !before) throw new RuleError("not_found");
      const plan = before
        ? await tx.packPlan.update({ where: { id: before.id }, data })
        : await tx.packPlan.create({ data: { ...data, tenantId: user.tenantId } });
      await audit(tx, user, "PACK_PLAN", "PackPlan", plan.id, before ? { ...before, price: before.price.toString() } : null, data);
      return { id: plan.id };
    }),
  );
}

/** Sells a pack: the plan's terms are copied onto the customer's pack and the price is taken as a payment. */
export async function sellPack(raw: unknown) {
  return runAction(sellPackSchema, "payment.take", raw, async (input, { user, db }) => {
    const res = await db.$transaction(async (tx) => {
      const [customer, plan, branch] = await Promise.all([
        tx.customer.findFirst({ where: { id: input.customerId } }),
        tx.packPlan.findFirst({ where: { id: input.planId, active: true } }),
        tx.branch.findFirst({ orderBy: { name: "asc" } }),
      ]);
      if (!customer || !plan) throw new RuleError("not_found");
      if (!branch) throw new RuleError("branch_missing");
      const now = new Date();
      const pack = await tx.customerPack.create({
        data: {
          tenantId: user.tenantId,
          customerId: customer.id,
          planId: plan.id,
          nameAr: plan.nameAr,
          nameFr: plan.nameFr,
          nameEn: plan.nameEn,
          price: plan.price,
          quota: plan.quota,
          garmentTypeIds: plan.garmentTypeIds,
          serviceIds: plan.serviceIds,
          expiresAt: packExpiry(plan.validDays, now),
        },
      });
      if (toMillimes(plan.price) > 0)
        await tx.payment.create({
          data: {
            tenantId: user.tenantId,
            customerPackId: pack.id,
            amount: plan.price,
            method: input.method,
            userId: user.id,
            cashSessionId: input.method === "CASH" ? await openCashSessionId(tx, branch.id) : null,
          },
        });
      await audit(tx, user, "PACK_SOLD", "CustomerPack", pack.id, null, { customerId: customer.id, planId: plan.id, price: plan.price.toString(), method: input.method });
      const { id, nameAr, nameFr, nameEn, quota, used, garmentTypeIds, serviceIds, expiresAt, cancelledAt } = pack;
      return { customerId: customer.id, pack: { id, nameAr, nameFr, nameEn, quota, used, garmentTypeIds, serviceIds, expiresAt, cancelledAt } };
    });
    revalidatePath(`/customers/${res.customerId}`);
    return res;
  });
}

/** Cancels a pack sold by mistake and gives the money back. Only before any garment has used it. */
export async function cancelPack(raw: unknown) {
  return runAction(cancelPackSchema, "price.override", raw, async (input, { user, db }) => {
    const res = await db.$transaction(async (tx) => {
      // Lock the pack so an order can't use it while it is being cancelled.
      await tx.$queryRaw`SELECT id FROM "CustomerPack" WHERE id = ${input.packId}::uuid AND "tenantId" = ${user.tenantId}::uuid FOR UPDATE`;
      const pack = await tx.customerPack.findFirst({ where: { id: input.packId }, include: { payments: true } });
      if (!pack) throw new RuleError("not_found");
      if (pack.cancelledAt || pack.used > 0) throw new RuleError("pack_in_use");
      const branch = await tx.branch.findFirst({ orderBy: { name: "asc" } });
      if (!branch) throw new RuleError("branch_missing");
      // Refund each payment in its own method (normally one).
      for (const p of pack.payments.filter((x) => toMillimes(x.amount) > 0))
        await tx.payment.create({
          data: {
            tenantId: user.tenantId,
            customerPackId: pack.id,
            amount: fromMillimes(-toMillimes(p.amount)),
            method: p.method,
            userId: user.id,
            cashSessionId: p.method === "CASH" ? await openCashSessionId(tx, branch.id) : null,
          },
        });
      await tx.customerPack.update({ where: { id: pack.id }, data: { cancelledAt: new Date() } });
      await audit(tx, user, "PACK_CANCELLED", "CustomerPack", pack.id, { price: pack.price.toString() }, { refunded: fromMillimes(pack.payments.reduce((a, p) => a + toMillimes(p.amount), 0)) });
      return { customerId: pack.customerId };
    });
    revalidatePath(`/customers/${res.customerId}`);
    return true;
  });
}

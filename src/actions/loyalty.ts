"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/lib/session";
import { RuleError, fromMillimes, toMillimes } from "@/lib/rules";
import { loyaltyRulesSchema, redeemSchema } from "@/lib/schemas";
import { audit } from "@/lib/domain";
import { loyaltyRules, loyaltyStatus, rewardOn } from "@/lib/loyalty";

export async function saveLoyaltyRules(raw: unknown) {
  return runAction(loyaltyRulesSchema, "settings.manage", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      const before = await tx.tenant.findUniqueOrThrow({ where: { id: user.tenantId }, select: { loyaltyRules: true } });
      await tx.tenant.update({ where: { id: user.tenantId }, data: { loyaltyRules: input } });
      await audit(tx, user, "LOYALTY_RULES", "Tenant", user.tenantId, before.loyaltyRules, input);
      return true;
    }),
  );
}

/** Spends one reward's points for a discount on the order's unpaid balance. Everything is recomputed here. */
export async function redeemReward(raw: unknown) {
  return runAction(redeemSchema, "payment.take", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      const o = await tx.order.findFirst({ where: { id: input.orderId }, include: { customer: { select: { id: true, isBusiness: true } } } });
      if (!o) throw new RuleError("not_found");
      // One redemption at a time per customer: lock the customer row until this transaction ends.
      await tx.$queryRaw`SELECT id FROM "Customer" WHERE id = ${o.customerId}::uuid AND "tenantId" = ${user.tenantId}::uuid FOR UPDATE`;
      const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: user.tenantId }, select: { loyaltyRules: true } });
      const rules = loyaltyRules(tenant.loyaltyRules);
      const status = o.invoiceId ? null : await loyaltyStatus(tx, o.customer, rules);
      if (!status) throw new RuleError("loyalty_off");
      if (status.points < rules.rewardPoints) throw new RuleError("not_enough_points");
      const amount = o.collectedAt ? 0 : rewardOn(toMillimes(o.total) - toMillimes(o.paid), rules);
      if (amount <= 0) throw new RuleError("nothing_to_pay");
      await tx.order.update({
        where: { id: o.id },
        data: { total: fromMillimes(toMillimes(o.total) - amount), discount: fromMillimes(toMillimes(o.discount) + amount) },
      });
      const r = await tx.loyaltyRedemption.create({
        data: { tenantId: user.tenantId, customerId: o.customerId, orderId: o.id, points: rules.rewardPoints, amount: fromMillimes(amount), userId: user.id },
      });
      await audit(tx, user, "LOYALTY_REDEEM", "Order", o.id, { total: fromMillimes(toMillimes(o.total)) }, { redemption: r.id, points: rules.rewardPoints, discount: fromMillimes(amount) });
      revalidatePath(`/orders/${o.id}`);
      return { amount: fromMillimes(amount) };
    }),
  );
}

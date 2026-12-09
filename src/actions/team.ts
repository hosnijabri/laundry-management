"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/lib/session";
import { RuleError } from "@/lib/rules";
import { awardBonusSchema, bonusRulesSchema } from "@/lib/schemas";
import { audit } from "@/lib/domain";
import { bonusRules, periodRange } from "@/lib/bonus";
import { leaderboard } from "@/lib/team";

export async function saveBonusRules(raw: unknown) {
  return runAction(bonusRulesSchema, "bonus.manage", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      const before = await tx.tenant.findUniqueOrThrow({ where: { id: user.tenantId }, select: { bonusRules: true } });
      await tx.tenant.update({ where: { id: user.tenantId }, data: { bonusRules: input } });
      await audit(tx, user, "BONUS_RULES", "Tenant", user.tenantId, before.bonusRules, input);
      revalidatePath("/team");
      return true;
    }),
  );
}

/** Records a bonus for one player and period. Points are recomputed here, never taken from the browser. */
export async function awardBonus(raw: unknown) {
  return runAction(awardBonusSchema, "bonus.manage", raw, async (input, { user, db }) => {
    const { start, end } = periodRange(input.period, new Date(), input.offset);
    const tenant = await db.tenant.findUniqueOrThrow({ where: { id: user.tenantId }, select: { bonusRules: true } });
    const row = (await leaderboard(db, { start, end }, bonusRules(tenant.bonusRules))).find((r) => r.id === input.userId);
    if (!row) throw new RuleError("not_found");
    return db.$transaction(async (tx) => {
      const dup = await tx.bonusAward.findFirst({ where: { userId: input.userId, periodStart: start } });
      if (dup) throw new RuleError("already_awarded");
      const award = await tx.bonusAward.create({
        data: { tenantId: user.tenantId, userId: input.userId, periodStart: start, periodEnd: end, points: row.points, amount: input.amount, note: input.note, givenById: user.id },
      });
      await audit(tx, user, "BONUS_AWARD", "BonusAward", award.id, null, { userId: input.userId, points: row.points, amount: input.amount });
      revalidatePath("/team");
      return true;
    });
  });
}

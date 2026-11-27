"use server";

import { z } from "zod";
import { runAction } from "@/lib/session";
import { RuleError, fromMillimes, parseLocalDate, toMillimes } from "@/lib/rules";
import { moneyString } from "@/lib/schemas";

const qty = z.string().trim().regex(/^\d+(\.\d{1,3})?$/);
const positive = qty.refine((v) => Number(v) > 0);

export async function saveSupplyItem(raw: unknown) {
  return runAction(
    z.object({ id: z.uuid().optional(), name: z.string().trim().min(1).max(60), unit: z.string().trim().min(1).max(15), minQuantity: qty, active: z.boolean() }),
    "supplies.manage",
    raw,
    async ({ id, ...data }, { user, db }) => {
      if (id) {
        const r = await db.supplyItem.updateMany({ where: { id }, data });
        if (r.count !== 1) throw new RuleError("not_found");
        return { id };
      }
      const item = await db.supplyItem.create({ data: { ...data, tenantId: user.tenantId } });
      return { id: item.id };
    },
  );
}

/** A purchase adds to stock AND records the expense, so profit stays right without typing it twice. */
export async function recordPurchase(raw: unknown) {
  return runAction(
    z.object({ itemId: z.uuid(), quantity: positive, cost: moneyString, categoryId: z.uuid(), date: z.iso.date(), note: z.string().trim().max(200).optional() }),
    "supplies.manage",
    raw,
    async (input, { user, db }) =>
      db.$transaction(async (tx) => {
        const [item, branch, category] = await Promise.all([
          tx.supplyItem.findFirst({ where: { id: input.itemId } }),
          tx.branch.findFirst({ orderBy: { name: "asc" } }),
          tx.expenseCategory.findFirst({ where: { id: input.categoryId, active: true } }),
        ]);
        if (!item || !category) throw new RuleError("not_found");
        if (!branch) throw new RuleError("branch_missing");
        if (toMillimes(input.cost) <= 0) throw new RuleError("invalid_input");
        const expense = await tx.expense.create({
          data: {
            tenantId: user.tenantId,
            branchId: branch.id,
            categoryId: category.id,
            amount: fromMillimes(toMillimes(input.cost)),
            date: new Date(parseLocalDate(input.date).getTime() + 12 * 3600_000),
            note: `${item.name}: ${input.quantity} ${item.unit}${input.note ? ` · ${input.note}` : ""}`,
            createdById: user.id,
          },
        });
        await tx.supplyMovement.create({
          data: { tenantId: user.tenantId, itemId: item.id, type: "PURCHASE", delta: input.quantity, expenseId: expense.id, note: input.note, userId: user.id },
        });
        await tx.supplyItem.update({ where: { id: item.id }, data: { quantity: { increment: input.quantity } } });
        return true;
      }),
  );
}

export async function recordUse(raw: unknown) {
  return runAction(
    z.object({ itemId: z.uuid(), quantity: positive, note: z.string().trim().max(200).optional() }),
    "supplies.manage",
    raw,
    async (input, { user, db }) =>
      db.$transaction(async (tx) => {
        // Conditional update: never goes below zero, even with two devices at once.
        const r = await tx.supplyItem.updateMany({
          where: { id: input.itemId, quantity: { gte: input.quantity } },
          data: { quantity: { decrement: input.quantity } },
        });
        if (r.count !== 1) throw new RuleError("not_enough_stock");
        await tx.supplyMovement.create({
          data: { tenantId: user.tenantId, itemId: input.itemId, type: "USE", delta: `-${input.quantity}`, note: input.note, userId: user.id },
        });
        return true;
      }),
  );
}

/** Physical count: sets the real quantity and records the difference. */
export async function recordCount(raw: unknown) {
  return runAction(z.object({ itemId: z.uuid(), counted: qty }), "supplies.manage", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      const item = await tx.supplyItem.findFirst({ where: { id: input.itemId } });
      if (!item) throw new RuleError("not_found");
      const deltaM = toMillimes(input.counted) - toMillimes(item.quantity);
      await tx.supplyItem.update({ where: { id: item.id }, data: { quantity: input.counted } });
      await tx.supplyMovement.create({
        data: { tenantId: user.tenantId, itemId: item.id, type: "COUNT", delta: fromMillimes(deltaM), userId: user.id },
      });
      return true;
    }),
  );
}

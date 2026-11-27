"use server";

import { runAction } from "@/lib/session";
import { RuleError, fromMillimes, toMillimes } from "@/lib/rules";
import { closeCashSchema, expenseSchema, openCashSchema } from "@/lib/schemas";
import { parseLocalDate } from "@/lib/rules";

export async function openCashSession(raw: unknown) {
  return runAction(openCashSchema, "cash.manage", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      const branch = await tx.branch.findFirst({ orderBy: { name: "asc" } });
      if (!branch) throw new RuleError("branch_missing");
      const open = await tx.cashSession.findFirst({ where: { branchId: branch.id, closedAt: null } });
      if (open) throw new RuleError("cash_already_open");
      const s = await tx.cashSession.create({
        data: {
          tenantId: user.tenantId,
          branchId: branch.id,
          openedById: user.id,
          openingAmount: fromMillimes(toMillimes(input.openingAmount)),
          expectedAmount: fromMillimes(toMillimes(input.openingAmount)),
        },
      });
      return { id: s.id };
    }),
  );
}

export async function closeCashSession(raw: unknown) {
  return runAction(closeCashSchema, "cash.manage", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      const s = await tx.cashSession.findFirst({ where: { id: input.sessionId, closedAt: null } });
      if (!s) throw new RuleError("cash_not_open");
      const cash = await tx.payment.aggregate({ where: { cashSessionId: s.id, method: "CASH" }, _sum: { amount: true } });
      const expected = toMillimes(s.openingAmount) + toMillimes(cash._sum.amount ?? 0);
      await tx.cashSession.update({
        where: { id: s.id },
        data: {
          expectedAmount: fromMillimes(expected),
          countedAmount: fromMillimes(toMillimes(input.countedAmount)),
          closedById: user.id,
          closedAt: new Date(),
        },
      });
      return { expected: fromMillimes(expected), difference: fromMillimes(toMillimes(input.countedAmount) - expected) };
    }),
  );
}

export async function addExpense(raw: unknown) {
  return runAction(expenseSchema, "expenses.manage", raw, async (input, { user, db }) => {
    const [branch, category] = await Promise.all([
      db.branch.findFirst({ orderBy: { name: "asc" } }),
      db.expenseCategory.findFirst({ where: { id: input.categoryId, active: true } }),
    ]);
    if (!branch) throw new RuleError("branch_missing");
    if (!category) throw new RuleError("not_found");
    const e = await db.expense.create({
      data: {
        tenantId: user.tenantId,
        branchId: branch.id,
        categoryId: category.id,
        amount: fromMillimes(toMillimes(input.amount)),
        date: new Date(parseLocalDate(input.date).getTime() + 12 * 3600_000),
        note: input.note || null,
        createdById: user.id,
      },
    });
    return { id: e.id };
  });
}

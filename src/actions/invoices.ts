"use server";

import { z } from "zod";
import { runAction } from "@/lib/session";
import { RuleError, fromMillimes, toMillimes } from "@/lib/rules";
import { STAMP_MILLIMES, monthRange } from "@/lib/invoice";
import { audit, openCashSessionId } from "@/lib/domain";

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

/** One invoice per business client and month: every order received that month and not invoiced yet. */
export async function createInvoice(raw: unknown) {
  return runAction(z.object({ customerId: z.uuid(), month }), "invoices.manage", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      const customer = await tx.customer.findFirst({ where: { id: input.customerId } });
      if (!customer?.isBusiness) throw new RuleError("not_business_customer");
      const { start, end } = monthRange(input.month);
      const orders = await tx.order.findMany({
        where: { customerId: customer.id, invoiceId: null, receivedAt: { gte: start, lt: end } },
        select: { id: true, total: true, paid: true },
      });
      if (!orders.length) throw new RuleError("nothing_to_invoice");

      // Gap-free per-shop numbering: the counter row is locked by this update until the transaction ends.
      const counter = await tx.orderCounter.update({ where: { tenantId: user.tenantId }, data: { nextInvoiceNumber: { increment: 1 } } });
      const invoice = await tx.invoice.create({
        data: {
          tenantId: user.tenantId,
          number: counter.nextInvoiceNumber - 1,
          customerId: customer.id,
          periodStart: start,
          periodEnd: end,
          totalTtc: fromMillimes(orders.reduce((a, o) => a + toMillimes(o.total), 0)),
          alreadyPaid: fromMillimes(orders.reduce((a, o) => a + toMillimes(o.paid), 0)),
          stamp: fromMillimes(STAMP_MILLIMES),
          createdById: user.id,
        },
      });
      await tx.order.updateMany({ where: { id: { in: orders.map((o) => o.id) } }, data: { invoiceId: invoice.id } });
      await audit(tx, user, "INVOICE_CREATE", "Invoice", invoice.id, null, { number: invoice.number, orders: orders.length });
      return { id: invoice.id };
    }),
  );
}

/** Records the client's payment: settles every order of the invoice with the chosen method. */
export async function markInvoicePaid(raw: unknown) {
  return runAction(
    z.object({ id: z.uuid(), method: z.enum(["TRANSFER", "CHEQUE", "CASH", "CARD"]) }),
    "invoices.manage",
    raw,
    async (input, { user, db }) =>
      db.$transaction(async (tx) => {
        const inv = await tx.invoice.findFirst({ where: { id: input.id }, include: { orders: true } });
        if (!inv) throw new RuleError("not_found");
        if (inv.cancelledAt) throw new RuleError("invoice_cancelled");
        // Conditional update: a second click (or second device) cannot pay twice.
        const r = await tx.invoice.updateMany({ where: { id: inv.id, paidAt: null }, data: { paidAt: new Date(), paymentMethod: input.method } });
        if (r.count !== 1) throw new RuleError("invoice_already_paid");
        for (const o of inv.orders) {
          const balance = toMillimes(o.total) - toMillimes(o.paid);
          if (balance <= 0) continue;
          await tx.payment.create({
            data: {
              tenantId: user.tenantId,
              orderId: o.id,
              amount: fromMillimes(balance),
              method: input.method,
              userId: user.id,
              cashSessionId: input.method === "CASH" ? await openCashSessionId(tx, o.branchId) : null,
            },
          });
          await tx.order.update({ where: { id: o.id }, data: { paid: o.total } });
        }
        await audit(tx, user, "INVOICE_PAID", "Invoice", inv.id, null, { method: input.method });
        return true;
      }),
  );
}

/** Unpaid invoices only. The number stays used (no gaps rewritten); its orders can be invoiced again. */
export async function cancelInvoice(raw: unknown) {
  return runAction(z.object({ id: z.uuid() }), "invoices.manage", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      const r = await tx.invoice.updateMany({ where: { id: input.id, paidAt: null, cancelledAt: null }, data: { cancelledAt: new Date() } });
      if (r.count !== 1) throw new RuleError("invoice_not_cancellable");
      await tx.order.updateMany({ where: { invoiceId: input.id }, data: { invoiceId: null } });
      await audit(tx, user, "INVOICE_CANCEL", "Invoice", input.id, null, null);
      return true;
    }),
  );
}

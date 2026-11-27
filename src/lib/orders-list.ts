import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { isLate, toMillimes } from "@/lib/rules";
import { invoiceLabel } from "@/lib/invoice";
import type { OrderRow } from "@/components/orders-table";

/** Columns the orders table needs; use with findMany({ select: ORDER_ROW_SELECT }). */
export const ORDER_ROW_SELECT = {
  id: true,
  orderNumber: true,
  receivedAt: true,
  dueAt: true,
  readyAt: true,
  collectedAt: true,
  status: true,
  total: true,
  paid: true,
  customer: { select: { id: true, name: true, phone: true, isBusiness: true } },
  invoice: { select: { number: true, issuedAt: true, cancelledAt: true } },
  _count: { select: { items: true } },
} satisfies Prisma.OrderSelect;

type Selected = Prisma.OrderGetPayload<{ select: typeof ORDER_ROW_SELECT }>;

export function toOrderRow(o: Selected, now: Date): OrderRow {
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    receivedAt: o.receivedAt,
    dueAt: o.dueAt,
    status: o.status,
    late: isLate(o, now),
    customer: o.customer,
    garments: o._count.items,
    totalM: toMillimes(o.total),
    paidM: toMillimes(o.paid),
    invoice: o.invoice && !o.invoice.cancelledAt ? invoiceLabel(o.invoice.number, o.invoice.issuedAt) : null,
  };
}

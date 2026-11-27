import "server-only";
import type { TenantDb } from "@/lib/db";
import { toMillimes } from "@/lib/rules";
import { invoiceDue, invoiceLabel, splitVat } from "@/lib/invoice";

/** Everything the invoice page and its printable copy need, amounts in millimes. */
export async function loadInvoice(db: TenantDb, id: string) {
  const inv = await db.invoice.findFirst({
    where: { id },
    include: {
      tenant: true,
      customer: true,
      createdBy: { select: { name: true } },
      orders: {
        orderBy: { orderNumber: "asc" },
        select: { id: true, orderNumber: true, receivedAt: true, total: true, paid: true, _count: { select: { items: true } } },
      },
    },
  });
  if (!inv) return null;
  const totalTtc = toMillimes(inv.totalTtc);
  const alreadyPaid = toMillimes(inv.alreadyPaid);
  const stamp = toMillimes(inv.stamp);
  const rate = Number(inv.vatRate);
  return {
    id: inv.id,
    label: invoiceLabel(inv.number, inv.issuedAt),
    issuedAt: inv.issuedAt,
    periodStart: inv.periodStart,
    periodEnd: new Date(inv.periodEnd.getTime() - 1),
    paidAt: inv.paidAt,
    paymentMethod: inv.paymentMethod,
    cancelledAt: inv.cancelledAt,
    createdBy: inv.createdBy.name,
    shop: { name: inv.tenant.name, address: inv.tenant.address, phone: inv.tenant.phone, taxId: inv.tenant.taxId },
    customer: { id: inv.customer.id, name: inv.customer.name, phone: inv.customer.phone, address: inv.customer.address, taxId: inv.customer.taxId },
    orders: inv.orders.map((o) => ({ id: o.id, orderNumber: o.orderNumber, receivedAt: o.receivedAt, garments: o._count.items, totalM: toMillimes(o.total) })),
    rate,
    totalTtc,
    ...splitVat(totalTtc, rate),
    alreadyPaid,
    stamp,
    due: invoiceDue(totalTtc, alreadyPaid, stamp),
  };
}

export type InvoiceView = NonNullable<Awaited<ReturnType<typeof loadInvoice>>>;

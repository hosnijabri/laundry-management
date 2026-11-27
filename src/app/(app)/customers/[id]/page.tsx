import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, Banknote, CalendarClock, CircleAlert, ClipboardPlus, Pencil, ShoppingBag, Truck } from "lucide-react";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { fmtDate } from "@/lib/format";
import { fromMillimes, toMillimes } from "@/lib/rules";
import { invoiceDue, invoiceLabel } from "@/lib/invoice";
import { ORDER_ROW_SELECT, toOrderRow } from "@/lib/orders-list";
import { Ltr, Pill, Section } from "@/components/bits";
import { Stat } from "@/components/stat";
import { OrdersTable } from "@/components/orders-table";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CustomerDialog } from "../customer-form";
import { DeliveryDialog } from "@/components/delivery-dialog";
import { shopToday } from "@/lib/domain";
import { InvoiceStatus } from "@/components/invoice-status";

export const metadata = { title: "Customer" };

export default async function CustomerPage({ params }: PageProps<"/customers/[id]">) {
  const user = await requirePage("order.create");
  const t = await getTranslations();
  const locale = await getLocale();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = tenantDb(user.tenantId);
  const c = await db.customer.findFirst({ where: { id } });
  if (!c) notFound();

  const tenant = await db.tenant.findUniqueOrThrow({ where: { id: user.tenantId }, select: { deliveryFee: true } });
  const canInvoices = can(user.role, "invoices.manage");
  const [orders, agg, invoices] = await Promise.all([
    db.order.findMany({ where: { customerId: c.id }, orderBy: { receivedAt: "desc" }, take: 100, select: ORDER_ROW_SELECT }),
    db.order.aggregate({ where: { customerId: c.id }, _count: { _all: true }, _sum: { total: true, paid: true }, _max: { receivedAt: true } }),
    c.isBusiness && canInvoices ? db.invoice.findMany({ where: { customerId: c.id }, orderBy: { issuedAt: "desc" }, take: 24 }) : Promise.resolve([]),
  ]);
  const billed = toMillimes(agg._sum.total ?? 0);
  const balance = Math.max(0, billed - toMillimes(agg._sum.paid ?? 0));
  const now = new Date();

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="outline" className="h-11">
          <Link href="/customers">
            <ArrowLeft className="rtl:rotate-180" /> {t("common.back")}
          </Link>
        </Button>
        <div className="me-auto min-w-0">
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold">
            <bdi>{c.name}</bdi>
            {c.isBusiness ? <Pill tone="info">{t("customers.business")}</Pill> : null}
          </h1>
          <p className="text-sm text-muted-foreground">
            <Ltr>{c.phone}</Ltr>
          </p>
        </div>
        <CustomerDialog
          row={{
            id: c.id,
            name: c.name,
            phone: c.phone,
            locale: c.locale as "ar" | "fr" | "en",
            isBusiness: c.isBusiness,
            taxId: c.taxId,
            address: c.address,
            discountPercent: c.discountPercent,
          }}
          canTerms={can(user.role, "price.override")}
          trigger={
            <Button variant="outline" className="h-11">
              <Pencil /> {t("customers.edit")}
            </Button>
          }
        />
        {can(user.role, "delivery.manage") ? (
          <DeliveryDialog
            kind="PICKUP"
            customer={{ id: c.id, name: c.name, phone: c.phone, address: c.address }}
            fee={tenant.deliveryFee.toString()}
            today={shopToday()}
            trigger={
              <Button variant="outline" className="h-11">
                <Truck /> {t("deliveries.customerPickup")}
              </Button>
            }
          />
        ) : null}
        <Button asChild className="h-11">
          <Link href={`/reception?customer=${c.id}`}>
            <ClipboardPlus /> {t("customers.newOrder")}
          </Link>
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat accent={1} icon={ShoppingBag} label={t("customers.orders")} value={agg._count._all} />
        <Stat accent={3} icon={Banknote} label={t("customers.billed")} value={fromMillimes(billed)} unit={t("common.currency")} />
        <Stat
          accent={2}
          icon={CircleAlert}
          label={t("orders.cols.balance")}
          value={fromMillimes(balance)}
          unit={t("common.currency")}
          href={balance > 0 ? `/orders?q=${encodeURIComponent(c.phone)}&unpaid=1` : undefined}
        />
        <Stat accent={5} icon={CalendarClock} label={t("customers.lastVisit")} value={agg._max.receivedAt ? fmtDate(agg._max.receivedAt, locale) : "—"} />
      </div>

      {c.isBusiness ? (
        <Section title={t("customers.terms")}>
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-muted-foreground">{t("customers.discount")}</dt>
              <dd className="text-lg font-semibold">
                <Ltr>{`${c.discountPercent}%`}</Ltr>
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("customers.taxId")}</dt>
              <dd className="font-medium">
                <Ltr>{c.taxId || "—"}</Ltr>
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("customers.address")}</dt>
              <dd className="font-medium">{c.address || "—"}</dd>
            </div>
          </dl>
        </Section>
      ) : null}

      {c.isBusiness && canInvoices ? (
        <Section
          title={t("invoices.title")}
          actions={
            <Button asChild variant="outline" className="h-11">
              <Link href={`/invoices?customer=${c.id}`}>{t("invoices.new")}</Link>
            </Button>
          }
        >
          {invoices.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">{t("invoices.none")}</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("invoices.number")}</TableHead>
                    <TableHead>{t("invoices.period")}</TableHead>
                    <TableHead className="text-end">{t("invoices.due")}</TableHead>
                    <TableHead>{t("orders.cols.status")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoices.map((i) => (
                    <TableRow key={i.id}>
                      <TableCell>
                        <Link href={`/invoices/${i.id}`} className="font-semibold text-primary underline-offset-4 hover:underline">
                          <Ltr>{invoiceLabel(i.number, i.issuedAt)}</Ltr>
                        </Link>
                      </TableCell>
                      <TableCell>
                        <bdi>{fmtDate(i.periodStart, locale)}</bdi>
                      </TableCell>
                      <TableCell className="text-end">
                        <Ltr>{fromMillimes(invoiceDue(toMillimes(i.totalTtc), toMillimes(i.alreadyPaid), toMillimes(i.stamp)))}</Ltr>
                      </TableCell>
                      <TableCell>
                        <InvoiceStatus paidAt={i.paidAt} cancelledAt={i.cancelledAt} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </Section>
      ) : null}

      <Section title={t("customers.history")}>
        {orders.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t("orders.none")}</p>
        ) : (
          <OrdersTable rows={orders.map((o) => toOrderRow(o, now))} showCustomer={false} />
        )}
      </Section>
    </div>
  );
}

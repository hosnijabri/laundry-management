import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { fromMillimes, localDateKey, toMillimes } from "@/lib/rules";
import { invoiceDue, invoiceLabel, monthRange } from "@/lib/invoice";
import { ORDER_ROW_SELECT, toOrderRow } from "@/lib/orders-list";
import { Callout, Ltr, PageHeader, Section } from "@/components/bits";
import { OrdersTable } from "@/components/orders-table";
import { InvoiceStatus } from "@/components/invoice-status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CreateInvoiceButton } from "./invoice-actions";

export const metadata = { title: "Invoices" };

export default async function InvoicesPage({ searchParams }: PageProps<"/invoices">) {
  const user = await requirePage("invoices.manage");
  const t = await getTranslations();
  const locale = await getLocale();
  const sp = await searchParams;
  const db = tenantDb(user.tenantId);
  const now = new Date();
  const thisMonth = localDateKey(now).slice(0, 7);
  const month = typeof sp.month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month) ? sp.month : thisMonth;
  const customerId = typeof sp.customer === "string" && /^[0-9a-f-]{36}$/i.test(sp.customer) ? sp.customer : "";

  const [clients, invoices] = await Promise.all([
    db.customer.findMany({ where: { isBusiness: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.invoice.findMany({ orderBy: { issuedAt: "desc" }, take: 100, include: { customer: { select: { name: true } } } }),
  ]);
  const { start, end } = monthRange(month);
  const pending = customerId
    ? await db.order.findMany({
        where: { customerId, invoiceId: null, receivedAt: { gte: start, lt: end } },
        orderBy: { receivedAt: "asc" },
        select: ORDER_ROW_SELECT,
      })
    : [];
  const pendingTotal = pending.reduce((a, o) => a + toMillimes(o.total), 0);

  return (
    <div className="grid gap-4">
      <PageHeader title={t("invoices.title")} />

      <Section title={t("invoices.new")}>
        {clients.length === 0 ? (
          <Callout tone="info">
            {t("invoices.noClients")}{" "}
            <Link href="/customers" className="font-semibold underline underline-offset-4">
              {t("nav.customers")}
            </Link>
          </Callout>
        ) : (
          <form action="/invoices" className="flex flex-wrap items-end gap-3">
            <div className="grid min-w-56 flex-1 gap-1.5">
              <Label htmlFor="customer">{t("invoices.client")}</Label>
              <select id="customer" name="customer" defaultValue={customerId} required className="h-11 rounded-lg border border-input bg-card px-3 text-sm">
                <option value="" disabled>
                  {t("invoices.chooseClient")}
                </option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="month">{t("invoices.month")}</Label>
              <Input id="month" name="month" type="month" dir="ltr" defaultValue={month} max={thisMonth} className="h-11" />
            </div>
            <Button type="submit" variant="outline" className="h-11">
              {t("invoices.preview")}
            </Button>
          </form>
        )}

        {customerId ? (
          <div className="mt-4 grid gap-3 border-t pt-4">
            {pending.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">{t("invoices.nothingToInvoice")}</p>
            ) : (
              <>
                <OrdersTable rows={pending.map((o) => toOrderRow(o, now))} showCustomer={false} />
                <div className="flex flex-wrap items-center justify-end gap-4">
                  <p className="text-sm">
                    {t("invoices.ordersTotal", { count: pending.length })}{" "}
                    <strong>
                      <Ltr>{fromMillimes(pendingTotal)}</Ltr> {t("common.currency")}
                    </strong>
                  </p>
                  <CreateInvoiceButton customerId={customerId} month={month} />
                </div>
              </>
            )}
          </div>
        ) : null}
      </Section>

      <Section title={t("invoices.all")}>
        {invoices.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t("invoices.none")}</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("invoices.number")}</TableHead>
                  <TableHead>{t("invoices.client")}</TableHead>
                  <TableHead>{t("invoices.month")}</TableHead>
                  <TableHead>{t("invoices.issued")}</TableHead>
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
                      <bdi>{i.customer.name}</bdi>
                    </TableCell>
                    <TableCell>
                      <Ltr>{localDateKey(i.periodStart).slice(0, 7)}</Ltr>
                    </TableCell>
                    <TableCell>
                      <bdi>{fmtDate(i.issuedAt, locale)}</bdi>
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
    </div>
  );
}

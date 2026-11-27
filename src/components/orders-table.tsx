// Order rows shared by the orders list and the customer page. Server component (no client hooks).
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Ltr, Pill, statusTone } from "@/components/bits";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { fromMillimes } from "@/lib/rules";

export type OrderRow = {
  id: string;
  orderNumber: number;
  receivedAt: Date;
  dueAt: Date;
  status: string;
  late: boolean;
  customer: { id: string; name: string; phone: string; isBusiness: boolean };
  garments: number;
  totalM: number;
  paidM: number;
  invoice: string | null;
};

export function OrdersTable({
  rows,
  totals,
  showCustomer = true,
}: {
  rows: OrderRow[];
  totals?: { count: number; totalM: number; balanceM: number };
  showCustomer?: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("orders.cols.order")}</TableHead>
            {showCustomer ? <TableHead>{t("orders.cols.customer")}</TableHead> : null}
            <TableHead className="text-end">{t("orders.cols.garments")}</TableHead>
            <TableHead>{t("orders.cols.due")}</TableHead>
            <TableHead className="text-end">{t("orders.cols.total")}</TableHead>
            <TableHead className="text-end">{t("orders.cols.balance")}</TableHead>
            <TableHead>{t("orders.cols.status")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((o) => {
            const balance = Math.max(0, o.totalM - o.paidM);
            return (
              <TableRow key={o.id}>
                <TableCell>
                  <Link href={`/orders/${o.id}`} className="font-semibold text-primary underline-offset-4 hover:underline">
                    <Ltr>{o.orderNumber}</Ltr>
                  </Link>
                  <span className="block text-xs text-muted-foreground">
                    <bdi>{fmtDateTime(o.receivedAt, locale)}</bdi>
                  </span>
                </TableCell>
                {showCustomer ? (
                  <TableCell>
                    <Link href={`/customers/${o.customer.id}`} className="font-medium underline-offset-4 hover:underline">
                      <bdi>{o.customer.name}</bdi>
                    </Link>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Ltr>{o.customer.phone}</Ltr>
                      {o.customer.isBusiness ? <Pill tone="info">{t("customers.business")}</Pill> : null}
                    </span>
                  </TableCell>
                ) : null}
                <TableCell className="text-end tnum">{o.garments}</TableCell>
                <TableCell>
                  <bdi>{fmtDate(o.dueAt, locale)}</bdi> {o.late ? <Pill tone="bad">{t("common.late")}</Pill> : null}
                </TableCell>
                <TableCell className="text-end">
                  <Ltr>{fromMillimes(o.totalM)}</Ltr>
                </TableCell>
                <TableCell className="text-end">
                  {balance > 0 ? <Ltr className="font-semibold text-bad">{fromMillimes(balance)}</Ltr> : <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-1">
                    <Pill tone={statusTone(o.status)}>{t(`status.${o.status}`)}</Pill>
                    {o.invoice ? (
                      <Pill>
                        {t("invoices.short")} <Ltr>{o.invoice}</Ltr>
                      </Pill>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
        {totals ? (
          <TableFooter>
            <TableRow className="font-semibold">
              <TableCell colSpan={showCustomer ? 4 : 3}>{t("orders.count", { count: totals.count })}</TableCell>
              <TableCell className="text-end">
                <Ltr>{fromMillimes(totals.totalM)}</Ltr>
              </TableCell>
              <TableCell className="text-end">
                <Ltr className={totals.balanceM > 0 ? "text-bad" : ""}>{fromMillimes(totals.balanceM)}</Ltr>
              </TableCell>
              <TableCell />
            </TableRow>
          </TableFooter>
        ) : null}
      </Table>
    </div>
  );
}

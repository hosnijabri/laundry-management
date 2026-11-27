// The invoice as the client receives it. Same markup on screen and on the A4 print page.
import { useLocale, useTranslations } from "next-intl";
import { Ltr } from "@/components/bits";
import { fmtDateFull } from "@/lib/format";
import { fromMillimes } from "@/lib/rules";
import type { InvoiceView } from "@/lib/invoice-view";
import { cn } from "@/lib/utils";

function Row({ label, value, cur, strong }: { label: string; value: number; cur: string; strong?: boolean }) {
  return (
    <div className={cn("flex items-center justify-between gap-6 py-1.5", strong && "border-t pt-2.5 text-base font-bold")}>
      <span>{label}</span>
      <span>
        <Ltr>{fromMillimes(value)}</Ltr> {cur}
      </span>
    </div>
  );
}

export function InvoiceDocument({ inv, className }: { inv: InvoiceView; className?: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const cur = t("common.currency");
  return (
    <article className={cn("invoice-doc mx-auto w-full max-w-3xl rounded-2xl border bg-white p-6 text-[#0f1b33] shadow-card sm:p-10", className)}>
      <header className="flex flex-wrap items-start justify-between gap-6 border-b pb-6">
        <div className="text-sm leading-relaxed">
          <p className="text-xl font-bold">{inv.shop.name}</p>
          {inv.shop.address ? <p>{inv.shop.address}</p> : null}
          {inv.shop.phone ? (
            <p>
              {t("ticket.phone")} <Ltr>{inv.shop.phone}</Ltr>
            </p>
          ) : null}
          {inv.shop.taxId ? (
            <p>
              {t("invoices.taxId")} <Ltr>{inv.shop.taxId}</Ltr>
            </p>
          ) : null}
        </div>
        <div className="text-end text-sm leading-relaxed">
          <p className="text-2xl font-bold tracking-tight">{t("invoices.document")}</p>
          <p>
            {t("invoices.number")} <Ltr className="font-semibold">{inv.label}</Ltr>
          </p>
          <p>
            {t("invoices.issued")} <bdi>{fmtDateFull(inv.issuedAt, locale)}</bdi>
          </p>
          <p>
            {t("invoices.period")} <bdi>{fmtDateFull(inv.periodStart, locale)}</bdi> – <bdi>{fmtDateFull(inv.periodEnd, locale)}</bdi>
          </p>
        </div>
      </header>

      <section className="my-6 rounded-xl bg-[#f4f7fc] p-4 text-sm leading-relaxed">
        <p className="text-xs font-semibold text-[#5b6b85] uppercase">{t("invoices.billTo")}</p>
        <p className="text-base font-semibold">
          <bdi>{inv.customer.name}</bdi>
        </p>
        {inv.customer.address ? <p>{inv.customer.address}</p> : null}
        <p>
          <Ltr>{inv.customer.phone}</Ltr>
        </p>
        {inv.customer.taxId ? (
          <p>
            {t("invoices.taxId")} <Ltr>{inv.customer.taxId}</Ltr>
          </p>
        ) : null}
      </section>

      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-start text-[#5b6b85]">
            <th className="py-2 text-start font-medium">{t("orders.cols.order")}</th>
            <th className="py-2 text-start font-medium">{t("invoices.date")}</th>
            <th className="py-2 text-end font-medium">{t("orders.cols.garments")}</th>
            <th className="py-2 text-end font-medium">{t("invoices.amountTtc")}</th>
          </tr>
        </thead>
        <tbody>
          {inv.orders.map((o) => (
            <tr key={o.id} className="border-b border-dashed">
              <td className="py-2">
                <Ltr className="font-semibold">{o.orderNumber}</Ltr>
              </td>
              <td className="py-2">
                <bdi>{fmtDateFull(o.receivedAt, locale)}</bdi>
              </td>
              <td className="py-2 text-end tnum">{o.garments}</td>
              <td className="py-2 text-end">
                <Ltr>{fromMillimes(o.totalM)}</Ltr>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="ms-auto mt-6 grid max-w-sm text-sm">
        <Row cur={cur} label={t("invoices.totalHt")} value={inv.ht} />
        <Row cur={cur} label={t("invoices.vat", { rate: inv.rate })} value={inv.vat} />
        <Row cur={cur} label={t("invoices.totalTtc")} value={inv.totalTtc} strong />
        {inv.alreadyPaid > 0 ? <Row cur={cur} label={t("invoices.alreadyPaid")} value={-inv.alreadyPaid} /> : null}
        <Row cur={cur} label={t("invoices.stamp")} value={inv.stamp} />
        <Row cur={cur} label={t("invoices.netDue")} value={inv.due} strong />
      </div>

      <p className="mt-8 text-xs text-[#5b6b85]">{t("invoices.footer")}</p>
    </article>
  );
}

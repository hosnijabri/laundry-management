import { useTranslations } from "next-intl";
import { Pill } from "@/components/bits";

/** Paid / unpaid / cancelled badge for an invoice. */
export function InvoiceStatus({ paidAt, cancelledAt }: { paidAt: Date | string | null; cancelledAt: Date | string | null }) {
  const t = useTranslations();
  if (cancelledAt) return <Pill>{t("invoices.status.cancelled")}</Pill>;
  return paidAt ? <Pill tone="good">{t("invoices.status.paid")}</Pill> : <Pill tone="warn">{t("invoices.status.unpaid")}</Pill>;
}

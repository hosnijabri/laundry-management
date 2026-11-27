import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { loadInvoice } from "@/lib/invoice-view";
import { Section } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { InvoiceDocument } from "@/components/invoice-document";
import { InvoiceStatus } from "@/components/invoice-status";
import { InvoiceActions } from "../invoice-actions";

export const metadata = { title: "Invoice" };

export default async function InvoicePage({ params }: PageProps<"/invoices/[id]">) {
  const user = await requirePage("invoices.manage");
  const t = await getTranslations();
  const locale = await getLocale();
  const { id } = await params;
  const inv = /^[0-9a-f-]{36}$/i.test(id) ? await loadInvoice(tenantDb(user.tenantId), id) : null;
  if (!inv) notFound();

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="outline" className="h-11">
          <Link href="/invoices">
            <ArrowLeft className="rtl:rotate-180" /> {t("common.back")}
          </Link>
        </Button>
        <h1 className="me-auto text-2xl font-bold">
          {t("invoices.document")} <bdi dir="ltr">{inv.label}</bdi>
        </h1>
        <InvoiceStatus paidAt={inv.paidAt} cancelledAt={inv.cancelledAt} />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <InvoiceDocument inv={inv} />
        <Section>
          <InvoiceActions id={inv.id} paid={!!inv.paidAt} cancelled={!!inv.cancelledAt} />
          <dl className="mt-4 grid gap-1 border-t pt-4 text-sm text-muted-foreground">
            <dt>{t("invoices.createdBy")}</dt>
            <dd className="text-foreground">{inv.createdBy}</dd>
            {inv.paidAt ? (
              <>
                <dt className="mt-2">{t("invoices.status.paid")}</dt>
                <dd className="text-foreground">
                  <bdi>{fmtDateTime(inv.paidAt, locale)}</bdi> · {t(`payment.${inv.paymentMethod}`)}
                </dd>
              </>
            ) : null}
            <dt className="mt-2">{t("invoices.client")}</dt>
            <dd>
              <Link href={`/customers/${inv.customer.id}`} className="text-primary underline-offset-4 hover:underline">
                <bdi>{inv.customer.name}</bdi>
              </Link>
            </dd>
          </dl>
        </Section>
      </div>
    </div>
  );
}

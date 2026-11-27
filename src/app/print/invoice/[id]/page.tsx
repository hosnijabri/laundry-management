import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { loadInvoice } from "@/lib/invoice-view";
import { InvoiceDocument } from "@/components/invoice-document";
import { AutoPrint } from "@/components/auto-print";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Invoice" };

export default async function PrintInvoicePage({ params }: PageProps<"/print/invoice/[id]">) {
  const user = await requirePage("invoices.manage");
  const t = await getTranslations();
  const { id } = await params;
  const inv = /^[0-9a-f-]{36}$/i.test(id) ? await loadInvoice(tenantDb(user.tenantId), id) : null;
  if (!inv) notFound();
  return (
    <div className="min-h-dvh bg-white text-black">
      <div className="no-print flex flex-wrap items-center justify-center gap-2 border-b bg-muted p-3 text-foreground">
        <Button asChild variant="outline" className="h-11">
          <Link href={`/invoices/${inv.id}`}>{t("common.back")}</Link>
        </Button>
        <p className="text-sm">{t("invoices.printHint")}</p>
      </div>
      <div className="p-4 print:p-0">
        <InvoiceDocument inv={inv} />
      </div>
      <AutoPrint />
    </div>
  );
}

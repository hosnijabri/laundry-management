import { notFound } from "next/navigation";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { loadOrder } from "@/lib/order-view";
import { trackUrl } from "@/lib/public-url";
import { CustomerTicket, WorkshopTicket } from "@/components/ticket";
import { AutoPrint } from "@/components/auto-print";
import { Button } from "@/components/ui/button";
import { loyaltyRules, loyaltyStatus } from "@/lib/loyalty";

export const metadata = { title: "Ticket" };

export default async function PrintTicketPage({ params, searchParams }: PageProps<"/print/ticket/[orderId]">) {
  const user = await requirePage("order.create");
  const { orderId } = await params;
  const { copy } = await searchParams;
  const locale = await getLocale();
  const t = await getTranslations();
  const db = tenantDb(user.tenantId);
  const o = /^[0-9a-f-]{36}$/i.test(orderId) ? await loadOrder(db, orderId, locale) : null;
  if (!o) notFound();
  const tenant = await db.tenant.findUniqueOrThrow({ where: { id: user.tenantId }, select: { loyaltyRules: true } });
  const points = await loyaltyStatus(db, o.customer, loyaltyRules(tenant.loyaltyRules));
  const which = copy === "customer" || copy === "workshop" ? copy : "both";
  return (
    <div className="min-h-dvh bg-white text-black">
      <div className="no-print flex flex-wrap items-center justify-center gap-2 border-b bg-muted p-3 text-foreground">
        <Button asChild variant="outline" className="h-11">
          <Link href={`/orders/${o.id}`}>{t("common.back")}</Link>
        </Button>
        <p className="text-sm">{t("print.hint")}</p>
      </div>
      <div className="flex flex-col items-center gap-6 py-4 print:block print:p-0">
        {which !== "workshop" ? <CustomerTicket o={o} trackUrl={await trackUrl(o.trackToken)} points={points?.points} /> : null}
        {which !== "customer" ? <WorkshopTicket o={o} /> : null}
      </div>
      <AutoPrint />
    </div>
  );
}

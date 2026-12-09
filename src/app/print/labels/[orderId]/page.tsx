import { notFound } from "next/navigation";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { loadOrder } from "@/lib/order-view";
import { fmtDate } from "@/lib/format";
import { Qr } from "@/components/qr";
import { AutoPrint } from "@/components/auto-print";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Labels" };

/**
 * One label per garment for the 80 mm printer: a QR code of the garment code (any handheld scanner types it
 * into the search box, then Enter opens the garment), the code in big digits, and what the workshop needs to know.
 * Staple or pin each label to its garment; cut along the dashed lines.
 */
export default async function PrintLabelsPage({ params, searchParams }: PageProps<"/print/labels/[orderId]">) {
  const user = await requirePage("garment.move");
  const { orderId } = await params;
  const only = (await searchParams).item;
  const locale = await getLocale();
  const t = await getTranslations();
  const o = /^[0-9a-f-]{36}$/i.test(orderId) ? await loadOrder(tenantDb(user.tenantId), orderId, locale) : null;
  if (!o) notFound();
  const items = typeof only === "string" ? o.items.filter((i) => i.id === only) : o.items;
  const first = o.customer.name.trim().split(/\s+/)[0];
  return (
    <div className="min-h-dvh bg-white text-black">
      <div className="no-print flex flex-wrap items-center justify-center gap-2 border-b bg-muted p-3 text-foreground">
        <Button asChild variant="outline" className="h-11">
          <Link href={`/orders/${o.id}`}>{t("common.back")}</Link>
        </Button>
        <p className="text-sm">{t("labels.hint", { count: items.length })}</p>
      </div>
      <div className="flex flex-col items-center py-4 print:block print:p-0">
        {items.map((i) => (
          <div key={i.id} className="g-label">
            <Qr value={i.code} label={i.code} className="g-label-qr" />
            <div className="min-w-0">
              <p className="g-label-code" dir="ltr">
                {i.code}
              </p>
              <p className="t-bold">
                {i.name}
                {i.colour ? ` · ${t(`colours.${i.colour}`)}` : ""}
              </p>
              <p>{i.serviceName}</p>
              <p>
                {first} · {t("labels.due")} {fmtDate(o.dueAt, locale)}
                {o.express ? ` · ${t("common.express")}` : ""}
              </p>
              {i.instructions.length ? <p className="t-bold">{i.instructions.map((x) => t(`instructions.${x}`)).join(" · ")}</p> : null}
              <p className="t-sm">
                {t("labels.piece", { n: i.seq, total: o.items.length })}
              </p>
            </div>
          </div>
        ))}
      </div>
      <AutoPrint />
    </div>
  );
}

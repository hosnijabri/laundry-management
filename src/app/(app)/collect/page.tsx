import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { fromMillimes, toMillimes } from "@/lib/rules";
import { EmptyState, Ltr, PageHeader, Pill, Section } from "@/components/bits";
import { OrderSearch } from "@/components/order-search";

export const metadata = { title: "Collect" };

function daysSince(d: Date) {
  return Math.floor((Date.now() - d.getTime()) / 86_400_000);
}

export default async function CollectPage() {
  const user = await requirePage("order.create");
  const t = await getTranslations();
  const locale = await getLocale();
  const ready = await tenantDb(user.tenantId).order.findMany({
    where: { status: "READY" },
    orderBy: { readyAt: "asc" },
    select: {
      id: true,
      orderNumber: true,
      readyAt: true,
      rackSlot: true,
      total: true,
      paid: true,
      customer: { select: { name: true, phone: true } },
      _count: { select: { items: true } },
    },
  });
  return (
    <div className="grid gap-4">
      <PageHeader title={t("collect.pageTitle")} />
      <Section title={t("collect.find")}>
        <OrderSearch target="reception" />
      </Section>
      <Section title={t("collect.readyList", { count: ready.length })}>
        {ready.length === 0 ? (
          <EmptyState title={t("collect.noneReady")} />
        ) : (
          <ul className="grid gap-2">
            {ready.map((o) => {
              const days = daysSince(o.readyAt!);
              const balance = toMillimes(o.total) - toMillimes(o.paid);
              return (
                <li key={o.id}>
                  <Link
                    href={`/orders/${o.id}`}
                    className={`flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border bg-card px-4 py-2 hover:border-primary ${days >= 7 ? "border-s-4 border-s-bad" : ""}`}
                  >
                    <Ltr className="text-2xl font-bold">{o.orderNumber}</Ltr>
                    <span className="me-auto">
                      <span className="block font-semibold">{o.customer.name}</span>
                      <span className="text-sm text-muted-foreground">
                        {t("ticket.items", { count: o._count.items })} · {t("collect.readySince", { date: fmtDateTime(o.readyAt!, locale) })}
                      </span>
                    </span>
                    {balance > 0 ? (
                      <span className="text-sm">
                        {t("ticket.balance")} <Ltr className="font-semibold">{fromMillimes(balance)}</Ltr>
                      </span>
                    ) : (
                      <Pill tone="good">{t("collect.paid")}</Pill>
                    )}
                    <Pill tone="good">
                      {t("collect.rack")} <Ltr>{o.rackSlot ?? "—"}</Ltr>
                    </Pill>
                    {days >= 7 ? <Pill tone="bad">{t("collect.daysWaiting", { count: days })}</Pill> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}

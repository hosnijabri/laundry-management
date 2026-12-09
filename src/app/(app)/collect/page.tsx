import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { fromMillimes, toMillimes } from "@/lib/rules";
import { EmptyState, Ltr, PageHeader, Pill, Section } from "@/components/bits";
import { OrderSearch } from "@/components/order-search";
import { cn } from "@/lib/utils";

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
          // The rack: one hanger per ready order, slot number on the tag, oldest first.
          <ul className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 xl:grid-cols-4">
            {ready.map((o) => {
              const days = daysSince(o.readyAt!);
              const balance = toMillimes(o.total) - toMillimes(o.paid);
              return (
                <li key={o.id} className="relative pt-9">
                  {/* rail segment (joins its neighbours across the gap) and the hook */}
                  <span aria-hidden className="absolute inset-x-[-0.5rem] top-2 h-1.5 rounded-full bg-gradient-to-b from-border to-muted-foreground/40" />
                  <svg aria-hidden viewBox="0 0 24 30" className="absolute start-1/2 top-0.5 h-9 w-6 -translate-x-1/2 rtl:translate-x-1/2 text-muted-foreground">
                    <path d="M12 29 V20 M12 20 L3 28 M12 20 L21 28 M12 20 V14 a4 4 0 1 0 -4 -4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  <Link
                    href={`/orders/${o.id}`}
                    className={cn(
                      "hanger rise flex h-full flex-col items-center gap-1.5 rounded-2xl border border-border/70 bg-card px-3 pt-3 pb-3 text-center shadow-card hover:border-primary",
                      days >= 7 && "border-t-4 border-t-bad",
                    )}
                  >
                    {/* Order number first for screen readers and search; the rack tag is drawn above it. */}
                    <Ltr className="text-lg font-bold">{o.orderNumber}</Ltr>
                    <span className="order-first rounded-lg bg-good-soft px-3 py-1 text-good">
                      <span className="block text-[10px] font-semibold uppercase">{t("collect.rack")}</span>
                      <Ltr className="block text-2xl leading-tight font-bold">{o.rackSlot ?? "—"}</Ltr>
                    </span>
                    <bdi className="line-clamp-1 font-semibold">{o.customer.name}</bdi>
                    <span className="text-xs text-muted-foreground">
                      {t("ticket.items", { count: o._count.items })} · {fmtDateTime(o.readyAt!, locale)}
                    </span>
                    <span className="mt-auto flex flex-wrap justify-center gap-1 pt-1">
                      {balance > 0 ? (
                        <Pill tone="warn">
                          {t("ticket.balance")} <Ltr>{fromMillimes(balance)}</Ltr>
                        </Pill>
                      ) : (
                        <Pill tone="good">{t("collect.paid")}</Pill>
                      )}
                      {days >= 7 ? <Pill tone="bad">{t("collect.daysWaiting", { count: days })}</Pill> : null}
                    </span>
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

import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Phone } from "lucide-react";
import { requirePage } from "@/lib/session";
import { prisma, tenantDb } from "@/lib/db";
import { fmtDate, money } from "@/lib/format";
import { fromMillimes, toMillimes } from "@/lib/rules";
import { orderWhatsappLink, type WaTemplate } from "@/lib/whatsapp";
import { EmptyState, Ltr, PageHeader, Pill, Section } from "@/components/bits";
import { WhatsAppLink } from "@/components/order-actions";

export const metadata = { title: "Reminders" };

const DAY = 86_400_000;

export default async function RemindersPage() {
  const user = await requirePage("order.create");
  const t = await getTranslations();
  const locale = await getLocale();
  const db = tenantDb(user.tenantId);
  const now = new Date();

  const select = {
    id: true,
    orderNumber: true,
    dueAt: true,
    readyAt: true,
    collectedAt: true,
    rackSlot: true,
    total: true,
    paid: true,
    customer: { select: { name: true, phone: true, locale: true } },
    _count: { select: { items: true } },
    notifications: { orderBy: { createdAt: "desc" as const }, take: 1, select: { template: true, createdAt: true } },
  };
  const [tenant, ready, unpaid] = await Promise.all([
    db.tenant.findUniqueOrThrow({ where: { id: user.tenantId } }),
    db.order.findMany({ where: { status: "READY" }, orderBy: { readyAt: "asc" }, take: 200, select }),
    // Handed over with money still owed. Business clients are billed on their monthly invoice instead.
    db.order.findMany({
      where: { collectedAt: { not: null }, paid: { lt: prisma.order.fields.total }, customer: { isBusiness: false } },
      orderBy: { collectedAt: "asc" },
      take: 200,
      select,
    }),
  ]);

  type Row = (typeof ready)[number];
  const row = (o: Row, template: WaTemplate, since: Date) => {
    const days = Math.max(0, Math.floor((now.getTime() - since.getTime()) / DAY));
    const balanceM = Math.max(0, toMillimes(o.total) - toMillimes(o.paid));
    const last = o.notifications[0];
    return (
      <li key={o.id} className="grid gap-2 rounded-xl border bg-card p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/orders/${o.id}`} className="font-bold text-primary underline-offset-2 hover:underline">
            #<Ltr>{o.orderNumber}</Ltr>
          </Link>
          <strong>{o.customer.name}</strong>
          <a className="inline-flex items-center gap-1 text-sm text-muted-foreground" href={`tel:${o.customer.phone}`}>
            <Phone className="size-3.5" /> <Ltr>{o.customer.phone}</Ltr>
          </a>
          <Pill className="ms-auto" tone={days >= 7 ? "bad" : days >= 3 ? "warn" : "neutral"}>
            {t("reminders.days", { count: days })}
          </Pill>
        </div>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {o.rackSlot && !o.collectedAt ? (
            <span className="text-muted-foreground">
              {t("deliveries.rack")} <Ltr>{o.rackSlot}</Ltr>
            </span>
          ) : null}
          {balanceM > 0 ? (
            <span className="font-semibold">
              {t("reminders.balance")}: <Ltr>{money(fromMillimes(balanceM))}</Ltr>
            </span>
          ) : null}
          <span className="text-muted-foreground">
            {last
              ? t("reminders.last", { what: t(`reminders.template.${last.template}`), date: fmtDate(last.createdAt, locale) })
              : t("reminders.never")}
          </span>
        </p>
        <div>
          <WhatsAppLink
            href={orderWhatsappLink(template, { ...o, itemCount: o._count.items }, o.customer, tenant, now)}
            orderId={o.id}
            template={template}
            label={t(`reminders.send.${template}`)}
            className="h-11"
          />
        </div>
      </li>
    );
  };

  return (
    <div className="grid gap-4">
      <PageHeader title={t("reminders.title")} />
      <Section title={`${t("reminders.readyTitle")} · ${ready.length}`}>
        {ready.length === 0 ? (
          <EmptyState title={t("reminders.noneReady")} />
        ) : (
          <ul className="grid gap-3">
            {ready.map((o) => {
              const since = o.readyAt ?? now;
              // A friendly "it's ready" first; a reminder once it has waited 3 days.
              return row(o, now.getTime() - since.getTime() >= 3 * DAY ? "reminder" : "ready", since);
            })}
          </ul>
        )}
      </Section>
      <Section title={`${t("reminders.unpaidTitle")} · ${unpaid.length}`}>
        {unpaid.length === 0 ? (
          <EmptyState title={t("reminders.noneUnpaid")} />
        ) : (
          <ul className="grid gap-3">{unpaid.map((o) => row(o, "payment", o.collectedAt ?? now))}</ul>
        )}
      </Section>
    </div>
  );
}

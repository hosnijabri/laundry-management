import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { MessageCircle, Package, Phone } from "lucide-react";
import { requirePage } from "@/lib/session";
import { prisma, tenantDb } from "@/lib/db";
import { firstName, fmtDate, money } from "@/lib/format";
import { fromMillimes, toMillimes, whatsappLink } from "@/lib/rules";
import { PACK_SELECT, packActive, packLeft, packRunningOut } from "@/lib/packs";
import { nameOf, isLocale } from "@/i18n/config";
import { orderWhatsappLink, type WaTemplate } from "@/lib/whatsapp";
import { EmptyState, Ltr, PageHeader, Pill, Section } from "@/components/bits";
import { WhatsAppLink } from "@/components/order-actions";
import { publicBase } from "@/lib/public-url";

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
    trackToken: true,
    dueAt: true,
    readyAt: true,
    collectedAt: true,
    rackSlot: true,
    total: true,
    paid: true,
    customer: { select: { name: true, phone: true, locale: true, familyName: true, familyPhone: true } },
    _count: { select: { items: true } },
    notifications: { orderBy: { createdAt: "desc" as const }, take: 1, select: { template: true, createdAt: true } },
  };
  const [tenant, ready, unpaid, recentPacks] = await Promise.all([
    db.tenant.findUniqueOrThrow({ where: { id: user.tenantId } }),
    db.order.findMany({ where: { status: "READY" }, orderBy: { readyAt: "asc" }, take: 200, select }),
    // Handed over with money still owed. Business clients are billed on their monthly invoice instead.
    db.order.findMany({
      where: { collectedAt: { not: null }, paid: { lt: prisma.order.fields.total }, customer: { isBusiness: false } },
      orderBy: { collectedAt: "asc" },
      take: 200,
      select,
    }),
    // Packs that are running out or ended in the last week (expired or all garments used).
    db.customerPack.findMany({
      where: { cancelledAt: null, createdAt: { gte: new Date(now.getTime() - 400 * DAY) }, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date(now.getTime() - 7 * DAY) } }] },
      select: { ...PACK_SELECT, customerId: true, customer: { select: { id: true, name: true, phone: true, locale: true } } },
      orderBy: { createdAt: "asc" },
      take: 500,
    }),
  ]);
  // Someone who already has another usable pack has renewed: leave them out.
  const covered = new Set(recentPacks.filter((p) => packActive(p, now) && !packRunningOut(p, now)).map((p) => p.customerId));
  const toRenew = recentPacks.filter((p) => !covered.has(p.customerId) && (packRunningOut(p, now) || !packActive(p, now))).slice(0, 200);
  const tFor = Object.fromEntries(
    await Promise.all((["ar", "fr", "en"] as const).map(async (l) => [l, await getTranslations({ locale: l })] as const)),
  );

  const base = await publicBase();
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
        <div className="flex flex-wrap gap-2">
          <WhatsAppLink
            href={orderWhatsappLink(template, { ...o, itemCount: o._count.items }, o.customer, tenant, now, `${base}/t/${o.trackToken}`)}
            orderId={o.id}
            template={template}
            label={t(`reminders.send.${template}`)}
            className="h-11"
          />
          {o.customer.familyPhone ? (
            // The same message, to the relative who helps.
            <WhatsAppLink
              href={orderWhatsappLink(template, { ...o, itemCount: o._count.items }, { ...o.customer, phone: o.customer.familyPhone }, tenant, now, `${base}/t/${o.trackToken}`)}
              orderId={o.id}
              template={template}
              label={t("customers.sendTo", { name: o.customer.familyName || t("customers.family") })}
              className="h-11 bg-good/80"
            />
          ) : null}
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
      {toRenew.length > 0 ? (
        <Section title={`${t("packs.renewTitle")} · ${toRenew.length}`}>
          <ul className="grid gap-3">
            {toRenew.map((p) => {
              const left = packLeft(p);
              const ended = !packActive(p, now);
              const cl = isLocale(p.customer.locale) ? p.customer.locale : "ar";
              const text = tFor[cl]("packs.waRenew", {
                name: firstName(p.customer.name),
                pack: nameOf(p, cl),
                shop: tenant.name,
                left,
                date: p.expiresAt ? fmtDate(p.expiresAt, cl) : "—",
              });
              return (
                <li key={p.id} className="grid gap-2 rounded-xl border bg-card p-3 sm:p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Package className="size-4 text-foam-ink" aria-hidden />
                    <Link href={`/customers/${p.customer.id}`} className="font-bold text-primary underline-offset-2 hover:underline">
                      {p.customer.name}
                    </Link>
                    <span className="text-sm text-muted-foreground">{nameOf(p, locale)}</span>
                    <Pill className="ms-auto" tone={ended ? "bad" : "warn"}>
                      {ended
                        ? left === 0
                          ? t("packs.state.usedUp")
                          : t("packs.state.expired")
                        : t("packs.left", { left, quota: p.quota })}
                    </Pill>
                  </div>
                  {p.expiresAt ? <p className="text-sm text-muted-foreground">{t("packs.until", { date: fmtDate(p.expiresAt, locale) })}</p> : null}
                  <div>
                    <a
                      href={whatsappLink(p.customer.phone, text)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-good px-4 text-sm font-semibold text-white hover:opacity-90 dark:text-[#06210f]"
                    >
                      <MessageCircle className="size-4" /> {t("packs.sendRenew")}
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>
      ) : null}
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

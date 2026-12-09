import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { CircleAlert, HandCoins, Hourglass, MessageCircle, Phone, Users } from "lucide-react";
import { requirePage } from "@/lib/session";
import { prisma, tenantDb } from "@/lib/db";
import { fromMillimes, toMillimes, whatsappLink } from "@/lib/rules";
import { isLocale } from "@/i18n/config";
import { Chip } from "@/components/chip";
import { EmptyState, Ltr, PageHeader, Pill, Section } from "@/components/bits";
import { Stat } from "@/components/stat";

export const metadata = { title: "Debts" };

const DAY = 86_400_000;

/**
 * Who owes the shop money, one row per customer, biggest debt first.
 * Default view: orders handed over without full payment (real debts). "All unpaid" adds orders still in the shop.
 * Business clients are left out: they pay by monthly invoice.
 */
export default async function DebtsPage({ searchParams }: PageProps<"/debts">) {
  const user = await requirePage("money.view");
  const t = await getTranslations();
  const all = (await searchParams).all === "1";
  const db = tenantDb(user.tenantId);
  const now = new Date().getTime();
  const [tenant, orders] = await Promise.all([
    db.tenant.findUniqueOrThrow({ where: { id: user.tenantId }, select: { name: true } }),
    db.order.findMany({
      where: {
        paid: { lt: prisma.order.fields.total },
        invoiceId: null,
        customer: { isBusiness: false },
        ...(all ? {} : { collectedAt: { not: null } }),
      },
      orderBy: { receivedAt: "asc" },
      take: 2000,
      select: {
        id: true,
        orderNumber: true,
        total: true,
        paid: true,
        receivedAt: true,
        collectedAt: true,
        customer: { select: { id: true, name: true, phone: true, locale: true } },
      },
    }),
  ]);

  type Debt = { id: string; name: string; phone: string; locale: string; owedM: number; since: number; orders: { id: string; n: number; m: number }[] };
  const byCustomer = new Map<string, Debt>();
  for (const o of orders) {
    const m = toMillimes(o.total) - toMillimes(o.paid);
    // A debt starts when the garments left the shop; for orders still in the shop, when they came in.
    const since = (o.collectedAt ?? o.receivedAt).getTime();
    const d = byCustomer.get(o.customer.id) ?? { ...o.customer, owedM: 0, since, orders: [] };
    d.owedM += m;
    d.since = Math.min(d.since, since);
    d.orders.push({ id: o.id, n: o.orderNumber, m });
    byCustomer.set(o.customer.id, d);
  }
  const debts = [...byCustomer.values()].sort((a, b) => b.owedM - a.owedM);
  const totalM = debts.reduce((a, d) => a + d.owedM, 0);
  const days = (since: number) => Math.max(0, Math.floor((now - since) / DAY));
  const oldest = debts.length ? Math.max(...debts.map((d) => days(d.since))) : 0;
  const over30M = debts.filter((d) => days(d.since) > 30).reduce((a, d) => a + d.owedM, 0);

  // Reminder text in each customer's own language.
  const tFor = new Map<string, Awaited<ReturnType<typeof getTranslations>>>();
  for (const l of new Set(debts.map((d) => (isLocale(d.locale) ? d.locale : "ar")))) tFor.set(l, await getTranslations({ locale: l }));
  const reminder = (d: Debt) => {
    const tc = tFor.get(isLocale(d.locale) ? d.locale : "ar")!;
    return whatsappLink(
      d.phone,
      tc("debts.waText", {
        name: d.name.trim().split(/\s+/)[0],
        shop: tenant.name,
        amount: fromMillimes(d.owedM),
        currency: tc("common.currency"),
        orders: d.orders.map((o) => `#${o.n}`).join(", "),
      }),
    );
  };

  return (
    <div className="grid gap-4">
      <PageHeader title={t("debts.title")}>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("debts.view")}>
          <Chip asLink="/debts" pressed={!all}>
            {t("debts.collected")}
          </Chip>
          <Chip asLink="/debts?all=1" pressed={all}>
            {t("debts.allUnpaid")}
          </Chip>
        </div>
      </PageHeader>
      <p className="-mt-2 text-sm text-muted-foreground">{all ? t("debts.hintAll") : t("debts.hint")}</p>

      <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat accent={2} icon={HandCoins} label={t("debts.total")} value={fromMillimes(totalM)} unit={t("common.currency")} />
        <Stat accent={1} icon={Users} label={t("debts.customers")} value={debts.length} />
        <Stat accent={5} icon={CircleAlert} label={t("debts.over30")} value={fromMillimes(over30M)} unit={t("common.currency")} />
        <Stat accent={3} icon={Hourglass} label={t("debts.oldest")} value={oldest} unit={t("debts.dayUnit", { count: oldest })} />
      </div>

      <Section title={t("debts.list", { count: debts.length })}>
        {debts.length === 0 ? (
          <EmptyState title={t("debts.none")} />
        ) : (
          <ul className="grid gap-3">
            {debts.map((d) => {
              const age = days(d.since);
              return (
                <li key={d.id} className="grid gap-2 rounded-xl border bg-card p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-4">
                  <div className="grid min-w-0 gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/customers/${d.id}`} className="font-bold text-primary underline-offset-2 hover:underline">
                        <bdi>{d.name}</bdi>
                      </Link>
                      <a className="inline-flex items-center gap-1 text-sm text-muted-foreground" href={`tel:${d.phone}`}>
                        <Phone className="size-3.5" aria-hidden /> <Ltr>{d.phone}</Ltr>
                      </a>
                      <Pill tone={age > 30 ? "bad" : age > 7 ? "warn" : "neutral"}>{t("debts.days", { count: age })}</Pill>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-sm">
                      {d.orders.map((o) => (
                        <Link key={o.id} href={`/orders/${o.id}`} className="rounded-md bg-muted px-2 py-0.5 hover:bg-accent">
                          #<Ltr>{o.n}</Ltr> · <Ltr>{fromMillimes(o.m)}</Ltr>
                        </Link>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 sm:justify-end">
                    <p className="me-auto text-xl font-bold sm:me-0">
                      <Ltr>{fromMillimes(d.owedM)}</Ltr> <span className="text-xs font-medium text-muted-foreground">{t("common.currency")}</span>
                    </p>
                    <a
                      href={reminder(d)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="lift inline-flex h-11 items-center gap-2 rounded-xl bg-[#1f8f4e] px-4 text-sm font-semibold text-white"
                    >
                      <MessageCircle className="size-4" aria-hidden /> {t("debts.remind")}
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}

import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CalendarClock, Gift, MapPin, MessageCircle, Package, Phone, Clock } from "lucide-react";
import { prisma } from "@/lib/db";
import { LOCALE_COOKIE, dirOf, isLocale } from "@/i18n/config";
import { fmtDate } from "@/lib/format";
import { whatsappLink } from "@/lib/rules";
import { Bubbles } from "@/components/motion/bubbles";
import { Porthole } from "@/components/motion/porthole";
import { CYCLE, StageRail, cycleStep } from "@/components/motion/stage-rail";
import { LocaleSwitch, ThemeToggle } from "@/components/shell";
import { tenantDb } from "@/lib/db";
import { loyaltyRules, loyaltyStatus } from "@/lib/loyalty";
import { PACK_SELECT, openPacksWhere, packActive, packLeft } from "@/lib/packs";
import { nameOf } from "@/i18n/config";
import { trackUrl } from "@/lib/public-url";
import { Qr } from "@/components/qr";

// Public: anyone with the link. Keep it out of search engines and never show prices or other customers' data.
export const metadata: Metadata = { title: "Order tracking", manifest: "/client.webmanifest", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function TrackPage({ params }: PageProps<"/t/[token]">) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) notFound();
  const o = await prisma.order.findUnique({
    where: { trackToken: token },
    select: {
      orderNumber: true,
      status: true,
      tenantId: true,
      dueAt: true,
      readyAt: true,
      collectedAt: true,
      customer: { select: { id: true, name: true, locale: true, isBusiness: true } },
      tenant: { select: { name: true, phone: true, address: true, openingHours: true, loyaltyRules: true } },
      items: { select: { currentStage: true, onHold: true } },
    },
  });
  if (!o) notFound();

  // The visitor's chosen language if they switched it here, else the customer's own.
  const c = (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale = isLocale(c) ? c : isLocale(o.customer.locale) ? o.customer.locale : "ar";
  const t = await getTranslations({ locale });
  const slowest = o.items.reduce((a, i) => (cycleStep(i.currentStage) < cycleStep(a.currentStage) ? i : a), o.items[0]);
  const step = o.status === "COLLECTED" || !slowest ? 4 : cycleStep(slowest.currentStage);
  const held = o.items.some((i) => i.onHold);
  const state = o.status === "COLLECTED" ? "collected" : o.status === "READY" ? "ready" : held ? "hold" : "progress";
  const first = o.customer.name.trim().split(/\s+/)[0];
  const db = tenantDb(o.tenantId);
  const [points, openPacks, self] = await Promise.all([
    loyaltyStatus(db, o.customer, loyaltyRules(o.tenant.loyaltyRules)),
    db.customerPack.findMany({ where: { customerId: o.customer.id, ...openPacksWhere() }, select: PACK_SELECT, orderBy: { createdAt: "asc" } }),
    trackUrl(token),
  ]);
  const packs = openPacks.filter((p) => packActive(p));

  return (
    <div lang={locale} dir={dirOf(locale)} className="relative min-h-dvh">
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
        <Bubbles count={14} rise={520} />
      </div>
      <div className="flex justify-end gap-2 p-4">
        <LocaleSwitch />
        <ThemeToggle />
      </div>
      <main className="mx-auto grid w-full max-w-lg gap-4 px-4 pb-12">
        <header className="rise text-center">
          <div className="mx-auto mb-3 size-28 rounded-full bg-card p-1.5 shadow-card ring-1 ring-border/70">
            <Porthole level={state === "ready" || state === "collected" ? 0.2 : 0.55} fast={state === "progress"} />
          </div>
          <p className="text-sm font-semibold text-muted-foreground">{o.tenant.name}</p>
          <h1 className="mt-1 text-2xl font-bold text-balance">{t("track.hello", { name: first })}</h1>
          <p className="mt-1 text-muted-foreground">
            {t("track.order")} <bdi dir="ltr" className="font-semibold text-foreground">#{o.orderNumber}</bdi>
          </p>
        </header>

        <section
          className={
            state === "ready"
              ? "pop rounded-3xl bg-good-soft p-5 text-center text-good ring-1 ring-good/30"
              : state === "hold"
                ? "rise rounded-3xl bg-bad-soft p-5 text-center text-bad ring-1 ring-bad/30"
                : "rise rounded-3xl border border-border/70 bg-card p-5 text-center shadow-card"
          }
        >
          <p className="text-xl font-bold">{t(`track.state.${state}`)}</p>
          <p className="mt-1 text-sm opacity-85">{t(`track.stateHint.${state}`)}</p>
        </section>

        <section className="rise rounded-3xl border border-border/70 bg-card px-3 py-5 shadow-card sm:px-5">
          <StageRail
            label={t("track.progress")}
            current={step}
            held={held}
            labels={CYCLE.map((s, i) => t(`stages.${i === step && slowest && state !== "collected" ? slowest.currentStage : s}`))}
          />
        </section>

        <section className="rise grid gap-3 rounded-3xl border border-border/70 bg-card p-5 text-sm shadow-card">
          <p className="flex items-center gap-3">
            <CalendarClock className="size-5 shrink-0 text-foam-ink" aria-hidden />
            <span>
              {t("track.due")}: <strong>{fmtDate(o.dueAt, locale)}</strong>
            </span>
          </p>
          <p className="flex items-center gap-3">
            <span className="grid size-5 shrink-0 place-items-center text-xs font-bold text-foam-ink">#</span>
            <span>{t("track.pieces", { count: o.items.length })}</span>
          </p>
          {o.tenant.openingHours ? (
            <p className="flex items-center gap-3">
              <Clock className="size-5 shrink-0 text-foam-ink" aria-hidden />
              <bdi dir="ltr">{o.tenant.openingHours}</bdi>
            </p>
          ) : null}
          {o.tenant.address ? (
            <p className="flex items-center gap-3">
              <MapPin className="size-5 shrink-0 text-foam-ink" aria-hidden />
              <bdi>{o.tenant.address}</bdi>
            </p>
          ) : null}
        </section>

        {state !== "collected" ? (
          <section className="rise flex items-center gap-4 rounded-3xl border border-border/70 bg-card p-4 shadow-card">
            {/* The same code as the paper ticket: the shop scans it to find the order. */}
            <Qr value={self} label={t("track.ticket")} className="size-32 shrink-0 rounded-xl ring-1 ring-border/70" />
            <div className="grid gap-1">
              <p className="text-sm font-semibold text-muted-foreground">{t("track.ticket")}</p>
              <p className="text-3xl font-bold">
                <bdi dir="ltr">#{o.orderNumber}</bdi>
              </p>
              <p className="text-sm text-muted-foreground">{t("track.ticketHint")}</p>
            </div>
          </section>
        ) : null}

        {points ? (
          <section className="rise flex items-center gap-3 rounded-3xl border border-border/70 bg-card p-5 text-sm shadow-card">
            <Gift className="size-6 shrink-0 text-foam-ink" aria-hidden />
            <p>
              <strong className="text-base">{t("loyalty.yourPoints", { points: points.points })}</strong>
              <span className="block text-muted-foreground">
                {points.rewards > 0 ? t("loyalty.ready", { count: points.rewards }) : t("loyalty.toNext", { count: points.toNext })}
              </span>
            </p>
          </section>
        ) : null}

        {packs.map((p) => (
          <section key={p.id} className="rise flex items-center gap-3 rounded-3xl border border-border/70 bg-card p-5 text-sm shadow-card">
            <Package className="size-6 shrink-0 text-foam-ink" aria-hidden />
            <p>
              <strong className="text-base">{t("packs.yourPack", { name: nameOf(p, locale), left: packLeft(p), quota: p.quota })}</strong>
              <span className="block text-muted-foreground">
                {p.expiresAt ? t("packs.until", { date: fmtDate(p.expiresAt, locale) }) : t("packs.noExpiry")}
              </span>
            </p>
          </section>
        ))}

        {o.tenant.phone ? (
          <div className="rise grid grid-cols-2 gap-3">
            <a
              href={`tel:${o.tenant.phone}`}
              className="lift flex min-h-12 items-center justify-center gap-2 rounded-2xl border bg-card font-semibold shadow-card"
            >
              <Phone className="size-4" aria-hidden /> {t("track.call")}
            </a>
            <a
              href={whatsappLink(o.tenant.phone, t("track.waText", { order: o.orderNumber }))}
              target="_blank"
              rel="noopener noreferrer"
              className="lift flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#1f8f4e] font-semibold text-white shadow-card"
            >
              <MessageCircle className="size-4" aria-hidden /> WhatsApp
            </a>
          </div>
        ) : null}
        <p className="text-center text-xs text-muted-foreground">{t("track.footer")}</p>
      </main>
    </div>
  );
}

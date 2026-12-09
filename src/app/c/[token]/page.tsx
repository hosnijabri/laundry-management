import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { prisma, tenantDb } from "@/lib/db";
import { LOCALE_COOKIE, dirOf, isLocale, nameOf } from "@/i18n/config";
import { shopToday } from "@/lib/domain";
import { publicCatalogue } from "@/lib/catalogue";
import { toMillimes } from "@/lib/rules";
import { loyaltyRules, loyaltyStatus } from "@/lib/loyalty";
import { PACK_SELECT, openPacksWhere, packActive, packLeft } from "@/lib/packs";
import { cycleStep } from "@/components/motion/stage-rail";
import { ensureStandingPickups } from "@/lib/standing";
import { SPACE_COOKIE } from "@/lib/portal";
import { PortalApp, type PortalData } from "./portal-app";

// Public: anyone holding the customer's secret link. Only this customer's own data, never other customers'.
export const metadata: Metadata = { title: "My laundry", manifest: "/client.webmanifest", robots: { index: false, follow: false }, referrer: "no-referrer" };

const NAMESPACES = ["portal", "track", "stages", "errors", "shell", "loyalty", "packs", "common"] as const;

export default async function CustomerPage({ params }: PageProps<"/c/[token]">) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) notFound();
  const c = await prisma.customer.findUnique({
    where: { portalToken: token },
    select: {
      id: true,
      name: true,
      locale: true,
      address: true,
      tenantId: true,
      isBusiness: true,
      tenant: { select: { name: true, phone: true, address: true, openingHours: true, loyaltyRules: true, deliveryFee: true } },
    },
  });
  if (!c) notFound();

  const jar = await cookies();
  const cookie = jar.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(cookie) ? cookie : isLocale(c.locale) ? c.locale : "ar";
  const all = (await import(`../../../../messages/${locale}.json`)).default as Record<string, unknown>;
  const messages = Object.fromEntries(NAMESPACES.map((k) => [k, all[k]]));

  const db = tenantDb(c.tenantId);
  // This week's trip of their weekly pickup shows up here even before staff open Deliveries.
  await ensureStandingPickups(db, c.tenantId, c.id);
  const [orders, trips, catalogue, points, openPacks, weekly] = await Promise.all([
    db.order.findMany({
      where: { customerId: c.id },
      orderBy: { receivedAt: "desc" },
      take: 30,
      select: {
        id: true,
        orderNumber: true,
        status: true,
        receivedAt: true,
        dueAt: true,
        readyAt: true,
        collectedAt: true,
        total: true,
        paid: true,
        trackToken: true,
        items: {
          select: { id: true, currentStage: true, onHold: true, garmentType: { select: { nameAr: true, nameFr: true, nameEn: true, icon: true } } },
        },
      },
    }),
    db.delivery.findMany({
      where: { customerId: c.id, status: "PENDING" },
      orderBy: { scheduledFor: "asc" },
      select: { id: true, kind: true, scheduledFor: true, slot: true, createdById: true, standingId: true, order: { select: { orderNumber: true } } },
    }),
    publicCatalogue(db, locale),
    loyaltyStatus(db, c, loyaltyRules(c.tenant.loyaltyRules)),
    db.customerPack.findMany({ where: { customerId: c.id, ...openPacksWhere() }, select: PACK_SELECT, orderBy: { createdAt: "asc" } }),
    db.standingPickup.findFirst({ where: { customerId: c.id, active: true }, select: { weekday: true, slot: true } }),
  ]);

  const data: PortalData = {
    token,
    remembered: jar.get(SPACE_COOKIE)?.value === token,
    today: shopToday(),
    firstName: c.name.trim().split(/\s+/)[0],
    address: c.address,
    // Business clients settle by monthly invoice: no "to pay" on each order.
    showBalance: !c.isBusiness,
    shop: { name: c.tenant.name, phone: c.tenant.phone, address: c.tenant.address, hours: c.tenant.openingHours, feeM: toMillimes(c.tenant.deliveryFee) },
    orders: orders.map((o) => {
      const slowest = o.items.reduce((a, i) => (cycleStep(i.currentStage) < cycleStep(a.currentStage) ? i : a), o.items[0]);
      return {
        id: o.id,
        number: o.orderNumber,
        status: o.status,
        createdAt: o.receivedAt.toISOString(),
        dueAt: o.dueAt.toISOString(),
        readyAt: o.readyAt?.toISOString() ?? null,
        collectedAt: o.collectedAt?.toISOString() ?? null,
        totalM: toMillimes(o.total),
        dueM: Math.max(0, toMillimes(o.total) - toMillimes(o.paid)),
        track: o.trackToken,
        step: o.status === "COLLECTED" || !slowest ? 4 : cycleStep(slowest.currentStage),
        stage: slowest?.currentStage ?? "WAITING",
        held: o.items.some((i) => i.onHold),
        items: o.items.map((i) => ({ id: i.id, name: nameOf(i.garmentType, locale), icon: i.garmentType.icon, stage: i.currentStage, held: i.onHold })),
      };
    }),
    trips: trips.map((d) => ({
      id: d.id,
      kind: d.kind,
      date: d.scheduledFor.toISOString().slice(0, 10),
      slot: d.slot,
      online: d.createdById === null,
      weekly: d.standingId !== null,
      order: d.order?.orderNumber ?? null,
    })),
    ...catalogue,
    weekly,
    points: points ? { points: points.points, rewards: points.rewards, toNext: points.toNext } : null,
    packs: openPacks
      .filter((p) => packActive(p))
      .map((p) => ({ id: p.id, name: nameOf(p, locale), left: packLeft(p), quota: p.quota, expiresAt: p.expiresAt?.toISOString() ?? null })),
  };

  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <div lang={locale} dir={dirOf(locale)}>
        <PortalApp data={data} />
      </div>
    </NextIntlClientProvider>
  );
}

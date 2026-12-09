import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ClipboardPlus, Globe, MapPin, Phone, Plus, Repeat, Truck } from "lucide-react";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { shopToday } from "@/lib/domain";
import { fmtDate, money } from "@/lib/format";
import { fromMillimes, toMillimes } from "@/lib/rules";
import { Callout, EmptyState, Ltr, PageHeader, Pill, Section } from "@/components/bits";
import { DeliveryActions } from "@/components/delivery-actions";
import { DeliveryDialog } from "@/components/delivery-dialog";
import { InstallApp } from "@/components/install-app";
import { nameOf } from "@/i18n/config";
import { pickupItems } from "@/lib/portal";
import { publicCatalogue } from "@/lib/catalogue";
import { ensureStandingPickups } from "@/lib/standing";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Deliveries" };

export default async function DeliveriesPage() {
  const user = await requirePage("delivery.run");
  const t = await getTranslations();
  const locale = await getLocale();
  const db = tenantDb(user.tenantId);
  const canManage = can(user.role, "delivery.manage");
  const today = shopToday();

  const include = {
    customer: { select: { id: true, name: true, phone: true, isBusiness: true } },
    order: { select: { orderNumber: true, total: true, paid: true, readyAt: true, rackSlot: true } },
  } as const;
  // Weekly pickups put this week's trip on the list by themselves.
  await ensureStandingPickups(db, user.tenantId);
  const [pending, done, tenant] = await Promise.all([
    db.delivery.findMany({ where: { status: "PENDING" }, orderBy: [{ scheduledFor: "asc" }, { createdAt: "asc" }], include }),
    db.delivery.findMany({ where: { status: "DONE" }, orderBy: { doneAt: "desc" }, take: 15, include }),
    db.tenant.findUniqueOrThrow({ where: { id: user.tenantId }, select: { deliveryFee: true } }),
  ]);

  // Names for the clothes customers listed when booking online.
  const ids = (k: "garmentTypeId" | "serviceId") => [...new Set(pending.flatMap((d) => pickupItems(d.items).map((i) => i[k])))];
  const [gNames, sNames] = await Promise.all([
    db.garmentType.findMany({ where: { id: { in: ids("garmentTypeId") } }, select: { id: true, nameAr: true, nameFr: true, nameEn: true } }),
    db.service.findMany({ where: { id: { in: ids("serviceId") } }, select: { id: true, nameAr: true, nameFr: true, nameEn: true } }),
  ]);
  // What the driver counts with at the door.
  const catalogue = pending.some((d) => d.kind === "PICKUP") ? await publicCatalogue(db, locale, true) : null;
  const nameIn = (rows: typeof gNames, id: string) => {
    const r = rows.find((x) => x.id === id);
    return r ? nameOf(r, locale) : "?";
  };

  const day = (d: { scheduledFor: Date }) => d.scheduledFor.toISOString().slice(0, 10);
  const groups = [
    { key: "overdue", rows: pending.filter((d) => day(d) < today) },
    { key: "today", rows: pending.filter((d) => day(d) === today) },
    { key: "later", rows: pending.filter((d) => day(d) > today) },
  ].filter((g) => g.rows.length > 0);

  type Row = (typeof pending)[number];
  const card = (d: Row, finished?: boolean) => {
    const o = d.order;
    const balanceM = o ? Math.max(0, toMillimes(o.total) - toMillimes(o.paid)) : 0;
    const due = o && !d.customer.isBusiness ? fromMillimes(balanceM) : "0";
    const notReady = d.kind === "RETURN" && !!o && !o.readyAt;
    return (
      <li key={d.id} className="grid gap-2 rounded-xl border bg-card p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone={d.kind === "PICKUP" ? "info" : "good"}>{t(`deliveries.kind.${d.kind}`)}</Pill>
          {d.standingId ? (
            <Pill tone="info">
              <Repeat className="size-3.5" aria-hidden /> {t("deliveries.weekly")}
            </Pill>
          ) : d.kind === "PICKUP" && d.createdById === null ? (
            <Pill tone="warn">
              <Globe className="size-3.5" aria-hidden /> {t("deliveries.online")}
            </Pill>
          ) : null}
          <strong className="text-base">{d.customer.name}</strong>
          {o ? (
            <Link href={`/orders/${d.orderId}`} className="text-sm text-primary underline-offset-2 hover:underline">
              #<Ltr>{o.orderNumber}</Ltr>
            </Link>
          ) : null}
          <span className="ms-auto text-sm text-muted-foreground">
            {fmtDate(d.scheduledFor, locale)}
            {d.slot ? ` · ${t(`deliveries.slot.${d.slot}`)}` : ""}
          </span>
        </div>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <a className="inline-flex min-h-9 items-center gap-1.5 font-medium text-primary" href={`tel:${d.customer.phone}`}>
            <Phone className="size-4" /> <Ltr>{d.customer.phone}</Ltr>
          </a>
          <a
            className="inline-flex min-h-9 items-center gap-1.5"
            target="_blank"
            rel="noreferrer"
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(d.address)}`}
          >
            <MapPin className="size-4 text-muted-foreground" /> <bdi>{d.address}</bdi>
          </a>
        </p>
        {d.note ? <p className="text-sm text-muted-foreground">{d.note}</p> : null}
        {!finished && d.kind === "PICKUP" && d.createdById === null && pickupItems(d.items).length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("deliveries.noList")}</p>
        ) : null}
        {!finished && pickupItems(d.items).length > 0 ? (
          <p className="text-sm">
            <span className="font-semibold">{t("deliveries.toPick")}:</span>{" "}
            {pickupItems(d.items)
              .map((i) => `${i.qty}× ${nameIn(gNames, i.garmentTypeId)} (${nameIn(sNames, i.serviceId)})`)
              .join(" · ")}
          </p>
        ) : null}
        {d.kind === "RETURN" && o ? (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            {notReady ? <Pill tone="warn">{t("deliveries.notReady")}</Pill> : <Pill tone="good">{t("deliveries.ready")}</Pill>}
            {o.rackSlot ? (
              <span className="text-muted-foreground">
                {t("deliveries.rack")} <Ltr>{o.rackSlot}</Ltr>
              </span>
            ) : null}
            {d.customer.isBusiness ? (
              <span className="text-muted-foreground">{t("deliveries.onAccount")}</span>
            ) : balanceM > 0 ? (
              <span className="font-semibold">
                {t("deliveries.toCollect")}: <Ltr>{money(due)}</Ltr>
              </span>
            ) : (
              <span className="text-muted-foreground">{t("deliveries.paidAlready")}</span>
            )}
          </p>
        ) : null}
        {finished ? (
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {d.doneAt ? fmtDate(d.doneAt, locale) : null}
            {d.kind === "PICKUP" && !d.orderId && can(user.role, "order.create") ? (
              <Button asChild size="sm" className="ms-auto h-9">
                <Link href={`/reception?customer=${d.customer.id}&pickup=${d.id}`}>
                  <ClipboardPlus /> {t("deliveries.createOrder")}
                </Link>
              </Button>
            ) : null}
          </p>
        ) : (
          <DeliveryActions
            id={d.id}
            kind={d.kind}
            due={due}
            blocked={notReady}
            canManage={canManage}
            pickup={d.kind === "PICKUP" && catalogue ? { ...catalogue, customer: d.customer.name, items: pickupItems(d.items) } : undefined}
          />
        )}
      </li>
    );
  };

  return (
    <div className="grid gap-4">
      <PageHeader title={t("deliveries.title")}>
        {canManage ? (
          <DeliveryDialog
            kind="PICKUP"
            fee={tenant.deliveryFee.toString()}
            today={today}
            trigger={
              <Button className="h-11">
                <Plus /> {t("deliveries.newPickup")}
              </Button>
            }
          />
        ) : null}
      </PageHeader>

      <InstallApp />

      {Number(tenant.deliveryFee) === 0 && can(user.role, "settings.manage") ? (
        <Callout tone="info">{t("deliveries.noFee")}</Callout>
      ) : null}

      {groups.length === 0 ? (
        <EmptyState title={t("deliveries.empty")} hint={t("deliveries.emptyHint")} />
      ) : (
        groups.map((g) => (
          <Section
            key={g.key}
            title={`${t(`deliveries.group.${g.key}`)} · ${g.rows.length}`}
            actions={g.key === "overdue" ? <Pill tone="bad">{t("common.late")}</Pill> : <Truck className="size-4 text-muted-foreground" aria-hidden />}
          >
            <ul className="grid gap-3">
              {g.rows.map((d) => card(d))}
            </ul>
          </Section>
        ))
      )}

      {done.length ? (
        <Section title={t("deliveries.recent")}>
          <ul className="grid gap-3">
            {done.map((d) => card(d, true))}
          </ul>
        </Section>
      ) : null}
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { CheckCircle2, Plus, Printer, Tags, Ticket, Truck } from "lucide-react";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { loadOrder } from "@/lib/order-view";
import { orderWhatsappLink } from "@/lib/whatsapp";
import { fmtDate, fmtDateTime, money } from "@/lib/format";
import { fromMillimes, isLate } from "@/lib/rules";
import { shopToday } from "@/lib/domain";
import { DeliveryDialog } from "@/components/delivery-dialog";
import { ItemPhotos } from "@/components/item-photos";
import { Callout, Ltr, Pill, Section, Swatch, stageTone, statusTone } from "@/components/bits";
import { CYCLE, StageRail, cycleStep } from "@/components/motion/stage-rail";
import { GarmentIcon } from "@/components/garment-icon";
import { trackUrl } from "@/lib/public-url";
import { CustomerTicket, WorkshopTicket } from "@/components/ticket";
import { CollectPanel, PaymentForm, WhatsAppLink } from "@/components/order-actions";
import { Button } from "@/components/ui/button";
import { LoyaltyCard } from "@/components/loyalty-card";
import { loyaltyRules, loyaltyStatus, rewardOn } from "@/lib/loyalty";

export const metadata = { title: "Order" };

export default async function OrderPage({ params, searchParams }: PageProps<"/orders/[id]">) {
  const user = await requirePage("order.create");
  const { id } = await params;
  const { new: isNew } = await searchParams;
  const locale = await getLocale();
  const t = await getTranslations();
  const o = /^[0-9a-f-]{36}$/i.test(id) ? await loadOrder(tenantDb(user.tenantId), id, locale) : null;
  if (!o) notFound();

  const now = new Date();
  const late = isLate(o, now);
  const db = tenantDb(user.tenantId);
  const [track, tenantRules] = await Promise.all([
    trackUrl(o.trackToken),
    db.tenant.findUniqueOrThrow({ where: { id: user.tenantId }, select: { loyaltyRules: true } }),
  ]);
  const loyalty = loyaltyRules(tenantRules.loyaltyRules);
  const points = await loyaltyStatus(db, o.customer, loyalty);
  const reward = !o.collectedAt && o.balanceM > 0 ? fromMillimes(rewardOn(o.balanceM, loyalty)) : null;
  const waOrder = { ...o, itemCount: o.items.length };
  const photoEdit = !o.collectedAt && can(user.role, "order.create");
  const canRequest =
    can(user.role, "delivery.manage") && !o.collectedAt && !o.deliveries.some((d) => d.kind === "RETURN" && d.status === "PENDING");
  const mixed = new Set(o.items.map((i) => i.workshopId)).size > 1;
  const stageCounts = new Map<string, number>();
  o.items.forEach((i) => {
    const k = i.onHold ? "ON_HOLD" : i.stage;
    stageCounts.set(k, (stageCounts.get(k) ?? 0) + 1);
  });
  // The order is as far along the cycle as its slowest garment.
  const slowest = o.items.reduce((a, i) => (cycleStep(i.stage) < cycleStep(a.stage) ? i : a), o.items[0]);
  const step = o.status === "COLLECTED" || !slowest ? 4 : cycleStep(slowest.stage);

  return (
    <div className="grid gap-4">
      {isNew === "1" ? (
        <Callout tone="good" className="pop flex items-center gap-2 text-base">
          <CheckCircle2 className="size-5" /> {t("order.created", { number: o.orderNumber })}
        </Callout>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="me-auto text-2xl font-bold">
          {t("order.title")} <Ltr>{o.orderNumber}</Ltr>
          {o.paperTicketNo ? (
            <span className="ms-2 text-sm font-normal text-muted-foreground">
              {t("order.paperTicket")} <Ltr>{o.paperTicketNo}</Ltr>
            </span>
          ) : null}
        </h1>
        <Pill tone={statusTone(o.status)}>{t(`status.${o.status}`)}</Pill>
        {o.express ? <Pill tone="warn">{t("common.express")}</Pill> : null}
        {late ? <Pill tone="bad">{t("common.late")}</Pill> : null}
      </div>

      <div className="rise rounded-2xl border border-border/70 bg-card px-3 py-4 shadow-card sm:px-5">
        <StageRail
          label={t("workshop.stages")}
          current={step}
          held={o.items.some((i) => i.onHold)}
          labels={CYCLE.map((s, i) => t(`stages.${i === step && slowest ? slowest.stage : s}`))}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button asChild className="h-11">
          <Link href={`/print/ticket/${o.id}?copy=both`} target="_blank">
            <Printer /> {t("order.print")}
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-11">
          <Link href={`/print/ticket/${o.id}?copy=customer`} target="_blank">
            {t("order.printCustomer")}
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-11">
          <Link href={`/print/ticket/${o.id}?copy=workshop`} target="_blank">
            {t("order.printWorkshop")}
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-11">
          <Link href={`/print/labels/${o.id}`} target="_blank">
            <Tags /> {t("labels.print", { count: o.items.length })}
          </Link>
        </Button>
        <WhatsAppLink
          href={orderWhatsappLink("ticket", waOrder, o.customer, o.tenant, now, track)}
          orderId={o.id}
          template="ticket"
          label={t("order.sendTicket")}
        />
      </div>

      <details open={isNew === "1"} className="group rounded-2xl border border-border/70 bg-card shadow-card">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 font-semibold">
          <Ticket className="size-4" /> {t("order.showTicket")}
        </summary>
        <div className="flex flex-wrap justify-center gap-4 border-t bg-muted/50 p-4">
          <div className="rounded-md shadow-sm ring-1 ring-border">
            <CustomerTicket o={o} trackUrl={track} points={points?.points} />
          </div>
          <div className="rounded-md shadow-sm ring-1 ring-border">
            <WorkshopTicket o={o} />
          </div>
        </div>
        <p className="border-t px-4 py-3 text-sm text-muted-foreground">{t("order.labelHint", { code: `${o.orderNumber}-01` })}</p>
      </details>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)] lg:items-start">
        <div className="grid gap-4">
          <Section title={t("order.garments", { count: o.items.length })}>
            <div className="mb-3 flex flex-wrap gap-2">
              {[...stageCounts.entries()].map(([s, n]) => (
                <Pill key={s} tone={s === "ON_HOLD" ? "bad" : stageTone(s)}>
                  {s === "ON_HOLD" ? t("stages.ON_HOLD") : t(`stages.${s}`)} · <Ltr>{n}</Ltr>
                </Pill>
              ))}
            </div>
            <ul className="divide-y">
              {o.items.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                  <Ltr className="text-lg font-bold">{i.code}</Ltr>
                  <GarmentIcon name={i.icon} className="size-5 text-primary" />
                  <span className="font-medium">{i.name}</span>
                  {i.colour ? (
                    <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                      <Swatch colour={i.colour} /> {t(`colours.${i.colour}`)}
                    </span>
                  ) : null}
                  <span className="text-sm text-muted-foreground">{i.serviceName}</span>
                  {mixed ? <Pill tone="info">{i.workshop}</Pill> : null}
                  {photoEdit && i.photos.length === 0 ? <ItemPhotos itemId={i.id} photos={[]} canEdit /> : null}
                  <span className="ms-auto flex items-center gap-2">
                    {i.fromPack ? <Pill tone="info">{t("packs.covered")}</Pill> : null}
                    <Ltr className="text-sm">{money(i.price)}</Ltr>
                    <Pill tone={stageTone(i.stage, i.onHold)}>{i.onHold ? t("stages.ON_HOLD") : t(`stages.${i.stage}`)}</Pill>
                  </span>
                  {photoEdit && i.photos.length > 0 ? <ItemPhotos itemId={i.id} photos={i.photos} canEdit /> : null}
                  {!photoEdit && i.photos.length > 0 ? <ItemPhotos itemId={i.id} photos={i.photos} canEdit={false} /> : null}
                  {i.instructions.length || i.conditions.length ? (
                    <p className="w-full text-sm">
                      {i.instructions.length ? (
                        <span className="font-semibold text-bad">{i.instructions.map((x) => t(`instructions.${x}`)).join(" · ")}</span>
                      ) : null}
                      {i.conditions.length ? (
                        <span className="ms-2 text-muted-foreground">
                          {t("order.intake")}: {i.conditions.map((x) => t(`conditions.${x}`)).join(" · ")}
                        </span>
                      ) : null}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </Section>
          {o.notes.length ? (
            <Section title={t("workshop.notes")}>
              <ul className="grid gap-2 text-sm">
                {o.notes.map((n) => (
                  <li key={n.id}>
                    <strong>{n.by}</strong> <span className="text-muted-foreground">{fmtDateTime(n.at, locale)}</span>
                    <p>{n.body}</p>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
        </div>

        <div className="grid gap-4">
          <Section title={t("order.customer")}>
            <p className="font-semibold">
              {can(user.role, "order.create") ? (
                <Link href={`/customers/${o.customer.id}`} className="text-primary underline-offset-4 hover:underline">
                  {o.customer.name}
                </Link>
              ) : (
                o.customer.name
              )}
            </p>
            <Ltr className="text-muted-foreground">{o.customer.phone}</Ltr>
            <dl className="mt-3 grid grid-cols-2 gap-y-1 text-sm">
              <dt className="text-muted-foreground">{t("order.received")}</dt>
              <dd>{fmtDateTime(o.receivedAt, locale)}</dd>
              <dt className="text-muted-foreground">{t("order.due")}</dt>
              <dd className={late ? "font-semibold text-bad" : ""}>{fmtDate(o.dueAt, locale)}</dd>
              <dt className="text-muted-foreground">{t("order.registeredBy")}</dt>
              <dd>{o.createdBy}</dd>
            </dl>
          </Section>

          {o.deliveries.length > 0 || canRequest ? (
            <Section
              title={t("deliveries.orderSection")}
              actions={
                canRequest ? (
                  <DeliveryDialog
                    kind="RETURN"
                    customer={{ id: o.customer.id, name: o.customer.name, phone: o.customer.phone, address: o.customer.address }}
                    orderId={o.id}
                    fee={o.tenant.deliveryFee}
                    today={shopToday()}
                    trigger={
                      <Button variant="outline" size="sm" className="h-9">
                        <Plus /> {t("deliveries.requestReturn")}
                      </Button>
                    }
                  />
                ) : null
              }
            >
              <ul className="grid gap-2 text-sm">
                {o.deliveries.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center gap-2">
                    <Truck className="size-4 text-muted-foreground" aria-hidden />
                    <Pill tone={d.status === "DONE" ? "good" : "info"}>{t(`deliveries.kind.${d.kind}`)}</Pill>
                    <span>{fmtDate(d.date, locale)}</span>
                    <span className="text-muted-foreground">{t(`deliveries.status.${d.status}`)}</span>
                    <bdi className="w-full text-muted-foreground">{d.address}</bdi>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          <Section title={t("order.money")}>
            <dl className="grid grid-cols-2 gap-y-1">
              {o.deliveryM > 0 ? (
                <>
                  <dt className="text-muted-foreground">{t("deliveries.fee")}</dt>
                  <dd className="text-end"><Ltr>{money(fromMillimes(o.deliveryM))}</Ltr></dd>
                </>
              ) : null}
              {Number(o.discount) > 0 ? (
                <>
                  <dt className="text-muted-foreground">{t("ticket.discount")}</dt>
                  <dd className="text-end"><Ltr>{money(o.discount)}</Ltr></dd>
                </>
              ) : null}
              <dt className="text-muted-foreground">{t("ticket.total")}</dt>
              <dd className="text-end font-semibold"><Ltr>{money(o.total)}</Ltr></dd>
              <dt className="text-muted-foreground">{t("ticket.paid")}</dt>
              <dd className="text-end"><Ltr>{money(o.paid)}</Ltr></dd>
              <dt className="font-semibold">{t("ticket.balance")}</dt>
              <dd className="text-end text-lg font-bold"><Ltr>{fromMillimes(o.balanceM)}</Ltr></dd>
            </dl>
            {o.payments.length ? (
              <ul className="mt-3 grid gap-1 border-t pt-3 text-sm">
                {o.payments.map((p) => (
                  <li key={p.id} className="flex gap-2">
                    <span className="text-muted-foreground">{fmtDateTime(p.at, locale)}</span>
                    <span>{t(`payment.${p.method}`)}</span>
                    <span className="text-muted-foreground">{p.by}</span>
                    <Ltr className="ms-auto">{money(p.amount)}</Ltr>
                  </li>
                ))}
              </ul>
            ) : null}
            {o.credit ? <Callout tone="warn" className="mt-3">{t("order.onCredit")}</Callout> : null}
            {points ? (
              <div className="mt-3">
                <LoyaltyCard orderId={o.id} status={points} rewardPoints={loyalty.rewardPoints} reward={reward} canRedeem={can(user.role, "payment.take")} />
              </div>
            ) : null}
            {o.balanceM > 0 && !o.collectedAt && can(user.role, "payment.take") ? (
              <div className="mt-3 border-t pt-3">
                <PaymentForm orderId={o.id} balanceM={o.balanceM} />
              </div>
            ) : null}
          </Section>

          <Section title={t("collect.title")}>
            {o.status === "READY" ? (
              <div className="grid gap-3">
                <Callout tone="good">
                  {t("collect.onRack")} <Ltr className="text-base font-bold">{o.rackSlot ?? "—"}</Ltr> ·{" "}
                  {t("ticket.items", { count: o.items.length })}
                </Callout>
                <CollectPanel orderId={o.id} count={o.items.length} balanceM={o.balanceM} canCredit={can(user.role, "credit.grant")} onAccount={o.customer.isBusiness} />
                <WhatsAppLink
                  href={orderWhatsappLink("ready", waOrder, o.customer, o.tenant, now, track)}
                  orderId={o.id}
                  template="ready"
                  label={t("collect.notify")}
                  className="attention"
                />
                {o.customer.familyPhone ? (
                  <WhatsAppLink
                    href={orderWhatsappLink("ready", waOrder, { ...o.customer, phone: o.customer.familyPhone }, o.tenant, now, track)}
                    orderId={o.id}
                    template="ready"
                    label={t("customers.sendTo", { name: o.customer.familyName || t("customers.family") })}
                    className="bg-good/80"
                  />
                ) : null}
              </div>
            ) : o.collectedAt ? (
              <Callout tone="neutral">
                {t("collect.collectedAt", { date: fmtDateTime(o.collectedAt, locale), name: o.collectedBy ?? "" })}
              </Callout>
            ) : (
              <Callout tone={late ? "bad" : "warn"}>
                {t("collect.notReady", { date: fmtDate(o.dueAt, locale) })}
                {late ? ` · ${t("common.late")}` : ""}
              </Callout>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}

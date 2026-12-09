"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  ChevronDown,
  Gift,
  MapPin,
  Package,
  Shirt,
  Truck,
  UserRound,
  X,
} from "lucide-react";
import { cancelPickupOnline, requestPickupOnline, requestQuickPickup } from "@/actions/portal";
import { forgetSpace, rememberSpace } from "@/actions/client";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Bubbles } from "@/components/motion/bubbles";
import { Porthole } from "@/components/motion/porthole";
import { CYCLE, StageRail } from "@/components/motion/stage-rail";
import { GarmentIcon } from "@/components/garment-icon";
import { ClothesPicker } from "@/components/clothes-picker";
import { LocaleSwitch, ThemeToggle } from "@/components/shell";
import { ShopCard, ShopContact } from "@/components/shop-card";
import { PickupWhen } from "@/components/pickup-when";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fmtDate } from "@/lib/format";
import { fromMillimes } from "@/lib/rules";
import { basketEstimate, basketLines, pickupDays, weekdayName } from "@/lib/portal";
import { PICKUP_SLOTS } from "@/lib/schemas";
import { cn } from "@/lib/utils";

export type PortalData = {
  token: string;
  /** This phone already opens straight on this page. */
  remembered: boolean;
  today: string;
  firstName: string;
  address: string;
  showBalance: boolean;
  shop: { name: string; phone: string; address: string; hours: string; feeM: number };
  orders: {
    id: string;
    number: number;
    status: string;
    createdAt: string;
    dueAt: string;
    readyAt: string | null;
    collectedAt: string | null;
    totalM: number;
    dueM: number;
    track: string;
    step: number;
    stage: string;
    held: boolean;
    items: { id: string; name: string; icon: string; stage: string; held: boolean }[];
  }[];
  trips: { id: string; kind: "PICKUP" | "RETURN"; date: string; slot: string; online: boolean; weekly: boolean; order: number | null }[];
  /** The shop comes every week on this day (0 = Sunday). */
  weekly: { weekday: number; slot: string } | null;
  services: { id: string; name: string }[];
  garments: { id: string; name: string; icon: string; prices: Record<string, number> }[];
  points: { points: number; rewards: number; toNext: number } | null;
  packs: { id: string; name: string; left: number; quota: number; expiresAt: string | null }[];
};
type Order = PortalData["orders"][number];
type Tab = "orders" | "pickup" | "me";

const Money = ({ m, className }: { m: number; className?: string }) => (
  <bdi dir="ltr" className={cn("tnum", className)}>
    {fromMillimes(m)}
  </bdi>
);

export function PortalApp({ data }: { data: PortalData }) {
  const t = useTranslations();
  const [tab, setTab] = useState<Tab>("orders");
  // Opened from the WhatsApp link: next time the shop's address brings them straight here.
  useEffect(() => {
    if (!data.remembered) void rememberSpace({ token: data.token });
  }, [data.remembered, data.token]);
  const active = data.orders.filter((o) => o.status !== "COLLECTED");
  const ready = active.filter((o) => o.status === "READY").length;
  const go = (next: Tab) => {
    setTab(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="relative min-h-dvh">
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 bg-gradient-to-b from-foam-soft/70 via-background to-background">
        <Bubbles count={12} rise={520} />
      </div>

      <header className="sticky top-0 z-30 border-b border-border/60 bg-background/75 backdrop-blur-lg">
        <div className="mx-auto flex h-16 max-w-md items-center gap-3 px-4">
          <div className="size-10 shrink-0 rounded-full bg-card p-0.5 shadow-card ring-1 ring-border/70">
            <Porthole level={0.5} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base leading-tight font-bold">{data.shop.name}</p>
            <p className="truncate text-xs text-muted-foreground">{t("portal.title")}</p>
          </div>
          <LocaleSwitch className="h-10 min-w-10 px-2.5" />
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-md gap-4 px-4 pt-4 pb-36">
        {tab === "orders" ? <OrdersTab data={data} active={active} ready={ready} onPickup={() => go("pickup")} /> : null}
        {tab === "pickup" ? <PickupTab data={data} onDone={() => go("orders")} /> : null}
        {tab === "me" ? <MeTab data={data} /> : null}
      </main>

      <nav
        aria-label={t("portal.title")}
        className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <ul className="mx-auto grid max-w-md grid-cols-3 gap-1 rounded-2xl border border-border/70 bg-card/90 p-1.5 shadow-lg backdrop-blur-lg">
          {(
            [
              ["orders", Shirt],
              ["pickup", Truck],
              ["me", UserRound],
            ] as const
          ).map(([key, Icon]) => (
            <li key={key}>
              <button
                type="button"
                onClick={() => go(key)}
                aria-current={tab === key ? "page" : undefined}
                className={cn(
                  "relative flex h-14 w-full flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold transition-colors",
                  tab === key ? "bg-primary text-primary-foreground shadow-md shadow-primary/25" : "text-muted-foreground hover:bg-muted",
                )}
              >
                <Icon className="size-5" aria-hidden />
                {t(`portal.tabs.${key}`)}
                {key === "orders" && ready > 0 ? (
                  <span className="absolute top-1.5 end-[calc(50%-1.6rem)] min-w-5 rounded-full border-2 border-card bg-good px-1 text-center text-[11px] leading-4 font-bold text-white tnum">
                    {ready}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

/* ---------------------------------- Orders ---------------------------------- */

function OrdersTab({ data, active, ready, onPickup }: { data: PortalData; active: Order[]; ready: number; onPickup: () => void }) {
  const t = useTranslations();
  const past = data.orders.filter((o) => o.status === "COLLECTED");
  const inProgress = active.length - ready;
  return (
    <>
      <section className="rise relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-[#0b3a9c] p-5 text-primary-foreground shadow-lg shadow-primary/25">
        <div aria-hidden className="absolute -end-8 -top-8 size-36 rounded-full bg-white/10 p-2 opacity-90">
          <Porthole level={0.55} fast={inProgress > 0} />
        </div>
        <h1 className="relative max-w-[65%] text-2xl font-bold text-balance">{t("portal.hello", { name: data.firstName })}</h1>
        <div className="relative mt-3 grid gap-1 text-sm">
          {ready > 0 ? <p className="font-semibold">✓ {t("portal.summary.ready", { count: ready })}</p> : null}
          {inProgress > 0 ? <p className="opacity-90">{t("portal.summary.progress", { count: inProgress })}</p> : null}
          {active.length === 0 ? <p className="opacity-90">{t("portal.summary.none")}</p> : null}
        </div>
        {canQuick(data) ? (
          <div className="relative mt-4 grid gap-1">
            <QuickPickup data={data} />
            <button type="button" onClick={onPickup} className="min-h-11 justify-self-center text-sm font-semibold underline underline-offset-4 opacity-95">
              {t("portal.quick.choose")}
            </button>
          </div>
        ) : (
          <Button onClick={onPickup} variant="secondary" className="relative mt-4 h-11 rounded-xl bg-white font-semibold text-primary hover:bg-white/90">
            <Truck /> {t("portal.pickup.title")}
          </Button>
        )}
      </section>

      <Trips data={data} />

      {active.length > 0 ? (
        <section className="grid gap-3">
          <h2 className="px-1 text-sm font-semibold text-muted-foreground">{t("portal.orders.active")}</h2>
          {active
            .toSorted((a, b) => (a.status === "READY" ? 0 : 1) - (b.status === "READY" ? 0 : 1))
            .map((o) => (
              <OrderCard key={o.id} o={o} showBalance={data.showBalance} />
            ))}
        </section>
      ) : null}

      {data.orders.length === 0 ? (
        <section className="rise grid place-items-center gap-2 rounded-3xl border border-dashed bg-card/70 px-6 py-10 text-center">
          <Shirt className="size-10 text-foam-ink" aria-hidden />
          <p className="font-semibold">{t("portal.orders.empty")}</p>
          <p className="text-sm text-muted-foreground">{t("portal.orders.emptyHint")}</p>
        </section>
      ) : null}

      {past.length > 0 ? (
        <section className="grid gap-2">
          <h2 className="px-1 text-sm font-semibold text-muted-foreground">{t("portal.orders.past")}</h2>
          <ul className="divide-y overflow-hidden rounded-3xl border border-border/70 bg-card shadow-card">
            {past.map((o) => (
              <PastRow key={o.id} o={o} />
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

/** A request the customer made and the driver has not done yet (their weekly trip does not count). */
const openRequest = (data: PortalData) => data.trips.find((d) => d.kind === "PICKUP" && d.online && !d.weekly);
const canQuick = (data: PortalData) => data.address.trim().length >= 5 && !openRequest(data);

/** The one big button: the driver comes tomorrow morning to the saved address. Asks once to confirm. */
function QuickPickup({ data }: { data: PortalData }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const tomorrow = pickupDays(data.today, 2)[1];
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button disabled={pending} className="h-16 w-full rounded-2xl bg-white text-lg font-bold text-primary shadow-md hover:bg-white/90">
          <Truck className="size-6" /> {t("portal.quick.button")}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="text-xl">{t("portal.quick.confirmTitle")}</AlertDialogTitle>
          <AlertDialogDescription className="text-base">
            {/* Isolated so a Latin address keeps its order inside Arabic text. */}
            {t("portal.quick.confirmText", { date: fmtDate(tomorrow, locale), address: `\u2068${data.address}\u2069` })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-3">
          <AlertDialogCancel className="h-14 text-lg">{t("portal.quick.no")}</AlertDialogCancel>
          <AlertDialogAction
            className="h-14 text-lg"
            onClick={() =>
              start(async () => {
                const res = await requestQuickPickup({ token: data.token });
                if (!res.ok) return void toast.error(t(`errors.${res.error}`));
                toast.success(t("portal.quick.sent"));
                router.refresh();
              })
            }
          >
            {t("portal.quick.yes")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** For a shared or borrowed phone: forget this page here and go back to the shop's home page. */
function NotMe() {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await forgetSpace();
          router.push("/client");
        })
      }
      className="mx-auto min-h-11 px-3 text-sm text-muted-foreground underline underline-offset-4"
    >
      {t("portal.me.notMe")}
    </button>
  );
}

function stateOf(o: Order) {
  return o.status === "COLLECTED" ? "collected" : o.status === "READY" ? "ready" : o.held ? "hold" : "progress";
}

function OrderCard({ o, showBalance }: { o: Order; showBalance: boolean }) {
  const t = useTranslations();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const state = stateOf(o);
  return (
    <article
      className={cn(
        "rise grid gap-4 rounded-3xl border bg-card p-4 shadow-card",
        state === "ready" ? "border-good/40 ring-1 ring-good/30" : state === "hold" ? "border-bad/40" : "border-border/70",
      )}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-bold">
            {t("portal.orders.number", { number: o.number })}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t("portal.orders.pieces", { count: o.items.length })} ·{" "}
            {o.readyAt ? t("portal.orders.readySince", { date: fmtDate(o.readyAt, locale) }) : t("portal.orders.due", { date: fmtDate(o.dueAt, locale) })}
          </p>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full px-3 py-1 text-xs font-semibold",
            state === "ready" && "bg-good-soft text-good",
            state === "hold" && "bg-bad-soft text-bad",
            state === "progress" && "bg-info-soft text-info",
          )}
        >
          {t(`track.state.${state}`)}
        </span>
      </div>

      <StageRail
        label={t("track.progress")}
        current={o.step}
        held={o.held}
        labels={CYCLE.map((s, i) => t(`stages.${i === o.step && state !== "collected" ? o.stage : s}`))}
      />

      {state === "ready" || state === "hold" ? (
        <p className={cn("rounded-2xl p-3 text-sm", state === "ready" ? "bg-good-soft text-good" : "bg-bad-soft text-bad")}>
          {t(`track.stateHint.${state}`)}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 border-t pt-3 text-sm">
        {showBalance ? (
          o.dueM > 0 ? (
            <span>
              {t("portal.orders.toPay")}: <Money m={o.dueM} className="font-bold" /> <span className="text-xs text-muted-foreground">{t("common.currency")}</span>
            </span>
          ) : (
            <span className="font-semibold text-good">{t("portal.orders.paid")}</span>
          )
        ) : null}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="ms-auto inline-flex min-h-10 items-center gap-1 rounded-lg px-2 font-semibold text-primary hover:bg-muted"
        >
          {open ? t("portal.orders.hide") : t("portal.orders.details")}
          <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
        </button>
      </div>

      {open ? (
        <div className="drop-in grid gap-2">
          <ul className="grid gap-1.5">
            {o.items.map((i) => (
              <li key={i.id} className="flex items-center gap-3 rounded-xl bg-muted/50 px-3 py-2 text-sm">
                <GarmentIcon name={i.icon} className="size-6 shrink-0 text-foam-ink" />
                <span className="min-w-0 flex-1 truncate">{i.name}</span>
                <span className={cn("text-xs font-semibold", i.held ? "text-bad" : "text-muted-foreground")}>
                  {t(`stages.${i.held ? "ON_HOLD" : i.stage}`)}
                </span>
              </li>
            ))}
          </ul>
          <Link href={`/t/${o.track}`} className="justify-self-start text-sm font-semibold text-primary underline-offset-2 hover:underline">
            {t("portal.orders.open")}
          </Link>
        </div>
      ) : null}
    </article>
  );
}

function PastRow({ o }: { o: Order }) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <li>
      <Link href={`/t/${o.track}`} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-muted/60">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-foam-soft text-foam-ink">
          <Shirt className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{t("portal.orders.number", { number: o.number })}</span>
          <span className="block text-xs text-muted-foreground">
            {t("portal.orders.pieces", { count: o.items.length })}
            {o.collectedAt ? ` · ${t("portal.orders.collected", { date: fmtDate(o.collectedAt, locale) })}` : ""}
          </span>
        </span>
        <ArrowRight className="size-4 text-muted-foreground rtl:rotate-180" aria-hidden />
      </Link>
    </li>
  );
}

function Trips({ data }: { data: PortalData }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  if (data.trips.length === 0) return null;
  return (
    <section className="grid gap-2">
      <h2 className="px-1 text-sm font-semibold text-muted-foreground">{t("portal.trips.title")}</h2>
      {data.trips.map((d) => (
        <div key={d.id} className="rise flex items-center gap-3 rounded-3xl border border-border/70 bg-card p-4 shadow-card">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-info-soft text-info">
            <Truck className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold">{d.weekly ? t("portal.trips.WEEKLY") : t(`portal.trips.${d.kind}`, { number: d.order ?? 0 })}</p>
            <p className="text-muted-foreground">
              {fmtDate(d.date, locale)}
              {d.slot ? ` · ${t(`portal.pickup.slot.${d.slot}`)}` : ""}
            </p>
          </div>
          {d.online ? (
            <Button
              variant="ghost"
              size="icon"
              className="size-10 shrink-0 text-muted-foreground"
              aria-label={t("portal.pickup.cancel")}
              title={t("portal.pickup.cancel")}
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await cancelPickupOnline({ token: data.token, id: d.id });
                  if (!res.ok) return void toast.error(t(`errors.${res.error}`));
                  toast.success(t("portal.pickup.cancelled"));
                  router.refresh();
                })
              }
            >
              <X />
            </Button>
          ) : null}
        </div>
      ))}
    </section>
  );
}

/* ---------------------------------- Pickup ---------------------------------- */

function PickupTab({ data, onDone }: { data: PortalData; onDone: () => void }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [step, setStep] = useState<1 | 2>(1);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [address, setAddress] = useState(data.address);
  const days = pickupDays(data.today);
  const [day, setDay] = useState(days[0]);
  const [slot, setSlot] = useState<(typeof PICKUP_SLOTS)[number]>("morning");
  const [note, setNote] = useState("");

  const waiting = openRequest(data);
  if (waiting) {
    return (
      <section className="pop grid gap-3 rounded-3xl bg-good-soft p-6 text-center text-good ring-1 ring-good/30">
        <Truck className="mx-auto size-10" aria-hidden />
        <p className="text-xl font-bold">{t("portal.pickup.pending")}</p>
        <p className="text-sm">
          {t("portal.pickup.pendingHint", { date: fmtDate(waiting.date, locale), slot: t(`portal.pickup.slot.${waiting.slot || "morning"}`) })}
        </p>
        <Button
          variant="outline"
          className="mx-auto h-11 bg-card"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await cancelPickupOnline({ token: data.token, id: waiting.id });
              if (!res.ok) return void toast.error(t(`errors.${res.error}`));
              toast.success(t("portal.pickup.cancelled"));
              router.refresh();
            })
          }
        >
          <X /> {t("portal.pickup.cancel")}
        </Button>
      </section>
    );
  }

  if (data.garments.length === 0) {
    return (
      <section className="grid gap-3 rounded-3xl border border-border/70 bg-card p-6 text-center shadow-card">
        <p className="text-sm text-muted-foreground">{t("portal.pickup.noPrices")}</p>
        <ShopContact shop={data.shop} waText={t("portal.me.waText", { name: data.firstName })} />
      </section>
    );
  }

  const prices = Object.fromEntries(data.garments.map((g) => [g.id, g.prices]));
  const lines = basketLines(qty);
  const count = lines.reduce((a, l) => a + l.qty, 0);
  const estimateM = basketEstimate(lines, prices);
  const gName = (id: string) => data.garments.find((g) => g.id === id)?.name ?? "";
  const sName = (id: string) => data.services.find((s) => s.id === id)?.name ?? "";

  function send() {
    start(async () => {
      const res = await requestPickupOnline({ token: data.token, items: lines, address, date: day, slot, note });
      if (!res.ok) return void toast.error(t(`errors.${res.error}`));
      toast.success(t("portal.pickup.sent"));
      setQty({});
      setStep(1);
      router.refresh();
      onDone();
    });
  }

  return (
    <>
      <header className="rise px-1">
        <h1 className="text-2xl font-bold">{t("portal.pickup.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("portal.pickup.hint")}</p>
        <ol className="mt-4 grid grid-cols-2 gap-2 text-xs font-semibold">
          {[t("portal.pickup.step1"), t("portal.pickup.step2")].map((s, i) => (
            <li key={s} className={cn("grid gap-1.5", step === i + 1 ? "text-foreground" : "text-muted-foreground")}>
              <span className={cn("h-1.5 rounded-full", step >= i + 1 ? "bg-primary" : "bg-muted")} />
              {s}
            </li>
          ))}
        </ol>
      </header>

      {step === 1 ? (
        <>
          <ClothesPicker services={data.services} garments={data.garments} qty={qty} setQty={setQty} />
          {/* Room so the last cards can scroll above the basket bar. */}
          <div aria-hidden className="h-20" />

          <div className="fixed inset-x-0 bottom-[5.75rem] z-30 px-4">
            <div className="mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-border/70 bg-card/95 p-2 ps-4 shadow-lg backdrop-blur-lg">
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-bold">{t("portal.pickup.basket", { count })}</p>
                <p className="text-xs text-muted-foreground">{count > 0 ? t("portal.pickup.estimate", { amount: fromMillimes(estimateM) }) : t("portal.pickup.pick")}</p>
              </div>
              <Button className="h-12 rounded-xl px-5" disabled={count === 0} onClick={() => { setStep(2); window.scrollTo({ top: 0 }); }}>
                {t("portal.pickup.next")} <ArrowRight className="rtl:rotate-180" />
              </Button>
            </div>
          </div>
        </>
      ) : (
        <>
          <section className="rise grid gap-2 rounded-3xl border border-border/70 bg-card p-4 shadow-card">
            <h2 className="text-sm font-semibold text-muted-foreground">{t("portal.pickup.clothes")}</h2>
            <ul className="grid gap-1.5 text-sm">
              {lines.map((l) => (
                <li key={`${l.garmentTypeId}:${l.serviceId}`} className="flex items-center gap-2">
                  <span className="font-semibold tnum">{l.qty}×</span>
                  <span className="min-w-0 flex-1 truncate">
                    {gName(l.garmentTypeId)} <span className="text-muted-foreground">· {sName(l.serviceId)}</span>
                  </span>
                  <Money m={(prices[l.garmentTypeId]?.[l.serviceId] ?? 0) * l.qty} className="text-muted-foreground" />
                </li>
              ))}
            </ul>
          </section>

          <section className="rise grid gap-4 rounded-3xl border border-border/70 bg-card p-4 shadow-card">
            <label className="grid gap-1.5 text-sm font-semibold">
              <span className="flex items-center gap-2">
                <MapPin className="size-4 text-foam-ink" aria-hidden /> {t("portal.pickup.address")}
              </span>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder={t("portal.pickup.addressPh")} maxLength={200} className="h-12 font-normal" autoComplete="street-address" />
            </label>

            <PickupWhen days={days} day={day} onDay={setDay} slot={slot} onSlot={setSlot} />

            <label className="grid gap-1.5 text-sm font-semibold">
              {t("portal.pickup.note")}
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("portal.pickup.notePh")} maxLength={200} className="min-h-20 font-normal" />
            </label>
          </section>

          <section className="rise grid gap-2 rounded-3xl bg-foam-soft/70 p-4 text-sm ring-1 ring-border/60">
            <p className="flex justify-between">
              <span>{t("portal.pickup.clothes")}</span>
              <span>~<Money m={estimateM} /></span>
            </p>
            <p className="flex justify-between">
              <span>{t("portal.pickup.fee")}</span>
              {data.shop.feeM > 0 ? <Money m={data.shop.feeM} /> : <span className="font-semibold text-good">{t("portal.pickup.free")}</span>}
            </p>
            <p className="flex justify-between border-t border-border/70 pt-2 text-base font-bold">
              <span>{t("portal.pickup.total")}</span>
              <span>
                <Money m={estimateM + data.shop.feeM} /> {t("common.currency")}
              </span>
            </p>
            <p className="text-xs text-muted-foreground">{t("portal.pickup.estimateHint")}</p>
          </section>

          <div className="grid grid-cols-[auto_1fr] gap-2">
            <Button variant="outline" className="h-12 rounded-xl" onClick={() => setStep(1)} disabled={pending}>
              <ArrowLeft className="rtl:rotate-180" /> {t("portal.pickup.back")}
            </Button>
            <Button className="h-12 rounded-xl text-base" disabled={pending || address.trim().length < 5} onClick={send}>
              <Truck /> {t("portal.pickup.send")}
            </Button>
          </div>
        </>
      )}
    </>
  );
}

/* ---------------------------------- Account ---------------------------------- */

function MeTab({ data }: { data: PortalData }) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <>
      <h1 className="rise px-1 text-2xl font-bold">{t("portal.hello", { name: data.firstName })}</h1>

      {data.points ? (
        <section className="rise flex items-center gap-4 rounded-3xl bg-gradient-to-br from-[#ffb020] to-[#e07a00] p-5 text-white shadow-lg shadow-[#e07a00]/25">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/20">
            <Gift className="size-7" aria-hidden />
          </span>
          <div>
            <p className="text-3xl font-bold tnum">
              <bdi dir="ltr">{data.points.points}</bdi> <span className="text-base font-semibold">{t("loyalty.pts")}</span>
            </p>
            <p className="text-sm opacity-95">
              {data.points.rewards > 0 ? t("loyalty.ready", { count: data.points.rewards }) : t("loyalty.toNext", { count: data.points.toNext })}
            </p>
          </div>
        </section>
      ) : null}

      {data.weekly ? (
        <section className="rise flex items-center gap-4 rounded-3xl border border-border/70 bg-card p-5 shadow-card">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-info-soft text-info">
            <CalendarClock className="size-6" aria-hidden />
          </span>
          <p className="text-base font-semibold">
            {t("portal.me.weekly", { day: weekdayName(data.weekly.weekday, locale), slot: t(`portal.pickup.slot.${data.weekly.slot}`) })}
          </p>
        </section>
      ) : null}

      {data.packs.length > 0 ? (
        <section className="grid gap-2">
          <h2 className="px-1 text-sm font-semibold text-muted-foreground">{t("portal.me.packs")}</h2>
          {data.packs.map((p) => (
            <div key={p.id} className="rise grid gap-3 rounded-3xl border border-border/70 bg-card p-4 shadow-card">
              <div className="flex items-center gap-3">
                <Package className="size-6 shrink-0 text-foam-ink" aria-hidden />
                <p className="min-w-0 flex-1 font-semibold">{p.name}</p>
                <p className="text-sm font-bold tnum">
                  <bdi dir="ltr">
                    {p.left}/{p.quota}
                  </bdi>
                </p>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-gradient-to-r from-foam to-primary rtl:bg-gradient-to-l" style={{ width: `${(p.left / p.quota) * 100}%` }} />
              </div>
              <p className="text-xs text-muted-foreground">{p.expiresAt ? t("packs.until", { date: fmtDate(p.expiresAt, locale) }) : t("packs.noExpiry")}</p>
            </div>
          ))}
        </section>
      ) : null}

      <ShopCard shop={data.shop} waText={t("portal.me.waText", { name: data.firstName })} />

      <p className="px-4 text-center text-xs text-muted-foreground">{t("portal.me.private")}</p>
      <NotMe />
    </>
  );
}

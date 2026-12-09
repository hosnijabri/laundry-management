"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, CalendarClock, CheckCircle2, ChevronRight, MapPin, PackageSearch, Shirt, Tag, Truck, UserRound } from "lucide-react";
import { askPickupPublic, openMySpace } from "@/actions/client";
import { Bubbles } from "@/components/motion/bubbles";
import { Porthole } from "@/components/motion/porthole";
import { GarmentIcon } from "@/components/garment-icon";
import { LocaleSwitch, ThemeToggle } from "@/components/shell";
import { ShopCard, ShopContact, type ShopInfo } from "@/components/shop-card";
import { PickupWhen, type Slot } from "@/components/pickup-when";
import { ClothesPicker, type PickerGarment } from "@/components/clothes-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fmtDate } from "@/lib/format";
import { fromMillimes } from "@/lib/rules";
import { basketEstimate, basketLines, pickupDays } from "@/lib/portal";
import { cn } from "@/lib/utils";

type Shop = ShopInfo & { feeM: number };
type Props = { today: string; shop: Shop; services: { id: string; name: string }[]; garments: PickerGarment[] };

const STEPS = 5;

/**
 * Each screen lives in the URL (?go=pickup&step=2) so the phone's own Back button works. Screens only ever go one
 * step deeper, so how deep we are (0 = start) is read straight from the URL.
 */
function useScreen() {
  const params = useSearchParams();
  const go = params.get("go");
  const view = go === "pickup" || go === "space" || go === "prices" ? go : "home";
  const step = view === "pickup" ? Math.min(STEPS, Math.max(1, Number(params.get("step")) || 1)) : 0;
  const depth = view === "home" ? 0 : view === "pickup" ? step : 1;
  useEffect(() => {
    // Opened straight on a screen (shared link, refresh): put the start page underneath and restart its first step,
    // since the answers typed before are gone.
    if (view === "home") return;
    window.history.replaceState(null, "", window.location.pathname);
    window.history.pushState(null, "", `?go=${view}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on first load
  }, []);
  const open = (query: string) => {
    window.history.pushState(null, "", `?${query}`);
    window.scrollTo({ top: 0 });
  };
  return { view, step, open, back: () => window.history.back(), toStart: () => window.history.go(-depth), goBy: (n: number) => window.history.go(n) };
}

/** The shop's front door for customers, made of a few big, plain choices. No account needed. */
export function ClientHome({ today, shop, services, garments }: Props) {
  const t = useTranslations();
  const screen = useScreen();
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
            <p className="truncate text-base leading-tight font-bold">{shop.name}</p>
            <p className="truncate text-xs text-muted-foreground">{t("client.tagline")}</p>
          </div>
          <LocaleSwitch className="h-10 min-w-10 px-2.5" />
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-md gap-5 px-4 pt-4 pb-12">
        {screen.view === "pickup" ? (
          <Pickup today={today} shop={shop} services={services} garments={garments} screen={screen} />
        ) : screen.view === "space" ? (
          <MySpace shop={shop} back={screen.back} />
        ) : screen.view === "prices" ? (
          <Screen title={t("client.prices")} back={screen.back}>
            {garments.length > 0 ? <Prices services={services} garments={garments} /> : <p className="text-base">{t("portal.pickup.noPrices")}</p>}
            {/* Replaces this screen so "back" from the pickup still lands on the start page. */}
            <Button className="h-14 rounded-2xl text-base font-bold" onClick={() => { window.history.replaceState(null, "", "?go=pickup"); window.scrollTo({ top: 0 }); }}>
              <Truck className="size-5" /> {t("client.go.pickup.title")}
            </Button>
          </Screen>
        ) : (
          <>
            <section className="rise relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-[#0b3a9c] p-6 text-primary-foreground shadow-lg shadow-primary/25">
              <div aria-hidden className="absolute -end-10 -top-10 size-36 rounded-full bg-white/10 p-2">
                <Porthole level={0.55} fast />
              </div>
              <h1 className="relative max-w-[72%] text-[1.6rem] leading-tight font-bold text-balance">{t("client.hero")}</h1>
              <p className="relative mt-2 max-w-[88%] text-sm opacity-90">{t("client.heroSub")}</p>
            </section>

            <h2 className="rise px-1 text-xl font-bold">{t("client.question")}</h2>
            <div className="grid gap-3">
              <Choice icon={Truck} primary title={t("client.go.pickup.title")} text={t("client.go.pickup.text")} onClick={() => screen.open("go=pickup")} />
              <Choice icon={PackageSearch} title={t("client.go.space.title")} text={t("client.go.space.text")} onClick={() => screen.open("go=space")} />
              <Choice icon={Tag} title={t("client.go.prices.title")} text={t("client.go.prices.text")} onClick={() => screen.open("go=prices")} />
            </div>

            <p className="rise px-1 pt-2 text-base">{t("client.talk")}</p>
            <ShopCard shop={shop} waText={t("client.waText")} />
          </>
        )}
      </main>
    </div>
  );
}

function Choice({ icon: Icon, title, text, primary, onClick }: { icon: typeof Truck; title: string; text: string; primary?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rise lift flex min-h-24 w-full items-center gap-4 rounded-3xl p-4 text-start shadow-card",
        primary ? "bg-primary text-primary-foreground shadow-lg shadow-primary/25" : "border border-border/70 bg-card",
      )}
    >
      <span className={cn("grid size-14 shrink-0 place-items-center rounded-2xl", primary ? "bg-white/15" : "bg-foam-soft text-foam-ink")}>
        <Icon className="size-7" aria-hidden />
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="text-lg leading-tight font-bold">{title}</span>
        <span className={cn("text-sm", primary ? "opacity-90" : "text-muted-foreground")}>{text}</span>
      </span>
      <ChevronRight className="size-6 shrink-0 opacity-70 rtl:rotate-180" aria-hidden />
    </button>
  );
}

/** One screen: a big Back button, where we are (for the steps), the question, then its answer fields. */
function Screen({ title, hint, step, back, children }: { title: string; hint?: string; step?: number; back: () => void; children: React.ReactNode }) {
  const t = useTranslations();
  return (
    <section className="grid gap-5">
      <div className="flex items-center gap-3">
        <Button variant="outline" className="h-12 rounded-2xl px-4 text-base" onClick={back}>
          <ArrowLeft className="size-5 rtl:rotate-180" /> {t("client.back")}
        </Button>
        {step ? <span className="ms-auto text-sm font-semibold text-muted-foreground">{t("client.step", { n: step, total: STEPS })}</span> : null}
      </div>
      {step ? (
        <div aria-hidden className="grid grid-cols-5 gap-1.5">
          {Array.from({ length: STEPS }, (_, i) => (
            <span key={i} className={cn("h-2 rounded-full", i < step ? "bg-primary" : "bg-muted")} />
          ))}
        </div>
      ) : null}
      <header className="rise grid gap-1.5 px-1">
        <h1 className="text-2xl leading-tight font-bold">{title}</h1>
        {hint ? <p className="text-base text-muted-foreground">{hint}</p> : null}
      </header>
      {children}
    </section>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-2 text-base font-semibold">
      {label}
      {children}
      {hint ? <span className="text-sm font-normal text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

const big = "h-14 rounded-2xl text-lg font-normal";

function MySpace({ shop, back }: { shop: Shop; back: () => void }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [phone, setPhone] = useState("");
  const [order, setOrder] = useState("");
  return (
    <Screen title={t("client.space.title")} hint={t("client.space.hint")} back={back}>
      <form
        className="rise grid gap-4 rounded-3xl border border-border/70 bg-card p-5 shadow-card"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await openMySpace({ phone, order });
            if (!res.ok) return void toast.error(t(`errors.${res.error}`));
            router.push(res.data.url);
          });
        }}
      >
        <Field label={t("client.phone")}>
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" dir="ltr" placeholder="20 000 001" className={big} />
        </Field>
        <Field label={t("client.space.ticket")} hint={t("client.space.ticketHint")}>
          <Input value={order} onChange={(e) => setOrder(e.target.value.replace(/\D/g, ""))} inputMode="numeric" dir="ltr" placeholder="1031" className={big} />
        </Field>
        <Button type="submit" className="h-14 rounded-2xl text-lg font-bold" disabled={pending || phone.trim().length < 8 || order.length === 0}>
          {t("client.space.show")}
        </Button>
      </form>
      {shop.phone ? (
        <div className="grid gap-3">
          <p className="px-1 text-base">{t("client.space.noTicket")}</p>
          <ShopContact shop={shop} waText={t("client.waText")} />
        </div>
      ) : null}
    </Screen>
  );
}

function Pickup({ today, shop, services, garments, screen }: Omit<Props, "shop"> & { shop: Shop; screen: ReturnType<typeof useScreen> }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const days = pickupDays(today);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [day, setDay] = useState(days[1]);
  const [slot, setSlot] = useState<Slot>("morning");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [sent, setSent] = useState(false);

  const step = screen.step;
  const next = () => screen.open(`go=pickup&step=${step + 1}`);
  const okWho = name.trim().length >= 2 && phone.trim().length >= 8;
  const okWhere = address.trim().length >= 5;
  const lines = basketLines(qty);
  const count = lines.reduce((a, l) => a + l.qty, 0);
  const prices = Object.fromEntries(garments.map((g) => [g.id, g.prices]));
  const estimateM = basketEstimate(lines, prices);

  if (sent) {
    return (
      <section className="pop grid gap-4 rounded-3xl bg-good-soft p-6 text-center text-good ring-1 ring-good/30">
        <CheckCircle2 className="mx-auto size-14" aria-hidden />
        <p className="text-2xl font-bold">{t("client.pickup.thanks")}</p>
        <p className="text-base">{t("client.pickup.thanksHint")}</p>
        <Button variant="outline" className="mx-auto h-12 rounded-2xl bg-card px-5 text-base text-foreground" onClick={screen.toStart}>
          {t("client.start")}
        </Button>
      </section>
    );
  }

  const continueBtn = (ok: boolean) => (
    <Button className="h-14 rounded-2xl text-lg font-bold" disabled={!ok} onClick={next}>
      {t("portal.pickup.next")} <ArrowRight className="size-5 rtl:rotate-180" />
    </Button>
  );

  if (step === 1)
    return (
      <Screen title={t("client.pickup.who")} hint={t("client.pickup.whoHint")} step={1} back={screen.back}>
        <Field label={t("client.pickup.name")}>
          <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={100} className={big} />
        </Field>
        <Field label={t("client.phone")}>
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" dir="ltr" placeholder="20 000 001" className={big} />
        </Field>
        {continueBtn(okWho)}
      </Screen>
    );

  if (step === 2)
    return (
      <Screen title={t("client.pickup.where")} hint={t("client.pickup.whereHint")} step={2} back={screen.back}>
        <Field label={t("portal.pickup.address")}>
          <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder={t("portal.pickup.addressPh")} autoComplete="street-address" maxLength={200} className={big} />
        </Field>
        <Field label={t("portal.pickup.note")}>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("portal.pickup.notePh")} maxLength={200} className="min-h-24 rounded-2xl text-base font-normal" />
        </Field>
        {continueBtn(okWhere)}
      </Screen>
    );

  if (step === 3)
    return (
      <Screen title={t("client.pickup.when")} step={3} back={screen.back}>
        <div className="grid gap-4 rounded-3xl border border-border/70 bg-card p-4 shadow-card">
          <PickupWhen days={days} day={day} onDay={setDay} slot={slot} onSlot={setSlot} />
        </div>
        {continueBtn(true)}
      </Screen>
    );

  if (step === 4)
    return (
      <Screen title={t("client.pickup.what")} hint={t("client.pickup.whatHint")} step={4} back={screen.back}>
        {garments.length > 0 ? <ClothesPicker services={services} garments={garments} qty={qty} setQty={setQty} /> : null}
        {/* Room so the last cards can scroll above the bar. */}
        <div aria-hidden className="h-20" />
        <div className="fixed inset-x-0 bottom-4 z-30 px-4">
          <div className="mx-auto grid max-w-md gap-1 rounded-2xl border border-border/70 bg-card/95 p-2 shadow-lg backdrop-blur-lg">
            {count > 0 ? (
              <p className="px-2 pt-1 text-sm text-muted-foreground">{t("portal.pickup.estimate", { amount: fromMillimes(estimateM) })}</p>
            ) : null}
            <Button className="h-14 rounded-xl text-base font-bold" variant={count > 0 ? "default" : "outline"} onClick={next}>
              {count > 0 ? t("client.pickup.continueWith", { count }) : t("client.pickup.skip")} <ArrowRight className="size-5 rtl:rotate-180" />
            </Button>
          </div>
        </div>
      </Screen>
    );

  const gName = (id: string) => garments.find((g) => g.id === id)?.name ?? "";
  const sName = (id: string) => services.find((s) => s.id === id)?.name ?? "";
  const send = () =>
    start(async () => {
      const res = await askPickupPublic({ items: lines, name, phone, address, date: day, slot, note });
      if (!res.ok) return void toast.error(t(`errors.${res.error}`));
      // A new customer lands on their own page; a known phone just gets the thank-you.
      if (res.data.url) router.push(res.data.url);
      else setSent(true);
    });
  const row = (Icon: typeof Truck, goStep: number, body: React.ReactNode) => (
    <li className="flex items-start gap-3 py-3">
      <Icon className="mt-0.5 size-6 shrink-0 text-foam-ink" aria-hidden />
      <div className="min-w-0 flex-1 text-base">{body}</div>
      <Button variant="ghost" className="h-10 shrink-0 px-3 text-primary" onClick={() => screen.goBy(goStep - STEPS)}>
        {t("client.pickup.change")}
      </Button>
    </li>
  );

  return (
    <Screen title={t("client.pickup.check")} hint={t("client.pickup.checkHint")} step={5} back={screen.back}>
      <ul className="rise divide-y rounded-3xl border border-border/70 bg-card px-4 shadow-card">
        {row(
          UserRound,
          1,
          <>
            <p className="font-semibold">
              <bdi>{name}</bdi>
            </p>
            <p className="text-muted-foreground">
              <bdi dir="ltr">{phone}</bdi>
            </p>
          </>,
        )}
        {row(
          MapPin,
          2,
          <>
            <p className="font-semibold">
              <bdi>{address}</bdi>
            </p>
            {note ? (
              <p className="text-sm text-muted-foreground">
                <bdi>{note}</bdi>
              </p>
            ) : null}
          </>,
        )}
        {row(
          CalendarClock,
          3,
          <p className="font-semibold">
            {fmtDate(day, locale)} · {t(`portal.pickup.slot.${slot}`)}
          </p>,
        )}
        {row(
          Shirt,
          4,
          count > 0 ? (
            <ul className="grid gap-1">
              {lines.map((l) => (
                <li key={`${l.garmentTypeId}:${l.serviceId}`} className="flex gap-2">
                  <span className="font-semibold tnum">{l.qty}×</span>
                  <span className="min-w-0 flex-1">
                    {gName(l.garmentTypeId)} <span className="text-sm text-muted-foreground">· {sName(l.serviceId)}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">{t("client.pickup.noList")}</p>
          ),
        )}
      </ul>

      <section className="rise grid gap-2 rounded-3xl bg-foam-soft/70 p-4 text-base ring-1 ring-border/60">
        {count > 0 ? (
          <p className="flex justify-between">
            <span>{t("portal.pickup.clothes")}</span>
            <span>
              <bdi dir="ltr">~{fromMillimes(estimateM)}</bdi> {t("common.currency")}
            </span>
          </p>
        ) : null}
        <p className="flex justify-between">
          <span>{t("portal.pickup.fee")}</span>
          {shop.feeM > 0 ? (
            <span className="font-semibold">
              <bdi dir="ltr">{fromMillimes(shop.feeM)}</bdi> {t("common.currency")}
            </span>
          ) : (
            <span className="font-semibold text-good">{t("portal.pickup.free")}</span>
          )}
        </p>
        {count > 0 ? <p className="text-sm text-muted-foreground">{t("portal.pickup.estimateHint")}</p> : null}
      </section>

      <Button className="h-16 rounded-2xl text-lg font-bold" disabled={pending || !okWho || !okWhere} onClick={send}>
        <Truck className="size-6" /> {t("client.pickup.send")}
      </Button>
    </Screen>
  );
}

function Prices({ services, garments }: Pick<Props, "services" | "garments">) {
  const t = useTranslations();
  const offered = services.filter((s) => garments.some((g) => g.prices[s.id] !== undefined));
  const [service, setService] = useState(offered[0]?.id ?? "");
  return (
    <section className="rise grid gap-3 rounded-3xl border border-border/70 bg-card p-5 shadow-card">
      <div role="tablist" aria-label={t("portal.pickup.service")} className="nav-scroll -mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
        {offered.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={service === s.id}
            onClick={() => setService(s.id)}
            className={cn(
              "min-h-11 shrink-0 rounded-full border px-4 text-base font-semibold transition-colors",
              service === s.id ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/60",
            )}
          >
            {s.name}
          </button>
        ))}
      </div>
      <ul className="divide-y text-base">
        {garments
          .filter((g) => g.prices[service] !== undefined)
          .map((g) => (
            <li key={g.id} className="flex items-center gap-3 py-3">
              <GarmentIcon name={g.icon} className="size-7 shrink-0 text-foam-ink" />
              <span className="min-w-0 flex-1 truncate">{g.name}</span>
              <span className="font-bold">
                <bdi dir="ltr" className="tnum">
                  {fromMillimes(g.prices[service])}
                </bdi>{" "}
                <span className="text-sm font-normal text-muted-foreground">{t("common.currency")}</span>
              </span>
            </li>
          ))}
      </ul>
    </section>
  );
}

"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts";
import {
  AlertTriangle,
  Banknote,
  Boxes,
  CalendarCheck,
  Clock,
  Hourglass,
  PackageCheck,
  PackageOpen,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  WashingMachine,
  Wind,
  Flame,
  Droplets,
  Plus,
} from "lucide-react";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Chip } from "@/components/chip";
import { Callout, EmptyState, Ltr, Pill, Section, statusTone } from "@/components/bits";
import { Stat } from "@/components/stat";
import { Donut, Ring } from "@/components/circle-stats";
import { Bubbles } from "@/components/motion/bubbles";
import { Porthole } from "@/components/motion/porthole";
import { GarmentIcon } from "@/components/garment-icon";
import { WhatsAppLink } from "@/components/order-actions";
import { fmtDateTime } from "@/lib/format";
import { localDateKey } from "@/lib/rules";
import { cn } from "@/lib/utils";

type Data = {
  range: { start: string; end: string };
  kpis: {
    activeOrders: number;
    activeGarments: number;
    lateOrders: number;
    lateNumbers: number[];
    readyOrders: number;
    readyGarments: number;
    uncollected7: number;
    uncollected7Unpaid: string;
    todayRevenue: string;
    todayCash: string;
    todayCard: string;
  };
  overview: {
    ordersReceived: number;
    ordersToday: number;
    ordersCollected: number;
    billed: string;
    unpaid: string;
    garmentsReceived: number;
    garmentsHanded: number;
    garmentsInShop: number;
    customers: number;
    garmentTypes: number;
  };
  previous: {
    ordersReceived: number;
    ordersCollected: number;
    billed: string;
    collected: string;
    garmentsReceived: number;
    garmentsHanded: number;
  };
  daily: { orders: number; ordersOut: number; billed: number; collected: number; received: number; handed: number }[];
  stock: {
    rows: { id: string; name: string; icon: string; received: number; handed: number; inShop: number }[];
    totals: { received: number; handed: number; inShop: number; waiting: number; processing: number; onHold: number; ready: number };
  };
  services: { code: string; name: string; count: number }[];
  workshops: { name: string; count: number }[];
  paymentsByMethod: Record<"CASH" | "CARD" | "TRANSFER" | "CHEQUE", string>;
  lowSupplies: { name: string; quantity: string; unit: string }[];
  stages: { stage: string; count: number }[];
  revenueByDay: { date: string; cash: number; card: number }[];
  garmentsByDay: { date: string; received: number; handed: number }[];
  topGarments: { name: string; count: number }[];
  topCustomers: { name: string; amount: number }[];
  recentOrders: {
    id: string;
    orderNumber: number;
    customer: string;
    status: string;
    at: string;
    garments: number;
    total: string;
    balance: string;
  }[];
  period: { revenue: string; expenses: string; profit: string; byCategory: { name: string; amount: string }[] };
  uncollected: {
    id: string;
    orderNumber: number;
    customer: string;
    rackSlot: string | null;
    days: number;
    balance: string;
    whatsapp: string;
    template: "ready" | "reminder";
  }[];
  employees: {
    id: string;
    name: string;
    role: string;
    active: boolean;
    registered: number;
    collections: number;
    moves: number;
    issues: number;
    undos: number;
    discounts: number;
  }[];
  openIssues: { id: string; type: string; note: string; code: string; orderId: string; by: string; at: string }[];
  turnaround: { service: string; orders: number; avgHours: number }[];
  heatmap: number[][];
  goal: { target: string; done: string } | null;
  drum: { dueToday: number; capacity: number; processing: number };
};

const PERIODS = ["today", "7d", "30d", "custom"] as const;
/** Morning / afternoon / evening on the shop clock (UTC+1), so server and browser agree. */
const dayPart = () => {
  const h = (new Date().getUTCHours() + 1) % 24;
  return h >= 5 && h < 12 ? "morning" : h >= 12 && h < 18 ? "afternoon" : "evening";
};
// Plain dd/mm: Intl output carries bidi marks that scramble inside the LTR chart.
const dayLabel = (date: string) => `${date.slice(8)}/${date.slice(5, 7)}`;
const SERVICE_ICON: Record<string, typeof Sparkles> = { WASH_IRON: Flame, DRY_CLEAN: Sparkles, IRON_ONLY: Wind, WASH_FOLD: Droplets };
// Two-category charts use the validated blue/orange pair; status donuts use the status colours.
const PAIR = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)"];

export function Dashboard({ canResolve, name, shop }: { canResolve: boolean; name: string; shop: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>("7d");
  const todayKey = localDateKey(new Date());
  const [from, setFrom] = useState(() => localDateKey(new Date(Date.now() - 13 * 86_400_000)));
  const [to, setTo] = useState(todayKey);
  const qs = period === "custom" ? `period=custom&from=${from}&to=${to}` : `period=${period}`;

  const { data, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ["dashboard", qs],
    queryFn: async () => {
      const r = await fetch(`/api/dashboard?${qs}`);
      if (!r.ok) throw new Error("load failed");
      return (await r.json()) as Data;
    },
    refetchInterval: 20_000,
  });

  const currency = t("common.currency");
  const vs = t(`dashboard.vs.${period}`);
  // The hero drum is live: water = pieces due today against the daily limit, speed = pieces being washed now.
  const drum = data?.drum;

  return (
    <div className="grid gap-6">
      {/* Hero: greeting, the two jobs people open the app for, today at a glance, and the live drum. */}
      <section className="rise relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-(--hero-from) to-(--hero-to) px-5 py-6 text-white shadow-card sm:px-8 sm:py-7">
        <Bubbles count={10} rise={180} tint="#ffffff" />
        {/* the door of a machine, very faint, behind the drum */}
        <span aria-hidden className="pointer-events-none absolute -end-24 -top-28 -z-10 size-96 rounded-full border-[36px] border-white/[0.06]" />
        <span aria-hidden className="pointer-events-none absolute -end-6 -top-10 -z-10 size-56 rounded-full border-[18px] border-white/[0.05]" />
        <div className="relative grid items-center gap-6 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-xs font-semibold tracking-wide opacity-85">
              <span className="relative flex size-2" aria-hidden>
                <span className="absolute inset-0 animate-ping rounded-full bg-emerald-300 opacity-70" />
                <span className="relative size-2 rounded-full bg-emerald-300" />
              </span>
              {shop} · {t("dashboard.hero.live")}
            </p>
            <h1 className="mt-2 text-2xl font-bold text-balance sm:text-[2rem] sm:leading-tight" suppressHydrationWarning>
              {t(`dashboard.greet.${dayPart()}`, { name })}
            </h1>
            <p className="mt-1 text-sm opacity-80">{t("dashboard.welcomeSub", { shop })}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link
                href="/reception"
                className="lift inline-flex h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-(--hero-from) shadow-md"
              >
                <Plus className="size-4" aria-hidden /> {t("nav.reception")}
              </Link>
              <Link
                href="/collect"
                className="lift inline-flex h-11 items-center gap-2 rounded-xl bg-white/12 px-4 text-sm font-semibold ring-1 ring-white/25 backdrop-blur hover:bg-white/20"
              >
                <PackageCheck className="size-4" aria-hidden /> {t("nav.collect")}
              </Link>
            </div>
          </div>
          <div className="hidden flex-col items-center gap-2 sm:flex">
            <div className="size-32 rounded-full bg-card p-1.5 shadow-xl ring-8 ring-white/10">
              <Porthole
                level={drum?.capacity ? drum.dueToday / drum.capacity : 0.45}
                spin={drum ? Math.max(1.6, 8 - drum.processing * 0.2) : undefined}
                fast={isFetching}
              />
            </div>
            {drum ? (
              <p className="rounded-full bg-black/20 px-3 py-1 text-xs font-semibold backdrop-blur">
                {drum.capacity ? t("dashboard.drumCap", { count: drum.dueToday, capacity: drum.capacity }) : t("dashboard.drumDue", { count: drum.dueToday })}
              </p>
            ) : null}
          </div>
        </div>
      </section>
      <div className="-mt-2 flex flex-wrap items-end gap-4">
        <div className="ms-auto flex flex-wrap items-end gap-2" role="group" aria-label={t("dashboard.period")}>
          {PERIODS.map((p) => (
            <Chip key={p} pressed={period === p} onClick={() => setPeriod(p)}>
              {t(`dashboard.periods.${p}`)}
            </Chip>
          ))}
          <Button variant="outline" className="h-11" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={cn(isFetching && "animate-spin")} /> {t("dashboard.refresh")}
          </Button>
        </div>
        {period === "custom" ? (
          <div className="flex w-full flex-wrap items-end justify-end gap-2">
            <div className="grid gap-1">
              <Label htmlFor="from" className="text-xs">{t("dashboard.from")}</Label>
              <Input id="from" type="date" dir="ltr" className="h-11" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="to" className="text-xs">{t("dashboard.to")}</Label>
              <Input id="to" type="date" dir="ltr" className="h-11" value={to} min={from} max={todayKey} onChange={(e) => setTo(e.target.value)} />
            </div>
          </div>
        ) : null}
      </div>

      {isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-32 rounded-2xl"/>
          ))}
        </div>
      ) : isError ? (
        <EmptyState title={t("errors.server_error")} />
      ) : (
        <>
          {data.lowSupplies.length ? (
            <Callout tone="warn" className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <AlertTriangle className="size-4 shrink-0" aria-hidden />
              <span className="me-auto">
                {t("dashboard.lowSupplies")}{" "}
                {data.lowSupplies.map((s) => `${s.name} (${s.quantity} ${s.unit})`).join(" · ")}
              </span>
              <Link href="/supplies" className="font-semibold underline underline-offset-4">
                {t("nav.supplies")}
              </Link>
            </Callout>
          ) : null}

          {/* Headline cards */}
          <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat
              accent={1}
              icon={Banknote}
              label={t("dashboard.stat.collected")}
              value={data.period.revenue}
              unit={currency}
              delta={{ now: Number(data.period.revenue), before: Number(data.previous.collected), label: vs }}
            />
            <Stat
              accent={3}
              icon={ShoppingBag}
              label={t("dashboard.stat.ordersReceived")}
              value={data.overview.ordersReceived}
              delta={{ now: data.overview.ordersReceived, before: data.previous.ordersReceived, label: vs }}
            />
            <Stat
              accent={2}
              icon={Hourglass}
              label={t("dashboard.kpi.active")}
              value={data.kpis.activeOrders}
              href="/workshop"
              fill={{ level: data.kpis.activeGarments / Math.max(1, data.stock.totals.inShop) }}
              badge={
                data.kpis.lateOrders > 0
                  ? { tone: "bad", icon: AlertTriangle, text: t("dashboard.badge.late", { count: data.kpis.lateOrders }) }
                  : undefined
              }
              note={t("dashboard.kpi.garments", { count: data.kpis.activeGarments })}
            />
            <Stat
              accent={5}
              icon={PackageCheck}
              label={t("dashboard.kpi.ready")}
              value={data.kpis.readyOrders}
              href="/collect"
              fill={{ level: data.kpis.readyGarments / Math.max(1, data.stock.totals.inShop), tone: "good" }}
              badge={
                data.kpis.uncollected7 > 0
                  ? { tone: "warn", icon: Clock, text: t("dashboard.badge.waiting7", { count: data.kpis.uncollected7 }) }
                  : undefined
              }
              note={t("dashboard.kpi.garments", { count: data.kpis.readyGarments })}
            />
          </div>

          {/* Compact cards with trend lines */}
          <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat icon={CalendarCheck} label={t("dashboard.stat.ordersToday")} value={data.overview.ordersToday} note={`${t("dashboard.kpi.todayRevenue")}: ${data.kpis.todayRevenue}`} />
            <Stat
              icon={PackageOpen}
              label={t("dashboard.stat.ordersCollected")}
              value={data.overview.ordersCollected}
              delta={{ now: data.overview.ordersCollected, before: data.previous.ordersCollected, label: vs }}
              spark={data.daily.map((d) => d.ordersOut)}
            />
            <Stat
              icon={ShoppingBag}
              label={t("dashboard.stat.garmentsReceived")}
              value={data.overview.garmentsReceived}
              href={`/stock?${qs}`}
              delta={{ now: data.overview.garmentsReceived, before: data.previous.garmentsReceived, label: vs }}
              spark={data.daily.map((d) => d.received)}
            />
            <Stat
              icon={WashingMachine}
              label={t("dashboard.stat.garmentsInShop")}
              value={data.overview.garmentsInShop}
              href={`/stock?${qs}`}
              badge={
                data.stock.totals.onHold > 0
                  ? { tone: "bad", icon: AlertTriangle, text: t("dashboard.badge.onHold", { count: data.stock.totals.onHold }) }
                  : undefined
              }
            />
          </div>

          {/* The curve + garments donut */}
          <div className="stagger grid gap-4 lg:grid-cols-3">
            <RevenueCurve data={data} currency={currency} vs={vs} className="lg:col-span-2" />
            <Section
              title={t("dashboard.inShopDonut")}
              actions={
                <Link href={`/stock?${qs}`} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
                  {t("dashboard.openStock")}
                </Link>
              }
            >
              <Donut
                center={data.stock.totals.inShop}
                centerLabel={t("dashboard.pieces")}
                parts={[
                  { key: "waiting", label: t("stock.cols.waiting"), value: data.stock.totals.waiting, color: "var(--muted-foreground)" },
                  { key: "processing", label: t("stock.cols.processing"), value: data.stock.totals.processing, color: "var(--info)" },
                  { key: "onHold", label: t("stock.cols.onHold"), value: data.stock.totals.onHold, color: "var(--bad)" },
                  { key: "ready", label: t("stock.cols.ready"), value: data.stock.totals.ready, color: "var(--good)" },
                ]}
              />
            </Section>
          </div>

          {/* When customers come in, and the month's target */}
          <div className="stagger grid gap-4 lg:grid-cols-3">
            <Section title={t("dashboard.heatmap")} className={data.goal ? "lg:col-span-2" : "lg:col-span-3"}>
              <Heatmap grid={data.heatmap} />
            </Section>
            {data.goal ? (
              <Section title={t("dashboard.goal")}>
                <div className="grid gap-3">
                  <Ring value={Number(data.goal.done) / Number(data.goal.target)} label={t("dashboard.goalOf")} />
                  <p className="text-center text-sm text-muted-foreground">
                    <Ltr className="font-semibold text-foreground">{data.goal.done}</Ltr> / <Ltr>{data.goal.target}</Ltr> {currency}
                  </p>
                </div>
              </Section>
            ) : null}
          </div>

          {/* Recent orders + popular services */}
          <div className="stagger grid gap-4 lg:grid-cols-3">
            <Section title={t("dashboard.recentOrders")} className="lg:col-span-2">
              <RecentOrders data={data} />
            </Section>
            <Section title={t("dashboard.popularServices")}>
              <PopularServices services={data.services} />
            </Section>
          </div>

          {/* Circle stats */}
          <div className="stagger grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Section title={t("dashboard.payments")}>
              <Donut
                center={data.period.revenue}
                centerLabel={currency}
                format={(v) => v.toFixed(3)}
                // At most 3 slices: only the first 3 palette slots stay distinguishable on every pair (validated).
                // Transfers and cheques (invoice payments) share one slice, shown only when used.
                parts={[
                  { key: "cash", label: t("payment.CASH"), value: Number(data.paymentsByMethod.CASH), color: PAIR[0] },
                  { key: "card", label: t("payment.CARD"), value: Number(data.paymentsByMethod.CARD), color: PAIR[1] },
                  ...(Number(data.paymentsByMethod.TRANSFER) + Number(data.paymentsByMethod.CHEQUE) > 0
                    ? [{ key: "bank", label: t("dashboard.transferCheque"), value: Number(data.paymentsByMethod.TRANSFER) + Number(data.paymentsByMethod.CHEQUE), color: PAIR[2] }]
                    : []),
                ]}
              />
            </Section>
            <Section title={t("dashboard.workshopLoad")}>
              <Donut
                center={data.overview.garmentsInShop}
                centerLabel={t("dashboard.pieces")}
                // shortcut: a 4th workshop would reuse a colour; fold extras into "Other" if a shop ever has more than 3.
                parts={data.workshops.map((w, i) => ({ key: `w${i}`, label: w.name, value: w.count, color: PAIR[i % PAIR.length] }))}
              />
            </Section>
            <Section title={t("dashboard.collectionRate")}>
              <div className="grid gap-3">
                <Ring value={Number(data.overview.billed) ? Number(data.period.revenue) / Number(data.overview.billed) : 0} label={t("dashboard.ofBilled")} />
                <p className="text-center text-sm text-muted-foreground">
                  {t("dashboard.stat.unpaid")}: <Ltr className="font-semibold text-foreground">{data.overview.unpaid}</Ltr> {currency}
                </p>
              </div>
            </Section>
            <Section title={t("dashboard.summary")}>
              <dl className="grid gap-3 text-sm">
                {[
                  [t("dashboard.stat.billed"), data.overview.billed],
                  [t("dashboard.stat.collected"), data.period.revenue],
                  [t("dashboard.expenses"), data.period.expenses],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-2 border-b pb-2">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="font-semibold">
                      <Ltr>{v}</Ltr>
                    </dd>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-2">
                  <dt className="font-semibold">{t("dashboard.profit")}</dt>
                  <dd className={cn("text-lg font-bold", Number(data.period.profit) < 0 ? "text-bad" : "text-good")}>
                    <Ltr>{data.period.profit}</Ltr> <span className="text-xs font-medium text-muted-foreground">{currency}</span>
                  </dd>
                </div>
              </dl>
              {data.period.byCategory.length ? (
                <ul className="mt-3 flex flex-wrap gap-1.5 text-xs" aria-label={t("dashboard.expenses")}>
                  {data.period.byCategory.map((c) => (
                    <li key={c.name} className="rounded-full bg-muted px-2.5 py-1 text-muted-foreground">
                      {c.name} <Ltr className="font-semibold text-foreground">{c.amount}</Ltr>
                    </li>
                  ))}
                </ul>
              ) : null}
            </Section>
          </div>

          <div className="stagger grid gap-4 lg:grid-cols-3">
            <TrendChart data={data} />
            <TopBars title={t("dashboard.topGarments")} rows={data.topGarments.map((g) => ({ name: g.name, value: g.count }))} seriesLabel={t("dashboard.garments")} />
            <TopBars
              title={t("dashboard.topCustomers")}
              rows={data.topCustomers.map((c) => ({ name: c.name, value: c.amount }))}
              seriesLabel={t("dashboard.stat.billed")}
              decimals
            />
          </div>

          <div className="stagger grid gap-4 lg:grid-cols-2">
            <Section
              title={t("dashboard.stockTitle")}
              actions={
                <Button asChild variant="outline" className="h-11">
                  <Link href={`/stock?${qs}`}>
                    <Boxes /> {t("dashboard.openStock")}
                  </Link>
                </Button>
              }
            >
              {data.stock.rows.length === 0 ? (
                <EmptyState title={t("dashboard.noData")} />
              ) : (
                <ScrollTable>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("stock.cols.type")}</TableHead>
                      <TableHead className="text-end">{t("stock.cols.received")}</TableHead>
                      <TableHead className="text-end">{t("stock.cols.handed")}</TableHead>
                      <TableHead className="text-end">{t("stock.cols.inShop")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.stock.rows.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell>
                          <span className="flex items-center gap-2 font-medium">
                            <GarmentIcon name={r.icon} className="size-5 text-primary" /> {r.name}
                          </span>
                        </TableCell>
                        <TableCell className="text-end tnum">{r.received}</TableCell>
                        <TableCell className="text-end tnum">{r.handed}</TableCell>
                        <TableCell className="text-end">
                          <span className="inline-block min-w-10 rounded-md bg-warn-soft px-2 py-0.5 text-center font-semibold text-warn tnum">{r.inShop}</span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </ScrollTable>
              )}
            </Section>

            <Section title={t("dashboard.uncollected")}>
              {data.uncollected.length === 0 ? (
                <EmptyState title={t("collect.noneReady")} />
              ) : (
                <ScrollTable>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("dashboard.cols.order")}</TableHead>
                      <TableHead>{t("dashboard.cols.customer")}</TableHead>
                      <TableHead>{t("collect.rack")}</TableHead>
                      <TableHead>{t("dashboard.cols.waiting")}</TableHead>
                      <TableHead className="text-end">{t("ticket.balance")}</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.uncollected.map((o) => (
                      <TableRow key={o.id}>
                        <TableCell>
                          <Link href={`/orders/${o.id}`} className="font-semibold text-primary underline-offset-4 hover:underline">
                            <Ltr>{o.orderNumber}</Ltr>
                          </Link>
                        </TableCell>
                        <TableCell>
                          <bdi>{o.customer}</bdi>
                        </TableCell>
                        <TableCell>
                          <Ltr>{o.rackSlot ?? "—"}</Ltr>
                        </TableCell>
                        <TableCell>
                          {t("dashboard.days", { count: o.days })} {o.days >= 7 ? <Pill tone="bad">7+</Pill> : null}
                        </TableCell>
                        <TableCell className="text-end">
                          <Ltr>{o.balance}</Ltr>
                        </TableCell>
                        <TableCell className="text-end">
                          <WhatsAppLink href={o.whatsapp} orderId={o.id} template={o.template} label={t("dashboard.remind")} className="min-h-9 px-3" />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </ScrollTable>
              )}
            </Section>
          </div>

          <div className="stagger grid gap-4 lg:grid-cols-3">
            <StageChart data={data} />
            <Section title={t("dashboard.openIssues")}>
              {data.openIssues.length === 0 ? (
                <EmptyState title={t("dashboard.noIssues")} />
              ) : (
                <ul className="grid gap-2">
                  {data.openIssues.map((i) => (
                    <li key={i.id}>
                      <Link href={`/workshop/${i.orderId}`} className="flex min-h-12 flex-wrap items-center gap-2 rounded-xl border px-3 py-2 hover:border-primary">
                        <AlertTriangle className="size-4 text-bad" />
                        <Ltr className="font-bold">{i.code}</Ltr>
                        <Pill tone="bad">{t(`issues.${i.type}`)}</Pill>
                        <span className="me-auto text-sm">{i.note}</span>
                        <span className="text-xs text-muted-foreground">
                          {i.by} · {fmtDateTime(i.at, locale)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {data.openIssues.length && canResolve ? <p className="mt-2 text-sm text-muted-foreground">{t("dashboard.resolveHint")}</p> : null}
            </Section>
            <Section title={t("dashboard.turnaround")}>
              {data.turnaround.length === 0 ? (
                <EmptyState title={t("dashboard.noData")} />
              ) : (
                <ScrollTable>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("dashboard.cols.service")}</TableHead>
                      <TableHead className="text-end">{t("dashboard.cols.orders")}</TableHead>
                      <TableHead className="text-end">{t("dashboard.cols.avg")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.turnaround.map((r) => (
                      <TableRow key={r.service}>
                        <TableCell>{r.service}</TableCell>
                        <TableCell className="text-end"><Ltr>{r.orders}</Ltr></TableCell>
                        <TableCell className="text-end">{t("dashboard.hours", { n: r.avgHours })}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </ScrollTable>
              )}
            </Section>
          </div>

          <Section title={t("dashboard.employees")}>
            <ScrollTable>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("dashboard.cols.employee")}</TableHead>
                  <TableHead className="text-end">{t("dashboard.cols.registered")}</TableHead>
                  <TableHead className="text-end">{t("dashboard.cols.collections")}</TableHead>
                  <TableHead className="text-end">{t("dashboard.cols.moves")}</TableHead>
                  <TableHead className="text-end">{t("dashboard.cols.issues")}</TableHead>
                  <TableHead className="text-end">{t("dashboard.cols.undos")}</TableHead>
                  <TableHead className="text-end">{t("dashboard.cols.discounts")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.employees.map((e) => (
                  <TableRow key={e.id} className={e.active ? "" : "text-muted-foreground"}>
                    <TableCell>
                      {e.name} <span className="text-xs text-muted-foreground">({t(`roles.${e.role}`)})</span>
                    </TableCell>
                    {[e.registered, e.collections, e.moves, e.issues, e.undos, e.discounts].map((v, i) => (
                      <TableCell key={i} className="text-end tnum">
                        {v}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </ScrollTable>
          </Section>
        </>
      )}
    </div>
  );
}

function ScrollTable({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <Table>{children}</Table>
    </div>
  );
}

/** The curve: money collected per day (filled) against amounts billed (dashed), with the period total on top. */
function RevenueCurve({ data, currency, vs, className }: { data: Data; currency: string; vs: string; className?: string }) {
  const t = useTranslations();
  const gid = useId().replace(/:/g, "");
  const rows = data.revenueByDay.map((d, i) => ({
    date: d.date,
    label: dayLabel(d.date),
    collected: Math.round((d.cash + d.card) * 1000) / 1000,
    billed: data.daily[i]?.billed ?? 0,
    cash: d.cash,
    card: d.card,
  }));
  const config = {
    collected: { label: t("dashboard.stat.collected"), color: "var(--chart-1)" },
    billed: { label: t("dashboard.stat.billed"), color: "var(--chart-2)" },
  } satisfies ChartConfig;
  const now = Number(data.period.revenue);
  const before = Number(data.previous.collected);
  const pct = before ? Math.round(((now - before) / before) * 100) : null;
  return (
    <Section title={t("dashboard.revenueOverview")} className={className}>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p className="text-3xl font-semibold tracking-tight">
          <Ltr>{data.period.revenue}</Ltr> <span className="text-sm font-medium text-muted-foreground">{currency}</span>
        </p>
        {pct !== null ? (
          <span className={cn("rounded-md px-1.5 py-0.5 text-xs font-semibold", pct >= 0 ? "bg-good-soft text-good" : "bg-bad-soft text-bad")}>
            <Ltr>{`${pct > 0 ? "+" : ""}${pct}%`}</Ltr>
          </span>
        ) : null}
        <span className="text-xs text-muted-foreground">{vs}</span>
      </div>
      <ChartContainer config={config} className="aspect-auto h-72 w-full" dir="ltr">
        <AreaChart data={rows} margin={{ left: 0, right: 8, top: 8 }}>
          <defs>
            <linearGradient id={`fill-${gid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-collected)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--color-collected)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={16} />
          <YAxis tickLine={false} axisLine={false} width={44} />
          <ChartTooltip cursor={{ stroke: "var(--border)" }} content={<ChartTooltipContent indicator="line" />} />
          <ChartLegend content={<ChartLegendContent />} />
          <Area isAnimationActive={false} type="monotone" dataKey="billed" stroke="var(--color-billed)" strokeWidth={2} strokeDasharray="5 4" fill="none" dot={false} />
          <Area
            isAnimationActive={false}
            type="monotone"
            dataKey="collected"
            stroke="var(--color-collected)"
            strokeWidth={2.5}
            fill={`url(#fill-${gid})`}
            dot={false}
            activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--card)" }}
          />
        </AreaChart>
      </ChartContainer>
      <details className="mt-2 text-sm">
        <summary className="min-h-11 cursor-pointer content-center text-muted-foreground">{t("dashboard.asTable")}</summary>
        <ScrollTable>
          <TableHeader>
            <TableRow>
              <TableHead>{t("dashboard.cols.day")}</TableHead>
              <TableHead className="text-end">{t("dashboard.stat.billed")}</TableHead>
              <TableHead className="text-end">{t("payment.CASH")}</TableHead>
              <TableHead className="text-end">{t("payment.CARD")}</TableHead>
              <TableHead className="text-end">{t("dashboard.stat.collected")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.date}>
                <TableCell><Ltr>{r.label}</Ltr></TableCell>
                <TableCell className="text-end"><Ltr>{r.billed.toFixed(3)}</Ltr></TableCell>
                <TableCell className="text-end"><Ltr>{r.cash.toFixed(3)}</Ltr></TableCell>
                <TableCell className="text-end"><Ltr>{r.card.toFixed(3)}</Ltr></TableCell>
                <TableCell className="text-end font-semibold"><Ltr>{r.collected.toFixed(3)}</Ltr></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ScrollTable>
      </details>
    </Section>
  );
}

function RecentOrders({ data }: { data: Data }) {
  const t = useTranslations();
  const locale = useLocale();
  if (data.recentOrders.length === 0) return <EmptyState title={t("dashboard.noData")} />;
  return (
    <ScrollTable>
      <TableHeader>
        <TableRow>
          <TableHead>{t("dashboard.cols.order")}</TableHead>
          <TableHead>{t("dashboard.cols.customer")}</TableHead>
          <TableHead className="text-end">{t("dashboard.garments")}</TableHead>
          <TableHead className="text-end">{t("ticket.total")}</TableHead>
          <TableHead>{t("dashboard.cols.status")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.recentOrders.map((o) => (
          <TableRow key={o.id}>
            <TableCell>
              <Link href={`/orders/${o.id}`} className="font-semibold text-primary underline-offset-4 hover:underline">
                <Ltr>{o.orderNumber}</Ltr>
              </Link>
              <span className="block text-xs text-muted-foreground">{fmtDateTime(o.at, locale)}</span>
            </TableCell>
            <TableCell>
              <bdi>{o.customer}</bdi>
            </TableCell>
            <TableCell className="text-end tnum">{o.garments}</TableCell>
            <TableCell className="text-end">
              <Ltr>{o.total}</Ltr>
              {Number(o.balance) > 0 ? (
                <span className="block text-xs text-bad">
                  {t("ticket.balance")} <Ltr>{o.balance}</Ltr>
                </span>
              ) : null}
            </TableCell>
            <TableCell>
              <Pill tone={statusTone(o.status)}>{t(`status.${o.status}`)}</Pill>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </ScrollTable>
  );
}

/** Pieces per service in the period: icon, name, count, and a thin share bar. */
function PopularServices({ services }: { services: Data["services"] }) {
  const t = useTranslations();
  const total = services.reduce((a, s) => a + s.count, 0);
  if (!total) return <EmptyState title={t("dashboard.noData")} />;
  return (
    <ul className="grid gap-4">
      {services.map((s) => {
        const Icon = SERVICE_ICON[s.code] ?? Sparkles;
        const share = Math.round((s.count / total) * 100);
        return (
          <li key={s.code} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
            <span className="grid size-10 place-items-center rounded-full bg-chart-1/12 text-chart-1">
              <Icon className="size-5" aria-hidden />
            </span>
            <div className="grid gap-1.5">
              <div className="flex items-baseline gap-2 text-sm">
                <span className="me-auto truncate font-medium">{s.name}</span>
                <span className="font-semibold tnum">{s.count}</span>
                <span className="w-9 text-end text-xs text-muted-foreground tnum">{share}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div className="h-full rounded-full bg-chart-1" style={{ width: `${share}%` }} />
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function TrendChart({ data }: { data: Data }) {
  const t = useTranslations();
  const rows = data.garmentsByDay.map((d) => ({ ...d, label: dayLabel(d.date) }));
  const config = {
    received: { label: t("dashboard.stat.garmentsReceived"), color: "var(--chart-1)" },
    handed: { label: t("dashboard.stat.garmentsHanded"), color: "var(--chart-2)" },
  } satisfies ChartConfig;
  return (
    <Section title={t("dashboard.trend")}>
      <ChartContainer config={config} className="aspect-auto h-64 w-full" dir="ltr">
        <BarChart data={rows} margin={{ left: 0, right: 8 }} barGap={2}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={12} />
          <YAxis tickLine={false} axisLine={false} width={32} allowDecimals={false} />
          <ChartTooltip cursor={{ fill: "var(--muted)" }} content={<ChartTooltipContent />} />
          <ChartLegend content={<ChartLegendContent />} />
          <Bar isAnimationActive={false} dataKey="received" fill="var(--color-received)" radius={[4, 4, 0, 0]} />
          <Bar isAnimationActive={false} dataKey="handed" fill="var(--color-handed)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ChartContainer>
      <details className="mt-2 text-sm">
        <summary className="min-h-11 cursor-pointer content-center text-muted-foreground">{t("dashboard.asTable")}</summary>
        <ScrollTable>
          <TableHeader>
            <TableRow>
              <TableHead>{t("dashboard.cols.day")}</TableHead>
              <TableHead className="text-end">{config.received.label}</TableHead>
              <TableHead className="text-end">{config.handed.label}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.date}>
                <TableCell><Ltr>{r.label}</Ltr></TableCell>
                <TableCell className="text-end tnum">{r.received}</TableCell>
                <TableCell className="text-end tnum">{r.handed}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ScrollTable>
      </details>
    </Section>
  );
}

/** Top-5 ranking: one hue, value printed at the end of each bar. */
function TopBars({ title, rows, seriesLabel, decimals }: { title: string; rows: { name: string; value: number }[]; seriesLabel: string; decimals?: boolean }) {
  const t = useTranslations();
  const config = { value: { label: seriesLabel, color: "var(--chart-1)" } } satisfies ChartConfig;
  return (
    <Section title={title}>
      {rows.length === 0 ? (
        <EmptyState title={t("dashboard.noData")} />
      ) : (
        <ChartContainer config={config} className="aspect-auto h-64 w-full" dir="ltr">
          <BarChart data={rows} layout="vertical" margin={{ left: 4, right: 48 }} barCategoryGap={10}>
            <XAxis type="number" hide />
            <YAxis type="category" dataKey="name" width={110} tickLine={false} axisLine={false} />
            <ChartTooltip cursor={{ fill: "var(--muted)" }} content={<ChartTooltipContent hideIndicator />} />
            <Bar isAnimationActive={false} dataKey="value" fill="var(--color-value)" radius={[0, 4, 4, 0]}>
              <LabelList
                dataKey="value"
                position="right"
                className="fill-foreground"
                fontSize={12}
                formatter={(v: unknown) => (decimals ? Number(v).toFixed(3) : String(v))}
              />
            </Bar>
          </BarChart>
        </ChartContainer>
      )}
    </Section>
  );
}

function StageChart({ data }: { data: Data }) {
  const t = useTranslations();
  const rows = data.stages.map((s) => ({ label: t(`stages.${s.stage}`), count: s.count }));
  const config = { count: { label: t("dashboard.garments"), color: "var(--chart-1)" } } satisfies ChartConfig;
  return (
    <Section title={t("dashboard.byStage")}>
      <ChartContainer config={config} className="aspect-auto h-72 w-full" dir="ltr">
        <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 32 }} barCategoryGap={6}>
          <CartesianGrid horizontal={false} strokeDasharray="3 3" />
          <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="label" width={96} tickLine={false} axisLine={false} />
          <ChartTooltip cursor={{ fill: "var(--muted)" }} content={<ChartTooltipContent hideIndicator />} />
          <Bar isAnimationActive={false} dataKey="count" fill="var(--color-count)" radius={[0, 4, 4, 0]}>
            <LabelList dataKey="count" position="right" className="fill-foreground" fontSize={12} />
          </Bar>
        </BarChart>
      </ChartContainer>
      <p className="mt-2 text-sm text-muted-foreground">{t("dashboard.byStageHint")}</p>
    </Section>
  );
}

/**
 * Weekday × hour grid of orders received over the last 8 weeks, one hue getting deeper with volume.
 * Only the hours the shop actually saw orders in are shown. Counts are in each cell's title and for screen readers.
 */
function Heatmap({ grid }: { grid: number[][] }) {
  const t = useTranslations();
  const locale = useLocale();
  const max = Math.max(0, ...grid.flat());
  if (!max) return <EmptyState title={t("dashboard.noData")} />;
  const used = grid[0].map((_, h) => h).filter((h) => grid.some((row) => row[h] > 0));
  const hours = Array.from({ length: used[used.length - 1] - used[0] + 1 }, (_, i) => used[0] + i);
  // 7 Dec 2026 is a Monday: row 0.
  const days = grid.map((_, d) => new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 11, 7 + d))));
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-1 text-xs" dir="ltr">
        <caption className="sr-only">{t("dashboard.heatmapHint")}</caption>
        <thead>
          <tr>
            <th />
            {hours.map((h) => (
              <th key={h} scope="col" className="font-medium text-muted-foreground tnum">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.map((row, d) => (
            <tr key={d}>
              <th scope="row" className="min-w-14 pe-1 text-end font-medium whitespace-nowrap text-muted-foreground">
                {days[d]}
              </th>
              {hours.map((h) => (
                <td
                  key={h}
                  title={`${days[d]} ${h}:00 · ${row[h]}`}
                  className="h-7 min-w-6 rounded-md"
                  style={{ background: row[h] ? `color-mix(in oklab, var(--chart-1) ${Math.round(15 + (row[h] / max) * 85)}%, transparent)` : "var(--muted)" }}
                >
                  <span className="sr-only">{row[h]}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-sm text-muted-foreground">{t("dashboard.heatmapHint")}</p>
    </div>
  );
}

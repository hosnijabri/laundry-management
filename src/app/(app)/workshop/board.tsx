"use client";

import { startTransition, useState, ViewTransition } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, Ltr, Pill, Section } from "@/components/bits";
import { Steam } from "@/components/motion/steam";
import { OrderSearch } from "@/components/order-search";
import { setStation, useStation } from "@/components/station";
import { STATIONS, WORKSHOP_TABS, type WorkshopTab } from "@/lib/rules";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { StageIcon } from "@/components/motion/stage-icon";

type Board = {
  counts: Record<WorkshopTab, number>;
  orders: {
    id: string;
    orderNumber: number;
    customer: string;
    itemCount: number;
    inTab: number;
    atQc: number;
    dueAt: string;
    express: boolean;
    late: boolean;
    rackSlot: string | null;
  }[];
};

export function WorkshopBoard() {
  const t = useTranslations();
  const locale = useLocale();
  const station = useStation();
  const [picked, setPicked] = useState<WorkshopTab | null>(null);
  const tab: WorkshopTab = picked ?? (station !== "ALL" ? (station as WorkshopTab) : "WAITING");

  const { data, isPending, isError } = useQuery({
    queryKey: ["workshop", tab],
    queryFn: async () => {
      const r = await fetch(`/api/workshop?tab=${tab}`);
      if (!r.ok) throw new Error("load failed");
      return (await r.json()) as Board;
    },
    refetchInterval: 15_000,
  });

  return (
    <div className="grid gap-4">
      <Section>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Label htmlFor="station">{t("workshop.station")}</Label>
          <Select
            value={station}
            onValueChange={(v) => {
              setStation(v);
              setPicked(null);
            }}
          >
            <SelectTrigger id="station" className="h-11 min-w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("workshop.allStations")}</SelectItem>
              {STATIONS.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(`stages.${s}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <OrderSearch target="workshop" />
      </Section>

      <Section>
        <div role="tablist" aria-label={t("workshop.stages")} className="-mx-1 overflow-x-auto px-1 pt-1 pb-2">
          {/* The stages sit on a dashed conveyor line, like garments on a rail. */}
          <div className="relative flex w-max min-w-full justify-between gap-1">
            <span aria-hidden className="pointer-events-none absolute inset-x-10 top-[22px] h-0.5 bg-[repeating-linear-gradient(90deg,var(--border)_0_8px,transparent_8px_14px)]" />
            {WORKSHOP_TABS.map((s) => {
              const on = tab === s;
              const hold = s === "ON_HOLD" && (data?.counts.ON_HOLD ?? 0) > 0;
              return (
                <button
                  key={s}
                  role="tab"
                  type="button"
                  aria-selected={on}
                  onClick={() => startTransition(() => setPicked(s))}
                  className="group/stage relative flex min-w-20 shrink-0 flex-col items-center gap-1.5 rounded-2xl px-2 pb-1 text-xs font-medium active:scale-95 transition-transform duration-150"
                >
                  <span
                    className={cn(
                      "relative grid size-11 place-items-center rounded-full border-2 bg-card text-muted-foreground transition-colors group-hover/stage:border-primary/60",
                      on && "border-primary text-primary-foreground",
                      hold && !on && "border-bad/60 text-bad",
                    )}
                  >
                    {on ? (
                      <ViewTransition name="stage-pill" share="pill" default="none">
                        <span aria-hidden className="absolute -inset-0.5 rounded-full bg-primary shadow-md shadow-primary/30" />
                      </ViewTransition>
                    ) : null}
                    <StageIcon stage={s} className={cn("relative size-5 origin-top", on && "animate-[sway_1.8s_ease-in-out_infinite]")} />
                    <span
                      className={cn(
                        "tnum absolute -end-2 -top-1.5 min-w-5 rounded-full border-2 border-card bg-muted px-1 text-center text-[11px] leading-4 font-bold text-foreground",
                        hold && "bg-bad text-white",
                      )}
                    >
                      {data?.counts[s] ?? "·"}
                    </span>
                  </span>
                  <span className={cn("whitespace-nowrap", on ? "font-semibold text-foreground" : "text-muted-foreground", hold && !on && "text-bad")}>
                    {t(`stages.${s}`)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="stagger mt-3 grid gap-2" role="tabpanel" aria-live="polite">
          {isPending ? (
            Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)
          ) : isError ? (
            <EmptyState title={t("errors.server_error")} />
          ) : data.orders.length === 0 ? (
            <EmptyState title={t("workshop.emptyTab")} hint={t("workshop.emptyTabHint")} />
          ) : (
            data.orders.map((o) => (
              <Link
                key={o.id}
                href={`/workshop/${o.id}`}
                className={cn(
                  "rise lift flex min-h-20 items-center gap-4 rounded-xl border bg-card px-4 py-3 hover:border-primary",
                  o.late ? "border-s-[6px] border-s-bad" : o.express ? "border-s-[6px] border-s-warn" : "",
                )}
              >
                <Ltr className="min-w-16 text-2xl font-bold">{o.orderNumber}</Ltr>
                <span className="me-auto min-w-0">
                  <span className="block font-semibold">
                    <bdi>{o.customer}</bdi> · {t("workshop.inTab", { n: o.inTab, total: o.itemCount })}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {tab === "READY" ? (
                      <>
                        {t("collect.rack")} <Ltr>{o.rackSlot ?? "—"}</Ltr>
                      </>
                    ) : (
                      t("workshop.due", { date: fmtDate(o.dueAt, locale) })
                    )}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  {o.late ? (
                    <span className="relative">
                      <Steam />
                      <Pill tone="bad">{t("common.late")}</Pill>
                    </span>
                  ) : null}
                  {o.express ? <Pill tone="warn">{t("common.express")}</Pill> : null}
                </span>
              </Link>
            ))
          )}
        </div>
      </Section>
    </div>
  );
}

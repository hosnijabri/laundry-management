"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, Ltr, Pill, Section } from "@/components/bits";
import { OrderSearch } from "@/components/order-search";
import { setStation, useStation } from "@/components/station";
import { STATIONS, WORKSHOP_TABS, type WorkshopTab } from "@/lib/rules";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";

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
        <div role="tablist" aria-label={t("workshop.stages")} className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-2">
          {WORKSHOP_TABS.map((s) => (
            <button
              key={s}
              role="tab"
              type="button"
              aria-selected={tab === s}
              onClick={() => setPicked(s)}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border bg-card px-4 text-sm font-medium",
                tab === s && "border-primary bg-accent font-semibold text-accent-foreground",
                s === "ON_HOLD" && (data?.counts.ON_HOLD ?? 0) > 0 && tab !== s && "border-bad/50 text-bad",
              )}
            >
              {t(`stages.${s}`)}
              <span className="tnum rounded-full bg-muted px-2 text-xs font-bold text-foreground">{data?.counts[s] ?? "·"}</span>
            </button>
          ))}
        </div>

        <div className="mt-3 grid gap-2" role="tabpanel" aria-live="polite">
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
                  "flex min-h-20 items-center gap-4 rounded-xl border bg-card px-4 py-3 hover:border-primary",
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
                  {o.late ? <Pill tone="bad">{t("common.late")}</Pill> : null}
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

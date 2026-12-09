"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { useTranslations } from "next-intl";
import { Minus, Plus } from "lucide-react";
import { GarmentIcon } from "@/components/garment-icon";
import { fromMillimes } from "@/lib/rules";
import { cn } from "@/lib/utils";

export type PickerGarment = { id: string; name: string; icon: string; prices: Record<string, number> };

/** Service tabs and a grid of garments with − / + counters. `qty` is keyed "garmentId:serviceId". */
export function ClothesPicker({
  services,
  garments,
  qty,
  setQty,
}: {
  services: { id: string; name: string }[];
  garments: PickerGarment[];
  qty: Record<string, number>;
  setQty: Dispatch<SetStateAction<Record<string, number>>>;
}) {
  const t = useTranslations();
  const offered = services.filter((s) => garments.some((g) => g.prices[s.id] !== undefined));
  const [service, setService] = useState(offered[0]?.id ?? "");
  const bump = (key: string, d: number) => setQty((q) => ({ ...q, [key]: Math.max(0, Math.min(50, (q[key] ?? 0) + d)) }));
  return (
    <>
      <div role="tablist" aria-label={t("portal.pickup.service")} className="nav-scroll -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {offered.map((s) => {
          const n = Object.entries(qty)
            .filter(([k]) => k.endsWith(`:${s.id}`))
            .reduce((a, [, v]) => a + v, 0);
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={service === s.id}
              onClick={() => setService(s.id)}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors",
                service === s.id ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/60",
              )}
            >
              {s.name}
              {n > 0 ? (
                <span className={cn("rounded-full px-1.5 text-xs tnum", service === s.id ? "bg-white/25" : "bg-primary text-primary-foreground")}>{n}</span>
              ) : null}
            </button>
          );
        })}
      </div>

      <ul className="grid grid-cols-2 gap-3">
        {garments
          .filter((g) => g.prices[service] !== undefined)
          .map((g) => {
            const key = `${g.id}:${service}`;
            const n = qty[key] ?? 0;
            return (
              <li
                key={key}
                className={cn(
                  "grid gap-2 rounded-3xl border bg-card p-3 shadow-card transition-colors",
                  n > 0 ? "border-primary ring-1 ring-primary/40" : "border-border/70",
                )}
              >
                <button type="button" onClick={() => bump(key, 1)} className="grid justify-items-center gap-1.5 pt-1 text-center" aria-label={t("portal.pickup.more", { name: g.name })}>
                  <span className={cn("grid size-14 place-items-center rounded-2xl", n > 0 ? "bg-primary/10 text-primary" : "bg-foam-soft text-foam-ink")}>
                    <GarmentIcon name={g.icon} className="size-8" />
                  </span>
                  <span className="line-clamp-2 min-h-10 text-sm leading-tight font-semibold">{g.name}</span>
                  <span className="text-xs text-muted-foreground">{t("portal.pickup.from", { price: fromMillimes(g.prices[service]) })}</span>
                </button>
                <div className="flex items-center justify-between rounded-2xl bg-muted/60 p-1">
                  <button
                    type="button"
                    onClick={() => bump(key, -1)}
                    disabled={n === 0}
                    aria-label={t("portal.pickup.less", { name: g.name })}
                    className="grid size-9 place-items-center rounded-xl bg-card shadow-sm disabled:opacity-40"
                  >
                    <Minus className="size-4" aria-hidden />
                  </button>
                  <span className="text-base font-bold tnum" aria-live="polite">
                    {n}
                  </span>
                  <button
                    type="button"
                    onClick={() => bump(key, 1)}
                    aria-label={t("portal.pickup.more", { name: g.name })}
                    className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm"
                  >
                    <Plus className="size-4" aria-hidden />
                  </button>
                </div>
              </li>
            );
          })}
      </ul>
    </>
  );
}

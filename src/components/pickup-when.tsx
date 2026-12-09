"use client";

import { useLocale, useTranslations } from "next-intl";
import { CalendarClock, Clock } from "lucide-react";
import { PICKUP_SLOTS } from "@/lib/schemas";
import { cn } from "@/lib/utils";

export type Slot = (typeof PICKUP_SLOTS)[number];

/** Day chips (Today, Tomorrow, then weekdays) and morning / afternoon / evening, for a pickup. */
export function PickupWhen({
  days,
  day,
  onDay,
  slot,
  onSlot,
}: {
  days: string[];
  day: string;
  onDay: (d: string) => void;
  slot: Slot;
  onSlot: (s: Slot) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const dayLabel = (d: string, i: number) =>
    i === 0
      ? t("portal.pickup.today")
      : i === 1
        ? t("portal.pickup.tomorrow")
        : new Intl.DateTimeFormat(locale === "ar" ? "ar-TN" : locale, {
            weekday: "short",
            timeZone: "UTC",
          }).format(new Date(`${d}T00:00:00Z`));
  const dayNum = (d: string) =>
    new Intl.DateTimeFormat(locale === "ar" ? "ar-TN-u-nu-latn" : locale, {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(new Date(`${d}T00:00:00Z`));
  return (
    <>
      <fieldset className="grid gap-2">
        <legend className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <CalendarClock className="size-4 text-foam-ink" aria-hidden />{" "}
          {t("portal.pickup.day")}
        </legend>
        <div className="nav-scroll -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {days.map((d, i) => (
            <button
              key={d}
              type="button"
              aria-pressed={day === d}
              onClick={() => onDay(d)}
              className={cn(
                "grid min-w-[4.5rem] shrink-0 justify-items-center gap-0.5 rounded-2xl border px-3 py-2 text-sm transition-colors",
                day === d
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-card hover:border-primary/60",
              )}
            >
              <span className="font-semibold">{dayLabel(d, i)}</span>
              <span
                className={cn(
                  "text-xs",
                  day === d ? "opacity-85" : "text-muted-foreground",
                )}
              >
                {dayNum(d)}
              </span>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="grid gap-2">
        <legend className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <Clock className="size-4 text-foam-ink" aria-hidden />{" "}
          {t("portal.pickup.time")}
        </legend>
        <div className="grid grid-cols-3 gap-2">
          {PICKUP_SLOTS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={slot === s}
              onClick={() => onSlot(s)}
              className={cn(
                "min-h-11 rounded-xl border text-sm font-semibold transition-colors",
                slot === s
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-card hover:border-primary/60",
              )}
            >
              {t(`portal.pickup.slot.${s}`)}
            </button>
          ))}
        </div>
      </fieldset>
    </>
  );
}

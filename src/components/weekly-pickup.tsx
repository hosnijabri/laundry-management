"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { CalendarClock, CalendarX } from "lucide-react";
import { saveStandingPickup, stopStandingPickup } from "@/actions/standing";
import { weekdayName } from "@/lib/portal";
import { PICKUP_SLOTS } from "@/lib/schemas";
import { Chip } from "@/components/chip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Slot = (typeof PICKUP_SLOTS)[number];
// Week shown from Monday, as Tunisian calendars do.
const WEEK = [1, 2, 3, 4, 5, 6, 0];

/** Staff set up a pickup that happens every week on the same day, for customers who won't book themselves. */
export function WeeklyPickup({
  customerId,
  address,
  current,
}: {
  customerId: string;
  address: string;
  current: { weekday: number; slot: string; address: string } | null;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const [weekday, setWeekday] = useState(current?.weekday ?? 1);
  const [slot, setSlot] = useState<Slot>((current?.slot as Slot) ?? "morning");
  const [addr, setAddr] = useState(current?.address ?? address);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, done: string) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) return void toast.error(t(`errors.${res.error}`));
      toast.success(t(done));
      setEditing(false);
      router.refresh();
    });

  if (current && !editing) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <CalendarClock className="size-5 text-foam-ink" aria-hidden />
        <p className="font-semibold">
          {t("weekly.active", { day: weekdayName(current.weekday, locale), slot: t(`deliveries.slot.${current.slot}`) })}
          <span className="block text-sm font-normal text-muted-foreground">
            <bdi>{current.address}</bdi>
          </span>
        </p>
        <div className="ms-auto flex gap-2">
          <Button variant="outline" className="h-11" onClick={() => setEditing(true)}>
            {t("common.change")}
          </Button>
          <Button variant="ghost" className="h-11 text-bad" disabled={pending} onClick={() => run(() => stopStandingPickup({ customerId }), "weekly.stopped")}>
            <CalendarX /> {t("weekly.stop")}
          </Button>
        </div>
      </div>
    );
  }

  if (!current && !editing) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted-foreground">{t("weekly.hint")}</p>
        <Button variant="outline" className="h-11" onClick={() => setEditing(true)}>
          <CalendarClock /> {t("weekly.setUp")}
        </Button>
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">{t("weekly.day")}</legend>
        <div className="flex flex-wrap gap-2">
          {WEEK.map((d) => (
            <Chip key={d} pressed={weekday === d} onClick={() => setWeekday(d)}>
              {weekdayName(d, locale)}
            </Chip>
          ))}
        </div>
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">{t("weekly.time")}</legend>
        <div className="flex flex-wrap gap-2">
          {PICKUP_SLOTS.map((s) => (
            <Chip key={s} pressed={slot === s} onClick={() => setSlot(s)}>
              {t(`deliveries.slot.${s}`)}
            </Chip>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-1.5">
        <Label htmlFor="weekly-address">{t("weekly.address")}</Label>
        <Input id="weekly-address" className="h-11" value={addr} maxLength={200} onChange={(e) => setAddr(e.target.value)} />
      </div>
      <div className="flex gap-2">
        <Button
          className="h-11"
          disabled={pending || addr.trim().length < 5}
          onClick={() => run(() => saveStandingPickup({ customerId, weekday, slot, address: addr }), "weekly.saved")}
        >
          <CalendarClock /> {t("weekly.save")}
        </Button>
        <Button variant="ghost" className="h-11" onClick={() => setEditing(false)}>
          {t("common.close")}
        </Button>
      </div>
    </div>
  );
}

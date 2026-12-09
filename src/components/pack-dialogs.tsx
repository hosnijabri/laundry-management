"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Package, Undo2 } from "lucide-react";
import { cancelPack, sellPack } from "@/actions/packs";
import { celebrate } from "@/lib/feedback";
import { fmtDate } from "@/lib/format";
import { packLeft, type FoundPack } from "@/lib/packs";
import { Chip } from "@/components/chip";
import { Ltr } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

export type PlanOption = { id: string; name: string; price: string; quota: number; validDays: number };

/** Sells one of the shop's packs to a customer and takes the money (cash or card). */
export function SellPackDialog({
  customerId,
  plans,
  trigger,
  onSold,
}: {
  customerId: string;
  plans: PlanOption[];
  trigger: React.ReactNode;
  /** Reception keeps the new pack in its own state; elsewhere the page is refreshed. */
  onSold?: (pack: FoundPack) => void;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [planId, setPlanId] = useState<string | null>(null);
  const [method, setMethod] = useState<"CASH" | "CARD">("CASH");
  const [pending, start] = useTransition();
  const plan = plans.find((p) => p.id === planId) ?? null;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (v) setPlanId(plans.length === 1 ? plans[0].id : null);
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("packs.sell")}</DialogTitle>
        </DialogHeader>
        {plans.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("packs.noPlans")}</p>
        ) : (
          <div className="grid gap-4">
            <div role="radiogroup" aria-label={t("packs.choose")} className="grid gap-2">
              {plans.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={planId === p.id}
                  onClick={() => setPlanId(p.id)}
                  className={cn(
                    "flex min-h-14 items-center gap-3 rounded-xl border p-3 text-start",
                    planId === p.id ? "border-primary bg-accent ring-1 ring-primary" : "hover:bg-muted/60",
                  )}
                >
                  <Package className="size-5 shrink-0 text-primary" aria-hidden />
                  <span className="me-auto">
                    <span className="block font-semibold">{p.name}</span>
                    <span className="block text-sm text-muted-foreground">
                      {t("packs.terms", { count: p.quota, days: p.validDays })}
                    </span>
                  </span>
                  <Ltr className="font-bold">{p.price}</Ltr>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">{t("reception.payment")}</span>
              <Chip pressed={method === "CASH"} onClick={() => setMethod("CASH")}>
                {t("payment.CASH")}
              </Chip>
              <Chip pressed={method === "CARD"} onClick={() => setMethod("CARD")}>
                {t("payment.CARD")}
              </Chip>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button
            className="h-11"
            disabled={!plan || pending}
            onClick={() =>
              plan &&
              start(async () => {
                const res = await sellPack({ customerId, planId: plan.id, method });
                if (!res.ok) return void toast.error(t(`errors.${res.error}`));
                celebrate("saved");
                toast.success(t("packs.sold", { name: plan.name }));
                setOpen(false);
                if (onSold) onSold(res.data.pack);
                else router.refresh();
              })
            }
          >
            <Package /> {plan ? t("packs.sellFor", { price: plan.price }) : t("packs.sell")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** One pack on the customer page: garments left, expiry, and (for managers, before first use) cancel with refund. */
export function PackCard({
  pack,
  name,
  expired,
  canCancel,
}: {
  pack: FoundPack & { createdAt: string | Date };
  name: string;
  /** Worked out on the server, so rendering never reads the clock. */
  expired: boolean;
  canCancel: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const left = packLeft(pack);
  const state = pack.cancelledAt ? "cancelled" : expired ? "expired" : left === 0 ? "usedUp" : "active";
  const pct = Math.round((left / pack.quota) * 100);
  return (
    <div className={cn("grid gap-2 rounded-xl p-3 ring-1", state === "active" ? "bg-foam-soft/60 ring-foam/20" : "bg-muted/40 ring-border text-muted-foreground")}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Package className="size-4 text-foam-ink" aria-hidden />
        <span className="me-auto font-semibold text-foreground">{name}</span>
        <span>{state === "active" ? t("packs.left", { left, quota: pack.quota }) : t(`packs.state.${state}`)}</span>
      </div>
      {state === "active" ? (
        <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={pack.quota} aria-valuenow={left} aria-label={name}>
          <div className="h-full rounded-full bg-foam" style={{ width: `${pct}%` }} />
        </div>
      ) : null}
      <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
        <span>{t("packs.bought", { date: fmtDate(new Date(pack.createdAt), locale) })}</span>
        <span>{pack.expiresAt ? t("packs.until", { date: fmtDate(new Date(pack.expiresAt), locale) }) : t("packs.noExpiry")}</span>
      </p>
      {canCancel && state === "active" && pack.used === 0 ? (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" className="h-11 justify-self-start" disabled={pending}>
              <Undo2 /> {t("packs.cancel")}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("packs.cancel")}</AlertDialogTitle>
              <AlertDialogDescription>{t("packs.cancelHint")}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="h-11">{t("common.close")}</AlertDialogCancel>
              <AlertDialogAction
                className="h-11"
                onClick={() =>
                  start(async () => {
                    const res = await cancelPack({ packId: pack.id });
                    if (!res.ok) return void toast.error(t(`errors.${res.error}`));
                    toast.success(t("packs.cancelled"));
                    router.refresh();
                  })
                }
              >
                {t("packs.cancelConfirm")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </div>
  );
}

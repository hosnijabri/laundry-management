"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Check, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ClothesPicker, type PickerGarment } from "@/components/clothes-picker";
import { WhatsAppLink } from "@/components/order-actions";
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
import { money } from "@/lib/format";
import { cancelDelivery, completeDelivery } from "@/actions/deliveries";
import { confirmPickup } from "@/actions/orders";
import { basketLines } from "@/lib/portal";

type PickupCount = {
  customer: string;
  /** What the customer listed when booking (empty = count from zero). */
  items: { garmentTypeId: string; serviceId: string; qty: number }[];
  services: { id: string; name: string }[];
  garments: PickerGarment[];
};

/** Done / cancel buttons for one trip. `due` is the money the driver must take at the door (0 = nothing). */
export function DeliveryActions({
  id,
  kind,
  due,
  blocked,
  canManage,
  pickup,
}: {
  id: string;
  kind: "PICKUP" | "RETURN";
  due: string;
  blocked: boolean;
  canManage: boolean;
  /** For a pickup: count the clothes at the door and make the ticket there. */
  pickup?: PickupCount;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function done(method: "CASH" | "CARD") {
    setBusy(true);
    const res = await completeDelivery({ id, method });
    setBusy(false);
    if (!res.ok) return void toast.error(t(`errors.${res.error}`));
    toast.success(t("deliveries.doneToast"));
    router.refresh();
  }
  async function cancel() {
    setBusy(true);
    const res = await cancelDelivery({ id });
    setBusy(false);
    if (!res.ok) return void toast.error(t(`errors.${res.error}`));
    router.refresh();
  }

  const owes = Number(due) > 0;
  return (
    <div className="flex flex-wrap gap-2">
      {kind === "RETURN" && owes ? (
        <>
          <Button className="h-11" disabled={busy || blocked} onClick={() => done("CASH")}>
            <Check /> {t("deliveries.deliveredCash", { amount: money(due) })}
          </Button>
          <Button variant="outline" className="h-11" disabled={busy || blocked} onClick={() => done("CARD")}>
            {t("deliveries.deliveredCard")}
          </Button>
        </>
      ) : kind === "PICKUP" && pickup ? (
        <CountAtDoor id={id} pickup={pickup} disabled={busy || blocked} onShop={() => done("CASH")} />
      ) : (
        <Button className="h-11" disabled={busy || blocked} onClick={() => done("CASH")}>
          <Check /> {kind === "PICKUP" ? t("deliveries.pickedUp") : t("deliveries.delivered")}
        </Button>
      )}
      {canManage ? (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" className="h-11" disabled={busy}>
              {t("deliveries.cancel")}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("deliveries.cancelTitle")}</AlertDialogTitle>
              <AlertDialogDescription>{t("deliveries.cancelText")}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("common.back")}</AlertDialogCancel>
              <AlertDialogAction onClick={cancel}>{t("deliveries.cancelYes")}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </div>
  );
}

/** "Picked up": the driver counts with the customer, the ticket is made at once, then sent to them on WhatsApp. */
function CountAtDoor({ id, pickup, disabled, onShop }: { id: string; pickup: PickupCount; disabled: boolean; onShop: () => void }) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const start = () => Object.fromEntries(pickup.items.map((i) => [`${i.garmentTypeId}:${i.serviceId}`, i.qty]));
  const [qty, setQty] = useState<Record<string, number>>(start);
  const [made, setMade] = useState<{ id: string; orderNumber: number; wa: string; family: { name: string; wa: string } | null } | null>(null);
  const lines = basketLines(qty);
  const count = lines.reduce((a, l) => a + l.qty, 0);

  async function confirm() {
    setBusy(true);
    const res = await confirmPickup({ id, items: lines });
    setBusy(false);
    if (!res.ok) return void toast.error(t(`errors.${res.error}`));
    setMade(res.data);
  }
  // The trip leaves the "to do" list once the window closes.
  const close = (o: boolean) => {
    setOpen(o);
    if (!o && made) router.refresh();
  };

  return (
    <>
      <Button className="h-11" disabled={disabled} onClick={() => setOpen(true)}>
        <Check /> {t("deliveries.pickedUp")}
      </Button>
      <Dialog open={open} onOpenChange={close}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
          {made ? (
            <div className="grid gap-4 text-center">
              <CheckCircle2 className="mx-auto size-14 text-good" aria-hidden />
              <DialogHeader className="text-center sm:text-center">
                <DialogTitle className="text-2xl">{t("deliveries.ticketMade", { number: made.orderNumber })}</DialogTitle>
                <DialogDescription className="text-base">{t("deliveries.ticketSend", { name: pickup.customer })}</DialogDescription>
              </DialogHeader>
              <WhatsAppLink href={made.wa} orderId={made.id} template="ticket" label={t("deliveries.sendWa")} className="h-14 rounded-2xl text-base" />
              {made.family ? (
                <WhatsAppLink
                  href={made.family.wa}
                  orderId={made.id}
                  template="ticket"
                  label={t("deliveries.sendFamily", { name: made.family.name || "—" })}
                  className="h-12 rounded-2xl bg-card text-good ring-1 ring-good/40"
                />
              ) : null}
              <Button variant="outline" className="h-12" onClick={() => close(false)}>
                {t("deliveries.close")}
              </Button>
            </div>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>{t("deliveries.countTitle", { name: pickup.customer })}</DialogTitle>
                <DialogDescription>{t("deliveries.countHint")}</DialogDescription>
              </DialogHeader>
              <div className="grid gap-3">
                <ClothesPicker services={pickup.services} garments={pickup.garments} qty={qty} setQty={setQty} />
              </div>
              <DialogFooter className="sticky -bottom-6 -mx-6 -mb-6 grid gap-2 border-t bg-background p-4 sm:grid-cols-1">
                <Button className="h-14 text-base font-bold" disabled={busy || count === 0} onClick={confirm}>
                  <Check /> {t("deliveries.confirmCount", { count })}
                </Button>
                <Button
                  variant="ghost"
                  className="h-11"
                  disabled={busy}
                  onClick={() => {
                    setOpen(false);
                    onShop();
                  }}
                >
                  {t("deliveries.countAtShop")}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

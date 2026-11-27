"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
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

/** Done / cancel buttons for one trip. `due` is the money the driver must take at the door (0 = nothing). */
export function DeliveryActions({
  id,
  kind,
  due,
  blocked,
  canManage,
}: {
  id: string;
  kind: "PICKUP" | "RETURN";
  due: string;
  blocked: boolean;
  canManage: boolean;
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

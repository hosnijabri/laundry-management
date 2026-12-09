"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Gift } from "lucide-react";
import { redeemReward } from "@/actions/loyalty";
import { celebrate } from "@/lib/feedback";
import { Ltr } from "@/components/bits";
import { Button } from "@/components/ui/button";
import type { LoyaltyStatus } from "@/lib/loyalty";

/**
 * The customer's points on an order, with a progress bar to the next reward and, when there is something
 * left to pay and enough points, a button that turns one reward into a discount on this order.
 */
export function LoyaltyCard({
  orderId,
  status,
  rewardPoints,
  reward,
  canRedeem,
}: {
  orderId: string;
  status: LoyaltyStatus;
  rewardPoints: number;
  /** Discount one reward would give on this order ("5.000"), or null when nothing is left to pay. */
  reward: string | null;
  canRedeem: boolean;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const ready = status.points >= rewardPoints;
  const pct = ready ? 100 : Math.round(((rewardPoints - status.toNext) / rewardPoints) * 100);
  return (
    <div className="grid gap-2 rounded-xl bg-foam-soft/60 p-3 ring-1 ring-foam/20">
      <div className="flex items-center gap-2 text-sm">
        <Gift className="size-4 text-foam-ink" aria-hidden />
        <span className="me-auto font-semibold">{t("loyalty.title")}</span>
        <span>
          <Ltr className="font-bold">{status.points}</Ltr> {t("loyalty.pts")}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t("loyalty.title")}>
        <div className="h-full rounded-full bg-foam transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-xs text-muted-foreground">{ready ? t("loyalty.ready", { count: status.rewards }) : t("loyalty.toNext", { count: status.toNext })}</p>
      {ready && reward && canRedeem ? (
        <Button
          variant="outline"
          className="h-11"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await redeemReward({ orderId });
              if (!res.ok) return void toast.error(t(`errors.${res.error}`));
              celebrate("saved");
              toast.success(t("loyalty.redeemed", { amount: res.data.amount }));
              router.refresh();
            })
          }
        >
          <Gift /> {t("loyalty.redeem", { amount: reward, points: rewardPoints })}
        </Button>
      ) : null}
    </div>
  );
}

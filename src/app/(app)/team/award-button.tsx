"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Gift } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { awardBonus } from "@/actions/team";
import { celebrate } from "@/lib/feedback";

/** Owner gives the period's winner their bonus (recorded in the history; the money is paid outside the app). */
export function AwardButton(props: { userId: string; name: string; points: number; period: "week" | "month"; offset: number; prize: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(props.prize);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await awardBonus({ userId: props.userId, period: props.period, offset: props.offset, amount, note });
      if (!res.ok) return void toast.error(t(`errors.${res.error}`));
      celebrate("ready");
      toast.success(t("team.awarded", { name: props.name }));
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="h-11">
          <Gift /> {t("team.awardTo", { name: props.name })}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t("team.awardTo", { name: props.name })}</DialogTitle>
            <DialogDescription>{t("team.awardHint", { points: props.points })}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="bonus-amount">{t("team.amount")}</Label>
            <Input id="bonus-amount" inputMode="decimal" dir="ltr" className="h-11" value={amount} onChange={(e) => setAmount(e.target.value)} required pattern="\d{1,7}(\.\d{1,3})?" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="bonus-note">{t("team.note")}</Label>
            <Input id="bonus-note" className="h-11" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="submit" className="h-11" disabled={pending}>
              {t("team.confirmAward")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

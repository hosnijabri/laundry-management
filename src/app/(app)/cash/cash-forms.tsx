"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Ltr } from "@/components/bits";
import { closeCashSession, openCashSession } from "@/actions/cash";
import { closeCashSchema, openCashSchema } from "@/lib/schemas";
import { fromMillimes, toMillimes } from "@/lib/rules";
import type { z } from "zod";

export function OpenCashForm() {
  const t = useTranslations();
  const router = useRouter();
  const form = useForm<z.infer<typeof openCashSchema>>({
    resolver: zodResolver(openCashSchema),
    defaultValues: { openingAmount: "50.000" },
  });
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={form.handleSubmit(async (v) => {
        const res = await openCashSession(v);
        if (!res.ok) return void toast.error(t(`errors.${res.error}`));
        toast.success(t("cash.opened"));
        router.refresh();
      })}
    >
      <div className="grid gap-2">
        <Label htmlFor="opening">{t("cash.opening")}</Label>
        <Input id="opening" inputMode="decimal" dir="ltr" className="h-11 w-36 tnum" aria-invalid={!!form.formState.errors.openingAmount} {...form.register("openingAmount")} />
      </div>
      <Button type="submit" className="h-11" disabled={form.formState.isSubmitting}>
        {t("cash.open")}
      </Button>
    </form>
  );
}

export function CloseCashForm({ sessionId, expectedM }: { sessionId: string; expectedM: number }) {
  const t = useTranslations();
  const router = useRouter();
  const form = useForm<z.infer<typeof closeCashSchema>>({
    resolver: zodResolver(closeCashSchema),
    defaultValues: { sessionId, countedAmount: "" },
  });
  const counted = useWatch({ control: form.control, name: "countedAmount" });
  const diff = /^\d+(\.\d{1,3})?$/.test(counted) ? toMillimes(counted) - expectedM : null;
  return (
    <form
      className="grid max-w-md gap-3 border-t pt-4"
      onSubmit={form.handleSubmit(async (v) => {
        const res = await closeCashSession(v);
        if (!res.ok) return void toast.error(t(`errors.${res.error}`));
        toast.success(t("cash.closed", { diff: res.data.difference }));
        router.refresh();
      })}
    >
      <div className="grid gap-2">
        <Label htmlFor="counted">{t("cash.countedLabel")}</Label>
        <Input id="counted" inputMode="decimal" dir="ltr" className="h-12 w-44 text-lg tnum" aria-invalid={!!form.formState.errors.countedAmount} {...form.register("countedAmount")} />
      </div>
      {diff !== null ? (
        <p className={diff < 0 ? "font-semibold text-bad" : diff > 0 ? "font-semibold text-warn" : "font-semibold text-good"}>
          {t("cash.difference")}: <Ltr>{diff > 0 ? "+" : ""}{fromMillimes(diff)}</Ltr>
        </p>
      ) : null}
      <Button type="submit" className="h-12 justify-self-start" disabled={form.formState.isSubmitting}>
        {t("cash.close")}
      </Button>
    </form>
  );
}

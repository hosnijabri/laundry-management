"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Chip } from "@/components/chip";
import { Callout, Ltr } from "@/components/bits";
import { addPayment, collectOrder, logNotification } from "@/actions/orders";
import { fromMillimes, toMillimes } from "@/lib/rules";
import { cn } from "@/lib/utils";

/** WhatsApp click-to-chat: the link is built on the server; the click is logged in NotificationLog. */
export function WhatsAppLink({
  href,
  orderId,
  template,
  label,
  className,
}: {
  href: string;
  orderId: string;
  template: "ticket" | "ready" | "reminder" | "payment";
  label: string;
  className?: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => void logNotification({ orderId, template })}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-good px-4 text-sm font-semibold text-white hover:opacity-90 dark:text-[#06210f]",
        className,
      )}
    >
      <MessageCircle className="size-4" />
      {label}
    </a>
  );
}

export function CollectPanel({
  orderId,
  count,
  balanceM,
  canCredit,
  onAccount = false,
}: {
  orderId: string;
  count: number;
  balanceM: number;
  canCredit: boolean;
  /** Business client: hand over without payment; the balance goes on the monthly invoice. */
  onAccount?: boolean;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [counted, setCounted] = useState(false);
  const [method, setMethod] = useState<"CASH" | "CARD">("CASH");
  const [credit, setCredit] = useState(false);
  const [pending, start] = useTransition();

  function collect() {
    start(async () => {
      const res = await collectOrder({ orderId, countConfirmed: counted, method, credit });
      if (!res.ok) return void toast.error(t(`errors.${res.error}`));
      toast.success(t("collect.done"));
      router.refresh();
    });
  }

  return (
    <div className="grid gap-3">
      {balanceM > 0 && onAccount ? (
        <Callout tone="info">
          {t("collect.onInvoice")}{" "}
          <strong>
            <Ltr>{fromMillimes(balanceM)}</Ltr> {t("common.currency")}
          </strong>
        </Callout>
      ) : balanceM > 0 ? (
        <div className="grid gap-2">
          <p>
            {t("collect.balanceDue")}{" "}
            <strong>
              <Ltr>{fromMillimes(balanceM)}</Ltr> {t("common.currency")}
            </strong>
          </p>
          {!credit ? (
            <div className="flex flex-wrap gap-2">
              <Chip pressed={method === "CASH"} onClick={() => setMethod("CASH")}>
                {t("payment.CASH")}
              </Chip>
              <Chip pressed={method === "CARD"} onClick={() => setMethod("CARD")}>
                {t("payment.CARD")}
              </Chip>
            </div>
          ) : null}
          {canCredit ? (
            <label className="flex min-h-11 items-center gap-3">
              <Checkbox checked={credit} onCheckedChange={(v) => setCredit(v === true)} className="size-6" />
              <span>{t("collect.markCredit")}</span>
            </label>
          ) : null}
        </div>
      ) : (
        <Callout tone="good">{t("collect.fullyPaid")}</Callout>
      )}
      <label className="flex min-h-11 items-center gap-3">
        <Checkbox checked={counted} onCheckedChange={(v) => setCounted(v === true)} className="size-6" />
        <span className="font-medium">{t("collect.counted", { count })}</span>
      </label>
      <Button className="h-14 text-base" disabled={!counted || pending} onClick={collect}>
        {balanceM > 0 && !credit && !onAccount
          ? t("collect.collectAndPay", { amount: fromMillimes(balanceM) })
          : t("collect.collect")}
      </Button>
    </div>
  );
}

export function PaymentForm({ orderId, balanceM }: { orderId: string; balanceM: number }) {
  const t = useTranslations();
  const router = useRouter();
  const [amount, setAmount] = useState(fromMillimes(balanceM));
  const [method, setMethod] = useState<"CASH" | "CARD">("CASH");
  const [pending, start] = useTransition();
  const valid = /^\d+(\.\d{1,3})?$/.test(amount) && toMillimes(amount) > 0 && toMillimes(amount) <= balanceM;
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await addPayment({ orderId, amount, method });
          if (!res.ok) return void toast.error(t(`errors.${res.error}`));
          toast.success(t("payment.recorded"));
          router.refresh();
        });
      }}
    >
      <Input
        aria-label={t("payment.amount")}
        inputMode="decimal"
        dir="ltr"
        className="h-11 w-28 tnum"
        value={amount}
        onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
      />
      <Chip pressed={method === "CASH"} onClick={() => setMethod("CASH")}>
        {t("payment.CASH")}
      </Chip>
      <Chip pressed={method === "CARD"} onClick={() => setMethod("CARD")}>
        {t("payment.CARD")}
      </Chip>
      <Button type="submit" variant="outline" className="h-11" disabled={!valid || pending}>
        {t("payment.take")}
      </Button>
    </form>
  );
}

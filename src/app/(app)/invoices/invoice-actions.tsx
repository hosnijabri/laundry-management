"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Ban, CheckCircle2, FilePlus2, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/chip";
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
import { cancelInvoice, createInvoice, markInvoicePaid } from "@/actions/invoices";

export function CreateInvoiceButton({ customerId, month }: { customerId: string; month: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      className="h-11"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await createInvoice({ customerId, month });
          if (!res.ok) return void toast.error(t(`errors.${res.error}`));
          toast.success(t("invoices.created"));
          router.push(`/invoices/${res.data.id}`);
        })
      }
    >
      <FilePlus2 /> {t("invoices.create")}
    </Button>
  );
}

const METHODS = ["TRANSFER", "CHEQUE", "CASH", "CARD"] as const;

export function InvoiceActions({ id, paid, cancelled }: { id: string; paid: boolean; cancelled: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [method, setMethod] = useState<(typeof METHODS)[number]>("TRANSFER");
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) return void toast.error(t(`errors.${res.error}`));
      toast.success(t(ok));
      router.refresh();
    });

  return (
    <div className="grid gap-4">
      <Button asChild variant="outline" className="h-11">
        <Link href={`/print/invoice/${id}`} target="_blank">
          <Printer /> {t("invoices.print")}
        </Link>
      </Button>
      {!paid && !cancelled ? (
        <>
          <div className="grid gap-2">
            <span className="text-sm font-medium">{t("invoices.paidBy")}</span>
            <div className="flex flex-wrap gap-2">
              {METHODS.map((m) => (
                <Chip key={m} pressed={method === m} onClick={() => setMethod(m)}>
                  {t(`payment.${m}`)}
                </Chip>
              ))}
            </div>
            <Button className="h-11 bg-good text-white hover:bg-good/90" disabled={pending} onClick={() => run(() => markInvoicePaid({ id, method }), "invoices.markedPaid")}>
              <CheckCircle2 /> {t("invoices.markPaid")}
            </Button>
          </div>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" className="h-11 text-bad" disabled={pending}>
                <Ban /> {t("invoices.cancel")}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("invoices.cancelTitle")}</AlertDialogTitle>
                <AlertDialogDescription>{t("invoices.cancelBody")}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="h-11">{t("settings.backups.cancel")}</AlertDialogCancel>
                <AlertDialogAction className="h-11" onClick={() => run(() => cancelInvoice({ id }), "invoices.cancelled")}>
                  {t("invoices.cancel")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      ) : null}
    </div>
  );
}

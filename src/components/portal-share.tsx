"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Copy, Link2, MessageCircle, RefreshCw, Smartphone } from "lucide-react";
import { sharePortal } from "@/actions/portal";
import { whatsappLink } from "@/lib/rules";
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

/**
 * The customer's private page link, sent by WhatsApp. `waText` is already in the customer's language with
 * "__URL__" where the link goes; `url` is null until the link is first created.
 */
export function PortalShare({
  customerId,
  phone,
  waText,
  url: initial,
  family = null,
}: {
  customerId: string;
  phone: string;
  waText: string;
  url: string | null;
  /** The relative who helps: they get the same link, with a message written to them. */
  family?: { name: string; phone: string; waText: string } | null;
}) {
  const t = useTranslations();
  const [url, setUrl] = useState(initial);
  const [pending, start] = useTransition();
  const make = (reset: boolean) =>
    start(async () => {
      const res = await sharePortal({ customerId, reset });
      if (!res.ok) return void toast.error(t(`errors.${res.error}`));
      setUrl(res.data.url);
      if (reset) toast.success(t("portal.staff.resetDone"));
    });

  return (
    <div className="grid gap-3">
      <p className="flex items-start gap-3 text-sm text-muted-foreground">
        <Smartphone className="mt-0.5 size-5 shrink-0 text-foam-ink" aria-hidden />
        {t("portal.staff.hint")}
      </p>
      {url ? (
        <div className="flex flex-wrap gap-2">
          <Button asChild className="h-11 bg-[#1f8f4e] text-white hover:bg-[#1a7a43]">
            <a href={whatsappLink(phone, waText.replace("__URL__", url))} target="_blank" rel="noopener noreferrer">
              <MessageCircle /> {t("portal.staff.send")}
            </a>
          </Button>
          {family ? (
            <Button asChild variant="outline" className="h-11 border-[#1f8f4e]/50 text-[#1a7a43] dark:text-[#5fd08f]">
              <a href={whatsappLink(family.phone, family.waText.replace("__URL__", url))} target="_blank" rel="noopener noreferrer">
                <MessageCircle /> {t("customers.sendTo", { name: family.name })}
              </a>
            </Button>
          ) : null}
          <Button
            variant="outline"
            className="h-11"
            onClick={() => navigator.clipboard.writeText(url).then(() => toast.success(t("portal.staff.copied")))}
          >
            <Copy /> {t("portal.staff.copy")}
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" className="h-11 text-muted-foreground" disabled={pending}>
                <RefreshCw /> {t("portal.staff.reset")}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("portal.staff.reset")}</AlertDialogTitle>
                <AlertDialogDescription>{t("portal.staff.resetHint")}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t("common.close")}</AlertDialogCancel>
                <AlertDialogAction onClick={() => make(true)}>{t("portal.staff.reset")}</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      ) : (
        <Button className="h-11 justify-self-start" disabled={pending} onClick={() => make(false)}>
          <Link2 /> {t("portal.staff.create")}
        </Button>
      )}
    </div>
  );
}

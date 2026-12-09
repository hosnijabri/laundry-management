"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { customerSchema } from "@/lib/schemas";
import { saveCustomer } from "@/actions/customers";

export type CustomerValues = z.input<typeof customerSchema>;

const EMPTY: CustomerValues = {
  name: "",
  phone: "",
  locale: "ar",
  isBusiness: false,
  taxId: "",
  address: "",
  discountPercent: 0,
  familyName: "",
  familyPhone: "",
};

/** New / edit customer. Business terms are shown only to roles allowed to set prices. */
export function CustomerDialog({ row, canTerms, trigger }: { row: CustomerValues | null; canTerms: boolean; trigger: React.ReactNode }) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<CustomerValues>({ resolver: zodResolver(customerSchema), defaultValues: row ?? EMPTY });
  const isBusiness = useWatch({ control: form.control, name: "isBusiness" });
  const err = form.formState.errors;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (v) form.reset(row ?? EMPTY);
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{row ? t("customers.edit") : t("customers.new")}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={form.handleSubmit(async (v) => {
            const res = await saveCustomer({ ...v, id: row?.id });
            if (!res.ok) return void toast.error(t(`errors.${res.error}`));
            toast.success(t("settings.saved"));
            setOpen(false);
            if (row) router.refresh();
            else router.push(`/customers/${res.data.id}`);
          })}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="c-name">{t("customers.name")}</Label>
            <Input id="c-name" className="h-11" aria-invalid={!!err.name} {...form.register("name")} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="c-phone">{t("customers.phone")}</Label>
            <Input id="c-phone" dir="ltr" inputMode="tel" className="h-11" placeholder="20 000 001" aria-invalid={!!err.phone} {...form.register("phone")} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="c-locale">{t("customers.language")}</Label>
            <select id="c-locale" className="h-11 rounded-lg border border-input bg-card px-3 text-sm" {...form.register("locale")}>
              <option value="ar">العربية</option>
              <option value="fr">Français</option>
              <option value="en">English</option>
            </select>
          </div>
          <fieldset className="grid gap-3 rounded-xl border bg-muted/40 p-3">
            <legend className="px-1 text-sm font-semibold">{t("customers.family")}</legend>
            <p className="text-sm text-muted-foreground">{t("customers.familyHint")}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="c-family-name">{t("customers.familyName")}</Label>
                <Input id="c-family-name" className="h-11" {...form.register("familyName")} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="c-family-phone">{t("customers.familyPhone")}</Label>
                <Input id="c-family-phone" dir="ltr" inputMode="tel" className="h-11" aria-invalid={!!err.familyPhone} {...form.register("familyPhone")} />
              </div>
            </div>
          </fieldset>
          {canTerms ? (
            <>
              <label className="flex min-h-11 items-center gap-3 font-medium">
                <Controller control={form.control} name="isBusiness" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} />
                {t("customers.isBusiness")}
              </label>
              {isBusiness ? (
                <div className="grid gap-3 rounded-xl border bg-muted/40 p-3">
                  <p className="text-sm text-muted-foreground">{t("customers.businessHint")}</p>
                  <div className="grid gap-1.5">
                    <Label htmlFor="c-discount">{t("customers.discount")}</Label>
                    <Input
                      id="c-discount"
                      type="number"
                      min={0}
                      max={100}
                      dir="ltr"
                      className="h-11 w-32"
                      aria-invalid={!!err.discountPercent}
                      {...form.register("discountPercent", { valueAsNumber: true })}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="c-tax">{t("customers.taxId")}</Label>
                    <Input id="c-tax" dir="ltr" className="h-11" {...form.register("taxId")} />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="c-address">{t("customers.address")}</Label>
                    <Input id="c-address" className="h-11" {...form.register("address")} />
                  </div>
                </div>
              ) : null}
            </>
          ) : null}
          <DialogFooter>
            <Button type="submit" className="h-11" disabled={form.formState.isSubmitting}>
              {t("common.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

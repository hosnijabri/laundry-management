"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { addExpense } from "@/actions/cash";
import { expenseSchema } from "@/lib/schemas";

type Values = z.input<typeof expenseSchema>;

export function ExpenseForm({ categories, today }: { categories: { id: string; name: string }[]; today: string }) {
  const t = useTranslations();
  const router = useRouter();
  const form = useForm<Values>({
    resolver: zodResolver(expenseSchema),
    defaultValues: { categoryId: categories[0]?.id ?? "", amount: "", date: today, note: "" },
  });
  const err = form.formState.errors;
  return (
    <form
      className="grid gap-3 sm:grid-cols-[minmax(0,12rem)_8rem_10rem_minmax(0,1fr)_auto] sm:items-end"
      onSubmit={form.handleSubmit(async (v) => {
        const res = await addExpense(v);
        if (!res.ok) return void toast.error(t(`errors.${res.error}`));
        toast.success(t("expenses.saved"));
        form.reset({ ...v, amount: "", note: "" });
        router.refresh();
      })}
    >
      <div className="grid gap-2">
        <Label htmlFor="cat">{t("expenses.category")}</Label>
        <Controller
          control={form.control}
          name="categoryId"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger id="cat" className="h-11 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="amount">{t("expenses.amount")}</Label>
        <Input id="amount" inputMode="decimal" dir="ltr" className="h-11 tnum" aria-invalid={!!err.amount} {...form.register("amount")} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="date">{t("expenses.date")}</Label>
        <Input id="date" type="date" dir="ltr" max={today} className="h-11" aria-invalid={!!err.date} {...form.register("date")} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="note">{t("expenses.note")}</Label>
        <Input id="note" className="h-11" maxLength={200} {...form.register("note")} />
      </div>
      <Button type="submit" className="h-11" disabled={form.formState.isSubmitting}>
        {t("expenses.save")}
      </Button>
    </form>
  );
}

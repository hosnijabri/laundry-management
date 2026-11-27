"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ClipboardCheck, Minus, Pencil, Plus, ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { recordCount, recordPurchase, recordUse, saveSupplyItem } from "@/actions/supplies";

export type SupplyRow = { id: string; name: string; unit: string; quantity: string; minQuantity: string; active: boolean };
type Category = { id: string; label: string };

const QTY = /^\d+(\.\d{1,3})?$/;

/** Small dialog wrapper: a trigger button and a form that closes and refreshes on success. */
function ActionDialog({
  trigger,
  title,
  submit,
  disabled,
  onSubmit,
  children,
}: {
  trigger: React.ReactNode;
  title: string;
  submit: string;
  disabled?: boolean;
  onSubmit: () => Promise<{ ok: boolean; error?: string }>;
  children: React.ReactNode;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await onSubmit();
              if (!res.ok) return void toast.error(t(`errors.${res.error}`));
              toast.success(t("settings.saved"));
              setOpen(false);
              router.refresh();
            });
          }}
        >
          {children}
          <DialogFooter>
            <Button type="submit" className="h-11" disabled={disabled || pending}>
              {submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ id, label, ...rest }: { id: string; label: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} className="h-11" {...rest} />
    </div>
  );
}

export function SupplyItemDialog({ row }: { row: SupplyRow | null }) {
  const t = useTranslations();
  const [name, setName] = useState(row?.name ?? "");
  const [unit, setUnit] = useState(row?.unit ?? "");
  const [min, setMin] = useState(row?.minQuantity ?? "0");
  const [active, setActive] = useState(row?.active ?? true);
  return (
    <ActionDialog
      title={row ? t("supplies.editItem") : t("supplies.newItem")}
      submit={t("common.save")}
      disabled={!name.trim() || !unit.trim() || !QTY.test(min)}
      onSubmit={() => saveSupplyItem({ id: row?.id, name, unit, minQuantity: min, active })}
      trigger={
        row ? (
          <Button variant="ghost" size="icon" className="size-11" aria-label={t("supplies.editItem")}>
            <Pencil />
          </Button>
        ) : (
          <Button className="h-11">
            <Plus /> {t("supplies.newItem")}
          </Button>
        )
      }
    >
      <Field id="s-name" label={t("supplies.name")} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={t("supplies.namePlaceholder")} />
      <Field id="s-unit" label={t("supplies.unit")} value={unit} maxLength={15} onChange={(e) => setUnit(e.target.value)} placeholder={t("supplies.unitPlaceholder")} />
      <Field id="s-min" label={t("supplies.min")} value={min} inputMode="decimal" dir="ltr" onChange={(e) => setMin(e.target.value.replace(/[^\d.]/g, ""))} />
      <p className="text-xs text-muted-foreground">{t("supplies.minHint")}</p>
      {row ? (
        <label className="flex min-h-11 items-center gap-3">
          <Switch checked={active} onCheckedChange={setActive} />
          {t("settings.active")}
        </label>
      ) : null}
    </ActionDialog>
  );
}

export function SupplyActions({ row, categories, today }: { row: SupplyRow; categories: Category[]; today: string }) {
  const t = useTranslations();
  const [quantity, setQuantity] = useState("");
  const [cost, setCost] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const [use, setUse] = useState("");
  const [counted, setCounted] = useState(row.quantity);
  const unit = ` (${row.unit})`;
  return (
    <div className="flex flex-wrap justify-end gap-1">
      <ActionDialog
        title={`${t("supplies.purchase")} · ${row.name}`}
        submit={t("supplies.purchase")}
        disabled={!QTY.test(quantity) || Number(quantity) <= 0 || !QTY.test(cost) || Number(cost) <= 0 || !categoryId}
        onSubmit={() => recordPurchase({ itemId: row.id, quantity, cost, categoryId, date })}
        trigger={
          <Button variant="outline" className="h-11">
            <ShoppingCart /> {t("supplies.purchase")}
          </Button>
        }
      >
        <Field id="p-qty" label={t("supplies.quantity") + unit} value={quantity} inputMode="decimal" dir="ltr" onChange={(e) => setQuantity(e.target.value.replace(/[^\d.]/g, ""))} />
        <Field id="p-cost" label={`${t("supplies.cost")} (${t("common.currency")})`} value={cost} inputMode="decimal" dir="ltr" onChange={(e) => setCost(e.target.value.replace(/[^\d.]/g, ""))} />
        <div className="grid gap-1.5">
          <Label htmlFor="p-cat">{t("expenses.category")}</Label>
          <select id="p-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="h-11 rounded-lg border border-input bg-card px-3 text-sm">
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <Field id="p-date" label={t("supplies.date")} type="date" dir="ltr" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
        <p className="text-xs text-muted-foreground">{t("supplies.purchaseHint")}</p>
      </ActionDialog>
      <ActionDialog
        title={`${t("supplies.use")} · ${row.name}`}
        submit={t("supplies.use")}
        disabled={!QTY.test(use) || Number(use) <= 0}
        onSubmit={() => recordUse({ itemId: row.id, quantity: use })}
        trigger={
          <Button variant="outline" className="h-11">
            <Minus /> {t("supplies.use")}
          </Button>
        }
      >
        <Field id="u-qty" label={t("supplies.quantity") + unit} value={use} inputMode="decimal" dir="ltr" onChange={(e) => setUse(e.target.value.replace(/[^\d.]/g, ""))} />
        <p className="text-xs text-muted-foreground">{t("supplies.inStock", { quantity: row.quantity, unit: row.unit })}</p>
      </ActionDialog>
      <ActionDialog
        title={`${t("supplies.count")} · ${row.name}`}
        submit={t("supplies.count")}
        disabled={!QTY.test(counted)}
        onSubmit={() => recordCount({ itemId: row.id, counted })}
        trigger={
          <Button variant="ghost" className="h-11">
            <ClipboardCheck /> {t("supplies.count")}
          </Button>
        }
      >
        <Field id="c-qty" label={t("supplies.counted") + unit} value={counted} inputMode="decimal" dir="ltr" onChange={(e) => setCounted(e.target.value.replace(/[^\d.]/g, ""))} />
        <p className="text-xs text-muted-foreground">{t("supplies.countHint")}</p>
      </ActionDialog>
      <SupplyItemDialog row={row} />
    </div>
  );
}

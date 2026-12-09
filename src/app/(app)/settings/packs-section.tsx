"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Pencil, Plus } from "lucide-react";
import { savePackPlan } from "@/actions/packs";
import { packPlanSchema } from "@/lib/schemas";
import { Chip } from "@/components/chip";
import { Ltr, Pill, Section } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export type PlanRow = {
  id: string;
  nameAr: string;
  nameFr: string;
  nameEn: string;
  price: string;
  quota: number;
  validDays: number;
  garmentTypeIds: string[];
  serviceIds: string[];
  sortOrder: number;
  active: boolean;
  label: string;
  sold: number;
};
type Option = { id: string; label: string };

/** Settings › Packs: the prepaid packs and monthly subscriptions reception can sell. */
export function PacksSection({ plans, garments, services }: { plans: PlanRow[]; garments: Option[]; services: Option[] }) {
  const t = useTranslations();
  const [editing, setEditing] = useState<PlanRow | "new" | null>(null);
  const names = (ids: string[], all: Option[]) => (ids.length ? ids.map((id) => all.find((o) => o.id === id)?.label ?? "?").join("، ") : t("packs.all"));
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">{t("settings.packs.hint")}</p>
      <Section
        title={t("settings.tabs.packs")}
        actions={
          <Button className="h-11" onClick={() => setEditing("new")}>
            <Plus /> {t("settings.packs.add")}
          </Button>
        }
      >
        {plans.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t("settings.packs.empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("settings.name")}</TableHead>
                  <TableHead className="text-end">{t("settings.packs.price")}</TableHead>
                  <TableHead className="text-end">{t("settings.packs.quota")}</TableHead>
                  <TableHead className="text-end">{t("settings.packs.validDays")}</TableHead>
                  <TableHead>{t("settings.packs.covers")}</TableHead>
                  <TableHead className="text-end">{t("settings.packs.sold")}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {plans.map((p) => (
                  <TableRow key={p.id} className={p.active ? "" : "text-muted-foreground"}>
                    <TableCell className="font-medium">
                      {p.label} {!p.active ? <Pill>{t("settings.inactive")}</Pill> : null}
                    </TableCell>
                    <TableCell className="text-end">
                      <Ltr>{p.price}</Ltr>
                    </TableCell>
                    <TableCell className="text-end">
                      <Ltr>{p.quota}</Ltr>
                    </TableCell>
                    <TableCell className="text-end">{p.validDays ? <Ltr>{p.validDays}</Ltr> : t("packs.noExpiry")}</TableCell>
                    <TableCell className="max-w-72 text-sm">
                      {names(p.garmentTypeIds, garments)} · {names(p.serviceIds, services)}
                    </TableCell>
                    <TableCell className="text-end">
                      <Ltr>{p.sold}</Ltr>
                    </TableCell>
                    <TableCell className="text-end">
                      <Button variant="ghost" className="h-11" onClick={() => setEditing(p)}>
                        <Pencil /> {t("settings.edit")}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <Dialog open={editing !== null} onOpenChange={(v) => !v && setEditing(null)}>
          <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>{editing === "new" ? t("settings.packs.add") : t("settings.packs.edit")}</DialogTitle>
            </DialogHeader>
            {editing !== null ? (
              <PlanForm row={editing === "new" ? null : editing} garments={garments} services={services} onDone={() => setEditing(null)} />
            ) : null}
          </DialogContent>
        </Dialog>
      </Section>
    </div>
  );
}

function PlanForm({ row, garments, services, onDone }: { row: PlanRow | null; garments: Option[]; services: Option[]; onDone: () => void }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [f, setF] = useState({
    nameAr: row?.nameAr ?? "",
    nameFr: row?.nameFr ?? "",
    nameEn: row?.nameEn ?? "",
    price: row?.price ?? "",
    quota: row?.quota ?? 20,
    validDays: row?.validDays ?? 30,
    garmentTypeIds: row?.garmentTypeIds ?? [],
    serviceIds: row?.serviceIds ?? [],
    sortOrder: row?.sortOrder ?? 0,
    active: row?.active ?? true,
  });
  const int = (v: string, max: number) => Math.max(0, Math.min(max, Math.trunc(Number(v) || 0)));
  const toggle = (key: "garmentTypeIds" | "serviceIds", id: string) =>
    setF((x) => ({ ...x, [key]: x[key].includes(id) ? x[key].filter((i) => i !== id) : [...x[key], id] }));
  const check = packPlanSchema.safeParse({ ...f, id: row?.id });

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!check.success) return void toast.error(t("errors.invalid_input"));
        start(async () => {
          const res = await savePackPlan(check.data);
          if (!res.ok) return void toast.error(t(`errors.${res.error}`));
          toast.success(t("settings.saved"));
          onDone();
          router.refresh();
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        {(["nameAr", "nameFr", "nameEn"] as const).map((k) => (
          <div key={k} className="grid gap-1.5">
            <Label htmlFor={`plan-${k}`}>{`${t("settings.name")} (${k.slice(4).toUpperCase()})`}</Label>
            <Input id={`plan-${k}`} className="h-11" dir={k === "nameAr" ? "rtl" : "ltr"} value={f[k]} maxLength={60} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
          </div>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="grid gap-1.5">
          <Label htmlFor="plan-price">{t("settings.packs.price")}</Label>
          <Input id="plan-price" inputMode="decimal" dir="ltr" className="h-11" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value.replace(/[^\d.]/g, "") })} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="plan-quota">{t("settings.packs.quota")}</Label>
          <Input id="plan-quota" type="number" min={1} max={1000} dir="ltr" className="h-11" value={f.quota} onChange={(e) => setF({ ...f, quota: int(e.target.value, 1000) })} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="plan-days">{t("settings.packs.validDays")}</Label>
          <Input id="plan-days" type="number" min={0} max={366} dir="ltr" className="h-11" value={f.validDays} onChange={(e) => setF({ ...f, validDays: int(e.target.value, 366) })} />
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{t("settings.packs.termsHint")}</p>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">
          {t("settings.packs.garments")} <span className="font-normal text-muted-foreground">· {t("settings.packs.noneMeansAll")}</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {garments.map((g) => (
            <Chip key={g.id} pressed={f.garmentTypeIds.includes(g.id)} onClick={() => toggle("garmentTypeIds", g.id)}>
              {g.label}
            </Chip>
          ))}
        </div>
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">
          {t("settings.packs.services")} <span className="font-normal text-muted-foreground">· {t("settings.packs.noneMeansAll")}</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {services.map((s) => (
            <Chip key={s.id} pressed={f.serviceIds.includes(s.id)} onClick={() => toggle("serviceIds", s.id)}>
              {s.label}
            </Chip>
          ))}
        </div>
      </fieldset>
      <label className="flex min-h-11 items-center gap-3">
        <Switch checked={f.active} onCheckedChange={(v) => setF({ ...f, active: v })} />
        <span className="text-sm font-medium">{t("settings.packs.active")}</span>
      </label>
      <DialogFooter>
        <Button type="submit" className="h-11" disabled={pending || !check.success}>
          {t("common.save")}
        </Button>
      </DialogFooter>
    </form>
  );
}

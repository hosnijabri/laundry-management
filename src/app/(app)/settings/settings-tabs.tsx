"use client";

import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Controller, useFieldArray, useForm, useWatch, type FieldValues, type Path, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { DatabaseBackup, History, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { fmtDateTime } from "@/lib/format";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Ltr, Pill, Section } from "@/components/bits";
import { cn } from "@/lib/utils";
import { GARMENT_ICONS, GarmentIcon } from "@/components/garment-icon";
import { saveCategory, saveGarmentType, saveService, saveStaff, saveTexts, saveWorkshop, updateShop } from "@/actions/settings";
import { backupNow, restoreFromBackup } from "@/actions/backup";
import type { BackupFile } from "@/lib/backup";
import { categorySchema, garmentTypeSchema, serviceSchema, shopSchema, staffSchema, textsSchema } from "@/lib/schemas";
import type { ShopTexts } from "@/lib/shop-texts";
import type { ActionResult } from "@/lib/session";

type Garment = z.infer<typeof garmentTypeSchema> & { id: string; label: string };
type Named = z.infer<typeof categorySchema> & { id: string; label: string };
export type SettingsData = {
  me: string;
  shop: z.infer<typeof shopSchema>;
  texts: ShopTexts;
  staff: { id: string; name: string; role: "OWNER" | "MANAGER" | "RECEPTION" | "WORKER" | "DRIVER"; email: string; active: boolean; hasPin: boolean; workshopId: string }[];
  workshops: Named[];
  services: (z.infer<typeof serviceSchema> & { code: string; route: string[]; label: string })[];
  garments: Garment[];
  categories: Named[];
  backups: BackupFile[];
  backupCopy: string;
};

const LOCALES = ["ar", "fr", "en"] as const;
const NAME_FIELDS = [
  ["nameAr", "ar"],
  ["nameFr", "fr"],
  ["nameEn", "en"],
] as const;

function useSave() {
  const t = useTranslations();
  const router = useRouter();
  return async function save<T>(p: Promise<ActionResult<T>>, onOk?: () => void) {
    const res = await p;
    if (!res.ok) return void toast.error(t(`errors.${res.error}`));
    toast.success(t("settings.saved"));
    onOk?.();
    router.refresh();
  };
}

export function SettingsTabs({ data }: { data: SettingsData }) {
  const t = useTranslations();
  const tabs = ["shop", "staff", "workshops", "garments", "services", "categories", "messages", "backups"] as const;
  // The tab lives in the URL (?tab=garments) so the sidebar can link straight to it.
  const param = useSearchParams().get("tab");
  const tab = (tabs as readonly string[]).includes(param ?? "") ? param! : "shop";
  return (
    // Address-bar only (no server round trip): Next.js syncs useSearchParams with history.replaceState.
    <Tabs value={tab} onValueChange={(v) => window.history.replaceState(null, "", `?tab=${v}`)}>
      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <TabsList className="h-11">
          {tabs.map((k) => (
            <TabsTrigger key={k} value={k} className="min-h-9 px-3">
              {t(`settings.tabs.${k}`)}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <TabsContent value="shop" className="mt-4">
        <ShopForm shop={data.shop} />
      </TabsContent>
      <TabsContent value="staff" className="mt-4">
        <StaffSection staff={data.staff} me={data.me} workshops={data.workshops} />
      </TabsContent>
      <TabsContent value="workshops" className="mt-4">
        <p className="mb-3 text-sm text-muted-foreground">{t("settings.workshopsHint")}</p>
        <NamedSection rows={data.workshops} action={saveWorkshop} addLabel={t("settings.addWorkshop")} />
      </TabsContent>
      <TabsContent value="garments" className="mt-4">
        <GarmentsSection garments={data.garments} services={data.services} workshops={data.workshops} />
      </TabsContent>
      <TabsContent value="services" className="mt-4">
        <div className="grid gap-4">
          {data.services.map((s) => (
            <ServiceForm key={s.id} service={s} />
          ))}
        </div>
      </TabsContent>
      <TabsContent value="categories" className="mt-4">
        <NamedSection rows={data.categories} action={saveCategory} addLabel={t("settings.addCategory")} />
      </TabsContent>
      <TabsContent value="messages" className="mt-4">
        <TextsForm texts={data.texts} />
      </TabsContent>
      <TabsContent value="backups" className="mt-4">
        <BackupsSection backups={data.backups} copyFolder={data.backupCopy} />
      </TabsContent>
    </Tabs>
  );
}

function Field<T extends FieldValues>({
  form,
  name,
  label,
  type = "text",
  dir,
  hint,
}: {
  form: UseFormReturn<T>;
  name: Path<T>;
  label: string;
  type?: string;
  dir?: "ltr" | "rtl";
  hint?: string;
}) {
  const id = `f-${String(name).replace(/\W/g, "-")}`;
  const err = form.getFieldState(name, form.formState).error;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        dir={dir}
        className="h-11"
        aria-invalid={!!err}
        {...form.register(name, type === "number" ? { valueAsNumber: true } : undefined)}
      />
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function ShopForm({ shop }: { shop: SettingsData["shop"] }) {
  const t = useTranslations();
  const save = useSave();
  const form = useForm<z.infer<typeof shopSchema>>({ resolver: zodResolver(shopSchema), defaultValues: shop });
  return (
    <Section title={t("settings.tabs.shop")}>
      <form className="grid max-w-2xl gap-4 sm:grid-cols-2" onSubmit={form.handleSubmit((v) => save(updateShop(v)))}>
        <Field form={form} name="name" label={t("settings.shopName")} />
        <Field form={form} name="phone" label={t("settings.phone")} dir="ltr" />
        <Field form={form} name="address" label={t("settings.address")} />
        <Field form={form} name="openingHours" label={t("settings.openingHours")} />
        <Field form={form} name="taxId" label={t("settings.taxId")} dir="ltr" hint={t("settings.taxIdHint")} />
        <Field form={form} name="deliveryFee" label={t("settings.deliveryFee")} dir="ltr" hint={t("settings.deliveryFeeHint")} />
        <div className="grid gap-1.5">
          <Label htmlFor="locale">{t("settings.defaultLocale")}</Label>
          <Controller
            control={form.control}
            name="defaultLocale"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="locale" className="h-11 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ar">العربية</SelectItem>
                  <SelectItem value="fr">Français</SelectItem>
                  <SelectItem value="en">English</SelectItem>
                </SelectContent>
              </Select>
            )}
          />
        </div>
        <Field form={form} name="dailyCapacity" label={t("settings.dailyCapacity")} type="number" dir="ltr" hint={t("settings.dailyCapacityHint")} />
        <Field form={form} name="firstOrderNumber" label={t("settings.firstOrderNumber")} type="number" dir="ltr" hint={t("settings.firstOrderHint")} />
        <div className="sm:col-span-2">
          <Button type="submit" className="h-11" disabled={form.formState.isSubmitting}>
            {t("common.save")}
          </Button>
        </div>
      </form>
    </Section>
  );
}

function TextsForm({ texts }: { texts: ShopTexts }) {
  const t = useTranslations();
  const save = useSave();
  const form = useForm<z.infer<typeof textsSchema>>({ resolver: zodResolver(textsSchema), defaultValues: texts });
  const groups = [
    ["templates.ticket", "ticket"],
    ["templates.ready", "ready"],
    ["templates.reminder", "reminder"],
    ["templates.payment", "payment"],
    ["tracking", "tracking"],
    ["policy", "policy"],
  ] as const;
  return (
    <form className="grid gap-4" onSubmit={form.handleSubmit((v) => save(saveTexts(v)))}>
      <p className="text-sm text-muted-foreground">{t("settings.placeholders")}</p>
      {groups.map(([path, key]) => (
        <Section key={path} title={t(`settings.texts.${key}`)}>
          <div className="grid gap-3 lg:grid-cols-3">
            {LOCALES.map((l) => (
              <div key={l} className="grid gap-1.5">
                <Label htmlFor={`${path}.${l}`}>{l.toUpperCase()}</Label>
                <Textarea id={`${path}.${l}`} dir={l === "ar" ? "rtl" : "ltr"} rows={4} {...form.register(`${path}.${l}` as Path<z.infer<typeof textsSchema>>)} />
              </div>
            ))}
          </div>
        </Section>
      ))}
      <Button type="submit" className="h-11 justify-self-start" disabled={form.formState.isSubmitting}>
        {t("common.save")}
      </Button>
    </form>
  );
}

type StaffRow = SettingsData["staff"][number];

function StaffSection({ staff, me, workshops }: { staff: StaffRow[]; me: string; workshops: Named[] }) {
  const t = useTranslations();
  const [editing, setEditing] = useState<StaffRow | "new" | null>(null);
  return (
    <Section
      title={t("settings.tabs.staff")}
      actions={
        <Button className="h-11" onClick={() => setEditing("new")}>
          <Plus /> {t("settings.addStaff")}
        </Button>
      }
    >
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("settings.name")}</TableHead>
              <TableHead>{t("settings.role")}</TableHead>
              <TableHead>{t("settings.workshop")}</TableHead>
              <TableHead>{t("auth.email")}</TableHead>
              <TableHead>{t("settings.status")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {staff.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="font-medium">{s.name}</TableCell>
                <TableCell>{t(`roles.${s.role}`)}</TableCell>
                <TableCell>
                  {s.role === "WORKER" ? (workshops.find((w) => w.id === s.workshopId)?.label ?? t("settings.allWorkshops")) : "—"}
                </TableCell>
                <TableCell><Ltr>{s.email || "—"}</Ltr></TableCell>
                <TableCell>
                  <Pill tone={s.active ? "good" : "neutral"}>{s.active ? t("settings.active") : t("settings.inactive")}</Pill>
                  {!s.hasPin ? <Pill tone="warn" className="ms-1">{t("settings.noPin")}</Pill> : null}
                </TableCell>
                <TableCell className="text-end">
                  <Button variant="ghost" className="h-11" onClick={() => setEditing(s)}>
                    <Pencil /> {t("settings.edit")}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Dialog open={editing !== null} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing === "new" ? t("settings.addStaff") : t("settings.editStaff")}</DialogTitle>
          </DialogHeader>
          {editing !== null ? <StaffForm row={editing === "new" ? null : editing} me={me} workshops={workshops} onDone={() => setEditing(null)} /> : null}
        </DialogContent>
      </Dialog>
    </Section>
  );
}

function StaffForm({ row, me, workshops, onDone }: { row: StaffRow | null; me: string; workshops: Named[]; onDone: () => void }) {
  const t = useTranslations();
  const save = useSave();
  const form = useForm<z.input<typeof staffSchema>>({
    resolver: zodResolver(staffSchema),
    defaultValues: row
      ? { id: row.id, name: row.name, role: row.role, email: row.email, password: "", pin: "", active: row.active, workshopId: row.workshopId }
      : { name: "", role: "WORKER", email: "", password: "", pin: "", active: true, workshopId: "" },
  });
  const role = useWatch({ control: form.control, name: "role" });
  const canPassword = role === "OWNER" || role === "MANAGER";
  return (
    <form className="grid gap-3" onSubmit={form.handleSubmit((v) => save(saveStaff(v), onDone))}>
      <Field form={form} name="name" label={t("settings.name")} />
      <div className="grid gap-1.5">
        <Label htmlFor="role">{t("settings.role")}</Label>
        <Controller
          control={form.control}
          name="role"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange} disabled={row?.id === me}>
              <SelectTrigger id="role" className="h-11 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(["OWNER", "MANAGER", "RECEPTION", "WORKER", "DRIVER"] as const).map((r) => (
                  <SelectItem key={r} value={r}>
                    {t(`roles.${r}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </div>
      {role === "WORKER" ? (
        <div className="grid gap-1.5">
          <Label htmlFor="staff-ws">{t("settings.workshop")}</Label>
          <Controller
            control={form.control}
            name="workshopId"
            render={({ field }) => (
              // Radix Select can't hold "", so "ALL" stands for "every workshop".
              <Select value={field.value || "ALL"} onValueChange={(v) => field.onChange(v === "ALL" ? "" : v)}>
                <SelectTrigger id="staff-ws" className="h-11 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{t("settings.allWorkshops")}</SelectItem>
                  {workshops
                    .filter((w) => w.active || w.id === field.value)
                    .map((w) => (
                      <SelectItem key={w.id} value={w.id}>
                        {w.label}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            )}
          />
          <p className="text-xs text-muted-foreground">{t("settings.workshopHint")}</p>
        </div>
      ) : null}
      <Field form={form} name="pin" label={row ? t("settings.resetPin") : t("auth.pin")} dir="ltr" type="password" hint={t("settings.pinHint")} />
      {canPassword ? (
        <>
          <Field form={form} name="email" label={t("auth.email")} type="email" dir="ltr" />
          <Field form={form} name="password" label={row ? t("settings.newPassword") : t("auth.password")} type="password" dir="ltr" hint={t("settings.passwordHint")} />
        </>
      ) : null}
      <label className="flex min-h-11 items-center gap-3">
        <Controller
          control={form.control}
          name="active"
          render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} disabled={row?.id === me} />}
        />
        {t("settings.active")}
      </label>
      <DialogFooter>
        <Button type="submit" className="h-11" disabled={form.formState.isSubmitting}>
          {t("common.save")}
        </Button>
      </DialogFooter>
    </form>
  );
}

function GarmentsSection({ garments, services, workshops }: { garments: Garment[]; services: SettingsData["services"]; workshops: Named[] }) {
  const t = useTranslations();
  const [editing, setEditing] = useState<Garment | "new" | null>(null);
  return (
    <Section
      title={t("settings.tabs.garments")}
      actions={
        <Button className="h-11" onClick={() => setEditing("new")}>
          <Plus /> {t("settings.addGarment")}
        </Button>
      }
    >
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("settings.name")}</TableHead>
              <TableHead>{t("settings.workshop")}</TableHead>
              {services.map((s) => (
                <TableHead key={s.id} className="text-end">
                  {s.label}
                </TableHead>
              ))}
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {garments.map((g) => (
              <TableRow key={g.id} className={g.active ? "" : "text-muted-foreground"}>
                <TableCell>
                  <span className="flex items-center gap-2 font-medium">
                    <GarmentIcon name={g.icon} className="size-5 text-primary" /> {g.label}
                    {g.pieces.length ? <Pill>{t("settings.pieces", { count: g.pieces.length })}</Pill> : null}
                    {!g.active ? <Pill>{t("settings.inactive")}</Pill> : null}
                  </span>
                </TableCell>
                <TableCell>{workshops.find((w) => w.id === g.workshopId)?.label}</TableCell>
                {g.prices.map((p) => (
                  <TableCell key={p.serviceId} className="text-end">
                    <Ltr>{p.amount || "—"}</Ltr>
                  </TableCell>
                ))}
                <TableCell className="text-end">
                  <Button variant="ghost" className="h-11" onClick={() => setEditing(g)}>
                    <Pencil /> {t("settings.edit")}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{t("settings.priceHint")}</p>
      <Dialog open={editing !== null} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? t("settings.addGarment") : t("settings.editGarment")}</DialogTitle>
          </DialogHeader>
          {editing !== null ? (
            <GarmentForm row={editing === "new" ? null : editing} services={services} workshops={workshops} onDone={() => setEditing(null)} />
          ) : null}
        </DialogContent>
      </Dialog>
    </Section>
  );
}

function GarmentForm({
  row,
  services,
  workshops,
  onDone,
}: {
  row: Garment | null;
  services: SettingsData["services"];
  workshops: Named[];
  onDone: () => void;
}) {
  const t = useTranslations();
  const save = useSave();
  const form = useForm<z.input<typeof garmentTypeSchema>>({
    resolver: zodResolver(garmentTypeSchema),
    defaultValues: row ?? {
      nameAr: "",
      nameFr: "",
      nameEn: "",
      icon: "shirt",
      workshopId: workshops.find((w) => w.active)?.id ?? "",
      sortOrder: 50,
      active: true,
      pieces: [],
      prices: services.map((s) => ({ serviceId: s.id, amount: "" })),
    },
  });
  const pieces = useFieldArray({ control: form.control, name: "pieces" });
  const piecesError = form.formState.errors.pieces?.root?.message ?? form.formState.errors.pieces?.message;
  return (
    <form className="grid gap-4" onSubmit={form.handleSubmit((v) => save(saveGarmentType({ ...v, id: row?.id }), onDone))}>
      <div className="grid gap-3 sm:grid-cols-3">
        {NAME_FIELDS.map(([f, l]) => (
          <Field key={f} form={form} name={f} label={`${t("settings.name")} (${l.toUpperCase()})`} dir={l === "ar" ? "rtl" : "ltr"} />
        ))}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="garment-ws">{t("settings.workshop")}</Label>
        <Controller
          control={form.control}
          name="workshopId"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger id="garment-ws" className="h-11 w-full sm:w-80" aria-invalid={!!form.formState.errors.workshopId}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {workshops
                  .filter((w) => w.active || w.id === field.value)
                  .map((w) => (
                    <SelectItem key={w.id} value={w.id}>
                      {w.label}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          )}
        />
      </div>
      <div className="grid gap-1.5">
        <span className="text-sm font-medium">{t("settings.icon")}</span>
        <Controller
          control={form.control}
          name="icon"
          render={({ field }) => (
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t("settings.icon")}>
              {GARMENT_ICONS.map((i) => (
                <button
                  key={i}
                  type="button"
                  role="radio"
                  aria-checked={field.value === i}
                  aria-label={i}
                  onClick={() => field.onChange(i)}
                  className={`grid size-11 place-items-center rounded-lg border ${field.value === i ? "border-primary bg-accent text-primary" : ""}`}
                >
                  <GarmentIcon name={i} className="size-6" />
                </button>
              ))}
            </div>
          )}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(9rem,1fr))]">
        {services.map((s, i) => (
          <div key={s.id} className="grid gap-1.5">
            <Label htmlFor={`price-${s.id}`}>{s.label}</Label>
            <Input id={`price-${s.id}`} inputMode="decimal" dir="ltr" className="h-11 tnum" placeholder="—" {...form.register(`prices.${i}.amount`)} />
          </div>
        ))}
      </div>
      <div className="grid gap-2">
        <div className="flex items-center gap-2">
          <span className="me-auto text-sm font-medium">{t("settings.multiPiece")}</span>
          <Button
            type="button"
            variant="outline"
            className="h-11"
            onClick={() => pieces.append({ nameAr: "", nameFr: "", nameEn: "", share: 0.5 })}
            disabled={pieces.fields.length >= 5}
          >
            <Plus /> {t("settings.addPiece")}
          </Button>
        </div>
        {pieces.fields.map((p, i) => (
          <div key={p.id} className="grid grid-cols-2 gap-2 rounded-lg border p-2 sm:grid-cols-[1fr_1fr_1fr_6rem_auto] sm:items-end">
            {NAME_FIELDS.map(([f, l]) => (
              <Input key={f} aria-label={`${t("settings.piece")} ${i + 1} ${l}`} placeholder={l.toUpperCase()} dir={l === "ar" ? "rtl" : "ltr"} className="h-11" {...form.register(`pieces.${i}.${f}`)} />
            ))}
            <Input
              aria-label={t("settings.share")}
              type="number"
              step="0.05"
              min="0.05"
              max="1"
              dir="ltr"
              className="h-11"
              {...form.register(`pieces.${i}.share`, { valueAsNumber: true })}
            />
            <Button type="button" variant="ghost" size="icon" className="size-11" aria-label={t("common.remove")} onClick={() => pieces.remove(i)}>
              <Trash2 />
            </Button>
          </div>
        ))}
        {pieces.fields.length ? <p className="text-xs text-muted-foreground">{t("settings.shareHint")}</p> : null}
        {piecesError ? <p className="text-sm text-bad">{t("settings.sharesError")}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex min-h-11 items-center gap-3">
          <Controller control={form.control} name="active" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} />
          {t("settings.active")}
        </label>
        <div className="w-28">
          <Field form={form} name="sortOrder" label={t("settings.sortOrder")} type="number" dir="ltr" />
        </div>
      </div>
      <DialogFooter>
        <Button type="submit" className="h-11" disabled={form.formState.isSubmitting}>
          {t("common.save")}
        </Button>
      </DialogFooter>
    </form>
  );
}

function ServiceForm({ service }: { service: SettingsData["services"][number] }) {
  const t = useTranslations();
  const save = useSave();
  const form = useForm<z.input<typeof serviceSchema>>({
    resolver: zodResolver(serviceSchema),
    defaultValues: {
      id: service.id,
      nameAr: service.nameAr,
      nameFr: service.nameFr,
      nameEn: service.nameEn,
      priceMultiplier: service.priceMultiplier,
      active: service.active,
    },
  });
  return (
    <Section title={service.label}>
      <p className="mb-3 text-sm text-muted-foreground">
        <Ltr>{service.code}</Ltr> · {service.route.map((s) => t(`stages.${s}`)).join(" → ")}
      </p>
      <form className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_8rem_auto_auto] sm:items-end" onSubmit={form.handleSubmit((v) => save(saveService(v)))}>
        {NAME_FIELDS.map(([f, l]) => (
          <Field key={f} form={form} name={f} label={`${t("settings.name")} (${l.toUpperCase()})`} dir={l === "ar" ? "rtl" : "ltr"} />
        ))}
        <Field form={form} name="priceMultiplier" label={t("settings.multiplier")} type="number" dir="ltr" />
        <label className="flex min-h-11 items-center gap-2">
          <Controller control={form.control} name="active" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} />
          {t("settings.active")}
        </label>
        <Button type="submit" variant="outline" className="h-11" disabled={form.formState.isSubmitting}>
          {t("common.save")}
        </Button>
      </form>
    </Section>
  );
}

type SaveNamed = (raw: unknown) => Promise<ActionResult<{ id: string }>>;

/** Editable list of rows with names in 3 languages + active (expense categories, workshops). */
function NamedSection({ rows, action, addLabel }: { rows: Named[]; action: SaveNamed; addLabel: string }) {
  return (
    <div className="grid gap-4">
      {rows.map((c) => (
        <NamedForm key={c.id} row={c} action={action} addLabel={addLabel} />
      ))}
      <NamedForm row={null} action={action} addLabel={addLabel} />
    </div>
  );
}

function NamedForm({ row, action, addLabel }: { row: Named | null; action: SaveNamed; addLabel: string }) {
  const t = useTranslations();
  const save = useSave();
  const form = useForm<z.input<typeof categorySchema>>({
    resolver: zodResolver(categorySchema),
    defaultValues: row ?? { nameAr: "", nameFr: "", nameEn: "", active: true },
  });
  return (
    <Section title={row ? row.label : addLabel}>
      <form
        className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto_auto] sm:items-end"
        onSubmit={form.handleSubmit((v) => save(action({ ...v, id: row?.id }), () => !row && form.reset()))}
      >
        {NAME_FIELDS.map(([f, l]) => (
          <Field key={f} form={form} name={f} label={`${t("settings.name")} (${l.toUpperCase()})`} dir={l === "ar" ? "rtl" : "ltr"} />
        ))}
        <label className="flex min-h-11 items-center gap-2">
          <Controller control={form.control} name="active" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} />
          {t("settings.active")}
        </label>
        <Button type="submit" variant="outline" className="h-11" disabled={form.formState.isSubmitting}>
          {row ? t("common.save") : t("settings.add")}
        </Button>
      </form>
    </Section>
  );
}

function BackupsSection({ backups, copyFolder }: { backups: BackupFile[]; copyFolder: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [target, setTarget] = useState<BackupFile | null>(null);
  const [understood, setUnderstood] = useState(false);
  const size = (b: number) => (b > 1_048_576 ? `${(b / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

  return (
    <Section
      title={t("settings.backups.title")}
      actions={
        <Button
          className="h-11"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await backupNow({});
              if (!res.ok) return void toast.error(t(`errors.${res.error}`));
              toast.success(t("settings.backups.created"));
              if (res.data.copied === false) toast.error(t("settings.backups.copyFailed"));
              router.refresh();
            })
          }
        >
          <DatabaseBackup /> {t("settings.backups.now")}
        </Button>
      }
    >
      <p className="mb-2 text-sm text-muted-foreground">{t("settings.backups.hint")}</p>
      <p className={cn("mb-4 text-sm", copyFolder ? "text-muted-foreground" : "font-medium text-warn")}>
        {copyFolder ? t("settings.backups.copyOn", { path: copyFolder }) : t("settings.backups.copyOff")}
      </p>
      {backups.length === 0 ? (
        <p className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">{t("settings.backups.none")}</p>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("settings.backups.when")}</TableHead>
                <TableHead>{t("settings.backups.type")}</TableHead>
                <TableHead className="text-end">{t("settings.backups.size")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {backups.map((b) => (
                <TableRow key={b.name}>
                  <TableCell>
                    <bdi className="font-medium">{fmtDateTime(b.at, locale)}</bdi>
                    <Ltr className="block text-xs text-muted-foreground">{b.name}</Ltr>
                  </TableCell>
                  <TableCell>
                    <Pill tone={b.kind === "auto" ? "info" : b.kind === "before-restore" ? "warn" : "neutral"}>{t(`settings.backups.kind.${b.kind}`)}</Pill>
                  </TableCell>
                  <TableCell className="text-end tnum">
                    <Ltr>{size(b.size)}</Ltr>
                  </TableCell>
                  <TableCell className="text-end">
                    <Button
                      variant="outline"
                      className="h-11"
                      disabled={pending}
                      onClick={() => {
                        setUnderstood(false);
                        setTarget(b);
                      }}
                    >
                      <History /> {t("settings.backups.restore")}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <AlertDialog open={target !== null} onOpenChange={(v) => !v && !pending && setTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("settings.backups.confirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("settings.backups.confirmBody", { date: target ? fmtDateTime(target.at, locale) : "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
            <Checkbox checked={understood} onCheckedChange={(v) => setUnderstood(v === true)} className="size-6" />
            {t("settings.backups.understand")}
          </label>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11" disabled={pending}>
              {t("settings.backups.cancel")}
            </AlertDialogCancel>
            <Button
              variant="destructive"
              className="h-11"
              disabled={!understood || pending}
              onClick={() =>
                start(async () => {
                  const res = await restoreFromBackup({ name: target!.name, confirm: true });
                  if (!res.ok) return void toast.error(t(`errors.${res.error}`));
                  toast.success(t("settings.backups.restored"));
                  setTarget(null);
                  router.refresh();
                })
              }
            >
              {pending ? t("settings.backups.restoring") : t("settings.backups.restore")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { Camera, Check, ChevronDown, Package, Pencil, Plus, Search, ShoppingBasket, StickyNote, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Chip } from "@/components/chip";
import { GarmentIcon } from "@/components/garment-icon";
import { Callout, Ltr, Pill, Section, Swatch } from "@/components/bits";
import { createOrder } from "@/actions/orders";
import { shrinkImage, uploadPhoto } from "@/lib/photo-client";
import { newOrderSchema, type NewOrderInput } from "@/lib/schemas";
import {
  COLOURS,
  CONDITIONS,
  INSTRUCTIONS,
  defaultDueAt,
  fromMillimes,
  inspectionOk,
  itemPriceMillimes,
  normalizePhone,
  toMillimes,
} from "@/lib/rules";
import { fromLocalInput, toLocalInput } from "@/lib/format";
import { businessDiscount } from "@/lib/invoice";
import { cn } from "@/lib/utils";
import { celebrate } from "@/lib/feedback";
import { assignPacks, coveredPriceMillimes, packLeft, type FoundPack } from "@/lib/packs";
import { SellPackDialog, type PlanOption } from "@/components/pack-dialogs";
import { nameOf } from "@/i18n/config";
import { fmtDate } from "@/lib/format";

export type Catalogue = {
  services: { id: string; code: string; name: string; multiplier: number }[];
  garments: { id: string; name: string; icon: string; pieceCount: number; prices: Record<string, number> }[];
};

type Line = {
  key: number;
  garmentTypeId: string;
  serviceId: string;
  colour: string;
  conditions: string[];
  instructions: string[];
  note: string;
  showNote: boolean;
  priceOverride: string | null;
  /** Intake photos, uploaded once the order is saved. */
  photos: { id: number; blob: Blob; url: string }[];
};

export type FoundCustomer = {
  id: string;
  name: string;
  phone: string;
  isBusiness: boolean;
  discountPercent: number;
  address?: string;
  orders: { orderNumber: number; rackSlot: string | null }[];
  /** Prepaid packs the customer can still use. */
  packs?: FoundPack[];
};
type Customer = { kind: "existing"; c: FoundCustomer } | { kind: "new"; name: string; phone: string };

let nextKey = 1;
let nextPhotoKey = 1;
const MAX_PHOTOS = 3;

export function NewOrderForm({
  catalogue,
  canOverride,
  initialCustomer = null,
  deliveryFeeM,
  pickup = null,
  today,
  plans = [],
  initialLines = [],
}: {
  catalogue: Catalogue;
  canOverride: boolean;
  initialCustomer?: FoundCustomer | null;
  deliveryFeeM: number;
  /** A finished pickup this order comes from. */
  pickup?: { id: string; feeM: number } | null;
  today: string;
  /** Packs reception can sell on the spot. */
  plans?: PlanOption[];
  /** Clothes the customer listed when booking the pickup online: one line per garment. */
  initialLines?: { garmentTypeId: string; serviceId: string }[];
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();

  const [customer, setCustomer] = useState<Customer | null>(initialCustomer ? { kind: "existing", c: initialCustomer } : null);
  const [lines, setLines] = useState<Line[]>(() =>
    initialLines
      // Keep only what the shop still sells, so every line has a price.
      .filter((l) => catalogue.garments.find((g) => g.id === l.garmentTypeId)?.prices[l.serviceId] !== undefined)
      .map((l) => ({ key: nextKey++, ...l, colour: "", conditions: [], instructions: [], note: "", showNote: false, priceOverride: null, photos: [] })),
  );
  // The line whose details are open in the dialog.
  const [openKey, setOpenKey] = useState<number | null>(null);
  const [express, setExpress] = useState(false);
  const [dueEdited, setDueEdited] = useState<string | null>(null);
  const [payMode, setPayMode] = useState<"now" | "deposit" | "later">("later");
  const [method, setMethod] = useState<"CASH" | "CARD">("CASH");
  const [deposit, setDeposit] = useState("");
  const [paperNo, setPaperNo] = useState("");
  const [inspected, setInspected] = useState(false);
  const [discount, setDiscount] = useState("");
  const [managerPin, setManagerPin] = useState("");
  const [back, setBack] = useState(false);
  const [backAddr, setBackAddr] = useState<string | null>(null);
  const [backDate, setBackDate] = useState<string | null>(null);
  const [usePacks, setUsePacks] = useState(true);
  const listEnd = useRef<HTMLDivElement>(null);

  const svc = (id: string) => catalogue.services.find((s) => s.id === id)!;
  const gt = (id: string) => catalogue.garments.find((g) => g.id === id)!;
  const defaultService = catalogue.services[0];

  // Which pack pays for each line: the same rule the server applies when saving (lib/packs.ts).
  const packs = customer?.kind === "existing" ? (customer.c.packs ?? []) : [];
  const coveredBy = usePacks
    ? assignPacks(
        packs,
        lines.map((l) => ({ garmentTypeId: l.garmentTypeId, serviceId: l.serviceId, priced: l.priceOverride !== null })),
      )
    : lines.map(() => null);
  const packOf = new Map(lines.map((l, i) => [l.key, coveredBy[i]]));

  function linePrice(l: Line): number {
    if (l.priceOverride !== null && /^\d+(\.\d{1,3})?$/.test(l.priceOverride)) return toMillimes(l.priceOverride);
    const base = gt(l.garmentTypeId).prices[l.serviceId];
    if (base === undefined) return NaN;
    return packOf.get(l.key)
      ? coveredPriceMillimes(base, svc(l.serviceId).multiplier, express)
      : itemPriceMillimes(base, svc(l.serviceId).multiplier, express);
  }

  const subtotal = lines.reduce((a, l) => a + (linePrice(l) || 0), 0);
  const discountM = /^\d+(\.\d{1,3})?$/.test(discount) ? toMillimes(discount) : 0;
  // Business clients: their % discount applies automatically (no manager PIN) and they pay on the monthly invoice.
  const business = customer?.kind === "existing" && customer.c.isBusiness ? customer.c : null;
  const autoDiscountM = business ? businessDiscount(subtotal, business.discountPercent) : 0;
  const deliveryM = (back ? deliveryFeeM : 0) + (pickup?.feeM ?? 0);
  const total = Math.max(0, subtotal - autoDiscountM - discountM) + deliveryM;
  const pieces = lines.reduce((a, l) => a + Math.max(1, gt(l.garmentTypeId).pieceCount), 0);
  const hasConditions = lines.some((l) => l.conditions.length > 0);
  const needsPin = !canOverride && (discountM > 0 || lines.some((l) => l.priceOverride !== null));
  const dueDefault = toLocalInput(defaultDueAt(new Date(), express));
  const due = dueEdited ?? dueDefault;
  const dueDay = due.slice(0, 10);
  const capacity = useQuery({
    queryKey: ["capacity", dueDay],
    staleTime: 30_000,
    queryFn: async (): Promise<{ capacity: number; count: number }> => (await fetch(`/api/capacity?date=${dueDay}`)).json(),
  });
  const addrValue = backAddr ?? (customer?.kind === "existing" ? (customer.c.address ?? "") : "");
  const dateValue = backDate ?? (due.slice(0, 10) < today ? today : due.slice(0, 10));

  function add(garmentTypeId: string) {
    const g = gt(garmentTypeId);
    const serviceId = g.prices[defaultService.id] !== undefined ? defaultService.id : Object.keys(g.prices)[0] ?? defaultService.id;
    setLines((ls) => [
      ...ls,
      { key: nextKey++, garmentTypeId, serviceId, colour: "", conditions: [], instructions: [], note: "", showNote: false, priceOverride: null, photos: [] },
    ]);
    requestAnimationFrame(() => listEnd.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  }
  function patch(key: number, p: Partial<Line>) {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));
  }

  const problems: string[] = [];
  if (!customer) problems.push(t("reception.missing.customer"));
  if (!lines.length) problems.push(t("reception.missing.items"));
  if (lines.some((l) => !l.colour)) problems.push(t("reception.missing.colour"));
  if (lines.some((l) => Number.isNaN(linePrice(l)))) problems.push(t("reception.missing.price"));
  if (lines.length && !inspectionOk(inspected, lines)) problems.push(t("reception.missing.inspection"));
  if (payMode === "deposit" && !(toMillimes(deposit || "0") > 0 && toMillimes(deposit) <= total)) problems.push(t("reception.missing.deposit"));
  if (back && addrValue.trim().length < 5) problems.push(t("deliveries.missingAddress"));
  if (needsPin && !/^\d{4}$/.test(managerPin)) problems.push(t("reception.missing.managerPin"));

  function save() {
    if (!customer || problems.length) return;
    const payload: NewOrderInput = {
      customer: customer.kind === "existing" ? { id: customer.c.id } : { name: customer.name, phone: customer.phone },
      items: lines.map((l) => ({
        garmentTypeId: l.garmentTypeId,
        serviceId: l.serviceId,
        colour: l.colour,
        conditions: l.conditions as NewOrderInput["items"][number]["conditions"],
        instructions: l.instructions as NewOrderInput["items"][number]["instructions"],
        note: l.note || undefined,
        priceOverride: l.priceOverride ?? undefined,
      })),
      express,
      dueAt: dueEdited ? fromLocalInput(dueEdited).toISOString() : undefined,
      payment: business ? { mode: "later", method } : { mode: payMode, method, amount: payMode === "deposit" ? deposit : undefined },
      paperTicketNo: paperNo || undefined,
      inspected,
      discount: discountM > 0 ? discount : undefined,
      managerPin: needsPin ? managerPin : undefined,
      usePacks: coveredBy.some(Boolean) || undefined,
      delivery:
        back || pickup ? { pickupId: pickup?.id, returnTo: back ? { address: addrValue.trim(), date: dateValue } : undefined } : undefined,
    };
    const check = newOrderSchema.safeParse(payload);
    if (!check.success) {
      toast.error(t("errors.invalid_input"));
      return;
    }
    start(async () => {
      const res = await createOrder(check.data);
      if (!res.ok) {
        toast.error(t(`errors.${res.error}`));
        return;
      }
      celebrate("saved");
      toast.success(t("reception.saved", { number: res.data.orderNumber }));
      // The order exists now; photos go up one by one and a failure never loses the order.
      let failed = 0;
      for (const [i, l] of lines.entries())
        for (const ph of l.photos) if (!(await uploadPhoto(res.data.lineItemIds[i], ph.blob))) failed++;
      if (failed) toast.error(t("photos.someFailed", { count: failed }));
      router.push(`/orders/${res.data.id}?new=1`);
    });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:items-start">
      <div className="grid gap-4">
        <CustomerPicker customer={customer} onChange={setCustomer} />
        <Section title={t("reception.garments")}>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-2">
            {catalogue.garments.map((g) => {
              const base = g.prices[defaultService.id] ?? Object.values(g.prices)[0];
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => add(g.id)}
                  className="group/g lift flex min-h-24 flex-col items-center justify-center gap-1 rounded-xl border bg-card p-2 text-center hover:border-primary active:scale-95 active:bg-accent"
                >
                  <GarmentIcon name={g.icon} className="size-8 text-primary group-hover/g:animate-[wiggle_0.45s_var(--ease-out)]" />
                  <span className="text-sm leading-tight font-semibold">{g.name}</span>
                  {base !== undefined ? (
                    <span className="text-xs text-muted-foreground">
                      <Ltr>{fromMillimes(base)}</Ltr>
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">{t("reception.tapHint")}</p>
        </Section>
      </div>

      <div className="grid gap-4 lg:sticky lg:top-28">
        <Section
          title={t("reception.ticket")}
          actions={
            <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
              {/* Re-keyed on every change so the basket hops when a garment lands in it. */}
              <ShoppingBasket key={pieces} className="pop size-4 text-foam-ink" aria-hidden />
              {t("reception.pieceCount", { count: pieces })}
            </span>
          }
        >
          {lines.length === 0 ? (
            <div className="rounded-xl border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
              <ShoppingBasket className="mx-auto mb-2 size-10 text-foam animate-[sway_2.4s_ease-in-out_infinite]" aria-hidden />
              {t("reception.noItems")}
            </div>
          ) : (
            <ol className="grid max-h-none gap-3 lg:max-h-[52vh] lg:overflow-y-auto lg:pe-1">
              {lines.map((l, i) => {
                const g = gt(l.garmentTypeId);
                const price = linePrice(l);
                return (
                  <li key={l.key} className="drop-in grid gap-2 rounded-xl border p-3">
                    <div className="flex items-center gap-2">
                      <Pill className="tnum">{i + 1}</Pill>
                      <GarmentIcon name={g.icon} className="size-5 text-primary" />
                      <span className="me-auto font-semibold">{g.name}</span>
                      {l.priceOverride !== null ? (
                        <Input
                          aria-label={t("reception.linePrice")}
                          inputMode="decimal"
                          dir="ltr"
                          className="h-10 w-24 tnum"
                          value={l.priceOverride}
                          onChange={(e) => patch(l.key, { priceOverride: e.target.value.replace(/[^\d.]/g, "") })}
                        />
                      ) : (
                        <>
                          {packOf.get(l.key) ? (
                            <Pill tone="info">
                              <Package className="size-3.5" aria-hidden /> {t("packs.covered")}
                            </Pill>
                          ) : null}
                          <Ltr className="font-semibold">{Number.isNaN(price) ? "—" : fromMillimes(price)}</Ltr>
                        </>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-11"
                        aria-label={t("reception.editPrice")}
                        onClick={() => patch(l.key, { priceOverride: l.priceOverride === null ? fromMillimes(price || 0) : null })}
                      >
                        <Pencil />
                      </Button>
                      <Button variant="ghost" size="icon" className="size-11" aria-label={t("common.remove")} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>
                        <X />
                      </Button>
                    </div>
                    {/* Compact summary; tapping it opens the details in a dialog (see LineDialog below). */}
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      onClick={() => setOpenKey(l.key)}
                      className={cn(
                        "flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1 rounded-lg px-3 py-2 text-start text-sm",
                        l.colour ? "bg-muted/60 hover:bg-muted" : "border border-dashed border-bad/60 bg-bad-soft/60 hover:bg-bad-soft",
                      )}
                    >
                      {l.colour ? (
                        <>
                          <Swatch colour={l.colour} className="size-5" />
                          <span className="font-medium">{t(`colours.${l.colour}`)}</span>
                        </>
                      ) : (
                        <span className="font-semibold text-bad">{t("reception.chooseColour")}</span>
                      )}
                      <span className="text-muted-foreground">· {svc(l.serviceId).name}</span>
                      {l.conditions.map((c) => (
                        <Pill key={c} tone="bad">
                          {t(`conditions.${c}`)}
                        </Pill>
                      ))}
                      {l.instructions.map((c) => (
                        <Pill key={c}>{t(`instructions.${c}`)}</Pill>
                      ))}
                      {l.photos.length ? (
                        <span className="inline-flex items-center gap-1 text-muted-foreground">
                          <Camera className="size-4" aria-hidden /> <Ltr>{l.photos.length}</Ltr>
                        </span>
                      ) : null}
                      {l.note ? <StickyNote className="size-4 text-muted-foreground" aria-label={t("reception.note")} /> : null}
                      <ChevronDown className="ms-auto size-4 text-muted-foreground" />
                    </button>
                  </li>
                );
              })}
              <div ref={listEnd} />
            </ol>
          )}
          <LineDialog
            line={lines.find((l) => l.key === openKey) ?? null}
            index={lines.findIndex((l) => l.key === openKey)}
            catalogue={catalogue}
            onPatch={patch}
            onClose={() => setOpenKey(null)}
          />
        </Section>

        <Section title={t("reception.confirm")}>
          <div className="grid gap-4">
            {customer?.kind === "existing" && (packs.length > 0 || plans.length > 0) ? (
              <div className="grid gap-2 rounded-xl bg-foam-soft/60 p-3 ring-1 ring-foam/20">
                {packs.map((p) => {
                  const take = coveredBy.filter((id) => id === p.id).length;
                  return (
                    <div key={p.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <Package className="size-4 text-foam-ink" aria-hidden />
                      <span className="font-semibold">{nameOf(p, locale)}</span>
                      <span className="text-muted-foreground">
                        {t("packs.left", { left: packLeft(p), quota: p.quota })}
                        {p.expiresAt ? ` · ${t("packs.until", { date: fmtDate(new Date(p.expiresAt), locale) })}` : ""}
                      </span>
                      {take > 0 ? <Pill tone="good">{t("packs.thisOrder", { count: take })}</Pill> : null}
                    </div>
                  );
                })}
                <div className="flex flex-wrap items-center gap-3">
                  {packs.length > 0 ? (
                    <label className="me-auto flex min-h-11 items-center gap-3">
                      <Switch checked={usePacks} onCheckedChange={setUsePacks} />
                      <span className="font-medium">{t("packs.use")}</span>
                    </label>
                  ) : (
                    <span className="me-auto text-sm text-muted-foreground">{t("packs.none")}</span>
                  )}
                  {plans.length > 0 ? (
                    <SellPackDialog
                      customerId={customer.c.id}
                      plans={plans}
                      onSold={(pack) => {
                        setCustomer({ kind: "existing", c: { ...customer.c, packs: [...packs, pack] } });
                        setUsePacks(true);
                      }}
                      trigger={
                        <Button variant="outline" className="h-11">
                          <Package /> {t("packs.sell")}
                        </Button>
                      }
                    />
                  ) : null}
                </div>
              </div>
            ) : null}
            <label className="flex min-h-11 items-center gap-3">
              <Switch checked={express} onCheckedChange={setExpress} />
              <span className="font-medium">{t("reception.express")}</span>
              {express ? <Pill tone="warn">{t("common.express")}</Pill> : null}
            </label>
            <div className="grid gap-2">
              <Label htmlFor="due">{t("reception.dueAt")}</Label>
              <Input
                id="due"
                type="datetime-local"
                className="h-11"
                dir="ltr"
                value={due}
                onChange={(e) => setDueEdited(e.target.value || null)}
              />
            </div>
            {capacity.data && capacity.data.capacity > 0 ? <CapacityGauge {...capacity.data} adds={pieces} /> : null}
            {capacity.data && capacity.data.capacity > 0 && pieces > 0 && capacity.data.count + pieces > capacity.data.capacity ? (
              <Callout tone="warn">
                {t("capacity.warning", { count: capacity.data.count, adds: pieces, capacity: capacity.data.capacity })}
              </Callout>
            ) : null}
            {pickup ? <Callout tone="info">{t("deliveries.fromPickup", { fee: fromMillimes(pickup.feeM) })}</Callout> : null}
            <div className="grid gap-2">
              <label className="flex min-h-11 items-center gap-3">
                <Switch checked={back} onCheckedChange={setBack} />
                <span className="font-medium">{t("deliveries.returnSwitch")}</span>
                {deliveryFeeM > 0 ? (
                  <Pill tone="info">
                    +<Ltr>{fromMillimes(deliveryFeeM)}</Ltr>
                  </Pill>
                ) : null}
              </label>
              {back ? (
                <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_11rem]">
                  <Input aria-label={t("deliveries.address")} placeholder={t("deliveries.address")} className="h-11" value={addrValue} onChange={(e) => setBackAddr(e.target.value)} />
                  <Input aria-label={t("deliveries.date")} type="date" dir="ltr" className="h-11" min={today} value={dateValue} onChange={(e) => setBackDate(e.target.value)} />
                </div>
              ) : null}
            </div>
            {business ? (
              <Callout tone="info">{t("reception.onInvoice", { percent: business.discountPercent })}</Callout>
            ) : null}
            <div className={cn("grid gap-2", business && "hidden")}>
              <span className="text-sm font-medium">{t("reception.payment")}</span>
              <div className="flex flex-wrap gap-2">
                {(["now", "deposit", "later"] as const).map((m) => (
                  <Chip key={m} pressed={payMode === m} onClick={() => setPayMode(m)}>
                    {t(`reception.pay.${m}`)}
                  </Chip>
                ))}
              </div>
              {payMode !== "later" ? (
                <div className="flex flex-wrap items-center gap-2">
                  {payMode === "deposit" ? (
                    <Input
                      aria-label={t("reception.depositAmount")}
                      placeholder={t("reception.depositAmount")}
                      inputMode="decimal"
                      dir="ltr"
                      className="h-11 w-32 tnum"
                      value={deposit}
                      onChange={(e) => setDeposit(e.target.value.replace(/[^\d.]/g, ""))}
                    />
                  ) : null}
                  <Chip pressed={method === "CASH"} onClick={() => setMethod("CASH")}>
                    {t("payment.CASH")}
                  </Chip>
                  <Chip pressed={method === "CARD"} onClick={() => setMethod("CARD")}>
                    {t("payment.CARD")}
                  </Chip>
                </div>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="paper">{t("reception.paperTicket")}</Label>
                <Input id="paper" inputMode="numeric" dir="ltr" className="h-11" value={paperNo} maxLength={20} onChange={(e) => setPaperNo(e.target.value)} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="discount">{t("reception.discount")}</Label>
                <Input
                  id="discount"
                  inputMode="decimal"
                  dir="ltr"
                  className="h-11 tnum"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value.replace(/[^\d.]/g, ""))}
                />
              </div>
            </div>
            {needsPin ? (
              <div className="grid gap-2">
                <Label htmlFor="mpin">{t("reception.managerPin")}</Label>
                <Input
                  id="mpin"
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={4}
                  dir="ltr"
                  className="h-11 w-32"
                  value={managerPin}
                  onChange={(e) => setManagerPin(e.target.value.replace(/\D/g, ""))}
                />
                <p className="text-sm text-muted-foreground">{t("reception.managerPinHint")}</p>
              </div>
            ) : null}
            <label className="flex min-h-11 items-center gap-3">
              <Checkbox checked={inspected} onCheckedChange={(v) => setInspected(v === true)} className="size-6" />
              <span>{hasConditions ? t("reception.inspectedWithRemarks") : t("reception.inspectedNoRemarks")}</span>
            </label>
            <div className="flex flex-wrap items-end gap-3 border-t pt-4">
              <div className="me-auto">
                <p className="text-sm text-muted-foreground">{t("reception.total")}</p>
                <p className="text-2xl font-bold">
                  <Ltr>{fromMillimes(total)}</Ltr> <span className="text-base font-medium">{t("common.currency")}</span>
                </p>
                {discountM > 0 || autoDiscountM > 0 || deliveryM > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {t("reception.subtotal")} <Ltr>{fromMillimes(subtotal)}</Ltr>
                    {autoDiscountM > 0 ? (
                      <>
                        {" · "}
                        {t("reception.clientDiscount", { percent: business!.discountPercent })} <Ltr>{`−${fromMillimes(autoDiscountM)}`}</Ltr>
                      </>
                    ) : null}
                    {deliveryM > 0 ? (
                      <>
                        {" · "}
                        {t("deliveries.fee")} <Ltr>{`+${fromMillimes(deliveryM)}`}</Ltr>
                      </>
                    ) : null}
                  </p>
                ) : null}
              </div>
              <Button className="h-14 px-6 text-base" disabled={pending || problems.length > 0} onClick={save}>
                {t("reception.saveAndPrint")}
              </Button>
            </div>
            {problems.length > 0 && (customer || lines.length) ? (
              <ul className="list-inside list-disc text-sm text-muted-foreground">
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            ) : null}
          </div>
        </Section>
      </div>
    </div>
  );
}

/** Details of one garment line in a dialog, so the ticket list stays one row per garment. */
function LineDialog({
  line,
  index,
  catalogue,
  onPatch,
  onClose,
}: {
  line: Line | null;
  index: number;
  catalogue: Catalogue;
  onPatch: (key: number, p: Partial<Line>) => void;
  onClose: () => void;
}) {
  const t = useTranslations();
  const g = line ? catalogue.garments.find((x) => x.id === line.garmentTypeId) : undefined;
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  return (
    <Dialog open={!!line && !!g} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pill className="tnum">{index + 1}</Pill>
            {g ? <GarmentIcon name={g.icon} className="size-5 text-primary" /> : null}
            {g?.name}
          </DialogTitle>
        </DialogHeader>
        {line && g ? (
          <div className="grid gap-3">
            <Field label={t("reception.service")}>
              {catalogue.services
                .filter((s) => g.prices[s.id] !== undefined)
                .map((s) => (
                  <Chip key={s.id} pressed={line.serviceId === s.id} onClick={() => onPatch(line.key, { serviceId: s.id })}>
                    {s.name}
                  </Chip>
                ))}
            </Field>
            <Field label={t("reception.colour")}>
              {Object.keys(COLOURS).map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={line.colour === c}
                  aria-label={t(`colours.${c}`)}
                  title={t(`colours.${c}`)}
                  onClick={() => onPatch(line.key, { colour: c })}
                  className={cn("grid size-11 place-items-center rounded-full border-2 border-transparent", line.colour === c && "border-primary")}
                >
                  <Swatch colour={c} className="size-7" />
                </button>
              ))}
              {line.colour ? <span className="self-center text-sm font-medium">{t(`colours.${line.colour}`)}</span> : null}
            </Field>
            <Field label={t("reception.conditions")}>
              {CONDITIONS.map((c) => (
                <Chip key={c} tone="bad" pressed={line.conditions.includes(c)} onClick={() => onPatch(line.key, { conditions: toggle(line.conditions, c) })}>
                  {t(`conditions.${c}`)}
                </Chip>
              ))}
            </Field>
            <Field label={t("reception.instructions")}>
              {INSTRUCTIONS.map((c) => (
                <Chip key={c} pressed={line.instructions.includes(c)} onClick={() => onPatch(line.key, { instructions: toggle(line.instructions, c) })}>
                  {t(`instructions.${c}`)}
                </Chip>
              ))}
            </Field>
            <Input
              aria-label={t("reception.note")}
              placeholder={t("reception.notePlaceholder")}
              className="h-11"
              maxLength={200}
              value={line.note}
              onChange={(e) => onPatch(line.key, { note: e.target.value })}
            />
            <Field label={t("photos.title")}>
              {line.photos.map((p) => (
                <span key={p.id} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local blob, not a file Next can optimise */}
                  <img src={p.url} alt={t("photos.alt")} className="size-16 rounded-lg border object-cover" />
                  <button
                    type="button"
                    aria-label={t("common.remove")}
                    className="absolute -end-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-foreground text-background"
                    onClick={() => {
                      URL.revokeObjectURL(p.url);
                      onPatch(line.key, { photos: line.photos.filter((x) => x.id !== p.id) });
                    }}
                  >
                    <X className="size-3.5" />
                  </button>
                </span>
              ))}
              {line.photos.length < MAX_PHOTOS ? (
                <label className="flex size-16 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed text-xs text-muted-foreground hover:border-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
                  <Camera className="size-5" aria-hidden />
                  {t("photos.add")}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    multiple
                    className="sr-only"
                    onChange={async (e) => {
                      const files = [...(e.target.files ?? [])].slice(0, MAX_PHOTOS - line.photos.length);
                      e.target.value = "";
                      const added: Line["photos"] = [];
                      for (const f of files) {
                        try {
                          const blob = await shrinkImage(f);
                          added.push({ id: nextPhotoKey++, blob, url: URL.createObjectURL(blob) });
                        } catch {
                          toast.error(t("errors.photo_invalid"));
                        }
                      }
                      if (added.length) onPatch(line.key, { photos: [...line.photos, ...added] });
                    }}
                  />
                </label>
              ) : null}
            </Field>
          </div>
        ) : null}
        <DialogFooter>
          <Button className="h-12 w-full sm:w-auto" onClick={onClose}>
            <Check /> {t("reception.lineDone")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

function CustomerPicker({ customer, onChange }: { customer: Customer | null; onChange: (c: Customer | null) => void }) {
  const t = useTranslations();
  const [q, setQ] = useState("");
  const [newName, setNewName] = useState("");
  const dq = useDebounced(q.trim(), 200);
  const enabled = dq.replace(/\D/g, "").length >= 3 || (/\D/.test(dq) && dq.length >= 2);
  const { data, isFetching } = useQuery({
    queryKey: ["customers", dq],
    enabled,
    queryFn: async () => {
      const r = await fetch(`/api/customers?q=${encodeURIComponent(dq)}`);
      if (!r.ok) throw new Error("search failed");
      return (await r.json()) as { customers: FoundCustomer[] };
    },
  });
  const phone = normalizePhone(q);
  const exact = useMemo(() => data?.customers.find((c) => c.phone === phone), [data, phone]);

  if (customer) {
    const ready = customer.kind === "existing" ? customer.c.orders : [];
    return (
      <Section title={t("reception.customer")}>
        <div className="flex flex-wrap items-center gap-3">
          <UserRound className="size-5 text-primary" />
          <div className="me-auto">
            <p className="flex flex-wrap items-center gap-2 font-semibold">
              {customer.kind === "existing" ? customer.c.name : customer.name}
              {customer.kind === "existing" && customer.c.isBusiness ? <Pill tone="info">{t("customers.business")}</Pill> : null}
            </p>
            <p className="text-sm text-muted-foreground">
              <Ltr>{customer.kind === "existing" ? customer.c.phone : customer.phone}</Ltr>
              {customer.kind === "new" ? ` · ${t("reception.newCustomer")}` : null}
            </p>
          </div>
          <Button variant="outline" className="h-11" onClick={() => onChange(null)}>
            {t("common.change")}
          </Button>
        </div>
        {ready.length ? (
          <Callout tone="warn" className="mt-3">
            {t("reception.readyWaiting", { count: ready.length })}{" "}
            {ready.map((o, i) => (
              <span key={o.orderNumber}>
                {i ? ", " : ""}
                <Ltr>{o.orderNumber}</Ltr>
                {o.rackSlot ? (
                  <>
                    {" "}(<Ltr>{o.rackSlot}</Ltr>)
                  </>
                ) : null}
              </span>
            ))}
          </Callout>
        ) : null}
      </Section>
    );
  }

  return (
    <Section title={t("reception.customer")}>
      <Label htmlFor="cust-q" className="mb-2">
        {t("reception.phoneOrName")}
      </Label>
      <div className="relative">
        <Search className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          id="cust-q"
          autoFocus
          inputMode="tel"
          autoComplete="off"
          placeholder="20 000 001"
          className="h-12 ps-11 text-lg"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <div className="mt-3 grid gap-2" aria-live="polite">
        {enabled && data?.customers.length
          ? data.customers.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onChange({ kind: "existing", c })}
                className="flex min-h-14 items-center gap-3 rounded-xl border bg-card px-3 py-2 text-start hover:border-primary"
              >
                <span className="me-auto">
                  <span className="block font-semibold">{c.name}</span>
                  <Ltr className="text-sm text-muted-foreground">{c.phone}</Ltr>
                </span>
                {c.orders.length ? <Pill tone="warn">{t("reception.readyBadge", { count: c.orders.length })}</Pill> : null}
              </button>
            ))
          : null}
        {enabled && !isFetching && data && !data.customers.length ? (
          <p className="text-sm text-muted-foreground">{t("reception.noCustomer")}</p>
        ) : null}
        {!phone && q.trim() ? (
          <p className="text-sm text-muted-foreground">{t("reception.phoneHint")}</p>
        ) : null}
        {phone && !exact ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed p-3">
            <Input
              aria-label={t("reception.newCustomerName")}
              placeholder={t("reception.newCustomerName")}
              className="h-11 min-w-40 flex-1"
              value={newName}
              maxLength={100}
              onChange={(e) => setNewName(e.target.value)}
            />
            <Button className="h-11" disabled={!newName.trim()} onClick={() => onChange({ kind: "new", name: newName.trim(), phone })}>
              <Plus /> {t("reception.addCustomer")}
            </Button>
          </div>
        ) : null}
      </div>
    </Section>
  );
}

/** How full the chosen due day already is (booked) and what this order adds; turns orange near the limit, red past it. */
function CapacityGauge({ capacity, count, adds }: { capacity: number; count: number; adds: number }) {
  const t = useTranslations();
  const total = count + adds;
  const pct = (n: number) => `${Math.min(100, (n / capacity) * 100)}%`;
  const tone = total > capacity ? "bg-bad" : total >= capacity * 0.85 ? "bg-warn" : "bg-primary";
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline gap-2 text-sm">
        <span className="me-auto text-muted-foreground">{t("capacity.gauge")}</span>
        <Ltr className="font-semibold tnum">
          {total} / {capacity}
        </Ltr>
      </div>
      <div
        className="relative h-2.5 overflow-hidden rounded-full bg-muted"
        role="meter"
        aria-label={t("capacity.gauge")}
        aria-valuemin={0}
        aria-valuemax={capacity}
        aria-valuenow={total}
      >
        <div className={cn("absolute inset-y-0 start-0 rounded-full opacity-45 transition-[width] duration-500", tone)} style={{ width: pct(total) }} />
        <div className={cn("absolute inset-y-0 start-0 rounded-full transition-[width] duration-500", tone)} style={{ width: pct(count) }} />
      </div>
    </div>
  );
}

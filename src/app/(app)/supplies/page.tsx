import { getLocale, getTranslations } from "next-intl/server";
import { AlertTriangle, Boxes, ShoppingCart } from "lucide-react";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { nameOf } from "@/i18n/config";
import { fmtDateTime } from "@/lib/format";
import { fromMillimes, localDateKey, toMillimes } from "@/lib/rules";
import { monthRange } from "@/lib/invoice";
import { Ltr, PageHeader, Pill, Section } from "@/components/bits";
import { Stat } from "@/components/stat";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SupplyActions, SupplyItemDialog, type SupplyRow } from "./supplies-client";
import { cn } from "@/lib/utils";

export const metadata = { title: "Supplies" };

// Quantities are Decimal(12,3): show without trailing zeros ("12.5", not "12.500").
const qty = (v: { toString(): string }) => String(Number(v.toString()));

export default async function SuppliesPage() {
  const user = await requirePage("supplies.manage");
  const t = await getTranslations();
  const locale = await getLocale();
  const db = tenantDb(user.tenantId);
  const now = new Date();
  const { start, end } = monthRange(localDateKey(now).slice(0, 7));
  const [items, categories, moves, purchases] = await Promise.all([
    db.supplyItem.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] }),
    db.expenseCategory.findMany({ where: { active: true }, orderBy: { nameEn: "asc" } }),
    db.supplyMovement.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { item: { select: { name: true, unit: true } }, user: { select: { name: true } }, expense: { select: { amount: true } } },
    }),
    db.supplyMovement.findMany({ where: { type: "PURCHASE", createdAt: { gte: start, lt: end } }, include: { expense: { select: { amount: true } } } }),
  ]);
  const low = (i: (typeof items)[number]) => i.active && Number(i.quantity) <= Number(i.minQuantity);
  const lowItems = items.filter(low);
  const sorted = [...lowItems, ...items.filter((i) => !low(i))];
  const spent = purchases.reduce((a, p) => a + toMillimes(p.expense?.amount ?? 0), 0);
  const cats = categories.map((c) => ({ id: c.id, label: nameOf(c, locale) }));
  // Default purchase category: one that looks like detergents/supplies, else the first.
  const supplyCat = cats.find((c) => /detergent|منظف|nettoyage/i.test(c.label));
  const ordered = supplyCat ? [supplyCat, ...cats.filter((c) => c !== supplyCat)] : cats;
  const today = localDateKey(now);

  return (
    <div className="grid gap-4">
      <PageHeader title={t("supplies.title")}>
        <SupplyItemDialog row={null} />
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat accent={1} icon={Boxes} label={t("supplies.items")} value={items.filter((i) => i.active).length} />
        <Stat
          accent={2}
          icon={AlertTriangle}
          label={t("supplies.lowCount")}
          value={lowItems.length}
          badge={lowItems.length ? { tone: "bad", icon: AlertTriangle, text: lowItems.map((i) => i.name).join(" · ") } : undefined}
        />
        <Stat accent={3} icon={ShoppingCart} label={t("supplies.spentMonth")} value={fromMillimes(spent)} unit={t("common.currency")} />
      </div>

      <Section title={t("supplies.stock")}>
        {items.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">{t("supplies.none")}</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("supplies.name")}</TableHead>
                  <TableHead className="text-end">{t("supplies.inStockCol")}</TableHead>
                  <TableHead className="text-end">{t("supplies.min")}</TableHead>
                  <TableHead>{t("orders.cols.status")}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.map((i) => {
                  const row: SupplyRow = { id: i.id, name: i.name, unit: i.unit, quantity: qty(i.quantity), minQuantity: qty(i.minQuantity), active: i.active };
                  return (
                    <TableRow key={i.id} className={i.active ? "" : "text-muted-foreground"}>
                      <TableCell className="font-medium">{i.name}</TableCell>
                      <TableCell className={cn("text-end text-base font-semibold", low(i) && "text-bad")}>
                        <Ltr>{row.quantity}</Ltr> <span className="text-xs font-normal text-muted-foreground">{i.unit}</span>
                      </TableCell>
                      <TableCell className="text-end text-muted-foreground">
                        <Ltr>{row.minQuantity}</Ltr>
                      </TableCell>
                      <TableCell>
                        {!i.active ? (
                          <Pill>{t("settings.inactive")}</Pill>
                        ) : low(i) ? (
                          <Pill tone="bad">
                            <AlertTriangle className="size-3.5" aria-hidden /> {t("supplies.low")}
                          </Pill>
                        ) : (
                          <Pill tone="good">{t("supplies.ok")}</Pill>
                        )}
                      </TableCell>
                      <TableCell className="text-end">
                        <SupplyActions row={row} categories={ordered} today={today} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </Section>

      <Section title={t("supplies.history")}>
        {moves.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t("supplies.noMoves")}</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("supplies.date")}</TableHead>
                  <TableHead>{t("supplies.name")}</TableHead>
                  <TableHead>{t("supplies.type")}</TableHead>
                  <TableHead className="text-end">{t("supplies.quantity")}</TableHead>
                  <TableHead className="text-end">{t("supplies.cost")}</TableHead>
                  <TableHead>{t("supplies.by")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {moves.map((m) => {
                  const d = Number(m.delta);
                  return (
                    <TableRow key={m.id}>
                      <TableCell>
                        <bdi>{fmtDateTime(m.createdAt, locale)}</bdi>
                      </TableCell>
                      <TableCell>{m.item.name}</TableCell>
                      <TableCell>
                        <Pill tone={m.type === "PURCHASE" ? "good" : m.type === "USE" ? "info" : "neutral"}>{t(`supplies.move.${m.type}`)}</Pill>
                      </TableCell>
                      <TableCell className={cn("text-end font-semibold", d < 0 ? "text-bad" : "text-good")}>
                        <Ltr>{`${d > 0 ? "+" : ""}${d}`}</Ltr> <span className="text-xs font-normal text-muted-foreground">{m.item.unit}</span>
                      </TableCell>
                      <TableCell className="text-end">{m.expense ? <Ltr>{fromMillimes(toMillimes(m.expense.amount))}</Ltr> : "—"}</TableCell>
                      <TableCell className="text-muted-foreground">{m.user.name}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </Section>
    </div>
  );
}

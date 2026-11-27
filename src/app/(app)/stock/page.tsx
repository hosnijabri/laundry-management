import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { AlertTriangle, Boxes, PackageCheck, PackageOpen, ShoppingBag } from "lucide-react";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { nameOf } from "@/i18n/config";
import { PERIODS, periodRange } from "@/lib/period";
import { loadStock, type StockRow } from "@/lib/stock";
import { fmtDate } from "@/lib/format";
import { localDateKey } from "@/lib/rules";
import { PageHeader, Section } from "@/components/bits";
import { Stat } from "@/components/stat";
import { GarmentIcon } from "@/components/garment-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export const metadata = { title: "Stock" };

// In-shop pieces by state. Status colours, always shown with a text legend.
const PARTS = [
  { key: "waiting", cls: "bg-muted-foreground/45" },
  { key: "processing", cls: "bg-info" },
  { key: "onHold", cls: "bg-bad" },
  { key: "ready", cls: "bg-good" },
] as const;

const chip = (on: boolean) =>
  cn(
    "inline-flex min-h-11 items-center rounded-full border bg-card px-3.5 text-sm transition-colors hover:border-primary/60",
    on && "border-primary bg-accent font-semibold text-accent-foreground",
  );

export default async function StockPage({ searchParams }: PageProps<"/stock">) {
  const user = await requirePage("dashboard.view");
  const t = await getTranslations();
  const locale = await getLocale();
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const period = (PERIODS as readonly string[]).includes(one("period") ?? "") ? one("period")! : "7d";
  const params = new URLSearchParams(Object.entries({ period, from: one("from"), to: one("to") }).filter(([, v]) => v) as [string, string][]);
  const { start, end } = periodRange(params, new Date());

  const db = tenantDb(user.tenantId);
  const workshops = await db.workshop.findMany({ orderBy: [{ sortOrder: "asc" }, { nameEn: "asc" }] });
  const workshop = workshops.find((w) => w.id === one("workshop")) ?? null;
  const { rows, totals } = await loadStock(db, { start, end }, locale, workshop?.id);

  const href = (p: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const merged = { period, from: one("from"), to: one("to"), workshop: workshop?.id, ...p };
    for (const [k, v] of Object.entries(merged)) if (v) q.set(k, v);
    return `/stock?${q}`;
  };
  const lastDay = new Date(end.getTime() - 1);

  return (
    <div className="grid gap-6">
      <PageHeader title={t("stock.title")}>
        <span className="text-sm text-muted-foreground">
          <bdi>{fmtDate(start, locale)}</bdi> – <bdi>{fmtDate(lastDay, locale)}</bdi>
        </span>
      </PageHeader>

      {/* Filters: period and workshop */}
      <div className="grid gap-3 rounded-2xl border border-border/70 bg-card p-3 shadow-card">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("dashboard.period")}>
          <span className="me-1 text-sm font-medium">{t("dashboard.period")}</span>
          {PERIODS.map((p) => (
            <Link key={p} href={href({ period: p })} aria-current={period === p ? "true" : undefined} className={chip(period === p)}>
              {t(`dashboard.periods.${p}`)}
            </Link>
          ))}
          {period === "custom" ? (
            <form action="/stock" className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="period" value="custom" />
              {workshop ? <input type="hidden" name="workshop" value={workshop.id} /> : null}
              <div className="grid gap-1">
                <Label htmlFor="from" className="text-xs">{t("dashboard.from")}</Label>
                <Input id="from" name="from" type="date" dir="ltr" className="h-11" defaultValue={localDateKey(start)} />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="to" className="text-xs">{t("dashboard.to")}</Label>
                <Input id="to" name="to" type="date" dir="ltr" className="h-11" defaultValue={localDateKey(lastDay)} />
              </div>
              <Button type="submit" variant="outline" className="h-11">
                {t("stock.apply")}
              </Button>
            </form>
          ) : null}
        </div>
        {workshops.length > 1 ? (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("settings.workshop")}>
            <span className="me-1 text-sm font-medium">{t("settings.workshop")}</span>
            <Link href={href({ workshop: "" })} aria-current={!workshop ? "true" : undefined} className={chip(!workshop)}>
              {t("settings.allWorkshops")}
            </Link>
            {workshops.map((w) => (
              <Link key={w.id} href={href({ workshop: w.id })} aria-current={workshop?.id === w.id ? "true" : undefined} className={chip(workshop?.id === w.id)}>
                {nameOf(w, locale)}
              </Link>
            ))}
          </div>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={ShoppingBag} label={t("stock.cols.received")} value={totals.received} note={t("stock.inPeriod")} />
        <Stat icon={PackageOpen} label={t("stock.cols.handed")} value={totals.handed} note={t("stock.inPeriod")} />
        <Stat
          icon={Boxes}
          label={t("stock.cols.inShop")}
          value={totals.inShop}
          badge={totals.onHold > 0 ? { tone: "bad", icon: AlertTriangle, text: t("dashboard.badge.onHold", { count: totals.onHold }) } : undefined}
          note={t("stock.rightNow")}
          href="/workshop"
        />
        <Stat icon={PackageCheck} label={t("stock.cols.ready")} value={totals.ready} note={t("stock.readyNote")} href="/collect" />
      </div>

      <Section title={t("stock.byType")}>
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-hidden>
          {PARTS.map((p) => (
            <span key={p.key} className="inline-flex items-center gap-1.5">
              <span className={cn("size-2.5 rounded-full", p.cls)} /> {t(`stock.cols.${p.key}`)}
            </span>
          ))}
        </div>
        {rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t("dashboard.noData")}</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("stock.cols.type")}</TableHead>
                  <TableHead className="text-end">{t("stock.cols.received")}</TableHead>
                  <TableHead className="text-end">{t("stock.cols.handed")}</TableHead>
                  <TableHead className="text-end">{t("stock.cols.inShop")}</TableHead>
                  <TableHead className="min-w-40">{t("stock.cols.composition")}</TableHead>
                  {PARTS.map((p) => (
                    <TableHead key={p.key} className="text-end">
                      {t(`stock.cols.${p.key}`)}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <span className="flex items-center gap-2 font-medium">
                        <GarmentIcon name={r.icon} className="size-5 text-primary" /> {r.name}
                      </span>
                      {!workshop && workshops.length > 1 ? <span className="block text-xs text-muted-foreground">{r.workshop}</span> : null}
                    </TableCell>
                    <TableCell className="text-end tnum">{r.received}</TableCell>
                    <TableCell className="text-end tnum">{r.handed}</TableCell>
                    <TableCell className="text-end font-semibold tnum">{r.inShop}</TableCell>
                    <TableCell>
                      <Composition row={r} label={t("stock.cols.composition")} names={PARTS.map((p) => t(`stock.cols.${p.key}`))} />
                    </TableCell>
                    {PARTS.map((p) => (
                      <TableCell key={p.key} className={cn("text-end tnum", r[p.key] === 0 && "text-muted-foreground")}>
                        {r[p.key]}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow className="font-semibold">
                  <TableCell>{t("stock.total")}</TableCell>
                  <TableCell className="text-end tnum">{totals.received}</TableCell>
                  <TableCell className="text-end tnum">{totals.handed}</TableCell>
                  <TableCell className="text-end tnum">{totals.inShop}</TableCell>
                  <TableCell>
                    <Composition row={totals} label={t("stock.cols.composition")} names={PARTS.map((p) => t(`stock.cols.${p.key}`))} />
                  </TableCell>
                  {PARTS.map((p) => (
                    <TableCell key={p.key} className="text-end tnum">
                      {totals[p.key]}
                    </TableCell>
                  ))}
                </TableRow>
              </TableFooter>
            </Table>
          </div>
        )}
        <p className="mt-3 text-sm text-muted-foreground">{t("stock.hint")}</p>
      </Section>
    </div>
  );
}

/** Thin segmented bar: what the in-shop pieces of this row are doing now. Numbers are in the columns beside it. */
function Composition({ row, label, names }: { row: Pick<StockRow, "inShop" | "waiting" | "processing" | "onHold" | "ready">; label: string; names: string[] }) {
  if (!row.inShop) return <span className="text-muted-foreground">—</span>;
  const summary = PARTS.map((p, i) => `${names[i]} ${row[p.key]}`).join(", ");
  return (
    <div role="img" aria-label={`${label}: ${summary}`} title={summary} className="flex h-2 w-full min-w-32 gap-0.5 overflow-hidden rounded-full" dir="ltr">
      {PARTS.map((p) =>
        row[p.key] ? <span key={p.key} className={cn("h-full first:rounded-s-full last:rounded-e-full", p.cls)} style={{ flexGrow: row[p.key] }} /> : null,
      )}
    </div>
  );
}

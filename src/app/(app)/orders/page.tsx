import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Search } from "lucide-react";
import { requirePage } from "@/lib/session";
import { prisma, tenantDb } from "@/lib/db";
import { ORDER_ROW_SELECT, toOrderRow } from "@/lib/orders-list";
import { parseLocalDate, toMillimes } from "@/lib/rules";
import { DAY } from "@/lib/period";
import { PageHeader, Section } from "@/components/bits";
import { OrdersTable } from "@/components/orders-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Orders" };

const STATUSES = ["ALL", "IN_PROGRESS", "ON_HOLD", "READY", "COLLECTED"] as const;
const PAGE = 50;

export default async function OrdersPage({ searchParams }: PageProps<"/orders">) {
  const user = await requirePage("order.create");
  const t = await getTranslations();
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const q = one("q");
  const status = (STATUSES as readonly string[]).includes(one("status")) ? one("status") : "ALL";
  const from = /^\d{4}-\d{2}-\d{2}$/.test(one("from")) ? one("from") : "";
  const to = /^\d{4}-\d{2}-\d{2}$/.test(one("to")) ? one("to") : "";
  const unpaid = one("unpaid") === "1";
  const limit = Math.min(1000, Math.max(PAGE, Number(one("limit")) || PAGE));

  const digits = q.replace(/\D/g, "");
  const where: Prisma.OrderWhereInput = {
    ...(status !== "ALL" ? { status: status as Prisma.OrderWhereInput["status"] } : {}),
    ...(from || to
      ? { receivedAt: { ...(from ? { gte: parseLocalDate(from) } : {}), ...(to ? { lt: new Date(parseLocalDate(to).getTime() + DAY) } : {}) } }
      : {}),
    // Column-to-column comparison: balance left to pay.
    ...(unpaid ? { paid: { lt: prisma.order.fields.total } } : {}),
    ...(q
      ? {
          OR: [
            { customer: { name: { contains: q, mode: "insensitive" } } },
            ...(digits.length >= 3 ? [{ customer: { phone: { contains: digits } } }] : []),
            ...(digits && digits.length <= 7 ? [{ orderNumber: Number(digits) }, { paperTicketNo: q }] : []),
          ],
        }
      : {}),
  };

  const db = tenantDb(user.tenantId);
  const [orders, agg] = await Promise.all([
    db.order.findMany({ where, orderBy: { receivedAt: "desc" }, take: limit, select: ORDER_ROW_SELECT }),
    db.order.aggregate({ where, _count: { _all: true }, _sum: { total: true, paid: true } }),
  ]);
  const now = new Date();
  const totalM = toMillimes(agg._sum.total ?? 0);
  const keep = (extra: Record<string, string>) =>
    `/orders?${new URLSearchParams(Object.entries({ q, status, from, to, unpaid: unpaid ? "1" : "", ...extra }).filter(([, v]) => v))}`;

  return (
    <div className="grid gap-4">
      <PageHeader title={t("orders.title")}>
        <Button asChild className="h-11">
          <Link href="/reception">{t("nav.reception")}</Link>
        </Button>
      </PageHeader>

      <form action="/orders" className="grid gap-3 rounded-2xl border border-border/70 bg-card p-4 shadow-card sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto] lg:items-end">
        <div className="grid gap-1.5">
          <Label htmlFor="q">{t("orders.search")}</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input id="q" name="q" defaultValue={q} className="h-11 ps-9" placeholder={t("orders.searchPlaceholder")} />
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="status">{t("orders.cols.status")}</Label>
          <select id="status" name="status" defaultValue={status} className="h-11 rounded-lg border border-input bg-card px-3 text-sm">
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === "ALL" ? t("orders.allStatuses") : t(`status.${s}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="from">{t("dashboard.from")}</Label>
          <Input id="from" name="from" type="date" dir="ltr" defaultValue={from} className="h-11" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="to">{t("dashboard.to")}</Label>
          <Input id="to" name="to" type="date" dir="ltr" defaultValue={to} className="h-11" />
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-1">
          <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
            <input type="checkbox" name="unpaid" value="1" defaultChecked={unpaid} className="size-5 accent-[var(--primary)]" />
            {t("orders.unpaidOnly")}
          </label>
          <Button type="submit" className="h-11">
            {t("orders.filter")}
          </Button>
          <Button asChild variant="ghost" className="h-11">
            <Link href="/orders">{t("orders.reset")}</Link>
          </Button>
        </div>
      </form>

      <Section>
        {orders.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">{t("orders.none")}</p>
        ) : (
          <>
            <OrdersTable
              rows={orders.map((o) => toOrderRow(o, now))}
              totals={{ count: agg._count._all, totalM, balanceM: Math.max(0, totalM - toMillimes(agg._sum.paid ?? 0)) }}
            />
            {agg._count._all > orders.length ? (
              <div className="mt-3 flex justify-center">
                <Button asChild variant="outline" className="h-11">
                  <Link href={keep({ limit: String(limit + PAGE) })} scroll={false}>
                    {t("orders.more", { shown: orders.length, total: agg._count._all })}
                  </Link>
                </Button>
              </div>
            ) : null}
          </>
        )}
      </Section>
    </div>
  );
}

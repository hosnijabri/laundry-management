import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Plus, Search } from "lucide-react";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { fmtDate } from "@/lib/format";
import { fromMillimes, toMillimes } from "@/lib/rules";
import { Ltr, PageHeader, Pill, Section } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CustomerDialog } from "./customer-form";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Customers" };
const PAGE = 50;

export default async function CustomersPage({ searchParams }: PageProps<"/customers">) {
  const user = await requirePage("order.create");
  const t = await getTranslations();
  const locale = await getLocale();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const business = sp.type === "business";
  const limit = Math.min(1000, Math.max(PAGE, Number(sp.limit) || PAGE));
  const digits = q.replace(/\D/g, "");

  const where: Prisma.CustomerWhereInput = {
    ...(business ? { isBusiness: true } : {}),
    ...(q
      ? { OR: [{ name: { contains: q, mode: "insensitive" } }, ...(digits.length >= 2 ? [{ phone: { contains: digits } }] : [])] }
      : {}),
  };
  const db = tenantDb(user.tenantId);
  const [customers, count] = await Promise.all([
    db.customer.findMany({ where, orderBy: { createdAt: "desc" }, take: limit }),
    db.customer.count({ where }),
  ]);
  const stats = await db.order.groupBy({
    by: ["customerId"],
    where: { customerId: { in: customers.map((c) => c.id) } },
    _count: { _all: true },
    _sum: { total: true, paid: true },
    _max: { receivedAt: true },
  });
  const statOf = (id: string) => stats.find((s) => s.customerId === id);
  const qs = (extra: Record<string, string>) =>
    `/customers?${new URLSearchParams(Object.entries({ q, type: business ? "business" : "", ...extra }).filter(([, v]) => v))}`;

  return (
    <div className="grid gap-4">
      <PageHeader title={t("customers.title")}>
        <CustomerDialog
          row={null}
          canTerms={can(user.role, "price.override")}
          trigger={
            <Button className="h-11">
              <Plus /> {t("customers.new")}
            </Button>
          }
        />
      </PageHeader>

      <form action="/customers" className="flex flex-wrap items-center gap-2 rounded-2xl border border-border/70 bg-card p-3 shadow-card">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" defaultValue={q} aria-label={t("customers.search")} placeholder={t("customers.search")} className="h-11 ps-9" />
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="type" value="business" defaultChecked={business} className="size-5 accent-[var(--primary)]" />
          {t("customers.businessOnly")}
        </label>
        <Button type="submit" className="h-11">
          {t("orders.filter")}
        </Button>
      </form>

      <Section>
        {customers.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">{t("customers.none")}</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("customers.name")}</TableHead>
                  <TableHead>{t("customers.phone")}</TableHead>
                  <TableHead className="text-end">{t("customers.orders")}</TableHead>
                  <TableHead className="text-end">{t("customers.billed")}</TableHead>
                  <TableHead className="text-end">{t("orders.cols.balance")}</TableHead>
                  <TableHead>{t("customers.lastVisit")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customers.map((c) => {
                  const s = statOf(c.id);
                  const billed = toMillimes(s?._sum.total ?? 0);
                  const balance = Math.max(0, billed - toMillimes(s?._sum.paid ?? 0));
                  return (
                    <TableRow key={c.id}>
                      <TableCell>
                        <Link href={`/customers/${c.id}`} className="font-semibold text-primary underline-offset-4 hover:underline">
                          <bdi>{c.name}</bdi>
                        </Link>
                        {c.isBusiness ? (
                          <span className="ms-2 inline-flex gap-1">
                            <Pill tone="info">{t("customers.business")}</Pill>
                            {c.discountPercent ? (
                              <Pill>
                                <Ltr>{`−${c.discountPercent}%`}</Ltr>
                              </Pill>
                            ) : null}
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <Ltr>{c.phone}</Ltr>
                      </TableCell>
                      <TableCell className="text-end tnum">{s?._count._all ?? 0}</TableCell>
                      <TableCell className="text-end">
                        <Ltr>{fromMillimes(billed)}</Ltr>
                      </TableCell>
                      <TableCell className="text-end">
                        {balance > 0 ? <Ltr className="font-semibold text-bad">{fromMillimes(balance)}</Ltr> : <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell>{s?._max.receivedAt ? <bdi>{fmtDate(s._max.receivedAt, locale)}</bdi> : "—"}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
        {count > customers.length ? (
          <div className="mt-3 flex justify-center">
            <Button asChild variant="outline" className="h-11">
              <Link href={qs({ limit: String(limit + PAGE) })} scroll={false}>
                {t("orders.more", { shown: customers.length, total: count })}
              </Link>
            </Button>
          </div>
        ) : null}
      </Section>
    </div>
  );
}

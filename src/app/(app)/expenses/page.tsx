import { getLocale, getTranslations } from "next-intl/server";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { nameOf } from "@/i18n/config";
import { fmtDate, money } from "@/lib/format";
import { fromMillimes, localDateKey, startOfLocalDay, toMillimes } from "@/lib/rules";
import { EmptyState, Ltr, PageHeader, Section } from "@/components/bits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ExpenseForm } from "./expense-form";

export const metadata = { title: "Expenses" };

export default async function ExpensesPage() {
  const user = await requirePage("expenses.manage");
  const t = await getTranslations();
  const locale = await getLocale();
  const db = tenantDb(user.tenantId);
  const since = new Date(startOfLocalDay(new Date()).getTime() - 29 * 86_400_000);
  const [categories, expenses] = await Promise.all([
    db.expenseCategory.findMany({ where: { active: true }, orderBy: { nameEn: "asc" } }),
    db.expense.findMany({
      where: { date: { gte: since } },
      orderBy: { date: "desc" },
      include: { category: true, createdBy: { select: { name: true } } },
    }),
  ]);
  const totals = new Map<string, number>();
  for (const e of expenses) {
    const k = nameOf(e.category, locale);
    totals.set(k, (totals.get(k) ?? 0) + toMillimes(e.amount));
  }
  const grand = [...totals.values()].reduce((a, b) => a + b, 0);

  return (
    <div className="grid gap-4">
      <PageHeader title={t("expenses.title")} />
      <Section title={t("expenses.add")}>
        <ExpenseForm categories={categories.map((c) => ({ id: c.id, name: nameOf(c, locale) }))} today={localDateKey(new Date())} />
      </Section>
      <Section title={t("expenses.last30")} actions={<span className="font-semibold"><Ltr>{fromMillimes(grand)}</Ltr> {t("common.currency")}</span>}>
        {totals.size ? (
          <ul className="mb-4 flex flex-wrap gap-2 text-sm">
            {[...totals.entries()].map(([name, m]) => (
              <li key={name} className="rounded-full bg-muted px-3 py-1">
                {name} <Ltr className="font-semibold">{fromMillimes(m)}</Ltr>
              </li>
            ))}
          </ul>
        ) : null}
        {expenses.length === 0 ? (
          <EmptyState title={t("expenses.none")} />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("expenses.date")}</TableHead>
                  <TableHead>{t("expenses.category")}</TableHead>
                  <TableHead>{t("expenses.note")}</TableHead>
                  <TableHead>{t("cash.by")}</TableHead>
                  <TableHead className="text-end">{t("expenses.amount")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {expenses.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell>{fmtDate(e.date, locale)}</TableCell>
                    <TableCell>{nameOf(e.category, locale)}</TableCell>
                    <TableCell className="max-w-64 truncate">{e.note}</TableCell>
                    <TableCell>{e.createdBy.name}</TableCell>
                    <TableCell className="text-end"><Ltr>{money(e.amount)}</Ltr></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Section>
    </div>
  );
}

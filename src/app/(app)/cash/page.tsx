import { getLocale, getTranslations } from "next-intl/server";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { fmtDateTime, money } from "@/lib/format";
import { fromMillimes, toMillimes } from "@/lib/rules";
import { Callout, EmptyState, Ltr, PageHeader, Section } from "@/components/bits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CloseCashForm, OpenCashForm } from "./cash-forms";

export const metadata = { title: "Cash" };

export default async function CashPage() {
  const user = await requirePage("cash.manage");
  const t = await getTranslations();
  const locale = await getLocale();
  const db = tenantDb(user.tenantId);
  const sessions = await db.cashSession.findMany({
    orderBy: { openedAt: "desc" },
    take: 15,
    include: { openedBy: { select: { name: true } }, closedBy: { select: { name: true } } },
  });
  const open = sessions.find((s) => !s.closedAt) ?? null;
  let cashIn = 0;
  let cardIn = 0;
  let refunds = 0;
  if (open) {
    const pays = await db.payment.groupBy({
      by: ["method"],
      where: { cashSessionId: open.id },
      _sum: { amount: true },
    });
    cashIn = toMillimes(pays.find((p) => p.method === "CASH")?._sum.amount ?? 0);
    const neg = await db.payment.aggregate({ where: { cashSessionId: open.id, amount: { lt: 0 } }, _sum: { amount: true } });
    refunds = -toMillimes(neg._sum.amount ?? 0);
    const card = await db.payment.aggregate({
      where: { method: "CARD", createdAt: { gte: open.openedAt } },
      _sum: { amount: true },
    });
    cardIn = toMillimes(card._sum.amount ?? 0);
  }
  const expected = open ? toMillimes(open.openingAmount) + cashIn : 0;

  return (
    <div className="grid gap-4">
      <PageHeader title={t("cash.title")} />
      {open ? (
        <Section title={t("cash.openSession")}>
          <p className="mb-3 text-sm text-muted-foreground">
            {t("cash.openedBy", { name: open.openedBy.name, date: fmtDateTime(open.openedAt, locale) })}
          </p>
          <dl className="mb-4 grid max-w-md grid-cols-2 gap-y-1">
            <dt className="text-muted-foreground">{t("cash.opening")}</dt>
            <dd className="text-end"><Ltr>{money(open.openingAmount)}</Ltr></dd>
            <dt className="text-muted-foreground">{t("cash.cashIn")}</dt>
            <dd className="text-end"><Ltr>{fromMillimes(cashIn + refunds)}</Ltr></dd>
            {refunds ? (
              <>
                <dt className="text-muted-foreground">{t("cash.refunds")}</dt>
                <dd className="text-end"><Ltr>-{fromMillimes(refunds)}</Ltr></dd>
              </>
            ) : null}
            <dt className="font-semibold">{t("cash.expected")}</dt>
            <dd className="text-end text-lg font-bold"><Ltr>{fromMillimes(expected)}</Ltr></dd>
            <dt className="text-muted-foreground">{t("cash.cardIn")}</dt>
            <dd className="text-end"><Ltr>{fromMillimes(cardIn)}</Ltr></dd>
          </dl>
          <CloseCashForm sessionId={open.id} expectedM={expected} />
        </Section>
      ) : (
        <Section title={t("cash.noSession")}>
          <Callout tone="warn" className="mb-3">{t("cash.noSessionHint")}</Callout>
          <OpenCashForm />
        </Section>
      )}

      <Section title={t("cash.history")}>
        {sessions.filter((s) => s.closedAt).length === 0 ? (
          <EmptyState title={t("cash.noHistory")} />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("cash.closedAt")}</TableHead>
                  <TableHead>{t("cash.by")}</TableHead>
                  <TableHead className="text-end">{t("cash.opening")}</TableHead>
                  <TableHead className="text-end">{t("cash.expected")}</TableHead>
                  <TableHead className="text-end">{t("cash.counted")}</TableHead>
                  <TableHead className="text-end">{t("cash.difference")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessions
                  .filter((s) => s.closedAt)
                  .map((s) => {
                    const diff = toMillimes(s.countedAmount ?? 0) - toMillimes(s.expectedAmount);
                    return (
                      <TableRow key={s.id}>
                        <TableCell>{fmtDateTime(s.closedAt!, locale)}</TableCell>
                        <TableCell>{s.closedBy?.name}</TableCell>
                        <TableCell className="text-end"><Ltr>{money(s.openingAmount)}</Ltr></TableCell>
                        <TableCell className="text-end"><Ltr>{money(s.expectedAmount)}</Ltr></TableCell>
                        <TableCell className="text-end"><Ltr>{money(s.countedAmount ?? 0)}</Ltr></TableCell>
                        <TableCell className={`text-end font-semibold ${diff < 0 ? "text-bad" : diff > 0 ? "text-warn" : "text-good"}`}>
                          <Ltr>{diff > 0 ? "+" : ""}{fromMillimes(diff)}</Ltr>
                        </TableCell>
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

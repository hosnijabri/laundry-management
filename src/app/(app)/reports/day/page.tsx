import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, ArrowRight, Banknote, HandCoins, MessageCircle, PackageCheck, Receipt, ShoppingBag, Trophy, Wallet } from "lucide-react";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { fromMillimes, isLate, localDateKey, parseLocalDate, toMillimes } from "@/lib/rules";
import { nameOf } from "@/i18n/config";
import { bonusRules } from "@/lib/bonus";
import { leaderboard } from "@/lib/team";
import { EmptyState, Ltr, PageHeader, Pill, Section } from "@/components/bits";
import { Stat } from "@/components/stat";
import { Button } from "@/components/ui/button";
import { PrintButton } from "./print-button";

export const metadata = { title: "Daily report" };

const DAY = 86_400_000;
const METHODS = ["CASH", "CARD", "TRANSFER", "CHEQUE"] as const;

/**
 * End-of-day report: what came in, what went out, the register, and who did the most, for one shop day (UTC+1).
 * "Send on WhatsApp" opens WhatsApp with the summary as text, so the owner can send it to themselves or a partner.
 */
export default async function DailyReportPage({ searchParams }: PageProps<"/reports/day">) {
  const user = await requirePage("dashboard.view");
  const t = await getTranslations();
  const locale = await getLocale();
  const db = tenantDb(user.tenantId);
  const now = new Date();
  const todayKey = localDateKey(now);
  const asked = (await searchParams).date;
  const key = typeof asked === "string" && /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= todayKey ? asked : todayKey;
  const start = parseLocalDate(key);
  const end = new Date(start.getTime() + DAY);
  const inDay = { gte: start, lt: end };
  const isToday = key === todayKey;

  const [tenant, received, handed, payments, expenses, sessions, active] = await Promise.all([
    db.tenant.findUniqueOrThrow({ where: { id: user.tenantId }, select: { name: true, bonusRules: true } }),
    db.order.findMany({ where: { receivedAt: inDay }, select: { total: true, _count: { select: { items: true } } } }),
    db.order.findMany({ where: { collectedAt: inDay }, select: { total: true, paid: true, credit: true } }),
    db.payment.findMany({ where: { createdAt: inDay }, select: { amount: true, method: true } }),
    db.expense.findMany({ where: { date: inDay }, include: { category: true }, orderBy: { createdAt: "asc" } }),
    db.cashSession.findMany({
      where: { OR: [{ openedAt: inDay }, { closedAt: inDay }] },
      orderBy: { openedAt: "asc" },
      include: { openedBy: { select: { name: true } }, closedBy: { select: { name: true } } },
    }),
    isToday
      ? db.order.findMany({ where: { collectedAt: null }, select: { status: true, dueAt: true, readyAt: true, collectedAt: true } })
      : Promise.resolve([]),
  ]);
  const board = await leaderboard(db, { start, end }, bonusRules(tenant.bonusRules));

  const sumM = (rows: { amount: unknown }[]) => rows.reduce((a, r) => a + toMillimes(r.amount as string), 0);
  const byMethod = Object.fromEntries(METHODS.map((m) => [m, sumM(payments.filter((p) => p.method === m))])) as Record<(typeof METHODS)[number], number>;
  const inM = sumM(payments);
  const outM = sumM(expenses);
  const billedM = received.reduce((a, o) => a + toMillimes(o.total), 0);
  const pieces = received.reduce((a, o) => a + o._count.items, 0);
  const unpaidOut = handed.filter((o) => toMillimes(o.total) > toMillimes(o.paid));
  const unpaidOutM = unpaidOut.reduce((a, o) => a + toMillimes(o.total) - toMillimes(o.paid), 0);
  const best = board[0]?.points ? board[0] : null;
  const late = active.filter((o) => isLate(o, now)).length;
  const ready = active.filter((o) => o.status === "READY").length;
  const cur = t("common.currency");
  const day = fmtDate(start, locale);

  // The same numbers as plain text for WhatsApp.
  const lines = [
    `*${t("report.waTitle", { shop: tenant.name, date: day })}*`,
    "",
    `${t("report.received")}: ${received.length} (${t("report.pieces", { count: pieces })}) · ${t("report.billed")} ${fromMillimes(billedM)} ${cur}`,
    `${t("report.handed")}: ${handed.length}`,
    "",
    `${t("report.moneyIn")}: ${fromMillimes(inM)} ${cur}`,
    ...METHODS.filter((m) => byMethod[m] !== 0).map((m) => `  · ${t(`payment.${m}`)}: ${fromMillimes(byMethod[m])}`),
    `${t("report.expenses")}: ${fromMillimes(outM)} ${cur}`,
    `${t("report.net")}: ${fromMillimes(inM - outM)} ${cur}`,
    ...(unpaidOut.length ? [`${t("report.unpaidOut")}: ${unpaidOut.length} · ${fromMillimes(unpaidOutM)} ${cur}`] : []),
    ...sessions
      .filter((s) => s.closedAt && s.countedAmount !== null)
      .map((s) => `${t("report.register")}: ${t("report.diff")} ${fromMillimes(toMillimes(s.countedAmount ?? 0) - toMillimes(s.expectedAmount))} ${cur}`),
    ...(isToday ? ["", `${t("report.readyNow")}: ${ready} · ${t("report.lateNow")}: ${late}`] : []),
    ...(best ? [`${t("report.best")}: ${best.name} (${best.points} ${t("team.pts")})`] : []),
  ];
  const wa = `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
  const prevKey = localDateKey(new Date(start.getTime() - DAY));
  const nextKey = localDateKey(new Date(start.getTime() + DAY));

  return (
    <div className="grid gap-4">
      <PageHeader title={t("report.title")}>
        <div className="no-print flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="icon" className="size-11" aria-label={t("report.prev")}>
            <Link href={`/reports/day?date=${prevKey}`}>
              <ArrowRight className="ltr:rotate-180" />
            </Link>
          </Button>
          <form action="/reports/day" className="flex items-center gap-2">
            <label htmlFor="report-date" className="sr-only">
              {t("report.date")}
            </label>
            <input id="report-date" name="date" type="date" dir="ltr" defaultValue={key} max={todayKey} className="h-11 rounded-xl border bg-card px-3 text-sm" />
            <Button type="submit" variant="outline" className="h-11">
              {t("report.show")}
            </Button>
          </form>
          {!isToday ? (
            <Button asChild variant="outline" size="icon" className="size-11" aria-label={t("report.next")}>
              <Link href={`/reports/day?date=${nextKey}`}>
                <ArrowLeft className="ltr:rotate-180" />
              </Link>
            </Button>
          ) : null}
          <a href={wa} target="_blank" rel="noopener noreferrer" className="lift inline-flex h-11 items-center gap-2 rounded-xl bg-[#1f8f4e] px-4 text-sm font-semibold text-white">
            <MessageCircle className="size-4" aria-hidden /> {t("report.send")}
          </a>
          <PrintButton />
        </div>
      </PageHeader>
      <p className="-mt-2 text-sm text-muted-foreground">
        <bdi>{day}</bdi>
        {isToday ? ` · ${t("report.sofar")}` : ""}
      </p>

      <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat accent={1} icon={Banknote} label={t("report.moneyIn")} value={fromMillimes(inM)} unit={cur} />
        <Stat accent={2} icon={Receipt} label={t("report.expenses")} value={fromMillimes(outM)} unit={cur} />
        <Stat accent={3} icon={Wallet} label={t("report.net")} value={fromMillimes(inM - outM)} unit={cur} />
        <Stat accent={5} icon={HandCoins} label={t("report.unpaidOut")} value={fromMillimes(unpaidOutM)} unit={cur} note={t("report.orders", { count: unpaidOut.length })} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title={t("report.activity")}>
          <dl className="grid gap-3 text-sm">
            <Row icon={ShoppingBag} label={t("report.received")} value={`${received.length} · ${t("report.pieces", { count: pieces })}`} />
            <Row icon={Receipt} label={t("report.billed")} value={`${fromMillimes(billedM)} ${cur}`} />
            <Row icon={PackageCheck} label={t("report.handed")} value={String(handed.length)} />
            {isToday ? (
              <>
                <Row icon={PackageCheck} label={t("report.readyNow")} value={String(ready)} />
                <Row icon={PackageCheck} label={t("report.lateNow")} value={String(late)} tone={late ? "bad" : undefined} />
              </>
            ) : null}
            {best ? <Row icon={Trophy} label={t("report.best")} value={`${best.name} · ${best.points} ${t("team.pts")}`} /> : null}
          </dl>
        </Section>

        <Section title={t("report.moneyIn")}>
          <dl className="grid gap-3 text-sm">
            {METHODS.map((m) => (
              <div key={m} className="flex items-center justify-between gap-2 border-b pb-2 last:border-0">
                <dt className="text-muted-foreground">{t(`payment.${m}`)}</dt>
                <dd className="font-semibold">
                  <Ltr>{fromMillimes(byMethod[m])}</Ltr>
                </dd>
              </div>
            ))}
            <div className="flex items-center justify-between gap-2">
              <dt className="font-semibold">{t("report.total")}</dt>
              <dd className="text-lg font-bold">
                <Ltr>{fromMillimes(inM)}</Ltr> <span className="text-xs font-medium text-muted-foreground">{cur}</span>
              </dd>
            </div>
          </dl>
        </Section>

        <Section title={t("report.register")}>
          {sessions.length === 0 ? (
            <EmptyState title={t("report.noRegister")} />
          ) : (
            <ul className="grid gap-2 text-sm">
              {sessions.map((s) => {
                const diffM = s.countedAmount === null ? null : toMillimes(s.countedAmount) - toMillimes(s.expectedAmount);
                return (
                  <li key={s.id} className="grid gap-1 rounded-xl border p-3">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{t("report.opened", { name: s.openedBy.name, at: fmtDateTime(s.openedAt, locale) })}</span>
                      {s.closedAt ? (
                        <Pill tone={diffM === 0 ? "good" : "warn"}>
                          {t("report.diff")} <Ltr>{fromMillimes(diffM ?? 0)}</Ltr>
                        </Pill>
                      ) : (
                        <Pill tone="info">{t("report.stillOpen")}</Pill>
                      )}
                    </p>
                    <p className="text-muted-foreground">
                      {t("report.opening")} <Ltr>{fromMillimes(toMillimes(s.openingAmount))}</Ltr>
                      {s.closedAt ? (
                        <>
                          {" · "}
                          {t("report.expected")} <Ltr>{fromMillimes(toMillimes(s.expectedAmount))}</Ltr> · {t("report.counted")}{" "}
                          <Ltr>{fromMillimes(toMillimes(s.countedAmount ?? 0))}</Ltr>
                        </>
                      ) : null}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        <Section title={t("report.expenses")}>
          {expenses.length === 0 ? (
            <EmptyState title={t("report.noExpenses")} />
          ) : (
            <ul className="grid gap-2 text-sm">
              {expenses.map((e) => (
                <li key={e.id} className="flex items-center gap-2 border-b pb-2 last:border-0">
                  <span className="me-auto">
                    {nameOf(e.category, locale)}
                    {e.note ? <span className="text-muted-foreground"> · {e.note}</span> : null}
                  </span>
                  <Ltr className="font-semibold">{fromMillimes(toMillimes(e.amount))}</Ltr>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}

function Row({ icon: Icon, label, value, tone }: { icon: typeof Banknote; label: string; value: string; tone?: "bad" }) {
  return (
    <div className="flex items-center gap-3 border-b pb-2 last:border-0">
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <dt className="me-auto text-muted-foreground">{label}</dt>
      <dd className={tone === "bad" ? "font-semibold text-bad" : "font-semibold"}>
        <bdi>{value}</bdi>
      </dd>
    </div>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Crown, Gift, History, Settings2, Trophy } from "lucide-react";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { can, homeFor } from "@/lib/permissions";
import { BONUS_ACTIONS, bonusRules, periodRange, type BonusPeriod } from "@/lib/bonus";
import { activityFeed, leaderboard } from "@/lib/team";
import { fmtDate, fmtDateTime, money } from "@/lib/format";
import { EmptyState, Ltr, PageHeader, Section } from "@/components/bits";
import { Chip } from "@/components/chip";
import { Bubbles } from "@/components/motion/bubbles";
import { CountUp } from "@/components/motion/count-up";
import { Avatar } from "@/components/avatar";
import { AwardButton } from "./award-button";
import { cn } from "@/lib/utils";

export const metadata = { title: "Team" };

const PERIODS = [
  { key: "now", offset: 0 },
  { key: "last", offset: -1 },
] as const;
const MEDAL = ["", "bg-[#f2b705] text-[#3d2c00]", "bg-[#c0c7d1] text-[#26303d]", "bg-[#cd7f4a] text-[#3a1f0b]"];

export default async function TeamPage({ searchParams }: PageProps<"/team">) {
  const user = await requirePage("team.view");
  const t = await getTranslations();
  const locale = await getLocale();
  const db = tenantDb(user.tenantId);
  const tenant = await db.tenant.findUniqueOrThrow({ where: { id: user.tenantId }, select: { bonusRules: true } });
  const rules = bonusRules(tenant.bonusRules);
  const owner = can(user.role, "bonus.manage");
  if (!owner && !rules.visibleToStaff) redirect(homeFor(user.role));

  const sp = await searchParams;
  const offset = sp.o === "-1" ? -1 : 0;
  const period: BonusPeriod = rules.period;
  const range = periodRange(period, new Date(), offset);
  const [board, feed, awards] = await Promise.all([
    leaderboard(db, range, rules),
    owner ? activityFeed(db, range, 50) : Promise.resolve([]),
    owner
      ? db.bonusAward.findMany({ orderBy: { createdAt: "desc" }, take: 20, include: { user: { select: { name: true } } } })
      : Promise.resolve([]),
  ]);
  const awardedHere = new Set(awards.filter((a) => a.periodStart.getTime() === range.start.getTime()).map((a) => a.userId));
  const max = Math.max(1, ...board.map((r) => r.points));
  const top = board.filter((r) => r.points > 0).slice(0, 3);
  const leaders = board.filter((r) => r.place === 1 && r.points > 0);
  const lastDay = new Date(range.end.getTime() - 1);

  return (
    <div className="grid gap-5">
      <PageHeader title={t("team.title")}>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("team.period")}>
          {PERIODS.map((p) => (
            <Chip key={p.key} pressed={offset === p.offset} asLink={`/team${p.offset ? "?o=-1" : ""}`}>
              {t(`team.periods.${period}.${p.key}`)}
            </Chip>
          ))}
          {owner ? (
            <Link href="/settings?tab=bonus" className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-primary hover:underline">
              <Settings2 className="size-4" aria-hidden /> {t("team.rules")}
            </Link>
          ) : null}
        </div>
      </PageHeader>

      {/* Prize banner + podium */}
      <section className="rise relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-(--hero-from) to-(--hero-to) px-5 pt-6 pb-0 text-white shadow-card sm:px-8">
        <Bubbles count={14} rise={220} tint="#ffffff" />
        <div className="relative flex flex-wrap items-start gap-3">
          <div className="me-auto">
            <h2 className="flex items-center gap-2 text-xl font-bold sm:text-2xl">
              <Trophy className="size-6 text-[#ffd84d]" aria-hidden /> {t("team.race")}
            </h2>
            <p className="mt-1 text-sm opacity-85">
              {fmtDate(range.start, locale)} – {fmtDate(lastDay, locale)}
            </p>
          </div>
          <p className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold ring-1 ring-white/25 backdrop-blur">
            <Gift className="size-4" aria-hidden />
            {t("team.prize")} <Ltr>{money(rules.prize)}</Ltr> {t("common.currency")}
          </p>
        </div>

        {top.length ? (
          <ol className="relative mx-auto mt-6 grid max-w-xl grid-cols-3 items-end gap-2 sm:gap-4" aria-label={t("team.podium")}>
            {[top[1], top[0], top[2]].map((r, i) => {
              if (!r) return <li key={i} />;
              const h = ["h-20", "h-28", "h-14"][i];
              return (
                <li key={r.id} className="flex flex-col items-center gap-2 text-center" style={{ "--i": [1, 0, 2][i] } as React.CSSProperties}>
                  {r.place === 1 ? <Crown className="drop-in size-7 text-[#ffd84d]" aria-hidden /> : null}
                  <Avatar name={r.name} className={cn("pop size-14 bg-white text-lg text-[#0f3a9e] ring-4 ring-white/30", r.place === 1 && "size-16")} />
                  <span className="max-w-full truncate text-sm font-semibold">{r.name}</span>
                  <span className="text-xs opacity-85">
                    <Ltr>
                      <CountUp value={r.points} />
                    </Ltr>{" "}
                    {t("team.pts")}
                  </span>
                  <span
                    className={cn("rise grid w-full place-items-start justify-center rounded-t-2xl pt-2 text-2xl font-black", h, MEDAL[r.place] ?? MEDAL[3])}
                    aria-label={t("team.placeN", { place: r.place })}
                  >
                    {r.place}
                  </span>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="relative py-10 text-center opacity-90">{t("team.noActivity")}</p>
        )}
      </section>

      {/* The race: one lane per player */}
      <Section title={t("team.lanes")}>
        {board.length === 0 ? (
          <EmptyState title={t("team.noPlayers")} />
        ) : (
          <ol className="stagger grid gap-3">
            {board.map((r) => {
              const me = r.id === user.id;
              // No points yet: no place, the token waits on the start line.
              const place = r.points > 0 ? r.place : null;
              return (
                <li key={r.id} className={cn("rise grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl p-2", me && "bg-accent ring-1 ring-primary/30")}>
                  <span className={cn("grid size-8 place-items-center rounded-full text-sm font-bold", (place && MEDAL[place]) || "bg-muted text-muted-foreground")}>{place ?? "–"}</span>
                  <div className="min-w-0">
                    <p className="mb-1 flex items-center gap-2 text-sm">
                      <span className="truncate font-semibold">{r.name}</span>
                      <span className="text-xs text-muted-foreground">{t(`roles.${r.role}`)}</span>
                      {me ? <span className="rounded-full bg-primary px-2 text-[11px] font-bold text-primary-foreground">{t("team.you")}</span> : null}
                    </p>
                    {/* Lane: water fills to the player's share of the leader's points; the machine token rides at its tip. */}
                    <div className="relative h-7 rounded-full bg-muted">
                      <div className="@container absolute inset-y-0 start-0" style={{ width: `max(1.75rem, ${(r.points / max) * 100}%)` }}>
                        <span className="lane-fill absolute inset-0 rounded-full bg-gradient-to-r from-foam/50 to-primary/70 rtl:bg-gradient-to-l" />
                        <span className="lane-token absolute inset-y-0 end-0 grid aspect-square place-items-center rounded-full bg-card text-primary shadow ring-2 ring-primary">
                          <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
                            <rect x="4" y="3" width="16" height="18" rx="3" className="fill-none stroke-current" strokeWidth="2" />
                            <circle cx="12" cy="13" r="4.5" className="fill-none stroke-current" strokeWidth="2" />
                            <circle cx="8" cy="6.5" r="1" className="fill-current" />
                          </svg>
                        </span>
                      </div>
                    </div>
                  </div>
                  <span className="min-w-14 text-end text-lg font-bold tnum">
                    <Ltr>
                      <CountUp value={r.points} />
                    </Ltr>
                    <span className="ms-1 text-xs font-medium text-muted-foreground">{t("team.pts")}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        {owner && leaders.length ? (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4">
            {leaders.map((l) =>
              awardedHere.has(l.id) ? (
                <span key={l.id} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-good-soft px-4 text-sm font-semibold text-good">
                  <Gift className="size-4" aria-hidden /> {t("team.awarded", { name: l.name })}
                </span>
              ) : (
                <AwardButton key={l.id} userId={l.id} name={l.name} points={l.points} period={period} offset={offset} prize={money(rules.prize)} />
              ),
            )}
          </div>
        ) : null}
      </Section>

      {owner ? (
        <>
          <Section title={t("team.breakdown")}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="py-2 text-start font-medium">{t("team.player")}</th>
                    {BONUS_ACTIONS.map((a) => (
                      <th key={a} className="py-2 text-end font-medium">
                        {t(`team.actions.${a}`)}
                        <span className="block text-[11px] font-normal">×{rules.points[a]}</span>
                      </th>
                    ))}
                    <th className="py-2 text-end font-semibold text-foreground">{t("team.pts")}</th>
                  </tr>
                </thead>
                <tbody>
                  {board.map((r) => (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="py-2.5 font-medium">{r.name}</td>
                      {BONUS_ACTIONS.map((a) => (
                        <td key={a} className={cn("py-2.5 text-end tnum", !r.counts[a] && "text-muted-foreground")}>
                          {r.counts[a] ?? 0}
                        </td>
                      ))}
                      <td className="py-2.5 text-end font-bold tnum">{r.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
            <Section title={t("team.feed")}>
              {feed.length === 0 ? (
                <EmptyState title={t("team.noActivity")} />
              ) : (
                <ol className="grid">
                  {feed.map((f, i) => (
                    <li key={i} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b py-2 last:border-0">
                      <Avatar name={f.user} className="size-8 text-xs" />
                      <p className="min-w-0 truncate text-sm">
                        <span className="font-semibold">{f.user}</span> · {t(`team.did.${f.action}`)}{" "}
                        {f.href ? (
                          <Link href={f.href} className="font-medium text-primary hover:underline">
                            <Ltr>{f.detail}</Ltr>
                          </Link>
                        ) : null}
                        {f.kind ? <span className="text-muted-foreground"> · {feedKind(t, f.action, f.kind)}</span> : null}
                      </p>
                      <time className="text-xs whitespace-nowrap text-muted-foreground" dateTime={f.at.toISOString()}>
                        {fmtDateTime(f.at, locale)}
                      </time>
                    </li>
                  ))}
                </ol>
              )}
            </Section>
            <Section title={t("team.history")} actions={<History className="size-4 text-muted-foreground" aria-hidden />}>
              {awards.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("team.noHistory")}</p>
              ) : (
                <ul className="grid gap-2">
                  {awards.map((a) => (
                    <li key={a.id} className="flex items-center gap-3 rounded-xl border p-2.5">
                      <Avatar name={a.user.name} className="size-9 text-xs" />
                      <div className="me-auto min-w-0">
                        <p className="truncate text-sm font-semibold">{a.user.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {fmtDate(a.periodStart, locale)} · {a.points} {t("team.pts")}
                          {a.note ? ` · ${a.note}` : ""}
                        </p>
                      </div>
                      <Ltr className="font-semibold tnum">{money(a.amount)}</Ltr>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>
        </>
      ) : null}
    </div>
  );
}

function feedKind(t: Awaited<ReturnType<typeof getTranslations>>, action: string, kind: string) {
  if (action === "move") return t(`stages.${kind}`);
  if (action === "delivery") return t(`deliveries.kind.${kind}`);
  return t(`settings.texts.${kind}`);
}

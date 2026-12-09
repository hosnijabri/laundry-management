import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { BellRing, CalendarDays, Trophy, Truck } from "lucide-react";
import { requirePage } from "@/lib/session";
import { can, type Action } from "@/lib/permissions";
import { fmtDate } from "@/lib/format";
import { BottomBar, Sidebar, UserMenu, type NavGroup } from "@/components/shell";
import { QuickSearch } from "@/components/quick-search";
import { Ltr } from "@/components/bits";
import { tenantDb } from "@/lib/db";
import { bonusRules, periodRange } from "@/lib/bonus";
import { leaderboard } from "@/lib/team";
import { IdleLock } from "@/components/idle-lock";

type Item = { href: string; key: string; label?: string; icon: NavGroup["links"][number]["icon"]; action: Action };

const NAV: { group: string; items: Item[] }[] = [
  {
    group: "main",
    items: [
      { href: "/dashboard", key: "dashboard", icon: "dashboard", action: "dashboard.view" },
      { href: "/stock", key: "stock", icon: "stock", action: "dashboard.view" },
      { href: "/team", key: "team", icon: "team", action: "team.view" },
    ],
  },
  {
    group: "daily",
    items: [
      { href: "/reception", key: "reception", icon: "reception", action: "order.create" },
      { href: "/collect", key: "collect", icon: "collect", action: "order.create" },
      { href: "/reminders", key: "reminders", icon: "reminders", action: "order.create" },
      { href: "/orders", key: "orders", icon: "orders", action: "order.create" },
      { href: "/customers", key: "customers", icon: "customers", action: "order.create" },
      { href: "/deliveries", key: "deliveries", icon: "deliveries", action: "delivery.run" },
      { href: "/workshop", key: "workshop", icon: "workshop", action: "garment.move" },
      { href: "/cash", key: "cash", icon: "cash", action: "cash.manage" },
    ],
  },
  {
    group: "finance",
    items: [
      { href: "/reports/day", key: "report", icon: "report", action: "dashboard.view" },
      { href: "/debts", key: "debts", icon: "debts", action: "money.view" },
      { href: "/invoices", key: "invoices", icon: "invoices", action: "invoices.manage" },
      { href: "/expenses", key: "expenses", icon: "expenses", action: "expenses.manage" },
      { href: "/supplies", key: "supplies", icon: "supplies", action: "supplies.manage" },
    ],
  },
  {
    group: "catalogue",
    items: [
      { href: "/settings?tab=garments", key: "garments", icon: "garments", action: "settings.manage" },
      { href: "/settings?tab=workshops", key: "workshops", icon: "workshops", action: "settings.manage" },
      { href: "/settings?tab=staff", key: "staff", icon: "staff", action: "settings.manage" },
    ],
  },
  { group: "system", items: [{ href: "/settings", key: "settings", icon: "settings", action: "settings.manage" }] },
];

/** Bottom-bar tabs on phones, in this order, kept to the ones the user may open (at most 4). */
const PRIMARY = ["/dashboard", "/reception", "/collect", "/workshop", "/deliveries", "/orders", "/team"];

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requirePage();
  const t = await getTranslations();
  const locale = await getLocale();
  const db = tenantDb(user.tenantId);
  const tenant = await db.tenant.findUniqueOrThrow({ where: { id: user.tenantId }, select: { bonusRules: true } });
  const rules = bonusRules(tenant.bonusRules);
  const owner = can(user.role, "bonus.manage");
  const showTeam = owner || rules.visibleToStaff;
  const [board, readyCount, onlineCount] = await Promise.all([
    showTeam ? leaderboard(db, periodRange(rules.period, new Date()), rules) : Promise.resolve([]),
    can(user.role, "order.create") ? db.order.count({ where: { status: "READY" } }) : Promise.resolve(0),
    // Pickups customers booked from their page and nobody has done yet.
    can(user.role, "delivery.manage") ? db.delivery.count({ where: { status: "PENDING", kind: "PICKUP", createdById: null, standingId: null } }) : Promise.resolve(0),
  ]);
  const groups: NavGroup[] = NAV.map((g) => ({
    label: t(`nav.groups.${g.group}`),
    links: g.items
      .filter((i) => can(user.role, i.action) && (i.key !== "team" || showTeam))
      .map((i) => ({ href: i.href, label: t(`nav.${i.key}`), icon: i.icon })),
  })).filter((g) => g.links.length > 0);
  const hrefs = new Set(groups.flatMap((g) => g.links.map((l) => l.href)));
  const primary = PRIMARY.filter((h) => hrefs.has(h)).slice(0, 4);
  const who = `${user.name} · ${t(`roles.${user.role}`)}`;
  const me = board.find((r) => r.id === user.id);
  const leader = board[0]?.points ? board[0] : null;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      <Sidebar groups={groups} shop={user.tenant.name} who={t(`roles.${user.role}`)} name={user.name} canLock={user.method === "pin"} />
      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="sticky top-0 z-30 border-b border-border/70 bg-card/85 backdrop-blur-lg supports-[backdrop-filter]:bg-card/70">
          <div className="flex h-16 items-center gap-2 px-4 sm:gap-3 sm:px-6">
            <div className="min-w-0 lg:hidden">
              <p className="truncate text-base leading-tight font-bold">{user.tenant.name}</p>
              <p className="truncate text-xs text-muted-foreground">{who}</p>
            </div>
            {can(user.role, "garment.move") ? (
              <div className="hidden flex-1 md:block">
                <QuickSearch workshop={!can(user.role, "order.create")} />
              </div>
            ) : (
              <div className="hidden flex-1 md:block" />
            )}
            <div className="ms-auto flex items-center gap-2">
              {showTeam && (me || (owner && leader)) ? (
                <Link
                  href="/team"
                  className="hidden min-h-11 items-center gap-2 rounded-full border bg-card px-3 text-sm font-semibold transition-colors hover:border-primary/60 sm:inline-flex"
                  title={t("nav.team")}
                >
                  <Trophy className="size-4 text-[#d99a00]" aria-hidden />
                  {me ? (
                    <span>
                      <Ltr>#{me.place}</Ltr> · <Ltr>{me.points}</Ltr> {t("team.pts")}
                    </span>
                  ) : (
                    <span className="max-w-28 truncate">{leader!.name}</span>
                  )}
                </Link>
              ) : null}
              {onlineCount > 0 ? (
                <Link
                  href="/deliveries"
                  className="relative grid size-11 place-items-center rounded-lg border bg-card transition-colors hover:bg-muted"
                  aria-label={t("shell.onlinePickups", { count: onlineCount })}
                  title={t("shell.onlinePickups", { count: onlineCount })}
                >
                  <Truck className="size-4" aria-hidden />
                  <span className="pop absolute -end-1.5 -top-1.5 min-w-5 rounded-full border-2 border-card bg-warn px-1 text-center text-[11px] leading-4 font-bold text-white tnum">
                    {onlineCount > 99 ? "99+" : onlineCount}
                  </span>
                </Link>
              ) : null}
              {readyCount > 0 ? (
                <Link
                  href="/reminders"
                  className="relative grid size-11 place-items-center rounded-lg border bg-card transition-colors hover:bg-muted"
                  aria-label={t("shell.readyWaiting", { count: readyCount })}
                  title={t("shell.readyWaiting", { count: readyCount })}
                >
                  <BellRing className="size-4 origin-top animate-[sway_2.4s_ease-in-out_infinite]" aria-hidden />
                  <span className="pop absolute -end-1.5 -top-1.5 min-w-5 rounded-full border-2 border-card bg-primary px-1 text-center text-[11px] leading-4 font-bold text-primary-foreground tnum">
                    {readyCount > 99 ? "99+" : readyCount}
                  </span>
                </Link>
              ) : null}
              <p className="hidden items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium xl:flex">
                <CalendarDays className="size-4 text-muted-foreground" aria-hidden />
                <bdi>{fmtDate(new Date(), locale)}</bdi>
              </p>
              <UserMenu canLock={user.method === "pin"} />
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl min-w-0 flex-1 px-4 pt-4 pb-24 sm:px-6 sm:pt-6 lg:pb-6">{children}</main>
      </div>
      <BottomBar groups={groups} shop={user.tenant.name} who={who} primary={primary} />
      {user.method === "pin" ? <IdleLock /> : null}
    </div>
  );
}

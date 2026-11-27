import { getLocale, getTranslations } from "next-intl/server";
import { CalendarDays } from "lucide-react";
import { requirePage } from "@/lib/session";
import { can, type Action } from "@/lib/permissions";
import { fmtDate } from "@/lib/format";
import { MobileNav, Sidebar, UserMenu, type NavGroup } from "@/components/shell";
import { IdleLock } from "@/components/idle-lock";

type Item = { href: string; key: string; label?: string; icon: NavGroup["links"][number]["icon"]; action: Action };

const NAV: { group: string; items: Item[] }[] = [
  {
    group: "main",
    items: [
      { href: "/dashboard", key: "dashboard", icon: "dashboard", action: "dashboard.view" },
      { href: "/stock", key: "stock", icon: "stock", action: "dashboard.view" },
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

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requirePage();
  const t = await getTranslations();
  const locale = await getLocale();
  const groups: NavGroup[] = NAV.map((g) => ({
    label: t(`nav.groups.${g.group}`),
    links: g.items.filter((i) => can(user.role, i.action)).map((i) => ({ href: i.href, label: t(`nav.${i.key}`), icon: i.icon })),
  })).filter((g) => g.links.length > 0);
  const who = `${user.name} · ${t(`roles.${user.role}`)}`;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <Sidebar groups={groups} shop={user.tenant.name} who={who} />
      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            <MobileNav groups={groups} shop={user.tenant.name} who={who} />
            <div className="me-auto min-w-0 lg:hidden">
              <p className="truncate text-base leading-tight font-bold">{user.tenant.name}</p>
              <p className="truncate text-xs text-muted-foreground">{who}</p>
            </div>
            <p className="me-auto hidden items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium lg:flex">
              <CalendarDays className="size-4 text-muted-foreground" aria-hidden />
              <bdi>{fmtDate(new Date(), locale)}</bdi>
            </p>
            <UserMenu canLock={user.method === "pin"} />
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl min-w-0 flex-1 px-4 py-4 sm:px-6 sm:py-6">{children}</main>
      </div>
      {user.method === "pin" ? <IdleLock /> : null}
    </div>
  );
}

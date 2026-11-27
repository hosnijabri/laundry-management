"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import {
  Boxes,
  ClipboardPlus,
  ContactRound,
  FileText,
  ListOrdered,
  SprayCan,
  Truck,
  BellRing,
  Factory,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PackageCheck,
  Receipt,
  Settings,
  Shirt,
  Sun,
  UserRoundCog,
  Users,
  Wallet,
  WashingMachine,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { logout, setLocale } from "@/actions/auth";
import { cn } from "@/lib/utils";

const ICONS = {
  dashboard: LayoutDashboard,
  stock: Boxes,
  reception: ClipboardPlus,
  collect: PackageCheck,
  workshop: WashingMachine,
  cash: Wallet,
  expenses: Receipt,
  garments: Shirt,
  workshops: Factory,
  staff: Users,
  settings: Settings,
  orders: ListOrdered,
  customers: ContactRound,
  invoices: FileText,
  supplies: SprayCan,
  deliveries: Truck,
  reminders: BellRing,
} as const;

export type NavGroup = { label: string; links: { href: string; label: string; icon: keyof typeof ICONS }[] };

/** Grouped side navigation. A link like /settings?tab=staff is active only on that tab; plain /settings covers the other tabs. */
function SideNav({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  const path = usePathname();
  const tab = useSearchParams().get("tab");
  const all = groups.flatMap((g) => g.links);
  const isActive = (href: string) => {
    const [p, q] = href.split("?");
    if (path !== p && !path.startsWith(`${p}/`)) return false;
    if (q) return new URLSearchParams(q).get("tab") === tab;
    return !all.some((l) => l.href.startsWith(`${p}?`) && new URLSearchParams(l.href.split("?")[1]).get("tab") === tab);
  };
  return (
    <nav aria-label="main" className="grid gap-5 px-3 pb-6">
      {groups.map((g) => (
        <div key={g.label} className="grid gap-1">
          <p className="px-3 text-xs font-semibold tracking-wide text-sidebar-muted uppercase">{g.label}</p>
          {g.links.map((l) => {
            const Icon = ICONS[l.icon];
            const active = isActive(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-sidebar-foreground/85 transition-colors hover:bg-white/8 hover:text-sidebar-foreground",
                  active && "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-md shadow-black/20 hover:bg-sidebar-accent",
                )}
              >
                <Icon className="size-[18px] shrink-0" aria-hidden />
                {l.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

function Brand({ shop, who }: { shop: string; who: string }) {
  return (
    <div className="flex items-center gap-3 px-5 py-5">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sidebar-accent text-sidebar-accent-foreground shadow-md shadow-black/20">
        <WashingMachine className="size-5" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-base leading-tight font-bold">{shop}</span>
        <span className="block truncate text-xs text-sidebar-muted">{who}</span>
      </span>
    </div>
  );
}

/** Fixed sidebar on large screens. */
export function Sidebar({ groups, shop, who }: { groups: NavGroup[]; shop: string; who: string }) {
  return (
    <div className="sidebar-panel hidden border-e border-sidebar-border text-sidebar-foreground lg:block">
      <aside className="sticky top-0 flex h-dvh flex-col overflow-y-auto">
        <Brand shop={shop} who={who} />
        <SideNav groups={groups} />
      </aside>
    </div>
  );
}

/** Same navigation in a slide-out drawer on phones and tablets. */
export function MobileNav({ groups, shop, who }: { groups: NavGroup[]; shop: string; who: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="icon" className="size-11 lg:hidden" aria-label={t("shell.menu")}>
          <Menu />
        </Button>
      </SheetTrigger>
      <SheetContent
        side={locale === "ar" ? "right" : "left"}
        showCloseButton={false}
        className="sidebar-panel w-72 max-w-[85vw] gap-0 overflow-y-auto border-0 p-0 text-sidebar-foreground"
      >
        <SheetTitle className="sr-only">{t("shell.menu")}</SheetTitle>
        <div className="flex items-start">
          <div className="min-w-0 flex-1">
            <Brand shop={shop} who={who} />
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="m-3 size-11 text-sidebar-foreground hover:bg-white/10 hover:text-sidebar-foreground"
            aria-label={t("common.close")}
            onClick={() => setOpen(false)}
          >
            <X />
          </Button>
        </div>
        <SideNav groups={groups} onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}

export function LocaleSwitch({ className }: { className?: string }) {
  const locale = useLocale();
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className={cn("h-11 min-w-11", className)} aria-label={t("shell.language")} disabled={pending}>
          <Languages />
          <span className="uppercase">{locale}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          value={locale}
          onValueChange={(v) =>
            start(async () => {
              await setLocale(v);
              router.refresh();
            })
          }
        >
          <DropdownMenuRadioItem value="ar">العربية</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="fr">Français</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="en">English</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const t = useTranslations();
  return (
    <Button
      variant="outline"
      size="icon"
      className="size-11"
      aria-label={t("shell.theme")}
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      <Sun className="hidden dark:block" />
      <Moon className="dark:hidden" />
    </Button>
  );
}

export function UserMenu({ canLock }: { canLock: boolean }) {
  const t = useTranslations();
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-2">
      <LocaleSwitch />
      <ThemeToggle />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" className="size-11" aria-label={t("shell.account")} disabled={pending}>
            <UserRoundCog />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>{t("shell.account")}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="min-h-11" onSelect={() => start(() => logout("switch"))}>
            <UserRoundCog />
            {canLock ? t("shell.switchUser") : t("shell.logout")}
          </DropdownMenuItem>
          {canLock ? (
            <DropdownMenuItem className="min-h-11" onSelect={() => start(() => logout("locked"))}>
              <LogOut />
              {t("shell.lockNow")}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

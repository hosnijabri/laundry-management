"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition, ViewTransition } from "react";
import { Bubbles } from "@/components/motion/bubbles";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import {
  Boxes,
  ClipboardPlus,
  ContactRound,
  FileText,
  HandCoins,
  ScrollText,
  ListOrdered,
  SprayCan,
  Truck,
  BellRing,
  Ellipsis,
  Factory,
  Languages,
  LayoutDashboard,
  LogOut,
  Moon,
  PackageCheck,
  Receipt,
  Settings,
  Shirt,
  Sun,
  Trophy,
  UserRoundCog,
  Volume2,
  VolumeX,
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
import { Avatar } from "@/components/avatar";
import { setSoundOn, soundOn } from "@/lib/feedback";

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
  team: Trophy,
  debts: HandCoins,
  report: ScrollText,
} as const;

export type NavGroup = { label: string; links: { href: string; label: string; icon: keyof typeof ICONS }[] };

/** Grouped side navigation. A link like /settings?tab=staff is active only on that tab; plain /settings covers the other tabs. */
function SideNav({ groups, onNavigate, morph }: { groups: NavGroup[]; onNavigate?: () => void; morph?: boolean }) {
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
    <nav aria-label="main" className="grid gap-4 px-3 py-2">
      {groups.map((g) => (
        <div key={g.label} className="grid gap-0.5">
          <p className="flex items-center gap-2 px-3 pb-1 text-[11px] font-semibold tracking-wider text-sidebar-muted/80 uppercase">
            {g.label}
            <span aria-hidden className="h-px flex-1 bg-sidebar-border" />
          </p>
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
                  "group/nav relative flex min-h-11 items-center gap-3 rounded-xl px-2 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-white/6 hover:text-sidebar-foreground",
                  active && "font-semibold text-sidebar-accent-foreground hover:bg-transparent",
                )}
              >
                {active ? <ActivePill morph={morph} /> : null}
                <span
                  className={cn(
                    "relative grid size-8 shrink-0 place-items-center rounded-lg transition-colors",
                    active ? "bg-white/18 text-white" : "bg-white/5 text-sidebar-foreground/75 group-hover/nav:bg-white/10 group-hover/nav:text-foam",
                  )}
                >
                  <Icon className="size-[17px] group-hover/nav:animate-[wiggle_0.45s_var(--ease-out)]" aria-hidden />
                </span>
                <span className="relative truncate">{l.label}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

/** The blue pill behind the current link. On desktop it carries a view-transition name, so it slides to the next link. */
function ActivePill({ morph }: { morph?: boolean }) {
  const pill = (
    <span aria-hidden className="absolute inset-0 rounded-xl bg-gradient-to-r from-sidebar-accent to-sidebar-accent/70 shadow-lg shadow-sidebar-accent/30 ring-1 ring-white/10 rtl:bg-gradient-to-l">
      <span className="absolute inset-y-2.5 start-0 w-1 rounded-e-full bg-foam" />
    </span>
  );
  return morph ? (
    <ViewTransition name="nav-pill" share="pill" default="none">
      {pill}
    </ViewTransition>
  ) : (
    pill
  );
}

function Brand({ shop, who }: { shop: string; who: string }) {
  return (
    <div className="flex items-center gap-3 px-5 pt-5 pb-4">
      <span className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-2xl bg-gradient-to-br from-sidebar-accent to-(--hero-to) text-sidebar-accent-foreground shadow-lg ring-1 shadow-black/30 ring-white/15">
        <Bubbles count={4} rise={40} tint="#ffffff" />
        <WashingMachine className="relative size-5" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-base leading-tight font-bold">{shop}</span>
        <span className="block truncate text-xs text-sidebar-muted">{who}</span>
      </span>
    </div>
  );
}

/** Fixed sidebar on large screens. */
export function Sidebar({ groups, shop, who, name, canLock }: { groups: NavGroup[]; shop: string; who: string; name: string; canLock: boolean }) {
  return (
    <div className="sidebar-panel hidden border-e border-sidebar-border text-sidebar-foreground lg:block">
      <aside className="sticky top-0 flex h-dvh flex-col">
        <Brand shop={shop} who={who} />
        <div className="nav-scroll min-h-0 flex-1 overflow-y-auto">
          <SideNav groups={groups} morph />
        </div>
        <div className="relative shrink-0 overflow-hidden border-t border-sidebar-border pt-3">
          <SidebarWaves />
          <UserCard name={name} who={who} canLock={canLock} />
        </div>
      </aside>
    </div>
  );
}

/** Who is signed in, at the foot of the sidebar, with a one-tap switch/sign-out. */
function UserCard({ name, who, canLock }: { name: string; who: string; canLock: boolean }) {
  const t = useTranslations();
  const [pending, start] = useTransition();
  return (
    <div className="relative mx-3 mb-3 flex items-center gap-3 rounded-2xl bg-white/6 p-2.5 ring-1 ring-white/10 backdrop-blur">
      <span className="relative shrink-0">
        <Avatar name={name} className="size-10 bg-sidebar-accent text-sm text-white" />
        <span aria-hidden className="absolute -end-0.5 -bottom-0.5 size-3 rounded-full bg-emerald-400 ring-2 ring-sidebar" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{name}</p>
        <p className="truncate text-xs text-sidebar-muted">{who}</p>
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="size-10 shrink-0 text-sidebar-foreground hover:bg-white/10 hover:text-sidebar-foreground"
        aria-label={canLock ? t("shell.switchUser") : t("shell.logout")}
        title={canLock ? t("shell.switchUser") : t("shell.logout")}
        disabled={pending}
        onClick={() => start(() => logout("switch"))}
      >
        <LogOut className="size-[18px] rtl:-scale-x-100" />
      </Button>
    </div>
  );
}

/** Two slow waves and a few bubbles at the foot of the sidebar (decorative). */
function SidebarWaves() {
  const wave = "M0 10 Q25 0 50 10 T100 10 T150 10 T200 10 T250 10 T300 10 T350 10 T400 10 V40 H0 Z";
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <Bubbles count={7} rise={90} />
      <svg viewBox="0 0 200 40" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-12 w-full">
        <path d={wave} className="wave wave-slow fill-foam/25" style={{ transformBox: "fill-box" }} />
        <g transform="translate(-30 6)"><path d={wave} className="wave fill-sidebar-accent/35" style={{ transformBox: "fill-box" }} /></g>
      </svg>
    </div>
  );
}

/**
 * Phones and tablets: a bottom tab bar with the user's main screens; "More" opens the full menu in a drawer.
 * `primary` are hrefs from `groups`, in the order they should appear.
 */
export function BottomBar({ groups, shop, who, primary }: { groups: NavGroup[]; shop: string; who: string; primary: string[] }) {
  const t = useTranslations();
  const locale = useLocale();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const links = groups.flatMap((g) => g.links);
  const tabs = primary.map((h) => links.find((l) => l.href === h)).filter((l): l is NavGroup["links"][number] => !!l);
  return (
    <nav
      aria-label={t("shell.menu")}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg supports-[backdrop-filter]:bg-card/75 lg:hidden"
    >
      <ul className="mx-auto grid max-w-lg" style={{ gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))` }}>
        {tabs.map((l) => {
          const Icon = ICONS[l.icon];
          const active = path === l.href || path.startsWith(`${l.href}/`);
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={cn("flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground", active && "text-primary")}
              >
                <span className={cn("grid h-8 w-14 place-items-center rounded-full transition-colors", active && "pop bg-accent")}>
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="max-w-full truncate px-1">{l.label}</span>
              </Link>
            </li>
          );
        })}
        <li>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <button type="button" className="flex min-h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground">
                <span className="grid h-8 w-14 place-items-center rounded-full">
                  <Ellipsis className="size-5" aria-hidden />
                </span>
                {t("shell.more")}
              </button>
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
        </li>
      </ul>
    </nav>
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
  // Only read inside the menu, which never renders on the server, so the lazy read can't cause a hydration mismatch.
  const [sound, setSound] = useState(() => typeof window !== "undefined" && soundOn());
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
          <DropdownMenuItem
            className="min-h-11"
            onSelect={(e) => {
              e.preventDefault();
              setSoundOn(!sound);
              setSound(!sound);
            }}
          >
            {sound ? <Volume2 /> : <VolumeX />}
            {sound ? t("shell.soundOn") : t("shell.soundOff")}
          </DropdownMenuItem>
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

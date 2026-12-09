// Stat tiles shared by the dashboard and the stock summary. No hooks: works in server and client components.
import Link from "next/link";
import { ArrowDown, ArrowUp, type LucideIcon } from "lucide-react";
import { Ltr } from "@/components/bits";
import { CountUp } from "@/components/motion/count-up";
import { Liquid } from "@/components/motion/liquid";
import { cn } from "@/lib/utils";

/** A labelled band of stat cards ("Orders", "Billing", "Garments"). */
export function Group({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
        <Icon className="size-4" aria-hidden /> {title}
      </h2>
      {children}
    </section>
  );
}

// Decorative icon colours for headline cards (identity only, never data).
const ACCENT = {
  1: "bg-chart-1/12 text-chart-1",
  2: "bg-chart-2/12 text-chart-2",
  3: "bg-chart-3/14 text-chart-3",
  4: "bg-chart-4/14 text-chart-4",
  5: "bg-chart-5/14 text-chart-5",
} as const;

type Badge = { tone: "bad" | "warn"; icon: LucideIcon; text: string };

/**
 * Stat tile (data-viz contract): label · value in text ink · signed change vs the previous period
 * (green when up, red when down: every compared metric here is "more is better") · optional sparkline.
 * Status is an icon + words in a pill, never colour on the number.
 */
export function Stat({
  icon: Icon,
  label,
  value,
  unit,
  delta,
  spark,
  badge,
  note,
  hero,
  href,
  accent,
  fill,
  className,
}: {
  icon: LucideIcon;
  label: string;
  value: string | number;
  unit?: string;
  delta?: { now: number; before: number; label: string };
  spark?: number[];
  badge?: Badge;
  note?: string;
  hero?: boolean;
  /** Makes the whole card a link to the page behind the number. */
  href?: string;
  /** Round coloured icon (headline cards) instead of the neutral square. */
  accent?: keyof typeof ACCENT;
  /** Water level behind the card (0..1), e.g. the share of garments this card counts. */
  fill?: { level: number; tone?: "foam" | "good" | "bad" };
  className?: string;
}) {
  const showSpark = spark && spark.length >= 4 && spark.some((v) => v > 0);
  const Box = href ? Link : "div";
  return (
    <Box
      href={href!}
      className={cn(
        "rise group/stat relative flex min-w-0 flex-col gap-3 overflow-hidden rounded-2xl border border-border/70 bg-card p-4 shadow-card",
        href && "lift hover:border-primary/50 focus-visible:outline-3 focus-visible:outline-ring/50",
        hero && "p-5",
        className,
      )}
    >
      {fill ? <Liquid fill={fill.level} tone={fill.tone} /> : null}
      <div className="relative flex items-start gap-2">
        <p className="me-auto text-sm font-medium text-muted-foreground">{label}</p>
        <span
          className={cn(
            "grid shrink-0 place-items-center",
            accent ? cn("size-11 rounded-full transition-transform duration-300 ease-[var(--ease-spring)] group-hover/stat:scale-110", ACCENT[accent]) : "size-8 rounded-lg bg-muted text-muted-foreground",
          )}
        >
          <Icon className={accent ? "size-5" : "size-4"} aria-hidden />
        </span>
      </div>
      <div className="relative flex min-w-0 flex-wrap items-end gap-x-3 gap-y-2">
        <p className={cn("shrink-0 leading-none font-semibold tracking-tight whitespace-nowrap", hero ? "text-4xl sm:text-5xl" : "text-3xl")}>
          <Ltr>
            <CountUp value={value} />
          </Ltr>
          {unit ? <span className="ms-1.5 text-sm font-medium tracking-normal text-muted-foreground">{unit}</span> : null}
        </p>
        {showSpark ? <Sparkline values={spark} width={hero ? 180 : 76} height={hero ? 56 : 32} className="ms-auto shrink-0" /> : null}
      </div>
      <div className="relative flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        {delta ? <Delta {...delta} /> : null}
        {badge ? (
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold",
              badge.tone === "bad" ? "bg-bad-soft text-bad" : "bg-warn-soft text-warn",
            )}
          >
            <badge.icon className="size-3.5" aria-hidden /> {badge.text}
          </span>
        ) : null}
        {note ? <span className="truncate text-muted-foreground">{note}</span> : null}
      </div>
    </Box>
  );
}

function Delta({ now, before, label }: { now: number; before: number; label: string }) {
  if (before === 0) return now === 0 ? null : <span className="text-muted-foreground">{label}: —</span>;
  const pct = Math.round(((now - before) / before) * 100);
  const Icon = pct >= 0 ? ArrowUp : ArrowDown;
  return (
    <>
      <span
        className={cn(
          "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold",
          pct > 0 && "bg-good-soft text-good",
          pct < 0 && "bg-bad-soft text-bad",
          pct === 0 && "bg-muted text-muted-foreground",
        )}
      >
        {pct !== 0 ? <Icon className="size-3.5" aria-hidden /> : null}
        <Ltr>{`${pct > 0 ? "+" : ""}${pct}%`}</Ltr>
      </span>
      <span className="text-muted-foreground">{label}</span>
    </>
  );
}

/** Trend line in the de-emphasis colour; the latest day is the accent dot. Decorative: the number beside it carries the value. */
function Sparkline({ values, width, height, className }: { values: number[]; width: number; height: number; className?: string }) {
  const max = Math.max(...values) || 1;
  const pad = 3;
  const pts = values.map((v, i) => [pad + (i / (values.length - 1)) * (width - 2 * pad), height - pad - (v / max) * (height - 2 * pad)]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={className} aria-hidden>
      <path d={`${line} L${lx.toFixed(1)},${height} L${pad},${height} Z`} fill="var(--primary)" opacity={0.08} />
      <path d={line} fill="none" stroke="var(--muted-foreground)" strokeOpacity={0.55} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={lx} cy={ly} r={3} fill="var(--primary)" stroke="var(--card)" strokeWidth={1.5} />
    </svg>
  );
}

// Small presentational pieces used across screens. Status is always label + colour, never colour alone.
import { cn } from "@/lib/utils";
import { COLOURS } from "@/lib/rules";

export function Ltr({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <bdi dir="ltr" className={cn("tnum whitespace-nowrap", className)}>
      {children}
    </bdi>
  );
}

export type Tone = "neutral" | "info" | "good" | "warn" | "bad";

const TONES: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground",
  info: "bg-info-soft text-info",
  good: "bg-good-soft text-good",
  warn: "bg-warn-soft text-warn",
  bad: "bg-bad-soft text-bad",
};

export function Pill({ tone = "neutral", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-semibold whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function stageTone(stage: string, onHold = false): Tone {
  if (onHold) return "bad";
  if (stage === "WAITING") return "neutral";
  if (stage === "READY" || stage === "COLLECTED") return "good";
  return "info";
}

export function statusTone(status: string): Tone {
  return status === "READY" ? "good" : status === "ON_HOLD" ? "bad" : status === "COLLECTED" ? "neutral" : "info";
}

export function Swatch({ colour, className }: { colour: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block size-4 shrink-0 rounded-full border border-border align-middle", className)}
      style={{ background: COLOURS[colour] ?? "#ccc" }}
    />
  );
}

export function Callout({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-lg px-3 py-2.5 text-sm font-medium", TONES[tone], className)}>{children}</div>;
}

/** A washing machine asleep: nothing to do here (decorative). */
function SleepingMachine() {
  return (
    <svg viewBox="0 0 96 80" aria-hidden className="mx-auto mb-3 h-20 w-24">
      <rect x="14" y="10" width="52" height="64" rx="8" className="fill-card stroke-border" strokeWidth="2" />
      <rect x="14" y="10" width="52" height="13" rx="6" className="fill-muted" />
      <circle cx="24" cy="16.5" r="2.2" className="fill-foam" />
      <rect x="44" y="15" width="16" height="3" rx="1.5" className="fill-border" />
      <circle cx="40" cy="48" r="17" className="fill-foam-soft stroke-border" strokeWidth="3" />
      {/* closed eyes + smile on the glass */}
      <path d="M32 46 q3 3 6 0 M42 46 q3 3 6 0 M36 54 q4 2.5 8 0" className="fill-none stroke-muted-foreground" strokeWidth="1.6" strokeLinecap="round" />
      {[0, 1, 2].map((i) => (
        <text
          key={i}
          x={70 + i * 7}
          y={26 - i * 8}
          className="fill-muted-foreground text-[9px] font-bold"
          style={{ animation: `zz 2.4s var(--ease-out) ${i * 0.8}s infinite both`, transformBox: "fill-box" }}
        >
          z
        </text>
      ))}
    </svg>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="rise rounded-2xl border border-dashed border-border bg-card/50 px-4 py-8 text-center">
      <SleepingMachine />
      <p className="font-semibold">{title}</p>
      {hint ? <p className="mt-1 text-sm text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <h1 className="me-auto flex items-center gap-2.5 text-xl font-bold text-balance sm:text-2xl">
        <span aria-hidden className="h-6 w-1.5 rounded-full bg-gradient-to-b from-foam to-primary" />
        {title}
      </h1>
      {children}
    </div>
  );
}

export function Section({ title, children, className, actions }: { title?: string; children: React.ReactNode; className?: string; actions?: React.ReactNode }) {
  return (
    <section className={cn("rise min-w-0 rounded-2xl border border-border/70 bg-card p-4 text-card-foreground shadow-card sm:p-5", className)}>
      {title || actions ? (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {title ? <h2 className="me-auto text-base font-semibold">{title}</h2> : null}
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}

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

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-dashed px-4 py-10 text-center">
      <p className="font-semibold">{title}</p>
      {hint ? <p className="mt-1 text-sm text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <h1 className="me-auto text-xl font-bold text-balance sm:text-2xl">{title}</h1>
      {children}
    </div>
  );
}

export function Section({ title, children, className, actions }: { title?: string; children: React.ReactNode; className?: string; actions?: React.ReactNode }) {
  return (
    <section className={cn("min-w-0 rounded-2xl border border-border/70 bg-card p-4 text-card-foreground shadow-card sm:p-5", className)}>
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

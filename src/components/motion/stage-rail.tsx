import { Check } from "lucide-react";
import { StageIcon } from "@/components/motion/stage-icon";
import { cn } from "@/lib/utils";

/** Where a garment stage sits on the 5-step wash cycle shown to staff. */
export const CYCLE = ["WAITING", "WASHING", "IRONING", "READY", "COLLECTED"] as const;
const STEP: Record<string, number> = { WAITING: 0, WASHING: 1, DRY_CLEANING: 1, DRYING: 1, IRONING: 2, QC: 2, READY: 3, COLLECTED: 4 };
export const cycleStep = (stage: string) => STEP[stage] ?? 0;

/**
 * The wash cycle as a rail: done steps ticked, the current one swaying, a water line filling up to it.
 * `labels` are the step names (already translated); `held` paints the current step red.
 */
export function StageRail({ current, labels, held = false, label }: { current: number; labels: string[]; held?: boolean; label: string }) {
  const last = labels.length - 1;
  return (
    <ol aria-label={label} className="relative grid" style={{ gridTemplateColumns: `repeat(${labels.length}, minmax(0, 1fr))` }}>
      {/* track + water line between the first and last circle centres */}
      <span aria-hidden className="absolute top-5 h-1 rounded-full bg-muted" style={{ insetInline: `${50 / labels.length}%` }}>
        <span
          className="block h-full origin-left animate-[fill-x_0.9s_var(--ease-out)_0.15s_both] rounded-full bg-gradient-to-r from-foam to-primary rtl:origin-right rtl:bg-gradient-to-l"
          style={{ transform: `scaleX(${current / last})` }}
        />
      </span>
      {labels.map((name, i) => {
        const done = i < current;
        const now = i === current;
        return (
          <li key={i} aria-current={now ? "step" : undefined} className="relative flex flex-col items-center gap-1.5 text-center">
            <span
              className={cn(
                "pop grid size-10 place-items-center rounded-full border-2 bg-card text-muted-foreground",
                done && "border-foam bg-foam-soft text-foam-ink",
                now && (held ? "border-bad bg-bad text-white" : "border-primary bg-primary text-primary-foreground shadow-md shadow-primary/30"),
              )}
              style={{ animationDelay: `${i * 70}ms` }}
            >
              {done ? <Check className="size-5" aria-hidden /> : <StageIcon stage={CYCLE[i]} className={cn("size-5 origin-top", now && "animate-[sway_1.8s_ease-in-out_infinite]")} />}
            </span>
            <span className={cn("text-xs leading-tight", now ? "font-semibold text-foreground" : "text-muted-foreground", now && held && "text-bad")}>{name}</span>
          </li>
        );
      })}
    </ol>
  );
}

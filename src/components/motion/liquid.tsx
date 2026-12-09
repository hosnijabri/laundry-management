import { cn } from "@/lib/utils";

const WAVE = "M0 6 Q25 0 50 6 T100 6 T150 6 T200 6 T250 6 T300 6 T350 6 T400 6 V12 H0 Z";

/**
 * Water filling a card from the bottom to `fill` (0..1), with a moving surface. Decorative: the number in the card
 * carries the value. Parent must be `relative overflow-hidden`; put content above it with `relative`.
 */
export function Liquid({ fill, tone = "foam", className }: { fill: number; tone?: "foam" | "good" | "bad"; className?: string }) {
  const f = Math.max(0, Math.min(1, fill));
  const color = { foam: "text-foam", good: "text-good", bad: "text-bad" }[tone];
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-0 animate-[liquid-in_0.9s_var(--ease-out)_both]", color, className)}
      style={{ "--level": `${(1 - f) * 100}%`, transform: "translateY(var(--level))" } as React.CSSProperties}
    >
      <svg viewBox="0 0 200 12" preserveAspectRatio="none" className="absolute inset-x-0 -top-[11px] h-3 w-full overflow-visible">
        <path d={WAVE} className="wave fill-current opacity-[0.14]" style={{ transformBox: "fill-box" }} />
        <g transform="translate(-40 1)"><path d={WAVE} className="wave wave-slow fill-current opacity-[0.2]" style={{ transformBox: "fill-box" }} /></g>
      </svg>
      <div className="h-full bg-current opacity-[0.14]" />
    </div>
  );
}

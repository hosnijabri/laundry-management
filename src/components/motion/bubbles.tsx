import { cn } from "@/lib/utils";

/** Soap bubbles rising behind a box (decorative, CSS only, hidden under reduced motion). Parent must be `relative`. */
export function Bubbles({ count = 10, rise = 160, tint, className }: { count?: number; rise?: number; tint?: string; className?: string }) {
  return (
    <div aria-hidden className={cn("bubbles", className)} style={tint ? ({ "--bubble-tint": tint } as React.CSSProperties) : undefined}>
      {Array.from({ length: count }, (_, i) => {
        // Golden-ratio spread: even, deterministic (same markup on server and client), no Math.random.
        const f = (i * 0.618034) % 1;
        const style = {
          "--x": `${(f * 92 + 2).toFixed(1)}%`,
          "--size": `${6 + ((i * 7) % 13)}px`,
          "--dur": `${5 + ((i * 3) % 6)}s`,
          "--delay": `${-((i * 1.7) % 7).toFixed(1)}s`,
          "--rise": `${rise + ((i * 23) % 60)}px`,
          "--drift": `${i % 2 ? 14 : -10}px`,
        } as React.CSSProperties;
        return <span key={i} style={style} />;
      })}
    </div>
  );
}

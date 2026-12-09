import { cn } from "@/lib/utils";

const TINTS = ["bg-chart-1/15 text-chart-1", "bg-chart-2/15 text-chart-2", "bg-chart-3/15 text-chart-3", "bg-chart-4/20 text-warn", "bg-chart-5/15 text-chart-5"];

/** Initials in a tinted circle; the tint is stable per name. Decorative: the name is always shown beside it. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  const tint = TINTS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center rounded-full font-bold", tint, className)}>
      {initials || "?"}
    </span>
  );
}

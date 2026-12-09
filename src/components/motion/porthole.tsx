import { useId } from "react";
import { cn } from "@/lib/utils";

const SHIRT = "M-15 -10 L-6 -14 Q0 -10 6 -14 L15 -10 L12 -3 L8 -5 L8 14 L-8 14 L-8 -5 L-12 -3 Z";
const SOCK = "M-4 -12 H4 V4 Q4 9 10 9 H12 V15 H4 Q-4 15 -4 7 Z";
const WAVE = "M0 0 Q25 -7 50 0 T100 0 T150 0 T200 0 T250 0 T300 0 T350 0 T400 0 V200 H0 Z";

/**
 * Washing-machine door: chrome ring, glass, sloshing water and tumbling clothes.
 * `level` 0..1 is the water height; `fast` (or `spin`) speeds the drum; `opening` zooms through the glass (used on login success).
 * Decorative: always aria-hidden. Every loop is CSS, so reduced motion stops it.
 */
export function Porthole({
  level = 0.45,
  fast = false,
  opening = false,
  spin,
  className,
}: {
  level?: number;
  fast?: boolean;
  opening?: boolean;
  /** Seconds per drum turn; overrides `fast` (the dashboard ties it to how much is being washed). */
  spin?: number;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  const waterY = 170 - Math.max(0, Math.min(1, level)) * 130;
  const box = { transformBox: "view-box", transformOrigin: "100px 100px" } as const;
  return (
    <svg
      viewBox="0 0 200 200"
      aria-hidden
      className={cn(
        "block transition-[transform,opacity] duration-500 ease-[var(--ease-out)]",
        opening && "scale-[1.7] opacity-0",
        className,
      )}
    >
      <defs>
        <clipPath id={`glass-${id}`}>
          <circle cx="100" cy="100" r="66" />
        </clipPath>
        <linearGradient id={`ring-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "var(--card)" }} />
          <stop offset="1" style={{ stopColor: "var(--muted)" }} />
        </linearGradient>
        <linearGradient id={`water-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--water-2)" }} />
          <stop offset="1" style={{ stopColor: "var(--water-1)" }} />
        </linearGradient>
      </defs>

      {/* door ring */}
      <circle cx="100" cy="100" r="94" fill={`url(#ring-${id})`} className="stroke-border" strokeWidth="2" />
      <circle cx="100" cy="100" r="76" className="fill-none stroke-border" strokeWidth="6" />
      <circle cx="100" cy="100" r="70" className="fill-foam-soft" />

      <g clipPath={`url(#glass-${id})`}>
        {/* drum holes */}
        <g className="fill-foreground/6">
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <circle key={a} cx={Math.round(100 + 52 * Math.cos((a * Math.PI) / 180))} cy={Math.round(100 + 52 * Math.sin((a * Math.PI) / 180))} r="3" />
          ))}
        </g>
        {/* tumbling clothes */}
        <g style={{ ...box, animation: `tumble ${spin ?? (fast ? 1.6 : 7)}s linear infinite` }}>
          <path d={SHIRT} transform="translate(100 66) rotate(-12)" className="fill-chart-2" />
          <path d={SOCK} transform="translate(130 116) rotate(30)" className="fill-chart-5" />
          <rect x="-12" y="-8" width="24" height="16" rx="3" transform="translate(72 122) rotate(18)" className="fill-chart-4" />
        </g>
        {/* water: two waves at different speeds, the group rises and falls with `level` */}
        <g style={{ transform: `translateY(${waterY}px)`, transition: "transform 0.6s var(--ease-out)" }}>
          <g style={{ ...box, animation: "slosh 3.2s ease-in-out infinite" }}>
            <g transform="translate(-60 0)"><path d={WAVE} fill={`url(#water-${id})`} className="wave wave-slow" style={{ transformBox: "fill-box" }} /></g>
            <g transform="translate(-100 4)"><path d={WAVE} fill={`url(#water-${id})`} className="wave" opacity="0.8" style={{ transformBox: "fill-box" }} /></g>
          </g>
        </g>
        {/* bubbles inside the glass */}
        {[
          [80, 4.2, 0],
          [112, 3.4, -1.2],
          [96, 5, -2.4],
          [124, 3.8, -0.6],
        ].map(([x, d, delay], i) => (
          <circle
            key={i}
            cx={x}
            cy="168"
            r={2 + (i % 3)}
            className="fill-white/70 stroke-white"
            strokeWidth="0.6"
            style={{ "--rise": "110px", "--drift": i % 2 ? "6px" : "-6px", "--bubble-alpha": 0.9, animation: `bubble-up ${fast ? d / 2 : d}s linear ${delay}s infinite` } as React.CSSProperties}
          />
        ))}
      </g>

      {/* glass highlight */}
      <path d="M58 72 A50 50 0 0 1 96 46" className="fill-none stroke-white/70" strokeWidth="5" strokeLinecap="round" />
      <circle cx="100" cy="100" r="70" className="fill-none stroke-white/40" strokeWidth="1.5" />
      {/* hinge + handle */}
      <rect x="2" y="84" width="10" height="32" rx="4" className="fill-muted stroke-border" strokeWidth="1.5" />
      <rect x="186" y="88" width="10" height="24" rx="4" className="fill-primary" />
    </svg>
  );
}

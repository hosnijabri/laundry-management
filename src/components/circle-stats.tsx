"use client";

// Circle stats for the dashboard: donut with a centre total, and a single-value progress ring.
import { Cell, Pie, PieChart } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Ltr } from "@/components/bits";
import { CountUp } from "@/components/motion/count-up";

export type DonutPart = { key: string; label: string; value: number; color: string };

/**
 * Part-of-whole donut: 2px card-coloured gaps between slices, centre total, and a legend that
 * also lists every value and share, so nothing depends on colour or on hovering.
 */
export function Donut({
  parts,
  center,
  centerLabel,
  format = (v) => String(v),
}: {
  parts: DonutPart[];
  center: string | number;
  centerLabel: string;
  format?: (v: number) => string;
}) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  const config = Object.fromEntries(parts.map((p) => [p.key, { label: p.label, color: p.color }])) satisfies ChartConfig;
  const data = parts.filter((p) => p.value > 0).map((p) => ({ ...p, fill: `var(--color-${p.key})` }));
  return (
    <div className="@container">
      <div className="grid items-center gap-4 @sm:grid-cols-[auto_minmax(0,1fr)]">
      <div className="relative mx-auto size-40">
        <ChartContainer config={config} className="spin-in aspect-square size-40" dir="ltr">
          <PieChart>
            <ChartTooltip content={<ChartTooltipContent nameKey="key" hideLabel />} />
            {data.length ? (
              <Pie
                data={data}
                dataKey="value"
                nameKey="key"
                innerRadius="70%"
                outerRadius="100%"
                stroke="var(--card)"
                strokeWidth={2}
                cornerRadius={4}
                startAngle={90}
                endAngle={-270}
                isAnimationActive
                animationBegin={120}
                animationDuration={900}
                animationEasing="ease-out"
              >
                {data.map((d) => (
                  <Cell key={d.key} fill={d.fill} />
                ))}
              </Pie>
            ) : (
              <Pie data={[{ key: "none", value: 1 }]} dataKey="value" innerRadius="70%" outerRadius="100%" fill="var(--muted)" stroke="none" isAnimationActive={false} />
            )}
          </PieChart>
        </ChartContainer>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <span className="text-2xl leading-tight font-semibold">
            <Ltr>
              <CountUp value={center} />
            </Ltr>
          </span>
          <span className="text-xs text-muted-foreground">{centerLabel}</span>
        </div>
      </div>
      <ul className="grid gap-2 text-sm">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: p.color }} aria-hidden />
            <span className="me-auto truncate">{p.label}</span>
            <Ltr className="font-semibold tnum">{format(p.value)}</Ltr>
            <span className="w-10 text-end text-xs text-muted-foreground tnum">{total ? Math.round((p.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
      </div>
    </div>
  );
}

/** One share as a ring (e.g. collected ÷ billed). The percentage is printed in the centre. */
export function Ring({ value, label, size = 160 }: { value: number; label: string; size?: number }) {
  const pct = Math.max(0, Math.min(1, value));
  const stroke = 14;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${Math.round(pct * 100)}%`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="spin-in -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--muted)" strokeWidth={stroke} />
        {/* A zero-length arc with round caps would still draw a dot. */}
        {pct > 0 ? (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--chart-1)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${pct * c} ${c}`}
        />
        ) : null}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <span className="text-3xl leading-tight font-semibold">
          <Ltr>
            <CountUp value={`${Math.round(pct * 100)}%`} />
          </Ltr>
        </span>
        <span className="text-xs text-muted-foreground">{label}</span>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef } from "react";
import { countFrame } from "@/lib/count";

/**
 * Counts a displayed number up from 0 on mount ("12", "1250.500", "12 orders"); the decimals stay fixed.
 * The server HTML already holds the final text, so there is no layout shift, and nothing runs under reduced motion.
 */
export function CountUp({ value, ms = 700 }: { value: string | number; ms?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const text = String(value);
  useEffect(() => {
    const el = ref.current;
    if (!el || countFrame(text, 0) === text || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      el.textContent = countFrame(text, 1 - (1 - p) ** 3);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text, ms]);
  return <span ref={ref}>{text}</span>;
}
